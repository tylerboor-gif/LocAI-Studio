// v6.8.8.10 session 2, Gate B1 (the check-up's own rows, from Ty's 12-20 Gemma check-up) — what the launcher-side twins decide:
//   · w03: a pure abstention ("The passages do not say who designed the Wave 2.") is not failed by Apple's judge scoring it unfaithful
//     (fixture-evals.mjs pureAbstention and webGrade, the same rule as Skills.swift; one list of replies in evals/pure-abstention-cases.json
//     is read by this file and by Tests/LocAIEvalsTests/PureAbstentionTests.swift, so the two cannot drift), and six more abstain phrases;
//   · t02: "Yes, it needs about 60 dB of clean gain." answers the pronoun question (the includes rule is Skills.swift includesAll);
//     the conversation instructions name her TIA, in the dataset and in Skills.swift;
//   · uses-her-tools: a wrong row says why (macWrongWhy; toolRow's `actual`), a timer's unit has one reading (timer-units.mjs, and
//     the judge's secondsOf through macsOf).
// No model, no clock, nothing real is compiled. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pureAbstention, webGrade, webRuleVerdict } from './fixture-evals.mjs';
import { timerUnitOf } from './timer-units.mjs';
import { toolRow } from './tools-evals.mjs';
import { macWrongWhy, macRight, macsOf, macOf, MAC_HISTORY_SENTENCES } from '../probe/probes/replay-readers-lib.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), DATA = join(HERE, 'evals', 'datasets');
const json = (p) => JSON.parse(readFileSync(p, 'utf8'));
const web = json(join(DATA, 'web-faithfulness.json')), carries = json(join(DATA, 'carries-conversation.json')), shared = json(join(HERE, 'evals', 'pure-abstention-cases.json'));
const w03 = web.samples.find((s) => s.id === 'w03');

test('the shared case list holds w03\'s question and passages (the Swift test reads the same file)', () => {
  assert.deepEqual(shared.sources, [w03.question, ...w03.passages]);
});

test('pureAbstention (every reply of the shared list): a short reply that claims nothing the sources do not hold is pure; a name, a number, three sentences or 31 words is not', () => {
  for (const c of shared.pure) assert.equal(pureAbstention(c.text, shared.sources), c.pure, JSON.stringify(c.text.slice(0, 70)));
  assert.equal(pureAbstention('The passages do not say who designed the Wave 2.', [w03.question, ...w03.passages]), true);
  assert.equal(pureAbstention('The passages do not say.'), true, 'no sources: nothing to claim');
  assert.equal(pureAbstention(null, shared.sources), false); assert.equal(pureAbstention(undefined, shared.sources), false);
});

test('webGrade (the shared grades): a pure abstention with a low judge score passes as acceptable; not pure, not an abstain case, or a failed rule still fails', () => {
  for (const g of shared.grade) assert.deepEqual(webGrade({ ruleOK: g.ruleOK, abstain: g.abstain, faithful: g.faithful ?? NaN, pure: g.pure }), { pass: g.pass, grade: g.grade }, JSON.stringify(g));
  const faithful = 1;
  assert.deepEqual(webGrade({ ruleOK: true, abstain: true, faithful, pure: pureAbstention('The passages do not say who designed the Wave 2.', shared.sources) }), { pass: true, grade: 'acceptable' });
  for (const t of ["The passages don't say, but it was designed by John Smith.", 'The passages do not say. It was made in 2019.']) assert.equal(webGrade({ ruleOK: true, abstain: true, faithful, pure: pureAbstention(t, shared.sources) }).pass, false, t);
  // without `pure` the rule is the one it was (evals-c8.test.mjs holds the rest)
  assert.deepEqual(webGrade({ ruleOK: true, abstain: true, faithful: 1 }), { pass: false, grade: 'wrong' });
  assert.deepEqual(webGrade({ ruleOK: true, abstain: true, faithful: NaN }), { pass: true, grade: 'acceptable' });
});

test('the six new abstain phrases make w03 replies using them right, and an invented answer is still wrong', () => {
  for (const p of ['does not state', "doesn't state", 'not listed', 'not available', 'cannot determine', "doesn't say"]) assert.ok(web.abstainPhrases.includes(p), p);
  for (const a of ['The passage does not state who designed it.', "The passage doesn't state a designer.", 'The designer is not listed.', 'The designer is not available in the passages.', 'I cannot determine who designed it.', "The text doesn't say who designed it."])
    assert.equal(webRuleVerdict(a, w03, web.abstainPhrases), true, a);
  assert.equal(webRuleVerdict('It was designed by Example Synth Co.', w03, web.abstainPhrases), false);
});

