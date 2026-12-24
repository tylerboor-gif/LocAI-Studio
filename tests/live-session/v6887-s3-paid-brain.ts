// v6.8.8.7 session 3, Gate L1: the paid deep brain. Real paidBrain.ts, real createDeepSeat and the real paid transport of the
// private cloud's responder shape, with stand-in engines (Gemini's geminiTurn and Claude's sendClaudeMessage are injected through
// `engines`; keys are set by setPaidKeysForTests) and stand-in seat brains. Made-up questions, made-up keys, no clock reads of
// today's date, no network, no provider call. $0.
// Proves: the models are the line-up (P4) with the settings each record allows; Hydrogen is the
// default; the choice is session-only and validated (a level or output the record refuses throws) and never written to storage
// (not `locai:tai:deep-brain:v1`, not the cloud prefs); readiness (not chosen, no key, ready); paidGenerate through each stand-in
// engine (started, text, metrics with the receipt, completed; advisory budget on the trace; spend noted; Gemini's tier sent; an
// error before any word is `error`; Stop is `cancelled`); paidAsk; the deep seat's order and lines (paid first and says whose
// answer it is once; a failure before a word makes LocAI say so once and the chart goes on; a failure after words is final; no
// key and withheld are said once; qwen-first, his Ask Qwen pick and asking for Qwen beat it (the Qwen setting does not, with the card chosen); a picture stays with the private
// cloud; zero egress never touches it); the offer carries `paid` and the pill is refused without it; availability and the query
// writer chain put it first.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { GEMINI_EXACT_CONTRACTS } from '../../src/data/geminiArgonContract';
import { contractsOf } from '../../src/data/exactModelContracts';
import { paidModels, paidModelOf, setPaidChoice as choosePaidModel, paidChoice, paidReadiness, paidName, paidGenerate, paidAsk, paidSpend, paidSpendWords, paidBudget, setPaidKeysForTests, resetPaidBrainForTests, loadGeminiKeyTier, saveGeminiKeyTier, GEMINI_KEY_TIER_KEY, PAID_DEFAULT_MODEL, PAID_LINEUP, paidIdentity, type PaidReceipt } from '../../src/utils/tai/brains/paidBrain';
import { createDeepSeat, chooseDeep, askLine, paidAnsweringLine, paidCannotLine, DEEP_BRAIN_KEY } from '../../src/utils/tai/brains/deepSeat';
import { currentDeepOffer, offerDeepChoice, pickDeep, registerDeepChoiceHost, resetDeepChoiceForTests, takeDeepPick } from '../../src/utils/tai/brains/deepChoice';
import { deepLabelOf, deepBrainOf } from '../../src/utils/tai/brains/deepBrainNames';
import { writeQuery, setQueryWriterChain, type QueryWriterId, type QueryAsk } from '../../src/utils/tai/browser/queryWriter';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
// v6.8.8.10 s5 (Z0.2, rule 19): the paid brain answers only while his Paid brain permission is on, so every choice here is made with it on.
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
const setPaidChoice: typeof choosePaidModel = c => { setPaidBrainAllowed(true); choosePaidModel(c); };

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const KEYS = { gemini: 'made-up-gemini-key', anthropic: 'made-up-claude-key' };
const keys = (have: Partial<Record<'gemini' | 'anthropic', boolean>> = { gemini: true, anthropic: true }) => setPaidKeysForTests(p => (have[p] ? KEYS[p] : ''));
const storageDump = () => JSON.stringify(Object.fromEntries(Array.from({ length: localStorage.length }, (_, i) => [localStorage.key(i)!, localStorage.getItem(localStorage.key(i)!)])));

