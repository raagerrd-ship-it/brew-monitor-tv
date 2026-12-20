import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { Switch } from "./ui/switch";
import { Button } from "./ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "./ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, X, ImageIcon } from "lucide-react";
import { Textarea } from "./ui/textarea";
import { format } from "date-fns";
import { sv } from "date-fns/locale";
import { RecipeEditor, emptyRecipe, toRecipeData, type RecipeData } from "./RecipeEditor";


export interface CustomBrewData {
  id: string;
  batch_id: string;
  name: string;
  style: string;
  batch_number: string;
  original_gravity: number;
  final_gravity: number;
  volume_l?: number | null;
  pi_pending_at?: string | null;
  status: string;
  fermentation_start: string | null;
  label_image_url: string | null;
  description: string | null;
  linked_pill_id: string | null;
  linked_controller_id: string | null;
  pill_compensation: boolean;
  recipe?: unknown;
}

interface PillOption {
  pill_id: string;
  name: string;
  color: string;
  paired_device_id?: string | null;
}

interface ControllerOption {
  controller_id: string;
  name: string;
  linked_pill_id: string | null;
}

interface SgDataPoint {
  date: string;
  sg?: number;
  value?: number; // Alternative field name for SG
  temp?: number;
  pillTemp?: number;
  controllerTemp?: number;
  targetTemp?: number;
}

export interface CustomBrewPrefill {
  name?: string;
  style?: string;
  description?: string;
  label_image_url?: string;
}

interface CustomBrewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onBrewSaved: () => void;
  editBrew?: CustomBrewData | null;
  prefill?: CustomBrewPrefill | null;
  pills?: PillOption[];
  controllers?: ControllerOption[];
}

