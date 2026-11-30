import { stockholmFormat } from "@/lib/stockholm-time";

export type ChillerChart = {
  series: [number, number | null, number | null, number | null][];
  runs: [number, number][];
  lift?: [number, number][];
  lift_base?: [number, number][];
  lift_t?: [number, number][];
  lift_base_t?: [number, number][];
  watch?: ChillerWatch;
};

/** Vaktens egna data: [iso_tid, procent, lyft_K, restlyft_K, bad_C, luft_C, pumpar], äldst först. */
export type ChillerWatchStart = [string, number | null, number | null, number | null, number | null, number | null, unknown];
export type ChillerWatch = {
  starts: ChillerWatchStart[];
  levels: { M: number; info: number; weak: number; one: number };
  run?: [string, string];
};

/** Restlyft över denna gräns = varm omstart, som vakten inte bedömer. */
export const WARM_RESTART_K = 2;

export const watchMode = (s: ChillerSession) => !s.active && !!s.chart?.watch?.starts?.length;

/** Klartextrad för en start, t.ex. "16:05 · 182 % · lyft 35,0 K · restlyft 6,7 K · bad 15,8° · luft 19,7°". */
export function watchStartText([at, pct, lift, rest, bath, air]: ChillerWatchStart): string {
  const parts = [
    fmtEta(at),
    pct != null ? `${Math.round(pct)} %` : null,
    lift != null ? `lyft ${fmtC(lift)} K` : null,
    rest != null ? `restlyft ${fmtC(rest)} K` : null,
    bath != null ? `bad ${fmtC(bath)}°` : null,
    air != null ? `luft ${fmtC(air)}°` : null,
  ].filter(Boolean);
  if (rest != null && rest > WARM_RESTART_K) parts.push("varm omstart – bedöms inte");
  return parts.join(" · ");
}

/** Övre gräns för stapelskalan: jämnt 50-tal över högsta värde/nivå. */
export function watchScaleMax(w: ChillerWatch): number {
  const top = Math.max(w.levels.M, ...w.starts.map((p) => p[1] ?? 0));
  return Math.ceil((top * 1.08) / 50) * 50;
}

export interface ChillerSession {
  chart: ChillerChart | null;
  kind: string | null;
  active: boolean;
  level: string | null;
  advice: string | null;
  started_at: string | null;
  ends_by: string | null;
  ended_at: string | null;
  bath_c: number | null;
  bath_from_c: number | null;
  stop_c: number | null;
  rate_c_min: number | null;
  eta_at: string | null;
  compressor_on: boolean;
  after_runs_done: number | null;
  lift_pct: number | null;
  result: string | null;
  chiller_locked: boolean;
  warnings: string[];
  notices: string[];
  watch_pct?: number | null;
  watch_at?: string | null;
  sent_at: string | null;
  updated_at: string;
}

export const ACTIVE_STALE_MS = 5 * 60_000;
export const ENDED_SHOW_MS = 60 * 60_000;

/** Om kortet ska visas nu, och när svaret nästa gång kan ändras (ms-tidpunkt eller null). */
export function chillerVisibility(s: ChillerSession | null, now: number): { visible: boolean; changeAt: number | null } {
  if (!s) return { visible: false, changeAt: null };
  if (Array.isArray(s.warnings) && s.warnings.length > 0) return { visible: true, changeAt: null };
  if (s.active) {
    const until = Date.parse(s.updated_at) + ACTIVE_STALE_MS;
    return until > now ? { visible: true, changeAt: until } : { visible: false, changeAt: null };
  }
  if (s.ended_at) {
    const until = Date.parse(s.ended_at) + ENDED_SHOW_MS;
    return until > now ? { visible: true, changeAt: until } : { visible: false, changeAt: null };
  }
  return { visible: false, changeAt: null };
}

export const chillerTitle = (kind: string | null) =>
  kind === "test" ? "Gastest" : kind === "refill" ? "Påfyllning" : kind === "top" ? "Toppning" : "Glykolkylaren";

export const LEVEL_LABEL: Record<string, string> = {
  wait: "Mäter", rest: "Vilar", fill: "Fyll nu", check: "Kontrollera", stop: "Sluta", done: "Klart",
};

