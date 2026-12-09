// v6.8.5.2 Gate C1/C2/C4 (#69) — TAI model cards in the real Test Lab page and settings rail. The dropdown is gone: six
// curated cards (Apple, Qwen, Qwen + Apple route, Grok, Gemini Free, Gemini Paid) plus Notes/Rehearsal. Each card shows only
// controls its exact model and transport accept; others are stated (fixed / not wired here / unsupported) with no switch.
// Apple's Permissive mode is offered only once LocAI Senses reports it. Changing a setting is validated and persisted,
// Restore Defaults works, and a Live approval is bound to the settings it was given for. During a live session the active
// card stays visible and another choice is only the NEXT session (nothing reconnects). Provider accents live only in the
// settings rail. Scripted launcher; no provider, microphone, Mac or visual-quality claim.
import '../support/setup';
import { setFixtureTransports } from '../../src/utils/tai/voicePrefs';
import { strict as assert } from 'node:assert';
import { readdirSync, readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TestLab } from '../../src/pages/TestLab';
import { BannerSlot } from '../../src/components/TipsSlot';
import { TaiModelSettings } from '../../src/components/TaiModelSettings';
import { TaiConversation, type TaiTransportOption } from '../../src/components/tai/TaiConversation';
import { newTaiSession } from '../../src/utils/tai/sessionProtocol';
import { idbPutStrict } from '../../src/utils/idb';
import { modelConfigValues, resetModelConfigForTests, noteAppleGuardrailModes, saveModelSection, DEFAULT_VALUES } from '../../src/utils/tai/modelConfig';
import { provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';
const domStartBlocked = (el: Element | null) => !el || (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true';

const identity = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', contextTokens: 16384, fixture: false, configSha256: 'c'.repeat(64) };
let qwenState = 'stopped';
const calls: string[] = [];
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input); assert.ok(url.startsWith('/launcher/'), `no provider endpoint: ${url}`);
  const path = url.replace(/^\/launcher/, '').split('?')[0]; calls.push(path);
  const body = init?.body ? JSON.parse(String(init.body)) : undefined;
  if (path === '/tai/local/status') return Response.json({ state: qwenState, configured: { pythonExists: true, modelExists: true }, health: qwenState === 'ready' ? { identity } : null });
  if (path === '/tai/local/launch') { qwenState = 'ready'; return Response.json({ ok: true }, { status: 202 }); }
  if (path === '/tai/local/generate') return new Response([{ type: 'started', identity, sampling: { temperature: body.temperature ?? 0.6, topP: body.topP ?? 0.95, maxTokens: body.maxTokens } }, { type: 'context', promptTokens: 9 }, { type: 'text', text: 'Hi.' }, { type: 'completed', metrics: {} }].map(p => JSON.stringify({ ...p, requestId: body.requestId })).join('\n'), { status: 200 });
  if (path === '/tai/gemini/broker-status') return Response.json({ kind: 'broker', reachable: true });
  if (path.startsWith('/tai/memory/')) return Response.json({ error: 'not in this test' }, { status: 503 });
  return Response.json({ ok: true });
}) as typeof fetch;
Object.assign(globalThis, { innerWidth: 1440, innerHeight: 900 });
const g = globalThis as { getComputedStyle?: (el: Element) => unknown };
if (typeof g.getComputedStyle !== 'function') g.getComputedStyle = (el: Element) => ({ display: (el as HTMLElement).closest?.('[hidden]') ? 'none' : 'block', visibility: 'visible', getPropertyValue: () => '' });
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const props = (el: Element) => (el as unknown as Record<string, Record<string, (e?: unknown) => void>>)[Object.keys(el).find(k => k.startsWith('__reactProps'))!];
const click = async (el: Element | null | undefined, what = 'element') => { assert.ok(el, what); await act(async () => { (el as HTMLElement).click(); }); await settle(); };
const until = async (test: () => boolean, label: string) => { for (let i = 0; i < 100 && !test(); i++) await settle(20); assert.ok(test(), label); };

