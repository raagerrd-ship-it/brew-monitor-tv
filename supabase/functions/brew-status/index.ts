import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const SECRET = Deno.env.get("PI_BLE_INGEST_SECRET")!;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

// Pi:n äger fälten. Saknas fältet = orört. null skrivs aldrig över ett känt värde.
const NUM = [
  "temp_current_c", "temp_target_c", "temp_pt100_c", "temp_pill_c",
  "sg_current", "sg_current_raw", "sg_k", "attenuation_pct",
  "og", "og_measured", "fg_expected", "fg_measured", "attenuation_final_pct", "fermentation_days",
  "time_in_band_pct", "temp_max_deviation_c", "temp_max_deviation_fermenting_c",
  "volume_l", "abv_actual", "temp_max_c", "temp_min_c",
];
// Utfallsdata i slutrapporten — skrivs bara tillsammans med steps_executed.
const FINAL_JSON = ["time_in_band_pct_per_step", "sg_curve", "sessions"];
const INT = ["step_index", "step_count"];
const TEXT = ["phase", "fermenting_done_basis", "step_label", "step_name", "outcome", "pi_brew_id", "control_sensor", "og_source", "fermentation_start_source"];
const TIME = ["step_started_at", "step_ends_at", "fg_estimated_at", "fermenting_done_at", "racked_at", "og_measured_at", "fermentation_start"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  if (req.method === "GET") {
    const sourceId = new URL(req.url).searchParams.get("source_id");
    if (!sourceId) return json({ error: "source_id required" }, 400);
    const { data, error } = await supabase
      .from("brew_status").select("*").eq("source_id", sourceId).maybeSingle();
    if (error) return json({ error: error.message }, 500);
    return json({ status: data ?? null });
  }

  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  if (req.headers.get("x-pi-secret") !== SECRET) return json({ error: "Unauthorized" }, 401);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON" }, 400); }

  const sourceId = body?.source_id;
  if (!sourceId) return json({ error: "source_id required" }, 400);

  const has = (k: string) => Object.prototype.hasOwnProperty.call(body, k);
  const patch: Record<string, unknown> = {
    source_id: sourceId,
    updated_at: body.updated_at ?? new Date().toISOString(),
  };

  for (const k of NUM) if (has(k) && body[k] != null) patch[k] = Number(body[k]);
  for (const k of INT) if (has(k) && body[k] != null) patch[k] = Math.trunc(Number(body[k]));
  for (const k of TEXT) if (has(k) && body[k] != null) patch[k] = String(body[k]);
  for (const k of TIME) if (has(k) && body[k] != null) patch[k] = body[k];
  // Tom lista är ett giltigt värde — friskt läge rensar gamla varningar.
  if (has("warnings") && Array.isArray(body.warnings)) patch.warnings = body.warnings;
  // Pitchen som bryggaren kvitterade på panelen.
  if (has("pitch") && body.pitch != null) patch.pitch = body.pitch;
  // Delfaser ordagrant från panelen. null = steget saknar delfaser; utelämnat = orört.
  if (has("step_phases") && (body.step_phases === null || Array.isArray(body.step_phases))) patch.step_phases = body.step_phases;

  // Slutrapporten skrivs exakt en gång per bryggd.
  if (body.phase === "done" || has("steps_executed")) {
    const { data: existing } = await supabase
      .from("brew_status").select("final_report_at, racked_at").eq("source_id", sourceId).maybeSingle();
    // En slutrapport utan racked_at ersätts av en senare med racked_at.
    // En omskickad slutrapport (samma racked_at) ersätter den gamla.
    const sameRack = existing?.racked_at != null && body.racked_at != null &&
      new Date(existing.racked_at).getTime() === new Date(body.racked_at).getTime();
    const accept = !existing?.final_report_at || (!existing.racked_at && body.racked_at != null) || sameRack;
    if (accept) {
      if (Array.isArray(body.steps_executed)) patch.steps_executed = body.steps_executed;
      for (const k of FINAL_JSON) if (has(k) && Array.isArray(body[k])) patch[k] = body[k];
      if (body.phase === "done") patch.final_report_at = patch.updated_at;
    } else {
      delete patch.steps_executed;
    }
  }

  const { error } = await supabase
    .from("brew_status").upsert(patch, { onConflict: "source_id" });
  if (error) return json({ error: error.message }, 500);

  // Pi:ns värden gäller på kortet. source_id och pi_brew_id kan båda peka på bryggden.
  const brewIds = [sourceId, body.pi_brew_id].filter(Boolean);
  const brewPatch: Record<string, unknown> = {};
  // Pitchtiden ersätter "Sätt till Jäser"-stämpeln: dygnsräkningen utgår från den.
  if (patch.fermentation_start && body.fermentation_start_source !== "recipe") {
    brewPatch.fermentation_start = patch.fermentation_start;
  }
  // Uppmätt OG ersätter receptets (receptets finns kvar i recipe.og som "planerat").
  if (body.og_source === "pill" && patch.og != null) brewPatch.original_gravity = patch.og;
  if (patch.fg_expected != null) brewPatch.final_gravity = patch.fg_expected;
  // Skriv bara fält som faktiskt ändrats — varje skrivning är ett realtime-event.
  if (Object.keys(brewPatch).length) {
    const { data: current } = await supabase
      .from("brew_readings").select("id, fermentation_start, original_gravity, final_gravity").in("id", brewIds);
    const same = (k: string, a: unknown, b: unknown) =>
      a == null || b == null ? a == b
        : k === "fermentation_start" ? new Date(a as string).getTime() === new Date(b as string).getTime()
        : Number(a) === Number(b);
    for (const row of current ?? []) {
      const diff = Object.fromEntries(Object.entries(brewPatch).filter(([k, v]) => !same(k, (row as any)[k], v)));
      if (Object.keys(diff).length) await supabase.from("brew_readings").update(diff).eq("id", row.id);
    }
  }

  // Slutrapport med racked_at = tappat på fat, inte helt klart i Öl-assistenten.
  if (patch.final_report_at && patch.racked_at) {
    const { error: rackError } = await supabase.from("brew_readings").update({
      status: "Tappad på fat",
      fermentation_end: (body.fermenting_done_at ?? body.racked_at) as string,
      linked_controller_id: null,
      linked_pill_id: null,
    }).or(`id.eq.${sourceId}${body.pi_brew_id ? `,id.eq.${body.pi_brew_id}` : ""}`)
      .not("status", "in", '("Klar","Completed","Arkiverad","Archived")');
    if (rackError) return json({ error: rackError.message }, 500);
  }

  return json({ ok: true, source_id: sourceId });
});
