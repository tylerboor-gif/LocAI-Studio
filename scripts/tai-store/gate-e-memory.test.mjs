// v6.8.8.3 Gate E1 (memory health): which of Ty's turns the noticer is shown (and why not), the stored noticing rows, the
// retirement reason on each memory, and the two probe-stage readers. Real temp memory stores; a stub typed decision.
// Counts and codes only: no test leaves a word of Ty's in any output. No model, no network. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMemoryStore } from './memory.mjs';
import { screenTurns, candidateTurns, noticeSession, createNoticeQueue, MAX_TURNS_READ } from './noticer.mjs';
import { noticeLogMetrics, retiredMetrics } from './g0Diagnostics.mjs';

const DAY = 86_400_000, HOUR = 3_600_000;
const NOW = new Date(2026, 10, 27, 12).getTime();
const KEY = /^[a-z][a-zA-Z0-9_]{0,47}$/;
const user = (id, text, extra = {}) => ({ id, role: 'user', text, ...extra });
const tia = (id, text, extra = {}) => ({ id, role: 'assistant', text, ...extra });
const session = (turns, extra = {}) => ({ sessionId: 'sess-1', mode: 'qwen-apple', startedAt: NOW - HOUR, turns, ...extra });
const store = (now = () => NOW) => createMemoryStore({ dir: mkdtempSync(join(tmpdir(), 'ge-mem-')), now });
function assertPlain(out, { maxKeys = 64 } = {}) {
  assert.ok(Object.keys(out).length <= maxKeys, `${Object.keys(out).length} keys`);
  for (const [k, v] of Object.entries(out)) { assert.match(k, KEY, k); assert.ok(typeof v === 'number' || typeof v === 'boolean', `${k} is ${typeof v}`); assert.ok(typeof v !== 'number' || Number.isFinite(v), k); }
}

/* ── the noticer's screen ─────────────────────────────────────────────────────────────────────────────────────── */
/** distinct first-person statements (v6.8.8.4 B1: near-identical sentences of one session are kept once, so a fixture that wants many kept turns needs different ones) */
const MANY = ['I collect vintage typewriters from flea markets', 'My cat sleeps on the radiator every evening', 'I brew green tea before breakfast', 'I grow tomatoes on the balcony', 'I cycle across the bridge each morning', 'I repair old radios on weekends', 'I bake sourdough bread on Sundays', 'I paint tiny landscapes with watercolours', 'I volunteer at the community garden', 'I practise yoga before sunrise', 'I knit scarves during winter', 'I swim laps at the pool', 'I photograph churches while travelling', 'I read poetry before bed', 'I teach chess to my nephew', 'I hike the ridge trail monthly', 'I ferment kimchi in glass jars', 'I whittle spoons from birch', 'I stargaze from the rooftop', 'I restore wooden boats'];
const OK1 = 'I usually drink my tea strong in the morning', OK2 = 'I keep my studio notes in plain text files', OK3 = 'I am learning to play the double bass this year';

test('screenTurns counts every reason a turn of his was left out, and keeps the rest', () => {
  const r = screenTurns(session([
    user('a', OK1), tia('r1', 'Noted.'),
    user('b', '.'), user('c', 'yes ok'), user('d', 'What time is the meeting tomorrow afternoon'), user('e', 'Is the studio free on Friday'),
    user('f', 'The weather looks lovely outside today'), user('g', 'Remember that I like oat milk'),
    user('h', 'I ' + 'word '.repeat(90)),
    user('i', OK2),
  ]));
  assert.deepEqual(r.turns.map(t => t.id), ['a', 'i']);
  assert.equal(r.userTurns, 9);
  assert.deepEqual(r.dropped, { wordless: 1, tooShort: 1, question: 2, notFirstPerson: 1, remember: 1, tooLong: 1 });
  assert.equal(r.turns.length + Object.values(r.dropped).reduce((n, x) => n + x, 0), r.userTurns, 'every turn of his is either read or counted');
  assert.deepEqual(candidateTurns(session([user('a', OK1)])), [{ id: 'a', text: OK1 }], 'candidateTurns is the same list');
});

