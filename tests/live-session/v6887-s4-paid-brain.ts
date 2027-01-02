// v6.8.8.7 session 4, Gate P: the paid brain as Ty designed it. Real paidChoice.ts / paidBrain.ts / paidSight.ts / paidSpend.ts /
// brainAccent.ts / modelConfig.ts / queryWriter.ts / transcriptStore.ts, the real paid transport of the responder and the real
// deep seat, with stand-in engines (Gemini's geminiTurn and Claude's sendClaudeMessage are injected through `engines`) and a
// stand-in tool runner. Made-up questions, made-up keys, no clock read of today's date (spend rows carry their own times), no
// network, no provider call. $0.
// Proves: P1 the card is right after Qwen + Apple, choosing it sets the choice, another card clears it, cardForMode follows, the
// choice is never stored; P2 the rail's accent is Gemini's or Claude's while it is chosen and returns; P4 the line-up in its order
// and the two defaults (a provider pill picks Hydrogen or, since v6.8.8.13 s2, Sonnet 5.6); P6 Zero-egress and the paid sources agree both ways;
// P7 the tool toggles come from the record, all off, a tool not offered is refused, the engines get the flags, the receipt
// carries what was on and used; P8 her turn tools reach the engine as client tools, its first call is a `tool` stream event and
// the deep seat runs it with the paid responder as the seat; P9 a conversation a paid model answered in has its dollars (never
// "$0, local"), 'unknown' confidence when a row has no price, and one with no paid row is untouched; P10 the writer is asked
// only on a fresh turn, her offer (webWanted) or just after a search, and what that does to a ten-turn conversation's calls.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { MODEL_CARDS, cardForMode } from '../../src/utils/tai/modelConfig';
import { taiBrainAccent, subscribeTaiBrain, accentOfCard, paidAccent } from '../../src/utils/tai/brainAccent';
import {
  paidModels, paidModelOf, paidChoice, setPaidChoice as choosePaidModel, selectPaidCard, paidDraft, draftFor, spokenLevel, paidCardBlocked, paidToolOffers, paidName, paidReadiness, paidGenerate,
  PAID_LINEUP, PAID_DEFAULT_OF, PAID_DEFAULT_MODEL, PAID_DEFAULT_OUTPUT, setPaidKeysForTests, resetPaidBrainForTests, paidSpend, paidSpendRows, paidSpendOfConversation,
  conversationSpendBlock, noteSpend, paidIdentity, type PaidReceipt, type PaidSpendRow,
} from '../../src/utils/tai/brains/paidBrain';
import { setPaidMaySee, setAllPaidSight, setZeroEgress, loadPaidSight, ZERO_EGRESS_OFF_LINE, PAID_SIGHT_KEY } from '../../src/utils/tai/brains/paidSight';
import { loadCloudPrefs, saveCloudPrefs, CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { PAID_SEEABLE } from '../../src/utils/tai/sourcePolicy';
import { createDeepSeat } from '../../src/utils/tai/brains/deepSeat';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
// v6.9.1 s1 (rule 19): her tools are the one list (turn/tools.ts spineTools).
import { spineTools } from '../../src/utils/tai/turn/tools';
import { writerAsked } from '../../src/utils/tai/browser/queryWriter';
import { newTaiSession } from '../../src/utils/tai/sessionProtocol';
import { taiTranscriptRecord } from '../../src/utils/tai/transcriptStore';
import { serviceCost } from '../../src/utils/servicePricing';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
// v6.8.8.10 s5 (Z0.2, rule 19): the paid brain answers only while his Paid brain permission is on, so every choice here is made with it on.
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
const setPaidChoice: typeof choosePaidModel = c => { setPaidBrainAllowed(true); choosePaidModel(c); };

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const KEYS = { gemini: 'made-up-gemini-key', anthropic: 'made-up-claude-key' };
const keys = (have: Partial<Record<'gemini' | 'anthropic', boolean>> = { gemini: true, anthropic: true }) => setPaidKeysForTests(p => (have[p] ? KEYS[p] : ''));
const storageDump = () => JSON.stringify(Object.fromEntries(Array.from({ length: localStorage.length }, (_, i) => [localStorage.key(i)!, localStorage.getItem(localStorage.key(i)!)])));
const clean = () => { resetPaidBrainForTests(); localStorage.clear(); };
const readStream = async (res: Response) => {
  assert.equal(res.status, 200);
  return (await res.text()).split('\n').filter(Boolean).map(l => JSON.parse(l) as Record<string, unknown> & { type: string });
};
const body = (extra: Record<string, unknown> = {}) => ({ requestId: 'req-1', messages: [{ role: 'system', content: 'You are TIA.' }, { role: 'user', content: 'Is it raining in Lisbon?' }], ...extra });

/* ── P1: the card, and what choosing it does ── */
proves({ ...C, id: 'v6887.s4.p1.the_card_is_right_after_qwen_apple_and_shares_its_mode', sourceRef: 'modelConfig.ts MODEL_CARDS, cardForMode; brains/paidChoice.ts selectPaidCard' }, () => {
  clean();
  const ids = MODEL_CARDS.map(c => c.id), at = ids.indexOf('paid-apple');
  assert.equal(ids[at - 1], 'qwen-apple', 'directly after Qwen + Apple'); assert.ok(at > 0);
  const card = MODEL_CARDS[at]!; assert.equal(card.title, 'Apple + Paid Cloud'); assert.equal(card.family, 'hybrid');
  assert.equal(cardForMode('qwen-apple'), 'qwen-apple', 'nothing chosen: the hybrid\'s own card owns its mode');
  const before = storageDump();
  selectPaidCard(true);
  assert.ok(paidChoice(), 'choosing the card is the choice'); assert.equal(cardForMode('qwen-apple'), 'paid-apple', 'the shared mode now belongs to the paid card');
  assert.deepEqual(paidChoice(), { ...paidDraft(), tools: [] }); assert.equal(paidChoice()!.model, PAID_DEFAULT_MODEL, 'Hydrogen to begin with');
  assert.equal(storageDump(), before, 'for this run only: nothing is written anywhere');
  assert.equal(cardForMode('qwen-local'), 'qwen-apple', 'the retired Qwen card\'s mode reads as the hybrid\'s (v6.8.8.9 s2, E2): not the paid card\'s'); assert.equal(cardForMode('macgpt'), 'macgpt', 'other modes are not the paid card\'s');
  selectPaidCard(false);
  assert.equal(paidChoice(), null, 'another card clears it'); assert.equal(cardForMode('qwen-apple'), 'qwen-apple', 'and the mode is the hybrid\'s again');
  selectPaidCard(false); assert.equal(paidChoice(), null, 'clearing twice is harmless');
  // what he set this run comes back when he returns to the card
  selectPaidCard(true); const c = paidModels().find(m => m.provider === 'anthropic')!;
  setPaidChoice({ model: c.id, level: c.levels[0]!, maxOutput: 2048, tools: ['webSearch'] }); selectPaidCard(false); selectPaidCard(true);
  assert.deepEqual(paidChoice(), { model: c.id, level: c.levels[0], maxOutput: 2048, tools: ['webSearch'] }, 'the last settings this run');
  clean(); assert.equal(paidChoice(), null, 'a new run starts with nothing'); assert.equal(paidDraft().model, PAID_DEFAULT_MODEL);
});

/* ── P2: the accent ── */
proves({ ...C, id: 'v6887.s4.p2.the_rails_accent_is_the_paid_models_providers_while_it_is_chosen_and_returns', sourceRef: 'brainAccent.ts taiBrainAccent, paidAccent, accentOfCard, subscribeTaiBrain' }, () => {
  clean();
  assert.equal(taiBrainAccent('qwen-apple'), 'hybrid'); assert.equal(taiBrainAccent('apple-intelligence'), 'apple');
  let heard = 0; const off = subscribeTaiBrain(() => { heard++; });
  selectPaidCard(true);
  assert.equal(taiBrainAccent('qwen-apple'), 'gemini', 'Gemini by default (Hydrogen)'); assert.equal(heard, 1, 'the rail hears the card being chosen');
  assert.equal(taiBrainAccent('apple-intelligence'), 'gemini', 'the choice is this run\'s, whatever mode was saved');
  const c = paidModels().find(m => m.provider === 'anthropic')!;
  setPaidChoice({ model: c.id, level: c.defaultLevel, maxOutput: 1024 });
  assert.equal(taiBrainAccent('qwen-apple'), 'claude', 'a Claude model: Claude\'s accent'); assert.equal(paidAccent(), 'claude'); assert.equal(accentOfCard('paid-apple'), 'claude');
  setPaidChoice({ model: PAID_DEFAULT_MODEL, level: paidModelOf(PAID_DEFAULT_MODEL)!.defaultLevel, maxOutput: 1024 }); assert.equal(taiBrainAccent('qwen-apple'), 'gemini');
  selectPaidCard(false);
  assert.equal(taiBrainAccent('qwen-apple'), 'hybrid', 'another card: it returns'); assert.equal(taiBrainAccent('apple-intelligence'), 'apple');
  assert.ok(heard >= 4, 'and each change was heard'); off(); const n = heard; selectPaidCard(true); assert.equal(heard, n, 'unsubscribed');
  assert.equal(accentOfCard('qwen-apple'), 'hybrid'); assert.equal(accentOfCard('gemini-live-paid'), 'gemini');
  clean();
});

/* ── P4: the line-up and its defaults ── */
proves({ ...C, id: 'v6887.s4.p4.the_lineup_is_in_ty_s_order_and_each_provider_pill_picks_its_default', sourceRef: 'brains/paidChoice.ts PAID_LINEUP, PAID_DEFAULT_OF, paidModels, draftFor' }, () => {
  clean();
  const lineup = paidModels().filter(m => PAID_LINEUP.includes(m.id));   // v6.8.8.12 s1 (A4): a model wired in later is listed too
  assert.deepEqual(lineup.map(m => m.label), ['Gemini 4 Argon', 'Gemini 4 Carbon', 'Gemini 4 Hydrogen', 'Gemini 4 Neon', 'Claude Sonnet 5.5', 'Claude Opus 5.5', 'Claude Haiku 5.5', 'Claude Fable 5.2'], 'in order');
  assert.deepEqual(lineup.map(m => m.id), [...PAID_LINEUP]);
  assert.deepEqual({ ...PAID_DEFAULT_OF }, { gemini: 'gemini-4-hydrogen', anthropic: 'claude-sonnet-5-6' });   // v6.8.8.13 s2 (Ty's ruling, rule 19): was Sonnet 5.5
  const g = draftFor('gemini'), a = draftFor('anthropic');
  assert.equal(g.model, 'gemini-4-hydrogen'); assert.equal(a.model, 'claude-sonnet-5-6', 'switching provider to Claude picks Sonnet 5.6');
  // v6.8.8.7 s5 (U5, rule 19): each provider's pill starts at the lowest level its record allows, for a spoken answer (was: its record's default)
  assert.equal(g.level, 'low'); assert.equal(a.level, 'low', 'each at the lowest level its own record allows'); assert.equal(g.level, spokenLevel(paidModelOf(g.model)!)); assert.equal(a.level, spokenLevel(paidModelOf(a.model)!)); assert.notEqual(g.level, paidModelOf(g.model)!.defaultLevel, 'no longer the record\'s default (high)');
  assert.deepEqual([g.tools, a.tools], [[], []], 'no tool on by a new pick');
  assert.equal(a.maxOutput, Math.min(PAID_DEFAULT_OUTPUT, paidModelOf(a.model)!.maxOutput));
  assert.equal(draftFor('anthropic', { model: 'gemini-4-hydrogen', level: 'high', maxOutput: 2048 }).maxOutput, 2048, 'his output carries over to the other provider');
  assert.equal(draftFor('gemini', { model: 'x', level: 'x', maxOutput: 999_999 }).maxOutput, paidModelOf('gemini-4-hydrogen')!.maxOutput, 'but never past the record\'s cap');
  // another model's pill brings that model's own levels
  const opus = paidModelOf('claude-opus-5-5')!; assert.equal(opus.defaultLevel, 'medium'); assert.ok(opus.levels.includes('max'));
  for (const m of paidModels()) assert.ok(m.levels.includes(m.defaultLevel), `${m.id}: its default is among its levels`);
});

// v6.8.8.13 s2: the default moved to Sonnet 5.6; a model he chose himself stays chosen.
proves({ ...C, id: 'v68813.s2.paid.a_model_he_chose_is_kept_when_the_claude_default_moves', sourceRef: 'brains/paidChoice.ts selectPaidCard, paidDraft' }, () => {
  clean();
  choosePaidModel({ ...draftFor('anthropic'), model: 'claude-sonnet-5-5' });
  assert.equal(paidChoice()?.model, 'claude-sonnet-5-5'); selectPaidCard(false);
  assert.equal(paidChoice(), null); assert.equal(paidDraft().model, 'claude-sonnet-5-5', 'the card would start from it');
  selectPaidCard(true); assert.equal(paidChoice()?.model, 'claude-sonnet-5-5');
  clean();
});

/* ── P6: Zero-egress and the paid sources agree, both ways ── */
proves({ ...C, id: 'v6887.s4.p6.a_source_on_turns_zero_egress_off_and_zero_egress_on_turns_every_source_off_and_leaves_the_card', sourceRef: 'brains/paidSight.ts setPaidMaySee, setAllPaidSight, setZeroEgress; paidChoice.ts paidCardBlocked' }, () => {
  clean(); keys();
  // zero-egress off: a source on says nothing about it
  assert.deepEqual(setPaidMaySee('mail', true), { zeroEgressOff: false }); assert.deepEqual(loadPaidSight(), { mail: true });
  // zero-egress on, then a source on: zero-egress is turned off and the caller can say so
  saveCloudPrefs({ zeroEgress: true }); assert.equal(loadCloudPrefs().zeroEgress, true);
  assert.deepEqual(setPaidMaySee('notes', true), { zeroEgressOff: true }); assert.equal(loadCloudPrefs().zeroEgress, false, 'Zero-egress is off now');
  assert.deepEqual(loadPaidSight(), { mail: true, notes: true });
  assert.match(ZERO_EGRESS_OFF_LINE, /^Zero-egress is off now, because the paid brain may see this\.$/);
  // turning a source OFF while zero-egress is on does not touch it
  saveCloudPrefs({ zeroEgress: true }); assert.deepEqual(setPaidMaySee('notes', false), { zeroEgressOff: false }); assert.equal(loadCloudPrefs().zeroEgress, true);
  // every source on does the same
  assert.deepEqual(setAllPaidSight(true), { zeroEgressOff: true }); assert.equal(loadCloudPrefs().zeroEgress, false);
  assert.deepEqual(Object.keys(loadPaidSight()).sort(), PAID_SEEABLE.map(x => x.source).sort(), 'every source');
  assert.deepEqual(setAllPaidSight(false), { zeroEgressOff: false }); assert.deepEqual(loadPaidSight(), {});
  // zero-egress on: every source off, the paid card left, the earlier card's mode back
  setPaidMaySee('calendar', true); setPaidMaySee('memory', true); selectPaidCard(true); assert.equal(cardForMode('qwen-apple'), 'paid-apple');
  setZeroEgress(true);
  assert.equal(loadCloudPrefs().zeroEgress, true, 'it is on'); assert.deepEqual(loadPaidSight(), {}, 'every source is off'); assert.equal(paidChoice(), null, 'the paid card is left');
  assert.equal(cardForMode('qwen-apple'), 'qwen-apple', 'Apple + Private Cloud is selected');
  // and zero-egress off again brings nothing back
  setZeroEgress(false);
  assert.equal(loadCloudPrefs().zeroEgress, false); assert.deepEqual(loadPaidSight(), {}, 'the sources stay off'); assert.equal(paidChoice(), null, 'and the card stays left');
  // the paid card's reason while zero-egress is on
  assert.equal(paidCardBlocked({ zeroEgress: false }), null);
  const why = paidCardBlocked({ zeroEgress: true }); assert.ok(why && /Zero-egress is on/.test(why) && /nothing leaves this Mac/.test(why) && /Abilities/.test(why), 'a reason, naming where to turn it off');
  assert.equal(taiBrainAccent('qwen-apple'), 'hybrid');
  saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS }); clean(); assert.equal(localStorage.getItem(PAID_SIGHT_KEY), null);
});

