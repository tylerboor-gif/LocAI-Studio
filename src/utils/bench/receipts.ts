// ── bench/receipts.ts (v6.6.6.1 §3.3/§3.4) — WHAT WAS THIS BUILT AGAINST? ───
//
// Two durable records, and one idea behind both: an approval is an approval of
// SOMETHING SPECIFIC. If the plan or the source can change after the approval
// without anyone noticing, the approval meant nothing.
//
//   Frozen Plan Receipt   — Hub/Test Bench accepted THIS plan file, this SHA,
//                           these parsed claims, this parser version.
//   Build Input Receipt   — this job was approved against THAT plan receipt AND
//                           this exact source fingerprint and starting version.
//
// Both are data. Neither reads a file or touches the network, so the UI and the
// CLI share them, and `node:crypto` stays out of the browser bundle.

import type { PlanClaimManifest } from './planClaims';
import { PLAN_CLAIM_PARSER_VERSION } from './planClaims';

/** SHA-256 hex, in whichever runtime. Node 22 and every target browser expose
 *  `crypto.subtle`, so there is one implementation rather than two. */
export async function sha256Hex(data: string | Uint8Array): Promise<string> {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  const view = new Uint8Array(bytes);
  const buffer = view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength) as ArrayBuffer;
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

// ── §3.3 — Frozen Plan Receipt ─────────────────────────────────────────────

export interface FrozenPlanReceipt {
  /** Filename/path identity as the owner supplied it. */
  path: string;
  label: string;
  bytes: number;
  /** SHA-256 over the exact Markdown file. THE identity. */
  sha256: string;
  release: string;
  schema: string;
  parserVersion: string;
  /** SHA-256 over the canonical serialization of the parsed claims. */
  claimManifestSha256: string;
  claims: PlanClaimManifest['claims'];
  createdAt: number;
  /** v6.6.6.9 WS-F — the canonical structured manifest derived from the Markdown contract. */
  buildManifest?: import('./buildManifest').SelfBuildManifest;
  /**
   * v6.6.6.1 §12 — where the launcher staged this exact file, when it could.
   * The browser parses and hashes the plan itself; the Test Bench runner needs
   * a path on disk. Staged through the SAME bounded intake the bench uses, and
   * the staged bytes carry the same SHA, so there is one identity.
   */
  stagedPath?: string;
}

/**
 * Canonical serialization of parsed claims. Deliberately positional and
 * explicit rather than `JSON.stringify(manifest)`: adding a field to the parser
 * must change this hash on purpose, not by accident of key ordering.
 */
export function canonicalClaimText(manifest: PlanClaimManifest): string {
  return [
    `release=${manifest.release}`,
    `schema=${manifest.schema}`,
    `parser=${manifest.parserVersion}`,
    ...manifest.claims.map(c => [
      `id=${c.id}`,
      `required=${c.required}`,
      `resolution=${c.resolution ?? ''}`,
      `evidence=${[...c.evidence].join('|')}`,
      `deferredBy=${c.deferredBy ?? ''}`,
      ...(c.ownerText?[`ownerText=${c.ownerText}`,`ownerSection=${c.ownerSection??''}`,`ownerLine=${c.line}`]:[]),
    ].join(';')),
  ].join('\n');
}

export async function freezePlanReceipt(args: {
  path: string;
  label?: string;
  markdownBytes: number;
  markdownSha256: string;
  manifest: PlanClaimManifest;
  now?: number;
}): Promise<FrozenPlanReceipt> {
  return {
    path: args.path,
    label: args.label ?? args.path.split('/').pop() ?? args.path,
    bytes: args.markdownBytes,
    sha256: args.markdownSha256,
    release: args.manifest.release,
    schema: args.manifest.schema,
    parserVersion: args.manifest.parserVersion,
    claimManifestSha256: await sha256Hex(canonicalClaimText(args.manifest)),
    claims: args.manifest.claims,
    createdAt: args.now ?? Date.now(),
  };
}

export type PlanStaleness =
  | { stale: false }
  | { stale: true; reason: string };

/**
 * §3.3 — "Plan stale — replan required".
 *
 * A receipt is only useful if something checks it. This is that something: the
 * plan file as it stands right now against the plan that was frozen at planning
 * time. A changed SHA means the approved work no longer describes the plan, and
 * execution may not silently continue.
 */