await provesAsync({ claim: ['v6852.model_cards', 'v6852.model_config_contract', 'v6852.tool_truth'], id: 'v6852.c1.cards_replace_the_dropdown_with_truthful_per_model_controls', evidence: ['production-mount', 'production-callsite'], sourceRef: 'TestLab → TaiCompanion settings rail → TaiConversation model cards → TaiModelSettings (modelConfig)' }, async () => {
  resetModelConfigForTests(); localStorage.clear();
  await idbPutStrict('test-lab:experiments:v1', JSON.stringify([{ id: 'tai-companion', status: 'experiment', note: '', updatedAt: 0 }]));
  const host = document.createElement('div'), rail = document.createElement('div'), usage = document.createElement('div'); document.body.append(host, rail, usage);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<><BannerSlot /><TestLab active settingsRailEl={rail} usageRailEl={usage} onNavigate={async () => { throw Error('No automatic navigation'); }} /></>)); await settle();
    const group = rail.querySelector('[data-tai-mode-selector]')!;
    assert.ok(group, 'the model cards are in the settings rail'); assert.equal(group.getAttribute('role'), 'radiogroup');
    assert.equal(rail.querySelector('select[data-tai-mode-selector]'), null, 'no dropdown');
    assert.deepEqual([...rail.querySelectorAll('[data-tai-model-card]')].map(c => c.getAttribute('data-tai-model-card')), ['apple-intelligence', 'qwen', 'qwen-apple', 'paid-apple', 'macgpt', 'xai-realtime', 'gemini-live-free', 'gemini-live-paid']);   // v6.8.6 Gate B: MacGPT; v6.8.8.7 s4 P1: Apple + Paid Cloud directly after Qwen + Apple
    /* v6.8.8.2 U5 (Ty, 11-25): with Deep brain on the private cloud (the default) the hybrid card says so; "Qwen + Apple" is for Qwen in the seat (modelCardFor, v6882-ui-notes.tsx). */
    assert.match(rail.querySelector('[data-tai-model-card="qwen-apple"]')!.textContent!, /Apple \+ Private Cloud/); assert.doesNotMatch(rail.querySelector('[data-tai-model-card="qwen-apple"]')!.textContent!, /Qwen \+ Apple/);
    // v6.8.5.3 Gate E: Notes stays; the rehearsal transports left the rail and return only through the diagnostics switch.
    assert.ok(rail.querySelector('[data-tai-mode-option="text"]'), 'notes remain');
    assert.equal(rail.querySelector('[data-tai-mode-option="fixture"], [data-tai-mode-option="apple-local"]'), null, 'no rehearsal transports in the settings rail');
    await act(async () => setFixtureTransports(true)); await settle();
    assert.match(rail.querySelector('[data-tai-mode-option="fixture"]')!.textContent!, /Fixture \(diagnostics\)/, 'diagnostics can show the deterministic fixture');
    await act(async () => setFixtureTransports(false)); await settle();
    assert.equal(rail.querySelector('[data-tai-mode-option="fixture"]'), null);
    assert.equal(host.querySelector('[data-tai-model-card], [data-tai-model-settings]'), null, 'cards and their accents live only in the rail, never on TAI\'s stage');

    // Apple: real controls; Permissive is offered only once this LocAI Senses build reports it.
    await click(rail.querySelector('[data-tai-mode-option="apple-intelligence"]'));
    let panel = rail.querySelector('[data-tai-model-settings="apple-intelligence"]')!;
    assert.ok(panel.querySelector('[data-tai-control="apple.temperature"] input[type=range]'));
    assert.match(panel.querySelector('[data-tai-control="apple.temperature"]')!.textContent!, /Apple default/);
    const permissive = () => [...rail.querySelectorAll('[data-tai-control="apple.guardrails"] button')].find(b => /Permissive/.test(b.textContent!)) as HTMLButtonElement;
    assert.equal(permissive().disabled, true, 'not offered before the build reports it');
    await act(async () => { noteAppleGuardrailModes(['default', 'permissive-content-transformations']); }); await settle();
    assert.equal(permissive().disabled, false);
    await click(permissive());
    assert.equal(modelConfigValues().apple.guardrails, 'permissive-content-transformations');
    assert.match(rail.querySelector('[data-tai-control="apple.guardrails"]')!.textContent!, /Chosen when a session starts/);
    assert.match(panel.textContent!, /The routing decision runs under the same setting; the model can still decline; LocAI's own permissions are unchanged/);
    assert.equal(panel.querySelector('[data-tai-model-tools]'), null, 'v6.8.8.6 Gate R: the model\'s tools are no longer inside its parameters');
    assert.match(panel.querySelector('h4')!.textContent!, /^Apple Intelligence · parameters$/, 'the parameters section names its card');
    assert.match(rail.querySelector('section[data-tai-tools] [data-tai-model-tools="apple-intelligence"]')!.textContent!, /Eligible read tools only/, 'tool truth: Apple is offered validated read tools (v6.8.6.2 Gate D), nothing more is invented');

    // Qwen: sliders write validated values, the settings id changes, Restore Defaults returns to the baseline.
    await click(rail.querySelector('[data-tai-card-pick="qwen"]'));   // v6.8.8.3 G2b: the Qwen card's speech pills (Spoken / Text only) show only while it is chosen
    assert.ok(rail.querySelector('.taui-model-modes [data-tai-mode-option="qwen-local"]'));
    panel = rail.querySelector('[data-tai-model-settings="qwen"]')!;
    const id0 = panel.querySelector('[data-tai-config-section="qwen"]')!.getAttribute('data-tai-config-id');
    await act(async () => props(panel.querySelector('[data-tai-control="qwen.temperature"] input[type=range]')!).onChange!({ target: { value: '0.3' } })); await settle();
    await act(async () => props(panel.querySelector('[data-tai-control="qwen.maxTokens"] input[type=range]')!).onChange!({ target: { value: '300' } })); await settle();
    assert.deepEqual(modelConfigValues().qwen, { temperature: 0.3, topP: 0.95, maxTokens: 288 }, '300 snaps to the nearest 32-token step from 64 (288); nothing off-step or out of bounds is stored');
    assert.notEqual(rail.querySelector('[data-tai-config-section="qwen"]')!.getAttribute('data-tai-config-id'), id0);
    assert.match(rail.querySelector('[data-tai-control="qwen.temperature"]')!.textContent!, /Applies to each turn/);
    assert.match(rail.querySelector('[data-tai-model-settings="qwen"]')!.textContent!, /Thinking.*Fixed.*Off/s, 'thinking is stated fixed, not offered');
    await click(rail.querySelector('[data-tai-restore-defaults="qwen"]'));
    assert.deepEqual(modelConfigValues().qwen, DEFAULT_VALUES.qwen);
    assert.ok(rail.querySelector('[data-tai-mode-option="qwen-text"]'), 'Qwen speech choice: spoken or text only');

    // Grok: no invented generation controls; reasoning and tools are stated, not switched.
    await click(rail.querySelector('[data-tai-mode-option="xai-realtime"]'));
    panel = rail.querySelector('[data-tai-model-settings="xai-realtime"]')!;
    assert.equal(panel.querySelector('input[type=range], [role=switch]'), null, 'no decorative switches');
    assert.match(panel.textContent!, /Reasoning effort \(high \/ none\)\s*Not wired here/);
    assert.match(rail.querySelector('section[data-tai-tools] [data-tai-model-tools="xai-realtime"]')!.textContent!, /Not wired here.*Off/s, 'Grok\'s tools are in the Tools section');
    assert.match(panel.textContent!, /grok-voice-think-fast-2\.0/);

    // Gemini Paid: activity-detection settings; an approval is bound to the settings it was given for.
    await click(rail.querySelector('[data-tai-mode-option="gemini-live-paid"]'));
    panel = rail.querySelector('[data-tai-model-settings="gemini-live-paid"]')!;
    assert.match(panel.textContent!, /Thinking level\s*Unsupported/);
    assert.ok(panel.querySelector('[data-tai-control="geminiPaid.silenceMs"]'));
  } finally {
    await act(async () => root.unmount()); host.remove(); rail.remove(); usage.remove();
  }
});