/* ── P7: the model's own tools ── */
proves({ ...C, id: 'v6887.s4.p7.tool_toggles_come_from_the_record_all_off_and_a_tool_not_offered_is_refused', sourceRef: 'brains/paidChoice.ts paidToolOffers, setPaidChoice' }, () => {
  clean();
  const offers = (id: string) => paidToolOffers(paidModelOf(id)!).map(t => t.id);
  assert.deepEqual(offers('gemini-4-hydrogen'), ['googleSearch', 'urlContext', 'codeExecution', 'mapsGrounding']);
  assert.deepEqual(offers('claude-sonnet-5-5'), ['webSearch', 'urlContext', 'codeInterpreter']);
  for (const m of paidModels()) {
    const rec = m.hostedTools, got = paidToolOffers(m).map(t => t.id);
    assert.ok(got.every(t => rec.includes(t)), `${m.id}: only what its record lists`);
    assert.ok(!got.includes('computerUse'), `${m.id}: computer use is never offered`);
    assert.ok(!got.some(t => ['functions', 'fileSearchStore', 'mcp', 'toolSearch'].includes(t)), `${m.id}: nor what needs something he has not set up`);
    assert.ok(paidToolOffers(m).every(t => t.label.length > 0 && t.label !== t.id), `${m.id}: each toggle has words`);
  }
  assert.ok(paidModelOf('gemini-4-argon')!.hostedTools.includes('computerUse') && !offers('gemini-4-argon').includes('computerUse'), 'a record that lists computer use still does not get it offered');
  const h = paidModelOf('gemini-4-hydrogen')!, s = paidModelOf('claude-sonnet-5-5')!;
  setPaidChoice({ model: h.id, level: h.defaultLevel, maxOutput: 2048 }); assert.deepEqual(paidChoice()!.tools, [], 'all off by default');
  assert.deepEqual(draftFor('gemini').tools, []); assert.deepEqual(draftFor('anthropic').tools, []);
  setPaidChoice({ model: h.id, level: h.defaultLevel, maxOutput: 2048, tools: ['googleSearch', 'googleSearch', 'codeExecution'] }); assert.deepEqual(paidChoice()!.tools, ['googleSearch', 'codeExecution'], 'each once');
  assert.throws(() => setPaidChoice({ model: h.id, level: h.defaultLevel, maxOutput: 2048, tools: ['computerUse'] }), /does not offer Computer use|does not offer computerUse/, 'computer use is refused');
  assert.throws(() => setPaidChoice({ model: s.id, level: s.defaultLevel, maxOutput: 2048, tools: ['googleSearch'] }), /does not offer/, 'another provider\'s tool is refused');
  assert.throws(() => setPaidChoice({ model: s.id, level: s.defaultLevel, maxOutput: 2048, tools: ['webSearch', 'computerUse'] }), /does not offer/, 'one bad tool refuses the whole choice');
  assert.deepEqual(paidChoice()!.tools, ['googleSearch', 'codeExecution'], 'a refused choice leaves the earlier one');
  clean();
});

