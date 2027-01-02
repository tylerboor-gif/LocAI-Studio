// v6.9.1 session 1, C2: one list of tools for every deep brain, the Capability Card in the start the local model reads once, and
// whole-sentence reflexes with no model. Real: host.ts createTaiController in 'qwen-apple' (hybrid brain, deep seat, qwenResponder,
// the errand hooks, turn/deepTools.ts, the dispatcher), brains/paidBrain.ts and the Claude engine, router/router.ts, the
// launcher's errand store. Stand-ins: one `fetch` for the launcher (local worker, private cloud, standing routes) and Claude's
// Messages endpoint, so what a brain is sent is asserted on the request body at its seam (house rule 22); LocAI Voice; LocAI
// Senses. Made-up words and key. No model, no Mac, no network. $0. Gate 0's other claims are in v691-s1-gate-0-prime.ts.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { speechStandIn } from '../support/launcherSpeechStandIn';
import { createErrandStore } from '../../scripts/tai-standing/errands.mjs';
import { createTaiController } from '../../src/utils/tai/host';
import { teacherSeat } from '../../src/utils/tai/teacher/seat';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { PCC_IDENTITY } from '../../src/utils/tai/qwenResponder';
import { setQwenTools, releaseKeptLocalWorker } from '../../src/utils/tai/brains/localSeat';
import { paidModelOf, setPaidChoice, resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import { setPaidKeysForTests, resetPaidBrainForTests } from '../../src/utils/tai/brains/paidBrain';
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
import { setAllPaidSight } from '../../src/utils/tai/brains/paidSight';
import { resetPaidSpendForTests } from '../../src/utils/tai/brains/paidSpend';
import { invalidatePccAccount } from '../../src/utils/tai/brains/pccAccount';
import { setCapabilitySwitch, setCapabilityAsksFirst, resetShortcutPrefsForTests, recordShortcutListing, setShortcutApproval, loadShortcutPrefs } from '../../src/utils/tai/shortcutPrefs';
import { setBrowserUse } from '../../src/utils/tai/browser/browserUsePrefs';
import { GOVERNOR_ADVICE_ID } from '../../src/utils/tai/capabilities/governorAdvice';
import { DESKTOP_CAPABILITY_IDS } from '../../src/utils/tai/senses/desktopBridge';
import { setDispatchInputsForTests, resetDispatcherForTests, currentCapabilitySnapshot } from '../../src/utils/tai/capabilities/dispatch';
import { buildCapabilityCard, operationsOff, CARD_HEADER } from '../../src/utils/tai/capabilities/capabilityCard';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { attachDocument, resetDocumentsInPlayForTests, setDocumentTransportForTests } from '../../src/utils/tai/documents/inPlay';
import { runDeepTool, NOT_READ_LINE, NOT_READ_NOTE, type DeepToolCall, type DeepToolDeps } from '../../src/utils/tai/turn/deepTools';
import { spineTools, SPINE_RULE } from '../../src/utils/tai/turn/tools';
import { getPendingApprovals, settleApproval, setApprovalSurface } from '../../src/utils/toolApproval';
import { resetErrandsForTests } from '../../src/utils/tai/errands/errand';
import { withTriggerNotices } from '../../src/utils/tai/triggers/nextConversation';
import { resetTurnFloorForTests } from '../../src/utils/tai/floor/turnFloor';
import { commandReadNow, setCommandKind, commandKindsNow } from '../../src/utils/tai/router/commandRead';
import { loadTaiBehavior } from '../../src/utils/tai/behaviorPrefs';
import { createTypedRouter } from '../../src/utils/tai/router/router';
import { attachMacPrefs, detachMacPrefsForTests, taiPrefGet } from '../../src/utils/tai/prefsStore';
import { resetMacCommandsForTests } from '../../src/utils/tai/mac/commands';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { withActionTruth } from '../../src/utils/tai/capabilities/actionTruth';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

console.warn = () => {};
const proof = (id: string, sourceRef: string, check: () => Promise<void>) => provesAsync({ claim: undefined as never, evidence: 'production-behavior', id: `v691.s1.${id}`, sourceRef }, check);
type Body = Record<string, any>;
const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'Content-Type': 'application/json' } });
const delay = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const until = async (f: () => boolean, label: string) => { for (let i = 0; i < 500 && !f(); i++) await delay(10); assert.ok(f(), `never came: ${label}`); };

