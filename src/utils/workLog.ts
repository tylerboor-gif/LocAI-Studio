// ── utils/workLog.ts (v5.2.2) ────────────────────────────────────────────────
//
// THE WORK LOG. What the model asked the app to do, what you decided, what
// actually ran, and what it cost — as structured data, in one place, for the
// whole session.
//
// WHY THIS IS NOT IN THE TRANSCRIPT. Earmark 9 has been open since v3.9.6.4,
// and the reason is the same one that moved hosted-tool disclosure out of
// message text: a chat REPLAYS its transcript on every turn, so anything
// written into `content` is re-billed as input tokens for the rest of the
// conversation and re-parsed on every render. A tool narrative is exactly the
// kind of text that grows without bound. Structured events cost nothing on the
// wire and can be styled, collapsed, filtered and cleared.
//
// WHY IT MATTERS MORE NOW THAN IT DID THEN. One proposal card was
// self-documenting. A turn that chains four rounds, runs two tools in parallel
// and writes three memory files is not: without a log you are watching a
// spinner and trusting a summary. This is the substrate the orchestration work
// will report into — a lead model fanning out to subordinates has to leave a
// trace that is auditable after the fact, not a transcript that is merely
// readable during it.
//
// SESSION-SCOPED AND IN MEMORY, deliberately. It is a record of what happened
// while you watched, not a second archive. Persisting it would raise questions
// this build should not answer quietly: where it lives, how it is exported, how
// long it is kept, and whether a tool argument containing a key ends up on
// disk. The Gallery is the durable record; this is the flight recorder.

export type WorkLogKind =
  /** The model asked. Nothing has run. */
  | 'proposal'
  /** The user approved and it ran. */
  | 'run'
  /** The user said no. */
  | 'declined'
  /** It ran and threw. */
  | 'failed'
  /** A client-side memory operation (auto-run — see the policy note below). */
  | 'memory'
  /** One tool round inside a single turn: this is what chaining looks like. */
  | 'round'
  /** A hosted tool the provider ran on its own machines. */
  | 'hosted'
  /** v5.3.1 — the app reporting on itself. Written only when something did not
   *  behave: see `utils/stopDiagnostics.ts`. */
  | 'diagnostic';

export interface WorkLogEntry {
  id: string;
  at: number;
  kind: WorkLogKind;
  /** Space this happened in, for the chip colour and the "who is billed" line. */
  provider?: string;
  model?: string;
  /** Wire name of the tool: `generate_image`, `memory`, `web_search`. */
  tool: string;
  /** One line, written for the user. */
  title: string;
  /** Arguments or parameters, already summarised. Never a data URI. */
  detail?: string;
  /** What came back, truncated. */
  result?: string;
  ms?: number;
  ok?: boolean;
  /** v5.2.4 — the assistant message this belongs to, so the transcript can show
   *  the operations of THAT turn inline. Stamped automatically. */
  turn?: string;
  /**
   * v5.2.8 — how much of the reply had been written when this happened.
   *
   * Ty: Kimi says "First, let me check both files", THEN reads them, then says
   * what she found — and the transcript showed every row above the whole text,
   * so her narration referred forward to things printed above it. Order is
   * meaning in a tool transcript.
   * A character offset rather than a timestamp: the text is one growing string,
   * so the only reliable way to place a row between two sentences is to record
   * how long the string was when the row fired. Stamped automatically, like
   * `turn`, so no call site has to know about it.
   */
  at_len?: number;
  /** v6.8.2.2 Lane C2 — identity of the immutable ChatToolEvent this row executed (e.g. a Kimi Search Basic call).
   *  The transcript renders that event's bounded evidence INSIDE this chronological row, exactly once. */
  evidenceId?: string;
}

type Listener = () => void;

const listeners = new Set<Listener>();
/** Newest first. Capped: a long agentic session must not grow without bound. */
let entries: WorkLogEntry[] = [];
const MAX_ENTRIES = 300;

/** `useEffect(() => subscribeWorkLog(rerender), [])`. Same shape as
 *  `subscribeCollections` and `subscribeArchive`, on purpose — three buses with
 *  three different idioms would be three things to remember. */
export function subscribeWorkLog(fn: Listener): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

function notify(): void {
  for (const fn of [...listeners]) {
    try { fn(); } catch { /* one bad subscriber must not stop the others */ }
  }
}

export function getWorkLog(): WorkLogEntry[] {
  return entries;
}

export function clearWorkLog(): void {
  entries = [];
  notify();
}

/** Arguments are summarised, never dumped: a `generate_image` call carries a
 *  full prompt and a `create` carries a whole file, and the log is a glance
 *  surface. The expandable row shows more; this keeps the line readable. */
export function summarise(args: Record<string, unknown>, limit = 160): string {
  const parts: string[] = [];
  for (const [k, v] of Object.entries(args)) {
    if (v === undefined || v === null || v === '') continue;
    let s = typeof v === 'string' ? v : JSON.stringify(v);
    // A data URI in the log is megabytes of base64 nobody will read.
    if (s.startsWith('data:')) s = `[${s.slice(5, s.indexOf(';') > 0 ? s.indexOf(';') : 20)} data]`;
    if (s.length > 60) s = `${s.slice(0, 60)}…`;
    parts.push(`${k}: ${s}`);
  }
  const line = parts.join(' · ');
  return line.length > limit ? `${line.slice(0, limit)}…` : line;
}