await provesAsync({ ...C, id: 'v6887.s4.p7.the_engines_get_the_flags_and_the_receipt_carries_what_was_on_and_used', sourceRef: 'brains/paidBrain.ts paidGenerate (hosted tools, receipt.tools)' }, async () => {
  clean(); keys();
  type GArgs = Record<string, unknown> & { onChunk?: (t: string) => void };
  const gemini = (usage: Record<string, unknown>, extra: Record<string, unknown> = {}) => { const calls: GArgs[] = []; return { calls, engine: (async (a: GArgs) => { calls.push(a); a.onChunk?.('It is raining.'); return { text: 'It is raining.', streamed: true, usage: { inputTokens: 100, outputTokens: 20, ...usage }, costUsd: 0.01, ...extra }; }) as never }; };
  const h = paidModelOf('gemini-4-hydrogen')!;
  // none on: no flag, and a receipt that says nothing of tools
  setPaidChoice({ model: h.id, level: h.defaultLevel, maxOutput: 2048 });
  const g0 = gemini({}); const l0 = await readStream(await paidGenerate(body(), undefined, { gemini: g0.engine }));
  assert.ok(!['googleSearch', 'urlContext', 'codeExecution', 'mapsGrounding'].some(t => t in g0.calls[0]!), 'no tool on: no tool sent'); assert.equal('tools' in (l0.find(l => l.type === 'metrics')!.paid as object), false, 'and no tools on the receipt');
  // two on: the engine gets exactly those two flags; the receipt says what was on, what ran and what the provider priced
  setPaidChoice({ model: h.id, level: h.defaultLevel, maxOutput: 2048, tools: ['googleSearch', 'codeExecution'] });
  const g1 = gemini({ googleSearchQueries: 2, possibleSearchUsd: 0.07 }, { codeExecution: [{}] }), receipts: PaidReceipt[] = [];
  const l1 = await readStream(await paidGenerate(body(), undefined, { gemini: g1.engine }, r => receipts.push(r)));
  const a = g1.calls[0]!; assert.equal(a.googleSearch, true); assert.equal(a.codeExecution, true); assert.ok(!('urlContext' in a) && !('mapsGrounding' in a) && !('computerUse' in a), 'only what he turned on');
  const rec = l1.find(l => l.type === 'metrics')!.paid as PaidReceipt;
  assert.deepEqual(rec.tools, { on: ['googleSearch', 'codeExecution'], used: [{ tool: 'googleSearch', count: 2 }, { tool: 'codeExecution', count: 1 }], usd: 0.07 }); assert.deepEqual(receipts[0]!.tools, rec.tools, 'the same receipt reaches the turn\'s record');
  // on but the model used none: said as none, $0
  const g2 = gemini({}); const l2 = await readStream(await paidGenerate(body(), undefined, { gemini: g2.engine }));
  assert.deepEqual((l2.find(l => l.type === 'metrics')!.paid as PaidReceipt).tools, { on: ['googleSearch', 'codeExecution'], used: [], usd: 0 });
  // Claude
  const s = paidModelOf('claude-sonnet-5-5')!; setPaidChoice({ model: s.id, level: s.defaultLevel, maxOutput: 2048, tools: ['webSearch'] });
  const cc: Array<{ opts: Record<string, any> }> = [];
  const claude = (async (_k: string, _m: unknown, opts: Record<string, any>, onChunk: (t: string) => void, _t: unknown, onUsage: (u: unknown) => void) => { cc.push({ opts }); opts.onToolEvent?.({ tool: 'web_search' }); opts.onToolEvent?.({ tool: 'web_search' }); onChunk('Light rain.'); onUsage({ inputTokens: 90, outputTokens: 30, cost: 0.02 }); }) as never;
  const l3 = await readStream(await paidGenerate(body(), undefined, { claude }));
  assert.equal(cc[0]!.opts.webSearch, true); assert.ok(!('urlContext' in cc[0]!.opts) && !('codeInterpreter' in cc[0]!.opts), 'only web search');
  assert.deepEqual((l3.find(l => l.type === 'metrics')!.paid as PaidReceipt).tools, { on: ['webSearch'], used: [{ tool: 'webSearch', count: 2 }], usd: serviceCost('anthropic.web_search', 2) ?? null }, 'two searches, at the price list\'s figure or Unknown');
  clean();
});

