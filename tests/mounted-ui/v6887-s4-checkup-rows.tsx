// v6.8.8.7 session 4, Gate M mounted: TIA › Check-up's rows. The real InsightsSkills (with its real replay hook, pills and
// switch) and the real TiaQuotaChip on a stub launcher: made-up plans, no model, no network, no clock of today. $0.
// Proves: M1 each check that costs private-cloud calls is its own row (`data-sk-check-row` pcc and replay); when its plan is
// refused but overridable the row holds exactly one "Run it anyway" beside its own button and its override line under it, and
// there is none outside a row; an allowed plan, a limit (not overridable) and a paid seat have no such button; one row refused
// leaves the other's without; M3 the replay row says which brain sits in the seat and what the run costs; M5 the Check-up's
// "Your Mac commands, read on this Mac first: try it" toggle (v6.8.8.8 s3 R4) is off, flips the trial, and the chip says
// "trying commands read on this Mac" only while it is on.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { InsightsSkills } from '../../src/components/insights/InsightsSkills';
import { TiaQuotaChip } from '../../src/components/TiaQuotaChip';
import { DEEP_TRIAL_LABEL } from '../../src/components/insights/DeepTrial';
import type { InsightsTabProps } from '../../src/components/insights/types';
import { replayCalls } from '../../src/utils/tai/telemetry/replay';
import { setPccAccountTransportForTests, resetPccAccountForTests } from '../../src/utils/tai/brains/pccAccount';
import { setInsightsTransportForTests, type InsightsSummary } from '../../src/utils/tai/insights/client';
import { deepTrialOn, setDeepTrial } from '../../src/utils/tai/router/intents';
import { resetPaidBrainForTests, selectPaidCard, setPaidKeysForTests } from '../../src/utils/tai/brains/paidBrain';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
globalThis.fetch = (async () => { throw new Error('No launcher in this test'); }) as typeof fetch;
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = (ms = 30) => new Promise(r => setTimeout(r, ms));
const q = (h: ParentNode, sel: string) => h.querySelector(sel) as HTMLElement | null;
const qa = (h: ParentNode, sel: string) => [...h.querySelectorAll(sel)] as HTMLElement[];
const click = async (el: Element | null) => { assert.ok(el, 'the element to click exists'); await act(async () => { (el as HTMLElement).click(); await settle(); }); };
const mount = async (node: React.ReactNode) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(node); await settle(60); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};

const NOW = Date.UTC(2026, 10, 12), DAY = 86_400_000;
const summary = (): InsightsSummary => ({ generatedAt: NOW, range: '7d', since: NOW - 7 * DAY, turns: 10, retentionDays: 30,
  models: { apple: { turns: 5, lastUsed: NOW, firstWordsMs: [], wordsPerSecond: [], wholeTurnMs: [] }, qwen: { turns: 5, lastUsed: NOW, firstWordsMs: [], wordsPerSecond: [], wholeTurnMs: [] } },
  routing: { apple: 1, appleAssisted: 0, qwen: 0, web: 0, cloud: 0, none: 0 }, lastCheckup: { runId: 'r2', at: NOW - DAY, size: 'quick', osBuild: '27A100', graded: {}, skills: 3 },
  hardware: [{ at: NOW, memoryPressure: 'normal', thermalState: 'nominal', lowPowerMode: false, totalMemBytes: null, freeMemBytes: null, otherBytes: null, processes: {}, osBuild: '27A100' }], skills: [] });
const props: InsightsTabProps = { summary: summary(), error: null, reload: () => undefined, model: 'both', range: '7d', visible: true, open: () => undefined };

