// v6.8.8.8 session 10Z, Gate F (hands): a menu press needs no window (F1), she puts the cursor there herself (F2), the media launch's
// bound (F4, source), and the delete list's five new names (F7). The rig is v6888-s10-gate-h.ts's: the real appHands.ts and
// mac/commands.ts over the REAL launcher (createTaiServices over a local http server: the real /tai/native/invoke route, the consent
// ledger and the Activity store) with the stand-in Senses `hands` and `handsExecutor` (scripts/tai-native/fixture-senses.mjs, which read
// hands-acts.mjs, the file the page reads: house rule 22). Made-up text, no clock read. No Mac, no model, no network beyond loopback. $0.
// Proves:
//   F1 with TextEdit running with no window (behave no-window): the chain open, press File › New, type ends with the text typed;
//      pressInApp alone binds through hands.target with act press and presses; a button name is not found (only menus); typing into
//      the windowless app is refused "has no window open" (never leased).
//   F2 (behave focus-elsewhere) typeInApp types; (behave two-places) it is refused with her count line, "Nothing was typed." once.
//   F7 handsControlCategory and the press consent for replace, overwrite, reset, sign out and log out (whole words only).
//   SOURCE ONLY (Swift, not a run): the press step looks in the menu bar with no window and checks safety only inside `if let window`;
//      the cursor is placed after the owner-input check and the window safety check; the places walk skips search and secure fields
//      and sensitive subtrees and walks the browser's web area; no key or mouse event API in HandsFront.swift or HandsExecutor.swift;
//      MediaModule's play runs `ready(` before the play script; the page's play deadline is the one constant.
// Run: node scripts/run-suites.mjs --suite live-session v6888-s10z-gate-f-hands --no-cache
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { MAC_COMMAND_KINDS, type MacCommand } from '../../src/utils/tai/mac/macCommand';
import { runMacCommands, resetMacCommandsForTests, APP_OPEN_CAPABILITY } from '../../src/utils/tai/mac/commands';
import { readWindow, typeInApp, pressInApp, setTypingChoice, setPressingChoice, resetAppHandsForTests } from '../../src/utils/tai/hands/appHands';
import { resetWorkForTests } from '../../src/utils/tai/hands/events';
import { setNativeTransportForTests, nativeCapabilities } from '../../src/utils/tai/nativeClient';
import { setActivityTransportForTests } from '../../src/utils/tai/activity/client';
import { setTimersTransportForTests, resetTimersForTests } from '../../src/utils/tai/standing/timers';
import { setDispatchInputsForTests, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests, setCapabilityAsksFirst } from '../../src/utils/tai/shortcutPrefs';
import type { TaiResponderContext } from '../../src/utils/tai/responder';
import { handsControlCategory, handsPressConsent, HANDS_CONTROL_SAFETY } from '../../scripts/tai-native/hands-acts.mjs';
import { proves, provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const TYPED = 'made-up line for the windowless note.';
const TEXTEDIT_TEXT = 'Made-up note for the stand-in: oat milk, two lemons, a spare key.';   // the stand-in desktop's TextEdit text, written out

/* ── the real launcher with the fixture broker, behave flags per scenario (as v6888-s10-gate-h.ts) ── */
interface Native { key: string; args: Record<string, any> }
interface Launcher { native: Native[]; grants: Array<Record<string, any>>; keys: () => string[] }
async function withLauncher<T>(behave: string[], body: (L: Launcher) => Promise<T>): Promise<T> {
  const env: Record<string, string> = { LOCAI_TAI_NATIVE_FIXTURE: '1', ...(behave.length ? { LOCAI_TAI_NATIVE_FIXTURE_BEHAVE: behave.join(',') } : {}) };
  const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => env[k], platform: 'linux' });
  const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
  server.keepAliveTimeout = 0; await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as { port: number }).port, native: Native[] = [], grants: Array<Record<string, any>> = [];
  const direct = (path: string, init?: RequestInit) => fetch(`http://127.0.0.1:${port}${path}`, init);
  setNativeTransportForTests((async (input: string, init?: RequestInit) => {
    const path = String(input).replace(/^\/launcher/, '');
    if (path === '/tai/native/invoke' && init?.body) { const b = JSON.parse(String(init.body)) as { module: string; op: string; args?: Record<string, any> }; native.push({ key: `${b.module}.${b.op}`, args: b.args ?? {} }); }
    if (path === '/tai/native/consent/grant' && init?.body) grants.push(JSON.parse(String(init.body)));
    return direct(path, init);
  }) as typeof fetch);
  setActivityTransportForTests(((input: string, init?: RequestInit) => direct(String(input).replace(/^\/launcher/, ''), init)) as typeof fetch);
  setTimersTransportForTests((async () => new Response('{}', { status: 404 })) as typeof fetch);
  try { return await body({ native, grants, keys: () => native.map(n => n.key) }); }
  finally { setNativeTransportForTests(null); setActivityTransportForTests(null); setTimersTransportForTests(null); await tai.native.shutdown(); await new Promise<void>(r => server.close(() => r())); }
}
const reset = () => { resetAppHandsForTests(); resetMacCommandsForTests(); resetTimersForTests(); resetWorkForTests(); };
const ctx = () => ({ turnId: 'f', sessionId: 's-f' });
const T0 = Date.UTC(2031, 0, 6, 9, 0, 0);   // a made-up fixed morning for the dispatcher's resolver (never today)
const mctx = () => ({ c: { turnIndex: 1, currentTurnId: 'f-1', sessionId: 's-f', onRoute: () => {}, onText: () => {} } as unknown as TaiResponderContext });
const countOf = (s: string, needle: string) => s.split(needle).length - 1;

