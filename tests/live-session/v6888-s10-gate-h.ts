// v6.8.8.8 session 10, Gate H (page side): her hands press buttons and menu items by name, consent by what the control does in this
// build, the chain of three on one steps card, the closed-app chain, and the press tool at the engine's seam. The rig is
// v6888-s9a-gate-b.ts's: the real appHands.ts, mac/commands.ts and turn/deepTools.ts over the REAL launcher (createTaiServices over a
// local http server: the real /tai/native/invoke route, the consent ledger and the Activity store) with the stand-in Senses `hands`
// and `handsExecutor` (scripts/tai-native/fixture-senses.mjs, which read hands-acts.mjs, the file the page reads: house rule 22), and
// the turn path to the engine's seam (the private cloud's fetch captures the request body). The owner's own answers (the review
// cards) are stubbed at deps.review. Made-up text, no clock read. No Mac, no model, no network beyond loopback. $0.
// Proves:
//   H1 the chain is three (MAC_CHAIN_MAX); the deep brain's three on_this_mac calls run three and a fourth is not run; press is a
//      Mac command kind that reads from press_in_app and from on_this_mac kind press, and the tools say so.
//   H4 pay or buy is not offered (no native call, Activity says refused); a send has its own card whatever his pill says (the
//      card's args carry the app, the window, the control and the category, and the grant binds card true); a plain press asks on
//      "Ask first" and not on "On her own"; declining, or a card that came back changed, presses nothing.
//   H5 a chain of open, press and type with both pills on "Ask first" asks ONCE (the steps card, three steps in order, the exact
//      text), then runs all three with no press card and no typing card, the open confirmed by that card, no hands.target for the
//      press or the typing (the app is not up yet), afterOpen on both, the press told typing follows; declined runs nothing; a send
//      in a chain still has its own card after the one yes.
//   H6 her line names the control and what is in front after; the Activity record is hands.app.press, titled with the control,
//      never typed text; the stage's work carries act press, then done; his input is outcome paused and "Yours".
//   H3 a read names the window's buttons, the data ends with them, and settingsAtStart carries pressing (default ask).
//   Seam: the private cloud's fetch body with the full list carries press_in_app, the short list's on_this_mac says press, and a
//      press the model calls through either list reaches the stand-in.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createDeepSeat } from '../../src/utils/tai/brains/deepSeat';
import { createTypedRouter, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { setArrangementForRun } from '../../src/utils/tai/router/intents';
import { createQwenResponder, PCC_IDENTITY } from '../../src/utils/tai/qwenResponder';
// v6.9.1 s1 (rule 19): pressing is an action of the one list's mac_hands; the realtime voices keep on_this_mac.
import { spineTools, TOOL_ACT } from '../../src/utils/tai/turn/tools';
import { offeredActions, operationOf } from '../../src/utils/tai/turn/spine';
import { ON_THIS_MAC_TOOL, ON_THIS_MAC_NO_SCREEN } from '../../src/utils/tai/brains/realtimeDeclarations';
import { runDeepTool, macCommandOf, MAC_COMMAND_TOOLS, type DeepToolCall, type DeepToolDeps } from '../../src/utils/tai/turn/deepTools';
import { settingsAtStart } from '../../src/utils/tai/turn/sessionSettings';
import { MAC_CHAIN_MAX, runMacCommands, resetMacCommandsForTests, stepShown, needsStepsCard, APP_OPEN_CAPABILITY } from '../../src/utils/tai/mac/commands';
import { MAC_COMMAND_KINDS, commandToolCall, type MacCommand } from '../../src/utils/tai/mac/macCommand';
import { readWindow, screenData, typeInApp, pressInApp, pressedLine, setTypingChoice, setPressingChoice, pressingChoice, resetAppHandsForTests, handsSettingsSnapshot, PRESS_REVIEW_TOOL, HANDS_STEPS_REVIEW_TOOL, HANDS_YOURS, type WindowRead } from '../../src/utils/tai/hands/appHands';
import { currentExecution, subscribeExecution, resetWorkForTests } from '../../src/utils/tai/hands/events';
import { setNativeTransportForTests, nativeCapabilities } from '../../src/utils/tai/nativeClient';
import { setActivityTransportForTests, activityList, type ActivityEntry } from '../../src/utils/tai/activity/client';
import { setTimersTransportForTests, resetTimersForTests } from '../../src/utils/tai/standing/timers';
import { setDispatchInputsForTests, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests, setCapabilityAsksFirst } from '../../src/utils/tai/shortcutPrefs';
import { getPendingApprovals } from '../../src/utils/toolApproval';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };

/* the stand-in desktop's made-up texts (fixture-senses.mjs `desktop`), written out so a pin does not follow the stand-in */
const CHROME_TITLE = 'Harbour Lights (made-up title)';
const TYPED = 'session ten works.';

/* ── the real launcher with the fixture broker, behave flags per scenario ── */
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
/** Activity's press records, once `n` of them are written (a record is written after the line is returned). */
async function pressRecords(n: number): Promise<ActivityEntry[]> {
  for (let i = 0; i < 400; i++) {
    const es = (await activityList({ limit: 200 })).filter(e => e.capabilityId === 'hands.app.press');
    if (es.length >= n) return es;
    await new Promise(r => setTimeout(r, 10));
  }
  return (await activityList({ limit: 200 })).filter(e => e.capabilityId === 'hands.app.press');
}
const reset = () => { resetAppHandsForTests(); resetMacCommandsForTests(); resetTimersForTests(); resetWorkForTests(); };
const ctx = () => ({ turnId: 'h', sessionId: 's-h' });
/** A card stand-in: records every call, answers by `answer`. */
const cards = (answer: (q: { name: string; args: Record<string, any> }) => { approved: boolean; args: Record<string, any> } = q => ({ approved: true, args: q.args })) => {
  const seen: Array<{ name: string; args: Record<string, any>; providerLabel?: string }> = [];
  return { seen, review: (async (q: { name: string; args: Record<string, any>; providerLabel?: string }) => { seen.push({ name: q.name, args: JSON.parse(JSON.stringify(q.args)), providerLabel: q.providerLabel }); return answer(q); }) as never };
};

