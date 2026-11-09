// ── utils/memoryTool.ts (v5.2.2) ─────────────────────────────────────────────
//
// Anthropic's memory tool, backed by IndexedDB.
//
// The tool is CLIENT-SIDE by design: Claude never touches storage, it only
// requests a file operation and this app performs it against a store it owns.
// That is the whole reason this fits LocAI at all — it is the one way to give a
// model continuity across sessions without a server, a vector store, or a
// filesystem agent. Nothing leaves the machine, and nothing outside
// `mem:/memories/…` in this origin's IndexedDB is reachable.
//
// ⚠️ THE APPROVAL POLICY, STATED RATHER THAN ASSUMED.
// The standing rule is that nothing the model requests runs without approval.
// Memory would be unusable under a literal reading of it: the API's own system
// prompt tells Claude to list `/memories` BEFORE DOING ANYTHING ELSE, so a
// per-operation card would put a modal in front of every single turn, and a
// user who clicks through six cards to ask one question is not consenting to
// anything — they are dismissing an obstacle.
//
// So the rule is refined, not broken. Approval exists because a tool can create
// an EXTERNAL SIDE EFFECT or mutate durable user work. The IndexedDB operation
// itself has no provider fee, but its schema, call, result and continuation can
// consume billable model tokens; v6.2 retires the old shorthand that memory
// "costs nothing." It cannot reach the Gallery, prompt library, filesystem or
// network, every operation is recorded in the work log, and the entire store is visible
// and erasable from the rail in one click. Reads run silently; writes are
// visible in the log as they happen; and `requireWriteApproval` is there for
// anyone who wants the stricter posture, defaulting OFF because the default has
// to be the one that works.
//
// The exact strings below are Anthropic's documented return values. They are
// not decorative: Claude is trained against these shapes, and an invented
// message ("ok, saved!") measurably degrades how well it recovers from an
// error it has to reason about.

import { canonicalLeafFor, coreMemoryFamily } from './memoryNames';
import { resolveFreshness, type MemorySourceRef } from './memorySourceRefs';
import { idbGet, idbPut, idbPutStrict, idbAtomicUpdate, idbDelete, idbKeys } from './idb';
import { contentDigest } from './knowing/sourceIdentity';
import { logWork } from './workLog';

export const MEMORY_ROOT = '/memories';

/**
 * v5.2.7 — THE CANONICAL FILE.
 *
 * Ty watched Gemini start its own file rather than join the one Claude had
 * begun and Grok had amended, and Gemini was not wrong to: nothing named a
 * shared file, so "write what you learn" reasonably produced a new one per
 * model. A convention only works if it is stated somewhere every writer reads.
 * It is stated in the tool description, and the store migrates the file that
 * exists into it (see `migrateLegacyCore`).
 */
export const CORE_MEMORY_FILE = `${MEMORY_ROOT}/Core_Memories.md`;

/**
 * ⚠️ v5.2.7.1 — PER-PROVIDER FILES, PLUS ONE SHARED ONE. Ty's call, and the
 * right one.
 *
 * The bugs that cost us several builds were not caused by sharing — they were
 * the header/insert collision, the approval on one route, single-slot
 * provenance, and a Kimi-shaped gate on the chat/completions path. All fixed.
 * But sharing carries ONE cost that no amount of fixing removes: a shared file
 * requires every writer to identify itself correctly, and models are unreliable
 * narrators about their own names. Gemini signed "— Assistant" because our
 * description asked for "your name" and Gemini does not reliably know what we
 * call it. That is not a bug I can fix in Gemini.
 *
 * Per-provider files make attribution STRUCTURAL rather than behavioural: the
 * file IS the identity. No signature needed for the common case, no two models
 * editing the same lines, no drift.
 *
 * The objection — GPT learns something in the morning that Grok re-learns on
 * your money in the afternoon — is answered by `SHARED_MEMORY_FILE`: readable
 * by everyone, WRITTEN ONLY WHEN THE USER ASKS. A deliberate act with a clear
 * owner is exactly where a signature and a timestamp earn their keep, and it is
 * a far smaller surface to get right than five models freely editing one page.
 */
export const PROVIDER_MEMORY_FILE: Record<string, string> = {
  Grok: `${MEMORY_ROOT}/Core_Memories_Grok.md`,
  GPT: `${MEMORY_ROOT}/Core_Memories_GPT.md`,
  Gemini: `${MEMORY_ROOT}/Core_Memories_Gemini.md`,
  Kimi: `${MEMORY_ROOT}/Core_Memories_Kimi.md`,
  Claude: `${MEMORY_ROOT}/Core_Memories_Claude.md`,
  DeepSeek: `${MEMORY_ROOT}/Core_Memories_DeepSeek.md`,
  GLM: `${MEMORY_ROOT}/Core_Memories_GLM.md`,
  Qwen: `${MEMORY_ROOT}/Core_Memories_Qwen.md`,
};

export const SHARED_MEMORY_FILE = `${MEMORY_ROOT}/Shared_Memories.md`;

/** The file a given writer owns, or the shared one for anything unrecognised. */
export function memoryFileFor(by: string): string {
  return PROVIDER_MEMORY_FILE[coreMemoryFamily(by) ?? ''] ?? SHARED_MEMORY_FILE;
}

/**
 * v5.2.7.1 — THE APP WRITES THE SIGNATURE, NOT THE MODEL.
 *
 * Ty: entries carry a date but no time, and Gemini signed "Assistant". Both are
 * the same mistake on my part — asking a model to state an identity and a clock
 * reading that this app already knows precisely. A model's signature is a
 * courtesy; an appended one is a fact.
 *
 * Appended to created and inserted text when the tail does not already carry
 * one, so a model that DOES sign properly is not double-signed. Full ISO
 * minute, because "2026-09-01" alone stops distinguishing entries by the second
 * write of the same day — which Ty predicted would be immediate, and was.
 */
export function signEntry(text: string, by: string, at = Date.now()): string {
  const body = text.replace(/\s+$/, '');
  if (!body) return body;
  const stamp = new Date(at).toISOString().slice(0, 16).replace('T', ' ');
  // Already signed by the model, in our format or close to it? Leave it be.
  const tail = body.split('\n').slice(-1)[0] ?? '';
  if (/^\s*[—-]\s*\S+.*\d{4}-\d{2}-\d{2}/.test(tail)) return body;
  return `${body}\n— ${by}, ${stamp}`;
}

/** The file the smoke tests accidentally established as the shared one. */
const LEGACY_CORE = `${MEMORY_ROOT}/smoke_test_log.md`;

/**
 * One-time, idempotent: give the accidental file its proper name and carry its
 * history across. Runs at startup rather than on first write, so a model that
 * lists `/memories` before anyone has written sees the right name.
 *
 * Deliberately conservative — it does nothing at all if the destination exists,
 * because merging two histories is a decision, not a migration, and the wrong
 * guess loses writing nobody can recover.
 */
export async function migrateLegacyCore(): Promise<boolean> {
  /* v5.2.7.1 — two hops, both conservative, both idempotent.
     `smoke_test_log.md` → `Core_Memories.md` was v5.2.7's migration; that file
     is now the SHARED one, so it moves again to the name that says so. Each hop
     does nothing if its destination already exists, because merging two
     histories is a decision and the wrong guess loses writing nobody can
     recover.
     Attributed to "LocAI (housekeeping)" rather than "LocAI": Ty saw the bare
     name in a history alongside five model names and reasonably asked who it
     was. A record that raises a question it does not answer is a bad record. */
  const by = 'LocAI (housekeeping)';
  let moved = false;
  const legacy = await idbGet(keyFor(LEGACY_CORE));
  const core = await idbGet(keyFor(CORE_MEMORY_FILE));
  if (typeof legacy === 'string' && legacy && !(typeof core === 'string' && core)) {
    const r = await runMemoryCommand(
      { command: 'rename', old_path: LEGACY_CORE, new_path: CORE_MEMORY_FILE }, { by },
    );
    moved = moved || !r.isError;
  }
  const core2 = await idbGet(keyFor(CORE_MEMORY_FILE));
  const shared = await idbGet(keyFor(SHARED_MEMORY_FILE));
  if (typeof core2 === 'string' && core2 && !(typeof shared === 'string' && shared)) {
    const r = await runMemoryCommand(
      { command: 'rename', old_path: CORE_MEMORY_FILE, new_path: SHARED_MEMORY_FILE }, { by },
    );
    moved = moved || !r.isError;
  }
  return moved;
}
const PREFIX = 'mem:';
/** One file. Generous for notes, small enough that a runaway write is bounded. */
export const MAX_FILE_CHARS = 128_000;
/** The whole store. Past this, `create` refuses rather than filling the origin. */
export const MAX_TOTAL_CHARS = 2_000_000;
/** Claude's own tool description says `view` truncates long files here. */
/* v5.5.1 — THE READ BUDGET. Was a constant nobody could see; now a setting in
   the rail's budget block (Chat and Projects share the component), stored once
   for every surface. Bodies draw on it; the manifest is exempt from this LOCAL
   read-character budget so the model can discover files, but the manifest text
   still enters model context and can consume billable inference tokens. */
const VIEW_TRUNCATE_DEFAULT = 16_000;
const READ_BUDGET_KEY = 'locai-memory-read-budget-v1';
export function memoryReadBudget(): number {
  try {
    const n = Number(localStorage.getItem(READ_BUDGET_KEY));
    return Number.isFinite(n) && n >= 2_000 ? n : VIEW_TRUNCATE_DEFAULT;
  } catch { return VIEW_TRUNCATE_DEFAULT; }
}
export function setMemoryReadBudget(chars: number): void {
  try { localStorage.setItem(READ_BUDGET_KEY, String(Math.max(2_000, Math.round(chars)))); } catch { /* quota */ }
}

/* ── v5.2.4.1 · PROVENANCE ───────────────────────────────────────────────────
 *
 * One Core store read by five models is the right design — a fact learned once
 * should not be rediscovered on someone else's bill — but Ty's point stands:
 * it is also an experiment in personality drift. Five writers editing one set
 * of notes, each in its own voice, each treating what it finds as established.
 *
 * So every write is attributed. Who wrote it, when, and in which space, kept in
 * a sidecar rather than inside the file, because the file's contents belong to
 * the model and the record of who touched it belongs to the user. When a claim
 * in memory turns out to be wrong, provenance is what tells you which model
 * asserted it — without that, one model's hallucination silently becomes four
 * models' shared premise.
 */
export interface MemoryWrite {
  /** Display name of the writer: 'Claude', 'GPT', 'Grok', 'Gemini', 'Kimi'. */
  by: string;
  at: number;
  /** Which command did it — create, str_replace, insert, rename. */
  cmd: string;
}