/* ───────────────────────── F1: a menu press needs no window ───────────────────────── */
await withLauncher(['no-window'], async L => {
  await provesAsync({ ...C, id: 'v6888.s10z.f1.open_press_file_new_and_type_with_textedit_running_and_no_window_ends_with_the_text_typed', sourceRef: 'mac/commands.ts runSteps (open → press afterOpen → type afterOpen); appHands.ts pressInApp/typeInApp; stand-in behave no-window (handsExecutor acquire window false)' }, async () => {
    reset(); resetDispatcherForTests(); resetShortcutPrefsForTests(); setTypingChoice('free'); setPressingChoice('free');
    const caps = await nativeCapabilities(true);
    setDispatchInputsForTests((): ResolverInputs => ({ asOf: T0, native: caps as never, consent: { capabilities: [] as never[] }, shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: {}, navigator: true }));
    setCapabilityAsksFirst(APP_OPEN_CAPABILITY, false);
    L.native.length = 0;
    const chain: MacCommand[] = [{ kind: 'open_app', name: 'TextEdit' }, { kind: 'press', app: 'TextEdit', control: 'File › New' }, { kind: 'type_text', app: 'TextEdit', text: TYPED }];
    assert.ok(MAC_COMMAND_KINDS.includes('press'));
    const line = await runMacCommands(chain, mctx().c, 'conductor', {});
    assert.match(line, /^TextEdit is open\. Pressed New in TextEdit\. A new window is in front: Untitled\. Typed it in TextEdit\.$/, line);
    assert.deepEqual(L.keys(), ['apps.open', 'handsExecutor.acquire', 'handsExecutor.press', 'handsExecutor.release', 'handsExecutor.acquire', 'handsExecutor.insert', 'handsExecutor.release'], 'open, the press leased with no window, the typing after the new window');
    const [pressAcq, typeAcq] = L.native.filter(n => n.key === 'handsExecutor.acquire');
    assert.equal(pressAcq!.args.purpose, 'app-press'); assert.equal(pressAcq!.args.afterOpen, true); assert.equal(typeAcq!.args.purpose, 'app-typing');
    assert.equal(L.native.find(n => n.key === 'handsExecutor.insert')!.args.value, TYPED, 'the exact text went in');
    const r = await readWindow('TextEdit'); assert.ok(r.ok, 'the app now has a window to read'); assert.equal(r.ok ? r.read.text : '', TEXTEDIT_TEXT + TYPED, 'and the text is in the new document');
  });
});
await withLauncher(['no-window'], async L => {
  await provesAsync({ ...C, id: 'v6888.s10z.f1.pressinapp_alone_binds_through_hands_target_with_act_press_and_presses_with_no_window', sourceRef: 'appHands.ts pressInApp (hands.target args act press); stand-in handsPick (no-window found for a press only), acquire window false, pressStep' }, async () => {
    reset(); setPressingChoice('free'); L.native.length = 0;
    const r = await pressInApp('TextEdit', 'File › New', ctx());
    assert.deepEqual([r.outcome, r.line], ['done', 'Pressed New in TextEdit. A new window is in front: Untitled.']);
    const target = L.native.find(n => n.key === 'hands.target')!; assert.ok(target, 'she asked hands.target first');
    assert.equal(target.args.act, 'press', 'the find says this is a press'); assert.equal(target.args.app, 'TextEdit');
    assert.deepEqual(L.keys(), ['hands.target', 'handsExecutor.acquire', 'handsExecutor.press', 'handsExecutor.release']);
    const acq = L.native.find(n => n.key === 'handsExecutor.acquire')!.args; assert.equal(acq.pid, 100, 'the lease carries the pid that find bound'); assert.equal(acq.bundleId, 'com.apple.TextEdit');
  });
});
await withLauncher(['no-window'], async L => {
  await provesAsync({ ...C, id: 'v6888.s10z.f1.with_no_window_a_button_name_is_not_found_only_menus_are', sourceRef: 'stand-in pressStep (no window: menus only); HandsExecutor press step (handsFindControls window nil)' }, async () => {
    reset(); setPressingChoice('free'); L.native.length = 0;
    const r = await pressInApp('TextEdit', 'New Document', ctx());
    assert.equal(r.outcome, 'not-found', r.line); assert.match(r.line, /^Nothing in TextEdit is named New Document, so I pressed nothing\./);
    assert.equal(countOf(r.line, 'New Document'), 1, `the button is not among any names found: ${r.line}`);
    assert.equal(L.native.filter(n => n.key === 'handsExecutor.press').length, 1, 'the press step was asked and found nothing'); assert.ok(L.keys().includes('handsExecutor.release'), 'the lease was let go');
    const menu = await pressInApp('TextEdit', 'File › New', ctx()); assert.equal(menu.outcome, 'done', 'but its menu item is found');
  });
});
await withLauncher(['no-window'], async L => {
  await provesAsync({ ...C, id: 'v6888.s10z.f1.typing_into_a_windowless_app_is_refused_has_no_window_open_and_nothing_is_leased', sourceRef: 'appHands.ts typeInApp (hands.target without act press; acquire refusal); stand-in hasWindow' }, async () => {
    reset(); setTypingChoice('free'); L.native.length = 0;
    const a = await typeInApp('TextEdit', TYPED, ctx(), { pauseMs: 0 });
    assert.equal(a.outcome, 'refused'); assert.match(a.line, /TextEdit has no window open\./, a.line); assert.equal(countOf(a.line, 'Nothing was typed'), 1, a.line);
    assert.equal('act' in L.native.find(n => n.key === 'hands.target')!.args, false, 'a typing find does not say press');
    assert.equal(L.keys().includes('handsExecutor.insert'), false, 'nothing was inserted');
    // right after an open there is no find: the lease itself refuses
    L.native.length = 0;
    const b = await typeInApp('TextEdit', TYPED, { ...ctx(), afterOpen: true }, { pauseMs: 0 });
    assert.equal(b.outcome, 'refused'); assert.match(b.line, /TextEdit has no window open\./, b.line); assert.equal(L.keys().includes('handsExecutor.insert'), false);
    // a read of the windowless app is refused too
    const read = await readWindow('TextEdit'); assert.equal(read.ok, false);
  });
});

