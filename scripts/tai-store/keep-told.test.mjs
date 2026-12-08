// v6.8.8.6 session 6B Gate C (C3, C7): she keeps what Ty tells her to keep, in the turn. keepTold is the noticer's own read
// and rules through one call; replaceKept changes or takes back only the memory she kept a moment ago. $0; no model; made-up data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { keepTold, screenTurns, noticeSession, KEPT_FIELD } from './noticer.mjs';
import { createMemoryStore } from './memory.mjs';

const T0 = 1_700_000_000_000;
const rig = () => { let t = T0; const store = createMemoryStore({ dir: mkdtempSync(join(tmpdir(), 'keep-')), now: () => t }); return { store, tick: (ms) => { t += ms; }, now: () => t }; };
const WORDS = 'Remember that I keep my bees in a hive behind the barn';
const GOOD = { keep: true, text: 'Ty keeps bees in a hive behind the barn.', kind: 'fact', category: 'about-you', subject: 'bees', owed: false };
const deciding = (values, seen = []) => async (prompt, _i, schema) => { seen.push({ prompt, schema }); return { values }; };

test('keepTold puts what he told her as a core tai-learned memory, by tai, with the noticer\'s own rules', async () => {
  const { store, now } = rig(), seen = [];
  const r = await keepTold({ id: 't1', text: WORDS }, { decide: deciding(GOOD, seen), store, sessionId: 's1', now });
  assert.ok(r.kept, `nothing kept: ${JSON.stringify(r)}`);
  assert.equal(r.kept.source, 'tai-learned', 'what he asked for is his own ask, written as learner.ts writes remember');
  assert.equal(r.kept.text, GOOD.text);
  assert.equal(r.duplicate, false);
  assert.equal(seen[0].prompt, `Ty said: ${WORDS}`, 'no memory before: the prompt is only his words');
  assert.ok(!seen[0].schema.fields.some(f => f.name === KEPT_FIELD.name), 'no corrects_kept field when nothing was kept before');
});

test('the same keep again is a duplicate, not a second memory', async () => {
  const { store, now } = rig();
  const a = await keepTold({ id: 't1', text: WORDS }, { decide: deciding(GOOD), store, now });
  const b = await keepTold({ id: 't2', text: WORDS }, { decide: deciding(GOOD), store, now });
  assert.equal(b.duplicate, true, 'the second is the same memory');
  assert.equal(b.kept.id, a.kept.id, 'the same memory id, not a second one');
});

test('health, money and another person are refused (explicit-only), and the model is never shown them', async () => {
  const { store } = rig(); let asked = 0;
  const r = await keepTold({ id: 't1', text: 'Remember that my doctor changed my medication dose last week' }, { decide: async () => { asked++; return { values: GOOD }; }, store });
  assert.equal(r.kept, null);
  assert.match(String(r.refused), /^explicit-only:/);
  assert.equal(asked, 0, 'an explicit-only turn never reaches the model');
});

test('a proposal that is not in his words, or invents a name, is refused with its reason, and nothing is stored', async () => {
  const { store } = rig();
  const bad = await keepTold({ id: 't1', text: WORDS }, { decide: deciding({ ...GOOD, text: 'Ty keeps Italian bees in a Langstroth hive behind the barn.' }), store });
  assert.equal(bad.kept, null); assert.equal(bad.refused, 'invented-specific');
  const no = await keepTold({ id: 't2', text: WORDS }, { decide: deciding({ ...GOOD, keep: false }), store });
  assert.equal(no.refused, 'not-worth-keeping');
  assert.equal(store.list({}).length, 0, 'a refusal stores nothing');
});

test('a wordless turn, and a model that fails or is aborted, keep nothing and say why', async () => {
  const { store } = rig();
  assert.equal((await keepTold({ id: 't1', text: '.' }, { decide: deciding(GOOD), store })).refused, 'wordless');
  assert.equal((await keepTold({ id: 't2', text: WORDS }, { decide: async () => { throw new Error('down'); }, store })).refused, 'model-unavailable');
  const ac = new AbortController(); ac.abort();
  assert.equal((await keepTold({ id: 't3', text: WORDS }, { decide: async () => { throw new Error('gone'); }, store, signal: ac.signal })).refused, 'interrupted');
});

test('correctOnly with nothing kept before is refused without asking the model; with a memory it reads only whether he changes it', async () => {
  const { store, now } = rig(); let asked = 0;
  const none = await keepTold({ id: 't2', text: 'No, it is behind the shed' }, { decide: async () => { asked++; return { values: {} }; }, store, correctOnly: true });
  assert.equal(none.refused, 'nothing-kept-before'); assert.equal(asked, 0);
  const first = await keepTold({ id: 't1', text: WORDS }, { decide: deciding(GOOD), store, now });
  const seen = [];
  const same = await keepTold({ id: 't2', text: 'What is the weather like today' }, { decide: deciding({ corrects_kept: false }, seen), store, correctOnly: true, kept: { id: first.kept.id, text: first.kept.text }, now });
  assert.equal(same.refused, 'no-correction', 'a turn after a keep that is not a correction keeps nothing');
  assert.match(seen[0].prompt, /^TIA had just kept: Ty keeps bees/, 'the read is given the memory she kept');
  assert.ok(seen[0].schema.fields.some(f => f.name === 'corrects_kept'), 'with a memory before, the typed corrects_kept field is asked');
  assert.equal(store.list({}).length, 1, 'no second memory');
});

