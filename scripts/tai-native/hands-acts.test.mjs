// v6.8.8.8 session 9 (Gates H1, H2): the one consent rule for her hands in his apps, and the bounds. Pure; made-up data only.
// The Swift side (Senses/HandsRules.swift) holds the same values: this file holds them equal by source text; the Swift
// functions themselves run in the hands-rules sim (tests/support/hands-rules/main.swift, scripts/tai-native/hands-rules-sim.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  HANDS_CONTROL_SAFETY, HANDS_CONTROL_KINDS, HANDS_PRESS_NAMES_MAX, HANDS_READ_CONTROLS_MAX, HANDS_PRESSING_DEFAULT, HANDS_PATH_SEPARATOR,
  handsControlWords, handsControlCategory, handsPressConsent, HANDS_RELAXABLE, handsRelaxedKinds,
  HANDS_ACT_CONSENT, HANDS_TYPE_STEP_MAX_CHARS, HANDS_READ_MAX_CHARS, HANDS_NEVER_TOUCH_SEEDS, HANDS_SENSITIVE_NAMES,
  HANDS_TYPING_PLACE_ROLES, HANDS_TYPING_PLACE_SUBROLES_LEFT_OUT, HANDS_TYPING_PLACES_MAX, handsTypingPlace, handsPlacesLine,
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
test('press follows its own pill; send and delete are their own card on either pill; buy and an unknown act are not offered (v6.8.8.8 s10, H4)', () => {
  assert.equal(handsActConsent('press'), 'ask');
  assert.equal(handsActConsent('press', 'free'), 'free');
  assert.equal(handsActConsent('press', 'x'), 'ask');
  for (const act of ['send', 'delete']) for (const pill of ['ask', 'free']) assert.equal(handsActConsent(act, pill), 'card', `${act} with pill ${pill}`);
  for (const act of ['buy', 'press-purchase', '']) for (const pill of ['ask', 'free']) assert.equal(handsActConsent(act, pill), 'not-offered', `${act} with pill ${pill}`);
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

// v6.8.8.8 session 10 (H4): the control safety list, the category, the press consent and the path separator.
const CATEGORY_CASES = [['Send', 'send'], ['Pay Now', 'pay'], ['Don\u2019t Save', 'delete'], ['File \u203A Move to Trash', 'delete'], ['File \u203A New', null], ['New Document', null], ['Sender', null],
  ['Checkout', 'pay'], ['Check Out', 'pay'], ['Clear History', 'delete'], ['Post', 'send'], ['Reply All', 'send'], ['Empty Trash', 'delete'], ['Subscribe', 'pay'],
  // s10Z (F7): replace, overwrite, reset, sign out and log out are delete, by whole words (a phrase in order).
  ['Replace', 'delete'], ['Overwrite existing', 'delete'], ['Reset All', 'delete'], ['Sign Out', 'delete'], ['Log Out', 'delete'], ['File \u203A Revert To', 'delete'],
  ['Logo', null], ['Resettle', null], ['Replacement', null], ['Signal Out', null], ['Out', null], ['Log In', null]];
test('control words fold case, accents and apostrophes and split on punctuation', () => {
  assert.deepEqual(handsControlWords('Send'), ['send']);
  assert.deepEqual(handsControlWords('Pay Now'), ['pay', 'now']);
  assert.deepEqual(handsControlWords('Don\u2019t Save'), ['dont', 'save']);
  assert.deepEqual(handsControlWords('Caf\u00E9 Reply'), ['cafe', 'reply']);
  assert.deepEqual(handsControlWords('Move to Trash'), ['move', 'to', 'trash']);
  assert.deepEqual(handsControlWords('AC/DC'), ['ac', 'dc']);
  assert.deepEqual(handsControlWords(''), []);
});
test('control category: pay, send and delete by whole words; a menu path by its last item; the rest null', () => {
  for (const [name, kind] of CATEGORY_CASES) assert.equal(handsControlCategory(name), kind, name);
});
test('press consent: a sensitive window first, pay not offered, send and delete a card, the rest his pill', () => {
  for (const pill of ['ask', 'free', 'x']) for (const cat of [null, 'pay', 'send', 'delete']) assert.equal(handsPressConsent(cat, pill, true), 'refused', `${cat} ${pill}`);
  for (const pill of ['ask', 'free']) {
    assert.equal(handsPressConsent('pay', pill), 'not-offered');
    assert.equal(handsPressConsent('send', pill), 'card');
    assert.equal(handsPressConsent('delete', pill), 'card');
  }
  assert.equal(handsPressConsent(null, 'ask'), 'ask');
  assert.equal(handsPressConsent(null, 'free'), 'free');
  assert.equal(handsPressConsent(null, 'x'), 'ask', 'an unknown pill never frees her');
  assert.equal(handsPressConsent(null), 'ask');
});
test('press consent: replace, overwrite, reset, sign out and log out are a card on either pill (s10Z, F7); a near word is not', () => {
  for (const name of ['Replace', 'Overwrite existing', 'Reset All', 'Sign Out', 'Log Out', 'File \u203A Revert To']) {
    assert.equal(handsControlCategory(name), 'delete', name);
    for (const pill of ['ask', 'free']) assert.equal(handsPressConsent(handsControlCategory(name), pill), 'card', `${name} ${pill}`);
  }
  for (const name of ['Logo', 'Resettle']) for (const pill of ['ask', 'free']) assert.notEqual(handsPressConsent(handsControlCategory(name), pill), 'card', `${name} ${pill}`);
  assert.deepEqual(HANDS_CONTROL_SAFETY.delete.slice(-5), ['replace', 'overwrite', 'reset', 'sign out', 'log out']);
});
test('the menu path separators split alike', () => {
  for (const p of ['File \u203A New', 'File > New', 'File -> New', 'File / New']) assert.deepEqual(p.split(HANDS_PATH_SEPARATOR), ['File', 'New'], p);
  assert.deepEqual('Format \u203A Font \u203A Bold'.split(HANDS_PATH_SEPARATOR), ['Format', 'Font', 'Bold']);
});
test('the press bounds and the safety list shape are the agreed ones', () => {
  assert.deepEqual([...HANDS_CONTROL_KINDS], ['pay', 'send', 'delete']);
  assert.deepEqual(Object.keys(HANDS_CONTROL_SAFETY), ['pay', 'send', 'delete']);
  assert.equal(HANDS_PRESS_NAMES_MAX, 5);
  assert.equal(HANDS_READ_CONTROLS_MAX, 25);
  assert.equal(HANDS_PRESSING_DEFAULT, 'ask');
  assert.ok(Object.isFrozen(HANDS_CONTROL_SAFETY) && Object.values(HANDS_CONTROL_SAFETY).every(Object.isFrozen));
});
test('HandsRules.swift holds the same control safety list, kinds and bounds as hands-acts.mjs', () => {
  const block = swift.match(/let handsControlSafety: \[String: \[String\]\] = \[([\s\S]*?)\n\]/); assert.ok(block, 'handsControlSafety is in HandsRules.swift');
  const lists = Object.fromEntries([...block[1].matchAll(/"(\w+)":\s*\[([^\]]*)\]/g)].map(m => [m[1], [...m[2].matchAll(/"([^"]*)"/g)].map(x => x[1])]));
  assert.deepEqual(lists, Object.fromEntries(Object.entries(HANDS_CONTROL_SAFETY).map(([k, v]) => [k, [...v]])));
  assert.deepEqual(swiftList('handsControlKinds'), [...HANDS_CONTROL_KINDS]);
  assert.equal(swiftInt('handsPressNamesMax'), HANDS_PRESS_NAMES_MAX);
  assert.equal(swiftInt('handsReadControlsMax'), HANDS_READ_CONTROLS_MAX);
  assert.match(swift, new RegExp(`let handsPressingDefault = "${HANDS_PRESSING_DEFAULT}"`));
});

// v6.8.8.8 session 10Z (F2): the places she may put the cursor in herself, and her line.
const PLACE = { role: 'AXTextArea', subrole: '', identity: 'Made-up notes', enabled: true, insertable: true };
test('a typing place: a text area or a text field, enabled and insertable; never a search field, a secure one or a sensitive name', () => {
  assert.deepEqual([...HANDS_TYPING_PLACE_ROLES], ['AXTextArea', 'AXTextField']);
  assert.deepEqual([...HANDS_TYPING_PLACE_SUBROLES_LEFT_OUT], ['AXSearchField', 'AXSecureTextField']);
  assert.equal(handsTypingPlace(PLACE), true);
  assert.equal(handsTypingPlace({ ...PLACE, role: 'AXTextField' }), true);
  for (const role of ['AXButton', 'AXStaticText', 'AXGroup', '', 'axtextarea']) assert.equal(handsTypingPlace({ ...PLACE, role }), false, role);
  for (const subrole of HANDS_TYPING_PLACE_SUBROLES_LEFT_OUT) assert.equal(handsTypingPlace({ ...PLACE, role: 'AXTextField', subrole }), false, subrole);
  assert.equal(handsTypingPlace({ ...PLACE, enabled: false }), false, 'a disabled one');
  assert.equal(handsTypingPlace({ ...PLACE, insertable: false }), false, 'one that offers no insertion');
  assert.equal(handsTypingPlace({ ...PLACE, role: 'AXTextField', subrole: 'AXSomethingElse' }), true, 'another subrole is fine');
  for (const n of HANDS_SENSITIVE_NAMES) assert.equal(handsTypingPlace({ ...PLACE, identity: `Your ${n.toUpperCase()}` }), false, n);
  assert.equal(handsTypingPlace({}), false, 'no field, no place');
  assert.equal(handsTypingPlace(), false);
});
test('her places line: the count to nine, "more than 9" past it, the app named, nothing typed said once', () => {
  assert.equal(HANDS_TYPING_PLACES_MAX, 9);
  assert.equal(handsPlacesLine(2, 'Notes'), 'I found 2 places to type in the Notes window. Click the one you want, then ask again. Nothing was typed.');
  assert.equal(handsPlacesLine(9, 'Notes'), 'I found 9 places to type in the Notes window. Click the one you want, then ask again. Nothing was typed.');
  assert.equal(handsPlacesLine(10, 'Notes'), 'I found more than 9 places to type in the Notes window. Click the one you want, then ask again. Nothing was typed.');
  assert.equal(handsPlacesLine(12, 'Mail').match(/Nothing was typed\./g).length, 1);
});
test('HandsRules.swift holds the same typing-place lists, bound and line as hands-acts.mjs, and the delete list with F7 (the Swift functions run in the hands-rules sim)', () => {
  assert.deepEqual(swiftList('handsTypingPlaceRoles'), [...HANDS_TYPING_PLACE_ROLES]);
  assert.deepEqual(swiftList('handsTypingPlaceSubrolesLeftOut'), [...HANDS_TYPING_PLACE_SUBROLES_LEFT_OUT]);
  assert.equal(swiftInt('handsTypingPlacesMax'), HANDS_TYPING_PLACES_MAX);
  const line = swift.match(/func handsPlacesLine\(count: Int, app: String\) -> String \{[\s\S]*?\n\}/)?.[0] ?? '';
  assert.ok(line, 'handsPlacesLine is in HandsRules.swift');
  assert.ok(line.includes('"I found \\(n) places to type in the \\(app) window. Click the one you want, then ask again. Nothing was typed."'), 'the same words');
  assert.ok(line.includes('count > handsTypingPlacesMax ? "more than \\(handsTypingPlacesMax)" : "\\(count)"'), 'the same "more than" rule');
  const fn = swift.match(/func handsTypingPlace\(role: String, subrole: String, identity: String, enabled: Bool, insertable: Bool\) -> Bool \{[\s\S]*?\n\}/)?.[0] ?? '';
  assert.ok(fn, 'handsTypingPlace is in HandsRules.swift');
  assert.match(fn, /handsTypingPlaceRoles\.contains\(role\), !handsTypingPlaceSubrolesLeftOut\.contains\(subrole\), enabled, insertable/);
  assert.match(fn, /!handsSensitiveIdentity\(identity \+ " " \+ subrole\)/, 'the same sensitive check as hands-acts.mjs (identity then subrole)');
});

// v6.8.8.9 s5 (Gate H): the readiness codes, her not-ready lines and the failure list are held equal across Swift, the stand-in, the page and the probe.
test('HandsRules.swift handsReadyCodes equals HANDS_READY_CODES, and every code has its own line', async () => {
  const { HANDS_READY_CODES, handsNotReadyLine } = await import('./hands-acts.mjs');
  assert.deepEqual(swiftList('handsReadyCodes'), [...HANDS_READY_CODES]);
  assert.equal(new Set(HANDS_READY_CODES).size, HANDS_READY_CODES.length);
  for (const code of ['no-place', 'walk-out-of-time', 'cursor-not-placed', 'places-many']) assert.ok(HANDS_READY_CODES.includes(code), code);
  assert.match(handsNotReadyLine('no-place', 'Notes'), /nowhere to type/);
  assert.equal(handsNotReadyLine('walk-out-of-time', 'Notes'), 'I ran out of time looking for where to type in Notes.');
});
test('HandsFront.swift handsNotReadyLine holds the same lines as hands-acts.mjs handsNotReadyLine', async () => {
  const { handsNotReadyLine } = await import('./hands-acts.mjs');
  const front = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'Senses', 'HandsFront.swift'), 'utf8');
  const fn = front.match(/func handsNotReadyLine\(_ why: String, _ name: String\) -> String \{[\s\S]*?\n\}/)?.[0] ?? '';
  assert.ok(fn, 'handsNotReadyLine is in HandsFront.swift');
  const cases = [...fn.matchAll(/(?:case "([a-z-]+)"|default): return "((?:[^"\\]|\\.)*)"/g)].map(m => [m[1] ?? 'default', m[2].replace(/\\\(name\)/g, 'NAME')]);
  assert.equal(cases.length, 9, 'eight codes and the default');
  for (const [code, line] of cases) assert.equal(handsNotReadyLine(code === 'default' ? 'no-insertion' : code, 'NAME'), line, code);
});
test('the three HANDS_FAILURES lists (Swift enum order, diagnostics.ts, hands-native-owner.mjs) are equal and end with NOT_READY_FOR_TEXT', async () => {
  const dir = dirname(fileURLToPath(import.meta.url));
  const enumBlock = swift.match(/enum HandsFailure: String \{([\s\S]*?)\n\}/)?.[1] ?? '';
  const fromSwift = [...enumBlock.matchAll(/= "([A-Z_]+)"/g)].map(m => m[1]);
  const listOf = (path) => [...readFileSync(join(dir, '..', '..', path), 'utf8').match(/HANDS_FAILURES = \[([^\]]+)\]/)[1].matchAll(/'([A-Z_]+)'/g)].map(m => m[1]);
  const page = listOf('src/utils/tai/hands/diagnostics.ts'), probe = listOf('scripts/probe/probes/hands-native-owner.mjs');
  assert.deepEqual(page, fromSwift); assert.deepEqual(probe, fromSwift);
  assert.equal(fromSwift.at(-1), 'NOT_READY_FOR_TEXT');
  assert.equal(new Set(fromSwift).size, fromSwift.length);
});