/* ───────── the one stand-in: the launcher, Claude and LocAI Senses ───────── */
const MODEL = 'claude-sonnet-5-6';
const LOCAL_ID = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', configSha256: 'a'.repeat(64), contextTokens: 16384, fixture: false };
const voice = speechStandIn();
let errands = createErrandStore({ dir: mkdtempSync(join(tmpdir(), 'locai-v691-spine-')) });
const sent = { primes: [] as Body[], local: [] as Body[], pcc: [] as Body[], claude: [] as Body[], other: [] as string[], native: [] as Body[] };
const calls: Array<{ name: string; arguments: string }> = [];   // what the local model calls next
const hold: { match?: (path: string) => boolean; wait?: Promise<void>; reached: number } = { reached: 0 };
const ndjson = (requestId: string, identity: unknown, tools: unknown) => {
  const call = Array.isArray(tools) && tools.length ? calls.shift() : undefined;
  const frames = [{ type: 'started', identity }, ...(call ? [{ type: 'tool', id: 'call_1', ...call }] : [{ type: 'text', text: 'A made-up answer.' }]), { type: 'metrics', outputTokens: 3, promptTokens: 40 }, { type: 'completed', metrics: {} }];
  return new Response(frames.map(f => JSON.stringify({ ...f, requestId })).join('\n') + '\n', { headers: { 'Content-Type': 'application/x-ndjson' } });
};
const claude = (body: Body) => {
  sent.claude.push(body);
  const events = [{ type: 'message_start', message: { usage: { input_tokens: 100 } } }, { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'A paid made-up answer.' } },
    { type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 5 } }, { type: 'message_stop' }];
  return new Response(events.map(e => `data: ${JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });
};
/** The players LocAI Senses reports: one not named is not running; 'unreadable': no player can be asked. */
let players: Record<string, 'playing' | 'paused'> | 'unreadable' = {};
const native = (body: Body) => {
  sent.native.push({ module: body.module, op: body.op, args: body.args });
  if (body.op === 'decide' && JSON.stringify(body.args).includes('TaiErrand')) return new Response(`${JSON.stringify({ t: 'result', result: { values: { goal: 'Book parking', needs_trip: true, leaves: 'January 19th', returns: 'January 21st', place: '', wants_booking: false, plate: '', site: 'practice', lot: '', in_time: '', out_time: '' }, ms: 1 }, receipt: { callId: 'c-1', ms: 1 } })}\n`);
  if (body.module === 'media' && body.op === 'state' && players === 'unreadable') return json({}, 500);
  const at = body.module === 'media' && players !== 'unreadable' ? players[body.args?.app] : undefined;
  const result = body.op === 'state' ? (at ? { running: true, state: at } : { running: false, state: 'stopped' }) : body.op === 'control' ? { ok: true, state: 'paused', running: true } : {};
  return new Response(`${JSON.stringify({ t: 'result', result, receipt: { callId: 'c-1', ms: 1 } })}\n`);
};
let timers: Body[] = [];
const standIn = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const raw = String(input);
  if (/\/v1\/messages/.test(raw)) return claude(JSON.parse(String(init!.body)));
  const url = new URL(raw.replace(/^\/launcher/, ''), 'http://127.0.0.1'), path = url.pathname;
  const spoken = voice.handle(path, init); if (spoken) return spoken;
  if (hold.match?.(path)) { hold.reached++; await hold.wait; }
  const body = (): Body => (init?.body ? JSON.parse(String(init.body)) : {});
  if (path === '/tai/local/status') return json({ state: 'ready', configured: { pythonExists: true, modelExists: true, profileKnown: true }, health: { identity: LOCAL_ID } });
  if (path === '/tai/local/prime') { sent.primes.push(body()); return json({ ok: true, remembered: true, ms: 1 }); }
  if (path === '/tai/local/generate') { const b = body(); sent.local.push(b); return ndjson(b.requestId, LOCAL_ID, b.tools); }
  if (path.startsWith('/tai/local/')) return json({ ok: true });
  if (path === '/tai/pcc/status') return json({ state: 'ready', pccCheck: { available: true } });
  if (path === '/tai/pcc/account') return json({ routes: { pcc: {}, 'cloud-pro': {} } });
  if (path === '/tai/pcc/generate') { const b = body(); sent.pcc.push(b); return ndjson(b.requestId, PCC_IDENTITY, b.tools); }
  if (path === '/tai/native/invoke') return native(body());
  if (path === '/tai/standing/errands') return json({ errands: errands.list() });
  if (path === '/tai/standing/errand' && !init?.body) return json({ errand: errands.get(url.searchParams.get('id') ?? '') });
  if (path === '/tai/standing/errand') { const r = errands.save(body()); return json(r, r.ok ? 200 : r.code); }
  if (path === '/tai/standing/errand/question') { const b = body(), r = errands.ask(b.id, b.question ?? null); return json(r, r.ok ? 200 : r.code); }
  if (path === '/tai/standing/timers') return json({ timers, at: Date.now() });
  if (path === '/tai/standing/timer') { const b = body(), t = { id: `timer-${timers.length + 1}`, label: b.label ?? '', setAt: Date.now(), endsAt: Date.now() + b.seconds * 1000 }; timers = [...timers, t]; return json({ ok: true, timer: t, timers }); }
  if (path === '/tai/standing/timer/cancel') { const t = timers; timers = []; return json({ ok: true, cancelled: t, timers }); }
  sent.other.push(path);
  return json({}, 404);
}) as typeof fetch;
globalThis.fetch = standIn;
setNativeTransportForTests(standIn);
setApprovalSurface(true);

const clear = () => { for (const k of Object.keys(sent) as Array<keyof typeof sent>) sent[k].length = 0; calls.length = 0; timers = []; players = {}; hold.match = undefined; hold.reached = 0; };
const fresh = () => {
  localStorage.clear(); resetPaidBrainForTests(); resetPaidChoiceForTests(); resetPaidSpendForTests(); resetShortcutPrefsForTests(); resetDocumentsInPlayForTests(); setDocumentTransportForTests(null);
  resetDispatcherForTests(); setDispatchInputsForTests(null); resetMacCommandsForTests(); resetErrandsForTests(); resetTurnFloorForTests(); invalidatePccAccount();
  errands = createErrandStore({ dir: mkdtempSync(join(tmpdir(), 'locai-v691-spine-')) });
  saveDeepBrain('pcc'); clear();
};
const seatLocal = () => { saveDeepBrain('qwen'); setQwenTools(true); };
const seatPaid = (see = true) => { setPaidBrainAllowed(true); setPaidKeysForTests(() => 'made-up-key'); const m = paidModelOf(MODEL)!; setPaidChoice({ model: m.id, level: m.levels[0]!, maxOutput: 1536 }); if (see) setAllPaidSight(true); };

/* ── "every switch on": what his Mac would report with every ability armed ── */
const mod = (id: string, operations: string[]) => ({ id, version: '1', operations, readiness: 'ready', readinessReason: '', permission: 'not-required' });
const allInputs = () => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [mod('apps', ['open', 'find', 'openURL', 'browsers']), mod('media', ['control', 'play']), mod('desktopBridge', ['finderSelection', 'browserTab', 'clipboard'])] } } },
  consent: { capabilities: ['desktop-finder', 'desktop-browser', 'desktop-clipboard'].map(id => ({ id, kind: 'standing', armed: true, standing: true, canStand: true })) },
  shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: {}, navigator: true }) as never;
const everythingOn = () => {
  setDispatchInputsForTests(allInputs);
  for (const id of [...DESKTOP_CAPABILITY_IDS, GOVERNOR_ADVICE_ID, 'locai.code.read', 'sense.look', 'web.search']) setCapabilitySwitch(id, true);
  recordShortcutListing(['Made-up Lights', 'Made-up Scene'], false); for (const n of ['Made-up Lights', 'Made-up Scene']) setShortcutApproval(n, 'free');
};
const attach = async () => {
  setDocumentTransportForTests((async (i: RequestInfo | URL) => String(i).endsWith('/docs/attach') ? json({ ok: true, path: '/Users/made-up/.locai/tai/documents/abc/Plan.docx', name: 'Plan.docx' })
    : String(i).endsWith('/docs/read') ? json({ ok: true, kind: 'word', parts: [{ n: 1, kind: 'paragraph', text: 'A made-up line.' }], total: 1, next: null }) : json({ ok: true, already: true })) as typeof fetch);
  await attachDocument({ name: 'Plan.docx', arrayBuffer: async () => new TextEncoder().encode('made-up bytes').buffer });
};

/* ───────── a real conversation ───────── */
type Conversation = { say(text: string): Promise<{ text: string; route: Body }>; id(): string };
async function conversation(check: (c: Conversation) => Promise<void>) {
  const controller = createTaiController({});
  try {
    await controller.start('qwen-apple', { capture: false, behavior: loadTaiBehavior() });   // as the app starts one await delay(80);
    await check({
      id: () => controller.getSnapshot().sessionId,
      say: async text => { const out = await controller.submitTyped(text); assert.equal(out.outcome, 'accepted', JSON.stringify(out)); if (out.outcome === 'accepted') await out.done; await delay(60);
        const her = [...controller.getSnapshot().turns].reverse().find(t => t.role === 'assistant') as unknown as { generatedText: string; route?: Body }; return { text: her.generatedText, route: her.route ?? {} }; },
    });
  } finally { await controller.stop(); await releaseKeptLocalWorker(); }
}

/* ───────── what a body offers, in one shape whatever the engine ───────── */
const asTools = (b: Body): Array<{ name: string; description: string; parameters: Body }> => (b.tools ?? []).map((t: Body) => t.function ? { name: t.function.name, description: t.function.description, parameters: t.function.parameters } : { name: t.name, description: t.description, parameters: t.input_schema });
const actionsOf = (b: Body, tool: string): string[] => asTools(b).find(t => t.name === tool)?.parameters.properties?.action?.enum ?? [];
const toolNames = (b: Body) => asTools(b).map(t => t.name);
const textOf = (content: unknown): string => typeof content === 'string' ? content : Array.isArray(content) ? content.map((c: Body) => c.text ?? '').join('') : '';
const ASK = 'Why is my made-up mix muddy in the low mids?';
const OLD_ONLY = /\b(?:look_up|read_calendar|control_media|open_in_browser|start_errand|answer_errand|on_this_mac|type_in_app|press_in_app|run_shortcut)\b/;

/** One turn on each brain with the same switches: the three bodies. */
async function threeBodies(switches: () => Promise<void> | void, paidSees = true) {
  const out: Record<'local' | 'pcc' | 'paid', Body> = {} as never;
  for (const brain of ['local', 'pcc', 'paid'] as const) {
    fresh(); if (brain === 'local') seatLocal(); if (brain === 'paid') seatPaid(paidSees); await switches();
    await conversation(async c => { await c.say(ASK); });
    const bodies = brain === 'local' ? sent.local : brain === 'pcc' ? sent.pcc : sent.claude;
    const b = bodies.find(x => x.tools?.length); assert.ok(b, `${brain}: a request with tools (${sent.local.length}/${sent.pcc.length}/${sent.claude.length})`); out[brain] = b!;
  }
  return out;
}

const uTurn = (id: string, text: string) => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: 1, updatedAt: 1, revisions: 0 }) as unknown as TaiTurnV1;
const aTurn = (id: string, line: string, o: Body = {}) => ({ id, role: 'assistant', generatedText: line, heardText: line, delivery: 'completed', status: 'final', startedAt: 1, updatedAt: 1, ...o }) as unknown as TaiTurnV1;
const herSaved = (id: string, line: string, route: Body) => aTurn(id, line, { route: { host: { kind: 'status', whole: true }, ...route } });
const step = (cmd: Body, line: string) => ({ cmd, line, outcome: 'done', ms: 1 });
/** An errand the launcher keeps, with its question asked in this conversation. */
function waits(id: string, sessionId: string) {
  const saved = errands.save({ errand: { id, goal: 'Book made-up parking', state: 'collecting', rev: 0, createdAt: Date.now(), updatedAt: Date.now() } }); assert.ok(saved.ok, JSON.stringify(saved));
  const q = errands.ask(id, { kind: 'errand', line: 'Which made-up days is it for?', at: Date.now() - 1000, turnId: 'seeded', sessionId, needs: [] }); assert.ok(q.ok, JSON.stringify(q));
}
/* ═════════ Gate 0, end to end ═════════ */
await proof('0.in_a_conversation_a_reflex_turn_and_an_errand_turn_send_no_warm_read_while_they_run_and_one_after', 'qwenResponder.ts prime (turnFloorTaken); hybridBrain.ts tier-0 and errand paths', async () => {
  fresh(); seatLocal();
  await conversation(async c => {
    await c.say(ASK); await delay(150);
    for (const [kind, said, path, toggle] of [['reflex', 'Set a 5 minute timer.', '/tai/standing/timer', 'web.search'], ['errand', 'Book parking on the practice site leaving January 19th and coming back January 21st.', '/tai/standing/errand', 'sense.calendar.read']] as const) {
      let release!: () => void; hold.wait = new Promise<void>(r => { release = r; }); hold.reached = 0; hold.match = p => p === path;
      const primes = sent.primes.length, gens = sent.local.length, pending = c.say(said);
      await until(() => hold.reached > 0, `${kind}: the turn reached ${path}`);
      setCapabilitySwitch(toggle, false); await delay(200);
      const during = sent.primes.length - primes;
      release(); hold.match = undefined; const got = await pending; await delay(200);
      console.log(`gate0 ${kind}: primes while running ${during}, after ${sent.primes.length - primes}; generate calls ${sent.local.length - gens}; reply "${got.text.slice(0, 60)}"`);
      assert.equal(during, 0, `${kind}: no /prime while the turn runs`);
      assert.equal(sent.local.length, gens, `${kind}: no model call`);
      assert.ok(sent.primes.length - primes >= 1, `${kind}: a warm read once it is over`);
      if (kind === 'reflex') assert.equal(got.route.reflex?.command, 'set_timer');
    }
  });
});

/* ═════════ Gate A ═════════ */
await proof('A.the_three_brains_are_sent_the_same_tools_in_the_same_words_and_they_are_small', 'turn/tools.ts spineTools; host.ts toolsFor; engine seams /generate, client tools', async () => {
  const measure = (label: string, b: Record<string, Body>) => {
    // The same tools in the same words; the order is each engine's own (Claude's engine orders a request's tools for its cache).
    const byName = (x: Body) => asTools(x).sort((p, q) => p.name.localeCompare(q.name));
    assert.deepEqual(asTools(b.pcc!), asTools(b.local!), `${label}: private cloud, in the same order`); assert.deepEqual(byName(b.paid!), byName(b.local!), `${label}: paid`);
    console.log(`paid order ${label}: ${toolNames(b.paid!).join(', ')}`);
    const chars = JSON.stringify(b.local!.tools).length;
    console.log(`tools ${label}: ${b.local!.tools.length} tools [${toolNames(b.local!).join(', ')}], ${chars} chars (private cloud ${JSON.stringify(b.pcc!.tools).length}, paid ${JSON.stringify(b.paid!.tools).length})`);
    for (const t of asTools(b.local!)) {
      const props = (t.parameters.properties ?? {}) as Record<string, Body>;
      if (!['errand', 'wait', 'model_advice', 'governor_advice'].includes(t.name)) { assert.ok(Array.isArray(props.action?.enum) && props.action!.enum.length, `${t.name}: action is an enum`); assert.ok(t.parameters.required.includes('action'), `${t.name}: action is required`); }
      for (const k of ['media_action', 'browser_action', 'desktop_kind', 'unit', 'scope', 'code_action', 'what_is']) if (props[k]) assert.ok(Array.isArray(props[k]!.enum) && props[k]!.enum.length, `${t.name}.${k} is an enum`);
    }
    return chars;
  };
  const plain = await threeBodies(() => {});
  assert.ok(plain.local.tools.length <= 10, `${plain.local.tools.length} tools`);
  const ordinary = measure('ordinary', plain);
  assert.ok(ordinary < 7000, `ordinary switches: ${ordinary} chars`);
  const all = await threeBodies(async () => { everythingOn(); await attach(); });
  assert.ok(all.local.tools.length <= 10, `${all.local.tools.length} tools with everything`);
  const full = measure('everything+document', all);
  assert.ok(actionsOf(all.local, 'files').includes('doc_edit') && actionsOf(all.local, 'files').includes('locai_code'), 'the document and the code are in');
  assert.deepEqual([...actionsOf(all.local, 'mac_hands')].sort(), ['browser', 'desktop_context', 'media', 'open_app', 'press', 'read_window', 'shortcut', 'type_text']);
  console.log(`tool by tool, everything on: ${all.local.tools.map((t: Body) => `${t.function.name} ${JSON.stringify(t).length}`).join(', ')}`);
  for (const k of ['media_action', 'browser_action', 'desktop_kind', 'unit', 'scope', 'code_action', 'what_is']) assert.ok(asTools(all.local).some(t => t.parameters.properties?.[k]?.enum), `${k} was offered and checked`);
  // Browser computer use is the paid brain's own: its errand tool then says more. Measured, not compared.
  fresh(); seatPaid(); everythingOn(); setBrowserUse(true); await attach(); await conversation(async c => { await c.say(ASK); });
  const web = sent.claude.find(x => x.tools?.length)!, clientWeb = asTools(web).filter(t => t.parameters);
  console.log(`tools paid with Browser computer use: ${clientWeb.length} tools, ${JSON.stringify(clientWeb).length} chars`);
  assert.ok(clientWeb.length <= 10, `${clientWeb.length} tools`);
  assert.ok(full < 10000, `every switch on, a document in play: ${full} chars (Browser computer use, paid: ${JSON.stringify(web.tools).length})`);
});

await proof('A.a_switch_off_takes_its_action_out_and_a_paid_brain_is_offered_only_what_it_may_see', 'capabilityCard.ts operationsOff; host.ts toolsFor (paidMaySee)', async () => {
  const off = await threeBodies(() => { everythingOn(); setCapabilitySwitch('web.search', false); setCapabilitySwitch('sense.calendar.create', false); setCapabilitySwitch('sense.look', false); });
  for (const [name, b] of Object.entries(off)) {
    assert.deepEqual(actionsOf(b, 'web'), ['calculate'], `${name}: web search off`);
    assert.deepEqual(actionsOf(b, 'calendar'), ['read'], `${name}: add_event off`);
    assert.ok(!toolNames(b).includes('vision'), `${name}: both looks off, so no vision tool`);
  }
  const blind = await threeBodies(() => everythingOn(), false);
  assert.ok(actionsOf(blind.local, 'mac_hands').includes('read_window'));
  const p = blind.paid;
  assert.deepEqual(actionsOf(p, 'calendar'), ['add_event'], 'no calendar read');
  assert.deepEqual(actionsOf(p, 'memory'), ['remember'], 'no recall_past');
  assert.ok(!toolNames(p).includes('vision'), 'no vision');
  const mac = actionsOf(p, 'mac_hands');
  assert.ok(!mac.includes('desktop_context') && !mac.includes('read_window') && mac.includes('private_cloud_reads_window'), mac.join(', '));
  assert.ok(!actionsOf(p, 'files').includes('locai_code'), 'no code read');
  assert.deepEqual(actionsOf(blind.pcc, 'memory'), actionsOf(blind.local, 'memory'), 'the free brains are not narrowed');
});

/* ── runDeepTool by the new names ── */
const toolCall = (name: string, args: Body, n = 1): DeepToolCall => ({ id: `c${n}`, name, arguments: JSON.stringify(args) });
let turnN = 0;
async function ran(calls_: DeepToolCall[], deps: DeepToolDeps, o: { text?: string; words?: string; extra?: Body; seatSays?: string } = {}) {
  const routes: Body[] = [], asked: TaiResponderContext[] = [], heard: string[] = [];
  const seat = { respond: async (_t: string, c: TaiResponderContext) => { asked.push(c); return o.seatSays ?? 'Said.'; } } as unknown as TaiResponder;
  const context = { turnIndex: 1, origin: 'typed', currentTurnId: `rd-${++turnN}`, sessionId: 'rd', history: [], signal: new AbortController().signal, onText: (x: string) => { heard.push(x); }, onRoute: (r: Body) => { routes.push(r); },
    turnTools: { tools: spineTools({ vision: true, desktop: ['finder'], document: true, code: true }), rule: SPINE_RULE, onCall: () => {} }, ...o.extra } as unknown as TaiResponderContext;
  const out = await runDeepTool({ text: o.text ?? 'A made-up request.', words: o.words ?? '', calls: calls_, context, seat, deps });
  const merged = routes.reduce((a, r) => ({ ...a, ...r }), {} as Body);
  return { out, asked, routes, heard: heard.join(''), route: merged, deep: merged.deepTool as Body };
}
/** Every dep a spy: what was reached, in order. */
function spies() {
  const seen: Array<[string, any]> = [];
  const note = <T,>(name: string, value: T) => ((...a: any[]) => { seen.push([name, a]); return Promise.resolve(value); }) as never;
  const deps: DeepToolDeps = {
    lookUp: note('lookUp', { outcome: 'answered', answered: true, text: 'Found.' }), readCalendar: note('readCalendar', { kind: 'blocked', sentence: 'The calendar is not allowed.' }),
    keep: note('keep', { outcome: 'kept', line: 'Kept.', memoryId: 'm1' }), recallPast: note('recallPast', { outcome: 'found', count: 1, text: 'Made-up memory.' }),
    startErrand: note('startErrand', 'LocAI took the errand on.'), reviseErrand: note('reviseErrand', null), directLook: note('directLook', { kind: 'reply', text: 'Which camera?', reason: 'made up' }),
    readWindow: note('readWindow', { ok: false, line: 'No window to read.', code: 'made-up', reason: 'made up' }), privateSeat: () => null,
    readDesktop: note('readDesktop', { ok: true, status: 'ran', text: 'Selected: a.txt', count: 1 }), desktopOn: () => ['finder'],
    readPage: note('readPage', { page: { parts: [{ n: 1, kind: 'paragraph', text: 'x' }], next: null, total: 1 } }), docCall: note('docCall', { ok: true, name: 'Plan v2.docx', path: '/x/Plan v2.docx', partsChanged: 1 }), replay: () => false,
    locaiCode: note('locaiCode', { outcome: 'read', action: 'search', files: ['src/a.ts'], text: 'a.ts:1 made up' }),
    macSteps: (async (cmds: any[]) => { seen.push(['macSteps', cmds]); return { steps: cmds.map(cmd => ({ cmd, line: `Did ${cmd.kind}.`, outcome: 'done' })), notRun: null }; }) as never,
    hold: note('hold', { line: '', outcome: 'held' }),
  };
  return { seen, deps };
}
const DOC = { document: { inPlay: { path: '/x/Plan.docx', name: 'Plan.docx', source: 'attached' }, page: null } };

await proof('A.every_call_by_a_new_name_runs_through_the_same_governed_path_under_the_operations_name', 'turn/spine.ts operationOf; turn/deepTools.ts asOperation, runDeepTool', async () => {
  const rows: Array<[string, Body, string, string, ((a: any) => void)?, Body?]> = [
    ['web', { action: 'search', query: 'made-up news' }, 'look_up', 'lookUp', a => assert.equal(a[2], 'made-up news')],
    ['calendar', { action: 'read', from: '2027-03-01', to: '2027-03-03' }, 'read_calendar', 'readCalendar'],
    ['calendar', { action: 'add_event', title: 'Dentist', day: 'Friday', time: '3 PM' }, 'add_event', 'macSteps', a => { assert.equal(a[0].kind, 'add_event'); assert.deepEqual(a[0].fields, { title: 'Dentist', day: 'Friday', time: '3 PM' }); }],
    ['reminders_timers', { action: 'set_timer', amount: 5, unit: 'minutes' }, 'set_timer', 'macSteps', a => assert.deepEqual([a[0].kind, a[0].ms], ['set_timer', 300000])],
    ['reminders_timers', { action: 'cancel_timer', label: 'tea' }, 'cancel_timer', 'macSteps', a => assert.equal(a[0].label, 'tea')],
    ['reminders_timers', { action: 'time_left' }, 'time_left', 'macSteps'],
    ['reminders_timers', { action: 'add_reminder', title: 'Call', day: 'tomorrow' }, 'add_reminder', 'macSteps', a => assert.equal(a[0].kind, 'add_reminder')],
    ['mac_hands', { action: 'open_app', app: 'Notes' }, 'open_app', 'macSteps', a => assert.deepEqual(a[0], { kind: 'open_app', name: 'Notes' })],
    ['mac_hands', { action: 'media', media_action: 'pause', app: 'music' }, 'control_media', 'macSteps', a => assert.deepEqual(a[0], { kind: 'media', app: 'music', action: 'pause' })],
    ['mac_hands', { action: 'browser', browser_action: 'open', target: 'example.com' }, 'open_in_browser', 'macSteps', a => assert.deepEqual([a[0].kind, a[0].action, a[0].target], ['browser', 'open', 'example.com'])],
    ['mac_hands', { action: 'type_text', app: 'TextEdit', text: 'hello' }, 'type_in_app', 'macSteps', a => assert.deepEqual(a[0], { kind: 'type_text', app: 'TextEdit', text: 'hello' })],
    ['mac_hands', { action: 'press', app: 'TextEdit', control: 'New' }, 'press_in_app', 'macSteps', a => assert.deepEqual(a[0], { kind: 'press', app: 'TextEdit', control: 'New' })],
    ['mac_hands', { action: 'shortcut', shortcut: 'Made-up Lights', text: 'low' }, 'run_shortcut', 'macSteps', a => assert.deepEqual(a[0], { kind: 'shortcut', name: 'Made-up Lights', input: 'low' })],
    ['mac_hands', { action: 'read_window', app: 'Safari' }, 'read_window', 'readWindow', a => assert.equal(a[0], 'Safari')],
    ['mac_hands', { action: 'private_cloud_reads_window', app: 'Safari' }, 'private_cloud_reads_window', 'readWindow'],
    ['mac_hands', { action: 'desktop_context', desktop_kind: 'finder' }, 'desktop_context', 'readDesktop', a => assert.equal(a[0], 'finder')],
    ['memory', { action: 'remember', fact: 'The made-up gate code is blue.' }, 'remember', 'keep', a => assert.equal(a[0].text, 'The made-up gate code is blue.')],
    ['memory', { action: 'recall_past', query: 'gate', scope: 'facts' }, 'recall_past', 'recallPast', a => assert.deepEqual([a[0].query, a[0].scope], ['gate', 'facts'])],
    ['errand', { request: 'Book a made-up table.' }, 'start_errand', 'startErrand', a => assert.equal(a[3].hint, 'Book a made-up table.')],
    ['vision', { action: 'look_camera', what: 'the shirt' }, 'look_camera', 'directLook', a => assert.deepEqual([a[0].source, a[0].question], ['camera', 'the shirt'])],
    ['vision', { action: 'look_screen' }, 'look_screen', 'directLook', a => assert.equal(a[0].source, 'screen')],
    ['files', { action: 'doc_read', from: 1 }, 'document', 'readPage', undefined, DOC],
    ['files', { action: 'doc_edit', changes: [{ part: 1, text: 'y' }] }, 'document', 'docCall', a => assert.equal(a[0], 'edit'), DOC],
    ['files', { action: 'locai_code', code_action: 'search', query: 'spine' }, 'locai_code', 'locaiCode', a => assert.deepEqual([a[0].action, a[0].query], ['search', 'spine'])],
    ['wait', {}, 'wait', 'hold'],
  ];
  const wrong: string[] = [];
  let i = 0;
  for (const [tool, args, operation, dep, check, extra] of rows) {
    const label = `${tool}.${args.action ?? ''}`;
    try {
      const { seen, deps } = spies();
      const r = await ran([toolCall(tool, args, ++i)], deps, { ...(extra ? { extra } : {}) });
      const hit = seen.find(s => s[0] === dep);
      assert.ok(hit, `reached ${dep} (reached ${seen.map(s => s[0]).join(', ') || 'nothing'})`);
      assert.equal(r.deep?.ran, operation, 'route.deepTool.ran'); assert.equal(r.deep?.tool, tool, 'route.deepTool.tool'); assert.ok(!r.deep?.actionRead);
      check?.(hit![1]);
    } catch (e) { wrong.push(`${label}: ${(e as Error).message.replace(/\s+/g, ' ').slice(0, 200)}`); }
  }
  // calculate: LocAI works it out and hands the result to the seat
  const calc = await ran([toolCall('web', { action: 'calculate', expression: '(17 * 23) + 9' })], spies().deps);
  assert.match(String(calc.asked[0]?.calculated), /400/); if (calc.deep.ran !== 'calculate' || calc.deep.tool !== 'web') wrong.push(`web.calculate: ran ${calc.deep.ran}, tool ${calc.deep.tool}`);
  // doc_create and doc_export too
  for (const args of [{ action: 'doc_create', format: 'word', name: 'Made', parts: [{ kind: 'paragraph', text: 'z' }] }, { action: 'doc_export' }]) {
    const { seen, deps } = spies(); const r = await ran([toolCall('files', args)], deps, { extra: DOC });
    assert.equal(seen.find(s => s[0] === 'docCall')?.[1][0], args.action.slice(4), args.action); if (r.deep.ran !== 'document' || r.deep.tool !== 'files') wrong.push(`files.${args.action}: ran ${r.deep.ran}, tool ${r.deep.tool}`);
  }
  assert.deepEqual(wrong, []);
});

await proof('A.through_the_real_dispatcher_the_card_the_ask_and_the_switch_still_stand', 'turn/deepTools.ts runDeepTool; mac/commands.ts step; senses/calendarIntent.ts addEventFromWords; capabilities/dispatch.ts', async () => {
  const rig = () => { fresh(); setDispatchInputsForTests(() => ({ ...(allInputs() as Body), native: { apps: { senses: { state: 'ready', modules: [mod('apps', ['open', 'find']), { ...mod('calendar', ['create', 'events']), permission: 'granted' }] } } }, consent: { capabilities: [] } }) as never); };
  // an event asks for review, and his no writes nothing
  rig();
  const pending = ran([toolCall('calendar', { action: 'add_event', title: 'Dentist', day: 'Friday', time: '3 PM' })], {}, { text: 'Add Dentist on Friday at 3 PM' });
  let settled: Awaited<ReturnType<typeof ran>> | undefined; void pending.then(x => { settled = x; });
  await until(() => getPendingApprovals().length > 0 || !!settled, 'the review card');
  const card = getPendingApprovals()[0];
  assert.ok(card, `a review card (got: ${settled?.out})`); assert.match(JSON.stringify(card), /Dentist/);
  assert.deepEqual(sent.native, [], 'nothing written before his answer');
  settleApproval(card!.id, { approved: false, args: (card as unknown as { args: Record<string, unknown> }).args });
  const declined = await pending;
  assert.match(declined.out, /didn.t add/i); assert.deepEqual(sent.native.filter(n => n.module === 'calendar' && n.op === 'create'), []);
  assert.notEqual(declined.route.macCommand?.outcome, 'done');
  // "Asks first" open_app does not run without his yes
  rig(); setCapabilityAsksFirst('mac.app.open', true);
  const ask = await ran([toolCall('mac_hands', { action: 'open_app', app: 'Notes' })], {}, { text: 'Open Notes' });
  assert.equal(ask.out, 'Open Notes? Say yes, or no.'); assert.deepEqual(sent.native.filter(n => n.op === 'open'), []); assert.equal(ask.route.macCommand?.outcome, 'asked');
  // a switched-off capability is refused, even when called
  rig(); setCapabilitySwitch('mac.app.open', false);
  const off = await ran([toolCall('mac_hands', { action: 'open_app', app: 'Notes' })], {}, { text: 'Open Notes' });
  console.log(`switched-off open_app line: "${off.out}"`);
  assert.deepEqual(sent.native.filter(n => n.op === 'open'), [], 'nothing reached the Mac'); assert.notEqual(off.route.macCommand?.outcome, 'done'); assert.doesNotMatch(off.out, /^Opened/);
});

await proof('A.a_call_with_no_action_is_read_from_its_details_when_they_fit_one_and_never_guessed', 'turn/spine.ts actionByDetails; turn/deepTools.ts (unread)', async () => {
  const record: string[] = [];
  for (const [tool, args, operation] of [['reminders_timers', { amount: 5, unit: 'minutes' }, 'set_timer'], ['mac_hands', { media_action: 'next', app: 'music' }, 'control_media'], ['web', { expression: '2 + 2' }, 'calculate']] as const) {
    const { seen, deps } = spies(), r = await ran([toolCall(tool, args)], deps);
    if (r.deep.ran !== operation || r.deep.tool !== tool || r.deep.actionRead !== true) record.push(`${tool}: ran ${r.deep.ran}, tool ${r.deep.tool}, actionRead ${r.deep.actionRead}`);
    if (operation === 'calculate') assert.match(String(r.asked[0]?.calculated), /4/); else assert.equal(seen.find(s => s[0] === 'macSteps')?.[1][0].kind, operation === 'set_timer' ? 'set_timer' : 'media');
  }
  for (const [tool, args, why] of [['web', { query: 'x', expression: '1+1' }, 'fits two'], ['mac_hands', { app: 'Notes' }, 'fits none'], ['reminders_timers', { label: 'tea' }, 'fits none'], ['memory', { fact: 'x', query: 'y' }, 'fits two']] as const) {
    const { seen, deps } = spies(), r = await ran([toolCall(tool, args)], deps, { seatSays: '' });
    assert.deepEqual(seen, [], `${tool} ${why}: nothing runs`);
    assert.equal(r.asked.length, 1, `${why}: the seat is asked once`); assert.equal(r.asked[0]!.turnTools, undefined, `${why}: with no tools`);
    assert.equal(r.out, NOT_READ_LINE, `${why}: LocAI's own line`); assert.equal(r.deep.ran, null);
  }
  assert.deepEqual(record, [], 'the record of a call read from its details');
});

