// v6.8.8.7 session 2, Gate T: the deep brain's tools (built, not live). Real turn/deepTools.ts (runDeepTool, firstKnownCall,
// toolArgs), senses/hostFirst.ts rangeOfDays, router/intents.ts settings, brains/deepSeat.ts and qwenResponder.ts's private-cloud
// transport, with fake deps, fake seats and a stubbed fetch; made-up sentences; every date is passed in; no network. $0.
// Proves: both settings are off/split and follow setArrangementForRun, back after null; each tool runs through its own dep with the
// model's arguments; the deep seat passes tools only when on, never on a picture or a host read, and falls back to her words (or
// asks again without tools) when the tool throws; the private-cloud responder sends tools, hands a tool line to onCall, takes a
// tool-only stream as an answer, and Cloud Pro never gets tools.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { LIVE_DEEP_TOOLS, LIVE_TURN_ARRANGEMENT, TURN_ARRANGEMENTS, setArrangementForRun, turnArrangement, deepToolsOn } from '../../src/utils/tai/router/intents';
import { runDeepTool, firstKnownCall, toolArgs, type DeepToolCall, type DeepToolDeps } from '../../src/utils/tai/turn/deepTools';
// v6.9.1 s1 (rule 19): the five tools are the one list (turn/tools.ts spineTools), and the rule beside it is SPINE_RULE.
import { spineTools, SPINE_RULE } from '../../src/utils/tai/turn/tools';
import { resetKeepToldForTests } from '../../src/utils/tai/memory/keepTold';
import { rangeOfDays } from '../../src/utils/tai/senses/hostFirst';
import { createDeepSeat } from '../../src/utils/tai/brains/deepSeat';
import { createQwenResponder, PCC_IDENTITY } from '../../src/utils/tai/qwenResponder';
import { CLOUD_PRO_IDENTITY } from '../../src/utils/tai/brains/cloudPro';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const NOW = new Date(2026, 10, 25, 9, 0);   // a fixed made-up clock
const call = (name: string, args: Record<string, unknown> | string = {}, id = `c-${name}`): DeepToolCall => ({ id, name, arguments: typeof args === 'string' ? args : JSON.stringify(args) });
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

proves({ ...C, id: 'v6887.s2.t2.both_settings_are_off_and_split_and_follow_the_run_then_return', sourceRef: 'router/intents.ts LIVE_DEEP_TOOLS, LIVE_TURN_ARRANGEMENT, setArrangementForRun' }, () => {
  assert.deepEqual(LIVE_DEEP_TOOLS, { pcc: true, paid: true, local: false }); assert.deepEqual(LIVE_TURN_ARRANGEMENT, { pcc: 'deep-first', paid: 'deep-first', local: 'split' });   // v6.8.8.9 s1 (rule 19): the local seat is off and split; pcc/paid unchanged
    // v6.8.8.7 s5 L1: the paid model's are live; v6.8.8.8 s3 A0: the private cloud's too
  assert.deepEqual([...TURN_ARRANGEMENTS], ['split', 'deep-first']);
  assert.equal(deepToolsOn(), true); assert.equal(turnArrangement(), 'deep-first');
  try {
    setArrangementForRun({ arrangement: 'split', deepTools: false });
    assert.equal(deepToolsOn(), false); assert.equal(turnArrangement(), 'split');
    setArrangementForRun({ arrangement: 'split', deepTools: true });
    assert.equal(deepToolsOn(), true); assert.equal(turnArrangement(), 'split');
    setArrangementForRun({ arrangement: 'deep-first', deepTools: false });
    assert.equal(deepToolsOn(), false); assert.equal(turnArrangement(), 'deep-first');
  } finally { setArrangementForRun(null); }
  assert.equal(deepToolsOn(), true, 'back to the live setting after null'); assert.equal(turnArrangement(), 'deep-first');
  assert.equal(spineTools().length, 7, 'v6.9.1 s1 (rule 19): one tool per domain'); assert.match(SPINE_RULE, /Use a tool only when it is needed/);
});

