// v6.8.8.7 session 4, Gate M mounted: TIA › Check-up's rows. The real InsightsSkills (with its real replay hook, pills and
// pills hook) and the real TiaQuotaChip on a stub launcher: made-up plans, no model, no network, no clock of today. $0.
// Proves: M1 each check that costs private-cloud calls is its own row (`data-sk-check-row` pcc and replay); when its plan is
// refused but overridable the row holds exactly one "Run it anyway" beside its own button and its override line under it, and
// there is none outside a row; an allowed plan, a limit (not overridable) and a paid seat have no such button; one row refused
// leaves the other's without; M3 the replay row says which brain sits in the seat and what the run costs; M5 the Check-up has no
// command-read switch any more (v6.8.8.8 s8 R5, rule 19: it became one pill per kind on Abilities › This Mac, mounted in
// tests/mounted-ui/v6888-s8-pills-teach.tsx) and the chip says nothing about it (its trial note is gone), with either card selected.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
// v6.8.8.9 s9 (Gates K1, K2; rule 19): the private-cloud check is the Check-up's run card (CheckRunCard with its real hook, All
// picked under Quick check-up, which runs the private cloud), and the replay's row with its pills is Workbench's trial card.
// Each still has exactly one "Run it anyway" beside its own button and its line under it.
import { CheckRunCard } from '../../src/components/insights/CheckRunCard';
import { ReplayTrialCard } from '../../src/components/insights/ConversationReplay';
import { useCheckRun } from '../../src/components/insights/useCheckRun';
import { brainList } from '../../src/utils/tai/brains/brainList';
function Checkup() { const run = useCheckRun(true, brainList()); return <><CheckRunCard run={run} /><ReplayTrialCard /></>; }
import { TiaQuotaChip } from '../../src/components/TiaQuotaChip';
import type { InsightsTabProps } from '../../src/components/insights/types';
import { replayRunLine, replaySeat } from '../../src/utils/tai/telemetry/replay';
import { setPccAccountTransportForTests, resetPccAccountForTests } from '../../src/utils/tai/brains/pccAccount';
import { setInsightsTransportForTests, type InsightsSummary } from '../../src/utils/tai/insights/client';
import { commandKindsNow, LIVE_COMMAND_KINDS, resetCommandKindsForTests } from '../../src/utils/tai/router/commandRead';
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
const clean = () => { resetCommandKindsForTests(); localStorage.removeItem('locai.tai.commandReadKinds'); resetPaidBrainForTests(); setPaidKeysForTests(() => 'made-up-key'); setPccAccountTransportForTests(null); resetPccAccountForTests(); setInsightsTransportForTests(null); };
const anyways = (h: ParentNode) => qa(h, 'button').filter(b => /^Run it anyway$/.test((b.textContent ?? '').trim()));
const rowOf = (h: ParentNode, id: 'pcc' | 'replay') => (id === 'pcc' ? q(h, '[data-ins-check-run]') : q(h, `[data-sk-check-row="${id}"]`))!;

