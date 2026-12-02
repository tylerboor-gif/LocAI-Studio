// v6.8.8.4 Gate B1: memory does not learn from speech the voice layer was unsure of. A turn marked `unsure` (held during
// playback, suppressed words, overlapping audio, closed while voiced) is never offered to the noticer, decided from the
// turn's own field and never from its words; near-identical sentences of one session are kept once; the launcher's
// session-ended route keeps a valid `unsure` and drops anything else.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { screenTurns, noticeSession } from './noticer.mjs';
import { createMemoryStore } from './memory.mjs';
import { noticeLogMetrics } from './g0Diagnostics.mjs';
import { createTaiServices } from '../locai-tai-services.mjs';

const user = (id, text, extra = {}) => ({ id, role: 'user', text, ...extra });
const session = (turns) => ({ sessionId: 'sess-u', mode: 'qwen-apple', startedAt: 1, turns });
const GOOD = 'I usually drink my tea strong in the morning';
const KEYS = { 'held-during-playback': 'heldDuringPlayback', 'suppressed-words': 'suppressedWords', 'overlapping-audio': 'overlappingAudio', 'closed-while-voiced': 'closedWhileVoiced' };

test('each of the four unsure reasons drops the turn and is counted under its own key', () => {
  for (const [why, key] of Object.entries(KEYS)) {
    const r = screenTurns(session([user('a', GOOD, { unsure: why })]));
    assert.deepEqual(r.turns, [], why);
    assert.deepEqual(r.dropped, { [key]: 1 }, why);
    assert.equal(r.userTurns, 1);
  }
});

test('the drop reads the field, never the words: the same words without it are noticed; an unknown value is not a drop', () => {
  const r = screenTurns(session([user('a', GOOD, { unsure: 'held-during-playback' }), user('b', GOOD.replace('tea', 'coffee')), user('c', 'I keep my studio notes in plain text files', { unsure: 'something-else' })]));
  assert.deepEqual(r.turns.map(t => t.id), ['b', 'c']);
  assert.deepEqual(r.dropped, { heldDuringPlayback: 1 });
  assert.equal(r.turns.length + Object.values(r.dropped).reduce((n, x) => n + x, 0), r.userTurns, 'every turn is read or counted');
});

test('an unsure turn is never shown to the model by noticeSession, and the report carries the count', async () => {
  const seen = [], store = createMemoryStore({ dir: mkdtempSync(join(tmpdir(), 'unsure-')), now: () => 1_000 });
  const decide = async (prompt) => { seen.push(prompt); return { values: { keep: false } }; };
  const rep = await noticeSession(session([user('a', 'I am in a long term commitment with my work', { unsure: 'overlapping-audio' }), user('b', 'I keep my studio notes in plain text files')]), { decide, store, now: () => 1_000 });
  assert.equal(rep.dropped.overlappingAudio, 1);
  assert.equal(seen.length, 1);
  assert.ok(!seen.join('').includes('long term commitment'));
  assert.ok(seen.join('').includes('studio notes'));
});

test('near-identical sentences of one session are kept once; different sentences are all kept', () => {
  const r = screenTurns(session([user('a', GOOD), user('b', 'I usually drink my tea very strong in the morning'), user('c', 'I usually drink my tea strong in the morning.'), user('d', 'I keep my studio notes in plain text files')]));
  assert.deepEqual(r.turns.map(t => t.id), ['a', 'd']);
  assert.deepEqual(r.dropped, { nearDuplicate: 2 });
});

test('memory-1 gets a count for each exclusion (dropped<Key>) and the worst case still fits the receipt', () => {
  const dropped = Object.fromEntries(['restricted', 'afterRestricted', 'wordless', 'tooShort', 'tooLong', 'question', 'remember', 'objectPhrase', 'notFirstPerson', 'overLimit', 'heldDuringPlayback', 'suppressedWords', 'overlappingAudio', 'closedWhileVoiced', 'nearDuplicate'].map((k, i) => [k, i + 1]));
  const row = { at: 1000, mode: 'qwen-apple', userTurns: 5, candidates: 2, read: 2, proposed: 1, kept: 0, reinforced: 0, refused: Object.fromEntries(['invented-specific', 'not-worth-keeping', 'text-length', 'not-in-the-owners-words', 'model-unavailable', 'explicit-only:health', 'category:x', 'something-else'].map(k => [k, 1])), dropped, skipped: null, episode: 'saved' };
  const m = noticeLogMetrics({ rows: [row], queue: { queued: 1, running: true, active: false }, now: 2000 });
  assert.deepEqual([m.droppedHeldDuringPlayback, m.droppedSuppressedWords, m.droppedOverlappingAudio, m.droppedClosedWhileVoiced, m.droppedNearDuplicate], [11, 12, 13, 14, 15]);
  assert.ok(Object.keys(m).length <= 64, `${Object.keys(m).length} keys`);
  for (const [k, v] of Object.entries(m)) { assert.match(k, /^[a-z][a-zA-Z0-9_]{0,47}$/, k); assert.ok(typeof v === 'number' || typeof v === 'boolean', k); }
});

const H = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
test('the session-ended route keeps a valid unsure on a turn and drops any other value (checked through the notice report)', async () => {
  const r = mkdtempSync(join(tmpdir(), 'locai-unsure-'));
  const env = { LOCAI_TAI_NATIVE_FIXTURE: '1', LOCAI_TAI_MEMORY_DIR: join(r, 'mem'), LOCAI_TAI_TELEMETRY_DIR: join(r, 'tel'), LOCAI_TAI_NOTICE_IDLE_MS: '600000' };
  const tai = createTaiServices({ selfRoot: r, envValue: (k) => env[k], platform: 'linux' });
  const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c, b) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${server.address().port}/tai/memory/`;
  const post = async (p, body) => (await fetch(base + p, { method: 'POST', headers: H, body: JSON.stringify(body) })).json();
  try {
    await post('session-active', { active: true });
    const turns = [
      { id: 't1', role: 'user', text: GOOD, unsure: 'suppressed-words' },
      { id: 't2', role: 'user', text: 'Is the studio free on Friday', unsure: 'not-a-reason' },
      { id: 't3', role: 'user', text: 'Where did I leave the spare cable', unsure: { drop: 1 } },
      { id: 't4', role: 'user', text: GOOD, unsure: 'closed-while-voiced' },
    ];
    assert.equal((await post('session-ended', { session: { sessionId: 'route-1', mode: 'qwen-apple', startedAt: Date.now(), summary: 'A short chat about the studio and some tea, with nothing left open.', turns } })).queued, 1);
    await post('session-active', { active: false });
    const st = await post('notice-now', {});
    assert.equal(st.last?.dropped?.suppressedWords, 1, 'the valid reason arrived and was counted');
    assert.equal(st.last.dropped?.closedWhileVoiced, 1);
    // a turn with an invalid value is screened by its words as any other (here: a question), never as unsure
    assert.deepEqual(st.last.dropped, { suppressedWords: 1, closedWhileVoiced: 1, question: 2 });
    assert.equal(st.last.userTurns, 4);
  } finally { server.close(); tai.shutdown?.(); rmSync(r, { recursive: true, force: true }); }
});