proves({ ...C, id: 'v6887.s2.t2.rangeOfDays_one_day_a_range_a_bad_date_and_the_31_day_cap', sourceRef: 'senses/hostFirst.ts rangeOfDays' }, () => {
  const one = rangeOfDays('2026-12-03', '2026-12-03', NOW);
  assert.equal(ymd(one.start), '2026-12-03'); assert.equal(ymd(one.end), '2026-12-04', 'end is the day after (exclusive)'); assert.equal(one.isDefault, false);
  const range = rangeOfDays('2026-12-03', '2026-12-06', NOW);
  assert.equal(ymd(range.start), '2026-12-03'); assert.equal(ymd(range.end), '2026-12-07');
  assert.equal(ymd(rangeOfDays('2026-12-03', '', NOW).end), '2026-12-04', 'no end: the one day');
  assert.equal(ymd(rangeOfDays('2026-12-06', '2026-12-03', NOW).end), '2026-12-07', 'an end before the start: the one day');
  const bad = rangeOfDays('next thursday', '2026-12-06', NOW);
  assert.equal(bad.isDefault, true); assert.equal(ymd(bad.start), '2026-11-25'); assert.equal(ymd(bad.end), '2026-12-02', 'the next 7 days');
  assert.equal(rangeOfDays('2026-02-30', '2026-03-02', NOW).isDefault, true, 'a day that does not exist');
  const long = rangeOfDays('2026-12-01', '2027-06-01', NOW);
  assert.equal(ymd(long.start), '2026-12-01'); assert.equal(ymd(long.end), '2027-01-01', 'at most 31 days');
});

proves({ ...C, id: 'v6887.s2.t2.toolArgs_and_firstKnownCall', sourceRef: 'turn/deepTools.ts toolArgs, firstKnownCall' }, () => {
  assert.deepEqual(toolArgs('{"a":1}'), { a: 1 }); assert.deepEqual(toolArgs('{broken'), {}); assert.deepEqual(toolArgs('[1]'), {}); assert.deepEqual(toolArgs(''), {});
  const calls = [call('mystery'), call('remember'), call('look_up'), call('wait')];
  assert.equal(firstKnownCall(calls)?.name, 'remember', 'the first one LocAI knows, not the first called');
  assert.equal(firstKnownCall([call('mystery')]), null); assert.equal(firstKnownCall([]), null);
  for (const n of ['look_up', 'read_calendar', 'remember', 'start_errand', 'wait']) assert.equal(firstKnownCall([call(n)])?.name, n);   // an operation's own name (old records, realtime)
  for (const t of spineTools()) assert.equal(firstKnownCall([call(t.function.name)])?.name, t.function.name, `${t.function.name} is one LocAI knows`);
});

// ── runDeepTool with fake deps ──
function rig() {
  const log: string[] = [], seen: Record<string, unknown[]> = {}, routes: Array<Record<string, any>> = [], said: string[] = [], seatCtx: TaiResponderContext[] = [];
  const note = (k: string, v: unknown) => { (seen[k] ??= []).push(v); log.push(k); };
  const seat = { source: 'qwen-local', label: 'seat', streaming: true, model: { requested: 's', resolved: 's' }, respond: async (_t: string, c: TaiResponderContext) => { note('seat', c); seatCtx.push(c); return 'seat says'; } } as unknown as TaiResponder;
  const deps: DeepToolDeps = {
    lookUp: (async (_s: unknown, text: string, query: string) => { note('lookUp', { text, query }); return { answered: true, text: 'From the pages: dogs.', outcome: 'answered' }; }) as never,
    readCalendar: (async (range: { start: Date; end: Date }) => { note('readCalendar', { start: ymd(range.start), end: ymd(range.end) }); return { kind: 'read', read: { range, events: [], ms: 1, text: 'Nothing.' } }; }) as never,
    answerFromRead: (async () => { note('answerFromRead', 1); return 'You are free.'; }) as never,
    keep: (async (o: Record<string, unknown>) => { note('keep', o); return { outcome: 'kept', memoryId: 'mem-1', line: 'Kept: he likes tea.' }; }) as never,
    startErrand: (async (r: string) => { note('startErrand', r); return 'I started that errand.'; }) as never,
    hold: (async () => { note('hold', 1); return { line: 'One moment.', outcome: 'said' }; }) as never,
    now: () => NOW,
  };
  const context = { sessionId: 's-1', currentTurnId: 't-1', onRoute: (r: Record<string, any>) => routes.push(r), onText: (t: string) => said.push(t) } as unknown as TaiResponderContext;
  const run = (calls: DeepToolCall[], words = '', text = 'His own sentence here.', d: DeepToolDeps = deps) => runDeepTool({ text, words, calls, context, seat, deps: d });
  return { log, seen, routes, said, seatCtx, deps, run };
}

