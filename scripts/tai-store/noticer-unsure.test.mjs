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

test('two sessions are screened apart: a sentence kept in one is not a duplicate in the other', () => {
  assert.equal(screenTurns(session([user('a', GOOD)])).turns.length, 1);
  assert.equal(screenTurns({ ...session([user('a', GOOD)]), sessionId: 'sess-v' }).turns.length, 1);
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
      { id: 't2', role: 'user', text: 'I keep my studio notes in plain text files', unsure: 'not-a-reason' },
      { id: 't3', role: 'user', text: 'I am learning to play the double bass this year', unsure: { drop: 1 } },
    ];
    assert.equal((await post('session-ended', { session: { sessionId: 'route-1', mode: 'qwen-apple', startedAt: Date.now(), turns } })).queued, 1);
    await post('session-active', { active: false });
    const st = await post('notice-now', {});
    assert.equal(st.last?.dropped?.suppressedWords, 1, 'the valid reason arrived and was counted');
    assert.equal(st.last.userTurns, 3);
    assert.equal(st.last.candidates, 2, 'an invalid value is no reason to drop the turn');
  } finally { server.close(); tai.shutdown?.(); rmSync(r, { recursive: true, force: true }); }
});