await provesAsync({ ...C, id: 'v6887.s4.m1.each_check_is_its_own_row_with_one_run_it_anyway_beside_its_button_and_its_line_under_it', sourceRef: 'InsightsSkills.tsx data-sk-check-row, ReplayRunAnyway, ReplayOverrideLines' }, async () => {
  clean(); serve({ pcc: OVER(12), replay: OVER(28) });
  const m = await mount(<Checkup />);
  try {
    const pcc = rowOf(m.host, 'pcc'), replay = rowOf(m.host, 'replay');
    assert.ok(pcc && replay && pcc !== replay, 'the private-cloud check and the replay are two rows');
    const all = anyways(m.host);
    assert.equal(all.length, 2, 'two checks refused: exactly two "Run it anyway" in the whole Check-up, one each');
    assert.ok(all.every(b => b.closest('[data-sk-check-row], [data-ins-check-run]')), 'none sits outside a row');
    assert.deepEqual([anyways(pcc).length, anyways(replay).length], [1, 1], 'exactly one in each row');
    assert.equal(anyways(pcc)[0], q(pcc, '[data-ins-check-run-anyway]')); assert.equal(anyways(replay)[0], q(replay, '[data-sk-replay-run-anyway]'));
    // beside its own button: the same button group
    assert.equal(q(pcc, '[data-ins-check-run-anyway]')!.parentElement, q(pcc, '[data-ins-check-start]')!.parentElement, 'the private-cloud button and its anyway share a group');
    assert.equal(q(replay, '[data-sk-replay-run-anyway]')!.parentElement, q(replay, '[data-sk-replay-start]')!.parentElement, 'the replay button and its anyway share a group');
    assert.equal((q(pcc, '[data-ins-check-start]') as HTMLButtonElement).disabled, true, 'the refused plan\'s own button is blocked'); assert.equal((q(replay, '[data-sk-replay-start]') as HTMLButtonElement).disabled, true);
    // its line under it, in its row, each saying its own numbers
    assert.match(q(pcc, '[data-ins-check-anyway-line]')?.textContent ?? '', /it would spend 12 calls/); assert.match(q(replay, '[data-sk-replay-anyway]')?.textContent ?? '', /it would spend 28 calls/);
    assert.equal(q(m.host, '[data-ins-check-anyway-line]')?.closest('[data-sk-check-row], [data-ins-check-run]'), pcc); assert.equal(q(m.host, '[data-sk-replay-anyway]')?.closest('[data-sk-check-row], [data-ins-check-run]'), replay);
    assert.equal(qa(m.host, '[data-ins-check-anyway-line]').length + qa(m.host, '[data-sk-replay-anyway]').length, 2, 'one line per row');
    const buttonsAt = (row: HTMLElement) => qa(row, 'button').map(b => b.getAttribute('data-ins-check-start') !== null || b.getAttribute('data-sk-replay-start') !== null ? 'check' : /^Run it anyway$/.test(b.textContent!.trim()) ? 'anyway' : 'other');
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
    const m = await mount(<Checkup />);
    try {
      assert.deepEqual([anyways(rowOf(m.host, 'pcc')).length, anyways(rowOf(m.host, 'replay')).length], [want.pcc, want.replay], `${what}: the buttons in their rows`);
      assert.equal(anyways(m.host).length, want.pcc + want.replay, `${what}: and none anywhere else`);
      assert.equal(qa(m.host, '[data-ins-check-anyway-line], [data-sk-replay-anyway]').length, want.pcc + want.replay, `${what}: an override line only with its button`);
      if (want.pcc === 0 && want.replay === 0) assert.equal(qa(m.host, '[data-ins-check-run-anyway], [data-sk-replay-run-anyway]').length, 0);
    } finally { await m.unmount(); clean(); }
  }
});

