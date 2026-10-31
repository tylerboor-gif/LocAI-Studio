// ── contracts/memory.ts (v6.8.5 M2) — MemoryContract v1 ──
// TAI's one master memory, independent of whichever brain runs. The launcher-side store (M7) implements it; the
// browser's IndexedDB memory stays a read-only rollback view. Embeddings are model-tagged so a backend change
// re-indexes instead of mixing vectors.
export const MEMORY_CONTRACT_VERSION = 1 as const;

export interface MemoryStoreManifest {
  contract: typeof MEMORY_CONTRACT_VERSION;
  id: string;
  version: string;
  location: 'launcher' | 'browser-readonly';
  /** Embedding backend and model tag, e.g. `apple-nl:sentence-en` or `transformers:all-MiniLM-L6-v2`. */
  embedding: { backend: string; model: string } | null;
  authority: 'canonical' | 'rollback-view';
}

export interface TaiMemory {
  id: string;
  text: string;
  kind: 'fact' | 'preference' | 'person' | 'event' | 'note';
  /** v6.8.6.2: `tai-verified` = a verified outcome, written only by LocAI's verifier (capabilities/verifiedMemory.ts). */
  source: 'owner' | 'tai-learned' | 'imported' | 'tai-verified';
  createdAt: number;
  updatedAt: number;
  /** Ids of the conversation turns or records this came from. */
  sourceRefs: string[];
  deletedAt?: number;
}

export interface MemoryQuery { text: string; limit: number; kinds?: TaiMemory['kind'][] }
export interface MemoryHit { memory: TaiMemory; score: number; basis: 'embedding' | 'keyword' }

export interface MemoryContract {
  readonly manifest: MemoryStoreManifest;
  put(m: Omit<TaiMemory, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<TaiMemory>;
  get(id: string): Promise<TaiMemory | null>;
  search(q: MemoryQuery): Promise<MemoryHit[]>;
  update(id: string, patch: Partial<Pick<TaiMemory, 'text' | 'kind'>>): Promise<TaiMemory>;
  remove(id: string): Promise<boolean>;
  list(opts?: { includeDeleted?: boolean; limit?: number }): Promise<TaiMemory[]>;
}
