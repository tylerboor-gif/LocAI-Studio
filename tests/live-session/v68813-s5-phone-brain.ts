// v6.8.8.13 session 5, Gate 0 (Ty's ruling of 24 December): a paired phone may choose a paid brain for TIA, also while the Mac is on a free
// one, for that phone's own messages only.
// Real here: link/mindSide.ts, remote/remoteRelay.ts (the runner the window and TIA Home use), link-rules.mjs `phoneBrain` (what the
// launcher keeps of the mind's answer), typedTurn.ts, origin/turnOrigin.ts, createTaiController in 'qwen-apple' (host paidState and
// deepFirstReady, hybridBrain, the deep seat, the real responders), brains/paidBrain.ts paidGenerate and the Claude engine.
// Stand-ins: the launcher's routes and Claude's Messages endpoint are one `fetch` (what a paid model is sent is asserted on the body handed
// to it); LocAI Voice. Made-up words and key. No network, no model, no date. $0. The launcher's own half is scripts/remote/tia-link.test.mjs.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { speechStandIn } from '../support/launcherSpeechStandIn';
import { createTaiController } from '../../src/utils/tai/host';
import { createLinkMind } from '../../src/utils/tai/link/mindSide';
import { submitTypedTurn } from '../../src/utils/tai/typedTurn';
import { createDeepSeat, saveDeepBrain, loadDeepBrainChoice } from '../../src/utils/tai/brains/deepSeat';
import { createQwenResponder, PCC_IDENTITY } from '../../src/utils/tai/qwenResponder';
import { setQwenTools } from '../../src/utils/tai/brains/localSeat';
import { paidChoice, paidChoiceFor, paidChoiceRevision, paidModelOf, paidToolOffers, setPaidChoice, resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import { paidGenerate, paidReadiness, setPaidKeysForTests, resetPaidBrainForTests, type PaidEngines } from '../../src/utils/tai/brains/paidBrain';
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
import { paidBrainId, PCC_ID, CLOUD_PRO_ID } from '../../src/utils/tai/brains/brainList';
import { deepSeatNow, deepToolsOn, turnArrangement } from '../../src/utils/tai/router/intents';
import { bindSignalToTurn, bindTurnOrigin, resetTurnOriginsForTests } from '../../src/utils/tai/origin/turnOrigin';
import { invalidatePccAccount } from '../../src/utils/tai/brains/pccAccount';
import { resetShortcutPrefsForTests } from '../../src/utils/tai/shortcutPrefs';
import { createRemoteRunner } from '../../src/utils/tai/remote/remoteRelay';
import { paidSpendRows, resetPaidSpendForTests, syncPaidSpend } from '../../src/utils/tai/brains/paidSpend';
import { currentDeepOffer, resetDeepChoiceForTests } from '../../src/utils/tai/brains/deepChoice';
import { setPaidQueryAsk, writeQuery } from '../../src/utils/tai/browser/queryWriter';
import { paidAsk } from '../../src/utils/tai/brains/paidBrain';
import { runWebErrand } from '../../src/utils/tai/browser/computerUse';
import { setBrowserUse } from '../../src/utils/tai/browser/browserUsePrefs';
import { paidOnlyFromPhone, taiSessionPresentation } from '../../src/components/tai/sessionPresentation';
import { phoneBrain } from '../../scripts/remote/link-rules.mjs';
import { cleanPaidRow } from '../../scripts/locai-paid-account.mjs';
import { CLOUD_PREFS_KEY } from '../../scripts/zero-egress.mjs';
import type { RemoteItem } from '../../src/utils/tai/remote/remoteRelay';
import type { RemoteTurnContext } from '../../src/utils/tai/remote/remoteContext';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiSessionMode } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};

const proof = (id: string, sourceRef: string, check: () => Promise<void>) => provesAsync({ claim: undefined as never, evidence: ['production-behavior', 'production-callsite'], id: `v68813.s5.phone_brain.${id}`, sourceRef }, check);

