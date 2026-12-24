// v6.8.8.13 session 3, Gate 0.2 (wire, house rule 22): Mac TIA is metered, never limited, so the hosted tools she asks for are on
// the request that leaves. Real here: browser/computerUse.ts runWebErrand with browser/computerUseDriver.ts, brains/paidBrain.ts
// (paidBudget, paidGenerate), anthropic.ts sendClaudeMessage, geminiTurn.ts with geminiInteractionsEngine.ts, and the real
// inferenceBroker, so every claim is read off the body handed to global `fetch`. Stand-ins: `fetch` (scripted replies) and, for the
// errand, BrowserOps (one made-up page). Made-up keys and site; in-memory storage; no network, no model. $0.
// Proves: a Claude errand's request carries browser_toolset_20260801 with max_tokens above 8192 and the errand runs its call; a
// Claude and a Gemini paid turn with "Run code" on send the code tool and with it off do not; a Gemini errand's request carries
// computer_use (on Argon, a model whose record lists it); the broker's rule for other surfaces is unchanged: a $1 advisory budget
// still withholds the toolset, and a hard budget still withholds or refuses it.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { runWebErrand, BROWSER_TOOLSET_CONFIGS } from '../../src/utils/tai/browser/computerUse';
import { type BrowserOps, type Observation } from '../../src/utils/tai/browser/computerUseDriver';
import { sendClaudeMessage, resetBetweenToolsLock } from '../../src/utils/anthropic';
import { paidGenerate, paidDraft, draftFor, setPaidChoice, setPaidKeysForTests, resetPaidBrainForTests, paidBudget, saveGeminiKeyTier } from '../../src/utils/tai/brains/paidBrain';
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
import { setBrowserUse } from '../../src/utils/tai/browser/browserUsePrefs';
import { saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import type { BudgetRef } from '../../src/utils/inferenceBroker';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};

