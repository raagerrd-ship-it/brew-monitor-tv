import { describe, expect, it } from "vitest";
import { chillerVisibility, chillerTitle, fmtC, fmtEta, fmtTarget, fmtRate, type ChillerSession, type ChillerWatchStart, watchStartText, watchMode, watchScaleMax } from "@/lib/chiller-session";
import { watchBadge } from "@/lib/chiller-session";
import { bathChartDomains, chartAxis, chartClock, chartLines, chartPath, chartScale, liftChartDomains, showLiftChart, type ChillerChart } from "@/lib/chiller-session";

const now = Date.parse("2026-11-14T17:00:00Z");
const base: ChillerSession = {
  kind: "test", active: false, level: null, advice: null, started_at: null, ends_by: null, ended_at: null,
  bath_c: null, bath_from_c: null, stop_c: null, rate_c_min: null, eta_at: null, compressor_on: false,
  after_runs_done: null, lift_pct: null, result: null, chiller_locked: false, warnings: [], notices: [], sent_at: null,
  updated_at: new Date(now).toISOString(), chart: null,
};
const ago = (ms: number) => new Date(now - ms).toISOString();

describe("chillerVisibility", () => {
  it("visar aktiv session uppdaterad för under 5 min sedan", () => {
    expect(chillerVisibility({ ...base, active: true, updated_at: ago(4 * 60_000) }, now).visible).toBe(true);
  });
  it("döljer aktiv session när Pi:n varit tyst över 5 min", () => {
    expect(chillerVisibility({ ...base, active: true, updated_at: ago(6 * 60_000) }, now).visible).toBe(false);
  });
  it("visar avslutad session inom 60 min", () => {
    expect(chillerVisibility({ ...base, ended_at: ago(59 * 60_000), updated_at: ago(59 * 60_000) }, now).visible).toBe(true);
  });
  it("döljer avslutad session efter 60 min", () => {
    expect(chillerVisibility({ ...base, ended_at: ago(61 * 60_000) }, now).visible).toBe(false);
  });
  it("visar varningar även utan session", () => {
    expect(chillerVisibility({ ...base, kind: null, warnings: ["Kompressorn går varm"], updated_at: ago(3 * 3600_000) }, now).visible).toBe(true);
  });
  it("döljer när inget pågår", () => {
    expect(chillerVisibility(base, now).visible).toBe(false);
    expect(chillerVisibility(null, now).visible).toBe(false);
  });
});

describe("chiller chart", () => {
  const chart: ChillerChart = { series: [[0, 17.2, -4, null], [600, null, -6, null], [1200, 12, -8, null]], runs: [[0, 600]], lift: [[12, 30], [10, 40]], lift_base: [[14, 50], [0, 60]] };
  it("temperature scale includes sensors and stop target", () => {
    const { time, temperature, ticks } = bathChartDomains(chart, -10);
    expect(time).toEqual([0, 1200]);
    expect(temperature).toEqual([-10, 20]);
    expect(ticks).toEqual([-10, 0, 10, 20]);
  });
  it("selects even 1/2/5/10 steps and rounds the domain outward", () => {
    expect(chartAxis([-8.8, 19.1], 5)).toEqual({ domain: [-10, 20], ticks: [-10, 0, 10, 20], step: 10 });
    expect(chartAxis([0, 19], 3)).toEqual({ domain: [0, 20], ticks: [0, 10, 20], step: 10 });
    expect([chartAxis([0, 3], 5).step, chartAxis([0, 7], 5).step, chartAxis([0, 17], 5).step]).toEqual([1, 2, 5]);
  });
  it("only selects lines with measured values", () => {
    expect(chartLines(chart)).toEqual([1, 2]);
    expect(chartLines({ series: [[0, null, null, null]], runs: [] })).toEqual([]);
  });
  it("missing bath reading leaves a gap", () => {
    expect(chartPath([[0, 17], [600, null], [1200, 12]], (v) => v, (v) => v)).toBe("M0,17  M1200,12");
  });
  it("clock labels use start plus seconds in Swedish winter and summer time", () => {
    expect(chartClock("2026-11-15T09:00:00Z", 1200)).toBe("10:20");
    expect(chartClock("2026-07-15T09:00:00Z", 1200)).toBe("11:20");
  });
  it("minute axis runs to last minute (min 10), ticks every 10 min, K to next ten (min 30)", () => {
    const d = liftChartDomains({ ...chart, lift_t: [[0, 5], [12, 34]], lift_base_t: [[0, 4], [52, 28]] });
    expect(d.minutes).toEqual([0, 52]);
    expect(d.ticks).toEqual([0, 10, 20, 30, 40, 50]);
    expect(d.heat).toEqual([0, 40]);
    expect(d.heatTicks).toEqual([0, 10, 20, 30, 40]);
    const empty = liftChartDomains({ series: [], runs: [] });
    expect(empty.minutes).toEqual([0, 10]);
    expect(empty.heat).toEqual([0, 30]);
  });
  it("lift graph for test when lift_t or lift_base_t has a point", () => {
    expect(showLiftChart({ ...base, active: true, chart: { ...chart, lift_t: [], lift_base_t: [[0, 4]] } })).toBe(true);
    expect(showLiftChart({ ...base, active: true, chart: { ...chart, lift_t: [[0, 4]] } })).toBe(true);
    expect(showLiftChart({ ...base, active: true, chart })).toBe(false);
    expect(showLiftChart({ ...base, kind: "top", active: true, chart: { ...chart, lift_t: [[0, 4]] } })).toBe(false);
    expect(showLiftChart(base)).toBe(false);
  });
});

