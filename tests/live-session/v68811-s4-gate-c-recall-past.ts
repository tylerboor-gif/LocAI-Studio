// v6.8.8.11 session 4, Gate C: recall_past, from who is offered it to what each brain is given back. Real: the launcher memory store (createTaiServices,
// loopback) behind the real memory client; turn/tools.ts; host.ts's own tool lists (the teacher seat hands out the deep seat's list); turn/deepTools.ts
// runDeepTool; memory/recallPast.ts; brains/realtimeTools.ts; the real qwenResponder on each transport. Stand-ins: the model launcher, Cloud Pro's
// shortcut, the paid engine, the seat. Made-up memories; no model, no Mac, no network beyond loopback. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setMemoryTransportForTests, memoryPut, memoryList, memoryUpdateLink, memoryScriptedOpen, memoryScriptedClose, memorySearch } from '../../src/utils/tai/memory/client';
import { recallPast, RECALL_PAST_CHARS, RECALL_FOUND_NOTE, RECALL_EMPTY_NOTE, RECALL_EMPTY_SAID, RECALL_OFF_NOTE, type RecallLane } from '../../src/utils/tai/memory/recallPast';
import { takeRecall } from '../../src/utils/tai/memory/usage';
import { replayStarted, replayEnded } from '../../src/utils/tai/telemetry/replayGate';
// v6.9.1 s1 (rule 19): recall_past is the `memory` tool's action; its words stand in the tool and the Capability Card's memory line, and
// the one rule beside the tools has no line for it.
import { spineTools, SPINE_RULE, TOOL_ACT } from '../../src/utils/tai/turn/tools';
import { offersOperation } from '../../src/utils/tai/turn/spine';
import { governorAdviceTools } from '../../src/utils/tai/capabilities/governorAdvice';
import { MAX_TOOLS, MAX_TOOLS_CHARS } from '../../scripts/locai-pcc-service.mjs';
import { REALTIME_TOOL_MAX, realtimeToolsProblem } from '../../scripts/tai-native/realtime-tools.mjs';
import { realtimeToolList, runRealtimeTool, type RealtimeToolSources } from '../../src/utils/tai/brains/realtimeTools';
import { runDeepTool } from '../../src/utils/tai/turn/deepTools';
import { createTaiController } from '../../src/utils/tai/host';
import { teacherSeat } from '../../src/utils/tai/teacher/seat';
import { createQwenResponder, PCC_IDENTITY } from '../../src/utils/tai/qwenResponder';
import { CLOUD_PRO_IDENTITY } from '../../src/utils/tai/brains/cloudPro';
import { PCC_DEEP_MANIFEST } from '../../src/utils/tai/brains/manifests';
import { setQwenTools, releaseKeptLocalWorker } from '../../src/utils/tai/brains/localSeat';
import { saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { paidModelOf } from '../../src/utils/tai/brains/paidChoice';
import { paidReadiness, setPaidChoice, setPaidKeysForTests, resetPaidBrainForTests } from '../../src/utils/tai/brains/paidBrain';
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
import { setPaidMaySee } from '../../src/utils/tai/brains/paidSight';
import { loadTaiBehavior } from '../../src/utils/tai/behaviorPrefs';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type Body = Record<string, any>;

const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => (k === 'LOCAI_TAI_NATIVE_FIXTURE' ? '1' : undefined), platform: 'linux' });
const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
const port = (server.address() as { port: number }).port;
const realFetch = globalThis.fetch;
let searches = 0;
const toLauncher = ((input: string, init?: RequestInit) => { if (String(input).includes('/memory/search')) searches++; return realFetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init); }) as typeof fetch;
setNativeTransportForTests(toLauncher); setMemoryTransportForTests(toLauncher);
globalThis.fetch = (async (u: unknown, i?: RequestInit) => (String(u).startsWith('/launcher/tai/memory/') ? toLauncher(String(u), i) : Response.json({ ok: false }, { status: 404 }))) as typeof fetch;
const names = (tools: unknown) => ((tools ?? []) as Array<{ function: { name: string } }>).map(t => t.function.name);

