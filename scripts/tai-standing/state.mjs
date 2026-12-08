// ── scripts/tai-standing/state.mjs (v6.8.7.4 Gate 6, D6) — the standing layer's state, on this Mac ──
//
// One small file (`standing-state.json`, beside TAI's preferences): when the heartbeat last beat and why, the Mail
// marker (a date only: the newest message already counted, never any content), the open loops, which suggestion kinds
// Ty dismissed and when, and the board's notes ("why he spoke", the governor's notice, "Since last time" lines). Every
// value is checked on the way in; the board never holds Mail text (a Mail line is a count, or it is refused).
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const STATE_SCHEMA = 'locai-tai-standing-state/1';
export const BOARD_MAX = 60, LOOPS_MAX = 300;
const str = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]+/g, ' ').slice(0, n) : '');
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const REASONS = ['start-up', 'wake', 'timer'];
const LOOP_FROM = ['job', 'noticed', 'minutes', 'unfinished-job'];
/** Counts only, for the probe (onit-b): beats by reason, what speaking up did, notifications shown and opened. */
// v6.8.8.6 session 2 (B1, B2): notificationsHeld (the setting is Off or quiet hours), dueMarksOffered (a ten-minute mark on time).
export const COUNTERS = Object.freeze(['beatsStartUp', 'beatsWake', 'beatsTimer', 'spoke', 'boarded', 'droppedByStop', 'notificationsShown', 'notificationsOpened', 'suggestionsAccepted', 'suggestionsDismissed', 'loopsClosed', 'notificationsHeld', 'dueMarksOffered']);
/** A Mail line on the board is a count and nothing else. */
/** v6.8.8.6 session 2 (Gate A4): "At least N" when the read could not see every account or everything since the marker. */
export const MAIL_COUNT_LINE = /^(?:At least )?\d{1,4} new emails? since [\w :.,-]{1,40}\.?$/;

/** v6.8.8.6 session 2 (Gate A1): a closed loop carries how it ended. A loop stored before this build as "done" is closed with
 *  outcome unknown: nothing recorded whether its job had finished, failed or been cancelled. */
// v6.8.8.6 2B (A2 item 5): 'not-owed': a loop that came from a fact, closed as "not something to do".
export const LOOP_OUTCOMES = Object.freeze(['done', 'failed', 'cancelled', 'unknown', 'not-owed']);
export function sanitizeLoop(l) {
  if (!l || typeof l !== 'object') return null;
  const id = str(l.id, 80), what = str(l.what, 200);
  if (!id || !what) return null;
  const closed = l.state === 'closed' || l.state === 'done';
  return { id, what, owner: l.owner === 'tai' ? 'tai' : 'ty', due: num(l.due), from: LOOP_FROM.includes(l.from) ? l.from : 'job', ref: str(l.ref, 80) || null,
    state: closed ? 'closed' : 'open', ...(closed ? { outcome: LOOP_OUTCOMES.includes(l.outcome) ? l.outcome : 'unknown' } : {}),
    createdAt: num(l.createdAt) ?? 0, ...(closed && num(l.closedAt) != null ? { closedAt: num(l.closedAt) } : {}),
    ...(closed && (l.closedBy === 'ty' || l.closedBy === 'tia') ? { closedBy: l.closedBy } : {}) };
}

/* v6.8.8.6 session 2 (Gate A3): the launcher merges loops by id; it never swaps the list. Cause: `patch` replaced `loops`
   outright, so a beat built from a failed state read (an empty list) wiped the list, and two windows undid each other.
   Rules, per id:
   · a loop not in the patch is kept (a patch names what it changes);
   · a closed loop never reopens (a commitment made again is a new memory, so a new loop with a new id);
   · Ty's close wins over any later write from any page; between two of her closes, a known outcome replaces "unknown";
   · `drop` removes only closed loops (their source is gone, so they cannot come back).
   When over LOOPS_MAX, the oldest closed loops go first; an open loop is never dropped for room. */
