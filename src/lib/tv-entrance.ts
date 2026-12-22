// TV-start: allt utom bakgrunden väntar utanför skärmen (reglerna för
// .tv-entrance-pending finns i index.css) och glider sedan in ett element i
// taget, utanför React och under rörelselåset. Körs en gång per sidladdning.
import { useSyncExternalStore } from "react";
import { isLocked, lock, unlock, whenUnlocked } from "./motion-lock";

const PENDING = "tv-entrance-pending";
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const CARD_EASE = "cubic-bezier(0.45, 0, 0.55, 1)";
let played = false;
const listeners = new Set<() => void>();
const markPlayed = () => { played = true; listeners.forEach(l => l()); };

/** Sant när entrén är klar (eller hoppades över för reduced motion). */
export function useTvEntranceDone() {
  return useSyncExternalStore(
    l => { listeners.add(l); return () => { listeners.delete(l); }; },
    () => played,
    () => true,
  );
}

/** Före första målningen: sätt startläget utanför skärmen. */
export function prepareTvEntrance() {
  if (played) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { markPlayed(); return; }
  document.documentElement.classList.add(PENDING);
}

/** Sidhuvud ner → korten upp ett i taget → footern upp. Returnerar städfunktionen. */
export function playTvEntrance(root: HTMLElement) {
  if (played) return () => {};
  let cancelled = false;
  let running = false;
  const timers: ReturnType<typeof setTimeout>[] = [];
  const moved: HTMLElement[] = [];
  const finish = () => {
    running = false;
    document.documentElement.classList.remove(PENDING);
    document.getElementById("tv-boot-bg")?.remove();
    for (const el of moved) { el.style.transform = ""; el.style.transition = ""; el.style.willChange = ""; }
    unlock("entrance");
    markPlayed();
  };
  const run = () => {
    lock("entrance");
    running = true;
    const pick = (name: string) => Array.from(root.querySelectorAll<HTMLElement>(`[data-tv-entrance="${name}"]`));
    const steps = [
      ...pick("header").map(el => ({ el, ms: 700, ease: EASE })),
      // The inner element: the slot itself belongs to the brew-day and cleaning slides.
      ...pick("card").filter(el => el.style.visibility !== "hidden").map(el => el.firstElementChild)
        .filter((el): el is HTMLElement => el instanceof HTMLElement).map(el => ({ el, ms: 1800, ease: CARD_EASE })),
      ...pick("footer").filter(el => el.childElementCount > 0).map(el => ({ el, ms: 700, ease: EASE })),
    ];
    const step = (i: number) => {
      if (cancelled) return;
      const current = steps[i];
      if (!current) return finish();
      const { el, ms, ease } = current;
      let done = false;
      const next = () => {
        if (done || cancelled) return;
        done = true;
        el.removeEventListener("transitionend", onEnd);
        clearTimeout(watchdog);
        el.style.willChange = "";
        step(i + 1);
      };
      const onEnd = (event: TransitionEvent) => { if (event.target === el && event.propertyName === "transform") next(); };
      el.addEventListener("transitionend", onEnd);
      moved.push(el);
      el.style.willChange = "transform";
      el.style.transition = `transform ${ms}ms ${ease}`;
      el.style.transform = "translateY(0)";
      const watchdog = setTimeout(next, ms + 1500);
      timers.push(watchdog);
    };
    step(0);
  };
  // Wait out a slide that is already running, and let the updates it queued commit first.
  const wait = () => whenUnlocked(() => {
    if (cancelled) return;
    timers.push(setTimeout(() => (isLocked() ? wait() : run()), 300));
  });
  wait();
  return () => {
    cancelled = true;
    timers.forEach(clearTimeout);
    if (running) finish();
  };
}
