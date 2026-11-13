// ── enrichment.ts (v6.4.2 §16) — OPTIONAL POST-RUN ENRICHMENT ────────────────
//
// DEFAULT OFF, and off means no model is called and no field is written.
//
// Enrichment infers things telemetry cannot measure: a task class, a failure
// category, a one-line outcome summary. Every field it produces is marked
// model-derived and is never presented as measured fact — that separation is
// the whole point, because an inferred "failure category" that reads like a
// measurement will end up in Lessons Learned as if it were one.
//
// A local source may be offered as $0 enrichment ONLY when it is already
// available. This module never starts one, and never silently falls back to a
// paid cloud model: if the chosen source is unavailable, enrichment is skipped.

export type EnrichmentSource =
  | { kind: 'none' }
  | { kind: 'local'; model: string }
  | { kind: 'cloud'; provider: string; model: string };

export interface EnrichmentSettings {
  enabled: boolean;
  source: EnrichmentSource;
}

export const ENRICHMENT_DEFAULT: EnrichmentSettings = { enabled: false, source: { kind: 'none' } };

const KEY = 'locai-enrichment-settings';

export function readEnrichmentSettings(): EnrichmentSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return ENRICHMENT_DEFAULT;
    const parsed = JSON.parse(raw) as Partial<EnrichmentSettings>;
    // An explicit `true` is required; anything malformed stays off.
    if (parsed.enabled !== true || !parsed.source) return ENRICHMENT_DEFAULT;
    return { enabled: true, source: parsed.source };
  } catch {
    return ENRICHMENT_DEFAULT;
  }
}

export function writeEnrichmentSettings(s: EnrichmentSettings): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable */ }
}

/** The fields enrichment is allowed to produce. Nothing measured is in this list. */
export const ENRICHABLE_FIELDS = ['taskClass', 'failureClass', 'outcomeSummary', 'observedStrengths', 'reworkClass'] as const;
export type EnrichableField = typeof ENRICHABLE_FIELDS[number];

export interface EnrichmentInput {
  /** References and short excerpts only — never whole prompts or files (§15). */
  goal: string;
  status: 'succeeded' | 'failed' | 'abandoned';
  roleName?: string;
  toolNames?: string[];
  errorExcerpt?: string;
}

export interface EnrichmentResult {
  fields: Partial<Record<EnrichableField, string>>;
  /** Always populated: every key in `fields`, marked model-derived. */
  derivedFields: string[];
  by: string;
}

export function enrichmentPrompt(input: EnrichmentInput): string {
  return [
    'Classify one completed task. Reply with JSON only, no prose and no code fences.',
    'Keys: taskClass, failureClass, outcomeSummary, observedStrengths, reworkClass.',
    'Use an empty string for anything you cannot tell from what is given. Do not guess a cause that is not evidenced.',
    '',
    `status: ${input.status}`,
    `goal: ${input.goal.slice(0, 600)}`,
    input.roleName ? `role: ${input.roleName}` : '',
    input.toolNames?.length ? `tools used: ${input.toolNames.slice(0, 12).join(', ')}` : '',
    input.errorExcerpt ? `error excerpt: ${input.errorExcerpt.slice(0, 400)}` : '',
  ].filter(Boolean).join('\n');
}

/** Parse an enrichment reply. Anything unparseable yields no fields, not guesses. */
export function parseEnrichment(text: string, by: string): EnrichmentResult {
  const cleaned = text.replace(/```json|```/g, '').trim();
  try {
    const parsed = JSON.parse(cleaned) as Record<string, unknown>;
    const fields: Partial<Record<EnrichableField, string>> = {};
    for (const f of ENRICHABLE_FIELDS) {
      const v = parsed[f];
      if (typeof v === 'string' && v.trim()) fields[f] = v.trim();
    }
    return { fields, derivedFields: Object.keys(fields), by };
  } catch {
    return { fields: {}, derivedFields: [], by };
  }
}

/**
 * Whether enrichment may run right now.
 *
 * `localAvailable` must reflect an ALREADY-AVAILABLE local source. This module
 * does not probe for one, because probing is how "do not auto-start it" becomes
 * "started it anyway".
 */
export function canEnrich(s: EnrichmentSettings, localAvailable: boolean): boolean {
  if (!s.enabled) return false;
  if (s.source.kind === 'none') return false;
  if (s.source.kind === 'local') return localAvailable;
  return true;
}