export function mergeLoops(cur, incoming, drop = []) {
  const byId = new Map(cur.map((l) => [l.id, l]));
  for (const raw of incoming) {
    const inc = sanitizeLoop(raw);
    if (!inc) continue;
    const ex = byId.get(inc.id);
    if (!ex || ex.state === 'open') { byId.set(inc.id, inc); continue; }
    if (inc.state !== 'closed' || ex.closedBy === 'ty') continue;
    if (inc.closedBy === 'ty' || (ex.outcome === 'unknown' && inc.outcome !== 'unknown')) byId.set(inc.id, inc);
  }
  for (const id of Array.isArray(drop) ? drop : []) if (byId.get(id)?.state === 'closed') byId.delete(id);
  let out = [...byId.values()];
  if (out.length > LOOPS_MAX) {
    const closed = out.filter((l) => l.state === 'closed').sort((a, b) => (a.closedAt ?? 0) - (b.closedAt ?? 0));
    const gone = new Set(closed.slice(0, out.length - LOOPS_MAX).map((l) => l.id));
    out = out.filter((l) => !gone.has(l.id));
  }
  return out.sort((a, b) => a.createdAt - b.createdAt);
}
export function sanitizeBoardItem(b, now) {
  if (!b || typeof b !== 'object') return null;
  const kind = ['since', 'spoke', 'notice', 'governor', 'mail', 'suggestion'].includes(b.kind) ? b.kind : 'notice';
  const text = str(b.text, 240);
  if (!text) return null;
  if (kind === 'mail' && !MAIL_COUNT_LINE.test(text)) return null;   // never Mail text
  return { id: str(b.id, 80) || `b-${now}-${Math.random().toString(36).slice(2, 6)}`, at: num(b.at) ?? now, kind, text, ...(str(b.why, 120) ? { why: str(b.why, 120) } : {}) };
}
export function sanitizeState(raw, now = Date.now()) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const hb = r.heartbeat && typeof r.heartbeat === 'object' ? r.heartbeat : {};
  const dismissals = {};
  for (const [k, v] of Object.entries(r.dismissals && typeof r.dismissals === 'object' ? r.dismissals : {})) if (/^[\w-]{1,40}$/.test(k) && Array.isArray(v)) dismissals[k] = v.filter((x) => num(x) != null).slice(-10);
  return {
    // C3 (the close): `gapMs`, how long the page saw no clock before the last wake beat (a number only).
    heartbeat: { lastBeatAt: num(hb.lastBeatAt), lastReason: REASONS.includes(hb.lastReason) ? hb.lastReason : null, beats: Math.max(0, Math.floor(num(hb.beats) ?? 0)), gapMs: num(hb.gapMs) != null ? Math.max(0, Math.round(hb.gapMs)) : null },
    mailMarker: typeof r.mailMarker === 'string' && !Number.isNaN(Date.parse(r.mailMarker)) ? new Date(r.mailMarker).toISOString() : null,
    // Gate A4: one marker per Mail account (an account id and a date, nothing else).
    mailMarkers: Object.fromEntries(Object.entries(r.mailMarkers && typeof r.mailMarkers === 'object' ? r.mailMarkers : {})
      .filter(([k, v]) => /^acct:[A-Za-z0-9-]{1,64}$/.test(k) && typeof v === 'string' && !Number.isNaN(Date.parse(v))).slice(0, 20).map(([k, v]) => [k, new Date(v).toISOString()])),
    loops: mergeLoops([], Array.isArray(r.loops) ? r.loops : []),
    // Gate A8: when Ty last opened Today (a time only).
    todaySeenAt: num(r.todaySeenAt),
    dismissals,
    board: (Array.isArray(r.board) ? r.board : []).map((b) => sanitizeBoardItem(b, now)).filter(Boolean).slice(-BOARD_MAX),
    counts: Object.fromEntries(COUNTERS.map((k) => [k, Math.max(0, Math.floor(num(r.counts?.[k]) ?? 0))])),
  };
}

export function createStandingState({ dir, now = () => Date.now() }) {
  const file = join(dir, 'standing-state.json');
  let cache = null;
  const load = () => {
    if (cache) return cache;
    try { const doc = JSON.parse(readFileSync(file, 'utf8')); cache = sanitizeState(doc?.schema === STATE_SCHEMA ? doc.state : null, now()); }
    catch { cache = sanitizeState(null, now()); }
    return cache;
  };
  const write = (next) => {
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const tmp = `${file}.tmp-${process.pid}`;
    writeFileSync(tmp, JSON.stringify({ schema: STATE_SCHEMA, state: next }, null, 2));
    renameSync(tmp, file);
    cache = next; return next;
  };
  return {
    load,
    /** Merge the given parts (heartbeat, mailMarker, dismissals, todaySeenAt); each is checked. Loops are merged by id
     *  (mergeLoops), never swapped; `dropLoops` names closed loops whose source is gone. */
    patch(p) {
      const cur = load(), q = p ?? {};
      const parts = Object.fromEntries(Object.entries(q).filter(([k]) => ['heartbeat', 'mailMarker', 'mailMarkers', 'dismissals', 'todaySeenAt'].includes(k)));
      const loops = Array.isArray(q.loops) || Array.isArray(q.dropLoops) ? mergeLoops(cur.loops, Array.isArray(q.loops) ? q.loops : [], q.dropLoops) : cur.loops;
      return write(sanitizeState({ ...cur, ...parts, loops }, now()));
    },
    /** Add one to a known counter. */
    count(name) { if (!COUNTERS.includes(name)) return null; const cur = load(); return write({ ...cur, counts: { ...cur.counts, [name]: (cur.counts[name] ?? 0) + 1 } }).counts; },
    /** One note on the board (refused when it is Mail text). */
    note(item) { const b = sanitizeBoardItem(item, now()); if (!b) return null; const cur = load(); write({ ...cur, board: [...cur.board, b].slice(-BOARD_MAX) }); return b; },
  };
}
