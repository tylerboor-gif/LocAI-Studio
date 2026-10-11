// ── selfBuildFreeze.ts (v6.6.6.9 reissue H3) — thinking surface → Self-Build ──
//
// "Freeze this agreed outcome as a Self-Build contract." Produces the SAME two
// artifacts Build LocAI from Plan consumes:
//   1. a human-readable Build Contract .md (with the machine claim appendix);
//   2. its structured companion: the canonical manifest (buildSelfBuildManifest)
//      plus the freeze provenance (source snapshot + refs, decisions, unresolved
//      questions, required checks, target version, tickets, attachments, origin).
// Nothing is executed and nothing touches the repository; Hub still plans the
// executable build from the frozen contract.
import { parseBuildPlanClaims } from './bench/planClaims';
import { buildSelfBuildManifest, type SelfBuildManifest } from './bench/buildManifest';
import type { MemorySourceRef } from './memorySourceRefs';

export interface SelfBuildFreezeInput {
  title: string;
  targetVersion: string;
  outcome: string;
  decisions: string[];
  requiredChecks: string[];
  unresolvedQuestions: string[];
  relatedTicketIds: string[];
  attachments: string[];
  sourceRefs: MemorySourceRef[];
  origin: { surface: 'project' | 'roundtable' | 'interact'; conversationId?: string; turnId?: string };
}
export interface FrozenSelfBuild {
  contractName: string; manifestName: string;
  markdown: string; companion: { manifest: SelfBuildManifest; frozenFrom: Omit<SelfBuildFreezeInput, 'title' | 'outcome'> & { repositorySnapshot?: string; frozenAt: number } };
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || 'contract';

export async function freezeSelfBuildContract(input: SelfBuildFreezeInput, sha256: (t: string) => Promise<string>, now = Date.now()): Promise<FrozenSelfBuild> {
  const decisions = input.decisions.map(x => x.trim()).filter(Boolean);
  const checks = input.requiredChecks.map(x => x.trim()).filter(Boolean);
  const snapshot = input.sourceRefs.find(r => r.repositorySnapshot)?.repositorySnapshot;
  const claimIds = [...decisions.map((d, i) => ({ id: `outcome.decision_${i + 1}`, text: d })), ...checks.map((c, i) => ({ id: `outcome.check_${i + 1}`, text: c }))];
  const md = [
    `# Build Contract — ${input.title}`,
    '', `Target version: ${input.targetVersion} · frozen ${new Date(now).toISOString()} from ${input.origin.surface}${snapshot ? ` · LocAI source snapshot ${snapshot}` : ''}`,
    '', '## Agreed outcome', '', input.outcome.trim() || '(see decisions)',
    '', '## Accepted decisions', '', ...(decisions.length ? decisions.map((d, i) => `- [outcome.decision_${i + 1}] ${d}`) : ['- (none recorded)']),
    '', '## Required checks', '', ...(checks.length ? checks.map((c, i) => `- [outcome.check_${i + 1}] ${c}`) : ['- (none recorded)']),
    '', '## Unresolved questions', '', ...(input.unresolvedQuestions.length ? input.unresolvedQuestions.map(q => `- ${q}`) : ['- (none)']),
    '', '## Source references', '', ...(input.sourceRefs.length ? input.sourceRefs.slice(0, 40).map(r => `- ${r.path ?? r.sourceName}${r.lineStart ? `:${r.lineStart}-${r.lineEnd}` : ''}${r.symbol ? ` (${r.symbol})` : ''}`) : ['- (none)']),
    ...(input.relatedTicketIds.length ? ['', `Related tickets: ${input.relatedTicketIds.join(', ')}`] : []),
    ...(input.attachments.length ? ['', `Attachments: ${input.attachments.join(', ')}`] : []),
    '', '## Claims', '', '```yaml', `release: ${input.targetVersion}`, 'schema: locai-build-claims-v1', 'claims:',
    ...(claimIds.length ? claimIds.flatMap(c => [`  - id: ${c.id}`, '    required: true', '    evidence: [production-behavior]']) : ['  - id: outcome.agreed', '    required: true', '    evidence: [production-behavior]']),
    '```', '',
  ].join('\n');
  const manifest = buildSelfBuildManifest([{ doc: { role: 'primary', order: 0, name: `BUILD_CONTRACT_${slug(input.title)}.md`, sha256: await sha256(md) }, markdown: md, manifest: parseBuildPlanClaims(md) }]);
  const { title: _t, outcome: _o, ...rest } = input;
  return { contractName: `BUILD_CONTRACT_${slug(input.title)}.md`, manifestName: `BUILD_CONTRACT_${slug(input.title)}.manifest.json`, markdown: md, companion: { manifest, frozenFrom: { ...rest, repositorySnapshot: snapshot, frozenAt: now } } };
}
