// ── bench/buildContract.ts (v6.6.6.8 TB-04) — ONE RELEASE CONTRACT, MANY DOCS ──
//
// v6.6.6.7 shipped a primary plan followed by a corrective-reissue addendum,
// and the Bench accepted exactly ONE plan — so neither document alone was the
// release contract. A Build Contract is:
//
//   primary plan + corrective addendum 1 + corrective addendum 2 + …
//
// Each document is named, hashed, ordered and visible in the report. Text is
// never merged. A later document that declares a claim id already declared by
// an earlier one EXPLICITLY overrides it; the override is recorded with both
// sources so the report can show exactly what changed and where.

import type { PlanClaim, PlanClaimManifest } from './planClaims';

export interface ContractDoc {
  role: 'primary' | 'addendum';
  /** 0 = primary, 1.. = addenda in the order supplied. */
  order: number;
  name: string;
  sha256: string;
  path?: string;
}
export interface ContractOverride { claimId: string; overriddenBy: { name: string; order: number }; overrides: { name: string; order: number } }
export interface ComposedContract {
  docs: ContractDoc[];
  /** Effective claims: the LAST document to declare an id wins. */
  manifest: PlanClaimManifest;
  /** Which document each effective claim comes from. */
  claimSources: Record<string, { name: string; order: number }>;
  overrides: ContractOverride[];
  /** Identity of the ordered document list (not a merge of their text). */
  contractId: string;
}

export function composeBuildContract(parts: Array<{ doc: ContractDoc; manifest: PlanClaimManifest }>): ComposedContract {
  if (!parts.length || parts[0].doc.role !== 'primary') throw new Error('A build contract starts with exactly one primary plan.');
  if (parts.slice(1).some(p => p.doc.role !== 'addendum')) throw new Error('Only corrective addenda may follow the primary plan.');
  const effective = new Map<string, PlanClaim>();
  const claimSources: ComposedContract['claimSources'] = {};
  const overrides: ContractOverride[] = [];
  for (const { doc, manifest } of parts) {
    for (const c of manifest.claims) {
      const prior = claimSources[c.id];
      if (prior) overrides.push({ claimId: c.id, overriddenBy: { name: doc.name, order: doc.order }, overrides: { ...prior } });
      effective.set(c.id, c);
      claimSources[c.id] = { name: doc.name, order: doc.order };
    }
  }
  const primary = parts[0].manifest;
  return {
    docs: parts.map(p => p.doc),
    manifest: { ...primary, claims: [...effective.values()] },
    claimSources, overrides,
    contractId: parts.map(p => `${p.doc.order}:${p.doc.sha256}`).join('+'),
  };
}

/** The report section: every document, its hash and order, and every override. */
export function contractReportLines(c: ComposedContract): string[] {
  const lines = ['## Build contract', ...c.docs.map(d => `- ${d.order === 0 ? 'Primary plan' : `Corrective addendum ${d.order}`}: ${d.name} · SHA ${d.sha256}`)];
  if (c.overrides.length) {
    lines.push('', '### Overrides');
    for (const o of c.overrides) lines.push(`- ${o.claimId}: ${o.overriddenBy.name} (#${o.overriddenBy.order}) overrides ${o.overrides.name} (#${o.overrides.order})`);
  }
  return lines;
}