const OVER = (n: number) => ({ allowed: false, why: 'reserve', line: `It would spend ${n} calls, but the checks have 3 left. Nothing was sent.`, overridable: true, overrideLine: `Run it anyway: it would spend ${n} calls of Apple's private cloud and leave conversation about 52 of about 140.`, leftAfter: 52 });
const OK = { allowed: true, why: null, line: 'Plenty left.' };
const LIMIT = { allowed: false, why: 'limited', line: "Apple's private cloud is at its limit." };
/** The stub launcher: the check-up's list (with the private-cloud check's plan) and the account's plan for the replay. */
function serve(plans: { pcc: Record<string, unknown>; replay: Record<string, unknown> }) {
  setPccAccountTransportForTests(((async (url: string) => String(url).endsWith('/plan') ? new Response(JSON.stringify(plans.replay), { status: 200 }) : new Response('{}', { status: 404 })) as unknown) as typeof fetch);
  setInsightsTransportForTests((async (url: string) => {
    const path = String(url).replace('/launcher', ''), ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;
    if (path === '/tai/evals/status') return ok({ engine: 'swift', ready: true, firstRun: false, running: null });
    if (path === '/tai/evals/list') return ok({ subjects: {}, estimates: { quick: 120_000, full: 600_000 }, skills: [], privateCloud: { estimateMs: 60_000, calls: 12, skills: [], plan: plans.pcc } });
    return { ok: false, status: 404, json: async () => ({}) } as Response;
  }) as typeof fetch);
}
const clean = () => { setDeepTrial(false); resetPaidBrainForTests(); setPaidKeysForTests(() => 'made-up-key'); setPccAccountTransportForTests(null); resetPccAccountForTests(); setInsightsTransportForTests(null); };
const anyways = (h: ParentNode) => qa(h, 'button').filter(b => /^Run it anyway$/.test((b.textContent ?? '').trim()));
const rowOf = (h: ParentNode, id: 'pcc' | 'replay') => q(h, `[data-sk-check-row="${id}"]`)!;

await provesAsync({ ...C, id: 'v6887.s4.m1.each_check_is_its_own_row_with_one_run_it_anyway_beside_its_button_and_its_line_under_it', sourceRef: 'InsightsSkills.tsx data-sk-check-row, ReplayRunAnyway, ReplayOverrideLines' }, async () => {
  clean(); serve({ pcc: OVER(12), replay: OVER(28) });
  const m = await mount(<InsightsSkills {...props} />);
  try {
    const pcc = rowOf(m.host, 'pcc'), replay = rowOf(m.host, 'replay');
    assert.ok(pcc && replay && pcc !== replay, 'the private-cloud check and the replay are two rows');
    const all = anyways(m.host);
    assert.equal(all.length, 2, 'two checks refused: exactly two "Run it anyway" in the whole Check-up, one each');
    assert.ok(all.every(b => b.closest('[data-sk-check-row]')), 'none sits outside a row');
    assert.deepEqual([anyways(pcc).length, anyways(replay).length], [1, 1], 'exactly one in each row');
    assert.equal(anyways(pcc)[0], q(pcc, '[data-sk-pcc-run-anyway]')); assert.equal(anyways(replay)[0], q(replay, '[data-sk-replay-run-anyway]'));
    // beside its own button: the same button group
    assert.equal(q(pcc, '[data-sk-pcc-run-anyway]')!.parentElement, q(pcc, '[data-sk-start-pcc]')!.parentElement, 'the private-cloud button and its anyway share a group');
    assert.equal(q(replay, '[data-sk-replay-run-anyway]')!.parentElement, q(replay, '[data-sk-replay-start]')!.parentElement, 'the replay button and its anyway share a group');
    assert.equal((q(pcc, '[data-sk-start-pcc]') as HTMLButtonElement).disabled, true, 'the refused plan\'s own button is blocked'); assert.equal((q(replay, '[data-sk-replay-start]') as HTMLButtonElement).disabled, true);
    // its line under it, in its row, each saying its own numbers
    assert.match(q(pcc, '[data-sk-pcc-anyway]')?.textContent ?? '', /it would spend 12 calls/); assert.match(q(replay, '[data-sk-replay-anyway]')?.textContent ?? '', /it would spend 28 calls/);
    assert.equal(q(m.host, '[data-sk-pcc-anyway]')?.closest('[data-sk-check-row]'), pcc); assert.equal(q(m.host, '[data-sk-replay-anyway]')?.closest('[data-sk-check-row]'), replay);
    assert.equal(qa(m.host, '[data-sk-pcc-anyway]').length + qa(m.host, '[data-sk-replay-anyway]').length, 2, 'one line per row');
    const buttonsAt = (row: HTMLElement) => qa(row, 'button').map(b => b.getAttribute('data-sk-start-pcc') !== null || b.getAttribute('data-sk-replay-start') !== null ? 'check' : /^Run it anyway$/.test(b.textContent!.trim()) ? 'anyway' : 'other');
    assert.deepEqual(buttonsAt(pcc).filter(x => x !== 'other'), ['check', 'anyway'], 'the check, then its anyway'); assert.deepEqual(buttonsAt(replay).filter(x => x !== 'other'), ['check', 'anyway']);
  } finally { await m.unmount(); clean(); }
});

