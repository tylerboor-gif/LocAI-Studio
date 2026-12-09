// v6.8.8.7 session 5, Gate U1, mounted and pure: the top-bar chip shows the SELECTED paid model's own dollars beside its own
// provider's mark (not the run's total), and its hover line lists each model with its own dollars when another paid model also
// answered this run. The real brains/paidSpend.ts and the real TiaQuotaChip on the real paid state; keys are made up; the private
// cloud's account is a stand-in that answers 503; no model, no provider call, no network. $0. Rows are made up; "another run" is
// a row stamped with another run's name; nothing reads today's date (rows are stamped at the moment each test runs).
// Proves: paidSpendOfModel sums only this run's rows of that one model (turns, unpriced counted; another run's rows and other models'
// rows never count); paidSpendByModel lists this run's models in the order each first answered, each with its own sum, and
// nothing for another run; the chip, with Gemini 4 Hydrogen ($0.02) then Claude Sonnet 5.5 ($0.05) answering this run and Claude
// selected, shows Claude's glyph with $0.05 (not $0.07) and its hover line lists both models with their own dollars, still
// leading with its own model's words; selecting Hydrogen shows Gemini's glyph with $0.02; one model only: no list; no paid
// choice: no paid part; another run's rows change nothing on the chip.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TiaQuotaChip } from '../../src/components/TiaQuotaChip';
import { PROVIDER_GLYPH } from '../../src/providerTints';
import { paidSpendOfModel, paidSpendByModel, paidSpend, noteSpend, setPaidChoice, setPaidKeysForTests, resetPaidBrainForTests, paidModelOf, PAID_SPEND_KEY, type PaidSpendRow } from '../../src/utils/tai/brains/paidBrain';
import { resetPccAccountForTests, setPccAccountTransportForTests } from '../../src/utils/tai/brains/pccAccount';
import { resetModelConfigForTests } from '../../src/utils/tai/modelConfig';
import { saveCloudPrefs, CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const ID = (s: string) => `v6887.s5.u1.${s}`;
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node, innerWidth: 1440, innerHeight: 900 });
const KEYS = { gemini: 'made-up-gemini-key', anthropic: 'made-up-claude-key' };
const fresh = () => { resetPaidBrainForTests(); localStorage.clear(); resetPccAccountForTests(); resetModelConfigForTests(); saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS }); setPaidKeysForTests(p => KEYS[p]); };
const H = 'gemini-4-hydrogen', S = 'claude-sonnet-5-5';
/** A row of an earlier run of LocAI, stamped just before now (kept by the 30-day rule). */
const otherRun = (o: Partial<PaidSpendRow>) => { const rows: PaidSpendRow[] = JSON.parse(localStorage.getItem(PAID_SPEND_KEY) ?? '[]'); rows.push({ at: Date.now() - 1000, run: 'an-earlier-run', conversation: 'old', model: H, usd: 9.99, what: 'answer', ...o }); localStorage.setItem(PAID_SPEND_KEY, JSON.stringify(rows)); };
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
const mount = async (el: React.ReactElement, ms = 120) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(el)); await settle(ms);
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const q = (h: ParentNode, sel: string) => h.querySelector(sel) as HTMLElement;

proves({ ...C, id: ID('paidSpendOfModel_and_paidSpendByModel_count_this_runs_rows_of_each_model_only'), sourceRef: 'brains/paidSpend.ts paidSpendOfModel, paidSpendByModel' }, () => {
  fresh();
  assert.deepEqual(paidSpendOfModel(H), { usd: 0, turns: 0, unpriced: 0 }); assert.deepEqual(paidSpendByModel(), [], 'nothing answered: no models');
  noteSpend(0.02, { model: H, what: 'answer' }); noteSpend(0.05, { model: S, what: 'answer' }); noteSpend(0.01, { model: H, what: 'query' }); noteSpend(null, { model: H, what: 'answer' });
  otherRun({ model: H, usd: 9.99 }); otherRun({ model: 'gemini-4-neon', usd: 5 });
  const h = paidSpendOfModel(H); assert.ok(near(h.usd, 0.03)); assert.equal(h.turns, 3); assert.equal(h.unpriced, 1, 'a row with no price is counted, not guessed');
  const s = paidSpendOfModel(S); assert.ok(near(s.usd, 0.05)); assert.equal(s.turns, 1);
  assert.deepEqual(paidSpendOfModel('gemini-4-neon'), { usd: 0, turns: 0, unpriced: 0 }, 'a model only an earlier run used: nothing this run');
  assert.deepEqual(paidSpendByModel().map(x => x.model), [H, S], 'in the order each first answered; the other run\'s Neon is not listed');
  assert.ok(near(paidSpendByModel()[0]!.spend.usd, 0.03)); assert.ok(near(paidSpendByModel()[1]!.spend.usd, 0.05));
  assert.ok(near(paidSpend().usd, 0.08), 'the run\'s total is the sum of its models\' own, and still excludes other runs');
  fresh();
});