export interface MemoryProvenance {
  /** v6.1 — set by reconcile / compact when an entry was moved. */
  movedFrom?: string;
  /** Display name of the LAST writer. */
  by: string;
  /** Last write. */
  at: number;
  /** First write. */
  createdAt: number;
  createdBy: string;
  /** How many times it has been written, across every model. */
  writes: number;
  /**
   * ⚠️ v5.4.0 — ONE LINE SAYING WHAT THIS ENTRY IS FOR.
   *
   * Written BY THE WRITER at write time. Never generated — asking a model to
   * describe memory would be an extra paid call every time memory changed, and
   * the model doing the writing already knows what it just wrote.
   * This is what makes the manifest work: the index costs a line per entry
   * instead of the entry itself.
   */
  summary?: string;
  /**
   * v5.4.0 — for a file digest: a hash of the source the digest describes. When
   * the source changes the manifest marks this entry STALE, so a model re-reads
   * the one file that moved rather than all of them.
   */
  sourceHash?: string;
  /** v5.4.0 — where this entry lives: 'core', 'scope' or 'run'. */
  tier?: 'core' | 'scope' | 'run';
  /** v6.4 (G1) — how trustworthy this entry is, separate from where it lives. */
  authority?: MemoryAuthority;
  /** v6.4 (G2) — who set the authority. Only 'user' can hold decision/accepted/superseded. */
  authorityBy?: 'model' | 'user';
  authorityAt?: number;
  /** v6.4 (H) — the exact Project source name a digest describes (pairs with sourceHash). */
  sourceName?: string;
  /** v6.4 (G5) — a model asked for Core promotion from a Project; the user decides. */
  promotionRequested?: { by: string; at: number };
  /** v6.6.6.9 D1 — every source this entry was derived from (repository snapshot/path/range, project file, run…). */
  sourceRefs?: import('./memorySourceRefs').MemorySourceRef[];
  /** v6.6.6.9 D7 — structural lineage: the memory paths this entry was compacted/derived from. */
  derivedFrom?: string[];
  /** v6.6.6.9 D6 — the exact originating context (never model-neutral). */
  origin?: { surface?: string; conversationId?: string; turnId?: string; provider?: string; model?: string; seat?: string; jobId?: string; taskId?: string };
  /** v6.4 (G4) — set by the user when another entry supersedes this one. */
  supersededBy?: string;
  /** v5.4.0 — set when an entry was promoted up a tier, and from where. */
  promotedFrom?: string;
  /**
   * ⚠️ v5.2.7 — THE WRITE HISTORY, and the reason `by` alone was never enough.
   *
   * Ty ran Claude → Grok → Claude against one file and the panel said "last by
   * Claude" throughout. Nothing was broken: Grok's write DID stamp, and Claude's
   * later write replaced the display. A single `by` can only ever answer "who
   * touched this most recently", while the question being asked is "who has
   * contributed to what I am reading".
   *
   * Kept by the APP rather than by the writers. Asking models to sign their
   * entries is a request, and Ty watched two of them not do it — Grok amended
   * the file unsigned, Claude inserted above Grok's entry unsigned. A record
   * that depends on the subject choosing to keep it is not a record. The
   * description still asks them to sign, because a signature inside the prose
   * says WHICH LINES are whose, which this cannot; but attribution no longer
   * depends on that happening.
   *
   * Bounded at 24: this is rendered into the file's preamble and therefore into
   * the context of every turn that opens it, so it cannot be allowed to grow.
   */
  history?: MemoryWrite[];
}

/* ── v6.4 (G) — AUTHORITY: WHAT SCOPE NEVER SAID ───────────────────────────────
   Scope says where knowledge belongs; it says nothing about how far to trust it.
   Model-written entries are observations, digests, proposals or contested
   claims. Decisions, accepted facts and supersession are user actions — a model
   asking for them gets a proposal, and a model editing a user-approved entry
   returns it to a proposal. Provenance (writer, history, tier) is unchanged. */
export type MemoryAuthority = 'observation' | 'digest' | 'proposal' | 'contested' | 'decision' | 'accepted' | 'superseded';
export const MODEL_AUTHORITIES: ReadonlySet<string> = new Set(['observation', 'proposal', 'contested']);
export const USER_AUTHORITIES: ReadonlySet<string> = new Set(['decision', 'accepted', 'superseded']);

const HISTORY_LIMIT = 24;

const META_KEY = 'mem-meta';

/* ── v5.2.5 · PROVENANCE THE MODELS CAN SEE ──────────────────────────────────
 *
 * The sidecar in v5.2.4.1 told the USER who wrote what. It told the models
 * nothing: they open the file and read prose with no idea that three other
 * models have been editing it. Ty's point — one Core store is right, and it is
 * also an experiment in personality drift — only works if the writers can see
 * each other.
 *
 * So each file carries a header block the app maintains. Models read it because
 * it is simply the top of the file; they do not maintain it, because a record
 * of who wrote what is not something a writer should be able to edit. If a
 * model rewrites or drops the block, the next write puts it back from the
 * sidecar, which remains authoritative.
 *
 * Deliberately compact: this is prepended to every read of every file, so it is
 * input tokens on every turn that opens one. Four lines, not a changelog.
 */
const HEADER_START = '<!-- locai:provenance';
const HEADER_END = '-->';

function stripHeader(body: string): string {
  if (!body.startsWith(HEADER_START)) return body;
  const end = body.indexOf(HEADER_END);
  if (end < 0) return body;
  return body.slice(end + HEADER_END.length).replace(/^\n+/, '');
}

function buildHeader(path: string, p: MemoryProvenance): string {
  const d = (t: number) => new Date(t).toISOString().slice(0, 16).replace('T', ' ');
  /* Contributors, most recent first, deduplicated. A model opening this file
     can now see it is shared and by whom — which is the whole argument for one
     Core store rather than five silos, and it only holds if the writers can see
     each other. */
  const seen = new Set<string>();
  const contributors: string[] = [];
  for (const w of [...(p.history ?? [])].reverse()) {
    if (seen.has(w.by)) continue;
    seen.add(w.by);
    contributors.push(w.by);
  }
  const recent = (p.history ?? []).slice(-4)
    .map(w => `${w.by} ${d(w.at)} (${w.cmd})`)
    .join(' · ');
  return `${HEADER_START}\n`
    + `file: ${path}\n`
    + `started by ${p.createdBy} on ${d(p.createdAt)} · last written by ${p.by} on ${d(p.at)}\n`
    // v5.4.1 — a clear is visible in the header, not only in the history.
    + (p.history?.[p.history.length - 1]?.cmd === 'cleared'
      ? `CLEARED by ${p.by} on ${d(p.at)} — earlier entries are in this file's history.\n`
      : '')
    + `${p.writes} write${p.writes === 1 ? '' : 's'}`
    + `${contributors.length ? ` by ${contributors.join(', ')}` : ''}\n`
    + (recent ? `recent: ${recent}\n` : '')
    + `SHARED with every model in this app. Sign your own entries — end them with\n`
    + `"— <your name>, <YYYY-MM-DD HH:MM>" — and never rewrite or delete another\n`
    + `model's. This app appends that signature for you, with the time, so an\n`
    + `entry without one has not been written through the memory tool.\n`
    + `${HEADER_END}\n\n`;
}

/* ⚠️ v5.3.2.2 — PROVENANCE IS PER FILE NOW, AND STAMPS ARE SERIALISED.
   Every file's record lived in ONE document, `mem-meta`, and `stampWrite` was an
   unguarded read-modify-write on it: read the whole map, change one entry, write
   the whole map back. Two writes that overlap both read the same snapshot and
   the second `idbPut` overwrites the first's entry with its own stale copy.
   That is not theoretical. Core_Memories_GPT.md read "last by CLAUDE 23h ago"
   while its last line was "— GPT, 2026-09-04 17:48" — the record named the wrong
   model because the snapshot that won the race predated GPT's stamp. Two lines
   above it, in the file itself: "parallel-tool-call demonstration". Several
   memory writes in flight from one response, racing through one document.
   Shared_Memories.md looked fine for the inverse reason: it happened to land
   last, so its snapshot won.
   Per-file keys mean two FILES can never contend at all. `queueStamp` handles
   two writes to the SAME file in one parallel batch, which per-file keys do not.
   The legacy document is folded in on first read so no history is lost. */
const PROV_PREFIX = 'mem-prov:';
const provKey = (path: string) => `${PROV_PREFIX}${path}`;

/** Serialises stamps so a parallel tool batch cannot interleave two writes to
 *  one file. Cheap: stamps are tiny and never on the answer's critical path. */
let stampChain: Promise<unknown> = Promise.resolve();
function queueStamp<T>(fn: () => Promise<T>): Promise<T> {
  const next = stampChain.then(fn, fn);
  stampChain = next.catch(() => {});
  return next;
}

let migrated = false;
async function migrateLegacyMeta(): Promise<void> {
  if (migrated) return;
  migrated = true;
  try {
    const v = await idbGet(META_KEY);
    if (typeof v !== 'string' || !v) return;
    const legacy = JSON.parse(v) as Record<string, MemoryProvenance>;
    for (const [path, prov] of Object.entries(legacy)) {
      const existing = await idbGet(provKey(path));
      // A per-file record already written this session is newer than the legacy
      // map by definition; never let the migration walk backwards over it.
      if (typeof existing === 'string' && existing) continue;
      await idbPut(provKey(path), JSON.stringify(prov));
    }
    await idbDelete(META_KEY);
  } catch { /* a failed fold leaves the legacy doc in place; nothing is lost */ }
}

async function readProv(path: string): Promise<MemoryProvenance | undefined> {
  await migrateLegacyMeta();
  const v = await idbGet(provKey(path));
  if (typeof v !== 'string' || !v) return undefined;
  try { return JSON.parse(v) as MemoryProvenance; } catch { return undefined; }
}

/** v5.4.0 — attach manifest fields to an entry's record after a write. Separate
 *  from `stampWrite` because those fields describe the ENTRY, not the write. */
async function setEntryMeta(path: string, patch: Partial<MemoryProvenance>): Promise<void> {
  return queueStamp(async () => {
    const prev = await readProv(path);
    if (!prev) return;
    await writeProv(path, { ...prev, ...patch, tier: patch.tier ?? tierOf(path) });
  });
}

async function writeProv(path: string, p: MemoryProvenance): Promise<void> {
  await idbPut(provKey(path), JSON.stringify(p));
}

async function readMeta(): Promise<Record<string, MemoryProvenance>> {
  await migrateLegacyMeta();
  const keys = await idbKeys(PROV_PREFIX);
  const out: Record<string, MemoryProvenance> = {};
  for (const k of keys) {
    const v = await idbGet(k);
    if (typeof v !== 'string' || !v) continue;
    try { out[k.slice(PROV_PREFIX.length)] = JSON.parse(v) as MemoryProvenance; } catch { /* skip */ }
  }
  return out;
}

/**
 * ⚠️ v5.3.2.1 — A STAMP THAT FAILS MUST NOT FAIL QUIETLY.
 *
 * Ty watched Kimi write a dated entry into Core_Memories_Kimi.md while the
 * Account pane went on reporting "last by Kimi 2d ago · 4 writes" — the FILE was
 * right and the sidecar record was stale, so the app contradicted its own
 * contents. Every write command calls this, so a stale record means this did not
 * complete: the body write and the stamp are two separate IndexedDB operations
 * and only the first is on the path the caller awaits for its result string.
 *
 * Two changes. The stamp reports its own failure into the work log instead of
 * vanishing, and `readFileProvenance` below lets the Account pane fall back to
 * the file's own header when the sidecar is older — so the pane can no longer
 * disagree with the file it is describing.
 */
async function stampWrite(path: string, by: string, cmd = 'write'): Promise<void> {
  return queueStamp(async () => {
    const now = Date.now();
    const prev = await readProv(path);
    const entry: MemoryWrite = { by, at: now, cmd };
    const next: MemoryProvenance = prev
      ? {
        ...prev, by, at: now, writes: prev.writes + 1,
        history: [...(prev.history ?? []), entry].slice(-HISTORY_LIMIT),
      }
      : { by, at: now, createdAt: now, createdBy: by, writes: 1, history: [entry] };
    try {
      await writeProv(path, next);
    } catch (e) {
    /* The content is already written; only the record of it failed. Say so
       rather than leaving the pane to report a write that is visibly there. */
      logWork({
        kind: 'failed', provider: 'app', tool: 'memory',
        title: `Wrote ${path} but could not record it`,
        detail: 'The entry is in the file. The "last written" record did not save, so the '
          + 'Account pane may show an older time than the file itself.',
        result: e instanceof Error ? e.message : String(e),
        ok: false,
      });
    }
  });
}


/** v5.2.7 — rename must carry the history with the file. `rename` moved the
 *  BODY and left the sidecar keyed to a path that no longer exists, so renaming
 *  silently orphaned every record of who had written to it. Found while adding
 *  the rename control Ty asked for, before it could be offered. */