await provesAsync({ ...C, id: 'v6887.s4.m1.an_allowed_plan_a_limit_or_one_refused_check_leaves_the_other_rows_without_the_button', sourceRef: 'InsightsSkills.tsx data-sk-check-row, ReplayRunAnyway' }, async () => {
  const cases: Array<[string, { pcc: Record<string, unknown>; replay: Record<string, unknown> }, { pcc: number; replay: number }]> = [
    ['both allowed', { pcc: OK, replay: OK }, { pcc: 0, replay: 0 }],
    ['both at Apple\'s limit (never overridable)', { pcc: LIMIT, replay: LIMIT }, { pcc: 0, replay: 0 }],
    ['only the private-cloud check refused by the budget', { pcc: OVER(12), replay: OK }, { pcc: 1, replay: 0 }],
    ['only the replay refused by the budget', { pcc: OK, replay: OVER(28) }, { pcc: 0, replay: 1 }],
  ];
  for (const [what, plans, want] of cases) {
    clean(); serve(plans);
    const m = await mount(<InsightsSkills {...props} />);
    try {
      assert.deepEqual([anyways(rowOf(m.host, 'pcc')).length, anyways(rowOf(m.host, 'replay')).length], [want.pcc, want.replay], `${what}: the buttons in their rows`);
      assert.equal(anyways(m.host).length, want.pcc + want.replay, `${what}: and none anywhere else`);
      assert.equal(qa(m.host, '[data-sk-pcc-anyway], [data-sk-replay-anyway]').length, want.pcc + want.replay, `${what}: an override line only with its button`);
      if (want.pcc === 0 && want.replay === 0) assert.equal(qa(m.host, '[data-sk-pcc-run-anyway], [data-sk-replay-run-anyway]').length, 0);
    } finally { await m.unmount(); clean(); }
  }
});

