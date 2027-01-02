// v6.8.8.7 session 5, Gate U2: a paid turn names its model and says where its text goes. The real brains/deepBrainNames.ts,
// sessionProtocol.ts (names, egress words, the reducer), sessionController.ts (its session.requested), sessionEvidence.ts
// (its timeline line), components/tai/sessionPresentation.ts, qwenResponder.ts (a paid and a private-cloud turn's receipt through
// stand-in fetches and engines), brains/paidBrain.ts paidGenerate (a tool-call turn's receipt from the request trace's rows) and
// host.ts (what it registers). Made-up trace rows, keys, model names and sentences; no model, no provider call, no network,
// nothing reads today's date. $0.
// Proves: hybridLabel names the paid model (never the private cloud or Qwen) and is unchanged without one; deepReceiptRuntime
// gives a paid turn the `paid` prefix, runtime `provider` and its provider as the version, and a pcc turn still `pcc`/fm-serve;
// the hybrid's mode name and a session's own name follow the paid model (the latest deep reply's route.paidModel; a later
// private-cloud reply names the cloud; a Qwen seat never names it); PAID_EGRESS and egressWords; the reducer sets
// privacy.egress to the paid value from a reply's paidSpend provider, only from none or another paid value (never over google-live
// or xai-realtime), and a reply with no paid spend changes nothing; the controller's session.requested for qwen-apple with a
// paid model carries the paid egress while the adapter's disclosure stays none (Zero-egress checks do not run for it) and no
// other mode does; the evidence timeline names the provider; the presentation says audio stays on this Mac and never xAI;
// the dock's mic line names no destination for a paid hybrid; host.ts registers the paid model from the choice; a paid turn's
// receipt is a paid- id on the provider's API (gemini, anthropic) and a pcc turn's still pcc- and fm-serve; a paid turn that
// ended at her tool call carries input and output tokens, and its cost, summed from this turn's traced rows only.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { hybridLabel, deepReceiptRuntime } from '../../src/utils/tai/brains/deepBrainNames';
import {
  newTaiSession, reduceTaiSession, hybridModeName, sessionModeName, setHybridPaid, hybridPaid, setHybridSeat, PAID_EGRESS, egressWords,
  type TaiSessionEvent, type TaiSessionV1, type TaiLocalGenerationReceipt,
} from '../../src/utils/tai/sessionProtocol';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { createFixtureAdapter } from '../../src/utils/tai/fixtureAdapter';
import { createSessionEvidence } from '../../src/utils/tai/sessionEvidence';
import { taiSessionPresentation } from '../../src/components/tai/sessionPresentation';
import { createQwenResponder, PCC_IDENTITY } from '../../src/utils/tai/qwenResponder';
import { paidGenerate, paidModelOf, setPaidChoice as choosePaidModel, setPaidKeysForTests, resetPaidBrainForTests, paidChoice, paidName, type PaidReceipt } from '../../src/utils/tai/brains/paidBrain';
import { beginRequestTrace, finishRequestTrace } from '../../src/utils/requestTrace';
// v6.9.1 s1 (rule 19): her tools are the one list (turn/tools.ts spineTools); a web search is `web` with action `search`.
import { spineTools } from '../../src/utils/tai/turn/tools';
import { TRANSPORT_LABEL } from '../../src/utils/tai/host';
import type { TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
// v6.8.8.10 s5 (Z0.2, rule 19): the paid brain answers only while his Paid brain permission is on, so every choice here is made with it on.
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
const setPaidChoice: typeof choosePaidModel = c => { setPaidBrainAllowed(true); choosePaidModel(c); };

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const ID = (s: string) => `v6887.s5.u2.${s}`;
const KEYS = { gemini: 'made-up-gemini-key', anthropic: 'made-up-claude-key' };
const keys = () => setPaidKeysForTests(p => KEYS[p]);
const clean = () => { resetPaidBrainForTests(); localStorage.clear(); setHybridPaid(() => null); setHybridSeat(() => 'qwen'); };
const GEM = { name: 'Gemini 4 Hydrogen', provider: 'gemini' as const }, CLA = { name: 'Claude Sonnet 5.5', provider: 'anthropic' as const };
const readStream = async (res: Response) => { assert.equal(res.status, 200); return (await res.text()).split('\n').filter(Boolean).map(l => JSON.parse(l) as Record<string, unknown> & { type: string }); };
const spent = (provider: 'gemini' | 'anthropic', extra: Record<string, unknown> = {}) => ({ provider, model: provider === 'gemini' ? 'gemini-4-hydrogen' : 'claude-sonnet-5-5', inputTokens: 100, outputTokens: 20, costUsd: 0.01, ...extra });

/* ── the host ── */
proves({ ...C, id: ID('the_host_registers_the_paid_model_from_the_choice_and_the_transport_label_names_it'), sourceRef: 'host.ts setHybridPaid(…), TRANSPORT_LABEL qwen-apple' }, () => {
  resetPaidBrainForTests(); localStorage.clear(); keys();   // first of the file: before any proof replaces what host.ts registered
  try {
    // importing host.ts registered it: read it back through the choice
    assert.equal(hybridPaid(), null, 'no paid choice: none'); assert.doesNotMatch(TRANSPORT_LABEL['qwen-apple'], /Claude|Gemini/, 'the deep seat\'s name as before');
    setPaidChoice({ model: 'claude-sonnet-5-5', level: 'low', maxOutput: 2048 });
    assert.deepEqual(hybridPaid(), { name: 'Claude Sonnet 5.5', provider: 'anthropic' }); assert.equal(TRANSPORT_LABEL['qwen-apple'], 'Apple Intelligence + Claude Sonnet 5.5', 'the transport\'s label names it too');
    setPaidChoice({ model: 'gemini-4-hydrogen', level: 'low', maxOutput: 2048 });
    assert.deepEqual(hybridPaid(), { name: 'Gemini 4 Hydrogen', provider: 'gemini' }); assert.equal(hybridModeName(), 'Apple Intelligence + Gemini 4 Hydrogen');
    assert.equal(paidChoice()!.model, 'gemini-4-hydrogen'); assert.equal(paidName(), 'Gemini 4 Hydrogen');
  } finally { resetPaidBrainForTests(); localStorage.clear(); assert.equal(hybridPaid(), null, 'a choice cleared: none again'); }
});

/* ── the names ── */
proves({ ...C, id: ID('hybridLabel_names_the_paid_model_and_deepReceiptRuntime_names_the_providers_api'), sourceRef: 'brains/deepBrainNames.ts hybridLabel, deepReceiptRuntime' }, () => {
  assert.equal(hybridLabel('pcc', 'Claude Sonnet 5.5'), 'Apple Intelligence + Claude Sonnet 5.5'); assert.equal(hybridLabel('qwen', 'Gemini 4 Hydrogen'), 'Apple Intelligence + Gemini 4 Hydrogen', 'the paid model, whatever the setting says');
  for (const p of [undefined, null, '']) { assert.equal(hybridLabel('pcc', p), 'Apple Intelligence + private cloud'); assert.equal(hybridLabel('qwen', p), 'Qwen + Apple Intelligence'); }
  assert.doesNotMatch(hybridLabel('pcc', 'Claude Sonnet 5.5'), /private cloud|Qwen/);
  assert.deepEqual(deepReceiptRuntime(true, 'gemini'), { prefix: 'paid', runtime: 'provider', runtimeVersion: 'gemini' }, 'a paid turn rides the private cloud\'s transport but names its provider');
  assert.deepEqual(deepReceiptRuntime(true, 'anthropic'), { prefix: 'paid', runtime: 'provider', runtimeVersion: 'anthropic' }); assert.deepEqual(deepReceiptRuntime(false, 'anthropic'), { prefix: 'paid', runtime: 'provider', runtimeVersion: 'anthropic' });
  assert.deepEqual(deepReceiptRuntime(true), { prefix: 'pcc', runtime: 'fm-serve', runtimeVersion: 'macos-27' }, 'a private-cloud turn is unchanged'); assert.deepEqual(deepReceiptRuntime(true, null), { prefix: 'pcc', runtime: 'fm-serve', runtimeVersion: 'macos-27' });
  assert.deepEqual(deepReceiptRuntime(false), { prefix: 'qwen', runtime: 'mlx-vlm', runtimeVersion: '0.7.8' });
});

proves({ ...C, id: ID('the_hybrids_name_and_a_sessions_own_name_follow_the_paid_model'), sourceRef: 'sessionProtocol.ts setHybridPaid, hybridPaid, hybridModeName, sessionModeName' }, () => {
  clean();
  try {
    assert.equal(hybridPaid(), null); assert.equal(hybridModeName(), 'Qwen + Apple Intelligence', 'no paid model: as before');
    setHybridSeat(() => 'pcc'); assert.equal(hybridModeName(), 'Apple Intelligence + private cloud');
    setHybridPaid(() => CLA); assert.deepEqual(hybridPaid(), CLA); assert.equal(hybridModeName(), 'Apple Intelligence + Claude Sonnet 5.5', 'names the paid model, not the private cloud it would otherwise hold the seat');
    setHybridPaid(() => { throw new Error('the choice is unreadable'); }); assert.equal(hybridPaid(), null, 'a throwing registration is no paid model'); assert.equal(hybridModeName(), 'Apple Intelligence + private cloud');
    setHybridPaid(() => GEM);
    const turn = (route?: Record<string, unknown>) => ({ role: 'assistant', route }) as never, user = { role: 'user' } as never;
    const named = (turns: unknown[], mode = 'qwen-apple') => sessionModeName({ mode, turns } as never);
    assert.equal(named([], 'text'), null, 'only the hybrid has this name'); assert.equal(named([], 'fixture'), null);
    assert.equal(named([]), 'Apple Intelligence + Gemini 4 Hydrogen', 'no deep reply yet: the paid model selected now');
    assert.equal(named([user, turn({ deepBrain: 'paid', paidModel: 'Claude Sonnet 5.5' })]), 'Apple Intelligence + Claude Sonnet 5.5', 'a paid reply names the model that wrote it (route.paidModel), not the one selected now');
    assert.equal(named([turn({ deepBrain: 'paid' })]), 'Apple Intelligence + Gemini 4 Hydrogen', 'a paid reply that did not say its model: the one selected');
    setHybridPaid(() => null); assert.equal(named([turn({ deepBrain: 'paid' })]), 'Apple Intelligence + paid model', 'and with none selected: a plain "paid model", never the cloud');
    setHybridPaid(() => GEM);
    assert.equal(named([turn({ deepBrain: 'paid', paidModel: 'Claude Sonnet 5.5' }), turn({ deepBrain: 'pcc' })]), 'Apple Intelligence + private cloud', 'the latest deep reply decides: a private-cloud reply after it names the cloud');
    assert.equal(named([turn({ deepBrain: 'pcc' }), turn({ deepBrain: 'paid', paidModel: 'Claude Sonnet 5.5' })]), 'Apple Intelligence + Claude Sonnet 5.5');
    assert.equal(named([turn({ deepBrain: 'qwen' })]), 'Qwen + Apple Intelligence', 'a session whose deep seat was Qwen says so, even with a paid model selected now');
    assert.equal(named([turn({ deepBrain: 'cloud-pro' })]), 'Apple Intelligence + private cloud'); assert.equal(named([turn({ deepBrain: 'apple' })]), 'Apple Intelligence + private cloud');
  } finally { clean(); }
});

proves({ ...C, id: ID('PAID_EGRESS_and_egressWords_say_where_deep_turns_go'), sourceRef: 'sessionProtocol.ts PAID_EGRESS, egressWords' }, () => {
  assert.deepEqual({ ...PAID_EGRESS }, { gemini: 'paid-gemini', anthropic: 'paid-anthropic' }); assert.equal(Object.isFrozen(PAID_EGRESS), true);
  assert.equal(egressWords('paid-gemini'), 'deep turns go to Google (Gemini)'); assert.equal(egressWords('paid-anthropic'), 'deep turns go to Anthropic (Claude)');
  assert.equal(egressWords('google-live'), 'audio goes to Google'); assert.equal(egressWords('xai-realtime'), 'audio goes to xAI'); assert.equal(egressWords('openai-live'), 'audio goes to OpenAI'); assert.equal(egressWords('none'), 'nothing leaves this Mac');
  for (const e of ['paid-gemini', 'paid-anthropic'] as const) assert.doesNotMatch(egressWords(e), /xAI|audio/, 'a paid turn is never said to send audio or to xAI');
});

/* ── the reducer ── */
const session = (egress: TaiSessionV1['privacy']['egress']) => { let s = newTaiSession({ sessionId: 'u2-s', mode: 'qwen-apple', at: 0 }); s = reduceTaiSession(s, { type: 'session.requested', mode: 'qwen-apple', egress, epoch: s.epoch, at: 1 } as TaiSessionEvent); return s; };
const routeOf = (s0: TaiSessionV1, route: Record<string, unknown>, responseId = 'r1') => {
  let s = s0; const step = (e: Record<string, unknown>) => { s = reduceTaiSession(s, { epoch: s.epoch, at: 2, ...e } as TaiSessionEvent); };
  if (!s.turns.some(t => t.role === 'assistant' && t.responseId === responseId)) { step({ type: 'user.typed', turnId: `u-${responseId}`, text: 'Is it raining in Lisbon?' }); step({ type: 'response.started', responseId, source: 'qwen-apple' }); step({ type: 'response.generated', responseId, text: 'Light rain.', cumulative: true }); }
  step({ type: 'response.route', responseId, route }); return s;
};
proves({ ...C, id: ID('the_reducer_says_deep_turns_went_to_the_provider_only_from_none_or_another_paid_value'), sourceRef: 'sessionProtocol.ts reduceTaiSession response.route (paidEgress)' }, () => {
  const none = session('none'); assert.equal(none.privacy.egress, 'none');
  assert.equal(routeOf(none, { answeredBy: 'qwen', deepBrain: 'pcc' }).privacy.egress, 'none', 'a reply that is not paid changes nothing');
  assert.equal(routeOf(none, { answeredBy: 'qwen', deepBrain: 'paid', paidSpend: spent('gemini') }).privacy.egress, 'paid-gemini', 'from none: the provider\'s');
  assert.equal(routeOf(none, { answeredBy: 'qwen', deepBrain: 'paid', paidSpend: spent('anthropic') }).privacy.egress, 'paid-anthropic');
  const after = routeOf(routeOf(none, { answeredBy: 'qwen', deepBrain: 'paid', paidSpend: spent('gemini') }), { answeredBy: 'qwen', deepBrain: 'paid', paidSpend: spent('anthropic') }, 'r2');
  assert.equal(after.privacy.egress, 'paid-anthropic', 'from one paid value to the other: it follows the latest provider');
  assert.equal(routeOf(session('paid-gemini'), { answeredBy: 'qwen', deepBrain: 'pcc' }).privacy.egress, 'paid-gemini', 'a private-cloud reply afterwards does not take it back: the text did go');
  for (const audio of ['google-live', 'xai-realtime'] as const) assert.equal(routeOf(session(audio), { answeredBy: 'qwen', deepBrain: 'paid', paidSpend: spent('gemini') }).privacy.egress, audio, `${audio} is never overwritten`);
  assert.equal(routeOf(none, { answeredBy: 'qwen', deepBrain: 'paid' }).privacy.egress, 'none', 'a paid route with no spend yet (no provider) changes nothing');
  assert.equal(routeOf(none, { answeredBy: 'qwen', deepBrain: 'paid', paidSpend: spent('gemini') }).privacy.rawAudioPersisted, false, 'the rest of the privacy is untouched');
});

/* ── the controller ── */
await provesAsync({ ...C, id: ID('the_controllers_session_requested_carries_the_paid_egress_for_the_hybrid_only_and_the_adapters_disclosure_stays_none'), sourceRef: 'sessionController.ts start → session.requested (hybridPaid, PAID_EGRESS)' }, async () => {
  clean();
  try {
    const run = async (mode: 'qwen-apple' | 'fixture', paid: typeof GEM | null, egressBlocked?: () => string | null) => {
      setHybridPaid(() => paid); const seen: Array<{ mode: string; egress: string }> = []; let adapter!: ReturnType<typeof createFixtureAdapter>;
      const c = new TaiSessionController({ adapters: { [mode]: () => (adapter = createFixtureAdapter()) } as never, observe: e => { if (e.type === 'session.requested') seen.push({ mode: e.mode, egress: e.egress }); }, ...(egressBlocked ? { egressBlocked } : {}) } as never);
      await c.start(mode); const egress = c.getSnapshot().privacy.egress, disclosed = adapter.disclosure.egress; await c.stop(); return { seen, egress, disclosed, error: c.getSnapshot().error };
    };
    const g = await run('qwen-apple', GEM); assert.deepEqual(g.seen, [{ mode: 'qwen-apple', egress: 'paid-gemini' }]); assert.equal(g.egress, 'paid-gemini', 'the session\'s privacy says deep turns go to Google'); assert.equal(g.disclosed, 'none', 'the adapter\'s disclosure is unchanged: audio stays here');
    const a = await run('qwen-apple', CLA); assert.equal(a.egress, 'paid-anthropic');
    const n = await run('qwen-apple', null); assert.equal(n.egress, 'none', 'no paid model: as before'); assert.deepEqual(n.seen, [{ mode: 'qwen-apple', egress: 'none' }]);
    const f = await run('fixture', GEM); assert.equal(f.egress, 'none', 'only the hybrid takes it');
    // Zero-egress checks key on the adapter's disclosure, which is still none: the hybrid starts even when egress is blocked
    const z = await run('qwen-apple', GEM, () => 'Zero-egress is on.'); assert.equal(z.egress, 'paid-gemini'); assert.ok(!z.error, 'a start that sends no audio is not blocked by the egress check');
  } finally { clean(); }
});

/* ── the evidence timeline ── */
proves({ ...C, id: ID('the_evidence_timeline_names_the_provider_on_the_session_requested_line'), sourceRef: 'sessionEvidence.ts describe (session.requested)' }, () => {
  clean(); setHybridPaid(() => GEM);
  try {
    const line = (egress: string) => { const s = session(egress as never), ev = createSessionEvidence({ now: () => 5 }); ev.observe({ type: 'session.requested', mode: 'qwen-apple', egress, epoch: s.epoch, at: 1 } as never, s); return ev.snapshot(s).timeline.events[0]!.detail; };
    assert.equal(line('paid-gemini'), 'Apple Intelligence + Gemini 4 Hydrogen · egress paid-gemini (deep turns go to Google (Gemini))');
    assert.equal(line('paid-anthropic'), 'Apple Intelligence + Gemini 4 Hydrogen · egress paid-anthropic (deep turns go to Anthropic (Claude))');
    assert.equal(line('none'), 'Apple Intelligence + Gemini 4 Hydrogen · egress none', 'nothing added for none'); assert.equal(line('google-live'), 'Apple Intelligence + Gemini 4 Hydrogen · egress google-live');
  } finally { clean(); }
});

/* ── the presentation and the dock's mic line ── */
proves({ ...C, id: ID('the_presentation_says_audio_stays_on_this_mac_for_paid_egress_and_never_names_xai'), sourceRef: 'components/tai/sessionPresentation.ts taiSessionPresentation' }, () => {
  const live = (egress: string) => ({ ...session(egress as never), state: 'listening', captureActive: true }) as TaiSessionV1;
  const none = taiSessionPresentation(live('none')); assert.equal(none.micOn, true); assert.equal(none.destination, 'Local'); assert.match(none.privacy, /^Microphone on · audio stays on this Mac$/);
  for (const [egress, words] of [['paid-gemini', 'deep turns go to Google (Gemini)'], ['paid-anthropic', 'deep turns go to Anthropic (Claude)']] as const) {
    const p = taiSessionPresentation(live(egress));
    assert.equal(p.destination, 'Local', 'the microphone\'s destination is this Mac'); assert.equal(p.privacy, `Microphone on · audio stays on this Mac · ${words}`);
    assert.doesNotMatch(`${p.privacy} ${p.description} ${p.destination}`, /xAI/, 'never "xAI" for a paid hybrid'); assert.match(p.description, /Mic on · Local\. Microphone on · audio stays on this Mac/);
  }
  assert.equal(taiSessionPresentation(live('google-live')).destination, 'Google'); assert.match(taiSessionPresentation(live('google-live')).privacy, /audio is sent to Google/);
  assert.equal(taiSessionPresentation(live('xai-realtime')).destination, 'xAI'); assert.match(taiSessionPresentation(live('xai-realtime')).privacy, /audio is sent to xAI/, 'real xAI audio still says so');
  assert.equal(taiSessionPresentation(live('openai-live')).destination, 'OpenAI'); assert.match(taiSessionPresentation(live('openai-live')).privacy, /audio is sent to OpenAI/, 'v6.8.8.13 s5 (B2): GPT Live audio says so');
  assert.equal(taiSessionPresentation({ ...live('paid-gemini'), captureActive: false }).privacy.startsWith('Microphone on'), false, 'mic off: no microphone line');
  // the dock's own line (TaiCompanion): a destination is named only for the three audio routes (v6.8.8.13 s5, rule 19: GPT Live)
  const src = readFileSync('src/components/tai/TaiCompanion.tsx', 'utf8'), at = src.indexOf('● Mic on${'), expr = src.slice(at, src.indexOf(": runtime.fixture", at));
  assert.ok(at > 0, 'the dock\'s mic line is there'); assert.match(expr, /egress === 'google-live' \? ' · Google' : conversation\.session\.privacy\.egress === 'xai-realtime' \? ' · xAI' : conversation\.session\.privacy\.egress === 'openai-live' \? ' · OpenAI' : ''/, 'Google for google-live, xAI for xai-realtime, OpenAI for openai-live, nothing else');
  assert.doesNotMatch(expr, /paid-/, 'a paid hybrid\'s mic line names no destination');
});

/* ── a paid turn's receipt through the real responder ── */
const ctx = (receipts: TaiLocalGenerationReceipt[], routes: Array<Record<string, any>> = []) => ({ turnIndex: 1, sessionId: 'u2-conv', onRoute: (r: Record<string, any>) => routes.push(r), onText: () => undefined, onReceipt: (r: TaiLocalGenerationReceipt) => receipts.push(r) }) as unknown as TaiResponderContext;
const paidResponder = async (id: string, engines: Parameters<typeof paidGenerate>[2]) => {
  const m = paidModelOf(id)!; setPaidChoice({ model: m.id, level: 'low', maxOutput: 2048 });
  const r = createQwenResponder({ fetchImpl: (async () => new Response('{}', { status: 404 })) as typeof fetch, transport: 'paid', pollMs: 1,
    paid: { generate: ((b: never, s?: AbortSignal, rc?: (x: PaidReceipt) => void) => paidGenerate(b, s, engines, rc)) as never, readiness: () => ({ ready: true, model: m }) } });
  await r.prepare!(new AbortController().signal); return r;
};
await provesAsync({ ...C, id: ID('a_paid_turns_receipt_is_a_paid_id_on_the_providers_api_and_a_pcc_turns_still_pcc_and_fm_serve'), sourceRef: 'qwenResponder.ts receipt (deepReceiptRuntime with the provider)' }, async () => {
  clean(); keys();
  try {
    const gemini = (async (a: Record<string, any>) => { a.onChunk('Light rain.'); return { text: 'Light rain.', streamed: true, usage: { inputTokens: 8, outputTokens: 3 }, costUsd: 0.002 }; }) as never;
    const claude = (async (_k: string, _m: unknown, _o: unknown, onChunk: (t: string) => void, _t: unknown, onUsage: (u: unknown) => void) => { onChunk('Light rain.'); onUsage({ inputTokens: 9, outputTokens: 4, cost: 0.003 }); }) as never;
    for (const [id, provider] of [['gemini-4-hydrogen', 'gemini'], ['claude-sonnet-5-5', 'anthropic']] as const) {
      const receipts: TaiLocalGenerationReceipt[] = [], routes: Array<Record<string, any>> = [];
      const r = await paidResponder(id, { gemini, claude }); const out = await r.respond('Is it raining in Lisbon?', ctx(receipts, routes));
      assert.match(out, /Light rain\.$/); assert.ok(receipts.length >= 1, 'a receipt was given');
      for (const rc of receipts) { assert.match(rc.requestId, /^paid-/, `${provider}: a paid- id`); assert.doesNotMatch(rc.requestId, /^(pcc|qwen)-/); assert.equal(rc.runtime, 'provider'); assert.equal(rc.runtimeVersion, provider, 'its provider as the version'); assert.notEqual(rc.runtime as string, 'fm-serve'); assert.equal(rc.modelId, `paid-${id}`); }
      assert.ok(routes.some(x => x.deepBrain === 'paid' || x.paidSpend?.provider === provider), 'the route says it was the paid brain');
    }
    // a private-cloud turn is untouched
    const receipts: TaiLocalGenerationReceipt[] = [];
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      if (String(url).endsWith('/status')) return new Response(JSON.stringify({ state: 'ready', pccCheck: { available: true } }));
      const id = (JSON.parse(String(init?.body)) as { requestId: string }).requestId;
      return new Response([{ type: 'started', identity: PCC_IDENTITY }, { type: 'text', text: 'Cut around 300 Hz.' }, { type: 'metrics' }, { type: 'completed' }].map(p => JSON.stringify({ requestId: id, ...p })).join('\n') + '\n', { status: 200 });
    }) as typeof fetch;
    const pcc = createQwenResponder({ fetchImpl, transport: 'pcc', pollMs: 1 }); await pcc.prepare!(new AbortController().signal);
    assert.equal(await pcc.respond('Where do I cut?', ctx(receipts)), 'Cut around 300 Hz.');
    assert.ok(receipts.length >= 1); for (const rc of receipts) { assert.match(rc.requestId, /^pcc-/, 'a pcc turn is still pcc-'); assert.equal(rc.runtime, 'fm-serve'); assert.equal(rc.runtimeVersion, 'macos-27'); }
  } finally { clean(); }
});