const C = { claim: undefined as never, evidence: ['wire-request', 'production-callsite'] as ['wire-request', 'production-callsite'] };
const SITE = 'https://example-harbor.test';
const clean = () => { localStorage.clear(); saveCloudPrefs({ zeroEgress: false }); resetPaidBrainForTests(); setPaidBrainAllowed(true); setPaidKeysForTests(() => 'made-up-key'); };
const sse = (events: unknown[]) => new Response(events.map(e => `data: ${JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });
const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });

/** Every provider request's parsed body, with `fetch` answering from `reply(n)`. Anything else LocAI asks of this Mac is a 404. */
async function onWire<T>(reply: (n: number) => Response, run: () => Promise<T>): Promise<{ bodies: any[]; out: T }> {
  const original = globalThis.fetch, bodies: any[] = [];
  globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
    if (!/\/messages|interactions/.test(String(url)) || !init?.body) return new Response('{}', { status: 404 });
    bodies.push(JSON.parse(String(init.body))); return reply(bodies.length - 1);
  }) as typeof fetch;
  try { return { bodies, out: await run() }; } finally { globalThis.fetch = original; }
}

/* ── replies ── */
const claudeDone = () => sse([{ type: 'message_start', message: { usage: { input_tokens: 150 } } }, { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
  { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'It opens at nine.' } }, { type: 'content_block_stop', index: 0 },
  { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 5 } }, { type: 'message_stop' }]);
const claudeReads = () => sse([{ type: 'message_start', message: { usage: { input_tokens: 100 } } }, { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'tu_1', name: 'read_page', input: {}, toolset_name: 'browser' } },
  { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '{"filter":"all"}' } }, { type: 'content_block_stop', index: 0 },
  { type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 20 } }, { type: 'message_stop' }]);
const geminiSse = () => sse([{ event_type: 'interaction.created', interaction: { id: 'int-1', model: 'gemini-4-hydrogen', status: 'in_progress' } }, { event_type: 'step.start', index: 0, step: { type: 'model_output' } },
  { event_type: 'step.delta', index: 0, delta: { type: 'text', text: 'Done.' } }, { event_type: 'step.stop', index: 0 },
  { event_type: 'interaction.completed', interaction: { id: 'int-1', model: 'gemini-4-hydrogen', status: 'completed', usage: { total_input_tokens: 100, total_output_tokens: 10 } } }]);
const geminiJson = () => json({ id: 'int-2', status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: 'It opens at nine.' }] }], usage: { total_input_tokens: 100, total_output_tokens: 10 } });

/* ── one made-up page ── */
const observation: Observation = { observationId: 'obs-1', url: `${SITE}/`, title: 'Harbor', elements: [] };
const ops = (calls: string[]): BrowserOps => ({
  open: async url => { calls.push('open'); return { url, title: 'Harbor' }; }, navigate: async url => ({ url, title: 'Harbor' }), back: async () => ({ url: SITE, title: 'Harbor' }),
  observe: async () => { calls.push('observe'); return observation; }, extract: async () => ({ text: 'Open 9 to 5.' }), act: async () => { calls.push('act'); },
  snapshot: async () => ({ mimeType: 'image/png', data: 'AAAA', width: 640, height: 445 }), show: async () => undefined, wait: async () => undefined,
});

/* ── (a) the Claude errand ── */
await provesAsync({ ...C, id: 'v68813.s3.tools.a_claude_web_errand_sends_the_browser_toolset_with_a_models_own_output_cap_and_runs', sourceRef: 'browser/computerUse.ts runWebErrand; brains/paidBrain.ts paidBudget; inferenceBroker.ts hostedToolsPermitted' }, async () => {
  clean(); resetBetweenToolsLock(); setPaidChoice(draftFor('anthropic')); setBrowserUse(true);
  assert.equal(draftFor('anthropic').model, 'claude-sonnet-5-6');
  const calls: string[] = [];
  const { bodies, out } = await onWire(n => (n === 0 ? claudeReads() : claudeDone()), () => runWebErrand({ goal: 'opening hours', url: SITE }, {}, { ops: () => ops(calls), activeTab: async () => null }));
  assert.equal(bodies.length, 2, 'the call was run and its result went back');
  for (const b of bodies) {
    const entry = (b.tools ?? []).find((t: any) => t.type === 'browser_toolset_20260801');
    assert.ok(entry, `the toolset is on the request: ${JSON.stringify(b.tools)}`);
    assert.deepEqual(entry.configs, BROWSER_TOOLSET_CONFIGS);
    assert.ok(b.max_tokens > 8192, `max_tokens ${b.max_tokens}`);
  }
  assert.equal(bodies[0].model, 'claude-sonnet-5-6');
  const result = bodies[1].messages.at(-1).content.find((x: any) => x.type === 'tool_result');
  assert.equal(result.tool_use_id, 'tu_1'); assert.match(JSON.stringify(result.content), /Page: Harbor/, 'the made-up page was read');
  assert.deepEqual([out.ok, out.state, out.provider], [true, 'done', 'anthropic']); assert.match(out.said, /opens at nine/); assert.ok(calls.includes('open'));
});

/* ── (b) and (c) a paid turn's own tools ── */
async function paidTurn(model: 'anthropic' | 'gemini', tools: string[]) {
  clean(); resetBetweenToolsLock(); saveGeminiKeyTier(true); setPaidChoice({ ...draftFor(model), tools });   // his word that the Gemini key is paid: Hydrogen has a free tier too
  return onWire(() => (model === 'anthropic' ? claudeDone() : geminiSse()), async () => {
    const res = await paidGenerate({ requestId: `req-${model}-${tools.length}`, messages: [{ role: 'system', content: 'You are TIA.' }, { role: 'user', content: 'Work this out.' }] });
    return (await res.text()).split('\n').filter(Boolean).map(l => JSON.parse(l) as { type: string });
  });
}
const codeOn = (bodies: any[]) => (bodies[0].tools ?? []).some((t: any) => t.type === 'code_execution_20260521' || t.type === 'code_execution');

await provesAsync({ ...C, id: 'v68813.s3.tools.a_paid_claude_turn_sends_run_code_only_when_it_is_on', sourceRef: 'brains/paidBrain.ts paidGenerate; anthropic.ts sendClaudeMessage codeInterpreter' }, async () => {
  const on = await paidTurn('anthropic', ['codeInterpreter']);
  assert.deepEqual((on.bodies[0].tools ?? []).filter((t: any) => /^code_execution/.test(t.type)), [{ type: 'code_execution_20260521', name: 'code_execution' }], JSON.stringify(on.bodies[0].tools));
  assert.ok(on.out.some(l => l.type === 'completed'), JSON.stringify(on.out));
  const off = await paidTurn('anthropic', []);
  assert.equal(codeOn(off.bodies), false, JSON.stringify(off.bodies[0].tools));
});

await provesAsync({ ...C, id: 'v68813.s3.tools.a_paid_gemini_turn_sends_run_code_only_when_it_is_on', sourceRef: 'brains/paidBrain.ts paidGenerate; geminiTurn.ts; geminiInteractionsEngine.ts tools.codeExecution' }, async () => {
  const on = await paidTurn('gemini', ['codeExecution']);
  assert.equal(on.bodies[0].model, 'gemini-4-hydrogen');
  assert.equal(codeOn(on.bodies), true, JSON.stringify(on.bodies[0].tools));
  assert.ok(on.out.some(l => l.type === 'completed'), JSON.stringify(on.out));
  const off = await paidTurn('gemini', []);
  assert.equal(codeOn(off.bodies), false, JSON.stringify(off.bodies[0].tools));
});

await provesAsync({ ...C, id: 'v68813.s3.tools.a_gemini_web_errand_sends_computer_use_on_a_model_that_lists_it', sourceRef: 'browser/computerUse.ts runWebErrand (gemini); geminiTurn.ts computerUse' }, async () => {
  clean(); setBrowserUse(true); setPaidChoice({ ...paidDraft(), model: 'gemini-4-argon', level: 'low', tools: [] });
  const { bodies, out } = await onWire(() => geminiJson(), () => runWebErrand({ goal: 'opening hours', url: SITE }, {}, { ops: () => ops([]), activeTab: async () => null }));
  assert.equal(bodies.length, 1, out.said);
  assert.deepEqual((bodies[0].tools ?? []).filter((t: any) => t.type === 'computer_use'), [{ type: 'computer_use', environment: 'browser', enable_prompt_injection_detection: true }], JSON.stringify(bodies[0].tools));
  assert.deepEqual([out.ok, out.state, out.provider], [true, 'done', 'gemini']);
});

/* ── (d) the broker's rule for everything else ── */
async function claudeToolRequest(budget: BudgetRef) {
  resetBetweenToolsLock(); let error: unknown;
  const { bodies } = await onWire(() => claudeDone(), () => sendClaudeMessage('made-up-key', [{ role: 'user', content: 'hi' }], { model: 'claude-sonnet-5-6', systemPrompt: '', maxTokens: 2000, temperature: 1, thinkingMode: 'adaptive', browserUse: true,
    trace: { actionId: `guard-${budget.id}`, surface: 'v68813-s3-guard', budget } }, () => undefined, () => undefined, () => undefined).catch(e => { error = e; }));
  return { bodies, error };
}
const toolsetSent = (bodies: any[]) => bodies.some(b => (b.tools ?? []).some((t: any) => t.type === 'browser_toolset_20260801'));

await provesAsync({ ...C, id: 'v68813.s3.tools.another_surfaces_advisory_or_hard_budget_still_withholds_or_refuses_the_toolset', sourceRef: 'inferenceBroker.ts inferenceFetch hostedToolsPermitted' }, async () => {
  clean();
  const advisory = await claudeToolRequest({ id: 'guard-advisory', ceilingUsd: 1, mode: 'advisory' });
  assert.equal(advisory.bodies.length, 1, String(advisory.error)); assert.equal(toolsetSent(advisory.bodies), false, 'a $1 advisory budget that says nothing about hosted tools');
  for (const budget of [{ id: 'hub:guard-hard', ceilingUsd: 100, mode: 'hard' }, { id: 'roundtable:guard-hard', ceilingUsd: 0.000001, mode: 'hard' }] as BudgetRef[]) {
    const hard = await claudeToolRequest(budget);
    assert.equal(toolsetSent(hard.bodies), false, `${budget.id}: the toolset never leaves`);
    assert.ok(hard.bodies.length === 1 || hard.error, `${budget.id}: sent without it, or refused`);
  }
  // and TIA's own record, the one change: it permits the tool and refuses nothing
  const own = await claudeToolRequest(paidBudget('tia-paid:guard'));
  assert.equal(toolsetSent(own.bodies), true, String(own.error));
});

finishEvidenceSuite('v6.8.8.13 s3 Gate 0.2: TIA\'s hosted tools are on the wire');
