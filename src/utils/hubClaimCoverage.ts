// ── hubClaimCoverage.ts (v6.6.6.1 §6) — EVERY PROMISE HAS AN OWNER ─────────
//
// §3 made the build plan the claim authority. §4 made evidence something a test
// has to earn. Neither of those helps if the EXECUTION PLAN never contained work
// for a required claim in the first place: the job would run green, the bench
// would grade the claim UNPROVEN, and the gap would only surface at the very end
// — after the money was spent.
//
// So coverage is checked at PLANNING time, against the frozen claim manifest:
//
//     Release claims: 27 / 29 mapped
//     Unmapped: audio.worker_preflight, telemetry.roundtable
//
// and `Approve Plan` is unavailable until every required claim is accounted for.
//
// MANY-TO-MANY (§6.2). One claim may need several tasks; one task may satisfy
// several claims. Neither side is a key. The mapping is a relation, and both
// directions are queryable because the UI needs both: pick a claim, see who is
// responsible; pick a task, see what it promises.
//
// WHAT COUNTS AS ACCOUNTED FOR (§6.3). A required claim needs at least one task
// UNLESS the plan itself excuses it:
//
//   · the plan authorises deferring it (`deferred_by`);
//   · the claim is not required;
//   · the claim is settled purely by a person or a live call — that is,
//     it declares a `resolution` AND demands no deterministic evidence.
//
// ⚠️ That last clause is narrower than "has a resolution", deliberately. A claim
// such as `bench.visual_contract` says `resolution: OWNER_SMOKE` AND
// `evidence: [production-mount]`. The owner judges how it LOOKS; somebody still
// has to BUILD the thing they are looking at. Excusing it from the plan because
// a human will eventually glance at it is how a release ships a claim whose
// deterministic half was never written.

import type { PlanClaim, PlanClaimManifest } from './bench/planClaims';

export interface ClaimTaskLink {
  claimId: string;
  taskId: string;
  taskTitle: string;
  /** The role that will actually run it, after any substitution (§5.4). */
  roleId: string;
  /** Present when LocAI rewrote the Lead's assignment for this task. */
  requestedRoleId?: string;
}

export type ClaimCoverageState =
  | 'mapped'
  | 'deferred'
  | 'optional'
  | 'human-settled'
  | 'unmapped';

export interface ClaimCoverageRow {
  claim: PlanClaim;
  state: ClaimCoverageState;
  tasks: ClaimTaskLink[];
  /** Why this row is in the state it is, when it needs saying. */
  note?: string;
}

export interface ClaimCoverage {
  rows: ClaimCoverageRow[];
  /** Required claims accounted for, and the denominator §6.1 displays. */
  mapped: number;
  requiredTotal: number;
  /** Required claim ids with no task and no plan-authorised excuse. */
  unmapped: string[];
  /** Task id → claim ids, for the reverse lookup the UI needs. */
  byTask: Map<string, string[]>;
  /** Claim ids a task referenced that are not in the frozen plan at all. */
  unknownClaimIds: string[];
  /** Tasks that declare no claim. Not an error; shown so nothing is invisible. */
  unclaimedTaskIds: string[];
}

export interface CoverageTask {
  id: string;
  title: string;
  roleId: string;
  requestedRoleId?: string;
  claimIds?: string[];
}

/** §6.3 — does the plan itself excuse this claim from needing a task? */
export function claimNeedsTask(claim: PlanClaim): boolean {
  if (claim.deferredBy) return false;
  if (!claim.required) return false;
  /* A resolution excuses the JUDGEMENT, not the construction. Only a claim that
     demands no deterministic evidence at all is settled by a person alone. */
  if (claim.resolution && claim.evidence.length === 0) return false;
  return true;
}

/**
 * §6.1/§6.2 — map the frozen plan's claims onto an execution plan's tasks.
 *
 * Pure. It reads a claim manifest and a task list and returns a relation; it
 * does not consult the bench, the job store, or anything that could make the
 * same question produce two answers on two surfaces.
 */
