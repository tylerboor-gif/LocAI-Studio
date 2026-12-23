// v6.8.8.12 session 2A (B1): Gemini Decision 2 in the real Decision Lab. Protects that it is a candidate beside Luna in a new lab
// and is added to a lab stored before it (which keeps everything else), that each cloud judge is given its own provider's key and
// never the other's, that the preview says who the request goes to, that an audition runs end to end and is charged to Gemini,
// that Compare sets it against Luna on the same case, and that the two new preferences are stored and read. Stubbed network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { DecisionLab } from '../../src/pages/DecisionLab';
import { BannerSlot } from '../../src/components/TipsSlot';
import { getLabState, loadLab, resetLabProjectionForTests } from '../../src/utils/governor/store';
import { firstPassCandidate, governorFirstPass, GEMINI_DECISION, LUNA, QWEN, APPLE } from '../../src/utils/governor/protocol';
import { idbAtomicUpdate } from '../../src/utils/idb';
import { getLedger } from '../../src/utils/ledger';
import { saveLabView } from '../../src/utils/tai/insights/labNav';
import { governorContext, decisionFixture } from '../support/governorFixtures';
import { switchByLabel, chooseOption, selectOptions } from '../support/uiBlocks';
import { until } from '../support/fixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

type N = TestRenderer.ReactTestInstance;
const text = (n: N | string): string => (typeof n === 'string' ? n : n.children.map(text).join(''));
const settle = () => act(async () => { await new Promise(r => setTimeout(r, 30)); });
let r!: TestRenderer.ReactTestRenderer;
const button = (label: string) => r.root.findAll(n => n.type === 'button' && text(n) === label)[0];
const click = async (label: string) => { assert.ok(button(label), `button: ${label}`); await act(async () => button(label)!.props.onClick()); await settle(); };
const spends: Array<[number, string]> = [];
const sent: Array<{ url: string; headers: Headers; body: any }> = [];
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input), body = init?.body ? JSON.parse(String(init.body)) : null;
  if (!/decisions/.test(url)) return new Response('{}', { headers: { 'Content-Type': 'application/json' } });
  sent.push({ url, headers: new Headers(init!.headers), body });
  const run = getLabState().runs.at(-1)!, set = run.results[0]!.questions;
  if (url.startsWith('/openai/')) return new Response(JSON.stringify(decisionFixture(set)));
  const answers = Object.fromEntries(Object.entries(body.questions as Record<string, any>).map(([id, q]) => {
    if (q.type === 'noul') return [id, { type: 'noul', noul: 0.9, confidence: 0.9 }];
    const keys = q.type === 'choice' ? Object.keys(q.criteria) : q.criteria.map((_: string, i: number) => String(i));
    const probabilities = Object.fromEntries(keys.map((k: string, i: number) => [k, i ? 0 : 1]));
    return [id, q.type === 'choice' ? { type: 'choice', choice: keys[0], probabilities, confidence: 1 } : { type: 'score', score: 0, probabilities, confidence: 1 }];
  }));
  return new Response(JSON.stringify({ answers, usage: { total_input_tokens: 500, total_output_tokens: 0 } }));
}) as typeof fetch;

const mount = async (keys: { openai?: string; gemini?: string }) => {
  saveLabView({ lens: 'governor', tab: 'overview' });
  await act(async () => { r = TestRenderer.create(<><BannerSlot /><DecisionLab active apiKey={keys.openai ?? ''} geminiKey={keys.gemini ?? ''} context={governorContext} onSpend={(usd, p) => spends.push([usd, p])} /></>); });
  await settle();
};
const unmount = () => act(async () => r.unmount());
const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };

await provesAsync({ ...C, id: 'v68812.s2a.lab.candidate_in_new_and_old_labs', sourceRef: 'governor/store initial + decode; DecisionLab Candidate select' }, async () => {
  await loadLab(true);
  assert.deepEqual(getLabState().candidates.map(c => c.id), [LUNA.id, GEMINI_DECISION.id, QWEN.id, APPLE.id], 'a new lab');
  /* A lab stored before Gemini Decision 2 existed. */
  const old = structuredClone(getLabState());
  old.candidates = old.candidates.filter(c => c.id !== GEMINI_DECISION.id);
  old.preferences.scope = 'standard';
  await idbAtomicUpdate(['governor:lab:v1'], () => ({ 'governor:lab:v1': JSON.stringify(old) }));
  resetLabProjectionForTests(); await loadLab(true);
  const now = getLabState();
  assert.equal(now.candidates.filter(c => c.id === GEMINI_DECISION.id).length, 1, 'added once');
  assert.deepEqual(now.candidates.filter(c => c.id !== GEMINI_DECISION.id), old.candidates, 'the stored candidates are untouched');
  assert.equal(now.preferences.scope, 'standard');
  await mount({ openai: 'oa-fixture', gemini: 'gm-fixture' });
  const offered = await selectOptions(r.root, 'Candidate', act);
  assert.ok(offered.includes(GEMINI_DECISION.id) && offered.includes(LUNA.id), offered.join(', '));
  await unmount();
});

await provesAsync({ ...C, id: 'v68812.s2a.lab.each_judge_gets_only_its_own_key', sourceRef: 'DecisionLab keyFor → runAudition → adapterFor(candidate).decide' }, async () => {
  for (const [candidate, keys, name] of [[GEMINI_DECISION, { openai: 'oa-fixture' }, 'Gemini'], [LUNA, { gemini: 'gm-fixture' }, 'OpenAI']] as const) {
    sent.length = 0;
    await mount(keys);
    await chooseOption(r.root, 'Candidate', candidate.id, act); await settle();
    assert.match(text(r.root), new RegExp(`Connect ${name} in Account`));
    await act(async () => switchByLabel(r.root, 'Select Quick question').props.onClick());
    await click('Preview audition');
    await act(async () => switchByLabel(r.root, 'Approve unknown output exposure (no hard provider cap)').props.onClick()); await settle();
    await click('Preview selected cases');
    assert.equal(button('Approve evidence and run')!.props.disabled, true, `the other provider's key does not run ${candidate.label}`);
    assert.match(text(r.root), new RegExp(`Connect ${name} in its Account page before running`));
    assert.equal(sent.length, 0);
    await unmount();
    resetLabProjectionForTests(); await loadLab(true);
  }
});

