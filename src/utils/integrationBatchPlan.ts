// ── integrationBatchPlan.ts (v6.8.6.2 Gate I §12.3) — THE COMBINE STEP ──────
//
// Pure code, no model, no clock, no I/O. Given what each Model Integration job
// in a batch left behind (its exact-contract.json or provider mapping, its
// integration-notes.md, and its settled state), it writes ONE
// INTEGRATION_BATCH_PLAN.md:
//   · one section per qualified model;
//   · a cross-model checklist (census, pricing, tools/params, eligibility,
//     telemetry, tests, release notes);
//   · an Excluded section naming every model that failed or stayed blocked,
//     with its reason and its Unknowns;
//   · the machine claim appendix the Self-Build intake parses (planClaims.ts),
//     so the plan is consumable as one frozen build plan.
// The same input always yields the same bytes (golden-file tested). Nothing
// here is applied to LocAI; the owner runs the plan as a Self-Build.
//
// Embedded job output is untrusted text. It is quoted line by line ("> ") so
// a fence or a numbered checklist heading inside a model's notes can never be
// read by the claim parser as a second appendix or an owner checklist.

export const BATCH_PLAN_NAME = 'INTEGRATION_BATCH_PLAN.md';
export const BATCH_PLAN_CATEGORIES = [
  { id: 'census', label: 'Census entries' },
  { id: 'pricing', label: 'Pricing rows' },
  { id: 'tools_params', label: 'Tools and parameters' },
  { id: 'eligibility', label: 'Eligibility' },
  { id: 'telemetry', label: 'Telemetry' },
  { id: 'tests', label: 'Tests' },
  { id: 'release_notes', label: 'Release notes' },
] as const;

/** How a batch job settled, from the Hub's own phase. */
export type BatchJobSettlement = 'complete' | 'awaiting-review' | 'failed' | 'blocked' | 'stopped' | 'not-started';
export interface BatchPlanInputFile { name: string; text: string }
export interface BatchPlanInputModel {
  provider: string; model: string; packetId: string; jobId?: string;
  settlement: BatchJobSettlement;
  /** Owner-readable reason for a non-complete settlement (the Hub's phase or blocker). */
  settlementReason?: string;
  /** The packet's own Unknown fields, used when the job wrote nothing better. */
  packetUnknowns: string[];
  files: BatchPlanInputFile[];
}
export interface BatchPlanInput { batchId: string; createdAt: number; perJobCeilingUsd: number; models: BatchPlanInputModel[] }

export interface BatchPlanEntry {
  provider: string; model: string; packetId: string; jobId?: string;
  outcome: 'qualified' | 'excluded';
  reason?: string;
  unknowns: string[];
  contract?: { name: string; json: unknown };
  notes?: { name: string; text: string };
}
export interface BatchPlan { name: typeof BATCH_PLAN_NAME; markdown: string; qualified: BatchPlanEntry[]; excluded: BatchPlanEntry[] }

const SETTLEMENT_REASON: Record<Exclude<BatchJobSettlement, 'complete'>, string> = {
  'awaiting-review': 'Job output is awaiting your review in Hub; nothing is qualified until you accept it.',
  failed: 'Qualification failed.',
  blocked: 'Job stayed blocked.',
  stopped: 'Job was stopped.',
  'not-started': 'Job never started.',
};

const baseName = (name: string) => name.split('/').pop() ?? name;
/** Untrusted single-line text (reasons, Unknowns): whitespace collapsed so it cannot open a fence or heading. */
const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();
const byName = (files: BatchPlanInputFile[], name: string) => files.find(f => baseName(f.name) === name);

/** The exact contract, or the provider-appropriate mapping the preset allows in its place. */
function contractFile(files: BatchPlanInputFile[]): BatchPlanInputFile | undefined {
  return byName(files, 'exact-contract.json')
    ?? [...files].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
      .find(f => /\.json$/i.test(f.name) && /(contract|mapping)/i.test(baseName(f.name)));
}

/** Unknowns the job recorded in its contract (`unknowns: string[] | {field, reason}[]`), else the packet's. */
function unknownsOf(json: unknown, fallback: string[]): string[] {
  const raw = json && typeof json === 'object' ? (json as { unknowns?: unknown }).unknowns : undefined;
  if (Array.isArray(raw)) {
    const out = raw.map(u => {
      if (typeof u === 'string') return u;
      if (u && typeof u === 'object') {
        const o = u as { field?: unknown; name?: unknown; reason?: unknown };
        const field = typeof o.field === 'string' ? o.field : typeof o.name === 'string' ? o.name : '';
        const reason = typeof o.reason === 'string' ? o.reason : '';
        return [field, reason].filter(Boolean).join(': ');
      }
      return '';
    }).map(oneLine).filter(Boolean);
    return out;
  }
  return [...fallback];
}

