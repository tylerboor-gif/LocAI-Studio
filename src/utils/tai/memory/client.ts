// ── memory/client.ts (v6.8.5 M7) — the browser's view of TAI's launcher-side memory (MemoryContract v1) ──
// The memory itself lives on this Mac in `.locai/tai/memory/` (survives clearing Chrome's site data). This client only
// calls the loopback launcher; nothing here touches IndexedDB except the one-time import (importer.ts), which reads.
import type { MemoryBasis, MemoryContract, MemoryHit, MemoryQuery, MemoryStoreManifest, TaiMemory } from '../contracts';
import { personaSelfNames } from '../personaRecord';
import type { TaiVoiceUnsure } from '../sessionProtocol';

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
  /** v6.8.7.3 D2: live memories per tier (past conversations not included) and how many past conversations are kept. */
  byTier?: Partial<Record<'core' | 'known' | 'noticed', number>>; episodes?: number;
  /** v6.8.7.3 Checkpoint B: whether the memory probe may age its own test memory (kept and enforced on the Mac). */
  probeAging?: boolean;
}
export interface LearnedEntry { id: number; at: number; action: 'learned' | 'noticed' | 'reinforced' | 'promoted' | 'corrected' | 'superseded' | 'expired' | 'deleted' | /** v6.8.8 Gate M: refused during a scripted run */ 'skipped' | /** v6.8.8.2 Gate D: the sleep pass and its undo */ 'consolidated' | 'demoted' | 'restored' | /** v6.8.8.11 s4: he changed its labels */ 'labelled' | /** v6.8.8.6 session 4 (D3): a correction that did not say which memory */ 'unclear'; memoryId: string; before: string | null; after: string | null; by: string; turnRef: string | null;
  /** v6.8.7.3 D2: the memory's tier now (null once deleted), why it was kept and when it fades. */
  tier?: 'core' | 'known' | 'noticed' | null; why?: string | null; expiresAt?: number | null; category?: string | null; kind?: string | null; reinforcedCount?: number }
export interface MemorySearchResult { basis: MemoryBasis | 'recent'; model: string | null; hits: MemoryHit[]; /** v6.8.6.5 Gate 5 */ fallback?: string; waitedMs?: number;
  /** v6.8.8 M2b: which shared-word check ran, why the tagger did not, and whether the turn had no content words. */
  gate?: 'tagger' | 'words'; tagFailed?: 'timeout' | 'error'; noContentWords?: boolean;
  /** v6.8.8.11 s4 (Gate B1): the topics the question named among what was found, how many came along a link, and the store's own time. */
  labelsMatched?: number; expanded?: number; ms?: number }

export const memoryStatus = () => call<MemoryStatus>('status');
export const memoryList = (opts: { includeDeleted?: boolean; limit?: number } = {}) => call<{ memories: TaiMemory[] }>(`list?limit=${opts.limit ?? 500}${opts.includeDeleted ? '&deleted=1' : ''}`).then(r => r.memories);
export const learnedLog = (limit = 100, tier?: 'core' | 'known' | 'noticed') => call<{ log: LearnedEntry[] }>(`learned?limit=${limit}${tier ? `&tier=${tier}` : ''}`).then(r => r.log);
/** v6.8.7.3 D2: TIA used these memories (reinforce: the owner's next turn was not a correction; confirmed: checked in passing). */
export const memoryUsed = (ids: string[], opts: { reinforce?: boolean; confirmed?: boolean; turnRef?: string; /** v6.8.8 Gate M: when the conversation started (a scripted one reinforces nothing) */ sessionStartedAt?: number; /** v6.8.8.6 session 4 (D2): credit is keyed by conversation and turn */ sessionId?: string } = {}) => call<{ memories: TaiMemory[]; skipped?: string }>('used', { ids, ...opts }).then(r => r.memories);
/** "That's wrong" / "forget that" (no replacement) deletes it; "no, it's …" replaces it. */
/** v6.8.8 Gate M2: `sessionStartedAt` (when the conversation started): a correction from a scripted conversation is skipped. */
/** v6.8.8.6 session 4 (D2, D3): `turnRef` is the turn the memory was used on; `o.sessionId` keys it; `o.heardOn` is his turn
 *  that corrected it. `id` null with `o.unclear` (the used memories): his words did not say which, so nothing changes and
 *  the store records that it was unclear. */