const put = async (text: string, o: Body = {}, by: 'owner' | 'tai' | 'noticer' = 'owner') => (await memoryPut({ text, kind: 'fact', source: 'owner', sourceRefs: [], ...o } as never, { by: by as never })).memory;
const DAY = 86_400_000, BASE = Date.now() - 40 * DAY;
const episode = async (id: string, days: number, text: string, o: Body = {}) => {
  const r = tai.memory() as unknown as { put: (m: Body, o: Body) => { memory: { id: string; createdAt: number } } };
  return r.put({ text, kind: 'episode', source: 'tai-noticed', createdAt: BASE + days * DAY, sourceRefs: [`transcript:${id}`, 'restricted:none'], importKey: `episode:${id}`, ...o }, { by: 'noticer' }).memory;
};

/* ── what she knows ── */
const speakers = await put('Mackie Thump speakers sit on the studio stands.', { subject: 'studio speakers', labels: ['studio', 'monitors'] });
const hangar = await put('The zeppelin model hangs in the hangar corner.', { labels: ['zeppelin', 'hangar'] });
const health = await put('The zeppelin crew doctor changed the medication to mornings.', { subject: 'PRIVATE-HEALTH-TITLE', category: 'health', labels: ['zeppelin', 'hangar'] });
const money = await put('The zeppelin rental is $400 from the savings.', { subject: 'PRIVATE-MONEY-TITLE', category: 'money', labels: ['zeppelin', 'hangar'] });
const mail = await put('The zeppelin parcel ships from Lisbon.', { subject: 'PRIVATE-MAIL-TITLE', sourceRefs: ['mail:x'], labels: ['zeppelin', 'hangar'] });
await episode('plain', 1, 'Sketched the zeppelin paint scheme in silver and blue.', { labels: ['zeppelin'] });
await episode('private', 2, 'SECRET-EPISODE zeppelin quote read from a private letter.', { labels: ['zeppelin'], sourceRefs: ['transcript:private', 'restricted:session'] });
for (const other of [health, money, mail]) await memoryUpdateLink('add', hangar.id, other.id);

interface Run { out: string; spoken: string; routes: Body[]; asked: TaiResponderContext[] }
async function call(args: Body, o: { said?: string; lane?: RecallLane; say?: string; turnId?: string; replay?: boolean } = {}): Promise<Run> {
  const r: Run = { out: '', spoken: '', routes: [], asked: [] };
  const seat = { respond: async (_t: string, c: TaiResponderContext) => { r.asked.push(c); return o.say ?? 'Here it is.'; } } as unknown as TaiResponder;
  r.out = await runDeepTool({ text: o.said ?? 'Look that up.', words: '', calls: [{ id: 'c1', name: 'recall_past', arguments: JSON.stringify(args) }], seat, ...(o.lane ? { lane: o.lane } : {}),
    context: { turnIndex: 1, currentTurnId: o.turnId ?? 't', sessionId: 's', history: [], signal: new AbortController().signal, onText: (t: string) => { r.spoken += t; }, onRoute: (x: Body) => { r.routes.push(x); } } as unknown as TaiResponderContext,
    deps: o.replay === undefined ? {} : { replay: () => o.replay! } });
  return r;
}
const deepTool = (r: Run) => r.routes.filter(x => x.deepTool).at(-1)!.deepTool;
const data = (r: Run) => String(r.asked[0]!.hostData?.text ?? '');
const noMemoryWords = (r: Run) => assert.doesNotMatch(JSON.stringify(r.routes), /zeppelin|hangar|mackie|speakers|silver|doctor|parcel|PRIVATE|SECRET/i);
const foundAsData = (r: Run) => {
  assert.equal(r.asked.length, 1); assert.equal(r.asked[0]!.hostRead, RECALL_FOUND_NOTE); assert.ok(data(r).length <= RECALL_PAST_CHARS);
  assert.equal(deepTool(r).ran, 'recall_past'); assert.equal(deepTool(r).outcome, 'found'); assert.equal(deepTool(r).count, data(r).split('\n').length - 1);
  noMemoryWords(r);
};