export function CustomBrewDialog({
  open,
  onOpenChange,
  onBrewSaved,
  editBrew,
  prefill,
  pills = [],
  controllers = [],
}: CustomBrewDialogProps) {
  const [name, setName] = useState("");
  const [style, setStyle] = useState("");
  const [batchNumber, setBatchNumber] = useState("");
  const [originalGravity, setOriginalGravity] = useState("");
  const [finalGravity, setFinalGravity] = useState("");
  const [volumeL, setVolumeL] = useState("");
  const [linkedPillId, setLinkedPillId] = useState<string | null>(null);
  // pillCompensation removed — givarval sker lokalt på Pi:n
  const [status, setStatus] = useState("Jäsning");
  const [originalStatus, setOriginalStatus] = useState("Jäsning");
  const [fermentationStart, setFermentationStart] = useState("");
  const [labelImageUrl, setLabelImageUrl] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [recipe, setRecipe] = useState<RecipeData>(emptyRecipe());
  // Övriga receptfält från bryggappen/Pi:n (jäst, mål, mätvärden) ska aldrig tappas vid sparning.
  const [rawRecipe, setRawRecipe] = useState<Record<string, unknown>>({});

  const [uploadingLabel, setUploadingLabel] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [sgData, setSgData] = useState<SgDataPoint[]>([]);
  const [selectedEndPointIndex, setSelectedEndPointIndex] = useState<string>("");
  const [pendingTrimConfirm, setPendingTrimConfirm] = useState<{
    count: number;
    snapshotCount: number;
    onConfirm: () => Promise<void>;
    onSkip: () => Promise<void>;
  } | null>(null);
  const { toast } = useToast();

  // Swedish status values
  const statusOptions = [
    { value: "Planering", label: "Planering" },
    { value: "Bryggning", label: "Bryggning" },
    { value: "Jäsning", label: "Jäsning" },
    { value: "Konditionering", label: "Konditionering" },
    { value: "Tappad på fat", label: "Tappad på fat" },
    { value: "Klar", label: "Klar" },
    { value: "Arkiverad", label: "Arkiverad" },
  ];

  const isEditMode = !!editBrew;

  // Resolve controller from selected pill via hardware pairing
  const resolvedControllerId = useMemo(() => {
    if (!linkedPillId) return null;
    const pill = pills.find(p => p.pill_id === linkedPillId);
    if (pill?.paired_device_id) {
      const ctrl = controllers.find(c => c.controller_id === pill.paired_device_id);
      if (ctrl) return ctrl.controller_id;
    }
    // Fallback: controller that has this pill linked
    const ctrl = controllers.find(c => c.linked_pill_id === linkedPillId);
    return ctrl?.controller_id ?? null;
  }, [linkedPillId, pills, controllers]);

  const resolvedControllerName = useMemo(() => {
    if (!resolvedControllerId) return null;
    return controllers.find(c => c.controller_id === resolvedControllerId)?.name ?? null;
  }, [resolvedControllerId, controllers]);

  // Check if we're changing from Jäsning to another status
  const isLeavingFermentation = isEditMode && 
    originalStatus === "Jäsning" && 
    status !== "Jäsning" && 
    sgData.length > 0;

  // Format sg_data for display in dropdown - show last 30 points reversed (newest first)
  const sgDataOptions = useMemo(() => {
    if (!sgData.length) return [];
    
    return sgData
      .map((point, index) => {
        const temp = point.pillTemp || point.controllerTemp || point.temp;
        const tempStr = temp !== undefined ? `${temp.toFixed(1)}°` : "?°";
        // Support both 'sg' and 'value' field names
        const sgValue = point.sg ?? point.value;
        const sgStr = sgValue !== undefined ? sgValue.toFixed(4) : "?";
        return {
          index,
          date: point.date,
          sg: sgValue,
          temp,
          label: `${format(new Date(point.date), "d MMM HH:mm", { locale: sv })} • ${sgStr} SG • ${tempStr}`
        };
      })
      .reverse(); // Show newest first
  }, [sgData]);

  // Load SG data from snapshots when editing
  useEffect(() => {
    const loadSgData = async () => {
      if (open && editBrew) {
        const { data, error } = await supabase
          .from("brew_data_snapshots")
          .select("recorded_at, sg, pill_temp, controller_temp")
          .eq("brew_id", editBrew.id)
          .order("recorded_at", { ascending: true });
        
        if (!error && data && data.length > 0) {
          const parsed: SgDataPoint[] = data
            .filter(r => r.sg != null)
            .map(r => ({
              date: r.recorded_at,
              sg: r.sg!,
              value: r.sg!,
              temp: r.pill_temp ?? undefined,
              pillTemp: r.pill_temp ?? undefined,
              controllerTemp: r.controller_temp ?? undefined,
            }));
          setSgData(parsed);
          if (parsed.length > 0) {
            setSelectedEndPointIndex((parsed.length - 1).toString());
          }
        }
      }
    };
    
    loadSgData();
  }, [open, editBrew]);

  // Reset/populate form when dialog opens
  useEffect(() => {
    if (open) {
      if (editBrew) {
        setName(editBrew.name);
        setStyle(editBrew.style || "");
        setBatchNumber(editBrew.batch_number || "");
        setOriginalGravity(editBrew.original_gravity?.toString() || "1.050");
        setFinalGravity(editBrew.final_gravity?.toString() || "1.010");
        setVolumeL(editBrew.volume_l != null ? String(editBrew.volume_l) : "");
        setStatus(editBrew.status || "Jäsning");
        setOriginalStatus(editBrew.status || "Jäsning");
        setLabelImageUrl(editBrew.label_image_url || null);
        setDescription(editBrew.description || "");
        setLinkedPillId(editBrew.linked_pill_id || null);
        setRecipe(toRecipeData(editBrew.recipe));
        setRawRecipe((editBrew.recipe as Record<string, unknown>) ?? {});

        // pillCompensation removed
        // Format datetime for input (YYYY-MM-DDTHH:mm)
        if (editBrew.fermentation_start) {
          const date = new Date(editBrew.fermentation_start);
          const localDateTime = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
            .toISOString()
            .slice(0, 16);
          setFermentationStart(localDateTime);
        } else {
          setFermentationStart("");
        }
      } else {
        // Auto-generate batch number for new custom brews
        const fetchNextNumber = async () => {
          const { count } = await supabase
            .from("brew_readings")
            .select("id", { count: "exact", head: true })
            .like("batch_id", "custom_%");
          setBatchNumber(String((count ?? 0) + 1));
        };
        fetchNextNumber();
        setName(prefill?.name || "");
        setStyle(prefill?.style || "");
        setOriginalGravity("1.050");
        setFinalGravity("1.010");
        setVolumeL("");
        setStatus("Jäsning");
        setOriginalStatus("Jäsning");
        setSgData([]);
        setSelectedEndPointIndex("");
        setLabelImageUrl(prefill?.label_image_url || null);
        setDescription(prefill?.description || "");
        setLinkedPillId(null);
        setRecipe(emptyRecipe());
        setRawRecipe({});

        // pillCompensation removed
        // Default to now for new brews
        const now = new Date();
        const localDateTime = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 16);
        setFermentationStart(localDateTime);
      }
    }
  }, [open, editBrew]);

  const handleLabelUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      toast({
        title: "Fel",
        description: "Endast bildfiler är tillåtna",
        variant: "destructive",
      });
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      toast({
        title: "Fel",
        description: "Bilden får inte vara större än 5MB",
        variant: "destructive",
      });
      return;
    }

    try {
      setUploadingLabel(true);

      // Generate unique filename
      const fileExt = file.name.split('.').pop();
      const fileName = `${Date.now()}_${Math.random().toString(36).substring(2, 9)}.${fileExt}`;
      const filePath = `labels/${fileName}`;

      // Upload to Supabase storage
      const { error: uploadError } = await supabase.storage
        .from('brew-labels')
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      // Get public URL
      const { data: { publicUrl } } = supabase.storage
        .from('brew-labels')
        .getPublicUrl(filePath);

      setLabelImageUrl(publicUrl);
      toast({
        title: "Etikett uppladdad!",
        description: "Bilden har sparats",
      });
    } catch (error) {
      console.error("Error uploading label:", error);
      toast({
        title: "Fel",
        description: "Kunde inte ladda upp etiketten",
        variant: "destructive",
      });
    } finally {
      setUploadingLabel(false);
      // Reset file input
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleRemoveLabel = async () => {
    if (labelImageUrl) {
      // Extract path from URL for deletion
      try {
        const urlParts = labelImageUrl.split('/brew-labels/');
        if (urlParts.length > 1) {
          const path = urlParts[1];
          await supabase.storage.from('brew-labels').remove([path]);
        }
      } catch (error) {
        console.error("Error removing label from storage:", error);
      }
    }
    setLabelImageUrl(null);
  };

  const handleSave = async () => {
    if (!name.trim()) {
      toast({
        title: "Fel",
        description: "Namn krävs",
        variant: "destructive",
      });
      return;
    }

    const og = parseFloat(originalGravity);
    const fg = parseFloat(finalGravity);

    if (isNaN(og) || og < 1.0 || og > 1.2) {
      toast({
        title: "Fel",
        description: "OG måste vara mellan 1.000 och 1.200",
        variant: "destructive",
      });
      return;
    }

    if (isNaN(fg) || fg < 1.0 || fg > 1.2) {
      toast({
        title: "Fel",
        description: "FG måste vara mellan 1.000 och 1.200",
        variant: "destructive",
      });
      return;
    }

    try {
      setSaving(true);

      // Calculate ABV: (OG - FG) * 131.25
      const abv = Math.round((og - fg) * 131.25 * 10) / 10;

      // Calculate attenuation: ((OG - FG) / (OG - 1)) * 100
      const attenuation = Math.round(((og - fg) / (og - 1)) * 100);

      // Parse fermentation start date
      const fermStart = fermentationStart ? new Date(fermentationStart).toISOString() : null;

      if (isEditMode && editBrew) {
        // Läs om receptet precis innan skrivning så fält som kommit efter
        // sidladdningen (profile_id, profile_request m.fl.) inte raderas.
        const { data: currentBrew } = await supabase
          .from('brew_readings').select('recipe').eq('id', editBrew.id).maybeSingle();
        const latestRecipe = (currentBrew?.recipe && typeof currentBrew.recipe === 'object' && !Array.isArray(currentBrew.recipe))
          ? currentBrew.recipe as Record<string, unknown>
          : rawRecipe;

        // Prepare update data
        const updateData: Record<string, unknown> = {
          name: name.trim(),
          style: style.trim() || "Custom",
          batch_number: batchNumber.trim() || "1",
          original_gravity: og,
          final_gravity: fg,
          volume_l: volumeL.trim() ? parseFloat(volumeL) : null,
          attenuation: attenuation,
          abv: abv,
          status: status,
          fermentation_start: fermStart,
          label_image_url: labelImageUrl,
          description: description.trim() || null,
          linked_pill_id: linkedPillId,
          linked_controller_id: resolvedControllerId,
          pill_compensation: true, // legacy field, kept for backward compat
          recipe: { ...latestRecipe, ...recipe } as unknown as never,
        };

        // If leaving fermentation and user selected an endpoint, trim snapshots
        if (isLeavingFermentation && selectedEndPointIndex !== "") {
          const endIndex = parseInt(selectedEndPointIndex, 10);
          const keepUntilDate = sgData[endIndex]?.date;
          
          // Update current_sg to the last kept point's value
          const lastPoint = sgData[endIndex];
          const lastSgValue = lastPoint?.sg ?? lastPoint?.value;
          if (lastSgValue !== undefined) {
            updateData.current_sg = lastSgValue;
          }

          // Delete snapshots after the selected endpoint
          if (keepUntilDate) {
            const { error: snapError } = await supabase
              .from('brew_data_snapshots')
              .delete()
              .eq('brew_id', editBrew.id)
              .gt('recorded_at', keepUntilDate);
            if (snapError) console.error('Error trimming snapshots:', snapError);
            else console.log(`Trimmed snapshots after ${keepUntilDate}`);
          }
        }

        // If fermentation_start changed, check if there are points to remove
        const fermStartChanged = fermStart && editBrew.fermentation_start 
          ? new Date(fermStart).getTime() !== new Date(editBrew.fermentation_start).getTime()
          : fermStart !== editBrew.fermentation_start;
          
        if (fermStart && fermStartChanged) {
          // Check how many brew_data_snapshots would be affected
          const { count: snapshotCount } = await supabase
            .from('brew_data_snapshots')
            .select('id', { count: 'exact', head: true })
            .eq('brew_id', editBrew.id)
            .lt('recorded_at', fermStart);

          if ((snapshotCount ?? 0) > 0) {
            // Show confirmation dialog and pause save
            const result = await new Promise<'confirm' | 'skip'>((resolve) => {
              setPendingTrimConfirm({
                count: 0,
                snapshotCount: snapshotCount ?? 0,
                onConfirm: async () => {
                  resolve('confirm');
                  setPendingTrimConfirm(null);
                },
                onSkip: async () => {
                  resolve('skip');
                  setPendingTrimConfirm(null);
                },
              });
            });

            if (result === 'confirm') {
              const { error: snapError } = await supabase
                .from('brew_data_snapshots')
                .delete()
                .eq('brew_id', editBrew.id)
                .lt('recorded_at', fermStart);
              if (snapError) console.error('Error deleting snapshots:', snapError);
              else console.log(`Deleted ${snapshotCount} snapshots before fermentation start`);
            }
          }
        }

        // Update existing brew
        const { error: updateError } = await supabase
          .from("brew_readings")
          .update(updateData as never)
          .eq("id", editBrew.id);

        if (updateError) throw updateError;

        const trimMessage = isLeavingFermentation && selectedEndPointIndex !== "" 
          ? ` (${sgData.length - parseInt(selectedEndPointIndex, 10) - 1} mätpunkter borttagna)`
          : "";

        toast({
          title: "Öl uppdaterad!",
          description: `${name} har sparats${trimMessage}`,
        });
      } else {
        // Generate a unique batch_id for custom brews
        const customBatchId = `custom_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

        // Insert into brew_readings
        const { error: insertError } = await supabase
          .from("brew_readings")
          .insert([{
            batch_id: customBatchId,
            name: name.trim(),
            style: style.trim() || "Custom",
            batch_number: batchNumber.trim() || "1",
            status: status,
            original_gravity: og,
            final_gravity: fg,
            volume_l: volumeL.trim() ? parseFloat(volumeL) : null,
            current_sg: og,
            current_temp: 20,
            attenuation: 0,
            abv: 0,
            fermentation_start: fermStart,
            label_image_url: labelImageUrl,
            description: description.trim() || null,
            linked_pill_id: linkedPillId,
            linked_controller_id: resolvedControllerId,
            pill_compensation: true, // legacy field
            recipe: { ...rawRecipe, ...recipe },
          } as never]);

        if (insertError) throw insertError;

        toast({
          title: "Öl skapad!",
          description: `${name} har lagts till`,
        });
      }

      onBrewSaved();
      onOpenChange(false);
    } catch (error) {
      console.error("Error saving custom brew:", error);
      toast({
        title: "Fel",
        description: isEditMode ? "Kunde inte uppdatera ölen" : "Kunde inte skapa ölen",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
    <AlertDialog open={!!pendingTrimConfirm} onOpenChange={(open) => { if (!open) pendingTrimConfirm?.onSkip(); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Ta bort mätpunkter?</AlertDialogTitle>
          <AlertDialogDescription>
            {pendingTrimConfirm && (() => {
              const parts: string[] = [];
              if (pendingTrimConfirm.count > 0) parts.push(`${pendingTrimConfirm.count} SG-mätpunkt${pendingTrimConfirm.count !== 1 ? 'er' : ''}`);
              if (pendingTrimConfirm.snapshotCount > 0) parts.push(`${pendingTrimConfirm.snapshotCount} diagram-snapshot${pendingTrimConfirm.snapshotCount !== 1 ? 's' : ''}`);
              return `Det finns ${parts.join(' och ')} före den nya jäsningsstarten. Vill du ta bort dem?`;
            })()}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => pendingTrimConfirm?.onSkip()}>Behåll</AlertDialogCancel>
          <AlertDialogAction onClick={() => pendingTrimConfirm?.onConfirm()} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Ta bort</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[640px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEditMode ? "Redigera öl" : "Skapa egen öl"}</DialogTitle>
          <DialogDescription>
            {isEditMode
              ? "Ändra uppgifter för din bryggning"
              : "Lägg till en egen bryggning"}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-4">
          <div className="grid gap-2">
            <Label htmlFor="name">Namn *</Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Min IPA"
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="style">Stil</Label>
            <Input
              id="style"
              value={style}
              onChange={(e) => setStyle(e.target.value)}
              placeholder="Ex: American IPA"
            />
          </div>

          {/* Batch number is auto-generated for new brews, hidden */}
          {isEditMode && (
            <div className="grid gap-2">
              <Label htmlFor="batchNumber">Eget nummer</Label>
              <Input
                id="batchNumber"
                value={batchNumber}
                disabled
                className="opacity-60"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label htmlFor="og">Original Gravity (OG)</Label>
              <Input
                id="og"
                type="number"
                step="0.001"
                min="1.000"
                max="1.200"
                value={originalGravity}
                onChange={(e) => setOriginalGravity(e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="fg">Final Gravity (FG)</Label>
              <Input
                id="fg"
                type="number"
                step="0.001"
                min="1.000"
                max="1.200"
                value={finalGravity}
                onChange={(e) => setFinalGravity(e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="volume">Volym (liter)</Label>
              <Input
                id="volume"
                type="number"
                step="1"
                min="1"
                value={volumeL}
                onChange={(e) => setVolumeL(e.target.value)}
              />
            </div>
          </div>

          {status !== "Planering" && status !== "Bryggning" && (
            <div className="grid gap-2">
              <Label htmlFor="fermentationStart">Jäsningsstart</Label>
              <Input
                id="fermentationStart"
                type="datetime-local"
                value={fermentationStart}
                onChange={(e) => setFermentationStart(e.target.value)}
              />
            </div>
          )}

          <div className="grid gap-2">
            <Label>Status</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger>
                <SelectValue placeholder="Välj status" />
              </SelectTrigger>
              <SelectContent>
                {statusOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Pill / Controller linking — only relevant from Jäsning onward */}
          {pills.length > 0 && status !== "Planering" && status !== "Bryggning" && (
            <div className="grid gap-2">
              <Label>Kopplad RAPT Pill</Label>
              <Select
                value={linkedPillId || "none"}
                onValueChange={(v) => setLinkedPillId(v === "none" ? null : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Välj pill..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Ingen koppling</SelectItem>
                  {pills.map((pill) => (
                    <SelectItem key={pill.pill_id} value={pill.pill_id}>
                      <span className="flex items-center gap-2">
                        <span
                          className="inline-block h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: pill.color || 'hsl(var(--muted-foreground))' }}
                        />
                        {pill.name}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {resolvedControllerName && (
                <p className="text-xs text-muted-foreground">
                  → Kopplad till controller: <span className="font-medium">{resolvedControllerName}</span>
                </p>
              )}
            </div>
          )}

          {/* Show endpoint selector when leaving fermentation status */}
          {isLeavingFermentation && sgDataOptions.length > 0 && (
            <div className="grid gap-2 p-3 rounded-lg border border-primary/30 bg-primary/10">
              <Label className="text-primary">Sista mätpunkt vid jäsningsslut</Label>
              <p className="text-xs text-muted-foreground mb-2">
                Välj sista riktiga mätpunkten. Alla punkter efter tas bort.
              </p>
              <Select 
                value={selectedEndPointIndex} 
                onValueChange={setSelectedEndPointIndex}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Välj sista mätpunkt" />
                </SelectTrigger>
                <SelectContent>
                  {sgDataOptions.map((option) => (
                    <SelectItem key={option.index} value={option.index.toString()}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedEndPointIndex !== "" && (
                <p className="text-xs text-muted-foreground">
                  {sgData.length - parseInt(selectedEndPointIndex, 10) - 1} mätpunkter kommer att tas bort
                </p>
              )}
            </div>
          )}




          {/* Label Image Upload */}
          <div className="grid gap-2">
            <Label>Öl-etikett</Label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleLabelUpload}
              className="hidden"
            />
            {labelImageUrl ? (
              <div className="relative group">
                <img
                  src={labelImageUrl}
                  alt="Öl-etikett"
                  className="w-full h-32 object-contain rounded-lg border bg-muted/50"
                />
                <Button
                  type="button"
                  variant="destructive"
                  size="icon"
                  className="absolute top-2 right-2 h-7 w-7 opacity-0 group-hover:opacity-100 transition-opacity"
                  onClick={handleRemoveLabel}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                variant="outline"
                className="h-24 border-dashed flex flex-col gap-2"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingLabel}
              >
                {uploadingLabel ? (
                  <>
                    <Loader2 className="h-6 w-6 animate-spin" />
                    <span className="text-sm">Laddar upp...</span>
                  </>
                ) : (
                  <>
                    <ImageIcon className="h-6 w-6 text-muted-foreground" />
                    <span className="text-sm text-muted-foreground">
                      Klicka för att ladda upp etikett
                    </span>
                  </>
                )}
              </Button>
            )}
          </div>

          {/* Description */}
          <div className="grid gap-2">
            <Label htmlFor="description">Beskrivning</Label>
            <Textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="En poetisk beskrivning av ölet..."
              rows={4}
              className="resize-none"
            />
          </div>

          {/* Recipe */}
          <RecipeEditor value={recipe} onChange={setRecipe} />
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Avbryt
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {isEditMode ? "Sparar..." : "Skapar..."}
              </>
            ) : isEditMode ? (
              "Spara ändringar"
            ) : (
              "Skapa öl"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
}