export const memoryCorrect = (id: string | null, replacement: string | null, turnRef?: string, sessionStartedAt?: number, o: { sessionId?: string; heardOn?: string; unclear?: string[] } = {}) => call<{ corrected: boolean; removed?: boolean; memory?: TaiMemory; reason?: string; skipped?: string }>('correct', { id, replacement, ...(turnRef ? { turnRef } : {}), ...(Number.isFinite(sessionStartedAt) ? { sessionStartedAt } : {}), ...(o.sessionId ? { sessionId: o.sessionId } : {}), ...(o.heardOn ? { heardOn: o.heardOn } : {}), ...(o.unclear?.length ? { unclear: o.unclear.slice(0, 12) } : {}) });
/** v6.8.8 Gate M (item 2): what the forget button would remove — everything TIA picked up by herself. */
export interface PickedUpCounts { noticed: number; known: number; episodes: number }
export const memoryPickedUpCounts = () => call<PickedUpCounts>('forget-noticed');
/** One button: forget everything TIA picked up by herself (noticed, now known, and conversation summaries). */
export const memoryForgetNoticed = () => call<{ removed: number } & PickedUpCounts>('forget-noticed', {});
/** v6.8.8.10 s2 (B2): the test era's memories (a test run taught it, the memory probe's own marker, or a replay's keep that
 *  stayed), by why. Nothing is changed by the count; his press removes them (never his own or imported memories). */
export interface TestEraCounts { count: number; by: { testRun: number; probe: number; replayKeep: number } }
export const memoryTestEraCounts = () => call<TestEraCounts>('test-era');
export const memoryPruneTestEra = () => call<{ removed: number } & TestEraCounts>('test-era', {});
/** v6.8.8 Gate M (item 1): a scripted run (the speed check) opens a window while it types, and closes it when it ends. */
/** v6.8.8.7 session 1 (Gate R): `replay` (the conversation replay) lets his explicit "remember…" in, records each memory it
 *  let in (`kept`), and removes them when it closes (`removed`: how many; memory.mjs). */
export interface ScriptedWindow { id: string; by: 'probe-kit' | 'speed-check' | 'replay'; startedAt: number; endedAt: number | null; kept?: string[]; removed?: number }
export const memoryScriptedOpen = (by: ScriptedWindow['by']) => call<{ window: ScriptedWindow }>('scripted', { action: 'open', by }).then(r => r.window);
export const memoryScriptedClose = (id: string) => call<{ window: ScriptedWindow | null }>('scripted', { action: 'close', id }).then(r => r.window);
/** A session ended: its owner turns are read on the Mac once it is idle (noticing), and its summary kept as an episode. */
export interface EndedSession { sessionId: string; mode: string; startedAt: number; summary?: string; /** v6.8.8.8 s2 (S1): a replay conversation */ replay?: true; turns: Array<{ id: string; role: 'user' | 'assistant'; text: string; restricted?: boolean; /** v6.8.8.13 s5 (Gate A): her answer was made from LocAI's own source */ ownSource?: true; /** v6.8.8.4 B1: why the voice layer was unsure of this turn (never noticed). */ unsure?: TaiVoiceUnsure; /** v6.8.8.6 6B (C3): kept in its turn (keepTold.ts); not noticed again */ kept?: true }> }
export const memorySessionEnded = (session: EndedSession) => call<{ queued: number }>('session-ended', { session });
export const memorySessionActive = (active: boolean) => call<Record<string, unknown>>('session-active', { active });
export const memoryNoticeStatus = () => call<{ queued: number; running: boolean; active: boolean; last: Record<string, unknown> | null }>('notice-status');
/** v6.8.8.6 session 6B (C3): keep what he told her in this turn, with the noticer's read and rules (noticer.mjs keepTold),
 *  or (with `kept`, the memory she kept on his turn just before) his correction of it. */
export interface KeepToldResult { kept: TaiMemory | null; refused?: string; duplicate?: boolean; corrected?: { id: string; text: string } | null; removed?: boolean }
export const memoryKeepTold = (turn: { id: string; text: string }, o: { sessionId?: string; kept?: { id: string; text: string } | null; /** read only whether he corrects `kept` */ correctOnly?: boolean;
  /** v6.8.8.7 s5 (F9): he asked her to keep it (her remember tool): the keeper's explicit-only screen lets it through */ explicit?: boolean } = {}, signal?: AbortSignal) =>
  call<KeepToldResult>('keep-told', { turn, ...(o.sessionId ? { sessionId: o.sessionId } : {}), ...(o.kept ? { kept: o.kept } : {}), ...(o.correctOnly ? { correctOnly: true } : {}), ...(o.explicit ? { explicit: true } : {}) }, signal);