/* ───────────────────────── F2: she puts the cursor there herself ───────────────────────── */
await withLauncher(['focus-elsewhere'], async L => {
  await provesAsync({ ...C, id: 'v6888.s10z.f2.with_one_place_to_type_and_the_focus_elsewhere_typing_succeeds', sourceRef: 'appHands.ts typeInApp; stand-in handsExecutor acquire (placesOf 1 → placedCursor true)' }, async () => {
    reset(); setTypingChoice('free'); L.native.length = 0;
    const r = await typeInApp('TextEdit', TYPED, ctx(), { pauseMs: 0 });
    assert.deepEqual(r, { line: 'Typed it in TextEdit.', outcome: 'done' });
    assert.deepEqual(L.keys(), ['hands.target', 'handsExecutor.acquire', 'handsExecutor.insert', 'handsExecutor.release']);
    assert.equal(L.native.find(n => n.key === 'handsExecutor.insert')!.args.value, TYPED);
  });
});
await withLauncher(['two-places'], async L => {
  await provesAsync({ ...C, id: 'v6888.s10z.f2.with_two_places_she_refuses_counts_them_and_says_nothing_was_typed_once', sourceRef: 'appHands.ts typeInApp (acquire refusal line); hands-acts.mjs handsPlacesLine; stand-in handsExecutor acquire (placesOf 2)' }, async () => {
    reset(); setTypingChoice('free'); L.native.length = 0;
    const r = await typeInApp('TextEdit', TYPED, ctx(), { pauseMs: 0 });
    assert.equal(r.outcome, 'refused'); assert.match(r.line, /I found 2 places to type in the TextEdit window\. Click the one you want, then ask again\./, r.line);
    assert.ok(r.line.endsWith('Nothing was typed.'), r.line); assert.equal(countOf(r.line, 'Nothing was typed'), 1, `once, not twice: ${r.line}`);
    assert.equal(L.keys().includes('handsExecutor.insert'), false, 'nothing was inserted'); assert.ok(L.keys().includes('handsExecutor.acquire'), 'the lease was asked for and refused');
  });
});

