// v6.8.8.8 session 10, Gate A: in_app goes whole to the deep brain (A1), a draft must be whole (A2), the timer retry broadened (A3),
// the window read afresh at each engine's seam (A4), a look-up that found nothing answered plainly (A5), "&" folded (A7).
// Real: router/commandRead.ts readCommand/commandOutcome/commandTools over stand-in readers (Apple's model is the stand-in), the
// private cloud's fetch body and the paid transport's body (the rig of s9A Gate D), turn/deepTools.ts runDeepTool over a stub seat,
// mac/musicLibrary.ts. Made-up sentences and names; a fixed made-up clock (2030-01-09 09:00 local), never today. No Mac, no model, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createDeepSeat, saveDeepBrain, CLOUD_PRO_HANDOFF_TOKEN, CLOUD_PRO_BRIDGE_LINE, PCC_HANDOFF_WORK_ID, PCC_HANDOFF_THINKING, CLOUD_PRO_WORK_ID, isHandOff, cloudProCannotLine, loadDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { resetDeepChoiceForTests } from '../../src/utils/tai/brains/deepChoice';
import { cloudProGenerate, cloudProReadiness, resetCloudProForTests, CLOUD_PRO_SHORTCUT } from '../../src/utils/tai/brains/cloudPro';
import { paidGenerate, paidReadiness, paidName, draftFor, setPaidChoice as choosePaidModel, setPaidKeysForTests, resetPaidBrainForTests, type PaidEngines } from '../../src/utils/tai/brains/paidBrain';
import { withheldOf, setPaidMaySee, setAllPaidSight, paidMaySee } from '../../src/utils/tai/brains/paidSight';
import { setPccAccountTransportForTests, resetPccAccountForTests, invalidatePccAccount } from '../../src/utils/tai/brains/pccAccount';
import { createTypedRouter, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { setArrangementForRun } from '../../src/utils/tai/router/intents';
import { createQwenResponder, PCC_IDENTITY } from '../../src/utils/tai/qwenResponder';
// v6.9.1 s1 (rule 19): the window read is an action of the one list's mac_hands; the realtime voices keep on_this_mac.
import { spineTools, LOOK_UP_RULE } from '../../src/utils/tai/turn/tools';
import { offeredActions } from '../../src/utils/tai/turn/spine';
import { runDeepTool } from '../../src/utils/tai/turn/deepTools';
import type { WindowRead } from '../../src/utils/tai/hands/appHands';
import { runRefusal, SHORTCUT_LIMITS, ShortcutRunError, type ShortcutRunResult, type runShortcut } from '../../src/utils/tai/senses/shortcuts';
import { currentWork } from '../../src/utils/tai/hands/events';
import { newTaiSession, reduceTaiSession, type TaiSessionV1, type TaiSessionEvent, type TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { accountOf } from '../../scripts/locai-pcc-account.mjs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const T0 = Date.UTC(2031, 5, 9, 15, 0, 0);   // a made-up fixed afternoon (never today)
const PRO_ANSWER = 'A gentle cut near 300 Hz on the pads clears room for the voice; then check the bass and the kick do not share a note.';
const PCC_ANSWER = 'A cut near 300 Hz usually helps.';
const PAID_ANSWER = 'The paid brain says: thin out the low mids.';
const Q_PLAIN = 'Why does my mix sound muddy when the pads come in?', Q_TOOL = 'What is twelve times seven?', Q_SCREEN = "What's on the page in front of me?";

/* ── the launcher's account: its own accountOf over the rows each call logs ── */
let now = T0;
const rows: Array<Record<string, unknown>> = [];
const logRow = (r: { ok: boolean; route: 'pcc' | 'cloud-pro'; limit?: boolean; code?: string | null; conversation?: string }) => {
  rows.push({ at: now, ok: r.ok, httpStatus: null, via: r.route === 'cloud-pro' ? 'shortcut' : 'fm-serve', purpose: 'turn', route: r.route, limit: r.ok === false && r.limit === true, ...(r.code ? { code: r.code } : {}), override: false, conversation: r.conversation });
  invalidatePccAccount();
};
setPccAccountTransportForTests((async (url: string) => String(url).endsWith('/tai/pcc/account') ? new Response(JSON.stringify(accountOf(rows, now))) : new Response('{}', { status: 404 })) as unknown as typeof fetch);

/* ── Cloud Pro's seam: the body its generate receives (captured), then the shortcut run with the real gate ── */
const runResult = (o: Partial<ShortcutRunResult>): ShortcutRunResult => ({ name: CLOUD_PRO_SHORTCUT, outcome: 'ok', text: PRO_ANSWER, exitCode: 0, ms: 5, outputBytes: PRO_ANSWER.length, outputKind: 'text', stderr: '', heartbeats: 0, killed: false, receipt: null, ...o });
const proBodies: Array<Record<string, any>> = [];
const runs: Array<{ text: string }> = [];
let proMode: 'answer' | 'quota' = 'answer', proText = PRO_ANSWER;
const run = (async (name: string, text: string | null, opts: Parameters<typeof runShortcut>[2]) => {
  const refused = runRefusal(name, opts.auth, now, text); if (refused) throw new Error(`the run gate refused it: ${refused}`);
  if (text != null && [...text].length > SHORTCUT_LIMITS.maxInputChars) throw new Error('over the shortcut\'s input bound');
  runs.push({ text: text ?? '' });
  if (proMode === 'quota') throw new ShortcutRunError('nonzero-exit', 'The shortcut failed', runResult({ outcome: 'nonzero-exit', text: null, exitCode: 1, stderr: 'Error: daily limit reached' }));
  return runResult({ text: proText, outputBytes: proText.length });
}) as typeof runShortcut;
let listed: string[] = [CLOUD_PRO_SHORTCUT];
const list = async () => ({ names: listed, folderMissing: false, ms: 1 });

/* ── the private cloud's launcher: /status ready; /generate captures the body, the stage's work line, and answers from the script ── */
const bodies: Array<Record<string, any>> = [];
const workAtPcc: Array<{ id: string; caption: string } | null> = [];
let script: Array<'tool' | 'text'> = [];
const nd = (id: string, ...lines: Array<Record<string, unknown>>) => lines.map(l => JSON.stringify({ requestId: id, ...l })).join('\n') + '\n';
const pccFetch = (async (url: string, init?: RequestInit) => {
  if (String(url).endsWith('/status')) return new Response(JSON.stringify({ state: 'ready', pccCheck: { available: true } }));
  const body = JSON.parse(String(init?.body)); bodies.push(body); const w = currentWork(); workAtPcc.push(w ? { id: w.id, caption: w.caption } : null); logRow({ ok: true, route: 'pcc' });
  const next = script.shift() ?? 'text';
  return new Response(next === 'tool' ? nd(body.requestId, { type: 'started', identity: PCC_IDENTITY }, { type: 'tool', id: `call_${bodies.length}`, name: 'calculate', arguments: JSON.stringify({ expression: '12 * 7' }) }, { type: 'completed' })
    : nd(body.requestId, { type: 'started', identity: PCC_IDENTITY }, { type: 'text', text: PCC_ANSWER }, { type: 'completed' }), { status: 200 });
}) as unknown as typeof fetch;

/* ── the paid engine's seam: it captures what it is handed (tools with descriptions) and answers text ── */
const paidRequests: Array<{ tools: Array<{ name: string; description?: string }> }> = [];
const engines: PaidEngines = { claude: (async (_k: string, _t: unknown, opts: { clientTools?: Array<{ name: string; description?: string }> }, onChunk: (t: string) => void) => { paidRequests.push({ tools: (opts.clientTools ?? []).map(t => ({ name: t.name, description: t.description })) }); onChunk(PAID_ANSWER); }) as never };

function app(o: { commandFirst?: (text: string) => unknown } = {}) {
  setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
  const pcc = createQwenResponder({ transport: 'pcc', fetchImpl: pccFetch, pollMs: 1 } as never);
  const paid = createQwenResponder({ transport: 'paid', paid: { generate: (body, signal, onReceipt) => paidGenerate(body as never, signal, engines, onReceipt), readiness: paidReadiness } } as never);
  const cloudPro = createQwenResponder({ transport: 'cloud-pro', cloudPro: {
    generate: (body: { requestId: string; messages: Array<{ role: string; content: string }> }, signal?: AbortSignal) => { proBodies.push(JSON.parse(JSON.stringify(body))); return cloudProGenerate(body, signal, { run, log: (ok, limit, code, conversation) => logRow({ ok, route: 'cloud-pro', limit, code, conversation }) }); },
    readiness: () => cloudProReadiness({ fresh: true, list }) } } as never);
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async () => { throw new Error('Qwen is never the seat here'); } } as unknown as TaiResponder;
  // host.ts's own tool list for each brain (s9A D3: the paid brain's screen is the desk switch alone)
  const seat = createDeepSeat({ pcc, qwen, paid, cloudPro, setting: () => loadDeepBrain(), tools: () => true, cloudAllowed: () => true, limit: async () => null, fallback: () => 'cloud-pro-ask',
    paidState: (c) => { const r = paidReadiness(); return { chosen: !!paidName(), name: paidName(), ready: r.ready, ...(r.ready ? {} : { why: r.why }), withheld: withheldOf(c.readFrom)?.words ?? null }; },
    cloudProState: () => cloudProReadiness({ fresh: true, list }), toolList: (_c, brain) => spineTools({ screen: brain !== 'paid' || paidMaySee('desk') }) });
  const decide: Decide = (async () => ({ values: {}, ms: 1 })) as unknown as Decide, facts: Facts = (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts;
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {},
    respond: async () => { throw new Error('Apple is never asked under deep brain first'); } };
  return createHybridBrain({ qwen: seat as never, apple: apple as never, route: createTypedRouter({ decide, facts, rules: async () => ({ rules: [] }) as never, record: () => {} }), hub: null,
    localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0, deepFirstReady: async () => true,
    commandFirst: (async (text: string) => o.commandFirst?.(text) ?? null) as never,
    errand: { follows: () => false, revise: async () => null, start: async () => 'unused' }, errandArmed: () => false } as never) as unknown as TaiResponder;
}

type Seen = { reply: string; said: string[]; turn: Extract<TaiTurnV1, { role: 'assistant' }>; route: Record<string, any>; bodies: number; runs: number; pccCalls: number; proCalls: number };
async function converse(a: TaiResponder, says: readonly string[]): Promise<Seen[]> {
  await a.prepare!(new AbortController().signal);
  let s: TaiSessionV1 = newTaiSession({ sessionId: 's-d', mode: 'qwen-text', at: now });
  const fold = (e: Omit<TaiSessionEvent, 'epoch'>) => { s = reduceTaiSession(s, { ...e, epoch: s.epoch } as TaiSessionEvent); };
  fold({ type: 'session.connected', at: now });
  const out: Seen[] = [];
  for (let n = 0; n < says.length; n++) {
    now += 60_000;
    const b0 = bodies.length, r0 = runs.length, p0 = rows.filter(r => r.route === 'pcc').length, c0 = rows.filter(r => r.route === 'cloud-pro').length, said: string[] = [];
    const turnId = `u${n + 1}`, responseId = `r${n + 1}`;
    fold({ type: 'user.typed', at: now, turnId, text: says[n]! });
    fold({ type: 'response.started', at: now, responseId, source: 'qwen-local', speechSource: 'none' });
    const reply = await a.respond(says[n]!, { turnIndex: n + 1, origin: 'typed', currentTurnId: turnId, sessionId: 's-d', history: s.turns, signal: new AbortController().signal,
      onText: (delta: string) => { said.push(delta); fold({ type: 'response.generated', at: now, responseId, text: delta, cumulative: false }); },
      onRoute: (route: Record<string, unknown>) => fold({ type: 'response.route', at: now, responseId, route: route as never }) } as unknown as TaiResponderContext);
    fold({ type: 'response.completed', at: now, responseId, audible: false });
    const turn = s.turns.filter((t): t is Extract<TaiTurnV1, { role: 'assistant' }> => t.role === 'assistant').at(-1)!;
    out.push({ reply, said, turn, route: (turn.route ?? {}) as Record<string, any>, bodies: bodies.length - b0, runs: runs.length - r0, pccCalls: rows.filter(r => r.route === 'pcc').length - p0, proCalls: rows.filter(r => r.route === 'cloud-pro').length - c0 });
  }
  return out;
}
function fresh(choice: 'pcc' | 'cloud-pro', paidOn = false) {
  rows.length = 0; bodies.length = 0; runs.length = 0; proBodies.length = 0; paidRequests.length = 0; workAtPcc.length = 0; script = []; proMode = 'answer'; proText = PRO_ANSWER; listed = [CLOUD_PRO_SHORTCUT];
  resetDeepChoiceForTests(); resetCloudProForTests(); resetPccAccountForTests(); resetPaidBrainForTests(); setAllPaidSight(false); setArrangementForRun(null);
  saveDeepBrain(choice);
  if (paidOn) { setPaidKeysForTests(() => 'made-up-key'); setPaidChoice(draftFor('anthropic')); }
}
const toolsOf = (b: Record<string, any>): Array<{ function: { name: string; description?: string } }> => (Array.isArray(b.tools) ? b.tools : []);
const lookUpsIn = (b: unknown): string[] => { const found: string[] = []; const walk = (v: any) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') { if ((v.name === 'look_up' || v.function?.name === 'look_up')) found.push(String(v.description ?? v.function?.description)); Object.values(v).forEach(walk); } }; walk(b); return found; };
import { commandTools, commandOutcome, readCommand, checkedLine, IN_APP_ACTS, KIND_COVERS, resetCommandKindsForTests, type CommandAsk, type CommandAskTools, type CommandReading } from '../../src/utils/tai/router/commandRead';
import { appleToolDeclsProblem } from '../../scripts/tai-native/apple-tool-limits.mjs';
import { WINDOW_FRESH_LINE } from '../../src/utils/tai/turn/tools';
import { ON_THIS_MAC_TOOL, ON_THIS_MAC_NO_SCREEN, WINDOW_FRESH_LINE as REALTIME_FRESH_LINE } from '../../src/utils/tai/brains/realtimeDeclarations';
import { UNREAD_LINE } from '../../src/utils/tai/turn/deepTools';
import { sentenceWords, playCandidates } from '../../src/utils/tai/mac/musicLibrary';
import { nameFold } from '../../scripts/tai-native/music-library.mjs';
import type { DeepToolCall, DeepToolDeps } from '../../src/utils/tai/turn/deepTools';
// v6.8.8.10 s5 (Z0.2, rule 19): the paid brain answers only while his Paid brain permission is on, so every choice here is made with it on.
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
const setPaidChoice: typeof choosePaidModel = c => { setPaidBrainAllowed(true); choosePaidModel(c); };

const TODAY = () => new Date(2030, 0, 9, 9, 0);   // a made-up fixed morning
const yes: CommandAsk = async () => ({ values: { act: true }, ms: 1 });
type Call = { name: string; arguments: Record<string, unknown> };
const reads = (calls: Call[], seen: string[][] = []): CommandAskTools => (async (_i: string, tools: Array<{ name: string }>) => { seen.push(tools.map(t => t.name)); return { calls, ms: 2, order: 'model' as const }; }) as unknown as CommandAskTools;
const readOf = (said: string, calls: Call[], choices: Record<string, unknown> = {}, seen: string[][] = []) => readCommand(said, { candidate: 'simple', ask: yes, askTools: reads(calls, seen), choices: { today: TODAY, appFound: () => true, ...choices } });

/* ───────────────────────── A1 ───────────────────────── */
proves({ ...C, id: 'v6888.s10.a1.commandTools_names_in_app_with_one_act_enum_and_the_apple_tool_limits_hold', sourceRef: 'router/commandRead.ts commandTools, fieldsOf in_app, KIND_COVERS' }, () => {
  const tools = commandTools({ shortcuts: ['Made Up'] });
  assert.ok(tools.some(t => t.name === 'in_app'), `in_app is a tool (${tools.map(t => t.name).join(', ')})`);
  const t = tools.find(x => x.name === 'in_app')!;
  // v6.8.8.9 s9 (0.3), rule 19: in_app also carries the app he names (optional, a string); the act enum is still first and still one.
  assert.deepEqual(t.fields.map(f => f.name), ['act', 'app']); assert.equal(t.fields[0]!.name, 'act'); assert.equal(t.fields[0]!.kind, 'enum'); assert.deepEqual([t.fields[1]!.kind, t.fields[1]!.optional], ['string', true]); assert.deepEqual(t.fields[0]!.choices, [...IN_APP_ACTS]); assert.deepEqual([...IN_APP_ACTS], ['type', 'read', 'press']);
  assert.equal(appleToolDeclsProblem(commandTools({ shortcuts: ['Made Up'] })), null);
  assert.equal(appleToolDeclsProblem(commandTools({})), null);
  assert.deepEqual(KIND_COVERS.in_app, []);
});
await provesAsync({ ...C, id: 'v6888.s10.a1.in_app_alone_or_beside_an_open_runs_nothing_and_names_no_tried_line', sourceRef: 'router/commandRead.ts readCommand readWith (in_app)' }, async () => {
  const said = 'Type session 9 works in text edit.';
  const both = await readOf(said, [{ name: 'open', arguments: { which: 'app', target: 'text edit', browser: 'default' } }, { name: 'in_app', arguments: { act: 'type' } }]);
  assert.deepEqual(both.commands, [], 'nothing runs, even the open beside it'); assert.equal(both.tried, null); assert.equal(both.trace.why, 'in an app: the deep brain acts in his apps');
  const alone = await readOf(said, [{ name: 'in_app', arguments: { act: 'type' } }]);
  assert.deepEqual(alone.commands, []); assert.equal(alone.tried, null); assert.equal(alone.trace.why, 'in an app: the deep brain acts in his apps');
  const first = await readOf(said, [{ name: 'in_app', arguments: { act: 'read' } }, { name: 'open', arguments: { which: 'app', target: 'text edit', browser: 'default' } }]);
  assert.deepEqual(first.commands, []); assert.equal(first.tried, null);
});

/* ───────────────────────── A2 ───────────────────────── */
await provesAsync({ ...C, id: 'v6888.s10.a2.an_event_or_reminder_is_a_command_only_when_its_draft_is_whole_and_a_refusal_runs_the_whole_batch_none', sourceRef: 'router/commandRead.ts commandOutcome, settle (draft:); senses/calendarDraft.ts draftCalendarEvent; senses/reminderDraft.ts draftReminder' }, async () => {
  const said = 'Type session 9 works in text edit.';
  const calls: Call[] = [{ name: 'open', arguments: { which: 'app', target: 'text edit', browser: 'default' } }, { name: 'add', arguments: { what: 'event' } }];
  const r = await readOf(said, calls);
  assert.deepEqual(r.commands, [], 'all or nothing: the open is not run either'); assert.ok(r.trace.why?.startsWith('draft:'), String(r.trace.why));
  // v6.8.8.10 s1 (0.1), rule 19: a sentence that names no event is not told to the deep brain as one (tried null).
  assert.equal(r.tried, null); assert.match(r.trace.why!, /^draft: the event's draft read no title, day or time, and he names no event$/, 'F5a (s10Z): the draft read none of a title, a day or a time');
  const ev = await readOf('Add Dentist on Friday at 3 PM', [{ name: 'add', arguments: { what: 'event' } }]);
  assert.deepEqual(ev.commands.map(c => c.kind), ['add_event'], String(ev.trace.why));
  const day = await readOf('Remind me tomorrow.', [{ name: 'add', arguments: { what: 'reminder' } }]);
  assert.deepEqual(day.commands.map(c => c.kind), ['add_reminder'], 'F5a (s10Z): a day alone is read, so the reminder stays on this Mac and her line asks for the rest');
  const bare = await readOf('Remind me.', [{ name: 'add', arguments: { what: 'reminder' } }]);
  assert.deepEqual(bare.commands, []); assert.match(bare.trace.why ?? '', /^draft: the reminder's draft read no title, day or time$/); assert.ok(bare.tried?.includes('reminder'));
  const ok = await readOf('Remind me to pack tomorrow at 8 p.m.', [{ name: 'add', arguments: { what: 'reminder' } }]);
  assert.deepEqual(ok.commands.map(c => c.kind), ['add_reminder'], String(ok.trace.why));
});
proves({ ...C, id: 'v6888.s10.a2.commandOutcome_reads_the_draft_against_the_day_it_is_given', sourceRef: 'router/commandRead.ts commandOutcome(r, said, today)' }, () => {
  const ev: CommandReading = { kind: 'calendar_event' }, rem: CommandReading = { kind: 'reminder' };
  assert.equal(commandOutcome(ev, 'Add Dentist on Friday at 3 PM', TODAY()).command?.kind, 'add_event');
  assert.equal(commandOutcome(ev, 'Type session 9 works in text edit.', TODAY()).command, null);
  assert.match(commandOutcome(ev, 'Type session 9 works in text edit.', TODAY()).why ?? '', /^the event's draft read no title, day or time, and he names no event$/);   // v6.8.8.10 s1 (0.1), rule 19
  assert.equal(commandOutcome(rem, 'Remind me to pack tomorrow at 8 p.m.', TODAY()).command?.kind, 'add_reminder');
  assert.equal(commandOutcome(rem, 'Remind me tomorrow.', TODAY()).command?.kind, 'add_reminder', 'F5a (s10Z): a day alone stands');
  assert.match(commandOutcome(rem, 'Remind me.', TODAY()).why ?? '', /^the reminder's draft read no title, day or time$/);
});

/* ───────────────────────── A3 ───────────────────────── */
await provesAsync({ ...C, id: 'v6888.s10.a3.a_timer_that_gave_no_command_with_a_clock_time_in_his_sentence_is_asked_again_without_the_timer_tool', sourceRef: 'router/commandRead.ts readCommand (retried: timer-with-clock-time)' }, async () => {
  const seen: string[][] = [];
  const reader: CommandAskTools = (async (_i: string, tools: Array<{ name: string }>) => {
    const names = tools.map(t => t.name); seen.push(names);
    return { calls: names.includes('timer') ? [{ name: 'timer', arguments: { action: 'set', unit: 'hours' } }] : [{ name: 'add', arguments: { what: 'reminder' } }], ms: 2, order: 'model' as const };
  }) as unknown as CommandAskTools;
  const said = 'Remind me to pack tomorrow at 8 p.m.';
  const r = await readCommand(said, { candidate: 'simple', ask: yes, askTools: reader, choices: { today: TODAY } });
  assert.equal(seen.length, 2, 'asked twice'); assert.ok(seen[0]!.includes('timer')); assert.ok(!seen[1]!.includes('timer'), 'the second list has no timer');
  assert.deepEqual(r.commands.map(c => c.kind), ['add_reminder'], String(r.trace.why)); assert.equal(r.trace.retried?.why, 'timer-with-clock-time'); assert.deepEqual(r.trace.retried?.first, ['timer']);
  // an amount out of range is retried too
  seen.length = 0;
  const far = (async (_i: string, tools: Array<{ name: string }>) => { const names = tools.map(t => t.name); seen.push(names); return { calls: names.includes('timer') ? [{ name: 'timer', arguments: { action: 'set', amount: '99999', unit: 'hours' } }] : [{ name: 'add', arguments: { what: 'reminder' } }], ms: 2, order: 'model' as const }; }) as unknown as CommandAskTools;
  const f = await readCommand(said, { candidate: 'simple', ask: yes, askTools: far, choices: { today: TODAY } });
  assert.equal(seen.length, 2); assert.equal(f.trace.retried?.why, 'timer-with-clock-time');
  // a valid timer is asked once
  seen.length = 0;
  const t = await readCommand('Set a timer for 8 hours.', { candidate: 'simple', ask: yes, askTools: reads([{ name: 'timer', arguments: { action: 'set', amount: '8', unit: 'hours' } }], seen), choices: { today: TODAY } });
  assert.equal(seen.length, 1, 'asked once'); assert.deepEqual(t.commands.map(c => c.kind), ['set_timer']); assert.ok(!t.trace.retried);
  // one retry at most: a reader that keeps calling the timer is not asked a third time (the tool is withheld, its call ignored)
  seen.length = 0;
  const stubborn = reads([{ name: 'timer', arguments: { action: 'set', unit: 'hours' } }], seen);
  const s = await readCommand(said, { candidate: 'simple', ask: yes, askTools: stubborn, choices: { today: TODAY } });
  assert.equal(seen.length, 2, 'one retry at most'); assert.deepEqual(s.commands, []);
  // no clock time, no retry
  seen.length = 0;
  const bare = await readCommand('Remind me to stretch', { candidate: 'simple', ask: yes, askTools: reads([{ name: 'timer', arguments: { action: 'set', unit: 'hours' } }], seen), choices: { today: TODAY } });
  assert.equal(seen.length, 1); assert.ok(!bare.trace.retried);
});

/* ───────────────────────── A4 ───────────────────────── */
const descOf = (tools: Array<{ name?: string; description?: string; function?: { name: string; description?: string } }>, name: string) => tools.map(t => ({ name: t.function?.name ?? t.name, description: t.function?.description ?? t.description })).find(t => t.name === name)?.description;
proves({ ...C, id: 'v6888.s10.a4.the_fresh_line_is_on_the_window_tools_and_the_no_screen_list_has_no_read_window_line', sourceRef: 'turn/tools.ts WINDOW_FRESH_LINE, spineTools; brains/realtimeDeclarations.ts ON_THIS_MAC_TOOL, ON_THIS_MAC_NO_SCREEN' }, () => {
  assert.ok(WINDOW_FRESH_LINE.length > 10);
  const mac = (screen: boolean) => descOf(spineTools({ screen }), 'mac_hands')!;
  assert.ok(mac(true).includes(`read_window: read the text in the window in front, or in an app he names, to answer him from it. ${WINDOW_FRESH_LINE}`), 'the read holds the line');
  assert.ok(new RegExp('private_cloud_reads_window: [^\\n]*' + WINDOW_FRESH_LINE.replace(/[.;]/g, '\\$&')).test(mac(false)), 'and so does the private cloud\'s read');
  assert.ok(!/(^|\n)read_window:/.test(mac(false)), 'no read_window line without his screen'); assert.ok(!offeredActions(spineTools({ screen: false }), 'mac_hands').includes('read_window'));
  assert.ok(ON_THIS_MAC_TOOL.function.description.includes(REALTIME_FRESH_LINE), 'the realtime voices\' on_this_mac holds its own'); assert.ok(!/read_window:/.test(ON_THIS_MAC_NO_SCREEN.function.description), 'no read_window line'); assert.ok(!ON_THIS_MAC_NO_SCREEN.function.description.includes(REALTIME_FRESH_LINE));
});
await provesAsync({ ...C, id: 'v6888.s10.a4.the_window_read_descriptions_sent_to_the_private_cloud_and_the_paid_engine_hold_the_fresh_line', sourceRef: 'qwenResponder.ts private cloud body tools; paidBrain.ts paidGenerate clientTools' }, async () => {
  fresh('pcc');
  await converse(app(), [Q_SCREEN]);
  assert.equal(bodies.length, 1);
  const onMac = descOf(toolsOf(bodies[0]!).map(t => t.function), 'mac_hands');
  assert.ok(onMac && onMac.includes(WINDOW_FRESH_LINE) && /\nread_window:/.test(onMac), `the private cloud's mac_hands holds the line (${String(onMac).slice(0, 80)})`);
  fresh('pcc', true); setPaidMaySee('desk', true); setPaidMaySee('hands', false);
  await converse(app(), [Q_SCREEN]);
  const rw = descOf(paidRequests[0]!.tools, 'mac_hands');
  assert.ok(rw && /\nread_window:/.test(rw) && rw.includes(WINDOW_FRESH_LINE), 'the paid engine\'s read_window holds the line');
  fresh('pcc', true); setPaidMaySee('desk', false); setPaidMaySee('hands', true);
  await converse(app(), [Q_SCREEN]);
  const pr = descOf(paidRequests[0]!.tools, 'mac_hands');
  assert.ok(pr && /\nprivate_cloud_reads_window:/.test(pr) && pr.includes(WINDOW_FRESH_LINE), 'the paid engine\'s private_cloud_reads_window holds the line');
  assert.ok(!/\nread_window:/.test(pr!), 'and it is offered no read of his screen');
  setAllPaidSight(false); setPaidChoice(null);
});

/* ───────────────────────── A5 ───────────────────────── */
await provesAsync({ ...C, id: 'v6888.s10.a5.a_look_up_that_found_nothing_hands_the_seat_the_one_plain_line_with_no_page_or_search', sourceRef: 'turn/deepTools.ts runDeepTool look_up (nothing-found, UNREAD_LINE)' }, async () => {
  assert.equal(UNREAD_LINE, 'Answer Ty directly from what you know.'); assert.ok(!/page|search/i.test(UNREAD_LINE));
  const seatCtx: TaiResponderContext[] = [];
  const seat = { source: 'qwen-local', label: 'seat', streaming: true, model: { requested: 's', resolved: 's' }, respond: async (_t: string, c: TaiResponderContext) => { seatCtx.push(c); return 'From what I know: late summer.'; } } as unknown as TaiResponder;
  const context = { sessionId: 's-1', currentTurnId: 't-1', onRoute: () => {}, onText: () => {} } as unknown as TaiResponderContext;
  const deps: DeepToolDeps = { lookUp: (async () => ({ answered: false, text: '', outcome: 'nothing-found' })) as never };
  const call: DeepToolCall = { id: 'c1', name: 'look_up', arguments: JSON.stringify({ query: 'made up plums ripening season' }) };
  const out = await runDeepTool({ text: 'When do the made-up plums ripen?', words: '', calls: [call], context, seat, deps });
  assert.equal(out, 'From what I know: late summer.'); assert.equal(seatCtx.length, 1); assert.equal(seatCtx[0]!.unread, UNREAD_LINE); assert.equal(seatCtx[0]!.turnTools, undefined);
});

/* ───────────────────────── A7 ───────────────────────── */
proves({ ...C, id: 'v6888.s10.a7.an_ampersand_is_the_word_and_so_a_run_of_his_words_has_the_names_fold', sourceRef: 'mac/musicLibrary.ts sentenceWords, playCandidates; music-library.mjs nameFold' }, () => {
  assert.deepEqual(sentenceWords('Play Of Mice & Men'), ['Play', 'Of', 'Mice', 'and', 'Men']);
  assert.deepEqual(sentenceWords('Moss&Lantern'), ['Moss', 'and', 'Lantern']);
  for (const [said, name] of [['Play Of Mice & Men please', 'Of Mice & Men'], ['Play Moss and Lantern', 'Moss & Lantern'], ['play moss & lantern', 'Moss & Lantern']] as const) {
    const cands = playCandidates(said, name);
    assert.ok(cands.some(c => nameFold(c) === nameFold(name)), `a candidate folds as ${name}: ${JSON.stringify(cands)}`);
  }
});

setArrangementForRun(null); setPaidChoice(null); setAllPaidSight(false); resetPaidBrainForTests(); setPccAccountTransportForTests(null); resetPccAccountForTests(); resetDeepChoiceForTests(); resetCloudProForTests(); saveDeepBrain('pcc'); resetCommandKindsForTests();
finishEvidenceSuite('v6.8.8.8 s10 Gate A: in_app whole to the deep brain, a whole draft, the timer retry, the window read afresh, a look-up found nothing, "&" folded');