/* ── P8: her turn tools as the engine's client tools; the deep seat runs the call with the paid brain as the seat ── */
await provesAsync({ ...C, id: 'v6887.s4.p8.a_tool_call_ends_the_paid_turn_as_a_tool_stream_event_for_each_engine', sourceRef: 'brains/paidBrain.ts paidGenerate (body.tools → functionDeclarations / clientTools; StoppedForTool)' }, async () => {
  clean(); keys();
  const TOOLS = spineTools(), names = TOOLS.map(t => t.function.name);
  const h = paidModelOf('gemini-4-hydrogen')!; setPaidChoice({ model: h.id, level: h.defaultLevel, maxOutput: 2048 });
  type GArgs = Record<string, any>; const gc: GArgs[] = [];
  const gemini = (async (a: GArgs) => { gc.push(a); if (!a.functionDeclarations) { a.onChunk('Plain.'); return { text: 'Plain.', streamed: true, usage: { inputTokens: 5, outputTokens: 2 }, costUsd: 0.001 }; }
    a.onChunk('Let me check. '); await a.onFunctionCall('web', { action: 'search', query: 'lisbon weather' }); return { text: 'never reached', streamed: true }; }) as never;
  const none = await readStream(await paidGenerate(body(), undefined, { gemini }));
  assert.equal(gc[0]!.functionDeclarations, undefined, 'no turn tools: none sent'); assert.deepEqual(none.map(l => l.type), ['started', 'text', 'metrics', 'completed']);
  const lines = await readStream(await paidGenerate(body({ tools: TOOLS }), undefined, { gemini }));
  assert.deepEqual(gc[1]!.functionDeclarations.map((d: { name: string }) => d.name), names, 'her tools, by name'); assert.ok(gc[1]!.functionDeclarations.every((d: Record<string, unknown>) => d.description && d.parameters), 'with their descriptions and parameters');
  assert.equal(typeof gc[1]!.onFunctionCall, 'function');
  assert.deepEqual(lines.map(l => l.type), ['started', 'text', 'tool', 'metrics', 'completed'], 'the call is a `tool` event, then the turn ends');
  const tool = lines.find(l => l.type === 'tool')!; assert.equal(tool.name, 'web'); assert.deepEqual(JSON.parse(String(tool.arguments)), { action: 'search', query: 'lisbon weather' }); assert.ok(String(tool.id).length > 0);
  assert.equal((lines.find(l => l.type === 'completed')!.metrics as { finishReason: string }).finishReason, 'tool_calls'); assert.equal(gc[1]!.signal.aborted, true, 'the engine was stopped at the call: no second round inside it');
  assert.ok(!lines.some(l => l.type === 'error'), 'a call and no more words is no error');
  assert.equal(paidSpend().turns, 2, 'both paid calls are noted');
  // v6.8.8.8 s7 (O2, rule 19): a model that makes several calls in one answer: each is sent, in its order (it was: only the first); the abort still ends the turn
  const two = (async (a: GArgs) => { try { await a.onFunctionCall('web', { action: 'search', query: 'one' }); } catch { /* stopped */ } await a.onFunctionCall('memory', { action: 'remember', fact: 'two' }); return { text: '', streamed: true }; }) as never;
  const l2 = await readStream(await paidGenerate(body({ tools: TOOLS }), undefined, { gemini: two })); assert.deepEqual(l2.filter(l => l.type === 'tool').map(l => [l.id, l.name]), [['call_req-1', 'web'], ['call_req-1_2', 'memory']], 'both calls are sent, in order (O2)'); assert.equal((l2.find(l => l.type === 'completed')!.metrics as { finishReason: string }).finishReason, 'tool_calls');
  // Claude
  const s = paidModelOf('claude-sonnet-5-5')!; setPaidChoice({ model: s.id, level: s.defaultLevel, maxOutput: 2048 });
  const cc: Array<Record<string, any>> = [];
  const claude = (async (_k: string, _m: unknown, opts: Record<string, any>, onChunk: (t: string) => void) => { cc.push(opts); if (opts.clientTools) { onChunk('One moment. '); await opts.onClientTool('calendar', { action: 'read', from: '2026-01-05', to: '2026-01-06' }); } else onChunk('Plain.'); }) as never;
  await readStream(await paidGenerate(body(), undefined, { claude })); assert.equal(cc[0]!.clientTools, undefined);
  const cl = await readStream(await paidGenerate(body({ tools: TOOLS }), undefined, { claude }));
  assert.deepEqual(cc[1]!.clientTools.map((d: { name: string }) => d.name), names); assert.ok(cc[1]!.maxToolRounds >= 1);
  assert.deepEqual(cl.map(l => l.type), ['started', 'text', 'tool', 'metrics', 'completed']); assert.equal(cl.find(l => l.type === 'tool')!.name, 'calendar');
  // Stop is still Stop, not a tool call
  const ac = new AbortController(); const stopped = (async (_k: string, _m: unknown, opts: Record<string, any>) => { ac.abort(); await opts.onClientTool('web', {}); }) as never;
  const sl = await readStream(await paidGenerate(body({ tools: TOOLS }), ac.signal, { claude: stopped })); assert.equal(sl.at(-1)!.type, 'cancelled'); assert.ok(!sl.some(l => l.type === 'completed'));
  clean();
});

