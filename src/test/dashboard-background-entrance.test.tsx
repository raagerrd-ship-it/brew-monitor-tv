import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DashboardBackground } from '@/components/DashboardBackground';
import { isLocked } from '@/lib/motion-lock';
import { prepareTvEntrance, playTvEntrance } from '@/lib/tv-entrance';

vi.mock('@/contexts/AlbumArtContext', () => ({ useAlbumArt: () => ({ visibleBgUrl: 'https://example.test/cover.jpg' }) }));
vi.mock('@/contexts/TvModeContext', () => ({ useTvMode: () => ({ isTvMode: true }) }));

beforeEach(() => {
  vi.useFakeTimers();
  window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as any;
});
afterEach(() => vi.useRealTimers());

it('holds the Sonos cover back on the TV until the entrance has finished, then fades it in', () => {
  const { container } = render(<DashboardBackground />);
  const cover = () => Array.from(container.querySelectorAll<HTMLElement>('div'))
    .find(el => el.style.backgroundImage.includes('cover.jpg'));

  prepareTvEntrance();
  playTvEntrance(container);
  expect(cover()).toBeUndefined();
  act(() => { vi.advanceTimersByTime(299); });
  expect(cover()).toBeUndefined();

  act(() => { vi.advanceTimersByTime(1); });
  expect(isLocked()).toBe(false);
  expect(cover()!.style.animation).toContain('bg-fade-in');
});
