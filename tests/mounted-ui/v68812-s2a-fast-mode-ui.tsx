// v6.8.8.12 session 2A, Gate A2 mounted: the fast-mode switch where he can turn it on (the Hub seat, both Interact rails,
// TIA's paid settings): offered only where the exact model has it, a reason in words where it does not, gone for providers
// with no such thing, cleared when the model changes; and the new-job page's planning estimate doubling for a fast lead.
// Real components (react-dom) on the real job store and paid choice; made-up keys, no provider call, $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { RoleModelControls } from '../../src/components/HubRoleControls';
import { ChatConfigPanel, type ChatConfig } from '../../src/components/ChatConfigPanel';
import { GeminiChatConfigPanel, type GeminiChatConfig } from '../../src/components/GeminiChatConfigPanel';
import { TaiPaidCloudSettings } from '../../src/components/TaiPaidCloudSettings';
import { ensureJobsLoaded, setJobs, getJobs, subscribeJobs } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { paidChoice, paidModelOf, setPaidChoice, setPaidKeysForTests, resetPaidBrainForTests } from '../../src/utils/tai/brains/paidBrain';
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
import { connections, role } from '../support/fixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const proto = Object.getPrototypeOf(document.createElement('div')) as Record<string, unknown>;
proto.scrollIntoView = () => {};
proto.getBoundingClientRect = () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 });
console.warn = () => {};
let outside = 0;
globalThis.fetch = (async (input: unknown) => {
  if (String(input).replace(/^\/launcher/, '') !== String(input)) return new Response(JSON.stringify({ ok: true, roots: [] }), { headers: { 'content-type': 'application/json' } });
  outside++; throw new Error('a switch reaches no provider');
}) as typeof fetch;

const C = { claim: undefined as never, evidence: 'production-mount' as const };
const tick = () => act(async () => { await new Promise(r => setTimeout(r, 0)); });
const waitFor = async (cond: () => unknown, label: string) => { for (let i = 0; i < 400 && !cond(); i++) await act(async () => { await new Promise(r => setTimeout(r, 2)); }); assert.ok(cond(), label); };
const $ = <T extends Element = HTMLElement>(from: ParentNode, sel: string) => from.querySelector(sel) as T | null;
const props = (el: Element) => (el as unknown as Record<string, Record<string, (e: unknown) => void>>)[Object.keys(el).find(k => k.startsWith('__reactProps$'))!];
const click = async (el: Element | null, what: string) => { assert.ok(el, what); await act(async () => { props(el).onClick({ stopPropagation() {}, preventDefault() {} }); }); await tick(); };
const mount = async (el: React.ReactElement) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(el)); await tick();
  return { host, render: async (e: React.ReactElement) => { await act(async () => root.render(e)); await tick(); }, async close() { await act(async () => root.unmount()); host.remove(); } };
};
const state = (h: ParentNode) => $(h, '[data-fast-mode]')?.getAttribute('data-fast-mode') ?? null;
const sw = (h: ParentNode) => $<HTMLButtonElement>(h, '[data-fast-mode] [role="switch"]');

/* ── the Hub seat, and the estimate on the new-job page ── */
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
const CONNECTIONS = [...(connections as unknown as Array<{ id: string }>), { id: 'openai', credentialPresent: true, configComplete: true, configValues: {} }];
const CATALOGS = { anthropic: [{ id: 'claude-opus-5-5' }, { id: 'claude-opus-5-6' }, { id: 'claude-sonnet-5-5' }], gpt: [{ id: 'gpt-6.1-sol' }], gemini: [{ id: 'gemini-3.5-flash' }], kimi: [{ id: 'kimi-k3' }] };
const engine = { onSpend: () => {}, getConnections: () => CONNECTIONS, runTurn: async () => { throw new Error('nothing runs here'); } };

function Seat() {
  const [, set] = useState(0);
  React.useEffect(() => subscribeJobs(() => set(n => n + 1)), []);
  const job = getJobs()[0], lead = job?.roles.find(r => r.kind === 'lead');
  return <div data-test-seat>{job && lead ? <RoleModelControls jobId={job.id} role={lead} /> : null}</div>;
}