/* v5.2.4 — the turn currently streaming. Set by the page, read by `logWork`, so
   that the bridge, the transports and the memory tool never have to carry a
   message id they have no other use for. A module-level variable is right here
   for the same reason the log itself is: exactly one turn streams at a time in
   one conversation, and threading an id through four call layers to say so
   would be plumbing for its own sake. */
let activeTurn: string | undefined;
export function setActiveTurn(id: string | undefined): void { activeTurn = id; }

/**
 * ⚠️ v5.3.0 — ONE CURSOR PER STREAM.
 *
 * `activeTurn` and `activeLen` are module singletons, which assumes one writer
 * at a time. Compare has FIVE streams in flight and therefore opted out of
 * reporting length entirely — which is why every Compare row records at_len 0
 * and the disclosure strip cannot place a row against the text. Roundtable gets
 * away with it only because its seats are sequential. The Hub's parallel
 * sub-agents have exactly Compare's shape.
 *
 * A cursor is a handle, not a global. `logWork` reads the cursor it is given and
 * falls back to the module default when it is not — which is what keeps every
 * single-stream caller (Chat, Roundtable, Projects) working unchanged. The two
 * functions above keep their current meaning and drive that default.
 */
export interface TurnCursor {
  readonly id: string;
  /** Report how far this stream's reply has grown. See `at_len`. */
  setLen(n: number): void;
  /** This stream is finished; later rows must not staple themselves to it. */
  end(): void;
}

export function openTurn(id: string): TurnCursor {
  let len = 0;
  let live = true;
  return {
    id,
    setLen(n) { if (live) len = n; },
    end() { live = false; },
    // Read by `logWork` below. Not on the public shape: callers report, the
    // log reads.
    get _len() { return len; },
    get _live() { return live; },
  } as TurnCursor & { _len: number; _live: boolean };
}

/** The length of the reply currently being streamed. See `at_len`. */
let activeLen = 0;
export function setActiveLen(n: number): void { activeLen = n; }

let seq = 0;

/** Append one event. Returns its id so a caller can settle it later. */
export function logWork(
  e: Omit<WorkLogEntry, 'id' | 'at'> & {
    id?: string;
    at?: number;
    /** v5.3.0 — the stream this row belongs to. Omit for single-stream
     *  surfaces, which keep using the module cursor. */
    cursor?: TurnCursor;
  },
): string {
  const id = e.id ?? `wl-${Date.now().toString(36)}-${(seq++).toString(36)}`;
  /* v5.3.0 — the given cursor wins; the module cursor is the fallback. A cursor
     that has ended still names its turn (the row belongs to it) but stops
     advancing, so a tool that resolves late cannot claim a position in a reply
     that has since grown. */
  const cur = e.cursor as (TurnCursor & { _len: number }) | undefined;
  const { cursor: _drop, ...rest } = e;
  void _drop;
  const entry: WorkLogEntry = {
    turn: cur ? cur.id : activeTurn,
    at_len: cur ? cur._len : activeLen,
    ...rest, id, at: e.at ?? Date.now(),
  };
  entries = [entry, ...entries].slice(0, MAX_ENTRIES);
  notify();
  return id;
}

/**
 * Update an event in place — a proposal becomes a run, a run gains its result
 * and duration. Kept as an update rather than a second row so the log reads as
 * a list of ACTIONS rather than a list of state transitions; the raw
 * transitions are what a debugger wants and what a user has to read past.
 */
export function settleWork(id: string, patch: Partial<WorkLogEntry>): void {
  let hit = false;
  entries = entries.map(e => {
    if (e.id !== id) return e;
    hit = true;
    return { ...e, ...patch };
  });
  if (hit) notify();
}

/** Truncate a tool result for display. The full result went to the model; the
 *  log is a record that it did, not a second copy of the conversation. */
export function trimResult(s: string, limit = 400): string {
  const flat = s.replace(/\s+/g, ' ').trim();
  return flat.length > limit ? `${flat.slice(0, limit)}…` : flat;
}

/** Safe durable turn activity for Projects and Roundtable; the live flight recorder stays session-scoped. */
export function persistedTurnActivity(turn: string): WorkLogEntry[] {
  const safe = (s: string | undefined, limit: number) => s === undefined ? undefined : s
    .replace(/data:[^\s]+/gi, '[data omitted]')
    .replace(/(?:Bearer\s+|(?:sk|key)-)[\w.-]+/gi, '[redacted]')
    .replace(/(?:api[_-]?key|authorization|x-api-key|password|token)\s*[:=]\s*["']?[^\s,;"']+/gi, '[redacted]')
    .slice(0, limit);
  return getWorkLog().filter(e => e.turn === turn).slice(0, 100).map(e => ({
    id: e.id, at: e.at, kind: e.kind, turn,
    provider: safe(e.provider, 80), model: safe(e.model, 120), tool: safe(e.tool, 80)!, title: safe(e.title, 200)!,
    detail: safe(e.detail, 200), result: safe(e.result, 400), ms: e.ms, ok: e.ok, at_len: e.at_len, ...(e.evidenceId ? { evidenceId: safe(e.evidenceId, 120) } : {}),
  }));
}
