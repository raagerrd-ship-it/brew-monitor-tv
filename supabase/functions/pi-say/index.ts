import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { clipFile, spokenText } from "./spoken-text.ts";

const PI_SECRET = Deno.env.get("PI_BLE_INGEST_SECRET");
const BREW_SECRETS = [Deno.env.get("BREW_INGEST_SECRET"), Deno.env.get("BREW_INGEST_SECRET_2")].filter(Boolean);
const headers = {
  ...corsHeaders,
  "Access-Control-Allow-Headers": `${corsHeaders["Access-Control-Allow-Headers"]}, x-pi-secret, x-brew-secret`,
  "Content-Type": "application/json",
};
const TIMER_FIELDS = "is_active, is_paused, paused_at, remaining_seconds, total_seconds, label, milestones, last_push_at, wizard_step";
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const BUCKET = "say-clips";
const VOICE_ID = "qR801wfGbt4yozOoeFIY"; // Elin
const MODEL_ID = "eleven_v4";
const RETRY_MS = 10 * 60 * 1000;
const MAX_GENERATE = 10;
const URL_TTL_S = 60 * 60;

type Clip = { label: string; text: string; fil: string };
type ClipRow = Clip & { status: string; updated_at: string };
// deno-lint-ignore no-explicit-any
type Db = any;

// Labels that need a sentence: every milestone except the running rest, or the timer's own label when it has none.
async function wantedClips(timer: Record<string, unknown> | null): Promise<Clip[]> {
  if (!timer || timer.is_active !== true) return [];
  const milestones = Array.isArray(timer.milestones) ? timer.milestones : [];
  const timerLabel = typeof timer.label === "string" ? timer.label : null;
  const raw: [string, number | null][] = milestones
    .filter((m) => isObj(m) && m.current !== true && typeof m.label === "string" && m.label.trim())
    .map((m) => [m.label.trim(), typeof m.time === "number" ? m.time : null]);
  if (!milestones.length && timerLabel?.trim() && Number(timer.total_seconds) > 0) raw.push([timerLabel.trim(), null]);
  const out: Clip[] = [];
  for (const [label, time] of raw) {
    if (label.length > 200 || out.some((c) => c.label === label)) continue;
    const text = spokenText(label, time, timerLabel, milestones.length > 0);
    out.push({ label, text, fil: await clipFile(text) });
  }
  return out;
}

async function generate(supabase: Db, clip: Clip) {
  const done = (patch: Record<string, unknown>) =>
    supabase.from("say_clip").update({ ...patch, updated_at: new Date().toISOString() }).eq("fil", clip.fil);
  try {
    const key = Deno.env.get("ELEVENLABS_API_KEY");
    if (!key) throw new Error("ElevenLabs is not connected to this project");
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({ text: clip.text, model_id: MODEL_ID }),
    });
    if (!res.ok) throw new Error(`ElevenLabs [${res.status}]: ${await res.text()}`);
    const up = await supabase.storage.from(BUCKET).upload(`${clip.fil}.mp3`, await res.arrayBuffer(), { contentType: "audio/mpeg", upsert: true });
    if (up.error) throw new Error(`Storage: ${up.error.message}`);
    await done({ status: "done", error: null });
  } catch (e) {
    console.error(`pi-say clip ${clip.fil} failed:`, e);
    await done({ status: "error", error: String(e instanceof Error ? e.message : e).slice(0, 500) });
  }
}

// Returns the finished clips and starts generation (in the background) for the missing ones.
async function resolveClips(supabase: Db, wanted: Clip[]): Promise<(Clip & { url: string })[] | null> {
  if (!wanted.length) return [];
  const [byLabel, byFil] = await Promise.all([
    supabase.from("say_clip").select("label, text, fil, status, updated_at").in("label", wanted.map((c) => c.label)),
    supabase.from("say_clip").select("label, text, fil, status, updated_at").in("fil", wanted.map((c) => c.fil)),
  ]);
  if (byLabel.error || byFil.error) return null;
  const labelRows = byLabel.data as unknown as ClipRow[];
  const filRows = byFil.data as unknown as ClipRow[];
  const now = new Date().toISOString();
  const stale = (r: ClipRow) => r.status !== "done" && Date.now() - Date.parse(r.updated_at) > RETRY_MS;
  const done: Clip[] = [];
  const claimed: Clip[] = [];
  const queued = new Set<string>();
  for (const clip of wanted) {
    const same = filRows.find((r) => r.fil === clip.fil); // same sentence = same file, whatever the label
    if (same?.status === "done") { done.push(clip); continue; }
    if (queued.has(clip.fil) || claimed.length >= MAX_GENERATE || (same && !stale(same))) continue;
    queued.add(clip.fil);
    const pending = { text: clip.text, fil: clip.fil, status: "pending", error: null, updated_at: now };
    const old = same ?? labelRows.find((r) => r.label === clip.label); // retry, or the label got a new sentence
    // Conditional writes: only the caller that wins the row generates.
    const won = old
      ? await supabase.from("say_clip").update(pending).eq("label", old.label).eq("updated_at", old.updated_at).select("label")
      : await supabase.from("say_clip").upsert({ label: clip.label, ...pending }, { onConflict: "label", ignoreDuplicates: true }).select("label");
    if (!won.error && won.data?.length) claimed.push(clip);
  }
  if (claimed.length) {
    const work = Promise.all(claimed.map((c) => generate(supabase, c)));
    // deno-lint-ignore no-explicit-any
    (globalThis as any).EdgeRuntime?.waitUntil(work);
  }
  if (!done.length) return [];
  const signed = await supabase.storage.from(BUCKET).createSignedUrls(done.map((c) => `${c.fil}.mp3`), URL_TTL_S);
  if (signed.error) return null;
  return done.flatMap((c, i) => signed.data[i]?.signedUrl ? [{ ...c, url: signed.data[i].signedUrl }] : []);
}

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
    const clips = await resolveClips(supabase, await wantedClips(timer.data));
    if (!clips) return fail();
    return json({ acks: ids.filter((id) => acked.has(id)), timer: timer.data ?? null, clips });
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