await proof('A.an_earlier_turn_saved_by_an_old_name_and_a_live_one_are_both_sent_as_the_new_tools_calls_with_results', 'hostText.ts deedCalls; mac/macCommand.ts commandToolCall; turn/deepHistory.ts', async () => {
  const check = (label: string, body: Body, expected: Array<[string, string | undefined]>) => {
    const made = body.messages.flatMap((m: Body) => m.tool_calls ?? []).map((c: Body) => { const a = c.function.arguments; return [c.function.name, (typeof a === 'string' ? JSON.parse(a || '{}') : a)?.action] as [string, string | undefined]; });
    assert.deepEqual(made, expected, `${label}: calls (${JSON.stringify(body.messages.slice(1)).slice(0, 600)})`);
    const results = body.messages.filter((m: Body) => m.role === 'tool'); assert.equal(results.length, expected.length, `${label}: results`);
    for (const r of results) assert.ok(textOf(r.content).length > 0, `${label}: LocAI’s line is the result`);
    assert.doesNotMatch(JSON.stringify(body), OLD_ONLY, `${label}: no old tool name anywhere`); assert.doesNotMatch(JSON.stringify(body), /"name":"document"/, label);
  };
  // live: the local model calls reminders_timers, and the next request carries it
  fresh(); seatLocal();
  await conversation(async c => {
    calls.push({ name: 'reminders_timers', arguments: JSON.stringify({ action: 'set_timer', amount: 4, unit: 'minutes' }) });
    const one = await c.say('Could you set a timer for the pasta, four minutes please, and be quick');
    assert.equal(one.route.deepTool?.ran, 'set_timer', JSON.stringify(one));
    await c.say(ASK);
    check('live', sent.local.at(-1)!, [['reminders_timers', 'set_timer']]);
  });
  // saved: turns that record the old list's names
  fresh(); seatLocal(); everythingOn();
  const history = [uTurn('u1', 'Pause the made-up song'), herSaved('a1', 'Paused Music.', { deepTool: { called: ['control_media'], ran: 'control_media' }, macCommand: { kind: 'media', outcome: 'done', by: 'deep-brain', steps: [step({ kind: 'media', app: 'music', action: 'pause' }, 'Paused Music.')] } }),
    uTurn('u2', 'Open example dot com'), herSaved('a2', 'Opened example.com.', { deepTool: { called: ['on_this_mac'], ran: 'on_this_mac' }, macCommand: { kind: 'browser', outcome: 'done', by: 'deep-brain', steps: [step({ kind: 'browser', browser: null, action: 'open', target: 'example.com', engine: null }, 'Opened example.com.')] } }),
    uTurn('u3', 'Remember the gate code is blue'), herSaved('a3', 'Kept in your Memory.', { deepTool: { called: ['remember'], ran: 'remember' }, kept: { outcome: 'kept', memoryId: 'm1' } })];
  await conversation(async () => {
    const q = teacherSeat()!.local as TaiResponder, tools = teacherSeat()!.toolsFor(undefined, 'local')!;
    await q.prepare!(new AbortController().signal);
    const before = sent.local.length;
    await q.respond(ASK, { turnIndex: 4, origin: 'typed', currentTurnId: 'u4', sessionId: 'saved', history, signal: new AbortController().signal, turnTools: { tools, rule: teacherSeat()!.ruleFor(tools, 'local'), onCall: () => {} }, onText: () => {}, onRoute: () => {}, onReceipt: () => {} } as unknown as TaiResponderContext);
    check('saved', sent.local[before]!, [['mac_hands', 'media'], ['mac_hands', 'browser'], ['memory', 'remember']]);
  });
});

