// v6.8.8.12 session 2B, Gate 0 A, mounted (react-dom, the REAL HubWorkspace, stores and components):
//   0.2 "Quick box" on a hand set-up goes to "What do you want?", keeps the draft with what was typed, and "Set it up by hand" goes
//       back to that draft; "+ New job" still makes a fresh one; a page with no saved draft offers no Quick box;
//   0.2 the Decision check switch is in the box too (one preference), and who judges is a choice only while both keys are connected;
//   0.2 an open job says what it needs once: no headline under the title while it waits on Ty, no "Needs you" strip and no "result
//       ready" section that only repeat the primary button (both stay when they have more to say), spend as figure and basis apart.
// Stand-ins: a held engine, made-up jobs and keys, no layout engine. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { BannerSlot } from '../../src/components/TipsSlot';
import { ensureJobsLoaded, setJobs, getJobs, newJob, type HubJob, type HubTask } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { newDefaultPosture } from '../../src/utils/spendPosture';
import { planCheckOn, setPlanCheckOn } from '../../src/utils/hubPlanDecision';
import { chooseJudge, chosenJudge, decisionCheckReady } from '../../src/utils/decisionCheck';
import { saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { setGeminiKey } from '../../src/utils/gemini';
import { spendTruthParts, spendTruthLabel, jobSpendTruth, type SpendTruth } from '../../src/utils/hubSpendTruth';
import { DERIVED_WORDS } from '../../src/utils/costBasis';
import { heldEngine, role, connections } from '../support/fixtures';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

/* This DOM has no layout engine. */
const proto = Object.getPrototypeOf(document.createElement('div')) as Record<string, unknown>;
proto.scrollIntoView = () => {};
proto.getBoundingClientRect = () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 });
console.warn = () => {};
let outside = 0;
globalThis.fetch = (async (input: unknown) => {
  if (String(input).startsWith('/launcher/')) return new Response(JSON.stringify({ ok: true, roots: [] }), { headers: { 'content-type': 'application/json' } });
  outside++; throw new Error('nothing here reaches a provider');
}) as typeof fetch;
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);

