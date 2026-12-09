// v6.8.8.7 session 5, Gate F9 (Mac side): when Ty asked her to keep something (her remember tool), the keeper's explicit-only
// screen lets health, money and other people through; every other rule of the keeper stands. Made-up words; a stub decide and
// a stub store; no model, no network, no clock. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { keepTold, judgeProposal, explicitRefusal, grounding, GROUNDING, EXPLICIT_KEEP_INSTRUCTIONS, NOTICE_INSTRUCTIONS } from './noticer.mjs';

const WORDS = "Remember that my brother's name is Oswin.";
const GOOD = { keep: true, text: "Ty's brother's name is Oswin.", kind: 'fact', category: 'other-person', subject: 'brother', owed: false };
const stubStore = () => { const puts = []; return { puts, put: (m, o) => { puts.push({ m, o }); return { memory: { id: 'mem-1', ...m }, duplicate: false }; } }; };
const deciding = (values, seen = []) => async (prompt, instructions, schema) => { seen.push({ prompt, instructions, schema }); return { values }; };

test('explicit: "Remember that my brother\'s name is Oswin." is kept, with the explicit instructions', async () => {
  const store = stubStore(), seen = [];
  const r = await keepTold({ id: 't1', text: WORDS }, { decide: deciding(GOOD, seen), store, sessionId: 's1', explicit: true, now: () => 1_700_000_000_000 });
  assert.ok(r.kept, `nothing kept: ${JSON.stringify(r)}`);
  assert.equal(r.kept.text, GOOD.text); assert.equal(store.puts.length, 1); assert.equal(store.puts[0].m.category, 'other-person');
  assert.match(store.puts[0].m.why, /someone in your life/, 'the why names it in plain words');
  assert.equal(seen[0].instructions, EXPLICIT_KEEP_INSTRUCTIONS, 'the read is told he asked');
  assert.ok(EXPLICIT_KEEP_INSTRUCTIONS.startsWith(NOTICE_INSTRUCTIONS) && EXPLICIT_KEEP_INSTRUCTIONS.length > NOTICE_INSTRUCTIONS.length);
});

test('without explicit the same words are refused by the screen, and the model is never asked', async () => {
  const store = stubStore(); let asked = 0;
  const r = await keepTold({ id: 't1', text: WORDS }, { decide: async () => { asked++; return { values: GOOD }; }, store });
  assert.equal(r.kept, null); assert.equal(r.refused, 'explicit-only:other-person'); assert.equal(asked, 0); assert.equal(store.puts.length, 0);
});

test('without explicit the instructions are the usual ones', async () => {
  const seen = [];
  await keepTold({ id: 't1', text: 'Remember that I keep my bees in a hive behind the barn' }, { decide: deciding({ ...GOOD, text: 'Ty keeps bees in a hive behind the barn.', category: 'about-you' }, seen), store: stubStore() });
  assert.equal(seen[0].instructions, NOTICE_INSTRUCTIONS);
});

test('judgeProposal: explicit lets health, money and other-person through, and only those', () => {
  const turn = { id: 't', text: WORDS };
  assert.ok(judgeProposal(turn, GOOD, { explicit: true }).keep, 'kept when he asked');
  assert.equal(judgeProposal(turn, GOOD).refuse, 'explicit-only:other-person', 'refused when he did not');
  const h = judgeProposal({ id: 't', text: 'Remember that my doctor moved my checkup to the spring.' }, { keep: true, text: 'Ty\'s doctor moved his checkup to the spring.', kind: 'fact', category: 'health' }, { explicit: true });
  assert.ok(h.keep, JSON.stringify(h)); assert.equal(h.keep.category, 'health');
  assert.match(judgeProposal(turn, { ...GOOD, category: 'small-talk' }, { explicit: true }).refuse, /^category:/, 'a passing category is still refused');
  assert.equal(judgeProposal(turn, { ...GOOD, keep: false }, { explicit: true }).refuse, 'not-worth-keeping');
});

test('judgeProposal: explicit still refuses what is not in his words and what names something he never said', () => {
  const turn = { id: 't', text: WORDS };
  assert.equal(judgeProposal(turn, { ...GOOD, text: 'Ty enjoys long walks along the river on weekends.' }, { explicit: true }).refuse, 'not-in-the-owners-words');
  assert.equal(judgeProposal(turn, { ...GOOD, text: "Ty's brother's name is Oswin Hartley." }, { explicit: true }).refuse, 'invented-specific');
  assert.equal(judgeProposal(turn, { ...GOOD, text: 'Oswin.' }, { explicit: true }).refuse, 'text-length');
});

test('explicitRefusal: names the screen only when he did not ask', () => {
  assert.equal(explicitRefusal(WORDS), 'explicit-only:other-person'); assert.equal(explicitRefusal(WORDS, true), null);
  assert.equal(explicitRefusal('I keep my bees behind the barn.'), null);
});

test('the brief\'s own wording is kept: "named" against "name" and a possessive are grounded, an invented name is still refused', async () => {
  const proposal = "Ty's brother is named Oswin.";
  assert.ok(grounding(proposal, WORDS) >= GROUNDING, `grounding ${grounding(proposal, WORDS)}`);
  const store = stubStore();
  const r = await keepTold({ id: 't1', text: WORDS }, { decide: deciding({ ...GOOD, text: proposal }), store, explicit: true, now: () => 1_700_000_000_000 });
  assert.ok(r.kept, JSON.stringify(r)); assert.equal(r.kept.text, proposal);
  assert.equal(judgeProposal({ id: 't', text: WORDS }, { ...GOOD, text: "Ty's brother is named Oswin Carter." }, { explicit: true }).refuse, 'invented-specific');
});
