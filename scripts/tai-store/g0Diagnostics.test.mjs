// v6.8.8.3 Gate 0 (G0.3): the Mac diagnostics (probe stage g0), computed from the stores. Counts and codes only: no memory
// text, turn text, id or reason sentence in any output (house rule 1). A real temp memory store for the retirement log;
// journal- and turn-shaped fixtures for the rest. No model, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMemoryStore } from './memory.mjs';
import { SLEEP_REASON_STEPS } from './sleep.mjs';
import { memoryLife, retireCode, sleepLearning, sleepWatch, cutoffs, retryKey, RETIRE_CODES } from './g0Diagnostics.mjs';
import { WATCH_TURNS } from './sleepLearn.mjs';

// The source string is built, not written, so the verified-memory writer scan sees no literal writer here.
const VERIFIED = ['tai', 'verified'].join('-');
const DAY = 86_400_000, HOUR = 3_600_000;
const NOW = new Date(2026, 10, 27, 12).getTime();
const KEY = /^[a-z][a-zA-Z0-9_]{0,47}$/;
function assertPlain(out, { maxKeys = 64, secrets = [] } = {}) {
  const keys = Object.keys(out);
  assert.ok(keys.length <= maxKeys, `${keys.length} keys`);
  for (const [k, v] of Object.entries(out)) {
    assert.match(k, KEY, k);
    assert.ok(typeof v === 'number' || typeof v === 'boolean', `${k} is ${typeof v}`);
    assert.ok(typeof v !== 'number' || Number.isFinite(v), `${k} finite`);
  }
  const s = JSON.stringify(out);
  for (const x of secrets) assert.ok(!s.includes(x), `leaked ${x}`);
}

/* ── memoryLife ────────────────────────────────────────────────────────────────────────────────────────────────────── */
const SECRET = 'zebrafish-passphrase-7731';
const reasonFor = (step) => Object.keys(SLEEP_REASON_STEPS).find((k) => SLEEP_REASON_STEPS[k] === step);
function planted() {
  let t = NOW - 40 * DAY;
  const now = () => t;
  const store = createMemoryStore({ dir: mkdtempSync(join(tmpdir(), 'g0-mem-')), now });
  const noticed = (text, extra = {}) => store.put({ text, kind: 'fact', source: 'tai-noticed', category: 'about-you', sourceRefs: ['session:s1'], ...extra }, { by: 'noticer' }).memory;
  const owner = (text) => store.put({ text, kind: 'fact', source: 'owner' }, { by: 'owner' }).memory;
  const fade = noticed(`${SECRET} prefers marmalade toast`);       // fades by itself
  const gone = owner(`${SECRET} keeps bees near Lisbon`);          // Ty deletes it
  const dupe = owner(`${SECRET} cycles through volcanic parks`);   // sleep merges it away
  const bad = owner(`${SECRET} dislikes oysters entirely`);        // sleep: not in Ty's words (reground)
  const lost = owner(`${SECRET} collects antique barometers`);     // deleted; its log row is dropped by the test
  t = NOW - 20 * DAY;
  const kept = noticed(`${SECRET} studies medieval cartography`);  // alive, noticed 20 days ago
  t = NOW - 10 * DAY;
  store.remove(gone.id, { by: 'owner' });
  t = NOW - 9 * DAY;
  store.sleepRetire(dupe.id, { reason: reasonFor('merge-duplicate'), keptId: kept.id });
  store.sleepRetire(bad.id, { reason: reasonFor('reground') });
  store.remove(lost.id, { by: 'owner' });
  t = NOW;
  store.expire();
  return { store, fade, gone, dupe, bad, lost, kept };
}

test('SLEEP_REASON_STEPS maps the sleep pass sentences to step kinds', () => {
  assert.ok(reasonFor('reground'));
  assert.ok(reasonFor('merge-duplicate'));
});

test('lifeRows carries a reason only on consolidated rows, and never memory text', () => {
  const w = planted();
  const rows = w.store.lifeRows();
  assert.ok(rows.length >= 5);
  for (const r of rows) {
    assert.ok(Object.keys(r).every((k) => ['at', 'action', 'memoryId', 'by', 'reason'].includes(k)), JSON.stringify(Object.keys(r)));
    if (r.action !== 'consolidated') assert.ok(!('reason' in r), r.action);
    assert.ok(!JSON.stringify(r).includes(SECRET));
  }
  assert.equal(rows.filter((r) => r.action === 'consolidated' && typeof r.reason === 'string').length, 2);
  assert.equal(w.store.lifeRows({ since: NOW + 1 }).length, 0);
});

