import type { Speaker } from './roundtable';
import type { ModelProfile } from './modelProfile';

export const EDITORIAL_LENSES = ['Developmental / Structural', 'Line / Copy', 'Reader / Market', 'Launch Coach'] as const;
export type EditorialLens = typeof EDITORIAL_LENSES[number];
export interface EditorialSeat { speaker: Speaker; model: string; profile: ModelProfile | null; searchAvailable: boolean; searchEnabled: boolean }
export type EditorialAssignments = Partial<Record<EditorialLens, Speaker>>;

/** A transparent proposal from seated capability records; never grants tools or writes. */
export function proposeEditorialLenses(seats: EditorialSeat[], overrides: EditorialAssignments = {}): EditorialAssignments {
  const result: EditorialAssignments = {};
  const load = new Map<Speaker, number>();
  for (const lens of EDITORIAL_LENSES) {
    const eligible = seats.filter(s => lens !== 'Launch Coach' || s.searchAvailable);
    const manual = eligible.find(s => s.speaker === overrides[lens]);
    const words = lens === 'Developmental / Structural' ? /analysis|reasoning|long.context|structure/g
      : lens === 'Line / Copy' ? /writing|editing|language|prose/g : /research|reader|market|search/g;
    const score = (seat: EditorialSeat) => {
      const fit = (seat.profile?.providerPositioning?.toLowerCase().match(words) ?? []).length;
      const context = lens === 'Developmental / Structural' && (seat.profile?.limits.contextWindow ?? 0) >= 100_000 ? 1 : 0;
      return fit + context - (load.get(seat.speaker) ?? 0) * 10;
    };
    const picked = manual ?? [...eligible].sort((a, b) => score(b) - score(a))[0];
    if (picked) { result[lens] = picked.speaker; load.set(picked.speaker, (load.get(picked.speaker) ?? 0) + 1); }
  }
  return result;
}
export function editorialSearchWarning(seats: EditorialSeat[], assignment: EditorialAssignments): string | null {
  const coach = seats.find(s => s.speaker === assignment['Launch Coach'] && s.searchAvailable);
  if (!coach) return 'Launch Coach unavailable: add a search-capable model to the room, then enable its Web Search tool.';
  return coach.searchEnabled ? null : `Enable Web Search for ${coach.model} before requesting current launch research.`;
}