/* ── the one stand-in: the launcher as far as these turns ask it, and Claude ── */
const PHONE = 'claude-sonnet-5-6', MAC = 'claude-opus-5-5';
const levelOf = (id: string) => paidModelOf(id)!.levels[0]!;
type Claude = { body: any; macChoice: string | null };
const voice = speechStandIn();
const launch = { pcc: [] as any[], local: [] as any[], claude: [] as Claude[], outbox: [] as any[], calls: [] as Array<{ name: string; input: unknown }> };
/** What goes wrong, when a proof asks for it: a provider that refuses, or one that does not answer until it is let go. */
const trouble: { claudeFails?: boolean; pccFails?: boolean; hold?: (who: 'claude' | 'pcc', nth: number) => Promise<void> | undefined; partial?: { said: string; end: Promise<void> } } = {};
/** The launcher's own log of paid rows, as its cleaner keeps one (no turn). */
const usage: unknown[] = [];
const sse = (events: unknown[]) => events.map(e => `data: ${JSON.stringify(e)}\n\n`).join('');
/** Claude that says some of its answer and then says no more until it is let go. */
const partly = ({ said, end }: { said: string; end: Promise<void> }) => new Response(new ReadableStream<Uint8Array>({ async start(c) {
  const put = (events: unknown[]) => c.enqueue(new TextEncoder().encode(sse(events)));
  put([{ type: 'message_start', message: { usage: { input_tokens: 100 } } }, { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: said } }]);
  await end;
  put([{ type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 5 } }, { type: 'message_stop' }]); c.close();
} }), { headers: { 'content-type': 'text/event-stream' } });
const LOCAL_ID = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', configSha256: 'a'.repeat(64), contextTokens: 16384, fixture: false };
const ndjson = (requestId: string, identity: unknown, text = 'A free made-up answer.') => new Response([{ type: 'started', identity }, { type: 'text', text }, { type: 'completed' }].map(p => JSON.stringify({ requestId, ...p })).join('\n') + '\n', { status: 200 });
function claude(body: any): Response {
  launch.claude.push({ body, macChoice: paidChoice()?.model ?? null });
  const call = body.tools?.length ? launch.calls.shift() : undefined;
  const block = call ? [{ type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'toolu_made_up_1', name: call.name, input: {} } }, { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(call.input) } }]
    : [{ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'A paid made-up answer.' } }];
  const events = [{ type: 'message_start', message: { usage: { input_tokens: 100 } } }, ...block, { type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: call ? 'tool_use' : 'end_turn' }, usage: { output_tokens: 5 } }, { type: 'message_stop' }];
  return new Response(events.map(e => `data: ${JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });
}
const launcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
  if (/\/v1\/messages/.test(String(input))) {
    const body = JSON.parse(String(init!.body));
    if (trouble.claudeFails) { launch.claude.push({ body, macChoice: paidChoice()?.model ?? null }); return Response.json({ type: 'error', error: { type: 'invalid_request_error', message: 'made-up refusal' } }, { status: 400 }); }
    if (trouble.partial) { launch.claude.push({ body, macChoice: paidChoice()?.model ?? null }); return partly(trouble.partial); }
    await trouble.hold?.('claude', launch.claude.length + 1);
    return claude(body);
  }
  const path = String(input).replace(/^\/launcher/, '');
  const spoken = voice.handle(path, init); if (spoken) return spoken;
  if (path === '/tai/local/status') return Response.json({ state: 'ready', configured: { pythonExists: true, modelExists: true, profileKnown: true }, health: { identity: LOCAL_ID } });
  if (path === '/tai/local/generate') { const b = JSON.parse(String(init!.body)); launch.local.push(b); return ndjson(b.requestId, LOCAL_ID); }
  if (path.startsWith('/tai/local/')) return Response.json({ ok: true, remembered: true });
  if (path === '/tai/pcc/status') return Response.json({ state: 'ready', pccCheck: { available: true } });
  if (path === '/tai/pcc/account') return Response.json({ routes: { pcc: {}, 'cloud-pro': {} } });
  if (path === '/tai/pcc/generate') { const b = JSON.parse(String(init!.body)); launch.pcc.push(b); await trouble.hold?.('pcc', launch.pcc.length); if (trouble.pccFails) return new Response('{}', { status: 500 }); return ndjson(b.requestId, PCC_IDENTITY); }
  if (path === '/tai/use/paid/rows') return Response.json({ rows: usage, moved: true });
  if (path === '/tai/use/paid') { const row = cleanPaidRow(JSON.parse(String(init!.body)).row, Date.now()); usage.push(row); return Response.json({ row }); }
  if (path === '/tai/remote/validate') return Response.json({ ok: true });
  if (path === '/tai/remote/outbox') { launch.outbox.push(JSON.parse(String(init!.body))); return Response.json({ ok: true }); }
  return new Response('{}', { status: 404 });
}) as typeof fetch;
globalThis.fetch = launcher;

const fresh = () => {
  localStorage.clear(); resetPaidBrainForTests(); resetPaidChoiceForTests(); resetShortcutPrefsForTests(); resetTurnOriginsForTests(); invalidatePccAccount();
  setPaidKeysForTests(() => 'made-up-key'); setPaidBrainAllowed(true); saveDeepBrain('pcc');
  resetPaidSpendForTests(); resetDeepChoiceForTests(); for (const k of Object.keys(trouble) as Array<keyof typeof trouble>) delete trouble[k];
  for (const k of ['pcc', 'local', 'claude', 'outbox', 'calls'] as const) launch[k].length = 0;
  usage.length = 0; voice.lasting = false;
};
const chooseAtMac = (model: string, more: object = {}) => setPaidChoice({ model, level: levelOf(model), maxOutput: 4096, ...more });
const zeroEgress = () => localStorage.setItem(CLOUD_PREFS_KEY, JSON.stringify({ zeroEgress: true }));

/* ── her mind, a paired phone and the Mac's own composer over one real conversation ── */
const stubDeps = { session: () => ({ turns: [] }) as never, subscribe: () => () => {}, submit: (async () => ({ accepted: false })) as never, stop: async () => {} };
const mindFor = (o: { where?: 'window' | 'home'; mode?: string } = {}) => createLinkMind({ where: o.where ?? 'window', publish: () => {}, ...stubDeps, ...(o.mode ? { mode: () => o.mode! } : {}) });
const pickOn = (mind: ReturnType<typeof mindFor>, model: string, settings: object = {}) => mind.handle('brain.pick', { brain: paidBrainId(model), settings: { level: levelOf(model), maxOutput: 1536, ...settings }, remote: true });
/** As the launcher keeps it (tia-link.mjs pickForPhone). */
const kept = (r: { result?: unknown }) => phoneBrain((r.result as { phone?: unknown } | undefined)?.phone);
type Rig = { pick(model: string): Promise<NonNullable<ReturnType<typeof phoneBrain>>>; phone(text: string, choice?: unknown): Promise<any>; mac(text: string): Promise<any> };
async function conversation(check: (r: Rig) => Promise<void>) {
  const controller = createTaiController({}), starting = { current: false };
  const mind = createLinkMind({ where: 'window', publish: () => {}, session: () => controller.getSnapshot(), subscribe: () => () => {}, stop: async () => {}, mode: () => 'qwen-apple',
    submit: (text: string, origin: RemoteTurnContext) => submitTypedTurn(controller, text, { preferredMode: 'qwen-apple' as TaiSessionMode, start: async m => { await controller.start(m, { capture: false }); }, starting, origin }) });
  const last = () => [...controller.getSnapshot().turns].reverse().find(t => t.role === 'assistant') as { generatedText: string; route?: Record<string, any> };
  let n = 0;
  try {
    await controller.start('qwen-apple', { capture: false });
    await check({
      pick: async model => { const r = await pickOn(mind, model); assert.equal(r.ok, true, JSON.stringify(r)); return kept(r)!; },
      phone: async (text, choice) => {
        const before = launch.outbox.length;
        const answer = await mind.handle('turn', { kind: 'turn', id: `rt-${++n}`, text, deviceId: 'dev-made-up', deviceName: 'Made-up phone', lookSenses: false, via: 'link', ...(choice ? { paid: choice } : {}) } satisfies RemoteItem as never);
        assert.equal(answer.ok, true, JSON.stringify(answer)); assert.equal(launch.outbox.length, before + 1);
        const out = launch.outbox.at(-1); assert.equal(out.status, 'answered', JSON.stringify(out)); return { out, route: last().route! };
      },
      mac: async text => { const out = await controller.submitTyped(text); assert.equal(out.outcome, 'accepted', JSON.stringify(out)); if (out.outcome === 'accepted') await out.done; return { route: last().route! }; },
    });
  } finally { mind.stop(); await controller.stop(); }
}
const sentWas = (c: Claude, model: string, maxOutput: number) => {
  assert.equal(c.body.model, model); assert.equal(c.body.max_tokens, maxOutput);
  assert.equal(c.body.output_config?.effort, levelOf(model), JSON.stringify(c.body.output_config));
};
const Q = ['Why is my made-up mix muddy in the low mids?', 'And the made-up high end?', 'What about the made-up bass?', 'And the made-up vocal?', 'One more made-up question about drums?'];

await proof('a_phones_turn_on_a_free_mac_is_answered_by_its_own_brain_and_the_macs_turns_stay_free', 'host.ts paidState/deepFirstReady; deepSeat.ts askPaid; paidBrain.ts paidGenerate; remoteRelay.ts phonesBrain', async () => {
  fresh();
  await conversation(async r => {
    const pick = await r.pick(PHONE);
    assert.deepEqual(pick.choice, { model: PHONE, level: levelOf(PHONE), maxOutput: 1536, tools: [] }); assert.equal(paidChoice(), null);
    const a = await r.mac(Q[0]!); assert.equal(a.route.deepBrain, 'pcc'); assert.equal(launch.claude.length, 0); assert.equal(launch.pcc.length, 1);
    const b = await r.phone(Q[1]!, pick.choice);
    assert.equal(b.route.deepBrain, 'paid'); assert.equal(b.route.paidModel, paidModelOf(PHONE)!.label); assert.equal(b.route.turnArrangement, 'deep-first');
    assert.equal(launch.claude.length, 1); sentWas(launch.claude[0]!, PHONE, 1536); assert.equal(launch.pcc.length, 1);
    assert.ok(b.out.spentUsd > 0, `what it cost is posted: ${JSON.stringify(b.out)}`);
    const c = await r.mac(Q[2]!); assert.equal(c.route.deepBrain, 'pcc'); assert.equal(launch.pcc.length, 2); assert.equal(launch.claude.length, 1);
    const d = await r.phone(Q[3]!, pick.choice); assert.equal(d.route.deepBrain, 'paid'); sentWas(launch.claude[1]!, PHONE, 1536);
    const e = await r.phone(Q[4]!); assert.equal(e.route.deepBrain, 'pcc', 'a phone that chose nothing is answered free'); assert.equal('spentUsd' in e.out, false);
    assert.equal(launch.claude.length, 2); assert.equal(launch.pcc.length, 3);
    assert.deepEqual(launch.claude.map(x => x.macChoice), [null, null], 'the Mac’s choice stayed none while each went out');
    assert.equal(paidChoice(), null);
  });
});

await proof('with_the_mac_on_one_paid_brain_and_the_phone_on_another_each_gets_its_own', 'paidChoice.ts paidChoiceFor; paidBrain.ts paidGenerate', async () => {
  fresh(); chooseAtMac(MAC);
  await conversation(async r => {
    const revision = paidChoiceRevision(), pick = await r.pick(PHONE);
    await r.mac(Q[0]!); await r.phone(Q[1]!, pick.choice); await r.mac(Q[2]!); await r.phone(Q[3]!, pick.choice);
    assert.deepEqual(launch.claude.map(c => c.body.model), [MAC, PHONE, MAC, PHONE]);
    sentWas(launch.claude[0]!, MAC, 4096); sentWas(launch.claude[1]!, PHONE, 1536); sentWas(launch.claude[2]!, MAC, 4096);
    assert.equal(launch.pcc.length, 0); assert.equal(paidChoice()?.model, MAC); assert.equal(paidChoiceRevision(), revision);
  });
});

await proof('the_tool_round_after_her_call_stays_on_the_phones_model', 'deepSeat.ts askPaid → runWhatItCalled; turn/deepTools.ts calculate', async () => {
  fresh();
  await conversation(async r => {
    const pick = await r.pick(PHONE);
    launch.calls.push({ name: 'calculate', input: { expression: '12 * 7' } });
    const a = await r.phone('What is twelve made-up crates of seven?', pick.choice);
    assert.equal(a.route.deepBrain, 'paid'); assert.equal(launch.calls.length, 0, 'it was handed her tools and called one');
    assert.equal(launch.claude.length, 2, 'the request after the call'); for (const c of launch.claude) sentWas(c, PHONE, 1536);
    assert.match(JSON.stringify(launch.claude[1]!.body), /84/);
    assert.equal(launch.pcc.length, 0); assert.equal(paidChoice(), null);
    const b = await r.mac(Q[0]!); assert.equal(b.route.deepBrain, 'pcc'); assert.equal(launch.claude.length, 2);
  });
});

await proof('with_the_mac_on_a_model_of_its_own_the_phones_turn_is_read_as_paid_by_turn', 'router/intents.ts deepSeatNow/turnArrangement/deepToolsOn; hybridBrain.ts turnRef; paidBrain.ts paidReadiness', async () => {
  fresh(); saveDeepBrain('qwen');
  const choice = { model: PHONE, level: levelOf(PHONE), maxOutput: 1536, tools: [] };
  const signal = new AbortController().signal;
  bindTurnOrigin('t-phone', { kind: 'remote', deviceId: 'd', deviceName: 'Made-up phone', lookSenses: false, paid: choice });
  assert.equal(deepSeatNow(), 'local'); assert.equal(deepSeatNow({ turnId: 't-mac', signal }), 'local'); assert.equal(deepSeatNow({ turnId: 't-phone' }), 'paid');
  assert.equal(turnArrangement(deepSeatNow({ turnId: 't-mac' })), 'split'); assert.equal(turnArrangement(deepSeatNow({ turnId: 't-phone' })), 'deep-first');
  assert.equal(deepToolsOn(deepSeatNow({ turnId: 't-mac' })), false); assert.equal(deepToolsOn(deepSeatNow({ turnId: 't-phone' })), true);
  assert.equal(paidReadiness({ turnId: 't-phone' }).ready, true); assert.equal(paidChoiceFor({ turnId: 't-phone' })?.model, PHONE);
  for (const ref of [undefined, {}, { turnId: 't-mac' }, { signal }]) { const r = paidReadiness(ref); assert.ok(!r.ready && r.why === 'not-chosen', JSON.stringify(ref)); assert.equal(paidChoiceFor(ref), null); }
  setQwenTools(true);
  await conversation(async r => {
    const a = await r.phone(Q[0]!, (await r.pick(PHONE)).choice);
    assert.equal(a.route.deepBrain, 'paid'); assert.equal(launch.claude.length, 1); sentWas(launch.claude[0]!, PHONE, 1536);
    assert.ok(launch.claude[0]!.body.tools?.length, 'with the paid brain’s own tool list'); assert.equal(launch.local.length, 0);
    await r.mac(Q[1]!); assert.equal(launch.claude.length, 1); assert.ok(launch.local.length >= 1, 'the Mac’s own brain answers the Mac');
  });
});

await proof('a_head_start_with_a_signal_of_its_own_still_finds_the_phones_choice', 'deepSeat.ts askPaid bindSignalToTurn; qwenResponder.ts pccPrepare; paidBrain.ts paidGenerate', async () => {
  fresh();
  const choice = { model: PHONE, level: levelOf(PHONE), maxOutput: 1536, tools: [] };
  bindTurnOrigin('t-head', { kind: 'remote', deviceId: 'd', deviceName: 'Made-up phone', lookSenses: false, paid: choice });
  const paid = createQwenResponder({ fetchImpl: launcher, transport: 'paid', pollMs: 1, paid: { generate: (body, signal, onReceipt) => paidGenerate(body, signal, {} as PaidEngines, onReceipt), readiness: paidReadiness } });
  const free = createQwenResponder({ fetchImpl: launcher, transport: 'pcc', pollMs: 1 });
  const seat = createDeepSeat({ pcc: free, qwen: free, cloudPro: free, paid, paidState: (c: TaiResponderContext) => ({ chosen: !!paidChoiceFor({ turnId: c.currentTurnId }), name: 'Made-up', ready: true, withheld: null }),
    setting: () => 'pcc', preference: () => 'automatic', fallback: () => 'cloud-pro-ask', limit: async () => null, cloudAllowed: () => true, offer: () => {}, idleStopMs: 3_600_000 } as never) as TaiResponder;
  const own = new AbortController();   // as hybridBrain.ts speculateQwen makes one: bound to no turn
  const out = await seat.respond(Q[0]!, { turnIndex: 1, history: [], currentTurnId: 't-head', sessionId: 'made-up', signal: own.signal, onText: () => {}, onRoute: () => {}, onReceipt: () => {} } as unknown as TaiResponderContext);
  assert.match(out, /A paid made-up answer\./); assert.equal(launch.claude.length, 1); sentWas(launch.claude[0]!, PHONE, 1536); assert.equal(paidChoice(), null); assert.equal(launch.pcc.length, 0);
});

await proof('with_paid_brain_off_or_zero_egress_on_the_phones_turn_is_answered_free_and_nothing_paid_leaves', 'paidBrain.ts paidReadinessOf; host.ts paidState', async () => {
  const choice = { model: PHONE, level: levelOf(PHONE), maxOutput: 1536, tools: [] };
  fresh();
  await conversation(async r => {
    setPaidBrainAllowed(false);
    const a = await r.phone(Q[0]!, choice);
    assert.equal(a.route.deepBrain, 'pcc'); assert.equal(launch.claude.length, 0); assert.equal(launch.pcc.length, 1); assert.equal('spentUsd' in a.out, false);
  });
  fresh(); setQwenTools(true);
  await conversation(async r => {
    zeroEgress();
    await r.phone(Q[1]!, choice);
    assert.equal(launch.claude.length, 0); assert.equal(launch.pcc.length, 0);
    const ready = paidReadiness({ turnId: 'none' }); assert.ok(!ready.ready);
  });
  fresh(); bindTurnOrigin('t-phone', { kind: 'remote', deviceId: 'd', deviceName: 'p', lookSenses: false, paid: choice });
  for (const off of [() => setPaidBrainAllowed(false), () => { setPaidBrainAllowed(true); zeroEgress(); }]) {
    off(); const r = paidReadiness({ turnId: 't-phone' }); assert.ok(!r.ready && r.why === 'switch-off', JSON.stringify(r));
    const res = await paidGenerate({ requestId: 'r', messages: [{ role: 'user', content: 'x' }] });
    assert.equal(res.status, 503); assert.equal(launch.claude.length, 0);
    const mind = mindFor({ mode: 'qwen-apple' }), no = await pickOn(mind, PHONE); mind.stop();
    assert.deepEqual([no.ok, no.code], [false, 'mac-only-loosen']);
  }
});

await proof('an_item_whose_choice_the_records_no_longer_allow_is_answered_by_the_macs_brain', 'remoteRelay.ts phonesBrain (admitPaidChoice)', async () => {
  fresh();
  await conversation(async r => {
    for (const [i, bad] of [{ model: 'made-up-retired', level: 'low', maxOutput: 1024, tools: [] }, { model: PHONE, level: 'made-up', maxOutput: 1024, tools: [] }, { model: PHONE, level: levelOf(PHONE), maxOutput: 10_000_000, tools: [] }].entries()) {
      const a = await r.phone(Q[i]!, bad); assert.equal(a.route.deepBrain, 'pcc', JSON.stringify(bad));
    }
    assert.equal(launch.claude.length, 0); assert.equal(launch.pcc.length, 3);
    chooseAtMac(MAC);
    await r.phone(Q[3]!, { model: 'made-up-retired', level: 'low', maxOutput: 1024 }); assert.equal(launch.claude.at(-1)!.body.model, MAC);
  });
});

await proof('a_pick_is_refused_without_a_key_on_another_card_and_for_what_the_mac_has_not_turned_on', 'mindSide.ts pickBrain', async () => {
  fresh();
  const mind = mindFor({ mode: 'qwen-apple' });
  try {
    setPaidKeysForTests(() => '');
    const noKey = await pickOn(mind, PHONE); assert.equal(noKey.code, 'refused', JSON.stringify(noKey)); assert.match(noKey.reason!, /needs a Claude key in Accounts › Claude/); assert.equal(kept(noKey), null);
    setPaidKeysForTests(() => 'made-up-key');
    for (const [mode, name] of [['apple-intelligence', /Apple/], ['xai-realtime', /Grok/]] as const) {
      const other = mindFor({ mode }), no = await pickOn(other, PHONE); other.stop();
      assert.equal(no.code, 'refused', JSON.stringify(no)); assert.match(no.reason!, name, mode); assert.match(no.reason!, /no deep brain to change/); assert.equal(kept(no), null);
    }
    const tool = paidToolOffers(paidModelOf(PHONE)!)[0]!.id, macTool = paidToolOffers(paidModelOf(MAC)!)[0]!.id;
    for (const settings of [{ tools: [tool] }, { fast: true }]) for (const atMac of [false, true]) {
      resetPaidChoiceForTests(); if (atMac) chooseAtMac(MAC);
      const no = await pickOn(mind, PHONE, settings); assert.deepEqual([no.ok, no.code], [false, 'mac-only-loosen'], JSON.stringify([settings, atMac, no]));
    }
    resetPaidChoiceForTests(); chooseAtMac(MAC, { tools: [macTool] });
    if (tool === macTool) assert.deepEqual(kept(await pickOn(mind, PHONE, { tools: [tool] }))?.choice.tools, [tool], 'a tool already on at the Mac may go with it');
    const unknown = await pickOn(mind, PHONE, { level: 'made-up' });
    assert.equal(unknown.code, 'invalid', JSON.stringify(unknown));
    for (const settings of [{ maxOutput: 100 }, { maxOutput: 10_000_000 }]) assert.equal((await pickOn(mind, PHONE, settings)).code, 'invalid');
    assert.equal((await mind.handle('brain.pick', { brain: 'paid:made-up-model', remote: true })).code, 'not-found');
  } finally { mind.stop(); }
});

await proof('a_phones_paid_pick_changes_nothing_at_the_mac_and_tia_home_takes_it_too', 'mindSide.ts pickBrain', async () => {
  fresh();
  for (const atMac of [null, MAC, PHONE]) {
    resetPaidChoiceForTests(); if (atMac) chooseAtMac(atMac);
    for (const where of ['window', 'home'] as const) {
      const mind = mindFor({ where, mode: 'qwen-apple' }), revision = paidChoiceRevision(), deep = loadDeepBrainChoice(), was = JSON.stringify(paidChoice());
      const r = await pickOn(mind, PHONE); assert.equal(r.ok, true, `${where}, Mac on ${atMac}: ${JSON.stringify(r)}`); assert.equal(kept(r)?.id, paidBrainId(PHONE));
      assert.equal(paidChoiceRevision(), revision); assert.equal(loadDeepBrainChoice(), deep); assert.equal(JSON.stringify(paidChoice()), was);
      mind.stop();
    }
  }
  resetPaidChoiceForTests();
  const home = mindFor({ where: 'home', mode: 'qwen-apple' });
  const own = await home.handle('brain.pick', { brain: paidBrainId(PHONE), remote: false });
  assert.deepEqual([own.ok, own.code], [false, 'refused']); assert.match(own.reason!, /while LocAI is open on your Mac/); assert.equal(paidChoice(), null); home.stop();
});

await proof('a_free_pick_of_the_macs_own_brain_changes_nothing_there_and_another_free_one_still_does', 'mindSide.ts pickBrain', async () => {
  fresh(); chooseAtMac(MAC);
  const mind = mindFor({ mode: 'qwen-apple' });
  try {
    const revision = paidChoiceRevision();
    const same = await mind.handle('brain.pick', { brain: paidBrainId(MAC), settings: {}, remote: true });
    assert.equal(same.ok, true); assert.equal(paidChoiceRevision(), revision, 'a paid pick is the phone’s own');
    resetPaidChoiceForTests(); saveDeepBrain('pcc');
    const back = await mind.handle('brain.pick', { brain: PCC_ID, remote: true });
    assert.deepEqual(back, { ok: true, result: { brain: PCC_ID } }); assert.equal(paidChoiceRevision(), 0);
    assert.equal((await mind.handle('brain.pick', { brain: CLOUD_PRO_ID, remote: true })).ok, true); assert.equal(loadDeepBrainChoice(), 'cloud-pro');
  } finally { mind.stop(); }
});

/* ── the review's findings (v6.8.8.13 s5): each failed before its fix ── */
const choiceOf = (model: string, more: object = {}) => ({ model, level: levelOf(model), maxOutput: 1536, tools: [] as string[], ...more });
const phoneTurnBound = (model = PHONE) => bindTurnOrigin('t-phone', { kind: 'remote', deviceId: 'd', deviceName: 'Made-up phone', lookSenses: false, paid: choiceOf(model) });
const signalOf = (turnId: string) => { const c = new AbortController(); bindSignalToTurn(c.signal, turnId); return c.signal; };
/** A Claude sender that only notes what it was asked for. */
const claudeSender = (asked: string[]) => (async (_key: string, _msgs: unknown, opts: { model: string }, onChunk: (s: string) => void, _s: unknown, onDone: (u: unknown) => void) => {
  asked.push(opts.model); onChunk('A made-up answer.'); onDone({ inputTokens: 10, outputTokens: 5, cost: 0.01 });
}) as never;

await proof('a_web_errand_and_its_search_line_are_asked_of_the_brain_of_the_turn_that_asked', 'computerUse.ts runWebErrand; paidBrain.ts paidAsk; queryWriter.ts writeQuery', async () => {
  const SITE = 'https://made-up-harbor.test/';
  const ops = () => ({ open: async () => ({ url: SITE, title: 'Made-up' }), navigate: async () => ({}), back: async () => ({}), observe: async () => ({ url: SITE, title: 'Made-up', observationId: 'o', elements: [] }), extract: async () => ({ text: '' }), act: async () => ({}), show: async () => ({}), hide: async () => ({}), wait: async () => ({}), scroll: async () => ({}), screenshot: async () => ({}), takeOver: async () => ({}), end: async () => ({}) }) as never;
  for (const atMac of [null, MAC]) {
    fresh(); setBrowserUse(true); if (atMac) chooseAtMac(atMac); phoneTurnBound();
    const asked: string[] = [], errand = (turnId: string) => runWebErrand({ goal: 'made-up opening hours', url: SITE }, { signal: signalOf(turnId) }, { allowed: () => true, ops, activeTab: async () => null, claude: claudeSender(asked) });
    const mine = await errand('t-phone'); assert.deepEqual([mine.state, mine.model, asked], ['done', PHONE, [PHONE]], `Mac on ${atMac}: ${mine.said}`);
    const macs = await errand('t-mac');
    if (atMac) assert.deepEqual([macs.model, asked], [MAC, [PHONE, MAC]]); else { assert.equal(macs.state, 'refused'); assert.deepEqual(asked, [PHONE]); }

    const written: string[] = [], search = (turnId: string) => writeQuery('Which made-up flour?', {}, { chain: ['paid'], signal: signalOf(turnId),
      asks: { paid: async (prompt, signal) => ({ search: true, query: await paidAsk('made-up system', prompt, signal, { claude: claudeSender(written) }) }), apple: async () => { throw new Error('not on this machine'); } } });
    const q = await search('t-phone'); assert.deepEqual([q.by, written], ['paid', [PHONE]], `Mac on ${atMac}: ${JSON.stringify(q)}`);
    await search('t-mac'); assert.deepEqual(written, atMac ? [PHONE, MAC] : [PHONE]);
    assert.deepEqual(paidSpendRows().map(r => [r.what, r.turn]), atMac ? [['errand', 't-phone'], ['errand', 't-mac'], ['query', 't-phone'], ['query', 't-mac']] : [['errand', 't-phone'], ['query', 't-phone']], 'each row names the turn it was for');
  }
  setPaidQueryAsk(null); setBrowserUse(false);
});

/** A provider that does not answer is let go by hand; the runner looks every half second for a reply that outlived its phone: here, at once. */
const gate = () => { let open!: () => void; const p = new Promise<void>(r => { open = r; }); return { p, open }; };
async function quickLooks<T>(run: () => Promise<T>): Promise<T> {
  const real = globalThis.setTimeout;
  globalThis.setTimeout = ((fn: () => void, ms?: number, ...a: unknown[]) => real(fn, ms === 500 ? 1 : ms, ...a)) as typeof setTimeout;
  try { return await run(); } finally { globalThis.setTimeout = real; }
}
const until = async (f: () => unknown, what: string) => { for (let i = 0; i < 2000 && !f(); i++) await new Promise(r => setTimeout(r, 2)); assert.ok(f(), what); };
/** The runner over a real conversation, as the launcher's long poll hands it items. */
const runnerOn = (controller: ReturnType<typeof createTaiController>, replyTimeoutMs: number, after: () => Promise<unknown> | void = () => {}, /** as this message is being taken */ taking: () => void = () => {},
  /** as the runner reads the conversation */ reading: () => void = () => {}) => {
  const starting = { current: false }, done: Array<Promise<void> | undefined> = [];
  const runner = createRemoteRunner({ session: () => { reading(); return controller.getSnapshot(); }, fetchImpl: launcher, replyTimeoutMs, submit: async (text: string, origin: RemoteTurnContext) => {
    const taken = submitTypedTurn(controller, text, { preferredMode: 'qwen-apple' as TaiSessionMode, start: async m => { await controller.start(m, { capture: false }); }, starting, origin });
    taking();
    const out = await taken;
    done.push(out.done); await after(); return out;
  } });
  return { runner, done, send: (id: string, text: string, choice: object | null) => runner.handle({ kind: 'turn', id, text, deviceId: 'dev-made-up', deviceName: 'Made-up phone', lookSenses: false, via: 'link', ...(choice ? { paid: choice } : {}) } as never) };
};
const rowsNow = () => paidSpendRows().map(r => r.usd);
const sum = (l: Array<number | null>) => l.reduce<number>((n, u) => n + (u ?? 0), 0);

await proof('a_paid_answer_still_being_written_keeps_the_hold_and_its_real_cost_is_posted_once', 'remoteRelay.ts handle (open, cost), spentOn', () => quickLooks(async () => {
  /** No time to wait for a reply; `reached` says when the answer is as far as it gets. */
  const run = async (choice: object | null, setup: () => { reached: Promise<void> | ((c: ReturnType<typeof createTaiController>) => Promise<void>); release: () => void }) => {
    fresh(); const { reached, release } = setup();
    const controller = createTaiController({});
    const r = runnerOn(controller, -1, () => (typeof reached === 'function' ? reached(controller) : reached));
    try {
      await controller.start('qwen-apple', { capture: false });
      await r.send('rt-slow', Q[0]!, choice);
      assert.equal(launch.outbox.length, 1); const out = launch.outbox[0], rows = paidSpendRows().length;
      release(); await r.done[0];
      if (out.open) await until(() => launch.outbox.length > 1, 'what it cost is sent when the reply is over');
      await new Promise(res => setTimeout(res, 20));
      return { out, rows, later: launch.outbox.slice(1), usd: rowsNow() };
    } finally { r.runner.stop(); await controller.stop(); }
  };
  /** A provider that does not answer its nth request until it is let go. */
  const holding = (who: 'claude' | 'pcc', nth: number) => () => { const at = gate(), go = gate(); trouble.hold = (w, n) => (w === who && n === nth ? (at.open(), go.p) : undefined); return { reached: at.p, release: go.open }; };
  /** The one post after the first: the real cost of this message's own rows. */
  const costed = (x: Awaited<ReturnType<typeof run>>, rows: number) => {
    assert.equal(x.usd.length, rows, JSON.stringify(x.usd)); assert.ok(sum(x.usd) > 0, 'the stand-in settles a cost');
    assert.deepEqual(x.later, [{ id: 'rt-slow', cost: true, spentUsd: sum(x.usd), unpriced: x.usd.filter(u => u == null).length }]);
  };
  const toldOpen = (x: Awaited<ReturnType<typeof run>>, status: string) => assert.deepEqual([x.out.status, x.out.open, 'spentUsd' in x.out, 'unpriced' in x.out], [status, true, false, false], JSON.stringify(x.out));

  const nothing = await run(choiceOf(PHONE), holding('claude', 1));
  toldOpen(nothing, 'failed'); assert.equal(nothing.rows, 0); costed(nothing, 1);

  const part = await run(choiceOf(PHONE), () => {
    const end = gate(); trouble.partial = { said: 'A made-up start of an answer. And more of it, ', end: end.p };
    const said = (c: ReturnType<typeof createTaiController>) => c.getSnapshot().turns.some(t => t.role === 'assistant' && t.generatedText.includes('A made-up start'));
    return { reached: async c => { for (let i = 0; i < 20_000 && !said(c); i++) await new Promise(r => setImmediate(r)); assert.ok(said(c), 'she is part way through'); }, release: end.open };
  });
  toldOpen(part, 'answered'); assert.match(part.out.reply, /A made-up start/); costed(part, 1);

  const later = await run(choiceOf(PHONE), () => { launch.calls.push({ name: 'calculate', input: { expression: '12 * 7' } }); return holding('claude', 2)(); });
  toldOpen(later, 'answered'); assert.equal(later.rows, 1, 'the first request is booked already'); costed(later, 2);

  const free = await run(null, holding('pcc', 1));
  assert.equal(free.out.status, 'failed'); assert.deepEqual(['spentUsd' in free.out, 'open' in free.out, free.later.length], [false, false, 0], 'a free answer holds nothing back: ' + JSON.stringify(free.out));
}));

await proof('a_retry_after_a_slow_paid_reply_is_charged_only_for_its_own_rows', 'remoteRelay.ts spentOn; paidSpend.ts noteSpend (turn); paidBrain.ts paidGenerate', () => quickLooks(async () => {
  fresh();
  const controller = createTaiController({}), slow = gate(), first = gate();
  /* The old call ends only as the retry is being taken: its row is written after the retry began, in the same conversation. */
  trouble.hold = (w, n) => (w === 'claude' && n === 1 ? (first.open(), slow.p) : undefined);
  const a = runnerOn(controller, -1, () => first.p), b = runnerOn(controller, 120_000, () => {}, slow.open);
  try {
    await controller.start('qwen-apple', { capture: false });
    await a.send('rt-one', Q[0]!, choiceOf(PHONE));
    await b.send('rt-two', Q[1]!, choiceOf(PHONE));
    const costs = (id: string) => launch.outbox.filter(x => x.id === id && 'spentUsd' in x);
    await until(() => paidSpendRows().length === 2 && costs('rt-two').length > 0, 'the retry is costed');
    const rows = paidSpendRows();
    const own = (i: number) => ({ spentUsd: rows[i]!.usd ?? 0, unpriced: rows[i]!.usd == null ? 1 : 0 });
    const paid = (id: string) => { const o = costs(id); assert.equal(o.length, 1, `${id}: ${JSON.stringify(launch.outbox)}`); return { spentUsd: o[0].spentUsd, unpriced: o[0].unpriced }; };
    assert.deepEqual(paid('rt-two'), own(1), `the retry is charged for its own row only: ${JSON.stringify(rows)}`);
    await until(() => costs('rt-one').length > 0, 'the first message is costed');
    assert.deepEqual(paid('rt-one'), own(0));
    assert.ok(rows[0]!.turn && rows[1]!.turn && rows[0]!.turn !== rows[1]!.turn, 'each row names its turn');
  } finally { a.runner.stop(); b.runner.stop(); await controller.stop(); }
}));

await proof('a_read_of_the_spend_rows_while_a_retry_is_written_keeps_each_rows_turn', 'paidSpend.ts syncPaidSpend (turnOf); remoteRelay.ts spentOn', () => quickLooks(async () => {
  fresh(); await syncPaidSpend(launcher);   // the rows are the launcher's from here, and it keeps no turn
  const controller = createTaiController({}), slow = gate(), first = gate(), writing = gate(), go = gate();
  trouble.hold = (w, n) => (w !== 'claude' ? undefined : n === 1 ? (first.open(), slow.p) : n === 2 ? (writing.open(), go.p) : undefined);
  const a = runnerOn(controller, -1, () => first.p), b = runnerOn(controller, 120_000, () => {}, slow.open);
  try {
    await controller.start('qwen-apple', { capture: false });
    await a.send('rt-one', Q[0]!, choiceOf(PHONE));
    const retry = b.send('rt-two', Q[1]!, choiceOf(PHONE));
    await writing.p; await until(() => usage.length === 1, 'the launcher has the first call’s row');
    assert.equal(await syncPaidSpend(launcher), true);   // the top bar's chip reads them again while she writes
    go.open(); await retry;
    const costs = (id: string) => launch.outbox.filter(x => x.id === id && 'spentUsd' in x);
    await until(() => paidSpendRows().length === 2 && costs('rt-two').length > 0 && costs('rt-one').length > 0, 'both are costed');
    const rows = paidSpendRows();
    assert.ok(rows[0]!.turn && rows[1]!.turn && rows[0]!.turn !== rows[1]!.turn, `each row keeps its turn: ${JSON.stringify(rows)}`);
    assert.ok(rows[1]!.usd! > 0);
    assert.deepEqual(costs('rt-two').map(o => [o.spentUsd, o.unpriced]), [[rows[1]!.usd, 0]], 'the retry is charged for its own row only');
    assert.deepEqual(costs('rt-one').map(o => [o.spentUsd, o.unpriced]), [[rows[0]!.usd, 0]]);
  } finally { a.runner.stop(); b.runner.stop(); await controller.stop(); }
}));

await proof('a_message_dropped_while_it_waits_for_her_voice_gives_its_hold_back_and_costs_nothing', 'remoteRelay.ts handle (ended, over); sessionController.ts sendTyped', () => quickLooks(async () => {
  /* v6.8.8.14 s1 (rule 19): the answer she is still saying is to what he asked at the Mac. A phone's own answer is not said aloud there any more. */
  fresh(); voice.lasting = true; chooseAtMac(MAC);
  const controller = createTaiController({});
  const b = runnerOn(controller, -1);
  try {
    await controller.start('qwen-apple', { capture: false });
    const atMac = await controller.submitTyped(Q[0]!); assert.equal(atMac.outcome, 'accepted');
    await until(() => controller.getSnapshot().state === 'speaking', 'she is still speaking');
    await b.send('rt-two', Q[1]!, choiceOf(PHONE));
    const two = () => launch.outbox.filter(x => x.id === 'rt-two');
    assert.deepEqual(two().map(x => [x.status, x.open, 'spentUsd' in x]), [['failed', true, false]], 'held while it waits');
    await controller.interrupt('stop-control');   // Stop: the waiting message is dropped
    await until(() => two().length > 1, 'the hold is given back');
    assert.deepEqual(two().slice(1), [{ id: 'rt-two', cost: true }], 'nothing was billed');
    assert.equal(launch.claude.length, 1); assert.equal(paidSpendRows().length, 1);
    assert.equal(controller.getSnapshot().turns.filter(t => t.role === 'user').length, 1, 'it never began');
  } finally { b.runner.stop(); await controller.stop(); }
}));

await proof('the_macs_paid_brain_put_away_while_a_phones_slow_reply_is_written_is_still_counted_once', 'remoteRelay.ts handle (paid asked as it is taken)', () => quickLooks(async () => {
  fresh(); chooseAtMac(MAC);
  const controller = createTaiController({}), at = gate(), go = gate();
  trouble.hold = (w, n) => (w === 'claude' && n === 1 ? (at.open(), go.p) : undefined);
  let taken = false, putAway = false;
  /* put away as the runner first looks for the reply: the message is taken and its request is out */
  const r = runnerOn(controller, -1, async () => { await at.p; taken = true; }, () => {}, () => { if (taken && !putAway) { putAway = true; setPaidChoice(null); } });
  try {
    await controller.start('qwen-apple', { capture: false });
    await r.send('rt-slow', Q[0]!, null);   // the phone chose nothing: the Mac's paid brain answers it
    assert.ok(putAway); assert.equal(paidChoice(), null);
    assert.deepEqual(launch.outbox.map(x => [x.status, x.open, 'spentUsd' in x]), [['failed', true, false]], JSON.stringify(launch.outbox));
    go.open(); await r.done[0];
    await until(() => launch.outbox.length > 1, 'what it cost is sent when the reply is over');
    await new Promise(res => setTimeout(res, 20));
    const rows = paidSpendRows(); assert.equal(rows.length, 1); assert.ok(rows[0]!.usd! > 0); assert.equal(rows[0]!.model, MAC);
    assert.deepEqual(launch.outbox.slice(1), [{ id: 'rt-slow', cost: true, spentUsd: rows[0]!.usd, unpriced: 0 }]);
  } finally { r.runner.stop(); await controller.stop(); }
}));

await proof('the_offer_after_a_phones_paid_brain_fails_names_the_macs_own_paid_brain_or_none', 'deepSeat.ts whenPccCannot (offer)', async () => {
  for (const atMac of [null, MAC]) {
    fresh(); if (atMac) chooseAtMac(atMac);
    await conversation(async r => {
      trouble.claudeFails = true; trouble.pccFails = true;
      const { out } = await r.phone(Q[0]!, choiceOf(PHONE));
      assert.ok(launch.claude.some(c => c.body.model === PHONE) || !atMac, 'the phone’s brain was asked');
      const offer = currentDeepOffer(); assert.ok(offer, `she offers him the choice: ${out.reply}`);
      assert.equal(offer.paid ?? null, atMac ? paidModelOf(MAC)!.label : null, `Mac on ${atMac}`);
      assert.ok(!out.reply.includes(`ask ${paidModelOf(PHONE)!.label}`), out.reply);
    });
  }
});

await proof('a_web_search_or_fast_price_turned_off_at_the_mac_is_off_for_the_phones_next_message', 'remoteRelay.ts phonesBrain', async () => {
  const tool = paidToolOffers(paidModelOf(MAC)!).find(t => /web/i.test(t.id))!.id;
  const choice = choiceOf(MAC, { tools: [tool], fast: true });
  const searches = (c: Claude) => (c.body.tools ?? []).some((t: { type?: string }) => /^web_search/.test(t.type ?? ''));
  fresh(); chooseAtMac(MAC, { tools: [tool], fast: true }); assert.equal(paidChoice()?.fast, true, 'this model has a fast price');
  await conversation(async r => {
    await r.phone(Q[0]!, choice);
    assert.deepEqual([searches(launch.claude.at(-1)!), launch.claude.at(-1)!.body.speed], [true, 'fast'], 'on at the Mac: it goes with the phone’s message');
    chooseAtMac(MAC);
    await r.phone(Q[1]!, choice);
    assert.deepEqual([searches(launch.claude.at(-1)!), launch.claude.at(-1)!.body.speed], [false, undefined], 'turned off at the Mac');
    setPaidChoice(null);
    const { route } = await r.phone(Q[2]!, choice);
    assert.equal(route.deepBrain, 'paid', 'the model is still the phone’s'); assert.equal(launch.claude.length, 3);
    assert.deepEqual([searches(launch.claude.at(-1)!), launch.claude.at(-1)!.body.speed], [false, undefined], 'the Mac back on a free brain');
  });
});

await proof('the_line_says_a_phones_messages_go_to_the_paid_brain_when_only_a_phones_did', 'sessionPresentation.ts paidOnlyFromPhone, taiSessionPresentation', async () => {
  const turns = (...list: Array<[from: string | null, paid: boolean]>) => ({ turns: list.flatMap(([from, paid]) => [{ role: 'user', ...(from ? { from } : {}) }, { role: 'assistant', route: paid ? { paidSpend: {} } : {} }]) }) as never;
  assert.equal(paidOnlyFromPhone(turns()), false); assert.equal(paidOnlyFromPhone(turns([null, false], ['Made-up phone', false])), false);
  assert.equal(paidOnlyFromPhone(turns([null, false], ['Made-up phone', true], [null, false])), true);
  assert.equal(paidOnlyFromPhone(turns(['Made-up phone', true], [null, true])), false, 'the Mac’s own went too');
  assert.equal(paidOnlyFromPhone(turns(['from trigger Made-up', true])), false, 'a trigger is not a phone');
  fresh();
  const controller = createTaiController({}), starting = { current: false };
  const line = () => taiSessionPresentation({ ...controller.getSnapshot(), state: 'listening', captureActive: true }).privacy;
  try {
    await controller.start('qwen-apple', { capture: false });
    const mac = async (text: string) => { const out = await controller.submitTyped(text); assert.equal(out.outcome, 'accepted'); if (out.outcome === 'accepted') await out.done; };
    await mac(Q[0]!);
    const out = await submitTypedTurn(controller, Q[1]!, { preferredMode: 'qwen-apple' as TaiSessionMode, start: async () => {}, starting, origin: { kind: 'remote', deviceId: 'd', deviceName: 'Made-up phone', lookSenses: false, paid: choiceOf(PHONE), approve: async () => ({ approved: false }), validate: async () => {} } as never });
    await out.done; await mac(Q[2]!);
    assert.equal(launch.claude.length, 1); assert.match(line(), /audio stays on this Mac · a phone’s messages go to Anthropic \(Claude\)/); assert.doesNotMatch(line(), /deep turns go/);
    chooseAtMac('gemini-4-hydrogen');
    assert.match(line(), /deep turns go to Google \(Gemini\)/, 'the Mac’s paid brain is another provider’s than the one that answered the phone');
    assert.doesNotMatch(line(), /Anthropic|a phone’s messages/);
    chooseAtMac(MAC);
    assert.match(line(), /deep turns go to Anthropic \(Claude\)/, 'a paid brain chosen here: his next words go to it, before any reply of its own');
    assert.doesNotMatch(line(), /a phone’s messages/);
    await mac(Q[3]!);
    assert.equal(launch.claude.length, 2); assert.match(line(), /deep turns go to Anthropic \(Claude\)/); assert.doesNotMatch(line(), /a phone’s messages/);
  } finally { await controller.stop(); }
});

fresh();
finishEvidenceSuite('v68813-s5-phone-brain');