await provesAsync({ ...C, id: 'v6887.s2.t2.look_up_uses_the_models_query_not_his_sentence', sourceRef: 'turn/deepTools.ts runDeepTool look_up' }, async () => {
  const r = rig();
  const out = await r.run([call('look_up', { query: 'best tea temperature' })]);
  assert.equal(out, 'From the pages: dogs.', 'the lookup\'s answer is the reply');
  assert.deepEqual(r.seen.lookUp![0], { text: 'His own sentence here.', query: 'best tea temperature' });
  assert.ok(r.routes.some(x => x.deepTool?.ran === 'look_up'));
  const w = rig(); await w.run([call('web', { action: 'search', query: 'best tea temperature' })]);   // v6.9.1 s1: the same, by the tool of the list
  assert.deepEqual(w.seen.lookUp![0], { text: 'His own sentence here.', query: 'best tea temperature' }); assert.ok(w.routes.some(x => x.deepTool?.ran === 'look_up' && x.deepTool?.tool === 'web'));
  const r2 = rig(); await r2.run([call('look_up', '{broken')]);
  assert.notEqual((r2.seen.lookUp![0] as { query: string }).query, '', 'with no query a query is still made from his sentence');
  const r3 = rig(); assert.equal(await r3.run([call('look_up', { query: 'x' })], 'Let me check.'), 'Let me check. From the pages: dogs.', 'her words come first');
});

await provesAsync({ ...C, id: 'v6887.s2.t2.read_calendar_reads_exactly_the_days_and_answers_from_the_read', sourceRef: 'turn/deepTools.ts runDeepTool read_calendar' }, async () => {
  const r = rig();
  assert.equal(await r.run([call('read_calendar', { from: '2026-12-03', to: '2026-12-05' })]), 'You are free.');
  assert.deepEqual(r.seen.readCalendar![0], { start: '2026-12-03', end: '2026-12-06' }); assert.equal(r.log.includes('answerFromRead'), true);
  const bad = rig(); await bad.run([call('read_calendar', { from: 'soon' })]);
  assert.deepEqual(bad.seen.readCalendar![0], { start: '2026-11-25', end: '2026-12-02' }, 'a bad date reads the next 7 days from the passed clock');
  const blocked = rig(); blocked.deps.readCalendar = (async () => ({ kind: 'blocked', sentence: 'Calendar access is off.' })) as never;
  assert.equal(await blocked.run([call('read_calendar', { from: '2026-12-03', to: '2026-12-03' })]), 'Calendar access is off.', 'blocked says the sentence');
  assert.deepEqual(blocked.said, ['Calendar access is off.']); assert.ok(!blocked.log.includes('answerFromRead'));
  assert.ok(blocked.routes.some(x => x.host?.kind === 'status' && x.host.whole === true));
  const failed = rig(); failed.deps.readCalendar = (async () => ({ kind: 'failed', reason: 'x' })) as never;
  assert.equal(await failed.run([call('read_calendar', {})]), 'seat says', 'a failed read: the seat answers with the failed-read note');
});