export function computeClaimCoverage(manifest: PlanClaimManifest, tasks: CoverageTask[]): ClaimCoverage {
  const known = new Map(manifest.claims.map(c => [c.id, c]));
  const byTask = new Map<string, string[]>();
  const unknownClaimIds = new Set<string>();
  const links = new Map<string, ClaimTaskLink[]>();

  for (const task of tasks) {
    const declared = task.claimIds ?? [];
    const valid: string[] = [];
    for (const claimId of declared) {
      if (!known.has(claimId)) { unknownClaimIds.add(claimId); continue; }
      valid.push(claimId);
      const link: ClaimTaskLink = {
        claimId,
        taskId: task.id,
        taskTitle: task.title,
        /* §5.4 — the mapping reflects the role the task will ACTUALLY run as,
           after normalization, while still carrying what was requested. A
           coverage view that showed the substituted-away role would tell the
           owner a role that is not on the crew is responsible for a promise. */
        roleId: task.roleId,
        ...(task.requestedRoleId ? { requestedRoleId: task.requestedRoleId } : {}),
      };
      links.set(claimId, [...(links.get(claimId) ?? []), link]);
    }
    if (valid.length) byTask.set(task.id, valid);
  }

  const rows: ClaimCoverageRow[] = manifest.claims.map(claim => {
    const taskLinks = links.get(claim.id) ?? [];
    if (taskLinks.length) return { claim, state: 'mapped', tasks: taskLinks };
    if (claim.deferredBy) return { claim, state: 'deferred', tasks: [], note: claim.deferredBy };
    if (!claim.required) return { claim, state: 'optional', tasks: [] };
    if (claim.resolution && claim.evidence.length === 0) {
      return {
        claim, state: 'human-settled', tasks: [],
        note: `Only ${claim.resolution === 'OWNER_SMOKE' ? 'a person' : 'a live provider call'} can settle this; no implementation task is required.`,
      };
    }
    return {
      claim, state: 'unmapped', tasks: [],
      note: claim.resolution
        ? `${claim.resolution} settles the judgement, but this claim still demands ${claim.evidence.join(', ')}, which something has to build.`
        : `No task in this plan claims responsibility for ${claim.evidence.join(', ')}.`,
    };
  });

  const requiredRows = rows.filter(r => r.claim.required && !r.claim.deferredBy);
  return {
    rows,
    mapped: requiredRows.filter(r => r.state !== 'unmapped').length,
    requiredTotal: requiredRows.length,
    unmapped: rows.filter(r => r.state === 'unmapped').map(r => r.claim.id),
    byTask,
    unknownClaimIds: [...unknownClaimIds],
    unclaimedTaskIds: tasks.filter(t => !byTask.has(t.id)).map(t => t.id),
  };
}

/** §6.1 — the one line the Plan Review shows. */
export function describeCoverage(coverage: ClaimCoverage): string {
  return `Release claims: ${coverage.mapped} / ${coverage.requiredTotal} mapped`;
}

/**
 * §6.3 — the approval gate.
 *
 * Returns the reasons `Approve Plan` must be unavailable. Empty means approval
 * may proceed. "No silent omission": an unmapped claim is named, not counted.
 */
export function coverageApprovalBlockers(coverage: ClaimCoverage): string[] {
  const reasons: string[] = [];
  for (const id of coverage.unmapped) {
    const row = coverage.rows.find(r => r.claim.id === id)!;
    reasons.push(`Required release claim \`${id}\` (plan line ${row.claim.line}) is not mapped to any task. ${row.note ?? ''}`.trim());
  }
  for (const id of coverage.unknownClaimIds) {
    reasons.push(`A task claims to satisfy \`${id}\`, which is not a claim in the frozen build plan.`);
  }
  return reasons;
}

/**
 * §7.3 — the claim manifest as the Lead sees it.
 *
 * ⚠️ NOT A PROSE SUMMARY. The plan says "Do not replace the plan with a prose
 * summary", and this is the reason the claim ids appear verbatim: the Lead has
 * to emit those exact strings back, and a paraphrase it cannot quote is a
 * mapping that can never be validated.
 */
export function claimBriefForPlanner(manifest: PlanClaimManifest): string {
  const lines = manifest.claims
    .filter(c => claimNeedsTask(c))
    .map(c => `- ${c.id} — requires evidence: ${c.evidence.join(', ') || '(none)'}${c.resolution ? ` (plus ${c.resolution})` : ''}`);
  const excused = manifest.claims.filter(c => !claimNeedsTask(c));
  return [
    `RELEASE CLAIMS FROM THE FROZEN BUILD PLAN (${manifest.release}).`,
    'Every claim below MUST be covered by at least one task. On each task, add',
    '"claims": ["<claim id>", ...] listing the exact claim ids that task addresses.',
    'A task may address several claims and a claim may need several tasks.',
    'Use the ids exactly as written. Do not invent claim ids.',
    '',
    ...lines,
    '',
    excused.length
      ? `These need no task: ${excused.map(c => `${c.id} (${c.deferredBy ? 'plan-authorised deferment' : !c.required ? 'optional' : String(c.resolution)})`).join('; ')}.`
      : '',
  ].filter(Boolean).join('\n');
}
