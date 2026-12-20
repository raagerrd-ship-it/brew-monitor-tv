import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { decodeJpegBytes, fetchImageBytes, processBackground, simpleHash, type BgSettings } from "../_shared/image-processing.ts";
import { uploadBackground } from "../_shared/sonos-storage.ts";

const LABEL_BACKGROUND_SETTINGS: BgSettings = {
  blur: 40,
  brightness: 50,
  contrast: 1,
  saturation: 1,
  vignette: 0,
  topGradientOpacity: 0,
  topGradientHeight: 0,
};

async function resolveLabelBackground(supabase: any, labelUrl: string): Promise<string | null> {
  try {
    const { data: existing } = await supabase
      .from("brew_day_session")
      .select("label_url, label_background_url")
      .eq("id", 1)
      .maybeSingle();
    if (existing?.label_url === labelUrl && existing.label_background_url) return existing.label_background_url;

    const bytes = await fetchImageBytes(labelUrl);
    const decoded = bytes ? await decodeJpegBytes(bytes) : null;
    if (!decoded) return null;
    const processed = await processBackground(
      decoded.data, decoded.width, decoded.height, 640, 640, LABEL_BACKGROUND_SETTINGS,
    );
    return uploadBackground(supabase, processed, `brew-day-${simpleHash(labelUrl)}.jpg`);
  } catch (error) {
    console.error("[ReceiveBrewDay] Label background failed:", error);
    return null;
  }
}

const SECRETS = [
  Deno.env.get("BREW_INGEST_SECRET"),
  Deno.env.get("BREW_INGEST_SECRET_2"),
].filter(Boolean);

const num = (v: unknown) => (v == null || v === "" || isNaN(Number(v)) ? null : Number(v));
const int = (v: unknown) => { const n = num(v); return n == null ? null : Math.round(n); };
const str = (v: unknown, max = 200) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

  const provided = req.headers.get("x-brew-secret");
  if (!provided || !SECRETS.includes(provided)) return json({ error: "Unauthorized" }, 401);

  const body = await req.json().catch(() => null);
  if (!body || typeof body.active !== "boolean") return json({ error: "active (boolean) krävs" }, 400);
  if (body.label_url != null && typeof body.label_url !== "string") return json({ error: "label_url must be a string or null" }, 400);

  const step = body.step ?? {};
  const next = body.next_step && typeof body.next_step === "object" ? body.next_step : null;
  const items = Array.isArray(body.items)
    ? body.items.slice(0, 50).map((i: Record<string, unknown>, idx: number) => ({
        id: str(i?.id, 80) ?? String(idx),
        name: str(i?.name) ?? "—",
        amount: num(i?.amount),
        unit: str(i?.unit, 20),
        at_min: num(i?.at_min),
        checked: i?.checked === true,
      }))
    : [];

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const labelUrl = body.active ? str(body.label_url, 500) : null;
  const labelBackgroundUrl = labelUrl ? await resolveLabelBackground(supabase, labelUrl) : null;
  const row = body.active
    ? {
        id: 1, active: true,
        recipe_name: str(body.recipe_name),
        step_id: str(step.id, 80), step_kind: str(step.kind, 40), step_title: str(step.title),
        target_temp_c: num(step.target_temp_c),
        items, updated_at: new Date().toISOString(),
        step_index: int(body.step_index ?? step.index),
        step_count: int(body.step_count ?? step.count),
        next_step_title: str(next?.title),
        next_step_minutes: int(next?.minutes),
        next_step_items: Array.isArray(next?.items) ? next.items.length : int(next?.items),
        step_started_at: str(body.step_started_at ?? step.started_at, 60),
        label_url: labelUrl,
        label_background_url: labelBackgroundUrl,
      }
    : {
        id: 1, active: false, items: [], updated_at: new Date().toISOString(),
        label_url: null, label_background_url: null,
        step_index: null, step_count: null, next_step_title: null,
        next_step_minutes: null, next_step_items: null, step_started_at: null,
      };
  const { error } = await supabase.from("brew_day_session").upsert(row, { onConflict: "id" });
  if (error) return json({ error: error.message }, 500);
  return json({ ok: true });
});