await proof('A.over_three_warm_local_turns_the_tools_and_the_system_message_are_the_same_and_the_warm_read_carried_them', 'qwenResponder.ts stableStart, prime; host.ts localSeatTools, localSeatRule', async () => {
  fresh(); seatLocal();
  await conversation(async c => {
    await until(() => sent.primes.length > 0, 'the first warm read'); await delay(100);
    const turns: Array<{ gen: Body; prime: Body }> = [];
    const turn = async (label: string, text: string, check: (r: { text: string; route: Body }) => void) => {
      const prime = sent.primes.at(-1)!, n = sent.local.length, r = await c.say(text); await delay(150);
      check(r); assert.ok(sent.local.length > n, `${label}: the local model was asked (${r.text})`); turns.push({ gen: sent.local[n]!, prime });
    };
    await turn('plain', ASK, () => {});
    calls.push({ name: 'web', arguments: JSON.stringify({ action: 'calculate', expression: '6 * 7' }) });
    await turn('tool', 'What is six sevens, worked out exactly?', r => assert.equal(r.route.deepTool?.ran, 'calculate'));
    waits('errand-madeup0001', c.id());
    await turn('errand waiting', 'Tell me something about made-up owls.', () => {});
    assert.match(textOf(turns[2]!.gen.messages.at(-1).content), /Which made-up days is it for\?/, 'what waits rides in the turn\'s note');
    const system = (b: Body): string => b.messages[0].role === 'system' ? textOf(b.messages[0].content) : '';
    assert.ok(system(turns[0]!.gen).includes(CARD_HEADER));
    turns.forEach((t, i) => {
      assert.equal(JSON.stringify(t.gen.tools), JSON.stringify(turns[0]!.gen.tools), `turn ${i + 1}: same tools`);
      assert.equal(system(t.gen), system(turns[0]!.gen), `turn ${i + 1}: byte-identical system message`);
      assert.equal(JSON.stringify(t.prime.tools), JSON.stringify(t.gen.tools), `turn ${i + 1}: toolsSame with the warm read`);
      assert.equal(system(t.prime), system(t.gen), `turn ${i + 1}: the warm read's system message`);
    });
    console.log(`local system message ${system(turns[0]!.gen).length} chars`);
  });
});