test('a correction replaces what she just kept: the old one is gone from Memory, the new one is core and tai-learned', async () => {
  const { store, now } = rig();
  const first = await keepTold({ id: 't1', text: WORDS }, { decide: deciding(GOOD), store, now });
  const fixed = { ...GOOD, keep: true, corrects_kept: true, text: 'Ty keeps bees in a hive behind the shed.' };
  const r = await keepTold({ id: 't2', text: 'No, the hive is behind the shed' }, { decide: deciding(fixed), store, kept: { id: first.kept.id, text: first.kept.text }, sessionId: 's1', now });
  assert.ok(r.kept, `not replaced: ${JSON.stringify(r)}`);
  assert.equal(r.corrected.id, first.kept.id);
  assert.equal(r.removed, false);
  assert.match(r.kept.text, /shed/);
  assert.equal(r.kept.source, 'tai-learned');
  assert.equal(store.get(first.kept.id)?.deletedAt ? 'gone' : 'live', 'gone', 'the old memory is retired');
  assert.deepEqual(store.list({}).map(m => m.text), ['Ty keeps bees in a hive behind the shed.']);
});

test('a take-back removes it: nothing replaces it', async () => {
  const { store, now } = rig();
  const first = await keepTold({ id: 't1', text: WORDS }, { decide: deciding(GOOD), store, now });
  const r = await keepTold({ id: 't2', text: 'Actually forget that, I do not keep bees' }, { decide: deciding({ keep: false, corrects_kept: true }), store, kept: { id: first.kept.id, text: first.kept.text }, now });
  assert.equal(r.removed, true); assert.equal(r.kept, null); assert.equal(r.corrected.id, first.kept.id);
  assert.equal(store.list({}).length, 0, 'the memory is gone');
});

test('replaceKept refuses an older memory (past ten minutes), a memory of his own hand and a missing one', async () => {
  const { store, tick, now } = rig();
  const kept = await keepTold({ id: 't1', text: WORDS }, { decide: deciding(GOOD), store, now });
  const hand = store.put({ text: 'Ty prefers tea in the morning', kind: 'preference', source: 'owner' }, { by: 'owner' }).memory;
  assert.equal(store.replaceKept(hand.id, 'Ty prefers coffee').reason, 'not-just-kept', 'his own memory changes only by his hand');
  assert.equal(store.replaceKept('mem-nope', 'x').reason, 'not-just-kept');
  tick(10 * 60_000 + 1);
  const late = store.replaceKept(kept.kept.id, 'Ty keeps bees elsewhere');
  assert.deepEqual(late, { replaced: false, reason: 'not-just-kept' });
  assert.ok(!store.get(kept.kept.id).deletedAt, 'a refused replacement leaves the memory as it was');
  assert.equal(store.get(hand.id).text, 'Ty prefers tea in the morning');
});

test('screenTurns drops a turn that was kept in its turn (kept: true) and counts it under keptInTurn; the same words unmarked are read', () => {
  const user = (id, text, extra = {}) => ({ id, role: 'user', text, ...extra });
  const text = 'I keep my studio notes in plain text files';
  const r = screenTurns({ sessionId: 's', mode: 'qwen-apple', startedAt: 1, turns: [user('a', text, { kept: true }), user('b', text.replace('studio', 'garden'))] });
  assert.deepEqual(r.turns.map(t => t.id), ['b']);
  assert.deepEqual(r.dropped, { keptInTurn: 1 });
});

test('C7: a turn the per-session limit leaves unread is named per-session-limit, in order', async () => {
  const { store, now } = rig();
  const user = (id, text) => ({ id, role: 'user', text });
  const lines = ['I brew pour over coffee every single morning', 'I keep my studio notes in plain text files', 'I write songs on a nylon string guitar', 'I run along the river on weekday mornings', 'I repair vintage synthesizers in my garage', 'I plan to write one new song every month'];
  let n = 0;
  const decide = async (prompt) => { const said = prompt.replace(/^Ty said: /, ''); return { values: { keep: true, text: `Ty ${said.replace(/^I /, '')}.`.replace(/\bmy\b/g, 'his').replace(/\bI\b/g, 'he'), kind: 'fact', category: 'about-you', subject: `thing ${++n}`, owed: false } }; };
  const rep = await noticeSession({ sessionId: 's', mode: 'qwen-apple', startedAt: 1, turns: lines.map((t, i) => user(`m${i}`, t)) }, { decide, store, now });
  const limited = rep.refused.filter(x => x.reason === 'per-session-limit');
  assert.ok(rep.kept.length + rep.reinforced.length >= 1, `nothing was kept to reach a limit: ${JSON.stringify(rep)}`);
  assert.equal(limited.length, 1, `six keepable statements against a limit of five leave exactly one unread, named: ${JSON.stringify(rep.refused)}`);
  for (const x of limited) assert.ok(/^m\d$/.test(x.turnId), 'each unread turn is named by its turn id');
  assert.equal(rep.read + limited.length, rep.candidates, 'every candidate is either read or named as left unread, none lost');
});
