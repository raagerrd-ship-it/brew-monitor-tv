import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { chillerVisibility, type ChillerSession } from "@/lib/chiller-session";

type Listener = (row: ChillerSession | null | undefined) => void; // undefined = ladda om
const listeners = new Set<Listener>();

/** Anropas från data-updates-kanalen i useBrewData (realtid eller omladdning). */
export function notifyChiller(row?: ChillerSession | null) {
  listeners.forEach((l) => l(row));
}

/** Glykolkylarens session när kortet ska visas, annars null. */
export function useChillerSession(enabled: boolean): ChillerSession | null {
  const [row, setRowRaw] = useState<ChillerSession | null>(null);
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    const setRow = (r: ChillerSession | null) => setRowRaw((prev) => (prev?.updated_at === r?.updated_at ? prev : r ? { ...r, chart: r.chart ?? null } : null));
    const load = async () => {
      const { data } = await supabase.from("chiller_session").select("*").eq("id", "glycol").maybeSingle();
      setRow((data as unknown as ChillerSession) ?? null);
    };
    load();
    const listener: Listener = (r) => (r === undefined ? load() : setRow(r));
    listeners.add(listener);
    const resume = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    return () => {
      listeners.delete(listener);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
    };
  }, [enabled]);

  const { visible, changeAt } = chillerVisibility(row, Date.now());
  // En timeout till exakt tidpunkten då synligheten ändras, ingen poll.
  useEffect(() => {
    if (changeAt == null) return;
    const t = setTimeout(() => setTick((n) => n + 1), Math.min(Math.max(changeAt - Date.now(), 0) + 100, 2_147_000_000));
    return () => clearTimeout(t);
  }, [changeAt]);

  return enabled && visible ? row : null;
}

/** Varningar och notiser från glykolraden, oavsett kortets synlighet. */
export function useChillerAlerts(): { warnings: string[]; notices: string[]; watch_pct: number | null; watch_at: string | null } {
  const [row, setRow] = useState<ChillerSession | null>(null);

  useEffect(() => {
    const load = async () => {
      const { data } = await supabase.from("chiller_session").select("*").eq("id", "glycol").maybeSingle();
      setRow((data as unknown as ChillerSession) ?? null);
    };
    load();
    const listener: Listener = (r) => (r === undefined ? load() : setRow(r ?? null));
    listeners.add(listener);
    const resume = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    return () => {
      listeners.delete(listener);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
    };
  }, []);

  return {
    warnings: Array.isArray(row?.warnings) ? row.warnings : [],
    notices: Array.isArray(row?.notices) ? row.notices : [],
    watch_pct: row?.watch_pct ?? null,
    watch_at: row?.watch_at ?? null,
  };
}
