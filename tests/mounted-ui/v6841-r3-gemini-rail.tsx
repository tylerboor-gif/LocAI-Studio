// v6.8.4.1 R3 — Gemini Live siderail: Free and Paid are separate, uncluttered consent cards.
// Free asks only what Free risks (audio/content egress under Free terms); only Paid carries financial authority.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
import { TaiConversation, type TaiTransportOption } from '../../src/components/tai/TaiConversation';
import { newTaiSession } from '../../src/utils/tai/sessionProtocol';

let network = 0; globalThis.fetch = (async () => { network++; throw Error('No live provider calls'); }) as typeof fetch;
const text = (n: TestRenderer.ReactTestInstance): string => n.children.map(c => typeof c === 'string' ? c : text(c)).join(' ');

await provesAsync({ claim: 'v6841.gemini_tier_consent', id: 'v6841r3.rail_free_paid_separate_cards', evidence: 'production-mount', sourceRef: 'Actual shared TAI rail → tier card → explicit Start callback' }, async () => {
  const transports: TaiTransportOption[] = [
    { mode: 'text', label: 'Notes only', available: true, egress: 'none', billing: 'None', privacy: 'None', ratePerMinuteUsd: null, rateSource: null, rateAsOf: null, bargeIn: 'stop-control-only' },
    ...(['free', 'paid'] as const).map(tier => ({ mode: `gemini-live-${tier}` as const, label: `Google ${tier}`, available: true, egress: 'google-live' as const, tier, profileId: tier === 'free' ? 'gemini-live-free' : 'gemini-existing-paid', profileRevision: 1,
      billing: tier === 'free' ? 'Eligible Free model input/output is $0; tier unverified.' : 'Paid token session.', privacy: `${tier} exact terms`, costClass: tier === 'free' ? 'conditional-free' as const : 'paid' as const,
      ratePerMinuteUsd: null, rateSource: 'Dated canonical rates', rateAsOf: '2026-10-14', tokenRatesLabel: 'Paid USD per million tokens', bargeIn: 'natural' as const, readiness: 'ready' as const })),
  ];
  const starts: any[] = [];
  const session = { ...newTaiSession({ sessionId: 'r3-rail', mode: 'text', at: 1 }), state: 'idle' as const };
  let r!: TestRenderer.ReactTestRenderer;
  const render = () => <TaiConversation session={session} transports={transports} voices={{}} voiceIds={{}} composer={<div />} onVoice={() => {}} onLoadVoices={() => {}} onProbe={() => {}} onStart={(...a) => starts.push(a)} onStop={() => {}} onInterrupt={() => {}} />;
  const el = (prop: string) => r.root.findAll(n => typeof n.type === 'string' && n.props[prop] !== undefined)[0];
  const pick = async (mode: string) => act(async () => r.root.findAll(n => typeof n.type === 'string' && n.props['data-tai-mode-option'] === mode)[0].props.onClick());
  const card = () => r.root.find(n => n.type === 'fieldset' && n.props['aria-label'] === 'Google Live session consent');
  const start = () => r.root.findByProps({ 'data-tai-session': 'start' });
  try {
    await act(async () => { r = TestRenderer.create(render()); });

    await pick('gemini-live-free');
    const free = text(card());
    assert.equal(card().props['data-tier'], 'free');
    assert.equal(r.root.findAll(n => n.props['aria-label'] === 'Google advisory target').length, 0, 'Free shows no dollar target');
    assert.doesNotMatch(free, /Advisory|Hard Stop|not a ceiling|alert target/i, 'Free consent carries no financial language');
    assert.equal(card().findAll(n => n.type === 'div' && String(n.props.className ?? '').split(' ').includes('ui-disclosure')).length, 0, 'Free card has no disclosure folds');
    assert.equal(r.root.findAll(n => n.type === 'button' && n.props.role === 'switch' && /^Approve one|Send this session/.test(String(n.props['aria-label']))).length, 1, 'exactly one consent row')   // v6.8.8.3 Gate C: a switch labelled with the consent, not a checkbox label;
    assert.match(free, /Free terms/);
    assert.equal(start().props.disabled, true, 'audio egress still needs explicit approval');
    await act(async () => el('data-google-live-consent').props.onClick());
    assert.equal(start().props.disabled, false);
    assert.match(text(start()), /Start Free session/);
    await act(async () => start().props.onClick());
    assert.equal(starts.at(-1)[0], 'gemini-live-free');
    assert.equal(starts.at(-1)[1].budgetMode, undefined); assert.equal(starts.at(-1)[1].allowUnknownExposure, undefined);

    await pick('gemini-live-paid');
    const paid = text(card());
    assert.equal(card().props['data-tier'], 'paid');
    assert.equal(r.root.findAll(n => n.type === 'input' && n.props['aria-label'] === 'Google advisory target').length, 1, 'Paid shows its alert target inline');
    assert.match(paid, /Unknown until Google reports usage/); assert.match(paid, /not a ceiling/);
    assert.equal(card().findAll(n => n.type === 'div' && String(n.props.className ?? '').split(' ').includes('ui-disclosure')).length, 0, 'Paid has no fold (v6.8.8.3 G2b: the rail has none)');
    assert.equal(card().findAll(n => n.type === 'p' && String(n.props.className ?? '').split(' ').includes('taui-rate-source')).length, 1, 'the pricing source is one plain line');
    assert.match(paid, /Pricing source/);
    assert.equal(el('data-google-live-consent').props['aria-checked'], false, 'tier switch clears approval');
    await act(async () => r.root.find(n => n.type === 'input' && n.props['aria-label'] === 'Google advisory target').props.onChange({ target: { value: '0' } }));
    assert.equal(el('data-google-live-consent').props.disabled, true, 'Paid cannot be approved without a positive target');
    await act(async () => r.root.find(n => n.type === 'input' && n.props['aria-label'] === 'Google advisory target').props.onChange({ target: { value: '0.5' } }));
    await act(async () => el('data-google-live-consent').props.onClick());
    await act(async () => start().props.onClick());
    assert.equal(starts.at(-1)[0], 'gemini-live-paid');
    assert.equal(starts.at(-1)[1].budgetMode, 'advisory'); assert.equal(starts.at(-1)[1].allowUnknownExposure, true); assert.equal(starts.at(-1)[1].budgetUsd, 0.5);
    assert.equal(network, 0);
  } finally { await act(async () => r.unmount()); }
});

finishEvidenceSuite('v6.8.4.1 R3 Gemini Live rail');
