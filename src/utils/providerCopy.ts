// ── providerCopy.ts (v6.8.7.5 Gate 6b, F10) — delete the provider's copy once LocAI has the result ──
//
// A hosted run leaves copies of the code and its output with the provider: OpenAI keeps the stored response and the
// container (with its files); Anthropic keeps the managed session, its environment and the uploaded files; Gemini keeps
// the stored interaction and the agent environment. Once LocAI has saved the result, each copy gets ONE delete call.
// A failed delete is recorded and shown as "provider copy not deleted"; it is never hidden and never retried silently.
//
// The paths are the same resource paths LocAI already reads (providerExecution.ts validates a saved runtime with
// GET /containers/{id}, /sessions/{id}, /environments/{id}, /interactions/{id}), sent as DELETE. They were NOT confirmed
// against the providers' documentation in this build (the doc hosts were not reachable from the build machine). A path
// a provider does not offer answers with an error, and that shows as "provider copy not deleted", never as deleted.
import { idbPutStrict } from './idb';

export type ProviderCopyKind = 'openai-response' | 'openai-container' | 'anthropic-session' | 'anthropic-environment' | 'anthropic-file' | 'gemini-interaction' | 'gemini-environment';
export interface ProviderCopy { kind: ProviderCopyKind; id: string }
export interface ProviderCopyDeletion { kind: ProviderCopyKind; id: string; deleted: boolean; status?: number; error?: string; at: number }
export interface ProviderCopyRecord { environmentId: string; attempts: ProviderCopyDeletion[]; deleted: number; notDeleted: number }

const LABEL: Record<ProviderCopyKind, string> = {
  'openai-response': 'OpenAI stored response', 'openai-container': 'OpenAI container',
  'anthropic-session': 'Claude managed session', 'anthropic-environment': 'Claude managed environment', 'anthropic-file': 'Claude uploaded file',
  'gemini-interaction': 'Gemini stored interaction', 'gemini-environment': 'Gemini agent environment',
};
const PATH: Record<ProviderCopyKind, (id: string) => string> = {
  'openai-response': id => `/responses/${encodeURIComponent(id)}`,
  'openai-container': id => `/containers/${encodeURIComponent(id)}`,
  'anthropic-session': id => `/sessions/${encodeURIComponent(id)}`,
  'anthropic-environment': id => `/environments/${encodeURIComponent(id)}`,
  'anthropic-file': id => `/files/${encodeURIComponent(id)}`,
  'gemini-interaction': id => `/interactions/${encodeURIComponent(id)}`,
  'gemini-environment': id => `/environments/${encodeURIComponent(id)}`,
};
export const deletePathFor = (c: ProviderCopy) => PATH[c.kind](c.id);
export const copyLabel = (c: Pick<ProviderCopy, 'kind'>) => LABEL[c.kind];

/** The copies one completed run left, from what providerExecution already holds. Per-run objects first, runtime last.
 *  `runtime: false` keeps the runtime (container, session, environment, uploaded files) for a scope that is reused. */
export function providerCopiesOf(environmentId: string, ids: { responseId?: string; runtimeId?: string; interactionId?: string; interactionIds?: string[]; environmentRef?: string; fileIds?: string[] }, runtime = true): ProviderCopy[] {
  const out: ProviderCopy[] = [];
  /* v6.8.7.5 Gate 7 item 0 — a Gemini stored interaction is part of the runtime: the next run in the same environment
     continues from it (previous_interaction_id) and LocAI checks it still exists before reuse. Deleting it after each
     run made the second run find it gone and retire the whole environment. It is deleted when the runtime is retired. */
  const RUNTIME = new Set<ProviderCopyKind>(['openai-container', 'anthropic-session', 'anthropic-file', 'anthropic-environment', 'gemini-environment', 'gemini-interaction']);
  const add = (kind: ProviderCopyKind, id?: string) => { if (id && (runtime || !RUNTIME.has(kind)) && !out.some(c => c.kind === kind && c.id === id)) out.push({ kind, id }); };
  if (environmentId === 'openai-shell') { add('openai-response', ids.responseId); add('openai-container', ids.runtimeId); }
  else if (environmentId === 'anthropic-managed') { add('anthropic-session', ids.runtimeId); for (const f of ids.fileIds ?? []) add('anthropic-file', f); add('anthropic-environment', ids.environmentRef); }
  else if (environmentId === 'gemini-antigravity') { for (const i of [...(ids.interactionIds ?? [])].reverse()) add('gemini-interaction', i); add('gemini-interaction', ids.interactionId); add('gemini-environment', ids.runtimeId); }
  return out;
}