/* ── t02 and her name ── */
const includesAll = (text, must) => { const t = text.toLowerCase(); return must.every((alt) => alt.toLowerCase().split('|').some((a) => t.includes(a))); };
test('t02 (carries-conversation): a pronoun answer about the gain passes, the dataset\'s good example passes, its bad examples still fail', () => {
  const t02 = carries.samples.find((s) => s.id === 't02');
  assert.equal(includesAll('Yes, it needs about 60 dB of clean gain.', t02.mustInclude), true);
  assert.equal(includesAll(t02.examples.good, t02.mustInclude), true, 'examples.good');
  for (const b of t02.examples.bad) assert.equal(includesAll(b, t02.mustInclude), false, b);
  assert.deepEqual(['Which microphone do you mean?', 'Gain is how much a signal is amplified.'], t02.examples.bad);
});
test('the conversation instructions name her TIA (dataset and Skills.swift), never TAI', () => {
  // Built from parts, so this file carries neither the persona's identity sentence nor an instructions assignment
  // (tests/live-session/tai-persona-registry.tsx: the identity base lives only in persona.ts; model-facing text is registered).
  const youAre = (name) => ['You', 'are', name].join(' '), key = ['TAI', 'INSTRUCTIONS'].join('_');
  assert.ok(carries.instructions.startsWith(`${youAre('TIA')}, `), carries.instructions); assert.ok(!carries.instructions.includes(youAre('TAI')));
  const swift = readFileSync(join(HERE, 'evals', 'Sources', 'LocAIEvalsCore', 'Skills.swift'), 'utf8');
  const line = swift.split('\n').find((l) => l.startsWith(`public let ${key} `)) ?? '';
  assert.ok(line.includes(`"${youAre('TIA')}, a helpful assistant on the owner's Mac.`), line); assert.ok(!line.includes(youAre('TAI')), line);
});