/* ───────────────────────── H4: consent by what the control does ───────────────────────── */
await withLauncher([], async L => {
  await provesAsync({ ...C, id: 'v6888.s10.h4.pay_or_buy_is_not_offered_whatever_his_pill_says_no_card_no_native_call_and_activity_says_refused', sourceRef: 'appHands.ts pressInApp (handsPressConsent not-offered); hands-acts.mjs HANDS_ACT_CONSENT' }, async () => {
    for (const name of ['Pay Now', 'Buy', 'Checkout']) {
      reset(); setPressingChoice('free'); L.native.length = 0; const c = cards();
      const r = await pressInApp('Google Chrome', name, ctx(), { review: c.review });
      assert.equal(r.outcome, 'not-offered', name); assert.equal(r.line, `In this build I don't press ${name}: paying and buying stay with you for now.`);
      assert.deepEqual(L.keys(), [], `${name}: nothing reached LocAI Senses, not even a find`); assert.deepEqual(c.seen, [], `${name}: no card either`);
    }
    reset(); const before = (await pressRecords(0)).length; await pressInApp('Google Chrome', 'Pay Now', ctx(), { choice: () => 'free' });
    const recs = await pressRecords(before + 1); const rec = recs.find(e => e.title === 'Pressed Pay Now in Google Chrome')!;
    assert.ok(rec, `an Activity record for it: ${recs.map(e => e.title).join(' | ')}`); assert.equal(rec.status, 'refused'); assert.equal(rec.capabilityId, 'hands.app.press'); assert.match(rec.reason, /Not offered in this build/);
  });
});

await withLauncher([], async L => {
  await provesAsync({ ...C, id: 'v6888.s10.h4.a_send_has_its_own_card_on_either_pill_with_the_app_window_control_and_category_and_the_grant_binds_card', sourceRef: 'appHands.ts pressInApp (consent card → PRESS_REVIEW_TOOL args; press args card:true); consent.mjs handsPressBinding' }, async () => {
    for (const pill of ['free', 'ask'] as const) {
      reset(); setPressingChoice(pill); L.native.length = 0; L.grants.length = 0; const c = cards();
      const r = await pressInApp('Google Chrome', 'Send', ctx(), { review: c.review });
      assert.equal(c.seen.length, 1, `${pill}: exactly one card`); assert.equal(c.seen[0]!.name, PRESS_REVIEW_TOOL);
      assert.deepEqual(c.seen[0]!.args, { app: 'Google Chrome', window: CHROME_TITLE, control: 'Send', category: 'send' }, `${pill}: the card names the app, its window, the control and what it does`);
      assert.equal(r.outcome, 'done'); assert.equal(r.line, `Pressed Send in Google Chrome. ${CHROME_TITLE} is in front.`);
      assert.deepEqual(L.keys(), ['hands.target', 'handsExecutor.acquire', 'handsExecutor.press', 'handsExecutor.release'], `${pill}: the find, then the lease, one press, the release`);
      const press = L.native.find(n => n.key === 'handsExecutor.press')!.args; assert.equal(press.card, true, 'the press says it had its card'); assert.equal(press.control, 'Send'); assert.equal('then' in press, false);
      assert.equal(L.grants.find(g => g.bind?.operation === 'press')!.bind.card, true, 'and the grant is bound to it');
    }
    // declined, and a card that came back changed: nothing is pressed
    for (const how of ['declined', 'changed']) {
      reset(); setPressingChoice('free'); L.native.length = 0;
      const c = cards(q => how === 'declined' ? { approved: false, args: q.args } : { approved: true, args: { ...q.args, control: 'Pay Now' } });
      const r = await pressInApp('Google Chrome', 'Send', ctx(), { review: c.review });
      assert.equal(r.outcome, 'declined', how); assert.equal(r.line, "Okay, I didn't press Send."); assert.deepEqual(L.keys(), ['hands.target'], `${how}: only the find; no lease, no press`);
    }
    reset(); const recs = await pressRecords(1); const sent = recs.find(e => e.title === 'Pressed Send in Google Chrome' && e.status === 'ran');
    assert.ok(sent, 'the sent one is recorded as run'); assert.equal(sent!.effect, 'send', 'a send is recorded as one'); assert.match(String(sent!.approval?.policy), /^Its own card/);
    assert.ok(recs.some(e => e.status === 'declined' && e.effect === 'send'), 'a declined one is recorded declined');
  });
});

await withLauncher([], async L => {
  await provesAsync({ ...C, id: 'v6888.s10.h4.a_plain_press_asks_on_ask_first_and_not_on_her_own_and_a_no_presses_nothing', sourceRef: 'appHands.ts pressInApp (consent ask → card category empty; free → none)' }, async () => {
    reset(); setPressingChoice('ask'); L.native.length = 0; let c = cards();
    let r = await pressInApp('Google Chrome', 'Next', ctx(), { review: c.review });
    assert.deepEqual(c.seen.map(x => [x.name, x.args]), [[PRESS_REVIEW_TOOL, { app: 'Google Chrome', window: CHROME_TITLE, control: 'Next', category: '' }]], 'Ask first: one card, no category for a plain press');
    assert.equal(r.outcome, 'done'); assert.equal('card' in L.native.find(n => n.key === 'handsExecutor.press')!.args, false, 'a plain press carries no card flag');
    reset(); setPressingChoice('free'); L.native.length = 0; c = cards();
    r = await pressInApp('Google Chrome', 'Next', ctx(), { review: c.review });
    assert.deepEqual(c.seen, [], 'On her own: no card'); assert.equal(r.outcome, 'done'); assert.ok(L.keys().includes('handsExecutor.press'));
    reset(); setPressingChoice('ask'); L.native.length = 0; c = cards(q => ({ approved: false, args: q.args }));
    r = await pressInApp('Google Chrome', 'Next', ctx(), { review: c.review });
    assert.equal(r.outcome, 'declined'); assert.deepEqual(L.keys(), ['hands.target'], 'his no: nothing pressed');
    assert.equal(pressingChoice(), 'ask', 'and the pill starts on Ask first');
  });
});

