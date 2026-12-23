// v6.8.8.12 session 3, Gate 0 (0.2; Ty 12-23: "Hub session: $0.00" after real paid calls). Protects: the Hub's session total is the
// sum of its parts (jobs, fact gathering, Decision checks, the Decision Lab); a call with no reported cost is counted as such, never
// as $0; a fraction of a cent is never shown as $0.00; the top bar's chip says the parts on hover, lists them in a popover that
// Escape closes, and a real Decision check's cost reaches it. Stubbed network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { HubSessionChip } from '../../src/components/HubSessionChip';
import { addHubSessionSpend, hubSessionSpend, hubSessionSpendParts, hubSessionSpendRevision, resetHubSessionSpend, subscribeHubSessionSpend, hubUsd, hubSpendRows, hubSpendWords } from '../../src/utils/hubSessionSpend';
import { runDecisionCheck, decisionCheckReady, yesNo } from '../../src/utils/decisionCheck';
import { setActivityTransportForTests } from '../../src/utils/tai/activity/client';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };

proves({ ...C, id: 'v68812.s3.spend.the_total_is_the_sum_of_its_parts', sourceRef: 'utils/hubSessionSpend.ts addHubSessionSpend' }, () => {
  resetHubSessionSpend();
  let told = 0; const offBad = subscribeHubSessionSpend(() => { throw new Error('a bad reader'); }), off = subscribeHubSessionSpend(() => { told++; });
  const empty = hubSessionSpendParts(), rev = hubSessionSpendRevision();
  for (const bad of [0, -1, NaN, Infinity, -Infinity]) addHubSessionSpend(bad, 'checks');
  assert.equal(hubSessionSpendParts(), empty, 'the same object until something is spent'); assert.equal(told, 0); assert.equal(hubSessionSpendRevision(), rev);
  addHubSessionSpend(0.12); addHubSessionSpend(0.0184, 'facts'); addHubSessionSpend(0.0004, 'checks'); addHubSessionSpend(0.03);
  const s = hubSessionSpendParts();
  assert.ok(Math.abs(s.parts.jobs - 0.15) < 1e-12, 'a job is the default part');
  assert.deepEqual([s.parts.facts, s.parts.checks, s.parts.lab, s.unpriced], [0.0184, 0.0004, 0, 0]);
  assert.ok(Math.abs(s.total - Object.values(s.parts).reduce((a, b) => a + b, 0)) < 1e-12);
  assert.equal(hubSessionSpend(), s.total); assert.equal(told, 4);
  addHubSessionSpend(null, 'facts'); addHubSessionSpend(null, 'checks');
  assert.equal(hubSessionSpendParts().unpriced, 2); assert.equal(hubSessionSpend(), s.total, 'no price adds no dollars');
  assert.match(hubSpendWords(hubSessionSpendParts()), /2 calls without a price$/);
  resetHubSessionSpend(); assert.deepEqual([hubSessionSpend(), hubSessionSpendParts().unpriced], [0, 0]);
  addHubSessionSpend(null); assert.match(hubSpendWords(hubSessionSpendParts()), /1 call without a price$/);
  resetHubSessionSpend(); assert.equal(hubSessionSpendParts().unpriced, 0, 'reset clears an unpriced count alone');
  off(); offBad();
});

proves({ ...C, id: 'v68812.s3.spend.a_fraction_of_a_cent_is_never_zero', sourceRef: 'utils/hubSessionSpend.ts hubUsd / hubSpendRows / hubSpendWords' }, () => {
  assert.deepEqual([0, 0.0004, 0.00001, 0.0001, 0.0099, 0.01, 0.0184, 1.5].map(hubUsd), ['$0.00', '$0.0004', '<$0.0001', '$0.0001', '$0.0099', '$0.01', '$0.02', '$1.50']);
  assert.equal(hubUsd(NaN), '—');
  resetHubSessionSpend();
  assert.equal(hubSpendWords(hubSessionSpendParts()), 'Jobs $0.00 · Fact gathering $0.00 · Decision checks $0.00');
  addHubSessionSpend(0.0004, 'lab');
  assert.deepEqual(hubSpendRows(hubSessionSpendParts()).map(r => r.label), ['Jobs', 'Fact gathering', 'Decision checks', 'Decision Lab']);
  assert.match(hubSpendWords(hubSessionSpendParts()), /Decision Lab \$0\.0004$/);
  resetHubSessionSpend();
});