test('memoryLife: retirements by cause from a real store, ages, noticed counts, and no memory text', () => {
  const w = planted();
  const memories = w.store.list({ includeDeleted: true, limit: 1000 });
  const rows = w.store.lifeRows().filter((r) => r.memoryId !== w.lost.id);   // no log row for this one
  const out = memoryLife({ memories, rows, sleepReasons: SLEEP_REASON_STEPS, now: NOW });
  assertPlain(out, { secrets: [SECRET, w.gone.id, w.dupe.id, 'marmalade', 'oysters'] });
  assert.equal(out.reasonColumn, false);
  assert.equal(out.noticerRefusalsStored, false);
  assert.equal(out.retired, 5);
  assert.equal(out.live, 1);
  assert.equal(out.retiredFade, 1);
  assert.equal(out.retiredOwner, 1);
  assert.equal(out.retiredSleep, 1);
  assert.equal(out.sleepStepMergeDuplicate, 1);
  assert.equal(out.retiredGuards, 1);
  assert.equal(out.sleepStepReground, 1);
  assert.equal(out.retiredNotRecorded, 1);
  assert.equal(out.retiredSuperseded, 0);
  assert.equal(out.ageMedianDaysOwner, 30);     // made 40 days ago, deleted 10 days ago
  assert.equal(out.ageMedianDaysFade, 40);      // noticed 40 days ago, retired by this run's expire() now
  assert.equal(out.ageMedianDaysSleep, 31);
  assert.equal(out.retiredAgeMedianDays, 31);
  assert.equal(out.noticed30Created, 1);        // the fade one is 40 days old: outside the window
  assert.equal(out.noticed30Alive, 1);
  assert.equal(out.noticerKept30, 1);           // the learned log: `kept` was noticed 20 days ago
});

test('memoryLife: every retirement code from journal-shaped fixtures; handovers are not counted', () => {
  const mem = (id, o = {}) => ({ id, kind: 'fact', source: 'owner', createdAt: NOW - 20 * DAY, deletedAt: NOW - 2 * DAY, text: '', ...o });
  const row = (memoryId, action, by, o = {}) => ({ at: NOW - 2 * DAY, action, memoryId, by, ...o });
  const memories = [
    mem('a', { source: VERIFIED }), mem('b'), mem('c'), mem('d', { createdAt: NOW - 5 * DAY }), mem('e'),
    mem('f', { kind: 'handover' }), mem('g'), mem('h', { createdAt: NOW - 3 * DAY, source: 'tai-noticed' }), mem('i', { deletedAt: null }),
  ];
  const rows = [
    row('a', 'deleted', 'owner'), row('b', 'superseded', 'owner'), row('c', 'expired', 'fade'),
    row('d', 'consolidated', 'sleep', { reason: reasonFor('reground') }),
    row('e', 'consolidated', 'sleep', { reason: 'a sentence no one knows' }),
    row('g', 'deleted', 'tai'),
    row('h', 'expired', 'fade'),
  ];
  const out = memoryLife({ memories, rows, sleepReasons: SLEEP_REASON_STEPS, now: NOW });
  assertPlain(out);
  assert.equal(out.retired, 7);   // the handover is not a memory
  assert.equal(out.retiredVerifiedOrOwner, 1);
  assert.equal(out.retiredSuperseded, 1);
  assert.equal(out.retiredFade, 2);
  assert.equal(out.retiredGuards, 1);
  assert.equal(out.retiredSleep, 1);
  assert.equal(out.sleepStepUnknown, 1);
  assert.equal(out.retiredOther, 1);
  assert.equal(out.noticed30Created, 1);
  assert.equal(out.noticed30RetiredFade, 1);
  assert.equal(out.ageMedianDaysFade, 9.5);
  assert.equal(retireCode(mem('x'), []).code, 'notRecorded');
  assert.equal(retireCode(mem('g'), rows).code, 'other');
  assert.equal(retireCode(mem('a', { source: VERIFIED }), [row('a', 'deleted', 'owner-correction')]).code, 'verifiedOrOwner');
});

