// ── scripts/tai-standing/state.mjs (v6.8.7.4 Gate 6, D6) — the standing layer's state, on this Mac ──
//
// One small file (`standing-state.json`, beside TAI's preferences): when the heartbeat last beat and why, the Mail
// marker (a date only: the newest message already counted, never any content), the open loops, which suggestion kinds
// Ty dismissed and when, and the board's notes ("why he spoke", the governor's notice, "Since last time" lines). Every
// value is checked on the way in; the board never holds Mail text (a Mail line is a count, or it is refused).
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const STATE_SCHEMA = 'locai-tai-standing-state/1';
export const BOARD_MAX = 60, LOOPS_MAX = 80;
const str = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]+/g, ' ').slice(0, n) : '');
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const REASONS = ['start-up', 'wake', 'timer'];
const LOOP_FROM = ['job', 'noticed', 'minutes', 'unfinished-job'];
/** Counts only, for the probe (onit-b): beats by reason, what speaking up did, notifications shown and opened. */
export const COUNTERS = Object.freeze(['beatsStartUp', 'beatsWake', 'beatsTimer', 'spoke', 'boarded', 'droppedByStop', 'notificationsShown', 'notificationsOpened', 'suggestionsAccepted', 'suggestionsDismissed', 'loopsClosed']);
/** A Mail line on the board is a count and nothing else. */
export const MAIL_COUNT_LINE = /^\d{1,4} new emails? since [\w :.,-]{1,40}\.?$/;

export function sanitizeLoop(l) {
  if (!l || typeof l !== 'object') return null;
  const id = str(l.id, 80), what = str(l.what, 200);
  if (!id || !what) return null;
  return { id, what, owner: l.owner === 'tai' ? 'tai' : 'ty', due: num(l.due), from: LOOP_FROM.includes(l.from) ? l.from : 'job', ref: str(l.ref, 80) || null,
    state: l.state === 'done' ? 'done' : 'open', createdAt: num(l.createdAt) ?? 0, ...(num(l.closedAt) != null ? { closedAt: num(l.closedAt) } : {}) };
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
    loops: (Array.isArray(r.loops) ? r.loops : []).map(sanitizeLoop).filter(Boolean).slice(-LOOPS_MAX),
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
    /** Merge the given parts (heartbeat, mailMarker, loops, dismissals); each is checked. */
    patch(p) { const cur = load(); return write(sanitizeState({ ...cur, ...Object.fromEntries(Object.entries(p ?? {}).filter(([k]) => ['heartbeat', 'mailMarker', 'loops', 'dismissals'].includes(k))) }, now())); },
    /** Add one to a known counter. */
    count(name) { if (!COUNTERS.includes(name)) return null; const cur = load(); return write({ ...cur, counts: { ...cur.counts, [name]: (cur.counts[name] ?? 0) + 1 } }).counts; },
    /** One note on the board (refused when it is Mail text). */
    note(item) { const b = sanitizeBoardItem(item, now()); if (!b) return null; const cur = load(); write({ ...cur, board: [...cur.board, b].slice(-BOARD_MAX) }); return b; },
  };
}