const q = (s: string) => document.querySelector(s) as HTMLElement | null;
const props = (el: Element) => (el as unknown as Record<string, any>)[Object.keys(el).find(k => k.startsWith('__reactProps'))!];
const host = document.createElement('div'); document.querySelector('.topbar')!.appendChild(host);
const root = createRoot(host);
await act(async () => root.render(<HubSessionChip />));
const chip = () => q('[data-hub-session-chip]')!;
const figure = () => q('[data-session-spend="hub"]')!.textContent;

await provesAsync({ claim: undefined as never, evidence: 'production-mount', id: 'v68812.s3.spend.the_chip_says_its_parts_and_opens_them', sourceRef: 'components/HubSessionChip.tsx' }, async () => {
  assert.equal(figure(), '$0.00'); assert.equal(chip().getAttribute('aria-expanded'), 'false'); assert.equal(q('[data-hub-session-parts]'), null);
  await act(async () => { addHubSessionSpend(0.12); addHubSessionSpend(0.0184, 'facts'); addHubSessionSpend(0.0004, 'checks'); });
  assert.equal(figure(), '$0.14');
  assert.equal(chip().getAttribute('title'), 'Jobs $0.12 · Fact gathering $0.02 · Decision checks $0.0004. Since LocAI opened.');
  await act(async () => chip().click());
  assert.equal(chip().getAttribute('aria-expanded'), 'true');
  const rows = () => [...document.querySelectorAll('[data-hub-spend]')].map(r => [r.getAttribute('data-hub-spend'), r.querySelector('dd')!.textContent]);
  assert.deepEqual(rows(), [['jobs', '$0.12'], ['facts', '$0.02'], ['checks', '$0.0004']], 'no Decision Lab row until it spends');
  assert.equal(q('[data-hub-spend-unpriced]'), null);
  await act(async () => { addHubSessionSpend(0.05, 'lab'); addHubSessionSpend(null, 'facts'); });
  assert.deepEqual(rows().at(-1), ['lab', '$0.05']);
  assert.match(q('[data-hub-spend-unpriced]')!.textContent!, /^One call came back without a price/);
  assert.match(chip().getAttribute('title')!, /Decision Lab \$0\.05 · 1 call without a price/);
  const dialog = q('[data-hub-session-parts]')!;
  assert.equal(dialog.getAttribute('role'), 'dialog');
  await act(async () => { props(dialog).onKeyDown({ key: 'Escape', stopPropagation() {} }); });
  assert.equal(q('[data-hub-session-parts]'), null); assert.equal(chip().getAttribute('aria-expanded'), 'false');
  await act(async () => resetHubSessionSpend());
  assert.equal(figure(), '$0.00'); assert.doesNotMatch(chip().getAttribute('title')!, /Decision Lab|without a price/);
});

await provesAsync({ ...C, id: 'v68812.s3.spend.a_real_decision_check_reaches_the_chip_below_a_cent', sourceRef: 'decisionCheck.runDecisionCheck onSpend → addHubSessionSpend(usd, "checks")' }, async () => {
  globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init!.body));
    const answers = Object.fromEntries(Object.keys(body.questions).map(id => [id, { type: 'noul', noul: 0.9, confidence: 0.9 }]));
    return new Response(JSON.stringify({ answers, usage: { total_input_tokens: 4000, total_output_tokens: 0 } }));
  }) as typeof fetch;
  setActivityTransportForTests((async () => ({ ok: true, status: 200, json: async () => ({ entry: { id: 'a' } }) } as Response)) as typeof fetch);
  let r!: Awaited<ReturnType<typeof runDecisionCheck>>;
  await act(async () => { r = await runDecisionCheck({ items: [yesNo('a', 'Fact A', 'Is A so?', true, { good: 'A.', bad: 'Not A.' })], input: 'evidence', purpose: { space: 'hub', operation: 'test-check', reason: 'test' }, ready: decisionCheckReady({ gemini: 'gm-fixture', openai: '' }, null), onSpend: usd => addHubSessionSpend(usd, 'checks') }); });
  setActivityTransportForTests(null);
  assert.equal(r.error, undefined); assert.ok(r.usd! > 0 && r.usd! < 0.01, `sub-cent: ${r.usd}`);
  assert.equal(hubSessionSpendParts().parts.checks, r.usd);
  assert.equal(figure(), `$${r.usd!.toFixed(4)}`);
  assert.match(chip().getAttribute('title')!, new RegExp(`Decision checks \\$${r.usd!.toFixed(4).replace('.', '\\.')}`));
});

await act(async () => root.unmount()); resetHubSessionSpend();
finishEvidenceSuite('v6.8.8.12 s3 Gate 0 · the Hub session chip counts every paid part · $0');
