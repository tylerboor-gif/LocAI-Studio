// ── bench/buildManifest.ts (v6.6.6.9 WS-F) — Self-Build: MD contract + MANIFEST ──
//
// Build LocAI from Plan consumes TWO views of one contract:
//   · the owner-readable Markdown (primary plan + ordered corrective addenda) —
//     the human authority for REVIEW;
//   · a structured, machine-readable MANIFEST derived from it — canonical for
//     EXECUTION identity, claims, file expectations, acceptance, verification
//     and package expectations.
// The manifest is never hand-edited: it is rebuilt from the Markdown, and a
// drift check refuses a manifest whose documents/claims no longer match.
import { composeBuildContract, type ContractDoc } from './buildContract';
import { verifyParserCompleteness, type PlanClaimManifest } from './planClaims';

export const SELF_BUILD_MANIFEST_SCHEMA = 'locai-build-manifest-v1';

export interface SelfBuildManifest {
  schema: typeof SELF_BUILD_MANIFEST_SCHEMA;
  release: string;
  contract: { contractId: string; docs: Array<Pick<ContractDoc, 'role' | 'order' | 'name' | 'sha256'>> };
  claims: PlanClaimManifest['claims'];
  claimSources: Record<string, { name: string; order: number }>;
  overrides: Array<{ claimId: string; overriddenBy: { name: string; order: number }; overrides: { name: string; order: number } }>;
  /** Repository paths the contract names (evidence the owner can review). */
  fileExpectations: string[];
  /** Required claim ids — the acceptance set. */
  acceptance: string[];
  verification: { profile: 'full-release'; releaseManifest: string; requiresBaseline: true };
  package: { name: string; fingerprintRequired: true };
}

const PATH_RE = /(?:^|[\s`(])((?:src|scripts|tests|docs)\/[A-Za-z0-9_./-]+\.(?:tsx?|mjs|css|md|json))/g;

/** Build the manifest from the Markdown documents (each completeness-checked on its own text). */
export function buildSelfBuildManifest(parts: Array<{ doc: ContractDoc; markdown: string; manifest: PlanClaimManifest }>): SelfBuildManifest {
  for (const p of parts) {
    const missed = verifyParserCompleteness(p.markdown, p.manifest);
    if (missed.length) throw new Error(`${p.doc.name}: ${missed[0]}`);
  }
  const c = composeBuildContract(parts.map(p => ({ doc: p.doc, manifest: p.manifest })));
  const files = new Set<string>();
  for (const p of parts) for (const m of p.markdown.matchAll(PATH_RE)) files.add(m[1]);
  const release = c.manifest.release;
  return {
    schema: SELF_BUILD_MANIFEST_SCHEMA, release,
    contract: { contractId: c.contractId, docs: c.docs.map(d => ({ role: d.role, order: d.order, name: d.name, sha256: d.sha256 })) },
    claims: c.manifest.claims, claimSources: c.claimSources, overrides: c.overrides,
    fileExpectations: [...files].sort(),
    acceptance: c.manifest.claims.filter(x => x.required).map(x => x.id),
    verification: { profile: 'full-release', releaseManifest: release, requiresBaseline: true },
    package: { name: `LocAI-studio_v${release}.zip`, fingerprintRequired: true },
  };
}

/** Drift check: the manifest must still describe exactly these Markdown documents. */
export function manifestDrift(m: SelfBuildManifest | undefined, docs: Array<{ name: string; sha256: string }>, claims?: PlanClaimManifest['claims']): string[] {
  if (!m) return ['No build manifest: attach the build contract again.'];
  const out: string[] = [];
  if (m.schema !== SELF_BUILD_MANIFEST_SCHEMA) out.push(`Unknown manifest schema ${m.schema}.`);
  if (m.contract.docs.length !== docs.length) out.push(`The manifest names ${m.contract.docs.length} contract document(s); ${docs.length} are attached.`);
  m.contract.docs.forEach((d, i) => { if (docs[i] && docs[i].sha256 !== d.sha256) out.push(`${d.name} changed since the manifest was built (SHA ${d.sha256.slice(0, 12)} → ${docs[i].sha256.slice(0, 12)}). Rebuild the manifest from the Markdown.`); });
  if (claims && claims.length !== m.claims.length) out.push(`The frozen claims (${claims.length}) differ from the manifest (${m.claims.length}).`);
  return out;
}