/* ═════════ Gate B ═════════ */
await proof('B.the_card_is_one_short_line_per_domain_says_off_and_holds_nothing_that_changes_by_itself', 'capabilities/capabilityCard.ts buildCapabilityCard', async () => {
  fresh(); everythingOn();
  const snapshot = currentCapabilitySnapshot(), tools = spineTools({ vision: true, desktop: ['finder', 'browser_tab', 'clipboard'], shortcuts: [{ name: 'Made-up' }], document: true, code: true });
  const card = buildCapabilityCard(snapshot, { tools }), lines = card.split('\n');
  console.log(`card, everything on: ${card.length} chars`); console.log(card);
  assert.equal(lines[0], CARD_HEADER);
  for (const l of lines.slice(1)) assert.match(l, /^- [^:]+: .+ \| limit: .+$/, l);
  for (const d of ['web', 'calendar', 'reminders_timers', 'mail', 'mac_hands', 'memory', 'errand', 'vision', 'files']) assert.equal(lines.filter(l => l.startsWith(`- ${d}:`)).length, 1, d);
  assert.ok(card.length <= 1050, `${card.length} chars with everything on`);
  const other = { ...snapshot, asOf: snapshot.asOf + 86_400_000, entries: snapshot.entries.map(e => ({ ...e, readiness: 'not-ready' as const, readinessReason: 'made up' })) };
  assert.equal(buildCapabilityCard(other as never, { tools }), card, 'readiness changes nothing');
  assert.doesNotMatch(card, /\b20\d\d\b|\btoday\b|\bnot ready\b/i);
  setCapabilitySwitch('sense.look', false);
  assert.match(buildCapabilityCard(currentCapabilitySnapshot(), { tools: spineTools({ document: true }) }), /^- vision: OFF$/m);
  for (const id of ['timer.set', 'timer.cancel', 'sense.reminders.create']) setCapabilitySwitch(id, false);
  const now = currentCapabilitySnapshot();
  assert.match(buildCapabilityCard(now, { tools: spineTools({ off: operationsOff(now) }) }), /^- reminders_timers: OFF$/m);
});

await proof('B.the_card_is_once_in_the_local_system_message_after_the_rule_before_the_briefing_and_in_the_turns_message_for_the_cloud', 'qwenResponder.ts stableStart, ruleInSystem; persona.ts (CARD_REPLACES_FACT)', async () => {
  const count = (s: string, x: string) => s.split(x).length - 1;
  const rule = SPINE_RULE.slice(0, 60);
  const b = await threeBodies(() => {});
  const localSystem = textOf(b.local.messages[0].content);
  assert.equal(b.local.messages[0].role, 'system');
  assert.equal(count(localSystem, CARD_HEADER), 1); assert.ok(localSystem.indexOf(rule) >= 0 && localSystem.indexOf(rule) < localSystem.indexOf(CARD_HEADER), 'after the rule');
  assert.equal(count(JSON.stringify(b.local), CARD_HEADER), 1, 'once in the whole body');
  for (const [name, body] of Object.entries(b)) assert.doesNotMatch(JSON.stringify(body), /LocAI can, under Ty’s approval rules/, `${name}: the persona's list is not said too`);
  for (const name of ['pcc', 'paid'] as const) {
    const body = b[name], last = textOf(body.messages.at(-1).content), rest = JSON.stringify([body.system ?? null, body.messages.slice(0, -1)]);
    assert.equal(count(last, CARD_HEADER), 1, `${name}: in the turn's message`); assert.equal(count(rest, CARD_HEADER), 0, `${name}: nowhere else`);
  }
  fresh(); seatLocal();
  await conversation(async () => {
    const q = teacherSeat()!.local as TaiResponder, tools = teacherSeat()!.toolsFor(undefined, 'local')!;
    await q.prepare!(new AbortController().signal);
    const before = sent.local.length, briefing = '## Briefing Card\nMade-up topic: #gates';
    await q.respond(ASK, { turnIndex: 1, origin: 'typed', currentTurnId: 'bf-1', sessionId: 'bf', history: [], briefing, signal: new AbortController().signal, turnTools: { tools, rule: teacherSeat()!.ruleFor(tools, 'local'), onCall: () => {} }, onText: () => {}, onRoute: () => {}, onReceipt: () => {} } as unknown as TaiResponderContext);
    const s = textOf(sent.local[before]!.messages[0].content);
    assert.equal(count(s, CARD_HEADER), 1); assert.ok(s.includes('Made-up topic: #gates'), 'the briefing is in the system message');
    assert.ok(s.indexOf(CARD_HEADER) < s.indexOf('Made-up topic: #gates'), 'the card is before the Briefing Card');
    assert.ok(s.indexOf(rule) < s.indexOf(CARD_HEADER));
  });
});