/* ───────── the call ───────── */
await provesAsync({ ...C, id: 'v68811.s4.c.a_query_a_label_and_each_scope_come_back_as_labelled_data_and_the_route_keeps_only_a_count', sourceRef: 'turn/deepTools.ts runDeepTool (recall_past); memory/recallPast.ts' }, async () => {
  assert.equal(TOOL_ACT.recall_past, 'answer');
  const q = await call({ query: 'zeppelin paint scheme' }); foundAsData(q);
  assert.match(data(q), /- Conversation on [A-Z][a-z]+day, [A-Z][a-z]+ \d{1,2}[^\n]*paint scheme[^\n]*#zeppelin/);
  assert.match(data(q), /- Memory: [^\n]*hangar corner[^\n]*#zeppelin #hangar/);
  const l = await call({ label: '#studio' }); foundAsData(l); assert.match(data(l), /Mackie Thump speakers[^\n]*#studio #monitors/); assert.doesNotMatch(data(l), /zeppelin/);
  await memoryUpdateLink('add', hangar.id, speakers.id);
  const linked = await call({ query: 'hangar corner' }); foundAsData(linked); assert.match(data(linked), /hangar corner[^\n]*\[linked: [^\]]*studio speakers/);
  const chats = await call({ query: 'zeppelin', scope: 'conversations' }); foundAsData(chats); assert.doesNotMatch(data(chats), /- Memory:/); assert.match(data(chats), /- Conversation on/);
  const facts = await call({ query: 'zeppelin', scope: 'facts' }); foundAsData(facts); assert.doesNotMatch(data(facts), /- Conversation on/); assert.match(data(facts), /- Memory:/);
  const all = await call({ query: 'zeppelin', scope: 'all' }); foundAsData(all); assert.match(data(all), /- Memory:/); assert.match(data(all), /- Conversation on/);
  const unknown = await call({ query: 'Mackie speakers', label: 'no-such-topic' }); foundAsData(unknown); assert.match(data(unknown), /Mackie Thump/);
});

await provesAsync({ ...C, id: 'v68811.s4.c.a_long_find_is_held_to_2400_characters_in_whole_lines', sourceRef: 'memory/recallPast.ts RECALL_PAST_CHARS' }, async () => {
  for (let i = 0; i < 12; i++) await put(`Number ${i} walrus entry: ${`walrus detail ${i} goes on and on. `.repeat(12)}done-${i}`, { labels: ['walrus'] });
  const r = await call({ label: 'walrus' }); foundAsData(r);
  assert.ok(data(r).length > 1200);
  for (const line of data(r).split('\n').slice(1)) assert.match(line, /^- Memory: .*#walrus\)/);
});

await provesAsync({ ...C, id: 'v68811.s4.c.nothing_found_is_said_as_nothing_found', sourceRef: 'turn/deepTools.ts runDeepTool (recall_past empty)' }, async () => {
  const r = await call({ query: 'quixotic' }, { say: '' });
  assert.equal(deepTool(r).outcome, 'empty'); assert.equal(deepTool(r).count, 0); assert.equal(r.asked[0]!.tried, RECALL_EMPTY_NOTE); assert.equal(r.asked[0]!.hostData, undefined);
  assert.equal(r.out, RECALL_EMPTY_SAID); assert.equal(r.spoken, RECALL_EMPTY_SAID);
});

await provesAsync({ ...C, id: 'v68811.s4.c.what_did_we_talk_about_last_time_gets_the_newest_conversations_and_says_so', sourceRef: 'memory/recallPast.ts (recent)' }, async () => {
  const r = await call({ scope: 'conversations' }, { said: 'what did we talk about last time?' }); foundAsData(r);
  const lines = data(r).split('\n');
  assert.equal(lines[0], '[Your newest conversations with Ty; none was found by these words]');
  assert.match(lines[1]!, /SECRET-EPISODE/, 'newest first'); assert.match(lines[2]!, /paint scheme/);
});

await provesAsync({ ...C, id: 'v68811.s4.c.what_it_found_joins_the_turns_recall', sourceRef: 'memory/recallPast.ts addRecall; memory/usage.ts takeRecall' }, async () => {
  foundAsData(await call({ query: 'hangar corner', scope: 'facts' }, { turnId: 'turn-used' }));
  const got = takeRecall('turn-used')!;
  assert.ok(got.items.some(i => i.id === hangar.id && i.text === hangar.text));
});

/* ───────── privacy ───────── */
const everything = async (lane: RecallLane) => {
  const out: string[] = [];
  for (const a of [{ label: 'zeppelin' }, { query: 'zeppelin' }, { query: 'zeppelin', scope: 'conversations' }, { query: 'zeppelin hangar doctor parcel rental', scope: 'facts' }]) {
    const r = await recallPast(a, { said: 'zeppelin', lane, replay: false }); assert.equal(r.outcome, 'found', `${lane} ${JSON.stringify(a)}`); out.push(r.text);
  }
  return out.join('\n');
};
await provesAsync({ ...C, id: 'v68811.s4.c.each_lane_is_given_only_what_it_may_have_linked_titles_included', sourceRef: 'memory/recallPast.ts recallAllowed; scripts/tai-store/memory.mjs search (titles)' }, async () => {
  localStorage.clear(); setPaidMaySee('memory', false);
  const before = searches, off = await recallPast({ label: 'zeppelin' }, { said: 'zeppelin', lane: 'paid', replay: false });
  assert.deepEqual(off, { outcome: 'refused-off', count: 0, text: '' }); assert.equal(searches, before, 'the store is never asked');
  setPaidMaySee('memory', true);
  const paid = await everything('paid');
  assert.match(paid, /hangar corner/); assert.match(paid, /paint scheme/);
  assert.doesNotMatch(paid, /doctor|medication|\$400|savings|parcel|Lisbon|SECRET|PRIVATE/);
  const pcc = await everything('pcc');
  assert.match(pcc, /doctor/); assert.match(pcc, /\$400/); assert.doesNotMatch(pcc, /parcel|Lisbon|SECRET|PRIVATE-MAIL/);
  const local = await everything('local');
  for (const want of [/doctor/, /\$400/, /parcel/, /SECRET-EPISODE/, /hangar corner/]) assert.match(local, want);
});

await provesAsync({ ...C, id: 'v68811.s4.c.a_realtime_voice_is_the_paid_lane_and_is_refused_once_memory_is_switched_off', sourceRef: 'brains/realtimeTools.ts runRealtimeTool (lane paid)' }, async () => {
  localStorage.clear(); setPaidMaySee('memory', true);
  const run = () => runRealtimeTool({ id: 'rt', name: 'recall_past', args: { label: 'zeppelin' } }, { offered: ['recall_past'], text: 'zeppelin?', turnId: 'rt-turn' });
  const on = await run();
  assert.equal(on.ok, true); assert.equal(on.outcome, 'found'); assert.ok(on.output.includes(RECALL_FOUND_NOTE) && on.output.includes('hangar corner'));
  assert.doesNotMatch(on.output, /doctor|\$400|parcel|SECRET|PRIVATE/); assert.doesNotMatch(JSON.stringify(on.route), /zeppelin|hangar/);
  setPaidMaySee('memory', false);
  const before = searches, off = await run();
  assert.equal(searches, before); assert.equal(off.ok, false); assert.equal(off.outcome, 'refused-off'); assert.equal(off.output, RECALL_OFF_NOTE);
});

/* ───────── a replay sees only what it kept ───────── */
async function inReplay(f: () => Promise<void>) {
  replayStarted(); const w = await memoryScriptedOpen('replay');
  try { await f(); } finally { await memoryScriptedClose(w.id); replayEnded(); }
}
const keptIn = (text: string, labels: string[]) => put(text, { source: 'tai-learned', labels }, 'tai');

await provesAsync({ ...C, id: 'v68811.s4.c.in_a_replay_only_what_the_replay_kept_comes_back', sourceRef: 'turn/deepTools.ts (replayRunning); scripts/tai-store/memory.mjs search (replay)' }, async () => {
  await inReplay(async () => {
    const kept = await keptIn('Zeppelin rehearsal note: the green kettle is the replay keep.', ['zeppelin']);
    assert.ok(kept?.id);
    for (const a of [{ query: 'zeppelin rehearsal note green kettle' }, { label: 'zeppelin' }]) {
      const r = await call(a); foundAsData(r);
      assert.match(data(r), /green kettle/); assert.equal(data(r).split('\n').length, 2, data(r));
    }
    for (const a of [{ scope: 'conversations' }, { query: 'Mackie speakers' }, { label: 'studio' }]) {
      const r = await call(a, { said: 'what did we talk about last time?' });
      assert.doesNotMatch(data(r), /Mackie|hangar corner|paint scheme|doctor|SECRET|walrus/, JSON.stringify(a));
    }
  });
  assert.ok(!(await memoryList({ limit: 2000 })).some(m => m.text.includes('green kettle')), 'the replay left nothing behind');
});

await provesAsync({ ...C, id: 'v68811.s4.c.in_a_replay_the_linked_titles_name_none_of_his_memories', sourceRef: 'scripts/tai-store/memory.mjs search (replay with titles)' }, async () => {
  await inReplay(async () => {
    const kept = await keptIn('The replay says a second pair of speakers is on loan.', ['studio', 'monitors']);
    await memoryUpdateLink('add', kept.id, speakers.id);
    const r = await call({ query: 'second pair on loan' });
    assert.match(data(r), /on loan/);
    assert.doesNotMatch(data(r), /studio speakers/, data(r));
  });
});

/* ───────── who is offered it ───────── */
await provesAsync({ ...C, id: 'v68811.s4.c.the_host_offers_it_to_this_mac_and_the_private_cloud_and_to_the_paid_brain_only_with_memory_on', sourceRef: 'host.ts toolsFor' }, async () => {
  localStorage.clear(); setQwenTools(true); createTaiController({});
  const seat = teacherSeat()!;
  const offered = () => (['local', 'pcc', 'paid'] as const).map(b => offersOperation(seat.toolsFor(undefined, b), 'recall_past'));
  assert.deepEqual(offered(), [true, true, false]);
  assert.match(seat.ruleFor!(seat.toolsFor(undefined, 'local'), 'local'), /look up past talks/);
  setPaidMaySee('memory', true); assert.deepEqual(offered(), [true, true, true]);
  setPaidMaySee('memory', false); assert.deepEqual(offered(), [true, true, false]);
  setQwenTools(false); assert.ok(!offersOperation(seat.toolsFor(undefined, 'local'), 'recall_past'), 'no tools, no recall_past');
});

proves({ ...C, id: 'v68811.s4.c.the_rule_line_rides_only_while_the_tool_is_offered', sourceRef: 'turn/tools.ts spineTools (memory), SPINE_RULE' }, () => {
  const memory = (recall: boolean) => spineTools({ recall }).find(t => t.function.name === 'memory')!.function.description;
  assert.match(memory(true), /^recall_past: .*Answer from what it finds, with its date; never guess\./m); assert.doesNotMatch(memory(false), /recall_past/);
  assert.ok(!SPINE_RULE.includes('recall_past')); assert.ok(!JSON.stringify(spineTools({ recall: false })).includes('recall_past'));
});

const src = (o: Partial<RealtimeToolSources> = {}): RealtimeToolSources => ({ tools: true, look: false, vision: true, maySee: () => false, desktopKinds: [], ...o }) as RealtimeToolSources;
proves({ ...C, id: 'v68811.s4.c.a_realtime_voice_is_offered_it_only_with_tools_and_memory_and_the_full_list_fits', sourceRef: 'brains/realtimeTools.ts realtimeToolList; realtime-tools.mjs REALTIME_TOOL_MAX' }, () => {
  const has = (o: Partial<RealtimeToolSources>) => realtimeToolList(src(o)).some(t => t.name === 'recall_past');
  assert.equal(has({ maySee: s => s === 'memory' }), true); assert.equal(has({ maySee: s => s !== 'memory' }), false); assert.equal(has({ tools: false, maySee: () => true }), false);
  const full = realtimeToolList(src({ look: true, browser: true, code: true, maySee: () => true, desktopKinds: ['finder', 'browser_tab', 'clipboard'] } as never));
  assert.ok(full.some(t => t.name === 'recall_past') && full.some(t => t.name === 'web_errand') && full.some(t => t.name === 'look_camera') && full.some(t => t.name === 'locai_code'));
  assert.ok(full.length <= REALTIME_TOOL_MAX, `${full.length} of ${REALTIME_TOOL_MAX}`); assert.equal(realtimeToolsProblem(full), null);
});

// v6.9 s6 (A1): a waiting errand adds no tool (the errand tool takes the answer). v6.9.1 s1 (rule 19): every brain, and the replay's
// deep-first run too, is handed the one list; its longest forms are with his screen readable and with it not, and the web errand wording.
const longest = (screen: boolean) => {
  const twenty = Array.from({ length: 20 }, (_, i) => ({ name: `A made-up scene with a long name to fill the list out, number ${i} of twenty`, approval: 'ask' as const }));
  const tools = spineTools({ shortcuts: twenty, screen, vision: true, document: true, code: true, webErrands: true, desktop: ['finder', 'browser_tab', 'clipboard'], extra: governorAdviceTools(true) as never });
  for (const n of ['document', 'desktop_context', 'look_camera', 'look_screen', 'recall_past', 'locai_code', 'start_errand', 'run_shortcut']) assert.ok(offersOperation(tools, n), n);
  assert.ok(names(tools).includes('model_advice'));
  assert.ok(JSON.stringify(tools).length <= MAX_TOOLS_CHARS, `${JSON.stringify(tools).length} of ${MAX_TOOLS_CHARS}`);
  assert.ok(tools.length <= MAX_TOOLS, `${tools.length} of ${MAX_TOOLS}: ${names(tools).join(' ')}`);
  assert.ok(tools.length <= Number(/^TOOLS_MAX = (\d+)/m.exec(readFileSync('scripts/locai-qwen-worker.py', 'utf8'))![1]), 'and the local worker\'s count');
};
proves({ ...C, id: 'v68811.s4.c.the_private_clouds_longest_live_list_with_it_fits_the_service_bound', sourceRef: 'scripts/locai-pcc-service.mjs MAX_TOOLS, MAX_TOOLS_CHARS' }, () => longest(true));
proves({ ...C, id: 'v68811.s4.c.the_private_clouds_longest_full_list_with_it_fits_the_service_bound', sourceRef: 'telemetry/replay.ts; scripts/locai-pcc-service.mjs MAX_TOOLS' }, () => longest(false));

/* ── each request body ── */
const PROFILE = (JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { profiles: Array<{ key: string; id: string; runtime: string; runtimeVersion: string; contextTokens: number }> }).profiles.find(p => p.key === 'qwen3.5-4b')!;
const IDENTITY = { id: PROFILE.id, runtime: PROFILE.runtime, runtimeVersion: PROFILE.runtimeVersion, configSha256: 'a'.repeat(64), contextTokens: PROFILE.contextTokens, fixture: false };
const frames = (id: string, who: unknown) => new Response([{ type: 'started', identity: who }, { type: 'text', text: 'Done.' }, { type: 'metrics', outputTokens: 2 }, { type: 'completed', metrics: {} }].map(f => JSON.stringify({ ...f, requestId: id })).join('\n') + '\n', { headers: { 'Content-Type': 'application/x-ndjson' } });
async function bodyOf(transport: 'qwen-local' | 'pcc' | 'cloud-pro' | 'paid', tools: readonly unknown[]): Promise<string> {
  const rule = teacherSeat()!.ruleFor!(tools, transport === 'qwen-local' ? 'local' : transport === 'paid' ? 'paid' : 'pcc');
  await releaseKeptLocalWorker(); saveDeepBrain(transport === 'qwen-local' ? 'qwen' : 'pcc');
  const sent: Body[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input), body: Body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path.endsWith('/status')) return Response.json({ state: 'ready', configured: { pythonExists: true, modelExists: true, profileKnown: true }, health: { identity: IDENTITY }, pccCheck: { available: true } });
    if (path.endsWith('/generate')) { sent.push(body); return frames(body.requestId, path.includes('/pcc/') ? PCC_IDENTITY : IDENTITY); }
    return Response.json({ ok: true });
  }) as typeof fetch;
  const paid = paidModelOf('gemini-4-hydrogen')!;
  const q = createQwenResponder({ fetchImpl, transport, pollMs: 1, loadBriefing: async () => undefined, ...(transport === 'qwen-local' ? {} : { brain: PCC_DEEP_MANIFEST }),
    ...(transport === 'cloud-pro' ? { cloudPro: { generate: async (b: Body) => { sent.push(b); return frames(b.requestId, CLOUD_PRO_IDENTITY); }, readiness: async () => ({ ready: true }) } } : {}),
    ...(transport === 'paid' ? { paid: { readiness: paidReadiness, generate: async (b: Body) => { sent.push(b); return frames(String(b.requestId), { id: `paid-${paid.id}`, fixture: false }); } } } : {}) } as never) as unknown as TaiResponder;
  await q.prepare!(new AbortController().signal);
  await q.respond('Hello.', { turnIndex: 1, origin: 'typed', currentTurnId: `b-${transport}`, sessionId: 'b', history: [], signal: new AbortController().signal, behaviorText: loadTaiBehavior().text,
    turnTools: { tools, rule, onCall: () => {} }, onText: () => {}, onRoute: () => {}, onReceipt: () => {} } as unknown as TaiResponderContext);
  await q.close!(); await releaseKeptLocalWorker();
  assert.equal(sent.length, 1); return JSON.stringify(sent[0]);
}
await provesAsync({ ...C, id: 'v68811.s4.c.each_brains_request_body_holds_it_and_its_rule_only_when_offered', sourceRef: 'qwenResponder.ts turnTools on each transport' }, async () => {
  localStorage.clear(); resetPaidBrainForTests(); setPaidKeysForTests(() => 'made-up-key'); setPaidBrainAllowed(true);
  const m = paidModelOf('gemini-4-hydrogen')!; setPaidChoice({ model: m.id, level: m.defaultLevel, maxOutput: 2048 });
  setQwenTools(true); const seat = teacherSeat()!;
  for (const [transport, brain] of [['qwen-local', 'local'], ['pcc', 'pcc']] as const) {
    const body = await bodyOf(transport, seat.toolsFor(undefined, brain)!);
    assert.ok(body.includes('"recall_past"'), transport); assert.ok(body.includes('recall_past: look up what you two said'), `${transport}: its words`); assert.ok(body.includes('look up past talks'), `${transport}: the card`);
  }
  setPaidMaySee('memory', true);
  const on = await bodyOf('paid', seat.toolsFor(undefined, 'paid')!);
  assert.ok(on.includes('"recall_past"') && on.includes('recall_past: look up what you two said') && on.includes('look up past talks'), 'paid, memory on');
  setPaidMaySee('memory', false);
  const off = await bodyOf('paid', seat.toolsFor(undefined, 'paid')!);
  assert.ok(!off.includes('recall_past') && !off.includes('look up past talks'), 'paid, memory off: nowhere');
  assert.ok(!(await bodyOf('cloud-pro', seat.toolsFor(undefined, 'pcc')!)).includes('recall_past'), 'Cloud Pro: never');
  localStorage.clear(); resetPaidBrainForTests(); setPaidKeysForTests(null);
});

await releaseKeptLocalWorker(); server.close();
finishEvidenceSuite('v68811-s4-gate-c-recall-past');
