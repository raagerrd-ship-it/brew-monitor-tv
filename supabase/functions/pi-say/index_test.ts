// Local HTTP checks: test secrets and mocked storage, never production reads or writes.
Deno.test("pi-say contract", async (t) => {
  const originalServe = Deno.serve;
  const originalGet = Deno.env.get;
  const originalFetch = globalThis.fetch;
  let handler: ((req: Request) => Response | Promise<Response>) | undefined;
  // In-memory tables.
  let state: Record<string, unknown> | null = null;
  let acks: { id: string; acked_at: string; acked_by: string | null }[] = [];
  const timer = { is_active: true, is_paused: false, paused_at: null, remaining_seconds: 1200, total_seconds: 3600, label: "Kok", milestones: [{ at_min: 10 }], last_push_at: "2026-12-11T14:39:00Z", wizard_step: "boil" };
  let hasTimer = true;
  const writes: string[] = [];
  Deno.serve = ((fn: typeof handler) => { handler = fn; }) as typeof Deno.serve;
  Deno.env.get = (key: string) => ({ PI_BLE_INGEST_SECRET: "test-pi", BREW_INGEST_SECRET: "test-brew", BREW_INGEST_SECRET_2: "test-brew-2", SUPABASE_URL: "https://test.invalid", SUPABASE_SERVICE_ROLE_KEY: "test-service-key" }[key]);
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const method = init?.method ?? "GET";
    const table = url.pathname.split("/").pop();
    const ok = (data: unknown) => new Response(JSON.stringify(data), { status: 200, headers: { "Content-Type": "application/json" } });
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
      eq(await res.json(), { acks: [], timer }, "body");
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
      eq(res, { acks: ["new"], timer: null }, "body");
      eq(acks.map((a) => a.id), ["new"], "remaining");
    });
  } finally {
    Deno.serve = originalServe;
    Deno.env.get = originalGet;
    globalThis.fetch = originalFetch;
  }
});