await proof('B.a_switch_changed_while_idle_is_read_once_and_during_a_turn_only_after_it', 'host.ts subscribeSeatTools; qwenResponder.ts prime (floor, pinnedKey)', async () => {
  fresh(); seatLocal();
  await conversation(async c => {
    await until(() => sent.primes.length > 0, 'the first warm read'); await c.say(ASK); await delay(200);
    const idle = sent.primes.length, before = sent.primes.at(-1)!;
    setCapabilitySwitch('web.search', false); await delay(300);
    assert.equal(sent.primes.length - idle, 1, 'exactly one warm read for the change');
    const p = sent.primes.at(-1)!;
    assert.deepEqual(actionsOf(p, 'web'), ['calculate']); assert.notEqual(textOf(p.messages[0].content), textOf(before.messages[0].content), 'the card changed'); assert.doesNotMatch(textOf(p.messages[0].content), /search current facts/);
    // during a turn
    let release!: () => void; hold.wait = new Promise<void>(r => { release = r; }); hold.reached = 0; hold.match = x => x === '/tai/local/generate';
    const pending = c.say('And what about the made-up bass?');
    await until(() => hold.reached > 0, 'the turn is at the model');
    const during = sent.primes.length;
    setCapabilitySwitch('web.search', true); await delay(300);
    assert.equal(sent.primes.length, during, 'nothing is read while the turn runs');
    release(); hold.match = undefined; await pending; await delay(300);
    const after = sent.primes.slice(during);
    console.log(`warm reads after a turn with a switch changed in it: ${after.length}`);
    assert.ok(after.length >= 1, 'read after the turn'); assert.deepEqual(actionsOf(after.at(-1)!, 'web'), ['search', 'calculate']); assert.match(textOf(after.at(-1)!.messages[0].content), /search current facts/);
  });
});

/* ═════════ Gate C ═════════ */
/** The real hybrid brain with a spy on the command read, Apple and the deep brain; the Mac commands and errand hooks are the real ones. */
function hybrid(o: { playing?: boolean; route?: unknown; deepFirst?: boolean; spyRead?: boolean; desk?: unknown } = {}) {
  const got = { apple: 0, deep: 0, command: 0 };
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {},
    respond: async (_t: string, c: TaiResponderContext) => { got.apple++; c.onText?.('Apple answers.'); return 'Apple answers.'; } };
  const deep = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async (_t: string, c: TaiResponderContext) => { got.deep++; c.onText?.('Deep answers.'); return 'Deep answers.'; } };
  const brain = createHybridBrain({ qwen: deep as never, apple: apple as never, route: (o.route ?? (async () => ({ decisionId: 'd', answer: 'qwen', tier: 'apple-model', reason: 'made up' }))) as never, hub: null,
    localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0, deepFirstReady: async () => o.deepFirst ?? true, ...(o.desk ? { desk: o.desk as never } : {}),
    ...(o.spyRead === false ? {} : { commandFirst: (async () => { got.command++; return null; }) as never }), ...(o.playing ? { playerInUse: async () => ({ app: 'music' as const, read: true }) } : {}) } as never);
  return { got, brain: brain as unknown as TaiResponder, ready: () => (brain as unknown as { prepare(s: AbortSignal): Promise<void> }).prepare(new AbortController().signal) };
}
let tc = 0;
const turnCtx = (history: TaiTurnV1[], routes: Body[]) => ({ turnIndex: history.length + 1, sessionId: 'gc', currentTurnId: `gc-${++tc}`, history, origin: 'typed', signal: new AbortController().signal, onText: () => {}, onRoute: (r: Body) => { routes.push(r); }, onReceipt: () => {} }) as unknown as TaiResponderContext;
const PLAYED = [uTurn('p-u', 'Play something'), aTurn('p-a', 'Playing it in Music.', { route: { macCommand: { kind: 'media', outcome: 'done', steps: [step({ kind: 'media', app: 'music', action: 'play' }, 'Playing.')] } } })];
const modelCalls = () => sent.local.length + sent.pcc.length + sent.claude.length;
async function asked(text: string, history: TaiTurnV1[] = [], o: Parameters<typeof hybrid>[0] = {}) {
  const h = hybrid(o); await h.ready();
  const routes: Body[] = [], models = modelCalls();
  const out = await h.brain.respond(text, turnCtx(history, routes));
  return { out, got: h.got, reflex: routes.find(r => r.reflex)?.reflex, routes, models: modelCalls() - models };
}

await proof('C.whole_sentence_reflexes_are_done_with_no_model', 'brains/hybridBrain.ts tier-0; router/tier0Reflex.ts; mac/commands.ts playerInUse, runReadCommands', async () => {
  fresh(); setDispatchInputsForTests(allInputs);
  // v6.9.1 s1: a word said alone asks the player itself, so the stand-in's Music is playing.
  players = { music: 'playing' };
  const rows: Array<[string, string, TaiTurnV1[], RegExp]> = [['Pause.', 'media', PLAYED, /paus|Music/i], ['Set a 5 minute timer.', 'set_timer', [], /Timer set for 5 minutes/], ['How much time is left on my timer?', 'time_left', [], /left on the timer/], ['Cancel my timer.', 'cancel_timer', [], /cancel/i]];
  for (const [said, command, history, line] of rows) {
    const r = await asked(said, history);
    console.log(`reflex "${said}" -> ${r.reflex?.command} ${r.reflex?.ms} ms: "${r.out}"`);
    assert.deepEqual([r.got.deep, r.got.apple, r.got.command, r.models], [0, 0, 0, 0], `${said}: no model`);
    assert.equal(r.reflex?.command, command, `${said}: route.reflex`); assert.match(r.out, line, said);
  }
  const controls = () => sent.native.filter(n => n.module === 'media' && n.op === 'control').map(n => [n.args.app, n.args.action]);
  assert.deepEqual(controls(), [['music', 'pause']], 'the player was told');
  // played here before, but the player says it is not playing: the word is not the player's
  fresh(); setDispatchInputsForTests(allInputs);
  const quiet = await asked('Next.', PLAYED);
  assert.deepEqual([quiet.reflex, quiet.got.deep, controls()], [undefined, 1, []], 'Next. with nothing playing goes to the deep brain');
  // no player can be asked: what LocAI last played here stands in
  fresh(); setDispatchInputsForTests(allInputs); players = 'unreadable';
  const blind = await asked('Next.', PLAYED);
  assert.deepEqual([blind.reflex?.command, blind.got.deep, controls()], ['media', 0, [['music', 'next']]], 'the history stands in');
  // "music" alone is whatever plays; a named player is that one
  for (const [said, app] of [['Pause music.', 'spotify'], ['Pause the music.', 'spotify'], ['Pause Apple Music', 'music']] as const) {
    fresh(); setDispatchInputsForTests(allInputs); players = { spotify: 'playing' };
    const r = await asked(said);
    assert.deepEqual([r.reflex?.command, r.models, controls()], ['media', 0, [[app, 'pause']]], said);
  }
});

await proof('C.good_morning_tia_still_gives_the_waiting_morning_brief_with_no_model', 'triggers/nextConversation.ts withTriggerNotices; router/tier0Reflex.ts greetsHer', async () => {
  fresh();
  const h = hybrid(); await h.ready();
  const notice = { id: 'n1', triggerId: 'trg-morning-brief', kind: 'brief', headline: 'Good morning. Two made-up things wait.', text: 'Good morning. The made-up brief.', createdAt: Date.now() };
  const wrapped = withTriggerNotices(h.brain, { notices: async () => [notice as never], consume: async () => undefined, present: async () => undefined, waitMs: 500, replay: () => false });
  const out = await wrapped.respond('Good morning, TIA', turnCtx([], []));
  assert.equal(out, 'Two made-up things wait. Want the rest?'); assert.deepEqual([h.got.deep, h.got.apple, h.got.command, modelCalls()], [0, 0, 0, 0]);
});

await proof('C.everything_else_goes_straight_to_the_deep_brain_and_the_command_read_is_never_asked', 'brains/hybridBrain.ts; router/tier0Reflex.ts; router/commandRead.ts commandReadNow', async () => {
  const appleAsks = () => sent.native.filter(n => n.module === 'appleModel' && n.op !== 'prewarm').length;
  // the control: a kind he lights is asked of Apple on this Mac, and this is where it shows
  fresh(); setDispatchInputsForTests(allInputs); setCommandKind('timer', true);
  try { await asked('Why does a kettle whistle?', [], { spyRead: false }); assert.ok(appleAsks() > 0, 'control: the read shows as an ask of Apple'); } finally { setCommandKind('timer', false); }
  const wrong: string[] = [];
  for (const said of ['Pause.', 'Stop talking about that', 'Why does a kettle whistle?', 'Remind me every 30 minutes to stretch', 'Set a timer every 30 minutes', 'Book parking for my made-up trip']) {
    fresh(); setDispatchInputsForTests(allInputs);
    const r = await asked(said, [], { spyRead: false });
    r.got.command = appleAsks();
    if (JSON.stringify([r.got.deep, r.got.command, r.reflex ? 'reflex' : 'none']) !== JSON.stringify([1, 0, 'none'])) wrong.push(`${said}: deep ${r.got.deep}, apple ${r.got.apple}, command read ${r.got.command}, reflex ${r.reflex?.command ?? 'none'}, said "${r.out.slice(0, 80)}"`);
  }
  assert.deepEqual(wrong, []);
});

