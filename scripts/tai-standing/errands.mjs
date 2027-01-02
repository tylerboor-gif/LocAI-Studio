// ── scripts/tai-standing/errands.mjs (v6.8.8.6 session 5A, Gate F1) — the errand record, kept by the launcher ──
//
// An errand is one task TIA carries for Ty: its goal, the fields he confirmed (or that she found and showed him), the
// evidence each came from (with the source's own id), what is still missing, and what she tried with its outcome. It lives
// in one small file beside the standing state (`.locai/tai/preferences/errands.json`), on this Mac only, so it survives a
// restart. The page writes whole records; this file only keeps them well formed and in order:
//   · a record is replaced by id, never duplicated (a correction revises the same errand);
//   · `baseRev`, when given, must be the stored revision (a stale writer gets 409 and the stored record);
//   · a closed errand never reopens (Ty's close, or hers, wins);
//   · bounded: at most ERRANDS_MAX records, closed ones dropped first, and closed ones older than CLOSED_KEEP_MS go.
// Session 5A ends an errand at "ready to act" (the terms she gathered); nothing here acts on any page.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** A time of day kept with an errand: the whole value is HH:MM on a real clock (00:00 to 23:59), never a cut-off string. */
const clockOf = (v) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : null);

export const ERRANDS_SCHEMA = 'locai-tai-errands/1';
export const ERRANDS_MAX = 50;
export const CLOSED_KEEP_MS = 14 * 24 * 3600_000;
export const ERRAND_STATES = Object.freeze(['finding', 'asking', 'ready', 'closed']);
export const ERRAND_OUTCOMES = Object.freeze(['cancelled', 'done', 'not-owed']);
export const ERRAND_KINDS = Object.freeze(['trip', 'other']);
export const ERRAND_FIELDS = Object.freeze(['destination', 'leaves', 'returns']);
export const EVIDENCE_SOURCES = Object.freeze(['calendar', 'mail', 'shelf', 'spotlight', 'ty']);
export const TRIED_OUTCOMES = Object.freeze(['found', 'nothing', 'unavailable', 'not-approved', 'failed', 'asked']);
const ID = /^errand-[a-z0-9]{6,32}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const str = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n) : '');
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const pick = (v, list, d) => (list.includes(v) ? v : d);

function sanitizeField(f) {
  if (!f || typeof f !== 'object') return null;
  const value = str(f.value, 80);
  if (!value) return null;
  return { value, ...(DAY.test(String(f.day ?? '')) ? { day: f.day } : {}), from: pick(f.from, EVIDENCE_SOURCES, 'ty'), ...(str(f.evidenceId, 160) ? { evidenceId: str(f.evidenceId, 160) } : {}), confirmed: f.confirmed === true, at: num(f.at) ?? 0 };
}
function sanitizeEvidence(e) {
  if (!e || typeof e !== 'object') return null;
  const id = str(e.id, 160), source = pick(e.source, EVIDENCE_SOURCES, null);
  if (!id || !source) return null;
  return { id, source, title: str(e.title, 160), when: str(e.when, 80), detail: str(e.detail, 200), at: num(e.at) ?? 0 };
}
function sanitizeTried(t) {
  if (!t || typeof t !== 'object') return null;
  const what = str(t.what, 120);
  if (!what) return null;
  return { at: num(t.at) ?? 0, what, ...(pick(t.source, EVIDENCE_SOURCES, null) ? { source: t.source } : {}), outcome: pick(t.outcome, TRIED_OUTCOMES, 'failed'), detail: str(t.detail, 160) };
}
function sanitizeRevision(r) {
  if (!r || typeof r !== 'object' || !ERRAND_FIELDS.includes(r.field)) return null;
  return { at: num(r.at) ?? 0, field: r.field, from: str(r.from, 80), to: str(r.to, 80) };
}

/** v6.9 session 6 (A3): the question she last asked him about the errand, or about its booking (`digest`: the exact step she read), with when and in which
 *  conversation, so that his answer finds it after a reload, a restart or from a new conversation. */
