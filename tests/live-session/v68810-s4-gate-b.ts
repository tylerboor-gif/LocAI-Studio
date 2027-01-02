// v6.8.8.10 session 4, Gate B: computer use strictly inside LocAI Browser. Real here: browser/computerUseDriver.ts (pageTree, findElements, pagePoint,
// hitTest, stepWall, createComputerUseDriver), browser/computerUse.ts (runWebErrand, claudeAction, geminiAction), browser/browserUsePrefs.ts,
// scripts/tai-native/commit-rules.mjs (the one rule set: the driver imports it), anthropic.ts sendClaudeMessage (over a scripted SSE wire),
// brains/realtimeTools.ts (realtimeToolList, runRealtimeTool), realtimePrefs.ts realtimeConsentTools, errands/errand.ts (siteInWords, startErrand),
// capabilities/controls.ts, brains/deepSeat.ts (the offered errand tool) with turn/tools.ts. Stand-ins: BrowserOps (made-up pages whose observed
// elements carry bounds, as scripts/tai-native/Browser/page/observe.js reports them), the Claude and Gemini senders for runWebErrand, the decide
// call and the web errand runner for errand and realtime. Made-up sites and keys; in-memory storage; no network, no model. $0.
// Proves: the driver's tree, find, point and hit-test; the wall at sign-in, payment and commit; run()'s press, focus, type, Enter, refusals, step
// limit and in-page refusal; runWebErrand's switch, site, Claude batch (halt text, pictures), pause and Gemini paths; the wire's toolset_name echo
// and its browser_toolset tool entry; web_errand in the realtime list, the run and the consent; siteInWords and the errand route; the controls row
// and the deep seat's start_errand wording.
import '../support/setup';
import { strict as assert } from 'node:assert';
import {
  pageTree, findElements, pagePoint, hitTest, stepWall, createComputerUseDriver, httpsUrl, MAX_COMPUTER_USE_STEPS, REF_OF, type BrowserOps, type Observation, type ObservedElement,
} from '../../src/utils/tai/browser/computerUseDriver';
import { runWebErrand, claudeAction, geminiAction, HALT_TEXT, NO_SITE_LINE, BROWSER_TOOLSET_CONFIGS } from '../../src/utils/tai/browser/computerUse';
import { setBrowserUse, browserUseAllowed, BROWSER_USE_OFF_LINE } from '../../src/utils/tai/browser/browserUsePrefs';
import { sendClaudeMessage } from '../../src/utils/anthropic';
import { setPaidChoice as choosePaidModel, setPaidKeysForTests, resetPaidBrainForTests, draftFor, paidSpend } from '../../src/utils/tai/brains/paidBrain';
import { realtimeToolList, runRealtimeTool, WEB_ERRAND_DECLARATION, type RealtimeToolSources } from '../../src/utils/tai/brains/realtimeTools';
import { REALTIME_TOOL_NAMES, REALTIME_TOOLS_LATER } from '../../scripts/tai-native/realtime-tools.mjs';
import { realtimeConsentTools, saveRealtimePrefs } from '../../src/utils/tai/realtimePrefs';
import { saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { siteInWords, startErrand } from '../../src/utils/tai/errands/errand';
import { CONTROL_MASTERS, masterOf } from '../../src/utils/tai/capabilities/controls';
import { createDeepSeat } from '../../src/utils/tai/brains/deepSeat';
import { errandTool, ERRAND_WEB_TOOL } from '../../src/utils/tai/turn/tools';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
// v6.8.8.10 s5 (Z0.2, rule 19): the paid brain answers only while his Paid brain permission is on, so every choice here is made with it on.
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
const setPaidChoice: typeof choosePaidModel = c => { setPaidBrainAllowed(true); choosePaidModel(c); };

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const SITE = 'https://example-harbor.test';
const clean = () => { localStorage.clear(); saveCloudPrefs({ zeroEgress: false }); resetPaidBrainForTests(); };

/* ── made-up pages: observe.js-shaped elements ── */
const el = (n: number, o: Partial<ObservedElement> & { name: string }): ObservedElement => ({ ref: `e${n}`, tag: 'button', role: 'button', enabled: true, submit: false, inViewport: true, bounds: { x: 10 * n, y: 10 * n, w: 100, h: 30 }, ...o } as ObservedElement);
const GET_FORM = { method: 'get', onlyTextInputs: true, sensitive: false, action: `${SITE}/search` };
const POST_FORM = { method: 'post', onlyTextInputs: false, sensitive: false, action: `${SITE}/go` };
const page = (elements: ObservedElement[], url = `${SITE}/`): Observation => ({ observationId: 'obs-1', url, title: 'Harbor', elements });
function rig(o: { elements?: ObservedElement[]; actThrows?: { code: string } } = {}) {
  const calls: string[] = [], acts: Array<Record<string, unknown>> = [];
  let observation = page(o.elements ?? []);
  const ops: BrowserOps = {
    open: async url => { calls.push(`open ${url}`); return { url, title: 'Harbor' }; },
    navigate: async url => { calls.push(`navigate ${url}`); return { url, title: 'Harbor' }; },
    back: async () => { calls.push('back'); return { url: SITE, title: 'Harbor' }; },
    observe: async () => { calls.push('observe'); return observation; },
    extract: async () => { calls.push('extract'); return { text: 'Open 9 to 5.' }; },
    act: async a => { calls.push('act'); acts.push(a); if (o.actThrows) throw Object.assign(new Error('refused in the page'), o.actThrows); },
    snapshot: async () => { calls.push('snapshot'); return { mimeType: 'image/png', data: 'AAAA', width: 640, height: 445 }; },
    show: async () => { calls.push('show'); },
    wait: async () => { calls.push('wait'); },
  };
  return { ops, calls, acts, set: (e: ObservedElement[]) => { observation = page(e); } };
}
const tick = () => new Promise(r => setTimeout(r, 5));

/* ───────────── driver: the pure parts ───────────── */
proves({ ...C, id: 'v68810.s4.b.pageTree_names_each_control_by_its_ref_role_and_name_and_find_matches_words', sourceRef: 'browser/computerUseDriver.ts pageTree, findElements' }, () => {
  const o = page([el(1, { name: 'Opening hours', role: 'link', tag: 'a' }), el(2, { name: 'Search', role: 'searchbox', tag: 'input', placeholder: 'Find a tour', inputType: 'search' }), el(3, { name: 'Tickets', enabled: false })]);
  const t = pageTree(o);
  assert.match(t, /^Page: Harbor \(https:\/\/example-harbor\.test\/\)/);
  assert.match(t, /\[ref_1\] link "Opening hours"/); assert.match(t, /\[ref_2\] searchbox "Search" placeholder "Find a tour"/); assert.match(t, /\[ref_3\] button "Tickets" \[disabled\]/);
  assert.equal(REF_OF('e12'), 'ref_12');
  assert.deepEqual(findElements(o, 'opening hours please').map(e => e.ref), ['e1']);
  assert.deepEqual(findElements(o, 'tour').map(e => e.ref), ['e2'], 'placeholder words count');
  assert.deepEqual(findElements(o, ''), []); assert.deepEqual(findElements(o, 'zebra'), []);
  // a field of his is shown as his, never with a value
  assert.match(pageTree(page([el(1, { name: 'Password', tag: 'input', role: 'textbox', inputType: 'password', excluded: true, value: 'hunter2' } as never)])), /\[yours: password, card or code\]/);
  assert.ok(!/hunter2/.test(pageTree(page([el(1, { name: 'Password', tag: 'input', role: 'textbox', inputType: 'password', excluded: true, value: 'hunter2' } as never)]))));
});

proves({ ...C, id: 'v68810.s4.b.pagePoint_scales_the_shot_and_the_0_999_grid_to_the_window_and_refuses_out_of_range', sourceRef: 'browser/computerUseDriver.ts pagePoint' }, () => {
  const shot = { width: 640, height: 445 };
  const a = pagePoint({ x: 320, y: 222, space: 'screenshot' }, shot)!;
  assert.ok(Math.abs(a.x - 590) < 0.5 && Math.abs(a.y - 409.1) < 0.5, `${a.x},${a.y}`);   // 640 → 1180
  const n = pagePoint({ x: 500, y: 500, space: 'normalized' }, null)!; assert.deepEqual(n, { x: 590, y: 410 });
  assert.deepEqual(pagePoint({ x: 0, y: 0, space: 'normalized' }, null), { x: 0, y: 0 });
  for (const bad of [{ x: 1000, y: 5 }, { x: 5, y: 1000 }, { x: -1, y: 5 }, { x: NaN, y: 5 }]) assert.equal(pagePoint({ ...bad, space: 'normalized' }, null), null, JSON.stringify(bad));
  assert.equal(pagePoint({ x: 641, y: 5, space: 'screenshot' }, shot), null); assert.equal(pagePoint({ x: 5, y: 446, space: 'screenshot' }, shot), null); assert.equal(pagePoint({ x: -3, y: 5, space: 'screenshot' }, shot), null);
});

proves({ ...C, id: 'v68810.s4.b.hitTest_picks_the_smallest_containing_control_and_nothing_on_empty_space', sourceRef: 'browser/computerUseDriver.ts hitTest' }, () => {
  const big = el(1, { name: 'Card', role: 'link', tag: 'a', bounds: { x: 0, y: 0, w: 400, h: 300 } }), small = el(2, { name: 'Tickets', bounds: { x: 50, y: 50, w: 80, h: 30 } });
  const off = el(3, { name: 'Hidden', bounds: { x: 50, y: 50, w: 10, h: 10 }, inViewport: false }), nob = el(4, { name: 'NoBounds', bounds: undefined });
  const o = { elements: [big, small, off, nob] };
  assert.equal(hitTest(o, { x: 60, y: 60 })!.ref, 'e2', 'smallest containing');
  assert.equal(hitTest(o, { x: 300, y: 250 })!.ref, 'e1', 'only the big one holds it');
  assert.equal(hitTest(o, { x: 900, y: 700 }), null, 'empty space');
});

proves({ ...C, id: 'v68810.s4.b.stepWall_sends_sign_in_payment_and_final_steps_to_ty_and_lets_a_get_search_through', sourceRef: 'browser/computerUseDriver.ts stepWall; scripts/tai-native/commit-rules.mjs' }, () => {
  const pw = el(1, { name: 'Password', tag: 'input', role: 'textbox', inputType: 'password' });
  assert.equal(stepWall(pw, 'type', SITE)!.state, 'sign-in');
  const cc = el(2, { name: 'Card number', tag: 'input', role: 'textbox', inputType: 'text', autocomplete: 'cc-number' } as never);
  assert.equal(stepWall(cc, 'type', SITE)!.state, 'payment');
  assert.equal(stepWall(el(3, { name: 'Pay now' }), 'press', SITE)!.state, 'payment');
  assert.equal(stepWall(el(4, { name: 'Book now' }), 'press', SITE)!.state, 'commit');
  assert.equal(stepWall(el(5, { name: 'Reserve' }), 'press', SITE)!.state, 'commit');
  const sub = el(6, { name: 'Go', submit: true, form: POST_FORM } as never); assert.equal(stepWall(sub, 'press', SITE)!.state, 'commit');
  assert.ok(stepWall(sub, 'press', SITE)!.rules.includes('submit-post-form'));
  assert.equal(stepWall(el(7, { name: 'Sign in' }), 'press', SITE)!.state, 'sign-in');
  const box = el(8, { name: 'Search the site', tag: 'input', role: 'searchbox', inputType: 'search', form: GET_FORM } as never);
  assert.equal(stepWall(box, 'type', SITE), null, 'a GET search box');
  assert.equal(stepWall(el(9, { name: 'Search', submit: true, form: GET_FORM } as never), 'press', SITE), null, 'its GET submit');
  assert.equal(stepWall(el(10, { name: 'Opening hours', role: 'link', tag: 'a' }), 'press', SITE), null, 'a link');
});

/* ───────────── driver: run() ───────────── */
await provesAsync({ ...C, id: 'v68810.s4.b.run_presses_a_link_through_act_with_the_expected_origin_and_focuses_a_textbox_without_acting', sourceRef: 'browser/computerUseDriver.ts run click/type' }, async () => {
  const r = rig({ elements: [el(1, { name: 'Opening hours', role: 'link', tag: 'a' }), el(2, { name: 'Search the site', tag: 'input', role: 'searchbox', inputType: 'search', form: GET_FORM } as never)] });
  const d = createComputerUseDriver(r.ops);
  let x = await d.run({ kind: 'click', target: { ref: 'ref_1' } });
  assert.equal(x.ok, true); assert.equal(r.acts.length, 1);
  assert.deepEqual([r.acts[0]!.kind, r.acts[0]!.ref, r.acts[0]!.expectedOrigin, r.acts[0]!.observationId], ['press', 'e1', SITE, 'obs-1']);
  x = await d.run({ kind: 'click', target: { ref: 'ref_2' } });
  assert.equal(x.ok, true); assert.match((x as any).text, /Focused ref_2/); assert.equal(r.acts.length, 1, 'focusing a textbox acts on nothing');
  x = await d.run({ kind: 'type', text: 'ticket prices' });
  assert.equal(x.ok, true); assert.equal(r.acts.length, 2); assert.deepEqual([r.acts[1]!.kind, r.acts[1]!.ref, r.acts[1]!.value], ['type', 'e2', 'ticket prices']);
  // a stale ref is an error, the run goes on, nothing acted
  x = await d.run({ kind: 'click', target: { ref: 'ref_99' } }); assert.equal(x.ok, false); assert.match((x as any).error, /stale or not found/); assert.equal(r.acts.length, 2);
  x = await d.run({ kind: 'type', text: 'x' }); assert.equal(x.ok, true, 'focus is kept');
});

await provesAsync({ ...C, id: 'v68810.s4.b.a_point_click_hit_tests_and_a_point_on_nothing_issues_no_act', sourceRef: 'browser/computerUseDriver.ts elementOf; hitTest' }, async () => {
  const r = rig({ elements: [el(1, { name: 'Opening hours', role: 'link', tag: 'a', bounds: { x: 500, y: 380, w: 200, h: 60 } })] });
  const d = createComputerUseDriver(r.ops);
  let x = await d.run({ kind: 'click', target: { x: 500, y: 500, space: 'normalized' } });   // → 590,410
  assert.equal(x.ok, true); assert.equal(r.acts.length, 1); assert.equal(r.acts[0]!.ref, 'e1');
  x = await d.run({ kind: 'click', target: { x: 50, y: 50, space: 'normalized' } });
  assert.equal(x.ok, false); assert.match((x as any).error, /no control at that point/); assert.equal(r.acts.length, 1, 'no act on empty space');
  x = await d.run({ kind: 'click', target: { x: 5000, y: 5, space: 'normalized' } }); assert.equal(x.ok, false); assert.match((x as any).error, /outside the page/);
});

await provesAsync({ ...C, id: 'v68810.s4.b.a_commit_button_stops_the_run_shows_her_window_and_every_later_action_is_refused', sourceRef: 'browser/computerUseDriver.ts run click, stop' }, async () => {
  const r = rig({ elements: [el(1, { name: 'Book now' }), el(2, { name: 'Opening hours', role: 'link', tag: 'a' })] });
  const d = createComputerUseDriver(r.ops);
  const x = await d.run({ kind: 'click', target: { ref: 'ref_1' } }) as any;
  assert.equal(x.ok, false); assert.equal(x.pause.state, 'commit'); assert.equal(x.pause.control, 'Book now'); assert.match(x.error, /^Stopped for Ty/);
  assert.equal(r.acts.length, 0, 'never pressed'); await tick(); assert.ok(r.calls.includes('show'), 'her window comes forward'); assert.equal(d.paused!.state, 'commit');
  for (const a of [{ kind: 'click', target: { ref: 'ref_2' } }, { kind: 'read_page' }, { kind: 'navigate', url: 'https://x.test/' }]) {
    const y = await d.run(a as never) as any; assert.equal(y.ok, false); assert.equal(y.error, 'Not executed: the run stopped for Ty.');
  }
  assert.equal(r.acts.length, 0);
  // sign-in and payment stops
  const s = rig({ elements: [el(1, { name: 'Password', tag: 'input', role: 'textbox', inputType: 'password' })] }), ds = createComputerUseDriver(s.ops);
  assert.equal(((await ds.run({ kind: 'click', target: { ref: 'ref_1' } })) as any).pause.state, 'sign-in'); assert.equal(s.acts.length, 0);
  const p = rig({ elements: [el(1, { name: 'Pay now' })] }), dp = createComputerUseDriver(p.ops);
  assert.equal(((await dp.run({ kind: 'click', target: { ref: 'ref_1' } })) as any).pause.state, 'payment'); assert.equal(p.acts.length, 0);
});

await provesAsync({ ...C, id: 'v68810.s4.b.run_refuses_http_javascript_and_raw_keys_and_enter_presses_the_fields_own_submit', sourceRef: 'browser/computerUseDriver.ts run navigate, key' }, async () => {
  const sub = el(2, { name: 'Search', submit: true, form: GET_FORM } as never), box = el(1, { name: 'Search the site', tag: 'input', role: 'searchbox', inputType: 'search', form: GET_FORM } as never);
  const r = rig({ elements: [box, sub] }), d = createComputerUseDriver(r.ops);
  for (const u of ['http://example-harbor.test/', 'javascript:alert(1)', 'file:///etc/passwd', 'https://user:pw@example-harbor.test/']) { const x = await d.run({ kind: 'navigate', url: u }) as any; assert.equal(x.ok, false, u); assert.match(x.error, /Only https/); }
  assert.ok(!r.calls.some(c => c.startsWith('navigate')), 'nothing opened');
  assert.equal(httpsUrl('example-harbor.test/hours'), 'https://example-harbor.test/hours', 'a bare host is read as https'); assert.equal(httpsUrl('http://a.test'), null);
  let x = await d.run({ kind: 'navigate', url: 'https://example-harbor.test/hours' }) as any; assert.equal(x.ok, true); assert.ok(r.calls.includes('navigate https://example-harbor.test/hours'));
  x = await d.run({ kind: 'key', text: 'Tab' }) as any; assert.equal(x.ok, false); assert.match(x.error, /no raw keys/);
  x = await d.run({ kind: 'key', text: 'Enter' }) as any; assert.equal(x.ok, false, 'nothing focused yet: no submit'); assert.equal(r.acts.length, 0);
  await d.run({ kind: 'click', target: { ref: 'ref_1' } }); x = await d.run({ kind: 'key', text: 'Enter' }) as any;
  assert.equal(x.ok, true); assert.deepEqual([r.acts.length, r.acts[0]!.kind, r.acts[0]!.ref], [1, 'press', 'e2'], 'the focused field\'s own submit control');
  // Enter on a POST form is classified: a commit stop
  const post = rig({ elements: [el(1, { name: 'Your note', tag: 'input', role: 'textbox', inputType: 'text', form: POST_FORM } as never), el(2, { name: 'Go', submit: true, form: POST_FORM } as never)] }), dp = createComputerUseDriver(post.ops);
  await dp.run({ kind: 'click', target: { ref: 'ref_1' } }); const y = await dp.run({ kind: 'key', text: 'Enter' }) as any;
  assert.equal(y.ok, false); assert.equal(y.pause.state, 'commit'); assert.equal(post.acts.length, 0);
});

await provesAsync({ ...C, id: 'v68810.s4.b.the_thirteenth_action_is_refused_and_an_in_page_commit_refusal_pauses_at_commit', sourceRef: 'browser/computerUseDriver.ts MAX_COMPUTER_USE_STEPS, run catch' }, async () => {
  assert.equal(MAX_COMPUTER_USE_STEPS, 12);
  const r = rig({ elements: [el(1, { name: 'Opening hours', role: 'link', tag: 'a' })] }), d = createComputerUseDriver(r.ops);
  for (let i = 0; i < 12; i++) assert.equal((await d.run({ kind: 'wait', seconds: 1 })).ok, true, `action ${i + 1}`);
  const x = await d.run({ kind: 'wait', seconds: 1 }) as any; assert.equal(x.ok, false); assert.match(x.error, /used its 12 steps/); assert.equal(r.calls.filter(c => c === 'wait').length, 12);
  // an act that the page itself refuses (commit-rules run again inside the page)
  const t = rig({ elements: [el(1, { name: 'Next', role: 'link', tag: 'a' })], actThrows: { code: 'commit-tier' } }), dt = createComputerUseDriver(t.ops);
  const y = await dt.run({ kind: 'click', target: { ref: 'ref_1' } }) as any; assert.equal(y.ok, false); assert.equal(y.pause.state, 'commit'); assert.deepEqual(y.pause.rules, ['in-page:commit-tier']);
  assert.equal(((await dt.run({ kind: 'read_page' })) as any).error, 'Not executed: the run stopped for Ty.');
  const u = rig({ elements: [el(1, { name: 'Next', role: 'link', tag: 'a' })], actThrows: { code: 'payment-is-his' } }), du = createComputerUseDriver(u.ops);
  assert.equal(((await du.run({ kind: 'click', target: { ref: 'ref_1' } })) as any).pause.state, 'payment');
  const w = rig({ elements: [el(1, { name: 'Next', role: 'link', tag: 'a' })], actThrows: { code: 'stale-observation' } }), dw = createComputerUseDriver(w.ops);
  const z = await dw.run({ kind: 'click', target: { ref: 'ref_1' } }) as any; assert.equal(z.ok, false); assert.equal(z.pause, undefined, 'a stale page is an error, not a stop'); assert.match(z.error, /read it again/);
});

/* ───────────── computerUse.runWebErrand ───────────── */
const claudeDeps = (r: ReturnType<typeof rig>, seen: { opts?: any; out?: any[]; key?: string; prompt?: any } = {}) => ({
  allowed: () => true, ops: () => r.ops, activeTab: async () => null,
  claude: (async (key: string, msgs: any, opts: any, onChunk: (s: string) => void, _s: unknown, onDone: (u: any) => void) => {
    seen.opts = opts; seen.key = key; seen.prompt = msgs;
    if (seen.out === undefined) seen.out = [];
    await (seen as any).script?.(opts, seen);
    onChunk('The harbor opens at nine.'); onDone({ inputTokens: 10, outputTokens: 5, cost: 0.02 });
  }) as never,
});
await provesAsync({ ...C, id: 'v68810.s4.b.web_errand_is_refused_off_and_without_a_site_and_opens_nothing', sourceRef: 'browser/computerUse.ts runWebErrand' }, async () => {
  clean(); setPaidKeysForTests(() => 'made-up-key'); setPaidChoice(draftFor('anthropic'));
  const r = rig();
  let x = await runWebErrand({ goal: 'hours', url: SITE }, {}, { ...claudeDeps(r), allowed: () => false });
  assert.deepEqual([x.ok, x.state, x.said, x.steps], [false, 'refused', BROWSER_USE_OFF_LINE, 0]); assert.deepEqual(r.calls, [], 'no ops call');
  assert.equal(browserUseAllowed(), false, 'the real switch is off by default'); x = await runWebErrand({ goal: 'hours', url: SITE }, {}, { ...claudeDeps(r), allowed: undefined }); assert.equal(x.said, BROWSER_USE_OFF_LINE);
  setBrowserUse(true); assert.equal(browserUseAllowed(), true); saveCloudPrefs({ zeroEgress: true }); assert.equal(browserUseAllowed(), false, 'Zero-egress turns it off'); saveCloudPrefs({ zeroEgress: false });
  x = await runWebErrand({ goal: 'hours' }, {}, claudeDeps(r)); assert.deepEqual([x.ok, x.state, x.said], [false, 'refused', NO_SITE_LINE]); assert.deepEqual(r.calls, [], 'no url and no tab: nothing opened');
  x = await runWebErrand({ goal: 'hours', url: 'http://plain.test' }, {}, claudeDeps(r)); assert.equal(x.said, NO_SITE_LINE, 'http is no site');
  x = await runWebErrand({ goal: 'hours' }, {}, { ...claudeDeps(r), activeTab: async () => `${SITE}/hours` }); assert.equal(x.state, 'done', 'the tab in front is the start'); assert.ok(r.calls.includes(`open ${SITE}/hours`));
  resetPaidBrainForTests(); setPaidKeysForTests(() => 'made-up-key');
  x = await runWebErrand({ goal: 'hours', url: SITE }, {}, claudeDeps(rig())); assert.equal(x.state, 'refused'); assert.match(x.said, /^Browser computer use runs on the paid brain/);
  clean();
});

await provesAsync({ ...C, id: 'v68810.s4.b.the_claude_path_sends_the_toolset_switches_and_halts_after_a_failure_and_sends_two_pictures', sourceRef: 'browser/computerUse.ts runWebErrand (anthropic), claudeAction' }, async () => {
  clean(); setPaidKeysForTests(() => 'made-up-key'); setPaidChoice(draftFor('anthropic')); setBrowserUse(true);
  const r = rig({ elements: [el(1, { name: 'Opening hours', role: 'link', tag: 'a' })] }), seen: any = {};
  seen.script = async (opts: any) => {
    seen.out = await opts.onToolset([{ id: 't1', name: 'left_click', toolset: 'browser', input: { target: { type: 'ref', ref: 'ref_99' } } }, { id: 't2', name: 'type', toolset: 'browser', input: { text: 'x' } }, { id: 't3', name: 'key', toolset: 'browser', input: { text: 'Enter' } }]);
    seen.shots = await opts.onToolset([1, 2, 3].map(i => ({ id: `s${i}`, name: 'screenshot', toolset: 'browser', input: {} })));
  };
  const x = await runWebErrand({ goal: 'opening hours', url: SITE }, {}, claudeDeps(r, seen));
  assert.deepEqual([x.ok, x.state, x.provider], [true, 'done', 'anthropic']); assert.match(x.said, /opens at nine/);
  assert.equal(seen.key, 'made-up-key'); assert.equal(seen.opts.browserUse, true);
  for (const m of ['javascript_exec', 'file_upload', 'read_console', 'read_network']) assert.deepEqual(seen.opts.browserConfigs[m], { enabled: false }, m);
  assert.equal(seen.opts.browserConfigs, BROWSER_TOOLSET_CONFIGS); assert.equal(seen.opts.maxToolRounds, MAX_COMPUTER_USE_STEPS);
  assert.equal(seen.out.length, 3); assert.equal(seen.out[0].isError, true); assert.match(seen.out[0].content, /stale or not found/);
  assert.deepEqual([seen.out[1].content, seen.out[2].content], [HALT_TEXT, HALT_TEXT]); assert.ok(seen.out.every((o: any) => o.isError === true));
  // pictures: the first two screenshots come back as image blocks, the third as text
  assert.equal(seen.shots.length, 3);
  for (const i of [0, 1]) { assert.ok(Array.isArray(seen.shots[i].content), `shot ${i + 1} is blocks`); assert.deepEqual(seen.shots[i].content.map((b: any) => b.type), ['text', 'image']); assert.equal(seen.shots[i].content[1].source.data, 'AAAA'); }
  assert.equal(typeof seen.shots[2].content, 'string'); assert.match(seen.shots[2].content, /Not sent as a picture/);
  assert.ok(paidSpend().usd > 0, 'noted on the paid spend ledger');
  // claudeAction maps the toolset's members
  assert.deepEqual(claudeAction('left_click', { target: { type: 'coordinate', x: 3, y: 4 } }), { kind: 'click', target: { x: 3, y: 4, space: 'screenshot' } });
  assert.deepEqual(claudeAction('navigate', { url: 'https://a.test' }), { kind: 'navigate', url: 'https://a.test' }); assert.equal(claudeAction('javascript_exec', {}).kind, 'javascript_exec');
  assert.match(((await createComputerUseDriver(rig().ops).run(claudeAction('javascript_exec', {}))) as any).error, /not available in LocAI Browser/);
  clean();
});

await provesAsync({ ...C, id: 'v68810.s4.b.a_run_that_reaches_a_commit_button_returns_paused_with_the_pause', sourceRef: 'browser/computerUse.ts runWebErrand pause' }, async () => {
  clean(); setPaidKeysForTests(() => 'made-up-key'); setPaidChoice(draftFor('anthropic')); setBrowserUse(true);
  const r = rig({ elements: [el(1, { name: 'Book now' })] }), seen: any = {};
  seen.script = async (opts: any) => { seen.out = await opts.onToolset([{ id: 't1', name: 'left_click', toolset: 'browser', input: { target: { type: 'ref', ref: 'ref_1' } } }]); };
  const x = await runWebErrand({ goal: 'book a tour', url: SITE }, {}, claudeDeps(r, seen));
  assert.deepEqual([x.ok, x.state, x.pause?.state, x.pause?.control], [true, 'paused', 'commit', 'Book now']); assert.match(x.said, /needs your yes, so it's yours to press/); assert.equal(r.acts.length, 0);
  assert.equal(seen.out[0].isError, true);
  clean();
});

await provesAsync({ ...C, id: 'v68810.s4.b.the_gemini_path_hit_tests_the_grid_and_a_provider_confirmation_is_a_stop', sourceRef: 'browser/computerUse.ts runWebErrand (gemini), geminiAction' }, async () => {
  clean(); setPaidKeysForTests(() => 'made-up-key'); setPaidChoice({ ...draftFor('gemini'), model: 'gemini-4-argon', level: 'low' }); setBrowserUse(true);   // v6.8.8.13 s3: Argon has computer use; the default, Hydrogen, has none and is refused
  const r = rig({ elements: [el(1, { name: 'Opening hours', role: 'link', tag: 'a', bounds: { x: 500, y: 380, w: 200, h: 60 } })] }); const got: any = {};
  const gemini = (async (o: any) => { got.o = o; got.a = await o.onComputerUse('click_at', { x: 500, y: 500 }); got.b = await o.onComputerUse('click_at', { x: 10, y: 10 }); return { text: 'It opens at nine.', costUsd: 0.01 }; }) as never;
  let x = await runWebErrand({ goal: 'hours', url: SITE }, {}, { allowed: () => true, ops: () => r.ops, activeTab: async () => null, gemini });
  assert.deepEqual([x.state, x.provider], ['done', 'gemini']); assert.equal(got.o.computerUse, true); assert.equal(got.o.key, 'made-up-key');
  assert.equal(r.acts.length, 1); assert.equal(r.acts[0]!.ref, 'e1'); assert.match(got.a.text, /Pressed ref_1/); assert.match(got.b.text, /no control at that point/);
  assert.deepEqual(geminiAction('click_at', { x: 1, y: 2 }), { kind: 'click', target: { x: 1, y: 2, space: 'normalized' } }); assert.equal(geminiAction('go_back', {}).kind, 'navigate');
  const r2 = rig({ elements: [el(1, { name: 'Opening hours', role: 'link', tag: 'a', bounds: { x: 500, y: 380, w: 200, h: 60 } })] }), g2: any = {};
  const confirm = (async (o: any) => { g2.a = await o.onComputerUse('click_at', { x: 500, y: 500, safety_decision: { decision: 'require_confirmation' } }); g2.b = await o.onComputerUse('click_at', { x: 500, y: 500 }); return { text: '', costUsd: 0 }; }) as never;
  x = await runWebErrand({ goal: 'hours', url: SITE }, {}, { allowed: () => true, ops: () => r2.ops, activeTab: async () => null, gemini: confirm });
  assert.deepEqual([x.state, x.pause?.state], ['paused', 'provider-confirm']); assert.equal(r2.acts.length, 0, 'nothing pressed on a confirmation request'); assert.match(g2.a.text, /^Stopped for Ty/); assert.equal(g2.b.text, 'Not executed: the run stopped for Ty.');
  clean();
});

/* ───────────── anthropic.ts: toolset_name echo and the toolset entry ───────────── */
await provesAsync({ ...C, id: 'v68810.s4.b.sendClaudeMessage_echoes_toolset_name_on_the_call_and_every_result_and_sends_the_toolset_entry_with_no_beta_header', sourceRef: 'anthropic.ts sendClaudeMessage onToolset, browserConfigs' }, async () => {
  const original = globalThis.fetch, bodies: any[] = [], headers: any[] = [];
  const sse = (events: unknown[]) => new Response(events.map(e => `data: ${JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });
  const toolUse = (index: number, id: string, name: string, input: unknown) => [{ type: 'content_block_start', index, content_block: { type: 'tool_use', id, name, input: {}, toolset_name: 'browser' } },
    { type: 'content_block_delta', index, delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) } }, { type: 'content_block_stop', index }];
  try {
    globalThis.fetch = (async (_u: unknown, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body))); headers.push(init?.headers);
      return bodies.length === 1
        ? sse([{ type: 'message_start', message: { usage: { input_tokens: 100 } } }, ...toolUse(0, 'tu_1', 'read_page', { filter: 'all' }), ...toolUse(1, 'tu_2', 'screenshot', {}),
          { type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 20 } }, { type: 'message_stop' }])
        : sse([{ type: 'message_start', message: { usage: { input_tokens: 150 } } }, { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
          { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Done.' } }, { type: 'content_block_stop', index: 0 },
          { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 5 } }, { type: 'message_stop' }]);
    }) as typeof fetch;
    let text = '', handed: any[] = [];
    await sendClaudeMessage('made-up-key', [{ role: 'user', content: 'Check the hours.' }], { model: 'claude-fable-5-2', systemPrompt: 'Be brief.', maxTokens: 4000, temperature: 1, effort: 'high', trace: { surface: 'v68810-s4-gate-b' },
      browserUse: true, browserConfigs: { javascript_exec: { enabled: false } }, maxToolRounds: 4,
      onToolset: async calls => { handed = calls; return [{ content: 'Page: Harbor' }, { content: [{ type: 'text', text: 'shot' }, { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAAA' } }] }]; } } as never,
      d => { text += d; }, () => undefined, () => undefined);
    assert.equal(text, 'Done.'); assert.equal(bodies.length, 2);
    assert.deepEqual(handed.map(c => [c.id, c.name, c.toolset, c.input]), [['tu_1', 'read_page', 'browser', { filter: 'all' }], ['tu_2', 'screenshot', 'browser', {}]], 'in order');
    const entry = bodies[0].tools.find((t: any) => t.type === 'browser_toolset_20260801'); assert.ok(entry, 'the toolset entry');
    assert.deepEqual(entry.configs, { javascript_exec: { enabled: false } }); assert.ok(!('name' in entry), 'no name on the entry');
    for (const h of headers) assert.ok(!Object.keys(h ?? {}).some(k => k.toLowerCase() === 'anthropic-beta'), 'no anthropic-beta header for the toolset');
    const m = bodies[1].messages, asst = m.find((x: any) => x.role === 'assistant').content.filter((b: any) => b.type === 'tool_use');
    assert.deepEqual(asst.map((b: any) => [b.id, b.toolset_name]), [['tu_1', 'browser'], ['tu_2', 'browser']], 'the call is echoed with toolset_name');
    const results = m.at(-1).content.filter((b: any) => b.type === 'tool_result');
    assert.deepEqual(results.map((b: any) => [b.tool_use_id, b.toolset_name]), [['tu_1', 'browser'], ['tu_2', 'browser']], 'every result carries toolset_name');
    assert.equal(results[0].content, 'Page: Harbor'); assert.deepEqual(results[1].content.map((b: any) => b.type), ['text', 'image']);
  } finally { globalThis.fetch = original; }
});

/* ───────────── realtime web_errand ───────────── */
const rsrc = (o: Partial<RealtimeToolSources> = {}): RealtimeToolSources => ({ tools: true, look: false, vision: true, maySee: () => false, desktopKinds: [], ...o });
await provesAsync({ ...C, id: 'v68810.s4.b.web_errand_is_declared_with_tools_and_the_browser_switch_runs_through_a_stand_in_and_is_consented_only_with_the_switch', sourceRef: 'brains/realtimeTools.ts; realtimePrefs.ts realtimeConsentTools; scripts/tai-native/realtime-tools.mjs' }, async () => {
  const names = (s: RealtimeToolSources) => realtimeToolList(s).map(t => t.name);
  assert.ok(names(rsrc({ browser: true })).includes('web_errand')); assert.ok(!names(rsrc()).includes('web_errand')); assert.ok(!names(rsrc({ browser: false })).includes('web_errand'));
  assert.deepEqual(realtimeToolList(rsrc({ tools: false, browser: true })), [], 'no tools, no web_errand');
  assert.deepEqual((WEB_ERRAND_DECLARATION.parameters as any).required, ['goal']);
  assert.ok((REALTIME_TOOL_NAMES as readonly string[]).includes('web_errand')); assert.deepEqual([...REALTIME_TOOLS_LATER], []);
  // a call
  const seen: any[] = [];
  const run = (args: unknown) => runRealtimeTool({ id: 'c1', name: 'web_errand', args }, { offered: ['web_errand'], text: 'check the harbor hours', sessionId: 's-1',
    webErrand: async (req, ctx) => { seen.push([req, ctx.sessionId]); return { ok: true, said: 'It opens at nine.', state: 'paused', pause: { state: 'commit', control: 'Book now', url: SITE, rules: [] }, steps: 3, provider: 'anthropic', model: 'm' }; } });
  const r = await run({ goal: 'hours', url: SITE });
  assert.equal(r.ok, true); assert.match(r.output, /^It opens at nine\./); assert.equal(r.outcome, 'paused-commit');
  assert.deepEqual(seen[0], [{ goal: 'hours', url: SITE }, 's-1']); assert.deepEqual((r.route as any).webErrand, { state: 'paused', steps: 3, stoppedAt: 'commit', provider: 'anthropic', model: 'm' });
  assert.equal((r.route as any).realtimeTools[0].name, 'web_errand');
  const n = await runRealtimeTool({ id: 'c2', name: 'web_errand', args: { goal: 'x' } }, { offered: ['look_up'], text: 't', webErrand: async () => { throw new Error('must not run'); } });
  assert.equal(n.ok, false, 'not offered: never runs');
  // consent
  clean(); saveRealtimePrefs({ voices: true, tools: true });
  assert.ok(!realtimeConsentTools({ vision: false }).includes('web_errand'), 'switch off');
  setBrowserUse(true); assert.ok(realtimeConsentTools({ vision: false }).includes('web_errand'), 'switch on');
  saveCloudPrefs({ zeroEgress: true }); assert.ok(!realtimeConsentTools({ vision: false }).includes('web_errand'), 'Zero-egress');
  saveCloudPrefs({ zeroEgress: false }); saveRealtimePrefs({ tools: false }); assert.deepEqual(realtimeConsentTools({ vision: false }), []);
  clean();
});

/* ───────────── errand.ts ───────────── */
await provesAsync({ ...C, id: 'v68810.s4.b.siteInWords_reads_an_address_and_startErrand_sends_a_no_trip_errand_to_the_web_errand_only_with_the_switch', sourceRef: 'errands/errand.ts siteInWords, startErrand' }, async () => {
  assert.equal(siteInWords('check https://example-harbor.test/hours, please.'), 'https://example-harbor.test/hours');
  assert.equal(siteInWords('what are the hours at harborcafe.com/menu.'), 'https://harborcafe.com/menu');
  assert.equal(siteInWords('go to www.example.org'), 'https://www.example.org'); assert.equal(siteInWords('the harbor cafe hours'), null); assert.equal(siteInWords('Mr. Smith said so'), null); assert.equal(siteInWords(''), null);
  const routes: any[] = [], reqs: any[] = [];
  const ctx = { sessionId: 's-1', onRoute: (r: unknown) => routes.push(r) } as unknown as TaiResponderContext;
  const decide = async () => ({ needs_trip: false, goal: 'find the harbor hours', place: '' });
  const webErrand = async (req: any) => { reqs.push(req); return { ok: true, said: 'Nine to five.', state: 'done' as const, steps: 2, provider: 'gemini' as const, model: 'g' }; };
  const said = await startErrand('Look up the hours on harborcafe.com please', ctx, { decide: decide as never, browserOn: () => true, webErrand });
  assert.equal(said, 'Nine to five.'); assert.deepEqual(reqs[0], { goal: 'find the harbor hours', url: 'https://harborcafe.com' });
  assert.deepEqual(routes[0].webErrand, { state: 'done', steps: 2, provider: 'gemini', model: 'g' }); assert.equal(routes[0].answeredBy, 'none');
  assert.equal(await startErrand('Look up the hours', ctx, { decide: decide as never, browserOn: () => false, webErrand }), null, 'switch off: as before'); assert.equal(reqs.length, 1);
});

/* ───────────── controls row and the offered start_errand ───────────── */
// v6.9.1 s1 (rule 19): start_errand is offered as the one list's `errand` tool.
await provesAsync({ ...C, id: 'v68810.s4.b.the_controls_row_sits_under_zero_egress_and_spending_and_start_errand_changes_wording_only_for_the_paid_brain_with_the_switch_on', sourceRef: 'capabilities/controls.ts browser:computer-use; brains/deepSeat.ts defaultTools; turn/tools.ts ERRAND_WEB_TOOL' }, async () => {
  clean(); setPaidKeysForTests(() => 'made-up-key'); setPaidChoice(draftFor('anthropic'));
  for (const m of ['zero-egress', 'spending'] as const) assert.deepEqual(masterOf(m).switches.filter(s => s.id === 'browser:computer-use').map(s => [s.label, s.on()]), [['Browser computer use', false]], m);
  for (const m of CONTROL_MASTERS.filter(m => !['zero-egress', 'spending'].includes(m.id))) assert.ok(!m.switches.some(s => s.id === 'browser:computer-use'), `${m.id} holds no browser row`);
  const row = masterOf('spending').switches.find(s => s.id === 'browser:computer-use')!; await row.set(true); assert.equal(browserUseAllowed(), true); await row.set(false); assert.equal(browserUseAllowed(), false);
  const errandOf = async (setting: 'pcc' | 'paid') => {
    const got: string[] = [];
    const brain = (label: string) => ({ source: 'qwen-local', label, streaming: true, model: { requested: label, resolved: label }, prepare: async () => {}, availability: async () => ({ available: true }), close: async () => {},
      respond: async (_t: string, x: TaiResponderContext) => { got.push(((x.turnTools?.tools ?? []) as any[]).find(t => t.function.name === 'errand')?.function.description); return 'ok'; } }) as unknown as TaiResponder;
    const other = brain('o');
    const seat = createDeepSeat({ pcc: brain('pcc'), paid: brain('paid'), qwen: other, apple: other, setting: () => setting, paidState: () => ({ chosen: setting === 'paid', ready: true, name: 'Paid' }), fallback: () => 'ask', limit: async () => null, cloudAllowed: () => true, offer: () => {}, tools: () => true, runTool: (async () => 'x') as never } as never);
    await seat.respond('What is 2 plus 2?', { onText: () => {}, onRoute: () => {}, signal: new AbortController().signal } as unknown as TaiResponderContext);
    return got[0];
  };
  const plain = errandTool().function.description, web = ERRAND_WEB_TOOL.function.description;
  assert.notEqual(plain, web); assert.match(web, /LocAI Browser/);
  assert.equal(await errandOf('paid'), plain, 'switch off: the usual wording'); setBrowserUse(true);
  assert.equal(await errandOf('paid'), web, 'paid brain, switch on'); assert.equal(await errandOf('pcc'), plain, 'the private cloud keeps the usual wording');
  saveCloudPrefs({ zeroEgress: true }); assert.equal(await errandOf('paid'), plain, 'Zero-egress'); clean();
});

finishEvidenceSuite('v6.8.8.10 s4 Gate B: computer use inside LocAI Browser (driver, web errand, wire echo, realtime web_errand, errand route, controls)');
