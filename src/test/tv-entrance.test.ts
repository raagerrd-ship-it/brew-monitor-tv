import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isLocked } from '@/lib/motion-lock';
import { prepareTvEntrance, playTvEntrance } from '@/lib/tv-entrance';
import steel from '@/assets/tv-logo-steel-top.jpg.asset.json';

const css = readFileSync('src/index.css', 'utf8').match(/\/\* tv-entrance:start[\s\S]*?tv-entrance:end \*\//)![0];

beforeEach(() => {
  vi.useFakeTimers();
  window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as any;
});
afterEach(() => vi.useRealTimers());

describe('TV start sequence', () => {
  it('keeps the cards off-screen before the entrance, then clears every transform and releases the lock', () => {
    document.head.innerHTML = `<style>${css}</style>`;
    document.body.innerHTML = `<div id="root">
      <div data-tv-entrance="header"></div>
      <div id="slot1" data-tv-entrance="card"><div id="card1"></div></div>
      <div id="slot2" data-tv-entrance="card"><div id="card2"></div></div>
      <div data-tv-entrance="footer"><div></div></div>
    </div>`;
    const root = document.getElementById('root')!;
    const card1 = document.getElementById('card1')!, card2 = document.getElementById('card2')!;
    const transform = (el: Element) => getComputedStyle(el).transform;

    prepareTvEntrance();
    expect(transform(card1)).toBe('translateY(110vh)');
    expect(transform(card2)).toBe('translateY(110vh)');
    // The slots belong to the brew-day and cleaning slides.
    expect(transform(document.getElementById('slot1')!)).not.toBe('translateY(110vh)');

    playTvEntrance(root);
    vi.advanceTimersByTime(300);
    expect(isLocked()).toBe(true);
    // Header first (700 ms + watchdog), the cards still wait.
    expect(card1.style.transform).toBe('');
    vi.advanceTimersByTime(700 + 1500);
    expect(card1.style.transform).toBe('translateY(0)');
    expect(card1.style.transition).toBe('transform 1800ms cubic-bezier(0.45, 0, 0.55, 1)');
    expect(card2.style.transform).toBe('');
    card1.dispatchEvent(Object.assign(new Event('transitionend', { bubbles: true }), { propertyName: 'transform' }));
    expect(card2.style.transform).toBe('translateY(0)');

    vi.advanceTimersByTime(1800 + 1500 + 700 + 1500);
    for (const el of root.querySelectorAll<HTMLElement>('*')) {
      expect(el.style.transform).toBe('');
      expect(el.style.transition).toBe('');
      expect(el.style.willChange).toBe('');
    }
    expect(transform(card1)).not.toBe('translateY(110vh)');
    expect(document.documentElement.classList.contains('tv-entrance-pending')).toBe(false);
    expect(isLocked()).toBe(false);
  });

  it('paints the same image in index.html as DashboardBackground', () => {
    expect(readFileSync('index.html', 'utf8')).toContain(steel.url);
  });
});