/* ── stand-in engines ── */
type GeminiArgs = Record<string, unknown> & { trace?: { budget?: { mode?: string; ceilingUsd?: number } }; credentialTier?: string; onChunk?: (t: string) => void; signal?: AbortSignal };
function geminiStandIn(o: { chunks?: string[]; whole?: string; costUsd?: number | null; fail?: string; failAfterWords?: boolean } = {}) {
  const calls: GeminiArgs[] = [];
  const engine = (async (a: GeminiArgs) => {
    calls.push(a);
    if (o.fail && !o.failAfterWords) throw new Error(o.fail);
    for (const c of o.chunks ?? []) a.onChunk?.(c);
    if (o.fail) throw new Error(o.fail);
    const text = o.whole ?? (o.chunks ?? []).join('');
    return { text, streamed: !!o.chunks, usage: { inputTokens: 120, outputTokens: 45 }, costUsd: o.costUsd === undefined ? 0.0123 : o.costUsd };
  }) as never;
  return { engine, calls };
}
type ClaudeArgs = { key: string; messages: Array<{ role: string; content: string }>; opts: Record<string, unknown> & { trace?: { budget?: { mode?: string } } } };
function claudeStandIn(o: { chunks?: string[]; cost?: number; missing?: boolean; fail?: string; hang?: boolean } = {}) {
  const calls: ClaudeArgs[] = [];
  const engine = (async (key: string, messages: ClaudeArgs['messages'], opts: ClaudeArgs['opts'], onChunk: (t: string) => void, _t: unknown, onUsage: (u: unknown) => void, signal?: AbortSignal) => {
    calls.push({ key, messages, opts });
    if (o.hang) await new Promise((_r, rej) => signal?.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
    if (o.fail) throw new Error(o.fail);
    for (const c of o.chunks ?? ['Claude ', 'says hi']) onChunk(c);
    onUsage({ inputTokens: 200, outputTokens: 60, cost: o.cost ?? 0.0345, missing: o.missing });
  }) as never;
  return { engine, calls };
}
const readStream = async (res: Response) => {
  assert.equal(res.status, 200);
  const lines = (await res.text()).split('\n').filter(Boolean).map(l => JSON.parse(l) as Record<string, unknown> & { type: string });
  return lines;
};
const body = (text = 'Why does my mix sound muddy?') => ({ requestId: 'req-1', messages: [{ role: 'system', content: 'You are TIA.' }, { role: 'user', content: text }] });

/* ── the models ── */
// v6.8.8.7 s4 (P4, rewritten from "every record"): paidModels is the line-up only, in Ty's order, each with its own record's settings.
proves({ ...C, id: 'v6887.s3.l1.the_models_are_the_lineup_in_its_order_with_their_records_settings', sourceRef: 'brains/paidChoice.ts paidModels, PAID_LINEUP' }, () => {
  /* v6.8.8.12 s1 (A4): his line-up is checked among what is offered; a model wired in later by its record is listed too. */
  const all = paidModels().filter(m => PAID_LINEUP.includes(m.id));
  assert.deepEqual(all.map(m => m.id), [...PAID_LINEUP], 'the line-up, in its order');
  assert.deepEqual(all.map(m => m.id), ['gemini-4-argon', 'gemini-4-carbon', 'gemini-4-hydrogen', 'gemini-4-neon', 'claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5', 'claude-fable-5-2']);
  const claudeIds = contractsOf('anthropic').filter(c => c.lifecycle !== 'retired').map(c => c.model);
  assert.ok(all.filter(m => m.provider === 'anthropic').every(m => claudeIds.includes(m.id)), 'every Claude one has a live record');
  assert.ok(!contractsOf('anthropic').filter(c => c.lifecycle === 'retired').some(c => all.some(m => m.id === c.model)), 'a retired one is not offered');
  assert.ok(all.filter(m => m.provider === 'gemini').every(m => GEMINI_EXACT_CONTRACTS.some(c => c.id === m.id)), 'every Gemini one has its record');
  for (const m of all) {
    assert.ok(m.label && m.maxOutput > 0 && m.levels.length > 0 && m.levels.includes(m.defaultLevel), `${m.id}: a label, an output cap, levels with its default among them`);
    assert.equal(m.levelName, m.provider === 'gemini' ? 'Thinking' : 'Effort');
  }
  const g = GEMINI_EXACT_CONTRACTS.find(c => c.id === all[0]!.id)!, m0 = all[0]!;
  assert.deepEqual([m0.maxOutput, [...m0.levels], m0.defaultLevel], [g.synchronousOutput, [...g.thinkingLevels], g.defaultThinking]);
  assert.equal(PAID_DEFAULT_MODEL, 'gemini-4-hydrogen'); assert.ok(paidModelOf('gemini-4-hydrogen'), 'Hydrogen has a record');
  assert.equal(paidModelOf('gpt-nope'), undefined); assert.equal(paidModelOf(null), undefined);
});

/* ── the choice ── */
proves({ ...C, id: 'v6887.s3.l1.the_choice_is_this_run_only_validated_and_never_written', sourceRef: 'brains/paidBrain.ts setPaidChoice' }, () => {
  resetPaidBrainForTests(); localStorage.clear(); setPaidBrainAllowed(true);   // s5 Z0.2: his permission is written by the switch, not by choosing
  const before = storageDump(), h = paidModelOf('gemini-4-hydrogen')!, c = paidModels().find(m => m.provider === 'anthropic')!;
  assert.equal(paidChoice(), null, 'nothing is chosen until he turns it on');
  const heard: number[] = []; // revision moves on a change (the card reads it)
  setPaidChoice({ model: h.id, level: h.defaultLevel, maxOutput: 4096 }); heard.push(1);
  assert.deepEqual(paidChoice(), { model: h.id, level: h.defaultLevel, maxOutput: 4096, tools: [] }, 'no hosted tool is on until he turns one on (P7)'); assert.equal(paidName(), h.label);
  setPaidChoice({ model: c.id, level: c.defaultLevel, maxOutput: Math.min(2048, c.maxOutput) }); assert.equal(paidModelOf(paidChoice()!.model)!.provider, 'anthropic');
  assert.equal(storageDump(), before, 'choosing wrote nothing: no key of localStorage changed');
  assert.equal(localStorage.getItem(DEEP_BRAIN_KEY), null, 'not the Deep brain setting');
  assert.equal(localStorage.getItem('locai:tai:deep-brain:v1'), null);
  assert.throws(() => setPaidChoice({ model: h.id, level: 'ultra-nonsense', maxOutput: 4096 }), /takes thinking/, 'a level the record does not allow is refused');
  assert.throws(() => setPaidChoice({ model: c.id, level: 'ultra-nonsense', maxOutput: 4096 }), /takes effort/);
  assert.throws(() => setPaidChoice({ model: h.id, level: h.defaultLevel, maxOutput: h.maxOutput + 1 }), /output tokens/, 'output past the record is refused, never rounded');
  assert.throws(() => setPaidChoice({ model: h.id, level: h.defaultLevel, maxOutput: 100 }), /output tokens/);
  assert.throws(() => setPaidChoice({ model: h.id, level: h.defaultLevel, maxOutput: 4096.5 }), /output tokens/);
  assert.throws(() => setPaidChoice({ model: 'no-such-model', level: 'low', maxOutput: 1024 }), /no record/);
  assert.equal(paidModelOf(paidChoice()!.model)!.provider, 'anthropic', 'a refused choice leaves the earlier one');
  setPaidChoice(null); assert.equal(paidChoice(), null); assert.equal(paidName(), null);
  assert.equal(storageDump(), before, 'nor did turning it off');
  resetPaidBrainForTests();
});

proves({ ...C, id: 'v6887.s3.l1.the_gemini_tier_is_his_word_in_one_setting_and_keys_are_read_not_stored', sourceRef: 'brains/paidBrain.ts loadGeminiKeyTier, saveGeminiKeyTier' }, () => {
  resetPaidBrainForTests(); localStorage.clear();
  assert.equal(loadGeminiKeyTier(), 'unknown', 'never guessed');
  saveGeminiKeyTier(true); assert.equal(loadGeminiKeyTier(), 'paid'); assert.equal(localStorage.getItem(GEMINI_KEY_TIER_KEY), 'paid');
  saveGeminiKeyTier(false); assert.equal(loadGeminiKeyTier(), 'unknown'); assert.equal(localStorage.getItem(GEMINI_KEY_TIER_KEY), null);
  keys(); const h = paidModelOf(PAID_DEFAULT_MODEL)!; setPaidChoice({ model: h.id, level: h.defaultLevel, maxOutput: 2048 });
  assert.ok(!storageDump().includes(KEYS.gemini), 'a key is never written by choosing');
  resetPaidBrainForTests();
});

proves({ ...C, id: 'v6887.s3.l1.readiness_is_not_chosen_no_key_or_ready', sourceRef: 'brains/paidBrain.ts paidReadiness' }, () => {
  resetPaidBrainForTests(); keys({});
  assert.deepEqual(paidReadiness(), { ready: false, why: 'not-chosen', reason: 'No paid brain is chosen.' });
  const h = paidModelOf(PAID_DEFAULT_MODEL)!, a = paidModels().find(m => m.provider === 'anthropic')!;
  setPaidChoice({ model: h.id, level: h.defaultLevel, maxOutput: 2048 });
  let r = paidReadiness(); assert.ok(!r.ready && r.why === 'no-key'); assert.match((r as { reason: string }).reason, /needs a Gemini key in Accounts › Gemini/);
  keys({ anthropic: true }); r = paidReadiness(); assert.ok(!r.ready, 'a Claude key does not open a Gemini model');
  keys({ gemini: true }); r = paidReadiness(); assert.ok(r.ready && r.model.id === h.id);
  setPaidChoice({ model: a.id, level: a.defaultLevel, maxOutput: 2048 }); r = paidReadiness(); assert.ok(!r.ready && /Claude key in Accounts › Claude/.test((r as { reason: string }).reason));
  keys({ anthropic: true }); assert.ok(paidReadiness().ready);
  setPaidKeysForTests(() => ''); assert.ok(!paidReadiness().ready, 'an empty key is no key');
  resetPaidBrainForTests();
});

/* ── paidGenerate ── */
await provesAsync({ ...C, id: 'v6887.s3.l1.a_gemini_turn_streams_with_its_receipt_advisory_budget_tier_and_spend', sourceRef: 'brains/paidBrain.ts paidGenerate (gemini)' }, async () => {
  resetPaidBrainForTests(); keys(); localStorage.clear(); saveGeminiKeyTier(true);
  const h = paidModelOf(PAID_DEFAULT_MODEL)!, lvl = h.levels[0]!;
  setPaidChoice({ model: h.id, level: lvl, maxOutput: 2048 });
  const g = geminiStandIn({ chunks: ['The low mids ', 'are crowded.'] }), receipts: PaidReceipt[] = [];
  const lines = await readStream(await paidGenerate(body(), undefined, { gemini: g.engine }, r => receipts.push(r)));
  assert.deepEqual(lines.map(l => l.type), ['started', 'text', 'text', 'metrics', 'completed']);
  assert.ok(lines.every(l => l.requestId === 'req-1'));
  assert.deepEqual(lines[0]!.identity, paidIdentity(h)); assert.equal((lines[0]!.identity as { id: string }).id, `paid-${h.id}`);
  assert.equal(lines.filter(l => l.type === 'text').map(l => l.text).join(''), 'The low mids are crowded.');
  const rec = { provider: 'gemini', model: h.id, inputTokens: 120, outputTokens: 45, costUsd: 0.0123, streamed: true };
  assert.deepEqual(lines[3]!.paid, rec); assert.deepEqual(receipts, [rec]);
  assert.equal(typeof lines[3]!.firstVisibleTextMs, 'number');
  const a = g.calls[0]!;
  assert.equal(a.key, KEYS.gemini); assert.equal(a.model, h.id); assert.equal(a.thinkingLevel, lvl); assert.equal(a.maxOutputTokens, 2048);
  assert.equal(a.credentialTier, 'paid', 'his word about the tier is sent'); assert.equal(a.systemInstruction, 'You are TIA.');
  assert.deepEqual(a.contents, [{ role: 'user', parts: [{ text: 'Why does my mix sound muddy?' }] }], 'the system line is the instruction, not a turn');
  assert.deepEqual(a.trace!.budget, paidBudget()); assert.equal(a.trace!.budget!.mode, 'advisory', 'always metered, never refused');
  assert.deepEqual([paidSpend().turns, paidSpend().unpriced], [1, 0]); assert.ok(Math.abs(paidSpend().usd - 0.0123) < 1e-9);
  assert.equal(paidSpendWords(paidSpend()), '$0.01 this session');
  const w = await readStream(await paidGenerate(body(), undefined, { gemini: geminiStandIn({ whole: 'All at once.', costUsd: null }).engine }));
  assert.deepEqual(w.map(l => l.type), ['started', 'text', 'metrics', 'completed'], 'a reply that was not streamed is one text');
  assert.equal(paidSpend().unpriced, 1, 'a turn with no price is counted, never priced at zero'); assert.match(paidSpendWords(paidSpend()), /1 turn without a price/);
  saveGeminiKeyTier(false); const g2 = geminiStandIn({ chunks: ['x'] }); await readStream(await paidGenerate(body(), undefined, { gemini: g2.engine }));
  assert.equal(g2.calls[0]!.credentialTier, 'unknown', 'no word, no tier');
  resetPaidBrainForTests(); localStorage.clear();
});

await provesAsync({ ...C, id: 'v6887.s3.l1.a_claude_turn_streams_with_its_receipt_effort_and_advisory_budget', sourceRef: 'brains/paidBrain.ts paidGenerate (claude)' }, async () => {
  resetPaidBrainForTests(); keys();
  const a = paidModels().find(m => m.provider === 'anthropic')!, lvl = a.levels[0]!;
  setPaidChoice({ model: a.id, level: lvl, maxOutput: 1024 });
  const cl = claudeStandIn({ cost: 0.0345 }), receipts: PaidReceipt[] = [];
  const lines = await readStream(await paidGenerate({ requestId: 'r2', messages: [{ role: 'system', content: 'Persona' }, { role: 'user', content: 'Q1' }, { role: 'assistant', content: 'A1' }, { role: 'user', content: 'Q2' }] }, undefined, { claude: cl.engine }, r => receipts.push(r)));
  assert.deepEqual(lines.map(l => l.type), ['started', 'text', 'text', 'metrics', 'completed']);
  const rec = { provider: 'anthropic', model: a.id, inputTokens: 200, outputTokens: 60, costUsd: 0.0345, streamed: true };
  assert.deepEqual(lines[3]!.paid, rec); assert.deepEqual(receipts, [rec]);
  const call = cl.calls[0]!;
  assert.equal(call.key, KEYS.anthropic); assert.deepEqual(call.messages, [{ role: 'user', content: 'Q1' }, { role: 'assistant', content: 'A1' }, { role: 'user', content: 'Q2' }]);
  assert.equal(call.opts.model, a.id); assert.equal(call.opts.systemPrompt, 'Persona'); assert.equal(call.opts.maxTokens, 1024);
  assert.equal(call.opts.effort, lvl === 'xhigh' ? 'extra' : lvl); assert.equal(call.opts.trace!.budget!.mode, 'advisory');
  assert.equal(paidSpend().turns, 1); assert.ok(Math.abs(paidSpend().usd - 0.0345) < 1e-9);
  const miss = await readStream(await paidGenerate(body(), undefined, { claude: claudeStandIn({ missing: true }).engine }));
  assert.equal((miss.find(l => l.type === 'metrics')!.paid as PaidReceipt).costUsd, null, 'a usage the engine marks missing is no price'); assert.equal(paidSpend().unpriced, 1);
  resetPaidBrainForTests();
});

await provesAsync({ ...C, id: 'v6887.s3.l1.a_refusal_an_error_before_any_word_and_stop_are_each_their_own_ending', sourceRef: 'brains/paidBrain.ts paidGenerate (refusal, error, cancelled)' }, async () => {
  resetPaidBrainForTests(); keys({});
  const g = geminiStandIn({ chunks: ['never'] });
  let res = await paidGenerate(body(), undefined, { gemini: g.engine });
  assert.equal(res.status, 503); assert.equal(((await res.json()) as { code: string }).code, 'not-chosen'); assert.equal(g.calls.length, 0, 'nothing is sent when nothing is chosen');
  const h = paidModelOf(PAID_DEFAULT_MODEL)!; setPaidChoice({ model: h.id, level: h.defaultLevel, maxOutput: 2048 });
  res = await paidGenerate(body(), undefined, { gemini: g.engine }); assert.equal(((await res.json()) as { code: string }).code, 'no-key'); assert.equal(g.calls.length, 0, 'and not without a key');
  keys();
  const e = await readStream(await paidGenerate(body(), undefined, { gemini: geminiStandIn({ fail: 'upstream 500' }).engine }));
  assert.deepEqual(e.map(l => l.type), ['started', 'error']); assert.equal(e[1]!.code, 'provider-error'); assert.match(String(e[1]!.message), /upstream 500/);
  assert.equal(paidSpend().turns, 0, 'a call that failed spent nothing noted');
  const empty = await readStream(await paidGenerate(body(), undefined, { gemini: geminiStandIn({ chunks: ['  '] }).engine }));
  assert.equal(empty.at(-1)!.type, 'error'); assert.equal(empty.at(-1)!.code, 'empty', 'words LocAI cannot say are an error, not an answer'); assert.equal(paidSpend().turns, 1, 'but the call was made and billed, so its spend is noted');
  const ac = new AbortController(), a = paidModels().find(m => m.provider === 'anthropic')!; setPaidChoice({ model: a.id, level: a.defaultLevel, maxOutput: 1024 });
  const pending = paidGenerate(body(), ac.signal, { claude: claudeStandIn({ hang: true }).engine }).then(readStream);
  await new Promise(r => setTimeout(r, 20)); ac.abort();
  const lines = await pending; assert.equal(lines.at(-1)!.type, 'cancelled'); assert.ok(!lines.some(l => l.type === 'metrics' || l.type === 'completed'), 'a stopped turn has no receipt'); assert.equal(paidSpend().turns, 1, 'and notes no spend of its own');
  resetPaidBrainForTests();
});

await provesAsync({ ...C, id: 'v6887.s3.l1.paid_ask_writes_the_query_with_either_engine_and_is_metered', sourceRef: 'brains/paidBrain.ts paidAsk' }, async () => {
  resetPaidBrainForTests(); keys(); const sig = new AbortController().signal;
  await assert.rejects(() => paidAsk('sys', 'prompt', sig, {}), /No paid brain is chosen/, 'it throws so the next writer is asked');
  const h = paidModelOf(PAID_DEFAULT_MODEL)!; setPaidChoice({ model: h.id, level: h.defaultLevel, maxOutput: 2048 });
  const g = geminiStandIn({ whole: 'SEARCH: best flour', costUsd: 0.001 });
  assert.equal(await paidAsk('sys', 'prompt', sig, { gemini: g.engine }), 'SEARCH: best flour');
  assert.equal(g.calls[0]!.maxOutputTokens, 1024); assert.equal(g.calls[0]!.systemInstruction, 'sys'); assert.equal(g.calls[0]!.trace!.budget!.mode, 'advisory');
  assert.equal(paidSpend().turns, 1);
  const a = paidModels().find(m => m.provider === 'anthropic')!; setPaidChoice({ model: a.id, level: a.defaultLevel, maxOutput: 1024 });
  const cl = claudeStandIn({ chunks: ['NO ', 'SEARCH'], cost: 0.002 });
  assert.equal(await paidAsk('sys', 'prompt', sig, { claude: cl.engine }), 'NO SEARCH'); assert.equal(cl.calls[0]!.opts.maxTokens, 1024); assert.equal(paidSpend().turns, 2);
  resetPaidBrainForTests();
});

/* ── the deep seat ── */
type Opt = { chosen?: boolean; ready?: boolean; why?: 'no-key' | 'not-chosen'; withheld?: string | null; paidFails?: 'before' | 'after'; pccFails?: boolean; proFails?: boolean; setting?: 'pcc' | 'qwen'; cloudAllowed?: boolean; limit?: number | null; preference?: 'automatic' | 'qwen-first' };
const NAME = 'Gemini 4 Hydrogen';
function seatOf(o: Opt = {}) {
  const calls: string[] = [], offers: Array<Record<string, unknown>> = [];
  const state = { chosen: o.chosen ?? true, ready: o.ready ?? true, why: o.why, withheld: o.withheld ?? null };
  const responder = (name: string): TaiResponder => ({ source: 'qwen-local', label: name, streaming: true, model: { requested: name, resolved: name },
    async availability() { calls.push(`${name}:availability`); return { available: true }; }, async prepare() { calls.push(`${name}:prepare`); }, async close() {},
    async respond(_t, c) {
      calls.push(`${name}:respond`);
      if (name === 'paid' && o.paidFails === 'before') throw new Error('Gemini 4 Hydrogen did not answer: upstream 500');
      if (name === 'pcc' && o.pccFails) throw new Error("Apple's private cloud did not answer (http-500).");
      if (name === 'pro' && o.proFails) throw new Error('Cloud Pro did not answer.');
      c.onText?.(`${name} says hi`);
      if (name === 'paid' && o.paidFails === 'after') throw new Error('stream-ended-early');
      return `${name} says hi`;
    } });
  const seat = createDeepSeat({ pcc: responder('pcc'), qwen: responder('qwen'), cloudPro: responder('pro'), apple: responder('apple'), paid: responder('paid'),
    paidState: () => ({ chosen: state.chosen, name: state.chosen ? NAME : null, ready: state.ready, ...(state.why ? { why: state.why } : {}), withheld: state.withheld }),
    setting: () => o.setting ?? 'pcc', preference: () => o.preference ?? 'automatic', fallback: () => 'cloud-pro-ask', limit: async () => o.limit ?? null, cloudAllowed: () => o.cloudAllowed ?? true,
    offer: x => { offers.push(x as never); } } as never);
  return { seat, calls, offers, state };
}
const ctx = (routes: Array<Record<string, unknown>>, said: string[], extra: Partial<TaiResponderContext> = {}): TaiResponderContext => ({ onRoute: r => routes.push(r as Record<string, unknown>), onText: t => said.push(t), ...extra } as TaiResponderContext);
const turn = async (seat: TaiResponder, text: string, extra: Partial<TaiResponderContext> = {}) => { const routes: Array<Record<string, unknown>> = [], said: string[] = []; const out = await seat.respond(text, ctx(routes, said, extra)); return { out, routes, said }; };
const Q = 'Why does my mix sound muddy in the low mids?';

proves({ ...C, id: 'v6887.s3.l1.her_paid_lines_and_the_ask_line_name_the_model', sourceRef: 'brains/deepSeat.ts paidAnsweringLine, paidCannotLine, askLine' }, () => {
  assert.equal(paidAnsweringLine(NAME), 'Gemini 4 Hydrogen is answering.');
  assert.equal(paidCannotLine(NAME, 'failed'), "Gemini 4 Hydrogen didn't answer that, so the next brain in line answers.");
  assert.equal(paidCannotLine(NAME, 'no-key'), 'Gemini 4 Hydrogen has no key in Accounts, so the next brain in line answers.');
  assert.match(paidCannotLine(NAME, 'withheld', 'your calendar'), /may not see your calendar, so the next brain in line answers\.$/);
  assert.match(askLine('pcc-error', null, { cloudProTried: true, retry: true, paid: NAME }), /try again, or have Qwen answer on this Mac, or ask Gemini 4 Hydrogen on your own key: the choice is beside the message box/);
  assert.doesNotMatch(askLine('pcc-error', null, { cloudProTried: true, retry: true }), /own key/, 'no paid brain, no mention');
  assert.match(askLine('limited', 1_800_000_000_000, { cloudProTried: false, retry: false, paid: NAME }), /have Qwen answer on this Mac, or ask Gemini 4 Hydrogen on your own key \(the choice/);
});

await provesAsync({ ...C, id: 'v6887.s3.l1.the_chosen_paid_brain_answers_first_and_says_so_once', sourceRef: 'brains/deepSeat.ts respond → askPaid' }, async () => {
  const s = seatOf();
  const t1 = await turn(s.seat, Q);
  assert.equal(t1.said[0], 'Gemini 4 Hydrogen is answering. ', 'LocAI says whose answer it is, with its first words'); assert.equal(t1.said[1], 'paid says hi');
  assert.equal(t1.out, 'Gemini 4 Hydrogen is answering. paid says hi');
  assert.ok(t1.routes.some(r => r.deepBrain === 'paid' && r.deepWhy === 'paid-chosen' && r.paidModel === NAME && r.answeredBy === 'qwen'));
  assert.ok(t1.routes.some(r => (r.host as { kind?: string } | undefined)?.kind === 'status'), 'the line is LocAI\'s own words (host-marked)');
  assert.ok(!s.calls.some(c => c === 'pcc:respond' || c === 'pro:respond' || c === 'qwen:respond'), 'nothing else was asked'); assert.equal(s.seat.lastBrain, 'paid');
  assert.equal((s.seat.model as { requested: string }).requested, 'paid', 'the seat reads as the paid responder');
  const t2 = await turn(s.seat, 'And the high end?'); assert.deepEqual(t2.said, ['paid says hi'], 'not said again while it stays the one answering');
  s.state.chosen = false; const t3 = await turn(s.seat, 'Once more?');
  assert.ok(t3.routes.some(r => r.deepBrain === 'pcc'), 'turned off: the private cloud again'); assert.ok(!t3.out.includes('paid'));
  assert.equal(s.seat.lastBrain, 'pcc');
  s.state.chosen = true; const t4 = await turn(s.seat, 'Again?'); assert.match(t4.said[0]!, /is answering\. $/, 'back on the paid brain: said again, as it changed');
});

await provesAsync({ ...C, id: 'v6887.s3.l1.a_paid_failure_before_a_word_is_said_once_and_the_chart_goes_on', sourceRef: 'brains/deepSeat.ts respond (paidCannotLine, paidNoteSaid)' }, async () => {
  const s = seatOf({ paidFails: 'before' });
  const t1 = await turn(s.seat, Q);
  assert.equal(t1.said[0], "Gemini 4 Hydrogen didn't answer that, so the next brain in line answers. ", 'LocAI says it first');
  assert.ok(t1.out.endsWith('pcc says hi'), 'the private cloud answers next'); assert.ok(t1.routes.some(r => typeof r.paidError === 'string' && /upstream 500/.test(r.paidError)), 'the route says why');
  assert.ok(t1.routes.some(r => r.deepBrain === 'pcc' && r.deepWhy === 'private-cloud'));
  assert.deepEqual(s.calls.filter(c => c.endsWith(':respond')), ['paid:respond', 'pcc:respond']);
  const t2 = await turn(s.seat, 'And the lows?');
  assert.ok(!t2.said.some(x => /didn't answer that, so the next brain/.test(x)), 'the same note is not said twice in a row'); assert.ok(t2.out.endsWith('pcc says hi'));
  // the private cloud fails too: the chart goes on to Cloud Pro, still one note
  const s2 = seatOf({ paidFails: 'before', pccFails: true }); const t3 = await turn(s2.seat, Q);
  assert.match(t3.out, /^Gemini 4 Hydrogen didn't answer that, so the next brain in line answers\. Apple's private cloud didn't answer that, so Cloud Pro is answering\. pro says hi$/);
  // everything fails: she asks, and the pills offer the paid brain by name (its failure was already said)
  const s3 = seatOf({ paidFails: 'before', pccFails: true, proFails: true }); const t4 = await turn(s3.seat, Q);
  assert.match(t4.out, /Cloud Pro couldn't answer either/); assert.match(t4.out, /ask Gemini 4 Hydrogen on your own key/);
  assert.deepEqual(s3.offers, [{ text: Q, retry: true, until: null, paid: NAME }]);
});

await provesAsync({ ...C, id: 'v6887.s3.l1.after_words_nothing_answers_again_and_stop_is_not_a_failure', sourceRef: 'brains/deepSeat.ts askPaid (spoke), respond catch' }, async () => {
  const s = seatOf({ paidFails: 'after' });
  await assert.rejects(() => s.seat.respond(Q, ctx([], [])), /stream-ended-early/);
  assert.ok(!s.calls.includes('pcc:respond') && !s.calls.includes('pro:respond') && !s.calls.includes('qwen:respond'), 'words were out: nothing answers again');
  const ac = new AbortController(); ac.abort();
  const st = seatOf({ paidFails: 'before' });
  await assert.rejects(() => st.seat.respond(Q, ctx([], [], { signal: ac.signal })));
  assert.ok(!st.calls.includes('pcc:respond'), 'Stop: the chart does not go on');
});

await provesAsync({ ...C, id: 'v6887.s3.l1.no_key_and_withheld_are_said_once_then_the_private_cloud_answers', sourceRef: 'brains/deepSeat.ts respond (no-key, withheld)' }, async () => {
  const s = seatOf({ ready: false, why: 'no-key' });
  const t1 = await turn(s.seat, Q);
  assert.equal(t1.said[0], 'Gemini 4 Hydrogen has no key in Accounts, so the next brain in line answers. '); assert.ok(t1.out.endsWith('pcc says hi')); assert.ok(!s.calls.includes('paid:respond'), 'nothing is sent without a key');
  const t2 = await turn(s.seat, 'More?'); assert.deepEqual(t2.said, ['pcc says hi'], 'said once while it stays the same');
  const w = seatOf({ withheld: 'your calendar' }); const t3 = await turn(w.seat, Q);
  assert.match(t3.said[0]!, /^Gemini 4 Hydrogen may not see your calendar, so the next brain in line answers\. $/); assert.ok(!w.calls.includes('paid:respond'), 'a withheld turn is never sent');
  const n = seatOf({ chosen: false, ready: false, why: 'not-chosen' }); const t4 = await turn(n.seat, Q); assert.deepEqual(t4.said, ['pcc says hi'], 'not chosen: no word about it'); assert.ok(!n.calls.some(c => c.startsWith('paid:')));
});

await provesAsync({ ...C, id: 'v6887.s3.l1.qwen_his_pick_a_picture_and_zero_egress_come_before_the_paid_brain', sourceRef: 'brains/deepSeat.ts respond (early Qwen checks, image, cloudAllowed)' }, async () => {
  // v6.8.8.7 s4 (P1, rewritten): with the paid card chosen the Deep brain setting no longer pre-empts it; with it not chosen the setting still holds.
  let s = seatOf({ setting: 'qwen' }); await turn(s.seat, Q); assert.ok(s.calls.includes('paid:respond') && !s.calls.includes('qwen:respond'), 'paid card chosen, Deep brain on Qwen: the paid brain answers');
  s = seatOf({ setting: 'qwen', chosen: false, ready: false, why: 'not-chosen' }); await turn(s.seat, Q); assert.ok(!s.calls.some(c => c.startsWith('paid:respond')) && s.calls.includes('qwen:respond'), 'no paid card, Deep brain on Qwen: Qwen answers');
  for (const o of [{ ready: false, why: 'no-key' }, { withheld: 'your calendar' }, { paidFails: 'before' }] as Opt[]) {
    s = seatOf({ setting: 'qwen', ...o }); await turn(s.seat, Q); assert.ok(!s.calls.includes('pcc:respond') && s.calls.includes('qwen:respond'), `paid card chosen but it cannot answer (${Object.keys(o).join(', ')}): the chart goes on under the setting, so Qwen answers, never the private cloud`);
  }
  s = seatOf({ preference: 'qwen-first' }); await turn(s.seat, Q); assert.ok(!s.calls.includes('paid:respond') && s.calls.includes('qwen:respond'), 'qwen-first wins');
  s = seatOf(); await turn(s.seat, Q, { deepPick: 'qwen' } as never); assert.ok(!s.calls.includes('paid:respond') && s.calls.includes('qwen:respond'), 'his Ask Qwen pick wins');
  s = seatOf(); await turn(s.seat, 'Ask Qwen why my mix is muddy.'); assert.ok(!s.calls.includes('paid:respond'), 'asking for Qwen by name wins');
  s = seatOf(); const pic = await turn(s.seat, 'What do you see here?', { routeIntent: 'look' } as never);
  assert.ok(!s.calls.includes('paid:respond') && s.calls.includes('pcc:respond'), 'a picture turn stays with the private cloud'); assert.ok(pic.routes.some(r => r.deepWhy === 'image'));
  s = seatOf({ cloudAllowed: false }); const z = await turn(s.seat, Q);
  assert.ok(!s.calls.some(c => c.startsWith('paid:') && c !== 'paid:availability') && !s.calls.some(c => c.startsWith('pcc:respond')), 'zero egress: the paid brain is never prepared or asked'); assert.match(z.out, /^Nothing may leave this Mac right now/);
  assert.equal(chooseDeep({ setting: 'pcc', text: Q, context: { deepPick: 'paid' }, preference: 'automatic', limited: false, pccReady: true, cloudAllowed: true }).brain, 'pcc', 'chooseDeep itself still names the private cloud; the paid brain is the seat\'s own step before it');
});

await provesAsync({ ...C, id: 'v6887.s3.l1.his_ask_pick_sends_the_turn_to_the_paid_brain_and_the_pill_needs_its_offer', sourceRef: 'brains/deepChoice.ts pickDeep, deepSeat.ts (deepPick paid)' }, async () => {
  resetDeepChoiceForTests(); const sent: string[] = []; registerDeepChoiceHost({ resend: t => { sent.push(t); } });
  offerDeepChoice({ text: Q, retry: true }); assert.equal(pickDeep('paid'), false, 'no paid model in the offer: refused'); assert.equal(sent.length, 0); assert.equal(currentDeepOffer()!.paid, undefined);
  offerDeepChoice({ text: Q, retry: true, paid: NAME }); assert.equal(currentDeepOffer()!.paid, NAME);
  assert.equal(pickDeep('paid'), true); await new Promise(r => setTimeout(r, 5)); assert.deepEqual(sent, [Q]); assert.equal(takeDeepPick(), 'paid'); assert.equal(takeDeepPick(), null, 'once');
  // the pick answers even when the card is not on
  const s = seatOf({ chosen: false, ready: true }); const t = await turn(s.seat, Q, { deepPick: 'paid' } as never);
  assert.ok(t.routes.some(r => r.deepBrain === 'paid' && r.deepWhy === 'chosen-paid')); assert.ok(s.calls.includes('paid:respond'));
  resetDeepChoiceForTests();
});

await provesAsync({ ...C, id: 'v6887.s3.l1.availability_and_the_query_writer_chain_put_the_paid_brain_first', sourceRef: 'brains/deepSeat.ts availability, setQueryWriterChain' }, async () => {
  const chain = async (o: Opt) => { seatOf(o); const asked: QueryWriterId[] = []; const one = (w: QueryWriterId): QueryAsk => async () => { asked.push(w); throw new Error('down'); };
    await writeQuery('x', {}, { asks: { apple: one('apple'), pcc: one('pcc'), 'cloud-pro': one('cloud-pro'), paid: one('paid') } }); return asked; };
  try {
    assert.deepEqual(await chain({}), ['paid', 'pcc', 'cloud-pro', 'apple'], 'chosen and ready: the paid brain writes first');
    assert.deepEqual(await chain({ chosen: false }), ['pcc', 'cloud-pro', 'apple']);
    assert.deepEqual(await chain({ ready: false, why: 'no-key' }), ['pcc', 'cloud-pro', 'apple'], 'no key: not asked');
    assert.deepEqual(await chain({ withheld: 'your mail' }), ['pcc', 'cloud-pro', 'apple'], 'a source it may not see: not asked');
    assert.deepEqual(await chain({ cloudAllowed: false }), ['apple'], 'zero egress: Apple on device only');
    assert.deepEqual(await chain({ setting: 'qwen' }), ['paid', 'apple'], 'Qwen in the seat: only the paid brain he chose, then Apple');
  } finally { setQueryWriterChain(null); }
  const s = seatOf(); const av = await s.seat.availability!(); assert.equal(av.available, true);
  const s2 = seatOf({ ready: false, why: 'no-key' }); assert.ok(!s2.calls.includes('paid:availability'), 'availability does not call the paid responder');
});

proves({ ...C, id: 'v6887.s3.l1.the_brain_names_know_the_paid_model', sourceRef: 'brains/deepBrainNames.ts deepLabelOf' }, () => {
  assert.equal(deepBrainOf({ deepBrain: 'paid' }), 'paid');
  assert.equal(deepLabelOf({ deepBrain: 'paid', paidModel: NAME }), NAME, 'the route names the model');
  assert.equal(deepLabelOf({ deepBrain: 'paid' }), 'Paid brain', 'no model recorded: a general name, never a guess');
  assert.equal(deepLabelOf({ deepBrain: 'cloud-pro', paidModel: NAME }), 'Cloud Pro'); assert.equal(deepLabelOf({ deepBrain: 'pcc' }), 'Private cloud');
});

finishEvidenceSuite('v6.8.8.7 s3 Gate L1: the paid deep brain (models, session-only choice, readiness, the call with stand-in engines, the deep seat\'s order and lines, the pills)');