/* ───────────────────────── H6: the line, the record, the stage ───────────────────────── */
await withLauncher(['no-document'], async L => {
  await provesAsync({ ...C, id: 'v6888.s10.h6.pressed_names_the_control_and_what_is_in_front_the_record_holds_no_text_and_the_stage_works_then_is_done', sourceRef: 'appHands.ts pressInApp, pressedLine, record (hands.app.press), publishExecution (act press)' }, async () => {
    reset(); setPressingChoice('free'); L.native.length = 0;
    const seen: Array<{ state: string; act?: string; caption: string; title: string }> = [];
    const off = subscribeExecution(() => { const e = currentExecution(); if (e) seen.push({ state: e.state, act: e.act, caption: e.caption, title: e.title }); });
    let r; try { r = await pressInApp('TextEdit', 'File › New', ctx()); } finally { off(); }
    assert.equal(r.outcome, 'done'); assert.equal(r.line, 'Pressed New in TextEdit. A new window is in front: Untitled.');
    assert.deepEqual(r.front, { title: 'Untitled', newWindow: true, sheet: false, textReady: true });
    assert.equal(seen[0]!.state, 'working'); assert.equal(seen[0]!.act, 'press'); assert.equal(seen[0]!.caption, 'Pressing File › New in TextEdit');
    assert.equal(seen.at(-1)!.state, 'done'); assert.equal(seen.at(-1)!.act, 'press'); assert.equal(seen.at(-1)!.caption, r.line);
    const [rec] = await pressRecords(1); assert.equal(rec!.capabilityId, 'hands.app.press'); assert.equal(rec!.title, 'Pressed New in TextEdit'); assert.equal(rec!.status, 'ran'); assert.equal(rec!.effect, 'interact');
    assert.equal(rec!.evidence?.newWindow, true); assert.equal(rec!.evidence?.textKept, false); assert.equal(rec!.approval?.policy, 'On her own');
    assert.ok(!JSON.stringify(rec).includes('oat milk') && !JSON.stringify(rec).includes(TYPED), 'an Activity record never holds a window\'s text or typed text');
    // the press that opened the document is the one that let the typing in
    L.native.length = 0; const t = await typeInApp('TextEdit', TYPED, ctx(), { pauseMs: 0, choice: () => 'free' }); assert.equal(t.outcome, 'done', t.line);
  });
});
proves({ ...C, id: 'v6888.s10.h6.pressedLine_says_what_is_in_front_a_new_window_a_sheet_a_title_or_nothing', sourceRef: 'appHands.ts pressedLine' }, () => {
  assert.equal(pressedLine('Save', 'Notes', null), 'Pressed Save in Notes.');
  assert.equal(pressedLine('New', 'TextEdit', { title: 'Untitled', newWindow: true, sheet: false, textReady: true }), 'Pressed New in TextEdit. A new window is in front: Untitled.');
  assert.equal(pressedLine('New', 'TextEdit', { title: '', newWindow: true, sheet: false, textReady: true }), 'Pressed New in TextEdit. A new window is in front.');
  assert.equal(pressedLine('Print', 'Notes', { title: 'Print', newWindow: false, sheet: true, textReady: false }), 'Pressed Print in Notes. Print shows a sheet.');
  assert.equal(pressedLine('Print', 'Notes', { title: '', newWindow: false, sheet: true, textReady: false }), 'Pressed Print in Notes. Notes shows a sheet.');
  assert.equal(pressedLine('Next', 'Notes', { title: 'A made-up note', newWindow: false, sheet: false, textReady: true }), 'Pressed Next in Notes. A made-up note is in front.');
  assert.equal(pressedLine('Next', 'Notes', { title: '', newWindow: false, sheet: false, textReady: true }), 'Pressed Next in Notes.');
});
await withLauncher(['owner-input'], async L => {
  await provesAsync({ ...C, id: 'v6888.s10.h6.his_input_is_paused_nothing_pressed_and_the_stage_says_yours', sourceRef: 'appHands.ts pressInApp (OWNER_INPUT_PAUSE → paused; publishExecution paused, HANDS_YOURS)' }, async () => {
    reset(); setPressingChoice('free'); L.native.length = 0;
    const r = await pressInApp('Google Chrome', 'Next', ctx());
    assert.deepEqual([r.outcome, r.line], ['paused', 'I stopped before pressing: you moved the mouse or typed. Nothing was pressed.']);
    const e = currentExecution()!; assert.equal(e.state, 'paused'); assert.equal(e.caption, HANDS_YOURS); assert.equal(HANDS_YOURS, 'Yours'); assert.equal(e.act, 'press'); assert.equal(e.environment, 'native-window');
    assert.ok(L.keys().includes('handsExecutor.release'), 'the lease was let go');
    const [rec] = await pressRecords(1); assert.equal(rec!.status, 'cancelled');
  });
});
await withLauncher([], async L => {
  await provesAsync({ ...C, id: 'v6888.s10.h2.a_name_that_is_not_there_or_is_there_twice_is_her_line_and_nothing_is_pressed', sourceRef: 'appHands.ts pressInApp (CONTROL_NOT_FOUND, CONTROL_AMBIGUOUS from the receipt); stand-in pressStep' }, async () => {
    reset(); setPressingChoice('free');
    const none = await pressInApp('Google Chrome', 'Frobnicate', ctx()); assert.equal(none.outcome, 'not-found'); assert.match(none.line, /^Nothing in Google Chrome is named Frobnicate, so I pressed nothing\. Found: /);
    const two = await pressInApp('Google Chrome', 'Archive', ctx()); assert.equal(two.outcome, 'ambiguous'); assert.match(two.line, /^More than one control in Google Chrome is named Archive, so I pressed none\./);
    assert.equal(L.keys().filter(k => k === 'handsExecutor.release').length, 2, 'each lease was let go');
    const recs = await pressRecords(2); for (const rec of recs) { assert.equal(rec.status, 'refused'); assert.ok(!JSON.stringify(rec).includes('Frobnicate;'), 'no list of names in the record'); }
  });
});