await provesAsync({ ...C, id: 'v6887.s2.t2.remember_keeps_the_models_fact_and_words_win', sourceRef: 'turn/deepTools.ts runDeepTool remember' }, async () => {
  const r = rig();
  assert.equal(await r.run([call('remember', { fact: 'Ty likes green tea.' })], 'Got it, I will remember.'), 'Got it, I will remember.');
  const k = r.seen.keep![0] as Record<string, unknown>; assert.equal(k.text, 'Ty likes green tea.'); assert.equal(k.asked, true); assert.equal(k.explicit, true, 'F9: his ask is carried'); assert.equal(k.sessionId, 's-1');
  assert.ok(!r.log.includes('seat'), 'with her words, no second call');
  assert.ok(r.routes.some(x => x.kept?.outcome === 'kept'));
  resetKeepToldForTests();   // v6.8.8.7 s5 F9: the same fact in the same conversation is not carried twice, so this turn starts clean
  const none = rig();
  assert.equal(await none.run([call('remember', { fact: 'Ty likes green tea.' })], ''), 'seat says');
  assert.equal(none.seatCtx[0]!.kept, 'Kept: he likes tea.', 'with no words the seat is asked with `kept`'); assert.equal(none.seatCtx[0]!.turnTools, undefined, 'and without tools');
});

await provesAsync({ ...C, id: 'v6887.s2.t2.start_errand_wait_and_unknown', sourceRef: 'turn/deepTools.ts runDeepTool start_errand, wait, default' }, async () => {
  const e = rig();
  assert.equal(await e.run([call('start_errand', { request: 'Book a table for two.' })]), 'I started that errand.');
  assert.equal(e.seen.startErrand![0], 'His own sentence here.', 'v6.9 s6: the errand reads his message whole; her `request` is only a hint'); assert.ok(e.routes.some(x => x.host?.kind === 'status' && x.host.whole === true), 'LocAI\'s line, host whole');
  const w = rig();
  // v6.9 s6 (A1): LocAI's line is always said, after her words; only that tail is marked as LocAI's.
  assert.equal(await w.run([call('start_errand', { request: 'Book.' })], 'On it.'), 'On it. I started that errand.', 'her words and LocAI\'s line');
  assert.ok(!w.routes.some(x => x.host?.whole === true)); assert.ok(w.routes.some(x => x.host?.tailChars === 'I started that errand.'.length + 1));
  const h = rig(); assert.equal(await h.run([call('wait')]), 'One moment.'); assert.ok(h.log.includes('hold'));
  const h2 = rig(); assert.equal(await h2.run([call('wait')], 'Sure.'), 'Sure.'); assert.ok(!h2.log.includes('hold'));
  const u = rig(); assert.equal(await u.run([call('mystery')], 'Just words.'), 'Just words.'); assert.deepEqual(u.log, [], 'nothing ran');
});

// ── the deep seat ──
const ONE_LIST = spineTools().map(t => t.function.name);   // v6.9.1 s1 (rule 19): the one list, as a brain is given it by default
function seatRig(o: { onText?: string; callsMade?: DeepToolCall[]; runTool?: (a: any) => Promise<string>; tools?: boolean } = {}) {
  const pccCtx: TaiResponderContext[] = [], runs: Array<{ calls: DeepToolCall[]; words: string }> = [];
  const pcc = { source: 'qwen-local', label: 'pcc', streaming: true, model: { requested: 'p', resolved: 'p' }, prepare: async () => {}, availability: async () => ({ available: true }), close: async () => {},
    respond: async (_t: string, c: TaiResponderContext) => { pccCtx.push(c); const words = pccCtx.length === 1 ? (o.onText ?? '') : 'Answered plainly.'; if (words) c.onText?.(words); for (const k of o.callsMade ?? []) c.turnTools?.onCall(k); return words; } } as unknown as TaiResponder;
  const other = { source: 'qwen-local', label: 'o', streaming: true, model: { requested: 'o', resolved: 'o' }, prepare: async () => {}, respond: async () => 'other' } as unknown as TaiResponder;
  const runTool = o.runTool ?? (async (a: { calls: DeepToolCall[]; words: string }) => { runs.push({ calls: a.calls, words: a.words }); return 'Tool reply.'; });
  const seat = createDeepSeat({ pcc, qwen: other, apple: other, setting: () => 'pcc', fallback: () => 'ask', limit: async () => null, cloudAllowed: () => true, offer: () => {}, tools: () => o.tools ?? true, runTool: runTool as never } as never);
  const ask = (extra: Record<string, unknown> = {}) => seat.respond('Why is my mix muddy?', { onText: () => {}, onRoute: () => {}, signal: new AbortController().signal, ...extra } as unknown as TaiResponderContext);
  return { seat, pccCtx, runs, ask };
}

