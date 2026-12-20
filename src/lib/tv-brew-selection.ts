import type { BrewData } from '@/types/brew';

export const KEG_STATUSES = ['Tappad på fat'];

/** Statuses TV-korten kan visa — senaste ölet väljs bland dessa. */
const TV_VISIBLE_EXCLUDED = ['Arkiverad', 'Archived', 'Konditionering', 'Conditioning', 'Klar', 'Completed'];

export function selectTvBrewIds(
  activeIds: string[],
  latestId?: string | null,
  kegIds: string[] = [],
): string[] {
  const chosen: string[] = [];
  if (latestId) chosen.push(latestId);
  for (const id of activeIds) if (!chosen.includes(id)) chosen.push(id);
  for (const id of kegIds) if (!chosen.includes(id)) chosen.push(id);
  return chosen.slice(0, 3);
}


export function isTvVisibleBrewStatus(status: string): boolean {
  return !TV_VISIBLE_EXCLUDED.includes(status);
}


export function freezeKegBrew(brew: BrewData): BrewData {
  return {
    ...brew, frozen: true, linked_controller_id: null, linked_pill_id: null,
    fermentationSession: null, fermentationRate: 0, fermentationTrend: undefined,
    fermentationMetrics: null, dutyPct: null, dutyMode: null,
    overshootReason: null, originalTarget: null, pidReason: null,
  };
}