export const memoryExport = () => call<Record<string, unknown>>('export');
export const memoryPut = (memory: Omit<TaiMemory, 'id' | 'createdAt' | 'updatedAt'>, opts: { by?: 'owner' | 'tai' | 'verifier'; turnRef?: string } = {}) => call<{ memory: TaiMemory; duplicate: boolean; /** v6.8.8 Gate M: a put by 'tai' during a scripted run (memory is null) */ skipped?: string }>('put', { memory, ...opts });
export const memoryUpdate = (id: string, patch: { text?: string; kind?: TaiMemory['kind'] }) => call<{ memory: TaiMemory }>('update', { id, ...patch }).then(r => r.memory);
export const memoryRemove = (id: string) => call<{ removed: boolean }>('remove', { id }).then(r => r.removed);
/** v6.8.8 Gate M2 (item 1): `about` is the turn's own sentence; the store keeps only memories that share a content word with it. */
/* v6.8.8 Gate T (item 4): each recall carries the names that never count (TIA, TAI, Ty, boss) from the persona record; the
   store keeps them as its `selfNames` setting when they differ. Nothing set that setting before, and a request of its own
   when TAI's page appears would break "TAI appearing reads nothing from the launcher". */
export const memorySearch = (q: MemoryQuery & { vector?: number[]; model?: string; about?: string }, signal?: AbortSignal) => call<MemorySearchResult>('search', { ...q, selfNames: personaSelfNames() }, signal);
export const memoryImport = (files: Array<{ path: string; body: string }>) => call<{ imported: number; skipped: number }>('import', { files });
export const memorySetBackend = (backend: 'apple-nl' | 'keyword' | 'browser') => call<MemoryStatus>('backend', { backend });
/** The owner's switch for the memory probe's aging step; the launcher refuses the route while it is off. */
export const memorySetProbeAging = (allowed: boolean) => call<MemoryStatus>('probe-aging', { allowed });
export const memoryReindex = () => call<{ indexed: number }>('reindex', {});
/** v6.8.7.4 D3: TIA's handover note (its own kind in this store; never a memory, never returned by search). */
export const handoverGet = () => call<{ note: import('./handoverNote').HandoverNote | null }>('handover').then(r => r.note ?? null);
export const handoverPut = (note: import('./handoverNote').HandoverNote) => call<{ note: import('./handoverNote').HandoverNote }>('handover', { note }).then(r => r.note);

/* v6.8.8.11 s4 (Gate A3): his curation of what she knows, for TIA › Memory (session 5 draws it). */
/** His own topics for a memory (with or without a #; at most five). Sleep never changes them again. */
export const memorySetLabels = (id: string, labels: readonly string[]) => call<{ memory: TaiMemory }>('labels', { id, labels }).then(r => r.memory);
/** His word on two memories belonging together: `add` or `confirm` keeps the link, `remove` takes them apart for good. */
export const memoryUpdateLink = (action: 'add' | 'confirm' | 'remove', fromId: string, toId: string) => call<{ linked: boolean; from: TaiMemory; to: TaiMemory }>('links', { action, fromId, toId });
/** Keep a memory at the top of the Briefing Card, or let it go. Returns the card as it is now. */
export const memorySetPinned = (id: string, pinned: boolean) => call<{ memory: TaiMemory; briefing: import('./briefingCard').BriefingCard }>('pin', { id, pinned });
/** The Briefing Card (scripts/tai-store/briefing.mjs): made from the memories as it is read, with his own lines kept. */
export const briefingGet = () => call<{ briefing: import('./briefingCard').BriefingCard | null }>('briefing').then(r => r.briefing ?? null);
/** Save his changes to the card: a line he pinned or edited is kept word for word; the others are made again. */
export const briefingPut = (briefing: Pick<import('./briefingCard').BriefingCard, 'sections'>) => call<{ briefing: import('./briefingCard').BriefingCard }>('briefing', { briefing }).then(r => r.briefing);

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
