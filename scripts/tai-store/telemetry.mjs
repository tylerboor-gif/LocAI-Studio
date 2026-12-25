// ── scripts/tai-store/telemetry.mjs (v6.8.5 M4) — TAI's measured record, on this Mac only ──
//
// One record per TAI turn (every mode), benchmark runs, Apple-probe runs, and the environment fingerprints they
// point at. Full prompt and response text is kept locally only (owner decision D22); raw audio and unaddressed
// ambient speech never reach this store (the browser never sends them, and the store refuses an `audio` field).
//
//   POST /tai/telemetry/turns        {records:[…≤100]}  batched upsert (an outcome update re-sends the record)
//   GET  /tai/telemetry/turns        ?limit=50&mode=
//   GET  /tai/telemetry/summary      Intelligence panel over the last 50 turns (+ control-mode medians)
//   GET  /tai/telemetry/feels-fast   ?days=7  end of speech to first sound, replies never heard, named waits (v6.8.7.4)
//   POST /tai/telemetry/fingerprint  {fingerprint}       → {id}
//   POST /tai/telemetry/bench        {run}               a benchmark or probe run
//   GET  /tai/telemetry/bench        ?suite=&limit=
//   GET  /tai/telemetry/export       ?kind=turns|bench|checkup&format=json|csv
//   POST /tai/telemetry/clear        {kind:'bench'|'turns'|'all'}
//   GET|POST /tai/telemetry/retention {days}
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpus, totalmem } from 'node:os';
import { join } from 'node:path';
import { guardRequest, readBoundedJson } from '../locai-local-services.mjs';
import { openStore, tx } from './sqlite.mjs';
import { targetMeasures, unheardOf, replacedBeforeSoundOf, UNHEARD_REASONS as REASONS, TARGETS, RULES, hadAck } from './turn-measures.mjs';

const MIGRATIONS = [
  (db) => db.exec(`
    CREATE TABLE turns (id TEXT PRIMARY KEY, session_id TEXT NOT NULL, mode TEXT NOT NULL, at INTEGER NOT NULL, answered_by TEXT, fingerprint_id TEXT, record TEXT NOT NULL);
    CREATE INDEX turns_at ON turns(at);
    CREATE TABLE fingerprints (id TEXT PRIMARY KEY, at INTEGER NOT NULL, os_build TEXT, json TEXT NOT NULL);
    CREATE TABLE bench (id TEXT PRIMARY KEY, kind TEXT NOT NULL, suite_id TEXT NOT NULL, suite_hash TEXT, at INTEGER NOT NULL, fingerprint_id TEXT, json TEXT NOT NULL);
    CREATE INDEX bench_at ON bench(at);
    CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `),
  // v6.8.5 M5 — decision records, routing rules (owner pins and adaptation demotions), and every rule change.
  (db) => db.exec(`
    CREATE TABLE decisions (id TEXT PRIMARY KEY, at INTEGER NOT NULL, kind TEXT NOT NULL, turn_id TEXT, json TEXT NOT NULL);
    CREATE INDEX decisions_at ON decisions(at);
    CREATE TABLE routing_rules (intent TEXT PRIMARY KEY, pin TEXT, demoted INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, reason TEXT);
    CREATE TABLE rule_changes (id TEXT PRIMARY KEY, at INTEGER NOT NULL, intent TEXT NOT NULL, change TEXT NOT NULL, by TEXT NOT NULL, reason TEXT NOT NULL, evidence TEXT);
    CREATE INDEX rule_changes_at ON rule_changes(at);
  `),
  // v6.8.7.2 D10 — resource samples: one per model turn and per evaluation run (live samples are never stored). LocAI's
  // own processes and system totals only; no other app is named. Same retention as turns.
  (db) => db.exec(`
    CREATE TABLE samples (id TEXT PRIMARY KEY, at INTEGER NOT NULL, source TEXT NOT NULL, json TEXT NOT NULL);
    CREATE INDEX samples_at ON samples(at);
    CREATE INDEX bench_kind_at ON bench(kind, at);
  `),
];
/** v6.8.7.2 D10: the bench table's kinds. `evaluation` is a check-up run (Apple's Evaluations or LocAI's own checker). */
// v6.8.8.3 Gate A: `evaluation-failure` = a check-up step that failed, kept with its error (before, a failed step left no record).
// v6.8.8.6 session 6C (K5): `evaluation-not-run` = a check-up step that could not run (the model did not answer), kept with
// its line and its failed calls in numbers and codes; it is never scored as wrong.
export const BENCH_KINDS = Object.freeze(['benchmark', 'probe', 'micro-bench', 'perf', 'evaluation', 'evaluation-failure', 'evaluation-not-run']);
/** v6.8.8.2 Gate C (C8d): the Desk Lab's record suites, listed once per session in the unfiltered bench list. */
export const DESK_SUITES = Object.freeze(['hands-workspace', 'hands-native']);
export const DESK_SESSIONS_LISTED = 20;
// v6.8.7.4 D0: `desk-lab` is one reading every five seconds while the Desk Lab runs (with its analysis rate).
const SAMPLE_SOURCES = new Set(['turn', 'evaluation', 'probe', 'desk-lab']);
const PRESSURES = new Set(['normal', 'warning', 'critical', 'unknown']);
const THERMALS = new Set(['nominal', 'fair', 'serious', 'critical', 'unknown']);
// v6.8.7.3 Gate 0: where available memory and a process's memory figure came from (scripts/tai-native/health.mjs).
const AVAILABLE_BASES = new Set(['vm_stat', 'os']);
const MEMORY_BASES = new Set(['footprint-top', 'footprint-vmmap', 'rss']);
/** Adaptation defaults: visible and editable (POST /tai/telemetry/thresholds), never buried constants. */
export const DEFAULT_THRESHOLDS = Object.freeze({ minSamples: 10, demoteRate: 0.3, windowTurns: 50 });
const MAX_RECORD_BYTES = 256 * 1024;
const median = (xs) => { const a = xs.filter((x) => Number.isFinite(x)).sort((p, q) => p - q); if (!a.length) return null; const m = a.length >> 1; return a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2); };
const firstWordMs = (r) => { const s = r.stages ?? {}; const start = s.transcriptFinal ?? s.routeStart ?? s.turnStart; const end = s.firstAudioOut ?? s.brainFirstToken; return Number.isFinite(start) && Number.isFinite(end) ? end - start : null; };
/** v6.8.7.4 D0: the worst tenth (nearest-rank 90th percentile); null with no samples. */
export const worstTenth = (xs) => { const a = xs.filter((x) => Number.isFinite(x)).sort((p, q) => p - q); return a.length ? a[Math.min(a.length - 1, Math.ceil(a.length * 0.9) - 1)] : null; };
/** v6.8.7.4 D0: end of speech (or a typed send) to the first sound of the reply: the acknowledgment if one played first. */
const soundMs = (r) => { const s = r.stages ?? {}; const start = s.speechEnd ?? s.transcriptFinal; const ends = [s.ackOut, s.firstAudioOut].filter((x) => Number.isFinite(x)); const end = ends.length ? Math.min(...ends) : null; return Number.isFinite(start) && end != null && end >= start ? end - start : null; };
/** v6.8.7.4 D0: timed and named, but not part of "what he waited for before routing": the routing decision itself, and
 *  steps that answer the turn themselves (a follow-up from web pages already read). */
/** v6.8.8.9 s5 (0.4): the local model a turn record belongs to: its `localModel` key; a turn the local seat answered with no
 *  key (before keys existed) is Qwen's, the default profile; null for any other turn (the private cloud in the deep seat,
 *  Cloud Pro, the paid brain, Apple). The record's field names (`qwen.ttftMs` and the rest) stay, so old exports still read. */