async function moveProvenance(from: string, to: string, by: string): Promise<void> {
  return queueStamp(async () => {
    const prev = await readProv(from);
    if (!prev) return;
    await writeProv(to, {
      ...prev,
      by, at: Date.now(), writes: prev.writes + 1,
      history: [...(prev.history ?? []), { by, at: Date.now(), cmd: `renamed from ${from}` }]
        .slice(-HISTORY_LIMIT),
    });
    await idbDelete(provKey(from));
  });
}

export async function memoryProvenance(): Promise<Record<string, MemoryProvenance>> {
  return readMeta();
}

/**
 * v5.2.4.1 — the scope a caller may touch.
 *
 * Core is `/memories` and is shared by every space. A project or roundtable
 * gets `/memories/<scope>` and, per Ty, starts SCOPE-ONLY: it cannot read Core
 * until the user switches Core awareness on, because a Core file loaded into
 * every turn is input tokens on every turn and the default has to be the cheap
 * one.
 */
/**
 * ⚠️ v5.4.0 — TIERS, AND THE ONE FUNCTION THAT RESOLVES THEM.
 *
 * Three tiers, and the paths carry the meaning so nothing has to be migrated:
 *
 *   core   /memories/…                 what is true across every conversation
 *   scope  /memories/scope/<id>/…      one project, or one roundtable session
 *   run    /memories/run/<id>/…        one run's scratch; discarded at the end
 *
 * READS CASCADE OUTWARD, WRITES LAND INWARD. A model inside a project sees its
 * project's notes first and Core second — the narrower tier wins on a conflict,
 * because specific context should beat general. A write goes to the narrowest
 * tier the caller has, which is what stops a project's working notes becoming
 * permanent facts about the user by accident.
 *
 * Core writes are still ALLOWED without asking, deliberately. Memory is
 * sandboxed under rule 8b — no spend, no archive, no network, fully visible and
 * erasable — and that is what earns it a card-free path. The audit is the
 * control: provenance records the tier and, on a promotion, where it came from.
 *
 * Every surface asks this function; none builds a path. Sub-agents will get a
 * `run:` scope from the same call, which is how the Hub inherits tiering without
 * a second implementation.
 */
export type MemorySurface =
  | { kind: 'chat' }
  | { kind: 'project'; id: string; /** v6.4 (H) — live source hashes, so a changed source marks its digest STALE. */ liveHashes?: Record<string, string> }
  | { kind: 'roundtable'; id: string }
  | { kind: 'run'; id: string; parent?: MemorySurface; /** v6.1 — false = this run's tier only (job-private). */ readAll?: boolean };

export function resolveScope(surface: MemorySurface, by: string): MemoryScope {
  if (surface.kind === 'chat') {
    return { root: MEMORY_ROOT, by, allowCore: true };
  }
  if (surface.kind === 'run') {
    /* v6.4 — the Hub hierarchy, stated: own run tier + parent Project scope + Core
       when readAll; own run tier only when job-private. Nothing else. */
    const readAll = surface.readAll !== false;
    const parentRoot = readAll && surface.parent && (surface.parent.kind === 'project' || surface.parent.kind === 'roundtable')
      ? resolveScope(surface.parent, by).root : undefined;
    return { root: `${MEMORY_ROOT}/run/${surface.id}`, by, allowCore: readAll, readRoots: parentRoot ? [parentRoot] : [] };
  }
  if (surface.kind === 'project') {
    /* v6.4 (G5, locked to Project chats) — Core stays readable; Core writes and
       promotion are the user's. Other scopes are neither readable nor writable. */
    return { root: `${MEMORY_ROOT}/scope/proj:${surface.id}`, by, allowCore: true, coreWrites: 'user-only', liveHashes: surface.liveHashes };
  }
  return { root: `${MEMORY_ROOT}/scope/rt:${surface.id}`, by, allowCore: true };
}

export const projectMemoryRoot = (projectId: string) => `${MEMORY_ROOT}/scope/proj:${projectId}`;

/** v5.4.0 — which tier a path belongs to, read off the path itself. */
export function tierOf(path: string): 'core' | 'scope' | 'run' {
  if (path.startsWith(`${MEMORY_ROOT}/run/`)) return 'run';
  if (path.startsWith(`${MEMORY_ROOT}/scope/`)) return 'scope';
  return 'core';
}

export interface MemoryScope {
  /** Root this caller may write inside. Defaults to Core. */
  root?: string;
  /** May it READ Core as well as its own root? Ignored when root is Core. */
  allowCore?: boolean;
  /** Display name of the writer, for provenance. */
  by?: string;
  /** v6.4 — additional roots this caller may READ (a Hub run's parent Project). */
  readRoots?: string[];
  /** v6.4 (G5) — 'user-only': models cannot write outside root or promote to Core. */
  coreWrites?: 'allowed' | 'user-only';
  /** v6.4 (H) — live hashes of the sources digests may describe, by source name. */
  liveHashes?: Record<string, string>;
}

export interface MemoryCommand {
  command?: string;
  path?: string;
  /** v5.4.0 — `search`. */
  query?: string;
  /** v5.4.0 — the writer's own one-line description, for the manifest. */
  summary?: string;
  /** v5.5.0.1 — `promote` only: save under this NAME instead of appending to
   *  your core file. A filename, not a sentence. */
  as_name?: string;
  /** v5.4.0 — `digest`: a hash of the file this digest describes. */
  source_hash?: string;
  /** v6.4 (H) — `digest`: the exact source name the digest describes. */
  source_name?: string;
  /** v6.4 (G) — observation | proposal | contested. Anything else becomes a proposal. */
  authority?: string;
  file_text?: string;
  old_str?: string;
  new_str?: string;
  insert_line?: number;
  insert_text?: string;
  old_path?: string;
  new_path?: string;
  view_range?: [number, number] | number[];
}

/** What ran, for the work log. The handler returns the model's string; this is
 *  the human's version of the same event. */
export interface MemoryOutcome {
  text: string;
  isError: boolean;
  /** True for create / str_replace / insert / delete / rename. */
  wrote: boolean;
  title: string;
}

// ── Paths ────────────────────────────────────────────────────────────────────

/**
 * ⚠️ PATH TRAVERSAL IS THE ONE REAL RISK IN THIS FILE.
 *
 * `/memories/../../secrets` is a string the model can write, and this store
 * shares an IndexedDB with the entire archive: `meta:`, `out:`, `thumb:`, every
 * saved prompt. A path that escapes the root does not read a file on disk — it
 * reads or DELETES the user's Gallery. So validation is not a courtesy to the
 * spec, it is the boundary, and it is done by REJECTING rather than by
 * normalising: a canonicalised path that happens to land back inside the root
 * is still a path that tried to leave it.
 */
export function validPath(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw) return null;
  let p = raw.trim();
  // Percent-encoded traversal, decoded once so `%2e%2e%2f` cannot hide.
  try { p = decodeURIComponent(p); } catch { /* not encoded; use as-is */ }
  if (p.includes('\\')) return null;
  if (p.includes('..')) return null;
  if (p.includes('\0')) return null;
  if (!p.startsWith(MEMORY_ROOT)) return null;
  if (p.length > MEMORY_ROOT.length && p[MEMORY_ROOT.length] !== '/') return null;
  // Collapse duplicate slashes and drop a trailing one (except at the root).
  p = p.replace(/\/{2,}/g, '/');
  if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
  return p;
}

const keyFor = (path: string) => `${PREFIX}${path}`;

/* ── v6.8.6.5 Gate 3 (M02/M03) — memory bodies are written strictly and edited atomically ──────────────────────────
   A body write that did not land REJECTS (idbPutStrict), and the command reports it was not saved (M03); provenance
   stamps stay best-effort and never stand in for the body. An edit reads and writes under a per-path lock (in this tab)
   and commits with compare-and-swap against the exact stored value it read (across tabs): two overlapping edits either
   both land in order or one is refused as a conflict, never silently lost (M02). */
export class MemoryWriteError extends Error {}
export class MemoryConflictError extends Error {}
/** Test seams (fixtures only): pause an edit after it read the body; fail body writes as a broken IndexedDB would. */
let afterReadForTests: ((path: string) => Promise<void>) | null = null;
let writeFaultForTests: ((path: string) => Error | null) | null = null;
export function setMemoryEditSeamsForTests(s: { afterRead?: ((path: string) => Promise<void>) | null; writeFault?: ((path: string) => Error | null) | null }): void {
  if ('afterRead' in s) afterReadForTests = s.afterRead ?? null;
  if ('writeFault' in s) writeFaultForTests = s.writeFault ?? null;
}
async function putBody(path: string, value: string): Promise<void> {
  const fault = writeFaultForTests?.(path);
  if (fault) throw new MemoryWriteError(`${path} was NOT saved: ${fault.message}`);
  try { await idbPutStrict(keyFor(path), value); }
  catch (e) { throw new MemoryWriteError(`${path} was NOT saved: ${e instanceof Error ? e.message : String(e)}`); }
}
/** Commit `next` only if the stored value is still exactly `expected` (undefined = absent). */
async function casBody(path: string, expected: string | undefined, next: string): Promise<void> {
  const key = keyFor(path);
  const fault = writeFaultForTests?.(path);
  if (fault) throw new MemoryWriteError(`${path} was NOT saved: ${fault.message}`);
  try {
    await idbAtomicUpdate([key], values => {
      const now = values[key];
      if ((typeof now === 'string' ? now : undefined) !== expected) throw new MemoryConflictError(`${path} changed while this edit was being made; nothing was written. Read it again and redo the edit.`);
      return { [key]: next };
    });
  } catch (e) {
    if (e instanceof MemoryConflictError) throw e;
    throw new MemoryWriteError(`${path} was NOT saved: ${e instanceof Error ? e.message : String(e ?? 'storage unavailable')}`);
  }
}
const pathLocks = new Map<string, Promise<unknown>>();
/** Serialize read-modify-write of one entry within this tab. */
function withPathLock<T>(path: string, fn: () => Promise<T>): Promise<T> {
  const prev = pathLocks.get(path) ?? Promise.resolve();
  const run = prev.catch(() => undefined).then(fn);
  const tail = run.catch(() => undefined);
  pathLocks.set(path, tail);
  void tail.then(() => { if (pathLocks.get(path) === tail) pathLocks.delete(path); });
  return run;
}
/** The raw stored value of an entry (header and all), for compare-and-swap. */
async function readRaw(path: string): Promise<string | undefined> {
  const v = await idbGet(keyFor(path));
  return typeof v === 'string' && v !== '' ? v : undefined;
}
/** M01: the previous body of an entry a compaction replaced, kept recoverable (one per entry, newest). */
const PRIOR_PREFIX = 'mem-prior:';
export async function priorBodyOf(path: string): Promise<{ body: string; at: number; by: string; cmd: string } | null> {
  const v = await idbGet(`${PRIOR_PREFIX}${path}`);
  if (typeof v !== 'string' || !v) return null;
  try { return JSON.parse(v); } catch { return null; }
}
/** M01: the digest an approval card binds to (the body exactly as shown, without the header). */
export const memoryBodyDigest = (body: string | null): Promise<string> => contentDigest(body ?? '');

function humanSize(chars: number): string {
  if (chars < 1024) return `${chars}`;
  if (chars < 1024 * 1024) return `${(chars / 1024).toFixed(1)}K`;
  return `${(chars / (1024 * 1024)).toFixed(1)}M`;
}

async function listPaths(): Promise<string[]> {
  const keys = await idbKeys(PREFIX);
  return keys.map(k => k.slice(PREFIX.length)).sort();
}

async function readFile(path: string): Promise<string | null> {
  const v = await idbGet(keyFor(path));
  return typeof v === 'string' && v !== '' ? v : null;
}

