// ── scripts/tai-store/activity.mjs (v6.8.6.2 Gate F) — the TAI Activity Ledger, launcher-side ──
//
// `.locai/tai/activity/activity.sqlite` (node:sqlite) + an append-only JSONL journal, the memory.mjs pattern. It records
// what TAI DID: every create, send and delete a capability ran, every refusal of those (spend included) and every
// duplicate-guard stop. Reads are not recorded here; they stay on the turn receipt. It is NOT the Global Ledger: model
// costs live there, and an entry only LINKS to Global Ledger receipts (`globalLedgerRefs`); amounts are never copied
// (`money` is reserved and null in this build).
//
// Append-only: an entry is never edited. A later fact (a verification outcome, a retry, an undo) is an appended event,
// folded into the entry's current view. Deleting entries is an explicit owner action (or the owner's retention setting);
// the journal then records the deletion without the entry's text.
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { openStore } from './sqlite.mjs';
import { guardRequest, readBoundedJson } from '../locai-local-services.mjs';

// v6.8.8.3 Gate A: `interact` (LocAI Browser typing or pressing on a page, capability `browser.act`) is recorded too. The
// page has journaled it since v6.8.7.1, but this list refused it with a 422, so each such record was retried for ever.
export const ACTIVITY_EFFECTS = Object.freeze(['create', 'send', 'delete', 'spend', 'unknown', 'interact']);
/** v6.8.7.1 D4: reads stay off the ledger, except a LocAI Browser step, recorded with the frame LocAI captured as proof. */
export const BROWSER_STEP_METHOD = 'locai-browser';
/** v6.8.8 U3: the reads the ledger records, by name. Every other read stays on the turn receipt. Before, only a LocAI
 *  Browser step was accepted, so a desk look (effect "read", method "native-sense") was refused with a 422 and the look's
 *  row said `activity: false`. A desk look is one picture read on this Mac; its entry carries the picture's hash as proof. */
export const DESK_LOOK_METHOD = 'native-sense', DESK_LOOK_CAPABILITY = 'sense.desk.look';
/** v6.8.8 Gate A2 (A2-5): a voice start whose microphone could not start is recorded too (src/utils/tai/voiceStartFailure.ts),
 *  so TIA Activity says why. Its entry carries the error's own one-line reason and codes; never a word Ty said. */
export const MIC_START_METHOD = 'locai-voice', MIC_START_CAPABILITY = 'voice.mic.start';
/** v6.8.8.8 s9 (H1.5): her read of a window he asked for: one record (the app, how many characters, a sensitive field left
 *  out); never the text. */
export const WINDOW_READ_CAPABILITY = 'hands.app.read';
export const RECORDED_READS = Object.freeze([Object.freeze({ method: DESK_LOOK_METHOD, capabilityId: WINDOW_READ_CAPABILITY }), Object.freeze({ method: BROWSER_STEP_METHOD }), Object.freeze({ method: DESK_LOOK_METHOD, capabilityId: DESK_LOOK_CAPABILITY }), Object.freeze({ method: MIC_START_METHOD, capabilityId: MIC_START_CAPABILITY })]);
const recordedRead = (e) => e.effect === 'read' && RECORDED_READS.some(r => r.method === e.method && (!r.capabilityId || r.capabilityId === e.capabilityId));
// v6.8.6.3 Gate A (A03): `interrupted` = LocAI stopped before the action finished (written by recovery; outcome unknown).
// v6.8.6.6 Gate 2a: `uncertain` = attempted, outcome not confirmed (a timeout, a cancel mid-run, or no outcome ever written).
export const ACTIVITY_STATUSES = Object.freeze(['ran', 'failed', 'refused', 'declined', 'duplicate', 'cancelled', 'interrupted', 'uncertain']);
export const VERIFICATION_OUTCOMES = Object.freeze(['checking', 'verified', 'unverified', 'failed', 'needs-owner-look']);
export const RETENTION_CHOICES = Object.freeze({ '90-days': 90, '1-year': 365, forever: null });
const MAX_ENTRIES = 50000, MAX_TEXT = 600;

