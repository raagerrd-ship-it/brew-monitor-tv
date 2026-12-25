import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createBrewSnapshot } from "../_shared/brew-snapshots.ts";
import { insertNotification } from "../_shared/notifications.ts";

const SECRET = Deno.env.get("PI_BLE_INGEST_SECRET")!;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  // ── Auth ──
  const piSecret = req.headers.get("x-pi-secret");
  if (!piSecret || piSecret !== SECRET) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  let body: any = {};
  try { body = await req.json(); } catch { return new Response(JSON.stringify({ error: "Invalid JSON" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }); }

  const { kind, controller_id, data } = body;
  const t0 = Date.now();
  const timed = (r: Response) => { console.log(`[timing] ${kind} ${controller_id} ${Date.now() - t0}ms`); return r; };

  // Levererad on-tid är sanningen; duty_pct/duty_mean är bara begärt och får
  // aldrig loggas som levererad kylning.
  function deliveredDuty(d: any): number | null {
    const period = Number(d?.pwm_period_s ?? 180);
    // last_delivered_s är hela det avslutade PWM-fönstrets summa (Pi V6+).
    // Den är alltid giltig och behöver ingen färskhetsgrind.
    if (d?.last_delivered_s != null && period > 0) {
      return Math.round((Number(d.last_delivered_s) / period) * 1000) / 10;
    }
    const recordedAt = new Date(d?.recorded_at ?? Date.now()).getTime();
    const lastPwmEvent = Math.max(
      d?.pwm_start ? new Date(d.pwm_start).getTime() : 0,
      d?.pwm_stop ? new Date(d.pwm_stop).getTime() : 0,
    );
    const periodMs = period * 1000;
    // delivered_on_s nollställs vid varje pulsstart och läses mitt i pulsen —
    // missvisande. Används bara som fallback för äldre Pi-versioner.
    if (lastPwmEvent > 0 && recordedAt - lastPwmEvent > periodMs) return 0;
    if (d?.delivered_on_s != null && d?.pwm_period_s) {
      return Math.round((Number(d.delivered_on_s) / Number(d.pwm_period_s)) * 1000) / 10;
    }
    // Utan levererad on-tid: relästatus avgör. Inget relä på → 0 %.
    if (d?.cooling_relay_on === false && d?.heating_relay_on === false) return 0;
    return null;
  }

  // Pi skickar korta 8-tecken-id:n; DB har fulla uuid:n.
  // Pi:n grindar med regulating: false när tanken är avstängd — då mäts bara
  // temperaturen, inget duty-, snapshot- eller inlärningsdata ska sparas.
  const isRegulating = (d: any) => d?.regulating !== false;

  // Tre lägen måste skiljas åt: fältet saknas = ingen information (lämna
  // orört), fältet är null/tomt = värdet finns inte längre (rensa).
  const has = (o: any, k: string) => o != null && Object.prototype.hasOwnProperty.call(o, k);

  // Pi:n kan använda slug-id för profiler ("novalager-v2") men molnkolumnen är
  // uuid. Deterministisk SHA-1-hash ger samma uuid varje gång för samma slug.
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  // Måste matcha check-constrainten på fermentation_profile_steps.step_type.
  // Okända steg från Pi:n faller tillbaka på "hold" så hela steglistan inte tappas.
  const STEP_TYPES = new Set([
    "hold", "ramp", "wait_for_temp", "wait_for_gravity_stable", "wait_for_sg",
    "wait_for_acknowledgement", "wait_for_pitch", "diacetyl_rest", "gradual_ramp",
    "smart_cold_crash",
  ]);
  async function toUuid(id: string, ns = "pi-profile"): Promise<string> {
    if (UUID_RE.test(id)) return id;
    const buf = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(`${ns}:${id}`));
    const b = Array.from(new Uint8Array(buf)).slice(0, 16);
    b[6] = (b[6] & 0x0f) | 0x50;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = b.map((x) => x.toString(16).padStart(2, "0")).join("");
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }

  // Pi:n äger dessa tre läsfält. Saknas fältet = orört (undefined utelämnas i
  // upserten), null = rensa.
  function overrideFields(d: any): Record<string, any> {
    const p: Record<string, any> = {};
    if (has(d, "target_source")) p.target_source = d.target_source ?? null;
    if (has(d, "effective_target")) {
      p.effective_target = d.effective_target != null ? Number(d.effective_target) : null;
    }
    if (has(d, "paused_at")) p.paused_at = d.paused_at ?? null;
    if (has(d, "profile_status")) p.profile_status = d.profile_status ?? null;
    if (has(d, "target_min_c")) p.target_min_c = d.target_min_c != null ? Number(d.target_min_c) : null;
    if (has(d, "target_max_c")) p.target_max_c = d.target_max_c != null ? Number(d.target_max_c) : null;
    return p;
  }

  async function writeBackToController(d: any) {
    // Pi:n skickar exakt tre temperaturer per tank. Molnet lagrar dem rakt av —
    // givarval och fusion görs lokalt på Pi:n, ingen härledning här.
    // null = okänt: skriv aldrig över ett känt värde (rollups saknar ibland temperaturerna).
    const patch: Record<string, any> = {
      ...(d.actual_temp != null && { actual_temp: d.actual_temp, current_temp: d.actual_temp }),
      ...(d.pt100_temp != null && { pt100_temp: d.pt100_temp }),
      // Måltempen är Pi:ns. UI:t läser den härifrån — utan skrivning visas
      // gamla RAPT-värden.
      ...(d.target_temp != null && { target_temp: d.target_temp, profile_target_temp: d.target_temp }),
      ...(d.actual_temp != null && { current_temp_updated_at: new Date().toISOString() }),
      last_update: new Date().toISOString(),
      cooling_enabled: isRegulating(d) && d.mode === "cooling",
      heating_enabled: isRegulating(d) && d.mode === "heating",
      updated_at: new Date().toISOString(),
    };
    // pill_temp: saknas = orört, null = pillen hörs inte längre → rensa.
    if (has(d, "pill_temp")) patch.pill_temp = d.pill_temp ?? null;
    const { data: rows, error } = await supabase
      .from("rapt_temp_controllers")
      .update(patch)
      .like("controller_id", `${controller_id}%`)
      .eq("actuation", "pi")
      .select("controller_id");
    if (error) console.error("controller writeback failed:", error.message);

    // Snapshot-loggningen (brew_data_snapshots) läser duty/mode från
    // fermentation_learnings. RAPT-PID:n kör inte längre för Pi-tankar,
    // så Pi:n måste själv hålla dessa nycklar färska.
    const fullId = rows?.[0]?.controller_id;
    if (fullId && isRegulating(d)) {
      const now = new Date().toISOString();
      const rows2: any[] = [
        {
          controller_id: fullId,
          parameter_name: "pid_current_mode",
          learned_value: d.mode === "cooling" ? 2 : d.mode === "heating" ? 1 : 0,
          sample_count: 1,
          last_updated_at: now,
        },
      ];
      // Duty skrivs bara när hela PWM-fönstrets summa finns (rollup).
      // Live-paketen läser relästatus mitt i fönstret och skulle annars
      // pendla mellan värdet och 0 % i UI:t var 30:e sekund.
      if (d?.last_delivered_s != null) {
        rows2.push({
          controller_id: fullId,
          parameter_name: "pid_last_duty",
          learned_value: Number(deliveredDuty(d) ?? d.duty_pct ?? 0),
          sample_count: 1,
          last_updated_at: now,
        });
      }
      await supabase.from("fermentation_learnings").upsert(rows2, { onConflict: "controller_id,parameter_name" });
    }
    return fullId ?? null;
  }

  // ── Profil-/metrics-state från Pi:ns profilmotor (Pi äger sanningen) ──
  async function writeProfileState(d: any, fullId?: string | null) {
    // Saknas fältet helt vet vi ingenting — rör inte lagrat state.
    if (!has(d, "profile")) return;
    const p = d.profile;
    // profile: null betyder "sessionen är avslutad" — inte "inget nytt".
    // Städa bort kvarvarande running-sessioner för tanken.
    if (!p) {
      if (!fullId) return
      const { data: closing, error } = await supabase
        .from("fermentation_sessions")
        .update({
          status: "completed",
          completed_at: new Date().toISOString(),
          step_label: null,
          step_progress: null,
          updated_at: new Date().toISOString(),
        })
        .eq("controller_id", fullId)
        .in("status", ["running", "paused"])
        .select("brew_id");
      if (error) console.error("profile clear failed:", error.message);
      // Avslutad session → bryggden ska inte ligga kvar i Pi-kön.
      const closedBrewIds = (closing || []).map((s: any) => s.brew_id).filter(Boolean);
      if (closedBrewIds.length) {
        await supabase
          .from("brew_readings")
          .update({ pi_pending_at: null, updated_at: new Date().toISOString() })
          .in("id", closedBrewIds);
      }
      if ((closing || []).length > 0) {
        await insertNotification(supabase, {
          type: "profile_completed",
          title: "Jäsprofilen är klar",
          body: "Pi:n har avslutat jäsprofilen.",
          brew_id: closedBrewIds[0] ?? null,
          controller_id: fullId,
        });
      }
      return;
    }
    if (!p.session_id) return;
    if (p.shadow === true) return; // skuggkörning = inte verklig historik
    const patch: Record<string, any> = {
      status: p.status,
      current_step_index: p.current_step_index,
      updated_at: new Date().toISOString(),
    };
    if (p.step_started_at) patch.step_started_at = p.step_started_at;
    if (p.started_at) patch.started_at = p.started_at;
    if (p.step_start_temp !== undefined) patch.step_start_temp = p.step_start_temp;
    if (p.ramp_triggered_at !== undefined) patch.ramp_triggered_at = p.ramp_triggered_at;
    if (p.ramp_start_sg !== undefined) patch.ramp_start_sg = p.ramp_start_sg;
    if (p.step_label !== undefined) patch.step_label = p.step_label;
    if (p.progress !== undefined) patch.step_progress = p.progress;
    else if (p.step_progress !== undefined) patch.step_progress = p.step_progress;
    if (p.status === "completed" && !patch.completed_at) patch.completed_at = new Date().toISOString();

    // Hämta föregående läge för att upptäcka stegbyte/avslut (notiser).
    const { data: prevSession } = await supabase
      .from("fermentation_sessions")
      .select("current_step_index, status, brew_id")
      .eq("id", p.session_id)
      .maybeSingle();

    const { data: updated, error } = await supabase
      .from("fermentation_sessions")
      .update(patch)
      .eq("id", p.session_id)
      .select("id");
    if (error) console.error("profile state write failed:", error.message);

    if (!error && prevSession) {
      const brewId = p.brew_id ?? prevSession.brew_id ?? null;
      if (p.status === "completed" && prevSession.status !== "completed") {
        await insertNotification(supabase, {
          type: "profile_completed",
          title: "Jäsprofilen är klar",
          body: "Pi:n har avslutat jäsprofilen.",
          brew_id: brewId,
          controller_id: fullId ?? null,
        });
      } else if (
        typeof p.current_step_index === "number" &&
        prevSession.current_step_index !== p.current_step_index
      ) {
        const stepLabel = p.step_label ? `: ${p.step_label}` : "";
        await insertNotification(supabase, {
          type: "profile_step_changed",
          title: "Profilsteget byttes",
          body: `Steg ${p.current_step_index + 1}${stepLabel}`,
          brew_id: brewId,
          controller_id: fullId ?? null,
        });
      }
    }

    // Pi:n äger sessionen. Finns den inte i molnet ännu speglar vi den hit,
    // annars syns ingen profil i UI:t.
    // Profilen speglas alltid om Pi:n nämner den — namn och steg kan ändras
    // mitt i en session, och appen ska bara läsa det Pi:n skriver.
    let profileUuid: string | null = null;
    if (p.profile_id) {
      profileUuid = await toUuid(String(p.profile_id));
      const { data: profRow, error: profErr } = await supabase
        .from("fermentation_profiles")
        .upsert({
          id: profileUuid,
          name: p.profile_name ?? String(p.profile_id),
          description: "Speglad från Pi",
        }, { onConflict: "id" })
        .select("steps_hash")
        .single();
      if (profErr) console.error("profile mirror failed:", profErr.message);

      // Steg kommer från Pi:n — ersätt profilens steg bara när de ändrats.
      const stepsHash = Array.isArray(p.steps)
        ? Array.from(new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(JSON.stringify(p.steps)))))
            .map((x) => x.toString(16).padStart(2, "0")).join("")
        : null;
      if (!profErr && Array.isArray(p.steps) && profRow?.steps_hash !== stepsHash) {
        {
          // Atomärt: radera + skapa i en transaktion så UI aldrig ser en profil utan steg
          const now = new Date().toISOString();
          const { error: stepErr } = await supabase
            .rpc("replace_profile_steps", { p_profile_id: profileUuid, p_steps: p.steps.map((s: any, i: number) => ({
              profile_id: profileUuid,
              step_order: s.step_order ?? i,
              step_type: STEP_TYPES.has(s.step_type) ? s.step_type : "hold",
              target_temp: s.target_temp ?? null,
              duration_hours: s.duration_hours ?? null,
              ramp_type: s.ramp_type ?? null,
              gravity_stable_days: s.gravity_stable_days ?? null,
              gravity_threshold: s.gravity_threshold ?? null,
              target_sg: s.target_sg ?? null,
              sg_comparison: s.sg_comparison ?? null,
              notes: s.notes ?? s.label ?? null,
              attenuation_trigger: s.attenuation_trigger ?? null,
              temp_increase: s.temp_increase ?? null,
              activity_trigger: s.activity_trigger ?? null,
              min_ramp_hours: s.min_ramp_hours ?? s.max_ramp_hours ?? null,
              ramp_curve: s.ramp_curve ?? null,
              stability_window_minutes: s.stability_window_minutes ?? null,
              stability_max_deviation: s.stability_max_deviation ?? null,
              updated_at: now,
            })) });
          if (stepErr) console.error("profile steps mirror failed:", stepErr.message);
          else await supabase.from("fermentation_profiles").update({ steps_hash: stepsHash }).eq("id", profileUuid);
        }
      }
    }

    if (!error && (!updated || updated.length === 0) && p.profile_id && fullId) {
      const { error: insErr } = await supabase
        .from("fermentation_sessions")
        .insert({
          id: p.session_id,
          profile_id: profileUuid,
          brew_id: p.brew_id ?? null,
          controller_id: fullId,
          started_at: p.started_at ?? new Date().toISOString(),
          step_started_at: p.step_started_at ?? new Date().toISOString(),
          ...patch,
        });
      if (insErr) console.error("profile session insert failed:", insErr.message);
    }

  }

  // Sessioner som avslutats på Pi:n sedan förra rollupen (profilbyte m.m.).
  // Idempotent: samma rad kan komma flera gånger.
  async function closeEndedSessions(d: any) {
    if (!Array.isArray(d?.ended_sessions)) return;
    for (const s of d.ended_sessions) {
      if (!s?.session_id) continue;
      const status = ["stopped", "completed", "aborted", "cancelled"].includes(s.status) ? s.status : "completed";
      const { error } = await supabase
        .from("fermentation_sessions")
        .update({
          status,
          completed_at: s.completed_at ?? new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", s.session_id)
        .in("status", ["running", "paused"]);
      if (error) console.error("ended session close failed:", error.message);
    }
  }

  // Bryggarens händelser från panelen. Fönstret överlappar — dedupe på Pi:ns id.
  // Pi:ns engelska koder → appens svenska händelsetyper.
  const EVENT_KIND_TO_APP: Record<string, string> = {
    pitch: "jast",
    stir: "syresattning",
    dry_hop: "torrhumling",
    cold_crash: "coldcrash",
    diacetyl_rest: "diacetylrast",
  };

  async function writeEvents(d: any) {
    if (!Array.isArray(d?.events) || !d.events.length) return;
    const rows: any[] = [];
    for (const e of d.events) {
      const brewId = e?.brew_id ?? d?.profile?.brew_id ?? null;
      if (!e?.id || !brewId) continue;
      // Händelser appen själv skickade in finns redan — spegla inte tillbaka dem.
      if (e?.source === "app") continue;
      const kind = String(e.kind ?? "note");
      rows.push({
        id: await toUuid(String(e.id), "pi-event"),
        brew_id: brewId,
        event_type: EVENT_KIND_TO_APP[kind] ?? (kind === "note" ? "other" : kind),
        event_date: e.ts ?? new Date().toISOString(),
        notes: e.text ?? (e.data ? JSON.stringify(e.data) : null),
      });
    }
    if (!rows.length) return;
    // Fönstret överlappar — skriv bara nya/ändrade rader så realtiden inte får identiska UPDATEs.
    const { data: existing } = await supabase
      .from("brew_events")
      .select("id, brew_id, event_type, event_date, notes")
      .in("id", rows.map((r) => r.id));
    const byId = new Map((existing ?? []).map((r: any) => [r.id, r]));
    const changed = rows.filter((r) => {
      const o: any = byId.get(r.id);
      return !o || o.brew_id !== r.brew_id || o.event_type !== r.event_type || o.notes !== r.notes
        || new Date(o.event_date).getTime() !== new Date(r.event_date).getTime();
    });
    if (!changed.length) return;
    const { error } = await supabase
      .from("brew_events")
      .upsert(changed, { onConflict: "id" });
    if (error) console.error("events mirror failed:", error.message);
  }

  async function writeMetrics(brewId: string | null | undefined, d: any) {
    if (!brewId || !has(d, "metrics")) return;
    const m = d.metrics;
    // metrics: null = det finns inga mätvärden längre → rensa lagrad rad.
    if (!m) {
      const { error } = await supabase
        .from("brew_fermentation_metrics")
        .delete()
        .eq("brew_id", brewId);
      if (error) console.error("metrics clear failed:", error.message);
      return;
    }
    const row: Record<string, any> = {
      brew_id: brewId,
      fermentation_phase: m.fermentation_phase ?? "unknown",
      // null = pillen tyst, inte 0 %.
      activity_score: m.activity_score != null ? Number(m.activity_score) : null,
      sg_rate_per_hour: Number(m.sg_rate_per_hour ?? 0),
      eta_to_fg_hours: m.eta_to_fg_hours ?? null,
      peak_delta: Number(m.peak_delta ?? 0),
      peak_sg_rate_per_hour: Number(m.peak_sg_rate_per_hour ?? 0),
      ready_to_crash: Boolean(m.ready_to_crash),
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabase
      .from("brew_fermentation_metrics")
      .upsert(row, { onConflict: "brew_id" });
    if (error) console.error("metrics write failed:", error.message);
  }

  // Pill-koppling slås upp en gång per paket
  const pillIdCache = new Map<string, Promise<string | null>>();
  function linkedPillId(fullId: string): Promise<string | null> {
    if (!pillIdCache.has(fullId)) {
      pillIdCache.set(fullId, supabase
        .from("rapt_temp_controllers")
        .select("linked_pill_id")
        .eq("controller_id", fullId)
        .maybeSingle()
        .then(({ data }: any) => data?.linked_pill_id ?? null));
    }
    return pillIdCache.get(fullId)!;
  }

  // ── Pill-data via Pi:n (ersätter ingest-pill-ble för Pi-styrda tankar) ──
  async function writePillAndBrew(fullId: string, d: any): Promise<any | null> {
    const pillId = await linkedPillId(fullId);
    if (!pillId) return null;

    const recordedAt = d.recorded_at || new Date().toISOString();
    const hasPillData =
      d.pill_temp != null || d.pill_gravity_sg != null || d.pill_battery_pct != null;
    // Bumpa bara last_update när pillen faktiskt hörts — annars ser en tyst
    // pill ut som färsk i UI:t.
    if (hasPillData) {
      const pillUpdate: Record<string, any> = {
        last_update: recordedAt,
        updated_at: new Date().toISOString(),
      };
      if (d.pill_temp != null) pillUpdate.temperature = Number(Number(d.pill_temp).toFixed(3));
      if (d.pill_gravity_sg != null) pillUpdate.gravity = Number(Number(d.pill_gravity_sg).toFixed(5));
      if (d.pill_battery_pct != null) pillUpdate.battery_level = Math.round(Number(d.pill_battery_pct));
      await supabase.from("rapt_pills").update(pillUpdate).eq("pill_id", pillId);
    }


    const { data: brew } = await supabase
      .from("brew_readings")
      .select("id, original_gravity, fermentation_start, status, linked_pill_id")
      .eq("linked_pill_id", pillId)
      .in("status", ["fermenting", "active", "Jäsning"])
      .maybeSingle();
    if (!brew) return null;
    if (brew.fermentation_start && new Date(recordedAt) < new Date(brew.fermentation_start)) return brew;

    // Pi:n skickar SG redan korrigerad till 20 C, plus raavlasningen och
    // residualfaktorn. Molnet lagrar bada — korrigerar aldrig sjalv.
    const sg = d.pill_gravity_sg != null ? Number(d.pill_gravity_sg) : null;
    const sgRaw = d.pill_gravity_raw != null ? Number(d.pill_gravity_raw) : null;
    const sgK = d.pill_residual != null ? Number(d.pill_residual) : null;
    const duty = deliveredDuty(d);
    // Grafdata: fönstermedel när Pi:n skickar dem, annars punktvärden.
    const m = d.means ?? {};

    // En rad per 3-minutersbucket — Pi-rollupen är SSOT för grafdatan.
    const bucketMs = 3 * 60 * 1000;
    const bucketedAt = new Date(
      Math.floor(new Date(recordedAt).getTime() / bucketMs) * bucketMs,
    ).toISOString();

    const snapActual = m.actual ?? d.actual_temp ?? null;
    const snapPill = m.pill ?? (d.pill_temp != null ? Number(d.pill_temp) : null);
    const snapPt100 = m.pt100 ?? (d.pt100_temp != null ? Number(d.pt100_temp) : null);

    // En tank som normalt kör en givare ska fortsätta logga. Om en givare som
    // fanns i förra snapshoten plötsligt saknas är den FÖRSTA mätningen ogiltig
    // (actual faller tillbaka på kvarvarande givare och ger en spik) — men om
    // givaren varit borta ett tag är det nya normalläget och vi måste fortsätta
    // logga, annars dör grafen helt när t.ex. pillen laddar ur.
    const { data: prevSnap } = await supabase
      .from("brew_data_snapshots")
      .select("pill_temp, controller_temp, recorded_at")
      .eq("brew_id", brew.id)
      .order("recorded_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const prevAgeMs = prevSnap?.recorded_at
      ? new Date(recordedAt).getTime() - new Date(prevSnap.recorded_at).getTime()
      : Infinity;
    const lostSensor =
      prevAgeMs <= 15 * 60 * 1000 &&
      ((prevSnap?.pill_temp != null && snapPill == null) ||
        (prevSnap?.controller_temp != null && snapPt100 == null));


    if (snapActual == null || lostSensor) {
      console.warn(
        `[pi-telemetry] Skippad snapshot (ofullständig mätning) ${fullId}: actual=${snapActual} pill=${snapPill} pt100=${snapPt100}`,
      );
    } else {
    await createBrewSnapshot(supabase, brew.id, {
      recorded_at: bucketedAt,
      sg,
      sg_raw: sgRaw,
      sg_k: sgK,
      pill_temp: snapPill,
      controller_temp: snapPt100,
      profile_target_temp: d.target_temp ?? null,
      actual_temp: snapActual,
      duty_pct: duty,
      cooling_enabled: d.mode === "cooling",
      controller_id: fullId,
    });
    // Backfill: omsända rollups (t.ex. från tiden innan pillen kopplades till
    // bryggen) träffar dubblett-skyddet och skrivs inte om. Fyll då i SG på
    // befintliga rader som saknar det.
    if (sg != null) {
      await supabase
        .from("brew_data_snapshots")
        .update({ sg, sg_raw: sgRaw, sg_k: sgK })
        .eq("brew_id", brew.id)
        .eq("recorded_at", bucketedAt)
        .is("sg", null);
    }
    }

    if (sg != null) {
      const og = Number(brew.original_gravity);
      const attenuation = og > 1
        ? Math.max(0, Math.min(100, Math.round(((og - sg) / (og - 1)) * 100)))
        : 0;
      const abv = og > 1 ? Math.max(0, Number(((og - sg) * 131.25).toFixed(1))) : 0;
      await supabase
        .from("brew_readings")
        .update({
          current_sg: sg,
          current_temp: d.actual_temp ?? null,
          attenuation,
          abv,
          battery: d.pill_battery_pct ?? null,
          last_update: recordedAt,
          updated_at: new Date().toISOString(),
        })
        .eq("id", brew.id);
    }
    return brew;
  }

  // Live-paketen bär numera också pillfält (även för avstängda tankar).
  // Uppdatera bara pillens egna värden — ingen brygghistorik från live.
  async function writePillFromLive(fullId: string, d: any) {
    if (d.pill_temp == null && d.pill_battery_pct == null && d.pill_gravity_sg == null) return;
    const pillId = await linkedPillId(fullId);
    if (!pillId) return;

    const ageS = d.pill_age_s != null ? Number(d.pill_age_s) : 0;
    const heardAt = new Date(Date.now() - ageS * 1000).toISOString();
    const upd: Record<string, any> = { last_update: heardAt, updated_at: new Date().toISOString() };
    if (d.pill_temp != null) upd.temperature = Number(Number(d.pill_temp).toFixed(3));
    if (d.pill_battery_pct != null) upd.battery_level = Math.round(Number(d.pill_battery_pct));

    // SG från en tank utan aktiv bryggd är luft — spara den inte.
    if (d.pill_gravity_sg != null) {
      const { data: brew } = await supabase
        .from("brew_readings")
        .select("id")
        .eq("linked_pill_id", pillId)
        .in("status", ["fermenting", "active", "Jäsning"])
        .maybeSingle();
      if (brew) upd.gravity = Number(Number(d.pill_gravity_sg).toFixed(5));
    }

    await supabase.from("rapt_pills").update(upd).eq("pill_id", pillId);
  }




  if (!controller_id || !kind) {
    return new Response(JSON.stringify({ error: "Missing controller_id or kind" }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // ── Piggyback response: return updated setpoint if version changed ──
  async function getSlimSetpointResponse() {
    const { data: sp } = await supabase
      .from("pi_setpoint")
      .select("controller_id, target_temp, commanded_at, params_version")
      .like("controller_id", `${controller_id}%`)
      .maybeSingle();
    if (!sp) return null;

    // volume_l = bryggdens volym (inte mäsk + lakvatten).
    let volume_l: number | null = null;
    {
      const { data: brew } = await supabase
        .from("brew_readings")
        .select("volume_l")
        .eq("linked_controller_id", sp.controller_id)
        .in("status", ["fermenting", "active", "Jäsning"])
        .maybeSingle();
      const v = brew?.volume_l != null ? parseFloat(String(brew.volume_l)) : NaN;
      if (Number.isFinite(v) && v > 0) volume_l = v;
    }

    return {
      controller_id: String(sp.controller_id).slice(0, 8),
      // null = släpp overriden. Får aldrig bli NaN.
      target_temp: sp.target_temp != null ? parseFloat(String(sp.target_temp)) : null,
      commanded_at: sp.commanded_at ?? null,
      volume_l,
      setpoint_version: sp.params_version,
    };
  }

  async function getSetpointResponse(setpointVersion?: number) {
    const { data: sp } = await supabase
      // OBS: learned_params och pill_temp får ALDRIG ingå i svaret till Pi:n.
      // Inlärning och mätvärden går bara uppåt; återställning görs manuellt.
      .from("pi_setpoint")
      .select("*")
      .like("controller_id", `${controller_id}%`)
      .maybeSingle();

    if (!sp) return null;

    return {
      setpoint: {
        target_temp: sp.target_temp != null ? parseFloat(String(sp.target_temp)) : null,
        commanded_at: sp.commanded_at ?? null,
        mode_allowed: sp.mode_allowed,
        enabled: sp.enabled !== false,
        max_duty_pct: parseFloat(String(sp.max_duty_pct)),
        pwm_period_s: sp.pwm_period_s,
        min_on_s: sp.min_on_s,
        min_off_s: sp.min_off_s,
        set_at: sp.set_at,
        set_by: sp.set_by,
        params_version: sp.params_version,
      },
    };
  }

  /**
   * Arkiverar Pi:ns inlärda parametrar. Format:
   * { cooling: { process_gain: { value, samples, updated_at }, ... }, heating: {...} }
   * Tomt objekt lämnar arkivet orört. updated_at bevaras från nyttolasten.
   */
  async function archiveLearnedParams(fullId: string, learned: unknown) {
    if (!learned || typeof learned !== "object" || Array.isArray(learned)) return;
    const rows: Array<Record<string, unknown>> = [];
    for (const [mode, params] of Object.entries(learned as Record<string, any>)) {
      if (!params || typeof params !== "object") continue;
      for (const [name, entry] of Object.entries(params as Record<string, any>)) {
        const value = Number(entry?.value);
        const updatedAt = Number(entry?.updated_at);
        if (!Number.isFinite(value) || !Number.isFinite(updatedAt)) continue;
        rows.push({
          controller_id: fullId,
          mode,
          parameter_name: name,
          value,
          samples: Number(entry?.samples ?? 0),
          param_updated_at: updatedAt,
          received_at: new Date().toISOString(),
        });
      }
    }
    if (!rows.length) return;

    const { error } = await supabase
      .from("pi_learned_params")
      .upsert(rows, { onConflict: "controller_id,mode,parameter_name" });
    if (error) {
      console.error("Learned params upsert failed:", error);
      return;
    }

    // Historik: bara nya tidsstämplar (unikt index gör dubbletter till no-op).
    await supabase
      .from("pi_learned_params_history")
      .upsert(rows.map(({ received_at, ...rest }) => rest), {
        onConflict: "controller_id,mode,parameter_name,param_updated_at",
        ignoreDuplicates: true,
      });
  }

  // Kvittens på ett kommando från appen: ut ur kön.
  if (kind === "command_ack") {
    if (!data?.id) {
      return new Response(JSON.stringify({ error: "Missing id" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const { error } = await supabase
      .from("pi_commands")
      .update({
        applied_at: data.applied_at ?? new Date().toISOString(),
        result: data.result ?? null,
        brew_id: data.brew_id ?? null,
        controller_id: data.controller_id ?? null,
      })
      .eq("id", data.id)
      .is("applied_at", null);
    if (error) console.error("command ack failed:", error.message);
    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Omsändning efter tappat svar: en rad per (controller_id, kind) med senaste
  // seq. Äldre eller samma seq = dubblett. Uppdatera bara om seq är högre;
  // annars försök skapa raden (första meddelandet från enheten).
  if (data?.seq != null && controller_id) {
    const newSeq = Number(data.seq);
    const { data: bumped } = await supabase
      .from("pi_telemetry_seen")
      .update({ seq: newSeq, received_at: new Date().toISOString() })
      .eq("controller_id", controller_id)
      .eq("kind", kind)
      .lt("seq", newSeq)
      .select("controller_id");
    let isNew = (bumped?.length ?? 0) > 0;
    if (!isNew) {
      const { data: inserted } = await supabase
        .from("pi_telemetry_seen")
        .upsert(
          { controller_id, kind, seq: newSeq },
          { onConflict: "controller_id,kind", ignoreDuplicates: true },
        )
        .select("controller_id");
      isNew = (inserted?.length ?? 0) > 0;
    }
    if (!isNew) {
      return new Response(JSON.stringify({ ok: true, duplicate: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  }

  if (kind === "live") {
    // ── Snabbsynk: UPSERT singleton row ──
    if (!data) {
      return new Response(JSON.stringify({ error: "Missing data" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: previous } = await supabase
      .from("pi_live_state")
      .select("cooling_relay_on, heating_relay_on, pump_started_at, pump_stopped_at")
      .eq("controller_id", controller_id)
      .maybeSingle();

    const wasRunning = previous
      ? Boolean(previous.cooling_relay_on || previous.heating_relay_on)
      : null;
    const isRunning = Boolean(data.cooling_relay_on || data.heating_relay_on);
    const transitionAt = new Date().toISOString();
    // Pi:n rapporterar helst intervallet (pwm_start/pwm_stop) — då slipper vi
    // aliasing från att sampla reläet.
    const pumpStartedAt = data.pwm_start
      ?? (wasRunning === false && isRunning ? transitionAt : previous?.pump_started_at ?? null);
    const pumpStoppedAt = data.pwm_stop
      ?? (wasRunning === true && !isRunning ? transitionAt : previous?.pump_stopped_at ?? null);

    const { error } = await supabase
      .from("pi_live_state")
      .upsert({
        controller_id,
        actual_temp: data.actual_temp ?? null,
        target_temp: data.target_temp ?? null,
        mode: data.mode ?? null,
        duty_pct: isRegulating(data) ? (data.duty_pct ?? 0) : 0,
        cooling_relay_on: data.cooling_relay_on ?? false,
        heating_relay_on: data.heating_relay_on ?? false,
        glycol_temp: data.glycol_temp ?? null,
        // duty_requested_pct bakas in i pid_terms så mättnad (begärt > levererat)
        // syns i live-vyn utan schemaändring.
        pid_terms: data.duty_requested_pct != null
          ? { ...(data.pid_terms ?? {}), duty_requested_pct: data.duty_requested_pct }
          : (data.pid_terms ?? null),
        constraints_hit: data.constraints_hit ?? null,
        // Hålls separat från constraints_hit: mjuka PID-villkor är normal drift,
        // blocked_by betyder att tanken inte regleras alls.
        blocked_by: data.blocked_by ?? null,
        sensor_source: data.sensor_source ?? null,
        enabled: data.enabled ?? null,
        mode_allowed: data.mode_allowed ?? null,
        pump_started_at: pumpStartedAt,
        pump_stopped_at: pumpStoppedAt,
        last_heartbeat: new Date().toISOString(),
        ...overrideFields(data),
      }, { onConflict: "controller_id" });

    if (error) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const liveFullId = await writeBackToController(data);

    // Oberoende steg parallellt. Live-paketen bär också profile: null när
    // sessionen är slut — TV:n ska inte behöva vänta på nästa rollup.
    // Sessionsstängningen körs efter profilstate (samma rader).
    // 30 s-pollen är slimmad: bara det Pi:n behöver för att reglera vidare.
    const [, , , setpointResponse] = await Promise.all([
      liveFullId ? writePillFromLive(liveFullId, data) : null,
      writeProfileState(data, liveFullId).then(() => closeEndedSessions(data)),
      writeEvents(data),
      getSlimSetpointResponse(),
    ]);

    return timed(new Response(JSON.stringify({ ok: true, setpoint: setpointResponse }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    }));

  } else if (kind === "rollup") {
    // ── Full sync: write history row to temp_controller_history ──
    if (!data) {
      return new Response(JSON.stringify({ error: "Missing data" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Pi:n skickar means-blocket: alla tre sensorerna medelvärdesbildade över
    // samma 180 s-fönster. Grafer/historik ska använda dem; punktvärdena
    // beskriver bara enskilda PID-beslut.
    const means = data.means ?? {};
    // Rollups med regulating:false förorenar historiken (degraderat sensor-
    // underlag, ingen duty). Logga underlaget och hoppa över insert.
    if (!isRegulating(data)) {
      console.warn("SKIPPED_HISTORY regulating=false", JSON.stringify({
        controller_id,
        recorded_at: data.recorded_at ?? null,
        received_at: new Date().toISOString(),
        regulating: data.regulating,
        enabled: data.enabled ?? null,
        blocked_by: data.blocked_by ?? null,
        mode: data.mode ?? null,
        sensor_source: data.sensor_source ?? null,
        actual_temp: data.actual_temp ?? null,
        pt100_temp: data.pt100_temp ?? null,
        pill_temp: data.pill_temp ?? null,
        means,
        target_temp: data.target_temp ?? null,
        keys: Object.keys(data),
      }));
    } else {
      // Ofullständig mätning = ogiltig. Saknas actual hoppar vi över raden
      // hellre än att falla tillbaka på en enskild givare (ger spikar).
      const histActual = means.actual ?? data.actual_temp ?? null;
      if (histActual == null) {
        console.warn("SKIPPED_HISTORY saknad actual_temp", controller_id);
      } else {
      const { error: histError } = await supabase
        .from("temp_controller_history")
        .insert({
          controller_id,
          current_temp: histActual,
          target_temp: data.target_temp ?? null,
          cooling_enabled: data.mode === "cooling",
          recorded_at: data.recorded_at || new Date().toISOString(),
          profile_target_temp: data.target_temp ?? null,
          duty_pct: deliveredDuty(data),
          actual_temp: histActual,
          pid_mode: data.mode ?? "v6",
        });

      if (histError) {
        console.error("History insert failed:", histError);
      }
      }
    }

    // Sensorer + PID-tillstånd tillbaka till controller-raden, och pill-datan
    // dit ingest-pill-ble tidigare skrev (rapt_pills + brew_data_snapshots).
    const fullId = await writeBackToController(data);
    // Profilstate speglas oavsett regulating: en avstängd tank ska också
    // kunna rensa sitt sista steg.
    await Promise.all([
      writeProfileState(data, fullId).then(() => closeEndedSessions(data)),
      writeEvents(data),
      // Pi:n rapporterar bryggden → den är hämtad och ska ut ur kön, även om
      // tanken just nu inte reglerar.
      data.profile?.brew_id
        ? supabase
          .from("brew_readings")
          .update({ pi_pending_at: null, updated_at: new Date().toISOString() })
          .eq("id", data.profile.brew_id)
          .not("pi_pending_at", "is", null)
        : null,
    ]);
    if (fullId && isRegulating(data)) {
      const [pillBrew] = await Promise.all([
        writePillAndBrew(fullId, data),
        writeMetrics(data.profile?.brew_id ?? null, data),
      ]);
      // Kvittens som betyder något: Pi:n reglerar ölet → ut ur kön.
      // Samma koppling som gjorts på Pi:n speglas här: tank + pill sätts på
      // bryggen automatiskt så den dyker upp på dashboarden utan manuell koppling.
      if (data.profile?.brew_id) {
        const ctrlRow = { linked_pill_id: await linkedPillId(fullId) };
        // Återanvänd raden writePillAndBrew redan läst när det är samma bryggd
        const brewRow = pillBrew?.id === data.profile.brew_id
          ? pillBrew
          : (await supabase
            .from("brew_readings")
            .select("status, linked_pill_id")
            .eq("id", data.profile.brew_id)
            .maybeSingle()).data;
        // Tappat öl är fruset: telemetri får inte återställa status eller tankkoppling.
        if (brewRow && brewRow.status !== "Tappad på fat") {
          const upd: Record<string, any> = {
            linked_controller_id: fullId,
            updated_at: new Date().toISOString(),
          };
          if (!brewRow.linked_pill_id && ctrlRow?.linked_pill_id) {
            upd.linked_pill_id = ctrlRow.linked_pill_id;
          }
          if (!["Jäsning", "fermenting", "active", "Klar", "Konditionering", "conditioning", "completed"].includes(brewRow.status)) {
            upd.status = "Jäsning";
          }
          await supabase
            .from("brew_readings")
            .update(upd)
            .eq("id", data.profile.brew_id);
        }
      }
      // Pi:n äger inlärningen nu — molnet är bara ARKIV. Tomt objekt får
      // aldrig skriva över en tidigare sparad kopia.
      await archiveLearnedParams(fullId, data.learned_params);
    }

    // Also update pi_live_state with the rollup data
    if (data.actual_temp != null) {
      await supabase
        .from("pi_live_state")
        .upsert({
          controller_id,
          actual_temp: data.actual_temp,
          target_temp: data.target_temp,
          mode: isRegulating(data) ? data.mode : "off",
          duty_pct: isRegulating(data) ? (deliveredDuty(data) ?? 0) : 0,
          enabled: data.enabled !== false,
          mode_allowed: data.mode_allowed ?? undefined,
          cooling_relay_on: isRegulating(data) ? (data.cooling_relay_on ?? false) : false,
          heating_relay_on: isRegulating(data) ? (data.heating_relay_on ?? false) : false,
          glycol_temp: data.glycol_temp ?? null,
          last_heartbeat: new Date().toISOString(),
          ...overrideFields(data),
        }, { onConflict: "controller_id" });
    }

    const setpointResponse = await getSetpointResponse(data.setpoint_version);

    return timed(new Response(JSON.stringify({ ok: true, setpoint: setpointResponse }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    }));

  } else if (kind === "glycol") {
    // ── Glycol cooler telemetry ──
    // Write to temp_controller_history for the cooler controller_id
    if (!data) {
      return new Response(JSON.stringify({ error: "Missing data" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Find the glycol cooler controller_id
    const { data: cooler } = await supabase
      .from("rapt_temp_controllers")
      .select("controller_id")
      .eq("is_glycol_cooler", true)
      .limit(1)
      .maybeSingle();

    if (cooler?.controller_id) {
      await supabase
        .from("rapt_temp_controllers")
        .update({
          current_temp: data.glycol_temp,
          actual_temp: data.glycol_temp,
          pt100_temp: data.glycol_temp,
          // glycol_target satt = använd det; null = Pi:n har inget börvärde
          // ännu → rensa i stället för att visa ett gammalt.
          target_temp: has(data, "glycol_target")
            ? data.glycol_target
            : (data.target_temp ?? undefined),
          cooling_enabled: data.compressor_on ?? false,
          last_update: data.recorded_at || new Date().toISOString(),
          current_temp_updated_at: new Date().toISOString(),
        })
        .eq("controller_id", cooler.controller_id);

      await supabase
        .from("temp_controller_history")
        .insert({
          controller_id: cooler.controller_id,
          current_temp: data.glycol_temp,
          target_temp: has(data, "glycol_target")
            ? data.glycol_target
            : (data.target_temp ?? null),
          cooling_enabled: data.compressor_on ?? false,
          recorded_at: data.recorded_at || new Date().toISOString(),
          actual_temp: data.glycol_temp,
          duty_pct: data.compressor_on ? 100 : 0,
          pid_mode: "v6",
        });
    }

    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  return new Response(JSON.stringify({ error: `Unknown kind: ${kind}` }), {
    status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
