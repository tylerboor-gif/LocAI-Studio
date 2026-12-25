// v6.8.5.2 Gate C1/C2/C4 (#69) — TAI model cards in the real Test Lab page and settings rail. The dropdown is gone: six
// curated cards (Apple, Qwen, Qwen + Apple route, Grok, Gemini Free, Gemini Paid) plus Notes/Rehearsal. Each card shows only
// controls its exact model and transport accept; others are stated (fixed / not wired here / unsupported) with no switch.
// Apple's Permissive mode is offered only once LocAI Senses reports it. Changing a setting is validated and persisted,
// Restore Defaults works, and a Live approval is bound to the settings it was given for. During a live session the active
// card stays visible and another choice is only the NEXT session (nothing reconnects). Provider accents live only in the
// settings rail. Scripted launcher; no provider, microphone, Mac or visual-quality claim.
import '../support/setup';
import { setFixtureTransports, saveTaiTransportPreference } from '../../src/utils/tai/voicePrefs';
import { strict as assert } from 'node:assert';
import { readdirSync, readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TestLab } from '../../src/pages/TestLab';
import { BannerSlot } from '../../src/components/TipsSlot';
import { TaiModelSettings } from '../../src/components/TaiModelSettings';
import { saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { TaiConversation, type TaiTransportOption } from '../../src/components/tai/TaiConversation';
import { newTaiSession } from '../../src/utils/tai/sessionProtocol';
import { idbPutStrict } from '../../src/utils/idb';
import { modelConfigValues, resetModelConfigForTests, noteAppleGuardrailModes, saveModelSection, DEFAULT_VALUES, cardForMode } from '../../src/utils/tai/modelConfig';
import { provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';
import { saveRealtimePrefs } from '../../src/utils/tai/realtimePrefs';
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
  if (path === '/tai/openai/live-status') return Response.json({ kind: 'broker', keySource: 'environment' });   // v6.8.8.13 s5 (B2): a key is there; asks nothing of OpenAI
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
    // v6.8.8.11 s5 (Gate B, rule 19): MacGPT and Notes only wait under "More brains" (v68811-s5-gate-b-ui proves the pill itself).
    await click(rail.querySelector('[data-tai-more-brains]'));
    /* The Tools section opens from its quiet pill now: read it there, then close. */
    const toolsOf = async (mode: string) => {
      await click(rail.querySelector('[data-tai-rail-fold="tools"] .ui-detail-pill'));
      const text = document.querySelector(`.ui-popover section[data-tai-tools] [data-tai-model-tools="${mode}"]`)!.textContent!;
      await click(document.querySelector('.ui-popover [aria-label*="Close"]'));
      return text;
    };
    /* v6.8.8.13 s5 (C2, rule 19): Apple on its own waits under More brains too, so it follows the cloud cards. v6.8.8.13 s5 (B2, rule 19): GPT Live is the last of the cloud cards. */
    assert.deepEqual([...rail.querySelectorAll('[data-tai-model-card]')].map(c => c.getAttribute('data-tai-model-card')), ['qwen-apple', 'paid-apple', 'xai-realtime', 'gemini-live-free', 'gemini-live-paid', 'openai-live', 'apple-intelligence', 'macgpt']);   // v6.8.8.9 s2 (rule 19, E2): the Qwen card is retired   // v6.8.6 Gate B: MacGPT; v6.8.8.7 s4 P1: Apple + Paid Cloud directly after Qwen + Apple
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
    assert.match(await toolsOf('apple-intelligence'), /Eligible read tools only/, 'tool truth: Apple is offered validated read tools (v6.8.6.2 Gate D), nothing more is invented');

    // v6.8.8.9 s2 (rule 19, E2): the Qwen card is retired: no card to pick, no Spoken / Text only pills; its model's values keep their store contract
    assert.equal(rail.querySelector('[data-tai-card-pick="qwen"], [data-tai-model-card="qwen"], [data-tai-model-settings="qwen"]'), null, 'there is no Qwen card');
    assert.equal(rail.querySelector('[data-tai-mode-option="qwen-local"], [data-tai-mode-option="qwen-text"], .taui-model-modes'), null, 'and no speech pills for it');
    saveModelSection('qwen', { temperature: 0.3, topP: 0.95, topK: null, maxTokens: 288 }); assert.deepEqual(modelConfigValues().qwen, { temperature: 0.3, topP: 0.95, topK: null, maxTokens: 288 });
    assert.throws(() => saveModelSection('qwen', { temperature: 0.3, topP: 0.95, topK: null, maxTokens: 300 }), 'nothing off-step is stored'); assert.deepEqual(modelConfigValues().qwen, { temperature: 0.3, topP: 0.95, topK: null, maxTokens: 288 });
    resetModelConfigForTests(); assert.deepEqual(modelConfigValues().qwen, DEFAULT_VALUES.qwen);

    // Grok: no invented generation controls; reasoning and tools are stated, not switched.
    await click(rail.querySelector('[data-tai-mode-option="xai-realtime"]'));
    panel = rail.querySelector('[data-tai-model-settings="xai-realtime"]')!;
    assert.equal(panel.querySelector('input[type=range], [role=switch]'), null, 'no decorative switches');
    assert.match(panel.textContent!, /Reasoning effort \(high \/ none\)\s*Not wired here/);
    assert.match(await toolsOf('xai-realtime'), /Her tools.*Off until you turn on Tools in cloud voice sessions/s, 'Grok\'s tools are in the Tools section');   // v6.8.8.10 s3 (Gate B), rule 19: Grok's tool row follows his Tools in cloud voice sessions switch
    assert.match(panel.textContent!, /grok-voice-3\.0/);   // v6.8.8.11 s3 (rule 19): the pinned Grok voice model

    // Gemini Paid: activity-detection settings; an approval is bound to the settings it was given for.
    await click(rail.querySelector('[data-tai-mode-option="gemini-live-paid"]'));
    panel = rail.querySelector('[data-tai-model-settings="gemini-live-paid"]')!;
    assert.match(panel.textContent!, /Thinking level\s*Unsupported/);
    assert.ok(panel.querySelector('[data-tai-control="geminiPaid.silenceMs"]'));

    // v6.8.8.13 s5 (Gate B2): GPT Live: its one setting, where the voice goes, and what Start will do.
    await act(async () => { saveRealtimePrefs({ voices: true }); }); await settle();
    await click(rail.querySelector('[data-tai-mode-option="openai-live"]'));
    panel = rail.querySelector('[data-tai-model-settings="openai-live"]')!;
    const eager = panel.querySelector('[data-tai-control="openaiLive.speechEagerness"]')!;
    assert.match(eager.textContent!, /How soon she speaks/); for (const word of ['Low', 'Medium', 'High']) assert.ok([...eager.querySelectorAll('button')].some(b => b.textContent === word), word);
    assert.match(panel.textContent!, /OpenAI cloud · Your voice is sent to OpenAI · gpt-live-1\.2\./);
    await until(() => !!document.querySelector('[data-tai-disclosure="openai-live"]'), 'GPT Live\'s start panel');
    assert.match(document.querySelector('[data-tai-disclosure="openai-live"] [data-tai-consent]')!.textContent!, /Start connects one GPT Live session/);
  } finally {
    await act(async () => root.unmount()); host.remove(); rail.remove(); usage.remove();
  }
});