await provesAsync({ ...C, id: 'v6887.s4.p8.the_deep_seat_runs_the_paid_brains_call_with_the_paid_responder_as_the_seat', sourceRef: 'brains/deepSeat.ts askPaid (turnTools, runDeepTool seat: d.paid); qwenResponder.ts turnTools for paid' }, async () => {
  clean(); keys();
  const h = paidModelOf('gemini-4-hydrogen')!; setPaidChoice({ model: h.id, level: h.defaultLevel, maxOutput: 2048 });
  const sawTools: boolean[] = [];
  const engine = (async (a: Record<string, any>) => { sawTools.push(!!a.functionDeclarations);
    if (a.functionDeclarations) { await a.onFunctionCall('web', { action: 'search', query: 'lisbon weather' }); return { text: '', streamed: true }; }
    a.onChunk('Plain answer.'); return { text: 'Plain answer.', streamed: true, usage: { inputTokens: 8, outputTokens: 3 }, costUsd: 0.002 }; }) as never;
  const paid = createQwenResponder({ fetchImpl: (async () => new Response('{}', { status: 404 })) as typeof fetch, transport: 'paid', pollMs: 1,
    paid: { generate: ((b: never, s?: AbortSignal, r?: (x: PaidReceipt) => void) => paidGenerate(b, s, { gemini: engine }, r)) as never, readiness: () => ({ ready: true, model: h }) } });
  await paid.prepare!(new AbortController().signal);
  const other = (name: string): TaiResponder => ({ source: 'qwen-local', label: name, streaming: true, model: { requested: name, resolved: name }, async availability() { return { available: true }; }, async prepare() {}, async close() {}, async respond() { throw new Error(`${name} must not be asked`); } });
  const runs: Array<{ text: string; words: string; calls: unknown[]; seat: unknown }> = [];
  const mk = (tools: boolean) => createDeepSeat({ pcc: other('pcc'), qwen: other('qwen'), cloudPro: other('pro'), apple: other('apple'), paid, tools: () => tools,
    paidState: () => ({ chosen: true, name: h.label, ready: true, withheld: null }), setting: () => 'pcc', preference: () => 'automatic', fallback: () => 'cloud-pro-ask', limit: async () => null, cloudAllowed: () => true,
    runTool: (async (o: { text: string; words: string; calls: unknown[]; seat: unknown }) => { runs.push(o); return 'It is raining in Lisbon.'; }) as never } as never);
  const ask = async (seat: TaiResponder, extra: Partial<TaiResponderContext> = {}) => { const routes: Array<Record<string, unknown>> = []; const out = await seat.respond('Is it raining in Lisbon?', { turnIndex: 1, sessionId: 'p8-conv', onRoute: r => routes.push(r as never), onText: () => {}, ...extra } as TaiResponderContext); return { out, routes }; };
  const on = mk(true); await on.prepare!(new AbortController().signal);
  const t = await ask(on);
  assert.equal(runs.length, 1, 'the call was run once'); assert.equal(runs[0]!.seat, paid, 'with the paid responder as the seat (it writes the answer from the result)');
  assert.deepEqual(runs[0]!.calls, [{ id: (runs[0]!.calls[0] as { id: string }).id, name: 'web', arguments: '{"action":"search","query":"lisbon weather"}' }]); assert.equal(runs[0]!.text, 'Is it raining in Lisbon?');
  assert.match(t.out, /It is raining in Lisbon\.$/); assert.ok(t.routes.some(r => r.deepBrain === 'paid'), 'the paid brain answered');
  assert.deepEqual(sawTools, [true], 'the engine was given her tools');
  // not on a turn LocAI already read something for, and not with the setting off
  runs.length = 0; sawTools.length = 0;
  const hr = await ask(on, { hostRead: 'A page LocAI read.' } as never); assert.equal(runs.length, 0); assert.deepEqual(sawTools, [false], 'a turn with a host read gets no tools'); assert.equal(hr.out.endsWith('Plain answer.'), true);
  sawTools.length = 0; const off = mk(false); await off.prepare!(new AbortController().signal); await ask(off); assert.equal(runs.length, 0, 'tools off: nothing is run'); assert.deepEqual(sawTools, [false]);
  // its calls are paid calls of this conversation
  assert.ok(paidSpendOfConversation('p8-conv'), 'the conversation id went with the paid call');
  clean();
});

