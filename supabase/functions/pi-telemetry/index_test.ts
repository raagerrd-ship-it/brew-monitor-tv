import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

// Helt lokalt HTTP-test mot mockad PostgREST — inga produktionsrader skrivs.
Deno.test("regulating telemetry never reactivates or relinks a kegged beer", async (t) => {
  const originalServe = Deno.serve;
  const originalGet = Deno.env.get;
  const originalFetch = globalThis.fetch;
  let handler: ((req: Request) => Response | Promise<Response>) | undefined;
  const brewId = "22222222-2222-4222-8222-222222222222";
  const controllerId = "controller-full-id";
  const brew: Record<string, unknown> = {
    id: brewId,
    status: "Tappad på fat",
    linked_controller_id: null,
    linked_pill_id: null,
    pi_pending_at: null,
  };
  const tables: Record<string, Record<string, unknown>[]> = {
    brew_readings: [brew],
    rapt_temp_controllers: [{ controller_id: controllerId, actuation: "pi", linked_pill_id: null }],
    fermentation_learnings: [],
    pi_setpoint: [],
  };

  Deno.env.get = (key: string) => ({
    PI_BLE_INGEST_SECRET: "test-pi",
    SUPABASE_URL: "https://test.invalid",
    SUPABASE_SERVICE_ROLE_KEY: "test-service",
  }[key]);

  const matches = (row: Record<string, unknown>, key: string, expr: string) => {
    if (["select", "on_conflict"].includes(key)) return true;
    if (expr.startsWith("eq.")) return String(row[key] ?? "") === expr.slice(3);
    if (expr.startsWith("like.")) return String(row[key] ?? "").startsWith(expr.slice(5).replace(/[*%]$/, ""));
    if (expr === "not.is.null") return row[key] != null;
    throw new Error(`Unsupported mock filter ${key}=${expr}`);
  };

  globalThis.fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    if (url.hostname !== "test.invalid") throw new Error("Non-mock request");
    const table = url.pathname.split("/").pop()!;
    const rows = tables[table] ?? [];
    let result = rows.filter((row) => [...url.searchParams].every(([key, expr]) => matches(row, key, expr)));
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    if (init?.method === "PATCH") {
      for (const row of result) Object.assign(row, body);
    } else if (init?.method === "POST") {
      for (const item of Array.isArray(body) ? body : [body]) rows.push(item);
      result = [];
    }
    const object = new Headers(init?.headers).get("Accept")?.includes("vnd.pgrst.object");
    return new Response(JSON.stringify(object ? result[0] ?? null : result), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  try {
    Deno.serve = ((fn: (req: Request) => Response | Promise<Response>) => { handler = fn; }) as typeof Deno.serve;
    await import("./index.ts");
    const send = () => handler!(new Request("https://test.invalid/pi-telemetry", {
      method: "POST",
      headers: { "x-pi-secret": "test-pi", "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "rollup",
        controller_id: "controller",
        data: { regulating: true, profile: { brew_id: brewId } },
      }),
    }));

    await t.step("kegged beer stays kegged and unlinked", async () => {
      assertEquals((await send()).status, 200);
      assertEquals(brew.status, "Tappad på fat");
      assertEquals(brew.linked_controller_id, null);
      assertEquals(brew.linked_pill_id, null);
    });

    await t.step("ordinary fermenting beer still gets its tank link", async () => {
      brew.status = "Jäsning";
      assertEquals((await send()).status, 200);
      assertEquals(brew.status, "Jäsning");
      assertEquals(brew.linked_controller_id, controllerId);
    });
  } finally {
    Deno.serve = originalServe;
    Deno.env.get = originalGet;
    globalThis.fetch = originalFetch;
  }
});
