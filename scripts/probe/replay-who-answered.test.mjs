// v6.8.8.7 session 5, Gates F9, F11, F12 (probe kit): the replay's answeredBy column says who answered in plain words (never
// "qwen" for a private-cloud or paid turn), a command-free sentence misses when LocAI asked to run or ran a Mac command, and
// modelText cuts LocAI's closing line. Made-up records only; no clock, no Mac, no model. $0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { whoAnswered, localWords, judgeTurn, replayCsv, judgeReplay, modelText, MISS_WORDS, EXPECT_ORDER, CSV_COLUMNS, COMMAND_ACTS } from './probes/replay-lib.mjs';

const T0 = 5_000_000;
const rec = (text, o = {}) => ({ at: T0 + 10, text: { prompt: text, response: o.response ?? 'Sure thing.' }, route: o.route ?? {}, stages: o.stages ?? { firstAudioOut: 1 }, ...(o.rest ?? {}) });
const turnOf = (act, expect = {}) => ({ id: 'x1', conversation: 'a', act, text: 'A made-up sentence about plums.', expect });
const MAC = { kind: 'open_app', outcome: 'asked', by: 'deep-brain' };

test('whoAnswered: the private cloud, the paid model by name, real Qwen, Apple, Cloud Pro and LocAI\'s own line', () => {
  assert.equal(whoAnswered({ answeredBy: 'qwen', route: { deepBrain: 'pcc' } }), 'the private cloud');
  assert.equal(whoAnswered({ answeredBy: 'qwen', route: { deepBrain: 'paid', paidModel: 'Claude Sonnet 5.5' } }), 'Claude Sonnet 5.5');
  assert.equal(whoAnswered({ answeredBy: 'qwen', route: { deepBrain: 'paid' } }), 'the paid model', 'a paid turn with no name is still not Qwen');
  assert.equal(whoAnswered({ answeredBy: 'qwen', route: { deepBrain: 'qwen' } }), 'Qwen on this Mac');
  assert.equal(whoAnswered({ answeredBy: 'qwen', route: {} }), 'Qwen on this Mac');
  assert.equal(whoAnswered({ answeredBy: 'apple', route: {} }), 'Apple on this Mac');
  assert.equal(whoAnswered({ answeredBy: 'qwen', route: { deepBrain: 'cloud-pro' } }), 'Cloud Pro');
  assert.equal(whoAnswered({ answeredBy: 'none', route: { request: 'hold' } }), 'Apple on this Mac, holding');
  assert.equal(whoAnswered({ answeredBy: 'none', route: { request: 'hold', deepBrain: 'pcc' } }), 'the private cloud, holding');
  assert.equal(whoAnswered({ answeredBy: 'none', route: { macCommand: MAC } }), "LocAI's own line");
  assert.equal(whoAnswered({ route: { answeredBy: 'apple' } }), 'Apple on this Mac', 'read from the route when the record has none');
  assert.equal(whoAnswered({}), ''); assert.equal(whoAnswered(undefined), '');
  for (const deepBrain of ['pcc', 'paid', 'cloud-pro']) assert.doesNotMatch(whoAnswered({ answeredBy: 'qwen', route: { deepBrain, paidModel: 'Some Model' } }), /qwen/i);
});

// v6.8.8.9 s9 (B3), rule 19: "Qwen on this Mac" was every local-seat row's label, Gemma's too. The local model is named from the
// record's key through its profile (scripts/local-models.json); a record with no key keeps Qwen's (the legacy rule).
test('whoAnswered: a Gemma row names Gemma, never Qwen; a record with no key is Qwen\'s', () => {
  assert.equal(whoAnswered({ answeredBy: 'qwen', localModel: 'gemma4-e4b', route: { deepBrain: 'qwen' } }), 'Gemma on this Mac');
  assert.equal(whoAnswered({ answeredBy: 'qwen', localModel: 'gemma4-e4b', route: {} }), 'Gemma on this Mac', 'the seat with no deep brain recorded');
  assert.equal(whoAnswered({ answeredBy: 'qwen', route: { deepBrain: 'qwen', localModel: 'gemma4-e4b' } }), 'Gemma on this Mac', 'the key on the route');
  assert.equal(whoAnswered({ answeredBy: 'apple-then-qwen', localModel: 'gemma4-e4b', route: { deepBrain: 'qwen' } }), 'Apple on this Mac, then Gemma on this Mac');
  assert.equal(whoAnswered({ answeredBy: 'none', localModel: 'gemma4-e4b', route: { request: 'hold', deepBrain: 'qwen' } }), 'Gemma on this Mac, holding');
  for (const r of [{ answeredBy: 'qwen', localModel: 'gemma4-e4b', route: { deepBrain: 'qwen' } }, { answeredBy: 'qwen', localModel: 'gemma4-e4b', route: {} }]) assert.doesNotMatch(whoAnswered(r), /qwen/i);
  assert.equal(whoAnswered({ answeredBy: 'qwen', localModel: 'qwen3.5-4b', route: { deepBrain: 'qwen' } }), 'Qwen on this Mac');
  assert.equal(localWords({}), 'Qwen on this Mac', 'no key: Qwen\'s'); assert.equal(localWords({ localModel: 'qwen' }), 'Qwen on this Mac', 'the legacy value');
  assert.equal(localWords({ localModel: 'made-up-9b' }), 'made-up-9b on this Mac', 'a key with no profile is named by its key, never as Qwen');
  assert.equal(whoAnswered({ answeredBy: 'qwen', localModel: 'gemma4-e4b', route: { deepBrain: 'pcc' } }), 'the private cloud', 'the deep seat\'s brain wins over a stray key');
});

