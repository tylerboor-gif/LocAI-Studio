// v6.8.8.10 session 3, Gate A3 mounted: the per-session orange approval toggles are gone and his standing "Cloud voice sessions" switch
// (Controls) is the approval; the Gemini cards' Model choice (3.8 Live | Live 1) and Live 1's Thinking level.
// Real TaiConversation (the rail's disclosure, Start, the consent Start builds) over made-up transports, and the real TaiModelSettings over
// the real model-config store. Stand-in launcher; nothing is started, no provider, no network, no clock. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import TestRenderer from 'react-test-renderer';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
import { TaiConversation, type TaiTransportOption } from '../../src/components/tai/TaiConversation';
import { TaiModelSettings } from '../../src/components/TaiModelSettings';
import { newTaiSession } from '../../src/utils/tai/sessionProtocol';
import { saveRealtimePrefs } from '../../src/utils/tai/realtimePrefs';
import { saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { modelConfigValues, resetModelConfigForTests, saveModelSection, DEFAULT_VALUES } from '../../src/utils/tai/modelConfig';

let network = 0; globalThis.fetch = (async () => { network++; throw Error('No live provider calls'); }) as typeof fetch;
const text = (n: TestRenderer.ReactTestInstance): string => n.children.map(c => typeof c === 'string' ? c : text(c)).join(' ');
const settle = async (ms = 30) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const OFF_REASON = /Turn on Cloud voice sessions under Abilities › Controls › Spending money/;

const transports: TaiTransportOption[] = [
  { mode: 'text', label: 'Notes only', available: true, egress: 'none', billing: 'None', privacy: 'None', ratePerMinuteUsd: null, rateSource: null, rateAsOf: null, bargeIn: 'stop-control-only' },
  ...(['free', 'paid'] as const).map(tier => ({ mode: `gemini-live-${tier}` as const, label: `Google ${tier}`, available: true, egress: 'google-live' as const, tier, profileId: tier === 'free' ? 'gemini-live-free' : 'gemini-existing-paid', profileRevision: 7,
    billing: tier === 'free' ? 'Eligible Free model input/output is $0; tier unverified.' : 'Paid token session.', privacy: `${tier} exact terms`, costClass: tier === 'free' ? 'conditional-free' as const : 'paid' as const,
    ratePerMinuteUsd: null, rateSource: 'Dated canonical rates', rateAsOf: '2026-12-16', tokenRatesLabel: 'Paid USD per million tokens', bargeIn: 'natural' as const, readiness: 'ready' as const })),
  { mode: 'xai-realtime', label: 'Grok', available: true, egress: 'xai-realtime', billing: 'Paid session', privacy: 'Sent to xAI', costClass: 'paid', ratePerMinuteUsd: 0.08, rateSource: 'xAI docs', rateAsOf: '2026-11-01', bargeIn: 'natural', readiness: 'ready' } as TaiTransportOption,
];

await provesAsync({ ...C, id: 'v68810.s3.a3.ui.no_orange_toggles_start_follows_the_standing_switch_and_builds_the_same_consent', sourceRef: 'TaiConversation.tsx standingWhy, approved, googleConsent, start' }, async () => {
  localStorage.clear(); saveRealtimePrefs({ voices: false, tools: false, camera: false }); saveCloudPrefs({ zeroEgress: false });
  const starts: any[] = [];
  const session = { ...newTaiSession({ sessionId: 's3-a-ui', mode: 'text', at: 1 }), state: 'idle' as const };
  let r!: TestRenderer.ReactTestRenderer;
  const render = () => <TaiConversation session={session} transports={transports} voices={{}} voiceIds={{ 'gemini-live-free': 'Kore', 'gemini-live-paid': 'Puck' }} composer={<div />} onVoice={() => {}} onLoadVoices={() => {}} onProbe={() => {}} onStart={(...a) => starts.push(a)} onStop={() => {}} onInterrupt={() => {}} />;
  const all = (pred: (n: TestRenderer.ReactTestInstance) => boolean) => r.root.findAll(pred);
  const pick = async (mode: string) => act(async () => all(n => typeof n.type === 'string' && n.props['data-tai-mode-option'] === mode)[0].props.onClick());
  const start = () => r.root.findByProps({ 'data-tai-session': 'start' });
  const blocked = () => start().props.disabled === true || start().props['aria-disabled'] === true;
  const line = (attr: string) => all(n => typeof n.type === 'string' && n.props[attr] !== undefined)[0];
  const click = async () => act(async () => start().props.onClick());
  try {
    await act(async () => { r = TestRenderer.create(render()); });
    for (const mode of ['gemini-live-free', 'gemini-live-paid', 'xai-realtime']) {
      await pick(mode);
      // the orange per-session approval switches are gone: no switch labelled as an approval, no approval row, nothing to tick
      assert.equal(all(n => n.props.role === 'switch' && /^Approve|^Send this session/.test(String(n.props['aria-label'] ?? ''))).length, 0, `${mode}: no approval toggle`);
      assert.equal(all(n => typeof n.type === 'string' && String(n.props.className ?? '').split(' ').some(c => c === 'taui-consent-row')).length, 0, `${mode}: no approval row`);
      assert.equal(all(n => n.type === 'input' && n.props.type === 'checkbox' && (n.props['data-google-live-consent'] !== undefined || n.props['data-tai-consent'] !== undefined)).length, 0);
      // switch off: Start is disabled and the reason is on the card
      assert.equal(blocked(), true, `${mode}: Start is disabled while the standing switch is off`);
      const why = mode === 'xai-realtime' ? line('data-tai-consent') : line('data-google-live-consent');
      assert.match(text(why), OFF_REASON, `${mode}: the reason`);
      assert.equal(why.props[mode === 'xai-realtime' ? 'data-tai-consent' : 'data-google-live-consent'], 'off');
    }
    assert.equal(starts.length, 0, 'nothing started while off');

    // switch on: Start is enabled and hands onStart the consent the old toggle built
    await act(async () => { saveRealtimePrefs({ voices: true }); });
    await pick('gemini-live-free'); assert.equal(blocked(), false);
    assert.equal(line('data-google-live-consent').props['data-google-live-consent'], 'standing');
    await act(async () => r.root.findByProps({ 'aria-label': 'Google session duration' }).findAllByType('button')[2].props.onClick());   // 5 min
    await click();
    let [mode, c] = starts.at(-1) as [string, Record<string, unknown>];
    assert.equal(mode, 'gemini-live-free');
    assert.deepEqual({ profileId: c.profileId, profileRevision: c.profileRevision, tier: c.tier, voiceId: c.voiceId, capMs: c.capMs, audioEgressConsent: c.audioEgressConsent, acknowledgedPrivacy: c.acknowledgedPrivacy, pricingAsOf: c.pricingAsOf, resume: c.resume },
      { profileId: 'gemini-live-free', profileRevision: 7, tier: 'free', voiceId: 'Kore', capMs: 300000, audioEgressConsent: true, acknowledgedPrivacy: 'free exact terms', pricingAsOf: '2026-12-16', resume: false });
    assert.ok(Array.isArray(c.tools)); assert.equal(c.budgetMode, undefined); assert.equal(c.allowUnknownExposure, undefined); assert.equal(c.budgetUsd, undefined, 'Free carries no financial authority');

    await pick('gemini-live-paid'); assert.equal(blocked(), false);
    await click();
    [mode, c] = starts.at(-1) as [string, Record<string, unknown>];
    assert.equal(mode, 'gemini-live-paid');
    assert.deepEqual({ profileId: c.profileId, tier: c.tier, voiceId: c.voiceId, audioEgressConsent: c.audioEgressConsent, acknowledgedPrivacy: c.acknowledgedPrivacy, allowUnknownExposure: c.allowUnknownExposure, budgetMode: c.budgetMode, budgetUsd: c.budgetUsd },
      { profileId: 'gemini-existing-paid', tier: 'paid', voiceId: 'Puck', audioEgressConsent: true, acknowledgedPrivacy: 'paid exact terms', allowUnknownExposure: true, budgetMode: 'advisory', budgetUsd: 0.25 });
    // Paid still needs a positive alert target, standing switch or not
    await act(async () => r.root.find(n => n.type === 'input' && n.props['aria-label'] === 'Google advisory target').props.onChange({ target: { value: '0' } }));
    assert.equal(blocked(), true, 'no positive alert target: no Paid start'); assert.match(text(line('data-google-live-consent')), /positive alert target/);
    const before = starts.length; await click().catch(() => {}); assert.equal(starts.length, before, 'a blocked Start starts nothing');
    await act(async () => r.root.find(n => n.type === 'input' && n.props['aria-label'] === 'Google advisory target').props.onChange({ target: { value: '1.5' } }));
    await click(); assert.equal((starts.at(-1)[1] as any).budgetUsd, 1.5);

    // Grok: the paid-voice consent keeps its rate and limit
    await pick('xai-realtime'); assert.equal(blocked(), false); assert.equal(line('data-tai-consent').props['data-tai-consent'], 'standing');
    await click();
    [mode, c] = starts.at(-1) as [string, Record<string, unknown>];
    assert.equal(mode, 'xai-realtime'); assert.equal(c.acknowledgedRatePerMinuteUsd, 0.08); assert.equal(c.capMs, 300000, 'the limit picked in the rail (5 min) is the one Grok connects with'); assert.ok(Array.isArray(c.tools));

    // Zero-egress overrides the switch
    await act(async () => { saveCloudPrefs({ zeroEgress: true }); });
    for (const m of ['gemini-live-free', 'xai-realtime']) { await pick(m); assert.equal(blocked(), true, `${m}: Zero-egress blocks Start`); assert.match(text(line(m === 'xai-realtime' ? 'data-tai-consent' : 'data-google-live-consent')), /Zero-egress is on/); }
    await act(async () => { saveCloudPrefs({ zeroEgress: false }); });
    // switched off again: blocked again
    await act(async () => { saveRealtimePrefs({ voices: false }); });
    for (const m of ['gemini-live-free', 'gemini-live-paid', 'xai-realtime']) { await pick(m); assert.equal(blocked(), true, `${m}: blocked after switching off`); }
    // a session that does not leave this Mac asks for nothing
    await act(async () => all(n => typeof n.type === 'string' && n.props['data-tai-more-brains'] !== undefined)[0].props.onClick());   // v6.8.8.11 s5 (rule 19): Notes only waits under "More brains"
    await pick('text'); assert.equal(all(n => typeof n.type === 'string' && n.props['data-google-live-consent'] !== undefined).length, 0);
    assert.equal(network, 0, 'no provider was contacted');
  } finally { await act(async () => { saveRealtimePrefs({ voices: false }); saveCloudPrefs({ zeroEgress: false }); }); await act(async () => r.unmount()); }
});

await provesAsync({ ...C, id: 'v68810.s3.a3.ui.model_pills_and_the_disabled_thinking_pills_on_both_gemini_cards', sourceRef: 'TaiModelSettings.tsx SectionControls (onlyWhen, controlOffWhy), liveCardFor' }, async () => {
  localStorage.clear(); resetModelConfigForTests();
  const el = document.createElement('div'); document.body.append(el); const root = createRoot(el);
  const q = (sel: string) => el.querySelector(sel) as HTMLElement | null;
  const pills = (key: string) => [...el.querySelectorAll(`[data-tai-control="${key}"] [role=radio]`)] as HTMLButtonElement[];
  const mount = async (mode: 'gemini-live-free' | 'gemini-live-paid') => { await act(async () => root.render(<TaiModelSettings mode={mode} live={false} />)); await settle(); };
  try {
    for (const [mode, section] of [['gemini-live-free', 'geminiFree'], ['gemini-live-paid', 'geminiPaid']] as const) {
      resetModelConfigForTests(); localStorage.clear(); await mount(mode);
      const card = q(`[data-tai-model-settings="${mode}"]`)!; assert.ok(card, mode);
      // Model: two pills, 3.8 Live chosen
      assert.deepEqual(pills(`${section}.model`).map(b => b.textContent), ['3.8 Live', 'Live 1']);
      assert.deepEqual(pills(`${section}.model`).map(b => b.getAttribute('aria-checked')), ['true', 'false']);
      assert.ok(pills(`${section}.model`).every(b => !b.disabled), 'the model pills can be chosen');
      assert.match(card.textContent!, /gemini-3\.8-live/);
      // Thinking level: four pills, every one disabled, with the note while 3.8 Live is chosen
      assert.deepEqual(pills(`${section}.thinkingLevel`).map(b => b.textContent), ['Minimal', 'Low', 'Medium', 'High']);
      assert.ok(pills(`${section}.thinkingLevel`).every(b => b.disabled), '3.8 Live: every thinking pill is disabled');
      assert.match(q(`[data-tai-control="${section}.thinkingLevel"] [data-tai-control-off]`)!.textContent!, /Live 1 only/);
      assert.equal(pills(`${section}.thinkingLevel`)[0]!.title, 'Live 1 only: 3.8 Live has no thinking level.');
      // choosing Live 1 saves, enables the level pills, drops the note and renames the card's model
      await act(async () => { pills(`${section}.model`)[1]!.click(); }); await settle();
      assert.equal(modelConfigValues()[section].model, 'gemini-live-1');
      assert.deepEqual(pills(`${section}.model`).map(b => b.getAttribute('aria-checked')), ['false', 'true']);
      assert.ok(pills(`${section}.thinkingLevel`).every(b => !b.disabled), 'Live 1: the thinking pills can be chosen');
      assert.equal(q(`[data-tai-control="${section}.thinkingLevel"] [data-tai-control-off]`), null, 'no note');
      assert.deepEqual(pills(`${section}.thinkingLevel`).map(b => b.getAttribute('aria-checked')), ['true', 'false', 'false', 'false'], 'Minimal is the default');
      assert.match(q(`[data-tai-model-settings="${mode}"]`)!.textContent!, /gemini-live-1/);
      assert.match(q(`[data-tai-model-settings="${mode}"]`)!.textContent!, /131,072 \/ 65,536 tokens/, "Live 1's own limits");
      await act(async () => { pills(`${section}.thinkingLevel`)[3]!.click(); }); await settle();
      assert.equal(modelConfigValues()[section].thinkingLevel, 'high'); assert.equal(modelConfigValues()[section].model, 'gemini-live-1');
      assert.equal(pills(`${section}.thinkingLevel`)[3]!.getAttribute('aria-checked'), 'true');
      // the other profile's section is untouched
      const other = section === 'geminiFree' ? 'geminiPaid' : 'geminiFree'; assert.deepEqual(modelConfigValues()[other], DEFAULT_VALUES[other]);
      // back to 3.8 Live: the level control is off again (the stored level is not sent: geminiLiveSessionOf)
      await act(async () => { pills(`${section}.model`)[0]!.click(); }); await settle();
      assert.ok(pills(`${section}.thinkingLevel`).every(b => b.disabled)); assert.match(q(`[data-tai-control="${section}.thinkingLevel"] [data-tai-control-off]`)!.textContent!, /Live 1 only/);
      assert.match(q(`[data-tai-model-settings="${mode}"]`)!.textContent!, /gemini-3\.8-live/);
      // a saved section from before reads as 3.8 Live and keeps its activity settings
      resetModelConfigForTests(); await act(async () => { saveModelSection(section, { ...DEFAULT_VALUES[section], silenceMs: 600 }); }); await mount(mode);
      assert.deepEqual(pills(`${section}.model`).map(b => b.getAttribute('aria-checked')), ['true', 'false']);
      assert.equal(modelConfigValues()[section].silenceMs, 600);
    }
    assert.equal(network, 0);
  } finally { await act(async () => root.unmount()); el.remove(); resetModelConfigForTests(); localStorage.clear(); }
});

finishEvidenceSuite('v68810 s3 gate A mounted UI');
