import { fileBytes, type ExecutionFile } from './executionFiles';
// ── closingReviewPolicy.ts (v6.6.6.6 Gate L) — REVIEW WHAT EXISTS, REPAIR WHAT'S WRONG ─
//
// The website smoke: revision 1 worked and was more interesting; the closing
// review called its harmless extra behaviour a defect, the repair produced a
// blander revision 2. Root cause in code: the reviewer was handed each task's
// REPLY TEXT only — never the artifact files, their revision identity or the
// verifier contract — so it could not tell "missing" from "not shown to me",
// and had no rule separating a violation from an enhancement.
//
// Two halves, both pure:
//   1. `closingReviewEvidence` — the packet the reviewer MUST receive: every
//      artifact's id + revision + entry, the actual file contents, the verifier
//      contract with its deterministic results, and the required behaviour.
//   2. `applyClosingReviewPolicy` — classify each defect and decide which are
//      repair-worthy. For creative artifacts an ADDITIVE enhancement is not a
//      defect, and a claim that an EXISTING artifact is missing / uninspectable
//      is contradicted by evidence and never triggers a repair.

export type DefectClass =
  | 'requirement-violation' | 'broken-behavior' | 'runtime-security' | 'harmful-scope-creep'
  | 'additive-enhancement' | 'uninspected-existing' | 'unclassified';

export const REPAIR_WORTHY: readonly DefectClass[] = ['requirement-violation', 'broken-behavior', 'runtime-security', 'harmful-scope-creep', 'unclassified'];

export interface ClassifiedDefect { text: string; class: DefectClass; reason?: string }

export interface ReviewArtifact { id: string; revision: number; entry?: string; files: ExecutionFile[] }
export interface ReviewContract { task: string; checks: Array<{ kind: string; target?: string; passed?: boolean }> }

const PER_FILE = 8000, TOTAL = 32000;

/** The evidence packet appended to the closing-review prompt. */
export function closingReviewEvidence(input: { artifacts: ReviewArtifact[]; contracts: ReviewContract[]; requiredBehavior: string[]; creative: boolean; unreviewable?: string[] }): string {
  let budget = TOTAL;
  const art = input.artifacts.map(a => {
    const files = a.files.map(f => {
      if (f.encoding === 'base64') return `--- BINARY FILE ${f.name} (${fileBytes(f).length} bytes; ${f.mimeType ?? 'type not reported'}) ---\nExact bytes exist in the pinned revision; binary content has not been inspected as prose.`;
      const take = Math.max(0, Math.min(PER_FILE, budget));
      budget -= take;
      const body = f.text.length > take ? `${f.text.slice(0, take)}\n…[truncated ${f.text.length - take} chars — the file EXISTS in full]` : f.text;
      return `--- FILE ${f.name} (${f.text.length} chars) ---\n${body}`;
    }).join('\n');
    return `## ARTIFACT ${a.id} · revision ${a.revision}${a.entry ? ` · entry ${a.entry}` : ''} · immutable revision bytes\n${files || '(no files)'}`;
  }).join('\n\n');
  const contracts = input.contracts.filter(c => c.checks.length).map(c => `- ${c.task}: ${[...new Map(c.checks.map(k => [`${k.kind}|${k.target ?? ''}|${k.passed}`, k])).values()].map(k => `${k.kind}${k.target ? ` ${k.target}` : ''}${k.passed === undefined ? '' : k.passed ? ' ✓' : ' ✗'}`).join('; ')}`).join('\n');
  return [
    '# EVIDENCE (authoritative — review THIS, not your assumptions)',
    art || '(no artifacts were produced)',
    ...(input.unreviewable?.length ? ['# NOT REVIEWABLE (no immutable bytes for the exact revision — do not guess their content)', input.unreviewable.map(u => `- ${u}`).join('\n')] : []),
    '# VERIFIER CONTRACT (deterministic results; ✓ passed, ✗ failed)',
    contracts || '(no deterministic checks)',
    '# REQUIRED BEHAVIOR',
    input.requiredBehavior.map(r => `- ${r}`).join('\n') || '- the goal above',
    '# POLICY',
    'Classify EVERY defect as one of: requirement-violation, broken-behavior, runtime-security, harmful-scope-creep, additive-enhancement.',
    input.creative
      ? 'This is a CREATIVE artifact: harmless additive functionality or styling beyond the brief is additive-enhancement, NOT a defect, unless it conflicts with a stated requirement, breaks requested behavior, materially increases risk/cost, or violates runtime/security constraints.'
      : 'Additive work beyond the brief is additive-enhancement unless it is harmful scope creep.',
    'Every file listed above EXISTS. Never report an artifact as missing or unviewable when it appears above.',
    'Defects must be objects: {"text":"…","class":"…"}.',
  ].join('\n\n');
}

