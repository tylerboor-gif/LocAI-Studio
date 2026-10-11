import type { EditorialAssignments, EditorialLens } from './editorialLenses';
import { EDITORIAL_LENSES } from './editorialLenses';
import type { Speaker } from './roundtable';
export type SeatTurnState = 'success' | 'failed' | 'truncated' | 'unsettled';
export interface LensCoverage {
  lens: EditorialLens; assigned?: Speaker; state: 'covered' | 'uncovered' | 'bridged' | 'unassigned' | 'pending'; via?: Speaker; note?: string;
}
export function lensCoverageFor(assignments: EditorialAssignments, seatState: Partial<Record<Speaker, SeatTurnState>>, policy: { allowBridge: boolean } = { allowBridge: false }): LensCoverage[] {
  const successful = (Object.entries(seatState) as Array<[Speaker, SeatTurnState]>).filter(([, state]) => state === 'success').map(([speaker]) => speaker);
  return EDITORIAL_LENSES.map(lens => {
    const assigned = assignments[lens];
    if (!assigned) return { lens, state: 'unassigned' as const };
    const state = seatState[assigned];
    if (!state) return { lens, assigned, state: 'pending' as const, note: 'not yet run' };
    if (state === 'success') return { lens, assigned, state: 'covered' as const };
    if (policy.allowBridge) {
      const bridge = successful.find(s => s !== assigned);
      if (bridge) return { lens, assigned, state: 'bridged' as const, via: bridge, note: `${assigned} ${state}; bridged to ${bridge}` };
    }
    return { lens, assigned, state: 'uncovered' as const, note: `${assigned} ${state}` };
  });
}
export function restoreStanceAssignments(proposed: EditorialAssignments): EditorialAssignments { return { ...proposed }; }