await provesAsync({ ...C, id: 'v6887.s4.m3.the_replay_row_names_the_brain_in_the_seat_and_a_paid_seat_has_nothing_to_run_anyway', sourceRef: 'ConversationReplay.tsx ReplayArrangementPills, ReplayRunAnyway; replay.ts replayRunLine, replayPlan' }, async () => {
  clean(); serve({ pcc: OK, replay: OVER(28) });
  let m = await mount(<Checkup />);
  try {
    const row = rowOf(m.host, 'replay');
    assert.equal(q(row, '[data-sk-replay-arrangement]')!.getAttribute('data-sk-replay-seat'), 'pcc');
    assert.ok(q(row, '[data-sk-replay-this-run]')!.textContent!.includes(replayRunLine('as-is', replaySeat())), 'the private cloud: its calls');   // rewritten in v6.8.8.8 s1 B4: the line moved out of the plan words
  } finally { await m.unmount(); }
  // the paid card chosen: the refused account plan is not asked, nothing to run anyway, the line says dollars
  selectPaidCard(true);
  m = await mount(<Checkup />);
  try {
    const row = rowOf(m.host, 'replay');
    assert.equal(q(row, '[data-sk-replay-arrangement]')!.getAttribute('data-sk-replay-seat'), 'paid');
    const words = q(row, '[data-sk-replay-this-run]')!.textContent!, planWords = q(row, '[data-sk-replay-plan]')!.textContent!;
    assert.match(words, /Gemini 4 Hydrogen · As she is · (silent|spoken) · about \$\d+\.\d\d$/); assert.doesNotMatch(words, /private-cloud calls/); assert.match(planWords, /your own key, not the private cloud's allowance/);
    assert.equal(q(row, '[data-sk-replay-plan]')!.getAttribute('data-sk-replay-plan'), 'allowed'); assert.equal((q(row, '[data-sk-replay-start]') as HTMLButtonElement).disabled, false, 'it may start');
    assert.equal(anyways(row).length, 0, 'no Run it anyway in the replay row'); assert.equal(q(row, '[data-sk-replay-anyway]'), null);
  } finally { await m.unmount(); clean(); }
});

await provesAsync({ ...C, id: 'v6887.s4.m5.the_checkup_has_no_command_read_switch_any_more_and_the_chip_has_no_trial_note', sourceRef: 'insights/InsightsSkills.tsx (CommandReadSwitch removed, v6.8.8.8 s8 R5), TiaQuotaChip (no data-tia-deep-trial)' }, async () => {
  clean(); serve({ pcc: OK, replay: OK });
  const m = await mount(<><TiaQuotaChip /><Checkup /></>);
  try {
    const chip = () => q(m.host, '[data-tia-deep-trial]');
    assert.equal(q(m.host, '[data-sk-command-read]'), null, 'the switch is not in the Check-up'); assert.equal(q(m.host, '[data-sk-command-read-line]'), null); assert.equal(qa(m.host, '[role="switch"]').filter(b => /Mac commands/.test(b.textContent ?? b.getAttribute('aria-label') ?? '')).length, 0);
    assert.ok(!(m.host.textContent ?? '').includes('Read your Mac commands on this Mac'), 'and its label is gone');
    assert.equal(chip(), null, 'the chip has no trial note'); assert.equal(q(m.host, '[data-tia-pcc-count]') != null, true, 'the chip is there');
    assert.deepEqual([...commandKindsNow()], [...LIVE_COMMAND_KINDS], 'the read is on its live kinds, untouched by the Check-up');
  } finally { await m.unmount(); clean(); }
});

await provesAsync({ ...C, id: 'v6887.s5.l4.the_chip_says_nothing_about_the_command_read_with_the_paid_card_selected_too', sourceRef: 'TiaQuotaChip (no data-tia-deep-trial); v6.8.8.8 s8 R5 (the switch line moved to the pills line, MacCommandPills macCommandsLine)' }, async () => {
  // rewritten in v6.8.8.8 s8 R5 (rule 19): the Check-up's switch line is gone; the pills' line is proved in v6888-s8-pills-teach.tsx. What stays: whichever brain is selected, the chip has no trial note.
  clean(); serve({ pcc: OK, replay: OK });
  const m = await mount(<><TiaQuotaChip /><Checkup /></>);
  try {
    const chip = () => q(m.host, '[data-tia-deep-trial]');
    assert.equal(chip(), null);
    await act(async () => { selectPaidCard(true); await settle(); });
    assert.equal(chip(), null, 'with the paid card selected: no trial note'); assert.equal(q(m.host, '[data-sk-command-read-line]'), null, 'and no switch line');
    await act(async () => { selectPaidCard(false); await settle(); });
  } finally { await m.unmount(); clean(); }
});

finishEvidenceSuite('v6.8.8.7 s4 Gate M mounted: the Check-up rows, Run it anyway once per row, the Check-up without the command-read switch and the chip');