// v6.8.8.9 session 6, Gate H2: the codes she can cure go back to her; the others never do; the line no longer tells him to make one.
test('HANDS_CURABLE_CODES are four ready codes; each has a plain clause naming the app; the codes never sent back have none', async () => {
  const { HANDS_CURABLE_CODES, HANDS_READY_CODES, handsCureClause, handsNotReadyLine } = await import('./hands-acts.mjs');
  assert.deepEqual([...HANDS_CURABLE_CODES], ['no-document', 'no-window', 'no-place', 'no-focused-field']);
  assert.ok(Object.isFrozen(HANDS_CURABLE_CODES)); for (const c of HANDS_CURABLE_CODES) assert.ok(HANDS_READY_CODES.includes(c), c);
  for (const c of HANDS_CURABLE_CODES) { const t = handsCureClause(c, 'TextEdit'); assert.match(t, /TextEdit/, c); assert.match(t, /nothing was typed/, c); }
  for (const c of ['sensitive-field', 'dialog', 'places-many']) assert.equal(handsCureClause(c, 'TextEdit'), '', `${c} has no clause: never sent back`);
  assert.equal(handsNotReadyLine('no-document', 'TextEdit'), 'TextEdit has no document open.');
  for (const c of HANDS_READY_CODES) assert.doesNotMatch(handsNotReadyLine(c, 'TextEdit'), /make a new one/i, `${c} does not tell him to make one`);
});