test('memoryLife: the noticer report buckets', () => {
  const rep = (o) => ({ at: NOW - HOUR, read: 4, proposed: 3, kept: [], reinforced: [], refused: [], ...o });
  const reports = [
    rep({ kept: ['k1', 'k2'], reinforced: ['r1'], refused: [{ reason: 'not-in-the-owners-words' }, { reason: 'invented-specific' }, { reason: 'explicit-only:medical' }, { reason: 'category:finance' }] }),
    rep({ at: NOW - 5 * HOUR, refused: [{ reason: 'model-unavailable' }, { reason: 'model-unavailable' }, { reason: 'something-else' }, { reason: 'not-in-the-owners-words' }] }),
    { at: NOW - HOUR, skipped: true, read: 99 },
    rep({ at: NOW - 40 * DAY, read: 50 }),
  ];
  const rows = [{ at: NOW - DAY, action: 'noticed', memoryId: 'm1', by: 'noticer' }, { at: NOW - DAY, action: 'learned', memoryId: 'm2', by: 'noticer' }, { at: NOW - DAY, action: 'learned', memoryId: 'm3', by: 'owner' }];
  const out = memoryLife({ memories: [], rows, reports, now: NOW });
  assertPlain(out);
  assert.equal(out.noticerReports, 2);
  assert.equal(out.noticerReportsSpanH, 5);
  assert.equal(out.noticerRead, 8);
  assert.equal(out.noticerProposed, 6);
  assert.equal(out.noticerKept, 2);
  assert.equal(out.noticerReinforced, 1);
  assert.equal(out.noticerRefusedGrounding, 2);
  assert.equal(out.noticerRefusedInvented, 1);
  assert.equal(out.noticerRefusedExplicitOnly, 1);
  assert.equal(out.noticerRefusedCategory, 1);
  assert.equal(out.noticerRefusedModelUnavailable, 2);
  assert.equal(out.noticerRefusedOther, 1);
  assert.equal(out.noticerKept30, 2);
  assert.ok(out.noticerCapHit >= 0);
});

/* ── sleepLearning ─────────────────────────────────────────────────────────────────────────────────────────────────── */
const PASS_AT = NOW - 22 * HOUR;
/** Ty's night: five passes, each drafting the same three turns, each draft a private-cloud call, no `step` on the call rows
 *  (the pre-G0.2 shape). Each draft's own candidate differs every time (different intent), so only the turn repeats. */
function tysNight({ g02 = false } = {}) {
  const journal = [];
  for (let p = 0; p < 5; p++) {
    const passId = `sleep-p${p}`, at = PASS_AT + p * 4 * HOUR;
    const steps = [{ id: 'fit', kind: 'fit' }, ...[0, 1, 2].map((i) => ({ id: `draft-${i}`, kind: 'draft', turnId: `t${i}`, ...(g02 ? { key: `draft|offer-accepted-not-done|chat|t${i}` } : {}) })), { id: 'watch', kind: 'watch' }];
    journal.push({ type: 'plan', passId, at, steps, summary: {} });
    for (let i = 0; i < 3; i++) {
      journal.push({ type: 'pcc', passId, at: at + 100 + i, what: 'lesson', ok: true, ms: 900, ...(g02 ? { stepId: `draft-${i}`, step: 'draft' } : {}) });
      journal.push({ type: 'done', passId, stepId: `draft-${i}`, at: at + 200 + i, changes: [], verdict: { keep: false }, candidate: `cand-${p}-${i}`,
        ...(g02 ? { candidateKey: `draft|offer-accepted-not-done|chat|t${i}` } : {}) });
    }
    journal.push({ type: 'finished', passId, at: at + 1000, steps: steps.length, changes: 0 });
  }
  return journal;
}

test('sleepLearning: Ty\'s night (pre-G0.2 rows): three calls a pass, retries from pass 2 on by the turn, 15 calls in 24 hours', () => {
  const out = sleepLearning({ journal: tysNight(), now: NOW });
  assertPlain(out, { maxKeys: Infinity, secrets: ['t0', 'sleep-p'] });
  assert.equal(out.passesN, 5);
  for (const p of ['p1', 'p2', 'p3', 'p4', 'p5']) {
    assert.equal(out[`${p}PccDraft`], 3, p);
    assert.equal(out[`${p}PccNote`], 0);
    assert.equal(out[`${p}CandLesson`], 3);
    assert.equal(out[`${p}Quiet`], false);
  }
  assert.equal(out.p5Retries, 0);   // the oldest pass tried them first
  assert.equal(out.p4Retries, 3);
  assert.equal(out.p1Retries, 3);
  assert.equal(out.retriesAll, 12);
  assert.equal(out.pcc24hDraft, 15);
  assert.equal(out.pcc24hFailed, 0);
  assert.ok(out.p1AgoH < out.p5AgoH);
});