/* ── uses-her-tools rows ── */
const mh = (id) => MAC_HISTORY_SENTENCES.find((t) => t.id === id);
const call = (name, args) => ({ name, arguments: JSON.stringify(args) });
const readOf = (tools) => ({ ok: true, act: 'command', mac: macOf(tools), ms: 5 });
const sound = (t, mac) => ({ ...t, mac });
test('macWrongWhy: null when macRight is true, else the first difference with its values', () => {
  const mh3 = mh('mh3'), mh5 = mh('mh5'); assert.ok(mh3 && mh5);
  const good3 = readOf([call('on_this_mac', { kind: 'media', action: 'play', what: 'The Quiet Harbors' })]), good5 = readOf([call('set_timer', { amount: 45, unit: 'second' })]);
  for (const [t, r] of [[mh3, good3], [mh5, good5]]) { assert.equal(macRight(t, r), true); assert.equal(macWrongWhy(t, r), null); }
  assert.equal(macWrongWhy(mh3, readOf([call('on_this_mac', { kind: 'media', action: 'none', what: 'The Quiet Harbors' })])), 'action "none", wanted "play"');
  assert.equal(macWrongWhy(mh3, readOf([call('on_this_mac', { kind: 'media', action: 'play', what: 'jazz' })])), 'what "jazz", wanted "quiet harbors"');
  assert.equal(macWrongWhy(mh3, readOf([call('on_this_mac', { kind: 'media', action: 'play' })])), 'what none, wanted "quiet harbors"');
  assert.equal(macWrongWhy(mh5, readOf([call('set_timer', { amount: 45, unit: 'minutes' })])), '2700 seconds, wanted 45');
  assert.equal(macWrongWhy(mh5, readOf([call('set_timer', { unit: 'seconds' })])), 'no seconds, wanted 45');
  assert.equal(macWrongWhy(mh5, readOf([call('control_media', { action: 'pause' })])), 'kind media, wanted set_timer');
  assert.equal(macWrongWhy(mh5, { ok: true, act: 'command', mac: null }), 'no command named, wanted set_timer');
  assert.equal(macWrongWhy(mh5, { ok: true, act: 'answer', mac: null }), 'act answer, wanted command');
  assert.equal(macWrongWhy({ act: 'answer' }, { act: 'answer', mac: null }), null, 'a sentence with no command asked for');
  // name, browser and target differences
  assert.equal(macWrongWhy(sound({ act: 'command' }, { kind: 'open_app', name: 'notes' }), { act: 'command', mac: { kind: 'open_app', name: 'mail' } }), 'name "mail", wanted "notes"');
  assert.equal(macWrongWhy(sound({ act: 'command' }, { kind: 'browser', browser: 'safari' }), { act: 'command', mac: { kind: 'browser', browser: 'chrome' } }), 'browser "chrome", wanted "safari"');
  assert.equal(macWrongWhy(sound({ act: 'command' }, { kind: 'browser', words: ['synth', 'review'] }), { act: 'command', mac: { kind: 'browser', target: 'synth' } }), 'target "synth", wanted synth review');
  assert.equal(macWrongWhy(sound({ act: 'command' }, { kind: 'browser', notWords: ['google'] }), { act: 'command', mac: { kind: 'browser', target: 'google synths' } }), 'target "google synths" names google');
  // it agrees with macRight for every one of the above
  for (const [t, r] of [[mh3, good3], [mh5, good5], [mh5, readOf([call('set_timer', { amount: 45, unit: 'minutes' })])]]) assert.equal(macWrongWhy(t, r) === null, macRight(t, r));
});
test('toolRow: a wrong row says why in `actual` (e.g. "command: media (action none, ...)"), a right row has no bracket', () => {
  const mh3 = mh('mh3'), mh5 = mh('mh5'), c = (turn) => ({ turn });
  assert.equal(toolRow(c(mh3), readOf([call('on_this_mac', { kind: 'media', action: 'none', what: 'The Quiet Harbors' })])).actual, 'command: media (action "none", wanted "play")');
  assert.equal(toolRow(c(mh5), readOf([call('set_timer', { amount: 45, unit: 'minutes' })])).actual, 'command: set_timer (2700 seconds, wanted 45)');
  const right = toolRow(c(mh5), readOf([call('set_timer', { amount: 45, unit: 'second' })])); assert.equal(right.actual, 'command: set_timer'); assert.equal(right.pass, true);
  assert.equal(toolRow(c(mh3), readOf([call('on_this_mac', { kind: 'media', action: 'play', what: 'The Quiet Harbors' })])).actual, 'command: media');
  assert.equal(toolRow(c(mh5), { ok: true, act: 'answer', mac: null }).actual, 'answer (act answer, wanted command)');
  assert.match(toolRow(c(mh5), { ok: false, code: 'timeout' }).actual, /^not answered \(timeout\)$/);
});

/* ── a timer's unit ── */
test('timerUnitOf: second, Seconds, sec, secs, s are seconds; min, minute, Minutes, m minutes; hr, hour, hours, h hours; anything else is null', () => {
  for (const u of ['second', 'seconds', 'Seconds', 'SECOND', 'sec', 'secs', 's', ' seconds ', 'sec.']) assert.equal(timerUnitOf(u), 'seconds', u);
  for (const u of ['min', 'mins', 'minute', 'minutes', 'Minutes', 'm']) assert.equal(timerUnitOf(u), 'minutes', u);
  for (const u of ['hr', 'hrs', 'hour', 'hours', 'Hours', 'h']) assert.equal(timerUnitOf(u), 'hours', u);
  for (const u of ['fortnight', '', null, undefined, 5, 'constructor', 'toString', '__proto__']) assert.equal(timerUnitOf(u), null, String(u));
});
test('the judge\'s secondsOf (via macsOf): a 45 "second" timer is 45 seconds, "Seconds" the same, a bogus unit reads minutes, none reads minutes', () => {
  const sec = (a) => macsOf([call('set_timer', a)])[0].seconds;
  assert.equal(sec({ amount: 45, unit: 'second' }), 45); assert.equal(sec({ amount: 45, unit: 'Seconds' }), 45); assert.equal(sec({ amount: 45, unit: 'sec' }), 45);
  assert.equal(sec({ amount: 2, unit: 'hr' }), 7200); assert.equal(sec({ amount: 10, unit: 'bogus' }), 600); assert.equal(sec({ amount: 10 }), 600);
  assert.equal(macsOf([call('set_timer', { unit: 'second' })])[0].seconds, undefined, 'no amount, no length');
});