const MIGRATIONS = [
  (db) => db.exec(`
    CREATE TABLE entries (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, capability_id TEXT NOT NULL, title TEXT NOT NULL, method TEXT NOT NULL, effect TEXT NOT NULL,
      status TEXT NOT NULL, reason TEXT NOT NULL, record TEXT NOT NULL, duplicate_key TEXT);
    CREATE TABLE events (seq INTEGER PRIMARY KEY AUTOINCREMENT, entry_id TEXT NOT NULL, at INTEGER NOT NULL, kind TEXT NOT NULL, data TEXT NOT NULL);
    CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE INDEX entries_time ON entries(created_at);
    CREATE INDEX entries_dup ON entries(capability_id, duplicate_key, created_at);
    CREATE INDEX events_entry ON events(entry_id, seq);`),
  // v6.8.7.4 D4: jobs live beside the entries they produce. One row per job; the row is its current state.
  (db) => db.exec(`
    CREATE TABLE jobs (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, kind TEXT NOT NULL, state TEXT NOT NULL, origin TEXT NOT NULL, heavy INTEGER NOT NULL, record TEXT NOT NULL);
    CREATE INDEX jobs_time ON jobs(created_at);
    CREATE INDEX jobs_state ON jobs(state);`),
];

/* ── v6.8.7.4 D4 — jobs ──
   Anything slower than TAI's first sound is a named job: a kind, a plain title, a state, a progress line, a result, where
   it came from, times, and whether it is heavy. The page's queue (src/utils/tai/jobs/queue.ts) runs them; this table is
   where they are kept so the board can show them and a restart can offer an unfinished one again. Nothing here runs
   anything. */
export const JOB_STATES = Object.freeze(['queued', 'running', 'waiting-on-you', 'done', 'failed', 'cancelled']);
export const JOB_ORIGINS = Object.freeze(['conversation', 'heartbeat', 'automation']);
/** v6.8.7.4 (J1): why a queued job waits, as the page's queue says it (jobs/queue.ts JOB_WAIT_REASONS). */
export const JOB_WAIT_REASONS = Object.freeze(['turn', 'heavy-job', 'quiet', 'idle']);
const MAX_JOBS = 2000, JOB_KEEP_DAYS = 30;
function validateJob(j) {
  if (!j || typeof j !== 'object') throw invalid('A job is an object.');
  if (typeof j.id !== 'string' || !/^job-[a-z0-9-]{4,80}$/.test(j.id)) throw invalid('A job needs a job-… id.');
  if (typeof j.kind !== 'string' || !/^[a-z][a-z0-9-]{1,39}$/.test(j.kind)) throw invalid('A job needs a kind.');
  if (!JOB_STATES.includes(j.state)) throw invalid(`state must be one of ${JOB_STATES.join(', ')}.`);
  if (!JOB_ORIGINS.includes(j.origin)) throw invalid(`origin must be one of ${JOB_ORIGINS.join(', ')}.`);
  const t = (v) => (Number.isFinite(v) ? Math.round(v) : null);
  return { id: j.id, kind: j.kind, title: str(j.title, 200), state: j.state, progress: str(j.progress, 200), result: j.result == null ? null : str(j.result, 4000), origin: j.origin, heavy: j.heavy === true,
    createdAt: t(j.createdAt), startedAt: t(j.startedAt), endedAt: t(j.endedAt), sessionId: j.sessionId ? str(j.sessionId, 120) : null, turnId: j.turnId ? str(j.turnId, 120) : null,
    activityIds: Array.isArray(j.activityIds) ? j.activityIds.filter(x => typeof x === 'string' && /^act-[a-z0-9-]{4,80}$/.test(x)).slice(0, 20) : [],
    error: j.error ? str(j.error, 300) : null, delivered: ['spoken', 'board'].includes(j.delivered) ? j.delivered : null, seen: j.seen === true, offeredAgain: j.offeredAgain === true,
    restricted: j.restricted === true,
    // v6.8.7.4 (C1, the close): kept so the board and the probe can tell how a job ended and whether a turn held it.
    // Before, `why` was dropped here, so a "never mind" cancel read the same as any other (onit-b-jobs: 0 never-mind).
    ...(typeof j.why === 'string' && /^[a-z][a-z-]{1,39}$/.test(j.why) ? { why: j.why } : {}),
    ...(Number.isFinite(j.held) && j.held > 0 ? { held: Math.min(1000, Math.round(j.held)) } : {}),
    ...(j.released === true ? { released: true } : {}), ...(j.inTurn === true ? { inTurn: true } : {}), ...(j.turnOnly === true ? { turnOnly: true } : {}),
    // v6.8.7.4 (J1): why a queued job waits, so the probe reads what the card says (the line itself is `progress`).
    ...(JOB_WAIT_REASONS.includes(j.waitReason) ? { waitReason: j.waitReason } : {}) };
}