/* v6.8.8.9 s2 (rule 19, E2): the Qwen card is retired, so a text-only Qwen session can no longer be started from the rail (nothing in the rail starts one:
   Notes only, Apple, the hybrid, MacGPT and the cloud cards remain); a stored session of the retired modes (qwen-local, qwen-text) still reads as the Apple + deep
   brain card's, which is the card its live settings show. The live-session rail itself (the active card marked, another card "Next session") is proved by the
   hybrid card in v6886-gate-r-rail-order.tsx and by TaiModelSettings below. */
await provesAsync({ claim: ['v6852.model_cards'], id: 'v6852.c1.live_session_keeps_the_active_card_and_never_switches', evidence: ['production-mount', 'production-callsite'], sourceRef: 'modelConfig.ts cardForMode (qwen-local, qwen-text → qwen-apple); TaiModelSettings pending for session-bound values' }, async () => {
  resetModelConfigForTests(); localStorage.clear();
  for (const mode of ['qwen-local', 'qwen-text'] as const) assert.equal(cardForMode(mode), 'qwen-apple', `${mode}: a stored session reads as the Apple + deep brain card`);
  // Session-bound values changed during a session show as pending against what the session started with.
  resetModelConfigForTests();
  const started = structuredClone(modelConfigValues());
  saveModelSection('geminiFree', { model: 'gemini-3.8-live', thinkingLevel: 'minimal', startSensitivity: 'low', endSensitivity: 'default', silenceMs: null, prefixPaddingMs: null });
  const el = document.createElement('div'); document.body.append(el); const r = createRoot(el);
  await act(async () => r.render(<TaiModelSettings mode="gemini-live-free" live startedWith={started} />)); await settle();
  assert.match(el.querySelector('[data-tai-control="geminiFree.startSensitivity"] [data-tai-control-pending]')!.textContent!, /Pending · this session started with Provider default; applies when you start a new session/);
  // v6.8.8.11 Gate Z.0 (rule 19): the pair card shows the local model's sliders while it is the deep brain (Apple's are behind their pill), and says
  // when turn settings apply once, at the section's foot.
  saveDeepBrain('qwen');
  await act(async () => r.render(<TaiModelSettings mode="qwen-local" live startedWith={started} />)); await settle();
  const local = el.querySelector('[data-tai-config-section="qwen"]')!;
  assert.match(local.querySelector('.taui-control-foot')!.textContent!, /Applies from your next turn/, 'turn settings apply at the next turn, never mid-generation');
  assert.equal(local.querySelector('[data-tai-control-pending]'), null, 'and none of them waits for a new session');
  await act(async () => r.unmount()); el.remove(); resetModelConfigForTests(); saveDeepBrain('pcc');
});