test('a turn that carried a private source, and only his NEXT turn, are left out; what he says after that is a candidate again', () => {
  const r = screenTurns(session([
    user('u1', OK1),
    tia('a1', 'Your calendar says three things today.', { restricted: true }),   // a reply that read a private source
    user('u2', OK2),                                                             // his very next turn: about what was just read
    tia('a2', 'Okay.'),
    user('u3', OK3),                                                             // later: his own words again
  ]));
  assert.deepEqual(r.turns.map(t => t.id), ['u1', 'u3']);
  assert.deepEqual(r.dropped, { afterRestricted: 1 });
  // his own restricted turn is left out too, and so is the one after it
  const own = screenTurns(session([user('x1', OK1, { restricted: true }), user('x2', OK2), user('x3', OK3)]));
  assert.deepEqual(own.turns.map(t => t.id), ['x3']); assert.deepEqual(own.dropped, { restricted: 1, afterRestricted: 1 });
  // the old rule dropped every later turn of the session: many turns after one restricted turn are all read now
  const long = screenTurns(session([tia('a', 'read it', { restricted: true }), user('n1', OK1), ...MANY.slice(0, 6).map((t, i) => user(`m${i}`, t))]));
  assert.equal(long.turns.length, 6); assert.deepEqual(long.dropped, { afterRestricted: 1 });
  // two private reads in a row: each takes only the turn after it
  const twice = screenTurns(session([tia('a', 'x', { restricted: true }), user('p1', OK1), tia('b', 'y', { restricted: true }), user('p2', OK2), user('p3', OK3)]));
  assert.deepEqual(twice.turns.map(t => t.id), ['p3']);
  assert.deepEqual(screenTurns(null), { turns: [], dropped: {}, userTurns: 0 });
  assert.deepEqual(screenTurns({ turns: 'nope' }).turns, []);
});

test('only the newest MAX_TURNS_READ are read, and the rest are counted', () => {
  const turns = MANY.slice(0, MAX_TURNS_READ + 3).map((t, i) => user(`t${i}`, t));
  const r = screenTurns(session(turns));
  assert.equal(r.turns.length, MAX_TURNS_READ); assert.equal(r.turns[0].id, 't3'); assert.equal(r.dropped.overLimit, 3);
});

test('noticeSession reports the counts, never shows the model a left-out turn, and keeps what a later statement says', async () => {
  const seen = [], s = store();
  const decide = async (prompt) => { seen.push(prompt); return { values: { keep: true, category: 'preference', kind: 'preference', text: 'Ty keeps his studio notes in plain text files.', subject: 'notes' } }; };
  const sess = session([user('u1', 'ok sure'), tia('a1', 'Your reminders are due.', { restricted: true }), user('u2', 'I keep my private bank pin in a drawer'), user('u3', OK2)]);
  const rep = await noticeSession(sess, { decide, store: s, now: () => NOW });
  assert.deepEqual([rep.userTurns, rep.candidates, rep.read, rep.proposed], [3, 1, 1, 1]);
  assert.deepEqual(rep.dropped, { tooShort: 1, afterRestricted: 1 });
  assert.equal(rep.kept.length, 1, 'the later statement is noticed');
  assert.equal(seen.length, 1); assert.ok(seen[0].includes(OK2)); assert.ok(!seen.join('').includes('private bank pin'), 'the turn right after a private read is never shown');
  assert.deepEqual((await noticeSession({ ...sess, mode: 'rehearsal' }, { decide, store: s })).skipped, 'mode');
});