/**
 * ⚠️ v5.2.6.1 — THE HEADER IS A PREAMBLE, NOT PART OF THE DOCUMENT.
 *
 * v5.2.6 made edits operate on the headered text so a quote from `view` would
 * match. That fixed matching and broke something worse, which Ty's self-test
 * caught in one click: `insert_line: 1` addresses the FIRST LINE OF THE HEADER,
 * the text lands inside the header block, and `forStorage` then strips
 * everything up to the closing `-->` — carrying the insertion away with it. The
 * command reported success, provenance counted the write, and the content was
 * gone. A model reading a numbered view would do exactly the same thing.
 *
 * The header cannot be both metadata and addressable content. It is metadata:
 * `view` prints it above the file and numbers the RAW body, so line 1 is the
 * file's line 1, and edits address the file rather than the frame around it.
 * That also restores the older, simpler invariant — what is stored is what is
 * edited — with the header as a separate thing the model reads but cannot hit.
 */
async function headerFor(path: string): Promise<string> {
  const meta = await readProv(path);   // v5.3.2.2 — one file, one read
  return meta ? buildHeader(path, meta) : '';
}

/** Stored bytes, with any header a previous version may have written removed.
 *  This is the DOCUMENT: what edits address and what is written back. */
async function readBody(path: string): Promise<string | null> {
  const raw = await readFile(path);
  return raw === null ? null : stripHeader(raw);
}

/** What gets STORED: the header stripped back off, so it is written exactly
 *  once, by us, at read time. */
function forStorage(body: string): string {
  return stripHeader(body);
}

/** Every file in the store, for the rail's viewer. */
/** v6.1 — the archive tier. Entries moved here are kept with their history
 *  and shown in the Memory pane, but no manifest, search or view reaches them,
 *  so a retired digest costs nothing on any turn. "Delete" is what the user
 *  presses when they mean it; "archive" is what reconcile does. */
export const ARCHIVE_ROOT = `${MEMORY_ROOT}/archive`;
export function isArchived(path: string): boolean { return path.startsWith(`${ARCHIVE_ROOT}/`); }

export async function listMemory(includeArchive = false): Promise<Array<{
  path: string; chars: number; prov?: MemoryProvenance;
}>> {
  const paths = (await listPaths()).filter(p => includeArchive || !isArchived(p));
  const meta = await readMeta();
  const out: Array<{ path: string; chars: number; prov?: MemoryProvenance }> = [];
  for (const p of paths) {
    const body = await readFile(p);
    out.push({ path: p, chars: body ? body.length : 0, prov: meta[p] });
  }
  return out;
}

/**
 * v5.2.6 — THE MEMORY SELF-TEST.
 *
 * Three builds have argued about whether memory works, using a model's
 * behaviour as the instrument. A model is the worst available instrument: it
 * decides whether to call the tool at all, it paraphrases what came back, and
 * every attempt costs money. This exercises the store directly — every command
 * in order, against a scratch path it removes afterwards — so "does memory
 * work" is answered in one click, for nothing, with a verdict per command.
 *
 * If this passes and a model still cannot write, the fault is in the OFFER path
 * (was the tool in the request? the tools row says) or the APPROVAL path (did
 * the card appear?). Three different failures, three different instruments, no
 * guessing.
 */
export interface MemorySelfTestStep {
  step: string;
  ok: boolean;
  detail: string;
}

export async function memorySelfTest(): Promise<MemorySelfTestStep[]> {
  const path = `${MEMORY_ROOT}/__selftest.md`;
  const out: MemorySelfTestStep[] = [];

  /** `expectOk: false` is a real case, not a curiosity: refusing a write
   *  outside the root is behaviour worth testing, and a test that only ever
   *  expects success cannot catch a guard that has stopped guarding. */
  const run = async (step: string, fn: () => Promise<MemoryOutcome>, expectOk = true) => {
    try {
      const r = await fn();
      out.push({ step, ok: expectOk ? !r.isError : r.isError, detail: r.text.slice(0, 160) });
      return r;
    } catch (e) {
      out.push({ step, ok: false, detail: e instanceof Error ? e.message : String(e) });
      return null;
    }
  };

  await run('create', () => runMemoryCommand({
    command: 'create', path, file_text: '# Self test\n\nline one\nline two\n',
  }, { by: 'Self test' }));

  const viewed = await run('view', () => runMemoryCommand({ command: 'view', path }));
  if (viewed && !viewed.isError) {
    const sawHeader = viewed.text.includes('locai:provenance');
    out.push({
      step: 'provenance header visible to the model',
      ok: sawHeader,
      detail: sawHeader ? 'header present in the text a model reads' : 'HEADER MISSING',
    });
  }

  // The v5.2.6 regression, pinned: an edit quoting text the view showed must
  // match, even though the stored bytes differ by a header.
  await run('str_replace on text the view showed', () => runMemoryCommand({
    command: 'str_replace', path, old_str: 'line one', new_str: 'line one edited',
  }, { by: 'Self test' }));

  await run('insert', () => runMemoryCommand({
    command: 'insert', path, insert_line: 1, insert_text: 'inserted',
  }, { by: 'Self test' }));

  /* ⚠️ The exact sequence that failed in v5.2.6, pinned so it cannot come back:
     create, then edit, then insert AT LINE 1 — the line a model reaches for
     when adding to the top of a file, and the one that used to land inside the
     provenance header and be stripped away on write. Both edits are asserted
     INDIVIDUALLY, because "one of two survived" is what actually happened and a
     combined check reports it as a flat failure with no clue which. */
  const after = await readMemory(path);
  out.push({
    step: 'str_replace persisted',
    ok: after.includes('line one edited'),
    detail: after.includes('line one edited') ? 'edit is in the stored file' : 'EDIT LOST ON WRITE',
  });
  out.push({
    step: 'insert at line 1 persisted',
    ok: after.includes('inserted'),
    detail: after.includes('inserted')
      ? 'inserted text is in the stored file'
      : 'INSERT LOST — it landed in the provenance header and was stripped (the v5.2.6 bug)',
  });
  out.push({
    step: 'header is not stored in the file',
    ok: !after.includes('locai:provenance'),
    detail: !after.includes('locai:provenance')
      ? 'the document holds only the document'
      : 'HEADER LEAKED INTO STORAGE — it would then be edited, duplicated and drift',
  });

  const prov = (await memoryProvenance())[path];
  out.push({
    step: 'provenance recorded',
    ok: !!prov && prov.writes >= 3,
    detail: prov ? `${prov.writes} writes, last by ${prov.by}` : 'NO PROVENANCE RECORDED',
  });

  /* v5.2.7 — two writers, two names. Ty's Claude → Grok → Claude run reported
     "last by Claude" throughout and looked like Grok's write had been lost; it
     had not, it had been overwritten in a single-slot record. This asserts the
     history keeps both. */
  await run('a second writer is recorded', () => runMemoryCommand({
    command: 'insert', path, insert_line: 0, insert_text: 'from another model',
  }, { by: 'Second model' }));
  const both = (await memoryProvenance())[path];
  const names = new Set((both?.history ?? []).map(w => w.by));
  out.push({
    step: 'both writers appear in the history',
    ok: names.has('Self test') && names.has('Second model'),
    detail: names.size ? `contributors: ${[...names].join(', ')}` : 'NO HISTORY RECORDED',
  });

  const renamed = `${MEMORY_ROOT}/__selftest_renamed.md`;
  await run('rename', () => runMemoryCommand({
    command: 'rename', old_path: path, new_path: renamed,
  }, { by: 'Self test' }));
  const afterRename = (await memoryProvenance())[renamed];
  out.push({
    step: 'rename carries the history',
    ok: !!afterRename && (afterRename.history?.length ?? 0) >= 4,
    detail: afterRename
      ? `${afterRename.writes} writes survived the rename`
      : 'HISTORY ORPHANED BY RENAME — the sidecar is keyed by path',
  });
  await run('rename back', () => runMemoryCommand({
    command: 'rename', old_path: renamed, new_path: path,
  }, { by: 'Self test' }));

  await run('write outside /memories is refused', () => runMemoryCommand({
    command: 'create', path: '/etc/passwd', file_text: 'nope',
  }), false);

  await run('delete', () => runMemoryCommand({ command: 'delete', path }, { by: 'Self test' }));

  const gone = await readMemory(path);
  out.push({
    step: 'cleanup',
    ok: gone === '',
    detail: gone === '' ? 'scratch file removed' : 'SCRATCH FILE REMAINS',
  });

  return out;
}

/** v5.2.4.1 — the Account manager writes here. Same size ceiling the tool has,
 *  because a paste-gone-wrong should not be able to fill the origin either. */
export async function writeMemoryManually(path: string, body: string, by = 'You'): Promise<string | null> {
  const p = validPath(path);
  if (!p) return 'That path must be inside /memories.';
  if (body.length > MAX_FILE_CHARS) return `That is longer than the ${MAX_FILE_CHARS.toLocaleString()} character limit.`;
  // Editing in Account goes through the same stripper: the header shown in the
  // textarea is generated, so saving it back must not store a copy of it.
  try { await putBody(p, forStorage(body)); } catch (e) { return e instanceof Error ? e.message : String(e); }   // v6.8.6.5 M03
  await stampWrite(p, by);
  return null;
}

/** v5.2.7 — the Account manager's rename. Returns a problem string or null,
 *  matching `writeMemoryManually`; attributed to "You" because a rename from
 *  the UI is the user's edit and the history should say so. */
export async function renameMemoryFile(from: string, to: string): Promise<string | null> {
  const r = await runMemoryCommand(
    { command: 'rename', old_path: from, new_path: to },
    { by: 'You' },
  );
  return r.isError ? r.text : null;
}

export async function deleteMemoryFile(path: string): Promise<void> {
  const p = validPath(path);
  /* v6.6.6.9 D8 — the body AND its provenance sidecar; never leave an orphan. */
  if (p && p !== MEMORY_ROOT) await idbDelete([keyFor(p), provKey(p)]);
}

/** v6.6.6.9 D8 — remove sidecars whose body no longer exists (safely identifiable orphans). */
export async function cleanupOrphanProvenance(): Promise<string[]> {
  const bodies = new Set(await listPaths());
  const orphans = (await idbKeys(PROV_PREFIX)).map(k => k.slice(PROV_PREFIX.length)).filter(path => !bodies.has(path));
  if (orphans.length) await idbDelete(orphans.map(provKey));
  return orphans;
}

export async function readMemory(path: string): Promise<string> {
  const body = await readBody(path);
  return body === null ? '' : body;
}

/** The Account viewer's version: provenance preamble plus the document, which
 *  is what a reader wants and what an editor must not be able to save back. */
export async function readMemoryWithProvenance(path: string): Promise<string> {
  const body = await readBody(path);
  if (body === null) return '';
  return (await headerFor(path)) + body;
}

/** The rail's Clear. The user owns this store outright. */
/**
 * ⚠️ v5.4.1 — CLEARING A FILE IS A WRITE, NOT A DELETION OF ITS BODY.
 *
 * The Account pane called `writeMemoryManually(path, '')`. That stored an empty
 * string — and `readFile` treats `''` as absent, so the file still existed, read
 * as nothing, and the open editor went on showing the body it already had in
 * state. Nothing visibly happened, which is exactly what Ty reported.
 *
 * A placeholder line keeps the file real. The stamp records `cleared`, so the
 * history shows who emptied it and when: a memory that can be blanked without a
 * trace is worse than one that cannot be blanked at all.
 */
export async function clearMemoryFile(path: string, by = 'You'): Promise<string | null> {
  const p = validPath(path);
  if (!p) return 'That path must be inside /memories.';
  try { await putBody(p, forStorage('_(entries cleared)_\n')); } catch (e) { return e instanceof Error ? e.message : String(e); }   // v6.8.6.5 M03
  await stampWrite(p, by, 'cleared');
  return null;
}

export async function clearMemory(): Promise<number> {
  const keys = await idbKeys(PREFIX);
  if (keys.length) await idbDelete(keys);
  return keys.length;
}

// ── Command handlers ─────────────────────────────────────────────────────────

