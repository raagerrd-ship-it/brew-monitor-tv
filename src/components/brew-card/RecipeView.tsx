import { toRecipeData, type RecipeData } from "@/components/RecipeEditor";
import { PitchLine } from "./PitchLine";

interface BrewEvent {
  id: string;
  event_date: string;
  notes: string | null;
}

interface Props {
  recipe: RecipeData | null | undefined;
  brewId?: string;
  events?: BrewEvent[];
  onClose: () => void;
}

/** Humlens tillsats: "kok 60 min", "arom", "torrhumling 3 d" … */
function hopAddition(i: { time?: string; use?: string }): string {
  const use = (i.use || "").toLowerCase();
  const label =
    use === "boil" ? "kok"
    : use === "aroma" ? "arom"
    : use === "whirlpool" ? "whirlpool"
    : use === "dry hop" || use === "torrhumling" ? "torrhumling"
    : use;
  if (i.time && use === "dry hop") return label ? `${label} ${i.time} d` : `${i.time} d`;
  if (i.time) return label ? `${label} ${i.time} min` : `${i.time} min`;
  return label;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground/70 font-semibold">{title}</div>
      <div className="text-xs text-foreground/90">{children}</div>
    </div>
  );
}

export function RecipeView({ recipe, brewId, events, onClose }: Props) {
  // Receptet kan komma i bryggappens/Pi:ns format — översätt först.
  const r = recipe ? toRecipeData(recipe) : recipe;

  const hasAny =
    r && (
      r.ingredients?.length ||
      r.mash_steps?.length ||
      r.boil_additions?.length ||
      r.water_adjustments?.length ||
      r.boil_minutes ||
      r.mash_water_liters ||
      r.sparge_water_liters ||
      r.notes
    );

  return (
    <div
      className="w-full h-full overflow-auto rounded-lg bg-black/30 border border-white/10 p-3 cursor-pointer"
      onClick={onClose}
    >
      {!hasAny ? (
        <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
          Inget recept sparat
        </div>
      ) : (
        <div className="grid gap-3" onClick={(e) => e.stopPropagation()}>
          {brewId && <PitchLine brewId={brewId} plannedOg={(recipe as any)?.og ?? null} />}
          {r!.ingredients?.length > 0 && (
            <Section title="Ingredienser">
              <ul className="grid gap-0.5">
                {r!.ingredients.map((i, idx) => (
                  <li key={idx} className="flex justify-between gap-2">
                    <span className="truncate">{i.name || "—"} <span className="text-muted-foreground/60">({i.type})</span></span>
                    <span className="text-muted-foreground tabular-nums whitespace-nowrap">
                      {i.amount} {i.unit}
                      {i.type === "humle" && hopAddition(i) ? ` · ${hopAddition(i)}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {r!.mash_steps?.length > 0 && (
            <Section title="Mäsk">
              <ul className="grid gap-0.5">
                {r!.mash_steps.map((s, idx) => (
                  <li key={idx} className="flex justify-between gap-2">
                    <span className="truncate">{s.note || `Steg ${idx + 1}`}</span>
                    <span className="text-muted-foreground tabular-nums">{s.temp}°C · {s.minutes} min</span>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {(r!.boil_minutes || r!.boil_additions?.length > 0) && (
            <Section title={`Kok${r!.boil_minutes ? ` · ${r!.boil_minutes} min` : ""}`}>
              <ul className="grid gap-0.5">
                {r!.boil_additions?.map((a, idx) => (
                  <li key={idx} className="flex justify-between gap-2">
                    <span className="truncate">{a.name || "—"}</span>
                    <span className="text-muted-foreground tabular-nums">{a.amount} {a.unit} @ {a.minutes} min</span>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {(r!.mash_water_liters || r!.sparge_water_liters || r!.water_adjustments?.length > 0) && (
            <Section title="Vatten">
              <div className="flex gap-4">
                {r!.mash_water_liters && <span>Mäsk: <span className="tabular-nums">{r!.mash_water_liters} L</span></span>}
                {r!.sparge_water_liters && <span>Lak: <span className="tabular-nums">{r!.sparge_water_liters} L</span></span>}
              </div>
              {r!.water_adjustments?.length > 0 && (
                <ul className="grid gap-0.5 mt-1">
                  {r!.water_adjustments.map((a, idx) => (
                    <li key={idx} className="flex justify-between gap-2">
                      <span className="truncate">{a.name || "—"} <span className="text-muted-foreground/60">({a.target})</span></span>
                      <span className="text-muted-foreground tabular-nums">{a.amount} {a.unit}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          )}
          {r!.notes && (
            <Section title="Anteckningar">
              <p className="whitespace-pre-wrap">{r!.notes}</p>
            </Section>
          )}
          {events && events.length > 0 && (
            <Section title="Händelser">
              <ul className="grid gap-0.5 text-muted-foreground">
                {[...events]
                  .sort((a, b) => new Date(b.event_date).getTime() - new Date(a.event_date).getTime())
                  .map((e) => {
                    const d = new Date(e.event_date);
                    const sameDay = d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }) === new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });
                    const time = d.toLocaleTimeString('sv-SE', { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit' });
                    const day = sameDay ? '' : `${d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm', day: 'numeric', month: 'short' }).replace('.', '')} `;
                    return (
                      <li key={e.id} className="break-words">
                        <span className="tabular-nums text-foreground/70">{day}{time}</span> {e.notes}
                      </li>
                    );
                  })}
              </ul>
            </Section>
          )}
        </div>
      )}
    </div>
  );
}