/* ── P9: what a conversation cost ── */
const row = (o: Partial<PaidSpendRow>): PaidSpendRow => ({ at: 1_760_000_000_000, run: 'r', conversation: 'c1', model: 'gemini-4-hydrogen', usd: 0.01, what: 'answer', ...o });
proves({ ...C, id: 'v6887.s4.p9.a_conversation_a_paid_model_answered_in_has_its_dollars_never_zero_and_others_are_untouched', sourceRef: 'brains/paidSpend.ts conversationSpendBlock, noteSpend, paidSpendOfConversation; transcriptStore.ts taiTranscriptRecord' }, () => {
  clean();
  const base = { kind: 'local-zero', estimateUsd: null as number | null, confidence: 'local-zero', source: 'Apple on this Mac' };
  // pure, over given rows
  const rows = [row({ usd: 0.0125 }), row({ usd: 0.0075, what: 'query' }), row({ conversation: 'c2', usd: 9 })];
  const b = conversationSpendBlock('c1', base, rows);
  assert.equal(b.kind, 'paid-turns'); assert.equal(b.estimateUsd, 0.02, 'the two paid calls of c1, summed'); assert.equal(b.confidence, 'derived');
  assert.match(b.source, /Paid deep brain on your own key \(gemini-4-hydrogen\): 2 paid calls, \$0\.02/); assert.match(b.source, /Apple on this Mac and its private cloud cost nothing/);
  assert.notEqual(b.kind, 'local-zero'); assert.notEqual(b.confidence, 'local-zero');
  const u = conversationSpendBlock('c1', base, [row({ usd: 0.03 }), row({ usd: null }), row({ model: 'claude-sonnet-5-5', usd: 0.02 })]);
  assert.equal(u.confidence, 'unknown', 'a call with no price: unknown, never priced at zero'); assert.equal(u.estimateUsd, 0.05, 'the priced ones summed'); assert.match(u.source, /1 without a price, so the total may be more/); assert.match(u.source, /gemini-4-hydrogen, claude-sonnet-5-5/);
  const only = conversationSpendBlock('c1', base, [row({ usd: null })]); assert.equal(only.kind, 'paid-turns'); assert.equal(only.confidence, 'unknown'); assert.equal(only.estimateUsd, 0);
  const untouched = conversationSpendBlock('c3', base, rows); assert.equal(untouched, base, 'no paid row for it: the block unchanged (the same object)');
  assert.equal(conversationSpendBlock('c1', base, []), base);
  assert.equal(base.kind, 'local-zero', 'the input is not changed');
  // the rows kept on this Mac, and the transcript record
  const at = 1_760_000_000_000;
  noteSpend(0.04, { conversation: 'p9-paid', model: 'gemini-4-hydrogen', what: 'answer', at }); noteSpend(0.01, { conversation: 'p9-paid', model: 'gemini-4-hydrogen', what: 'query', at: at + 1 }); noteSpend(0.5, { conversation: 'p9-other', model: 'claude-sonnet-5-5', what: 'answer', at });
  assert.deepEqual(paidSpendRows().map(r => [r.conversation, r.usd]), [['p9-paid', 0.04], ['p9-paid', 0.01], ['p9-other', 0.5]]);
  const c = paidSpendOfConversation('p9-paid')!; assert.deepEqual([c.turns, c.unpriced, c.models], [2, 0, ['gemini-4-hydrogen']]); assert.ok(Math.abs(c.usd - 0.05) < 1e-9); assert.equal(paidSpendOfConversation('nobody'), null);
  const paidSession = newTaiSession({ sessionId: 'p9-paid', mode: 'qwen-apple', at, epoch: 1 }), quietSession = newTaiSession({ sessionId: 'p9-quiet', mode: 'qwen-apple', at, epoch: 1 });
  assert.equal(paidSession.spend.kind, 'local-zero', 'the session itself starts as local-zero');
  const rec = taiTranscriptRecord(paidSession, at + 5).session.spend;
  assert.equal(rec.kind, 'paid-turns', 'the saved record says a paid model answered'); assert.equal(rec.estimateUsd, 0.05); assert.equal(rec.confidence, 'derived'); assert.notEqual(rec.confidence, 'local-zero');
  assert.deepEqual(taiTranscriptRecord(quietSession, at + 5).session.spend, quietSession.spend, 'a conversation with no paid row is saved as it was');
  noteSpend(null, { conversation: 'p9-paid', model: 'gemini-4-hydrogen', what: 'answer', at: at + 2 });
  assert.equal(taiTranscriptRecord(paidSession, at + 6).session.spend.confidence, 'unknown', 'a later call with no price makes the record unknown');
  // a call is a row: paidGenerate notes its own with the conversation
  clean();
});