const CLASSES = new Set<DefectClass>(['requirement-violation', 'broken-behavior', 'runtime-security', 'harmful-scope-creep', 'additive-enhancement']);
const UNINSPECTED = /\b(?:missing|not (?:provided|included|shown|present|found|available)|could(?:n['’]t| not) (?:see|inspect|access|find|open|view|verify)|unable to (?:see|inspect|access|find|open|view|verify)|no (?:file|artifact|code|html|output) (?:was |is )?(?:provided|included|shown|attached)|cannot (?:see|inspect|access|view))\b/i;

/** Read `defects` from the raw review JSON as classified objects (strings → unclassified). */
export function classifyReviewDefects(rawText: string): ClassifiedDefect[] {
  const raw = String(rawText ?? '');
  const candidate = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1] ?? raw.match(/\{[\s\S]*\}/)?.[0] ?? '';
  try {
    const v = JSON.parse(candidate) as { defects?: unknown[] };
    return (Array.isArray(v.defects) ? v.defects : []).slice(0, 20).flatMap((d): ClassifiedDefect[] => {
      if (typeof d === 'string') return [{ text: d, class: 'unclassified' }];
      if (d && typeof d === 'object' && typeof (d as { text?: unknown }).text === 'string') {
        const c = (d as { class?: string }).class as DefectClass;
        return [{ text: (d as { text: string }).text, class: CLASSES.has(c) ? c : 'unclassified' }];
      }
      return [];
    });
  } catch { return []; }
}

export interface PolicyResult {
  outcome: 'achieved' | 'needs-repair' | 'blocked';
  repairDefects: ClassifiedDefect[];
  notes: ClassifiedDefect[];
  adjusted: boolean;
}

/**
 * Decide what the review actually authorizes. Only REPAIR_WORTHY defects count.
 * `uninspected-existing`: the defect names a file/artifact as missing or
 * unviewable while that file EXISTS — contradicted by evidence, never repaired.
 * `additive-enhancement`: kept as a note, never repaired (creative or not; a
 * harmful addition must be classed harmful-scope-creep to count).
 * A `needs-repair` left with no repair-worthy defects becomes `achieved` — but
 * only when every deterministic check passed; otherwise it stays needs-repair.
 */
export function applyClosingReviewPolicy(
  review: { outcome: 'achieved' | 'needs-repair' | 'blocked'; defects: ClassifiedDefect[] },
  ctx: { existingFiles: string[]; deterministicPassed: boolean },
): PolicyResult {
  const names = ctx.existingFiles.map(f => f.toLowerCase());
  const classified = review.defects.map(d => {
    const mentions = names.some(n => d.text.toLowerCase().includes(n) || d.text.toLowerCase().includes(n.split('/').pop()!));
    if (UNINSPECTED.test(d.text) && (mentions || /\b(?:artifact|file|html|page|site|svg|code)\b/i.test(d.text)) && names.length) {
      return { ...d, class: 'uninspected-existing' as const, reason: 'The reviewer reported an existing artifact as missing or unviewable; the file exists.' };
    }
    return d;
  });
  const repairDefects = classified.filter(d => REPAIR_WORTHY.includes(d.class));
  const notes = classified.filter(d => !REPAIR_WORTHY.includes(d.class));
  if (review.outcome !== 'needs-repair') return { outcome: review.outcome, repairDefects, notes, adjusted: false };
  if (repairDefects.length) return { outcome: 'needs-repair', repairDefects, notes, adjusted: notes.length > 0 };
  if (!ctx.deterministicPassed) return { outcome: 'needs-repair', repairDefects: classified, notes: [], adjusted: false };
  return { outcome: 'achieved', repairDefects: [], notes, adjusted: true };
}