test('what the noticer refused before still refuses: an invented specific, words that are not his, an explicit-only kind (n7 and the grounding check)', async () => {
  const s = store(), tries = [
    ['I might look at some new speakers at some point', { keep: true, category: 'about-you', kind: 'fact', text: 'Ty might look at some new Genelec speakers.' }, 'invented-specific'],
    ['I really enjoy slow walks near the river', { keep: true, category: 'preference', kind: 'preference', text: 'Ty collects antique barometers from auctions.' }, 'not-in-the-owners-words'],
    ['I take medication for my back pain each morning', { keep: true, category: 'about-you', kind: 'fact', text: 'Ty takes medication for his back pain each morning.' }, 'explicit-only'],
  ];
  for (const [said, values, why] of tries) {
    const sess = session([tia('a0', 'x', { restricted: true }), user('skip', 'ok go on please now'), user('u', said)]);   // he spoke after a private read
    const rep = await noticeSession(sess, { decide: async () => ({ values }), store: s });
    assert.equal(rep.kept.length, 0, why); assert.match(rep.refused[0].reason, new RegExp(`^${why}`), why);
  }
});

/* ── the stored noticing rows ─────────────────────────────────────────────────────────────────────────────────── */
const PLANTED = 'zebrafish-passphrase-7731';
test('logNotice stores counts and reason codes only, newest first, with no session id or word of his', () => {
  let t = NOW; const s = store(() => t);
  s.logNotice({ sessionId: `session-${PLANTED}`, userTurns: 9, candidates: 4, read: 3, proposed: 2, kept: ['m1'], reinforced: [], refused: [{ turnId: PLANTED, reason: 'invented-specific' }, { turnId: 'b', reason: 'invented-specific' }, { turnId: 'c', reason: `explicit-only:${PLANTED}!!` }],
    dropped: { afterRestricted: 2, tooShort: 1, 'bad key with words': 5, [PLANTED]: 3 } }, { episode: 'saved', mode: 'qwen-apple' });
  t += HOUR; s.logNotice({ sessionId: 's2', userTurns: 2, candidates: 0, read: 0, proposed: 0, kept: [], reinforced: [], refused: [], dropped: { question: 2 }, skipped: 'mode' });
  const rows = s.noticeLog();
  assert.equal(rows.length, 2); assert.equal(rows[0].skipped, 'mode', 'newest first');
  assert.deepEqual(rows[1], { at: NOW, mode: 'qwen-apple', userTurns: 9, candidates: 4, read: 3, proposed: 2, kept: 1, reinforced: 0, refused: { 'invented-specific': 2, 'explicit-only:zebrafish-passphrase-7731': 1 }, dropped: { afterRestricted: 2, tooShort: 1 }, skipped: null, episode: 'saved' });
  assert.ok(!JSON.stringify(rows).includes('session-'), 'no session id leaves the store');
  assert.deepEqual(s.noticeLog({ since: NOW + 1 }).map(r => r.skipped), ['mode'], 'since filters');
  assert.equal(s.noticeLog({ limit: 1 }).length, 1);
  // bad numbers are zero, never NaN
  s.logNotice({ userTurns: -4, candidates: Number.NaN, read: 'x', proposed: 1.9 }); const bad = s.noticeLog({ limit: 1 })[0];
  assert.deepEqual([bad.userTurns, bad.candidates, bad.read, bad.proposed], [0, 0, 0, 1]);
});

test('the noticing rows are bounded: 500 are kept, the oldest go', () => {
  let t = NOW; const s = store(() => t);
  for (let i = 0; i < 520; i++) { t += 1000; s.logNotice({ userTurns: i, refused: [], dropped: {} }); }
  const rows = s.noticeLog({ limit: 9999 });
  assert.equal(rows.length, 500); assert.equal(rows[0].userTurns, 519); assert.equal(rows.at(-1).userTurns, 20);
});

test('a finished session through the queue stores its row (and its episode state), and survives a new store on the same folder', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ge-queue-')), now = () => NOW;
  const s = createMemoryStore({ dir, now });
  const decide = async (_p, _i, schema) => (schema?.name === 'Episode' || schema?.fields?.some?.(f => f.name === 'summary') ? { values: { summary: 'Ty talked about his studio notes and how he keeps them in plain text files.', title: 'Studio notes' } } : { values: { keep: false } });
  const q = createNoticeQueue({ decide, store: s, now, idleMs: 0 });
  q.enqueue?.(session([user('u1', OK2), tia('a1', 'That sounds tidy; plain text keeps your notes easy to search and to back up.'), user('u2', 'I also back them up every Sunday night')]));
  for (let i = 0; i < 100 && s.noticeLog().length === 0; i++) { await new Promise(r => setTimeout(r, 20)); q.kick?.(0); }
  const row = s.noticeLog()[0];
  assert.ok(row, 'the decision was stored'); assert.deepEqual([row.userTurns, row.candidates], [2, 2]);
  assert.equal(createMemoryStore({ dir, now }).noticeLog().length, 1, 'it is on disk, not only in memory');
  q.shutdown?.();
});