export const LEGACY_LOCAL_KEY = 'qwen3.5-4b';
export function localKeyOf(rec) {
  if (typeof rec?.localModel === 'string' && /^[a-z0-9][a-z0-9._-]{0,40}$/.test(rec.localModel)) return rec.localModel;
  const local = rec?.answeredBy === 'qwen' || rec?.answeredBy === 'apple-then-qwen';
  const db = rec?.route?.deepBrain;
  return local && (db == null || db === 'qwen') && rec?.mode !== 'apple-intelligence' && rec?.qwen ? LEGACY_LOCAL_KEY : null;
}
/** v6.8.8.9 s9 (B3) [Ty, 12-18: labels follow who answered]: who answered a turn record, as the one list's brain id, built as
 *  src/utils/tai/brains/brainList.ts brainOfRecord builds it: the realtime voices by mode, Apple, the paid model
 *  (`paid:<model>`), the private cloud, Cloud Pro, the local model (`local:<key>`); null when no brain answered. The turns
 *  CSV's `whoAnswered` column; `answeredBy` stays the stored value (it reads "qwen" for every deep-seat turn). Pure. */
export function brainIdOf(rec) {
  const mode = String(rec?.mode ?? '');
  if (mode === 'xai-realtime') return 'grok-realtime';
  if (mode === 'gemini-live-free' || mode === 'gemini-live-paid') return 'gemini-live';
  if (mode === 'openai-live') return 'openai-live';
  const by = rec?.answeredBy, route = rec?.route ?? null, deep = route?.deepBrain;
  if (by === 'none' || by == null) return null;
  if (by === 'apple') return 'apple';
  if (deep === 'paid') { const m = route?.paidModel ?? route?.paidSpend?.model; return typeof m === 'string' && m ? `paid:${m}` : 'paid'; }
  if (deep === 'pcc') return 'pcc';
  if (deep === 'cloud-pro') return 'cloud-pro';
  const local = localKeyOf(rec);
  if (local) return `local:${local}`;
  return by === 'pcc' ? 'pcc' : null;
}
const NOT_A_WAIT_BEFORE = new Set(['routing-decision', 'web-follow-up', 'end-of-speech-delay']);
/** v6.8.7.4 D0: why a reply was not heard (src/utils/tai/telemetry/types.ts UnheardReason; Gate 1 adds
 *  `replaced-before-sound` and `late-revision`). The words and the headline rule live in turn-measures.mjs. */
export const UNHEARD_REASONS = new Set(REASONS);

