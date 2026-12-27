// v6.9 session 2, Gate B: a whole Roundtable from his iPhone, end to end over TIA Link, and the one loop and one store it shares with the Roundtable page.
// Real here: tia-link.mjs createTiaLink and remote-tai.mjs createRemoteTai (the phone's day and its limit) on real 127.0.0.1 sockets; the phone's own pocket/{deviceKey,pairing,link,state,offer}.ts;
// LocAI's window end link/desktopLink.ts; the desk link/{worlds,worldsDesk,worldsTable,composerContract,composerMath}.ts; utils/{roundtableRunner,roundtableStore,roundtable,projectChat}.ts
// over fake-indexeddb; a mounted RoundtableWorkspace (react-test-renderer). Stand-ins: `speak`, the one sender to every provider, is scripted; the window's session; the Roundtable's
// ledger seat (`seated`). Made-up keys and words. No network, no model. $0.
// The distill cases (Gate C) drive the real utils/distillBuildPlan.ts with its real sourcePolicy, plan parser, freeze and Hub seed, over a made-up `DistillHost`: its `speak` obeys the
// real sender's contract (onChunk, onCost with a receipt, onFinishReason, an AbortError carrying `inferenceUsage`), and its local model is scripted. Made-up money.
// Where money or a provider's way of ending is what is proved, the real senders.ts and broker run over a replayed provider (`wire`), and the two-tab cases load the store twice.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { createServer, request } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import React from 'react';
import TestRenderer from 'react-test-renderer';
import { createTiaLink } from '../../scripts/remote/tia-link.mjs';
import { createRemoteTai } from '../../scripts/remote/remote-tai.mjs';
import { LINK } from '../../scripts/remote/tia-link-protocol.mjs';
import { ingressDecision } from '../../scripts/launcher-boundary.mjs';
import { guardRequest } from '../../scripts/locai-local-services.mjs';
import { zeroEgressReader } from '../../scripts/zero-egress.mjs';
import { askHttp, OWNER, phoneHeaders, openLine } from '../support/linkClient.mjs';
import { beginPairing, finishPairing } from '../../src/pocket/pairing';
import type { PocketDevice } from '../../src/pocket/deviceKey';
import { createPocketLink, type PocketLink } from '../../src/pocket/link';
import { EMPTY, reduce } from '../../src/pocket/state';
import { newTable, tableCost, waysFor } from '../../src/pocket/offer';
import { startDesktopLink, desktopLink, type DesktopLinkDeps } from '../../src/utils/tai/link/desktopLink';
import { setWorldsDesk } from '../../src/utils/tai/link/worlds';
import { createWorldsDesk, type DeskDeps } from '../../src/utils/tai/link/worldsDesk';
import { composerPayload } from '../../src/utils/tai/link/composerContract';
import { quoteTable } from '../../src/utils/tai/link/composerMath';
import { RoundtableWorkspace, type SpeakerRunArgs } from '../../src/components/RoundtableWorkspace';
import { runRoundtableDebate, type SeatCharge } from '../../src/utils/roundtableRunner';
import { flushRoundtables, roundtableById, roundtableRun, roundtables, updateRoundtables } from '../../src/utils/roundtableStore';
import { newProject, type ChatProject } from '../../src/utils/projectChat';
import { stanceById, type RoundtableConfig, type Speaker } from '../../src/utils/roundtable';
import { selectedPosture } from '../../src/utils/spendPosture';
import { BudgetExceededError } from '../../src/utils/budgetErrors';
import { useWorkspaceNavigation } from '../../src/utils/workspaceNavigation';
import { saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { idbClear, idbGet, idbPut } from '../../src/utils/idb';
import { makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { createQwenCompletion } from '../../src/utils/tai/scribe/minutesBrains';
import type { TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { clearDistill, distillBuildPlan, distillKey, distillModels, distillState, DistillStopped, DISTILL_INSTRUCTIONS, DISTILL_NOTES_ASK, DISTILL_PARTS, finishPlan, normalizeTranscript, openPlanInHub, planFileName, PLAN_SECTIONS, quoteDistill, renderTranscript, setDistillHost, startDistill, startModel, stopDistill, stretches, type DistillHost, type DistillModel, type DistillSource, type DistillTurn } from '../../src/utils/distillBuildPlan';
import { freezeBuildPlanText } from '../../src/utils/bench/buildPlanIntake';
import { clearPendingHubSeed, subscribeHubSeed } from '../../src/utils/hubSeed';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};
const loud = console.error; console.error = (...a: unknown[]) => { if (!/not wrapped in act|act\(\.\.\.\)|react-test-renderer is deprecated/.test(String(a[0]))) loud(...a); };

const proof = (name: string, sourceRef: string, check: () => Promise<void>) => provesAsync({ claim: undefined as never, evidence: ['production-behavior', 'production-callsite'], id: `v69.s2.table.${name}`, sourceRef }, check);
const until = async (f: () => unknown, what: string, ms = 8000) => { const end = Date.now() + ms; for (;;) { if (await f()) return; if (Date.now() > end) throw new Error(`never: ${what}`); await new Promise(r => setTimeout(r, 3)); } };
const pause = (ms: number) => new Promise(r => setTimeout(r, ms));
const g = globalThis as any;
g.IS_REACT_ACT_ENVIRONMENT = false;
const stray: string[] = [];
g.fetch = (async (input: any) => { stray.push(String(input)); return new Response('{}', { status: 404 }); }) as typeof fetch;
await idbClear();

/* ── the one sender, scripted ── */
const spoken: SpeakerRunArgs[] = [];
const COST: Record<string, number> = { gpt: 0.002, anthropic: 0.003, xai: 0.001, deepseek: 0.001 };
const NAME: Record<string, string> = { gpt: 'GPT', anthropic: 'Claude', xai: 'Grok', deepseek: 'DeepSeek' };
const words = (s: string, n: number) => `${NAME[s]} on made-up kettles, turn ${n}.`;
/** A proof's own sender; false: it left this one to the usual one. */
let script: ((a: SpeakerRunArgs) => Promise<boolean | void>) | null = null;
const speak = async (a: SpeakerRunArgs) => {
  spoken.push(a);
  if (script && await script(a) !== false) return;
  const text = words(a.speaker, spoken.filter(x => x.speaker === a.speaker).length);
  a.onChunk(text.slice(0, 7)); a.onChunk(text.slice(7)); a.onUsage?.({ inputTokens: 10, outputTokens: 5 }); a.onCost?.(COST[a.speaker]!);
};
const aborted = (s: AbortSignal) => new Promise<void>(r => (s.aborted ? r() : s.addEventListener('abort', () => r(), { once: true })));
const stopError = (usage?: Record<string, unknown>) => { const e = new DOMException('Aborted', 'AbortError') as any; if (usage) e.inferenceUsage = usage; return e; };

/* ── a replayed provider, for the real senders and the real broker ── */
const sse = (events: unknown[], named = false) => new Response(events.map(e => (named ? `event: ${(e as { type: string }).type}\n` : '') + `data: ${typeof e === 'string' ? e : JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });
/** A seat with no hosted tool: its most can be proven, so a Hard Stop lets it be sent. */
const PLAIN_CLAUDE = () => ({ provider: 'anthropic', model: 'claude-opus-4-8', values: { effort: 'low', thinking: false } });
const realSpeak = makeRunRoundtableSpeaker({ apiKey: 'made-up', claudeKey: 'made-up', geminiKey: 'made-up', kimiKey: 'made-up', openaiKey: 'made-up', deepseekKey: 'made-up', zaiKey: '', alibabaKey: '', alibabaApiBase: '', mcpServers: [], pendingToolCalls: { current: [] }, xaiPriceFor: () => null } as never);
/** The network's edge is replaced while `f` runs. `said`: what each provider is billed for writing. */
async function wire<T>(said: number, f: (sent: string[]) => Promise<T>, /** searches the first provider bills */ searched = 0): Promise<T> {
  const was = g.fetch, sent: string[] = [];
  g.fetch = (async (input: unknown) => {
    const url = String(input);
    if (/\/anthropic\/v1\/messages/.test(url)) { sent.push('anthropic'); return sse([{ type: 'message_start', message: { usage: { input_tokens: 900 } } }, { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Claude, replayed.' } }, { type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: said, ...(searched ? { server_tool_use: { web_search_requests: searched } } : {}) } }, { type: 'message_stop' }], true); }
    if (/\/openai\/v1\/responses/.test(url)) { sent.push('gpt'); return sse([{ type: 'response.output_text.delta', delta: 'GPT, replayed.' }, { type: 'response.completed', response: { id: `gpt-${sent.length}`, output: searched ? [{ type: 'web_search_call', id: 'ws-made-up', status: 'completed', action: { type: 'search', query: 'made-up' } }] : [], usage: { input_tokens: 900, output_tokens: said } } }, '[DONE]']); }
    stray.push(url); return new Response('{}', { status: 404 });
  }) as typeof fetch;
  try { return await f(sent); } finally { g.fetch = was; }
}

/* ── the desk LocAI's page registers ── */
const seated: SeatCharge[] = [];
let keyless: string | null = null;
const deskDeps: DeskDeps = {
  keys: () => ({ xai: 'made-up-key', openai: 'made-up-key', gemini: 'made-up-key', zai: 'made-up-key', alibaba: null as any }), openaiKey: () => '', hasKeyFor: s => s !== keyless, speak,
  file: () => {}, booked: () => {}, asked: () => {}, seated: c => { seated.push(c); return undefined; },
};
let desk = createWorldsDesk(deskDeps);
setWorldsDesk(desk);
const freshDesk = (more: Partial<DeskDeps> = {}) => { desk.close(); desk = createWorldsDesk({ ...deskDeps, ...more }); setWorldsDesk(desk); };

/* ── Home: the real link and Remote access ── */
const START = Date.UTC(2031, 0, 5, 12), PAGE = 'http://localhost:5173';
const closers: Array<() => Promise<void> | void> = [], dirs: string[] = [];
const freePort = () => new Promise<number>(r => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => r(port)); }); });
async function rig() {
  const dir = mkdtempSync(join(tmpdir(), 'pocket-table-')); dirs.push(dir);
  const R: any = { dir, lines: [] as any[] };
  const clock = () => START, egress = zeroEgressReader(() => ({}));
  let localPort = 0;
  R.link = createTiaLink({ dir, version: '1.0.0', now: clock, egress, times: { pingEvery: 60_000, egressLook: 15, tabAck: 1500, settle: 5, lastWords: 100, windowBack: 5000 } as any,
    guard: (req: any) => { const gate = ingressDecision(req, { port: localPort }); return gate.ok ? guardRequest(req) : gate; }, setZeroEgress: async () => {} } as any);
  R.port = await freePort();
  R.remote = createRemoteTai({ dir, port: R.port, link: R.link, egress, now: clock } as any);
  const sockets = new Set<any>();
  const server = createServer((req, res) => { const json = (c: number, b: unknown) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!R.link.handleLocal(new URL(req.url!, 'http://127.0.0.1'), req, json)) json(404, {}); });
  server.on('upgrade', (req, socket, head) => R.link.handleLocalUpgrade(req, socket, head));
  server.on('connection', s => { sockets.add(s); s.on('close', () => sockets.delete(s)); });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r())); localPort = R.localPort = (server.address() as { port: number }).port;
  R.mac = async (path: string, body?: unknown) => { let out: any; await R.remote.handleLocal(new URL(`http://127.0.0.1/tai/remote/${path}`), { method: body === undefined ? 'GET' : 'POST' }, (code: number, b: unknown) => { out = { code, body: b }; }, async () => ({ body })); return out; };
  R.ticket = () => new Promise<string>((ok, no) => { const r = request({ host: '127.0.0.1', port: R.localPort, path: '/tai/link/ticket', method: 'POST', headers: { Origin: PAGE, 'x-locai-client': 'locai-app' } }, res => { let b = ''; res.on('data', c => { b += c; }); res.on('end', () => ok(JSON.parse(b).ticket)); }); r.on('error', no); r.end(); });
  closers.push(async () => { for (const l of R.lines) l.cut(); R.link.shutdown(); await R.remote.shutdown(); for (const s of sockets) s.destroy(); await new Promise<void>(r => server.close(() => r())); });
  assert.equal((await R.mac('settings', { ownerLogin: OWNER, enabled: true })).code, 200);
  return R;
}
const door = (R: any, path: string, { method = 'GET', body, headers = {} }: { method?: string; body?: Buffer | string; headers?: Record<string, string | null> } = {}): Promise<{ status: number; bytes: Buffer; json: any }> =>
  askHttp(R.port, path, { method, body, headers: phoneHeaders({ ...(body === undefined ? {} : { 'Content-Length': String(Buffer.byteLength(body)) }), ...headers } as any) }).then((r: any) => ({ status: r.status, bytes: r.buf, json: r.json }));

/* ── the phone: its fetch and its socket ── */
const fetchFor = (R: any): typeof fetch => ((input: any, init: any = {}) => (async () => {
  const body = init.body === undefined ? undefined : typeof init.body === 'string' ? init.body : Buffer.from(await (init.body as Blob).arrayBuffer());
  const r = await door(R, String(input), { method: init.method ?? 'GET', body, headers: { ...(typeof body === 'string' ? { 'Content-Type': 'application/json' } : {}), ...(init.headers ?? {}) } });
  return new Response(new Uint8Array(r.bytes), { status: r.status });
})()) as typeof fetch;
function socketFor(R: any, got: any[]) {
  return class {
    readyState = 0; onopen: any = null; onmessage: any = null; onclose: any = null; onerror: any = null; private line: any = null; private gone = false;
    constructor(_url: string, protocols: string[]) {
      void openLine({ port: R.port, protocols, headers: phoneHeaders() }).then((line: any) => {
        if (line.status !== 101 || this.gone) { line.cut?.(); this.readyState = 3; this.onclose?.({ code: 1006, reason: '' }); return; }
        this.line = line; R.lines.push(line);
        const push = line.got.push.bind(line.got);
        line.got.push = (m: any) => { const n = push(m); got.push(m); this.onmessage?.({ data: JSON.stringify(m) }); return n; };
        void line.closed.then(({ code, reason }: any) => { this.readyState = 3; this.onclose?.({ code, reason }); });
        this.readyState = 1; this.onopen?.({});
      }, () => { this.readyState = 3; this.onclose?.({ code: 1006, reason: '' }); });
    }
    send(s: string) { this.line.raw(s); }
    close(code = 1000) { this.gone = true; this.readyState = 3; if (this.line) void this.line.close(code); }
  };
}
async function connected(R: any, got: any[], name = 'iPhone') {
  const f = fetchFor(R), code = (await R.mac('pair/start', {})).body.code;
  const pending = await beginPairing(code, name, f);
  assert.equal((await R.mac('pair/confirm', { id: pending.id, match: true })).code, 200);
  const device: PocketDevice = await finishPairing(pending, { f, every: 5 });
  const link: PocketLink = createPocketLink({ device, version: '1.0.0', host: 'mac.tailnet-1234.ts.net', secure: false, f, client: { WebSocketImpl: socketFor(R, got) as any, times: { backFirst: 20, backMost: 80 } } });
  closers.unshift(() => link.stop());
  link.start();
  await until(() => link.view().line.state === 'ready' && link.view().spend && link.view().composer, `the phone on the line (${link.view().line.why} ${link.view().door})`);
  return link;
}

/* ── LocAI's own window: desktopLink, its session a stand-in ── */
let endWindow: (() => void) | null = null;
async function openWindow(R: any) {
  const deps: DesktopLinkDeps = {
    session: () => ({ sessionId: 'window-session', state: 'idle', mode: 'qwen-apple', activeResponseId: null, turns: [] }) as unknown as TaiSessionV1,
    subscribe: () => () => {}, mode: () => 'qwen-apple', stop: async () => {},
    submit: async () => ({ accepted: false as const, reason: 'not here' }) as never,
    fetchImpl: (async (input: any, init?: any) => { const path = String(input); if (!path.startsWith('/launcher/tai/remote/')) return new Response('{}', { status: 404 }); const out = await R.mac(path.slice('/launcher/tai/remote/'.length), init?.body ? JSON.parse(init.body) : undefined); return new Response(JSON.stringify(out?.body ?? {}), { status: out?.code ?? 404 }); }) as typeof fetch,
    idleRetryMs: 200,
  };
  const Native = globalThis.WebSocket as any;
  function PageSocket(url: string, protocols: string[]) { return new Native(url, { protocols, headers: { Origin: PAGE } }); }
  endWindow = startDesktopLink(deps, { WebSocketImpl: PageSocket as never, times: { backFirst: 20, backMost: 80 }, where: async () => ({ url: `ws://127.0.0.1:${R.localPort}${LINK.path.local}`, protocols: [LINK.subprotocol, `${LINK.ticketPrefix}${await R.ticket()}`] }) });
  await until(() => desktopLink().status.state === 'ready' && R.link.view().composer && R.link.view().windows === 1, `the window on the line (${desktopLink().status.why})`);
}

const H = await rig();
await openWindow(H);
const got: any[] = [];
const phone = await connected(H, got);
const composer = () => phone.view().composer!;
const contract = () => composer().contract;
let intents = 0;
const newId = () => `table-intent-${String(++intents).padStart(6, '0')}`;
const done = async (id: string) => { await until(() => phone.view().works[id]?.done, `the end of ${id}`); return phone.view().works[id]!; };
const spend = async () => (await phone.send('spend', {})).result as { capUsd: number; spentUsd: number; heldUsd: number };
const near = (a: unknown, b: number, what: string) => assert.ok(typeof a === 'number' && Math.abs(a - b) < 2e-6, `${what}: ${a} is not ${b}`);
const eventsOf = (id: string) => got.filter(m => (m.type === 'ask.delta' || m.type === 'ask.done') && m.body.askId === id);

/* ── what is asked for ── */
const model = (seat: string, id: string) => composer().roundtable.seats.find(s => s.seat === seat)!.models.find(m => m.model === id)!;
const GPT = () => ({ provider: 'openai', model: 'gpt-6.1-sol', values: { effort: 'low', fast: true } });
const CLAUDE = () => ({ provider: 'anthropic', model: 'claude-opus-4-8', values: { effort: 'high', temperature: 0.3, thinking: false, tools: ['webSearch'] } });
const GROK = () => ({ provider: 'xai', model: 'grok-4.7', values: { effort: 'medium', temperature: 1.25, tools: ['xSearch'] } });
const DEEP = () => ({ provider: 'deepseek', model: 'deepseek-flash', values: {} });
const three = () => [GPT(), CLAUDE(), GROK()], two = () => [CLAUDE(), GROK()];
const table = (more: Record<string, unknown> = {}) => ({ surface: 'roundtable' as const, contract: contract(), request: { text: 'made-up question about kettles', seats: two(), preset: 'panel', rounds: 1, hard: true, target: 1, ...more } as never });
const send = async (more: Record<string, unknown> = {}, id = newId()) => ({ id, a: await phone.send('ask', table(more), id) as any });
/** Asked, taken, and over. */
const run = async (more: Record<string, unknown> = {}) => { const { id, a } = await send(more); assert.equal(a.ok, true, JSON.stringify(a)); const w = await done(id); const [projectId, chatId] = a.result.conversation.split(':'); return { id, a, w, projectId: projectId!, chatId: chatId! }; };
const messages = (projectId: string, chatId: string) => roundtableById(projectId)!.chats.find(c => c.id === chatId)!.messages as any[];
const kept = () => JSON.stringify(roundtables().map(p => [p.id, p.roundtable, p.chats.map(c => [c.id, c.messages.length])]));
const stored = async () => { await flushRoundtables(); return JSON.parse(String(await idbGet('chatproj:compare'))) as ChatProject[]; };

/* ── 1, 2. a table of three ── */
let first: Awaited<ReturnType<typeof run>>;
const seatedBefore = seated.length;
await proof('three_seats_speak_once_each_in_his_order_with_his_settings', 'worldsDesk.ts ask; worldsTable.ts admit/settings; roundtableRunner.ts runRoundtableDebate; roundtable.ts viewFor/systemFor', async () => {
  const from = spoken.length;
  first = await run({ seats: three() });
  const calls = spoken.slice(from);
  assert.deepEqual(calls.map(c => [c.speaker, c.model]), [['gpt', 'gpt-6.1-sol'], ['anthropic', 'claude-opus-4-8'], ['xai', 'grok-4.7']]);
  const [gpt, claude, grok] = calls as [any, any, any];
  assert.deepEqual(gpt.messages, [{ role: 'user', content: 'made-up question about kettles' }]);
  const heard = claude.messages.map((m: any) => m.content).join('\n');
  assert.ok(heard.includes(`[GPT]`) && heard.includes(words('gpt', 1)), heard); assert.ok(!heard.includes(words('anthropic', 1)));
  const third = grok.messages.map((m: any) => m.content).join('\n');
  assert.ok(third.includes(words('gpt', 1)) && third.includes(`[Claude]`) && third.includes(words('anthropic', 1)) && !third.includes(words('xai', 1)), third);
  for (const c of calls as any[]) assert.ok(c.system.includes(stanceById('panel')!.prompt), `${c.speaker}: the preset’s prompt`);
  assert.deepEqual([gpt.effort, gpt.speed, gpt.thinkingMode, gpt.tools], ['low', 'fast', undefined, {}]);
  assert.deepEqual([claude.effort, claude.temperature, claude.thinkingMode, claude.tools, claude.speed], ['high', 0.3, 'off', { webSearch: true }, undefined]);
  assert.deepEqual([grok.effort, grok.temperature, grok.thinkingMode, grok.tools, grok.speed], ['medium', 1.25, undefined, { xSearch: true }, undefined]);
});

const turnsAre = (turns: any[], want: Array<[number, string, string, string, number]>) => {
  assert.deepEqual(turns.map(t => [t.turnIndex, t.speaker, t.label, t.model]), want.map(([i, s, seat]) => [i, s === 'gpt' ? 'openai' : s, NAME[s], model(s, seat).label]));
  want.forEach(([, s, , n, usd], i) => { assert.equal(turns[i].text, words(s, Number(n)), `turn ${i}`); assert.equal(turns[i].status, 'completed'); near(turns[i].spentUsd, usd, `turn ${i}`); });
};

await proof('each_seats_words_go_to_the_phone_under_its_own_turn', 'worldsTable.ts tell; pocket/state.ts reduce ask.delta/ask.done', async () => {
  const { id, w, a, projectId, chatId } = first, events = eventsOf(id), deltas = events.filter(m => m.type === 'ask.delta');
  assert.ok(deltas.length >= 3);
  for (const m of deltas) { const i = m.body.turnIndex, s = ['gpt', 'anthropic', 'xai'][i]!; assert.ok(i >= 0 && i < 3, JSON.stringify(m.body)); assert.deepEqual([m.body.speaker, m.body.label, m.body.model], [s === 'gpt' ? 'openai' : s, NAME[s], model(s, [GPT, CLAUDE, GROK][i]!().model).label]); }
  // The same events, reduced from nothing.
  const own = events.reduce((s, m) => reduce(s, m), EMPTY).works[id]!;
  for (const [what, v] of [['reduced', own], ['the phone', w]] as const) {
    turnsAre(v.turns!, [[0, 'gpt', 'gpt-6.1-sol', '1', 0.002], [1, 'anthropic', 'claude-opus-4-8', '1', 0.003], [2, 'xai', 'grok-4.7', '1', 0.001]]);
    assert.equal(v.ok, true, what); near(v.spentUsd, 0.006, what); assert.equal(v.conversation, `${projectId}:${chatId}`);
  }
  assert.equal(a.result.conversation, w.conversation);
  assert.equal(events.at(-1)!.type, 'ask.done'); assert.equal(events.at(-1)!.body.turns.length, 3);
  const whole = deltas.filter(m => m.body.turnIndex === 1 && !m.body.replace).map(m => m.body.text).join(''); assert.equal(whole, words('anthropic', 1), 'streamed, then said whole');
});

/* ── 4. kept as the Roundtable page keeps it ── */
await proof('the_table_is_kept_where_the_mac_keeps_tables', 'worldsTable.ts ask/settings; roundtableStore.ts; App onRoundtableSeatSpend fields', async () => {
  const { projectId, chatId } = first, p = roundtableById(projectId)!;
  assert.equal(p.name, 'made-up question about kettles'); assert.equal(p.chats.length, 1); assert.equal(p.systemPrompt, stanceById('panel')!.prompt);
  assert.deepEqual(messages(projectId, chatId).map(m => [m.role, m.speaker, m.content, m.participation?.status]), [['user', undefined, 'made-up question about kettles', undefined], ['assistant', 'gpt', words('gpt', 1), 'completed'], ['assistant', 'anthropic', words('anthropic', 1), 'completed'], ['assistant', 'xai', words('xai', 1), 'completed']]);
  const r = p.roundtable as any;
  assert.deepEqual(r.participants, ['gpt', 'anthropic', 'xai']); assert.deepEqual(r.models, { gpt: 'gpt-6.1-sol', anthropic: 'claude-opus-4-8', xai: 'grok-4.7' });
  assert.deepEqual([r.stanceId, r.rounds, r.locaiSource, r.spendPosture.mode, r.spendPosture.targetUsd, r.spendPosture.origin], ['panel', 1, 'off', 'hard', 1, 'user-selection']);
  assert.deepEqual(r.params, { gpt: { effort: 'low' }, anthropic: { temperature: 0.3, effort: 'high', thinkingMode: 'off' }, xai: { temperature: 1.25, effort: 'medium' } });
  assert.deepEqual(r.tools, { anthropic: { webSearch: true }, xai: { xSearch: true } });
  const sp = (p as any).spend; near(sp.gpt, 0.002, 'gpt'); near(sp.anthropic, 0.003, 'claude'); near(sp.xai, 0.001, 'grok');
  const booked = seated.slice(seatedBefore);
  assert.deepEqual(booked.map(c => [c.speaker, c.usd, c.projectId, c.model, c.inputTokens, c.outputTokens, typeof c.wallMs]), [['gpt', 0.002, projectId, 'gpt-6.1-sol', 10, 5, 'number'], ['anthropic', 0.003, projectId, 'claude-opus-4-8', 10, 5, 'number'], ['xai', 0.001, projectId, 'grok-4.7', 10, 5, 'number']]);
  assert.deepEqual((await stored()).find(x => x.id === projectId), JSON.parse(JSON.stringify(p)));
});

/* ── 5. go on ── */
await proof('a_second_ask_goes_on_with_the_same_table', 'worldsTable.ts found/at', async () => {
  const { projectId, chatId } = first, count = roundtables().length, from = spoken.length;
  const next = await run({ seats: two(), text: 'and a second made-up one', conversation: `${projectId}:${chatId}` });
  assert.deepEqual([next.projectId, next.chatId], [projectId, chatId]); assert.equal(roundtables().length, count);
  const heard = (spoken[from] as any).messages.map((m: any) => m.content).join('\n');
  for (const s of ['made-up question about kettles', words('gpt', 1), words('xai', 1), 'and a second made-up one']) assert.ok(heard.includes(s), `${s} in ${heard}`);
  assert.equal(messages(projectId, chatId).length, 7);
  assert.deepEqual((roundtableById(projectId)!.roundtable as any).participants, ['anthropic', 'xai']);
  const gone = await run({ conversation: 'no-such-table:no-such-chat', text: 'a made-up new one' });
  assert.notEqual(gone.projectId, projectId); assert.equal(roundtables().length, count + 1);
  assert.deepEqual(messages(gone.projectId, gone.chatId)[0].content, 'a made-up new one');
});

await proof('two_rounds_are_six_turns', 'roundtableRunner.ts nextSpeaker; worldsTable.ts turnIndex', async () => {
  const from = spoken.length, { id, w } = await run({ seats: three(), rounds: 2 });
  assert.deepEqual(spoken.slice(from).map(c => c.speaker), ['gpt', 'anthropic', 'xai', 'gpt', 'anthropic', 'xai']);
  assert.deepEqual(w.turns!.map(t => t.turnIndex), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual([...new Set(eventsOf(id).filter(m => m.type === 'ask.delta').map(m => m.body.turnIndex))], [0, 1, 2, 3, 4, 5]);
  near(w.spentUsd, 0.012, 'the sum');
});

/* ── 3. Interact is as it was ── */
await proof('an_interact_answer_carries_none_of_the_new_fields', 'worldsDesk.ts ask (interact); pocket/state.ts reduce', async () => {
  const id = newId(), m = composer().interact.models.find(x => x.provider === 'xai' && x.price)!;
  const a = await phone.send('ask', { surface: 'interact', contract: contract(), request: { provider: 'xai', model: m.model, text: 'made-up', values: {} as never } }, id);
  assert.equal(a.ok, true, JSON.stringify(a)); const w = await done(id);
  const events = eventsOf(id); assert.ok(events.length >= 2);
  for (const e of events) for (const k of ['turnIndex', 'speaker', 'model', 'ended', 'turns']) assert.equal(e.body[k], undefined, `${e.type}.${k}`);
  assert.equal(w.text, words('xai', spoken.filter(x => x.speaker === 'xai').length)); assert.equal(w.turns, undefined); assert.equal(w.ok, true);
});

/* ── 7. money ── */
const nothing = async (more: Record<string, unknown>, code: string, reason?: RegExp) => {
  const before = { calls: spoken.length, kept: kept(), ...(await spend()) }, { a } = await send(more);
  assert.equal(a.ok, false, `${JSON.stringify(more).slice(0, 200)} was taken`); assert.equal(a.code, code, JSON.stringify(a)); if (reason) assert.match(a.reason, reason);
  assert.deepEqual({ calls: spoken.length, kept: kept(), ...(await spend()) }, before, `${code}: nothing sent, nothing kept`);
};
const LONG = 'made-up kettle '.repeat(2000);

await proof('a_hard_stop_holds_the_table_and_a_warning_leaves_only_the_phones_own', 'worldsTable.ts admit limited; composerMath.ts quoteTable/withinLimits', async () => {
  const q = () => quoteTable(two().map(s => ({ id: s.provider, model: model(s.provider, s.model), values: s.values as never })), 1, LONG.trim().length).usd;
  assert.ok(q() > 0.06, `the estimate is ${q()}`);
  await nothing({ text: LONG, target: 0.05 }, 'hard-stop', /Hard Stop of \$0\.05/);
  await nothing({ text: LONG, target: 1, hardStopUsd: 0.05 }, 'hard-stop', /\$0\.05/);
  await nothing({ text: LONG, target: 0.05, hard: false, hardStopUsd: 0.05 }, 'hard-stop', /\$0\.05/);
  const warned = await run({ text: LONG, target: 0.05, hard: false });
  assert.equal(warned.w.ok, true, warned.w.line); near(warned.a.result.usd, q(), 'the quote'); assert.equal((roundtableById(warned.projectId)!.roundtable as any).spendPosture.mode, 'advisory');
});

await proof('the_phones_day_holds_the_quote_and_is_settled_to_the_cost', 'tia-link.mjs spending remote.spend; link-rules.mjs admit/settle', async () => {
  assert.equal((await H.mac('settings', { remoteDailySpendCapUsd: 0.01 })).code, 200);
  try { await nothing({ text: LONG }, 'spend-cap', /left of its \$0\.01/); } finally { await H.mac('settings', { remoteDailySpendCapUsd: 5 }); }
  let open!: () => void; const gate = new Promise<void>(r => { open = r; });
  script = async () => { await gate; return false; };
  try {
    const before = await spend(), { id, a } = await send();
    const q = quoteTable(two().map(s => ({ id: s.provider, model: model(s.provider, s.model), values: s.values as never })), 1, 'made-up question about kettles'.length).usd;
    near(a.result.usd, q, 'the quote'); near((await spend()).heldUsd, q, 'held exactly');
    open(); await done(id);
    const after = await spend(); near(after.heldUsd, 0, 'nothing held'); near(after.spentUsd - before.spentUsd, 0.004, 'what it cost');
  } finally { open(); script = null; }
});

await proof('a_seat_without_a_price_needs_his_leave_and_is_held_higher', 'worldsTable.ts unpriced/UNPRICED_USD', async () => {
  freshDesk({ contract: () => { const c = composerPayload(); c.roundtable.seats.find(s => s.seat === 'xai')!.models.find(m => m.model === 'grok-4.7')!.price = null as never; return c; } });
  let open!: () => void; const gate = new Promise<void>(r => { open = r; });
  try {
    await nothing({}, 'no-price', /no price/);
    script = async () => { await gate; return false; };
    const priced = quoteTable([{ id: 'a', model: model('anthropic', 'claude-opus-4-8'), values: CLAUDE().values as never }], 1, 'made-up question about kettles'.length).usd;
    const { id, a } = await send({ unknownOk: true }); assert.equal(a.ok, true, JSON.stringify(a));
    near(a.result.usd, priced + 0.25, 'held higher'); near((await spend()).heldUsd, priced + 0.25, 'held on the day');
    open(); await done(id); near((await spend()).heldUsd, 0, 'nothing held');
    // A table that only warns, sent without his leave and with no Hard Stop of his own, is held no lower.
    let again!: () => void; const gate2 = new Promise<void>(r => { again = r; }); script = async () => { await gate2; return false; };
    const w = await send({ hard: false }); assert.equal(w.a.ok, true, JSON.stringify(w.a));
    try { near(w.a.result.usd, priced + 0.25, 'the unpriced seat at 0.25'); near((await spend()).heldUsd, priced + 0.25, 'held on the day'); } finally { again(); }
    await done(w.id);
  } finally { open(); script = null; freshDesk(); }
});

await proof('a_seat_the_budget_cannot_fit_is_skipped_and_the_others_speak', 'roundtableRunner.ts refusalScopeOf request; budgetErrors.ts', async () => {
  script = async a => { if (a.speaker !== 'anthropic') return false; throw new BudgetExceededError(0.5, 2, 1, 'made-up-budget'); };
  try {
    const from = spoken.length, { w, projectId, chatId } = await run({ seats: three() });
    assert.deepEqual(spoken.slice(from).map(c => c.speaker), ['gpt', 'anthropic', 'xai'], 'refused once, not tried again');
    assert.deepEqual(w.turns!.map(t => t.status), ['completed', 'skipped', 'completed']); assert.match(w.turns![1]!.line!, /Claude|\$/); assert.equal(w.turns![1]!.spentUsd, 0);
    assert.equal(w.ok, true); near(w.spentUsd, 0.003, 'the two that spoke');
    assert.equal(messages(projectId, chatId)[2].participation.status, 'skipped');
  } finally { script = null; }
});

await proof('a_budget_that_is_used_up_ends_the_table_with_one_reason', 'roundtableRunner.ts operationStop', async () => {
  script = async a => { if (a.speaker !== 'anthropic') return false; throw new BudgetExceededError(0, 2, 1, 'made-up-budget'); };
  try {
    const from = spoken.length, before = await spend(), { w } = await run({ seats: three(), rounds: 2 });
    assert.deepEqual(spoken.slice(from).map(c => c.speaker), ['gpt', 'anthropic'], 'nobody after it is asked');
    assert.deepEqual(w.turns!.slice(0, 3).map(t => [t.turnIndex, t.label, t.status]), [[0, 'GPT', 'completed'], [1, 'Claude', 'skipped'], [2, 'Grok', 'skipped']]);
    assert.ok(w.turns!.every((t, i) => i === 0 || t.status === 'skipped'), JSON.stringify(w.turns));
    assert.equal(w.turns![2]!.text, ''); assert.ok(w.line, 'why it ended'); assert.match(w.line!, /Grok/);
    near(w.spentUsd, 0.002, 'the one that spoke'); const after = await spend(); near(after.heldUsd, 0, 'held'); near(after.spentUsd - before.spentUsd, 0.002, 'the day');
  } finally { script = null; }
});

/* ── 8. Stop ── */
const stopAtClaude = async (usage: Record<string, unknown> | undefined) => {
  script = async a => { if (a.speaker !== 'anthropic') return false; a.onChunk('half a made-up thought'); await aborted(a.signal); throw stopError(usage); };
  try {
    const from = spoken.length, before = await spend(), { id, a } = await send({ seats: three() });
    await until(() => phone.view().works[id]?.turns?.[1]?.text, 'the second seat’s first words');
    near((await spend()).heldUsd, a.result.usd, 'held while it runs');
    const s = await phone.send('stop', { make: id }); assert.equal(s.ok, true, JSON.stringify(s));
    const w = await done(id), after = await spend(); near(after.heldUsd, 0, 'nothing held');
    assert.deepEqual(spoken.slice(from).map(c => c.speaker), ['gpt', 'anthropic'], 'the third is never asked');
    assert.equal((spoken.at(-1) as any).signal.aborted, true);
    assert.deepEqual([w.stopped, w.ok, w.line], [true, false, 'Stopped']);
    assert.equal(w.turns!.length, 2); assert.equal(w.turns![1]!.text, 'half a made-up thought'); assert.match(w.turns![1]!.line!, /Stopped/);
    const [projectId, chatId] = a.result.conversation.split(':');
    assert.equal(messages(projectId, chatId).length, 3); assert.equal(messages(projectId, chatId)[2].content, 'half a made-up thought\n\n_[Stopped.]_');
    assert.equal(roundtableRun(projectId, chatId), null);
    return { w, held: a.result.usd as number, day: after.spentUsd - before.spentUsd };
  } finally { script = null; }
};
await proof('stop_keeps_what_was_said_and_books_what_is_known', 'tia-link.mjs stop{make}; worldsDesk.ts stop; roundtableRunner.ts bookEnded', async () => {
  const k = await stopAtClaude({ confidence: 'actual', source: 'made-up', usd: 0.004 });
  near(k.w.spentUsd, 0.006, 'the first and the known part'); near(k.day, 0.006, 'on the day'); near(k.w.turns![1]!.spentUsd, 0.004, 'its own');
});
await proof('a_stop_whose_cost_nobody_knows_counts_what_was_held', 'worldsTable.ts cost(); link-rules.mjs settle null', async () => {
  const u = await stopAtClaude({ confidence: 'unknown', source: 'made-up' });
  assert.equal(u.w.spentUsd, null); near(u.day, u.held, 'the hold, never nothing'); assert.equal(u.w.turns![1]!.spentUsd !== 0.004, true);
});
await proof('a_stop_before_anything_was_sent_costs_nothing', 'roundtableRunner.ts signal.aborted break', async () => {
  script = async a => { await aborted(a.signal); throw stopError(); };
  try {
    const from = spoken.length, before = await spend(), { id, a } = await send({ seats: three() });
    await until(() => spoken.length > from, 'the first seat');
    assert.equal((await phone.send('stop', { make: id })).ok, true);
    const w = await done(id); assert.deepEqual([w.stopped, w.ok, w.spentUsd], [true, false, 0]); assert.deepEqual(w.turns, []);
    assert.equal(spoken.length, from + 1);
    const after = await spend(); near(after.heldUsd, 0, 'held'); near(after.spentUsd, before.spentUsd, 'the day');
    const [projectId, chatId] = a.result.conversation.split(':'); assert.equal(messages(projectId, chatId).length, 1, 'his words stay');
  } finally { script = null; }
});

/* ── 9. what is refused ── */
await proof('zero_egress_refuses_the_table', 'worldsTable.ts admit shut', async () => {
  saveCloudPrefs({ zeroEgress: true });
  try {
    await nothing({}, 'zero-egress');
    assert.equal((await desk.ask(newId(), table() as never, () => {})).code, 'zero-egress');
  } finally { saveCloudPrefs({ zeroEgress: false }); }
});

await proof('each_thing_wrong_with_a_table_has_its_own_refusal', 'worldsTable.ts admit', async () => {
  keyless = 'gpt';
  try { await nothing({ seats: three() }, 'no-key', /holds no GPT key.*let GPT sit/); } finally { keyless = null; }
  await nothing({ text: '   ' }, 'invalid', /Say something/);
  await nothing({ seats: [CLAUDE()] }, 'invalid', /at least two/);
  await nothing({ seats: [] }, 'invalid', /at least two/);
  await nothing({ seats: [CLAUDE(), GROK(), CLAUDE()] }, 'invalid', /Claude is at the table twice/);
  await nothing({ seats: [CLAUDE(), { ...GROK(), model: 'a-made-up-model' }] }, 'retired', /Grok cannot sit/);
  await nothing({ seats: [CLAUDE(), { ...GROK(), provider: 'nobody' }] }, 'retired');
  await nothing({ preset: 'a-made-up-way' }, 'retired', /way to behave/);
  await nothing({ preset: 'editorial' }, 'refused', /Editorial review.*Producer/);
});

await proof('rounds_are_held_to_one_to_three', 'worldsTable.ts rounds', async () => {
  for (const [asked, want] of [[0, 1], [99, 3], [2.7, 2], ['x', 1]] as const) {
    const from = spoken.length, r = await run({ rounds: asked });
    assert.equal(spoken.length - from, 2 * want, `rounds ${asked}`); assert.equal((roundtableById(r.projectId)!.roundtable as any).rounds, want);
  }
});

/* ── 10. what goes wrong at one seat ── */
await proof('one_seat_failing_does_not_end_the_table_and_is_not_tried_again', 'roundtableRunner.ts seat catch', async () => {
  script = async a => { if (a.speaker !== 'anthropic') return false; throw new Error('made-up provider fall'); };
  try {
    const from = spoken.length, { w, projectId, chatId } = await run({ seats: three() });
    assert.deepEqual(spoken.slice(from).map(c => c.speaker), ['gpt', 'anthropic', 'xai']);
    assert.equal(w.ok, true, w.line); assert.equal(w.turns![1]!.status, 'failed'); assert.match(w.turns![1]!.line!, /made-up provider fall/);
    assert.equal(w.turns![1]!.spentUsd, null, 'it may have been billed, and nobody says what'); assert.equal(w.spentUsd, null);
    assert.equal(w.turns![2]!.text, words('xai', spoken.filter(x => x.speaker === 'xai').length));
    assert.match(messages(projectId, chatId)[2].content, /Claude could not answer/);
  } finally { script = null; }
});

await proof('every_seat_failing_is_said', 'worldsTable.ts ok/line', async () => {
  script = async () => { throw new Error('made-up provider fall'); };
  try {
    const { w } = await run();
    assert.equal(w.ok, false); assert.equal(w.line, 'None of them could answer.'); assert.equal(w.turns!.length, 2);
    near((await spend()).heldUsd, 0, 'nothing held');
  } finally { script = null; }
});

await proof('a_cut_or_empty_answer_is_continued_once_and_only_once', 'roundtableRunner.ts shouldRecoverSeat', async () => {
  for (const how of ['cut', 'empty'] as const) {
    script = async a => { if (a.speaker !== 'anthropic') return false; if (how === 'cut') { a.onChunk('a made-up half '); a.onFinishReason?.('length', 100); } a.onCost?.(0.001); };
    try {
      const from = spoken.length, { w, projectId, chatId } = await run();
      assert.deepEqual(spoken.slice(from).map(c => c.speaker), ['anthropic', 'anthropic', 'xai'], how);
      const said = messages(projectId, chatId)[1].content as string;
      if (how === 'cut') { assert.ok(said.startsWith('a made-up half a made-up half '), said); assert.match(said, /output limit/); assert.equal(w.turns![0]!.text, 'a made-up half a made-up half '); assert.match(w.turns![0]!.line!, /output limit/); }
      else assert.match(said, /without adding anything/);
      near(w.turns![0]!.spentUsd, 0.002, 'both requests');
    } finally { script = null; }
  }
});

/* ── 12. twice at once ── */
await proof('a_table_that_is_answering_is_busy_and_is_left_as_it_is', 'worldsTable.ts roundtableRun/beginRoundtableRun', async () => {
  const { projectId, chatId } = await run(), conversation = `${projectId}:${chatId}`;
  let open!: () => void; const gate = new Promise<void>(r => { open = r; });
  script = async () => { await gate; return false; };
  try {
    const from = spoken.length, one = await send({ conversation }); assert.equal(one.a.ok, true, JSON.stringify(one.a));
    await until(() => spoken.length > from, 'it to be answering');
    const before = { kept: kept(), held: (await spend()).heldUsd };
    const two_ = await send({ conversation, preset: 'jury', seats: three() });
    assert.equal(two_.a.ok, false); assert.equal(two_.a.code, 'busy', JSON.stringify(two_.a));
    assert.deepEqual({ kept: kept(), held: (await spend()).heldUsd }, before, 'its settings, its words and the day are as they were');
    assert.equal(spoken.length, from + 1);
    open(); assert.equal((await done(one.id)).ok, true);
  } finally { open(); script = null; }
});

/* ── 6. a mounted Roundtable page beside it ── */
const AVAILABLE: Speaker[] = ['gpt', 'anthropic', 'xai'];
const MODELS = { gpt: [{ id: 'gpt-6.1-sol', label: 'GPT 6.1 Sol' }], anthropic: [{ id: 'claude-opus-4-8', label: 'Claude Opus 4.8' }], xai: [{ id: 'grok-4.7', label: 'Grok 4.7' }] };
/** What the page's sidebar is given: the tables it lists and the one that is open. */
let nav: any = null;
const Nav = () => { nav = (useWorkspaceNavigation('roundtable')?.content as any)?.props ?? null; return null; };
const textOf = (n: any): string => (typeof n === 'string' ? n : (n?.children ?? []).map(textOf).join(''));
async function mounted(run_: (a: SpeakerRunArgs) => Promise<void>) {
  const root = TestRenderer.create(React.createElement(React.Fragment, null, React.createElement(Nav), React.createElement(RoundtableWorkspace, { connections: [], available: AVAILABLE, models: MODELS as never, runSpeaker: run_ })));
  await until(() => root.toJSON(), 'the page to be drawn');
  const buttons = (label: string) => root.root.findAll(n => n.type === 'button' && textOf(n).includes(label));
  await until(() => root.root.findAll(n => n.type === 'textarea' && String(n.props.placeholder).startsWith('Put a question')).length, 'the page with a table open');
  await pause(20);
  return { root, buttons, text: () => textOf(root.root), input: () => root.root.findAll(n => n.type === 'textarea' && String(n.props.placeholder).startsWith('Put a question'))[0]! };
}
function hisTable(name: string, more: Record<string, unknown> = {}) {
  const p = newProject(name); p.roundtable = { participants: ['anthropic', 'xai'], models: { anthropic: 'claude-opus-4-8', xai: 'grok-4.7' }, rounds: 1, locaiSource: 'off', spendCeiling: 1, spendPosture: selectedPosture('advisory', 1), ...more } as never;
  p.lastActiveChatId = p.chats[0]!.id; return p;
}

await proof('the_page_and_the_phone_write_one_list_and_neither_loses_the_others', 'roundtableStore.ts updateRoundtables; RoundtableWorkspace useSyncExternalStore', async () => {
  await pause(5);
  const mine = hisTable('His own made-up table'); updateRoundtables(now => [...now, mine]);
  const page = await mounted(speak);
  try {
    await until(() => nav?.selectedParent === mine.id, 'his table open');
    const theirs = await run({ text: 'asked on the made-up iPhone' });
    await until(() => nav.items.some((p: any) => p.id === theirs.projectId), 'the page lists it at once');
    assert.equal(nav.selectedParent, mine.id, 'his table stays open');
    const outside = hisTable('Put there from outside'); updateRoundtables(now => [...now, outside]);
    await until(() => nav.items.some((p: any) => p.id === outside.id), 'the page lists that too');
    g.prompt = () => 'Renamed on the Mac';
    page.root.root.findAll(n => n.type === 'button' && n.props['aria-label'] === 'Rename Chat 1')[0]!.props.onClick();
    await until(() => roundtableById(mine.id)!.chats[0]!.title === 'Renamed on the Mac', 'the page’s change');
    const all = await stored(), by = (id: string) => all.find(p => p.id === id)!;
    assert.equal(by(mine.id).chats[0]!.title, 'Renamed on the Mac');
    assert.ok(by(outside.id), 'the one from outside is still there');
    assert.deepEqual((by(theirs.projectId).chats[0]!.messages as any[]).map(m => m.content), ['asked on the made-up iPhone', ...(messages(theirs.projectId, theirs.chatId).slice(1).map(m => m.content))]);
    assert.equal(by(theirs.projectId).chats[0]!.messages.length, 3);
    for (const p of roundtables()) assert.equal(by(p.id).chats.reduce((n, c) => n + c.messages.length, 0), p.chats.reduce((n, c) => n + c.messages.length, 0), p.name);
  } finally { page.root.unmount(); }
});

await proof('the_page_shows_the_phones_answer_and_its_stop_ends_it', 'RoundtableWorkspace elsewhere; roundtableStore.ts beginRoundtableRun', async () => {
  await pause(5);
  const mine = hisTable('His open made-up table'); updateRoundtables(now => [...now, mine]);
  const page = await mounted(speak);
  script = async a => { a.onChunk('words the made-up page shows'); await aborted(a.signal); throw stopError({ confidence: 'actual', source: 'made-up', usd: 0.001 }); };
  try {
    await until(() => nav?.selectedParent === mine.id, 'his table open');
    assert.equal(page.buttons('Ask the room').length, 1); assert.equal(page.buttons('✕ Stop').length, 0);
    const { id, a } = await send({ conversation: `${mine.id}:${mine.chats[0]!.id}` }); assert.equal(a.ok, true, JSON.stringify(a));
    await until(() => page.text().includes('Claude is answering your iPhone') && JSON.stringify(page.root.toJSON()).includes('words the made-up page shows'), 'the page to show who is speaking');
    assert.equal(page.buttons('Ask the room').length, 0); assert.equal(page.buttons('✕ Stop').length, 1);
    page.buttons('✕ Stop')[0]!.props.onClick();
    const w = await done(id); assert.equal(w.stopped, true); assert.equal(w.ok, false);
    await until(() => page.buttons('Ask the room').length === 1 && !page.text().includes('is answering'), 'the page to be free again');
  } finally { script = null; page.root.unmount(); }
});

/* ── 11. the runner and the page's files ── */
await proof('a_producer_who_writes_twice_in_one_answer_keeps_both_files', 'RoundtableWorkspace runFileTool (the files as they are at this call)', async () => {
  await pause(5);
  const mine = hisTable('A made-up table with a Producer', { builder: 'anthropic' }); updateRoundtables(now => [...now, mine]);
  const answers: string[] = [];
  const page = await mounted(async a => { if (a.speaker === 'anthropic') for (const [name, content] of [['A.md', 'made-up first'], ['B.md', 'made-up second']]) answers.push(await a.onFileTool!('write_file', { name, content, why: 'made-up' })); a.onChunk('Written.'); a.onCost?.(0.001); });
  try {
    await until(() => nav?.selectedParent === mine.id, 'his table open');
    page.input().props.onChange({ target: { value: 'write two made-up files' } });
    await until(() => page.input().props.value === 'write two made-up files', 'the words in the composer');
    page.buttons('Ask the room')[0]!.props.onClick();
    await until(() => roundtableById(mine.id)!.chats[0]!.messages.length === 3, `the two seats (${answers})`);
    await until(() => !roundtableRun(mine.id, mine.chats[0]!.id), 'the end');
    assert.deepEqual(answers.map(x => x.slice(0, 12)), ['Created A.md', 'Created B.md']);
    assert.deepEqual((await stored()).find(p => p.id === mine.id)!.files.map(f => [f.name, f.text]), [['A.md', 'made-up first'], ['B.md', 'made-up second']]);
  } finally { page.root.unmount(); }
});

await proof('the_loop_alone_speaks_in_the_same_order_every_time_and_ends_once', 'roundtableRunner.ts runRoundtableDebate onDone', async () => {
  const project = hisTable('A made-up runner table');
  const cfg: RoundtableConfig = { participants: ['xai', 'gpt', 'anthropic'], models: { xai: 'grok-4.7', gpt: 'gpt-6.1-sol', anthropic: 'claude-opus-4-8' }, systemPrompt: 'made-up', spendCeiling: 1, spendPosture: selectedPosture('advisory', 1), rounds: 2, locaiSource: 'off', builder: null };
  const once = async (p: ChatProject) => {
    const order: Array<[string, number]> = []; let ends = 0;
    const r = await runRoundtableDebate({ project: p, chatId: p.chats[0]!.id, cfg, transcript: [], seed: { role: 'user', content: 'made-up', ts: 1 }, signal: new AbortController().signal }, { speak: async a => { a.onChunk('made-up'); a.onCost?.(0.001); } }, { onSeatStart: s => order.push([s.speaker, s.index]), onDone: () => { ends++; } });
    return { order, ends, r };
  };
  const a = await once(project), b = await once(project);
  assert.deepEqual(a.order, [['xai', 0], ['gpt', 1], ['anthropic', 2], ['xai', 3], ['gpt', 4], ['anthropic', 5]]); assert.deepEqual(b.order, a.order);
  assert.deepEqual([a.ends, b.ends, a.r.messages.length], [1, 1, 7]); near(a.r.spentUsd, 0.006, 'the sum');
  const refused = await once({ ...project, roundtable: { ...project.roundtable!, stanceId: 'editorial' } });
  assert.ok(refused.r.refused, 'no Producer'); assert.deepEqual([refused.ends, refused.order], [1, []]);
});

/* ── 13. the phone's receipt ── */
await proof('the_phones_receipt_and_the_macs_quote_are_one_number', 'pocket/offer.ts tableCost/waysFor; composerMath.ts quoteTable', async () => {
  const c = composer(), ways = waysFor(c).map(p => p.id);
  assert.ok(ways.includes('panel') && ways.length >= 6); assert.ok(!ways.includes('editorial'));
  assert.ok(c.roundtable.presets.filter(p => p.needs.producer || p.needs.files).every(p => !ways.includes(p.id)));
  const t = { ...newTable(c, ['openai', 'anthropic', 'xai']), model: { openai: 'gpt-6.1-sol', anthropic: 'claude-opus-4-8', xai: 'grok-4.7' }, values: { openai: GPT().values, anthropic: CLAUDE().values, xai: GROK().values } as never };
  t.room.rounds = 2;
  const ask = 'made-up question about kettles', one = await run({ seats: three(), rounds: 2 });
  near(one.a.result.usd, tableCost(c, t, ask.length).usd, 'the first');
  // What the composer counts: his words now, and his and every seat's before (composer.ts `spoken`).
  const before = ask.length + one.w.turns!.reduce((n, x) => n + x.text.length, 0);
  const two_ = await run({ seats: three(), rounds: 2, conversation: `${one.projectId}:${one.chatId}` });
  near(two_.a.result.usd, tableCost(c, t, ask.length + before).usd, 'going on');
  assert.ok(two_.a.result.usd > one.a.result.usd);
});

/* ── after the second review ── */
await proof('his_phones_own_hard_stop_holds_a_table_that_only_warns', 'roundtableRunner.ts limitUsd own budget; worldsTable.ts own; inferenceBroker.ts reserve', async () => {
  const seen: any[] = [];
  freshDesk({ speak: a => { seen.push(a.trace!.budget); return realSpeak(a); } });
  try {
    const before = await spend(), OWN = 0.3;
    const { w } = await wire(7000, () => run({ seats: [PLAIN_CLAUDE(), GPT()], rounds: 3, hard: false, target: 0.05, hardStopUsd: OWN }));
    for (const b of seen) assert.deepEqual(b.map((x: any) => [x.mode, x.ceilingUsd]), [['advisory', 0.05], ['hard', OWN]]);
    assert.ok(w.turns!.some(t => t.status === 'completed') && w.turns!.some(t => t.status === 'skipped'), JSON.stringify(w.turns!.map(t => [t.status, t.spentUsd, t.line])));
    const paid = w.turns!.reduce((n, t) => n + (t.spentUsd ?? 0), 0);
    assert.ok(paid > 0.1 && paid <= OWN, `spent ${paid}`); assert.ok((w.spentUsd ?? 0) <= OWN);
    for (const t of w.turns!.filter(t => t.status === 'skipped')) assert.match(t.line!, /\$0\.30/);
    const after = await spend(); near(after.heldUsd, 0, 'nothing held'); assert.ok(after.spentUsd - before.spentUsd <= OWN + 1e-6);
    // Used up (a provider that billed past what it could): one stop for the whole answer, in the name of his ceiling.
    await wire(20000, async sent => {
      const over = await run({ seats: [PLAIN_CLAUDE(), GPT()], rounds: 3, hard: false, target: 0.05, hardStopUsd: OWN });
      assert.deepEqual(sent, ['anthropic'], 'nobody after it'); assert.match(over.w.line!, /Hard Stop target \$0\.30 reached/); assert.match(over.w.line!, /your own Hard Stop/);
    });
  } finally { freshDesk(); }
});

await proof('past_the_target_of_a_warning_table_it_says_so_and_goes_on', 'roundtableRunner.ts onNotice; worldsTable.ts passed; pocket/state.ts note', async () => {
  freshDesk({ speak: realSpeak });
  try {
    const { id, w } = await wire(3000, () => run({ seats: [PLAIN_CLAUDE(), GPT()], rounds: 2, hard: false, target: 0.05 }));
    assert.deepEqual(w.turns!.map(t => t.status), ['completed', 'completed', 'completed', 'completed'], w.line); assert.equal(w.ok, true);
    const said = eventsOf(id).filter(m => m.type === 'ask.delta' && m.body.line);
    assert.equal(said.length, 1); assert.equal(said[0]!.body.line, 'Past the $0.05 you set as the target; they keep going.'); assert.equal(said[0]!.body.turnIndex, undefined);
    assert.equal((w as any).note, said[0]!.body.line); assert.equal(w.line, 'Past the $0.05 you set as the target.');
  } finally { freshDesk(); }
});

await proof('a_seat_that_was_billed_is_never_told_as_skipped_or_free', 'worldsTable.ts onMessage spentUsd/status', async () => {
  let n = 0;
  script = async a => {
    if (a.speaker === 'anthropic') { if (n++) throw new BudgetExceededError(0, 2, 1, 'made-up-budget'); a.onCost?.(0.002); a.onFinishReason?.('length', 100); return; }
    if (a.speaker !== 'xai') return false;
    a.onChunk('Said with no word of its cost.');
  };
  try {
    const { w } = await run({ seats: three() }), [, claude, grok] = w.turns!;
    assert.equal(n, 2, 'the continuation was asked for and refused');
    assert.equal(claude!.status, 'failed'); near(claude!.spentUsd, 0.002, 'what it cost'); assert.match(claude!.line!, /\$2\.0|ceiling|remain|Hard Stop/i);
    assert.deepEqual([grok!.status, grok!.spentUsd], ['completed', null]); assert.equal(w.spentUsd, null);
  } finally { script = null; }
});

await proof('a_follow_up_keeps_what_he_set_at_the_mac', 'worldsTable.ts asLeft/room', async () => {
  const mine = await run(), at = `${mine.projectId}:${mine.chatId}`, was = roundtableById(mine.projectId)!;
  const his = { ...was.roundtable!, builder: 'anthropic', locaiSource: 'auto', participants: ['xai', 'anthropic'] } as never;
  updateRoundtables(now => now.map(p => (p.id === mine.projectId ? { ...p, roundtable: his, systemPrompt: 'His own made-up prompt' } : p)));
  for (const text of ['one made-up follow-up', 'and another made-up one']) {
    const from = spoken.length; await run({ conversation: at, preset: 'jury', seats: three(), text });
    const p = roundtableById(mine.projectId)!;
    assert.deepEqual(p.roundtable, his); assert.equal(p.systemPrompt, 'His own made-up prompt');
    assert.deepEqual(spoken.slice(from).map(c => c.speaker), ['gpt', 'anthropic', 'xai'], 'this answer is as the phone asked');
    assert.ok((spoken[from] as any).system.startsWith(stanceById('jury')!.prompt.trim()), 'behaving as the phone asked'); assert.ok((spoken[from] as any).system.includes('His own made-up prompt'), 'his own words for the table stay');
  }
  const free = await run(), there = `${free.projectId}:${free.chatId}`;
  for (const [preset, seats] of [['jury', three()], ['panel', two()]] as const) {
    await run({ conversation: there, preset, seats, text: `made-up ${preset}` });
    const p = roundtableById(free.projectId)!;
    assert.equal((p.roundtable as any).stanceId, preset); assert.equal((p.roundtable as any).participants.length, seats.length); assert.equal(p.systemPrompt, stanceById(preset)!.prompt);
  }
});

await proof('another_presets_words_and_verdict_do_not_go_along', 'worldsTable.ts project stanceId/systemPrompt; roundtable.ts verdictInstruction', async () => {
  const t = await run({ preset: 'panel' });
  updateRoundtables(now => now.map(p => (p.id === t.projectId ? { ...p, roundtable: { ...p.roundtable!, participants: ['xai', 'anthropic'] } as never } : p)));
  const from = spoken.length;
  await run({ conversation: `${t.projectId}:${t.chatId}`, preset: 'jury', text: 'a made-up question for the jury' });
  for (const c of spoken.slice(from) as any[]) { assert.ok(c.system.includes(stanceById('jury')!.prompt.trim())); assert.ok(!c.system.includes(stanceById('panel')!.prompt.trim()), 'the panel’s words are gone'); assert.match(c.system, /VERDICT:/); }
  const p = roundtableById(t.projectId)!;
  assert.equal((p.roundtable as any).stanceId, 'panel'); assert.equal(p.systemPrompt, stanceById('panel')!.prompt, 'the room stays his');
});

/* ── a warning table that searches, under the phone's own ceiling ── */
await proof('under_his_own_ceiling_a_search_nobody_can_bound_is_left_out_and_said', 'roundtableRunner.ts own; inferenceBroker.ts withheldHostedTools; worldsTable.ts left', async () => {
  freshDesk({ speak: realSpeak });
  try {
    const seats = [{ ...GPT(), values: { effort: 'low', tools: ['webSearch'] } }, PLAIN_CLAUDE()], OWN = 1, before = await spend();
    /** Was the search tool in what GPT was sent? */
    const searches: boolean[] = [], watched = () => { const inner = g.fetch; g.fetch = ((i: unknown, init?: RequestInit) => { if (/openai/.test(String(i))) searches.push(/"web_search/.test(String(init?.body))); return inner(i, init); }) as typeof fetch; };
    await wire(1000, async sent => {
      watched(); const { w } = await run({ seats, hard: false, target: 0.05, hardStopUsd: OWN });
      assert.deepEqual(sent, ['gpt', 'anthropic']); assert.deepEqual(w.turns!.map(t => t.status), ['completed', 'completed'], JSON.stringify(w.turns!.map(t => [t.status, t.line])));
      assert.ok(w.turns!.reduce((n, t) => n + (t.spentUsd ?? 0), 0) <= OWN);
      assert.deepEqual(searches, [false], 'the tool is kept out, the seat still answers'); assert.match(w.turns![0]!.line ?? '', /search/i, 'and it says so'); assert.equal(w.turns![1]!.line, undefined);
    }, 1);
    const after = await spend(); near(after.heldUsd, 0, 'nothing held'); assert.ok(after.spentUsd - before.spentUsd <= OWN);
    // The ceiling still stops it: what is known cannot pass it, search or not.
    const small = 0.3;
    await wire(7000, async () => {
      const { w } = await run({ seats, rounds: 3, hard: false, target: 0.05, hardStopUsd: small });
      const paid = w.turns!.reduce((n, t) => n + (t.spentUsd ?? 0), 0);
      assert.ok(paid > 0 && paid <= small, `${paid}`); assert.ok(w.turns!.some(t => t.status === 'skipped' && /\$0\.30/.test(t.line ?? '')), JSON.stringify(w.turns!.map(t => [t.status, t.spentUsd, t.line])));
    }, 1);
    // A table with a Hard Stop of its own is as strict as before.
    searches.length = 0; await wire(1000, async () => { watched(); await run({ seats, hard: true, target: 1, hardStopUsd: OWN }); assert.deepEqual(searches, [false], 'the tool is kept out, the seat still answers'); });
  } finally { freshDesk(); }
});

/* ── two tabs: the store loaded twice more, each with its own memory, over the one IndexedDB, BroadcastChannel and Web Locks ── */
await proof('two_tabs_never_write_over_each_other_and_an_unreadable_store_is_left_alone', 'roundtableStore.ts catchUp/save/alone', async () => {
  const { build } = createRequire(resolve('package.json'))('esbuild') as typeof import('esbuild');
  const out = mkdtempSync(join(tmpdir(), 'roundtable-tab-')); dirs.push(out);
  await build({ entryPoints: [resolve('src/utils/roundtableStore.ts')], outfile: join(out, 'store.mjs'), bundle: true, format: 'esm', platform: 'node', logLevel: 'silent' });
  let tabs = 0; const tab = () => import(`${join(out, 'store.mjs')}?tab=${++tabs}`) as Promise<typeof import('../../src/utils/roundtableStore')>;
  assert.ok((globalThis.navigator as any)?.locks?.request && typeof BroadcastChannel === 'function', 'this Node has both');
  const table_ = (name: string) => { const p = newProject(name); return (now: ChatProject[]) => [...now, p]; };
  const names = async () => (JSON.parse(String(await idbGet('chatproj:compare'))) as ChatProject[]).map(p => p.name).sort();
  const empty = async () => { await flushRoundtables(); await pause(20); await idbPut('chatproj:compare', '[]'); };
  // Both write at once.
  await empty(); const A = await tab(), B = await tab(); await A.loadRoundtables(); await B.loadRoundtables();
  A.updateRoundtables(table_('made-up A')); B.updateRoundtables(table_('made-up B'));
  await Promise.all([A.flushRoundtables(), B.flushRoundtables()]);
  assert.deepEqual(await names(), ['made-up A', 'made-up B']);
  // A read again while a change is still on its way.
  A.updateRoundtables(table_('made-up C')); const again = A.loadRoundtables(); A.updateRoundtables(table_('made-up D')); await again; await A.loadRoundtables(); await A.flushRoundtables();
  assert.deepEqual(await names(), ['made-up A', 'made-up B', 'made-up C', 'made-up D']);
  for (const n of ['made-up A', 'made-up B', 'made-up C', 'made-up D']) assert.ok(A.roundtables().some(p => p.name === n), n);
  // One that only ever read an empty list, and is told of nothing, then changes something.
  await empty(); const channel = g.BroadcastChannel; g.BroadcastChannel = undefined;
  try {
    const C = await tab(); await C.loadRoundtables(); assert.equal(C.roundtables().length, 0);
    const D = await tab(); await D.loadRoundtables(); D.updateRoundtables(table_('made-up other tab')); await D.flushRoundtables();
    C.updateRoundtables(table_('made-up late')); await C.flushRoundtables();
    assert.deepEqual(await names(), ['made-up late', 'made-up other tab']); assert.equal(C.roundtables().length, 2);
  } finally { g.BroadcastChannel = channel; }
  // A store that cannot be read.
  const stored_ = String(await idbGet('chatproj:compare')), proto = (globalThis as any).IDBObjectStore.prototype, get = proto.get;
  const E = await tab();
  proto.get = function (this: unknown, k: unknown) { if (k === 'chatproj:compare') throw new Error('made-up read failure'); return get.call(this, k); };
  try {
    await E.loadRoundtables(); E.updateRoundtables(table_('made-up kept')); await E.flushRoundtables();
    assert.equal(E.roundtables().length, 1);
  } finally { proto.get = get; }
  assert.equal(String(await idbGet('chatproj:compare')), stored_, 'never written over');
  E.updateRoundtables(table_('made-up next')); await E.flushRoundtables();
  assert.deepEqual(await names(), ['made-up kept', 'made-up late', 'made-up next', 'made-up other tab']);
});

/* ══ v69.s2.distill: a conversation into a frozen build plan ══ */
const distill = (name: string, sourceRef: string, check: () => Promise<void>) => provesAsync({ claim: undefined as never, evidence: ['production-behavior', 'production-callsite'], id: `v69.s2.distill.${name}`, sourceRef }, check);
const AT = Date.UTC(2030, 0, 2, 12);
/* his conversations */
const say = (id: string, text: string, more: Record<string, unknown> = {}) => ({ id, role: 'user', text, source: 'typed', ...more });
const reply = (id: string, text: string, more: Record<string, unknown> = {}) => ({ id, role: 'assistant', generatedText: text, heardText: text, delivery: 'completed', source: 'apple-intelligence', route: { answeredBy: 'apple' }, ...more });
const tia = (turns: unknown[], id = 'made-up-talk', title = 'Made-up kettle talk'): DistillSource => ({ kind: 'tia', id, title, session: { turns: turns as never } });
const PLAIN = tia([say('u1', 'The kettle page must show the water temperature in big digits.'), reply('a1', 'Then the page reads the sensor every second and shows it in src/kettle.ts.')]);

/* the two senders */
const booked: Array<{ provider: string; model: string; usd: number; taskId: string; receipt?: any }> = [], asked: SpeakerRunArgs[] = [], here: Array<{ system: string; user: string; maxTokens: number }> = [];
const receiptOf = (usd: number) => ({ usd, confidence: 'actual', source: 'made-up' });
const PLAN = `# Kettle page — Build Plan
## Goal & Scope
A made-up page that shows the kettle. [T1]
## Locked Decisions
- Big digits. [T1]
## Phase 1: the page
Draw it. [T1]
## Steps
1. Read the sensor. [T2]
## Acceptance criteria
The digits change. [T1]
## Claim Appendix
- [T1] The kettle page shows the water temperature in big digits. (proof: behaviour)
`;
let cloud: (a: SpeakerRunArgs) => Promise<void> = async () => {};
let localAnswer: (user: string, o: { maxTokens: number; signal: AbortSignal; onText?: (p: string) => void }) => Promise<string> = async () => '';
const answersWith = (text: string, usd = 0.011) => async (a: SpeakerRunArgs) => { a.onChunk(text.slice(0, 9)); a.onChunk(text.slice(9)); a.onCost?.(usd, receiptOf(usd) as never); a.onFinishReason?.('stop', a.maxTokens); };
const paidEntry = (model: string, price: { input: number; output: number } | null, more: Record<string, unknown> = {}) => ({ speaker: 'anthropic' as Speaker, model: { provider: 'anthropic', model, label: `Made-up ${model}`, context: 200_000, output: { max: 16_000 }, price, ...more } as never });
let permitted: Record<string, boolean> = {};
const host: DistillHost = {
  paid: () => [paidEntry('made-up-large', { input: 3, output: 15 }), paidEntry('made-up-unpriced', null)],
  local: () => ({ key: 'made-up-local', name: 'Made-up local', context: 16_384, output: 768 }),
  speak: async a => { asked.push(a); await cloud(a); },
  askLocal: key => async (system, user, o) => { assert.equal(key, 'made-up-local'); here.push({ system, user, maxTokens: o.maxTokens }); return localAnswer(user, o); },
  permitted: () => permitted as never,
  booked: (provider, m, usd, o) => { booked.push({ provider, model: m, usd, ...o }); },
};
const [LOCAL, PAID, UNPRICED] = distillModels(host) as [DistillModel, DistillModel, DistillModel];
const clean = () => { booked.length = 0; asked.length = 0; here.length = 0; permitted = {}; cloud = answersWith(PLAN); localAnswer = async () => ''; };
const make = (source: DistillSource, m = PAID, signal = new AbortController().signal) => distillBuildPlan({ source, model: m, signal, at: AT }, host);
const sent = () => asked.map(a => `${a.system}\n${a.messages.map(x => x.content).join('\n')}`).join('\n');

await distill('every_turn_of_all_three_kinds_is_in_the_stream', 'distillBuildPlan.ts normalizeTranscript/tiaTurn/renderTranscript', async () => {
  const talk = [say('u1', 'made-up one'), reply('a1', 'made-up two'), reply('a2', 'made-up all of it, unheard tail', { delivery: 'interrupted', heardText: 'made-up all of' }), reply('a3', 'made-up never heard', { delivery: 'cancelled', heardText: '' }), say('u2', '')];
  const t = normalizeTranscript(tia(talk));
  assert.equal(t.length, talk.length); assert.deepEqual(t.map(x => x.n), [1, 2, 3, 4, 5]);
  assert.deepEqual(t.map(x => [x.who, x.owner, x.text]), [['Ty', true, 'made-up one'], ['TIA (Apple on device)', false, 'made-up two'], ['TIA (Apple on device)', false, 'made-up all of'], ['TIA (Apple on device)', false, ''], ['Ty', true, '']]);
  assert.match(t[2]!.note!, /cut off here/); assert.match(t[3]!.note!, /before anything was heard/); assert.equal(t[1]!.note, undefined);
  const read = renderTranscript(t); for (let n = 1; n <= 5; n++) assert.ok(read.includes(`[T${n}] `)); assert.match(read, /\[T5\] Ty: \(said nothing\)/); assert.ok(!read.includes('unheard tail') && !read.includes('never heard'));
  const chat: DistillSource = { kind: 'interact', id: 'c', title: 'made-up', by: 'Made-up signer', messages: [
    { role: 'user', content: 'made-up ask', attachments: [{ name: 'sketch.png' }] }, { role: 'assistant', content: '', effectiveModel: 'made-model-a', failure: { safeMessage: 'The made-up provider fell.' } },
    { role: 'assistant', content: 'made-up pictures', effectiveModel: 'made-model-b', generatedImages: ['x', 'y'], producedFiles: [{ name: 'page.html' }] }, { role: 'assistant', content: 'made-up unsigned' }] as never };
  const c = normalizeTranscript(chat);
  assert.deepEqual(c.map(x => [x.n, x.who, x.text]), [[1, 'Ty', 'made-up ask'], [2, 'made-model-a', ''], [3, 'made-model-b', 'made-up pictures'], [4, 'Made-up signer', 'made-up unsigned']]);
  assert.deepEqual(c.map(x => x.files), [['sketch.png'], [], ['page.html'], []]);
  assert.equal(c[1]!.note, 'The made-up provider fell.'); assert.match(c[2]!.note!, /2 pictures/);
  const room: DistillSource = { kind: 'roundtable', id: 'r', title: 'made-up', messages: [
    { role: 'user', content: 'made-up question', ts: 1 }, { role: 'assistant', content: 'made-up view', speaker: 'anthropic', model: 'made-model-c', participation: { status: 'completed' }, ts: 2 },
    { role: 'assistant', content: '', speaker: 'xai', model: 'made-model-d', participation: { status: 'skipped', reason: 'Made-up reason it was not asked.' }, ts: 3 }] as never };
  const r = normalizeTranscript(room);
  assert.deepEqual(r.map(x => [x.n, x.who, x.owner]), [[1, 'Ty', true], [2, 'Claude (made-model-c)', false], [3, 'Grok (made-model-d)', false]]);
  assert.equal(r[2]!.note, 'Made-up reason it was not asked.'); assert.match(renderTranscript(r), /\[T3\] Grok \(made-model-d\): \(said nothing\)\n {2}\(Made-up reason/);
});

await distill('a_private_turn_stays_on_the_mac_unless_its_source_is_on', 'distillBuildPlan.ts withoutPrivate; tai/sourcePolicy.ts cloudSafeHistory(paid)', async () => {
  const talk = tia([say('u1', 'The kettle page must show the water temperature.'), say('u2', 'Mail says the secret made-up launch word is Marmalade.', { restrictedSources: ['mail'] }),
    reply('a2', 'Marmalade it is, locally answered.'), say('u3', 'My calendar holds Quince on Friday.', { paidSources: ['calendar'] })]);
  clean();
  const r = await make(talk);
  for (const word of ['Marmalade', 'Quince']) assert.ok(!sent().includes(word), `${word} went out`);
  for (const n of [1, 2, 3, 4]) assert.ok(sent().includes(`[T${n}] `), `[T${n}]`);
  assert.match(sent(), /\[T2\] Ty: \(kept on this Mac: it carries your Mail\)/); assert.match(sent(), /\[T4\] Ty: \(kept on this Mac: it carries your calendar\)/);
  assert.match(r.plan.markdown, /Not read for this plan[^\n]*\[T2\] \[T3\] \[T4\]/, 'the local answer made after the Mail stays too');
  clean(); permitted = { mail: true }; await make(talk);
  assert.ok(sent().includes('secret made-up launch word is Marmalade') && sent().includes('locally answered')); assert.ok(!sent().includes('Quince'));
  clean(); localAnswer = async () => 'made-up [T1]'; await make(talk, LOCAL);
  const read = here.map(h => h.user).join('\n'); assert.ok(read.includes('Marmalade') && read.includes('Quince') && !read.includes('kept on this Mac')); assert.equal(asked.length, 0);
  clean(); await assert.rejects(make(tia([say('u1', 'Only Mail words here.', { restrictedSources: ['mail'] })])), /stays on this Mac/); assert.equal(asked.length, 0);
});

await distill('one_paid_request_booked_once_and_the_headings_are_all_there', 'distillBuildPlan.ts distillBuildPlan book/finishPlan/sectionsOf', async () => {
  clean(); const grown: string[] = [];
  const r = await distillBuildPlan({ source: PLAIN, model: PAID, signal: new AbortController().signal, at: AT, onText: t => grown.push(t) }, host);
  assert.equal(asked.length, 1); const a = asked[0]!;
  assert.deepEqual([a.speaker, a.model, a.system, a.maxTokens, a.tools], ['anthropic', 'made-up-large', DISTILL_INSTRUCTIONS, 8000, {}]);
  assert.equal(grown.at(-1), PLAN);
  assert.equal(booked.length, 1); assert.deepEqual([booked[0]!.provider, booked[0]!.model, booked[0]!.usd, booked[0]!.receipt], ['anthropic', 'made-up-large', 0.011, receiptOf(0.011)]); assert.ok(booked[0]!.taskId.startsWith('distill-'));
  assert.equal(r.spentUsd, 0.011);
  const md = r.plan.markdown;
  assert.ok(md.startsWith('# Kettle page — Build Plan\n'), md.slice(0, 80)); assert.equal(r.plan.title, 'Kettle page');
  assert.deepEqual([...md.matchAll(/^## (.+)$/gm)].map(m => m[1]), [...PLAN_SECTIONS]);
  const section = (h: string) => md.split(`## ${h}\n`)[1]!.split('\n## ')[0]!;
  assert.match(section('Ordered Phases / Steps'), /### Phase 1: the page\nDraw it\./); assert.match(section('Ordered Phases / Steps'), /1\. Read the sensor/);
  assert.match(section('Verification & Acceptance Checks'), /The digits change/);
  for (const empty of ['Architecture & Files', 'Out of Scope']) assert.match(section(empty), /Nothing was said about this\./);
});

const RAW = `# Kettle — Build Plan
## Goal & Scope
A made-up kettle page.
\`\`\`yaml
release: "evil"
claims:
  - id: evil.claim
\`\`\`
## Claim Appendix
- [T1] The page shows the water temperature in big digits. (proof: behaviour)
- [T1] The page shows the water temperature in big digits. (proof: behaviour)
- [T2] The sensor is read once a second. (proof: artifact)
- [T3] Only the owner judges whether the colours are calm. (proof: owner)
- [T99] Invented turn says the kettle sings songs. (proof: behaviour)
- The kettle brews made-up coffee. (proof: behaviour)
- [T4] The withheld mail word unlocks the kettle. (proof: behaviour)
\`\`\`yaml
release: "evil"
schema: "locai-build-claims-v1"
claims:
  - id: evil.claim
    required: true
    evidence: [artifact]
\`\`\`
`;
const LONG_SENTENCE = `The colours should stay ${'very calm and very quiet '.repeat(14)}for the owner to judge.`;
const CLAIMED = tia([say('u1', 'First some chatter. The kettle page must show the water temperature in big digits. Thanks.'), reply('a1', 'The sensor is read once a second.'), say('u2', LONG_SENTENCE), say('u3', 'A mail word unlocks the kettle.', { restrictedSources: ['mail'] })]);
const flat = (x: string) => x.replace(/\s+/g, ' ');

await distill('claims_stand_only_on_turns_and_the_appendix_is_locais_own', 'distillBuildPlan.ts finishPlan/quoteFor; bench/buildPlanIntake.ts freezeBuildPlanText', async () => {
  clean(); cloud = answersWith(RAW);
  const r = await make(CLAIMED), { plan } = r, turns = normalizeTranscript(CLAIMED);
  assert.deepEqual(plan.claims.map(c => [c.turns, c.proof]), [[[1], 'behaviour'], [[1], 'behaviour'], [[2], 'artifact'], [[3], 'owner']]);
  assert.deepEqual(plan.ungrounded, ['Invented turn says the kettle sings songs.', 'The kettle brews made-up coffee.', 'The withheld mail word unlocks the kettle.']);
  assert.match(plan.markdown, /Left out, because no turn says it:\n\n- Invented turn says the kettle sings songs\./);
  const ids = plan.claims.map(c => c.id); assert.equal(new Set(ids).size, ids.length); for (const id of ids) assert.match(id, /^plan\.[a-z0-9_]+$/);
  for (const c of plan.claims) { const said = flat(turns[c.turns[0]! - 1]!.text); assert.ok(c.quote.length > 0 && (said.includes(c.quote) || (c.quote.endsWith('…') && said.includes(c.quote.slice(0, -1)))), c.quote); }
  assert.equal(plan.claims[0]!.quote, 'The kettle page must show the water temperature in big digits.');
  assert.ok(plan.claims[3]!.quote.endsWith('…') && plan.claims[3]!.quote.length <= 220, plan.claims[3]!.quote);
  assert.equal(plan.markdown.match(/^\s*```ya?ml\s*$/gim)!.length, 1);
  const yaml = plan.markdown.split('```yaml\n')[1]!.split('\n```')[0]!;
  assert.ok(!yaml.includes('evil')); assert.match(yaml, /resolution: OWNER_SMOKE/); assert.match(yaml, /evidence: \[production-behavior\]/); assert.match(yaml, /evidence: \[artifact\]/);
  assert.equal(r.refused, '');
  const receipt = await freezeBuildPlanText(planFileName(plan.title), plan.markdown);
  assert.deepEqual(receipt.claims.map((c: any) => c.id), ids); assert.deepEqual(r.receipt!.claims.map((c: any) => c.id), ids);
  assert.equal(r.receipt!.sha256, createHash('sha256').update(plan.markdown).digest('hex'));
  // A short claim, one in another script and a long list: each is kept, none silently.
  const many = ['- [T1] Show UI. (proof: behaviour)', '- [T1] アプリは落ち着いている必要があります (proof: owner)', ...Array.from({ length: 45 }, (_, i) => `- [T1] The made-up kettle stays calm, number ${i}.`)];
  const more = finishPlan(`# X — Build Plan\n## Claim Appendix\n${many.join('\n')}\n`, turns, { title: 'made-up', by: 'x', at: AT });
  assert.equal(more.claims.length, many.length); assert.deepEqual(more.ungrounded, []);
  assert.deepEqual(more.claims.slice(0, 2).map(c => c.text), ['Show UI.', 'アプリは落ち着いている必要があります']);
  const all = more.claims.map(c => c.id); assert.equal(new Set(all).size, all.length); for (const id of all) assert.match(id, /^plan\.[a-z0-9_]+$/);
  assert.deepEqual((await freezeBuildPlanText('X_BUILD_PLAN.md', more.markdown)).claims.map((c: any) => c.id), all);
});

await distill('a_file_nobody_named_is_listed', 'distillBuildPlan.ts filesIn/unnamedFiles', async () => {
  const talk: DistillSource = { kind: 'interact', id: 'f', title: 'made-up', by: 'x', messages: [{ role: 'user', content: 'Put the clock in src/kettle.ts please.' }, { role: 'assistant', content: 'Done.', producedFiles: [{ name: 'notes.md' }] }] as never };
  const plan = finishPlan('# X — Build Plan\n## Architecture & Files\n- `src/kettle.ts` shows it. [T1]\n- notes.md says why. [T2]\n- `src/invented/boiler.py` boils.\n- And styles.css.\n', normalizeTranscript(talk), { title: 'made-up', by: 'x', at: AT });
  assert.deepEqual(plan.unnamedFiles, ['src/invented/boiler.py', 'styles.css']);
  assert.match(plan.markdown, /Named in this plan and by nobody[^\n]*\n\n- `src\/invented\/boiler\.py`\n- `styles\.css`/);
  const slashes = finishPlan('# X — Build Plan\n## Goal & Scope\nIt needs read/write access, and/or 24/7. upkeep, in src/utils/clock.ts too.\n', normalizeTranscript(talk), { title: 'made-up', by: 'x', at: AT });
  assert.deepEqual(slashes.unnamedFiles, ['src/utils/clock.ts'], 'words with a slash are no files');
});

await distill('a_plan_with_no_grounded_claim_has_its_text_and_no_receipt', 'distillBuildPlan.ts distillBuildPlan refused; openPlanInHub', async () => {
  clean(); cloud = answersWith('# Kettle — Build Plan\n## Goal & Scope\nA made-up page.\n## Claim Appendix\n- Nothing anybody said, at length. (proof: behaviour)\n');
  const r = await make(PLAIN);
  assert.match(r.plan.markdown, /A made-up page\./); assert.equal(r.receipt, null); assert.match(r.refused, /No claim in it is backed/); assert.equal(r.spentUsd, 0.011);
  let seeds = 0; const off = subscribeHubSeed(() => { seeds++; });
  try { await assert.rejects(openPlanInHub(r), /No claim in it is backed/); assert.equal(seeds, 0); } finally { off(); }
});

await distill('the_local_model_writes_part_by_part_free_and_sealed', 'distillBuildPlan.ts DISTILL_PARTS; ask() local', async () => {
  clean(); saveCloudPrefs({ zeroEgress: true });
  try {
    localAnswer = async (user, o) => { const i = here.length - 1, text = i === 0 ? '# Local kettle — Build Plan\n## Goal & Scope\nA made-up page. [T1]' : DISTILL_PARTS[i]!.title === 'Claim Appendix' ? '- [T1] The kettle page shows the water temperature in big digits. (proof: behaviour)' : `## ${DISTILL_PARTS[i]!.title}\nmade-up part ${i} [T1]`; o.onText?.(text); return text; };
    const r = await make(PLAIN, LOCAL);
    assert.equal(here.length, DISTILL_PARTS.length); here.forEach((h, i) => { assert.ok(h.maxTokens <= 768, `${h.maxTokens}`); assert.ok(h.user.includes(DISTILL_PARTS[i]!.ask) && h.user.includes('[T2] ')); });
    assert.deepEqual([asked.length, booked.length, r.spentUsd], [0, 0, 0]);
    assert.equal(r.plan.title, 'Local kettle'); assert.match(r.plan.markdown, /## Out of Scope\n\nmade-up part 5 \[T1\]/); assert.equal(r.plan.claims.length, 1); assert.ok(r.receipt, r.refused);
    assert.equal(r.plan.markdown.match(/^## Locked Decisions$/gm)!.length, 1);
  } finally { saveCloudPrefs({ zeroEgress: false }); }
});

await distill('a_long_conversation_is_read_whole_in_stretches', 'distillBuildPlan.ts stretches/roomFor', async () => {
  const long = (i: number, size: number) => Array.from({ length: Math.ceil(size / 12) }, (_, k) => `w${i}-${String(k).padStart(6, '0')}`).join(' ');
  const talk = tia([...Array.from({ length: 11 }, (_, i) => say(`u${i}`, long(i, i === 4 ? 120_000 : 4_000))), say('last', 'The end.')]);
  const turns = normalizeTranscript(talk);
  /** Every character of every line in exactly one stretch: the pieces, without their "goes on" heads, are the lines. */
  const whole = (pieces: string[], t: DistillTurn[]) => assert.equal(pieces.map(p => p.replace(/^\[T\d+\] [^\n:]+? \(goes on\): /, '')).join('').split('\n\n').join(''), renderTranscript(t).split('\n\n').join(''));
  const cut = stretches(turns, 1000); assert.ok(cut.length > 100); for (const p of cut) { assert.ok(p.length <= 1000, `${p.length}`); assert.match(p, /^\[T\d+\] /); } whole(cut, turns);
  clean(); localAnswer = async user => (user.includes(DISTILL_NOTES_ASK) ? '- a made-up note [T1]' : 'made-up [T1]');
  const r = await make(talk, LOCAL), notes = here.filter(h => h.user.includes(DISTILL_NOTES_ASK));
  assert.ok(notes.length >= 3, `${notes.length} stretches`); assert.equal(here.length, notes.length + DISTILL_PARTS.length);
  whole(notes.map(h => h.user.slice(0, -(DISTILL_NOTES_ASK.length + 2))), turns);
  for (const h of here) { assert.ok(h.maxTokens <= 768); assert.ok(h.user.length < 52_000, `${h.user.length}`); }
  for (const h of here.slice(notes.length)) assert.match(h.user, /Notes of the conversation/);
  assert.deepEqual([booked.length, r.spentUsd], [0, 0]);
});

await distill('zero_egress_refuses_a_paid_model_before_anything_is_sent', 'distillBuildPlan.ts zeroEgressBlocks', async () => {
  clean(); saveCloudPrefs({ zeroEgress: true });
  try { await assert.rejects(make(PLAIN), /Zero-egress/i); assert.deepEqual([asked.length, booked.length], [0, 0]); } finally { saveCloudPrefs({ zeroEgress: false }); }
});

/** A sender that writes a little and waits for Stop, then ends as the real one does: an AbortError, with what is known of the cost on it. */
const hangs = (first: string, usage?: Record<string, unknown>) => async (a: SpeakerRunArgs) => { if (first) a.onChunk(first); await aborted(a.signal); throw stopError(usage && { ...usage }); };
const stoppedAfter = async (first: string, usage?: Record<string, unknown>) => {
  clean(); cloud = hangs(first, usage); const stop = new AbortController(), p = make(PLAIN, PAID, stop.signal).then(() => null, e => e);
  await until(() => asked.length, 'it to be sent'); stop.abort(); const e = await p; assert.ok(e instanceof DistillStopped, String(e)); return e;
};
await distill('stop_books_what_is_known_and_says_what_it_cost', 'distillBuildPlan.ts ask catch takeInterruptedUsage; DistillStopped', async () => {
  assert.equal((await stoppedAfter('')).spentUsd, 0); assert.equal(booked.length, 0);
  assert.equal((await stoppedAfter('# Half', { confidence: 'actual', source: 'made-up', usd: 0.004 })).spentUsd, 0.004); assert.deepEqual(booked.map(b => [b.usd, b.receipt.usd]), [[0.004, 0.004]]);
  assert.equal((await stoppedAfter('# Half', { confidence: 'unknown', source: 'made-up' })).spentUsd, null, 'not said as nothing'); assert.deepEqual(booked.map(b => b.usd), [0]);
  clean(); const already = new AbortController(); already.abort();
  await assert.rejects(make(PLAIN, PAID, already.signal), (e: any) => e instanceof DistillStopped && e.spentUsd === 0); assert.equal(asked.length, 0);
});

await distill('one_distilling_at_a_time_and_stop_through_the_store', 'distillBuildPlan.ts startDistill/stopDistill/clearDistill', async () => {
  const off = setDistillHost(host);
  try {
    clean(); cloud = hangs('# Half a plan', { confidence: 'actual', source: 'made-up', usd: 0.004 });
    const source = tia([say('u1', 'made-up')], 'made-up-running'), key = distillKey(source), p = startDistill(source, PAID);
    await until(() => distillState(key)?.text === '# Half a plan', 'the text as it grows');
    await startDistill(source, PAID); assert.equal(asked.length, 1, 'a second press sends nothing');
    clearDistill(key); assert.equal(distillState(key)?.phase, 'running');
    stopDistill(key); await p;
    assert.deepEqual([distillState(key)!.phase, distillState(key)!.spentUsd, booked.length], ['stopped', 0.004, 1]);
    clearDistill(key); assert.equal(distillState(key), null);
    clean(); cloud = async a => { a.onCost?.(0.007, receiptOf(0.007) as never); throw new Error('The made-up provider fell.'); };
    await startDistill(source, PAID);
    assert.deepEqual([distillState(key)!.phase, distillState(key)!.spentUsd, distillState(key)!.error, booked.length], ['failed', 0.007, 'The made-up provider fell.', 1]);
    clean(); await startDistill(source, PAID); assert.equal(distillState(key)!.phase, 'done'); assert.equal(distillState(key)!.run!.spentUsd, 0.011);
    clearDistill(key);
  } finally { off(); }
});

await distill('a_failure_nobody_can_price_is_not_said_as_nothing', 'distillBuildPlan.ts startDistill failed spentUsd; inferenceBroker.ts network outcome unknown', async () => {
  const off = setDistillHost(host);
  try {
    clean(); cloud = async () => { const e = new Error('The made-up line dropped.') as any; e.inferenceUsage = { confidence: 'unknown', source: 'made-up' }; throw e; };
    const source = tia([say('u1', 'made-up')], 'made-up-dropped'), key = distillKey(source);
    await startDistill(source, PAID);
    assert.equal(distillState(key)!.phase, 'failed'); assert.equal(booked.length, 1);
    assert.equal(distillState(key)!.spentUsd, null, 'unknown, not $0');
    clearDistill(key);
  } finally { off(); }
});

/** A sender that writes `parts` one answer at a time, ending each as told. */
const inParts = (parts: Array<[text: string, reason: string, usd?: number]>) => { let i = 0; return async (a: SpeakerRunArgs) => { const [text, reason, usd] = parts[Math.min(i++, parts.length - 1)]!; if (text) a.onChunk(text); if (usd !== undefined) a.onCost?.(usd, receiptOf(usd) as never); a.onFinishReason?.(reason, a.maxTokens); }; };
const HALF = Math.floor(PLAN.length / 2), FIRST = PLAN.slice(0, HALF), REST = PLAN.slice(HALF);

await distill('an_answer_cut_off_is_gone_on_with_in_the_same_task', 'distillBuildPlan.ts ask GOES_ON; rollingSummary.ts LIMIT_FINISH_REASONS', async () => {
  for (const reason of ['length', 'max_tokens', 'MAX_TOKENS', 'max_output_tokens']) {
    clean(); cloud = inParts([[FIRST, reason, 0.02], [REST, 'stop', 0.01]]);
    const r = await make(PLAIN);
    assert.equal(asked.length, 2, reason); assert.deepEqual(asked.map(a => (a.trace as any).kind), ['initial', 'recovery']); assert.equal((asked[1]!.trace as any).actionId, (asked[0]!.trace as any).actionId);
    assert.deepEqual(asked[1]!.messages.map(m => m.role), ['user', 'assistant', 'user']); assert.equal(asked[1]!.messages[1]!.content, FIRST); assert.match(String(asked[1]!.messages[2]!.content), /Go on exactly where you stopped/);
    assert.equal(booked.length, 2); assert.equal(booked[0]!.taskId, booked[1]!.taskId); near(r.spentUsd, 0.03, 'both');
    assert.ok(r.receipt, r.refused); assert.equal(r.plan.claims.length, 1); assert.ok(!r.plan.markdown.includes('cut off') && !r.plan.markdown.includes('…'));
  }
});

await distill('one_still_cut_keeps_its_text_and_is_not_taken_by_the_hub', 'distillBuildPlan.ts short/cut', async () => {
  clean(); cloud = inParts([[PLAN, 'length', 0.02], ['\nAnd more. ', 'length', 0.01], ['And yet more', 'length', 0.01]]);
  const r = await make(PLAIN);
  assert.equal(asked.length, 3, 'twice more and no further'); assert.equal(booked.length, 3); near(r.spentUsd, 0.04, 'all three');
  assert.match(r.plan.markdown, /A made-up page that shows the kettle/); assert.match(r.plan.markdown, /It was cut off: the model ran out of room/);
  assert.equal(r.receipt, null); assert.match(r.refused, /ran out of room before the plan was whole/);
  await assert.rejects(openPlanInHub(r), /ran out of room/);
  clean(); cloud = async a => { a.onCost?.(0.003, receiptOf(0.003) as never); a.onFinishReason?.('length', a.maxTokens); };
  await assert.rejects(make(PLAIN), (e: any) => /used all its room before it wrote anything/.test(e.message) && e.spentUsd === 0.003); assert.equal(booked.length, 1);
});

await distill('deepseeks_cut_answer_is_seen_through_the_real_sender', 'senders.ts makeDeepSeekSender finishReason; deepseek.ts deepSeekIncompleteReason', async () => {
  const deep: DistillHost = { ...host, speak: realSpeak, paid: () => [{ speaker: 'deepseek' as Speaker, model: { provider: 'deepseek', model: 'deepseek-flash', label: 'DeepSeek', context: 200_000, output: { max: 16_000 }, price: { input: 0.1, output: 0.2 } } as never }] };
  const model_ = distillModels(deep)[1]!, bodies: any[] = [], was = g.fetch;
  const through = async (answers: Array<[string, boolean]>) => {
    clean(); bodies.length = 0;
    g.fetch = (async (input: unknown, init?: RequestInit) => {
      if (!/\/deepseek\/v1\/responses/.test(String(input))) { stray.push(String(input)); return new Response('{}', { status: 404 }); }
      bodies.push(JSON.parse(String(init?.body))); const [text, cut] = answers[Math.min(bodies.length - 1, answers.length - 1)]!;
      return Response.json({ id: `ds-${bodies.length}`, ...(cut ? { status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' } } : { status: 'completed' }), output: [{ type: 'message', content: [{ type: 'output_text', text }] }], output_text: text, usage: { input_tokens: 900, output_tokens: 40, input_tokens_details: { cached_tokens: 0 } } });
    }) as typeof fetch;
    try { return await distillBuildPlan({ source: PLAIN, model: model_, signal: new AbortController().signal, at: AT }, deep); } finally { g.fetch = was; }
  };
  const whole = await through([[FIRST, true], [REST, false]]);
  assert.equal(bodies.length, 2); assert.ok(JSON.stringify(bodies[1].input).includes('Go on exactly where you stopped'));
  assert.ok(whole.receipt, whole.refused); assert.ok(!whole.plan.markdown.includes('stopped early')); assert.equal(booked.length, 2);
  // Reasoning took all the room: LocAI's own words for that are no part of any plan.
  await assert.rejects(through([['', true], [PLAN, false]]), (e: any) => /used all its room before it wrote anything/.test(e.message)); assert.equal(booked.length, 1, 'still paid for');
  const half = await through([[FIRST, true], ['', true]]);
  assert.ok(!half.plan.markdown.includes('stopped early'), half.plan.markdown.slice(0, 300)); assert.equal(half.receipt, null); assert.match(half.refused, /ran out of room/);
  const still = await through([[PLAN, true], [' more', true], [' more', true]]);
  assert.equal(bodies.length, 3); assert.equal(still.receipt, null); assert.match(still.refused, /ran out of room/);
});

await distill('the_local_model_cut_short_goes_on_and_says_so_if_it_stays_so', 'distillBuildPlan.ts ask local onFinish; minutesBrains.ts createQwenCompletion metrics', async () => {
  const answer = (cutFirst: number) => async (user: string, o: any) => {
    const i = here.length, again = user.includes('You have written this much'), text = again ? ' and the rest [T1]' : user.includes(DISTILL_PARTS[6]!.ask) ? '- [T1] The kettle page shows the water temperature in big digits. (proof: behaviour)' : `made-up part [T1]`;
    o.onText?.(text); o.onFinish?.(i <= cutFirst ? 'length' : 'stop'); return text;
  };
  clean(); localAnswer = answer(1);
  const whole = await make(PLAIN, LOCAL);
  assert.equal(here.length, DISTILL_PARTS.length + 1); assert.match(here[1]!.user, /You have written this much:\n\nmade-up part \[T1\]\n\nYou ran out of room/);
  assert.ok(whole.receipt, whole.refused); assert.equal(whole.spentUsd, 0);
  clean(); localAnswer = answer(3);
  const short_ = await make(PLAIN, LOCAL);
  assert.equal(here.length, DISTILL_PARTS.length + 2, 'the first part three times'); assert.equal(short_.receipt, null); assert.match(short_.refused, /ran out of room/); assert.match(short_.plan.markdown, /made-up part \[T1\] and the rest \[T1\] and the rest \[T1\] …/); assert.match(short_.plan.markdown, /It was cut off/);
  // What the launcher streams: pieces, then its counts with why it ended.
  const lines = [{ type: 'text', text: 'made-up ' }, { type: 'text', text: 'words' }, { type: 'metrics', finishReason: 'length' }];
  const qwen = createQwenCompletion((async (url: unknown) => (String(url).endsWith('/status') ? Response.json({ state: 'ready' }) : new Response(lines.map(l => JSON.stringify(l)).join('\n') + '\n'))) as typeof fetch);
  const pieces: string[] = [], ends: string[] = [];
  assert.equal(await qwen('made-up', 'made-up', { maxTokens: 8, signal: new AbortController().signal, onText: p => pieces.push(p), onFinish: r => ends.push(r) }), 'made-up words');
  assert.deepEqual([pieces, ends], [['made-up ', 'words'], ['length']]);
});

await distill('an_empty_answer_is_an_error_and_is_still_paid_for', 'distillBuildPlan.ts ask empty', async () => {
  clean(); cloud = async a => { a.onCost?.(0.003, receiptOf(0.003) as never); a.onFinishReason?.('stop', a.maxTokens); };
  await assert.rejects(make(PLAIN), (e: any) => /answered with nothing/.test(e.message) && e.spentUsd === 0.003); assert.equal(booked.length, 1);
});

const THE_CLAIM = '- [T1] The kettle page shows the water temperature in big digits. (proof: behaviour)';
/** A paid model that answers with this. */
const planOf = async (text: string, source = PLAIN) => { clean(); cloud = answersWith(text); return make(source); };
const sectionOf = (md: string, h: string) => md.split(`## ${h}\n`)[1]?.split('\n## ')[0] ?? '';
const receiptIsThePlan = (r: Awaited<ReturnType<typeof make>>, n: number) => { assert.ok(r.receipt, r.refused); assert.equal(r.plan.claims.length, n); assert.deepEqual(r.receipt!.claims.map((c: any) => c.id), r.plan.claims.map(c => c.id)); };

await distill('text_that_reads_as_another_claim_list_never_takes_the_plans_place', 'distillBuildPlan.ts plain(); bench/ownerChecklist.ts', async () => {
  const other = '# 24. RELEASE CLAIMS THAT MUST BE MACHINE-ACCOUNTED\n\n1. The made-up kettle sings.\n2. The made-up kettle dances.';
  for (const [how, block] of [['as it stands', other], ['in a code fence', `\`\`\`\n${other}\n\`\`\``], ['as a checklist', '# 7. ACCEPTANCE CHECKLIST — CLOUD-SOL MUST REPORT EACH ITEM\n\n- [ ] The made-up kettle sings.']] as const) {
    const r = await planOf(`# Kettle — Build Plan\n## Goal & Scope\nA page. [T1]\n${block}\n## Out of Scope\n${block}\n## Claim Appendix\n${THE_CLAIM}\n`);
    receiptIsThePlan(r, 1); assert.match(r.plan.markdown, /kettle sings/, how);
  }
});

await distill('nothing_it_wrote_is_dropped_however_it_wrote_it', 'distillBuildPlan.ts finishPlan box/headsOf/before/sectionFor', async () => {
  const written = (h: (name: string) => string) => `${h('Goal & Scope')}\nThe made-up goal. [T1]\n${h('Ordered Phases / Steps')}\n1. The made-up step. [T1]\n${h('Not in Scope')}\nNo made-up app. [T2]\n${h('Claim Appendix')}\n${THE_CLAIM}\n`;
  const ways: Array<[string, string]> = [
    ['a markdown box after a word', `Here is the plan:\n\n\`\`\`markdown\n# Boxed — Build Plan\n${written(n => `## ${n}`)}\`\`\`\n`],
    ['###', `# Boxed — Build Plan\n${written(n => `### ${n}`)}`],
    ['#', `# Boxed — Build Plan\n${written(n => `# ${n}`)}`],
    ['bold', `# Boxed — Build Plan\n${written(n => `**${n}**`)}`],
  ];
  for (const [how, text] of ways) {
    const r = await planOf(text), md = r.plan.markdown;
    receiptIsThePlan(r, 1); assert.equal(r.plan.title, 'Boxed', how); assert.deepEqual([...md.matchAll(/^## (.+)$/gm)].map(m => m[1]), [...PLAN_SECTIONS], how);
    assert.match(sectionOf(md, 'Goal & Scope'), /The made-up goal/, how); assert.match(sectionOf(md, 'Ordered Phases / Steps'), /The made-up step/, how); assert.match(sectionOf(md, 'Out of Scope'), /No made-up app/, how);
    assert.ok(!md.includes('Here is the plan') && !md.includes('\`\`\`markdown'), how);
  }
  const r = await planOf(`Some made-up words before any heading.\n\n# Kettle — Build Plan\nAnd some under its title.\n## Goal & Scope\nThe goal.\n## Claim Appendix\n${THE_CLAIM}\n`);
  for (const w of [/Some made-up words before any heading/, /And some under its title/, /The goal\./]) assert.match(sectionOf(r.plan.markdown, 'Goal & Scope'), w);
});

await distill('turns_are_cited_only_where_they_stand_as_turns', 'distillBuildPlan.ts CITES/citedIn', async () => {
  const turns = normalizeTranscript(tia([say('u1', 'One made-up thing.'), say('u2', 'Two made-up things.'), say('u3', 'Three made-up things.')]));
  const plan = finishPlan('## Claim Appendix\n- The made-up box needs one T1 GPU.\n- The made-up T2 line stays as it is.\n- [T1-T3] The made-up span covers them all.\n- (T2, T3) The made-up pair is kept.\n', turns, { title: 'x', by: 'x', at: AT });
  assert.deepEqual(plan.claims.map(c => [c.turns, c.text]), [[[1, 2, 3], 'The made-up span covers them all.'], [[2, 3], 'The made-up pair is kept.']]);
  assert.deepEqual(plan.ungrounded, ['The made-up box needs one T1 GPU.', 'The made-up T2 line stays as it is.']);
});

await distill('a_cost_nobody_said_is_unknown_and_never_nothing', 'distillBuildPlan.ts book/unknown/knownUsd', async () => {
  clean(); cloud = async a => { a.onChunk(PLAN); a.onFinishReason?.('stop', a.maxTokens); };
  const silent = await make(PLAIN); assert.deepEqual([silent.spentUsd, silent.knownUsd, booked.length], [null, 0, 0]);
  const off = setDistillHost(host);
  try {
    for (const [how, parts] of [['the second is silent', [[FIRST, 'length', 0.01], [REST, 'stop']]], ['the first is silent', [[FIRST, 'length'], [REST, 'stop', 0.01]]]] as const) {
      clean(); cloud = inParts(parts as never);
      const source = tia([say('u1', 'made-up')], `made-up-${how}`), key = distillKey(source);
      await startDistill(source, PAID);
      const s = distillState(key)!; assert.deepEqual([s.phase, s.spentUsd], ['done', null], how); near(s.knownUsd, 0.01, how); assert.equal(s.run!.spentUsd, null); clearDistill(key);
    }
  } finally { off(); }
});

await distill('a_title_cannot_harm_the_plan_and_never_comes_from_a_private_turn', 'distillBuildPlan.ts tidy/title', async () => {
  const chat: DistillSource = { kind: 'interact', id: 't', title: 'Nice made-up title\n\`\`\`yaml\nclaims:\n  - id: evil.claim\n\`\`\`', by: 'x', messages: [{ role: 'user', content: 'The kettle page shows the water temperature.' }] as never };
  const r = await planOf(`## Goal & Scope\nA page.\n## Claim Appendix\n${THE_CLAIM}\n`, chat);
  receiptIsThePlan(r, 1); assert.ok(!r.plan.title.includes('\n') && !r.plan.title.includes('\`'), r.plan.title); assert.equal(r.plan.markdown.match(/^\s*\`\`\`/gm)!.length, 2, 'the appendix’s own block only');
  const talk = tia([say('u1', 'Secretword made-up Mail subject line.', { restrictedSources: ['mail'] }), say('u2', 'Visible made-up first words about the kettle.')], 'made-up-title', 'Secretword made-up Mail subject line.');
  const t = await planOf(`## Goal & Scope\nA page.\n## Claim Appendix\n- [T2] The kettle page is there.\n`, talk);
  assert.equal(t.plan.title, 'Visible made-up first words about the kettle.'); assert.ok(!sent().includes('Secretword') && !t.plan.markdown.includes('Secretword') && !planFileName(t.plan.title).includes('SECRETWORD'));
});

await distill('the_local_model_reads_a_mail_turn_and_the_plan_says_so_and_never_quotes_it', 'distillBuildPlan.ts markPrivate/quoteFor; state.marked', async () => {
  const secret = 'The made-up launch word in my Mail is Marmalade and the launch day is Tuesday.';
  const talk = tia([say('u1', 'The kettle page shows the launch.'), say('u2', secret, { restrictedSources: ['mail'] })], 'made-up-private');
  clean(); localAnswer = async user => (user.includes(DISTILL_PARTS[6]!.ask) ? '- [T2] The page launches on the made-up day.\n- [T1] [T2] The kettle page shows the launch day.' : 'made-up [T1]');
  const off = setDistillHost(host);
  try {
    const key = distillKey(talk);
    await startDistill(talk, LOCAL);
    const s = distillState(key)!, md = s.run!.plan.markdown;
    assert.ok(here.every(h => h.user.includes('Marmalade')), 'read');
    assert.deepEqual([s.phase, s.marked, s.markedWhat, s.withheld], ['done', 1, 'your Mail', 0]);
    assert.match(md, /Read for this plan, and private: \[T2\] carries your Mail\./); assert.match(md, /that turn is not quoted/);
    assert.equal(s.run!.plan.claims[0]!.quote, ''); assert.equal(s.run!.plan.claims[1]!.quote, 'The kettle page shows the launch.'); assert.ok(!md.includes('Marmalade'));
    clearDistill(key); clean(); await startDistill(talk, PAID);
    assert.deepEqual([distillState(key)!.marked, distillState(key)!.withheld], [0, 1]); clearDistill(key);
  } finally { off(); }
});

await distill('who_is_asked_to_begin_with_and_what_it_is_guessed_to_cost', 'distillBuildPlan.ts distillModels/startModel/quoteDistill', async () => {
  const list = distillModels(host);
  assert.deepEqual(list.map(m => [m.id, m.local]), [['local:made-up-local', true], ['anthropic:made-up-large', false], ['anthropic:made-up-unpriced', false]]);
  assert.equal(startModel(list, 'made-up-unpriced', false)!.id, UNPRICED.id); assert.equal(startModel(list, PAID.id, false)!.id, PAID.id);
  assert.equal(startModel(list, PAID.id, true)!.id, LOCAL.id, 'Zero-egress');
  assert.equal(startModel(list, 'a-model-with-no-key', false)!.id, LOCAL.id); assert.equal(startModel(list, undefined, false)!.id, LOCAL.id);
  assert.equal(startModel([PAID], 'none', false)!.id, PAID.id); assert.equal(startModel([PAID], PAID.id, true), null); assert.equal(startModel([], undefined, false), null);
  const short = normalizeTranscript(PLAIN), long = normalizeTranscript(tia([say('u1', 'made-up words '.repeat(3000))]));
  assert.equal(quoteDistill(LOCAL, long), 0); assert.equal(quoteDistill(UNPRICED, long), null);
  const a = quoteDistill(PAID, short)!, b = quoteDistill(PAID, long)!; assert.ok(a > 0 && b > a + 0.02, `${a} ${b}`);
});

await distill('open_in_the_hub_makes_one_seed_and_nothing_else', 'distillBuildPlan.ts openPlanInHub/planFileName; hubSeed.ts requestHubJob', async () => {
  clean(); const run_ = await make(PLAIN), name = 'KETTLE_PAGE_BUILD_PLAN.md';
  const seeds: any[] = [], before = { asked: asked.length, booked: booked.length, stray: stray.length };
  const off = subscribeHubSeed(r => { seeds.push(r); });
  try {
    await openPlanInHub(run_);
    assert.equal(seeds.length, 1); const s = seeds[0];
    assert.deepEqual([s.name, s.standalone, s.projectId], ['Kettle page', true, '']);
    assert.deepEqual(s.files, [{ name, text: run_.plan.markdown }]); assert.equal(s.buildPlan.sha256, run_.receipt!.sha256); assert.deepEqual(s.buildPlan.claims, run_.receipt!.claims);
    assert.ok(s.goal.startsWith(`Build what ${name} says`), s.goal); assert.match(s.goal, /A made-up page that shows the kettle/);
    assert.deepEqual({ asked: asked.length, booked: booked.length }, { asked: before.asked, booked: before.booked });
    assert.deepEqual(stray.slice(before.stray), ['/launcher/bench/intake'], 'the bytes are staged, nothing is started');
  } finally { off(); clearPendingHubSeed(); }
  assert.equal(planFileName('Kettle: the (made-up) app!'), 'KETTLE_THE_MADE_UP_APP_BUILD_PLAN.md');
  for (const odd of ['', '   ', '../..', '???']) assert.equal(planFileName(odd), 'BUILD_BUILD_PLAN.md', JSON.stringify(odd));
  assert.equal(planFileName('Éclair timer'), 'ECLAIR_TIMER_BUILD_PLAN.md');
  assert.equal(planFileName('x'.repeat(200)), `${'X'.repeat(60)}_BUILD_PLAN.md`);
});

assert.deepEqual(stray.filter(u => !u.startsWith('/launcher/')), [], `no request left: ${stray}`);
for (const c of closers) await c();
endWindow?.(); desk.close(); setWorldsDesk(null);
for (const d of dirs) rmSync(d, { recursive: true, force: true });
finishEvidenceSuite('v6.9 s2 · a Roundtable from his iPhone, and a conversation distilled into a build plan · $0');
process.exit(process.exitCode ?? 0);
