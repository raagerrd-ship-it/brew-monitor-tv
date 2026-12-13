import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync('src/components/BrewingDashboard.tsx', 'utf8');
const expression = source.match(/const swapKeg = ([^;]+);/)?.[1];
if (!expression) throw new Error('swapKeg expression missing');
const swapKeg = new Function('isTvMode', 'isMobile', 'brews', 'displayedBrewDay', `return ${expression}`);

describe('dashboard side-card replacement', () => {
  it('replaces the last frozen beer with the brew day on TV, leaving three slots', () => {
    const swapped = swapKeg(true, false, [{}, {}, { frozen: true }], { type: 'brew' });
    expect(swapped).toBe(true);
    expect(3 + (swapped ? 0 : 1)).toBe(3);
  });

  it('still replaces the last frozen beer with the chiller on TV', () => {
    expect(swapKeg(true, false, [{}, {}, { frozen: true }], { type: 'chiller' })).toBe(true);
  });

  it('keeps four slots for three active beers and a brew day', () => {
    const swapped = swapKeg(true, false, [{}, {}, { frozen: false }], { type: 'brew' });
    expect(swapped).toBe(false);
    expect(3 + (swapped ? 0 : 1)).toBe(4);
  });

  it.each(['brew', 'chiller'])('uses a spare slot for %s with two active beers', (type) => {
    const swapped = swapKeg(true, false, [{}, {}], { type });
    expect(swapped).toBe(false);
    expect(2 + (swapped ? 0 : 1)).toBe(3);
  });

  it('does not replace beer cards on desktop or mobile', () => {
    expect(swapKeg(false, false, [{}, {}, { frozen: true }], { type: 'brew' })).toBe(false);
    expect(swapKeg(false, true, [{}, {}, { frozen: true }], { type: 'brew' })).toBe(false);
  });
});