const numbered = (body: string, from = 1, to = Infinity): string => body
  .split('\n')
  .map((line, i) => ({ n: i + 1, line }))
  .filter(r => r.n >= from && r.n <= to)
  .map(r => `${String(r.n).padStart(6, ' ')}\t${r.line}`)
  .join('\n');

async function viewDir(path: string, canRead: (p: string) => boolean = () => true): Promise<string> {
  const all = (await listPaths()).filter(canRead);
  const inside = all.filter(p => p === path || p.startsWith(`${path}/`));
  const rootDepth = path.split('/').length;
  // "up to 2 levels deep", per the documented listing.
  const shown = inside.filter(p => p.split('/').length <= rootDepth + 2);
  const lines: string[] = [
    `Here're the files and directories up to 2 levels deep in ${path}, `
    + 'excluding hidden items and node_modules:',
  ];
  let total = 0;
  const sizes: Array<[string, number]> = [];
  for (const p of shown) {
    const body = await readFile(p);
    const n = body ? body.length : 0;
    total += n;
    sizes.push([p, n]);
  }
  lines.push(`${humanSize(total)}\t${path}`);
  for (const [p, n] of sizes) lines.push(`${humanSize(n)}\t${p}`);
  return lines.join('\n');
}

/**
 * Run one memory command. Returns the string Claude receives, plus what it did
 * — the caller logs the second and sends the first.
 */
/**
 * ⚠️ v5.4.0 — THE MANIFEST. THIS IS THE WHOLE SPEND DESIGN.
 *
 * Memory used to ride every turn in full: open the store and you paid for all of
 * it, every time. Tiering would have made that strictly worse, because there is
 * more of it. So it inverts — the turn carries this INDEX and nothing else, and
 * bodies come through `view` only when the model decides it needs one.
 *
 * One line per entry: name, tier, who wrote it, when, size, and the writer's own
 * one-line summary. Forty entries costs a few hundred tokens instead of the
 * whole store, and the model can tell from the index alone whether a body is
 * worth reading.
 *
 * STALE is the other half. A digest records a hash of the file it describes; when
 * that file changes the digest is marked stale here, so the model re-reads the
 * one file that moved rather than all twelve. That is what makes long project
 * work affordable rather than merely possible.
 *
 * The writer's NAME is on every line on purpose: in a roundtable five seats share
 * one scope and can read each other's notes, which is the point — and also how a
 * wrong conclusion spreads. Whose note it is should never need looking up.
 */
/* v6.8.6.5 Gate 3 (M05): the freshness/authority line `view` and `search` carry, from the same resolver and the same
   live source hashes the manifest last saw, so a response is self-contained about staleness. */
let lastLiveHashes: Record<string, string> = {};
async function freshnessNote(path: string): Promise<string> {
  const p = await readProv(path);
  if (!p) return '';
  const name = path.split('/').pop() ?? path;
  const v = entryFreshness(p, { projectFileHash: n => lastLiveHashes[n] ?? (n === name && p.sourceName ? lastLiveHashes[p.sourceName] : undefined), repositorySnapshot: currentRepositorySnapshot() });
  const hasRefs = !!(p.sourceRefs?.length || (p.sourceName && p.sourceHash));
  const auth = p.authority ? `authority ${p.authority}` : '';
  const fresh = !hasRefs ? '' : v.freshness === 'stale' ? `STALE: ${v.reason}; re-read that source` : v.freshness === 'partial' ? `PARTLY CHECKED: ${v.reason}` : v.freshness === 'unknown' ? 'freshness unknown (its source could not be checked)' : 'current (its sources are unchanged)';
  return [auth, fresh].filter(Boolean).join(' · ');
}

export async function memoryManifest(
  scope: MemoryScope = {},
  liveHashes: Record<string, string> = {},
): Promise<string> {
  const root = scope.root ?? MEMORY_ROOT;
  const wantCore = scope.allowCore !== false;
  if (Object.keys(liveHashes).length) lastLiveHashes = { ...liveHashes };   // v6.8.6.5 M05: view/search use the same world
  const all = await listMemory();
  const lines: string[] = [];
  let shown = 0;

  for (const f of all) {
    const tier = tierOf(f.path);
    const mine = f.path === root || f.path.startsWith(`${root}/`);
    // Core is visible from a scope; another scope's notes never are.
    if (!mine && !(wantCore && tier === 'core')) continue;
    const p = f.prov;
    const name = f.path.replace(`${root}/`, '').replace(`${MEMORY_ROOT}/`, '');
    const who = p?.by ?? 'unknown';
    const when = p?.at ? new Date(p.at).toISOString().slice(0, 16).replace('T', ' ') : '—';
    const src = p?.sourceHash;
    /* v6.4 (H) — compare against the SOURCE the digest names. The old lookup used
       this entry's own name, so a digest could never be marked stale. */
    const live = p?.sourceName ? liveHashes[p.sourceName] : liveHashes[name];
    /* v6.6.6.9 D3 — ONE freshness resolver for every surface: legacy project-file
       digests AND repository-derived findings (snapshot / path hash). */
    const v = entryFreshness(p, { projectFileHash: n => liveHashes[n] ?? (n === name ? live : undefined), repositorySnapshot: currentRepositorySnapshot() });
    const stale = v.freshness === 'stale'
      ? (v.staleRefs[0]?.kind === 'repository' ? ` · STALE (${v.reason} — current LocAI source wins for code truth)` : ` · STALE (source${p?.sourceName ? ` ${p.sourceName}` : ''} changed — re-read that source only)`)
      : v.freshness === 'partial' ? ` · PARTLY CHECKED (${v.reason})` : '';
    void src;
    const auth = p?.authority ? ` · ${p.authority}` : '';
    const ask = p?.promotionRequested ? ' · Core promotion requested' : '';
    lines.push(
      `- ${name} [${tier}${auth}] ${f.chars}c · ${who} ${when}${stale}${ask}`
      + (p?.summary ? `\n    ${p.summary}` : ''),
    );
    shown += 1;
  }

  if (!shown) {
    return 'MEMORY MANIFEST — empty. Nothing has been written here yet. '
      + 'Use memory write to record something worth keeping.';
  }
  /* ⚠️ v5.4.1.2 — THE TWO FACTS A MODEL CANNOT GUESS.
     Grok and Gemini created NEW core files instead of appending to their own,
     because nothing told them their own file is called Core_Memories_<Name>.md.
     Kimi tried to write to Core because nothing told it where it may write.
     Both are known here and neither was printed. */
  const own = scope.by ? `${MEMORY_ROOT}/Core_Memories_${scope.by}.md` : '';
  const writeRoot = root === MEMORY_ROOT
    ? 'You write anywhere under /memories.'
    : `You write inside ${root} — a path outside it is saved there under the same name.`;
  return [
    'MEMORY MANIFEST — an index, not the contents.',
    'Read a body with memory view <name>. Search across all of them with memory search <query>.',
    'Entries marked STALE describe a file that has changed since; re-read that file, not the others.',
    scope.coreWrites === 'user-only'
      ? 'Authority: observation, proposal and contested entries are model-written and advisory; decision and accepted entries are user-approved Project truth. Only the user sets those, and only the user promotes Project knowledge to Core.'
      : '',
    own ? `Your own core file is ${own} — APPEND to it with insert rather than creating a new one.` : '',
    writeRoot,
    '',
    ...lines,
  ].filter(Boolean).join('\n');
}

/** v5.5.1 — the current stored body of an entry (no header), for the compact card. */
export async function peekMemoryBody(path: string): Promise<string | null> {
  const p = validPath(path);
  return p ? readBody(p) : null;
}

/** v6.0 — the user promotes a scoped entry by hand. Appends the body to the
 *  writer's core file (same block shape as the model's `promote`), READS IT
 *  BACK to verify the text landed, and only then deletes the source. Returns
 *  what happened in plain words. Never throws. */
/** v6.1 — what reconcile WOULD do, so the pane can show it before anything moves. */
export interface ReconcilePlan {
  rehome: Array<{ from: string; to: string; reason: string }>;
  dedupe: Array<{ keep: string; archive: string; chars: number }>;
  strays: Array<{ path: string; suggest: string }>;
  /** v6.1.1 — digests written while read_file still truncated at 40k. */
  staleDigests: Array<{ path: string; at: number; by: string; chars: number }>;
}

/* v6.1.1 — WHEN READING A WHOLE FILE STARTED WORKING.
   Until this build, read_file returned the first 40,000 characters of a file
   and every agent that digested a longer document digested its first 40%.
   Those digests are still in memory, still look authoritative, and are read on
   later turns INSTEAD of the source. Reconcile flags the ones written before
   this timestamp so the user can retire them deliberately. Nothing is judged
   by content: only "this was written when reads were short". */
export const READ_FIX_AT = Date.parse('2026-09-08T00:00:00Z');
const DIGEST_NAME = /(digest|summary|findings|notes|handoff|analysis|review)/i;
/** `homes` maps a legacy project id (from ChatProject.mergedFrom, "provider:id")
 *  to the surviving project id. Orphaned scope tiers are re-homed; identical
 *  bodies are deduped (the earliest-written stays, the rest archive); root-level
 *  files that are neither Core nor Shared are named as strays. Nothing is
 *  changed here. */
export async function planReconcile(homes: Record<string, string>): Promise<ReconcilePlan> {
  const all = await listMemory(false);
  const meta = await readMeta();
  const plan: ReconcilePlan = { rehome: [], dedupe: [], strays: [], staleDigests: [] };
  const existingPaths = new Set(all.map(f => f.path));
  for (const f of all) {
    const m = f.path.match(/^\/memories\/scope\/proj:([^/]+)\/(.+)$/);
    if (m && homes[m[1]] && homes[m[1]] !== m[1]) {
      let to = `${MEMORY_ROOT}/scope/proj:${homes[m[1]]}/${m[2]}`;
      if (existingPaths.has(to)) to = to.replace(/\.md$/, '') + `_from_${m[1].slice(0, 6)}.md`;
      plan.rehome.push({ from: f.path, to, reason: 'its project was merged into another in the v6.0 migration' });
    }
    if (/^\/memories\/[^/]+$/.test(f.path) && !/^\/memories\/(Core_Memories_|Shared_Memories)/.test(f.path)) {
      plan.strays.push({ path: f.path, suggest: `${ARCHIVE_ROOT}/root/${f.path.split('/').pop()}` });
    }
  }
  // Digests written before read_file could page through a whole file.
  for (const f of all) {
    const prov = meta[f.path];
    const at = prov?.at ?? prov?.createdAt ?? 0;
    if (!at || at >= READ_FIX_AT) continue;
    if (!DIGEST_NAME.test(f.path.split('/').pop() ?? '')) continue;
    if (f.chars < 400) continue;
    plan.staleDigests.push({ path: f.path, at, by: prov?.by ?? 'a model', chars: f.chars });
  }
  plan.staleDigests.sort((a, b) => b.chars - a.chars);

  // Dedupe by body text (the header/provenance is generated, so bodies compare clean).
  const byBody = new Map<string, Array<{ path: string; at: number }>>();
  for (const f of all) {
    const body = (await readFile(f.path)) ?? '';
    if (body.trim().length < 200) continue;
    const key = body.trim();
    const at = meta[f.path]?.createdAt ?? 0;
    byBody.set(key, [...(byBody.get(key) ?? []), { path: f.path, at }]);
  }
  for (const [body, files] of byBody) {
    if (files.length < 2) continue;
    files.sort((a, b) => a.at - b.at);
    const keep = files[0].path;
    for (const dup of files.slice(1)) plan.dedupe.push({ keep, archive: dup.path, chars: body.length });
  }
  return plan;
}
/** Applies a plan. Rehomes move; dedupes and strays ARCHIVE (never delete).
 *  Returns one line per action; never throws. */
