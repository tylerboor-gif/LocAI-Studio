// v6.8.8.8 session 9 (Gates H1, H2): the one consent rule for her hands in his apps, and the bounds. Pure; made-up data only.
// The Swift side (Senses/HandsRules.swift) holds the same values: this file holds them equal by source text; the Swift
// functions themselves run in the hands-rules sim (tests/support/hands-rules/main.swift, scripts/tai-native/hands-rules-sim.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  HANDS_ACT_CONSENT, HANDS_TYPE_STEP_MAX_CHARS, HANDS_READ_MAX_CHARS, HANDS_NEVER_TOUCH_SEEDS, HANDS_SENSITIVE_NAMES,
  handsActConsent, handsNeverTouch, handsReadBackFold, handsReadBackHolds, handsSensitiveIdentity, handsTypingRefusal, handsTypeSteps,
} from './hands-acts.mjs';

test('read and open are done when asked', () => {
  for (const act of ['read', 'open']) for (const pill of [undefined, 'ask', 'free']) assert.equal(handsActConsent(act, pill), 'done', `${act} with pill ${pill}`);
});
test('type follows his pill: ask by default, free on "On her own"', () => {
  assert.equal(handsActConsent('type'), 'ask');
  assert.equal(handsActConsent('type', 'ask'), 'ask');
  assert.equal(handsActConsent('type', 'free'), 'free');
  assert.equal(handsActConsent('type', 'anything-else'), 'ask', 'an unknown pill value never frees her');
});
test('send, delete and buy are not offered, on either pill; an unknown act is not offered', () => {
  for (const act of ['send', 'delete', 'buy', 'press-purchase', '']) for (const pill of ['ask', 'free']) assert.equal(handsActConsent(act, pill), 'not-offered', `${act} with pill ${pill}`);
});

test('the never-touch seeds are refused by bundle id in any case', () => {
  assert.deepEqual(HANDS_NEVER_TOUCH_SEEDS.map(s => s.bundleId), ['com.apple.Passwords', 'com.apple.keychainaccess', 'com.apple.systempreferences', 'com.apple.Terminal']);
  for (const s of HANDS_NEVER_TOUCH_SEEDS) { assert.equal(handsNeverTouch(s.bundleId), true); assert.equal(handsNeverTouch(s.bundleId.toUpperCase()), true); assert.equal(handsNeverTouch(s.bundleId.toLowerCase()), true); }
});
test('other apps are not never-touch; empty and non-string ids are not; a window title does not count', () => {
  for (const b of ['com.apple.TextEdit', 'com.apple.Notes', 'com.google.Chrome', 'com.apple.Terminal.extra', '', null, undefined, 'Terminal']) assert.equal(handsNeverTouch(b), false, String(b));
});
test('his added bundle ids join the seeds, in any case; a malformed list is ignored', () => {
  assert.equal(handsNeverTouch('com.example.Ledger', ['com.example.ledger']), true);
  assert.equal(handsNeverTouch('COM.EXAMPLE.LEDGER', ['com.example.Ledger']), true);
  assert.equal(handsNeverTouch('com.example.Ledger', []), false);
  assert.equal(handsNeverTouch('com.example.Ledger', 'com.example.Ledger'), false);
  assert.equal(handsNeverTouch('com.apple.Terminal', ['com.example.Ledger']), true, 'seeds stay whatever his list says');
  assert.equal(handsNeverTouch('', ['']), false);
});

test('a seed he paused or took off no longer holds, in any case; the other seeds still do', () => {
  assert.equal(handsNeverTouch('com.apple.Terminal', [], ['com.apple.Terminal']), false);
  assert.equal(handsNeverTouch('COM.APPLE.TERMINAL', [], ['com.apple.terminal']), false);
  assert.equal(handsNeverTouch('com.apple.Terminal', [], ['COM.APPLE.TERMINAL']), false);
  assert.equal(handsNeverTouch('com.apple.Passwords', [], ['com.apple.Terminal']), true, 'pausing one seed frees only that one');
  assert.equal(handsNeverTouch('com.apple.Terminal', [], []), true);
  assert.equal(handsNeverTouch('com.apple.Terminal', [], 'com.apple.Terminal'), true, 'a malformed paused list is ignored');
  assert.equal(handsNeverTouch('com.apple.Terminal', [], undefined), true);
  assert.equal(handsNeverTouch('com.apple.Terminal', [], [null, 42]), true);
});
test('a bundle id he added always holds, even when it is also in the paused list; pausing frees only a seed', () => {
  assert.equal(handsNeverTouch('com.example.Ledger', ['com.example.Ledger'], ['com.example.Ledger']), true);
  assert.equal(handsNeverTouch('com.apple.Terminal', ['com.apple.Terminal'], ['com.apple.Terminal']), true, 'added again after pausing: held');
  assert.equal(handsNeverTouch('com.example.Ledger', [], ['com.example.Ledger']), false, 'not a seed and not added');
});