/* ───────────────────────── H5: the chain of three on one card ───────────────────────── */
const CHAIN: MacCommand[] = [{ kind: 'open_app', name: 'TextEdit' }, { kind: 'press', app: 'TextEdit', control: 'File › New' }, { kind: 'type_text', app: 'TextEdit', text: TYPED }];
const T0 = Date.UTC(2031, 0, 6, 9, 0, 0);   // a made-up fixed morning for the dispatcher's resolver (never today)
async function chainRig(L: Launcher) {
  const caps = await nativeCapabilities(true);
  const inputs = (): ResolverInputs => ({ asOf: T0, native: caps as never, consent: { capabilities: [] as never[] }, shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: {}, navigator: true });
  reset(); resetDispatcherForTests(); resetShortcutPrefsForTests(); setDispatchInputsForTests(inputs);
  setCapabilityAsksFirst(APP_OPEN_CAPABILITY, true);   // the open asks first: only the steps card's yes lets it run
  L.native.length = 0; L.grants.length = 0;
}
const mctx = () => { const routes: Array<Record<string, any>> = [], said: string[] = []; const c = { turnIndex: 1, currentTurnId: 'h-1', sessionId: 's-h', onRoute: (r: Record<string, any>) => { routes.push(r); }, onText: (t: string) => { said.push(t); } } as unknown as TaiResponderContext; return { c, routes, said }; };
/** The deps a chain runs with: the steps card, and every other card (a press's, a typing's) counted. */
const chainDeps = (steps: ReturnType<typeof cards>, inner: ReturnType<typeof cards>) => ({ review: steps.review,
  pressIn: (a: string | null, c: string, x: Record<string, unknown>) => pressInApp(a, c, x as never, { review: inner.review }),
  typeIn: (a: string | null, t: string, x: Record<string, unknown>) => typeInApp(a, t, x as never, { review: inner.review, pauseMs: 0 }) });

