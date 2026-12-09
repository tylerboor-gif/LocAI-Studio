// v6.8.8.2 Gate S (S3): the two dreaming brains' pure helpers (sleepDream.mjs). No model, no network. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { jsonIn, checkMerged, checkNoteLines, checkLessonDraft, pairVerdict, afmUnsure, exchangePrompt, privateCloudFor, brainsWords, mergeMessages, noteMessages, lessonMessages, pairMessages,
  PCC_CALLS_PER_NIGHT, PCC_NIGHT_MS, MERGED_MAX_CHARS, NOTE_ABOUT_MAX_LINES, UNSURE_SIMILARITY } from './sleepDream.mjs';

test('jsonIn: the first JSON object, fenced or bare; null when there is none or it does not parse', () => {
  assert.deepEqual(jsonIn('{"a":1}'), { a: 1 });
  assert.deepEqual(jsonIn('Here you go:\n```json\n{"merged": "x"}\n```'), { merged: 'x' });
  assert.equal(jsonIn('no json here'), null);
  assert.equal(jsonIn('{not json}'), null);
  assert.equal(jsonIn(null), null);
  assert.equal(jsonIn('} {'), null);
});

test('privateCloudFor: ready, the launcher\'s plan, and the nightly cap (v6.8.8.7 s2: sleep takes at most 15 of the checks\' 40)', () => {
  assert.equal(PCC_CALLS_PER_NIGHT, 15); assert.equal(PCC_NIGHT_MS, 24 * 3_600_000);
  const ok = { allowed: true, line: 'Sleep may use up to 15 more calls.' };
  assert.deepEqual(privateCloudFor({ ready: true, plan: ok, used: 0 }), { available: true, why: 'within-budget', left: 15, line: ok.line });
  assert.deepEqual(privateCloudFor({ ready: true, plan: { allowed: true }, used: 14 }), { available: true, why: 'within-budget', left: 1 });
  assert.deepEqual(privateCloudFor({ ready: true, plan: ok, used: 15 }), { available: false, why: 'nightly-cap', left: 0 });
  assert.equal(privateCloudFor({ ready: true, plan: ok, used: 99 }).left, 0);
  assert.deepEqual(privateCloudFor({ ready: false, plan: ok, used: 0 }), { available: false, why: 'fm-serve-not-ready', left: 15 });
  // refused: the plan's own reason and line come through
  const no = privateCloudFor({ ready: true, plan: { allowed: false, why: 'limited', line: 'At its limit.' }, used: 0 });
  assert.deepEqual(no, { available: false, why: 'limited', left: 15, line: 'At its limit.' });
  assert.equal(privateCloudFor({ ready: true, plan: { allowed: false, why: 'reserve' }, used: 0 }).why, 'reserve');
  // missing plan (no launcher account) is never a yes
  assert.deepEqual(privateCloudFor({ ready: true, plan: null, used: 0 }), { available: false, why: 'no-account', left: 15 });
  assert.equal(privateCloudFor({ ready: true, used: 0 }).why, 'no-account');
  assert.equal(privateCloudFor({ ready: true, plan: { allowed: false }, used: 0 }).why, 'no-account');
  assert.equal(privateCloudFor({ ready: true, plan: { allowed: 'yes' }, used: 0 }).available, false);
  assert.equal(brainsWords(true), 'on-device + private cloud'); assert.equal(brainsWords(false), 'on-device only'); assert.equal(brainsWords(0), 'on-device only');
});

const A = 'Ty prefers Logic over Ableton for mixing.', B = 'Ty prefers Logic to Ableton for mixing sessions.';
test('checkMerged: one grounded sentence that keeps both originals passes', () => {
  const ok = checkMerged(JSON.stringify({ merged: 'Ty prefers Logic over Ableton for mixing sessions.' }), A, B);
  assert.equal(ok.ok, true); assert.match(ok.merged, /Logic/);
  assert.equal(checkMerged('```json\n{"merged":"Ty prefers Logic over Ableton for mixing sessions."}\n```', A, B).ok, true);
});
test('checkMerged: an invented name or number is rejected; so are empty, over-long, ungrounded and detail-dropping merges', () => {
  const name = checkMerged(JSON.stringify({ merged: 'Ty prefers Logic over Ableton for mixing sessions with Genelec monitors.' }), A, B);
  assert.equal(name.ok, false); assert.equal(name.why, 'invented-specifics');
  const num = checkMerged(JSON.stringify({ merged: 'Ty prefers Logic over Ableton for mixing sessions since 2019.' }), A, B);
  assert.equal(num.ok, false); assert.equal(num.why, 'invented-specifics');
  assert.equal(checkMerged('{"merged": ""}', A, B).why, 'no-sentence');
  assert.equal(checkMerged('nothing', A, B).why, 'no-sentence');
  assert.equal(checkMerged(JSON.stringify({ merged: `Ty prefers Logic ${'over Ableton '.repeat(40)}` }), A, B).why, 'no-sentence');
  assert.equal(checkMerged(JSON.stringify({ merged: 'He likes pizza on Fridays after work.' }), A, B).ok, false);
  // drops a detail one original had
  const c = checkMerged(JSON.stringify({ merged: 'Ty prefers Logic.' }), A, 'Ty prefers Logic for mixing at night in the studio.');
  assert.equal(c.ok, false);
});

