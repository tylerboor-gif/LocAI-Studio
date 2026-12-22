// v6.8.8.10 session 1, Gate A4: his starred replies as tone examples, the launcher's side. sleepTeacher.mjs styleExamples (favorites only,
// newest three, one per asked turn, at most 600 characters in all, oldest first) and the route GET /tai/sleep/style-examples over a real
// createSleepService with a stand-in memory; rows are posted through the teacher route (a starred reply is a favorite row).
// Made-up replies, temp folders, a fixed clock, no model, no network. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { createMemoryStore } from './memory.mjs';
import { createSleepService } from './sleep.mjs';
import { styleExamples, STYLE_EXAMPLES_MAX, STYLE_EXAMPLES_CHARS } from './sleepTeacher.mjs';

const HOUR = 3_600_000;
const NOW = new Date(2031, 0, 6, 14).getTime();   // a fixed quiet-time afternoon
const row = (id, text, keptAt, over = {}) => ({ favorite: true, askedTurnId: id, student: 'local', keptAt, reference: { text, tool: null }, ...over });

test('A4: the three newest favorites, oldest first; a reply that is not a favorite is never one', () => {
  assert.equal(STYLE_EXAMPLES_MAX, 3); assert.equal(STYLE_EXAMPLES_CHARS, 600);
  const rows = [row('a', 'Reply a here.', 1), row('b', 'Reply b here.', 2), row('c', 'Reply c here.', 3), row('d', 'Reply d here.', 4), row('plain', 'Not starred reply.', 5, { favorite: false }), row('e', 'Reply e here.', 0)];
  assert.deepEqual(styleExamples(rows), ['Reply b here.', 'Reply c here.', 'Reply d here.'], 'newest three of the favorites, oldest first');
  assert.deepEqual(styleExamples([...rows].reverse()), styleExamples(rows), 'the same whatever order the file lists them');
  assert.deepEqual(styleExamples([row('x', 'Only one.', 1)]), ['Only one.']);
  assert.deepEqual(styleExamples([]), []); assert.deepEqual(styleExamples(undefined), []);
  assert.deepEqual(styleExamples([row('p', 'Plain.', 1, { favorite: false }), row('q', 'Plain too.', 2, { favorite: undefined })]), [], 'no favorite, none');
  assert.deepEqual(styleExamples([row('f', 'Forgotten reply.', 1, { kind: 'forget' })]), [], 'a forget marker is not an example');
  assert.deepEqual(styleExamples([row('g', '   ', 1), row('h', 'Kept one.', 2)]), ['Kept one.'], 'an empty reply is skipped');
});

test('A4: one example per asked turn, the newest of its rows; whitespace is folded', () => {
  const rows = [row('same', 'Older words.', 1, { student: 'pcc' }), row('same', 'Newer   words\nhere.', 2), row('other', 'Another.', 0)];
  assert.deepEqual(styleExamples(rows), ['Another.', 'Newer words here.']);
});

test('A4: all together at most 600 characters, the newest kept whole first', () => {
  const long = (c) => c.repeat(400);
  const rows = [row('a', long('a'), 1), row('b', long('b'), 2), row('c', long('c'), 3)];
  const out = styleExamples(rows);
  assert.ok(out.join('').length <= STYLE_EXAMPLES_CHARS, `total ${out.join('').length}`);
  assert.ok(out.length >= 1 && out.length <= 3);
  assert.ok(out.at(-1).startsWith('c'), 'the newest is the last, and is there');
  const many = Array.from({ length: 10 }, (_, i) => row(`m${i}`, `Reply number ${i} of the starred ones, about forty chars.`, i));
  const m = styleExamples(many); assert.ok(m.length <= 3); assert.ok(m.join('').length <= 600);
  assert.deepEqual(styleExamples(many), m, 'stable: the same rows give the same list');
  assert.ok(styleExamples(rows, { maxChars: 100 }).join('').length <= 100, 'the bound is a parameter too');
});

function service() {
  let t = NOW; const store = createMemoryStore({ dir: mkdtempSync(join(tmpdir(), 'se-mem-')), now: () => t });
  const svc = createSleepService({ dir: mkdtempSync(join(tmpdir(), 'se-dir-')), memory: () => store, turns: () => [], decide: async () => ({ values: {} }), now: () => t, autoTick: false,
    conversationLive: () => false, critical: () => false, idleWork: () => true, rules: () => ({ rules: [] }), setPin: () => {}, routingSet: () => ({ samples: [{ id: 'r1', input: 'hello', intent: 'chat' }], router: { instructions: 'B', schema: {} } }) });
  const req = (method, b) => { const r = Readable.from(b === undefined ? [] : [Buffer.from(JSON.stringify(b))]); r.method = method; r.headers = { host: '127.0.0.1:5173', 'x-locai-client': 'locai-app', 'content-type': 'application/json', ...(b === undefined ? {} : { 'content-length': String(Buffer.byteLength(JSON.stringify(b))) }) }; r.socket = { remoteAddress: '127.0.0.1' }; return r; };
  const call = async (method, route, b) => { let out = null; const handled = await svc.handle(new URL(`http://127.0.0.1/tai/sleep/${route}`), req(method, b), (code, o) => { out = { code, ...o }; }); return { handled, out }; };
  const star = (id, text, favorite = true) => call('POST', 'teacher', { askedTurnId: id, sessionId: 's1', at: t - HOUR, intent: 'chat', student: 'local', by: favorite ? 'favorite' : 'paid', favorite, reference: { text, tool: null }, request: { messages: [{ role: 'system', content: 'P.' }, { role: 'user', content: 'Q' }] } });
  return { call, star, tick: () => { t += HOUR; } };
}
test('A4: GET /tai/sleep/style-examples gives his starred replies, bounded, and a plain kept reply never', async () => {
  const w = service();
  const none = await w.call('GET', 'style-examples'); assert.equal(none.handled, true); assert.deepEqual(none.out.examples, [], 'no star, none');
  for (const [id, text, fav] of [['u1', 'Short and warm.', true], ['u2', 'A plain reply, never starred.', false], ['u3', 'Quick, no offers.', true], ['u4', 'Dry and brief.', true], ['u5', 'Fourth star, the oldest drops.', true]]) { assert.equal((await w.star(id, text, fav)).out.code, 200, id); w.tick(); }
  const got = await w.call('GET', 'style-examples');
  assert.deepEqual(got.out.examples, ['Quick, no offers.', 'Dry and brief.', 'Fourth star, the oldest drops.'], 'the newest three starred, oldest first');
  assert.ok(got.out.examples.join('').length <= 600);
  assert.ok(!got.out.examples.some((x) => x.includes('never starred')));
});