/* ───────────────────────── F7: the delete list ───────────────────────── */
proves({ ...C, id: 'v6888.s10z.f7.replace_overwrite_reset_sign_out_and_log_out_are_delete_by_whole_words_and_their_consent_is_a_card', sourceRef: 'hands-acts.mjs HANDS_CONTROL_SAFETY.delete, handsControlCategory, handsPressConsent' }, () => {
  for (const name of ['Replace', 'Overwrite existing', 'Reset All', 'Sign Out', 'Log Out', 'File › Revert To', 'Edit › Replace…']) {
    assert.equal(handsControlCategory(name), 'delete', name);
    for (const pill of ['ask', 'free']) assert.equal(handsPressConsent(handsControlCategory(name), pill), 'card', `${name} on ${pill}`);
  }
  for (const name of ['Logo', 'Resettle', 'Replacement', 'Log In', 'Signal Out']) { assert.equal(handsControlCategory(name), null, name); assert.notEqual(handsPressConsent(handsControlCategory(name), 'free'), 'card', name); }
  assert.ok(['replace', 'overwrite', 'reset', 'sign out', 'log out'].every(w => HANDS_CONTROL_SAFETY.delete.includes(w)));
});
proves({ ...C, id: 'v6888.s10z.f7.a_menu_path_is_classed_by_every_item_of_it', sourceRef: 'hands-acts.mjs handsControlCategory (every item of the path); HandsRules.swift held equal by the hands-rules sim' }, () => {
  assert.equal(handsControlCategory('File › Revert To › Last Saved Version'), 'delete', 'an item under Revert To is classed by its menu');
  assert.equal(handsControlCategory('File › Share › AirDrop'), 'send', 'an item under Share is classed by its menu');
  for (const name of ['File › Revert To › Last Saved Version', 'File › Share › AirDrop']) for (const pill of ['ask', 'free']) assert.equal(handsPressConsent(handsControlCategory(name), pill), 'card', `${name} on ${pill}`);
});

