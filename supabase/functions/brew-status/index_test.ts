// Local HTTP contract checks: mocked PostgREST only, never production writes.
Deno.test("kegging and fully completed beer stay distinct", async (t) => {
  const originalServe = Deno.serve;
  const originalGet = Deno.env.get;
  const originalFetch = globalThis.fetch;
  const handlers: Record<string, (req: Request) => Response | Promise<Response>> = {};
  const sourceId = "11111111-1111-4111-8111-111111111111";
  const brewId = "22222222-2222-4222-8222-222222222222";
  const brew: Record<string, unknown> = { id: brewId, batch_id: `custom_${sourceId}`, status: "Jäsning", linked_controller_id: "tank", linked_pill_id: "pill", current_sg: 1.007, current_temp: 3.2 };
  const tables: Record<string, Record<string, unknown>[]> = { brew_readings: [brew], brew_status: [], pi_commands: [] };
  Deno.env.get = (key: string) => ({ PI_BLE_INGEST_SECRET: "test-pi", BREW_INGEST_SECRET: "test-brew", SUPABASE_URL: "https://test.invalid", SUPABASE_SERVICE_ROLE_KEY: "test-service" }[key]);
  const equal = (actual: unknown, expected: unknown) => {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  };
  globalThis.fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    if (url.hostname !== "test.invalid") throw new Error("Non-mock request");
    const table = url.pathname.split("/").pop()!;
    const rows = tables[table] ?? [];
    const matches = (row: Record<string, unknown>) => [...url.searchParams].every(([key, value]) => {
      if (["select", "on_conflict"].includes(key)) return true;
      if (key === "or") return value.slice(1, -1).split(",").some(expr => {
        const [col, _op, ...rest] = expr.split(".");
        return row[col] === rest.join(".");
      });
      if (value.startsWith("eq.")) return row[key] === value.slice(3);
      if (value.startsWith("not.in.")) return !value.slice(8, -1).replaceAll('"', '').split(",").includes(String(row[key]));
      if (value.startsWith("in.")) return value.slice(4, -1).replaceAll('"', '').split(",").includes(String(row[key]));
      throw new Error(`Unsupported mock filter ${key}=${value}`);
    });
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    let result = rows.filter(matches);
    if (init?.method === "POST") {
      const conflict = url.searchParams.get("on_conflict")!;
      const existing = rows.find(row => row[conflict] === body[conflict]);
      if (existing) Object.assign(existing, body); else rows.push(body);
      result = [existing ?? body];
    } else if (init?.method === "PATCH") {
      result.forEach(row => Object.assign(row, body));
    }
    const object = new Headers(init?.headers).get("Accept")?.includes("vnd.pgrst.object");
    return new Response(JSON.stringify(object ? result[0] ?? null : result), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  try {
    for (const name of ["brew-status", "brew-command"]) {
      Deno.serve = ((handler: (req: Request) => Response | Promise<Response>) => { handlers[name] = handler; }) as typeof Deno.serve;
      await import(`../${name}/index.ts`);
    }
    const call = (name: string, body: unknown, secret = name === "brew-status" ? "test-pi" : "test-brew") => handlers[name](new Request(`https://test.invalid/${name}`, { method: "POST", headers: { [name === "brew-status" ? "x-pi-secret" : "x-brew-secret"]: secret, "Content-Type": "application/json" }, body: JSON.stringify(body) }));
    const report = { source_id: sourceId, pi_brew_id: brewId, phase: "done", racked_at: "2026-12-20T19:04:23Z", fermenting_done_at: "2026-12-19T10:00:00Z" };
    await t.step("fermentation done alone is not kegged or fully completed", async () => {
      equal((await call("brew-status", { source_id: sourceId, pi_brew_id: brewId, phase: "done" })).status, 200);
      equal(brew.status, "Jäsning");
      equal(brew.linked_controller_id, "tank");
    });
    await t.step("rack report freezes the tank and preserves measured readings", async () => {
      equal((await call("brew-status", report)).status, 200);
      equal(brew.status, "Tappad på fat");
      equal(brew.linked_controller_id, null);
      equal(brew.linked_pill_id, null);
      equal(brew.current_sg, 1.007);
      equal(brew.current_temp, 3.2);
      equal(brew.fermentation_end, report.fermenting_done_at);
    });
    await t.step("repeated rack report remains kegged, never fully completed", async () => {
      equal((await call("brew-status", report)).status, 200);
      equal(brew.status, "Tappad på fat");
    });
    await t.step("only authenticated owner-app completed command hides the beer without a Pi command", async () => {
      const command = { id: `completed:${sourceId}`, source_id: sourceId, command: "completed" };
      equal((await call("brew-command", command, "wrong")).status, 401);
      equal(brew.status, "Tappad på fat");
      equal((await call("brew-command", command)).status, 200);
      equal(brew.status, "Klar");
      equal(tables.pi_commands, []);
      equal(brew.current_sg, 1.007);
    });
    await t.step("later Pi rack reports cannot undo owner completion", async () => {
      equal((await call("brew-status", report)).status, 200);
      equal(brew.status, "Klar");
    });
    await t.step("completion of an unknown beer returns 404 without writing", async () => {
      equal((await call("brew-command", { id: "missing", source_id: "33333333-3333-4333-8333-333333333333", command: "completed" })).status, 404);
      equal(tables.brew_readings.length, 1);
    });
  } finally {
    Deno.serve = originalServe;
    Deno.env.get = originalGet;
    globalThis.fetch = originalFetch;
  }
});