export function createTelemetryStore({ dir, selfRoot = process.cwd(), now = () => Date.now(),
  /* v6.8.8.2 D4/D7: what the sleep pass learned for the router (the lessons slice, the recall fit), read with the rules. */
  routerExtras = () => ({}) }) {
  let commit = null;
  const environment = () => {
    if (commit === null) { try { commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: selfRoot, encoding: 'utf8', timeout: 5000 }).trim(); } catch { commit = 'Unknown'; } }
    return { locaiCommit: commit, node: process.version, cpu: cpus()[0]?.model ?? 'Unknown', totalMemBytes: totalmem() };
  };
  const store = openStore(dir, 'telemetry', MIGRATIONS);
  const { db } = store;
  const setting = (k, fallback) => { const r = db.prepare('SELECT value FROM settings WHERE key = ?').get(k); return r ? JSON.parse(r.value) : fallback; };
  const setSetting = (k, v) => db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, JSON.stringify(v));
  function prune() {
    const days = setting('retentionDays', 90);
    const cutoff = now() - days * 86400000;
    db.prepare('DELETE FROM turns WHERE at < ?').run(cutoff);
    db.prepare("DELETE FROM bench WHERE at < ? AND kind = 'probe'").run(cutoff);
    // v6.8.6.4 Gate 4 (D03): routing decision records carry the turn's raw text, so they follow the same retention.
    db.prepare('DELETE FROM decisions WHERE at < ?').run(cutoff);
    db.prepare('DELETE FROM samples WHERE at < ?').run(cutoff);   // v6.8.7.2 D10
  }
  prune();
  let lastPrune = now();

  function validRecord(r) {
    if (!r || typeof r !== 'object' || Array.isArray(r)) return 'record must be an object';
    if (typeof r.turnId !== 'string' || !r.turnId || r.turnId.length > 120) return 'turnId required';
    if (typeof r.sessionId !== 'string' || !r.sessionId) return 'sessionId required';
    if (typeof r.mode !== 'string' || !r.mode) return 'mode required';
    if ('audio' in r || 'rawAudio' in r) return 'raw audio is never stored';
    if (r.ambient && r.ambient.addressed !== true) return 'unaddressed ambient speech is never stored';
    if (Buffer.byteLength(JSON.stringify(r)) > MAX_RECORD_BYTES) return 'record exceeds 256 KiB';
    return null;
  }
  function putTurns(records) {
    if (!Array.isArray(records) || records.length > 100) throw Object.assign(new Error('Send 1–100 records.'), { code: 'invalid' });
    const problems = records.map(validRecord).filter(Boolean);
    if (problems.length) throw Object.assign(new Error(`Refused: ${problems[0]}`), { code: 'invalid' });
    const adaptIntents = records.filter((r) => r.answeredBy === 'apple' && r.route?.intent).map((r) => r.route.intent);
    const up = db.prepare('INSERT INTO turns(id,session_id,mode,at,answered_by,fingerprint_id,record) VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET answered_by=excluded.answered_by, fingerprint_id=excluded.fingerprint_id, record=excluded.record');
    // v6.8.6.5 Gate 4d (R64-05): a record made before the owner's last clear is never stored after it (a late or retried batch).
    const since = setting('clearedAt:turns', 0);
    const fresh = records.filter((r) => !(Number(r.at) < since));
    tx(db, () => { for (const r of fresh) up.run(r.turnId, r.sessionId, r.mode, Number(r.at) || now(), r.answeredBy ?? null, r.fingerprintId ?? null, JSON.stringify(r)); });
    const adaptations = adaptIntents.length && fresh.length ? adapt(adaptIntents) : [];
    return { stored: fresh.length, refusedAsCleared: records.length - fresh.length, adaptations };
  }
  const turns = ({ limit = 50, mode = null } = {}) => (mode
    ? db.prepare('SELECT record FROM turns WHERE mode = ? ORDER BY at DESC LIMIT ?').all(mode, Math.min(1000, limit))
    : db.prepare('SELECT record FROM turns ORDER BY at DESC LIMIT ?').all(Math.min(1000, limit))).map((r) => JSON.parse(r.record));

  /** v6.8.8.8 s2 (S2): the records of these turns, and the first record of each of their conversations (when the
   *  conversation started decides whether it was a test run: scripts/tai-store/testRun.mjs). At most 500 ids. */
  function turnsWithConversations(ids) {
    const want = [...new Set((Array.isArray(ids) ? ids : []).filter((x) => typeof x === 'string' && x).map((x) => x.slice(0, 120)))].slice(0, 500);
    if (!want.length) return [];
    const marks = want.map(() => '?').join(',');
    const own = db.prepare(`SELECT record, session_id FROM turns WHERE id IN (${marks})`).all(...want);
    const sessions = [...new Set(own.map((r) => r.session_id))].slice(0, 500);
    const firsts = sessions.length ? db.prepare(`SELECT t.record FROM turns t WHERE t.session_id IN (${sessions.map(() => '?').join(',')}) AND t.at = (SELECT MIN(u.at) FROM turns u WHERE u.session_id = t.session_id)`).all(...sessions) : [];
    return [...own, ...firsts].map((r) => JSON.parse(r.record));
  }

  /** "Is Apple Intelligence helping Qwen right now, and by how much?" over the last 50 turns. */
  function summary() {
    const last = turns({ limit: 50 });
    const n = last.length;
    const by = (k) => last.filter((r) => r.answeredBy === k).length;
    const firstWordByMode = {};
    for (const r of last) { const ms = firstWordMs(r); if (ms != null) (firstWordByMode[r.mode] ??= []).push(ms); }
    const reask = {};
    for (const r of last) { const k = r.answeredBy ?? 'none'; reask[k] ??= { n: 0, reasked: 0 }; reask[k].n++; if (r.outcome?.reaskedWithin30s) reask[k].reasked++; }
    // Control medians: the qwen-local control's own measured first-word time (all retained control turns).
    const control = db.prepare("SELECT record FROM turns WHERE mode = 'qwen-local' ORDER BY at DESC LIMIT 200").all().map((x) => JSON.parse(x.record));
    const controlMedian = median(control.map(firstWordMs));
    const appleAnswered = last.filter((r) => r.answeredBy === 'apple' && r.mode === 'qwen-apple');
    const appleFirstWords = appleAnswered.map(firstWordMs).filter((x) => x != null);
    const savedPerTurn = controlMedian != null && appleFirstWords.length ? controlMedian - median(appleFirstWords) : null;
    return {
      window: n, generatedAt: now(),
      shareAnsweredByApple: n ? by('apple') / n : null,
      shareAssisted: n ? last.filter((r) => (r.assists ?? []).length > 0).length / n : null,
      medianRouteMs: median(last.map((r) => r.route?.routeMs)),
      medianFirstWordMsByMode: Object.fromEntries(Object.entries(firstWordByMode).map(([m, xs]) => [m, { medianMs: median(xs), n: xs.length }])),
      reaskRateByAnswerer: Object.fromEntries(Object.entries(reask).map(([k, v]) => [k, { rate: v.n ? v.reasked / v.n : null, n: v.n }])),
      estimatedQwenTimeSaved: savedPerTurn == null ? { label: 'estimate', value: null, reason: controlMedian == null ? 'No measured control (Qwen + Apple voice) turns yet.' : 'No Apple-answered hybrid turns yet.', controlN: control.length, appleN: appleFirstWords.length }
        : { label: 'estimate', perTurnMs: savedPerTurn, totalMs: savedPerTurn * appleFirstWords.length, controlMedianMs: controlMedian, appleMedianMs: median(appleFirstWords), controlN: control.filter((r) => firstWordMs(r) != null).length, appleN: appleFirstWords.length,
          basis: "Control-mode median first-word time minus Apple-answered hybrid median, times Apple-answered turns. An estimate, not a measurement of what Qwen would have done on those exact turns." },
    };
  }

  /** v6.8.7.2 D10 — raw aggregates for the TAI's models lens (`GET /tai/insights/summary?range=`). No verdicts here:
   *  the browser turns these into words with insights/verdicts.ts. Range: today | 7d | 30d. Each per-turn speed point
   *  carries model, mode and macOS build so "your normal" compares like with like. */
  const RANGES = { today: 0, '7d': 7, '30d': 30 };
  function insightsSummary({ range = '7d' } = {}) {
    const r = Object.hasOwn(RANGES, range) ? range : '7d';
    const t = now();
    const since = r === 'today' ? new Date(new Date(t).setHours(0, 0, 0, 0)).getTime() : t - RANGES[r] * 86_400_000;
    const normalSince = Math.min(since, t - 14 * 86_400_000);   // "your normal" always looks back 14 days
    const osOf = new Map(db.prepare('SELECT id, os_build FROM fingerprints').all().map((x) => [x.id, x.os_build]));
    const rows = db.prepare('SELECT record FROM turns WHERE at >= ? ORDER BY at ASC LIMIT 5000').all(normalSince).map((x) => JSON.parse(x.record));
    const modelOf = (rec) => (rec.answeredBy === 'apple' ? 'apple' : rec.answeredBy === 'qwen' || rec.answeredBy === 'apple-then-qwen' ? 'qwen' : null);
    /* v6.8.7.5 Gate 10 item 5 — reading and writing speed per model (tokens a second), from the same turn receipts, for
       Decision Lab › Governor › Candidates. Qwen: reading = prompt tokens it actually read (minus the prefix cache) over
       its prompt-read time; writing = its own generation rate. Apple: no prompt token count is reported, so reading is
       not measured; writing = estimated output tokens over the time after first words (an estimate). */
    const blank = () => ({ turns: 0, lastUsed: null, firstWordsMs: [], wordsPerSecond: [], wholeTurnMs: [], readingTokensPerSecond: [], writingTokensPerSecond: [] });
    const models = { apple: blank(), qwen: blank() };
    /* v6.8.8.9 s5 (0.4) [Ty, 12-17: wherever Qwen is measured or shown, Gemma is measured and shown apart]: the local seat's
       numbers per local model. `models.qwen` stays the deep seat as a whole (old readers); `localModels` holds one series per
       profile key. A record with no key that a local model answered is Qwen's (only Qwen existed). */
    const localModels = {};
    const routing = { apple: 0, appleAssisted: 0, qwen: 0, web: 0, cloud: 0, none: 0, deepPcc: 0, deepApple: 0 };   // v6.8.8.2 Gate B: deepPcc counts the deep seat's private-cloud turns inside qwen/appleAssisted/web; after Gate B (B7): deepApple, Apple on device in the deep seat
    let inRange = 0;
    const byIntent = {};
    for (const rec of rows) {
      const m = modelOf(rec);
      const point = (value) => ({ value, at: rec.at, model: m, mode: rec.mode, macosBuild: osOf.get(rec.fingerprintId) ?? 'unknown' });
      const lk = localKeyOf(rec), lm = lk ? (localModels[lk] ??= blank()) : null;
      if (lm) {
        const fw = firstWordMs(rec); if (fw != null && fw >= 0) lm.firstWordsMs.push(point(fw));
        const q = rec.qwen, round1 = (x) => Math.round(x * 10) / 10, read = (q?.promptTokens ?? 0) - (q?.cachedPromptTokens ?? 0);
        if (q && Number.isFinite(q.promptReadMs) && q.promptReadMs > 0 && read > 0) lm.readingTokensPerSecond.push(point(round1(read / (q.promptReadMs / 1000))));
        if (q && Number.isFinite(q.tokensPerSecond) && q.tokensPerSecond > 0) lm.writingTokensPerSecond.push(point(round1(q.tokensPerSecond)));
        if (q && Number.isFinite(q.tokensPerSecond) && q.tokensPerSecond > 0) lm.wordsPerSecond.push({ ...point(Math.round(q.tokensPerSecond * 0.75 * 10) / 10), estimate: true });
        const st = rec.stages ?? {}, from = st.transcriptFinal ?? st.routeStart ?? st.turnStart;
        if (Number.isFinite(from) && Number.isFinite(st.turnEnd) && st.turnEnd >= from) lm.wholeTurnMs.push(point(st.turnEnd - from));
        if (rec.at >= since) { lm.turns++; lm.lastUsed = rec.at; }
      }
      if (m) {
        const fw = firstWordMs(rec); if (fw != null && fw >= 0) models[m].firstWordsMs.push(point(fw));
        const s = rec.stages ?? {}; const start = s.transcriptFinal ?? s.routeStart ?? s.turnStart;
        if (Number.isFinite(start) && Number.isFinite(s.turnEnd) && s.turnEnd >= start) models[m].wholeTurnMs.push(point(s.turnEnd - start));
        const tps = m === 'qwen' ? rec.qwen?.tokensPerSecond : rec.apple?.tokensPerSecond;
        if (Number.isFinite(tps) && tps > 0) models[m].wordsPerSecond.push({ ...point(Math.round(tps * 0.75 * 10) / 10), estimate: true });
        const q = rec.qwen, a = rec.apple, round1 = (x) => Math.round(x * 10) / 10;
        if (m === 'qwen' && q) {
          const read = (q.promptTokens ?? 0) - (q.cachedPromptTokens ?? 0);
          if (Number.isFinite(q.promptReadMs) && q.promptReadMs > 0 && read > 0) models.qwen.readingTokensPerSecond.push(point(round1(read / (q.promptReadMs / 1000))));
          if (Number.isFinite(q.tokensPerSecond) && q.tokensPerSecond > 0) models.qwen.writingTokensPerSecond.push(point(round1(q.tokensPerSecond)));
        }
        if (m === 'apple' && a && Number.isFinite(a.ttftMs) && Number.isFinite(a.totalMs) && a.totalMs > a.ttftMs && a.estTokens > 0)
          models.apple.writingTokensPerSecond.push({ ...point(round1(a.estTokens / ((a.totalMs - a.ttftMs) / 1000))), estimate: true });
      }
      if (rec.at < since) continue;
      inRange++;
      const intent = typeof rec.route?.intent === 'string' ? rec.route.intent : 'unknown';
      const b = (byIntent[intent] ??= { n: 0, apple: 0, qwen: 0, web: 0, cloud: 0, reasked: 0, rated: 0, ratingSum: 0, interact: 0 });
      b.n++; if (m) b[m]++; if (rec.answeredBy === 'cloud') b.cloud++; if (intent === 'web') b.web++; if (intent === 'browser-interact') b.interact++;
      if (rec.outcome?.reaskedWithin30s) b.reasked++;
      if (Number.isFinite(rec.outcome?.ownerRating)) { b.rated++; b.ratingSum += rec.outcome.ownerRating; }
      if (m) { models[m].turns++; models[m].lastUsed = rec.at; }
      if (rec.route?.deepBrain === 'pcc' && m === 'qwen') routing.deepPcc++;
      if (rec.route?.deepBrain === 'apple' && m === 'qwen') routing.deepApple++;   // v6.8.8.2 B7
      if (rec.answeredBy === 'cloud') routing.cloud++;
      else if (rec.route?.intent === 'web') routing.web++;
      else if (rec.answeredBy === 'apple') routing.apple++;
      else if (m === 'qwen' && (rec.assists ?? []).length) routing.appleAssisted++;
      else if (m === 'qwen') routing.qwen++;
      else routing.none++;
    }
    const evals = benchByKind({ kind: 'evaluation', limit: 1000 });
    const skills = {};
    for (const run of evals) {
      const k = `${run.suiteId}|${run.subject}`;
      (skills[k] ??= { skillId: run.suiteId, subject: run.subject, runs: [] }).runs.push({ runId: run.runId, at: run.at, size: run.size, engine: run.engine, judge: run.judge ?? null,
        samples: run.summary?.samples ?? 0, passed: run.summary?.passed ?? 0, graded: run.summary?.graded ?? {}, metrics: run.summary?.metrics ?? null, osBuild: run.fingerprint?.macOS?.build ?? null,
        failures: (run.samples ?? []).filter((x) => x && x.pass === false).slice(0, 20),
        /* v6.8.8.9 s6 (0b.6, session 5's 0.4): which local model a local run measured (absent: Qwen's, the only one then) */
        ...(run.subject === 'qwen' && typeof run.localModel === 'string' && /^[a-z0-9][a-z0-9._-]{0,40}$/.test(run.localModel) ? { localModel: run.localModel } : {}) });
    }
    const latest = evals[0] ?? null;
    const lastCheckup = latest ? (() => {
      const inRun = evals.filter((x) => x.runId === latest.runId);
      const graded = {};
      for (const x of inRun) for (const [g, n] of Object.entries(x.summary?.graded ?? {})) graded[g] = (graded[g] ?? 0) + n;
      return { runId: latest.runId, at: latest.at, size: latest.size, osBuild: latest.fingerprint?.macOS?.build ?? null, graded, skills: inRun.length };
    })() : null;
    return { generatedAt: t, range: r, since, turns: inRange, models, localModels, routing, byIntent, skills: Object.values(skills), lastCheckup,
      hardware: samples({ since, limit: 2000 }), retentionDays: setting('retentionDays', null) };
  }

  /** v6.8.7.4 D0 — "Feels fast": how long Ty waits for a sound, and how many replies he never hears. Numbers only (no
   *  text leaves this function), so the Health card and the `onit-0` probe read the same figures.
   *  - `toSound`: end of speech (the last partial transcript; a typed turn's send) to the first sound of the reply, by
   *    who answered: median and worst tenth.
   *  - `unheard`: replies that ended interrupted or cancelled, with the recorded reason for each.
   *  - `waits`: every named wait before the model was asked, and `splits`: where the time between stages went. */
  function feelsFast({ days = 7 } = {}) {
    const d = Number.isFinite(Number(days)) && Number(days) > 0 ? Math.min(90, Number(days)) : 7;
    const t = now(), since = t - d * 86_400_000;
    const rows = db.prepare('SELECT record FROM turns WHERE at >= ? ORDER BY at ASC LIMIT 5000').all(since).map((x) => JSON.parse(x.record)).filter((r) => r.answeredBy && r.answeredBy !== 'none');
    const stat = (xs) => ({ n: xs.length, medianMs: median(xs), worstTenthMs: worstTenth(xs) });
    const toSound = {}, all = [];
    const splitKeys = [['endOfSpeechToFinal', 'speechEnd', 'transcriptFinal'], ['finalToRouteStart', 'transcriptFinal', 'routeStart'], ['routing', 'routeStart', 'routeEnd'],
      ['turnStartToBrainRequest', 'turnStart', 'brainRequestStart'], ['brainRequestToFirstWords', 'brainRequestStart', 'brainFirstToken'],
      ['firstWordsToVoiceRequest', 'brainFirstToken', 'voiceRequest'], ['voiceRequestToFirstSound', 'voiceRequest', 'firstAudioOut'], ['firstWordsToFirstSound', 'brainFirstToken', 'firstAudioOut'],
      ['endOfSpeechToAcknowledgment', 'speechEnd', 'ackOut'], ['endOfSpeechToPicture', 'speechEnd', 'pictureCaptured']];
    const splits = Object.fromEntries(splitKeys.map(([k]) => [k, []])), waits = {}, beforeRouting = [];
    let withCache = 0, qwenTurns = 0; const promptReadMs = [], cachedTokens = [], byLocal = {};   // s5 (0.4): byLocal per local model
    for (const r of rows) {
      const ms = soundMs(r);
      if (ms != null) { (toSound[r.answeredBy] ??= []).push(ms); all.push(ms); }
      const s = r.stages ?? {};
      for (const [k, a, b] of splitKeys) { const from = a === 'speechEnd' ? (s.speechEnd ?? s.transcriptFinal) : s[a]; if (Number.isFinite(from) && Number.isFinite(s[b]) && s[b] >= from) splits[k].push(s[b] - from); }
      let before = 0;
      for (const w of Array.isArray(r.waits) ? r.waits : []) {
        if (!w || typeof w.name !== 'string' || !/^[a-z][a-z0-9-]{0,40}$/.test(w.name) || !Number.isFinite(w.ms) || w.ms < 0) continue;
        (waits[w.name] ??= []).push(w.ms);
        if ((w.phase === 'before-routing' || w.phase === 'before-reply') && !NOT_A_WAIT_BEFORE.has(w.name)) before += w.ms;
      }
      if (Array.isArray(r.waits)) beforeRouting.push(before);
      const lk = localKeyOf(r);
      if (lk && r.qwen) { const b = (byLocal[lk] ??= { turns: 0, promptReadMs: [], cachedTokens: [], withCache: 0 }); b.turns++; if (Number.isFinite(r.qwen.promptReadMs)) b.promptReadMs.push(r.qwen.promptReadMs); if (Number.isFinite(r.qwen.cachedPromptTokens)) { b.cachedTokens.push(r.qwen.cachedPromptTokens); if (r.qwen.cachedPromptTokens > 0) b.withCache++; } }
      if (r.qwen) {
        qwenTurns++;
        if (Number.isFinite(r.qwen.promptReadMs)) promptReadMs.push(r.qwen.promptReadMs);
        if (Number.isFinite(r.qwen.cachedPromptTokens)) { cachedTokens.push(r.qwen.cachedPromptTokens); if (r.qwen.cachedPromptTokens > 0) withCache++; }
      }
    }
    // v6.8.7.4 D1: the headline leaves out replies replaced before any sound (nothing had been said); they are counted
    // on their own (`unheard.replacedBeforeSound`), and `unheard.of` is the total the share is taken over.
    const { n: _n, ...unheard } = unheardOf(rows);
    // v6.8.7.4 D1: each measure Ty and the planner set a target for (turn-measures.mjs), with the target beside it.
    const { unheard: _u, ...measures } = targetMeasures(rows);
    const routes = rows.map((r) => r.route ?? {});
    return { generatedAt: t, days: d, since, turns: rows.length,
      toSound: { all: stat(all), ...Object.fromEntries(Object.entries(toSound).map(([k, xs]) => [k, stat(xs)])) },
      unheard: { n: _n, ...unheard, replaced: replacedBeforeSoundOf(rows) },
      targets: { values: TARGETS, rules: RULES, measures },
      floor: { acknowledged: rows.filter(hadAck).length, cutOffs: rows.filter((r) => r.outcome?.cutOff === true).length,
        headStartAdopted: routes.filter((x) => x.headStart === 'adopted').length, headStartDropped: routes.filter((x) => x.headStart === 'dropped').length,
        earlyRoute: routes.filter((x) => x.earlyRoute === true).length, escalated: routes.filter((x) => typeof x.escalationReason === 'string' && x.escalationReason).length },
      waits: Object.fromEntries(Object.entries(waits).map(([k, xs]) => [k, stat(xs)])), beforeRouting: stat(beforeRouting),
      splits: Object.fromEntries(Object.entries(splits).map(([k, xs]) => [k, stat(xs)])),
      qwen: { turns: qwenTurns, promptRead: stat(promptReadMs), medianCachedTokens: median(cachedTokens), turnsReported: cachedTokens.length, turnsWithCache: withCache },
      localModels: Object.fromEntries(Object.entries(byLocal).map(([k, b]) => [k, { turns: b.turns, promptRead: stat(b.promptReadMs), medianCachedTokens: median(b.cachedTokens), turnsReported: b.cachedTokens.length, turnsWithCache: b.withCache }])) };
  }

  function putFingerprint(fp) {
    if (!fp || typeof fp !== 'object') throw Object.assign(new Error('fingerprint required'), { code: 'invalid' });
    const json = JSON.stringify(fp);
    const id = `fp-${createHash('sha256').update(json).digest('hex').slice(0, 16)}`;
    db.prepare('INSERT OR IGNORE INTO fingerprints(id,at,os_build,json) VALUES(?,?,?,?)').run(id, now(), String(fp.macOS?.build ?? 'Unknown'), json);
    return { id };
  }
  function putBench(run) {
    if (!run || typeof run !== 'object' || typeof run.id !== 'string' || typeof run.suiteId !== 'string' || !BENCH_KINDS.includes(run.kind)) throw Object.assign(new Error('run needs id, kind and suiteId'), { code: 'invalid' });
    if (Buffer.byteLength(JSON.stringify(run)) > 4 * 1024 * 1024) throw Object.assign(new Error('run exceeds 4 MiB'), { code: 'invalid' });
    db.prepare('INSERT INTO bench(id,kind,suite_id,suite_hash,at,fingerprint_id,json) VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET json=excluded.json').run(run.id, run.kind, run.suiteId, run.suiteHash ?? null, Number(run.at) || now(), run.fingerprintId ?? null, JSON.stringify(run));
    return { stored: run.id };
  }
  /** v6.8.7.2 D10: one resource sample. Numbers, booleans and fixed words only; process names are LocAI's own. */
  const PROCESS_KEYS = new Set(['qwen', 'voice', 'senses', 'browser', 'launcher']);
  function putSample(x) {
    if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !/^[\w:.-]{1,120}$/.test(x.id) || !SAMPLE_SOURCES.has(x.source)) throw Object.assign(new Error('sample needs id and source (turn, evaluation, probe, desk-lab)'), { code: 'invalid' });
    const num = (v) => (Number.isFinite(v) && v >= 0 ? Number(v) : null);
    const processes = {};
    for (const [k, v] of Object.entries(x.processes ?? {})) if (PROCESS_KEYS.has(k)) processes[k] = { running: v?.running === true, residentBytes: num(v?.residentBytes), ...(v?.busy === true ? { busy: true } : {}),
      ...(MEMORY_BASES.has(v?.memoryBasis) ? { memoryBasis: v.memoryBasis, footprintBytes: num(v?.footprintBytes), rssBytes: num(v?.rssBytes) } : {}) };
    const clean = { id: x.id, at: Number(x.at) || now(), source: x.source, ...(typeof x.refId === 'string' ? { refId: x.refId.slice(0, 120) } : {}),
      memoryPressure: PRESSURES.has(x.memoryPressure) ? x.memoryPressure : 'unknown', thermalState: THERMALS.has(x.thermalState) ? x.thermalState : 'unknown',
      lowPowerMode: typeof x.lowPowerMode === 'boolean' ? x.lowPowerMode : null, totalMemBytes: num(x.totalMemBytes), freeMemBytes: num(x.freeMemBytes),
      ...(Number.isFinite(x.availableMemBytes) ? { availableMemBytes: num(x.availableMemBytes), availableBasis: AVAILABLE_BASES.has(x.availableBasis) ? x.availableBasis : 'unknown' } : {}),
      load1: num(x.load1), otherBytes: num(x.otherBytes), processes,
      ...(Number.isFinite(x.analysisPerSecond) ? { analysisPerSecond: num(x.analysisPerSecond) } : {}), ...(Number.isFinite(x.cpuPercent) ? { cpuPercent: num(x.cpuPercent) } : {}), ...(typeof x.model === 'string' ? { model: x.model.slice(0, 40) } : {}), ...(typeof x.osBuild === 'string' ? { osBuild: x.osBuild.slice(0, 40) } : {}) };
    db.prepare('INSERT INTO samples(id,at,source,json) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET json=excluded.json').run(clean.id, clean.at, clean.source, JSON.stringify(clean));
    return { stored: clean.id };
  }
  const samples = ({ since = 0, limit = 2000 } = {}) => db.prepare('SELECT json FROM samples WHERE at >= ? ORDER BY at ASC LIMIT ?').all(Number(since) || 0, Math.min(5000, limit)).map((r) => JSON.parse(r.json));
  const benchByKind = ({ kind, since = 0, limit = 200 }) => db.prepare('SELECT json FROM bench WHERE kind = ? AND at >= ? ORDER BY at DESC LIMIT ?').all(kind, Number(since) || 0, Math.min(1000, limit)).map((r) => JSON.parse(r.json));
  // `since` (v6.8.7.3 desk probes): one suite's rows from a moment on, so a probe can count what the owner did during a
  // whole stage (a row a second adds up to more than 500 in a few minutes).
  /* v6.8.8.2 Gate C (C8d). Cause (about 470 of the last 500 rows on Ty's Mac): the unfiltered list was the newest rows of
     every kind, and the Desk Lab's own records (suites hands-workspace and hands-native: a sample batch every ten seconds
     and each desk event, hands/events.ts) pushed check-ups and other runs out of it. The unfiltered list now counts its cap
     on the other rows only, and shows each Desk Lab session (run) once, by its latest row. Asking for a suite by name
     (the probes do) is unchanged. */
  const bench = ({ suite = null, limit = 50, since = 0 } = {}) => {
    if (suite) return db.prepare('SELECT json FROM bench WHERE suite_id = ? AND at >= ? ORDER BY at DESC LIMIT ?').all(suite, Number(since) || 0, Math.min(Number(since) > 0 ? 5000 : 500, limit)).map((r) => JSON.parse(r.json));
    const cap = Math.min(500, limit);
    const others = db.prepare(`SELECT json FROM bench WHERE suite_id NOT IN (${DESK_SUITES.map(() => '?').join(',')}) ORDER BY at DESC LIMIT ?`).all(...DESK_SUITES, cap).map((r) => JSON.parse(r.json));
    const seen = new Set(), desk = [];
    for (const r of db.prepare(`SELECT json FROM bench WHERE suite_id IN (${DESK_SUITES.map(() => '?').join(',')}) ORDER BY at DESC LIMIT 2000`).all(...DESK_SUITES)) {
      const row = JSON.parse(r.json), key = `${row.suiteId}:${row.runId ?? row.id}`;
      if (seen.has(key)) continue;
      seen.add(key); desk.push(row);
      if (desk.length >= DESK_SESSIONS_LISTED) break;
    }
    return [...others, ...desk].sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0));   // the Desk Lab rows sit outside the cap
  };
  // ── decisions, routing rules and adaptation (M5) ──────────────────────────────────────────────
  function putDecisions(records) {
    if (!Array.isArray(records) || !records.length || records.length > 100) throw Object.assign(new Error('Send 1–100 decision records.'), { code: 'invalid' });
    const ins = db.prepare('INSERT INTO decisions(id,at,kind,turn_id,json) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET json=excluded.json');
    const since = setting('clearedAt:decisions', 0);   // v6.8.6.5 Gate 4d (R64-05)
    let stored = 0;
    tx(db, () => { for (const r of records) { if (!r || typeof r.id !== 'string' || typeof r.kind !== 'string') throw Object.assign(new Error('decision needs id and kind'), { code: 'invalid' }); if (Number(r.at) < since) continue; ins.run(r.id, Number(r.at) || now(), r.kind, r.turnId ?? null, JSON.stringify(r)); stored++; } });
    if (now() - lastPrune > 3600_000) { lastPrune = now(); prune(); }   // D03: retention also applies while LocAI stays open
    return { stored, refusedAsCleared: records.length - stored };
  }
  const decisions = ({ limit = 100, kind = null } = {}) => (kind
    ? db.prepare('SELECT json FROM decisions WHERE kind = ? ORDER BY at DESC LIMIT ?').all(kind, Math.min(1000, limit))
    : db.prepare('SELECT json FROM decisions ORDER BY at DESC LIMIT ?').all(Math.min(1000, limit))).map((r) => JSON.parse(r.json));
  const thresholds = () => ({ ...DEFAULT_THRESHOLDS, ...setting('adaptationThresholds', {}) });
  function logChange(intent, change, by, reason, evidence = null) {
    const id = `rc-${now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    db.prepare('INSERT INTO rule_changes(id,at,intent,change,by,reason,evidence) VALUES(?,?,?,?,?,?,?)').run(id, now(), intent, change, by, reason, evidence ? JSON.stringify(evidence) : null);
    putDecisions([{ id: `adapt-${id}`, kind: 'adaptation', at: now(), intent, change, by, reason, evidence }]);
    return id;
  }
  /** v6.8.6.4 Gate 4 (TAI11): the router's per-turn read asks for `changes: false` (pins, demotions and thresholds only;
   *  at most 200 rows). The change log stays on the owner's Routing view. */
  function rules({ changes: withChanges = true } = {}) {
    const rows = db.prepare('SELECT intent, pin, demoted, updated_at, reason FROM routing_rules LIMIT 200').all();
    const changes = withChanges ? db.prepare('SELECT * FROM rule_changes ORDER BY at DESC LIMIT 100').all().map((c) => ({ ...c, evidence: c.evidence ? JSON.parse(c.evidence) : null })) : [];
    let extras = {}; try { extras = routerExtras() ?? {}; } catch { extras = {}; }
    return { thresholds: thresholds(), rules: rows.map((r) => ({ intent: r.intent, pin: r.pin, demoted: !!r.demoted, updatedAt: r.updated_at, reason: r.reason })), changes, ...extras };
  }
  /* v6.8.8.2 D5: `deep` pins an intent to whichever brain sits in the deep seat (the private cloud or Qwen); the sleep pass
     sets it (`by: sleep`), Ty can too. */
  function setPin(intent, pin, reason = 'Owner pin', by = 'owner') {
    if (typeof intent !== 'string' || !/^[a-z][a-z-]{1,40}$/.test(intent)) throw Object.assign(new Error('intent required'), { code: 'invalid' });
    if (!['apple', 'qwen', 'deep', 'auto'].includes(pin)) throw Object.assign(new Error("pin must be 'apple', 'qwen', 'deep' or 'auto'"), { code: 'invalid' });
    const prev = db.prepare('SELECT pin, demoted FROM routing_rules WHERE intent = ?').get(intent);
    // "auto" hands the intent back to the evidence: the pin and any earlier demotion are cleared.
    db.prepare('INSERT INTO routing_rules(intent,pin,demoted,updated_at,reason) VALUES(?,?,?,?,?) ON CONFLICT(intent) DO UPDATE SET pin=excluded.pin, demoted=excluded.demoted, updated_at=excluded.updated_at, reason=excluded.reason')
      .run(intent, pin === 'auto' ? null : pin, pin === 'auto' ? 0 : (prev?.demoted ?? 0), now(), reason);
    logChange(intent, `pin ${prev?.pin ?? 'auto'} → ${pin}`, by === 'sleep' ? 'sleep' : 'owner', reason);
    return rules();
  }
  /** After outcomes arrive: an intent Apple keeps answering badly is demoted to Qwen, transparently and logged. */
  function adapt(intents) {
    const t = thresholds(), out = [];
    for (const intent of new Set(intents)) {
      const rule = db.prepare('SELECT pin, demoted FROM routing_rules WHERE intent = ?').get(intent);
      if (rule?.pin || rule?.demoted) continue;          // owner pins win; already demoted
      const recent = db.prepare("SELECT record FROM turns WHERE answered_by = 'apple' ORDER BY at DESC LIMIT ?").all(t.windowTurns * 4)
        .map((r) => JSON.parse(r.record)).filter((r) => r.route?.intent === intent).slice(0, t.windowTurns);
      if (recent.length < t.minSamples) continue;
      const bad = recent.filter((r) => r.outcome?.reaskedWithin30s || r.outcome?.ownerCorrection || (r.outcome?.ownerRating != null && r.outcome.ownerRating <= 2)).length;
      const rate = bad / recent.length;
      if (rate > t.demoteRate) {
        db.prepare('INSERT INTO routing_rules(intent,pin,demoted,updated_at,reason) VALUES(?,NULL,1,?,?) ON CONFLICT(intent) DO UPDATE SET demoted=1, updated_at=excluded.updated_at, reason=excluded.reason').run(intent, now(), 'adaptation');
        const reason = `Apple fast-lane answers about ${intent} were re-asked, corrected or rated low ${Math.round(rate * 100)}% of the time (n=${recent.length}, threshold ${Math.round(t.demoteRate * 100)}%), so ${intent} now routes to Qwen.`;
        out.push(logChange(intent, 'fast lane → Qwen', 'adaptation', reason, { n: recent.length, bad, rate, threshold: t.demoteRate, minSamples: t.minSamples }));
      }
    }
    return out;
  }

  const fingerprints = () => db.prepare('SELECT id, json FROM fingerprints ORDER BY at DESC LIMIT 50').all().map((r) => ({ id: r.id, ...JSON.parse(r.json) }));

  function clear(kind) {
    if (kind === 'bench') db.exec('DELETE FROM bench');
    else if (kind === 'samples') db.exec('DELETE FROM samples');
    else if (kind === 'turns') db.exec('DELETE FROM turns');
    // v6.8.6.4 Gate 4 (D03): "clear all" also removes routing decision records (raw turn text) and the evidence copied
    // into rule changes. Owner pins and demotions (routing_rules) are settings, not telemetry, and stay.
    else if (kind === 'decisions') db.exec('DELETE FROM decisions;');
    else if (kind === 'all') db.exec('DELETE FROM bench; DELETE FROM turns; DELETE FROM fingerprints; DELETE FROM decisions; DELETE FROM samples; UPDATE rule_changes SET evidence = NULL;');
    else throw Object.assign(new Error("kind must be 'bench', 'turns', 'decisions', 'samples' or 'all'"), { code: 'invalid' });
    // v6.8.6.5 Gate 4d (R64-05): the clear's epoch. Records made before it are refused if they arrive later.
    const at = now();
    if (kind === 'turns' || kind === 'all') setSetting('clearedAt:turns', at);
    if (kind === 'decisions' || kind === 'all') setSetting('clearedAt:decisions', at);
    return { cleared: kind, clearedAt: at };
  }
  // v6.8.8.9 s9 (B3): `whoAnswered` (brainIdOf) beside the stored `answeredBy`, so a Gemma or private-cloud row never reads as Qwen's.
  const CSV_COLS = ['turnId', 'sessionId', 'mode', 'at', 'answeredBy', 'whoAnswered', 'route.tier', 'route.intent', 'route.routeMs', 'route.decideMs', 'route.factsMs', 'apple.ttftMs', 'apple.totalMs', 'qwen.ttftMs', 'qwen.tokensPerSecond', 'outcome.reaskedWithin30s', 'outcome.cancelledByBargeIn', 'fingerprintId',
    // v6.8.7.4 D0: the stage times, the named waits and why a reply was not heard.
    'outcome.delivery', 'outcome.unheardReason', 'stages.speechEnd', 'stages.transcriptFinal', 'stages.routeStart', 'stages.routeEnd', 'stages.ackOut', 'stages.pictureCaptured', 'stages.brainRequestStart',
    'stages.brainFirstToken', 'stages.voiceRequest', 'stages.firstAudioOut', 'stages.turnEnd', 'qwen.promptTokens', 'qwen.cachedPromptTokens', 'qwen.promptReadMs', 'waits'];
  const pick = (o, p) => p.split('.').reduce((x, k) => (x == null ? x : x[k]), o);
  const csvCell = (v0) => { const v = Array.isArray(v0) ? v0.map((w) => `${w?.name}:${w?.ms}`).join(' ') : v0; const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  /* v6.8.7.4 D0: check-up results with their scores and times. The benchmarks export listed six columns and no score,
     and read the newest 500 rows of every kind, so a busy Desk Lab session pushed check-ups out of it. This reads
     check-up runs only: one CSV line per question (pass, grade, judge scores, milliseconds), under its run's totals. */
  /* v6.8.8.4 A5: the questions' own text. Ty's "Export this run" (11-30) held pass and fail only, so why n1, n2, r4 and r5
     failed could not be read from it. Each row now carries the question (`input`), what a pass needed (`expected`) and
     what TIA gave (`actual`), as the engine stored them (bounded there: Core.swift 300/300/2,000 characters), and the
     run's own counts (`runMetrics`, e.g. turnsRead, kept, refused). The export is a download on the Mac; nothing is posted. */
  /* v6.8.8.6 session 6C (K5): a step's failed private-cloud calls (`calls`: code, HTTP status, finish reason, bytes received,
     ms, one call per `;`), a sample whose call failed (grade `not-run`) and a step that could not run (grade `not-run`,
     its line in `actual`). Numbers and codes only. */
  // v6.8.8.10 s2 (0.4): `localModel` (the local profile a run of the local subject ran on, e.g. gemma4-e4b), so a Gemma run is
  // never read as Qwen's (Ty's 12-20 CSV: every local row said only `subject: qwen`). Empty for a row of another subject.
  const CHECKUP_COLS = ['runId', 'at', 'size', 'skillId', 'subject', 'localModel', 'engine', 'judge', 'runSamples', 'runPassed', 'runMs', 'runMetrics', 'sampleId', 'pass', 'grade', 'ms', 'scores', 'judgeMissing', 'firstWordsMs', 'judgeMs', 'input', 'expected', 'actual', 'calls'];
  const callsCell = (calls) => (Array.isArray(calls) && calls.length ? calls.map((c) => `code=${c?.code ?? 'error'} status=${c?.httpStatus ?? 'none'} finish=${c?.finishReason ?? 'none'} bytes=${c?.bytes ?? 0} ms=${c?.ms ?? 'none'}`).join('; ') : null);
  const textCell = (v) => (typeof v === 'string' ? v.slice(0, 2000) : v == null ? null : JSON.stringify(v).slice(0, 2000));
  // v6.8.8.3 corrective G2: `runId` keeps one check-up run (Check-up › Skills › "Export this run").
  const ofRun = (run, runId) => !runId || (run.runId ?? run.id) === runId;
  function checkupRows(runId = null) {
    const out = [];
    for (const run of benchByKind({ kind: 'evaluation', limit: 1000 })) {
      if (!ofRun(run, runId)) continue;
      const head = { runId: run.runId ?? run.id, at: run.at, size: run.size ?? null, skillId: run.suiteId, subject: run.subject ?? null, localModel: typeof run.localModel === 'string' ? run.localModel : null, engine: run.engine ?? null, judge: run.judge ?? null,
        runSamples: run.summary?.samples ?? null, runPassed: run.summary?.passed ?? null, runMs: run.timing?.totalMs ?? run.timing?.ms ?? null,
        runMetrics: run.summary?.metrics && typeof run.summary.metrics === 'object' ? Object.entries(run.summary.metrics).filter(([, v]) => typeof v === 'number' || typeof v === 'boolean').map(([k, v]) => `${k}=${v}`).join(' ') || null : null,
        calls: callsCell(run.calls) };
      const samples = Array.isArray(run.samples) ? run.samples : [];
      for (const id of Array.isArray(run.notRun) ? run.notRun : []) out.push({ ...head, sampleId: id, pass: null, grade: 'not-run' });
      if (!samples.length) { if (!run.notRun?.length) out.push(head); continue; }
      for (const s of samples) out.push({ ...head, sampleId: s?.id ?? null, pass: s?.pass ?? null, grade: s?.grade ?? null, ms: Number.isFinite(s?.ms) ? Math.round(s.ms) : null,
        scores: s?.scores && Object.keys(s.scores).length ? Object.entries(s.scores).map(([k, v]) => `${k}=${v}`).join(' ') : null, judgeMissing: s?.judgeMissing ?? null,
        firstWordsMs: Number.isFinite(s?.timing?.firstMs) ? Math.round(s.timing.firstMs) : null, judgeMs: Number.isFinite(s?.timing?.judgeMs) ? Math.round(s.timing.judgeMs) : null,
        input: textCell(s?.input), expected: textCell(s?.expected), actual: textCell(s?.actual) });
    }
    for (const step of benchByKind({ kind: 'evaluation-not-run', limit: 200 })) {
      if (!ofRun(step, runId)) continue;
      out.push({ runId: step.runId ?? step.id, at: step.at, size: step.size ?? null, skillId: step.suiteId, subject: step.subject ?? null, localModel: typeof step.localModel === 'string' ? step.localModel : null, engine: step.engine ?? null, grade: 'not-run', actual: textCell(step.reason), calls: callsCell(step.calls) });
    }
    return out;
  }
  function exportData(kind, format, runId = null) {
    if (kind === 'checkup') {
      if (format === 'csv') return [CHECKUP_COLS.join(','), ...checkupRows(runId).map((r) => CHECKUP_COLS.map((c) => csvCell(r[c])).join(','))].join('\n') + '\n';
      return { schema: 'locai-tai-checkup-export/1', kind, exportedAt: new Date(now()).toISOString(), fingerprints: fingerprints(), ...(runId ? { runId } : {}), rows: benchByKind({ kind: 'evaluation', limit: 1000 }).filter((r) => ofRun(r, runId)), failures: benchByKind({ kind: 'evaluation-failure', limit: 200 }).filter((r) => ofRun(r, runId)), notRun: benchByKind({ kind: 'evaluation-not-run', limit: 200 }).filter((r) => ofRun(r, runId)) };
    }
    const rows = kind === 'bench' ? bench({ limit: 500 }) : turns({ limit: 1000 });
    if (format === 'csv') {
      if (kind === 'bench') return ['id,kind,suiteId,suiteHash,at,fingerprintId', ...rows.map((r) => [r.id, r.kind, r.suiteId, r.suiteHash, r.at, r.fingerprintId].map(csvCell).join(','))].join('\n') + '\n';
      return [CSV_COLS.join(','), ...rows.map((r) => CSV_COLS.map((c) => csvCell(c === 'whoAnswered' ? brainIdOf(r) : pick(r, c))).join(','))].join('\n') + '\n';
    }
    return { schema: 'locai-tai-telemetry-export/1', kind, exportedAt: new Date(now()).toISOString(), fingerprints: fingerprints(), rows };
  }

  async function handle(url, req, json, res) {
    if (!url.pathname.startsWith('/tai/telemetry/')) return false;
    const isGet = req.method === 'GET';
    const g = guardRequest(req, { mutating: !isGet });
    if (!g.ok) { json(g.code, { error: g.error }); return true; }
    const p = url.pathname.slice('/tai/telemetry/'.length);
    try {
      if (isGet) {
        if (p === 'turns') { json(200, { turns: turns({ limit: Number(url.searchParams.get('limit')) || 50, mode: url.searchParams.get('mode') }) }); return true; }
        if (p === 'summary') { json(200, summary()); return true; }
        if (p === 'feels-fast') { json(200, feelsFast({ days: Number(url.searchParams.get('days')) || 7 })); return true; }
        if (p === 'bench') { json(200, { runs: bench({ suite: url.searchParams.get('suite'), limit: Number(url.searchParams.get('limit')) || 50, since: Number(url.searchParams.get('since')) || 0 }), fingerprints: fingerprints() }); return true; }
        if (p === 'retention') { json(200, { days: setting('retentionDays', 90) }); return true; }
        if (p === 'samples') { json(200, { samples: samples({ since: url.searchParams.get('since'), limit: Number(url.searchParams.get('limit')) || 2000 }) }); return true; }
        if (p === 'environment') { json(200, environment()); return true; }
        if (p === 'decisions') { json(200, { decisions: decisions({ limit: Number(url.searchParams.get('limit')) || 100, kind: url.searchParams.get('kind') }) }); return true; }
        if (p === 'rules') { json(200, rules({ changes: url.searchParams.get('changes') !== '0' })); return true; }
        if (p === 'export') {
          const k = url.searchParams.get('kind'), kind = k === 'bench' || k === 'checkup' ? k : 'turns', format = url.searchParams.get('format') === 'csv' ? 'csv' : 'json';
          const run = String(url.searchParams.get('run') ?? '').slice(0, 120) || null;
          const out = exportData(kind, format, kind === 'checkup' ? run : null);
          if (format === 'csv') { res.statusCode = 200; res.setHeader('Content-Type', 'text/csv'); res.end(out); return true; }
          json(200, out); return true;
        }
        json(404, { error: 'unknown telemetry route' }); return true;
      }
      const { body, error } = await readBoundedJson(req, 5 * 1024 * 1024);
      if (error) { json(400, { error: 'Bad or oversized request.' }); return true; }
      if (p === 'turns') { json(200, putTurns(body?.records)); return true; }
      if (p === 'fingerprint') { json(200, putFingerprint(body?.fingerprint)); return true; }
      if (p === 'bench') { json(200, putBench(body?.run)); return true; }
      if (p === 'samples') { json(200, putSample(body?.sample)); return true; }
      if (p === 'decisions') { json(200, putDecisions(body?.records)); return true; }
      if (p === 'rules') { json(200, setPin(body?.intent, body?.pin, typeof body?.reason === 'string' ? body.reason.slice(0, 300) : 'Owner pin')); return true; }
      if (p === 'thresholds') {
        const next = { ...thresholds() };
        for (const [k, lo, hi] of [['minSamples', 3, 500], ['demoteRate', 0.05, 0.95], ['windowTurns', 10, 500]]) if (body?.[k] !== undefined) { const v = Number(body[k]); if (!(v >= lo && v <= hi)) { json(422, { error: `${k} must be ${lo}–${hi}` }); return true; } next[k] = v; }
        setSetting('adaptationThresholds', next); logChange('*', `thresholds ${JSON.stringify(next)}`, 'owner', 'Owner changed adaptation thresholds'); json(200, rules()); return true;
      }
      if (p === 'clear') { json(200, clear(body?.kind)); return true; }
      if (p === 'retention') { const days = Number(body?.days); if (!Number.isInteger(days) || days < 1 || days > 3650) { json(422, { error: 'days must be 1–3650' }); return true; } setSetting('retentionDays', days); prune(); json(200, { days }); return true; }
      json(404, { error: 'unknown telemetry route' }); return true;
    } catch (e) { json(e.code === 'invalid' ? 422 : 500, { error: String(e?.message ?? e), code: e.code ?? 'error' }); return true; }
  }

  return { handle, feelsFast, insightsSummary, putSample, samples, benchByKind, prune, environment, putDecisions, decisions, rules, setPin, adapt, putTurns, turns, turnsWithConversations, summary, putFingerprint, putBench, bench, fingerprints, clear, exportData, close: () => store.close(), path: store.path };
}

export const telemetryDirFor = (selfRoot) => join(selfRoot, '.locai', 'tai', 'telemetry');