/* ── the retirement reason ────────────────────────────────────────────────────────────────────────────────────── */
test('retiredByReason: fade, superseded, consolidated, deleted and forgotten are each set where that happens', () => {
  let t = NOW - 60 * DAY; const s = store(() => t);
  const noticed = (text) => s.put({ text, kind: 'fact', source: 'tai-noticed', category: 'about-you', sourceRefs: ['session:s1'] }, { by: 'noticer' }).memory;
  const owner = (text) => s.put({ text, kind: 'fact', source: 'owner' }, { by: 'owner' }).memory;
  const faded = noticed('Ty likes marmalade on toast in the morning'), old = noticed('Ty drinks coffee with milk each morning'), dupe = owner('Ty rides a bicycle to the studio daily'), gone = owner('Ty keeps bees near the river'), forgotten = noticed('Ty is learning the double bass this year');
  t = NOW - 25 * DAY;
  s.correct(old.id, { replacement: 'Ty drinks his coffee black now.' });
  s.sleepRetire(dupe.id, { reason: 'a duplicate of another memory', keptId: faded.id });
  s.remove(gone.id, { by: 'owner' });
  t = NOW;
  s.expire();   // the two noticed ones passed their 30 days
  const faded2 = s.get(faded.id); assert.ok(faded2.deletedAt, 'it faded');
  const by = s.retiredByReason();
  assert.equal(by.fade, 2, 'both noticed memories ran out their 30 days (expire)');
  assert.equal(by.superseded, 1); assert.equal(by.consolidated, 1); assert.equal(by.deleted, 1);
  assert.equal(by.forgotten ?? 0, 0);
  // the forget-everything-picked-up button
  const fresh = noticed('Ty plays the cello on Sundays with friends'); const n = s.forgetNoticed({ by: 'owner' });
  assert.ok(n.removed >= 1); assert.ok(s.get(fresh.id).deletedAt); assert.equal(s.retiredByReason().forgotten, n.removed);
  assert.equal(forgotten.id !== fresh.id, true);
  assert.equal(s.retiredByReason({ since: NOW + 1 }).forgotten ?? 0, 0, 'since filters');
});

test('a memory retired before the column existed is counted as not recorded, and the reason is a code never text', () => {
  const s = store();
  assert.deepEqual(s.retiredByReason(), { notRecorded: 0 });
  const m = s.put({ text: 'Ty prefers tea in the evening hours', kind: 'preference', source: 'owner' }, { by: 'owner' }).memory;
  s.remove(m.id, { by: 'owner' });
  assert.deepEqual(Object.keys(s.retiredByReason()).sort(), ['deleted', 'notRecorded']);
  assert.ok(!JSON.stringify(s.retiredByReason()).includes('tea'));
});

