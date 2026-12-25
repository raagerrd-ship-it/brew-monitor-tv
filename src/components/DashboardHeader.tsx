import { Logo } from "./Logo";
import { isLocked } from "@/lib/motion-lock";
import { NotificationBell } from "./NotificationBell";
import { Clock } from "./Clock";
import { RollingNumber } from "./RollingNumber";
import { SonosWidget } from "./sonos/SonosWidget";
import { memo, useState, useEffect, useMemo, useCallback, useLayoutEffect, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Settings, Pill, AirVent, LogOut, RefreshCw, WifiOff, Timer, Snowflake, AlertTriangle, Info, Menu, Cpu, Hand, Power, RotateCcw, Droplets } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AlarmTimerDialog } from "./AlarmTimerDialog";
import { useAlarmTimer } from "@/contexts/AlarmTimerContext";

import { useIsMobile } from "@/hooks/use-mobile";
import { useTvMode } from "@/contexts/TvModeContext";
import { TempController } from "@/types/brew";
import { DEFAULT_DEVICE_COLOR } from "@/lib/brew-utils";
import { supabase } from "@/integrations/supabase/client";
import { subscribeSyncSettings } from "@/lib/sync-settings-store";
import { useRaptBarData } from "@/hooks/use-rapt-bar-data";
import { RaptControllerDialog } from "./RaptControllerDialog";
import { HeaderIconButton } from "./header/HeaderIconButton";
import { RelayIcon } from "./header/RelayIcon";
import { isBatteryStale, batteryAgeLabel } from "@/lib/battery-age";
import { useToast } from "@/hooks/use-toast";
import { useCleaningChecklist } from "@/hooks/use-cleaning-checklist";
import { useChillerAlerts } from "@/hooks/use-chiller-session";
import { watchBadge } from "@/lib/chiller-session";

