// v6.8.5 M8 — Governor preferences mounted: first pass, when unsure, fresh information, Apple data access, and the
// Apple candidate's promotion card (each step needs the owner's tick; Apple cannot be the first pass before it is
// promoted to default first pass). Lab store only; no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import TestRenderer, { act } from 'react-test-renderer';
import { GovernorPreferences } from '../../src/components/GovernorPreferences';
import { getLabState, loadLab, resetLabProjectionForTests, applePromotionOf } from '../../src/utils/governor/store';
import { governorFirstPass } from '../../src/utils/governor/protocol';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const text = (n: TestRenderer.ReactTestInstance | string): string => typeof n === 'string' ? n : n.children.map(text).join('');
const settle = (ms = 30) => act(async () => { await new Promise(r => setTimeout(r, ms)); });

await provesAsync({ claim: ['v685.governor_preferences', 'v685.apple_governor'], id: 'v685.m8.governor_preferences_and_apple_promotion_mounted', evidence: ['production-mount', 'production-behavior'], sourceRef: 'GovernorPreferences → updateLab / setApplePromotion (lab store)' }, async () => {
  resetLabProjectionForTests(); await loadLab(true);
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<GovernorPreferences />); });
  const radio = (group: string, name: string) => r.root.findAll(n => n.props.role === 'radiogroup' && n.props['aria-label'] === group)[0].findAll(n => n.type === 'button' && text(n) === name)[0];
  assert.equal(radio('Governor first pass', 'Qwen').props['aria-checked'], true, 'stated default: Qwen');
  assert.equal(radio('When the first pass is unsure', 'Ask me').props['aria-checked'], true, 'stated default: ask');
  assert.match(text(r.root.findAll(n => n.props['data-gp-fresh'])[0]), /existing tools and approval cards only/);
  for (const k of ['calendar', 'screen', 'files']) assert.equal(r.root.findAll(n => n.props['aria-label'] === `Apple data access: ${k}`)[0].props.checked, false, `${k} off by default`);
  // Apple cannot be the first pass before its promotion.
  await act(async () => { radio('Governor first pass', 'Apple on-device').props.onClick(); }); await settle();
  assert.equal(governorFirstPass(getLabState().preferences.policy).firstPass, 'qwen');
  assert.match(text(r.root), /only after you promote it to "default first pass"/);
  // Promotion: the button needs the tick.
  const promote = () => r.root.findAll(n => n.type === 'button' && /^Promote to/.test(text(n)))[0];
  assert.equal(promote().props.disabled, true);
  await act(async () => { r.root.findAll(n => n.props['aria-label'] === 'Accept promotion to shadow')[0].props.onChange({ target: { checked: true } }); });
  await act(async () => { promote().props.onClick(); }); await settle(60);
  assert.equal(applePromotionOf(getLabState()).stage, 'shadow');
  assert.equal(r.root.findAll(n => n.props['data-apple-stage'])[0].props['data-apple-stage'], 'shadow');
  await act(async () => { r.root.findAll(n => n.props['aria-label'] === 'Accept promotion to default-first-pass')[0].props.onChange({ target: { checked: true } }); });
  await act(async () => { promote().props.onClick(); }); await settle(60);
  await act(async () => { radio('Governor first pass', 'Apple on-device').props.onClick(); }); await settle(60);
  assert.equal(governorFirstPass(getLabState().preferences.policy).firstPass, 'apple-on-device', 'now it can be chosen');
  // Stepping back from default first pass also returns the first pass to Qwen.
  await act(async () => { r.root.findAll(n => n.type === 'button' && text(n) === 'Step back to shadow')[0].props.onClick(); }); await settle(60);
  assert.equal(applePromotionOf(getLabState()).stage, 'shadow'); assert.equal(governorFirstPass(getLabState().preferences.policy).firstPass, 'qwen');
  await act(async () => r.unmount());
});

finishEvidenceSuite('v6.8.5 M8 Governor preferences and Apple promotion, mounted');
