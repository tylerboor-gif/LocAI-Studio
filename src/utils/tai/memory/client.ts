// ── memory/client.ts (v6.8.5 M7) — the browser's view of TAI's launcher-side memory (MemoryContract v1) ──
// The memory itself lives on this Mac in `.locai/tai/memory/` (survives clearing Chrome's site data). This client only
// calls the loopback launcher; nothing here touches IndexedDB except the one-time import (importer.ts), which reads.
import type { MemoryContract, MemoryHit, MemoryQuery, MemoryStoreManifest, TaiMemory } from '../contracts';

type Fetch = typeof fetch;
let fetchImpl: Fetch = (...a) => fetch(...a);
export function setMemoryTransportForTests(f: Fetch | null): void { fetchImpl = f ?? ((...a) => fetch(...a)); }
const HEADERS = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };

async function call<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  // v6.8.6.5 Gate 5: a cancelled turn cancels its recall request too.
  const r = await fetchImpl(`/launcher/tai/memory/${path}`, body === undefined ? { headers: HEADERS, ...(signal ? { signal } : {}) } : { method: 'POST', headers: HEADERS, body: JSON.stringify(body), ...(signal ? { signal } : {}) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(String(out?.error ?? `TAI memory HTTP ${r.status}`)), { code: out?.code ?? `http-${r.status}` });
  return out as T;
}

export interface MemoryStatus {
  manifest: MemoryStoreManifest; memories: number; bySource: Record<string, number>; vectors: Record<string, number>; pending: number;
  import: { at: number; lastAt: number; imported: number; files: Array<{ path: string; entries: number; imported: number }> } | null;
  reindexedAt: number | null; path: string; journal: string; embedderAvailable: boolean;
}
export interface LearnedEntry { id: number; at: number; action: 'learned' | 'corrected' | 'deleted'; memoryId: string; before: string | null; after: string | null; by: string; turnRef: string | null }
export interface MemorySearchResult { basis: 'embedding' | 'keyword'; model: string | null; hits: MemoryHit[]; /** v6.8.6.5 Gate 5 */ fallback?: string; waitedMs?: number }

export const memoryStatus = () => call<MemoryStatus>('status');
export const memoryList = (opts: { includeDeleted?: boolean; limit?: number } = {}) => call<{ memories: TaiMemory[] }>(`list?limit=${opts.limit ?? 500}${opts.includeDeleted ? '&deleted=1' : ''}`).then(r => r.memories);
export const learnedLog = (limit = 100) => call<{ log: LearnedEntry[] }>(`learned?limit=${limit}`).then(r => r.log);
export const memoryExport = () => call<Record<string, unknown>>('export');
export const memoryPut = (memory: Omit<TaiMemory, 'id' | 'createdAt' | 'updatedAt'>, opts: { by?: 'owner' | 'tai' | 'verifier'; turnRef?: string } = {}) => call<{ memory: TaiMemory; duplicate: boolean }>('put', { memory, ...opts });
export const memoryUpdate = (id: string, patch: { text?: string; kind?: TaiMemory['kind'] }) => call<{ memory: TaiMemory }>('update', { id, ...patch }).then(r => r.memory);
export const memoryRemove = (id: string) => call<{ removed: boolean }>('remove', { id }).then(r => r.removed);
export const memorySearch = (q: MemoryQuery & { vector?: number[]; model?: string }, signal?: AbortSignal) => call<MemorySearchResult>('search', q, signal);
export const memoryImport = (files: Array<{ path: string; body: string }>) => call<{ imported: number; skipped: number }>('import', { files });
export const memorySetBackend = (backend: 'apple-nl' | 'keyword' | 'browser') => call<MemoryStatus>('backend', { backend });
export const memoryReindex = () => call<{ indexed: number }>('reindex', {});

/** MemoryContract v1 over the launcher store. */
export function launcherMemory(manifest: MemoryStoreManifest): MemoryContract {
  return {
    manifest,
    async put(m) { return (await memoryPut(m)).memory; },
    async get(id) { return (await memoryList({ includeDeleted: true, limit: 10000 })).find(m => m.id === id) ?? null; },
    async search(q) { return (await memorySearch(q)).hits; },
    update: memoryUpdate,
    remove: memoryRemove,
    list: (opts = {}) => memoryList(opts),
  };
}
