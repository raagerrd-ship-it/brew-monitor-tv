import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const PI_SECRET = Deno.env.get("PI_BLE_INGEST_SECRET");
const BREW_SECRETS = [Deno.env.get("BREW_INGEST_SECRET"), Deno.env.get("BREW_INGEST_SECRET_2")].filter(Boolean);
const headers = {
  ...corsHeaders,
  "Access-Control-Allow-Headers": `${corsHeaders["Access-Control-Allow-Headers"]}, x-pi-secret, x-brew-secret`,
  "Content-Type": "application/json",
};
const TIMER_FIELDS = "is_active, is_paused, paused_at, remaining_seconds, total_seconds, label, milestones, last_push_at, wizard_step";
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const validId = (v: unknown): v is string => typeof v === "string" && v.length >= 1 && v.length <= 200;
const validItem = (p: unknown) =>
  isObj(p) && validId(p.id) &&
  typeof p.text === "string" && p.text.length <= 500 &&
  typeof p.rum === "string" && p.rum.length <= 60 &&
  typeof p.larm === "boolean" &&
  typeof p.since === "number" && Number.isFinite(p.since) &&
  Number.isInteger(p["gånger"]) && (p["gånger"] as number) >= 0;

Deno.serve(async (req) => {
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
  if (req.method === "OPTIONS") return new Response("ok", { headers });

  const piSecret = req.headers.get("x-pi-secret");
  const brewSecret = req.headers.get("x-brew-secret");
  const isPi = !!piSecret && piSecret === PI_SECRET;
  const isBrew = !piSecret && !!brewSecret && BREW_SECRETS.includes(brewSecret);
  if (!isPi && !isBrew) return json({ error: "Unauthorized" }, 401);
  if (req.method !== "POST" && !(isBrew && req.method === "GET")) return json({ error: "Method not allowed" }, 405);

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const fail = () => json({ error: "Database error" }, 500);
  const now = new Date().toISOString();

  if (req.method === "GET") {
    const [state, acks] = await Promise.all([
      supabase.from("say_state").select("pending, updated_at, sent_at").eq("id", "brewpi").maybeSingle(),
      supabase.from("say_ack").select("id"),
    ]);
    if (state.error || acks.error) return fail();
    if (!state.data) return json({ pending: [], updated_at: null, sent_at: null });
    const acked = new Set((acks.data ?? []).map((a) => a.id));
    const pending = (Array.isArray(state.data.pending) ? state.data.pending : []).filter((p: { id: string }) => !acked.has(p.id));
    return json({ pending, updated_at: state.data.updated_at, sent_at: state.data.sent_at });
  }

  const body = await req.json().catch(() => null);
  if (!isObj(body)) return json({ error: "body must be an object" }, 400);

  if (isPi) {
    if (!Array.isArray(body.pending) || body.pending.length > 50 || !body.pending.every(validItem)) {
      return json({ error: "pending must be an array of at most 50 valid items" }, 400);
    }
    const sentAt = body.sent_at ?? null;
    if (sentAt !== null && (typeof sentAt !== "string" || isNaN(Date.parse(sentAt)))) {
      return json({ error: "sent_at must be an ISO timestamp" }, 400);
    }
    const up = await supabase.from("say_state").upsert(
      { id: "brewpi", pending: body.pending, sent_at: sentAt, updated_at: now }, { onConflict: "id" });
    if (up.error) return fail();
    const del = await supabase.from("say_ack").delete().lt("acked_at", new Date(Date.now() - WEEK_MS).toISOString());
    if (del.error) return fail();
    const [acks, timer] = await Promise.all([
      supabase.from("say_ack").select("id"),
      supabase.from("cached_external_timer").select(TIMER_FIELDS).eq("external_user_id", "brew-master").maybeSingle(),
    ]);
    if (acks.error || timer.error) return fail();
    const acked = new Set((acks.data ?? []).map((a) => a.id));
    const ids = [...new Set((body.pending as { id: string }[]).map((p) => p.id))];
    return json({ acks: ids.filter((id) => acked.has(id)), timer: timer.data ?? null });
  }

  let ids: string[];
  if (body.ack_all === true) {
    const state = await supabase.from("say_state").select("pending").eq("id", "brewpi").maybeSingle();
    if (state.error) return fail();
    const pending = Array.isArray(state.data?.pending) ? state.data.pending : [];
    ids = [...new Set(pending.map((p: { id: string }) => p.id).filter(validId))] as string[];
  } else if (validId(body.ack)) {
    ids = [body.ack];
  } else {
    return json({ error: "ack (string, 1–200 tecken) eller ack_all: true krävs" }, 400);
  }
  if (ids.length) {
    const { error } = await supabase.from("say_ack").upsert(
      ids.map((id) => ({ id, acked_at: now, acked_by: "brew-master" })), { onConflict: "id" });
    if (error) return fail();
  }
  return json({ ok: true, acked: ids.length });
});
