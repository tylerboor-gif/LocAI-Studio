// v6.8.8.9 session 3 Gate A: the request bodies the private cloud and the paid brain send at the engine's seam for a fixed
// made-up turn. Imports only what existed at v6.8.8.9 session 2's last commit (cbd2ad51), by relative path, so the same file
// run beside an older `src/` gives that build's bodies (tests/fixtures/v6889-s3-bodies-cbd2ad51.json was made that way).
// Made-up sentences; no network, no model.
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { createDeepSeat, saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { paidIdentity } from '../../src/utils/tai/brains/paidBrain';
import { paidModelOf, PAID_DEFAULT_MODEL, resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import { turnToolsFor, TURN_TOOLS_RULE } from '../../src/utils/tai/turn/tools';
import { deepToolList } from '../../src/utils/tai/router/intents';
import { loadTaiBehavior } from '../../src/utils/tai/behaviorPrefs';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';

type Body = Record<string, any>;
const PAID = paidModelOf(PAID_DEFAULT_MODEL)!;
const PCC = { id: 'apple-private-cloud-compute', configSha256: 'fm-serve', runtime: 'fm-serve', runtimeVersion: 'macos-27', fixture: false, contextTokens: 0 };
const NOTE = 'Pixel likes quiet mornings and tea.';
const user = (id: string, text: string) => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', status: 'final', revisions: 0, startedAt: 1, updatedAt: 1, text }) as unknown as TaiTurnV1;
const turn = (id: string, text: string) => ({ id, role: 'assistant', responseId: `r-${id}`, source: 'qwen-local', generatedText: text, heardText: '', status: 'final', delivery: 'heard', route: {}, startedAt: 1, updatedAt: 1 }) as unknown as TaiTurnV1;
const HISTORY = [user('u-1', 'What is the capital of a made-up country?'), turn('a-1', 'Its capital is Pixelburg.')];
const frame = (id: string, identity: unknown, extra: Array<Record<string, unknown>>) => [{ type: 'started', identity }, ...extra, { type: 'metrics', outputTokens: 4, promptTokens: 60 }, { type: 'completed', metrics: { completionMs: 3 } }].map(f => JSON.stringify({ ...f, requestId: id })).join('\n') + '\n';
const said = (id: string, identity: unknown, n: number, calls: boolean) => frame(id, identity, n === 1 && calls ? [{ type: 'tool', id: 'call_1', name: 'look_up', arguments: JSON.stringify({ query: 'made-up studio opening time' }) }] : [{ type: 'text', text: 'It opens at noon.' }]);
const json = (x: unknown) => new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json' } });
const ctx = (o: { tools?: boolean; note?: boolean; history?: boolean; id?: string; list?: readonly unknown[]; calls?: unknown[] } = {}) => ({ turnIndex: 1, origin: 'typed', currentTurnId: o.id ?? 'c-1', sessionId: 's-c', history: o.history ? HISTORY : [], signal: new AbortController().signal, behaviorText: loadTaiBehavior().text,
  onText: () => {}, onReceipt: () => {}, onRoute: () => {}, ...(o.note ? { handoverNote: NOTE } : {}), ...(o.tools ? { turnTools: { tools: o.list, rule: TURN_TOOLS_RULE, onCall: (c: unknown) => { o.calls?.push(c); } } } : {}) }) as unknown as TaiResponderContext;
const other = (name: string): TaiResponder => ({ source: 'qwen-local', label: name, streaming: true, model: { requested: name, resolved: name }, async availability() { return { available: true, state: 'ready' }; }, async prepare() {}, async close() {}, async respond() { throw new Error(`${name} must not be asked here`); } }) as unknown as TaiResponder;

/** The private cloud: a stand-in for /launcher/tai/pcc/*; every generate body kept. */
async function pccBodies(say: string, o: Parameters<typeof ctx>[0]): Promise<Body[]> {
  const gens: Body[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input); const body: Body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path.endsWith('/status')) return json({ state: 'ready', pccCheck: { available: true }, configured: { pythonExists: true, modelExists: true, profileKnown: true }, health: { identity: PCC } });
    if (path.endsWith('/launch') || path.endsWith('/stop') || path.endsWith('/cancel')) return json({ ok: true });
    if (!path.endsWith('/generate')) return new Response('{}', { status: 404 });
    gens.push(body); return new Response(said(body.requestId, PCC, 2, false), { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
  }) as typeof fetch;
  const q = createQwenResponder({ transport: 'pcc', fetchImpl, pollMs: 1 } as never) as unknown as TaiResponder;
  await q.prepare!(new AbortController().signal); await q.respond(say, ctx(o)); await q.close!();
  return gens;
}
/** The paid brain: a stand-in `paid.generate`; with `lookUp`, through the real deep seat so its answer after a look-up is the second body. */
async function paidBodies(say: string, o: Parameters<typeof ctx>[0], lookUp = false): Promise<Body[]> {
  const gens: Body[] = [];
  const generate = (async (body: Body) => { gens.push(JSON.parse(JSON.stringify(body))); return new Response(said(body.requestId, paidIdentity(PAID), gens.length, lookUp), { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } }); }) as never;
  const paid = createQwenResponder({ transport: 'paid', pollMs: 1, fetchImpl: (async () => new Response('{}', { status: 404 })) as typeof fetch, paid: { generate, readiness: () => ({ ready: true, model: PAID }) } } as never) as unknown as TaiResponder;
  await paid.prepare!(new AbortController().signal);
  if (!lookUp) { await paid.respond(say, ctx(o)); await paid.close!(); return gens; }
  const toolList = (_c: unknown, brain?: 'pcc' | 'paid' | 'local') => turnToolsFor(deepToolList(brain), { screen: true });
  const stand = (async (seat: TaiResponder, text: string, _q: string, c: TaiResponderContext) => { const out = await seat.respond(text, { ...c, hostRead: 'A made-up page says the studio opens at noon.' }); return { answered: true, text: out, reason: '', outcome: 'answered' }; }) as never;
  const seat = createDeepSeat({ pcc: other('pcc'), qwen: other('qwen'), paid, paidState: () => ({ chosen: true, name: PAID.label, ready: true, withheld: null }), setting: () => 'pcc', cloudAllowed: () => true, limit: async () => null, preference: () => 'automatic', toolList, toolDeps: { lookUp: stand }, idleStopMs: 1 } as never);
  await seat.prepare!(new AbortController().signal);
  await seat.respond(say, ctx({ ...o, history: true }));
  await seat.close!(); return gens;
}
/** A body with the Mac's clock sentence masked and its request id taken out, so two builds' bodies compare. */
export const unclocked = (b: Body) => JSON.parse(JSON.stringify((({ requestId: _r, ...rest }) => rest)(b)).replace(/Right now it is .*?by Ty's Mac clock\./g, 'NOW')) as Body;

/** The bodies of a fixed turn with no document in play: the private cloud plain, with the short list and with a note and history; the paid brain with the full list, and its look-up and the answer after it. */
export async function captureBodies(): Promise<Record<string, Body[]>> {
  saveDeepBrain('pcc'); resetPaidChoiceForTests();
  const short = turnToolsFor(deepToolList('pcc'), { screen: true }), full = turnToolsFor(deepToolList('paid'), { screen: true });
  const out: Record<string, Body[]> = {};
  out['pcc-plain'] = await pccBodies('Tell me something.', {});
  out['pcc-tools-note-history'] = await pccBodies('And then?', { tools: true, list: short, note: true, history: true, id: 'c-2' });
  out['paid-tools-note-history'] = await paidBodies('And then?', { tools: true, list: full, note: true, history: true, id: 'c-2' });
  out['paid-look-up'] = await paidBodies('When does the made-up studio open?', { tools: true, list: full, note: true }, true);
  resetPaidChoiceForTests();
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.map(unclocked)]));
}