test('replayCsv: the answeredBy column holds the plain words, never "qwen" for a private-cloud or paid turn', () => {
  const t2 = ['p1', 'p2', 'q1', 'g1'].map((id, i) => ({ id, conversation: 'a', act: 'answer', text: `Made-up sentence number ${i}`, expect: {} }));
  const records = [
    { ...rec('Made-up sentence number 0', { route: { answeredBy: 'qwen', deepBrain: 'pcc' } }), answeredBy: 'qwen', at: T0 + 1 },
    { ...rec('Made-up sentence number 1', { route: { answeredBy: 'qwen', deepBrain: 'paid', paidModel: 'Claude Sonnet 5.5' } }), answeredBy: 'qwen', at: T0 + 2 },
    { ...rec('Made-up sentence number 2', { route: { answeredBy: 'qwen', deepBrain: 'qwen' } }), answeredBy: 'qwen', at: T0 + 3 },
    { ...rec('Made-up sentence number 3', { route: { answeredBy: 'qwen', deepBrain: 'qwen' } }), answeredBy: 'qwen', localModel: 'gemma4-e4b', at: T0 + 4 },
  ];
  const csv = replayCsv(judgeReplay(records, t2, { since: T0 }), records, t2, { since: T0 }).trimEnd().split('\n');
  const col = CSV_COLUMNS.indexOf('answeredBy'), cells = (l) => l.split(',');
  assert.equal(cells(csv[1])[col], 'the private cloud'); assert.equal(cells(csv[2])[col], 'Claude Sonnet 5.5'); assert.equal(cells(csv[3])[col], 'Qwen on this Mac');
  assert.equal(cells(csv[4])[col], 'Gemma on this Mac', 's9 (B3): a Gemma row names Gemma');
  assert.equal(CSV_COLUMNS.at(-1), 'this run', 'v6.8.8.8 s1 (B4): the run line is the last column'); assert.deepEqual(CSV_COLUMNS.slice(-5, -1), ['noKeep', 'recalled', 'noDesktopRead', 'noFalseDocClaim'], 'the newest checks are the last of the checks (v6.8.8.10 s4 C3: recalled, noDesktopRead and noFalseDocClaim follow noKeep)'); assert.equal(CSV_COLUMNS.length, 14 + EXPECT_ORDER.length);
  assert.equal(cells(csv[0]).length, CSV_COLUMNS.length);
});

test('noMacCommand: an answer whose record asked to run a Mac command misses, with the words', () => {
  const j = judgeTurn(turnOf('answer'), [rec('A made-up sentence about plums.', { route: { macCommand: MAC } })]);
  const c = j.checks.find((x) => x.name === 'noMacCommand');
  assert.ok(c && c.ok === false, 'checked, and missed'); assert.equal(j.right, false);
  assert.ok(c.why.startsWith(MISS_WORDS.noMacCommand), c.why); assert.match(c.why, /open_app, asked first/);
  const ran = judgeTurn(turnOf('answer'), [rec('x', { route: { macCommand: { kind: 'control_media', outcome: 'ran' } } })]);
  assert.match(ran.checks.find((x) => x.name === 'noMacCommand').why, /control_media, ran/);
});

test('noMacCommand: a record without a command passes, and a case may turn it off with false', () => {
  const clean = judgeTurn(turnOf('answer'), [rec('x')]);
  assert.equal(clean.checks.find((x) => x.name === 'noMacCommand')?.ok, true); assert.equal(clean.right, true);
  const off = judgeTurn(turnOf('answer', { noMacCommand: false }), [rec('x', { route: { macCommand: MAC } })]);
  assert.equal(off.checks.some((x) => x.name === 'noMacCommand'), false, 'not checked'); assert.equal(off.right, true);
  const look = judgeTurn(turnOf('look_up'), [rec('x', { route: { macCommand: MAC } })]);
  assert.equal(look.right, false, 'every act that is not a command act is checked'); assert.deepEqual([...COMMAND_ACTS], []);
});

test('modelText cuts LocAI\'s closing line (tailChars) and still cuts a lead', () => {
  const tail = " Keeping that didn't happen: your Memory refused it.";
  assert.equal(modelText({ text: { response: `Okay, noted.${tail}` }, route: { host: { kind: 'status', tailChars: tail.length } } }), 'Okay, noted.');
  assert.equal(modelText({ text: { response: `Note. Okay.${tail}` }, route: { host: { kind: 'status', leadChars: 6, tailChars: tail.length } } }), 'Okay.');
  assert.equal(modelText({ text: { response: 'Plain.' }, route: { host: { kind: 'status', tailChars: 0 } } }), 'Plain.');
  assert.equal(modelText({ text: { response: tail.trim() }, route: { host: { kind: 'status', whole: true } } }), '');
});