const invalid = (m) => Object.assign(new Error(m), { code: 'invalid' });
const str = (v, n = MAX_TEXT) => (typeof v === 'string' ? v : v == null ? '' : String(v)).slice(0, n);
const sha = (s) => createHash('sha256').update(s).digest('hex');

/** Free-text fields an entry may carry; everything else is a fixed label from a declared set. */
function validateEntry(e) {
  if (!e || typeof e !== 'object') throw invalid('An activity entry is an object.');
  if (typeof e.id !== 'string' || !/^act-[a-z0-9-]{4,80}$/.test(e.id)) throw invalid('An activity entry needs an act-… id.');
  if (typeof e.capabilityId !== 'string' || !e.capabilityId || e.capabilityId.length > 300) throw invalid('An activity entry needs its capability id.');
  if (!ACTIVITY_EFFECTS.includes(e.effect) && !recordedRead(e)) throw invalid(`effect must be one of ${ACTIVITY_EFFECTS.join(', ')}.`);
  if (!ACTIVITY_STATUSES.includes(e.status)) throw invalid(`status must be one of ${ACTIVITY_STATUSES.join(', ')}.`);
  if (e.money != null) throw invalid('money is reserved: no amounts in this build.');
  const refs = Array.isArray(e.globalLedgerRefs) ? e.globalLedgerRefs.filter(r => typeof r === 'string' && r.length <= 120).slice(0, 20) : [];
  if (refs.some(r => /\$|\d+\.\d{2}\b/.test(r))) throw invalid('globalLedgerRefs are receipt ids, never amounts.');
  return {
    id: e.id, createdAt: Number.isFinite(e.createdAt) ? Math.round(e.createdAt) : null,
    capabilityId: e.capabilityId, title: str(e.title, 200), method: str(e.method, 40), effect: e.effect, status: e.status, reason: str(e.reason, 400),
    why: { turnId: e.why?.turnId ? str(e.why.turnId, 120) : null, sessionId: e.why?.sessionId ? str(e.why.sessionId, 120) : null, paraphrase: str(e.why?.paraphrase, 200), requestedBy: str(e.why?.requestedBy, 40), origin: e.why?.origin ? str(e.why.origin, 60) : 'local' },
    where: { app: e.where?.app ? str(e.where.app, 40) : null, shortcut: e.where?.shortcut ? str(e.where.shortcut, 255) : null, module: e.where?.module ? str(e.where.module, 60) : null, merchant: null },
    approval: e.approval ? { policy: str(e.approval.policy, 20), by: str(e.approval.by, 80), at: Number.isFinite(e.approval.at) ? e.approval.at : null, what: str(e.approval.what, 300) } : null,
    inputs: str(e.inputs, 400),
    verification: { spec: e.verification?.spec ? str(e.verification.spec, 200) : null, channel: e.verification?.channel ? str(e.verification.channel, 20) : null },
    duplicateKey: e.duplicateKey ? str(e.duplicateKey, 80) : null,
    ...(typeof e.jobId === 'string' && /^job-[a-z0-9-]{4,80}$/.test(e.jobId) ? { jobId: e.jobId } : {}),   // v6.8.7.4 D4: the job this entry belongs to
    undo: e.undo ? { kind: str(e.undo.kind, 20), capabilityId: e.undo.capabilityId ? str(e.undo.capabilityId, 200) : null, instructions: e.undo.instructions ? str(e.undo.instructions, 300) : null, args: e.undo.args && typeof e.undo.args === 'object' ? JSON.parse(JSON.stringify(e.undo.args).slice(0, 600)) : null } : null,
    evidence: e.evidence && typeof e.evidence === 'object' ? JSON.parse(JSON.stringify(e.evidence).slice(0, 2000)) : null,
    money: null, globalLedgerRefs: refs,
  };
}