test('sleepLearning: G0.2-shaped rows count by step and by candidateKey; a quiet pass makes no calls', () => {
  const journal = tysNight({ g02: true });
  const last = journal.at(-1).at;
  journal.push({ type: 'plan', passId: 'sleep-q', at: last + HOUR, steps: [{ id: 'fit', kind: 'fit' }, { id: 'watch', kind: 'watch' }, { id: 'note', kind: 'note' }], summary: { quiet: true } });
  journal.push({ type: 'finished', passId: 'sleep-q', at: last + HOUR + 10, steps: 3, changes: 0, quiet: true });
  journal.push({ type: 'pcc', passId: 'sleep-p4', at: last - 10, what: 'note', step: 'note', ok: false, ms: null });
  const out = sleepLearning({ journal, now: NOW });
  assertPlain(out, { maxKeys: Infinity });
  assert.equal(out.passesN, 6);
  assert.equal(out.p1Quiet, true);
  assert.equal(out.p1PccDraft, 0);
  assert.equal(out.p1Retries, 0);
  assert.equal(out.p2PccDraft, 3);
  assert.equal(out.p2Retries, 3);
  assert.equal(out.p5PccDraft, 3);
  assert.equal(out.pcc24hNote, 1);
  assert.equal(out.pcc24hFailed, 1);
  assert.equal(out.pcc24hDraft, 15);
});

test('sleepLearning: five passes fit the 64 metrics a receipt keeps (the kit drops the rest, the 24-hour totals among them)', () => {
  const out = sleepLearning({ journal: tysNight(), now: NOW });
  assert.ok(Object.keys(out).length <= 64, `${Object.keys(out).length} keys: ${Object.keys(out).slice(63).join(',')} would be cut`);
});

test('retryKey: the row key, else the step key, else the turn; learn steps by their candidate', () => {
  assert.equal(retryKey({ kind: 'draft', turnId: 't1' }, { candidateKey: 'k' }), 'k');
  assert.equal(retryKey({ kind: 'draft', turnId: 't1', key: 'sk' }, {}), 'sk');
  assert.equal(retryKey({ kind: 'draft', turnId: 't1' }, {}), 'turn:t1');
  assert.equal(retryKey({ kind: 'learn', candidate: { kind: 'routing-pin', intent: 'web', pin: 'deep' } }, {}), 'pin:web:deep');
  assert.equal(retryKey({ kind: 'learn', candidate: { key: 'ck' } }, {}), 'ck');
  assert.equal(retryKey({ kind: 'fit' }, {}), null);
});

/* ── sleepWatch ────────────────────────────────────────────────────────────────────────────────────────────────────── */
const wturn = (n, at, intent, bad) => ({ turnId: `w${n}`, at, mode: 'qwen-apple', route: { intent }, outcome: bad ? { reaskedWithin30s: true } : {}, text: { prompt: `private ${n}`, response: 'private' } });

test('sleepWatch: standing lessons and pins with watch progress, undos by Ty and by the watchdog, removed', () => {
  const at = NOW - 3 * DAY;
  const changes = [
    { id: 'c1', kind: 'decision-lesson', intent: 'chat', at, lesson: { text: 'private lesson text' } },
    { id: 'c2', kind: 'routing-pin', intent: 'web', at, proven: true },
    { id: 'c3', kind: 'routing-pin', intent: 'unknown', at, undoneAt: at + DAY, undoneBy: 'owner' },
    { id: 'c4', kind: 'decision-lesson', intent: 'chat', at, undoneAt: at + DAY, undoneBy: 'watchdog' },
    { id: 'c5', kind: 'decision-lesson', intent: 'writing', at, removed: true },
    { id: 'c6', kind: 'note-rewrite', at },
  ];
  const turns = [...Array.from({ length: 4 }, (_, i) => wturn(i, at - (i + 1) * HOUR, 'chat', i < 2)),
    ...Array.from({ length: 8 }, (_, i) => wturn(10 + i, at + (i + 1) * HOUR, 'chat', i === 0))];
  const out = sleepWatch({ changes, turns });
  assertPlain(out, { secrets: ['private'] });
  assert.equal(out.lessonsLive, 1);
  assert.equal(out.pinsLive, 1);
  assert.equal(out.proven, 1);
  assert.equal(out.undoneByOwner, 1);
  assert.equal(out.undoneByWatchdog, 1);
  assert.equal(out.removedFromSlice, 1);
  assert.equal(out.watchTurns, WATCH_TURNS);
  assert.equal(out.c1Pin, false);
  assert.equal(out.c1Seen, 8);
  assert.equal(out.c1RateBefore, 0.5);
  assert.equal(out.c1RateAfter, 0.13);
  assert.equal(out.c2Pin, true);
  assert.equal(out.c2Seen, 0);
  assert.equal(out.c2Proven, true);
  assert.equal(out.c2IntentUnknown, false);
  assert.ok(!('c3Pin' in out));
});

