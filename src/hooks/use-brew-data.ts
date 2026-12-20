import { formatStockholm } from '@/lib/stockholm-time';
import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { notifyBrewDay } from '@/hooks/use-brew-day';
import { notifyChiller } from '@/hooks/use-chiller-session';
import { externalSupabase } from '@/integrations/external-supabase/client';
import { useToast } from '@/hooks/use-toast';
import { BrewData, BrewEvent, PillData, TempController, FermentationSessionData } from '@/types/brew';
import { FermentationProfileStep } from '@/types/fermentation';
import { calculateFermentationRate, calculateFermentationTrend } from '@/lib/brew-utils';
import { useTvMode } from '@/contexts/TvModeContext';
import { setRaptBar, acquireRaptBarOwner } from '@/lib/rapt-bar-store';
import { tvDebug } from '@/lib/tv-debug-log';
import { KEG_STATUSES, selectTvBrewIds, freezeKegBrew, isTvVisibleBrewStatus } from '@/lib/tv-brew-selection';

type PiLiveRow = { controller_id: string; target_temp: number | null; enabled: boolean | null; target_source: string | null; cooling_relay_on: boolean | null; heating_relay_on: boolean | null };

interface UseBrewDataReturn {
  brews: BrewData[];
  pills: PillData[];
  controllers: TempController[];
  loading: boolean;
  updatedFields: Record<string, Record<string, boolean>>;
  isAuthenticated: boolean;
  loadBrews: () => Promise<void>;
  loadRaptData: () => Promise<void>;
  loadBrewEvents: () => Promise<void>;
}

// Preferred color order for sorting brews (matches physical vessel order)
const COLOR_SORT_ORDER = ['gul', 'gyllene', 'guld', 'golden', 'yellow', 'blå', 'blue', 'grön', 'green'];

function getColorSortIndex(name: string): number {
  const lower = name.toLowerCase();
  for (let i = 0; i < COLOR_SORT_ORDER.length; i++) {
    if (lower.includes(COLOR_SORT_ORDER[i])) {
      // Map to group index: gul-variants=0, blå-variants=1, grön-variants=2
      if (i <= 4) return 0; // gul/gyllene/guld/golden/yellow
      if (i <= 6) return 1; // blå/blue
      return 2;             // grön/green
    }
  }
  return 99; // No color match — sort last
}

// Helper function to sort brews by color order (Gul, Blå, Grön)
function sortBrewsByControllers(brews: BrewData[], controllers: TempController[]): BrewData[] {
  if (brews.length === 0) return brews;

  const controllerName = new Map(controllers.map(c => [c.controller_id, c.name || '']));

  // Prefer the linked controller's name (Gul/Blå/Grön = physical vessel order),
  // fall back to the brew name.
  const indexOf = (brew: BrewData) => {
    const linked = (brew as any).linked_controller_id as string | null | undefined;
    const viaController = linked ? getColorSortIndex(controllerName.get(linked) || '') : 99;
    return viaController !== 99 ? viaController : getColorSortIndex(brew.name);
  };

  return [...brews].sort((a, b) => Number(!!a.frozen) - Number(!!b.frozen) || indexOf(a) - indexOf(b));
}

export const SG_HISTORY_EVENT = 'sg-history-changed';
const sgHistorySeen = new Map<string, string>();