const served = () => (async () => new Response('{}', { status: 503 })) as unknown as typeof fetch;
await provesAsync({ ...C, id: ID('the_chip_shows_the_selected_models_own_dollars_and_lists_each_model_in_its_hover_when_two_answered'), sourceRef: 'TiaQuotaChip.tsx (paidSpendOfModel, paidSpendByModel, eachLine in the title)' }, async () => {
  fresh(); setPccAccountTransportForTests(served());
  const m = await mount(<TiaQuotaChip />);
  const chip = () => q(m.host, '[data-tia-quota-chip]'), spend = () => q(m.host, '[data-tia-paid-spend]');
  const hy = paidModelOf(H)!, so = paidModelOf(S)!;
  try {
    assert.equal(spend(), null, 'no paid choice: no paid part');
    // Hydrogen answered for $0.02, then Sonnet 5.5 for $0.05, both this run; an earlier run's rows must not count
    await act(async () => { setPaidChoice({ model: hy.id, level: 'low', maxOutput: 2048 }); noteSpend(0.02, { conversation: 'c', model: H, what: 'answer' }); otherRun({ model: S, usd: 7 }); }); await settle(40);
    assert.equal(spend().textContent, ` · ${PROVIDER_GLYPH.gemini} $0.02`, 'one model only: its own dollars, its own mark'); assert.doesNotMatch(chip().title, /This run:/, 'one model only: no list');
    assert.match(chip().title, /Gemini 4 Hydrogen: \$0\.02 this session, on your own key\.$/);
    await act(async () => { setPaidChoice({ model: so.id, level: 'low', maxOutput: 2048 }); noteSpend(0.05, { conversation: 'c', model: S, what: 'answer' }); }); await settle(40);
    assert.equal(spend().textContent, ` · ${PROVIDER_GLYPH.anthropic} $0.05`, 'Claude selected: Claude\'s mark with its own $0.05, not the run\'s $0.07'); assert.equal(q(m.host, '[data-tia-paid-spend] [aria-label]').getAttribute('aria-label'), 'Claude Sonnet 5.5');
    assert.match(chip().title, /Claude Sonnet 5\.5: \$0\.05 this session, on your own key\. This run: Gemini 4 Hydrogen \$0\.02; Claude Sonnet 5\.5 \$0\.05\.$/, `the hover lists each model with its own dollars: ${chip().title}`);
    assert.doesNotMatch(chip().title, /9\.99|\$7\.00|\$0\.07/, 'an earlier run\'s rows and the total are not in it');
    assert.doesNotMatch(chip().textContent!, /\$0\.07/);
    // back to Hydrogen: its own mark and its own dollars
    await act(async () => { setPaidChoice({ model: hy.id, level: 'low', maxOutput: 2048 }); }); await settle(40);
    assert.equal(spend().textContent, ` · ${PROVIDER_GLYPH.gemini} $0.02`); assert.match(chip().title, /This run: Gemini 4 Hydrogen \$0\.02; Claude Sonnet 5\.5 \$0\.05\.$/, 'the list is the run\'s, whoever is selected');
    // a selected model nothing has answered yet: $0.00, and the list still names the two that did
    await act(async () => { setPaidChoice({ model: 'gemini-4-neon', level: 'low', maxOutput: 2048 }); }); await settle(40);
    assert.equal(spend().textContent, ` · ${PROVIDER_GLYPH.gemini} $0.00`, 'a model that has not answered: $0.00 of its own'); assert.match(chip().title, /This run: Gemini 4 Hydrogen \$0\.02; Claude Sonnet 5\.5 \$0\.05\.$/);
  } finally { await m.unmount(); setPccAccountTransportForTests(null); fresh(); }
});

await provesAsync({ ...C, id: ID('an_earlier_runs_rows_alone_never_show_on_the_chip'), sourceRef: 'TiaQuotaChip.tsx (this run only)' }, async () => {
  fresh(); setPccAccountTransportForTests(served()); otherRun({ model: H, usd: 4.5 });
  const m = await mount(<TiaQuotaChip />);
  try {
    await act(async () => { setPaidChoice({ model: H, level: 'low', maxOutput: 2048 }); }); await settle(40);
    assert.equal(q(m.host, '[data-tia-paid-spend]').textContent, ` · ${PROVIDER_GLYPH.gemini} $0.00`, 'nothing this run: $0.00'); assert.doesNotMatch(q(m.host, '[data-tia-quota-chip]').title, /This run:|4\.50/);
  } finally { await m.unmount(); setPccAccountTransportForTests(null); fresh(); }
});

finishEvidenceSuite('v6887-s5-chip-own-spend');