await provesAsync({ ...C, id: 'v68812.s2a.lab.audition_end_to_end_and_compare', sourceRef: 'DecisionLab preview → approve → geminiDecision adapter → Results; Compare PairedComparison(GEMINI_DECISION)' }, async () => {
  sent.length = 0; spends.length = 0;
  const before = getLedger().length;
  await mount({ openai: 'oa-fixture', gemini: 'gm-fixture' });
  const run = async (candidate: typeof LUNA, says: RegExp) => {
    await click('Cases');
    await chooseOption(r.root, 'Candidate', candidate.id, act); await settle();
    if (switchByLabel(r.root, 'Select Quick question').props['aria-checked'] !== true) await act(async () => switchByLabel(r.root, 'Select Quick question').props.onClick());
    await click(button('Preview audition') ? 'Preview audition' : 'Preview selected cases');
    if (button('Approve evidence and run')?.props.disabled) {
      await act(async () => switchByLabel(r.root, 'Approve unknown output exposure (no hard provider cap)').props.onClick()); await settle();
      await click('Preview selected cases');
    }
    assert.match(text(r.root), says);
    const runs = getLabState().runs.length;
    await click('Approve evidence and run');
    await act(async () => until(() => getLabState().runs.length === runs + 1 && getLabState().runs.at(-1)!.status !== 'running', `${candidate.label} audition`));
    await settle();
    assert.equal(getLabState().runs.at(-1)!.status, 'completed', JSON.stringify(getLabState().runs.at(-1)!.results[0]));
  };
  await run(GEMINI_DECISION as typeof LUNA, /The exact request below goes to Google on your explicit approval/);
  assert.equal(sent.length, 1);
  assert.equal(sent[0]!.url, '/gemini/v1beta/decisions');
  assert.equal(sent[0]!.headers.get('x-goog-api-key'), 'gm-fixture');
  assert.equal(sent[0]!.headers.get('authorization'), null);
  assert.ok(!JSON.stringify([...sent[0]!.headers, sent[0]!.body]).includes('oa-fixture'), 'never the OpenAI key');
  assert.equal(sent[0]!.body.input, JSON.stringify(getLabState().runs.at(-1)!.results[0]!.projection!.payload));
  assert.deepEqual(spends.map(s => s[1]), ['gemini'], 'the running total it is charged to');
  assert.equal(getLedger().length, before + 1);
  assert.match(text(r.root), /Audition results/); assert.match(text(r.root), /Gemini Decision 2/);
  await run(LUNA, /The exact request below goes to OpenAI on your explicit approval/);
  assert.equal(sent.length, 2);
  assert.equal(sent[1]!.url, '/openai/v1/decisions');
  assert.equal(sent[1]!.headers.get('authorization'), 'Bearer oa-fixture');
  assert.equal(sent[1]!.headers.get('x-goog-api-key'), null);
  assert.ok(!JSON.stringify([...sent[1]!.headers, sent[1]!.body]).includes('gm-fixture'), 'never the Gemini key');
  assert.deepEqual(spends.map(s => s[1]), ['gemini', 'openai']);
  await click('Compare');
  const paired = r.root.findAll(n => n.type === 'section' && n.props['aria-label'] === 'Paired comparison');
  const mine = paired.find(s => text(s).startsWith('Gemini Decision 2 ↔ Luna · head to head'));
  assert.ok(mine, paired.map(s => text(s).slice(0, 60)).join(' | '));
  assert.match(text(mine!), /1 matched case ·/);
  assert.match(text(mine!), /Gemini Decision 2 provider charge\$0\.000050 derived from usage receipts/);
  assert.match(text(mine!), /Luna provider charge\$0\.000008 derived/);
  assert.doesNotMatch(text(mine!), /first decision|warm|no provider request/, 'no local-compute lines for a cloud judge');
  await unmount();
});

await provesAsync({ ...C, id: 'v68812.s2a.lab.new_preferences', sourceRef: 'GovernorPreferences → policy.firstPass / whenUnsure → protocol.firstPassCandidate' }, async () => {
  await mount({ openai: 'oa-fixture', gemini: 'gm-fixture' });
  await click('Preferences');
  const radio = (label: string) => r.root.findAll(n => n.type === 'button' && n.props.role === 'radio' && text(n) === label)[0]!;
  for (const label of ['Gemini Decision 2', 'Escalate to Gemini Decision 2']) { await act(async () => radio(label).props.onClick()); await settle(); }
  await act(async () => until(() => getLabState().preferences.policy.whenUnsure === 'escalate-gemini-decision', 'the preference to be stored'));
  const policy = getLabState().preferences.policy;
  assert.equal(policy.firstPass, 'gemini-decision');
  assert.equal(governorFirstPass(policy).whenUnsure, 'escalate-gemini-decision');
  assert.equal(firstPassCandidate(policy, 'advisory'), 'gemini-decision', 'not quietly replaced by Qwen');
  assert.equal(radio('Gemini Decision 2').props['aria-checked'], true);
  assert.match(text(r.root), /so TIA will not run it for you/);
  await unmount();
});

finishEvidenceSuite('v6.8.8.12 s2A B1 · Gemini Decision 2 in the Decision Lab · $0');