// v6.8.8.10 session 1 (Gate B, earned autonomy): his own pills may free sending and deleting; nothing else.
test('HandsRules.swift handsRelaxable equals HANDS_RELAXABLE: sending and deleting only (the Swift function runs in the hands-rules sim)', () => {
  assert.deepEqual(HANDS_RELAXABLE, ['send', 'delete']); assert.ok(Object.isFrozen(HANDS_RELAXABLE));
  assert.deepEqual(swiftList('handsRelaxable'), [...HANDS_RELAXABLE]);
  assert.match(swift, /func handsPressConsent\(category: String\?, pressing: String, windowSensitive: Bool, relaxed: \[String\] = \[\]\) -> String/, 'the Swift rule takes relaxed, empty by default');
});
test('handsRelaxedKinds: a list or { send, delete } of ask or free; an unknown kind or value frees nothing', () => {
  assert.deepEqual(handsRelaxedKinds(['send']), ['send']); assert.deepEqual(handsRelaxedKinds(['delete', 'send']), ['send', 'delete']);
  assert.deepEqual(handsRelaxedKinds(['pay', 'x']), []); assert.deepEqual(handsRelaxedKinds([]), []);
  assert.deepEqual(handsRelaxedKinds({ send: 'free', delete: 'ask' }), ['send']); assert.deepEqual(handsRelaxedKinds({ send: 'free', delete: 'free', pay: 'free' }), ['send', 'delete']);
  assert.deepEqual(handsRelaxedKinds({ send: 'x', delete: true }), []);
  assert.deepEqual(handsRelaxedKinds(undefined), []); assert.deepEqual(handsRelaxedKinds(null), []); assert.deepEqual(handsRelaxedKinds({}), []);
});
test('press consent with relaxed: the whole table (pill x relaxed x category x window)', () => {
  const RELAXED = [[], ['send'], ['delete'], ['send', 'delete'], ['pay'], ['x']];
  for (const pill of ['ask', 'free', 'x']) for (const relaxed of RELAXED) {
    const tag = `${pill} ${JSON.stringify(relaxed)}`;
    for (const cat of [null, 'pay', 'send', 'delete']) assert.equal(handsPressConsent(cat, pill, true, relaxed), 'refused', `sensitive window ${cat} ${tag}`);
    assert.equal(handsPressConsent('pay', pill, false, relaxed), 'not-offered', `pay ${tag}`);
    assert.equal(handsPressConsent('send', pill, false, relaxed), relaxed.includes('send') ? 'free' : 'card', `send ${tag}`);
    assert.equal(handsPressConsent('delete', pill, false, relaxed), relaxed.includes('delete') ? 'free' : 'card', `delete ${tag}`);
    assert.equal(handsPressConsent(null, pill, false, relaxed), pill === 'free' ? 'free' : 'ask', `plain ${tag}: relaxed never changes a plain press`);
  }
});
test('press consent with relaxed: the object form works; an unknown kind or value frees nothing; three arguments are unchanged', () => {
  assert.equal(handsPressConsent('send', 'ask', false, { send: 'free' }), 'free'); assert.equal(handsPressConsent('delete', 'ask', false, { send: 'free' }), 'card');
  assert.equal(handsPressConsent('delete', 'ask', false, { delete: 'free' }), 'free'); assert.equal(handsPressConsent('send', 'free', false, { send: 'ask', delete: 'free' }), 'card');
  assert.equal(handsPressConsent('pay', 'free', false, { pay: 'free', send: 'free' }), 'not-offered'); assert.equal(handsPressConsent('send', 'free', true, { send: 'free' }), 'refused');
  assert.equal(handsPressConsent('send', 'free', false, { x: 'free' }), 'card'); assert.equal(handsPressConsent('send', 'free', false, ['x', 'pay']), 'card');
  assert.equal(handsPressConsent('send', 'free', false, null), 'card'); assert.equal(handsPressConsent('send', 'free'), 'card'); assert.equal(handsPressConsent('delete', 'ask', false), 'card');
});