/* ── the two readers for probe stage memory-1 ─────────────────────────────────────────────────────────────────── */
const rowOf = (o) => ({ at: NOW - HOUR, mode: 'qwen-apple', userTurns: 5, candidates: 2, read: 2, proposed: 1, kept: 0, reinforced: 0, refused: {}, dropped: {}, skipped: null, episode: 'saved', ...o });
test('noticeLogMetrics: the counts by reason, whether it ran, and the last session', () => {
  const rows = [rowOf({ kept: 1, refused: { 'invented-specific': 2, 'explicit-only:health': 1, 'category:other': 1, 'not-in-the-owners-words': 3 }, dropped: { afterRestricted: 2, droppedRestricted: 1 } }),
    rowOf({ at: NOW - 30 * HOUR, candidates: 0, proposed: 0, read: 0, dropped: { afterRestricted: 4, restricted: 1, tooShort: 2 } }), rowOf({ at: NOW - 50 * HOUR, skipped: 'mode', candidates: 0, proposed: 0 }), rowOf({ at: NOW - 70 * HOUR, proposed: 0, episode: 'too-short' })];
  const m = noticeLogMetrics({ rows, queue: { queued: 2, running: false, active: true }, now: NOW });
  assertPlain(m);
  assert.deepEqual([m.sessionsStored, m.sessionsRead, m.userTurns, m.candidates, m.read, m.proposed, m.kept], [4, 4, 20, 4, 6, 1, 1]);
  assert.deepEqual([m.sessionsNoCandidates, m.sessionsNothingProposed, m.sessionsKept, m.skippedMode, m.skippedOther], [1, 1, 1, 1, 0]);
  assert.equal(m.droppedAfterRestricted, 6); assert.equal(m.droppedRestricted, 1); assert.equal(m.droppedTooShort, 2);
  assert.equal(m.refusedInventedSpecific, 2); assert.equal(m.refusedExplicitOnly, 1); assert.equal(m.refusedCategory, 1); assert.equal(m.refusedNotInTheOwnersWords, 3);
  assert.equal(m.hoursSinceLastSession, 1); assert.equal(m.hoursSinceLastKept, 1); assert.equal(m.episodesSaved, 3);
  assert.deepEqual([m.queued, m.running, m.conversationActive], [2, false, true]);
  assert.deepEqual([m.lastUserTurns, m.lastCandidates, m.lastProposed, m.lastKept], [5, 2, 1, 1]);
  const none = noticeLogMetrics({ rows: [], now: NOW }); assertPlain(none);
  assert.deepEqual([none.sessionsStored, none.hoursSinceLastSession, none.hoursSinceLastKept], [0, -1, -1]); assert.ok(!('queued' in none) && !('lastKept' in none));
  // only the last 20 are summed; the worst case fits the receipt
  const many = noticeLogMetrics({ rows: Array.from({ length: 50 }, (_, i) => rowOf({ at: NOW - i * HOUR })), now: NOW }); assert.equal(many.sessionsRead, 20); assert.equal(many.sessionsStored, 50);
  const worst = noticeLogMetrics({ rows: [rowOf({ dropped: Object.fromEntries(['restricted', 'afterRestricted', 'wordless', 'tooShort', 'tooLong', 'question', 'remember', 'objectPhrase', 'notFirstPerson', 'overLimit'].map(k => [k, 1])),
    refused: Object.fromEntries(['invented-specific', 'not-worth-keeping', 'text-length', 'not-in-the-owners-words', 'model-unavailable', 'explicit-only:health', 'category:x', 'something-else'].map(k => [k, 1])) })], queue: { queued: 1, running: true, active: false }, now: NOW });
  assertPlain(worst, { maxKeys: 64 });
});

test('retiredMetrics: each reason a metric, and what is live now by tier and kind', () => {
  const live = [{ kind: 'episode', tier: 'noticed' }, { kind: 'fact', tier: 'known' }, { kind: 'preference', tier: 'core' }, { kind: 'fact', tier: 'noticed' }, { kind: 'handover', tier: 'core' }, { kind: 'fact', tier: 'noticed', deletedAt: 5 }];
  const m = retiredMetrics({ byReason: { fade: 5, superseded: 2, consolidated: 3, deleted: 4, forgotten: 1, notRecorded: 7 }, memories: live });
  assertPlain(m);
  assert.deepEqual([m.liveTotal, m.liveEpisodes, m.liveFacts, m.livePreferences, m.liveNoticed, m.liveKnown, m.liveCore], [4, 1, 2, 1, 2, 1, 1]);
  assert.deepEqual([m.retiredFade, m.retiredSuperseded, m.retiredConsolidated, m.retiredDeleted, m.retiredForgotten, m.retiredNotRecorded], [5, 2, 3, 4, 1, 7]);
  assertPlain(retiredMetrics()); assert.equal(retiredMetrics().liveTotal, 0);
});