await provesAsync({ claim: ['v6852.live_settings', 'v6852.model_cards'], id: 'v6852.c2.a_live_approval_is_bound_to_its_settings', evidence: ['production-mount'], sourceRef: 'TaiConversation approvalKey includes the transport configId (TestLab startConfigId)' }, async () => {
  const base: TaiTransportOption = { mode: 'gemini-live-free', label: 'Gemini Live · Free profile', available: true, readiness: 'ready', egress: 'google-live', costClass: 'free', profileId: 'gemini-live-free', profileRevision: 1, tier: 'free', billing: 'Free terms', privacy: 'Audio goes to Google', ratePerMinuteUsd: null, rateSource: null, rateAsOf: '2026-10-14', bargeIn: 'natural', configId: 'tcfg-aaaaaaaaaaaaaaaa' };
  const el = document.createElement('div'); document.body.append(el); const r = createRoot(el); const starts: unknown[] = [];
  const view = (t: TaiTransportOption) => <TaiConversation session={{ ...newTaiSession({ sessionId: 's1', mode: 'text', at: 1 }), state: 'stopped' }} transports={[t]} preferredMode="gemini-live-free" voices={{}} voiceIds={{}} onVoice={() => {}} onLoadVoices={() => {}} onStart={(...a) => starts.push(a)} onStop={() => {}} onInterrupt={() => {}} composer={null} />;
  await act(async () => r.render(view(base))); await settle();
  // v6.8.8.10 s3 (A3), rule 19: no per-session approval switch; his standing "Cloud voice sessions" switch (Controls) is the approval, so a change of
  // session settings has nothing to clear. What stays bound is the consent Start builds: this profile, its revision, tier, voice and limit.
  const consent = () => el.querySelector('[data-google-live-consent]') as HTMLElement;
  assert.equal(el.querySelector('[data-google-live-consent][role=switch]'), null, 'no approval switch');
  assert.equal(consent().getAttribute('data-google-live-consent'), 'off'); assert.match(consent().textContent!, /Turn on Cloud voice sessions under Abilities › Overview › Spending money/);
  assert.equal(domStartBlocked(document.querySelector('[data-tai-session="start"]')), true, 'blocked while the standing switch is off');
  await act(async () => { saveRealtimePrefs({ voices: true }); }); await settle();
  assert.equal(consent().getAttribute('data-google-live-consent'), 'standing'); assert.equal(domStartBlocked(document.querySelector('[data-tai-session="start"]')), false);
  await act(async () => r.render(view({ ...base, configId: 'tcfg-bbbbbbbbbbbbbbbb' }))); await settle();
  assert.equal(domStartBlocked(document.querySelector('[data-tai-session="start"]')), false, 'changing the session settings needs no new approval: the switch stands');
  await act(async () => props(document.querySelector('[data-tai-session="start"]') as HTMLElement).onClick!()); await settle();
  assert.equal(starts.length, 1); const [mode, c] = starts[0] as [string, Record<string, unknown>];
  assert.equal(mode, 'gemini-live-free'); assert.equal(c.profileId, 'gemini-live-free'); assert.equal(c.profileRevision, 1); assert.equal(c.tier, 'free'); assert.equal(c.audioEgressConsent, true); assert.equal(c.acknowledgedPrivacy, 'Audio goes to Google'); assert.equal(c.capMs, 120000);
  starts.length = 0;
  await act(async () => { saveRealtimePrefs({ voices: false }); }); await settle();
  assert.equal(domStartBlocked(document.querySelector('[data-tai-session="start"]')), true, 'switched off: blocked again');
  assert.equal(starts.length, 0, 'nothing started');
  await act(async () => r.unmount()); el.remove();
});