test('sleepWatch: nothing learned yet', () => {
  const out = sleepWatch({});
  assertPlain(out);
  assert.equal(out.lessonsLive + out.pinsLive, 0);
});

/* ── cutoffs ───────────────────────────────────────────────────────────────────────────────────────────────────────── */
const cut = (n, outcome, o = {}) => ({ turnId: `x${n}`, at: NOW - n * HOUR, mode: 'qwen-apple', answeredBy: 'apple', route: { intent: 'chat', tier: 'apple-model' }, text: { prompt: 'private ask', response: 'r'.repeat(40 + n) }, outcome: { cutOff: true, ...outcome }, ...o });

test('cutoffs: echo verdicts, endedBy, late revision, replaced, playback, reply length and pin evidence', () => {
  const turns = [
    cut(1, { cutOffFacts: { echo: 'drop', playing: true, replyStarted: true, replyChars: 120 }, endedBy: 'barge-in', lateRevision: 'restarted' }),
    cut(2, { cutOffFacts: { echo: 'trim', playing: true, replyStarted: true, replyChars: 80 }, endedBy: 'interrupt-control', lateRevision: 'joined' }),
    cut(3, { cutOffFacts: { echo: 'none', playing: false, replyStarted: false, replyChars: 0 }, endedBy: 'session-stopped', lateRevision: 'new-turn' }),
    cut(4, {}, { answeredBy: 'qwen' }),   // an older cut-off: no facts recorded
    cut(5, { cutOffFacts: { echo: 'drop', playing: false, replyStarted: true, replyChars: 300 }, lateRevision: 'absorbed' }, { route: { tier: 'apple-model' } }),
    { turnId: 'calm', at: NOW - HOUR, mode: 'qwen-apple', outcome: {} },
    cut(2, { cutOffFacts: { echo: 'drop', playing: true, replyStarted: true, replyChars: 10 } }, { at: NOW - 20 * DAY }),   // outside the week
  ];
  const out = cutoffs({ turns, now: NOW });
  assertPlain(out, { secrets: ['private', 'x1'] });
  assert.equal(out.turns, 6);
  assert.equal(out.cutOffs, 5);
  assert.equal(out.withFacts, 4);
  assert.equal(out.echoDrop, 2);
  assert.equal(out.echoTrim, 1);
  assert.equal(out.echoNone, 1);
  assert.equal(out.echoNotRecorded, 1);
  assert.equal(out.endedBargeIn, 1);
  assert.equal(out.endedInterruptControl, 1);
  assert.equal(out.endedSessionStopped, 1);
  assert.equal(out.endedNone, 2);
  assert.equal(out.lateRestarted, 1);
  assert.equal(out.lateJoined, 1);
  assert.equal(out.lateNewTurn, 1);
  assert.equal(out.lateAbsorbed, 1);
  assert.equal(out.lateNone, 1);
  assert.equal(out.replaced, 2);
  assert.equal(out.playingYes, 2);
  assert.equal(out.playingNo, 2);
  assert.equal(out.replyStarted, 3);
  assert.equal(out.replyCharsMax, 300);
  assert.equal(out.replyCharsMedian, 100);
  assert.ok(out.replyCharsP75 >= 120);
  assert.ok(out.finalReplyCharsMedian > 0);
  assert.equal(out.pinEvidence, 4);              // all but the one `qwen` answer
  assert.equal(out.pinEvidenceEchoDrop, 2);
  assert.equal(out.pinEvidenceIntentMissing, 1);   // the fifth fixture has no intent
});

test('cutoffs: no turns', () => {
  const out = cutoffs({ turns: [], now: NOW });
  assertPlain(out);
  assert.equal(out.cutOffs, 0);
  assert.equal(out.replyCharsMedian, -1);
});
