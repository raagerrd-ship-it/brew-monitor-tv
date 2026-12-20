import { describe, it, expect } from 'vitest';
import { selectTvBrewIds, freezeKegBrew, isTvVisibleBrewStatus } from '@/lib/tv-brew-selection';
import type { BrewData } from '@/types/brew';

describe('TV brew selection', () => {
  it('leaves spare slots empty with two active brews', () => {
    expect(selectTvBrewIds(['a', 'b'])).toEqual(['a', 'b']);
  });
  it('always keeps the latest beer even when three active brews fill the cards', () => {
    expect(selectTvBrewIds(['a', 'b', 'c'], 'd')).toEqual(['d', 'a', 'b']);
  });
  it('does not duplicate the latest beer when it is already an active brew', () => {
    expect(selectTvBrewIds(['a', 'b', 'c'], 'a')).toEqual(['a', 'b', 'c']);
  });
  it('puts the latest active beer first, preserving the other brews order', () => {
    expect(selectTvBrewIds(['a', 'b', 'c'], 'b')).toEqual(['b', 'a', 'c']);
  });
  it('behaves as before when there is no latest beer', () => {
    expect(selectTvBrewIds(['a', 'b'], null)).toEqual(['a', 'b']);
  });
  it('treats archived and conditioning as not TV-visible', () => {
    expect(isTvVisibleBrewStatus('Arkiverad')).toBe(false);
    expect(isTvVisibleBrewStatus('Archived')).toBe(false);
    expect(isTvVisibleBrewStatus('Konditionering')).toBe(false);
    expect(isTvVisibleBrewStatus('Conditioning')).toBe(false);
    expect(isTvVisibleBrewStatus('Jäsning')).toBe(true);
    expect(isTvVisibleBrewStatus('Fermenting')).toBe(true);
  });
  it('does not replace active brews when three already exist', () => {
    expect(selectTvBrewIds(['a', 'b', 'c', 'd'])).toEqual(['a', 'b', 'c']);
  });
  it.each(['Klar', 'Completed'])('never selects %s beer, including as the latest beer', (status) => {
    const readings = [{ id: 'finished', status }, { id: 'b', status: 'Jäsning' }];
    const visible = readings.filter(b => isTvVisibleBrewStatus(b.status));
    expect(isTvVisibleBrewStatus(status)).toBe(false);
    expect(selectTvBrewIds(visible.map(b => b.id), visible[0]?.id)).toEqual(['b']);
  });
  it('shows no cards when all beers are completed', () => {
    const readings = [{ id: 'a', status: 'Klar' }, { id: 'b', status: 'Completed' }];
    const latest = readings.find(b => isTvVisibleBrewStatus(b.status));
    expect(selectTvBrewIds([], latest?.id)).toEqual([]);
  });
  it('shows kegged beer but never completed beer, using spare slots after active brews', () => {
    expect(isTvVisibleBrewStatus('Tappad på fat')).toBe(true);
    expect(selectTvBrewIds(['a', 'b'], null, ['keg', 'older'])).toEqual(['a', 'b', 'keg']);
    expect(selectTvBrewIds(['a', 'b', 'c'], null, ['keg'])).toEqual(['a', 'b', 'c']);
    expect(selectTvBrewIds(['a', 'b'], 'keg', ['keg'])).toEqual(['keg', 'a', 'b']);
  });
  it('keeps measured values while disconnecting live tank and profile data', () => {
    const brew = { status: "Tappad på fat", currentSG: 1.012, currentTemp: 4.2, abv: 5.6, attenuation: 78,
      linked_controller_id: 'tank', linked_pill_id: 'pill', dutyPct: 50, sgData: [{ date: '2026-10-01', value: 1.012, temp: 4.2 }] } as BrewData;
    expect(freezeKegBrew(brew)).toMatchObject({ status: 'Tappad på fat', frozen: true, currentSG: 1.012, currentTemp: 4.2,
      abv: 5.6, attenuation: 78, linked_controller_id: null, linked_pill_id: null, dutyPct: null, fermentationSession: null });
    expect(freezeKegBrew(brew).sgData).toBe(brew.sgData);
  });
});