export function planStaleness(receipt: FrozenPlanReceipt, current: { sha256: string; path?: string } | null): PlanStaleness {
  if (!current || !current.sha256) {
    return { stale: true, reason: 'Plan stale — replan required: the frozen build plan can no longer be read, so nothing can confirm what this build promised.' };
  }
  if (current.sha256 !== receipt.sha256) {
    return {
      stale: true,
      reason: `Plan stale — replan required: the build plan changed after planning (${receipt.sha256.slice(0, 12)} → ${current.sha256.slice(0, 12)}).`,
    };
  }
  if (receipt.parserVersion !== PLAN_CLAIM_PARSER_VERSION) {
    return {
      stale: true,
      reason: `Plan stale — replan required: this receipt was parsed by ${receipt.parserVersion} and the current parser is ${PLAN_CLAIM_PARSER_VERSION}.`,
    };
  }
  return { stale: false };
}

// ── §3.4 — Build Input Receipt ─────────────────────────────────────────────

export interface BuildInputReceipt {
  id: string;
  /** Repository/source fingerprint, from the EXISTING tree-fingerprint authority. */
  sourceFingerprint: string;
  sourceLabel: string;
  /** Version the build starts from, before any increment. */
  startingVersion: string;
  /** Version the frozen plan explicitly intends to produce. */
  targetVersion: string;
  /** Prepared Repository identity, where the job uses one. */
  preparedRepositoryId?: string;
  /** Contained workspace the job will build in, where already staged. */
  workspaceId?: string;
  buildPlanPath: string;
  buildPlanSha256: string;
  claimManifestSha256: string;
  planParserVersion: string;
  createdAt: number;
}

export function createBuildInputReceipt(args: {
  sourceFingerprint: string;
  sourceLabel: string;
  startingVersion: string;
  targetVersion?: string;
  preparedRepositoryId?: string;
  workspaceId?: string;
  planReceipt: FrozenPlanReceipt;
  now?: number;
}): BuildInputReceipt {
  const now = args.now ?? Date.now();
  return {
    id: `bir_${now.toString(36)}_${args.sourceFingerprint.slice(0, 8)}`,
    sourceFingerprint: args.sourceFingerprint,
    sourceLabel: args.sourceLabel,
    startingVersion: args.startingVersion,
    targetVersion: args.targetVersion ?? '',
    preparedRepositoryId: args.preparedRepositoryId,
    workspaceId: args.workspaceId,
    buildPlanPath: args.planReceipt.path,
    buildPlanSha256: args.planReceipt.sha256,
    claimManifestSha256: args.planReceipt.claimManifestSha256,
    planParserVersion: args.planReceipt.parserVersion,
    createdAt: now,
  };
}

/**
 * §3.4 — "If source or plan changes after approval, execution cannot silently
 * continue." Returns every reason execution must stop. Empty means proceed.
 */
export function buildInputDrift(
  receipt: BuildInputReceipt,
  observed: { sourceFingerprint?: string; buildPlanSha256?: string; claimManifestSha256?: string },
): string[] {
  const problems: string[] = [];
  if (!observed.sourceFingerprint) {
    problems.push('The source this build was approved against can no longer be identified, so execution cannot continue.');
  } else if (observed.sourceFingerprint !== receipt.sourceFingerprint) {
    problems.push(
      `The source changed after approval (${receipt.sourceFingerprint.slice(0, 12)} → ${observed.sourceFingerprint.slice(0, 12)}). `
      + 'Re-approve the build against what is actually there.',
    );
  }
  if (!observed.buildPlanSha256) {
    problems.push('The build plan this job was approved against can no longer be read.');
  } else if (observed.buildPlanSha256 !== receipt.buildPlanSha256) {
    problems.push('Plan stale — replan required: the build plan changed after this job was approved.');
  }
  if (observed.claimManifestSha256 && observed.claimManifestSha256 !== receipt.claimManifestSha256) {
    problems.push(
      'The parsed claim manifest no longer matches the one this job was approved against, '
      + 'so the release claims being graded are not the claims that were approved.',
    );
  }
  return problems;
}