const CURLY = { open: '\u201C', close: '\u201D', apos: '\u2019', dash: '\u2014' };
test('handsReadBackFold: "--" one dash, every dash a hyphen, curly and angled double quotes straight, curly single quotes an apostrophe, "…" three dots', () => {
  assert.equal(handsReadBackFold('a -- b'), 'a - b');
  assert.equal(handsReadBackFold('a \u2014 b'), 'a - b');
  assert.equal(handsReadBackFold('a \u2013 b \u2010 c \u2011 d \u2012 e \u2015 f \u2212 g'), 'a - b - c - d - e - f - g');
  assert.equal(handsReadBackFold('a --- b'), 'a -- b', 'the first two dashes fold to one, the third stays');
  assert.equal(handsReadBackFold('\u201Chi\u201D \u201Ehi\u201F \u00ABhi\u00BB 5\u2033'), '"hi" "hi" "hi" 5"');
  assert.equal(handsReadBackFold('it\u2019s \u2018no\u2019 \u201Ano\u201B 5\u2032'), "it's 'no' 'no' 5'");
  assert.equal(handsReadBackFold('wait\u2026'), 'wait...');
  assert.equal(handsReadBackFold(null), ''); assert.equal(handsReadBackFold(undefined), '');
  assert.equal(handsReadBackFold('plain "text" it\'s - ok...'), 'plain "text" it\'s - ok...', 'straight text is unchanged');
});
test('handsReadBackHolds: TextEdit\'s curly quotes, dash and ellipsis read back as done', () => {
  const typed = 'He said "hello" -- it\'s fine...';
  const textEdit = `He said ${CURLY.open}hello${CURLY.close} ${CURLY.dash} it${CURLY.apos}s fine\u2026`;
  assert.equal(handsReadBackHolds('', textEdit, typed), true);
  assert.equal(handsReadBackHolds('Dear Sam, ', `Dear Sam, ${textEdit}`, typed), true, 'appended after what was there');
  assert.equal(handsReadBackHolds('', typed, typed), true, 'an exact read back');
  assert.equal(handsReadBackHolds('', 'a \u2014 b', 'a -- b'), true);
  assert.equal(handsReadBackHolds('', 'a -- b', 'a \u2014 b'), true);
});
test('handsReadBackHolds: refused when the text is not in the field, when the field did not grow, and for empty text', () => {
  assert.equal(handsReadBackHolds('', 'something else', 'hello'), false, 'not in the field');
  assert.equal(handsReadBackHolds('hello', 'hello', 'hello'), false, 'it was already there and did not grow');
  assert.equal(handsReadBackHolds('hello there', 'hello there', 'hello'), false);
  assert.equal(handsReadBackHolds('hello ', 'hello hell', 'hello'), false, 'it grew, but the text is not in it');
  assert.equal(handsReadBackHolds('abcdef', 'abc hello', 'hello'), false, 'the field shrank');
  assert.equal(handsReadBackHolds('', 'anything', ''), false, 'empty text');
  assert.equal(handsReadBackHolds('', 'anything', null), false); assert.equal(handsReadBackHolds('', 'anything', undefined), false);
  assert.equal(handsReadBackHolds('x', 'xhello', 'hello'), true, 'grew by exactly its length');
  assert.equal(handsReadBackHolds(null, 'hello', 'hello'), true, 'an empty field before');
  assert.equal(handsReadBackHolds('', null, 'hello'), false);
});
test('handsReadBackHolds: the growth is counted in UTF-16 units on the folded text', () => {
  assert.equal(handsReadBackHolds('', '\u{1F600} hi', '\u{1F600} hi'), true, 'an emoji is two units on both sides');
  assert.equal(handsReadBackHolds('abc', 'abc\u{1F600}', '\u{1F600}'), true);
  assert.equal(handsReadBackHolds('\u{1F600}', '\u{1F600}', '\u{1F600}'), false, 'no growth');
});

test('sensitive names: every listed name, in any case, inside a longer label; AXSecureTextField; ordinary names are not', () => {
  for (const n of HANDS_SENSITIVE_NAMES) { assert.equal(handsSensitiveIdentity(n), true, n); assert.equal(handsSensitiveIdentity(`Enter your ${n.toUpperCase()} here`), true, n); }
  assert.equal(handsSensitiveIdentity('AXSecureTextField'), true);
  assert.equal(handsSensitiveIdentity('axsecuretextfield'), true);
  for (const s of ['Search', 'Subject', 'Message body', '', null, undefined]) assert.equal(handsSensitiveIdentity(s), false, String(s));
});