/* ── P10: when the writer is asked, and what it does to a conversation's calls ── */
proves({ ...C, id: 'v6887.s4.p10.the_writer_is_asked_only_for_a_fresh_turn_her_offer_or_just_after_a_search', sourceRef: 'browser/queryWriter.ts writerAsked' }, () => {
  const bools = [false, true];
  for (const fresh of bools) for (const herOffered of bools) for (const afterSearch of bools) assert.equal(writerAsked({ fresh, herOffered, afterSearch }), fresh || herOffered || afterSearch, JSON.stringify({ fresh, herOffered, afterSearch }));
  assert.equal(writerAsked({ fresh: false, herOffered: false, afterSearch: false }), false, 'a deep turn after any other reply asks no writer');
  assert.equal(writerAsked({ fresh: true, herOffered: false, afterSearch: false }), true); assert.equal(writerAsked({ fresh: false, herOffered: true, afterSearch: false }), true); assert.equal(writerAsked({ fresh: false, herOffered: false, afterSearch: true }), true);
  assert.equal(writerAsked.length, 1, 'it takes the three facts only: her ending with a question is not one of them');
});

proves({ ...C, id: 'v6887.s4.p10.a_made_up_ten_turn_conversation_asks_the_writer_four_times_not_seven_and_costs_14_calls_not_17', sourceRef: 'browser/queryWriter.ts writerAsked over a scripted conversation; the writer chain asks the deep brain first' }, () => {
  // Her replies, as the conversation went: did it end with a question, did its turn want the web and get none (route.webWanted),
  // and did a search run for it (route.lookup, not a follow-up).
  interface Reply { endsWithQuestion: boolean; webWanted?: boolean; searched?: boolean }
  const turns: Array<{ n: number; said: string; fresh: boolean; reply: Reply; note: string }> = [
    { n: 1, said: 'Who are you?', fresh: false, reply: { endsWithQuestion: true }, note: 'deep; her reply ends with a question' },
    { n: 2, said: 'Tell me about oolong tea', fresh: false, reply: { endsWithQuestion: true }, note: 'deep; ends with a question' },
    { n: 3, said: "What's the weather in Durham today?", fresh: true, reply: { endsWithQuestion: true, webWanted: true }, note: 'fresh; web pages are off, so webWanted; she offers' },
    { n: 4, said: 'Yes, please', fresh: false, reply: { endsWithQuestion: false, webWanted: true }, note: 'his yes to her offer (pages still off: she says so, asks nothing)' },
    { n: 5, said: "Thanks. What's 17 times 23?", fresh: false, reply: { endsWithQuestion: true }, note: 'deep; ends with a question' },
    { n: 6, said: 'Remember my sister is Marigold', fresh: false, reply: { endsWithQuestion: false }, note: 'deep; no question' },
    { n: 7, said: "What's the latest Gemini model?", fresh: true, reply: { endsWithQuestion: false, searched: true }, note: 'fresh; the search ran and answered' },
    { n: 8, said: 'And the one before it?', fresh: false, reply: { endsWithQuestion: false }, note: 'right after the search; answered from the pages already read' },
    { n: 9, said: 'Sounds good. Any tips for sleep?', fresh: false, reply: { endsWithQuestion: true }, note: 'deep; ends with a question' },
    { n: 10, said: "No, that's all", fresh: false, reply: { endsWithQuestion: false }, note: 'deep' },
  ];
  const state = (i: number) => { const prev = i > 0 ? turns[i - 1]!.reply : null;
    const herEndedWithQuestion = !!prev?.endsWithQuestion, herOffered = herEndedWithQuestion && prev?.webWanted === true, afterSearch = !!prev?.searched;
    return { fresh: turns[i]!.fresh, herEndedWithQuestion, herOffered, afterSearch }; };
  const old = (s: ReturnType<typeof state>) => s.fresh || s.herEndedWithQuestion || s.afterSearch;   // before Gate P: any reply of hers that ended with a question
  const rows = turns.map((t, i) => { const s = state(i); return { n: t.n, ...s, oldAsked: old(s), newAsked: writerAsked({ fresh: s.fresh, herOffered: s.herOffered, afterSearch: s.afterSearch }) }; });
  const oldWriter = rows.filter(r => r.oldAsked).length, newWriter = rows.filter(r => r.newAsked).length;
  // every deep turn is one answer call; the writer chain asks the deep brain first (the private cloud, or the paid brain when it is chosen), so each asked writer is one more call on it
  const answers = turns.length, pccBefore = answers + oldWriter, pccAfter = answers + newWriter, paidBefore = answers + oldWriter, paidAfter = answers + newWriter;
  console.log(`P10 per turn (n: fresh, herEndedWithQuestion, herOffered, afterSearch -> writer asked old / new)\n${rows.map(r => `  ${String(r.n).padStart(2)}: ${[r.fresh, r.herEndedWithQuestion, r.herOffered, r.afterSearch].map(x => (x ? 'Y' : '.')).join(' ')} -> ${r.oldAsked ? 'asked' : '-----'} / ${r.newAsked ? 'asked' : '-----'}  ${turns[r.n - 1]!.said}`).join('\n')}`);
  console.log(`P10 writer calls over the ten turns: before ${oldWriter}, after ${newWriter}`);
  console.log(`P10 private cloud calls per conversation (${answers} answers + writer): before ${pccBefore}, after ${pccAfter}`);
  console.log(`P10 paid brain calls per conversation (${answers} answers + writer, the chain asks it first): before ${paidBefore}, after ${paidAfter}`);
  assert.deepEqual(rows.filter(r => r.oldAsked).map(r => r.n), [2, 3, 4, 6, 7, 8, 10]); assert.equal(oldWriter, 7, 'under the old rule: every reply of hers that ended with a question, and fresh and after-search turns');
  assert.deepEqual(rows.filter(r => r.newAsked).map(r => r.n), [3, 4, 7, 8]); assert.equal(newWriter, 4, 'under the new rule: the two fresh turns, his yes to her offer, the turn after the search');
  assert.deepEqual(rows.filter(r => r.herEndedWithQuestion && !r.herOffered && r.newAsked === false).map(r => r.n), [2, 6, 10], 'three questions of hers that offered nothing no longer ask the writer');
  assert.deepEqual([pccBefore, pccAfter], [17, 14]); assert.deepEqual([paidBefore, paidAfter], [17, 14]);
  assert.equal(rows.filter(r => r.herOffered).map(r => r.n).join(), '4', 'only her offer on turn 3 counts as an offer');
});

finishEvidenceSuite('v6.8.8.7 s4 Gate P: the paid brain (card and choice, accent, line-up, Zero-egress, tools, turn tools, spend, writer)');