/** Decide one model's outcome. Deterministic checks only; a model's own claim of success is not evidence. */
export function batchPlanEntry(m: BatchPlanInputModel): BatchPlanEntry {
  const base = { provider: m.provider, model: m.model, packetId: m.packetId, jobId: m.jobId };
  if (m.settlement !== 'complete') {
    return { ...base, outcome: 'excluded', reason: oneLine(m.settlementReason ?? '') || SETTLEMENT_REASON[m.settlement], unknowns: [...m.packetUnknowns] };
  }
  const contract = contractFile(m.files);
  if (!contract) return { ...base, outcome: 'excluded', reason: 'The job completed without exact-contract.json or a provider mapping.', unknowns: [...m.packetUnknowns] };
  let json: unknown;
  try { json = JSON.parse(contract.text); } catch { return { ...base, outcome: 'excluded', reason: `${baseName(contract.name)} is not valid JSON.`, unknowns: [...m.packetUnknowns] }; }
  if (!json || typeof json !== 'object' || Array.isArray(json)) return { ...base, outcome: 'excluded', reason: `${baseName(contract.name)} is not a JSON object.`, unknowns: [...m.packetUnknowns] };
  const notes = byName(m.files, 'integration-notes.md');
  if (!notes || !notes.text.trim()) return { ...base, outcome: 'excluded', reason: 'The job completed without integration-notes.md.', unknowns: unknownsOf(json, m.packetUnknowns) };
  return { ...base, outcome: 'qualified', unknowns: unknownsOf(json, m.packetUnknowns), contract: { name: baseName(contract.name), json }, notes: { name: baseName(notes.name), text: notes.text } };
}

const compare = (a: BatchPlanEntry, b: BatchPlanEntry) => {
  const x = `${a.provider}\u0000${a.model}`, y = `${b.provider}\u0000${b.model}`;
  return x < y ? -1 : x > y ? 1 : 0;
};
/** Claim-id-safe slug: lowercase words joined by '_' (planClaims CLAIM_ID). */
export function claimSlug(provider: string, model: string): string {
  const s = `${provider}_${model}`.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return /^[a-z]/.test(s) ? s : `m_${s}`;
}
/** Quote untrusted text so no line of it can be read as plan structure. */
const quote = (text: string) => text.replace(/\r\n?/g, '\n').trimEnd().split('\n').map(l => (l ? `> ${l}` : '>')).join('\n');
/** Stable JSON: keys sorted, so the same contract always renders the same bytes. */
function stableJson(value: unknown): string {
  const norm = (v: unknown): unknown => Array.isArray(v) ? v.map(norm)
    : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v as object).sort().map(k => [k, norm((v as Record<string, unknown>)[k])])) : v;
  return JSON.stringify(norm(value), null, 2);
}

export function combineIntegrationBatchPlan(input: BatchPlanInput): BatchPlan {
  const entries = input.models.map(batchPlanEntry).sort(compare);
  const qualified = entries.filter(e => e.outcome === 'qualified');
  const excluded = entries.filter(e => e.outcome === 'excluded');
  const id = (e: BatchPlanEntry) => `${e.provider} / ${e.model}`;
  const lines: string[] = [
    `# Integration Batch Plan — ${input.batchId}`,
    '',
    `Combined deterministically from ${entries.length} Model Integration job${entries.length === 1 ? '' : 's'} (batch created ${new Date(input.createdAt).toISOString()}, $${input.perJobCeilingUsd.toFixed(2)} ceiling per job). ${qualified.length} qualified · ${excluded.length} excluded.`,
    '',
    'Nothing in this plan has been applied to LocAI. Run it as one Self-Build. Each section quotes its job\'s output; quoted text is a proposal from that job, not a verified LocAI fact. Unknown stays Unknown.',
    '',
  ];
  qualified.forEach((e, i) => {
    lines.push(`## ${i + 1}. ${id(e)}`, '', `Packet \`${e.packetId}\`${e.jobId ? ` · Hub job \`${e.jobId}\`` : ''}`, '',
      `### ${e.contract!.name}`, '', '```json', stableJson(e.contract!.json), '```', '',
      `### ${e.notes!.name}`, '', quote(e.notes!.text), '',
      '### Unknowns', '', ...(e.unknowns.length ? e.unknowns.map(u => `- ${u}`) : ['- None recorded by the job.']), '');
  });
  if (!qualified.length) lines.push('## Qualified models', '', 'None. No model in this batch qualified, so there is nothing to integrate.', '');
  lines.push('## Cross-model checklist', '');
  for (const c of BATCH_PLAN_CATEGORIES) {
    lines.push(`### ${c.label}`, '', ...(qualified.length
      ? qualified.map(e => `- [ ] ${id(e)} — \`integration.${claimSlug(e.provider, e.model)}.${c.id}\` (see ${e.notes!.name} in its section)`)
      : ['- Nothing to do.']), '');
  }
  lines.push('## Excluded', '');
  if (!excluded.length) lines.push('None. Every model in the batch qualified.', '');
  for (const e of excluded) {
    lines.push(`- **${id(e)}** — ${e.reason}${e.jobId ? ` (Hub job \`${e.jobId}\`)` : ''}`,
      `  Unknowns: ${e.unknowns.length ? e.unknowns.join('; ') : 'none recorded'}`);
  }
  if (excluded.length) lines.push('');
  lines.push('## Claims', '', '```yaml', `release: "integration-batch-${input.batchId.toLowerCase().replace(/[^a-z0-9._-]+/g, '-')}"`, 'schema: locai-build-claims-v1', 'claims:');
  if (qualified.length) {
    for (const e of qualified) for (const c of BATCH_PLAN_CATEGORIES)
      lines.push(`  - id: integration.${claimSlug(e.provider, e.model)}.${c.id}`, '    required: true', '    evidence: [production-behavior]');
  } else {
    lines.push('  - id: integration.batch.nothing_qualified', '    required: false', `    deferred_by: "No model in batch ${input.batchId} qualified."`);
  }
  lines.push('```', '');
  return { name: BATCH_PLAN_NAME, markdown: lines.join('\n'), qualified, excluded };
}
