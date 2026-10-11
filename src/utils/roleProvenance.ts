// ── roleProvenance.ts (v6.6.6.6 Gate J) — WHY IS THIS MODEL IN THIS SEAT? ────
//
// A role's model arrives by one of five routes, and the UI must say which:
//
//   preset-seed              the role preset named this exact model
//   owner-selection          you picked or changed it
//   evidence-recommendation  Decisioning recommended it FROM observed outcomes
//   capability-fallback      LocAI substituted it because a capability was missing
//   no-evidence-default      a default filled an empty seat, with NO evidence
//
// The last one is the honesty rule: a zero-evidence default (e.g. "first model
// in the catalog", or a recommendation built on no observed tasks) must never
// look like an evidence-driven recommendation.
//
// The basis is STAMPED where the choice happens (roleFromPreset, the Decisioning
// "Use" action, owner edits). A role saved before v6.6.6.6 has no stored
// reason and is labelled `Legacy / origin unknown` — never inferred.
//
// Capability substitution is a TASK fact (planner normalization: requested →
// substitute → reason, kept on the task). It is not projected onto a role.

export type RoleSelectionBasis = 'preset-seed' | 'owner-selection' | 'evidence-recommendation' | 'capability-fallback' | 'no-evidence-default' | 'legacy-unknown';

export const ROLE_BASIS_LABEL: Record<RoleSelectionBasis, string> = {
  'preset-seed': 'Preset seed',
  'owner-selection': 'Your choice',
  'evidence-recommendation': 'Evidence recommendation',
  'capability-fallback': 'Capability fallback',
  'no-evidence-default': 'Default · no evidence',
  'legacy-unknown': 'Legacy / origin unknown',
};

export interface RoleProvenance { basis: RoleSelectionBasis; label: string; detail: string; inferred: boolean }

export function roleSelectionBasis(role: {
  model?: string; preset?: string; selectionBasis?: RoleSelectionBasis; selectionDetail?: string;
  recommendationId?: string; userOverrode?: boolean;
}): RoleProvenance {
  const out = (basis: RoleSelectionBasis, detail: string, inferred: boolean): RoleProvenance => ({ basis, label: ROLE_BASIS_LABEL[basis], detail, inferred });
  if (role.selectionBasis) return out(role.selectionBasis, role.selectionDetail ?? describe(role.selectionBasis, role), false);
  /* v6.6.6.6 Gate J (owner guard) — a role saved before the reason was stored
     has NO recorded origin. LocAI does not guess from today's presets, a stale
     recommendation id or an override flag: it says the origin is unknown. */
  return out('legacy-unknown', `Saved before LocAI recorded why a model was chosen${role.recommendationId ? ` (an old Decisioning id ${role.recommendationId} is kept, but not whether evidence backed it)` : ''}. Origin unknown — change the model to record your choice.`, true);
}

function describe(b: RoleSelectionBasis, role: { model?: string; preset?: string }): string {
  switch (b) {
    case 'preset-seed': return `The "${role.preset ?? 'role'}" preset names ${role.model ?? 'this model'}.`;
    case 'owner-selection': return 'You picked this model.';
    case 'evidence-recommendation': return 'Recommended by Decisioning from observed task outcomes in LocAI.';
    case 'capability-fallback': return 'LocAI substituted this model because the requested one lacked a required capability.';
    case 'no-evidence-default': return 'A default filled this seat. No observed evidence supports it yet.';
    case 'legacy-unknown': return 'Origin unknown: recorded before LocAI stored why a model was chosen.';
  }
}

/** The basis + detail Decisioning's "Use" stamps: evidence ONLY when observed tasks back it. */
export function recommendationBasis(rec: { id: string; evidenceTasks: number }): { selectionBasis: RoleSelectionBasis; selectionDetail: string } {
  return rec.evidenceTasks > 0
    ? { selectionBasis: 'evidence-recommendation', selectionDetail: `Decisioning: ${rec.evidenceTasks} observed task${rec.evidenceTasks === 1 ? '' : 's'} (${rec.id}).` }
    : { selectionBasis: 'no-evidence-default', selectionDetail: `Decisioning ranked it with NO observed tasks (${rec.id}) — a default, not evidence.` };
}