export function useBrewData(): UseBrewDataReturn {
  const [brews, setBrews] = useState<BrewData[]>([]);
  const [pills, setPills] = useState<PillData[]>([]);
  const [controllers, setControllers] = useState<TempController[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatedFields, setUpdatedFields] = useState<Record<string, Record<string, boolean>>>({});
  const [brewEvents, setBrewEvents] = useState<Record<string, BrewEvent[]>>({});
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [piLive, setPiLive] = useState<PiLiveRow[]>([]);
  const { toast } = useToast();
  const { isTvMode } = useTvMode();

  // Ref for realtime comparison
  const brewsRef = useRef<BrewData[]>([]);
  const dataChannelSubscribedRef = useRef(false);
  const controllersRef = useRef<TempController[]>([]);
  
  
  useEffect(() => {
    brewsRef.current = brews;
  }, [brews]);
  
  useEffect(() => {
    controllersRef.current = controllers;
  }, [controllers]);

  // Auth state — check both Lovable Cloud and external Supabase
  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session: cloudSession } } = await supabase.auth.getSession();
      const { data: { session: extSession } } = await externalSupabase.auth.getSession();
      setIsAuthenticated(!!cloudSession || !!extSession);
    };
    checkAuth();

    const { data: { subscription: cloudSub } } = supabase.auth.onAuthStateChange((_, session) => {
      if (session) setIsAuthenticated(true);
      else externalSupabase.auth.getSession().then(({ data: { session: ext } }) => setIsAuthenticated(!!ext));
    });

    const { data: { subscription: extSub } } = externalSupabase.auth.onAuthStateChange((_, session) => {
      if (session) setIsAuthenticated(true);
      else supabase.auth.getSession().then(({ data: { session: cloud } }) => setIsAuthenticated(!!cloud));
    });

    return () => {
      cloudSub.unsubscribe();
      extSub.unsubscribe();
    };
  }, []);

  // pillCompEnabled removed — givarval sker lokalt på Pi:n

  const loadBrewEvents = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('brew_events')
        .select('*')
        .order('event_date');

      if (error) throw error;

      const eventsByBrew: Record<string, BrewEvent[]> = {};
      (data || []).forEach((event: BrewEvent) => {
        if (!eventsByBrew[event.brew_id]) {
          eventsByBrew[event.brew_id] = [];
        }
        eventsByBrew[event.brew_id].push(event);
      });

      setBrewEvents(eventsByBrew);
    } catch (error) {
      console.error('Error loading brew events:', error);
    }
  }, []);

  // Internal function to load brews data (returns data instead of setting state)
  const loadBrewsInternal = useCallback(async (): Promise<BrewData[]> => {
    // Dashboarden visar exakt de bryggningar Pi:n rapporterar som aktiva
    // (fermentation_sessions skrivs av Pi-rollupen var 3:e minut).
    // Avslutad profil (Pi skickar profile: null) döljer inte ölet — det går
    // bara över i manuellt läge tills ölet arkiveras.
    const { data: piSessions, error: piSessionsError } = await supabase
      .from('fermentation_sessions')
      .select('brew_id')
      .in('status', ['running', 'paused', 'completed'])
      .not('brew_id', 'is', null);

    if (piSessionsError) throw piSessionsError;

    // Öl med status Jäsning visas alltid, även utan session — men bara om de
    // ligger på en tank (annars är det inskickade utkast utan mätdata).
    const { data: fermentingBrews, error: fermentingError } = await supabase
      .from('brew_readings')
      .select('id')
      .in('status', ['Jäsning', 'Fermenting'])
      .not('linked_controller_id', 'is', null);

    if (fermentingError) throw fermentingError;

    const { data: kegBrews, error: kegError } = await supabase
      .from('brew_readings').select('id').in('status', KEG_STATUSES)
      .order('created_at', { ascending: false });
    if (kegError) throw kegError;

    let activeBrewIds = [...new Set([
      ...(piSessions || []).map(s => s.brew_id as string),
      ...(fermentingBrews || []).map(b => b.id as string),
    ])];

    {
      if (activeBrewIds.length > 0) {
        const { data, error } = await supabase.from('brew_readings').select('id')
          .in('id', activeBrewIds).not('status', 'in', '("Arkiverad","Konditionering","Conditioning","Klar","Completed","Tappad på fat")');
        if (error) throw error;
        activeBrewIds = (data || []).map(b => b.id);
      }
      // Senaste ölet visas alltid på TV:n, även när tre bryggder redan fyller korten.
      const latestRes = await supabase.from('brew_readings').select('id, status')
        .order('created_at', { ascending: false }).limit(5);
      if (latestRes.error) throw latestRes.error;
      const latestBrew = (latestRes.data || []).find(b => isTvVisibleBrewStatus(b.status)) || null;
      activeBrewIds = selectTvBrewIds(activeBrewIds, latestBrew?.id || null, (kegBrews || []).map(b => b.id));

    }

    if (activeBrewIds.length === 0) {
      return [];
    }

    const HIDDEN_STATUSES = ['Arkiverad', 'Archived', 'Konditionering', 'Conditioning', 'Klar', 'Completed'];

    const [brewReadingsRes, eventsRes, sessionsRes, metricsRes] = await Promise.all([
      supabase
        .from('brew_readings')
        .select('*')
        .in('id', activeBrewIds)
        .not('status', 'in', `(${HIDDEN_STATUSES.map(s => `"${s}"`).join(',')})`)
        .order('created_at', { ascending: false }),
      supabase
        .from('brew_events')
        .select('*')
        .in('brew_id', activeBrewIds)
        .order('event_date'),
      supabase
        .from('fermentation_sessions')
        .select('id, brew_id, profile_id, controller_id, status, current_step_index, step_started_at, started_at, step_start_temp, ramp_triggered_at, step_progress')
        .in('brew_id', activeBrewIds)
        .in('status', ['running', 'paused']),
      supabase
        .from('brew_fermentation_metrics')
        .select('*')
        .in('brew_id', activeBrewIds),
    ]);

    if (brewReadingsRes.error) throw brewReadingsRes.error;

    // Build metrics map by brew_id
    const metricsMap = new Map<string, any>();
    (metricsRes.data || []).forEach((m: any) => {
      metricsMap.set(m.brew_id, m);
    });

    const brewReadings = brewReadingsRes.data;
    if (!brewReadings || brewReadings.length === 0) {
      return [];
    }

    // Get linked pill IDs for custom brews to fetch their last_update
    const linkedPillIds = brewReadings
      .filter((r: any) => r.linked_pill_id)
      .map((r: any) => r.linked_pill_id);
    
    // Fetch pill data for linked pills (to get last_update for custom brews)
    const pillsMap = new Map<string, { last_update: string | null }>();
    if (linkedPillIds.length > 0) {
      const { data: pillsData } = await supabase
        .from('rapt_pills')
        .select('pill_id, last_update')
        .in('pill_id', linkedPillIds);
      
      (pillsData || []).forEach((pill: any) => {
        pillsMap.set(pill.pill_id, { last_update: pill.last_update });
      });
    }

    // Fetch profiles and steps for active sessions
    const activeSessions = sessionsRes.data || [];
    const profileIds = [...new Set(activeSessions.map(s => s.profile_id))];
    const sessionControllerIds = [...new Set(activeSessions.map(s => s.controller_id))];
    
    const [profilesRes, stepsRes, sessionControllersRes] = await Promise.all([
      profileIds.length > 0 
        ? supabase.from('fermentation_profiles').select('*').in('id', profileIds)
        : Promise.resolve({ data: [] }),
      profileIds.length > 0 
        ? supabase.from('fermentation_profile_steps').select('*').in('profile_id', profileIds).order('step_order')
        : Promise.resolve({ data: [] }),
      sessionControllerIds.length > 0
        ? supabase.from('rapt_temp_controllers').select('controller_id, current_temp, pill_temp, actual_temp, target_temp, profile_target_temp').in('controller_id', sessionControllerIds)
        : Promise.resolve({ data: [] }),
    ]);

    const profilesMap = new Map((profilesRes.data || []).map((p: any) => [p.id, p]));
    const stepsMap = new Map<string, any[]>();
    (stepsRes.data || []).forEach((s: any) => {
      if (!stepsMap.has(s.profile_id)) stepsMap.set(s.profile_id, []);
      stepsMap.get(s.profile_id)!.push(s);
    });
    const sessionControllersMap = new Map((sessionControllersRes.data || []).map((c: any) => [c.controller_id, c]));

    // Build session data by brew_id
    const sessionsByBrewId = new Map<string, FermentationSessionData>();
    activeSessions.forEach(session => {
      // Bara pågående profiler ger sessionsvy — completed = manuellt läge.
      if (session.brew_id && (session.status === 'running' || session.status === 'paused')) {
        const profile = profilesMap.get(session.profile_id);
        const steps = stepsMap.get(session.profile_id) || [];
        const controller = sessionControllersMap.get(session.controller_id);
        sessionsByBrewId.set(session.brew_id, {
          id: session.id,
          profile_id: session.profile_id,
          controller_id: session.controller_id,
          status: session.status,
          current_step_index: session.current_step_index,
          step_started_at: session.step_started_at,
          started_at: session.started_at,
          step_start_temp: session.step_start_temp,
          ramp_triggered_at: session.ramp_triggered_at ?? null,
          step_progress: session.step_progress ?? null,
          profile_name: profile?.name || '',
          steps: steps.map((s: FermentationProfileStep) => ({
            id: s.id,
            step_type: s.step_type,
            target_temp: s.target_temp,
            duration_hours: s.duration_hours,
            ramp_type: s.ramp_type,
            gravity_stable_days: s.gravity_stable_days,
            target_sg: s.target_sg,
            sg_comparison: s.sg_comparison,
            step_order: s.step_order,
            attenuation_trigger: s.attenuation_trigger,
            activity_trigger: s.activity_trigger,
            temp_increase: s.temp_increase,
            gravity_threshold: s.gravity_threshold,
            min_ramp_hours: s.min_ramp_hours ?? null,
            ramp_curve: s.ramp_curve ?? null,
            notes: s.notes ?? null,
          })),
          controller_current_temp: (controller as any)?.actual_temp ?? controller?.current_temp ?? null,
          controller_pill_temp: controller?.pill_temp ?? null,
          controller_actual_temp: (controller as any)?.actual_temp ?? null,
          controller_target_temp: controller?.target_temp ?? null,
          controller_profile_target_temp: controller?.profile_target_temp ?? null,
        });
      }
    });

    // Group events by brew_id
    const eventsByBrewId: Record<string, BrewEvent[]> = {};
    (eventsRes.data || []).forEach((event: BrewEvent) => {
      if (!eventsByBrewId[event.brew_id]) {
        eventsByBrewId[event.brew_id] = [];
      }
      eventsByBrewId[event.brew_id].push(event);
    });

    // Batch-fetch recent overshoot adjustments for all linked controllers
    const allControllerIds = brewReadings
      .filter((r: any) => r.linked_controller_id)
      .map((r: any) => r.linked_controller_id);
    
    const overshootMap = new Map<string, { reason: string | null; original_target: number | null; pidReason: string | null; dutyPct: number | null; dutyMode: 'cooling' | 'heating' | null }>();
    if (allControllerIds.length > 0) {
      // Fetch duty cycle from fermentation_learnings (Pi-written)
      const uniqueIds = [...new Set(allControllerIds)] as string[];
      const { data: dutyData } = await supabase
        .from('fermentation_learnings')
        .select('controller_id, parameter_name, learned_value, last_updated_at')
        .in('controller_id', uniqueIds)
        .in('parameter_name', ['pid_last_duty', 'pid_current_mode']);

      // Build duty map directly from fermentation_learnings (reliable, no name-matching needed)
      const dutyByControllerId = new Map<string, { duty: number; mode: 'cooling' | 'heating' | null }>();
      if (dutyData) {
        const dutyMap = new Map<string, number>();
        const modeMap = new Map<string, number>();
        // Stale guard: Pi writes pid_last_duty every cycle when active.
        // If older than 15 min, controller is inactive — show 0% instead of stale value.
        const STALE_MS = 15 * 60 * 1000;
        const now = Date.now();
        for (const row of dutyData) {
          if (row.parameter_name === 'pid_last_duty') {
            const ageMs = row.last_updated_at ? now - new Date(row.last_updated_at).getTime() : Infinity;
            dutyMap.set(row.controller_id, ageMs > STALE_MS ? 0 : row.learned_value);
          }
          if (row.parameter_name === 'pid_current_mode') modeMap.set(row.controller_id, row.learned_value);
        }
        for (const cid of uniqueIds) {
          const duty = dutyMap.get(cid);
          if (duty !== undefined) {
            const modeVal = modeMap.get(cid);
            dutyByControllerId.set(cid, {
              duty: Math.round(duty),
              mode: modeVal === 1 ? 'heating' : modeVal === 2 ? 'cooling' : null,
            });
          }
        }
      }

      for (const cid of uniqueIds) {
        const dutyInfo = dutyByControllerId.get(cid);
        if (dutyInfo) {
          overshootMap.set(cid, {
            reason: null,
            original_target: null,
            pidReason: null,
            dutyPct: dutyInfo.duty,
            dutyMode: dutyInfo.mode,
          });
        }
      }
    }

    // Fetch SG data from snapshots (SSOT) for all brews
    const brewIds = brewReadings.map((r: any) => r.id);
    // Paginate — Supabase silently caps at 1000 rows. With many brews,
    // a single query would drop the newest snapshots and break the SG
    // stability calculation (latest reading would be a stale, higher value).
    const allSnapshots: Array<{ brew_id: string; recorded_at: string; sg: number | null; pill_temp: number | null; duty_pct: number | null; cooling_enabled: boolean | null }> = [];
    if (brewIds.length > 0) {
      const pageSize = 1000;
      let from = 0;
      while (true) {
        const { data: page } = await supabase
          .from('brew_data_snapshots')
          .select('brew_id, recorded_at, sg, pill_temp, duty_pct, cooling_enabled')
          .in('brew_id', brewIds)
          .order('recorded_at', { ascending: true })
          .range(from, from + pageSize - 1);
        if (!page || page.length === 0) break;
        allSnapshots.push(...page);
        if (page.length < pageSize) break;
        from += pageSize;
      }
    }

    // Diagrammet börjar 1 timme före pitch (fermentation_start) om värden finns.
    const chartCutoffByBrew = new Map<string, number>();
    for (const r of brewReadings as any[]) {
      if (r.fermentation_start) {
        chartCutoffByBrew.set(r.id, new Date(r.fermentation_start).getTime() - 60 * 60 * 1000);
      }
    }

    const snapshotsByBrew = new Map<string, Array<{ date: string; value: number; temp: number }>>();
    const latestDutyByBrew = new Map<string, { duty: number; mode: 'cooling' | 'heating' }>();
    for (const snap of allSnapshots) {
      if (snap.duty_pct != null) {
        latestDutyByBrew.set(snap.brew_id, {
          duty: Math.round(snap.duty_pct),
          mode: snap.cooling_enabled ? 'cooling' : 'heating',
        });
      }
      if (snap.sg == null) continue;
      const cutoff = chartCutoffByBrew.get(snap.brew_id);
      if (cutoff != null && new Date(snap.recorded_at).getTime() < cutoff) continue;
      const list = snapshotsByBrew.get(snap.brew_id) || [];
      list.push({ date: snap.recorded_at, value: snap.sg, temp: snap.pill_temp ?? 0 });
      snapshotsByBrew.set(snap.brew_id, list);
    }

    const mapped: BrewData[] = brewReadings.map((reading: any) => {
      const sgData = snapshotsByBrew.get(reading.id) || [];
      const snapshotDuty = latestDutyByBrew.get(reading.id);

      const fermentationRate = calculateFermentationRate(sgData);
      const fermentationTrend = calculateFermentationTrend(sgData);

      // For custom brews (with linked_pill_id), use pill's last_update if brew has no last_update
      let effectiveLastUpdate = reading.last_update;
      if (!effectiveLastUpdate && reading.linked_pill_id) {
        const linkedPill = pillsMap.get(reading.linked_pill_id);
        if (linkedPill?.last_update) {
          effectiveLastUpdate = linkedPill.last_update;
        }
      }

      return {
        id: reading.id,
        batch_id: reading.batch_id,
        share_id: reading.share_id || null,
        name: reading.name,
        style: reading.style,
        batchNumber: reading.batch_number,
        status: reading.status,
        currentSG: reading.current_sg,
        currentTemp: reading.current_temp,
        attenuation: reading.attenuation,
        abv: reading.abv,
        originalGravity: reading.original_gravity,
        finalGravity: reading.final_gravity,
        lastUpdate: effectiveLastUpdate
          ? formatStockholm(effectiveLastUpdate, {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })
          : 'Ingen data',
        lastUpdateRaw: effectiveLastUpdate,
        battery: reading.battery,
        sgData: sgData,
        fermentationRate:
          reading.status === 'Conditioning' || reading.status === 'Completed'
            ? 0
            : fermentationRate,
        coldcrashAcknowledged: reading.coldcrash_acknowledged ?? false,
        events: eventsByBrewId[reading.id] || [],
        linked_controller_id: reading.linked_controller_id || null,
        linked_pill_id: reading.linked_pill_id || null,
        pill_compensation: reading.pill_compensation ?? true,
        fermentationSession: sessionsByBrewId.get(reading.id) || null,
        label_image_url: reading.label_image_url || null,
        description: reading.description || null,
        recipe: (reading.recipe as any) || null,
        fermentationStart: reading.fermentation_start || null,
        fermentationEnd: reading.fermentation_end || null,
        overshootReason: reading.linked_controller_id 
          ? overshootMap.get(reading.linked_controller_id)?.reason ?? null 
          : null,
        originalTarget: reading.linked_controller_id 
          ? overshootMap.get(reading.linked_controller_id)?.original_target ?? null 
          : null,
        pidReason: reading.linked_controller_id
          ? overshootMap.get(reading.linked_controller_id)?.pidReason ?? null
          : null,
        dutyPct: reading.linked_controller_id
          ? snapshotDuty?.duty ?? overshootMap.get(reading.linked_controller_id)?.dutyPct ?? null
          : null,
        dutyMode: reading.linked_controller_id
          ? snapshotDuty?.mode ?? overshootMap.get(reading.linked_controller_id)?.dutyMode ?? null
          : null,
        fermentationTrend,
        fermentationMetrics: (() => {
          const m = metricsMap.get(reading.id);
          if (!m) return null;
          return {
            fermentation_phase: m.fermentation_phase,
            activity_score: m.activity_score != null ? Number(m.activity_score) : null,
            sg_rate_per_hour: Number(m.sg_rate_per_hour),
            eta_to_fg_hours: m.eta_to_fg_hours != null ? Number(m.eta_to_fg_hours) : null,
            peak_delta: Number(m.peak_delta),
            ready_to_crash: m.ready_to_crash,
          };
        })(),
      };
    });
    return mapped.map(b => KEG_STATUSES.includes(b.status)
      ? freezeKegBrew(b) : b).sort((a, b) => Number(!!a.frozen) - Number(!!b.frozen));
  }, [isTvMode]);

  // Internal function to load RAPT data (returns data instead of setting state)
  const loadRaptDataInternal = useCallback(async (): Promise<{ pills: PillData[], controllers: TempController[], piLive: PiLiveRow[] }> => {
    // Direct parallel queries instead of edge function
    const [selectedControllersRes, selectedPillsRes] = await Promise.all([
      supabase.from('selected_rapt_temp_controllers').select('controller_id').eq('is_visible', true).order('display_order'),
      supabase.from('selected_rapt_pills').select('pill_id').eq('is_visible', true).order('display_order'),
    ]);
    
    const controllerIds = selectedControllersRes.data?.map(s => s.controller_id) || [];
    const pillIds = selectedPillsRes.data?.map(s => s.pill_id) || [];
    
    const [controllersRes, pillsRes, piStateRes] = await Promise.all([
      controllerIds.length > 0 
        ? supabase.from('rapt_temp_controllers').select('*').in('controller_id', controllerIds)
        : Promise.resolve({ data: [] }),
      pillIds.length > 0
        ? supabase.from('rapt_pills').select('*').in('pill_id', pillIds) 
        : Promise.resolve({ data: [] }),
      supabase.from('pi_live_state').select('controller_id, target_temp, enabled, target_source, cooling_relay_on, heating_relay_on'),
    ]);
    
    // SSOT: Pi:ns aktuella måltemp (pi_live_state) gäller för Pi-styrda tankar
    const piTargets = (piStateRes.data || []) as PiLiveRow[];

    // Sort by display_order
    const sortedControllers = (controllersRes.data || [])
      .map((c: any) => {
        const pi = piTargets.find(p => c.controller_id?.startsWith(p.controller_id));
        return pi?.target_temp != null ? { ...c, profile_target_temp: pi.target_temp } : c;
      })
      .sort((a, b) => controllerIds.indexOf(a.controller_id) - controllerIds.indexOf(b.controller_id)) as TempController[];
    
    const sortedPills = (pillsRes.data || []).sort((a, b) =>
      pillIds.indexOf(a.pill_id) - pillIds.indexOf(b.pill_id)
    ) as PillData[];
    
    return { pills: sortedPills, controllers: sortedControllers, piLive: piTargets };
  }, []);

  // Load all data in parallel and sort brews BEFORE setting state
  const loadAllData = useCallback(async () => {
    try {
      setLoading(true);
      
      // Load ALL data in parallel
      const [brewsData, raptData] = await Promise.all([
        loadBrewsInternal(),
        loadRaptDataInternal(),
      ]);
      
      // Sort brews by controllers BEFORE setting state (no visual reordering)
      const sortedBrews = sortBrewsByControllers(brewsData, raptData.controllers);
      
      // Update all state at once
      setBrews(sortedBrews);
      setPills(raptData.pills);
      setControllers(raptData.controllers);
      setPiLive(raptData.piLive);
    } catch (error) {
      console.error('Error loading data:', error);
      toast({
        title: 'Fel',
        description: 'Kunde inte ladda data',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, [loadBrewsInternal, loadRaptDataInternal, toast]);

  // Public loadBrews for external use and realtime updates
  const loadBrews = useCallback(async () => {
    try {
      let brewsData: BrewData[];
      try {
        brewsData = await loadBrewsInternal();
      } catch (firstError) {
        // Mobilnät tappar ofta en enstaka request — försök en gång till
        console.warn('Retrying brew load after error:', firstError);
        brewsData = await loadBrewsInternal();
      }
      // Sort using current controllers from ref
      const sortedBrews = sortBrewsByControllers(brewsData, controllersRef.current);
      // Återanvänd oförändrade brew-/sgData-objekt så att full omladdning inte ritar om alla kort
      const prevById = new Map(brewsRef.current.map(b => [b.id, b]));
      setBrews(sortedBrews.map(b => {
        const prev = prevById.get(b.id);
        if (!prev) return b;
        if (prev.frozen && b.frozen) return { ...b, currentSG: prev.currentSG, currentTemp: prev.currentTemp,
          attenuation: prev.attenuation, abv: prev.abv, originalGravity: prev.originalGravity,
          finalGravity: prev.finalGravity, sgData: prev.sgData, lastUpdate: prev.lastUpdate, lastUpdateRaw: prev.lastUpdateRaw };
        const sameSg = JSON.stringify(prev.sgData) === JSON.stringify(b.sgData);
        const next = sameSg ? { ...b, sgData: prev.sgData } : b;
        return JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
      }));
    } catch (error) {
      console.error('Error loading brews:', error);
      toast({
        title: 'Fel',
        description: `Kunde inte ladda bryggdata: ${(error as Error)?.message ?? 'okänt fel'}`,
        variant: 'destructive',
      });
    }
  }, [loadBrewsInternal, toast]);

  // Public loadRaptData for external use and realtime updates
  const loadRaptData = useCallback(async () => {
    try {
      const raptData = await loadRaptDataInternal();
      setPills(raptData.pills);
      setControllers(raptData.controllers);
      setPiLive(raptData.piLive);
      
      // Re-sort brews with new controllers
      setBrews(prev => sortBrewsByControllers(prev, raptData.controllers));
    } catch (error) {
      console.error('Error loading RAPT data:', error);
    }
  }, [loadRaptDataInternal]);

  // Handle brew reading updates - direct state update
  const handleBrewUpdate = useCallback((payload: { eventType: string; new: Record<string, any> | null }) => {
    if (payload.eventType === 'UPDATE' && payload.new) {
      const updatedReading = payload.new;
      const currentBrew = brewsRef.current.find(b => b.batch_id === updatedReading.batch_id);

      if (!currentBrew) {
        loadBrews();
        return;
      }

      if (updatedReading.status && !isTvVisibleBrewStatus(updatedReading.status)) {
        setBrews(prevBrews => prevBrews.filter(brew => brew.batch_id !== updatedReading.batch_id));
        return;
      }

      if ((currentBrew.frozen || KEG_STATUSES.includes(updatedReading.status))) {
        if (updatedReading.status && !KEG_STATUSES.includes(updatedReading.status)) loadBrews();
        else if (!currentBrew.frozen) loadBrews();
        return;
      }

      // Track changed fields for glow effect
      const changedFields: Record<string, boolean> = {};

      if (updatedReading.current_sg !== undefined) {
        const newSGRounded = Number(updatedReading.current_sg.toFixed(3));
        const screenSGRounded = Number(currentBrew.currentSG.toFixed(3));
        if (newSGRounded !== screenSGRounded) changedFields.sg = true;
      }

      if (updatedReading.current_temp !== undefined) {
        const newTempRounded = Number(updatedReading.current_temp.toFixed(1));
        const screenTempRounded = Number(currentBrew.currentTemp.toFixed(1));
        if (newTempRounded !== screenTempRounded) changedFields.temp = true;
      }

      if (updatedReading.attenuation !== undefined) {
        if (Math.round(updatedReading.attenuation) !== Math.round(currentBrew.attenuation)) {
          changedFields.attenuation = true;
        }
      }

      if (updatedReading.abv !== undefined) {
        const newABVRounded = Number(updatedReading.abv.toFixed(1));
        const screenABVRounded = Number(currentBrew.abv.toFixed(1));
        if (newABVRounded !== screenABVRounded) changedFields.abv = true;
      }

      if (
        updatedReading.battery !== undefined &&
        updatedReading.battery !== null &&
        currentBrew.battery !== null
      ) {
        if (Math.round(updatedReading.battery) !== Math.round(currentBrew.battery)) {
          changedFields.battery = true;
        }
      }


      // Ett öl som bytt status till dolt läge (Klar/Konditionering/Arkiverad)
      // ska försvinna direkt — inte först vid nästa omladdning.
      const HIDDEN_RT = ['Arkiverad', 'Klar', 'Completed', 'Konditionering', 'Conditioning'];
      if (updatedReading.status && HIDDEN_RT.includes(updatedReading.status)) {
        setBrews(prevBrews => prevBrews.filter(brew => brew.batch_id !== updatedReading.batch_id));
        return;
      }

      setBrews(prevBrews =>
        prevBrews.map(brew => {
          if (brew.batch_id === updatedReading.batch_id) {
            // sgData comes from snapshots (loaded on full fetch), keep existing for realtime updates
            const newFermentationRate = calculateFermentationRate(brew.sgData);

            return {
              ...brew,
              status: updatedReading.status ?? brew.status,
              fermentationStart: updatedReading.fermentation_start !== undefined ? updatedReading.fermentation_start : brew.fermentationStart,
              currentSG: updatedReading.current_sg,
              currentTemp: updatedReading.current_temp,
              attenuation: updatedReading.attenuation,
              abv: updatedReading.abv,
              battery: updatedReading.battery,
              lastUpdate: updatedReading.last_update
                ? formatStockholm(updatedReading.last_update, {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : 'Ingen data',
              lastUpdateRaw: updatedReading.last_update,
              fermentationRate:
                (updatedReading.status ?? brew.status) === 'Conditioning' ||
                (updatedReading.status ?? brew.status) === 'Completed'
                  ? 0
                  : newFermentationRate,
              coldcrashAcknowledged:
                updatedReading.coldcrash_acknowledged ?? brew.coldcrashAcknowledged,
            };
          }
          return brew;
        })
      );

      // Skip glow effects in TV mode to save memory (no timers)
      if (Object.keys(changedFields).length > 0 && !isTvMode) {
        setUpdatedFields(prev => ({
          ...prev,
          [updatedReading.batch_id]: changedFields,
        }));

        setTimeout(() => {
          setUpdatedFields(prev => {
            const newFields = { ...prev };
            delete newFields[updatedReading.batch_id];
            return newFields;
          });
        }, 120000);
      }
    } else {
      loadBrews();
    }
  }, [loadBrews, isTvMode]);

  // Optimized realtime handlers - update in-place where possible
  const handlePillUpdate = useCallback((payload: { eventType: string; new: Record<string, any> | null }) => {
    if (payload.eventType === 'UPDATE' && payload.new) {
      setPills(prev => prev.map(pill => 
        pill.pill_id === payload.new!.pill_id ? { ...pill, ...payload.new! } : pill
      ));
    } else {
      loadRaptData();
    }
  }, [loadRaptData]);

  const handleControllerUpdate = useCallback((payload: { eventType: string; new: Record<string, any> | null }) => {
    if (payload.eventType === 'UPDATE' && payload.new) {
      setControllers(prev => prev.map(controller => 
        controller.controller_id === payload.new!.controller_id 
          ? { ...controller, ...payload.new! } 
          : controller
      ));
    } else {
      loadRaptData();
    }
  }, [loadRaptData]);

  // pi_live_state: patch Pi target into controllers in place; keep same array when nothing changed (memo(BrewCard) stays intact)
  const handlePiLiveUpdate = useCallback((payload: { eventType: string; new: Record<string, any> | null }) => {
    const row = payload.new;
    if (payload.eventType !== 'UPDATE' || !row?.controller_id) { loadRaptData(); return; }
    setPiLive(prev => {
      const old = prev.find(p => p.controller_id === row.controller_id);
      if (old && old.enabled === row.enabled && old.target_source === row.target_source && old.target_temp === row.target_temp && old.cooling_relay_on === row.cooling_relay_on && old.heating_relay_on === row.heating_relay_on) return prev;
      const nextRow = { controller_id: row.controller_id, target_temp: row.target_temp ?? null, enabled: row.enabled ?? null, target_source: row.target_source ?? null, cooling_relay_on: row.cooling_relay_on ?? null, heating_relay_on: row.heating_relay_on ?? null };
      return old ? prev.map(p => p.controller_id === row.controller_id ? nextRow : p) : [...prev, nextRow];
    });
    if (row.target_temp == null) return;
    setControllers(prev => {
      let changed = false;
      const next = prev.map(c => {
        if (!c.controller_id?.startsWith(row.controller_id) || c.profile_target_temp === row.target_temp) return c;
        changed = true;
        return { ...c, profile_target_temp: row.target_temp };
      });
      return changed ? next : prev;
    });
  }, [loadRaptData]);

  // Ny mätpunkt: lägg till i rätt bryggas sgData och uppdatera duty på plats — ingen omladdning
  const handleSnapshotInsert = useCallback((payload: { new: Record<string, any> | null }) => {
    const s = payload.new;
    if (!s?.brew_id) return;
    setBrews(prev => {
      let changed = false;
      const next = prev.map(brew => {
        if (brew.id !== s.brew_id || brew.frozen) return brew;
        changed = true;
        const sgData = s.sg != null
          ? [...brew.sgData, { date: s.recorded_at, value: s.sg, temp: s.pill_temp ?? 0 }]
          : brew.sgData;
        const hasDuty = s.duty_pct != null && brew.linked_controller_id;
        return {
          ...brew,
          sgData,
          fermentationRate: brew.status === 'Conditioning' || brew.status === 'Completed' ? 0 : calculateFermentationRate(sgData),
          fermentationTrend: calculateFermentationTrend(sgData),
          ...(hasDuty ? { dutyPct: Math.round(s.duty_pct), dutyMode: s.cooling_enabled ? 'cooling' as const : 'heating' as const } : {}),
        };
      });
      return changed ? next : prev;
    });
  }, []);

  // Consolidated realtime: 2 channels instead of 7
  // Channel 1: Data updates (need payload for in-place state updates)
  const [watchdogNonce, setWatchdogNonce] = useState(0);
  const lastRtEventAtRef = useRef(Date.now());
  // Vakthundens nuvarande tröskel: backar 3 → 6 → 12 min (tak 15 min) vid utlösningar
  // i rad utan mellanliggande händelse; nollställs till 3 min när en händelse kommer.
  const watchdogIntervalMsRef = useRef(180_000);

  useEffect(() => {
    const batchRef = { pending: new Map<string, any>(), timer: null as NodeJS.Timeout | null };

    const dispatch = (table: string, payload: any) => {
      lastRtEventAtRef.current = Date.now();
      watchdogIntervalMsRef.current = 180_000;
      if (isTvMode) {
        // Key per row: Pi writes all tanks in the same second — one event per table would drop the others
        const rowKey = payload?.new?.id ?? payload?.old?.id ?? payload?.new?.controller_id ?? payload?.new?.pill_id ?? '';
        batchRef.pending.set(`${table}|${rowKey}`, payload);
        if (!batchRef.timer) {
          batchRef.timer = setTimeout(() => {
            const entries = new Map(batchRef.pending);
            batchRef.pending.clear();
            batchRef.timer = null;
            entries.forEach((p, key) => {
              const t = key.split('|')[0];
              if (t === 'brew_readings') handleBrewUpdate(p);
              else if (t === 'rapt_pills') handlePillUpdate(p);
              else if (t === 'rapt_temp_controllers') handleControllerUpdate(p);
              else if (t === 'pi_live_state') handlePiLiveUpdate(p);
              else if (t === 'brew_data_snapshots') handleSnapshotInsert(p);
            });
          }, 2000);
        }
      } else {
        if (table === 'brew_readings') handleBrewUpdate(payload);
        else if (table === 'rapt_pills') handlePillUpdate(payload);
        else if (table === 'rapt_temp_controllers') handleControllerUpdate(payload);
        else if (table === 'pi_live_state') handlePiLiveUpdate(payload);
        else if (table === 'brew_data_snapshots') handleSnapshotInsert(payload);
      }
    };

    lastRtEventAtRef.current = Date.now();
    let hasSubscribed = false;
    const channel = supabase
      .channel(`data-updates-${Date.now()}`)
      .on('postgres_changes' as any, { event: '*', schema: 'public', table: 'brew_readings' }, (p: any) => {
        // Pi:n har räknat om SG-kurvan (pi-sg-history) — be grafen hämta om historiken
        const h = p.new?.sg_history_at;
        if (h && p.new?.id && sgHistorySeen.get(p.new.id) !== h) {
          sgHistorySeen.set(p.new.id, h);
          window.dispatchEvent(new CustomEvent(SG_HISTORY_EVENT, { detail: p.new.id }));
        }
        dispatch('brew_readings', p);
      })
      .on('postgres_changes' as any, { event: '*', schema: 'public', table: 'rapt_pills' }, (p: any) => dispatch('rapt_pills', p))
      .on('postgres_changes' as any, { event: '*', schema: 'public', table: 'rapt_temp_controllers' }, (p: any) => dispatch('rapt_temp_controllers', p))
      .on('postgres_changes' as any, { event: 'UPDATE', schema: 'public', table: 'pi_live_state' }, (p: any) => dispatch('pi_live_state', p))
      .on('postgres_changes' as any, { event: 'INSERT', schema: 'public', table: 'brew_data_snapshots' }, (p: any) => dispatch('brew_data_snapshots', p))
      // Bryggarens händelser är sällsynta — ladda om bryggorna så kurva och kort får dem direkt
      .on('postgres_changes' as any, { event: '*', schema: 'public', table: 'brew_events' }, () => loadBrews())
      .on('postgres_changes' as any, { event: '*', schema: 'public', table: 'brew_day_session' }, (p: any) => {
        lastRtEventAtRef.current = Date.now();
        notifyBrewDay(p.new);
      })
      .on('postgres_changes' as any, { event: '*', schema: 'public', table: 'chiller_session' }, (p: any) => {
        lastRtEventAtRef.current = Date.now();
        notifyChiller(p.new);
      })
      .subscribe((status) => {
        dataChannelSubscribedRef.current = status === 'SUBSCRIBED';
        // Catch up on events missed while the realtime connection was down
        if (status === 'SUBSCRIBED') {
          if (hasSubscribed) { loadRaptData(); loadBrews(); notifyBrewDay(); notifyChiller(); }
          hasSubscribed = true;
        }
      });

    // Vakthund: Chromecast kan behålla SUBSCRIBED fast socketen är död.
    // Pi:n skriver pi_live_state ~var 30:e s per tank, så tystnad över tröskeln
    // betyder att realtiden är död — ladda om allt och återskapa kanalen.
    // Efter varje utlösning räknas tiden om från nu, och tröskeln backas upp
    // (3 → 6 → 12 min, tak 15) vid upprepade utlösningar utan mellanliggande händelse.
    const watchdog = setInterval(() => {
      if (Date.now() - lastRtEventAtRef.current <= watchdogIntervalMsRef.current) return;
      tvDebug('realtime', `Vakthund: ingen realtidshändelse på >${Math.round(watchdogIntervalMsRef.current / 60_000)} min — återskapar data-kanalen`);
      dataChannelSubscribedRef.current = false;
      loadRaptData();
      loadBrews();
      notifyBrewDay();
      notifyChiller();
      lastRtEventAtRef.current = Date.now();
      watchdogIntervalMsRef.current = Math.min(watchdogIntervalMsRef.current * 2, 900_000);
      setWatchdogNonce(n => n + 1);
    }, 60_000);

    return () => {
      dataChannelSubscribedRef.current = false;
      clearInterval(watchdog);
      if (batchRef.timer) clearTimeout(batchRef.timer);
      supabase.removeChannel(channel);
    };
  }, [handleBrewUpdate, handlePillUpdate, handleControllerUpdate, handlePiLiveUpdate, handleSnapshotInsert, loadRaptData, loadBrews, isTvMode, watchdogNonce]);

  // Återhämtning efter vila/nätavbrott: samma omladdning som vid återanslutning
  useEffect(() => {
    const resume = () => {
      if (document.visibilityState !== 'visible') return;
      loadRaptData();
      loadBrews();
    };
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('online', resume);
    return () => {
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('online', resume);
    };
  }, [loadRaptData, loadBrews]);

  // Mata headerns delade källa (controllers/pills/pi_live_state)
  const { piDisabled, piManual } = useMemo(() => {
    const piDisabled: Record<string, boolean> = {};
    const piManual: Record<string, boolean> = {};
    for (const c of controllers as any[]) {
      if (c.actuation !== 'pi') continue;
      const ls = piLive.find(l => c.controller_id === l.controller_id || c.controller_id.startsWith(l.controller_id));
      if (ls) { piDisabled[c.controller_id] = ls.enabled === false; piManual[c.controller_id] = ls.target_source === 'manual'; }
    }
    return { piDisabled, piManual };
  }, [controllers, piLive]);
  const sessionKey = brews.map(b => b.fermentationSession?.controller_id ?? '').join(',');
  const activeSessions = useMemo(() => {
    const out: Record<string, boolean> = {};
    for (const id of sessionKey.split(',')) if (id) out[id] = true;
    return out;
  }, [sessionKey]);
  useEffect(() => {
    const relays: Record<string, { cooling: boolean | null; heating: boolean | null }> = {};
    for (const c of controllers) {
      const live = piLive.find(l => c.controller_id.startsWith(l.controller_id));
      if (live) relays[c.controller_id] = { cooling: live.cooling_relay_on, heating: live.heating_relay_on };
    }
    setRaptBar({ controllers, pills, piDisabled, piManual, activeSessions, relays });
  }, [controllers, pills, piDisabled, piManual, activeSessions, piLive]);
  // Tala om att den här hooken äger headerns källa (reservpollen i use-rapt-bar-data hoppar då över)
  useEffect(() => acquireRaptBarOwner(), []);


  // Channel 2: session/profile changes. (selected_rapt_* finns inte i realtime-publikationen
  // och fick servern att avvisa hela kanalen.)
  useEffect(() => {
    const logStatus = (status: string, err?: Error) => {
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') console.warn(`[realtime] session-updates ${status}`, err?.message ?? '');
    };
    const channel = supabase
      .channel(`session-updates-${Date.now()}`)
      .on('postgres_changes' as any, { event: '*', schema: 'public', table: 'fermentation_sessions' }, (payload: any) => {
        const row = payload.new;
        if (payload.eventType !== 'UPDATE' || !row?.id) { loadBrews(); return; }
        // Rollupen skriver var 3:e minut — patcha på plats, ladda bara om vid stegbyte/status/profil.
        const s = brewsRef.current.find(b => b.fermentationSession?.id === row.id)?.fermentationSession;
        if (!s || s.current_step_index !== row.current_step_index || s.status !== row.status || s.profile_id !== row.profile_id) {
          loadBrews();
          return;
        }
        setBrews(prev => prev.map(b => b.fermentationSession?.id !== row.id ? b : { ...b, fermentationSession: {
          ...b.fermentationSession,
          step_started_at: row.step_started_at,
          started_at: row.started_at,
          step_start_temp: row.step_start_temp,
          ramp_triggered_at: row.ramp_triggered_at ?? null,
          step_progress: row.step_progress ?? null,
        } }));
      })
      .on('postgres_changes' as any, { event: '*', schema: 'public', table: 'fermentation_profile_steps' }, () => loadBrews())
      .subscribe(logStatus);

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadBrews]);

  // Initial data load - single parallel load
  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  // TV mode: polling fallback for fermentation session changes AND RAPT data
  // Realtime can silently drop on Chromecast hardware, so poll periodically
  useEffect(() => {
    if (!isTvMode) return;

    const lastRaptHash = { current: '' };

    // Poll RAPT pills + controllers to keep pill.last_update fresh
    // Without this, pill becomes "stale" after 30min when realtime drops,
    // causing TempStat to fall back to controller temp and hide PID/span bars
    const checkRaptData = async () => {
      if (dataChannelSubscribedRef.current) return; // realtiden täcker
      try {
        const raptData = await loadRaptDataInternal();
        const hash = JSON.stringify(raptData.pills.map(p => `${p.pill_id}:${p.last_update}`))
          + JSON.stringify(raptData.controllers.map(c => `${c.controller_id}:${c.current_temp}:${c.target_temp}:${c.profile_target_temp}`));
        
        if (hash !== lastRaptHash.current) {
          console.log('[TV] RAPT data change detected via polling, updating...');
          setPills(raptData.pills);
          setControllers(raptData.controllers);
          setPiLive(raptData.piLive);
          setBrews(prev => sortBrewsByControllers(prev, raptData.controllers));
          lastRaptHash.current = hash;
        }
      } catch (e) {
        console.error('[TV] RAPT poll error:', e);
      }
    };

    // Reservpoll: mätpunkter som delta; full loadBrews bara om kanalen inte är SUBSCRIBED eller var 60:e min
    let lastFullLoad = Date.now();
    const checkBrewData = async () => {
      try {
        if (!dataChannelSubscribedRef.current || Date.now() - lastFullLoad >= 3_600_000) {
          lastFullLoad = Date.now();
          await loadBrews();
          return;
        }
        const lastByBrew = new Map<string, string>();
        for (const b of brewsRef.current) {
          if (b.frozen) continue;
          const last = b.sgData[b.sgData.length - 1]?.date;
          if (last) lastByBrew.set(b.id, last);
        }
        if (lastByBrew.size === 0) return;
        const since = [...lastByBrew.values()].reduce((a, b) => (a < b ? a : b));
        const { data } = await supabase
          .from('brew_data_snapshots')
          .select('brew_id, recorded_at, sg, pill_temp, duty_pct, cooling_enabled')
          .in('brew_id', [...lastByBrew.keys()])
          .gt('recorded_at', since)
          .order('recorded_at', { ascending: true });
        for (const s of data || []) {
          const last = lastByBrew.get(s.brew_id);
          if (last && new Date(s.recorded_at) > new Date(last)) handleSnapshotInsert({ new: s });
        }
      } catch (e) {
        console.error('[TV] Brew poll error:', e);
      }
    };

    const raptInterval = setInterval(checkRaptData, 120_000); // 2 minutes
    const brewInterval = setInterval(checkBrewData, 120_000); // 2 minutes
    return () => {
      clearInterval(raptInterval);
      clearInterval(brewInterval);
    };
  }, [isTvMode, loadBrews, loadRaptDataInternal, handleSnapshotInsert]);

  return {
    brews,
    pills,
    controllers,
    loading,
    updatedFields,
    isAuthenticated,
    
    loadBrews,
    loadRaptData,
    loadBrewEvents,
  };
}