export async function applyReconcile(plan: ReconcilePlan, archiveStale: string[] = []): Promise<string[]> {
  const out: string[] = [];
  const move = async (from: string, to: string, why: string) => {
    const body = await readFile(from);
    if (body === null) { out.push(`skip ${from}: gone`); return; }
    await putBody(to, forStorage(body));
    const prov = await readProv(from);
    if (prov) await idbPut(provKey(to), JSON.stringify({ ...prov, movedFrom: from }));
    await idbDelete([keyFor(from), provKey(from)]);
    out.push(`${why}: ${from} → ${to}`);
  };
  for (const r of plan.rehome) await move(r.from, r.to, 'rehomed');
  for (const d of plan.dedupe) await move(d.archive, `${ARCHIVE_ROOT}/dupes/${d.archive.replace(/^\/memories\//, '').replace(/\//g, '__')}`, `archived duplicate of ${d.keep}`);
  for (const s of plan.strays) await move(s.path, s.suggest, 'archived stray');
  /* Stale digests move only if the user ticked them: some are still accurate,
     and a digest that cost real money is not something to bin on a heuristic. */
  for (const path of archiveStale) {
    if (!plan.staleDigests.some(d => d.path === path)) continue;
    await move(path, `${ARCHIVE_ROOT}/pre-read-fix/${path.replace(/^\/memories\//, '').replace(/\//g, '__')}`, 'archived (written before whole-file reads)');
  }
  return out;
}
/** v6.1 — at the end of a Hub job: fold the run tier into ONE project-tier file
 *  and archive the run files. Logic only — no model turn. */
export async function compactRunTier(jobId: string, projectId: string, jobName: string): Promise<string | null> {
  const runRoot = `${MEMORY_ROOT}/run/${jobId}`;
  const files = (await listMemory(false)).filter(f => f.path.startsWith(`${runRoot}/`));
  if (!files.length) return null;
  const parts: string[] = [];
  for (const f of files) {
    const body = await readFile(f.path);
    if (body) parts.push(`## ${f.path.slice(runRoot.length + 1)}\n${body.trim()}`);
  }
  const stamp = new Date().toISOString().slice(0, 10);
  const leaf = `Hub_${jobName.replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 40)}_${stamp}.md`;
  const to = `${MEMORY_ROOT}/scope/proj:${projectId}/${leaf}`;
  const body = `# Hub run — ${jobName} (${stamp})\n\n${parts.join('\n\n')}`;
  await writeMemoryManually(to, body, 'Hub');
  /* v6.6.6.9 D7 — VERIFY the destination before touching any source. A failed
     or partial write leaves every run-scratch entry exactly where it was. */
  const landed = await readFile(to);
  if (!landed || !landed.includes(parts[0]?.slice(0, 120) ?? '') || !landed.includes(parts[parts.length - 1]?.slice(-120) ?? '')) return null;
  const srcProv = await Promise.all(files.map(f => readProv(f.path)));
  const refs = srcProv.flatMap(p => p?.sourceRefs ?? []);
  await setEntryMeta(to, { derivedFrom: files.map(f => f.path), ...(refs.length ? { sourceRefs: refs } : {}), origin: { surface: 'hub', jobId } });
  for (const f of files) {
    const body = await readFile(f.path);
    if (body === null) continue;
    const dest = `${ARCHIVE_ROOT}/run/${jobId}/${f.path.slice(runRoot.length + 1)}`;
    await putBody(dest, forStorage(body));
    const prov = await readProv(f.path);
    if (prov) await idbPut(provKey(dest), JSON.stringify({ ...prov, movedFrom: f.path }));
    await idbDelete([keyFor(f.path), provKey(f.path)]);
  }
  return to;
}

export async function promoteEntryManually(path: string): Promise<{ ok: boolean; text: string; to?: string }> {
  const from = validPath(path);
  if (!from) return { ok: false, text: 'Not a memory path.' };
  const body = await readFile(from);
  if (body === null) return { ok: false, text: `${from} does not exist.` };
  const meta = await readProv(from);
  const by = (meta?.createdBy || meta?.by || 'Shared').replace(/[^A-Za-z0-9_-]+/g, '_');
  const to = `${MEMORY_ROOT}/Core_Memories_${by}.md`;
  const leaf = from.split('/').pop() as string;
  const stamp = new Date().toISOString().slice(0, 10);
  const existing = (await readFile(to)) ?? `# Core Memories — ${by}\n`;
  const block = `\n\n## From ${from.includes('/scope/') ? 'project scope' : 'memory'} · ${leaf} · ${stamp} · promoted by you\n${body.trim()}\n`;
  try { await putBody(to, forStorage(existing.trimEnd() + block)); }
  catch (e) { return { ok: false, text: `${e instanceof Error ? e.message : String(e)} The original was NOT deleted.`, to }; }
  await stampWrite(to, 'You', 'promote');
  await setEntryMeta(to, { promotedFrom: from, tier: 'core', ...(await lineageOf(from, to)) });
  // Verify before removing the source: the core file must now contain the body.
  const check = await readFile(to);
  const landed = !!check && check.includes(body.trim().slice(0, 200)) && check.includes(body.trim().slice(-200));
  if (!landed) return { ok: false, text: `Wrote to ${to} but could not verify the text there. The original was NOT deleted.`, to };
  await deleteMemoryFile(from);
  return { ok: true, text: `Promoted ${leaf} into ${to} and removed the original (verified before removal).`, to };
}

/** v6.4 (G2) — authority for a model write. Returns a note for the model's result. */
async function applyModelAuthority(path: string, requested: unknown, scope: MemoryScope): Promise<string> {
  const prior = await readProv(path);
  const want = typeof requested === 'string' ? requested.trim() : '';
  let authority: MemoryAuthority | undefined;
  let note = '';
  if (want) {
    if (MODEL_AUTHORITIES.has(want)) authority = want as MemoryAuthority;
    else {
      authority = 'proposal';
      note += `\nOnly the user can mark an entry "${want}". It was saved as a proposal; the user can accept it from the Project's knowledge list.`;
    }
  }
  if (prior?.authorityBy === 'user' && prior.authority && USER_AUTHORITIES.has(prior.authority)) {
    authority = 'proposal';
    note += '\nThis entry had been approved by the user; your edit returns it to a proposal until they accept it again.';
  }
  if (!authority && scope.coreWrites === 'user-only' && !prior?.authority) authority = 'observation';
  if (authority) await setEntryMeta(path, { authority, authorityBy: 'model', authorityAt: Date.now() });
  return note;
}

/** v6.4 (G2/G4) — the USER sets authority. The one path to decision/accepted/superseded. */
export async function setMemoryAuthority(
  path: string, authority: MemoryAuthority, opts: { supersededBy?: string; clearPromotionRequest?: boolean } = {},
): Promise<boolean> {
  const p = validPath(path);
  if (!p || (await readFile(p)) === null) return false;
  await setEntryMeta(p, {
    authority, authorityBy: 'user', authorityAt: Date.now(),
    ...(opts.supersededBy ? { supersededBy: opts.supersededBy } : {}),
    ...(opts.clearPromotionRequest ? { promotionRequested: undefined } : {}),
  });
  return true;
}

/** v6.4 (I) — a Project's knowledge entries, for Project Home. */
export async function listProjectKnowledge(projectId: string): Promise<Array<{ path: string; chars: number; prov?: MemoryProvenance }>> {
  const root = projectMemoryRoot(projectId);
  return (await listMemory()).filter(f => f.path.startsWith(`${root}/`));
}

export async function runMemoryCommand(
  input: MemoryCommand,
  scope: MemoryScope = {},
  /** v6.8.6.5 Gate 3 (M01): set only by the approval card's route; never read from the model's arguments. */
  opts: { approvedDigest?: string } = {},
): Promise<MemoryOutcome> {
  const ctx: MemoryCtx = { note: '', ...(opts.approvedDigest ? { approvedDigest: opts.approvedDigest } : {}) };
  let out: MemoryOutcome;
  try { out = await runMemoryCommandCore(input, scope, ctx); }
  catch (e) {
    /* v6.8.6.5 Gate 3 (M02/M03): a body that did not land, or a conflicting edit, is an unsuccessful outcome. */
    if (e instanceof MemoryWriteError || e instanceof MemoryConflictError) return { text: `${e.message} Nothing was changed.`, isError: true, wrote: false, title: `memory ${String(input.command ?? '')} not saved` };
    throw e;
  }
  /* v6.6.6.9 D5/D6 — an EXPLICIT write during a turn that used LocAI source
     evidence carries that evidence's refs + origin. Retrieval alone never writes.
     v6.8.6.5 Gate 3 (M07): attached to the entry actually written (a redirected create lands in the scope). */
  if (!out.isError && out.wrote && input.command !== 'delete') {
    const written = input.command === 'rename' ? validPath((input as { new_path?: unknown }).new_path) : (ctx.writtenPath ?? validPath(input.path));
    if (written) { try { await attachTurnProvenance(scope.root ?? MEMORY_ROOT, written); } catch { /* provenance is best-effort; the write stands */ } }
  }
  return ctx.note && !out.isError ? { ...out, text: `${out.text}${ctx.note}` } : out;
}

interface MemoryCtx { note: string; approvedDigest?: string; writtenPath?: string }