await provesAsync({ claim: ['v6852.model_cards'], id: 'v6852.c1.live_session_keeps_the_active_card_and_never_switches', evidence: ['production-mount', 'production-callsite'], sourceRef: 'TestLab live qwen-text session → cards: active marked; another card = next session only; TaiModelSettings pending for session-bound values' }, async () => {
  resetModelConfigForTests(); localStorage.clear(); qwenState = 'stopped';
  const host = document.createElement('div'), rail = document.createElement('div'), usage = document.createElement('div'); document.body.append(host, rail, usage);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<><BannerSlot /><TestLab active settingsRailEl={rail} usageRailEl={usage} onNavigate={async () => { throw Error('No automatic navigation'); }} /></>)); await settle();
    assert.equal(rail.querySelector('.taui-model-modes'), null, 'no Qwen speech pills until the Qwen card is chosen');
    await click(rail.querySelector('[data-tai-card-pick="qwen"]'));
    await click(rail.querySelector('[data-tai-mode-option="qwen-text"]'));
    await until(() => !domStartBlocked(document.querySelector('[data-tai-session="start"]')), 'Qwen text can start');
    await click(document.querySelector('[data-tai-session="start"]'));
    await until(() => !!document.querySelector('[data-tai-session="stop"]'), 'live');
    const card = () => rail.querySelector('[data-tai-model-card="qwen"]')!;
    assert.match(card().className, /active/); assert.ok(card().querySelector('[data-tai-model-active]'), 'the active model stays visible during the session');
    const before = calls.length;
    await click(rail.querySelector('[data-tai-mode-option="gemini-live-free"]'));
    assert.ok(rail.querySelector('[data-tai-model-card="gemini-live-free"] [data-tai-model-next]'), 'the other choice is marked Next session');
    assert.match(rail.textContent!, /Next session: Gemini Live · Free profile — stop this session to switch; nothing switches on its own/);
    assert.match(card().className, /active/, 'the live session is untouched');
    const composerBar = host.querySelector('.taui-composer-bar')!;
    assert.match(composerBar.textContent!, /Voice · text only/, 'the composer stays with the ACTIVE Qwen text transport, not the next Gemini card');
    await click(composerBar.querySelector('[data-composer-readiness]'));
    assert.ok(host.querySelector('.taui-composer-status [data-composer-readiness-state]'), 'active transport readiness reaches the reserved inline feedback');
    assert.equal(document.querySelector('[data-tai-session="start"]'), null, 'no start while live');
    assert.ok(!calls.slice(before).some(c => /gemini/.test(c)), 'choosing a cloud card while live contacts nothing');
    await click(document.querySelector('[data-tai-session="stop"]'));
  } finally {
    await act(async () => root.unmount()); host.remove(); rail.remove(); usage.remove();
  }
  // Session-bound values changed during a session show as pending against what the session started with.
  resetModelConfigForTests();
  const started = structuredClone(modelConfigValues());
  saveModelSection('geminiFree', { startSensitivity: 'low', endSensitivity: 'default', silenceMs: null, prefixPaddingMs: null });
  const el = document.createElement('div'); document.body.append(el); const r = createRoot(el);
  await act(async () => r.render(<TaiModelSettings mode="gemini-live-free" live startedWith={started} />)); await settle();
  assert.match(el.querySelector('[data-tai-control="geminiFree.startSensitivity"] [data-tai-control-pending]')!.textContent!, /Pending · this session started with Provider default; applies when you start a new session/);
  await act(async () => r.render(<TaiModelSettings mode="qwen-local" live startedWith={started} />)); await settle();
  assert.match(el.textContent!, /Applies from your next turn/, 'turn settings apply at the next turn, never mid-generation');
  await act(async () => r.unmount()); el.remove(); resetModelConfigForTests();
});

