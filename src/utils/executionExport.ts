/**
 * v6.8.1 corrective §3/§5 — BUILD SCRATCH IS NOT THE ARTIFACT.
 *
 * OpenAI Hosted Shell used to tell workers to "write deliverables to /mnt/data" and
 * then ran ordinary npm/Vite work in that same provider-visible workspace. LocAI then
 * listed /mnt/data, refused to paginate (`has_more` → "listing is incomplete"), and
 * downloaded every non-input file. `node_modules` became a candidate artifact and the
 * container hit the provider's file-count limit (owner smoke: 7,527 files, HTTP 400).
 *
 * The corrected boundary:
 *
 *   /tmp/locai-work/…                   disposable BUILD SCRATCH (install, build, caches)
 *            ↓ explicit copy of declared deliverables only
 *   /mnt/data/export/<dispatch tag>/…   ARTIFACT EXPORT for exactly one model dispatch
 *
 * Retrieval reads ONLY the export root of the current dispatch, walks provider
 * pagination deterministically, and keeps ONLY the declared outputs. The runtime
 * filesystem is never the artifact manifest. Nothing here deletes anything from a
 * live runtime.
 */

export const OPENAI_SHELL_SCRATCH_ROOT = '/tmp/locai-work';
export const OPENAI_SHELL_EXPORT_BASE = '/mnt/data/export';
/** Hard bounds on retrieval. EXPORT_MAX_PAGES stops a broken cursor from looping forever; it sits far above any
 *  real listing (a provider file-count refusal has been observed; this is not a compatibility limit guarantee) so a large but finite runtime still walks
 *  to exhaustion. EXPORT_MAX_FILES bounds what may be IMPORTED: a correct export is small. */
export const EXPORT_MAX_PAGES = 200;
export const EXPORT_MAX_FILES = 400;

/** What the deliverable IS, known before execution starts (§5.E). */
export interface ExecutionOutputContract {
  kind: 'file' | 'interactive-web' | 'unspecified';
  /** Exact relative paths that must exist. */
  requiredOutputs: string[];
  /** Directory deliverables: every file under these relative prefixes belongs to the artifact
   *  ('' = the whole export root). Used for e.g. an interactive-web `dist/` tree. */
  directories: string[];
  entry?: string;
}

const dirOf = (path: string) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '');

/**
 * Hub → execution handoff. An interactive-web producer owes a DIRECTORY artifact rooted at
 * its entry's directory, even when it has no `expectedArtifact.kind === 'file'` (the §3.4 gap).
 */
export function hubExecutionOutputs(task: {
  artifactFile?: { path: string };
  expectedArtifact?: { kind: string; path?: string };
  artifactExpectation?: string;
}, interactiveEntry: string | undefined): ExecutionOutputContract {
  // Interactive-web wins: its entry may ALSO be declared as a file, but the page owes its scripts/assets too.
  if (task.artifactExpectation === 'interactive-web' || task.expectedArtifact?.kind === 'interactive-web' || interactiveEntry) {
    const entry = (interactiveEntry ?? task.artifactFile?.path ?? task.expectedArtifact?.path ?? 'index.html').replace(/^\.?\//, '');
    return { kind: 'interactive-web', requiredOutputs: [entry], directories: [dirOf(entry)], entry };
  }
  if (task.artifactFile?.path) return { kind: 'file', requiredOutputs: [task.artifactFile.path], directories: [] };
  if (task.expectedArtifact?.kind === 'file' && task.expectedArtifact.path) return { kind: 'file', requiredOutputs: [task.expectedArtifact.path], directories: [] };
  return { kind: 'unspecified', requiredOutputs: [], directories: [] };
}

/** A fresh export root per model dispatch, so a reused healthy runtime can never re-export a previous task's files. */
export function exportRootFor(tag: string): string {
  const safe = tag.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 48) || 'dispatch';
  return `${OPENAI_SHELL_EXPORT_BASE}/${safe}`;
}

/** The worker-facing contract for OpenAI Hosted Shell. */
export function openAiShellWorkspaceInstructions(exportRoot: string, contract: ExecutionOutputContract): string {
  const deliver = contract.kind === 'interactive-web'
    ? `the finished interactive-web artifact: entry ${contract.entry}${contract.directories[0] ? `, with its assets under ${contract.directories[0]}` : ' and its assets'} — the built output only (e.g. a Vite dist/), never sources, node_modules or caches`
    : contract.requiredOutputs.length ? contract.requiredOutputs.join(', ') : 'only the requested deliverable files';
  return [
    `Your inputs are mounted under /mnt/data. Do ALL build work — package installs, npm/pnpm, node_modules, Vite or other caches, intermediate builds — in the disposable scratch directory ${OPENAI_SHELL_SCRATCH_ROOT} (copy the inputs you need there first). Never install packages or build inside /mnt/data.`,
    `When finished, copy ONLY the declared deliverables into ${exportRoot}/ preserving their relative paths. That directory is the artifact LocAI imports; anything else in the runtime is excluded from artifact import. Deliver: ${deliver}.`,
    'Do not access accounts, credentials, unrelated files or broaden network access.',
  ].join('\n');
}

/** Map a provider runtime path to its path relative to THIS dispatch's export root; null when outside it. */
export function exportRelativePath(providerPath: string, exportRoot: string): string | null {
  const root = `${exportRoot.replace(/\/+$/, '')}/`;
  if (!providerPath.startsWith(root)) return null;
  const rel = providerPath.slice(root.length);
  if (!rel || rel.split('/').some((seg) => seg === '..' || seg === '')) return null;
  return rel;
}

/** Whether a relative export path is a declared output under the contract. */
export function isDeclaredOutput(rel: string, contract: ExecutionOutputContract): boolean {
  if (contract.requiredOutputs.includes(rel)) return true;
  if (contract.directories.some((dir) => dir === '' || rel.startsWith(dir))) return true;
  // No declaration at all (non-Hub surfaces): everything the worker exported, bounded by EXPORT_MAX_FILES.
  return contract.kind === 'unspecified' && contract.requiredOutputs.length === 0 && contract.directories.length === 0;
}

export interface ProviderFilePage { data: unknown[]; has_more?: boolean; last_id?: string }

/**
 * §5.C — deterministic pagination. Walks pages via `after=<last_id>` until the provider is
 * exhausted or, for exact-path contracts, every required output has been seen. Bounded by
 * EXPORT_MAX_PAGES so a pathological runtime cannot become an unbounded crawl.
 */
export async function walkProviderFilePages(
  fetchPage: (after: string | undefined) => Promise<ProviderFilePage>,
  done: () => boolean,
): Promise<{ items: unknown[]; pages: number; exhausted: boolean }> {
  const items: unknown[] = [];
  let after: string | undefined, pages = 0;
  for (;;) {
    const page = await fetchPage(after);
    pages++;
    const data = Array.isArray(page.data) ? page.data : [];
    items.push(...data);
    if (!page.has_more) return { items, pages, exhausted: true };
    if (done()) return { items, pages, exhausted: false };
    const last = typeof page.last_id === 'string' && page.last_id ? page.last_id
      : (data.length && typeof (data[data.length - 1] as { id?: unknown }).id === 'string' ? (data[data.length - 1] as { id: string }).id : undefined);
    if (!last || last === after) throw new Error('Provider file listing reported more pages without a usable cursor');
    if (pages >= EXPORT_MAX_PAGES) throw new Error(`Provider file listing exceeded ${EXPORT_MAX_PAGES} pages before the declared outputs were found`);
    after = last;
  }
}