await withLauncher(['no-document'], async L => {
  await provesAsync({ ...C, id: 'v6888.s10.h5.open_press_and_type_with_both_pills_on_ask_first_is_one_steps_card_then_all_three_run_in_his_order', sourceRef: 'mac/commands.ts runSteps (needsStepsCard → HANDS_STEPS_REVIEW_TOOL, approved, afterOpen, thenType); appHands.ts pressInApp/typeInApp (approved)' }, async () => {
    await chainRig(L); setTypingChoice('ask'); setPressingChoice('ask');
    assert.equal(needsStepsCard(CHAIN), true, 'two of three are her hands on Ask first');
    const steps = cards(), inner = cards(), m = mctx();
    const line = await runMacCommands(CHAIN, m.c, 'conductor', chainDeps(steps, inner) as never);
    assert.equal(steps.seen.length, 1, 'exactly one review call for the whole turn'); assert.equal(steps.seen[0]!.name, HANDS_STEPS_REVIEW_TOOL);
    assert.deepEqual(steps.seen[0]!.args, { steps: [{ act: 'open', app: 'TextEdit' }, { act: 'press', app: 'TextEdit', control: 'File › New' }, { act: 'type', app: 'TextEdit', text: TYPED }] }, 'three steps in his order, each exactly as it will be done, with the exact text');
    assert.match(steps.seen[0]!.providerLabel ?? '', /3 steps on this Mac/);
    assert.deepEqual(inner.seen, [], 'after his one yes: no press card and no typing card'); assert.deepEqual(getPendingApprovals(), [], 'and none left waiting');
    assert.equal(line, 'TextEdit is open. Pressed New in TextEdit. A new window is in front: Untitled. Typed it in TextEdit.', 'all three ran and she said what happened');
    assert.deepEqual(L.keys(), ['apps.open', 'handsExecutor.acquire', 'handsExecutor.press', 'handsExecutor.release', 'handsExecutor.acquire', 'handsExecutor.insert', 'handsExecutor.release'], 'in his order; the open confirmed by the card (it asks first on its own); NO hands.target for the press or the typing');
    const [pressAcq, typeAcq] = L.native.filter(n => n.key === 'handsExecutor.acquire');
    assert.equal(pressAcq!.args.afterOpen, true, 'the press is after the open'); assert.equal(typeAcq!.args.afterOpen, true, 'and so is the typing, though a press sits between'); assert.equal('pid' in pressAcq!.args, false);
    assert.equal(L.native.find(n => n.key === 'handsExecutor.press')!.args.then, 'type', 'the press is told typing follows');
    assert.equal(L.native.find(n => n.key === 'handsExecutor.press')!.args.control, 'File › New');
    assert.equal(m.said.length, 1, 'one line said'); assert.equal(m.routes.length, 1); assert.match(m.routes[0]!.reason, /^3 Mac commands \(open_app, then press, then type_text\)/);
    assert.deepEqual((m.routes[0]!.macCommand.steps as Array<{ cmd: { kind: string }; outcome: string }>).map(s => [s.cmd.kind, s.outcome]), [['open_app', 'done'], ['press', 'done'], ['type_text', 'done']]);
    const recs = await pressRecords(1); assert.equal(recs[0]!.approval?.by, 'owner (the steps card)');
  });
});
await withLauncher(['no-document'], async L => {
  await provesAsync({ ...C, id: 'v6888.s10.h5.a_no_on_the_steps_card_runs_nothing_and_she_says_so', sourceRef: 'mac/commands.ts runSteps (declined → "Okay, I didn\'t do any of it.")' }, async () => {
    await chainRig(L); setTypingChoice('ask'); setPressingChoice('ask');
    const steps = cards(q => ({ approved: false, args: q.args })), inner = cards(), m = mctx();
    const line = await runMacCommands(CHAIN, m.c, 'conductor', chainDeps(steps, inner) as never);
    assert.equal(line, "Okay, I didn't do any of it."); assert.deepEqual(L.keys(), [], 'nothing reached the Mac: not the open either'); assert.deepEqual(inner.seen, []);
    assert.equal(m.routes[0]!.macCommand.outcome, 'declined'); assert.equal(m.routes[0]!.macCommand.notRun, 'press');
    // a card that came back changed is no yes either
    const changed = cards(q => ({ approved: true, args: { steps: [] as unknown[] } })), m2 = mctx();
    assert.equal(await runMacCommands(CHAIN, m2.c, 'conductor', chainDeps(changed, inner) as never), "Okay, I didn't do any of it."); assert.deepEqual(L.keys(), []);
  });
});
await withLauncher(['no-document'], async L => {
  await provesAsync({ ...C, id: 'v6888.s10.h5.with_both_pills_on_her_own_there_is_no_steps_card_and_the_chain_still_runs_in_order', sourceRef: 'mac/commands.ts needsStepsCard (no pill on ask → false)' }, async () => {
    await chainRig(L); setTypingChoice('free'); setPressingChoice('free'); setCapabilityAsksFirst(APP_OPEN_CAPABILITY, false);
    assert.equal(needsStepsCard(CHAIN), false);
    const steps = cards(), inner = cards();
    const line = await runMacCommands(CHAIN, mctx().c, 'conductor', chainDeps(steps, inner) as never);
    assert.deepEqual(steps.seen, [], 'no steps card'); assert.deepEqual(inner.seen, []); assert.match(line, /^TextEdit is open\. Pressed New in TextEdit\./);
    assert.deepEqual(L.keys().filter(k => k.startsWith('apps.') || k.endsWith('.press') || k.endsWith('.insert')), ['apps.open', 'handsExecutor.press', 'handsExecutor.insert']);
    assert.equal(L.keys().includes('hands.target'), false, 'the closed-app chain finds nothing first, whatever the pills');
  });
});
await withLauncher([], async L => {
  await provesAsync({ ...C, id: 'v6888.s10.h5.a_send_in_a_chain_still_has_its_own_card_after_the_one_yes', sourceRef: 'mac/commands.ts runSteps (approved) → appHands.ts pressInApp (card for send/delete even when approved)' }, async () => {
    await chainRig(L); setPressingChoice('ask');
    const list: MacCommand[] = [{ kind: 'press', app: 'Google Chrome', control: 'Next' }, { kind: 'press', app: 'Google Chrome', control: 'Send' }];
    const steps = cards(), inner = cards(), m = mctx();
    const line = await runMacCommands(list, m.c, 'conductor', chainDeps(steps, inner) as never);
    assert.equal(steps.seen.length, 1); assert.deepEqual((steps.seen[0]!.args.steps as Array<{ control: string }>).map(s => s.control), ['Next', 'Send']);
    assert.deepEqual(inner.seen.map(x => [x.name, x.args.control, x.args.category]), [[PRESS_REVIEW_TOOL, 'Send', 'send']], 'the plain press ran on the one yes; the send showed its own card');
    assert.equal(line, `Pressed Next in Google Chrome. ${CHROME_TITLE} is in front. Pressed Send in Google Chrome. ${CHROME_TITLE} is in front.`);
    const presses = L.native.filter(n => n.key === 'handsExecutor.press'); assert.deepEqual(presses.map(p => [p.args.control, p.args.card ?? false]), [['Next', false], ['Send', true]]);
    // declining the send's own card stops there, and the line says so
    await chainRig(L); setPressingChoice('ask'); const inner2 = cards(q => ({ approved: q.name !== PRESS_REVIEW_TOOL, args: q.args })), steps2 = cards();
    const l2 = await runMacCommands(list, mctx().c, 'conductor', chainDeps(steps2, inner2) as never);
    assert.match(l2, /Okay, I didn't press Send\.$/); assert.equal(L.native.filter(n => n.key === 'handsExecutor.press').length, 1, 'only Next was pressed');
  });
});
await withLauncher([], async L => {
  await provesAsync({ ...C, id: 'v6888.s10.h1.a_chain_is_three_and_a_fourth_is_never_run_and_the_reason_counts_them', sourceRef: 'mac/commands.ts MAC_CHAIN_MAX, runSteps (list.slice), say (reason)' }, async () => {
    assert.equal(MAC_CHAIN_MAX, 3);
    await chainRig(L); setCapabilityAsksFirst(APP_OPEN_CAPABILITY, false);
    const four: MacCommand[] = [{ kind: 'open_app', name: 'Music' }, { kind: 'open_app', name: 'Notes' }, { kind: 'open_app', name: 'TextEdit' }, { kind: 'open_app', name: 'Terminal' }];
    const m = mctx(); const line = await runMacCommands(four, m.c, 'owner-intent', {});
    assert.deepEqual(L.native.filter(n => n.key === 'apps.open').map(n => n.args.name), ['Music', 'Notes', 'TextEdit'], 'three run in his order and the fourth never does');
    assert.equal(line, 'Music is open. Notes is open. TextEdit is open.'); assert.match(m.routes[0]!.reason, /^3 Mac commands \(open_app, then open_app, then open_app\), /); assert.equal(m.routes[0]!.macCommand.steps.length, 3);
  });
});

/* ───────────────────────── H1: press is a command; the deep brain's calls ───────────────────────── */
proves({ ...C, id: 'v6888.s10.h1.press_reads_from_press_in_app_and_from_on_this_mac_and_is_a_command_kind_the_tools_say_so', sourceRef: 'turn/deepTools.ts macCommandOf, MAC_COMMAND_TOOLS; mac/macCommand.ts MAC_COMMAND_KINDS, commandToolCall; turn/tools.ts spineTools, TOOL_ACT; brains/realtimeDeclarations.ts ON_THIS_MAC_TOOL, ON_THIS_MAC_NO_SCREEN' }, () => {
  assert.deepEqual(macCommandOf('press_in_app', { control: 'File › New', app: 'TextEdit' }), { kind: 'press', app: 'TextEdit', control: 'File › New' });
  assert.deepEqual(macCommandOf('press_in_app', { control: 'Next' }), { kind: 'press', app: null, control: 'Next' }, 'no app named: the one in front');
  assert.deepEqual(macCommandOf('press_in_app', { control: 'Next', app: 'none' }), { kind: 'press', app: null, control: 'Next' }, 'an absent value is no app');
  assert.equal(macCommandOf('press_in_app', { app: 'TextEdit' }), null, 'no control is no command'); assert.equal(macCommandOf('press_in_app', { control: '   ' }), null);
  assert.deepEqual(macCommandOf('on_this_mac', { kind: 'press', control: 'Send', app: 'Mail' }), { kind: 'press', app: 'Mail', control: 'Send' }, 'the short list reads the same command');
  assert.equal(macCommandOf('on_this_mac', { kind: 'press', app: 'Mail' }), null);
  assert.equal(macCommandOf('press_in_app', { control: 'x'.repeat(300) })!.kind === 'press' && (macCommandOf('press_in_app', { control: 'x'.repeat(300) }) as { control: string }).control.length, 200, 'at most 200 characters');
  assert.ok(MAC_COMMAND_KINDS.includes('press')); assert.ok(MAC_COMMAND_TOOLS.has('press_in_app'));
  for (const screen of [true, false]) {
    const list = spineTools({ screen }), mac = list.find(t => t.function.name === 'mac_hands')!;
    assert.ok(offeredActions(list, 'mac_hands').includes('press'), `the one list offers press (screen ${screen})`);
    assert.match(mac.function.description, /\npress: press a button or a menu item by its name \(control\), in app or the one in front\./);
    assert.match((mac.function.parameters.properties as Record<string, { description: string }>).control!.description, /a menu item as its path, like File › New/);
  }
  assert.deepEqual(operationOf('mac_hands', { action: 'press', control: 'Send', app: 'Mail' }), { operation: 'press_in_app', args: { control: 'Send', app: 'Mail' }, tool: 'mac_hands' });
  assert.match(ON_THIS_MAC_TOOL.function.description, /\npress: press a button or a menu item by its name \(control; a menu item as its path, like File › New\) in the app he names \(app\) or the one in front\./);
  assert.match((ON_THIS_MAC_TOOL.function.parameters.properties as Record<string, { description: string }>).kind!.description, /read_window, type_text or press\.$/);
  const noScreen = ON_THIS_MAC_NO_SCREEN.function.description; assert.match(noScreen, /\npress: press a button/); assert.doesNotMatch(noScreen, /read_window/, 'a brain that may not see his screen has no read_window');
  assert.match((ON_THIS_MAC_NO_SCREEN.function.parameters.properties as Record<string, { description: string }>).kind!.description, /type_text or press\.$/);
  assert.ok('control' in (ON_THIS_MAC_TOOL.function.parameters.properties as object));
  assert.equal(TOOL_ACT.press_in_app, 'command');
  assert.deepEqual(commandToolCall({ kind: 'press', app: 'TextEdit', control: 'File › New' }, new Set(['mac_hands'])), { name: 'mac_hands', args: { action: 'press', app: 'TextEdit', control: 'File › New' } }, 'her earlier call, written as the tool offered');
  assert.equal(commandToolCall({ kind: 'press', app: null, control: 'Next' }, new Set(['web'])), null, 'not offered, not written as a call');
});
proves({ ...C, id: 'v6888.s10.h5.stepShown_and_needsStepsCard_decide_what_the_card_shows_and_when', sourceRef: 'mac/commands.ts stepShown, needsStepsCard' }, () => {
  assert.deepEqual(CHAIN.map(stepShown), [{ act: 'open', app: 'TextEdit' }, { act: 'press', app: 'TextEdit', control: 'File › New' }, { act: 'type', app: 'TextEdit', text: TYPED }]);
  assert.deepEqual(stepShown({ kind: 'media', app: 'music', action: 'pause' }), { act: 'other', app: null, what: 'Pause in Music' });
  assert.equal(needsStepsCard([CHAIN[1]!], 'ask', 'ask'), false, 'one step is never a chain');
  assert.equal(needsStepsCard(CHAIN, 'free', 'free'), false); assert.equal(needsStepsCard(CHAIN, 'free', 'ask'), true, 'the press alone on Ask first'); assert.equal(needsStepsCard(CHAIN, 'ask', 'free'), true, 'the typing alone on Ask first');
  assert.equal(needsStepsCard([CHAIN[0]!, { kind: 'media', app: 'music', action: 'pause' }], 'ask', 'ask'), false, 'no hands step: no steps card');
  assert.equal(needsStepsCard([CHAIN[0]!, { kind: 'press', app: 'Mail', control: 'Send' }], 'ask', 'ask'), false, 'a send has its own card: it is not why');
  assert.equal(needsStepsCard([CHAIN[0]!, { kind: 'press', app: 'Mail', control: 'Pay Now' }], 'ask', 'ask'), false, 'pay is not offered: nothing to ask');
});
await provesAsync({ ...C, id: 'v6888.s10.h1.the_deep_brains_three_on_this_mac_calls_run_three_and_a_fourth_is_recorded_not_run', sourceRef: 'turn/deepTools.ts runDeepTool (macRun = once.slice(0, MAC_CHAIN_MAX), notRun)' }, async () => {
  const batches: MacCommand[][] = [], routes: Array<Record<string, any>> = [];
  const seat = { respond: async () => 'seat says' } as unknown as TaiResponder;
  const context = { sessionId: 's-1', currentTurnId: 't-1', onRoute: (r: Record<string, any>) => routes.push(r), onText: () => {} } as unknown as TaiResponderContext;
  const deps: DeepToolDeps = { mac: (async (cmds: readonly MacCommand[]) => { batches.push([...cmds]); return `Ran ${cmds.map(c => c.kind).join(' then ')}.`; }) as never };
  const call = (name: string, args: Record<string, unknown>): DeepToolCall => ({ id: `c-${name}-${JSON.stringify(args).length}`, name, arguments: JSON.stringify(args) });
  const out = await runDeepTool({ text: 'Open TextEdit, make a new document and type session ten works.', words: '', context, seat, deps, calls: [
    call('on_this_mac', { kind: 'open_app', name: 'TextEdit' }), call('on_this_mac', { kind: 'press', app: 'TextEdit', control: 'File › New' }), call('on_this_mac', { kind: 'type_text', app: 'TextEdit', text: TYPED }), call('set_timer', { amount: 5, unit: 'minutes' })] });
  assert.equal(out, 'Ran open_app then press then type_text.'); assert.deepEqual(batches.at(-1), CHAIN, 'three, in the order called');
  const tool = routes.find(r => r.deepTool)!.deepTool; assert.deepEqual(tool.called, ['on_this_mac', 'on_this_mac', 'on_this_mac', 'set_timer']); assert.deepEqual(tool.notRun, ['set_timer'], 'the fourth is recorded as not run');
  const three = await runDeepTool({ text: 'x', words: '', context, seat, deps, calls: [call('open_app', { name: 'Notes' }), call('press_in_app', { control: 'New Note', app: 'Notes' }), call('type_in_app', { text: TYPED, app: 'Notes' })] });
  assert.equal(three, 'Ran open_app then press then type_text.', 'the three own tools run as three too');
  const listed = await runDeepTool({ text: 'x', words: '', context, seat, deps, calls: [call('mac_hands', { action: 'open_app', app: 'TextEdit' }), call('mac_hands', { action: 'press', app: 'TextEdit', control: 'File › New' }), call('mac_hands', { action: 'type_text', app: 'TextEdit', text: TYPED })] });
  assert.equal(listed, 'Ran open_app then press then type_text.'); assert.deepEqual(batches.at(-1), CHAIN, 'v6.9.1 s1: three mac_hands calls run as three');
});

/* ───────────────────────── H3: the read names the buttons; the settings carry the pill ───────────────────────── */
await withLauncher([], async () => {
  await provesAsync({ ...C, id: 'v6888.s10.h3.a_read_names_the_windows_buttons_and_the_data_ends_with_them', sourceRef: 'appHands.ts readWindow (controls), screenData; stand-in readFront controls' }, async () => {
    reset();
    const r = await readWindow('Google Chrome'); assert.ok(r.ok); if (!r.ok) return;
    assert.deepEqual(r.read.controls, ['Send', 'Pay Now', 'Archive', 'Next'], 'the enabled buttons by name, a name once');
    assert.ok(screenData(r.read).endsWith('\n[Buttons she can press in it: Send · Pay Now · Archive · Next]'), screenData(r.read));
    const text = await readWindow('Notes'); assert.ok(text.ok); if (text.ok) assert.ok(screenData(text.read).endsWith('[Buttons she can press in it: New Note · Share]'));
    const bare: WindowRead = { app: 'Terminal', bundleId: 'x', text: 'made-up', chars: 7, truncated: false, sensitiveOmitted: false, pictureRead: false, pictureWhy: '' };
    assert.equal(screenData(bare), '[The Terminal window, read on this Mac]\nmade-up', 'no controls, no line'); assert.equal(screenData({ ...bare, controls: [] }), screenData(bare));
    const many = Array.from({ length: 40 }, (_, i) => `Button ${i}`); const via = await (async () => {
      const { readWindow: rw } = await import('../../src/utils/tai/hands/appHands');
      return rw('Notes', ctx(), (async () => ({ result: { app: 'Notes', bundleId: 'b', text: 't', chars: 1, controls: ['', '  ', ...many, 7 as never] } })) as never);
    })();
    assert.ok(via.ok); if (via.ok) assert.equal(via.read.controls!.length, 25, 'at most 25, no blanks and no non-text');
  });
});
proves({ ...C, id: 'v6888.s10.h4.the_pressing_pill_starts_on_ask_first_is_stored_and_is_in_the_settings_at_a_conversations_start', sourceRef: 'appHands.ts pressingChoice/setPressingChoice/handsSettingsSnapshot; turn/sessionSettings.ts settingsAtStart' }, () => {
  resetAppHandsForTests();
  assert.equal(pressingChoice(), 'ask'); assert.equal(settingsAtStart().pressing, 'ask', 'ask by default'); assert.deepEqual(handsSettingsSnapshot(), { typing: 'ask', pressing: 'ask', neverTouch: 4, pausedSeeds: 0 });
  setPressingChoice('free'); assert.equal(pressingChoice(), 'free'); assert.equal(settingsAtStart().pressing, 'free'); assert.equal(settingsAtStart().typing, 'ask', 'typing is its own pill');
  setTypingChoice('free'); setPressingChoice('ask'); assert.equal(settingsAtStart().typing, 'free'); assert.equal(settingsAtStart().pressing, 'ask');
  setPressingChoice('nonsense' as never); assert.equal(pressingChoice(), 'ask', 'anything else is Ask first');
  resetAppHandsForTests();
});

/* ───────────────────────── the engine's seam (rule 22) ───────────────────────── */
interface Ran { reply: string; pcc: Array<Record<string, any>>; said: string[] }
async function converse(o: { list: 'full' | 'short'; say: string; call?: { name: string; args: Record<string, unknown> } }): Promise<Ran> {
  const ran: Ran = { reply: '', pcc: [], said: [] };
  const nd = (id: string, ...lines: Array<Record<string, unknown>>) => lines.map(l => JSON.stringify({ requestId: id, ...l })).join('\n') + '\n';
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    if (String(url).endsWith('/status')) return new Response(JSON.stringify({ state: 'ready', pccCheck: { available: true } }));
    const body = JSON.parse(String(init?.body)); ran.pcc.push(body);
    return new Response(ran.pcc.length === 1 && o.call ? nd(body.requestId, { type: 'started', identity: PCC_IDENTITY }, { type: 'tool', id: 'call_1', name: o.call.name, arguments: JSON.stringify(o.call.args) }, { type: 'completed' })
      : nd(body.requestId, { type: 'started', identity: PCC_IDENTITY }, { type: 'text', text: 'Okay.' }, { type: 'completed' }), { status: 200 });
  }) as typeof fetch;
  setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
  try {
    const pcc = createQwenResponder({ transport: 'pcc', fetchImpl, pollMs: 1 } as never);
    const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async () => { throw new Error('Qwen is never the seat here'); } } as unknown as TaiResponder;
    const seatOf = createDeepSeat({ pcc, qwen, setting: () => 'pcc', tools: () => true, cloudAllowed: () => true, limit: async () => null, toolList: () => spineTools({ screen: o.list === 'full' }), toolDeps: { privateSeat: () => pcc as unknown as TaiResponder } } as never);
    const decide: Decide = (async () => ({ values: {}, ms: 1 })) as unknown as Decide, facts: Facts = (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts;
    const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {},
      respond: async () => { throw new Error('Apple is never asked under deep brain first'); } };
    const app = createHybridBrain({ qwen: seatOf as never, apple: apple as never, route: createTypedRouter({ decide, facts, rules: async () => ({ rules: [] }) as never, record: () => {} }), hub: null,
      localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0, deepFirstReady: async () => true,
      errand: { follows: () => false, revise: async () => null, start: async () => 'unused' }, errandArmed: () => false } as never) as unknown as TaiResponder;
    await app.prepare!(new AbortController().signal);
    ran.reply = await app.respond(o.say, { turnIndex: 1, origin: 'typed', currentTurnId: 'h-1', sessionId: 's-h', history: [], signal: new AbortController().signal, onText: (d: string) => { ran.said.push(d); }, onReceipt: () => {}, onRoute: () => {} } as unknown as TaiResponderContext);
  } finally { setArrangementForRun(null); }
  return ran;
}
const toolsOf = (b: Record<string, any>): Array<{ function: { name: string; description?: string } }> => (Array.isArray(b.tools) ? b.tools : []);
for (const list of ['full', 'short'] as const) {
  await withLauncher([], async L => {
    await provesAsync({ ...C, id: `v6888.s10.seam.the_private_clouds_fetch_body_with_the_${list}_list_offers_press_and_a_press_the_model_calls_reaches_the_stand_in`, sourceRef: 'qwenResponder.ts private cloud body (tools); turn/tools.ts spineTools; turn/deepTools.ts runDeepTool (mac_hands press) → mac/commands.ts → appHands.ts pressInApp → handsExecutor.press' }, async () => {
      reset(); setPressingChoice('free'); L.native.length = 0;
      // v6.9.1 s1 (rule 19): one list; `full` is it with his screen, `short` without (the private cloud reads the window for that brain).
      const call = { name: 'mac_hands', args: { action: 'press', app: 'Google Chrome', control: 'Next' } };
      const r = await converse({ list, say: 'Press Next in Chrome.', call });
      const first = toolsOf(r.pcc[0]!);
      const t = first.find(x => x.function.name === 'mac_hands'); assert.ok(t, `the body carries mac_hands (${first.map(x => x.function.name).join(', ')})`);
      assert.deepEqual(first, JSON.parse(JSON.stringify(spineTools({ screen: list === 'full' }))), 'exactly the list, with its own words');
      assert.match(String(t!.function.description), /\npress: press a button or a menu item by its name/, 'and its description says press');
      const actions = offeredActions(first, 'mac_hands');
      assert.ok(actions.includes('press') && actions.includes('type_text') && actions.includes(list === 'full' ? 'read_window' : 'private_cloud_reads_window'), 'beside typing and reading');
      assert.ok('control' in ((t!.function as unknown as { parameters: { properties: object } }).parameters.properties), 'with a control argument');
      /* v6.8.8.9 s7 (Gate N, rule 19): the press is done, so the seat that made the call is asked once more, beside the act, for one sentence in her own words:
         that second request carries what LocAI is doing (didThis) and no tools; her sentence ("Okay.", which names nothing the receipt does not) is said and passes
         the receipt check; LocAI's own line stays in the route's steps. */
      assert.equal(r.pcc.length, 2, 'the call, then her one sentence'); assert.deepEqual(toolsOf(r.pcc[1]!), toolsOf(r.pcc[0]!), 'her sentence is asked with the same tools as the turn (v6.8.8.9 s8 0.2, rule 19: her start is reused)'); assert.match(JSON.stringify(r.pcc[1]), /LocAI is doing what .* asked, and checks it: Press Next in Google Chrome\./, 'and the body carries what LocAI is doing');
      assert.equal(r.reply, 'Okay.');
      assert.deepEqual(L.keys().filter(k => k.startsWith('hands')), ['hands.target', 'handsExecutor.acquire', 'handsExecutor.press', 'handsExecutor.release']);
      const press = L.native.find(n => n.key === 'handsExecutor.press')!.args; assert.equal(press.control, 'Next'); assert.equal(press.purpose, 'app-press');
      assert.deepEqual(getPendingApprovals(), []);
    });
  });
}

setPressingChoice('ask'); resetAppHandsForTests();
finishEvidenceSuite('v6.8.8.8 s10 Gate H: her hands press by name (consent by what the control does, this build), the chain of three on one steps card, the closed-app chain, the press tool at the engine\'s seam');
