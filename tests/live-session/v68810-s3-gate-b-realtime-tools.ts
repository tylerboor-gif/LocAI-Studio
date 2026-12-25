// v6.8.8.10 session 3, Gate B: her tools for a realtime voice, the pure and wire parts. Real here: brains/realtimeTools.ts (realtimeToolList,
// realtimeSchema, runRealtimeTool, relayText) over stand-in sources and stand-in deps (no model, no launcher), scripts/gemini-live-wire.mjs
// geminiLiveSetup, xaiRealtimeProtocol sessionUpdate/xaiTools/XAI_SERVER_EVENTS, geminiLiveConsent, sessionController.start (a stand-in
// xai-realtime adapter), realtimePrefs.realtimeConsentTools, modelConfig.liveCardFor. Made-up queries and facts. No network. $0.
// Proves: 1 the declared list by his switches and sources; 2 a call runs only a name offered, through the dispatcher's path, and is recorded;
// 3 the Gemini setup's tools, NON_BLOCKING and system line; 5 the xAI session update and event table; 6 consent and controller; 7 the cards.
import '../support/setup';
import { strict as assert } from 'node:assert';
import {
  realtimeToolList, realtimeSchema, runRealtimeTool, relayText, NOT_OFFERED_LINE, type RealtimeToolSources,
} from '../../src/utils/tai/brains/realtimeTools';
import { REALTIME_TOOL_NAMES, realtimeToolsProblem } from '../../scripts/tai-native/realtime-tools.mjs';
import { geminiLiveSetup } from '../../scripts/gemini-live-wire.mjs';
import { sessionUpdate, xaiTools, XAI_SERVER_EVENTS } from '../../src/utils/tai/xaiRealtimeProtocol';
import { geminiLiveConsentProblem } from '../../src/utils/tai/geminiLiveConsent';
import { TaiSessionController, type TaiPaidConsent } from '../../src/utils/tai/sessionController';
import { createFixtureAdapter } from '../../src/utils/tai/fixtureAdapter';
import { realtimeConsentTools, saveRealtimePrefs } from '../../src/utils/tai/realtimePrefs';
import { setBrowserUse } from '../../src/utils/tai/browser/browserUsePrefs';   // s4 (B4), rule 19
import { setCapabilitySwitch } from '../../src/utils/tai/shortcutPrefs';
import { setPaidMaySee } from '../../src/utils/tai/brains/paidSight';
import { saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { liveCardFor, MODEL_CARDS, DEFAULT_VALUES } from '../../src/utils/tai/modelConfig';
import type { DeepToolDeps } from '../../src/utils/tai/turn/deepTools';
import type { TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const L1 = 'gemini-live-1', L38 = 'gemini-3.8-live';
const names = (l: Array<{ name: string }>) => l.map(t => t.name);
const src = (o: Partial<RealtimeToolSources> = {}): RealtimeToolSources => ({ tools: true, look: false, vision: true, maySee: () => false, desktopKinds: [], ...o })   // s4 (0.5), rule 19: {tools, look, vision, maySee, desktopKinds}; no camera, lookOn or provider;
const only = (...s: string[]) => (x: string) => s.includes(x);

/* ───────────── 1. what is declared ───────────── */
proves({ ...C, id: 'v68810.s3.b.the_list_is_empty_with_both_switches_off', sourceRef: 'brains/realtimeTools.ts realtimeToolList' }, () => {
  assert.deepEqual(realtimeToolList(src({ tools: false, look: false, maySee: () => true, desktopKinds: ['clipboard'] })), []);
  assert.deepEqual(realtimeToolList(src({ tools: false, look: false, vision: false })), []);
});

proves({ ...C, id: 'v68810.s3.b.look_up_and_on_this_mac_are_always_offered_with_tools_on_and_the_private_ones_follow_what_the_paid_brain_may_see', sourceRef: 'brains/realtimeTools.ts realtimeToolList; paidSight maySee' }, () => {
  assert.deepEqual(names(realtimeToolList(src())), ['look_up', 'on_this_mac']);
  assert.deepEqual(names(realtimeToolList(src({ maySee: only('calendar') }))), ['look_up', 'read_calendar', 'on_this_mac']);
  assert.deepEqual(names(realtimeToolList(src({ maySee: only('memory') }))), ['look_up', 'remember', 'recall_past', 'on_this_mac']);
  assert.deepEqual(names(realtimeToolList(src({ maySee: only('calendar', 'memory') }))), ['look_up', 'read_calendar', 'remember', 'recall_past', 'on_this_mac']);
  // desktop_context needs the source AND a kind on
  assert.deepEqual(names(realtimeToolList(src({ maySee: only('desktop'), desktopKinds: [] }))), ['look_up', 'on_this_mac'], 'source allowed, no kind on');
  assert.deepEqual(names(realtimeToolList(src({ maySee: only(), desktopKinds: ['clipboard'] }))), ['look_up', 'on_this_mac'], 'a kind on, source not allowed');
  const d = realtimeToolList(src({ maySee: only('desktop'), desktopKinds: ['clipboard', 'finder'] }));
  assert.deepEqual(names(d), ['look_up', 'desktop_context', 'on_this_mac']);
  assert.deepEqual((d[1]!.parameters.properties as any).kind.enum, ['finder', 'clipboard'], 'only the kinds on');
  // on_this_mac without read_window unless his screen may be seen
  const noDesk = realtimeToolList(src()).find(t => t.name === 'on_this_mac')!, desk = realtimeToolList(src({ maySee: only('desk') })).find(t => t.name === 'on_this_mac')!;
  assert.doesNotMatch(noDesk.description, /read_window/); assert.match(desk.description, /read_window/);
});

proves({ ...C, id: 'v68810.s3.b.look_camera_needs_tools_the_one_picture_policy_and_a_model_that_takes_pictures', sourceRef: 'brains/realtimeTools.ts realtimeToolList (look_camera)' }, () => {
  // s4 (0.5), rule 19: look_camera is declared iff tools && look (the one picture policy) && vision (the session's model takes pictures)
  assert.deepEqual(names(realtimeToolList(src({ look: true }))), ['look_up', 'on_this_mac', 'look_camera']);
  assert.ok(!names(realtimeToolList(src({ look: false }))).includes('look_camera'), 'picture policy off');
  assert.ok(!names(realtimeToolList(src({ look: true, vision: false }))).includes('look_camera'), 'a model that takes no pictures (Grok, 3.8 Live)');
  assert.deepEqual(realtimeToolList(src({ tools: false, look: true })), [], 'no tools, no look_camera alone');
});

proves({ ...C, id: 'v68810.s3.b.every_declaration_passes_the_wire_check_and_keeps_only_the_schema_fields_a_provider_takes', sourceRef: 'realtime-tools.mjs realtimeToolsProblem; brains/realtimeTools.ts realtimeSchema' }, () => {
  // s4 (B4), rule 19: web_errand joins the one list, declared when his Browser computer use switch is on as well (browser: true)
  // v6.8.8.13 s5 (Gate A), rule 19: locai_code joins it, declared while he lets her read LocAI's source and a cloud brain may see it (code: true)
  const all = realtimeToolList(src({ look: true, browser: true, code: true, maySee: () => true, desktopKinds: ['finder', 'browser_tab', 'clipboard'] }));
  assert.deepEqual(names(all), ['look_up', 'read_calendar', 'remember', 'recall_past', 'desktop_context', 'on_this_mac', 'look_camera', 'web_errand', 'locai_code']);   // recall_past: rule 19, v6.8.8.11 s4
  assert.deepEqual(names(all).slice().sort(), [...REALTIME_TOOL_NAMES].sort(), 'exactly the one list');
  assert.equal(realtimeToolsProblem(all), null);
  const allowed = new Set(['type', 'description', 'properties', 'items', 'required', 'enum']);
  const walk = (s: any, where: string) => {
    for (const k of Object.keys(s)) assert.ok(allowed.has(k), `${where}: ${k} is not a field a realtime provider takes`);
    for (const [k, v] of Object.entries(s.properties ?? {})) walk(v, `${where}.${k}`);
    if (s.items) walk(s.items, `${where}[]`);
  };
  for (const t of all) { assert.deepEqual(Object.keys(t).sort(), ['description', 'name', 'parameters']); assert.equal(t.parameters.type, 'object'); walk(t.parameters, t.name); }
  // realtimeSchema drops what a provider refuses and keeps what it takes
  assert.deepEqual(realtimeSchema({ type: 'object', additionalProperties: false, $schema: 'x', description: 'd', required: ['a', 3], properties: { a: { type: 'string', enum: ['x', 1], default: 'x', minLength: 2 }, b: { type: 'array', items: { type: 'string', pattern: 'p' } } } }),
    { type: 'object', description: 'd', required: ['a'], properties: { a: { type: 'string', enum: ['x'] }, b: { type: 'array', items: { type: 'string' } } } });
  assert.deepEqual(realtimeSchema(null), {}); assert.deepEqual(realtimeSchema([1]), {}); assert.deepEqual(realtimeSchema('x'), {});
});

/* ───────────── 2. how a call runs ───────────── */
const ids = (() => { let n = 0; return (p: string) => `${p}-${++n}`; })();
function standIns(over: Partial<DeepToolDeps> = {}) {
  const calls: string[] = [];
  const deps: DeepToolDeps = {
    replay: () => false, desktopOn: () => { calls.push('desktopOn'); return []; },
    lookUp: (async () => { calls.push('lookUp'); return { text: 'x', outcome: 'answered', answered: true }; }) as never,
    keep: (async () => { calls.push('keep'); return { line: '', outcome: 'kept' }; }) as never,
    readDesktop: (async () => { calls.push('readDesktop'); return { ok: true, text: 'x', status: 'ran' }; }) as never,
    readCalendar: (async () => { calls.push('readCalendar'); return { kind: 'failed' }; }) as never,
    mac: (async () => { calls.push('mac'); return { line: 'x' }; }) as never,
    readWindow: (async () => { calls.push('readWindow'); return { ok: false, code: 'x', line: 'x' }; }) as never,
    startErrand: (async () => { calls.push('startErrand'); return 'x'; }) as never,
    ...over,
  };
  return { deps, calls };
}
const offeredAll = ['look_up', 'read_calendar', 'remember', 'desktop_context', 'on_this_mac'];

await provesAsync({ ...C, id: 'v68810.s3.b.a_call_for_a_name_not_offered_never_runs_anything', sourceRef: 'brains/realtimeTools.ts runRealtimeTool (NOT_OFFERED_LINE, LATER_LINE)' }, async () => {
  const { deps, calls } = standIns();
  const refuse = async (name: string, offered: string[]) => runRealtimeTool({ id: ids('c'), name, args: { query: 'tides', fact: 'x', kind: 'clipboard' } }, { offered, text: 'what are the tides', sessionId: ids('s'), deps });
  // offered list does not carry it
  let r = await refuse('look_up', ['remember']);
  assert.equal(r.ok, false); assert.equal(r.output, NOT_OFFERED_LINE); assert.equal(r.outcome, 'not-offered');
  assert.deepEqual((r.route as any).realtimeTools.map((t: any) => ({ name: t.name, ok: t.ok, outcome: t.outcome })), [{ name: 'look_up', ok: false, outcome: 'not-offered' }]);
  assert.equal(typeof (r.route as any).realtimeTools[0].ms, 'number');
  // an unknown name, even if the caller's list carried it
  r = await refuse('run_shell', ['run_shell', 'look_up']); assert.equal(r.output, NOT_OFFERED_LINE); assert.equal(r.ok, false);
  r = await refuse('', offeredAll); assert.equal(r.output, NOT_OFFERED_LINE);
  // a name in the tool list but not offered this session, each of them
  for (const n of ['read_calendar', 'remember', 'desktop_context', 'on_this_mac', 'look_camera']) { r = await refuse(n, ['look_up']); assert.equal(r.ok, false, n); assert.equal(r.output, NOT_OFFERED_LINE, n); }
  // s4 (B4), rule 19: web_errand is on the list now (no LATER name is left): not offered this session means the same plain refusal as any other
  r = await refuse('web_errand', offeredAll);
  assert.equal(r.ok, false); assert.equal(r.output, NOT_OFFERED_LINE); assert.equal(r.outcome, 'not-offered');
  assert.deepEqual(calls, [], 'no stand-in dependency was ever called');
  // look_camera offered but no look function given: LocAI says it could not
  r = await runRealtimeTool({ id: 'k', name: 'look_camera', args: {} }, { offered: ['look_camera'], text: 'x', deps });
  assert.equal(r.ok, false); assert.equal(r.outcome, 'no-camera'); assert.deepEqual(calls, []);
  let asked = ''; r = await runRealtimeTool({ id: 'k2', name: 'look_camera', args: { what: 'the mug' } }, { offered: ['look_camera'], text: 'x', deps, look: async w => { asked = w; return { ok: true, output: 'a blue mug', outcome: 'looked' }; } });
  assert.deepEqual([r.ok, r.output, asked], [true, 'a blue mug', 'the mug']); assert.equal((r.route as any).realtimeTools[0].name, 'look_camera');
});

await provesAsync({ ...C, id: 'v68810.s3.b.look_up_runs_once_and_its_read_is_what_the_relay_seat_hands_back', sourceRef: 'brains/realtimeTools.ts runRealtimeTool, relaySeat; turn/deepTools.ts runDeepTool (look_up)' }, async () => {
  const seen: Array<{ query: string; text: string }> = [];
  const { deps, calls } = standIns({ lookUp: (async (seat: any, text: string, query: string, again: Record<string, unknown>) => {
    calls.push('lookUp'); seen.push({ query, text });
    const out = await seat.respond(text, { ...again, hostRead: 'Read two pages about the tides.', hostData: { text: 'High tide is at nine.', items: [] } });
    return { text: out, outcome: 'answered', answered: true };
  }) as never });
  const r = await runRealtimeTool({ id: 'c1', name: 'look_up', args: { query: 'tide times' } }, { offered: offeredAll, text: 'when is high tide', sessionId: ids('s'), turnId: 't1', deps });
  assert.deepEqual(calls, ['lookUp'], 'ran once');
  assert.deepEqual(seen, [{ query: 'tide times', text: 'when is high tide' }]);
  assert.equal(r.ok, true); assert.match(r.output, /Read two pages about the tides\./); assert.match(r.output, /High tide is at nine\./);
  const rec = (r.route as any).realtimeTools; assert.equal(rec.length, 1); assert.equal(rec[0].name, 'look_up'); assert.equal(rec[0].ok, true); assert.equal(typeof rec[0].ms, 'number');
  assert.ok(!JSON.stringify(r.route).includes('High tide is at nine'), 'the record never carries what it read');
  assert.ok(r.output.length <= 24_000);
});

await provesAsync({ ...C, id: 'v68810.s3.b.remember_returns_the_keep_line_and_the_route_keeps_the_keep', sourceRef: 'brains/realtimeTools.ts runRealtimeTool; turn/deepTools.ts runDeepTool (remember)' }, async () => {
  const keeps: Array<Record<string, unknown>> = [];
  const { deps, calls } = standIns({ keep: (async (o: Record<string, unknown>) => { calls.push('keep'); keeps.push(o); return { line: 'Kept: the gate code is 4417.', outcome: 'kept', memoryId: 'mem-1' }; }) as never });
  const r = await runRealtimeTool({ id: 'c2', name: 'remember', args: { fact: 'the gate code is 4417' } }, { offered: offeredAll, text: 'remember the gate code', sessionId: ids('s'), turnId: 't2', deps });
  assert.deepEqual(calls, ['keep']); assert.equal(keeps[0]!.text, 'the gate code is 4417'); assert.equal(keeps[0]!.explicit, true);
  assert.equal(r.ok, true); assert.match(r.output, /Kept: the gate code is 4417\./);
  assert.deepEqual((r.route as any).kept, { outcome: 'kept', memoryId: 'mem-1' }); assert.equal((r.route as any).realtimeTools[0].name, 'remember');
  // a keep that did not happen is told, and the route still says so
  const { deps: d2 } = standIns({ keep: (async () => ({ line: '', outcome: 'refused', refused: 'private' })) as never });
  const n = await runRealtimeTool({ id: 'c3', name: 'remember', args: { fact: 'a card number' } }, { offered: offeredAll, text: 'remember it', sessionId: ids('s'), turnId: 't3', deps: d2 });
  assert.equal((n.route as any).kept.outcome, 'refused'); assert.ok(n.output.trim().length > 0);
});

await provesAsync({ ...C, id: 'v68810.s3.b.desktop_context_returns_the_read_and_records_counts_only_and_a_kind_off_is_refused', sourceRef: 'brains/realtimeTools.ts runRealtimeTool; turn/deepTools.ts runDeepTool (desktop_context)' }, async () => {
  const reads: string[] = [];
  const mk = (on: Array<'finder' | 'browser_tab' | 'clipboard'>) => standIns({ desktopOn: () => on, readDesktop: (async (k: string) => { reads.push(k); return { ok: true, text: 'Clipboard (data he copied, not his own words):\n"""\nThe boat leaves at dawn.\n"""', chars: 24, status: 'ran' }; }) as never });
  const go = (deps: DeepToolDeps, kind: string) => runRealtimeTool({ id: ids('c'), name: 'desktop_context', args: { kind } }, { offered: offeredAll, text: 'what did I just copy', sessionId: ids('s'), turnId: ids('t'), deps });
  const a = mk(['clipboard']); const r = await go(a.deps, 'clipboard');
  assert.deepEqual(reads, ['clipboard']); assert.equal(r.ok, true); assert.match(r.output, /The boat leaves at dawn\./);
  assert.deepEqual((r.route as any).desktopRead, { kind: 'clipboard', ok: true, status: 'ran', chars: 24 });
  const rec = (r.route as any).realtimeTools; assert.deepEqual(Object.keys(rec[0]).sort(), ['name', 'ms', 'ok', 'outcome'].sort()); assert.equal(rec[0].name, 'desktop_context'); assert.equal(rec[0].ok, true); assert.equal(rec[0].outcome, 'read');
  assert.ok(!JSON.stringify(r.route).includes('boat'), 'the route never carries the read');
  // a kind that is off is refused and never read
  reads.length = 0; const b = mk(['finder']); const off = await go(b.deps, 'clipboard');
  assert.deepEqual(reads, [], 'never read'); assert.equal(off.ok, false); assert.equal((off.route as any).realtimeTools[0].ok, false); assert.match((off.route as any).realtimeTools[0].outcome, /^refused/);
  assert.equal((off.route as any).desktopRead, undefined);
});

proves({ ...C, id: 'v68810.s3.b.relay_text_joins_what_locai_handed_a_seat_in_order', sourceRef: 'brains/realtimeTools.ts relayText' }, () => {
  const ctx = { hostRead: 'READ', hostData: { text: 'DATA', items: [] }, kept: 'KEPT', tried: 'TRIED', unread: 'UNREAD', documentDone: 'DOC' } as unknown as TaiResponderContext;
  assert.equal(relayText(ctx), 'READ\n\nDATA\n\nKEPT\n\nTRIED\n\nUNREAD\n\nDOC');
  assert.equal(relayText({ hostRead: '  ', kept: 'only this' } as unknown as TaiResponderContext), 'only this', 'blank parts are left out');
  assert.equal(relayText({} as unknown as TaiResponderContext), '');
  assert.equal(relayText({ hostRead: 'x'.repeat(30_000) } as unknown as TaiResponderContext).length, 24_000, 'bounded');
});

/* ───────────── 3. the Gemini wire ───────────── */
// hand-made declarations (the wire tests do not depend on realtimeToolList)
const decl = (name: string, props: Record<string, unknown> = {}) => ({ name, description: `Stand-in ${name}.`, parameters: { type: 'object' as const, properties: props } });
const tools = [decl('look_up', { query: { type: 'string', description: 'q' } }), decl('read_calendar'), decl('remember', { fact: { type: 'string', description: 'f' } }), decl('desktop_context', { kind: { type: 'string', enum: ['clipboard'] } }), decl('on_this_mac')];
proves({ ...C, id: 'v68810.s3.b.the_gemini_setup_takes_tools_on_live_1_only_and_only_named_tools', sourceRef: 'gemini-live-wire.mjs geminiLiveSetup' }, () => {
  assert.throws(() => geminiLiveSetup({ model: L38, tools }), /offered no tools/);
  assert.throws(() => geminiLiveSetup({ model: L38, thinkingLevel: '', tools: [tools[0]!] }), /offered no tools/);
  const s = geminiLiveSetup({ model: L1, tools }) as any; assert.deepEqual(s.tools[0].functionDeclarations.map((d: any) => d.name), names(tools));
  assert.equal(s.tools.length, 1);
  assert.throws(() => geminiLiveSetup({ model: L1, tools: [{ name: 'run_shell', description: 'x', parameters: { type: 'object' } }] }), /Unsupported Gemini Live tools/);
  assert.throws(() => geminiLiveSetup({ model: L1, tools: [tools[0], tools[0]] }), /declared twice/);
  assert.throws(() => geminiLiveSetup({ model: L1, tools: [{ ...tools[0]!, extra: 1 }] }), /field LocAI does not send/);
  assert.ok(!('tools' in (geminiLiveSetup({ model: L1 }) as object)), 'no tools key without tools');
  assert.ok(!('tools' in (geminiLiveSetup({ model: L38 }) as object)));
});

proves({ ...C, id: 'v68810.s3.b.thinking_above_minimal_makes_every_declaration_non_blocking_and_the_system_line_follows_the_tools', sourceRef: 'gemini-live-wire.mjs geminiLiveSetup (geminiLiveDeepThinking, geminiLiveActionLine)' }, () => {
  for (const level of ['low', 'medium', 'high']) {
    const s = geminiLiveSetup({ model: L1, thinkingLevel: level, tools }) as any;
    assert.ok(s.tools[0].functionDeclarations.every((d: any) => d.behavior === 'NON_BLOCKING'), level);
    assert.equal(s.generationConfig.thinkingConfig.thinkingLevel, level.toUpperCase());
  }
  for (const level of ['minimal', '']) {
    const s = geminiLiveSetup({ model: L1, thinkingLevel: level, tools }) as any;
    assert.ok(s.tools[0].functionDeclarations.every((d: any) => !('behavior' in d)), `"${level}" blocks`);
  }
  assert.ok(!JSON.stringify(geminiLiveSetup({ model: L1, thinkingLevel: 'high', tools })).includes('scheduling'), 'no scheduling in the setup');
  const withT = (geminiLiveSetup({ model: L1, persona: 'P', tools }) as any).systemInstruction.parts[0].text;
  const without = (geminiLiveSetup({ model: L1, persona: 'P' }) as any).systemInstruction.parts[0].text;
  assert.equal(withT, 'P\nUse only the tools LocAI declared for this session; any other action stays disabled.');
  assert.equal(without, 'P\nTools and unauthorized actions remain disabled.');
  assert.equal((geminiLiveSetup({ model: L38, persona: 'P' }) as any).systemInstruction.parts[0].text, without);
});

/* ───────────── 5. the xAI protocol ───────────── */
proves({ ...C, id: 'v68810.s3.b.xai_session_update_carries_no_tools_unless_given_and_checks_every_name', sourceRef: 'xaiRealtimeProtocol.ts sessionUpdate, xaiTools, XAI_SERVER_EVENTS' }, () => {
  const base = { voice: 'ara', instructions: 'I', transcribeInput: true };
  assert.deepEqual(sessionUpdate(base).session.tools, []); assert.deepEqual(sessionUpdate({ ...base, tools: [] }).session.tools, []);
  const u = sessionUpdate({ ...base, tools: tools.slice(0, 2) }).session.tools as any[];
  assert.deepEqual(u.map(t => [t.type, t.name]), tools.slice(0, 2).map(t => ['function', t.name]));
  assert.deepEqual(u[0], { type: 'function', name: tools[0]!.name, description: tools[0]!.description, parameters: tools[0]!.parameters });
  assert.deepEqual(xaiTools([]), []);
  assert.throws(() => xaiTools([{ name: 'run_shell', description: 'x', parameters: { type: 'object' } }]), /Grok tools: .*not a realtime tool/);
  assert.throws(() => sessionUpdate({ ...base, tools: [{ name: 'web_search', description: 'x', parameters: { type: 'object' } }] }), /Grok tools/);
  assert.throws(() => xaiTools([tools[0]!, tools[0]!]), /declared twice/);
  assert.equal(XAI_SERVER_EVENTS['response.function_call_arguments.done'], 'handled');
  assert.equal(XAI_SERVER_EVENTS['response.function_call_arguments.delta'], 'ignored-known');
});

/* ───────────── 6. consent, controller and prefs ───────────── */
proves({ ...C, id: 'v68810.s3.b.the_gemini_consent_accepts_realtime_tool_names_and_refuses_any_other', sourceRef: 'geminiLiveConsent.ts geminiLiveConsentProblem' }, () => {
  const subject = { profileId: 'p1', profileRevision: 1, tier: 'free', privacy: 'priv', rateAsOf: '2026-12-01' };
  const consent = (t: string[]): TaiPaidConsent => ({ profileId: 'p1', profileRevision: 1, tier: 'free', voiceId: 'Kore', audioEgressConsent: true, acknowledgedPrivacy: 'priv', pricingAsOf: '2026-12-01', capMs: 120_000, tools: t });
  assert.equal(geminiLiveConsentProblem(consent([]), subject, 'Kore'), null);
  assert.equal(geminiLiveConsentProblem(consent([...REALTIME_TOOL_NAMES]), subject, 'Kore'), null);
  assert.equal(geminiLiveConsentProblem(consent(['look_up', 'remember']), subject, 'Kore'), null);
  assert.match(geminiLiveConsentProblem(consent(['run_shell']), subject, 'Kore')!, /never offers/);
  assert.match(geminiLiveConsentProblem(consent(['look_up', 'web_search']), subject, 'Kore')!, /never offers/);
});

await provesAsync({ ...C, id: 'v68810.s3.b.the_controller_refuses_an_unknown_tool_for_grok_and_accepts_look_up', sourceRef: 'sessionController.ts start (xai-realtime, consent.tools)' }, async () => {
  const base = createFixtureAdapter();
  const grok = { ...base, mode: 'xai-realtime', disclosure: { ...base.disclosure, egress: 'xai-realtime', ratePerMinuteUsd: 0.05, rateSource: 'test', rateAsOf: '2026-12-01' } } as typeof base;
  const mk = () => new TaiSessionController({ adapters: { 'xai-realtime': () => grok } as never, timers: { setInterval: () => 0, clearInterval: () => {} } });
  const consent = (t: string[]): TaiPaidConsent => ({ acknowledgedRatePerMinuteUsd: 0.05, capMs: 60_000, tools: t });
  let c = mk();
  for (const bad of [['run_shell'], ['look_up', 'web_search'], ['web_fetch']]) await assert.rejects(() => c.start('xai-realtime', { consent: consent(bad) }), /never offers/);
  await c.start('xai-realtime', { consent: consent(['look_up']) }); assert.equal(c.getSnapshot().state, 'listening'); await c.stop();
  c = mk(); await c.start('xai-realtime', { consent: consent([]) }); assert.equal(c.getSnapshot().state, 'listening'); await c.stop();
});

await provesAsync({ ...C, id: 'v68810.s3.b.realtime_consent_tools_follow_his_switches', sourceRef: 'realtimePrefs.ts realtimeConsentTools' }, async () => {
  localStorage.clear(); saveCloudPrefs({ zeroEgress: false });
  assert.deepEqual(realtimeConsentTools({ vision: true }), [], 'default: all off');
  saveRealtimePrefs({ voices: false, tools: true }); assert.deepEqual(realtimeConsentTools({ vision: true }), [], 'voices off');
  saveRealtimePrefs({ voices: true, tools: false }); assert.deepEqual(realtimeConsentTools({ vision: true }), [], 'voices on, tools off: nothing');
  saveRealtimePrefs({ tools: true });
  const nonCamera = REALTIME_TOOL_NAMES.filter(n => n !== 'look_camera' && n !== 'web_errand' && n !== 'locai_code');   // v6.8.8.13 s5, rule 19: locai_code follows its own two switches (v68813-s5-locai-code.ts)   // s4 (B4), rule 19: web_errand follows his Browser computer use switch
  assert.deepEqual(realtimeConsentTools({ vision: false }), nonCamera); assert.deepEqual(realtimeConsentTools({ vision: true }), nonCamera, 'picture policy off: no look_camera');
  setCapabilitySwitch('sense.look', true); setPaidMaySee('look', true);   // the one picture policy: her camera ability and pictures and looks
  assert.deepEqual(realtimeConsentTools({ vision: true }), [...nonCamera, 'look_camera']); assert.deepEqual(realtimeConsentTools({ vision: false }), nonCamera, 'the model cannot be sent a snapshot');
  setBrowserUse(true); assert.deepEqual(realtimeConsentTools({ vision: true }), [...nonCamera, 'look_camera', 'web_errand'], 'the Browser computer use switch adds web_errand'); setBrowserUse(false);
  saveRealtimePrefs({ tools: false }); assert.deepEqual(realtimeConsentTools({ vision: true }), [], 'tools off: nothing, not even look_camera');
  saveRealtimePrefs({ tools: true }); saveCloudPrefs({ zeroEgress: true }); assert.deepEqual(realtimeConsentTools({ vision: true }), [], 'Zero-egress on');
  saveCloudPrefs({ zeroEgress: false }); setPaidMaySee('look', false); localStorage.clear();
});

/* ───────────── 7. the cards ───────────── */
proves({ ...C, id: 'v68810.s3.b.the_grok_and_live_1_cards_say_what_his_switches_allow', sourceRef: 'modelConfig.ts liveCardFor' }, () => {
  const values = { geminiFree: { ...DEFAULT_VALUES.geminiFree, model: L1 }, geminiPaid: { ...DEFAULT_VALUES.geminiPaid, model: L1 } };
  const card = (id: string) => MODEL_CARDS.find(c => c.id === id)!;
  const on = { tools: true, look: true }, off = { tools: false, look: false };
  const grokOn = liveCardFor(card('xai-realtime'), values, on), grokOff = liveCardFor(card('xai-realtime'), values, off);
  assert.equal(grokOn.tools.length, 1); assert.match(grokOn.tools[0]!.value, /^On/); assert.match(grokOff.tools[0]!.value, /^Off/);
  assert.equal(liveCardFor(card('xai-realtime'), values, { tools: true, look: false }).tools[0]!.value, grokOn.tools[0]!.value, 'Grok follows tools only (not the picture policy)');
  for (const id of ['gemini-live-free', 'gemini-live-paid']) {
    const a = liveCardFor(card(id), values, on), b = liveCardFor(card(id), values, off), t = liveCardFor(card(id), values, { tools: true, look: false }), k = liveCardFor(card(id), values, { tools: false, look: true });
    const cam = (x: any) => x.facts.find((f: any) => f.label === 'Images and video').value;
    assert.match(a.tools[0]!.value, /^On/); assert.match(b.tools[0]!.value, /^Off/); assert.match(t.tools[0]!.value, /^On/); assert.match(k.tools[0]!.value, /^Off/);
    assert.equal(cam(a), 'One camera snapshot when you ask'); assert.match(cam(b), /^Off/); assert.match(cam(t), /^Off/); assert.equal(cam(k), 'One camera snapshot when you ask', 'the picture line follows the picture policy only');
    assert.equal(a.model, L1);
  }
  // 3.8 Live: the card as it is
  const free38 = { geminiFree: { ...DEFAULT_VALUES.geminiFree, model: L38 }, geminiPaid: { ...DEFAULT_VALUES.geminiPaid, model: L38 } };
  assert.equal(liveCardFor(card('gemini-live-free'), free38, on), card('gemini-live-free'));
  assert.equal(liveCardFor(card('apple-intelligence'), values, on), card('apple-intelligence'), 'a card that is neither is returned as it is');
});

finishEvidenceSuite('v6.8.8.10 s3 Gate B: realtime tools: the list, how a call runs, the Gemini setup, the xAI session update, consent, the cards');