export function createActivityStore({ dir, now = () => Date.now() }) {
  const store = openStore(dir, 'activity', MIGRATIONS);
  const { db } = store;
  const journal = (op, data) => store.jsonl({ at: now(), op, ...data });
  const setting = (k, d) => { const r = db.prepare('SELECT value FROM settings WHERE key = ?').get(k); return r ? JSON.parse(r.value) : d; };
  const setSetting = (k, v) => db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, JSON.stringify(v));

  /** The entry's current view: the record plus its folded events (latest verification wins; history kept). */
  function fold(r) {
    if (!r) return null;
    const record = JSON.parse(r.record);
    const events = db.prepare('SELECT seq, at, kind, data FROM events WHERE entry_id = ? ORDER BY seq').all(r.id).map(e => ({ seq: e.seq, at: e.at, kind: e.kind, ...JSON.parse(e.data) }));
    const v = [...events].reverse().find(e => e.kind === 'verification');
    // v6.8.8.9 s6 (M1b): an uncertain entry closed later with its real outcome (a play read from the player afterwards) has it.
    const outcome = r.status === 'ran' ? v?.outcome ?? 'checking' : r.status === 'uncertain' && v ? v.outcome : null;
    return { ...record, createdAt: r.created_at, status: r.status, reason: r.reason, outcome, outcomeReason: v?.reason ?? null, evidenceRefs: v?.evidenceRefs ?? [], events };
  }

  function append(raw) {
    const e = validateEntry(raw);
    if (db.prepare('SELECT 1 FROM entries WHERE id = ?').get(e.id)) throw invalid('That activity entry already exists; entries are never edited.');
    const at = e.createdAt ?? now();
    db.prepare('INSERT INTO entries (id, created_at, capability_id, title, method, effect, status, reason, record, duplicate_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(e.id, at, e.capabilityId, e.title, e.method, e.effect, e.status, e.reason, JSON.stringify(e), e.duplicateKey);
    journal('append', { entry: { ...e, createdAt: at } });
    const count = db.prepare('SELECT COUNT(*) AS n FROM entries').get().n;
    if (count > MAX_ENTRIES) prune({ keep: MAX_ENTRIES });
    return fold(db.prepare('SELECT * FROM entries WHERE id = ?').get(e.id));
  }

  /** Append one event (a verification outcome, an undo, a note). The entry itself never changes. */
  function event(entryId, kind, data = {}) {
    if (!db.prepare('SELECT 1 FROM entries WHERE id = ?').get(entryId)) throw invalid('No such activity entry.');
    if (!['verification', 'undo', 'note'].includes(kind)) throw invalid('Event kind must be verification, undo or note.');
    const clean = kind === 'verification'
      ? (() => { if (!VERIFICATION_OUTCOMES.includes(data.outcome)) throw invalid(`outcome must be one of ${VERIFICATION_OUTCOMES.join(', ')}.`); return { outcome: data.outcome, reason: str(data.reason, 300), evidenceRefs: Array.isArray(data.evidenceRefs) ? data.evidenceRefs.map(x => str(x, 200)).slice(0, 10) : [], attempt: Number.isInteger(data.attempt) ? data.attempt : null, basis: data.basis === 'model-judged' ? 'model-judged' : 'deterministic' }; })()
      : { text: str(data.text, 300), ...(data.memoryId ? { memoryId: str(data.memoryId, 80) } : {}) };
    const at = now();
    db.prepare('INSERT INTO events (entry_id, at, kind, data) VALUES (?, ?, ?, ?)').run(entryId, at, kind, JSON.stringify(clean));
    journal('event', { entryId, kind, data: clean });
    return fold(db.prepare('SELECT * FROM entries WHERE id = ?').get(entryId));
  }

  const get = (id) => fold(db.prepare('SELECT * FROM entries WHERE id = ?').get(String(id)));
  function list({ limit = 200, effect = null, outcome = null, since = null } = {}) {
    retain();
    const rows = db.prepare(`SELECT * FROM entries WHERE (? IS NULL OR effect = ?) AND (? IS NULL OR created_at >= ?) ORDER BY created_at DESC, id DESC LIMIT ?`)
      .all(effect, effect, since, since, Math.max(1, Math.min(Number(limit) || 200, 2000)));
    const out = rows.map(fold);
    return outcome ? out.filter(e => (e.outcome ?? e.status) === outcome) : out;
  }

  /** The duplicate guard's local lookup: the newest entry that RAN with the same capability and key inside the window,
   *  whose current outcome is verified, unverified or still being checked (a failed one does not block a retry). */
  function duplicate(capabilityId, key, windowMs) {
    if (!key) return null;
    const since = now() - Math.max(0, Math.min(Number(windowMs) || 0, 400 * 86400000));
    const rows = db.prepare("SELECT * FROM entries WHERE capability_id = ? AND duplicate_key = ? AND status = 'ran' AND created_at >= ? ORDER BY created_at DESC LIMIT 5").all(String(capabilityId), String(key), since);
    for (const r of rows) { const e = fold(r); if (['verified', 'unverified', 'checking', 'needs-owner-look'].includes(e.outcome)) return { id: e.id, at: e.createdAt, title: e.title, outcome: e.outcome }; }
    return null;
  }

  /** Is this entry's current outcome verified? (the memory store's guard for tai-verified memories) */
  const isVerified = (id) => get(id)?.outcome === 'verified';

  function retention() { return setting('retention', 'forever'); }
  function setRetention(choice) {
    if (!Object.prototype.hasOwnProperty.call(RETENTION_CHOICES, choice)) throw invalid('Retention is 90-days, 1-year or forever.');
    setSetting('retention', choice); journal('retention', { choice }); retain(); return { retention: choice };
  }
  function retain() {
    const days = RETENTION_CHOICES[retention()];
    if (days == null) return 0;
    return prune({ olderThan: now() - days * 86400000, reason: `retention ${retention()}` });
  }
  function prune({ olderThan = null, keep = null, ids = null, reason = 'owner' } = {}) {
    let victims = [];
    if (Array.isArray(ids)) victims = ids.map(String).filter(id => db.prepare('SELECT 1 FROM entries WHERE id = ?').get(id));
    else if (olderThan != null) victims = db.prepare('SELECT id FROM entries WHERE created_at < ?').all(olderThan).map(r => r.id);
    else if (keep != null) victims = db.prepare('SELECT id FROM entries ORDER BY created_at DESC LIMIT -1 OFFSET ?').all(keep).map(r => r.id);
    for (const id of victims) { db.prepare('DELETE FROM events WHERE entry_id = ?').run(id); db.prepare('DELETE FROM entries WHERE id = ?').run(id); }
    if (victims.length) journal('delete', { count: victims.length, idsHash: sha(victims.join(',')).slice(0, 16), reason });
    return victims.length;
  }
  /** Explicit owner deletion (the UI confirms first). */
  const remove = (ids) => ({ deleted: prune({ ids: Array.isArray(ids) ? ids.slice(0, 5000) : [], reason: 'owner' }) });

  const CSV_COLUMNS = ['id', 'createdAt', 'capabilityId', 'title', 'effect', 'status', 'outcome', 'why', 'approval', 'inputs', 'undo', 'globalLedgerRefs'];
  const csvCell = (v) => { const s = v == null ? '' : typeof v === 'string' ? v : JSON.stringify(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  function exportAll(format = 'json') {
    const entries = list({ limit: 2000 });
    if (format === 'csv') return [CSV_COLUMNS.join(','), ...entries.map(e => CSV_COLUMNS.map(c => csvCell(c === 'createdAt' ? new Date(e.createdAt).toISOString() : c === 'why' ? e.why?.paraphrase : c === 'approval' ? (e.approval ? `${e.approval.policy} · ${e.approval.by}` : '') : c === 'undo' ? (e.undo?.kind ?? '') : c === 'globalLedgerRefs' ? (e.globalLedgerRefs ?? []).join(' ') : e[c])).join(','))].join('\n') + '\n';
    return { schema: 'locai-tai-activity-v1', exportedAt: now(), retention: retention(), note: 'TIA’s actions. Model costs are in the Global Ledger; entries link to its receipts and never copy amounts.', entries };
  }
  function status() {
    const n = db.prepare('SELECT COUNT(*) AS n FROM entries').get().n;
    const byEffect = Object.fromEntries(db.prepare('SELECT effect, COUNT(*) AS n FROM entries GROUP BY effect').all().map(r => [r.effect, r.n]));
    return { entries: n, byEffect, retention: retention(), path: store.path, journal: store.jsonlPath };
  }

  // ── v6.8.7.4 D4: jobs ──
  const jobRow = (r) => (r ? { ...JSON.parse(r.record), createdAt: r.created_at, updatedAt: r.updated_at } : null);
  /** Create or update a job (the row is the job's current state; its history is the journal). */
  function jobPut(raw) {
    const j = validateJob(raw), at = now();
    const had = db.prepare('SELECT created_at FROM jobs WHERE id = ?').get(j.id);
    const created = had?.created_at ?? j.createdAt ?? at;
    db.prepare('INSERT INTO jobs (id, created_at, updated_at, kind, state, origin, heavy, record) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET updated_at = excluded.updated_at, state = excluded.state, record = excluded.record')
      .run(j.id, created, at, j.kind, j.state, j.origin, j.heavy ? 1 : 0, JSON.stringify({ ...j, createdAt: created }));
    journal('job', { id: j.id, kind: j.kind, state: j.state, origin: j.origin, heavy: j.heavy });   // no title, progress or result in the journal
    if (!had) { const n = db.prepare('SELECT COUNT(*) AS n FROM jobs').get().n; if (n > MAX_JOBS) db.prepare('DELETE FROM jobs WHERE id IN (SELECT id FROM jobs ORDER BY created_at DESC LIMIT -1 OFFSET ?)').run(MAX_JOBS); }
    return jobRow(db.prepare('SELECT * FROM jobs WHERE id = ?').get(j.id));
  }
  const jobGet = (id) => jobRow(db.prepare('SELECT * FROM jobs WHERE id = ?').get(String(id)));
  function jobList({ limit = 100, open = false } = {}) {
    db.prepare("DELETE FROM jobs WHERE created_at < ? AND state IN ('done', 'failed', 'cancelled')").run(now() - JOB_KEEP_DAYS * 86400000);
    const rows = open ? db.prepare("SELECT * FROM jobs WHERE state IN ('queued', 'running', 'waiting-on-you') ORDER BY created_at DESC LIMIT ?").all(Math.max(1, Math.min(Number(limit) || 100, 500)))
      : db.prepare('SELECT * FROM jobs ORDER BY created_at DESC LIMIT ?').all(Math.max(1, Math.min(Number(limit) || 100, 500)));
    return rows.map(jobRow);
  }
  /** After a launcher restart nothing that was queued or running is still running. A job Ty asked for is offered again on
   *  the board (waiting on him, never re-run silently); the heartbeat's and automations' simply end as cancelled. */
  function jobRecover() {
    const stale = db.prepare("SELECT * FROM jobs WHERE state IN ('queued', 'running')").all().map(jobRow);
    for (const j of stale) {
      const mine = j.origin === 'conversation';
      jobPut({ ...j, state: mine ? 'waiting-on-you' : 'cancelled', progress: mine ? 'LocAI restarted before this finished. Run it again?' : 'LocAI restarted before this finished.', offeredAgain: mine, endedAt: mine ? null : now(), seen: false });
    }
    return stale.length;
  }
  const recoveredJobs = jobRecover();

  async function handle(url, req, json) {
    const isGet = req.method === 'GET';
    const g = guardRequest(req, { mutating: !isGet });
    if (!g.ok) { json(g.code, { error: g.error }); return true; }
    const p = url.pathname.slice('/tai/activity/'.length);
    try {
      if (isGet) {
        if (p === 'status') { json(200, status()); return true; }
        if (p === 'list') { json(200, { entries: list({ limit: url.searchParams.get('limit'), effect: url.searchParams.get('effect'), outcome: url.searchParams.get('outcome') }) }); return true; }
        if (p === 'entry') { const e = get(url.searchParams.get('id') ?? ''); json(e ? 200 : 404, e ? { entry: e } : { error: 'No such activity entry.' }); return true; }
        if (p === 'jobs') { json(200, { jobs: jobList({ limit: url.searchParams.get('limit'), open: url.searchParams.get('open') === '1' }), recoveredAtStart: recoveredJobs }); return true; }
        if (p === 'job') { const j = jobGet(url.searchParams.get('id') ?? ''); json(j ? 200 : 404, j ? { job: j } : { error: 'No such job.' }); return true; }
        if (p === 'export') { const f = url.searchParams.get('format') === 'csv' ? 'csv' : 'json'; json(200, f === 'csv' ? { csv: exportAll('csv') } : exportAll('json')); return true; }
        json(404, { error: 'unknown activity route' }); return true;
      }
      const { body, error } = await readBoundedJson(req, 256 * 1024);
      if (error) { json(400, { error: 'Bad or oversized request.' }); return true; }
      if (p === 'job') { json(200, { job: jobPut(body?.job) }); return true; }
      if (p === 'append') { json(200, { entry: append(body?.entry) }); return true; }
      if (p === 'event') { json(200, { entry: event(String(body?.entryId ?? ''), String(body?.kind ?? ''), body?.data ?? {}) }); return true; }
      if (p === 'duplicate') { json(200, { match: duplicate(body?.capabilityId, body?.key, body?.windowMs) }); return true; }
      if (p === 'retention') { json(200, setRetention(String(body?.retention ?? ''))); return true; }
      if (p === 'delete') { json(200, remove(body?.ids)); return true; }
      json(404, { error: 'unknown activity route' }); return true;
    } catch (e) { json(e.code === 'invalid' ? 422 : 500, { error: String(e?.message ?? e), code: e.code ?? 'error' }); return true; }
  }

  return { handle, jobPut, jobGet, jobList, jobRecover, append, event, get, list, duplicate, isVerified, retention, setRetention, remove, exportAll, status, close: () => store.close(), path: store.path, jsonlPath: store.jsonlPath };
}

export const activityDirFor = (selfRoot) => join(selfRoot, '.locai', 'tai', 'activity');
