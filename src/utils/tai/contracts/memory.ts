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
  /** v6.8.7.3 D2: `episode` is a past conversation's summary (dated by `createdAt`, linked by a `transcript:` ref). */
  kind: 'fact' | 'preference' | 'person' | 'event' | 'note' | 'episode';
  /** v6.8.6.2: `tai-verified` = a verified outcome, written only by LocAI's verifier (capabilities/verifiedMemory.ts). */
  /** v6.8.7.3 D2: `tai-noticed` = picked up from the owner's own words after a session (scripts/tai-store/noticer.mjs). */
  source: 'owner' | 'tai-learned' | 'imported' | 'tai-verified' | 'tai-noticed';
  createdAt: number;
  updatedAt: number;
  /** Ids of the conversation turns or records this came from. */
  sourceRefs: string[];
  deletedAt?: number;
  /** v6.8.8.8 s2 (S2): learned from a test run (scripts/tai-store/testRun.mjs); shown on Today with its Undo, never in the note. */
  testRun?: true;
  /** v6.8.7.3 D2: `core` (the owner said "remember…": never fades), `known`, or `noticed` (fades at `expiresAt` unless
   *  reinforced twice). Set by the store, never by a caller. */
  tier?: 'core' | 'known' | 'noticed';
  reinforcedCount?: number; lastUsedAt?: number | null; expiresAt?: number | null; supersededBy?: string;
  category?: string | null; subject?: string | null; why?: string | null;
  /** v6.8.8.6 2B (Gate A2 item 5): the noticer's typed answer, whether Ty still owes an action. Null: not judged (older). */
  owed?: boolean | null;
  /** When TIA first confirmed a noticed memory with the owner in passing (she does that once). */
  confirmedAt?: number | null;
  /** v6.8.8.11 s4 (Gate A): up to five topics ("studio", "park-rdu": no #), whether he chose them himself (sleep then leaves
   *  them), whether he pinned it to the Briefing Card, and the memories one link away. */
  labels?: string[]; labelsLocked?: boolean; pinnedToBriefing?: boolean; relatedIds?: string[];
  /** v6.8.8.11 Gate Z.0: of `relatedIds`, the links he made or confirmed himself (absent: none, or an older launcher) */ confirmedIds?: string[];
}

export interface MemoryQuery { text: string; limit: number; kinds?: TaiMemory['kind'][];
  /** v6.8.8.11 s4 (Gate B1): only memories on this topic; past conversations plainly about the question ride along (at most
   *  two); and, for a replay, only what the running replay itself kept. */
  label?: string; includeEpisodes?: boolean; replay?: boolean; /** with each memory, the names of what it is linked to */ titles?: boolean }
/** v6.8.8.11 s4 (Gate B1): how a recall found what it found: meaning and words together, the word index alone (stemmed, over
 *  text, titles and labels), meaning alone, or bare shared words. */
export type MemoryBasis = 'hybrid' | 'fts5' | 'embedding' | 'keyword';
/** One found memory. `labels`: how many of its topics the question names. `via`: it came along a link from this memory. */
export interface MemoryHit { memory: TaiMemory; score: number; basis: MemoryBasis | 'label' | 'link' | 'recent'; labels?: number; via?: string;
  /** v6.8.8.11 s4: found by his words or a topic, not by likeness alone; and what it is linked to, by name (MemoryQuery.titles). */ matched?: boolean; linkedTitles?: string[] }

export interface MemoryContract {
  readonly manifest: MemoryStoreManifest;
  put(m: Omit<TaiMemory, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<TaiMemory>;
  get(id: string): Promise<TaiMemory | null>;
  search(q: MemoryQuery): Promise<MemoryHit[]>;
  update(id: string, patch: Partial<Pick<TaiMemory, 'text' | 'kind'>>): Promise<TaiMemory>;
  remove(id: string): Promise<boolean>;
  list(opts?: { includeDeleted?: boolean; limit?: number }): Promise<TaiMemory[]>;
}
