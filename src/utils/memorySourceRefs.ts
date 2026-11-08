// ── memorySourceRefs.ts (v6.6.6.9 WS-D) — WHERE A MEMORY CAME FROM, AND IS IT CURRENT ─
//
// D1: one multi-source reference model (generalizes the narrow sourceName/
//     sourceHash pair and reuses Deep Work's locator vocabulary: path, symbol,
//     line range, content hash). A derived memory may carry MANY refs.
// D3: ONE freshness resolver shared by Interact, Projects, Roundtable and Hub:
//     a repository-derived finding is STALE as soon as the repository snapshot
//     (or the referenced file's content hash) it describes has changed.
// D4: freshness is ORTHOGONAL to authority — ACCEPTED · STALE is valid.
// Pure; no I/O.

export interface MemorySourceRef {
  kind: 'project-file' | 'repository' | 'conversation' | 'roundtable' | 'hub-run' | 'artifact';
  sourceId?: string;
  sourceName?: string;
  sourceHash?: string;
  repositorySnapshot?: string;
  path?: string;
  symbol?: string;
  lineStart?: number;
  lineEnd?: number;
  conversationId?: string;
  turnId?: string;
  runId?: string;
  artifactId?: string;
  revision?: string;
  retrievedAt?: number;
  /** D6 — who produced the observation (never model-neutral by default). */
  provider?: string;
  model?: string;
  seat?: string;
}

/** v6.8.6.5 Gate 3 (M06): `partial` = some references were checked and unchanged, others could not be checked. An
 *  uncheckable reference is never called stale (missing identity is not proof of change), and never called current. */
export type SourceFreshness = 'current' | 'stale' | 'partial' | 'unknown';
export interface FreshnessWorld {
  /** Current LocAI repository snapshot id (from Repository Intelligence). */
  repositorySnapshot?: string;
  /** Current content hash per repository path, when known (finer than the snapshot). */
  repositoryFileHash?: (path: string) => string | undefined;
  /** Current content hash per Project file name. */
  projectFileHash?: (name: string) => string | undefined;
  /** Current artifact revision per artifact id. */
  artifactRevision?: (id: string) => string | undefined;
}
export interface FreshnessVerdict { freshness: SourceFreshness; staleRefs: MemorySourceRef[]; reason: string; /** v6.8.6.5 M06 */ checked?: number; unchecked?: number }

/** THE freshness resolver (D3). The first stale source makes the derived entry stale. */
export function resolveFreshness(refs: MemorySourceRef[] | undefined, world: FreshnessWorld): FreshnessVerdict {
  const list = refs ?? [];
  if (!list.length) return { freshness: 'unknown', staleRefs: [], reason: 'No source references recorded.', checked: 0, unchecked: 0 };
  const stale: MemorySourceRef[] = []; let known = 0;
  /** Compare one reference with the world; undefined = it could not be checked. */
  const check = (r: MemorySourceRef): boolean | undefined => {
    if (r.kind === 'repository') {
      const fileNow = r.path && world.repositoryFileHash ? world.repositoryFileHash(r.path) : undefined;
      if (fileNow !== undefined && r.sourceHash) return fileNow === r.sourceHash;
      if (world.repositorySnapshot && r.repositorySnapshot) return world.repositorySnapshot === r.repositorySnapshot;
      return undefined;
    }
    if (r.kind === 'project-file' && r.sourceName && r.sourceHash && world.projectFileHash) {
      const now = world.projectFileHash(r.sourceName); return now === undefined ? undefined : now === r.sourceHash;
    }
    if (r.kind === 'artifact' && r.artifactId && r.revision && world.artifactRevision) {
      const now = world.artifactRevision(r.artifactId); return now === undefined ? undefined : now === r.revision;
    }
    return undefined;
  };
  for (const r of list) { const ok = check(r); if (ok === undefined) continue; known++; if (!ok) stale.push(r); }
  const unchecked = list.length - known;
  if (stale.length) {
    const s = stale[0];
    return { freshness: 'stale', staleRefs: stale, checked: known, unchecked, reason: s.kind === 'repository' ? `derived from LocAI snapshot ${s.repositorySnapshot ?? '?'}${s.path ? ` (${s.path})` : ''}; the source has changed since` : `derived from ${s.sourceName ?? s.artifactId ?? s.kind}, which has changed since` };
  }
  if (known && unchecked) return { freshness: 'partial', staleRefs: [], checked: known, unchecked, reason: `${known} of ${list.length} sources checked and unchanged; ${unchecked} could not be checked.` };
  return known ? { freshness: 'current', staleRefs: [], checked: known, unchecked: 0, reason: 'Every source is checked and unchanged.' } : { freshness: 'unknown', staleRefs: [], checked: 0, unchecked, reason: 'No checkable source identity.' };
}

/** "ACCEPTED · STALE · derived from LocAI snapshot abc123" (D4). */
export function provenanceBadge(authority: string, v: FreshnessVerdict, refs: MemorySourceRef[] | undefined): string {
  const repo = refs?.find(r => r.kind === 'repository' && r.repositorySnapshot);
  return [authority.toUpperCase(), v.freshness.toUpperCase(), repo ? `derived from LocAI snapshot ${repo.repositorySnapshot}` : ''].filter(Boolean).join(' · ');
}

/**
 * D9 — implementation truth precedence: CURRENT repository evidence outranks
 * source-derived memory. Returns which claim to trust and whether the memory
 * must be marked stale.
 */
export function implementationTruth<T>(memory: { value: T; refs?: MemorySourceRef[] } | undefined, current: { value: T; snapshot: string } | undefined, world: FreshnessWorld): { value: T | undefined; basis: 'current-source' | 'memory' | 'none'; memoryFreshness: SourceFreshness } {
  const fr = memory ? resolveFreshness(memory.refs, world).freshness : 'unknown';
  if (current) return { value: current.value, basis: 'current-source', memoryFreshness: memory && memory.value !== current.value && fr !== 'stale' ? 'stale' : fr };
  if (memory && fr !== 'stale') return { value: memory.value, basis: 'memory', memoryFreshness: fr };
  return { value: undefined, basis: 'none', memoryFreshness: fr };
}