export const QUESTION_KINDS = Object.freeze(['errand', 'yes', 'values', 'signed-in', 'paid']);
const NEED = /^[a-zA-Z-]{1,20}$/;
export function sanitizeQuestion(q) {
  if (!q || typeof q !== 'object') return null;
  const kind = pick(q.kind, QUESTION_KINDS, null), line = str(q.line, 900), at = num(q.at), bookingId = str(q.bookingId, 120), digest = str(q.digest, 64);
  if (!kind || !line || at == null || (kind !== 'errand' && !bookingId)) return null;
  return { kind, line, at, turnId: str(q.turnId, 120), sessionId: str(q.sessionId, 120), ...(bookingId ? { bookingId } : {}), ...(digest ? { digest } : {}),
    needs: Array.isArray(q.needs) ? q.needs.filter((n) => typeof n === 'string' && NEED.test(n)).slice(0, 10) : [] };
}

/** A record as it is kept, or null when it is not one. Pure. */
export function sanitizeErrand(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const id = str(raw.id, 40), goal = str(raw.goal, 120);
  if (!ID.test(id) || !goal) return null;
  const fields = {};
  for (const k of ERRAND_FIELDS) { const f = sanitizeField(raw.fields?.[k]); if (f) fields[k] = f; }
  const state = pick(raw.state, ERRAND_STATES, 'finding');
  const list = (v, n, f) => (Array.isArray(v) ? v.map(f).filter(Boolean).slice(-n) : []);
  return {
    id, goal, kind: pick(raw.kind, ERRAND_KINDS, 'other'), place: str(raw.place, 80), state,
    ...(state === 'closed' ? { outcome: pick(raw.outcome, ERRAND_OUTCOMES, 'cancelled'), closedAt: num(raw.closedAt) ?? num(raw.updatedAt) ?? 0, closedBy: raw.closedBy === 'tia' ? 'tia' : 'ty' } : {}),
    fields, missing: Array.isArray(raw.missing) ? [...new Set(raw.missing.filter((m) => ERRAND_FIELDS.includes(m)))] : [],
    evidence: list(raw.evidence, 20, sanitizeEvidence), tried: list(raw.tried, 30, sanitizeTried), revisions: list(raw.revisions, 30, sanitizeRevision),
    createdAt: num(raw.createdAt) ?? 0, updatedAt: num(raw.updatedAt) ?? 0, rev: Math.max(0, Math.floor(num(raw.rev) ?? 0)), sessionId: str(raw.sessionId, 80),
    // v6.8.8.6 session 5B (G1): he asked her to book something for the trip, and the plate he gave (letters, digits, spaces and dashes).
    // v6.8.8.6 session 6: where to book (a site she knows), the lot and the times he confirmed (H8), kept with the errand.
    ...(raw.booking && typeof raw.booking === 'object' ? { booking: { wanted: raw.booking.wanted === true, ...(PLATE.test(str(raw.booking.vehicle, 16)) ? { vehicle: str(raw.booking.vehicle, 16) } : {}),
      ...(['practice', 'parkrdu'].includes(raw.booking.site) ? { site: raw.booking.site } : {}), ...(/^[\p{L}\p{N}][\p{L}\p{N} '&-]{0,39}$/u.test(str(raw.booking.lot, 40)) ? { lot: str(raw.booking.lot, 40) } : {}),
      ...(clockOf(raw.booking.inTime) ? { inTime: clockOf(raw.booking.inTime) } : {}), ...(clockOf(raw.booking.outTime) ? { outTime: clockOf(raw.booking.outTime) } : {}) } } : {}),
    ...(state !== 'closed' && sanitizeQuestion(raw.question) ? { question: sanitizeQuestion(raw.question) } : {}),
  };
}
const PLATE = /^[A-Z0-9][A-Z0-9 -]{0,15}$/;

export function createErrandStore({ dir, now = () => Date.now() }) {
  const file = join(dir, 'errands.json');
  let cache = null;
  const load = () => {
    if (cache) return cache;
    try { const doc = JSON.parse(readFileSync(file, 'utf8')); cache = doc?.schema === ERRANDS_SCHEMA && Array.isArray(doc.errands) ? doc.errands.map(sanitizeErrand).filter(Boolean) : []; }
    catch { cache = []; }
    return cache;
  };
  const write = (list) => {
    const t = now();
    let kept = list.filter((e) => e.state !== 'closed' || t - (e.closedAt ?? 0) < CLOSED_KEEP_MS);
    if (kept.length > ERRANDS_MAX) { const open = kept.filter((e) => e.state !== 'closed'), closed = kept.filter((e) => e.state === 'closed'); kept = [...closed.slice(-(Math.max(0, ERRANDS_MAX - open.length))), ...open].slice(-ERRANDS_MAX); }
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const tmp = `${file}.tmp-${process.pid}`;
    writeFileSync(tmp, JSON.stringify({ schema: ERRANDS_SCHEMA, errands: kept }, null, 2), { mode: 0o600 });
    renameSync(tmp, file);
    cache = kept;
  };
  /** Every errand, newest first. */
  const list = () => [...load()].sort((a, b) => b.updatedAt - a.updatedAt);
  const get = (id) => load().find((e) => e.id === id) ?? null;
  /** Saves one record (replacing the one with its id). `baseRev`: the revision the writer read (stale: 409). */
  function save(body) {
    const rec = sanitizeErrand(body?.errand);
    if (!rec) return { ok: false, code: 422, error: 'Not kept: an errand needs an id (errand-…) and a goal.' };
    const prev = get(rec.id), base = num(body?.baseRev);
    if (prev && base != null && base !== prev.rev) return { ok: false, code: 409, error: 'The errand changed since it was read.', errand: prev };
    if (prev?.state === 'closed' && rec.state !== 'closed') return { ok: false, code: 409, error: 'A closed errand never reopens.', errand: prev };
    // The question is written by `ask` alone: a page saving the record it read a moment ago neither brings an old one back nor takes a new one away.
    const { question: _, ...own } = rec, next = { ...own, createdAt: prev?.createdAt ?? (rec.createdAt || now()), updatedAt: now(), rev: (prev?.rev ?? 0) + 1, ...(prev?.question && rec.state !== 'closed' ? { question: prev.question } : {}) };
    write([...load().filter((e) => e.id !== rec.id), next]);
    return { ok: true, errand: next };
  }
  /** v6.9 s6 (A3): what waits for his answer about this errand now, or null. It is not a change to the errand, so its revision and its time stay. */
  function ask(id, question) {
    const prev = get(String(id ?? '')), q = question == null ? null : sanitizeQuestion(question);
    if (!prev) return { ok: false, code: 404, error: 'No such errand.' };
    if (question != null && !q) return { ok: false, code: 422, error: 'Not kept: a question needs its kind, its words and when it was asked.' };
    if (q && prev.state === 'closed') return { ok: false, code: 409, error: 'The errand is closed.', errand: prev };
    const { question: _, ...rest } = prev, next = q ? { ...rest, question: q } : rest;
    write([...load().filter((e) => e.id !== prev.id), next]);
    return { ok: true, errand: next };
  }
  /** Closes an open errand (`by` ty or tia). Closed stays closed; closing twice is the first close. */
  function close(id, outcome = 'cancelled', by = 'ty') {
    const prev = get(String(id ?? ''));
    if (!prev) return { ok: false, code: 404, error: 'No such errand.' };
    if (prev.state === 'closed') return { ok: true, errand: prev };
    const t = now(), { question: _, ...rest } = prev, next = { ...rest, state: 'closed', outcome: pick(outcome, ERRAND_OUTCOMES, 'cancelled'), closedAt: t, closedBy: by === 'tia' ? 'tia' : 'ty', updatedAt: t, rev: prev.rev + 1 };
    write([...load().filter((e) => e.id !== prev.id), next]);
    return { ok: true, errand: next };
  }
  return { list, get, save, ask, close, file };
}