/**
 * One DELETE per copy, in order, each attempted once. `send` is the caller's provider transport (same base URL and
 * headers as the run); it returns the HTTP status. 2xx and 404/410 (already gone) count as deleted. Anything else, or a
 * thrown error, is recorded as not deleted. Nothing is retried here.
 */
export async function deleteProviderCopies(environmentId: string, copies: ProviderCopy[], send: (path: string) => Promise<number>, now = () => Date.now()): Promise<ProviderCopyRecord> {
  const attempts: ProviderCopyDeletion[] = [];
  for (const c of copies) {
    try {
      const status = await send(deletePathFor(c));
      const deleted = (status >= 200 && status < 300) || status === 404 || status === 410;
      attempts.push({ ...c, deleted, status, at: now(), ...(deleted ? {} : { error: `HTTP ${status}` }) });
    } catch (e) {
      attempts.push({ ...c, deleted: false, error: e instanceof Error ? e.message.slice(0, 200) : String(e).slice(0, 200), at: now() });
    }
  }
  return { environmentId, attempts, deleted: attempts.filter(a => a.deleted).length, notDeleted: attempts.filter(a => !a.deleted).length };
}

/** The line Ty sees when any copy is still with the provider; null when every delete succeeded. */
export function providerCopyLine(rec: ProviderCopyRecord | null | undefined): string | null {
  const left = rec?.attempts.filter(a => !a.deleted) ?? [];
  if (!left.length) return null;
  return `Provider copy not deleted: ${left.map(a => `${copyLabel(a)} ${a.id} (${a.error ?? 'no answer'})`).join('; ')}. It stays with the provider until you delete it there.`;
}

/**
 * providerExecution's hook after "deliverables saved to LocAI": delete this run's own copy (the OpenAI stored
 * response; a Gemini stored interaction belongs to the runtime, see providerCopiesOf), keep the record beside the delivery, and show a failure. The RUNTIME (container, session, environment,
 * uploaded files) is kept while its scope may reuse it (existing promises: a reused session reserves no new container;
 * crash/stop/resume keeps runtime ownership); it is deleted when LocAI retires it (deleteRetiredRuntime). Never throws:
 * a delete problem must not turn a delivered result into a failure.
 */
export async function deleteCopiesAfterUse(environmentId: string, ids: Parameters<typeof providerCopiesOf>[1], send: (path: string) => Promise<number>,
  o: { deliveryKey: string; stateKey: string; warn: (line: string) => void; report: (rec: ProviderCopyRecord) => void }): Promise<ProviderCopyRecord | null> {
  const copies = providerCopiesOf(environmentId, ids, false);
  if (!copies.length) return null;
  const rec = await deleteProviderCopies(environmentId, copies, send);
  const line = providerCopyLine(rec);
  try {
    await idbPutStrict(`${o.deliveryKey}:provider-copy`, JSON.stringify(rec));
  } catch (e) { o.warn(`The provider-copy record could not be saved: ${e instanceof Error ? e.message : String(e)}.`); }
  try { o.report(rec); } catch { /* the record is saved above; a caller's display problem never changes it */ }
  if (line) o.warn(line);
  return rec;
}

/** When LocAI retires a runtime (a dirty dispatch, or the provider reports it stale), delete it at the provider. The
 *  record goes into the retired runtime's own lineage entry; a failure is reported and shown, never retried. */
export async function deleteRetiredRuntime(environmentId: string, old: { id: string; interactionId?: string; interactionChain?: string[]; environmentRef?: string; uploads?: Array<{ providerFileId: string }> }, send: (path: string) => Promise<number>,
  report: (rec: ProviderCopyRecord) => void, warn: (line: string) => void): Promise<ProviderCopyRecord | null> {
  const copies = providerCopiesOf(environmentId, { runtimeId: old.id, interactionId: old.interactionId, interactionIds: old.interactionChain, environmentRef: old.environmentRef, fileIds: (old.uploads ?? []).map(u => u.providerFileId) });
  if (!copies.length) return null;
  const rec = await deleteProviderCopies(environmentId, copies, send);
  try { report(rec); } catch { /* display only */ }
  const line = providerCopyLine(rec);
  if (line) warn(line);
  return rec;
}