await provesAsync({ claim: ['v6852.live_settings', 'v6852.model_cards'], id: 'v6852.c2.a_live_approval_is_bound_to_its_settings', evidence: ['production-mount'], sourceRef: 'TaiConversation approvalKey includes the transport configId (TestLab startConfigId)' }, async () => {
  const base: TaiTransportOption = { mode: 'gemini-live-free', label: 'Gemini Live · Free profile', available: true, readiness: 'ready', egress: 'google-live', costClass: 'free', profileId: 'gemini-live-free', profileRevision: 1, tier: 'free', billing: 'Free terms', privacy: 'Audio goes to Google', ratePerMinuteUsd: null, rateSource: null, rateAsOf: '2026-10-14', bargeIn: 'natural', configId: 'tcfg-aaaaaaaaaaaaaaaa' };
  const el = document.createElement('div'); document.body.append(el); const r = createRoot(el); const starts: unknown[] = [];
  const view = (t: TaiTransportOption) => <TaiConversation session={{ ...newTaiSession({ sessionId: 's1', mode: 'text', at: 1 }), state: 'stopped' }} transports={[t]} preferredMode="gemini-live-free" voices={{}} voiceIds={{}} onVoice={() => {}} onLoadVoices={() => {}} onStart={(...a) => starts.push(a)} onStop={() => {}} onInterrupt={() => {}} composer={null} />;
  await act(async () => r.render(view(base))); await settle();
  const consent = () => el.querySelector('[data-google-live-consent]') as HTMLButtonElement;   // v6.8.8.3 Gate C: a switch, not a checkbox
  await act(async () => props(consent()).onClick!()); await settle();
  assert.equal(consent().getAttribute('aria-checked'), 'true'); assert.equal(domStartBlocked(document.querySelector('[data-tai-session="start"]')), false);
  await act(async () => r.render(view({ ...base, configId: 'tcfg-bbbbbbbbbbbbbbbb' }))); await settle();
  assert.equal(consent().getAttribute('aria-checked'), 'false', 'changing the session settings clears the approval'); assert.equal(domStartBlocked(document.querySelector('[data-tai-session="start"]')), true);
  assert.equal(starts.length, 0, 'nothing started');
  await act(async () => r.unmount()); el.remove();
});

