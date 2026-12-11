const NUM = String.raw`(\d+(?:[.,]\d+)?)`;
const sv = (n: string) => n.replace(".", ",");

// The sentence the Pi speaks for a milestone label, or for the timer's own label when it has no milestones.
export function spokenText(label: string, timeSeconds: number | null, timerLabel: string | null, hasMilestones: boolean): string {
  const l = label.trim();
  if (!hasMilestones && l === (timerLabel ?? "").trim()) return `${l} är klar.`;
  if (timeSeconds === 0) return `Timern är klar. Nästa steg: ${l}.`;
  let m = l.match(new RegExp(`^${NUM}\\s*g\\s+(.+?)\\s*\\(.*\\)$`));
  if (m) return `Dags för humlegiva. ${sv(m[1])} gram ${m[2]}.`;
  m = l.match(new RegExp(`^Höj till\\s+(?:${NUM}\\s*°C\\s*)?—\\s*(.+)$`));
  if (m) return m[1] ? `Rasten är klar. Höj till ${sv(m[1])} grader för ${m[2]}.` : `Rasten är klar. Dags för ${m[2]}.`;
  m = l.match(new RegExp(`^Tillsätt whirlpool-humle @\\s*${NUM}\\s*°C$`));
  if (m) return `Kyl till ${sv(m[1])} grader och tillsätt whirlpoolhumlen.`;
  if (l.includes("kylaren")) {
    return `${Math.round((timeSeconds ?? 0) / 60)} minuter kvar. Ställ ventilen mot whirlpool och starta cirkulationen genom kylaren.`;
  }
  const text = l.replaceAll("°C", "grader").replaceAll(" — ", ". ").replaceAll("@", "vid").replaceAll(" + ", " och ");
  return /[.!?]$/.test(text) ? text : `${text}.`;
}

// "bd-" + first 12 hex of sha1(text): the same sentence always maps to the same file.
export async function clipFile(text: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(text)));
  return "bd-" + [...hash].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 12);
}