await provesAsync({ ...C, id: 'v6887.s2.t2.deep_seat_passes_tools_only_when_on_and_runs_the_called_tool', sourceRef: 'brains/deepSeat.ts respond (withTools, runTool)' }, async () => {
  const off = seatRig({ tools: false, callsMade: [call('wait')] });
  assert.equal(await off.ask(), '', 'tools off: the pcc\'s words, no tool run'); assert.equal(off.pccCtx[0]!.turnTools, undefined, 'no turnTools when off'); assert.equal(off.runs.length, 0);
  const on = seatRig({ onText: 'Let me look.', callsMade: [call('look_up', { query: 'q' })] });
  assert.equal(await on.ask(), 'Tool reply.');
  const t = on.pccCtx[0]!.turnTools!; assert.ok(t, 'turnTools passed'); assert.deepEqual(t.tools.map(x => (x as { function: { name: string } }).function.name), ONE_LIST); assert.equal(t.rule, SPINE_RULE);
  assert.equal(on.runs.length, 1); assert.deepEqual(on.runs[0]!.calls.map(c => c.name), ['look_up']); assert.equal(on.runs[0]!.words, 'Let me look.');
  const quiet = seatRig({ callsMade: [] }); assert.equal(await quiet.ask(), '', 'tools on but none called: her words'); assert.equal(quiet.runs.length, 0);
  const pic = seatRig({ callsMade: [call('wait')] }); await pic.ask({ routeIntent: 'look' });
  assert.equal(pic.pccCtx[0]!.turnTools, undefined, 'a picture turn gets no tools');
  const hr = seatRig({ callsMade: [call('wait')] }); await hr.ask({ hostRead: 'Read from notes.' });
  assert.equal(hr.pccCtx[0]!.turnTools, undefined, 'a turn LocAI read for gets no tools');
  const hd = seatRig({ callsMade: [call('wait')] }); await hd.ask({ hostData: { text: 'Data.', items: [] } });
  assert.equal(hd.pccCtx[0]!.turnTools, undefined, 'a hostData turn gets no tools');
});

await provesAsync({ ...C, id: 'v6887.s2.t2.a_tool_that_throws_leaves_her_words_or_asks_again_without_tools', sourceRef: 'brains/deepSeat.ts respond (runTool catch)' }, async () => {
  const boom = async () => { throw new Error('lookup exploded'); };
  const withWords = seatRig({ onText: 'Here is my answer.', callsMade: [call('look_up')], runTool: boom });
  assert.equal(await withWords.ask(), 'Here is my answer.'); assert.equal(withWords.pccCtx.length, 1, 'no second call when she spoke');
  const silent = seatRig({ onText: '', callsMade: [call('look_up')], runTool: boom });
  assert.equal(await silent.ask(), 'Answered plainly.'); assert.equal(silent.pccCtx.length, 2, 'the pcc is asked again'); assert.equal(silent.pccCtx[1]!.turnTools, undefined, 'without tools');
  const stop = seatRig({ onText: 'x', callsMade: [call('look_up')], runTool: async () => { throw Object.assign(new Error('Cancelled'), { name: 'AbortError' }); } });
  await assert.rejects(() => stop.ask(), /Cancelled/);
});