/* ── a tool-call turn's tokens from the trace's rows ── */
const traced = (actionId: string, usage: Record<string, unknown>, model = 'gemini-4-hydrogen') => { const row = beginRequestTrace({ actionId, surface: 'tia-deep', provider: model.startsWith('claude') ? 'anthropic' : 'gemini', model, kind: 'initial', attempt: 1 }); finishRequestTrace(row.id, 'ok', usage as never); };
await provesAsync({ ...C, id: ID('a_paid_tool_call_turns_receipt_carries_tokens_summed_from_its_trace_rows_as_its_cost_is'), sourceRef: 'brains/paidBrain.ts tracedTokens, tracedUsd (the catch for a turn that ended at a tool call)' }, async () => {
  clean(); keys();
  const TOOLS = spineTools(), names = TOOLS.map(t => t.function.name); assert.ok(names.includes('web'));
  const body = { requestId: 'u2-t1', messages: [{ role: 'system', content: 'You are TIA.' }, { role: 'user', content: 'Is it raining in Lisbon?' }], tools: TOOLS };
  try {
    const h = paidModelOf('gemini-4-hydrogen')!; setPaidChoice({ model: h.id, level: 'low', maxOutput: 2048 });
    // two settled rows for this turn, one for another turn that must not count
    const gem = (rows: Array<Record<string, unknown>>) => (async (a: Record<string, any>) => { for (const u of rows) traced(a.trace.actionId, u); traced('another-turn', { inputTokens: 5000, outputTokens: 900, usd: 1, confidence: 'actual' }); a.onChunk('Let me check. '); await a.onFunctionCall('web', { action: 'search', query: 'lisbon weather' }); return { text: 'never reached', streamed: true }; }) as never;
    let receipts: PaidReceipt[] = [];
    let lines = await readStream(await paidGenerate(body, undefined, { gemini: gem([{ inputTokens: 120, outputTokens: 18, usd: 0.003, confidence: 'actual' }, { inputTokens: 30, outputTokens: 7, usd: 0.001, confidence: 'derived' }]) }, r => receipts.push(r)));
    assert.deepEqual(lines.map(l => l.type), ['started', 'text', 'tool', 'metrics', 'completed']);
    let rec = lines.find(l => l.type === 'metrics')!.paid as PaidReceipt;
    assert.equal(rec.inputTokens, 150, 'input tokens summed over this turn\'s rows'); assert.equal(rec.outputTokens, 25); assert.ok(Math.abs(rec.costUsd! - 0.004) < 1e-9, 'and its cost, as before'); assert.deepEqual(receipts, [rec], 'the turn\'s record gets the same receipt');
    assert.equal(rec.provider, 'gemini'); assert.equal(rec.streamed, true);
    // a row that has dollars but no counts leaves the counts null, not zero
    receipts = []; lines = await readStream(await paidGenerate(body, undefined, { gemini: gem([{ usd: 0.002, confidence: 'actual' }]) }, r => receipts.push(r)));
    rec = lines.find(l => l.type === 'metrics')!.paid as PaidReceipt; assert.equal(rec.inputTokens, null); assert.equal(rec.outputTokens, null, 'no count settled: null'); assert.ok(Math.abs(rec.costUsd! - 0.002) < 1e-9);
    // one row with only input counted
    lines = await readStream(await paidGenerate(body, undefined, { gemini: gem([{ inputTokens: 40, usd: 0.001, confidence: 'actual' }, { outputTokens: 6, usd: 0.001, confidence: 'actual' }]) }));
    rec = lines.find(l => l.type === 'metrics')!.paid as PaidReceipt; assert.equal(rec.inputTokens, 40); assert.equal(rec.outputTokens, 6, 'each count is summed over the rows that have it');
    // no rows at all: nothing known
    const bare = (async (a: Record<string, any>) => { await a.onFunctionCall('web', { action: 'search', query: 'x' }); return { text: '', streamed: true }; }) as never;
    lines = await readStream(await paidGenerate(body, undefined, { gemini: bare })); rec = lines.find(l => l.type === 'metrics')!.paid as PaidReceipt;
    assert.deepEqual([rec.inputTokens, rec.outputTokens, rec.costUsd], [null, null, null], 'no settled row: all unknown, never zero');
    // Claude's turn: the same
    const s = paidModelOf('claude-sonnet-5-5')!; setPaidChoice({ model: s.id, level: 'low', maxOutput: 2048 });
    const cla = (async (_k: string, _m: unknown, o: Record<string, any>, onChunk: (t: string) => void) => { traced(o.trace.actionId, { inputTokens: 210, outputTokens: 33, usd: 0.012, confidence: 'actual' }, s.id); onChunk('One moment. '); await o.onClientTool('web', { action: 'search', query: 'x' }); }) as never;
    lines = await readStream(await paidGenerate(body, undefined, { claude: cla })); rec = lines.find(l => l.type === 'metrics')!.paid as PaidReceipt;
    assert.equal(rec.provider, 'anthropic'); assert.equal(rec.inputTokens, 210); assert.equal(rec.outputTokens, 33); assert.ok(Math.abs(rec.costUsd! - 0.012) < 1e-9);
    // an answered turn (no tool call) still carries the engine's own usage
    const plain = (async (a: Record<string, any>) => { a.onChunk('Plain.'); return { text: 'Plain.', streamed: true, usage: { inputTokens: 8, outputTokens: 3 }, costUsd: 0.002 }; }) as never;
    setPaidChoice({ model: h.id, level: 'low', maxOutput: 2048 });
    lines = await readStream(await paidGenerate({ ...body, tools: undefined }, undefined, { gemini: plain })); rec = lines.find(l => l.type === 'metrics')!.paid as PaidReceipt; assert.deepEqual([rec.inputTokens, rec.outputTokens, rec.costUsd], [8, 3, 0.002]);
  } finally { clean(); }
});

finishEvidenceSuite('v6887-s5-paid-names');