const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const tick = () => act(async () => { await new Promise(r => setTimeout(r, 0)); });
const waitFor = async (cond: () => unknown, label: string) => { for (let i = 0; i < 400 && !cond(); i++) await act(async () => { await new Promise(r => setTimeout(r, 2)); }); assert.ok(cond(), label); };
const $ = <T extends Element = HTMLElement>(sel: string) => document.querySelector(sel) as T | null;
const all = (sel: string) => [...document.querySelectorAll(sel)] as HTMLElement[];
const props = (el: Element) => (el as unknown as Record<string, Record<string, (e: unknown) => void>>)[Object.keys(el).find(k => k.startsWith('__reactProps$'))!];
const click = async (el: Element | string | null | undefined, what = String(el)) => {
  const target = typeof el === 'string' ? $(el) : el;
  assert.ok(target, what); await act(async () => { props(target!).onClick({ stopPropagation() {}, preventDefault() {} }); }); await tick();
};
const type = async (sel: string, value: string) => { const el = $(sel); assert.ok(el, `field ${sel}`); await act(async () => { props(el!).onChange({ target: { value } }); }); await tick(); };
const task = (id: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Write a short note.', roleId: 'w', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
function job(name: string, over: Partial<HubJob> = {}): HubJob {
  const j = newJob(name, '', 'Make a small page.', { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', reviewGate: false, compactAtEnd: false, jobCeilingUsd: 2, spendPosture: newDefaultPosture(2), allowUnknownSpend: true } as never);
  j.roles = [role('w', 'anthropic', 'claude-sonnet-5-5', { name: 'Writer' })];
  return { ...j, ...over };
}

async function hub(jobs: HubJob[] = [], extra: Record<string, unknown> = {}) {
  setJobs(jobs);
  const host = document.createElement('div'), rail = document.createElement('aside'); document.body.append(host, rail);
  const root: Root = createRoot(host), engine = heldEngine();
  await act(async () => root.render(<><BannerSlot /><HubWorkspace engine={engine.deps as never} catalogs={{ anthropic: [{ id: 'claude-sonnet-5-5' }] } as never} connections={connections as never} settingsRailEl={rail} active {...extra} /></>));
  await tick(); await tick();
  return { host, rail, async close() { await act(async () => root.unmount()); host.remove(); rail.remove(); all('[data-select-portal], .ui-popover-layer').forEach(e => e.remove()); setJobs([]); } };
}
const made = () => getJobs()[0]!;
/* This DOM does not reflect a textarea's value: read what React holds for it. */
const goalBox = () => (props($('[data-job-goal]')!) as unknown as { value: string });
const seats = () => all('[data-seat]').map(e => e.getAttribute('data-seat'));

/* ── Quick box ───────────────────────────────────────────────────────────────────────────────────────────────────── */
await provesAsync({ ...C, id: 'v68812.s2b.quick_box_keeps_the_draft_and_by_hand_returns_to_it', sourceRef: 'HubNewJob DraftStrip [data-quick-box] → ComposerActions.keep; HubWorkspace quickFrom → BriefBox onByHand' }, async () => {
  const m = await hub();
  try {
    await click('[data-brief-by-hand]');
    await waitFor(() => $('[data-new-job]') && $('[data-quick-box]'), 'the hand set-up offers Quick box');
    const id = made().id;
    await type('[data-job-name]', 'Menu page');
    await type('[data-job-goal]', 'Make a menu page with prices.');
    await type('[data-job-target]', '5');
    const before = seats(); assert.ok(before.length >= 2, `seats to untick: ${before}`);
    await click(`[data-seat="${before[0]}"] button`);
    const kept = seats(); assert.deepEqual(kept, before.slice(1));
    await click('[data-quick-box]');
    await waitFor(() => $('[data-brief-box]'), '"What do you want?"');
    assert.ok(!$('[data-new-job]'), 'the set-up page is left');
    assert.deepEqual(getJobs().map(j => j.id), [id], 'the draft is kept, no other made');
    assert.equal(made().name, 'Menu page', 'the name is on the draft'); assert.equal(made().goal, 'Make a menu page with prices.', 'the goal is on the draft');
    assert.equal(made().settings.jobCeilingUsd, 5); assert.deepEqual(made().draftCrew, kept);
    await click('[data-brief-by-hand]');
    await waitFor(() => $('[data-new-job]'), 'back on the set-up page');
    assert.deepEqual(getJobs().map(j => j.id), [id], 'the same draft, not a fresh one');
    assert.equal(goalBox().value, 'Make a menu page with prices.', 'the goal is back in the box'); assert.equal($<HTMLInputElement>('[data-job-name]')!.value, 'Menu page');
    assert.equal(Number($<HTMLInputElement>('[data-job-target]')!.value), 5); assert.deepEqual(seats(), kept);

    /* "+ New job" is a request for a fresh one, even after Quick box. */
    await click('[data-quick-box]'); await waitFor(() => $('[data-brief-box]'), 'the box again');
    await click(all('.hub-jobs button').find(b => b.textContent === '＋ New job')!, '+ New job');
    await click('[data-brief-by-hand]');
    await waitFor(() => $('[data-new-job]') && getJobs().length === 2, 'a second draft');
    assert.equal(goalBox().value, '', 'empty');
    assert.equal(getJobs().find(j => j.id === id)!.goal, 'Make a menu page with prices.', 'the first is untouched');
    assert.equal(outside, 0);
  } finally { await m.close(); }
});

await provesAsync({ ...C, id: 'v68812.s2b.a_seeded_composer_with_no_saved_draft_has_no_quick_box', sourceRef: 'HubWorkspace onQuickBox only when draftId' }, async () => {
  const m = await hub([], { seed: { name: 'From Roundtable', goal: 'Do the agreed thing.', projectId: '' }, onSeedConsumed: () => {} });
  try {
    await waitFor(() => $('[data-new-job]'), 'the seeded composer');
    assert.equal(getJobs().length, 0, 'nothing saved yet');
    assert.ok(!$('[data-quick-box]'), 'there is no draft to keep, so no Quick box');
  } finally { await m.close(); }
});

/* ── Decision check in the box, and who judges ───────────────────────────────────────────────────────────────────── */
const inBox = () => $('[data-brief-box] [data-plan-check-switch]');
const boxSwitch = () => $<HTMLButtonElement>('[data-brief-box] [data-plan-check-switch] [role="switch"]');
const judge = () => $('[data-brief-box] [data-decision-judge]');

await provesAsync({ ...C, id: 'v68812.s2b.the_box_has_the_decision_check_switch_and_it_is_the_same_preference', sourceRef: 'HubSayIt BriefBox → PlanCheckSwitch ← hubPlanDecision.planCheckOn' }, async () => {
  localStorage.clear(); setGeminiKey('gm-fixture'); setPlanCheckOn(false);
  const m = await hub();
  try {
    await waitFor(inBox, 'the switch is in the box');
    assert.equal(boxSwitch()!.getAttribute('aria-checked'), 'false', 'off until he turns it on');
    await click(boxSwitch(), 'the switch');
    assert.equal(planCheckOn(), true); assert.equal(boxSwitch()!.getAttribute('aria-checked'), 'true');
    await click('[data-brief-by-hand]');
    await waitFor(() => $('[data-new-job] [data-plan-check-switch]'), 'the hand set-up has it too');
    assert.equal($('[data-new-job] [data-plan-check-switch]')!.getAttribute('data-plan-check-switch'), 'on', 'one preference');
    assert.equal(outside, 0, 'turning it on sends nothing');
  } finally { await m.close(); setPlanCheckOn(false); }
});

await provesAsync({ ...C, id: 'v68812.s2b.who_judges_is_offered_only_with_both_keys_and_defaults_to_gemini', sourceRef: 'PlanDecisionCheck JudgeSelect ← decisionCheck.judgesConnected / chooseJudge' }, async () => {
  for (const [keys, label] of [[{ gemini: 'gm' }, /Gemini/], [{ openai: 'sk' }, /Luna/]] as const) {
    localStorage.clear(); chooseJudge('gemini');
    if ('gemini' in keys) setGeminiKey(keys.gemini); else localStorage.setItem('grok-studio-openai-key', keys.openai);
    const m = await hub();
    try {
      await waitFor(inBox, 'the switch');
      assert.equal(judge(), null, 'one key: no choice to make');
      assert.match(inBox()!.textContent!, label, 'the one that is connected judges');
    } finally { await m.close(); }
  }
  localStorage.clear(); chooseJudge('gemini'); setGeminiKey('gm'); localStorage.setItem('grok-studio-openai-key', 'sk');
  const m = await hub();
  try {
    await waitFor(judge, 'both keys: a choice');
    assert.equal(judge()!.getAttribute('data-decision-judge'), 'gemini', 'Gemini by default');
    assert.match(inBox()!.querySelector('.ui-note')!.textContent!, /Gemini Decision 2/);
    await click(judge()!.querySelector('[aria-haspopup="listbox"]') ?? judge(), 'open the choice');
    assert.deepEqual(all('[data-select-portal] [role="option"]').map(o => o.getAttribute('data-value')), ['gemini', 'luna']);
    await click('[data-select-portal] [data-value="luna"]');
    assert.equal(chosenJudge(), 'luna'); assert.equal(judge()!.getAttribute('data-decision-judge'), 'luna');
    assert.match(inBox()!.querySelector('.ui-note')!.textContent!, /GPT-6 Luna/);
  } finally { await m.close(); chooseJudge('gemini'); }
});

proves({ claim: undefined as never, evidence: 'production-behavior', id: 'v68812.s2b.the_judge_falls_back_to_the_connected_key_and_zero_egress_blocks_both', sourceRef: 'decisionCheck.decisionCheckReady' }, () => {
  localStorage.clear();
  const label = (gemini: string, openai: string, want: 'gemini' | 'luna') => { const r = decisionCheckReady({ gemini, openai }, null, want); return r.ready ? [r.label, r.key] : null; };
  assert.match(label('g', 'o', 'gemini')![0]!, /Gemini/); assert.deepEqual(label('g', 'o', 'gemini')![1], 'g');
  assert.match(label('g', 'o', 'luna')![0]!, /Luna/); assert.equal(label('g', 'o', 'luna')![1], 'o');
  assert.match(label('g', '', 'luna')![0]!, /Gemini/, 'chosen Luna, no OpenAI key: Gemini'); assert.equal(label('g', '', 'luna')![1], 'g');
  assert.match(label('', 'o', 'gemini')![0]!, /Luna/); assert.equal(label('', 'o', 'gemini')![1], 'o', 'its own key, never the other’s');
  assert.equal(label('', '', 'luna'), null);
  saveCloudPrefs({ zeroEgress: true });
  try {
    for (const want of ['gemini', 'luna'] as const) {
      setGeminiKey('g'); localStorage.setItem('grok-studio-openai-key', 'o'); chooseJudge(want);
      const r = decisionCheckReady(); assert.equal(r.ready, false, want); assert.match((r as { reason: string }).reason, /Zero-egress/);
    }
  } finally { saveCloudPrefs({ zeroEgress: false }); localStorage.clear(); chooseJudge('gemini'); }
});

/* ── one notice on an open job ───────────────────────────────────────────────────────────────────────────────────── */
const open = async (name: string) => { await click(all('.hub-jobs .hub-job').find(r => r.querySelector('.hub-job-name')?.textContent === name), name); await waitFor(() => $('[data-job-sticky-header]'), 'open'); await tick(); };
/* The headline is in the page's banner, above the sticky row. */
const headline = () => $('[data-job-headline] [data-job-status-sentence]');
const strip = () => $('[data-job-sticky-header] [data-needs-you]');
const attention = () => $('[data-job-sticky-header] [data-state-section="attention"], [data-job-sticky-header] [data-job-state~="attention"]');

await provesAsync({ ...C, id: 'v68812.s2b.a_job_that_only_waits_for_its_button_says_it_once', sourceRef: 'HubWorkspace mine / repeated ← hubNextStep.onlyRepeatsPrimary' }, async () => {
  const plan = job('Plan job', { status: 'planned', tasks: [task('A')] });
  const asked = job('Asked job', { status: 'planned', tasks: [task('A')], thread: [{ id: 'q1', at: 1, kind: 'question', roleId: 'w', text: 'Which colour?', status: 'open' }] as never });
  const done = job('Done job', { status: 'done', consentAt: 1, startedAt: 1, finishedAt: 2, tasks: [task('A', { status: 'done', startedAt: 1, finishedAt: 2 })] });
  const m = await hub([done, plan, asked]);
  try {
    await open('Plan job');
    assert.ok(!headline(), 'no headline while it waits on Ty');
    assert.equal(m.rail.querySelector('[data-hub-job-panel] .hub-jp-sentence')?.textContent, 'Plan ready · waiting for your Go', 'the rail says it');
    assert.ok(!strip(), 'no strip that only repeats Go');
    assert.equal($('[data-mission-actions] [data-primary-action]')?.getAttribute('data-primary-action'), 'go');
    await open('Asked job');
    assert.ok(!headline());
    assert.ok(strip(), 'a question is more than the button says: the strip stays');
    await open('Done job');
    assert.ok(headline()?.textContent, 'a job that waits on nothing keeps its headline');
    assert.ok(!strip());
  } finally { await m.close(); }
});

await provesAsync({ ...C, id: 'v68812.s2b.the_result_ready_section_hides_only_when_it_repeats_the_primary', sourceRef: 'HubWorkspace StateSection id="attention" guard' }, async () => {
  const review = (name: string, over: Partial<HubTask> = {}) => job(name, { status: 'stopped', consentAt: 1, startedAt: 1, tasks: [task('A', { status: 'review', startedAt: 1, finishedAt: 2, attempts: 1, ...over })] });
  const pending = review('With a write', { pendingWrites: [{ id: 'w1', status: 'pending', path: 'a.txt', content: 'x' }] as never });
  const m = await hub([review('Only a result'), pending]);
  try {
    await open('Only a result');
    assert.match($('[data-mission-actions] [data-primary-action]')!.getAttribute('data-primary-action')!, /review|accept/, 'the primary takes the result');
    assert.ok(!attention(), 'no section that says "result ready" again'); assert.ok(!strip());
    await open('With a write');
    assert.ok(attention(), 'a write waiting for approval is more than that: the section stays');
  } finally { await m.close(); }
});

proves({ claim: undefined as never, evidence: 'production-behavior', id: 'v68812.s2b.spend_parts_carry_the_same_figure_and_basis_as_the_label', sourceRef: 'hubSpendTruth.spendTruthParts' }, () => {
  const t = (over: Partial<SpendTruth>) => ({ unresolved: false, knownUsd: 0.25, kind: 'provider-actual', ...over }) as SpendTruth;
  assert.deepEqual(spendTruthParts(t({})), { figure: '$0.25', basis: 'provider actual' });
  assert.deepEqual(spendTruthParts(t({ kind: 'derived' as never })), { figure: '$0.25', basis: DERIVED_WORDS });
  assert.deepEqual(spendTruthParts(t({ unresolved: true })), { figure: '≥ $0.25', basis: 'known · total unresolved' }, 'an unresolved total is never shown as settled');
  assert.deepEqual(spendTruthParts(t({ unresolved: true, knownUsd: 0 })), { figure: 'Unknown', basis: 'total unresolved' });
});

await provesAsync({ ...C, id: 'v68812.s2b.the_spend_strip_shows_figure_and_basis_apart', sourceRef: 'HubWorkspace Scoreboard → spendTruthParts' }, async () => {
  const spent = job('Spent job', { status: 'done', consentAt: 1, startedAt: 1, totalUsd: 0.008, tasks: [task('A', { status: 'done', spendUsd: 0.008 })] });
  const m = await hub([spent]);
  try {
    await open('Spent job');
    await waitFor(() => $('.hub-score-total'), 'the strip');
    const want = spendTruthParts(jobSpendTruth(getJobs()[0]!));
    const figure = $('.hub-score-total')!;
    assert.equal(figure.textContent, want.figure); assert.equal(figure.nextElementSibling!.textContent, want.basis);
    assert.ok(!figure.textContent!.includes('·'), `the figure stands alone (${spendTruthLabel(jobSpendTruth(getJobs()[0]!))})`);
    for (const v of all('.hub-score-role .hub-bar-val')) assert.ok(!v.textContent!.includes('·'), 'a seat’s lane shows its figure');
  } finally { await m.close(); }
});

finishEvidenceSuite('v6.8.8.12 s2B Gate 0: Quick box, the box’s Decision check and judge, one notice on an open job');