await provesAsync({ ...C, id: 'v68812.s2a.ui.hub_seat_switch_doubles_the_planning_estimate', sourceRef: 'HubRoleControls → FastModeControl → setRoleModelConfig → hub.planRange → HubNewJob estimate' }, async () => {
  const m = await mount(<><HubWorkspace engine={engine as never} catalogs={CATALOGS as never} connections={CONNECTIONS as never} active /><Seat /></>);
  try {
    await click($(m.host, '[data-brief-by-hand]'), 'set it up by hand');
    await waitFor(() => $(m.host, '[data-new-job]') && getJobs()[0], 'the new-job page and its draft');
    const seatModel = async (model: string) => { await act(async () => { setJobs(jobs => jobs.map(j => ({ ...j, goal: 'Add a menu page with prices and opening hours.', roles: [role('lead', 'anthropic', model, { kind: 'lead' })] }))); }); await tick(); };
    const seat = () => $(m.host, '[data-test-seat]')!;
    const figures = () => ($(m.host, '[data-figure="estimate"]')!.textContent!.split('Target')[0]!.match(/\$\d+(\.\d+)?/g) ?? []).map(x => Number(x.slice(1)));   // the range, not his target

    await seatModel('claude-opus-5-5');
    assert.equal(state(seat()), 'off'); assert.match(seat().textContent!, /\$8 in, \$40 out per 1M/);
    const standard = figures(); assert.ok(standard.length > 0 && standard.every(n => n > 0), `an estimate is shown: ${standard}`);
    await click(sw(seat()), 'the fast switch');
    assert.equal(getJobs()[0]!.roles.find(r => r.kind === 'lead')!.requestedModelConfig?.speed, 'fast');
    assert.equal(state(seat()), 'on'); assert.match($(seat(), '[data-sends]')!.textContent!, /^Sends: fast/);
    const fast = figures();
    assert.equal(fast.length, standard.length);
    // The line is rounded for reading; the doubling holds to that rounding.
    fast.forEach((n, i) => assert.ok(Math.abs(n - 2 * standard[i]!) <= 0.011, `figure ${i}: ${standard[i]} doubled, got ${n}`));
    await click(sw(seat()), 'the switch off again');
    assert.equal(getJobs()[0]!.roles.find(r => r.kind === 'lead')!.requestedModelConfig, undefined);
    assert.deepEqual(figures(), standard);

    await seatModel('claude-opus-5-6');
    assert.equal(state(seat()), 'none'); assert.equal(sw(seat()), null, 'no switch where the model has none');
    assert.match($(seat(), '[data-fast-mode]')!.textContent!, /Not on this model/);
    assert.equal(outside, 0);
  } finally { await m.close(); setJobs([]); }
});

/* ── Interact, both rails ── */
let chat!: ChatConfig;
function Rail({ provider, model }: { provider: string; model: string }) {
  const [config, set] = useState<ChatConfig>({ model, systemPrompt: '', temperature: .7, maxTokens: 512, reasoningEffort: 'high' } as ChatConfig);
  chat = config;
  return <><ChatConfigPanel provider={provider} models={[{ id: model, label: model } as never]} config={config} onChange={p => set(c => ({ ...c, ...p }))} onNewConversation={() => {}} savedSystemPrompts={[]} onSaveSystemPrompt={() => {}} onDeleteSystemPrompt={() => {}} /></>;
}
await provesAsync({ ...C, id: 'v68812.s2a.ui.interact_rail_offers_it_only_per_model', sourceRef: 'ChatConfigPanel → FastModeControl → ChatConfig.fast' }, async () => {
  for (const [provider, model] of [['anthropic', 'claude-opus-5-5'], ['openai', 'gpt-6.1-sol'], ['openai', 'gpt-6.2-sol']] as const) {
    const m = await mount(<Rail key={model} provider={provider} model={model} />);
    assert.equal(state(m.host), 'off', model); assert.equal(sw(m.host)!.disabled, false);
    await click(sw(m.host), `${model} switch`);
    assert.equal(chat.fast, true, model); assert.equal(state(m.host), 'on'); assert.match($(m.host, '[data-fast-mode-note]')!.textContent!, /2× the standard price/);
    await m.close();
  }
  for (const [provider, model] of [['anthropic', 'claude-opus-5-6'], ['openai', 'gpt-6.1-terra'], ['xai', 'grok-4.20']] as const) {
    const m = await mount(<Rail key={model} provider={provider} model={model} />);
    assert.equal(state(m.host), 'none', model); assert.equal(sw(m.host)!.disabled, true); assert.equal(sw(m.host)!.getAttribute('aria-checked'), 'false');
    assert.ok($(m.host, '[data-fast-mode-note]')!.textContent!.length > 10, `${model} says why`);
    await m.close();
  }
  /* s2B: xAI's is called Priority, and Grok 4.7 alone has it. */
  const x = await mount(<Rail provider="xai" model="grok-4.7" />);
  assert.equal(state(x.host), 'off'); assert.equal(sw(x.host)!.getAttribute('aria-label'), 'Priority');
  await click(sw(x.host), 'Grok Priority'); assert.equal(chat.fast, true); assert.match($(x.host, '[data-fast-mode-note]')!.textContent!, /2× the standard price[^]*\$4 in, \$12 out[^]*billed as standard/); await x.close();
  const k = await mount(<Rail provider="kimi" model="kimi-k3" />);
  assert.equal(state(k.host), null, 'no such thing there: nothing is shown'); await k.close();
});