function PiMenuItem() {
  const [lastHeartbeat, setLastHeartbeat] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      const { data } = await supabase
        .from("pi_live_state")
        .select("last_heartbeat")
        .order("last_heartbeat", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!mounted) return;
      setLastHeartbeat(data?.last_heartbeat ?? null);
      setNow(Date.now());
    };
    load();
    const iv = setInterval(load, 30000);
    const tick = setInterval(() => { if (!isLocked()) setNow(Date.now()); }, 15000);
    return () => {
      mounted = false;
      clearInterval(iv);
      clearInterval(tick);
    };
  }, []);

  const ageSec = lastHeartbeat ? Math.max(0, (now - new Date(lastHeartbeat).getTime()) / 1000) : Infinity;
  const online = ageSec < 300;
  const lastSeen = !lastHeartbeat
    ? "Ingen telemetri mottagen"
    : ageSec < 60
      ? `Senast sedd för ${Math.round(ageSec)} sek sedan`
      : `Senast sedd för ${Math.floor(ageSec / 60)} min sedan`;

  return (
    <div className="mx-1 mb-1 flex min-w-[232px] items-center gap-3 rounded-md border border-border/60 bg-muted/35 px-3 py-2.5">
      <span className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-md border ${online ? "border-success/35 bg-success/10 text-success" : "border-destructive/35 bg-destructive/10 text-destructive"}`}>
        {online ? <Cpu className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}
        <span className={`absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-popover ${online ? "bg-success" : "bg-destructive"}`} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-4">
          <span className="text-sm font-semibold text-foreground">Raspberry Pi</span>
          <span className={`text-[10px] font-bold uppercase ${online ? "text-success" : "text-destructive"}`}>
            {online ? "Online" : "Offline"}
          </span>
        </span>
        <span className="mt-0.5 block text-[11px] text-muted-foreground">{lastSeen}</span>
      </span>
    </div>
  );
}

const HEADER_HEIGHT_DESKTOP = 60;
const HEADER_HEIGHT_TV = 60;
const HEADER_HEIGHT = HEADER_HEIGHT_DESKTOP;
export { HEADER_HEIGHT, HEADER_HEIGHT_TV, HEADER_HEIGHT_DESKTOP };

interface DashboardHeaderProps {
  hasAlbumArtBackground?: boolean;
  onLogout?: () => void;
  onRefresh?: () => void;
}

export function DashboardHeader({
  hasAlbumArtBackground = false,
  onLogout,
  onRefresh,
}: DashboardHeaderProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const isMobile = useIsMobile();
  const { isTvMode } = useTvMode();
  const { toast } = useToast();
  const { view: checklistView, setChecklist } = useCleaningChecklist();
  const isOnSettings = location.pathname === '/settings';

  // RAPT bar data — self-contained
  const { controllers, pills, piDisabled, piManual, activeSessions, relays } = useRaptBarData();

  // Keep the slot open until the content has finished fading out.
  const [sonosVisible, setSonosVisible] = useState(false);
  const [slotOpen, setSlotOpen] = useState(false);
  const handleSonosVisibility = useCallback((visible: boolean) => {
    if (visible) setSlotOpen(true);
    setSonosVisible(visible);
  }, []);

  useEffect(() => {
    if (sonosVisible || !slotOpen) return;
    const timer = setTimeout(() => setSlotOpen(false), 250);
    return () => clearTimeout(timer);
  }, [sonosVisible, slotOpen]);

  // Alarm/Timer dialog state
  const [alarmDialogOpen, setAlarmDialogOpen] = useState(false);
  const { entry: alarmEntry } = useAlarmTimer();

  // Controller dialog state
  const [selectedController, setSelectedController] = useState<TempController | null>(null);
  const [selectedControllerIsCooler, setSelectedControllerIsCooler] = useState(false);
  const [controllerDialogOpen, setControllerDialogOpen] = useState(false);
  const [coolerControllerId, setCoolerControllerId] = useState<string | null>(null);

  useEffect(() => {
    const loadCoolerController = async () => {
      const { data } = await supabase.from('rapt_temp_controllers').select('controller_id').eq('is_glycol_cooler', true).limit(1).maybeSingle();
      if (data?.controller_id) setCoolerControllerId(data.controller_id);
    };
    loadCoolerController();
  }, []);

  const handleControllerClick = useCallback((controller: TempController) => {
    setSelectedController(controller);
    setSelectedControllerIsCooler(coolerControllerId === controller.controller_id);
    setControllerDialogOpen(true);
  }, [coolerControllerId]);

  const handleRestartTv = useCallback(async () => {
    const { error } = await supabase
      .from('sync_settings')
      .update({ force_tv_refresh_at: new Date().toISOString() })
      .not('id', 'is', null);

    toast(error
      ? { title: "Kunde inte starta om TV:n", variant: "destructive" }
      : { title: "TV:n startas om inom kort" });
  }, [toast]);

  return (
    <>
      <div
        data-tv-entrance="header"
        className={`z-20 ${isMobile ? 'flex flex-col py-2 px-2 gap-2 fixed top-0 left-0 right-0 overflow-visible' : 'flex-shrink-0 flex items-stretch relative overflow-visible'}`}
        style={{
          height: isMobile ? 'auto' : `${HEADER_HEIGHT_DESKTOP}px`,
        }}
      >
        {/* Soft tint fade out below the header instead of a hard edge */}
        {isMobile && (
          <div
            aria-hidden
            className="absolute left-0 right-0 pointer-events-none"
            style={{
              top: 0,
              bottom: -40,
              zIndex: -1,
              background: 'linear-gradient(to bottom, hsl(var(--background) / 0.8) 0%, hsl(var(--background) / 0.8) calc(100% - 72px), hsl(var(--background) / 0.55) calc(100% - 48px), hsl(var(--background) / 0.2) calc(100% - 20px), transparent 100%)',
            }}
          />
        )}
        {!isMobile && isTvMode && (
          <div
            aria-hidden
            className="absolute left-0 right-0 pointer-events-none"
            style={{
              top: 0,
              bottom: -40,
              zIndex: -1,
              background: 'linear-gradient(to bottom, hsl(var(--background) / 0.8) 0%, hsl(var(--background) / 0.8) calc(100% - 48px), hsl(var(--background) / 0.55) calc(100% - 32px), hsl(var(--background) / 0.2) calc(100% - 16px), transparent 100%)',
            }}
          />
        )}
        {!isMobile && !isTvMode && (
          <div
            aria-hidden
            className="absolute left-0 right-0 pointer-events-none"
            style={{
              top: 0,
              zIndex: -1,
              height: `${HEADER_HEIGHT_DESKTOP + 28}px`,
              background: 'hsl(var(--background) / 0.22)',
              boxShadow: '0 4px 18px hsl(var(--background) / 0.35), inset 0 1px 0 hsl(0 0% 100% / 0.08)',
              WebkitMaskImage: `linear-gradient(to bottom, black 0%, black ${HEADER_HEIGHT_DESKTOP - 12}px, transparent 100%)`,
              maskImage: `linear-gradient(to bottom, black 0%, black ${HEADER_HEIGHT_DESKTOP - 12}px, transparent 100%)`,
            }}
          />
        )}
        {/* Mobile: Logo row with settings */}
        {isMobile ? (
          <div className="flex items-center justify-between w-full">
            <div className="cursor-pointer" onClick={() => navigate('/')}>
              <Logo />
            </div>
            <div className="flex items-center gap-1">
              {onRefresh && !isOnSettings && (
                <HeaderIconButton
                  icon={<RefreshCw />}
                  label="Uppdatera"
                  onClick={onRefresh}
                />
              )}
              <HeaderIconButton
                icon={<Timer />}
                label="Timer / alarm"
                onClick={() => setAlarmDialogOpen(true)}
                active={!!(alarmEntry && !alarmEntry.fired)}
                dotColor={
                  alarmEntry && !alarmEntry.fired
                    ? "hsl(var(--primary))"
                    : undefined
                }
              />
              <NotificationBell />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <div>
                    <HeaderIconButton
                      icon={<Droplets />}
                      label="Rengöringschecklista"
                      active={!!checklistView}
                    />
                  </div>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    onClick={() => setChecklist(checklistView === 'brewhouse' ? null : 'brewhouse')}
                  >
                    <Droplets className={`mr-2 h-4 w-4 ${checklistView === 'brewhouse' ? 'text-primary' : ''}`} />
                    {checklistView === 'brewhouse' ? 'Dölj bryggverksrengöring' : 'Visa bryggverksrengöring'}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => setChecklist(checklistView === 'vessels' ? null : 'vessels')}
                  >
                    <Droplets className={`mr-2 h-4 w-4 ${checklistView === 'vessels' ? 'text-primary' : ''}`} />
                    {checklistView === 'vessels' ? 'Dölj fat- & jäskärlsrengöring' : 'Visa fat- & jäskärlsrengöring'}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <HeaderIconButton
                icon={<Settings />}
                label="Inställningar"
                onClick={() => navigate('/settings')}
                active={isOnSettings}
              />
            </div>
          </div>
        ) : null}

        {/* RAPT Section - Mobile */}
        {isMobile && controllers.length > 0 && (
          <RaptControllerBar controllers={controllers} pills={pills} piDisabled={piDisabled} piManual={piManual} activeSessions={activeSessions} relays={relays} onControllerClick={handleControllerClick} isMobile={true} isTvMode={isTvMode} compact={slotOpen} />
        )}

        {/* Desktop: controllers left, Sonos center, actions + clock right */}
        {!isMobile && (
          <>
            <div className="flex items-stretch flex-1 min-w-0 overflow-hidden">
              {controllers.length > 0 && (
                <RaptControllerBar controllers={controllers} pills={pills} piDisabled={piDisabled} piManual={piManual} activeSessions={activeSessions} relays={relays} onControllerClick={handleControllerClick} isMobile={false} isTvMode={isTvMode} compact={slotOpen} />
              )}
            </div>

            <div
              className={`flex items-stretch justify-center min-w-0 overflow-hidden border-l border-border/40 bg-muted/10 ${isTvMode && slotOpen ? 'flex-1' : ''}`}
              style={{
                cursor: isTvMode ? 'default' : 'pointer',
                maxWidth: isTvMode ? (slotOpen ? '300px' : '0px') : (slotOpen ? '180px' : '0px'),
              }}
              onClick={isTvMode ? undefined : () => navigate('/')}
            >
              <div
                className="flex min-w-0 flex-1 items-stretch"
                style={{
                  transform: sonosVisible ? 'translateX(0)' : 'translateX(40px)',
                  opacity: sonosVisible ? 1 : 0,
                  transition: `transform ${sonosVisible ? 400 : 250}ms cubic-bezier(0.2, 0, 0, 1), opacity ${sonosVisible ? 400 : 250}ms cubic-bezier(0.2, 0, 0, 1)`,
                }}
              >
                <SonosWidget isMobile={false} isTvMode={isTvMode} variant="header" onVisibilityChange={handleSonosVisibility} />
              </div>
            </div>

            <div className="flex items-center gap-1 flex-shrink-0 self-stretch border-l border-border/40 px-4">
              {!isTvMode && <NotificationBell />}

              {!isTvMode && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <div>
                      <HeaderIconButton
                        icon={<Menu />}
                        label="Meny"
                        active={isOnSettings || !!(alarmEntry && !alarmEntry.fired)}
                        dotColor={
                          alarmEntry && !alarmEntry.fired
                            ? "hsl(var(--primary))"
                            : undefined
                        }
                      />
                    </div>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <PiMenuItem />
                    <DropdownMenuItem onClick={() => setAlarmDialogOpen(true)}>
                      <Timer className="mr-2 h-4 w-4" />
                      Timer / alarm
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => setChecklist(checklistView === 'brewhouse' ? null : 'brewhouse')}
                    >
                      <Droplets className={`mr-2 h-4 w-4 ${checklistView === 'brewhouse' ? 'text-primary' : ''}`} />
                      {checklistView === 'brewhouse' ? 'Dölj bryggverksrengöring' : 'Visa bryggverksrengöring'}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => setChecklist(checklistView === 'vessels' ? null : 'vessels')}
                    >
                      <Droplets className={`mr-2 h-4 w-4 ${checklistView === 'vessels' ? 'text-primary' : ''}`} />
                      {checklistView === 'vessels' ? 'Dölj fat- & jäskärlsrengöring' : 'Visa fat- & jäskärlsrengöring'}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={handleRestartTv}>
                      <RotateCcw className="mr-2 h-4 w-4" />
                      Starta om TV
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => navigate('/settings')}>
                      <Settings className="mr-2 h-4 w-4" />
                      Inställningar
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}

              {!isTvMode && <div className="self-stretch w-px mx-2 flex-shrink-0 bg-border/40" />}
              <Clock />
            </div>
          </>
        )}
      </div>

      {/* Alarm/Timer dialog */}
      <AlarmTimerDialog open={alarmDialogOpen} onOpenChange={setAlarmDialogOpen} />

      {/* Controller dialog — owned by header */}
      {selectedController && (
        <RaptControllerDialog
          controller={selectedController}
          open={controllerDialogOpen}
          onOpenChange={setControllerDialogOpen}
          isCooler={selectedControllerIsCooler}
          controllerColor={pills.find(p => p.pill_id === selectedController.linked_pill_id)?.color || undefined}
        />
      )}
    </>
  );
}

// Extracted sub-component for RAPT controller bar
interface RaptControllerBarProps {
  controllers: TempController[];
  pills: {
    pill_id: string;
    color: string;
    name: string;
    battery_level: number;
    last_update: string | null;
  }[];
  onControllerClick: (controller: TempController) => void;
  isMobile: boolean;
  isTvMode?: boolean;
  piDisabled?: Record<string, boolean>;
  piManual?: Record<string, boolean>;
  activeSessions?: Record<string, boolean>;
  compact?: boolean;
  relays?: Record<string, { cooling: boolean | null; heating: boolean | null }>;
}

// Helper to format duration like "3t 24m"
function formatDuration(ms: number): string {
  const totalMinutes = Math.floor(ms / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) return `${hours}t ${minutes}m`;
  return `${minutes}m`;
}

// Helper to format time like "08:01"
function formatTime(date: Date): string {
  return date.toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' });
}

export const RaptControllerBar = memo(function RaptControllerBar({
  controllers,
  pills,
  onControllerClick,
  isMobile,
  isTvMode = false,
  piDisabled = {},
  piManual = {},
  activeSessions = {},
  compact = false,
  relays = {},
}: RaptControllerBarProps) {
  const [now, setNow] = useState(() => Date.now());
  const [staleThresholdMin, setStaleThresholdMin] = useState(31);
  const [pillStaleMin, setPillStaleMin] = useState(5);
  const [probeStaleMin, setProbeStaleMin] = useState(31);
  const chillerAlerts = useChillerAlerts();
  const watch = watchBadge(chillerAlerts, Date.now());
  const tileRefs = useRef(new Map<string, HTMLDivElement>());
  const tileLefts = useRef(new Map<string, number>());
  const previousCompact = useRef(compact);
  // Mät bara när compact växlar (eller tanklistan ändras), inte vid varje mätvärde
  const controllerIdsKey = controllers.map(c => c.controller_id).join(',');

  useLayoutEffect(() => {
    if (!isTvMode || isMobile) return;
    const changed = previousCompact.current !== compact;
    const nextLefts = new Map<string, number>();
    tileRefs.current.forEach((el, id) => {
      const left = el.getBoundingClientRect().left;
      nextLefts.set(id, left);
      const oldLeft = tileLefts.current.get(id);
      if (changed && oldLeft !== undefined && Math.abs(oldLeft - left) > 0.5) {
        el.getAnimations().forEach((animation) => animation.cancel());
        el.animate(
          [{ transform: `translateX(${oldLeft - left}px)` }, { transform: 'none' }],
          { duration: 400, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
        );
      }
    });
    tileLefts.current = nextLefts;
    previousCompact.current = compact;
  }, [compact, controllerIdsKey, isTvMode, isMobile]);

  // Find the most recent last_update across all controllers
  const latestUpdate = useMemo(() => {
    let latest: Date | null = null;
    for (const c of controllers) {
      if (c.last_update) {
        const d = new Date(c.last_update);
        if (!latest || d > latest) latest = d;
      }
    }
    return latest;
  }, [controllers]);

  const staleMinutes = latestUpdate ? (now - latestUpdate.getTime()) / 60000 : 0;
  const isStale = staleMinutes > staleThresholdMin;

  // Load sensor freshness thresholds. Controller data now comes from the Pi.
  useEffect(() => {
    return subscribeSyncSettings((data) => {
      const syncIntervalSec = (data as any).rapt_sync_interval ?? 300;
      const thresholdMin = Math.max(31, Math.round((syncIntervalSec * 2) / 60) + 20);
      setStaleThresholdMin(thresholdMin);
      setPillStaleMin(Number((data as any).pill_stale_threshold_min ?? 5));
      setProbeStaleMin(Number((data as any).probe_stale_threshold_min ?? 31));
    });
  }, []);

  // Tick every 30s to keep duration updated
  useEffect(() => {
    const interval = setInterval(() => { if (!isLocked()) setNow(Date.now()); }, 30000);
    return () => clearInterval(interval);
  }, []);

  return (
      <div className="w-full">
      <div className="relative w-full">
        <div className={`flex items-stretch justify-start gap-0 scrollbar-hide w-full h-full ${isMobile ? 'overflow-x-auto' : ''}`} style={{
          background: 'transparent',
          WebkitOverflowScrolling: isMobile ? 'touch' : undefined,
        }}>
          {/* RAPT API status indicator — stale data (no updates at all) */}
          {isStale && latestUpdate && (
            <>
              <div className="flex items-center gap-1.5 flex-shrink-0 pr-1" title={`RAPT API svarar inte sedan ${formatTime(latestUpdate)}. Senaste data är ${formatDuration(now - latestUpdate.getTime())} gammal.`}>
                <WifiOff className="w-3.5 h-3.5 text-destructive animate-pulse" />
                <span className="text-[11px] font-medium text-destructive whitespace-nowrap">
                  {formatTime(latestUpdate)}–{formatTime(new Date(now))} ({formatDuration(now - latestUpdate.getTime())})
                </span>
              </div>
              <div className="h-8 mx-1 w-px" style={{ background: 'hsl(0 40% 30%)' }} />
            </>
          )}
          {controllers.map((controller) => {
            const linkedPill = pills.find(p => p.pill_id === controller.linked_pill_id);
            const controllerColor = linkedPill?.color && linkedPill.color !== '#000000' ? linkedPill.color : DEFAULT_DEVICE_COLOR;
            
            return (() => {
                    const controllerStaleMin = controller.last_update ? (now - new Date(controller.last_update).getTime()) / 60000 : 0;
                    const isControllerStale = controllerStaleMin > staleThresholdMin || (isTvMode && !controller.last_update);
                    const batteryLevel = linkedPill ? Math.floor(linkedPill.battery_level) : 0;
                    const batteryStale = !!linkedPill && isBatteryStale(linkedPill.last_update);
                    const batteryColor = batteryStale
                      ? 'hsl(var(--muted-foreground))'
                      : batteryLevel < 20 ? 'hsl(0 70% 50%)' : controllerColor;
                    const pillAgeMin = linkedPill?.last_update
                      ? (now - new Date(linkedPill.last_update).getTime()) / 60000
                      : Infinity;
                    const probeStamp = (controller as any).current_temp_updated_at ?? controller.last_update;
                    const probeAgeMin = probeStamp
                      ? (now - new Date(probeStamp).getTime()) / 60000
                      : Infinity;
                    const pillStale = !!linkedPill && pillAgeMin > pillStaleMin;
                    const probeStale = controller.current_temp != null && probeAgeMin > probeStaleMin;
                    const pillWarn = pillStale || probeStale;
                    const pillTempVal = (controller as any).pill_temp != null ? Number((controller as any).pill_temp) : null;
                    const probeTempVal = controller.current_temp != null ? Number(controller.current_temp) : null;
                    const displayTemp = controller.actual_temp ?? (
                      pillTempVal != null && probeTempVal != null
                        ? (pillTempVal + probeTempVal) / 2
                        : (probeTempVal ?? pillTempVal)
                    );
                    const isCooler = controller.is_glycol_cooler;
                    const isOff = piDisabled[controller.controller_id] === true;
                    const isManual = piManual[controller.controller_id] === true;
                    const hasPill = !!linkedPill && !pillStale;
                    const pillActive = hasPill;
                    const probeActive = controller.current_temp != null && !probeStale;
                    const accent = isCooler ? 'hsl(200 70% 60%)' : controllerColor;
                    return (
                  <div
                    key={controller.id}
                    ref={isTvMode && !isMobile ? (el) => {
                      if (el) tileRefs.current.set(controller.id, el);
                      else tileRefs.current.delete(controller.id);
                    } : undefined}
                    className={`relative flex flex-col justify-center overflow-hidden flex-shrink-0 border-r border-border/40 bg-transparent ${isTvMode ? 'tv-tank-opacity' : 'cursor-pointer hover:bg-white/[0.03]'}`}
                    style={{
                      opacity: isTvMode && isOff && !isCooler ? 0.5 : 1,
                      flex: isMobile ? undefined : '1 1 0%',
                      width: isMobile
                        ? (isCooler ? (compact ? '118px' : '142px') : (compact ? '142px' : '172px'))
                        : undefined,
                      minWidth: isMobile
                        ? undefined
                        : (isCooler ? (compact ? '120px' : '150px') : (compact ? '150px' : '180px')),
                       height: isMobile ? (compact ? '48px' : '54px') : (isTvMode ? '60px' : (compact ? '52px' : '60px')),
                       padding: isMobile ? (compact ? '3px 10px 7px' : '4px 12px 8px') : (isTvMode ? '5px 18px 9px' : (compact ? '4px 14px 8px' : '5px 18px 9px')),
                    }}
                    onClick={isTvMode ? undefined : () => onControllerClick(controller)}
                    title={!isMobile && !isTvMode ? `${controller.name}\nInbyggd: ${controller.current_temp !== null ? controller.current_temp.toFixed(1) : '--'}°${controller.pill_temp !== null ? `\nPill: ${controller.pill_temp.toFixed(1)}°` : ''}\nMål: ${controller.target_temp !== null ? controller.target_temp.toFixed(1) : '--'}°${isControllerStale ? `\n\n⚠️ Ingen data på ${formatDuration(now - new Date(controller.last_update!).getTime())}` : ''}\n\nKlicka för att ändra inställningar` : undefined}
                  >
                    {/* Label row */}
                    <div className="flex items-center gap-2.5">
                      <span className="uppercase font-extrabold truncate" style={{
                        fontSize: isMobile ? '11px' : '12px',
                        letterSpacing: '0.15em',
                        color: accent,
                        opacity: 0.85,
                      }}>
                        {isCooler ? 'Glykol' : (linkedPill?.name || controller.name)}
                        {isCooler && watch && (
                          <span
                            className="tabular-nums"
                            style={{
                              marginLeft: '0.4em',
                              color: watch.tone === 'warning' ? 'hsl(var(--destructive))' : watch.tone === 'notice' ? 'hsl(38 92% 55%)' : 'hsl(142 70% 50%)',
                              opacity: watch.stale ? 0.5 : 1,
                            }}
                            title={isTvMode ? undefined : watch.title}
                          >
                            {watch.text}
                          </span>
                        )}
                      </span>
                      <span className="flex items-center gap-1.5 flex-shrink-0 -mt-[1px]" title={isOff ? `${controller.name} är avstängd` : isManual ? `${controller.name} har manuellt mål (profilen pausad)` : undefined}>
                        {isOff && (
                          <Power className="w-3 h-3 text-destructive" aria-label="Avstängd" />
                        )}
                        {isManual && !isOff && (
                          <Hand style={{
                            width: '0.75rem',
                            height: '0.75rem',
                            color: 'hsl(38 92% 55%)',
                            filter: 'drop-shadow(0 0 2px hsl(38 92% 55% / 0.4))',
                          }} />
                        )}
                        {isControllerStale && (
                          <WifiOff className="w-3 h-3 text-destructive animate-pulse" />
                        )}
                        {isCooler && chillerAlerts.warnings.length > 0 && (
                          <span className="inline-flex" title={chillerAlerts.warnings.join('\n')}>
                            <AlertTriangle className="w-3 h-3 text-destructive" aria-label="Glykolvarning" />
                          </span>
                        )}
                        {isCooler && chillerAlerts.warnings.length === 0 && chillerAlerts.notices.length > 0 && (
                          <span className="inline-flex" title={chillerAlerts.notices.join('\n')}>
                            <Info
                              className="w-3 h-3 flex-shrink-0"
                              style={{ color: 'hsl(38 92% 55%)', filter: 'drop-shadow(0 0 2px hsl(38 92% 55% / 0.35))' }}
                              aria-label="Glykolnotis"
                            />
                          </span>
                        )}
                        {!isControllerStale && pillWarn && (
                          <span
                            className="inline-flex"
                            title={[
                              pillStale ? `Pill: ${Math.round(pillAgeMin)} min sedan uppdatering (tröskel ${pillStaleMin} min)` : '',
                              probeStale ? `Probe: ${Math.round(probeAgeMin)} min sedan uppdatering (tröskel ${probeStaleMin} min)` : '',
                            ].filter(Boolean).join('\n')}
                          >
                            <AlertTriangle
                              className="w-3 h-3 flex-shrink-0"
                              style={{ color: 'hsl(38 92% 55%)', filter: 'drop-shadow(0 0 2px hsl(38 92% 55% / 0.35))' }}
                            />
                          </span>
                        )}
                        {isTvMode && !isControllerStale && (
                          <>
                            <RelayIcon on={relays[controller.controller_id]?.cooling} isTvMode={isTvMode} />
                            {!isCooler && <RelayIcon on={relays[controller.controller_id]?.heating} heat isTvMode={isTvMode} />}
                          </>
                        )}
                        {!isTvMode && !isControllerStale && isCooler && (
                          <Snowflake style={{ width: '0.75rem', height: '0.75rem', color: 'hsl(200 70% 60%)', filter: 'drop-shadow(0 0 2px hsl(200 70% 60% / 0.35))' }} />
                        )}
                        {!isControllerStale && !isCooler && (
                          <>
                            {(!isTvMode || !pillActive) && <Pill style={{
                              width: '0.75rem',
                              height: '0.75rem',
                              opacity: pillActive ? 1 : 0.15,
                              color: pillActive ? controllerColor : 'currentColor',
                              filter: pillActive ? `drop-shadow(0 0 2px ${controllerColor}60)` : 'none',
                            }} strokeWidth={2} />}
                            {(!isTvMode || !probeActive) && <AirVent style={{
                              width: '0.75rem',
                              height: '0.75rem',
                              opacity: probeActive ? 0.9 : 0.15,
                              color: probeActive ? controllerColor : 'currentColor',
                              filter: probeActive ? `drop-shadow(0 0 2px ${controllerColor}60)` : 'none',
                            }} />}
                          </>
                        )}
                      </span>
                    </div>

                    {/* Temp row */}
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-bold whitespace-nowrap" style={{
                        fontFamily: "'JetBrains Mono', monospace",
                        fontSize: isMobile ? '17px' : '23px',
                        lineHeight: 1.05,
                        letterSpacing: '-0.02em',
                        color: 'hsl(0 0% 96%)',
                        textShadow: isControllerStale ? 'none' : `0 0 10px ${accent}30`,
                      }}>
                         {displayTemp !== null ? <RollingNumber value={displayTemp} decimals={1} /> : '--'}
                        <span style={{ opacity: 0.55 }}>°</span>
                      </span>
                      {controller.target_temp !== null && (isCooler || isManual || (!isOff && activeSessions[controller.controller_id])) && (
                        <span className="whitespace-nowrap" style={{
                          fontFamily: "'JetBrains Mono', monospace",
                          fontSize: isMobile ? '13px' : '15px',
                          color: isManual && !isOff ? 'hsl(38 92% 55%)' : 'hsl(var(--muted-foreground))',
                          opacity: 0.95,
                          textShadow: isManual && !isOff ? '0 0 6px hsl(38 92% 55% / 0.3)' : undefined,
                        }}>
                           › <RollingNumber value={controller.target_temp} decimals={1} />°
                        </span>
                      )}
                    </div>

                    {/* Bottom accent bar — segmented battery indicator */}
                    <div
                      className="absolute bottom-0 left-0 right-0 flex"
                      title={batteryStale ? `Batteri ${batteryLevel}% · ${batteryAgeLabel(linkedPill?.last_update)} (gammal avläsning)` : undefined}
                      style={{
                        height: '3px',
                        gap: '2px',
                        padding: '0 2px',
                        background: `${accent}14`,
                        opacity: batteryStale ? 0.35 : 1,
                      }}
                    >
                      {linkedPill ? (
                        Array.from({ length: 10 }, (_, i) => i).map((i) => {
                          const filled = i < Math.round(batteryLevel / 10);
                          return (
                            <div
                              key={i}
                              className="flex-1 h-full"
                              style={{
                                background: isTvMode ? `${accent}26` : filled ? batteryColor : `${accent}26`,
                                boxShadow: !isTvMode && filled ? `0 0 8px ${batteryColor}80` : 'none',
                              }}
                            >
                              {isTvMode && <div className="tv-value-bar h-full w-full" style={{ transform: `scaleX(${Math.max(0, Math.min(1, batteryLevel / 10 - i))})`, background: batteryColor }} />}
                            </div>
                          );
                        })
                      ) : (
                        <div className="flex-1 h-full" style={{
                          background: isCooler ? `${accent}40` : `${accent}26`,
                          boxShadow: isCooler ? `0 0 8px ${accent}40` : 'none',
                        }} />
                      )}
                    </div>
                  </div>
                    );
                  })();
          })}
        </div>
      </div>
    </div>
  );
});