describe("formatering", () => {
  it("rubriker efter kind", () => {
    expect([chillerTitle("test"), chillerTitle("refill"), chillerTitle("top"), chillerTitle(null)])
      .toEqual(["Gastest", "Påfyllning", "Toppning", "Glykolkylaren"]);
  });
  it("svensk decimalkomma och takt", () => {
    expect(fmtC(-3.25)).toBe("−3,3");
    expect(fmtRate(-0.12)).toBe("−0,12 °/min");
  });
  it("mål utan decimal vid hela grader", () => {
    expect(fmtTarget(0)).toBe("0");
    expect(fmtTarget(17.2)).toBe("17,2");
    expect(fmtTarget(-2)).toBe("−2");
  });
  it("ETA i svensk tid", () => {
    expect(fmtEta("2026-11-14T17:24:00Z")).toBe("18:24");
    expect(fmtEta("2026-07-14T17:24:00Z")).toBe("19:24");
  });
});

describe("vaktläge", () => {
  const watch = { starts: [["2026-11-21T14:39:00Z", 267, 20, 1.0, 15, 19, 2], ["2026-11-21T15:05:00Z", 182, 35, 6.7, 15.8, 19.7, 2]] as ChillerWatchStart[], levels: { M: 305, info: 279.9, weak: 262.3, one: 234.3 } };
  it("klartext för senaste start, varm omstart när restlyft > 2 K", () => {
    expect(watchStartText(watch.starts[1])).toBe("16:05 · 182 % · lyft 35,0 K · restlyft 6,7 K · bad 15,8° · luft 19,7° · varm omstart – bedöms inte");
    expect(watchStartText(watch.starts[0])).not.toContain("varm omstart");
  });
  it("vaktläge bara när ingen session är aktiv och starter finns", () => {
    const s = { ...base, chart: { series: [], runs: [], watch } };
    expect(watchMode(s)).toBe(true);
    expect(watchMode({ ...s, active: true })).toBe(false);
    expect(watchMode({ ...s, chart: { series: [], runs: [] } })).toBe(false);
  });
  it("skala över högsta värde", () => {
    expect(watchScaleMax({ ...watch, starts: [["2026-11-21T14:39:00Z", 314, null, null, null, null, 0]] })).toBe(350);
  });
});

describe("kompressorvaktens text", () => {
  const r = (o: Partial<ChillerSession>) => ({ ...base, watch_pct: 100, watch_at: ago(3600_000), ...o });
  it("döljs vid null", () => expect(watchBadge(r({ watch_pct: null }), now)).toBeNull());
  it("grön utan varningar/notiser, färsk", () => {
    expect(watchBadge(r({}), now)).toMatchObject({ text: "vakt 100 %", tone: "ok", stale: false });
  });
  it("gul vid notiser, röd vid varningar", () => {
    expect(watchBadge(r({ notices: ["n"] }), now)?.tone).toBe("notice");
    expect(watchBadge(r({ notices: ["n"], warnings: ["w"] }), now)?.tone).toBe("warning");
  });
  it("nedtonad efter 24 h", () => {
    expect(watchBadge(r({ watch_at: ago(25 * 3600_000) }), now)?.stale).toBe(true);
    expect(watchBadge(r({ watch_at: ago(23 * 3600_000) }), now)?.stale).toBe(false);
  });
  it("tooltip i svensk tid", () => {
    expect(watchBadge(r({ watch_at: "2026-11-14T16:00:00Z" }), now)?.title).toContain("17:00");
  });
});