test('typing refusal: a Luhn-valid card number anywhere in a sentence, with spaces or dashes', () => {
  assert.equal(handsTypingRefusal('4242424242424242'), 'card-number');
  assert.equal(handsTypingRefusal('Pay with 4242 4242 4242 4242 please'), 'card-number');
  assert.equal(handsTypingRefusal('my card is 4242-4242-4242-4242, thanks'), 'card-number');
  assert.equal(handsTypingRefusal('4 2 4 2 4 2 4 2 4 2 4 2 4 2 4 2'), 'card-number');
  assert.equal(handsTypingRefusal('first line\n5555-5555-5555-4444 last'), 'card-number');
});
test('typing refusal: a Luhn-invalid 16-digit run, a phone number and ordinary text are fine', () => {
  assert.equal(handsTypingRefusal('1234567812345678'), null, 'a 16-digit run with no Luhn-valid 13 to 19 digit window');
  assert.equal(handsTypingRefusal('1234 5678 1234 5678'), null);
  assert.equal(handsTypingRefusal('call me on +44 20 7946 0958 tomorrow'), null);
  assert.equal(handsTypingRefusal('(555) 010-9999'), null);
  assert.equal(handsTypingRefusal('Dear Sam, the lemons are in the shed.'), null);
  assert.equal(handsTypingRefusal('Order 12345 shipped'), null, 'a number inside a sentence is not a whole-text code');
});
test('typing refusal: a whole 4 to 8 digit text is a one-time code; 3 or 9 digits are not; empty is empty', () => {
  for (const t of ['1234', '123456', '12345678', ' 123456 ']) assert.equal(handsTypingRefusal(t), 'one-time-code', t);
  for (const t of ['123', '123456789']) assert.equal(handsTypingRefusal(t), null, t);
  for (const t of ['', '   ', '\n\t', null, undefined]) assert.equal(handsTypingRefusal(t), 'empty', String(t));
});

test('type steps: bounded, break after a space, and join back to the original', () => {
  assert.deepEqual(handsTypeSteps('short'), ['short']);
  assert.deepEqual(handsTypeSteps(''), []);
  const words = Array.from({ length: 900 }, (_, i) => `word${i}`).join(' ');
  const steps = handsTypeSteps(words);
  assert.ok(steps.length > 1);
  for (const s of steps) assert.ok(s.length <= HANDS_TYPE_STEP_MAX_CHARS, 'a step is within the bound');
  for (const s of steps.slice(0, -1)) assert.ok(s.endsWith(' '), 'each step but the last breaks after a space');
  assert.equal(steps.join(''), words);
  const solid = 'x'.repeat(HANDS_TYPE_STEP_MAX_CHARS * 2 + 5);
  const hard = handsTypeSteps(solid);
  assert.deepEqual(hard.map(s => s.length), [HANDS_TYPE_STEP_MAX_CHARS, HANDS_TYPE_STEP_MAX_CHARS, 5]);
  assert.equal(hard.join(''), solid);
  assert.equal(handsTypeSteps('a'.repeat(HANDS_TYPE_STEP_MAX_CHARS)).length, 1, 'exactly the bound is one step');
});

test('type steps: a space exactly at the bound still leaves a step within the bound', () => {
  const text = `${'a'.repeat(HANDS_TYPE_STEP_MAX_CHARS)} tail words`;
  for (const s of handsTypeSteps(text)) assert.ok(s.length <= HANDS_TYPE_STEP_MAX_CHARS, `a step of ${s.length} chars is over ${HANDS_TYPE_STEP_MAX_CHARS}`);
  assert.equal(handsTypeSteps(text).join(''), text);
});

test('the bounds are the agreed ones', () => {
  assert.equal(HANDS_TYPE_STEP_MAX_CHARS, 2000);
  assert.equal(HANDS_READ_MAX_CHARS, 6000);
  assert.ok(Object.isFrozen(HANDS_ACT_CONSENT) && Object.isFrozen(HANDS_NEVER_TOUCH_SEEDS) && Object.isFrozen(HANDS_SENSITIVE_NAMES));
});

// Swift held equal by source text (rule 22). The Swift functions themselves run in the hands-rules sim.
const swift = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'Senses', 'HandsRules.swift'), 'utf8');
const swiftList = (name) => { const m = swift.match(new RegExp(`let ${name}(?:: \\[String\\])? = \\[([^\\]]*)\\]`)); assert.ok(m, `${name} is in HandsRules.swift`); return [...m[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(x => x[1]); };
const swiftInt = (name) => { const m = swift.match(new RegExp(`let ${name} = (\\d+)`)); assert.ok(m, `${name} is in HandsRules.swift`); return Number(m[1]); };
test('HandsRules.swift holds the same rule, bounds and lists as hands-acts.mjs (the Swift functions run in the hands-rules sim)', () => {
  const m = swift.match(/let handsActConsentRule: \[String: String\] = \[([^\]]*)\]/); assert.ok(m, 'handsActConsentRule is in HandsRules.swift');
  const rule = Object.fromEntries([...m[1].matchAll(/"([^"]*)":\s*"([^"]*)"/g)].map(x => [x[1], x[2]]));
  assert.deepEqual(rule, { ...HANDS_ACT_CONSENT });
  assert.equal(swiftInt('handsTypeStepMaxChars'), HANDS_TYPE_STEP_MAX_CHARS);
  assert.equal(swiftInt('handsReadMaxChars'), HANDS_READ_MAX_CHARS);
  assert.deepEqual(swiftList('handsNeverTouchSeeds'), HANDS_NEVER_TOUCH_SEEDS.map(s => s.bundleId));
  assert.deepEqual(swiftList('handsSensitiveNames'), [...HANDS_SENSITIVE_NAMES]);
});