// ── the private-cloud responder ──
const nd = (id: string, ...lines: Array<Record<string, unknown>>) => lines.map(l => JSON.stringify({ requestId: id, ...l })).join('\n') + '\n';
async function pccRun(lines: Array<Record<string, unknown>>, withTools: boolean, transport: 'pcc' | 'cloud-pro' = 'pcc') {
  const bodies: Array<Record<string, any>> = [], got: DeepToolCall[] = [];
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    if (String(url).endsWith('/status')) return new Response(JSON.stringify({ state: 'ready', pccCheck: { available: true } }));
    const body = JSON.parse(String(init?.body)); bodies.push(body); return new Response(nd(body.requestId, ...lines), { status: 200 });
  }) as typeof fetch;
  const generate = async (body: Record<string, any>) => { bodies.push(body); return new Response(nd(body.requestId, ...lines), { status: 200 }); };
  const r = createQwenResponder({ fetchImpl, transport, pollMs: 1, ...(transport === 'cloud-pro' ? { cloudPro: { generate, readiness: async () => ({ ready: true }) } } : {}) } as never);
  await r.prepare!(new AbortController().signal);
  const ctx = { onText: () => {}, ...(withTools ? { turnTools: { tools: spineTools(), rule: 'THE RULE LINE', onCall: (c: DeepToolCall) => got.push(c) } } : {}) } as unknown as TaiResponderContext;
  let out: string | null = null, err: unknown = null;
  try { out = await r.respond('Is it raining in Lisbon?', ctx); } catch (e) { err = e; }
  return { bodies, got, out, err };
}

await provesAsync({ ...C, id: 'v6887.s2.t2.pcc_responder_sends_tools_hands_a_tool_line_to_onCall_and_a_tool_only_stream_answers', sourceRef: "qwenResponder.ts transport 'pcc' turnTools" }, async () => {
  const started = { type: 'started', identity: PCC_IDENTITY };
  const toolOnly = await pccRun([started, { type: 'tool', name: 'look_up', arguments: '{"query":"lisbon weather"}', id: 'call_9' }, { type: 'metrics' }, { type: 'completed', finishReason: 'tool_calls', toolCalls: 1 }], true);
  assert.equal(toolOnly.err, null, 'a tool call and no text is a complete answer'); assert.equal(toolOnly.out, '');
  assert.deepEqual(toolOnly.got, [{ id: 'call_9', name: 'look_up', arguments: '{"query":"lisbon weather"}' }]);
  const body = toolOnly.bodies.at(-1)!; assert.equal(body.tools.length, spineTools().length); assert.ok(JSON.stringify(body.messages).includes('THE RULE LINE'), 'the rule sits in the turn\'s note blocks');
  const none = await pccRun([started, { type: 'tool', name: 'wait', arguments: '' }, { type: 'completed' }], false);
  assert.ok(none.err instanceof Error, 'without tools a tool line is not a legal stream state'); assert.equal(none.bodies.at(-1)!.tools, undefined);
  const textless = await pccRun([started, { type: 'completed' }], true);
  assert.ok(textless.err instanceof Error, 'no text and no call is still no answer');
  const withText = await pccRun([started, { type: 'text', text: 'It is raining.' }, { type: 'completed' }], true);
  assert.equal(withText.out, 'It is raining.'); assert.equal(withText.got.length, 0);
});

await provesAsync({ ...C, id: 'v6887.s2.t2.cloud_pro_never_sends_tools', sourceRef: "qwenResponder.ts turnTools = pcc && !pro" }, async () => {
  const r = await pccRun([{ type: 'started', identity: CLOUD_PRO_IDENTITY }, { type: 'text', text: 'Light rain.' }, { type: 'completed' }], true, 'cloud-pro');
  assert.equal(r.out, 'Light rain.'); assert.equal(r.bodies.at(-1)!.tools, undefined, 'no tools field'); assert.ok(!JSON.stringify(r.bodies.at(-1)).includes('THE RULE LINE'), 'no rule either'); assert.equal(r.got.length, 0);
});

finishEvidenceSuite('v6.8.8.7 s2 Gate T: the deep brain\'s tools (settings, runDeepTool, the deep seat, the responder)');