await proof('C.a_bare_word_is_not_taken_by_the_player_while_she_waits_for_him_or_after_she_was_cut_off', 'brains/hybridBrain.ts forHer (errandQ, answersHerQuestion, cutOff)', async () => {
  // the control: with a player in use and nothing waiting, the bare word is the player's
  for (const said of ['Pause.', 'Stop.']) { fresh(); setDispatchInputsForTests(allInputs); const r = await asked(said, PLAYED, { playing: true }); assert.equal(r.reflex?.command, 'media', `${said}: control`); }
  const taken = async (label: string, said: string, history: TaiTurnV1[], setup?: () => void) => {
    fresh(); setDispatchInputsForTests(allInputs); setup?.();
    const r = await asked(said, history, { playing: true, spyRead: false });
    assert.equal(r.reflex, undefined, `${label}: not the player's`); assert.equal(sent.native.filter(n => n.op === 'control').length, 0, label); assert.equal(r.got.command, 0);
    assert.equal(r.got.deep, 1, `${label}: she reads it (${r.out})`);
  };
  await taken('she has just asked something', 'Stop.', [...PLAYED, uTurn('q-u', 'Draft it'), aTurn('q-a', 'Shall I go on with the made-up draft?')]);
  await taken('an errand waits', 'Pause.', PLAYED, () => waits('errand-madeup0002', 'gc'));
  await taken('her reply was cut off', 'Stop.', [...PLAYED, uTurn('i-u', 'Tell me a story'), aTurn('i-a', 'Once upon a made-up', { delivery: 'interrupted' })]);
});

await proof('C.the_command_read_is_off_by_default_whatever_the_old_keys_say_and_a_kind_he_lights_is_kept', 'router/commandRead.ts LIVE_COMMAND_KINDS, KINDS_KEY, setCommandKind', async () => {
  const kept: Record<string, string> = { 'locai.tai.commandReadKinds': JSON.stringify(['open_app', 'media', 'play', 'timer', 'browser', 'calendar_event', 'reminder']), 'locai.tai.commandReadOnThisMac': 'true' };
  const write = (k: string, v: string | null) => { if (v == null) delete kept[k]; else kept[k] = v; };
  try {
    attachMacPrefs({ ...kept }, write);   // the Mac's copy arrives: the kinds are read again
    assert.equal(commandReadNow(), null); assert.deepEqual(commandKindsNow(), []);
    setCommandKind('timer', true);
    assert.equal(commandReadNow(), 'simple'); assert.deepEqual(commandKindsNow(), ['timer']);
    assert.equal(taiPrefGet('locai.tai.commandReadKinds.v2'), '["timer"]'); assert.equal(kept['locai.tai.commandReadKinds.v2'], '["timer"]');
    detachMacPrefsForTests(); attachMacPrefs({ ...kept }, write);
    assert.deepEqual(commandKindsNow(), ['timer'], 'kept'); assert.equal(commandReadNow(), 'simple');
  } finally { detachMacPrefsForTests(); attachMacPrefs({}, () => {}); detachMacPrefsForTests(); }
});

await proof('C.the_on_device_command_read_still_runs_when_no_brain_with_her_tools_can_answer', 'router/commandRead.ts ALONE_COMMAND_KINDS, readKindsAlone; router/router.ts noToolBrain; brains/hybridBrain.ts noToolBrain', async () => {
  assert.equal(commandReadNow(), null, 'the default: no kind lit');
  const SAID = 'Open Safari';
  const run = async (o: { deepFirst: boolean; off?: boolean }) => {
    fresh(); setDispatchInputsForTests(allInputs);
    const read = { asks: 0, tools: 0, decided: 0 };
    const route = createTypedRouter({
      decide: (async () => { read.decided++; return { values: { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false }, ms: 1 }; }) as never,
      facts: (async () => ({ values: { request: 'none' }, ms: 1 })) as never, rules: (async () => ({ rules: [] })) as never, record: () => {},
      command: { ...(o.off ? { commandRead: () => null } : {}), ask: () => (async () => { read.asks++; return { values: { act: true }, ms: 1 }; }) as never, askTools: () => (async () => { read.tools++; return { calls: [{ name: 'open', arguments: { which: 'app', target: 'Safari' } }], ms: 1, order: 'model' as const }; }) as never, prewarm: () => undefined, shortcutNames: () => [], appFound: () => true },
    });
    const r = await asked(SAID, [], { route, deepFirst: o.deepFirst, spyRead: false });
    return { ...r, read, opened: sent.native.filter(n => n.module === 'apps' && n.op === 'open') };
  };
  const alone = await run({ deepFirst: false });
  console.log(`no tool brain: asks ${alone.read.asks}, reader ${alone.read.tools}, out "${alone.out}", native ${JSON.stringify(alone.opened)}`);
  assert.ok(alone.read.asks >= 1 && alone.read.tools >= 1, 'read on this Mac'); assert.equal(alone.read.decided, 1, 'beside the decision');
  const done = alone.routes.find(r => r.macCommand)?.macCommand;   // Apple on this Mac may say LocAI's done line in her words; no brain answers
  assert.equal(alone.got.deep, 0, 'no deep brain'); assert.equal(alone.opened.length, 1, 'and it is run'); assert.deepEqual([done?.by, done?.outcome, done?.steps?.[0]?.line], ['command-read', 'done', 'Safari is open.']);
  const ready = await run({ deepFirst: true });
  assert.deepEqual([ready.read.asks, ready.read.tools], [0, 0], 'a brain with her tools: the read is not asked'); assert.equal(ready.got.deep, 1); assert.equal(ready.opened.length, 0);
  assert.equal(sent.native.filter(n => n.module === 'appleModel').length, 0, 'nor Apple directly');
  for (const deepFirst of [false, true]) {
    const off = await run({ deepFirst, off: true });
    assert.deepEqual([off.read.asks, off.read.tools, off.opened.length], [0, 0, 0], `a router told the read is off asks nothing (deep first ${deepFirst})`);
  }
});

/* ═════════ Review findings (v6.9.1 s1): each of these failed before its fix ═════════ */
// Before: a named action LocAI does not have was read from its details ("forget" with a fact was kept, "delete_event" added an event).
await proof('R.a_named_action_locai_does_not_have_is_never_read_from_its_details', 'turn/spine.ts operationOf (NO_ACTION)', async () => {
  for (const [tool, args] of [['memory', { action: 'forget', fact: 'The made-up code is blue.' }], ['reminders_timers', { action: 'extend_timer', amount: 5, unit: 'minutes' }], ['calendar', { action: 'delete_event', title: 'Dentist' }], ['mac_hands', { action: 'delete_text', text: 'made up' }]] as const) {
    const { seen, deps } = spies(), r = await ran([toolCall(tool, args)], deps, { seatSays: '' });
    assert.deepEqual([seen.map(s => s[0]), r.deep.ran, r.deep.outcome, r.out], [[], null, 'unread', NOT_READ_LINE], `${tool}.${args.action}: nothing runs, nothing is kept, and it is said`);
  }
  for (const [action, colour] of [['none', 'green'], ['', 'red'], [undefined, 'grey']] as const) {   // a fact each: one asked once is not asked again
    const { seen, deps } = spies(), r = await ran([toolCall('memory', { ...(action === undefined ? {} : { action }), fact: `The made-up door is ${colour}.` })], deps);
    assert.deepEqual([seen.map(s => s[0]), r.deep.ran, r.deep.actionRead], [['keep'], 'remember', true], `action ${JSON.stringify(action)}: read from its details`);
  }
});

