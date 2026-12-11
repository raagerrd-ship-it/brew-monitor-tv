// Local HTTP checks: test secrets and mocked storage, never production reads or writes.
Deno.test("pi-say contract", async (t) => {
  const originalServe = Deno.serve;
  const originalGet = Deno.env.get;
  const originalFetch = globalThis.fetch;
  let handler: ((req: Request) => Response | Promise<Response>) | undefined;
  // In-memory tables.
  let state: Record<string, unknown> | null = null;
  let acks: { id: string; acked_at: string; acked_by: string | null }[] = [];
  let timer: Record<string, unknown> = { is_active: true, is_paused: false, paused_at: null, remaining_seconds: 1200, total_seconds: 3600, label: "Kok", milestones: [{ at_min: 10 }], last_push_at: "2026-12-11T14:39:00Z", wizard_step: "boil" };
  let hasTimer = true;
  const writes: string[] = [];
  // say_clip rows, uploaded files and ElevenLabs calls.
  type Row = { label: string; text: string; fil: string; status: string; error: string | null; updated_at: string };
  let clipRows: Row[] = [];
  const uploads: string[] = [];
  const spoken: { text: string; model: string; url: string }[] = [];
  let elevenFails = false;
  let gate: Promise<void> = Promise.resolve();
  const background: Promise<unknown>[] = [];
  (globalThis as Record<string, unknown>).EdgeRuntime = { waitUntil: (p: Promise<unknown>) => background.push(p) };
  const settle = async () => { await Promise.all(background.splice(0)); };
  Deno.serve = ((fn: typeof handler) => { handler = fn; }) as typeof Deno.serve;
  Deno.env.get = (key: string) => ({ PI_BLE_INGEST_SECRET: "test-pi", BREW_INGEST_SECRET: "test-brew", BREW_INGEST_SECRET_2: "test-brew-2", SUPABASE_URL: "https://test.invalid", SUPABASE_SERVICE_ROLE_KEY: "test-service-key", ELEVENLABS_API_KEY: "test-eleven" }[key]);
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const method = init?.method ?? "GET";
    const table = url.pathname.split("/").pop();
    const ok = (data: unknown) => new Response(JSON.stringify(data), { status: 200, headers: { "Content-Type": "application/json" } });
    if (url.hostname === "api.elevenlabs.io") {
      const b = JSON.parse(String(init?.body));
      await gate;
      spoken.push({ text: b.text, model: b.model_id, url: url.pathname + url.search });
      return elevenFails ? new Response("quota_exceeded", { status: 401 }) : new Response(new Uint8Array([1, 2, 3]), { status: 200 });
    }
    if (url.pathname === "/storage/v1/object/sign/say-clips") {
      return ok(JSON.parse(String(init?.body)).paths.map((path: string) => ({ path, error: null, signedURL: `/object/sign/say-clips/${path}?token=t` })));
    }
    if (url.pathname.startsWith("/storage/v1/object/say-clips/")) { uploads.push(table!); return ok({ Key: `say-clips/${table}` }); }
    if (table === "say_clip") {
      if (method === "GET") return ok(clipRows);
      if (method === "POST") {
        const row = JSON.parse(String(init?.body)) as Row;
        if (clipRows.some((r) => r.label === row.label)) return ok([]);
        clipRows.push(row);
        return ok([{ label: row.label }]);
      }
      const q = (k: string) => url.searchParams.get(k)?.replace("eq.", "");
      const hit = clipRows.filter((r) => (!q("label") || r.label === q("label")) && (!q("fil") || r.fil === q("fil")) && (!q("updated_at") || r.updated_at === q("updated_at")));
      for (const r of hit) Object.assign(r, JSON.parse(String(init?.body)));
      return ok(hit.map((r) => ({ label: r.label })));
    }
    if (method !== "GET") writes.push(`${method} ${table}`);
    if (table === "say_state" && method === "POST") { state = JSON.parse(String(init?.body)); return new Response(null, { status: 201 }); }
    if (table === "say_state") return ok(state ? [state] : []);
    if (table === "say_ack" && method === "POST") {
      for (const row of JSON.parse(String(init?.body))) acks = [...acks.filter((a) => a.id !== row.id), row];
      return new Response(null, { status: 201 });
    }
    if (table === "say_ack" && method === "DELETE") {
      const cutoff = Date.parse(url.searchParams.get("acked_at")!.replace("lt.", ""));
      acks = acks.filter((a) => Date.parse(a.acked_at) >= cutoff);
      return new Response(null, { status: 204 });
    }
    if (table === "say_ack") return ok(acks.map(({ id }) => ({ id })));
    if (table === "cached_external_timer" && method === "GET") return ok(hasTimer ? [timer] : []);
    throw new Error(`Unexpected request ${method} ${url}`);
  };
  const item = (id: string, extra: Record<string, unknown> = {}) => ({ id, text: "Blå. Diacetylvilan börjar.", rum: "Bryggeriet", larm: false, since: 1796990453.0, "gånger": 12, ...extra });
  const eq = (a: unknown, b: unknown, msg: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`); };
  try {
    await import("./index.ts");
    const call = (method: string, hdrs: Record<string, string>, body?: unknown) =>
      handler!(new Request("https://test.invalid/pi-say", { method, headers: { "Content-Type": "application/json", ...hdrs }, body: body === undefined ? undefined : JSON.stringify(body) }));
    const pi = { "x-pi-secret": "test-pi" };
    const brew = { "x-brew-secret": "test-brew" };

    await t.step("no or wrong key returns 401", async () => {
      eq((await call("POST", {}, { pending: [] })).status, 401, "no key");
      eq((await call("POST", { "x-pi-secret": "wrong" }, { pending: [] })).status, 401, "wrong pi");
      eq((await call("GET", { "x-brew-secret": "wrong" })).status, 401, "wrong brew");
      eq((await call("GET", { "x-brew-secret": "test-pi" })).status, 401, "pi key as brew");
    });
    await t.step("other methods return 405", async () => {
      eq((await call("GET", pi)).status, 405, "pi GET");
      eq((await call("PUT", brew, {})).status, 405, "brew PUT");
      eq((await call("DELETE", pi)).status, 405, "pi DELETE");
    });
    await t.step("brew GET without row returns empty", async () => {
      eq(await (await call("GET", brew)).json(), { pending: [], updated_at: null, sent_at: null }, "empty");
    });
    const bad: unknown[] = [
      {}, { pending: "x" }, { pending: Array.from({ length: 51 }, (_, i) => item(`a${i}`)) },
      { pending: [item("")] }, { pending: [item("x".repeat(201))] }, { pending: [item("a", { text: "x".repeat(501) })] },
      { pending: [item("a", { rum: "x".repeat(61) })] }, { pending: [item("a", { larm: "nej" })] },
      { pending: [item("a", { since: "nu" })] }, { pending: [item("a", { "gånger": -1 })] }, { pending: [item("a", { "gånger": 1.5 })] },
      { pending: [item("a")], sent_at: "igår" }, [],
    ];
    for (const [i, body] of bad.entries()) {
      await t.step(`invalid pi body #${i} returns 400 without writing`, async () => {
        writes.length = 0;
        eq((await call("POST", pi, body)).status, 400, "status");
        eq(writes, [], "writes");
      });
    }
    await t.step("pi post stores state, returns no acks and the timer", async () => {
      writes.length = 0;
      const res = await call("POST", pi, { pending: [item("steg:7663"), item("larm:1", { larm: true })], sent_at: "2026-12-11T14:40:00Z" });
      eq(res.status, 200, "status");
      eq(await res.json(), { acks: [], timer, clips: [] }, "body");
      eq((state as Record<string, unknown>).id, "brewpi", "row id");
      eq((state as Record<string, unknown>).sent_at, "2026-12-11T14:40:00Z", "sent_at");
      if (writes.some((w) => w.includes("cached_external_timer"))) throw new Error("timer was written");
    });
    await t.step("brew GET lists pending", async () => {
      const body = await (await call("GET", { "x-brew-secret": "test-brew-2" })).json();
      eq(body.pending.map((p: { id: string }) => p.id), ["steg:7663", "larm:1"], "pending");
      eq(body.sent_at, "2026-12-11T14:40:00Z", "sent_at");
    });
    await t.step("brew post without ack returns 400", async () => {
      eq((await call("POST", brew, {})).status, 400, "empty");
      eq((await call("POST", brew, { ack: "" })).status, 400, "blank");
      eq((await call("POST", brew, { ack_all: false })).status, 400, "false");
    });
    await t.step("single ack hides it for brew and reaches the pi", async () => {
      eq(await (await call("POST", brew, { ack: "steg:7663" })).json(), { ok: true, acked: 1 }, "ack");
      eq(acks[0].acked_by, "brew-master", "acked_by");
      const get = await (await call("GET", brew)).json();
      eq(get.pending.map((p: { id: string }) => p.id), ["larm:1"], "pending");
      const res = await (await call("POST", pi, { pending: [item("steg:7663"), item("larm:1")] })).json();
      eq(res.acks, ["steg:7663"], "acks");
    });
    await t.step("acks for ids not posted are not returned", async () => {
      const res = await (await call("POST", pi, { pending: [item("larm:1")] })).json();
      eq(res.acks, [], "acks");
    });
    await t.step("ack_all acks everything pending", async () => {
      await call("POST", pi, { pending: [item("a"), item("b"), item("c")] });
      eq(await (await call("POST", brew, { ack_all: true })).json(), { ok: true, acked: 3 }, "ack_all");
      eq((await (await call("GET", brew)).json()).pending, [], "pending");
      eq((await (await call("POST", pi, { pending: [item("a"), item("b"), item("c")] })).json()).acks, ["a", "b", "c"], "acks");
    });
    await t.step("acks older than 7 days are removed, missing timer is null", async () => {
      acks = [{ id: "old", acked_at: new Date(Date.now() - 8 * 864e5).toISOString(), acked_by: "brew-master" }, { id: "new", acked_at: new Date(Date.now() - 6 * 864e5).toISOString(), acked_by: "brew-master" }];
      hasTimer = false;
      const res = await (await call("POST", pi, { pending: [item("old"), item("new")] })).json();
      eq(res, { acks: ["new"], timer: null, clips: [] }, "body");
      eq(acks.map((a) => a.id), ["new"], "remaining");
    });

    const post = async () => (await (await call("POST", pi, { pending: [] })).json()).clips;
    const brewTimer = (milestones: unknown[], extra: Record<string, unknown> = {}) => ({ is_active: true, is_paused: false, paused_at: null, remaining_seconds: 1200, total_seconds: 3600, label: "Kok", milestones, last_push_at: null, wizard_step: "boil", ...extra });
    const hop = "Dags för humlegiva. 40 gram Citra.";
    await t.step("inactive timer gives no clips and no rows", async () => {
      hasTimer = true;
      timer = brewTimer([{ label: "40 g Citra (Boil)", time: 600 }], { is_active: false });
      eq(await post(), [], "clips");
      eq([clipRows.length, spoken.length], [0, 0], "nothing started");
    });
    await t.step("first post queues every milestone but the current one, in the background", async () => {
      timer = brewTimer([
        { label: "Höj till 72 °C — Försockringsrast", time: 3000, current: true },
        { label: "40 g Citra (Boil)", time: 600 },
        { label: "40 g Citra (Whirlpool)", time: 300 },
        { label: "Kylning & överföring", time: 0 },
      ]);
      let release = () => {};
      gate = new Promise((r) => { release = r; });
      eq(await post(), [], "clips before generation");
      eq(clipRows.map((r) => [r.label, r.status]), [["40 g Citra (Boil)", "pending"], ["Kylning & överföring", "pending"]], "rows");
      eq(await post(), [], "second post while pending");
      release();
      await settle();
      eq(spoken.map((s) => s.text), [hop, "Timern är klar. Nästa steg: Kylning & överföring."], "one call per sentence");
      eq([spoken[0].model, spoken[0].url], ["eleven_v4", "/v1/text-to-speech/qR801wfGbt4yozOoeFIY?output_format=mp3_44100_128"], "voice, model, format");
      eq(uploads.length, 2, "uploads");
      eq(clipRows.map((r) => r.status), ["done", "done"], "status");
    });
    await t.step("done clips are returned; the same sentence shares one file and costs nothing more", async () => {
      const clips = await post();
      await settle();
      eq(clips.map((c: { label: string }) => c.label), ["40 g Citra (Boil)", "40 g Citra (Whirlpool)", "Kylning & överföring"], "labels");
      eq([clips[0].text, clips[0].fil, clips[1].fil], [hop, clipRows[0].fil, clipRows[0].fil], "shared file");
      if (!/^bd-[0-9a-f]{12}$/.test(clips[0].fil)) throw new Error(`fil ${clips[0].fil}`);
      if (!clips[0].url.startsWith("https://test.invalid/storage/v1/object/sign/say-clips/") || !clips[0].url.includes(`${clips[0].fil}.mp3`)) throw new Error(`url ${clips[0].url}`);
      eq(spoken.length, 2, "no new calls");
    });
    await t.step("timer without milestones gets its own label; with milestones it does not", async () => {
      timer = brewTimer([], { label: "Testtimern" });
      await post(); await settle();
      eq((await post()).map((c: { text: string }) => c.text), ["Testtimern är klar."], "own label");
      timer = brewTimer([], { label: "Testtimern", total_seconds: 0 });
      eq(await post(), [], "no total");
    });
    await t.step("a failed generation is stored as error and retried only after 10 minutes", async () => {
      elevenFails = true;
      timer = brewTimer([{ label: "Rör om", time: 60 }]);
      const before = spoken.length;
      await post(); await settle();
      const row = clipRows.find((r) => r.label === "Rör om")!;
      eq(row.status, "error", "status");
      if (!row.error?.includes("401")) throw new Error(`error ${row.error}`);
      eq(await post(), [], "no clip"); await settle();
      eq(spoken.length, before + 1, "no retry yet");
      elevenFails = false;
      row.updated_at = new Date(Date.now() - 11 * 60 * 1000).toISOString();
      await post(); await settle();
      eq([spoken.length, row.status, row.error], [before + 2, "done", null], "retried");
    });
    await t.step("at most 10 are generated per post", async () => {
      timer = brewTimer(Array.from({ length: 12 }, (_, i) => ({ label: `Steg ${i}`, time: 60 * (i + 1) })));
      const before = spoken.length;
      await post(); await settle();
      eq(spoken.length, before + 10, "first post");
      await post(); await settle();
      eq(spoken.length, before + 12, "second post");
      eq((await post()).length, 12, "all done");
      if (writes.some((w) => w.includes("cached_external_timer"))) throw new Error("timer was written");
    });
  } finally {
    delete (globalThis as Record<string, unknown>).EdgeRuntime;
    Deno.serve = originalServe;
    Deno.env.get = originalGet;
    globalThis.fetch = originalFetch;
  }
});