/** En decimal, svenskt decimalkomma (minus som −). */
export const fmtC = (v: number) => v.toFixed(1).replace(".", ",").replace("-", "−");
/** Mål: hela grader utan decimal, annars en decimal (som bryggdagskortets målgrader). */
export const fmtTarget = (v: number) => fmtC(v).replace(/,0$/, "");
export const fmtRate = (v: number) => `${v.toFixed(2).replace(".", ",").replace("-", "−")} °/min`;
const HM = stockholmFormat({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export const fmtEta = (iso: string) => HM.format(new Date(iso));

export const chartClock = (startedAt: string, seconds: number) => fmtEta(new Date(Date.parse(startedAt) + seconds * 1000).toISOString());
export const chartTicks = ([min, max]: [number, number], count = 4) => Array.from({ length: count }, (_, i) => min + (max - min) * i / (count - 1));
export const chartScale = (value: number, [min, max]: [number, number], from: number, to: number) => from + (value - min) / (max - min) * (to - from);
export const chartLines = (chart: ChillerChart) => ([1, 2, 3] as const).filter((index) => chart.series.some((p) => p[index] != null));
export function chartAxis([min, max]: [number, number], maxLabels: number) {
  for (let magnitude = 1; ; magnitude *= 10) {
    for (const unit of [1, 2, 5, 10]) {
      const step = unit * magnitude;
      const lower = Math.floor(min / step) * step;
      const upper = Math.max(lower + step * (maxLabels === 5 ? 2 : 1), Math.ceil(max / step) * step);
      const count = Math.round((upper - lower) / step) + 1;
      if (count <= maxLabels) return { domain: [lower, upper] as [number, number], ticks: Array.from({ length: count }, (_, i) => lower + i * step), step };
    }
  }
}
export function bathChartDomains(chart: ChillerChart, stop: number | null): { time: [number, number]; temperature: [number, number]; ticks: number[] } {
  const times = chart.series.map((p) => p[0]);
  const values = chart.series.flatMap((p) => p.slice(1).filter((v): v is number => v != null));
  if (stop != null) values.push(stop);
  const min = values.length ? Math.min(...values) : 0;
  const max = values.length ? Math.max(...values) : 1;
  const axis = chartAxis([min, max], 5);
  const start = times.length ? Math.min(...times) : 0;
  return { time: [start, Math.max(start + 1, ...times)], temperature: axis.domain, ticks: axis.ticks };
}
export function liftChartDomains(chart: ChillerChart): { minutes: [number, number]; heat: [number, number]; ticks: number[]; heatTicks: number[] } {
  const points = [...(chart.lift_t ?? []), ...(chart.lift_base_t ?? [])];
  const end = Math.max(10, ...points.map((p) => p[0]));
  const top = Math.max(30, Math.ceil(Math.max(0, ...points.map((p) => p[1])) / 10) * 10);
  return {
    minutes: [0, end], heat: [0, top],
    ticks: Array.from({ length: Math.floor(end / 10) + 1 }, (_, i) => i * 10),
    heatTicks: Array.from({ length: top / 10 + 1 }, (_, i) => i * 10),
  };
}
export const showLiftChart = (s: ChillerSession) => s.kind === "test" && !!s.chart && ((s.chart.lift_t?.length ?? 0) > 0 || (s.chart.lift_base_t?.length ?? 0) > 0);

/** Null observations start a new segment, never bridge a missing sensor reading. */
export function chartPath(points: [number, number | null][], x: (v: number) => number, y: (v: number) => number): string {
  let penDown = false;
  return points.map(([a, b]) => {
    if (b == null) { penDown = false; return ""; }
    const command = penDown ? "L" : "M";
    penDown = true;
    return `${command}${x(a)},${y(b)}`;
  }).join(" ");
}

/** Kompressorvaktens text i headern; null = visa inget. */
export function watchBadge(
  row: Pick<ChillerSession, "warnings" | "notices" | "watch_pct" | "watch_at"> | null,
  now: number,
): { text: string; tone: "warning" | "notice" | "ok"; stale: boolean; title: string } | null {
  if (!row || row.watch_pct == null) return null;
  const tone = row.warnings?.length ? "warning" : row.notices?.length ? "notice" : "ok";
  const at = row.watch_at ? Date.parse(row.watch_at) : NaN;
  const stale = !Number.isFinite(at) || now - at > 24 * 3600_000;
  const when = Number.isFinite(at)
    ? new Date(at).toLocaleString("sv-SE", { timeZone: "Europe/Stockholm", dateStyle: "short", timeStyle: "short" })
    : "okänt";
  return {
    text: `vakt ${row.watch_pct} %`,
    tone,
    stale,
    title: `Kompressorvaktens startvärde, median av 3 dömda starter. Senast dömd ${when}.`,
  };
}