provesStatic({ claim: ['v6852.model_cards'], id: 'v6852.c1.provider_accents_are_scoped_to_the_settings_rail', sourceRef: 'src/styles/70-v6852-tai-models.css' }, () => {
  const css = readFileSync('src/styles/70-v6852-tai-models.css', 'utf8');
  const accentRules = css.replace(/\/\*[\s\S]*?\*\//g, '').split('}').filter(r => /--card-accent:#/.test(r));
  assert.ok(accentRules.length >= 6);
  // v6.8.8 D2 (Ty, 2026-11-20: a switch's "on" colour on TAI's panels follows the selected card): the same colours are also
  // set on the app shell by `data-tai-brain`, and only the switch track reads them there (91-v688-d2.css)
  for (const r of accentRules) for (const sel of r.trim().replace(/^@media[^{]*\{/, '').split('{')[0]!.split(',')) assert.match(sel.trim(), /^(\.taui-model-(card|settings)|\.taui-style-tint|\.app-shell\[data-tai-brain="[a-z]+"\])/, `accent only on cards/settings and the shell's selected brain: ${sel.trim().slice(0, 80)}`);
  const readers = readdirSync('src/styles').filter(f => f.endsWith('.css') && f !== '70-v6852-tai-models.css').flatMap(f => readFileSync(`src/styles/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').split('}').filter(r => r.includes('var(--card-accent')).map(r => `${f}: ${r.trim().split('{')[0]!.trim()}`));
  // v6.8.8 Gate A item 9 (Ty, 11-22): the working mode's chosen part in her settings rail wears the same tint as the
  // rail's switches. Exactly these two rules read it, both in 91-v688-d2.css; nothing else does.
  // v6.8.8.3 G2b: the brain cards are back to their pre-.3 look, so the card's own mark is in 70-v6852-tai-models.css (the file
  // above) and no other stylesheet reads it for a card: two readers.
  assert.ok(readers.length === 2 && /^91-v688-d2\.css: .*\.ui-toggle\.is-on \.ui-toggle-track$/.test(readers[0]!) && readers[1] === '91-v688-d2.css: .tai-contextual-settings .ui-segmented.is-fill .ui-segment.is-selected',
    `outside the cards only the switch track and the rail's working-mode choice read it: ${readers.join(' | ')}`);
  assert.doesNotMatch(css, /tai-horizon|surface-field|tai-dock|tl-composer|taui-stage/, 'never TAI, horizon, backdrop, orb or composer');
});

finishEvidenceSuite('v6.8.5.2 Gate C — TAI model cards, mounted (scripted launcher; no provider, microphone or Mac claim)');