let gem!: GeminiChatConfig;
function GemRail({ model }: { model: string }) {
  const [config, set] = useState<GeminiChatConfig>({ model, systemPrompt: '', temperature: .7, maxTokens: 512 });
  gem = config;
  return <GeminiChatConfigPanel models={[{ id: model, label: model, role: 'Chat' } as never]} config={config} onChange={p => set(c => ({ ...c, ...p }))} onNewConversation={() => {}} />;
}
await provesAsync({ ...C, id: 'v68812.s2a.ui.gemini_rail_offers_priority_only_per_model', sourceRef: 'GeminiChatConfigPanel → FastModeControl → GeminiChatConfig.fast' }, async () => {
  const c = await mount(<GemRail key="c" model="gemini-4-carbon" />);
  assert.equal(state(c.host), 'off'); assert.equal(sw(c.host)!.getAttribute('aria-label'), 'Priority');
  await click(sw(c.host), 'Priority'); assert.equal(gem.fast, true); assert.match($(c.host, '[data-fast-mode-note]')!.textContent!, /1\.8× the standard price[^]*billed as standard/);
  await c.close();
  const a = await mount(<GemRail key="a" model="gemini-4-argon" />);
  assert.equal(state(a.host), 'none'); assert.equal(sw(a.host)!.disabled, true); await a.close();
});

/* ── TIA's paid brain ── */

await provesAsync({ ...C, id: 'v68812.s2a.ui.tia_paid_fast_is_per_model_and_a_new_model_starts_without_it', sourceRef: 'TaiPaidCloudSettings → FastModeControl → paidChoice.setPaidChoice' }, async () => {
  resetPaidBrainForTests(); localStorage.clear(); setPaidBrainAllowed(true); setPaidKeysForTests(() => 'made-up-key');
  const level = (id: string) => paidModelOf(id)!.defaultLevel;
  setPaidChoice({ model: 'claude-opus-5-5', level: level('claude-opus-5-5'), maxOutput: 4096 });
  const m = await mount(<TaiPaidCloudSettings />);
  try {
    assert.equal(state(m.host), 'off'); await click(sw(m.host), 'her fast switch');
    assert.equal(paidChoice()!.fast, true); assert.equal(state(m.host), 'on');
    // Another model, even one that has fast mode, starts without it.
    await click($(m.host, '[data-tai-paid-provider] [data-segment="gemini"]'), 'Gemini');
    assert.equal(paidChoice()!.model, 'gemini-4-hydrogen'); assert.ok(!paidChoice()!.fast); assert.equal(state(m.host), 'off');
    await click(sw(m.host), 'Priority for her'); assert.equal(paidChoice()!.fast, true);
    // A model without it cannot hold it, however it is asked.
    await act(async () => { setPaidChoice({ model: 'claude-sonnet-5-5', level: level('claude-sonnet-5-5'), maxOutput: 4096, fast: true }); }); await tick();
    assert.equal(paidChoice()!.fast, false); assert.equal(state(m.host), 'none'); assert.equal(sw(m.host)!.disabled, true);
  } finally { await m.close(); resetPaidBrainForTests(); setPaidBrainAllowed(false); }
});

finishEvidenceSuite('v6.8.8.12 s2A Gate A2: the fast-mode switch, where he has it');