// Before: deepTool.ran 'press_in_app' / 'type_in_app' alone backed "I've sent it.", though the command was not done.
await proof('R.a_press_or_typing_that_was_not_done_does_not_back_her_claim', 'scripts/tai-native/turn-done.mjs RESULT_ELSEWHERE; capabilities/actionTruth.ts withActionTruth', async () => {
  let n = 0;
  const reply = async (ran_: string, outcome: string) => {
    fresh();
    const said = "I've sent it.";
    const inner = { respond: async (_t: string, c: TaiResponderContext) => { c.onRoute?.({ deepTool: { called: [ran_], ran: ran_ } } as never); c.onRoute?.({ macCommand: { kind: 'press', outcome, steps: [] } } as never); c.onText?.(said); return said; } } as unknown as TaiResponder;
    return withActionTruth(inner).respond('Press Send in the made-up app', { turnIndex: 1, origin: 'typed', currentTurnId: `at-${++n}`, sessionId: 'at', history: [], signal: new AbortController().signal, onText: () => {}, onRoute: () => {} } as unknown as TaiResponderContext);
  };
  for (const ran_ of ['on_this_mac', 'press_in_app', 'type_in_app']) {
    const out = await reply(ran_, 'not-done');
    assert.doesNotMatch(out, /I've sent it/, `${ran_}, not done: corrected (got "${out}")`);
  }
  assert.match(await reply('press_in_app', 'done'), /I've sent it/, 'the control: a command that was done backs it');
});

// Before: the first call, unreadable, was taken as the turn's call.
await proof('R.a_call_that_cannot_be_read_does_not_stop_the_good_one_after_it', 'turn/deepTools.ts runDeepTool (ranCall)', async () => {
  const { seen, deps } = spies();
  const r = await ran([toolCall('mac_hands', { app: 'Safari' }, 1), toolCall('reminders_timers', { action: 'set_timer', amount: 5, unit: 'minutes' }, 2)], deps);
  assert.deepEqual(seen.filter(s => s[0] === 'macSteps').map(s => s[1][0].kind), ['set_timer'], 'the good one runs');
  assert.deepEqual([r.deep.ran, r.deep.tool], ['set_timer', 'reminders_timers']);
  assert.match(String(r.deep.notRunWhy?.find((w: Body) => w.name === 'mac_hands')?.why), /action/, JSON.stringify(r.deep));
});

// Before: her words stood alone ("Opening Safari.") with nothing run; with no words the seat was not told nothing was done.
await proof('R.a_call_that_could_not_be_read_is_always_said_to_have_done_nothing', 'turn/deepTools.ts nothingRan', async () => {
  const beside = spies(), w = await ran([toolCall('mac_hands', { app: 'Safari' })], beside.deps, { words: 'Opening Safari.' });
  assert.deepEqual(beside.seen, []);
  assert.equal(w.out, `Opening Safari. ${NOT_READ_LINE}`); assert.equal(w.heard, ` ${NOT_READ_LINE}`, 'said');
  assert.equal(w.route.host?.tailChars, NOT_READ_LINE.length + 1, 'marked as LocAI’s own tail'); assert.equal(w.asked.length, 0);
  const alone = spies(), n = await ran([toolCall('mac_hands', { app: 'Safari' })], alone.deps);
  assert.deepEqual(alone.seen, []); assert.equal(n.asked.length, 1, 'asked once'); assert.equal(n.asked[0]!.turnTools, undefined, 'with no tools');
  assert.equal(n.asked[0]!.tried, NOT_READ_NOTE, 'knowing nothing was done'); assert.equal(n.out, 'Said.');
});

// Before: a call by an action's own name was not one LocAI knew, and the turn passed over it in silence.
await proof('R.a_call_by_an_actions_own_name_runs_as_that_tools_action_for_every_brain', 'turn/spine.ts TOOL_OF_ACTION; turn/deepTools.ts asOperation', async () => {
  for (const [name, args, operation, tool] of [['media', { media_action: 'pause', app: 'music' }, 'control_media', 'mac_hands'], ['press', { app: 'TextEdit', control: 'New' }, 'press_in_app', 'mac_hands'], ['search', { query: 'made-up news' }, 'look_up', 'web'], ['type_text', { app: 'TextEdit', text: 'hello' }, 'type_in_app', 'mac_hands'], ['shortcut', { shortcut: 'Made-up Lights' }, 'run_shortcut', 'mac_hands']] as const) {
    const { seen, deps } = spies(), r = await ran([toolCall(name, args)], deps);
    assert.equal(seen.length > 0, true, `${name}: reaches LocAI’s path`);
    assert.equal(r.deep.ran, operation, `${name}: as ${tool}’s action`);
  }
  for (const name of ['read', 'delete_everything']) {
    const { seen, deps } = spies(), r = await ran([toolCall(name, { app: 'Safari' })], deps, { seatSays: '' });
    assert.deepEqual([seen.length, r.deep.ran, r.out], [0, null, NOT_READ_LINE], `${name}: told, never silent`);
  }
  // and through the local seat and the private cloud
  for (const brain of ['local', 'pcc'] as const) {
    fresh(); if (brain === 'local') seatLocal();
    await conversation(async c => {
      calls.push({ name: 'media', arguments: JSON.stringify({ media_action: 'pause', app: 'music' }) });
      const r = await c.say('Could you hush the made-up tune that is on, if you would be so kind');
      assert.equal(r.route.deepTool?.ran, 'control_media', `${brain}: ${JSON.stringify(r)}`);
    });
  }
});

// Before: a pause that named no player went to Music.
await proof('R.a_plain_pause_with_no_player_named_goes_to_the_player_in_use', 'turn/spine.ts detailsOf media (anyPlayer); turn/deepTools.ts playerInUse', async () => {
  const run = async (args: Body) => {
    const { seen, deps } = spies(), states: string[] = [];
    await ran([toolCall('mac_hands', { action: 'media', media_action: 'pause', ...args })], { ...deps, playerInUse: (async (state: string) => { states.push(state); return { app: 'spotify', read: true }; }) as never });
    return { app: seen.find(s => s[0] === 'macSteps')?.[1][0].app, states };
  };
  assert.deepEqual(await run({}), { app: 'spotify', states: ['playing'] });
  assert.deepEqual(await run({ app: 'music' }), { app: 'music', states: [] }, 'a named one is not asked about');
});

// Before: `open` was read as the browser's open, with no address.
await proof('R.open_with_an_app_and_no_address_opens_the_app', 'turn/spine.ts operationOf (open_app)', async () => {
  const { seen, deps } = spies(), r = await ran([toolCall('mac_hands', { action: 'open', app: 'Safari' })], deps);
  assert.deepEqual(seen.find(s => s[0] === 'macSteps')?.[1][0], { kind: 'open_app', name: 'Safari' }); assert.equal(r.deep.ran, 'open_app');
});

// Before: the paid brain's own `read_window` was run as one, its text handed to the paid brain's seat.
await proof('R.a_window_the_paid_brain_may_not_see_is_read_by_the_private_cloud_whichever_name_it_wrote', 'turn/deepTools.ts runDeepTool (forCloud)', async () => {
  const { deps } = spies(), cloud: TaiResponderContext[] = [];
  const pcc = { respond: async (_t: string, c: TaiResponderContext) => { cloud.push(c); return 'The private cloud answers.'; } } as unknown as TaiResponder;
  const read = { app: 'Safari', bundleId: 'made.up', text: 'A made-up page.', chars: 15, truncated: false, sensitiveOmitted: false, pictureRead: false, pictureWhy: '', skippedOwn: false, browser: true, pageChars: 15, chromeChars: 0, controls: [] };
  const r = await ran([toolCall('mac_hands', { action: 'read_window', app: 'Safari' })], { ...deps, readWindow: (async () => ({ ok: true, read })) as never, privateSeat: () => pcc },
    { extra: { turnTools: { tools: spineTools({ screen: false }), rule: SPINE_RULE, onCall: () => {} } } });
  assert.deepEqual([r.deep.ran, cloud.length, r.asked.length], ['private_cloud_reads_window', 1, 0], 'the private cloud reads it; the paid seat is not given it');
  assert.match(r.out, /your private cloud read it\. The private cloud answers\./);
});

// Before: a later record of the same call replaced the one that said which tool it came by.
await proof('R.every_record_of_the_call_says_the_tool_it_came_by_and_that_its_action_was_read', 'turn/deepTools.ts runDeepTool (by, route)', async () => {
  for (const [tool, args, operation] of [['memory', { query: 'gate' }, 'recall_past'], ['web', { query: 'made-up news' }, 'look_up'], ['calendar', { title: 'Dentist', day: 'Friday', time: '3 PM' }, 'add_event']] as const) {
    const { deps } = spies(), r = await ran([toolCall(tool, args)], deps);
    const records = r.routes.filter(x => x.deepTool).map(x => x.deepTool as Body);
    assert.ok(records.length, operation);
    for (const d of records) assert.deepEqual([d.ran, d.tool, d.actionRead], [operation, tool, true], `${operation}: ${JSON.stringify(records)}`);
    assert.deepEqual([r.deep.tool, r.deep.actionRead], [tool, true], `${operation}: the last one stands`);
  }
});

// Before: with one pill lit the router read only that kind, and with the desk live the read was not asked at all.
await proof('R.with_one_pill_lit_or_the_desk_live_open_safari_is_still_read_beside_the_decision', 'router/router.ts createTypedRouter (alone); brains/hybridBrain.ts', async () => {
  const run = async (o: { deepFirst: boolean; desk?: boolean }) => {
    fresh(); setDispatchInputsForTests(allInputs);
    const read = { asks: 0, decided: 0, desk: '' };
    const route = createTypedRouter({
      decide: (async (_t: string, _s: unknown, desk?: string) => { read.decided++; read.desk = desk ?? ''; return { values: { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false }, ms: 1 }; }) as never,
      facts: (async () => ({ values: { request: 'none' }, ms: 1 })) as never, rules: (async () => ({ rules: [] })) as never, record: () => {},
      command: { ask: () => (async () => { read.asks++; return { values: { act: true }, ms: 1 }; }) as never, askTools: () => (async () => ({ calls: [{ name: 'open', arguments: { which: 'app', target: 'Safari' } }], ms: 1, order: 'model' as const })) as never, prewarm: () => undefined, shortcutNames: () => [], appFound: () => true },
    });
    const desk = o.desk ? { fact: () => ({ live: true, objects: [{ number: 1, name: null }], indicated: null }), look: async () => false, nameRequest: () => null, refusal: () => null } : undefined;
    await asked('Open Safari', [], { route, deepFirst: o.deepFirst, spyRead: false, ...(desk ? { desk } : {}) });
    return { ...read, opened: sent.native.filter(n => n.module === 'apps' && n.op === 'open').length };
  };
  setCommandKind('timer', true);
  try {
    const lit = await run({ deepFirst: false });
    assert.deepEqual([lit.decided, lit.asks > 0, lit.opened], [1, true, 1], 'one pill lit, a turn for the decision: read and run');
  } finally { setCommandKind('timer', false); }
  const desk = await run({ deepFirst: true, desk: true });
  assert.ok(desk.desk, 'the desk is live on this turn'); assert.deepEqual([desk.decided, desk.asks > 0], [1, true], 'desk live, not deep-first: the read is asked beside the decision');
});

finishEvidenceSuite('v691-s1-unified-spine');
process.exit(process.exitCode ?? 0);