/* ───────────────────────── SOURCE ONLY: the Swift (not a run) ───────────────────────── */
const root = process.cwd(), read = (p: string) => readFileSync(join(root, p), 'utf8');
const executor = read('scripts/tai-native/Senses/HandsExecutor.swift'), front = read('scripts/tai-native/Senses/HandsFront.swift'), mediaSwift = read('scripts/tai-native/Senses/MediaModule.swift'), commandsTs = read('src/utils/tai/mac/commands.ts');
const at = (s: string, needle: string, from = 0) => { const i = s.indexOf(needle, from); assert.ok(i >= 0, `SOURCE ONLY: lost ${needle}`); return i; };
const meta = (id: string, sourceRef: string) => ({ claim: undefined as never, id: `v6888.s10z.f.source.${id}`, sourceRef: `SOURCE ONLY, not a run: ${sourceRef}` });
const pressStepStart = at(executor, 'if call.op == "press" && purpose == "app-press"');
const pressStep = executor.slice(pressStepStart, pressStepStart + 7000);
const typingAcquireStart = at(executor, 'if call.op == "acquire" && (purpose == "app-typing" || purpose == "app-press")');
const typingAcquire = executor.slice(typingAcquireStart, at(executor, 'if call.op == "acquire" {', typingAcquireStart));

