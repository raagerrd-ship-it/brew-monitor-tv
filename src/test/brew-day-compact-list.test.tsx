import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BrewDayCard } from '@/components/brew-card/BrewDayCard';
import type { BrewDay } from '@/hooks/use-brew-day';

vi.mock('@/hooks/use-external-timer', () => ({ useSharedExternalTimer: () => null }));

const day: BrewDay = {
  recipe_name: 'Testöl', step_title: 'Kok', step_kind: 'boil', target_temp_c: null,
  updated_at: '2026-12-06T14:00:00Z', step_index: null, step_count: null,
  next_step_title: null, next_step_minutes: null, next_step_items: null,
  step_started_at: null, label_url: null, label_background_url: null,
  items: [
    { id: '1', name: 'Magnum', checked: true, amount: null, unit: null, at_min: null },
    { id: '2', name: 'Saaz', checked: true, amount: null, unit: null, at_min: null },
    { id: '3', name: 'Jästnäring', checked: false, amount: null, unit: null, at_min: null },
  ],
};
let scrollHeight: number;
let resize: ResizeObserverCallback;

beforeEach(() => {
  scrollHeight = 100;
  vi.spyOn(HTMLUListElement.prototype, 'scrollHeight', 'get').mockImplementation(() => scrollHeight);
  vi.spyOn(HTMLUListElement.prototype, 'clientHeight', 'get').mockReturnValue(100);
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: ResizeObserverCallback) { resize = callback; }
    observe() {}
    disconnect() {}
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('Kompakt TV-lista', () => {
  it('visar avklarade namn när de får plats och summerar endast vid överflöde', () => {
    const view = render(<BrewDayCard day={day} isTvMode compact />);
    expect(screen.getByText('Magnum')).toBeInTheDocument();
    expect(screen.getByText('Saaz')).toBeInTheDocument();
    expect(screen.queryByText('2 av 3 klara')).toBeNull();

    scrollHeight = 102;
    act(() => resize([{ contentRect: { height: 200 } } as ResizeObserverEntry], {} as ResizeObserver));
    expect(screen.getByText('2 av 3 klara')).toBeInTheDocument();
    expect(screen.queryByText('Magnum')).toBeNull();
    expect(screen.queryByText('Saaz')).toBeNull();
    expect(screen.getByText('Jästnäring')).toBeInTheDocument();

    scrollHeight = 100;
    act(() => resize([{ contentRect: { height: 300 } } as ResizeObserverEntry], {} as ResizeObserver));
    expect(screen.getByText('Magnum')).toBeInTheDocument();
    expect(screen.getByText('Saaz')).toBeInTheDocument();
    expect(screen.queryByText('2 av 3 klara')).toBeNull();

    scrollHeight = 102;
    view.rerender(<BrewDayCard day={day} isTvMode compact transitionActive />);
    expect(screen.getByText('Magnum')).toBeInTheDocument();
    view.rerender(<BrewDayCard day={day} isTvMode compact transitionActive={false} />);
    expect(screen.getByText('2 av 3 klara')).toBeInTheDocument();

    scrollHeight = 100;
    view.rerender(<BrewDayCard day={{ ...day, items: day.items.map(i => ({ ...i, checked: false })) }} isTvMode compact />);
    expect(screen.getByText('Magnum')).toBeInTheDocument();
    expect(screen.getByText('Saaz')).toBeInTheDocument();
    expect(screen.queryByText('2 av 3 klara')).toBeNull();
  });
});