await provesAsync({ ...C, id: 'v6887.s4.m3.the_replay_row_names_the_brain_in_the_seat_and_a_paid_seat_has_nothing_to_run_anyway', sourceRef: 'ConversationReplay.tsx ReplayArrangementPills, ReplayRunAnyway; replay.ts replayRunLine, replayPlan' }, async () => {
  clean(); serve({ pcc: OK, replay: OVER(28) });
  let m = await mount(<InsightsSkills {...props} />);
  try {
    const row = rowOf(m.host, 'replay');
    assert.equal(q(row, '[data-sk-replay-arrangement]')!.getAttribute('data-sk-replay-seat'), 'pcc');
    assert.ok(q(row, '[data-sk-replay-this-run]')!.textContent!.includes(`Apple's private cloud · As she is · about ${replayCalls('as-is')} private-cloud calls`), 'the private cloud: its calls');   // rewritten in v6.8.8.8 s1 B4: the line moved out of the plan words
  } finally { await m.unmount(); }
  // the paid card chosen: the refused account plan is not asked, nothing to run anyway, the line says dollars
  selectPaidCard(true);
  m = await mount(<InsightsSkills {...props} />);
  try {
    const row = rowOf(m.host, 'replay');
    assert.equal(q(row, '[data-sk-replay-arrangement]')!.getAttribute('data-sk-replay-seat'), 'paid');
    const words = q(row, '[data-sk-replay-this-run]')!.textContent!, planWords = q(row, '[data-sk-replay-plan]')!.textContent!;
    assert.match(words, /Gemini 4 Hydrogen · As she is · about \$\d+\.\d\d$/); assert.doesNotMatch(words, /private-cloud calls/); assert.match(planWords, /your own key, not the private cloud's allowance/);
    assert.equal(q(row, '[data-sk-replay-plan]')!.getAttribute('data-sk-replay-plan'), 'allowed'); assert.equal((q(row, '[data-sk-replay-start]') as HTMLButtonElement).disabled, false, 'it may start');
    assert.equal(anyways(row).length, 0, 'no Run it anyway in the replay row'); assert.equal(q(row, '[data-sk-replay-anyway]'), null);
  } finally { await m.unmount(); clean(); }
});

const LABEL = 'Your Mac commands, read on this Mac first: try it', CHIP = ' · trying commands read on this Mac';
await provesAsync({ ...C, id: 'v6887.s4.m5.the_checkup_toggle_is_off_flips_the_trial_and_the_chip_says_so_only_while_it_is_on', sourceRef: 'insights/DeepTrial.tsx DeepTrialSwitch, TiaQuotaChip data-tia-deep-trial (v6.8.8.8 s3 R4: the switch turns on the command read)' }, async () => {
  clean(); serve({ pcc: OK, replay: OK });
  const m = await mount(<><TiaQuotaChip /><InsightsSkills {...props} /></>);
  try {
    const sw = () => q(m.host, '[data-sk-deep-trial] [role="switch"]') as HTMLElement, chip = () => q(m.host, '[data-tia-deep-trial]');
    assert.ok(sw(), 'the switch is in the Check-up'); assert.equal(sw().getAttribute('aria-label'), DEEP_TRIAL_LABEL); assert.equal(DEEP_TRIAL_LABEL, LABEL);
    assert.equal(sw().getAttribute('aria-checked'), 'false', 'off to begin with'); assert.equal(q(m.host, '[data-sk-deep-trial]')!.getAttribute('data-sk-deep-trial'), 'off'); assert.equal(deepTrialOn(), false);
    assert.equal(chip(), null, 'the chip says nothing while it is off');
    assert.equal(sw().closest('[data-sk-check-row="pcc"], [data-sk-check-row="replay"]'), null, 'it is a row of its own, not inside either check');
    await click(sw());
    assert.equal(deepTrialOn(), true, 'the switch is the trial'); assert.equal(sw().getAttribute('aria-checked'), 'true'); assert.equal(q(m.host, '[data-sk-deep-trial]')!.getAttribute('data-sk-deep-trial'), 'on');
    assert.ok(chip(), 'the chip says so while it is on (R4: the command read is what it tries)'); assert.equal(chip()!.textContent, CHIP);
    await click(sw());
    assert.equal(deepTrialOn(), false); assert.equal(chip(), null, 'and the line goes when he turns it off'); assert.equal(sw().getAttribute('aria-checked'), 'false');
    await act(async () => { setDeepTrial(true); await settle(); });
    assert.equal(q(m.host, '[data-sk-deep-trial]')!.getAttribute('data-sk-deep-trial'), 'on', 'a change made elsewhere reaches the switch'); assert.equal(chip()?.textContent, CHIP, 'and the chip');
  } finally { await m.unmount(); clean(); }
});

await provesAsync({ ...C, id: 'v6887.s5.l4.the_trial_line_names_the_mac_commands_and_the_chip_says_so_with_the_paid_card_selected_too', sourceRef: 'insights/DeepTrial.tsx data-sk-deep-trial-line, TiaQuotaChip commandTrialApplies' }, async () => {
  // rewritten in v6.8.8.8 s3 (R4): both deep brains are live on deep brain first (A0); the switch now tries her Mac commands
  // read on this Mac first. Its line says so, off and on; the chip says it while the switch is on, whichever brain is selected.
  clean(); serve({ pcc: OK, replay: OK });
  const m = await mount(<><TiaQuotaChip /><InsightsSkills {...props} /></>);
  try {
    const sw = () => q(m.host, '[data-sk-deep-trial] [role="switch"]') as HTMLElement, line = () => q(m.host, '[data-sk-deep-trial-line]')?.textContent ?? '', chip = () => q(m.host, '[data-tia-deep-trial]');
    for (const on of [false, true]) {
      if (on) await click(sw());
      assert.match(line(), /each sentence is read on this Mac first, but none of your Mac commands is run from that read yet, so every sentence still goes to the deep brain|read on this Mac first, but none of your Mac commands is run from that read yet: every sentence still goes to the deep brain/, `${on ? 'on' : 'off'}: the line says what it tries (v6.8.8.8 s7 A8: with no kind allowed yet, nothing is run from the read)`);
      assert.match(line(), on ? /^On until LocAI restarts/ : /^Off\. On, /); assert.equal(on ? /The chip at the top says so\.$/.test(line()) : /Until LocAI restarts\.$/.test(line()), true);
      assert.doesNotMatch(line(), /this changes nothing now/, 'it no longer says the switch does nothing');
    }
    assert.equal(deepTrialOn(), true); assert.equal(chip()?.textContent, CHIP, 'trial on, no paid card: the chip says it');
    await act(async () => { selectPaidCard(true); await settle(); });
    assert.equal(deepTrialOn(), true); assert.equal(chip()?.textContent, CHIP, 'trial on with the paid card selected: the chip says it too (the read is on for either seat)');
    await act(async () => { selectPaidCard(false); await settle(); });
    assert.equal(chip()?.textContent, CHIP, 'the paid card cleared: still on');
    await click(sw()); assert.equal(chip(), null, 'off: nothing to say');
  } finally { await m.unmount(); clean(); }
});

finishEvidenceSuite('v6.8.8.7 s4 Gate M mounted: the Check-up rows, Run it anyway once per row, the trial switch and the chip');