provesStatic({ claim: ['v6852.model_cards'], id: 'v6852.c1.provider_accents_are_scoped_to_the_settings_rail', sourceRef: 'src/styles/70-v6852-tai-models.css' }, () => {
  const css = readFileSync('src/styles/70-v6852-tai-models.css', 'utf8');
  const accentRules = css.replace(/\/\*[\s\S]*?\*\//g, '').split('}').filter(r => /--card-accent:#/.test(r));
  assert.ok(accentRules.length >= 6);
  // v6.8.8 D2 (Ty, 2026-11-20: a switch's "on" colour on TAI's panels follows the selected card): the same colours are also
  // set on the app shell by `data-tai-brain`, and only the switch track reads them there (91-v688-d2.css)
  // v6.8.8.9 s6 (0b.4), rule 19: one tint table. Each accent is written on `[data-provider="x"]` (the card, her parameters, Conversation style and the paid card all carry it) and on the shell's `data-tai-brain`; the default accent's reset is weightless.
  for (const r of accentRules) for (const sel of r.trim().replace(/^@media[^{]*\{/, '').split('{')[0]!.split(',')) assert.match(sel.trim(), /^(\[data-provider="[a-z]+"\]|\.app-shell\[data-tai-brain="[a-z]+"\])$/, `accent only by the provider attribute and the shell's selected brain: ${sel.trim().slice(0, 80)}`);
  assert.match(css, /:where\(\.taui-model-card,\.taui-model-settings,\.taui-style-tint\)\{--card-accent:var\(--accent\)\}/, 'a weightless reset on the three surfaces');
  const readers = readdirSync('src/styles').filter(f => f.endsWith('.css') && f !== '70-v6852-tai-models.css').flatMap(f => readFileSync(`src/styles/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').split('}').filter(r => r.includes('var(--card-accent')).map(r => `${f}: ${r.trim().split('{')[0]!.trim()}`));
  // v6.8.8 Gate A item 9 (Ty, 11-22): the working mode's chosen part in her settings rail wears the same tint as the
  // rail's switches. Exactly these two rules read it, both in 91-v688-d2.css; nothing else does.
  // v6.8.8.3 G2b: the brain cards are back to their pre-.3 look, so the card's own mark is in 70-v6852-tai-models.css (the file
  // above) and no other stylesheet reads it for a card: two readers.
  // v6.8.8.9 s6 (0b.4): and the replay's "This run" line (78-ui-blocks.css), which wears the brain's tint from the same table.
  // v6.8.8.9 s9, rule 19: one reader more, on purpose: the Check-up's brain pick wears its own brain's tint from the same table by its own
  // `data-provider` (79-insights.css, Gate B1). The Controls bar does not wear the seated brain's tint.
  assert.ok(readers.length === 4 && /^78-ui-blocks\.css: \.sk-replay-this-run$/.test(readers[0]!) && readers[1] === '79-insights.css: .ins-brain-pick[data-provider]:not(.on)'
    && /^91-v688-d2\.css: .*\.ui-toggle\.is-on \.ui-toggle-track$/.test(readers[2]!) && readers[3] === '91-v688-d2.css: .tai-contextual-settings .ui-segmented.is-fill .ui-segment.is-selected'
,
    `outside the cards only the switch track, the rail's working-mode choice, the replay's run line and the Check-up's brain pick read it: ${readers.join(' | ')}`);
  assert.doesNotMatch(css, /tai-horizon|surface-field|tai-dock|tl-composer|taui-stage/, 'never TAI, horizon, backdrop, orb or composer');
});

finishEvidenceSuite('v6.8.5.2 Gate C — TAI model cards, mounted (scripted launcher; no provider, microphone or Mac claim)');