provesStatic(meta('press_step_looks_in_the_menu_bar_with_no_window_and_checks_safety_only_inside_if_let_window', 'HandsExecutor.swift press step; HandsFront.swift handsFindControls'), () => {
  assert.match(pressStep, /let window = handsFrontWindow\(app\)\n\s*if let window \{\n\s*let seen = await handsWindowSafety\(app, window\)/, 'SOURCE ONLY: the window is optional and handsWindowSafety runs only inside `if let window`');
  assert.equal(countOf(pressStep.slice(0, at(pressStep, 'handsFindControls(app, window:')), 'handsWindowSafety('), 1, 'SOURCE ONLY: one safety call before the find');
  assert.match(pressStep, /handsFindControls\(app, window: window, name: control\)/, 'SOURCE ONLY: the find takes the optional window');
  assert.doesNotMatch(pressStep, /guard let window = handsFrontWindow/, 'SOURCE ONLY: a press no longer refuses for want of a window');
  assert.match(front, /func handsFindControls\(_ target: HandsAppTarget, window: AXUIElement\?, name: String\)/, 'SOURCE ONLY: handsFindControls\'s window is optional (nil: the menu bar only)');
  assert.match(pressStep, /"window": window != nil/, 'SOURCE ONLY: the press answers whether there was a window');
  // typing still needs a window; a press lease may go without one
  assert.match(typingAcquire, /if window == nil && !pressing \{ throw HandsError\.refused\("\\\(app\.name\) has no window open\."\) \}/, 'SOURCE ONLY: typing with no window is refused');
  assert.match(typingAcquire, /let seen = await handsWindowSafety\(app, window\)/, 'SOURCE ONLY: the acquire checks the window\'s safety whenever there is a window');
});
provesStatic(meta('handsPlaceCursor_runs_only_after_the_owner_input_check_and_the_window_safety_check', 'HandsExecutor.swift acquire (typing)'), () => {
  const calls = (s: string, name: string) => [...s.matchAll(new RegExp(`${name}\\(`, 'g'))].length;
  assert.equal(calls(executor, 'handsPlaceCursor'), 1, 'SOURCE ONLY: handsPlaceCursor is called from one place only');
  const place = at(typingAcquire, 'handsPlaceCursor('), safety = at(typingAcquire, 'handsWindowSafety('), count = at(typingAcquire, 'handsTypingPlaces('), epoch = at(typingAcquire, 'guard leaseEpoch == self.observations.observationRevision, !call.cancelled');
  assert.ok(safety < count, 'SOURCE ONLY: the safety check comes before the places are even counted');
  assert.ok(epoch < place, 'SOURCE ONLY: the leaseEpoch owner-input check comes before the cursor is placed');
  assert.ok(safety < place, 'SOURCE ONLY: handsWindowSafety comes before the cursor is placed');
  assert.match(typingAcquire.slice(epoch, epoch + 300), /ownerInputPause/, 'SOURCE ONLY: that check pauses with the ownerInputPause code');
  assert.match(typingAcquire.slice(place, place + 600), /leaseEpoch == self\.observations\.observationRevision[\s\S]{0,200}ownerInputPause/, 'SOURCE ONLY: and it is checked again after the cursor is placed');
  assert.match(typingAcquire, /if places\.count > 1 \{ throw HandsError\.diagnosed\(\.notReadyForText, handsPlacesLine\(count: places\.count, app: app\.name\), numbers\("places-many"\)\) \}/, 'SOURCE ONLY: more than one place is refused with her line (v6.8.8.9 s5 H1: carrying the places-many code and the walk\'s counts)');
  assert.match(typingAcquire, /let focusable: Set<String> = \["no-focused-field", "not-a-text-field", "no-insertion"\]/, 'SOURCE ONLY: places are counted only when nothing usable has the focus, for these reasons');
  assert.match(typingAcquire, /"placedCursor": placed/, 'SOURCE ONLY: the acquire answers placedCursor');
});
provesStatic(meta('handsTypingPlaces_skips_search_and_secure_fields_and_sensitive_subtrees_and_walks_the_browsers_web_area', 'HandsFront.swift handsTypingPlaces, handsPlaceCursor'), () => {
  const placesStart = at(front, 'func handsTypingPlaces('), places = front.slice(placesStart, at(front, '@MainActor func handsPlaceCursor', placesStart));
  assert.match(places, /handsBrowserBundles\(\)\.contains\(target\.bundleId\) \? \(handsWebArea\(window\) \?\? window\) : window/, 'SOURCE ONLY: in a browser the walk starts at the page\'s web area');
  assert.match(places, /if subrole == "AXSecureTextField" \|\| handsSensitiveIdentity\(identity \+ " " \+ subrole\) \{ continue \}/, 'SOURCE ONLY: a secure or sensitive element is left out with its whole subtree (s7 H1, level by level: the walk continues before its children are queued)');
  assert.ok(at(places, 'handsSensitiveIdentity(') < at(places, 'next.append(contentsOf:'), 'SOURCE ONLY: the children are queued only after the sensitive check, so a skipped element\'s subtree is never walked');
  assert.match(places, /handsTypingPlace\(role: role, subrole: subrole, identity: identity, enabled: [^\n]*insertable: insertable\)/, 'SOURCE ONLY: a place is judged by the one rule (which leaves AXSearchField out)');
  assert.ok(at(places, 'handsSensitiveIdentity(') < at(places, 'handsTypingPlaceRoles.contains'), 'SOURCE ONLY: the sensitive check comes before the role check')
  assert.match(places, /if brokerNowMs\(\) - started >= 1_500 \{ cut = true; byTime = true; break walking \}/, 'SOURCE ONLY: bounded in time (v6.8.8.9 s5 H1: a cut by time is recorded as byTime)');
  assert.match(places, /if seen >= 1_500 \{ cut = true; break walking \}/, 'SOURCE ONLY: bounded in elements, recorded as cut short');
  assert.match(places, /while !level\.isEmpty && depth < 24/, 'SOURCE ONLY: bounded in depth (level by level)');
  assert.match(places, /if out\.count > handsTypingPlacesMax \{ break walking \}/, 'SOURCE ONLY: bounded in count');
  assert.match(places, /kAXSelectedTextAttribute as CFString, &settable/, 'SOURCE ONLY: a place must offer Accessibility\'s insertion');
  const rules = read('scripts/tai-native/Senses/HandsRules.swift');
  assert.match(rules, /let handsTypingPlaceSubrolesLeftOut = \["AXSearchField", "AXSecureTextField"\]/, 'SOURCE ONLY: the rule leaves out the search field and the secure field');
  const cursorStart = at(front, '@MainActor func handsPlaceCursor'), cursor = front.slice(cursorStart, cursorStart + 1100);
  assert.match(cursor, /kAXFocusedAttribute as CFString, kCFBooleanTrue/, 'SOURCE ONLY: the focus is set by Accessibility');
  assert.match(cursor, /kAXSelectedTextRangeAttribute/, 'SOURCE ONLY: the insertion point is set by Accessibility');
});
provesStatic(meta('no_key_or_mouse_event_api_in_handsfront_or_handsexecutor', 'HandsFront.swift, HandsExecutor.swift'), () => {
  const forbidden = /CGEventPost|CGEvent\s*[.(]|CGEventSource|CGEventCreate|\.postEvent|\.post\(|NSEvent\.|CGWarpMouse|CGDisplayMoveCursor|AXUIElementPostKeyboardEvent|NSEvent\.mouseEvent|IOHIDPostEvent/;
  const stripped = (s: string) => s.replace(/\/\/[^\n]*/g, '');   // comments name the rule ("never a key or mouse event"); only code counts
  assert.doesNotMatch(stripped(front), forbidden, 'SOURCE ONLY: HandsFront.swift posts no event');
  assert.doesNotMatch(stripped(executor), forbidden, 'SOURCE ONLY: HandsExecutor.swift posts no event');
});
provesStatic(meta('mediamodule_play_runs_ready_before_the_play_script_and_the_page_deadline_is_the_one_constant', 'MediaModule.swift play, mediaControl; mac/commands.ts'), () => {
  const ready = at(mediaSwift, 'private func ready(');
  const named = at(mediaSwift, 'ready(call, app: app, { search(true) })', ready), script = at(mediaSwift, 'self.run(call, app: app, { musicPlayScript(term: term, kind: kind, seconds: $0, waitSeconds: waitSeconds) })', named);
  assert.ok(named < script, 'SOURCE ONLY: the named play runs ready( before musicPlayScript');
  assert.equal(countOf(mediaSwift, 'self.run(call, app: app, { musicPlayScript('), 1, 'SOURCE ONLY: the play script is run from one place, after ready');
  assert.match(mediaSwift, /if action == "play" \{ ready\(call, app: app,/, 'SOURCE ONLY: the control\'s play runs ready( first');
  assert.match(mediaSwift.slice(ready, ready + 1800), /handsRunningApps\(\)\.contains \{ \$0\.target\.bundleId == bundle \}[\s\S]*if up \{ then\(-1\); return \}/, 'SOURCE ONLY: an app already running is not launched');
  assert.match(commandsTs, /import \{[^}]*\bMEDIA_PLAY_PAGE_DEADLINE_MS\b[^}]*\} from '[^']*scripts\/tai-native\/media-limits\.mjs'/);
  assert.match(commandsTs, /'senses', 'media', 'play'[^\n]*deadlineMs: MEDIA_PLAY_PAGE_DEADLINE_MS/, 'SOURCE ONLY: the page\'s play deadline is MEDIA_PLAY_PAGE_DEADLINE_MS');
  assert.ok(!/deadlineMs: (20000|20_000)/.test(commandsTs));
});
finishEvidenceSuite('v6.8.8.8 s10Z Gate F (hands): a menu press needs no window, she puts the cursor there herself, the delete list, the Swift as source');