const MEMS = [{ text: 'Ty prefers Logic over Ableton for mixing.' }, { text: 'Ty mixes on the studio monitors at night.' }, { text: 'Ty is working on the album Harbour Lights.' }];
test('checkNoteLines: keeps grounded lines, drops a line with an invented name or number, counts what was asked', () => {
  const reply = JSON.stringify({ about: ['Ty prefers Logic over Ableton for mixing.', 'Ty mixes on the studio monitors at night.', 'Ty mixes on Genelec monitors at night.', 'Ty has 3 albums out.', '', 'Ty is working on the album Harbour Lights.'] });
  const c = checkNoteLines(reply, MEMS);
  assert.deepEqual(c.kept, ['Ty prefers Logic over Ableton for mixing.', 'Ty mixes on the studio monitors at night.', 'Ty is working on the album Harbour Lights.']);
  assert.equal(c.dropped, 2); assert.equal(c.asked, 5, 'blank lines are not counted');
  assert.deepEqual(checkNoteLines('nothing', MEMS), { kept: [], dropped: 0, asked: 0 });
  assert.deepEqual(checkNoteLines('{"about": "not a list"}', MEMS).kept, []);
  const many = checkNoteLines(JSON.stringify({ about: Array(30).fill('Ty prefers Logic over Ableton for mixing.') }), MEMS);
  assert.ok(many.asked <= NOTE_ABOUT_MAX_LINES);
});

const FIELDS = [
  { name: 'needs_fresh_information', kind: 'boolean', description: 'fresh?' },
  { name: 'intent', kind: 'enum', choices: ['chat', 'web'], description: 'intent' },
  { name: 'request', kind: 'string', description: 'free text' },
];
test('checkLessonDraft: a valid boolean or enum value that differs from the decision passes; others are refused', () => {
  const decided = { needs_fresh_information: false, intent: 'chat' };
  assert.deepEqual(checkLessonDraft('{"field":"needs_fresh_information","value":true}', { fields: FIELDS, decided }), { ok: true, fields: { needs_fresh_information: true } });
  assert.deepEqual(checkLessonDraft('{"field":"intent","value":"web"}', { fields: FIELDS, decided }), { ok: true, fields: { intent: 'web' } });
  assert.equal(checkLessonDraft('{"field":"intent","value":"poetry"}', { fields: FIELDS, decided }).why, 'invalid-value');
  assert.equal(checkLessonDraft('{"field":"needs_fresh_information","value":"yes"}', { fields: FIELDS, decided }).why, 'invalid-value');
  assert.equal(checkLessonDraft('{"field":"request","value":"x"}', { fields: FIELDS, decided }).why, 'invalid-value', 'strings are never a lesson');
  assert.equal(checkLessonDraft('{"field":"made_up","value":true}', { fields: FIELDS, decided }).why, 'no-field');
  assert.equal(checkLessonDraft('{"field":null}', { fields: FIELDS, decided }).why, 'no-field');
  assert.equal(checkLessonDraft('garbage', { fields: FIELDS, decided }).why, 'no-field');
  assert.equal(checkLessonDraft('{"field":"needs_fresh_information","value":false}', { fields: FIELDS, decided }).why, 'same-as-decided');
  assert.equal(checkLessonDraft('{"field":"intent","value":"chat"}', { fields: FIELDS, decided }).why, 'same-as-decided');
});

test('pairVerdict and afmUnsure', () => {
  assert.equal(pairVerdict({ same_fact: true, contradicts: false }), 'same');
  assert.equal(pairVerdict({ same_fact: false, contradicts: true }), 'contradicts');
  assert.equal(pairVerdict({ same_fact: true, contradicts: true }), 'unsure');
  assert.equal(pairVerdict({ same_fact: false, contradicts: false }), 'neither');
  assert.equal(pairVerdict(null), null); assert.equal(pairVerdict({ same_fact: 'yes', contradicts: false }), null); assert.equal(pairVerdict({}), null);
  assert.equal(afmUnsure('unsure', 0.1), true);
  assert.equal(afmUnsure('neither', UNSURE_SIMILARITY), true); assert.equal(afmUnsure('neither', 0.5), false);
  assert.equal(afmUnsure('same', 0.9), false); assert.equal(afmUnsure('contradicts', 0.9), false); assert.equal(afmUnsure(null, 0.9), false);
});

test('exchangePrompt matches router/intents.ts decisionPrompt: the exchange, then the message', () => {
  // decisionPrompt (src/utils/tai/router/intents.ts): `The message continues this exchange (context only):\n${said ? `${him} said: ${said}\n` : ''}${her} replied: ${reply}\n\nThe message: ${message}`, him "Ty", her "Tia".
  assert.equal(exchangePrompt('and tomorrow?', { said: 'weather today', reply: 'Sunny.' }),
    'The message continues this exchange (context only):\nTy said: weather today\nTia replied: Sunny.\n\nThe message: and tomorrow?');
  assert.equal(exchangePrompt('and tomorrow?', { reply: 'Sunny.' }), 'The message continues this exchange (context only):\nTia replied: Sunny.\n\nThe message: and tomorrow?', 'no "said" line when he said nothing');
  assert.equal(exchangePrompt('hello', null), 'hello'); assert.equal(exchangePrompt('hello'), 'hello');
});

test('the prompts carry only what they are given (no stray text), and the system line forbids inventing', () => {
  const m = mergeMessages(A, B); assert.equal(m[0].role, 'system'); assert.match(m[0].content, /Never add/); assert.ok(m[1].content.includes(A) && m[1].content.includes(B));
  assert.ok(noteMessages(MEMS)[1].content.includes('3. Ty is working on the album Harbour Lights.'));
  assert.ok(pairMessages(A, B)[1].content.includes('same_fact'));
  assert.ok(lessonMessages({ text: 'x?', decided: {}, signals: ['re-asked'], exchange: null, fields: FIELDS })[1].content.includes('intent (chat | web)'));
  assert.ok(MERGED_MAX_CHARS > 0);
});