async function runMemoryCommandCore(
  input: MemoryCommand,
  scope: MemoryScope,
  ctx: MemoryCtx,
): Promise<MemoryOutcome> {
  const cmd = String(input.command ?? '');
  const root = scope.root ?? MEMORY_ROOT;
  const by = scope.by ?? 'a model';
  /** Writes stay inside the caller's root; reads may reach Core when allowed. */
  const writable = (p: string) => p === root || p.startsWith(`${root}/`);
  /* ⚠️ v6.4 — THE READ BOUNDARY. `allowCore === true` used to make EVERY path
     readable, so a Project could view or search another Project's scope and a
     Hub run could read unrelated runs. Readable is now: this root; declared
     readRoots (a run's parent Project); Core when allowed. Chat is unchanged. */
  const within = (p: string, r: string) => p === r || p.startsWith(`${r}/`);
  const readable = (p: string) => !isArchived(p) && (writable(p)
    || (scope.allowCore !== false && root === MEMORY_ROOT)
    || (scope.readRoots ?? []).some(r => within(p, r))
    || (scope.allowCore === true && tierOf(p) === 'core'));
  const err = (text: string, title = `memory ${cmd}`): MemoryOutcome =>
    ({ text, isError: true, wrote: false, title });

  // rename carries its paths under different keys.
  if (cmd === 'rename') {
    const from = validPath(input.old_path);
    const to = validPath(input.new_path);
    if (!from || !to) return err('Error: paths must be inside /memories and may not contain "..".');
    if (from === MEMORY_ROOT) return err(`Error: The path ${MEMORY_ROOT} cannot be renamed`);
    if (scope.coreWrites === 'user-only' && (!writable(from) || !writable(to))) {
      return err(`From a Project, models rename only inside ${root}. Core and other scopes are read-only here.`);
    }
    const body = await readFile(from);
    if (body === null) return err(`Error: The path ${from} does not exist`);
    if (await readFile(to)) return err(`Error: The destination ${to} already exists`);
    await putBody(to, body);
    await idbDelete(keyFor(from));
    // ⚠️ The history moves with the file. Without this, renaming orphaned every
    // record of who had written to it — the sidecar is keyed by path.
    await moveProvenance(from, to, scope.by ?? 'a model');
    return {
      text: `Successfully renamed ${from} to ${to}`,
      isError: false, wrote: true, title: `Renamed ${from} → ${to}`,
    };
  }

  /* ⚠️ v5.4.1.1 — MANIFEST AND SEARCH TAKE NO PATH, AND THIS REFUSED THEM.
     The guard ran ahead of the switch, so the two commands the whole tiering
     design tells a model to lead with were the two it could not call. Grok
     found the workaround on a retry — passing `path: /memories` — and Kimi did
     not, so its manifest errored and the turn died having been billed.
     The guard belongs to the commands that address a file, not to the tool. */
  const PATHLESS = new Set(['manifest', 'search']);
  /* ⚠️ v5.4.1.2 — A WRITE AIMED OUTSIDE THE SCOPE IS REDIRECTED, NOT REFUSED.
     Kimi asked to create `/memories/Digest_Research.md`, was told "this
     conversation may only write inside /memories/scope/proj:c9cbd888-d864-…",
     and stopped. No model can guess a UUID root, and an error it cannot act on
     is a dead turn — it had already been paid for.
     The intent was never in doubt: it wanted to save a digest. So the leaf name
     is kept and the write lands in the scope root, and the RESULT says where it
     went. Reads are untouched: Core stays readable, which is what makes the
     cascade work. */
  const rawPath = PATHLESS.has(cmd) ? '' : (validPath(input.path) ?? '');
  const WRITES = new Set(['create', 'str_replace', 'insert', 'digest']);
  let redirected = '';
  /* ⚠️ v5.5.0.1 — REDIRECT ONLY WHAT DOES NOT ALREADY EXIST.
     v5.4.1.2 rewrote EVERY write outside the scope root, which stopped models
     scattering new files across /memories — and also caught `insert` into
     /memories/Core_Memories_Grok.md, rewriting it to a scope path that does not
     exist, so the append failed. Grok diagnosed it exactly: "every write to that
     path is rewritten under the project scope and then fails."
     An existing file is a deliberate destination; a novel root path is the
     sprawl we were preventing. So the redirect asks whether the target is real
     before taking it over. */
  const existingTarget = rawPath && WRITES.has(cmd) && root !== MEMORY_ROOT
    ? (await readFile(rawPath)) !== null
    : false;
  const path = (() => {
    if (!rawPath || root === MEMORY_ROOT || !WRITES.has(cmd)) return rawPath;
    if (rawPath === root || rawPath.startsWith(`${root}/`)) return rawPath;
    if (existingTarget) return rawPath;   // a real file the model meant to reach
    const leaf = rawPath.split('/').pop() || 'note.md';
    redirected = `${root}/${leaf}`;
    return redirected;
  })();
  if (path && WRITES.has(cmd)) ctx.writtenPath = path;
  if (!PATHLESS.has(cmd) && !path) {
    return err('Error: the path must be inside /memories and may not contain "..".');
  }
  /* v6.4 (G5, Project chats only) — writes and deletes stay inside the Project.
     An existing Core file is no longer a write target from here; the model saves
     to project memory and the user promotes. */
  if (scope.coreWrites === 'user-only' && (WRITES.has(cmd) || cmd === 'delete') && path && !writable(path)) {
    return err(`From a Project, models write only inside ${root}. Core and other scopes are read-only here — `
      + 'save it in project memory and ask the user to promote it to Core.');
  }

  switch (cmd) {
    /* ⚠️ v5.4.0 — the four commands that make tiering usable. Added to the
       EXISTING tool rather than a second one, so `toolBridge`'s single path,
       rule 8b's card-free sandbox and the provenance stamp keep applying with
       no new plumbing. */
    case 'manifest': {
      const text = await memoryManifest(scope, scope.liveHashes ?? {});
      return { text, isError: false, wrote: false, title: 'memory manifest' };
    }
    case 'search': {
      const q = String(input.query ?? input.old_str ?? '').trim().toLowerCase();
      if (!q) return err('search needs a query.');
      const all = await listMemory();
      const hits: string[] = [];
      for (const f of all) {
        if (!readable(f.path)) continue;
        const body = await readFile(f.path);
        if (!body) continue;
        const before = hits.length;
        body.split('\n').forEach((ln, i) => {
          if (ln.toLowerCase().includes(q)) hits.push(`${f.path}:${i + 1}: ${ln.trim().slice(0, 200)}`);
        });
        if (hits.length > before) { const fresh = await freshnessNote(f.path); if (fresh) hits.splice(before, 0, `${f.path} [${fresh}]`); }
        if (hits.length > 60) break;
      }
      return {
        text: hits.length
          ? `${hits.length} match${hits.length === 1 ? '' : 'es'}:\n${hits.slice(0, 60).join('\n')}`
          : `No entry contains "${q}".`,
        isError: false,
        wrote: false,
        title: `memory search "${q}"`,
      };
    }
    case 'digest': {
      /* A digest is a normal entry with a source hash on it. Written after
         reading a file so the file need not be read again until it changes. */
      const name = String(input.path ?? '');
      const p = name.startsWith('/') ? name : `${root}/${name}`;
      /* v5.4.1 — name the way out. "Cannot write outside X" reads as "you may
         never write to Core", which is not the rule: a direct write is refused
         so working notes do not silently become permanent facts, and `promote`
         is the sanctioned path up. GPT read the old message as a permission
         wall and gave up. */
      if (!writable(p)) {
        return err(
          `Cannot write directly outside ${root}. To move an existing entry up to Core, `
          + 'use command "promote" with its name — that is allowed, needs no permission, '
          + 'and records where the entry came from.',
        );
      }
      const text = String(input.file_text ?? '');
      if (!text.trim()) return err('digest needs file_text describing the source.');
      await putBody(p, forStorage(text));
      await stampWrite(p, by, 'digest');
      await setEntryMeta(p, {
        summary: String(input.summary ?? '').slice(0, 200) || `Digest of ${name}`,
        sourceHash: String(input.source_hash ?? ''),
        sourceName: String(input.source_name ?? '').trim() || undefined,
        authority: 'digest', authorityBy: 'model', authorityAt: Date.now(),
      });
      return { text: `Digest saved as ${p}.${redirected ? ' (This conversation writes into its own memory.)' : ''}`, isError: false, wrote: true, title: `memory digest ${name}` };
    }
    case 'promote': {
      const name = String(input.path ?? '');
      const from = name.startsWith('/') ? name : `${root}/${name}`;
      if (!readable(from)) return err(`Cannot read ${from}.`);
      const body = await readFile(from);
      if (body === null) return err(`${from} does not exist.`);
      if (scope.coreWrites === 'user-only') {
        /* v6.4 (G5) — in a Project the model REQUESTS promotion; the user decides. */
        const asked = from.split('/').pop() as string;
        await setEntryMeta(from, { promotionRequested: { by, at: Date.now() } });
        return {
          text: `Promotion to Core needs the user in a Project. ${asked} is flagged as a promotion request; `
            + 'the user can promote it from Project Home → Knowledge. Nothing was copied.',
          isError: false, wrote: false, title: `memory promote requested ${asked}`,
        };
      }
      /* ⚠️ v5.5.0 — PROMOTE APPENDS TO YOUR OWN CORE FILE. IT USED TO MAKE A NEW ONE.
         `to = /memories/<leaf>` copied the entry to the ROOT of memory under its
         own name, so "promote this to your core memory file" produced
         Research_md_digest.md sitting beside Core_Memories_Grok.md rather than
         inside it. Three models did the same thing on the same day and all three
         were doing exactly what the command implemented.
         Core memory is a FILE PER MODEL, and promoting means adding to yours.
         The entry is appended under a header naming where it came from, so the
         core file stays one readable document instead of becoming a folder.
         A standalone core entry is still possible — pass `summary` as the new
         name — but it is no longer what happens by default. */
      const leaf = from.split('/').pop() as string;
      /* v5.5.0.1 — `as_name` is the filename; `summary` stays prose. v5.5.0
         overloaded one field as both, which is how Grok produced
         "/memories/LocAI Research.md digest (v5.4.1, 6 Sep 2026)….md" — he put a
         description where a name was read. Sanitised, because this lands in a
         path. */
      const asNew = String(input.as_name ?? '').trim()
        .replace(/[\\/:*?"<>|]/g, '-')
        .slice(0, 80);
      const to = asNew
        ? `${MEMORY_ROOT}/${asNew.endsWith('.md') ? asNew : `${asNew}.md`}`
        : `${MEMORY_ROOT}/Core_Memories_${by}.md`;
      const stamp = new Date().toISOString().slice(0, 10);
      if (asNew) {
        await putBody(to, forStorage(body));
      } else {
        const existing = (await readFile(to)) ?? `# Core Memories — ${by}\n`;
        const block = `\n\n## From ${from.includes('/scope/') ? 'project scope' : 'memory'} · ${leaf} · ${stamp}\n${body.trim()}\n`;
        await putBody(to, forStorage(existing.trimEnd() + block));
      }
      await stampWrite(to, by, 'promote');
      await setEntryMeta(to, { promotedFrom: from, tier: 'core', ...(await lineageOf(from, to)) });
      /* v6.8.6.5 Gate 3 (M04): a model changed this Core destination's content, so owner authority on it does not carry over. */
      ctx.note += await applyModelAuthority(to, undefined, scope);
      return {
        text: asNew
          ? `Promoted to Core as ${to}. The original is untouched.`
          : `Appended to your core file ${to}, under a header naming ${leaf}. `
            + 'The original is untouched and provenance records where it came from.',
        isError: false,
        wrote: true,
        title: `memory promote ${leaf}`,
      };
    }
    case 'view': {
      if (!readable(path)) {
        return err(
          `Error: core memories are switched off for this conversation. `
          + `Only ${root} is readable here.`,
        );
      }
      const body = await readBody(path);
      if (body === null) {
        // A directory, or nothing. The root always lists, even when empty —
        // an empty store is a normal first run, not an error.
        const all = await listPaths();
        const isDir = path === MEMORY_ROOT || all.some(p => p.startsWith(`${path}/`));
        if (!isDir) return err(`The path ${path} does not exist. Please provide a valid path.`);
        return { text: await viewDir(path, readable), isError: false, wrote: false, title: `Listed ${path}` };
      }
      const range = Array.isArray(input.view_range) ? input.view_range : null;
      const from = range && typeof range[0] === 'number' ? range[0] : 1;
      const to = range && typeof range[1] === 'number' && range[1] !== -1 ? range[1] : Infinity;
      /* The header sits ABOVE the numbering, unnumbered, so line 1 is the
         file's line 1. A model that inserts at 1 now inserts at the top of the
         document, which is what it meant. */
      const fresh = await freshnessNote(path);
      let text = `${await headerFor(path)}`
        + (fresh ? `Freshness: ${fresh}\n` : '')
        + `Here's the content of ${path} with line numbers:\n${numbered(body, from, to)}`;
      const budget = memoryReadBudget();
      if (!range && text.length > budget) {
        text = `${text.slice(0, budget)}\n<clipped at the memory read budget (${budget.toLocaleString()} chars, `
          + 'set in the settings rail under Budget). Use view_range to read a specific part, '
          + 'or search to find it>';
      }
      return { text, isError: false, wrote: false, title: `Read ${path}` };
    }

    case 'create': {
      /* v6.0 — ONE PROJECT FILE PER WRITER. Grok created several files for the
         same project because nothing named the one it should append to (same
         mechanism as the v5.2.7.4 core-file fix: a placeholder invites a
         guess). The canonical file is named in the tool description; a create
         under a scope root for any other name, while the canonical file exists,
         is refused and pointed at insert. Digests are a separate command and
         are not affected. */
      if (root !== MEMORY_ROOT && path.startsWith(`${root}/`)) {
        const canonical = `${root}/${canonicalLeafFor(by)}`;
        if (path !== canonical && (await readFile(canonical)) !== null) {
          return err(`Refused: this project already has your file ${canonical}. Append to it with insert (or str_replace) rather than creating another. Digests use the digest command.`);
        }
      }
      const body = signEntry(String(input.file_text ?? ''), by);
      if (body.length > MAX_FILE_CHARS) {
        return err(`Error: file exceeds the ${humanSize(MAX_FILE_CHARS)} limit for a memory file`);
      }
      const existing = await listMemory();
      const total = existing.reduce((n, f) => n + f.chars, 0)
        - (existing.find(f => f.path === path)?.chars ?? 0);
      if (total + body.length > MAX_TOTAL_CHARS) {
        return err('Error: the memory store is full. Delete or shorten files before writing more.');
      }
      // Claude's tool description says create "creates or overwrites", and the
      // docs name overwriting a valid implementation choice. Overwrite: a
      // memory it cannot update is a memory that only ever grows.
      if (!writable(path)) {
        return err(`Error: this conversation may only write inside ${root}.`);
      }
      await putBody(path, forStorage(body));
      await stampWrite(path, by, 'create');
      ctx.note += await applyModelAuthority(path, input.authority, scope);
      // v5.4.0 — the writer's own line for the manifest, when it supplied one.
      if (input.summary) await setEntryMeta(path, { summary: String(input.summary).slice(0, 200) });
      return {
        text: `File created successfully at: ${path}`,
        isError: false, wrote: true, title: `Wrote ${path}`,
      };
    }

    case 'compact': {
      /* v5.5.1 — a merge the model proposes and the user approves. This case
         only runs AFTER the approval card (toolBridge routes memory.compact
         through the broker as `memory_compact`); a model cannot compact
         silently. `file_text` is the whole proposed body; the previous body is
         kept in that entry's own history line via stampWrite. */
      const proposed = String(input.file_text ?? '').trim();
      if (!proposed) return err('compact needs file_text: the whole compacted body you propose.');
      /* v6.8.6.5 Gate 3 (M01): the approval is bound to the exact body the card showed. A compaction with no approval
         binding (any route other than the approved card) is refused; a body that changed after the card was shown is
         refused, so the newer content is never overwritten by an older proposal. The replaced body is kept. */
      const approved = ctx.approvedDigest;
      if (!approved) return err('compact needs the user\'s approval card; nothing was changed.');
      if (!writable(path)) return err(`Error: this conversation may only write inside ${root}.`);
      return withPathLock(path, async () => {
        const raw = await readRaw(path);
        if (raw === undefined) return err(`Error: The path ${path} does not exist. Please provide a valid path.`);
        const body = stripHeader(raw);
        if (await memoryBodyDigest(body) !== approved) {
          return err(`${path} changed after you approved this compaction; nothing was compacted. The newer text is kept. Propose the compaction again against the current text.`);
        }
        await idbPutStrict(`${PRIOR_PREFIX}${path}`, JSON.stringify({ body, at: Date.now(), by, cmd: 'compact' })).catch((e: unknown) => { throw new MemoryWriteError(`The previous text of ${path} could not be kept, so nothing was compacted: ${e instanceof Error ? e.message : String(e)}`); });
        await casBody(path, raw, forStorage(proposed));
        await stampWrite(path, by, 'compact');
        if (input.summary) await setEntryMeta(path, { summary: String(input.summary).slice(0, 200) });
        return {
          text: `Compacted ${path}: ${body.length.toLocaleString()} → ${proposed.length.toLocaleString()} characters. The previous text is kept and can be restored.`,
          isError: false, wrote: true, title: `Compacted ${path}`,
        };
      });
    }

    case 'str_replace': {
      /* v5.2.6.1 — matching is back on the DOCUMENT, because `view` no longer
         numbers the header: what the model quotes from the numbered listing is
         what is stored. The v5.2.6 note below described the right problem and
         reached for the wrong end of it.
         ⚠️ v5.2.6 — MATCH AGAINST WHAT THE MODEL WAS SHOWN.
         v5.2.5 prepends a provenance header at READ and strips it at WRITE. So
         `view` returns a file whose first five lines do not exist in storage,
         and an edit quoting anything near the top could not possibly match:
         `old_str did not appear verbatim`. That is a fault I introduced, and it
         lands hardest on Claude, because Claude is the model that actually uses
         `str_replace` rather than rewriting the file.
         The edit is now computed against the HEADERED text — the exact bytes the
         model read — and `forStorage` strips the header again on the way back
         down. Read view and write view are the same view. */
      return withPathLock(path, async () => {
      const raw = await readRaw(path);
      if (afterReadForTests) await afterReadForTests(path);
      const body = raw === undefined ? null : stripHeader(raw);
      if (body === null) return err(`Error: The path ${path} does not exist. Please provide a valid path.`);
      const oldStr = String(input.old_str ?? '');
      /* str_replace is an EDIT of existing prose, not a new entry, so it is not
         signed: stamping a correction as though it were a contribution would
         make the history read as more activity than happened. The write history
         still records who made it. */
      const newStr = typeof input.new_str === 'string' ? input.new_str : '';
      if (!oldStr) return err('No replacement was performed: old_str was empty.');
      const first = body.indexOf(oldStr);
      if (first < 0) {
        return err(`No replacement was performed, old_str \`${oldStr}\` did not appear verbatim in ${path}.`);
      }
      if (body.indexOf(oldStr, first + oldStr.length) >= 0) {
        const lines: number[] = [];
        body.split('\n').forEach((l, i) => { if (l.includes(oldStr)) lines.push(i + 1); });
        return err(
          `No replacement was performed. Multiple occurrences of old_str \`${oldStr}\` in lines: `
          + `${lines.join(', ')}. Please ensure it is unique`,
        );
      }
      const next = body.slice(0, first) + newStr + body.slice(first + oldStr.length);
      if (!writable(path)) return err(`Error: this conversation may only write inside ${root}.`);
      await casBody(path, raw, forStorage(next));
      await stampWrite(path, by, 'str_replace');
      ctx.note += await applyModelAuthority(path, input.authority, scope);
      if (input.summary) await setEntryMeta(path, { summary: String(input.summary).slice(0, 200) });
      const around = numbered(next).split('\n');
      const at = next.slice(0, first).split('\n').length;
      const snippet = around.slice(Math.max(0, at - 3), at + 3).join('\n');
      return {
        text: `The memory file has been edited.\n${snippet}`,
        isError: false, wrote: true, title: `Edited ${path}`,
      };
      });
    }

    case 'insert': {
      /* Same reason as str_replace, one step worse: `view` numbers the lines of
         the HEADERED text, so an `insert_line` the model read off that listing
         is an offset into a document five lines longer than the stored one.
         Inserting into the raw body lands the text five lines early, silently —
         the kind of wrong that reads as the model being careless. */
      return withPathLock(path, async () => {
      const raw = await readRaw(path);
      if (afterReadForTests) await afterReadForTests(path);
      const body = raw === undefined ? null : stripHeader(raw);
      if (body === null) return err(`Error: The path ${path} does not exist`);
      const lines = body.split('\n');
      const at = typeof input.insert_line === 'number' ? input.insert_line : -1;
      if (at < 0 || at > lines.length) {
        return err(
          `Error: Invalid \`insert_line\` parameter: ${input.insert_line}. It should be within `
          + `the range of lines of the file: [0, ${lines.length}]`,
        );
      }
      const text = signEntry(String(input.insert_text ?? ''), by);
      const next = [...lines.slice(0, at), text.replace(/\n$/, ''), ...lines.slice(at)].join('\n');
      if (next.length > MAX_FILE_CHARS) {
        return err(`Error: file exceeds the ${humanSize(MAX_FILE_CHARS)} limit for a memory file`);
      }
      if (!writable(path)) return err(`Error: this conversation may only write inside ${root}.`);
      await casBody(path, raw, forStorage(next));
      await stampWrite(path, by, 'insert');
      ctx.note += await applyModelAuthority(path, input.authority, scope);
      if (input.summary) await setEntryMeta(path, { summary: String(input.summary).slice(0, 200) });
      return {
        text: `The file ${path} has been edited.`,
        isError: false, wrote: true, title: `Edited ${path}`,
      };
      });
    }

    case 'delete': {
      if (path === MEMORY_ROOT) {
        return err(`Error: The path ${MEMORY_ROOT} cannot be deleted`);
      }
      const all = await listPaths();
      const targets = all.filter(p => p === path || p.startsWith(`${path}/`));
      if (!targets.length) return err(`Error: The path ${path} does not exist`);
      /* v6.6.6.9 D8 — bodies AND sidecars. */
      await idbDelete([...targets.map(keyFor), ...targets.map(provKey), ...targets.map(t => `${PRIOR_PREFIX}${t}`)]);
      return {
        text: `Successfully deleted ${path}`,
        isError: false, wrote: true,
        title: targets.length > 1 ? `Deleted ${path} (${targets.length} files)` : `Deleted ${path}`,
      };
    }

    default:
      return err(`Error: unknown memory command "${cmd}"`, 'memory');
  }
}


/* ── v6.6.6.9 D3/D4/D5 — freshness + evidence refs on EXPLICIT writes ─────────
   The current repository snapshot is recorded whenever Repository
   Intelligence answers (an event, never a render). Retrieval itself NEVER writes
   memory (D5); only an explicit memory write during a turn that used source
   evidence carries that evidence's refs. */
let repoSnapshotNow: string | undefined;
export function noteRepositorySnapshot(snapshot: string | undefined): void { if (snapshot) repoSnapshotNow = snapshot; }
export function currentRepositorySnapshot(): string | undefined { return repoSnapshotNow; }

/** Legacy sourceName/sourceHash is read as a project-file ref; new entries carry sourceRefs. */
export function entryFreshness(p: MemoryProvenance | undefined, world: import('./memorySourceRefs').FreshnessWorld): import('./memorySourceRefs').FreshnessVerdict {
  const refs = [...(p?.sourceRefs ?? []), ...(p?.sourceName && p.sourceHash ? [{ kind: 'project-file' as const, sourceName: p.sourceName, sourceHash: p.sourceHash }] : [])];
  return resolveFreshness(refs, world);
}

const turnRefs = new Map<string, { refs: import('./memorySourceRefs').MemorySourceRef[]; origin?: MemoryProvenance['origin'] }>();
/** A surface registers the evidence refs of the CURRENT turn (cleared when the turn ends). */
export function setTurnSourceRefs(key: string, refs: import('./memorySourceRefs').MemorySourceRef[] | null, origin?: MemoryProvenance['origin']): void {
  if (refs && refs.length) turnRefs.set(key, { refs, origin }); else turnRefs.delete(key);
}
/** Called after an explicit memory write: attach the turn's evidence refs + origin. */
export async function attachTurnProvenance(key: string, path: string): Promise<void> {
  const t = turnRefs.get(key); if (!t) return;
  const prev = await readProv(path);
  await setEntryMeta(path, { sourceRefs: [...(prev?.sourceRefs ?? []), ...t.refs].slice(-40), ...(t.origin ? { origin: t.origin } : {}) });
}

/** Test/inspection seam: a single entry's provenance. */
export async function provenanceOf(path: string): Promise<MemoryProvenance | undefined> { return readProv(path); }

/* v6.6.6.9 reissue I1 — promotion to Core preserves the FULL lineage (source refs,
   origin, derivedFrom), not just promotedFrom. */
async function lineageOf(path: string, into: string): Promise<Pick<MemoryProvenance, 'sourceRefs' | 'origin' | 'derivedFrom'>> {
  const p = await readProv(path), t = await readProv(into);
  /* v6.8.6.5 Gate 3 (M08): a legacy digest's sourceName/sourceHash pair is a project-file reference; it is normalized
     into sourceRefs so promotion never drops the source link. */
  const legacy = (x: MemoryProvenance | undefined): MemorySourceRef[] => x?.sourceName && x.sourceHash ? [{ kind: 'project-file', sourceName: x.sourceName, sourceHash: x.sourceHash }] : [];
  const refs = [...(t?.sourceRefs ?? []), ...legacy(t), ...(p?.sourceRefs ?? []), ...legacy(p)];
  const uniq = [...new Map(refs.map(r => [`${r.kind}:${r.repositorySnapshot ?? ''}:${r.path ?? r.sourceName ?? ''}:${r.lineStart ?? ''}`, r])).values()];
  /* A Core file holds MANY promoted entries: lineage is the UNION (earlier promotions keep theirs). */
  return { ...(uniq.length ? { sourceRefs: uniq.slice(-80) } : {}), ...(p?.origin ? { origin: p.origin } : t?.origin ? { origin: t.origin } : {}), derivedFrom: [...new Set([...(t?.derivedFrom ?? []), ...(p?.derivedFrom ?? []), path])] };
}
