// v6.8.8.8 session 8, Gates R3, R4, R5 and M2 mounted: the Abilities card's per-kind command pills (MacCommandPills), "Teach her" on the
// Check-up (TeachHer), the Health line (MacReadScoreLine) and Today's idea (TaiReadIdeas). The real components and the real command-kind
// store and paid choice; stub loads and a stub run (no launcher, no paid call, no model, no network, no clock of today). $0.
// Proves: R5 the card has one pill for each of the eight kinds (s10 Z2: one row of pills, lit where read on this Mac), the right pill lit (the six live kinds on this Mac; media and shortcut
// the deep brain), a click moves a kind, notifies and says so in the card's line, a change made elsewhere reaches the pills, and no kind on
// this Mac says every command goes to the deep brain; M2 TeachHer says its line with the dollars before pressing (no model, no case, n
// cases), Start runs the cases with a signal and shows the progress, Stop aborts the signal and says what was kept, and it is held while
// disabled; R3 the Health line renders from a stub load (and says "none yet" when sleep has scored nothing or is not wired, and nothing
// before the load arrives); R4 Today's idea is hidden when there is none, shows a slip first and a ready kind, and follows the pills.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MacCommandPills, KIND_SAID, PILL_ON, PILL_DEEP, MAC_COMMANDS_FOOT, macCommandsChip, macCommandsLine } from '../../src/components/MacCommandPills';
import { TeachHer } from '../../src/components/insights/TeachHer';
import { MacReadScoreLine, TaiReadIdeas, readScoreLine } from '../../src/components/MacReadScore';
import { ALL_READ_KINDS, LIVE_COMMAND_KINDS, ALONE_COMMAND_KINDS, commandKindsNow, setCommandKind, resetCommandKindsForTests } from '../../src/utils/tai/router/commandRead';
import { lessonLine, lessonUsd, type LessonCase, type LessonProgress } from '../../src/utils/tai/teacher/lesson';
import { draftFor, paidChoice, paidModelOf, resetPaidBrainForTests, setPaidChoice, setPaidKeysForTests } from '../../src/utils/tai/brains/paidBrain';
import type { ReadWeek } from '../../src/utils/tai/sleep/client';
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
// v6.9.1 s1 (rule 19): no kind is on this Mac by default now, so the card's claims start from the seven he lights (ALONE_COMMAND_KINDS).
const KINDS_KEY = 'locai.tai.commandReadKinds.v2';
const clean = () => { resetCommandKindsForTests(ALONE_COMMAND_KINDS); localStorage.removeItem(KINDS_KEY); resetPaidBrainForTests(); setPaidKeysForTests(() => 'made-up-key'); };
const T0 = Date.UTC(2031, 0, 6, 9, 0, 0);

/* ── R5: the pills ── */
// v6.8.8.9 s10 (Z2, rule 19): the card's eight kinds are one row of pills (a lit pill is read on this Mac), no longer a row each
// with a two-way choice; the claim is the same: one per kind, the right one lit, a click moves a kind and the line follows.
await provesAsync({ ...C, id: 'v6888.s8.r5.the_card_has_a_pill_for_each_of_the_eight_kinds_lit_where_read_on_this_mac_and_a_click_moves_a_kind', sourceRef: 'MacCommandPills.tsx (data-tai-mac-command-pills, data-tai-mac-kind pills, aria-pressed; s10 Z2); router/commandRead.ts setCommandKind' }, async () => {
  // v6.9.1 s1: what a Mac that has kept nothing shows: every pill on the deep brain.
  assert.deepEqual([...LIVE_COMMAND_KINDS], []); clean(); resetCommandKindsForTests();
  { const d = await mount(<MacCommandPills />);
    try { assert.ok(qa(d.host, '[data-tai-mac-kind]').every(r => r.getAttribute('data-where') === 'deep' && r.getAttribute('aria-pressed') === 'false'), 'none lit by default');
      assert.equal(q(d.host, '.ui-card-text')!.textContent, macCommandsLine([])); assert.equal(q(d.host, '[data-tai-mac-commands-chip]')!.textContent, 'All to the deep brain'); } finally { await d.unmount(); } }
  clean();
  const m = await mount(<MacCommandPills />);
  try {
    const card = q(m.host, '[data-tai-mac-command-pills]')!; assert.ok(card, 'the card is there'); assert.match(card.textContent!, /Mac commands/);
    const pills = qa(m.host, '[data-tai-mac-kind]'); assert.deepEqual(pills.map(r => r.getAttribute('data-tai-mac-kind')), [...ALL_READ_KINDS], 'one pill for each kind, in order'); assert.equal(pills.length, 8);
    assert.ok(pills.every(p => p.tagName === 'BUTTON' && p.parentElement === pills[0]!.parentElement), 'one row of pill buttons');
    assert.equal(q(m.host, '.ui-list'), null, 'no list of setting rows in the card'); assert.equal(qa(m.host, '[role="radio"]').length, 0, 'no two-way choice per kind');
    const lit = (kind: string) => q(m.host, `[data-tai-mac-kind="${kind}"]`)!.getAttribute('aria-pressed') === 'true';
    for (const k of ALL_READ_KINDS) {
      const pill = q(m.host, `[data-tai-mac-kind="${k}"]`)!, live = ALONE_COMMAND_KINDS.includes(k);
      assert.equal(pill.textContent, KIND_SAID[k], `${k} is said as "${KIND_SAID[k]}"`);
      assert.equal(lit(k), live, `${k}: ${live ? 'on this Mac (lit)' : 'the deep brain'} to begin with`); assert.equal(pill.getAttribute('data-where'), live ? 'mac' : 'deep');
      assert.equal(pill.classList.contains('is-selected'), live, `${k}: the black pill only when read on this Mac`); assert.equal(pill.getAttribute('title'), live ? PILL_ON : PILL_DEEP);
    }
    assert.equal(PILL_ON, 'On this Mac'); assert.equal(PILL_DEEP, 'Deep brain'); assert.equal(q(card, '.ui-card-foot')!.textContent, MAC_COMMANDS_FOOT);
    assert.equal(card.querySelector('.ui-card-text')!.textContent, macCommandsLine(ALONE_COMMAND_KINDS)); assert.match(card.textContent!, new RegExp(`${ALONE_COMMAND_KINDS.length} of 8 kinds are read on this Mac`));
    assert.equal(q(card, '[data-tai-mac-commands-chip]')!.textContent, macCommandsChip(ALONE_COMMAND_KINDS));
    // a click on a kind's pill moves it
    await click(q(m.host, '[data-tai-mac-kind="shortcut"]'));   // v6.8.8.9 s6 R8: media is live to begin with; a shortcut is the kind that moves
    assert.ok(commandKindsNow().includes('shortcut'), 'the click is the store'); assert.ok(lit('shortcut')); assert.equal(q(m.host, '[data-tai-mac-kind="shortcut"]')!.getAttribute('data-where'), 'mac');
    assert.match(card.textContent!, /8 of 8 kinds are read on this Mac/, 'the card\'s line follows'); assert.deepEqual(JSON.parse(localStorage.getItem(KINDS_KEY)!), [...ALL_READ_KINDS], 'kept on this Mac');
    assert.equal(q(card, '[data-tai-mac-commands-chip]')!.textContent, '8 of 8 on this Mac', 'the chip follows');
    assert.ok(lit('timer'), 'the others did not move');
    await click(q(m.host, '[data-tai-mac-kind="timer"]'));
    assert.ok(!commandKindsNow().includes('timer')); assert.ok(!lit('timer')); assert.match(card.textContent!, /7 of 8 kinds/);
    assert.deepEqual(ALL_READ_KINDS.filter(k => k !== 'timer').filter(k => !lit(k)), [], 'only the timer moved');
  } finally { await m.unmount(); clean(); }
});
await provesAsync({ ...C, id: 'v6888.s8.r5.a_change_made_elsewhere_reaches_the_pills_and_no_kind_on_this_mac_says_every_command_goes_to_the_deep_brain', sourceRef: 'MacCommandPills.tsx (subscribeCommandKinds); macCommandsLine' }, async () => {
  clean();
  const m = await mount(<MacCommandPills />);
  try {
    await act(async () => { for (const k of ALONE_COMMAND_KINDS) setCommandKind(k, false); await settle(); });
    assert.equal(q(m.host, '.ui-card-text')!.textContent, 'Every command goes straight to the deep brain. “Pause” and a plain timer are done at once, with no model.'); assert.ok(qa(m.host, '[data-tai-mac-kind]').every(r => r.getAttribute('data-where') === 'deep'));
    await act(async () => { setCommandKind('shortcut', true); await settle(); });
    assert.equal(q(m.host, '[data-tai-mac-kind="shortcut"]')!.getAttribute('data-where'), 'mac'); assert.match(q(m.host, '.ui-card-text')!.textContent!, /^1 of 8 kinds are read on this Mac first, which adds 2 to 5 seconds to most turns; the rest go straight to the deep brain\.$/);
    assert.equal(macCommandsLine(ALL_READ_KINDS), '8 of 8 kinds are read on this Mac first, which adds 2 to 5 seconds to most turns; the rest go straight to the deep brain.');
    assert.equal(macCommandsChip([]), 'All to the deep brain');
  } finally { await m.unmount(); clean(); }
});

/* ── M2: Teach her ── */
const cases = (n: number): LessonCase[] => Array.from({ length: n }, (_, i) => ({ askedTurnId: `u${i}`, sessionId: `s${i}`, at: T0 + i, intent: 'chat', prompt: `Made-up ask ${i}`, response: 'Her answer.', tool: null, history: [], from: 'week' as const }));
const withModel = () => { resetPaidBrainForTests(); setPaidKeysForTests(() => 'made-up-key'); setPaidChoice(draftFor('anthropic')); return paidModelOf(paidChoice()!.model)!; };
await provesAsync({ ...C, id: 'v6888.s8.m2.teach_her_says_its_line_with_the_dollars_before_pressing_and_is_held_without_a_model_a_case_or_when_disabled', sourceRef: 'insights/TeachHer.tsx (data-sk-teach, data-sk-teach-line, data-sk-teach-start); teacher/lesson.ts lessonLine, lessonUsd' }, async () => {
  clean(); const model = withModel();
  const loads = { n: 0 }, load = (n: number) => async () => { loads.n++; return cases(n); }, never = async () => { throw new Error('run is not pressed'); };
  const line = (h: HTMLElement) => q(h, '[data-sk-teach-line]')!.textContent, start = (h: HTMLElement) => q(h, '[data-sk-teach-start]') as HTMLButtonElement;
  let m = await mount(<TeachHer load={load(3)} run={never as never} />);
  try {
    assert.ok(q(m.host, '[data-sk-teach]'), 'the row is there'); assert.equal(q(m.host, '[data-sk-check-row="teach"]')?.hasAttribute('data-sk-teach'), true);
    assert.equal(line(m.host), lessonLine({ cases: 3, model: model.label, usd: lessonUsd(model, 3) }), 'the line is said before he presses'); assert.match(line(m.host), /^3 cases, answered by .+, about \$\d\.\d\d\. She uses the lesson at her next sleep pass\.$/);
    assert.equal(start(m.host).disabled, false); assert.equal(start(m.host).textContent, 'Teach her'); assert.equal(q(m.host, '[data-sk-teach-stop]'), null, 'no Stop until it runs'); assert.equal(loads.n, 1);
  } finally { await m.unmount(); }
  m = await mount(<TeachHer load={load(1)} run={never as never} />);
  try { assert.match(line(m.host), /^1 case, answered by /); } finally { await m.unmount(); }
  m = await mount(<TeachHer load={load(0)} run={never as never} />);
  try { assert.match(line(m.host), /^Nothing to teach right now/); assert.equal(start(m.host).disabled, true, 'no case: nothing to start'); } finally { await m.unmount(); }
  m = await mount(<TeachHer load={(async () => { throw new Error('launcher down'); }) as never} run={never as never} />);
  try { assert.match(line(m.host), /^Nothing to teach right now/, 'a load that fails is no case'); } finally { await m.unmount(); }
  m = await mount(<TeachHer load={load(2)} run={never as never} disabled />);
  try { assert.equal(start(m.host).disabled, true, 'held while disabled'); } finally { await m.unmount(); }
  resetPaidBrainForTests(); setPaidKeysForTests(() => 'made-up-key');   // no paid model chosen
  m = await mount(<TeachHer load={load(2)} run={never as never} />);
  try { assert.equal(line(m.host), 'Choose a paid model on the “Apple + Paid Cloud” card to teach her.'); assert.equal(start(m.host).disabled, true, 'no model: nothing to start'); } finally { await m.unmount(); clean(); }
});
await provesAsync({ ...C, id: 'v6888.s8.m2.teach_her_start_runs_the_cases_shows_progress_and_stop_aborts_and_says_what_was_kept', sourceRef: 'insights/TeachHer.tsx start, data-sk-teach-stop; teacher/lesson.ts runLesson contract' }, async () => {
  clean(); const model = withModel();
  const asked: Array<{ cases: readonly LessonCase[]; signal?: AbortSignal }> = [];
  const lessonRun = (mode: 'finish' | 'hold') => {
    let release: () => void = () => undefined; const gate = new Promise<void>(r => { release = r; });
    return { release, run: (async (cs: readonly LessonCase[], o: { signal?: AbortSignal; onProgress?: (p: LessonProgress) => void }) => {
      asked.push({ cases: cs, ...(o.signal ? { signal: o.signal } : {}) }); o.onProgress?.({ done: 1, total: cs.length, kept: 1, failed: 0 });
      if (mode === 'hold') { await gate; return { done: o.signal?.aborted ? 1 : 2, total: cs.length, kept: 1, failed: 0 }; }
      return { done: 2, total: cs.length, kept: 1, failed: 1 };
    }) as never };
  };
  const loads = { n: 0 }, load = async () => { loads.n++; return cases(2); };
  const line = (h: HTMLElement) => q(h, '[data-sk-teach-line]')!.textContent;
  // finishes by itself
  let r = lessonRun('finish'), m = await mount(<TeachHer load={load} run={r.run} />);
  try {
    await click(q(m.host, '[data-sk-teach-start]'));
    assert.equal(asked.length, 1); assert.deepEqual(asked[0]!.cases.map(c => c.askedTurnId), ['u0', 'u1'], 'the cases he was shown'); assert.ok(asked[0]!.signal && !asked[0]!.signal.aborted, 'with a signal for Stop');
    assert.equal(line(m.host), 'Done: 1 of 2 kept for her next sleep pass; 1 could not be asked.'); assert.equal(q(m.host, '[data-sk-teach-stop]'), null, 'Stop goes when it is over'); assert.equal(loads.n, 2, 'the cases are read again afterwards');
  } finally { await m.unmount(); }
  // stopped
  r = lessonRun('hold'); m = await mount(<TeachHer load={load} run={r.run} />);
  try {
    await click(q(m.host, '[data-sk-teach-start]'));
    assert.equal(line(m.host), `Asking ${model.label}: 1 of 2.`, 'the progress, with the model\'s name'); assert.ok(q(m.host, '[data-sk-teach-stop]'), 'Stop is there while it runs');
    assert.equal((q(m.host, '[data-sk-teach-start]') as HTMLButtonElement).disabled, true, 'and Start is held');
    const signal = asked.at(-1)!.signal!; assert.equal(signal.aborted, false);
    await click(q(m.host, '[data-sk-teach-stop]')); assert.equal(signal.aborted, true, 'Stop aborts the lesson\'s signal');
    await act(async () => { r.release(); await settle(); });
    assert.equal(line(m.host), 'Stopped. 1 kept for her next sleep pass.'); assert.equal(q(m.host, '[data-sk-teach-stop]'), null); assert.equal((q(m.host, '[data-sk-teach-start]') as HTMLButtonElement).disabled, false, 'he can start again');
  } finally { await m.unmount(); clean(); }
});

/* ── R3 and R4: the read's own score ── */
const WEEK: ReadWeek = { sentences: 30, none: { n: 14, falseStarts: 2 }, refusals: {}, stray: 0,
  byKind: Object.fromEntries(ALL_READ_KINDS.map(k => [k, { right: 0, wrong: 0, falseStarts: 0, missed: 0 }])) as ReadWeek['byKind'] };
const week = (over: Record<string, Partial<{ right: number; wrong: number; falseStarts: number; missed: number }>>, none = WEEK.none, sentences = WEEK.sentences): ReadWeek => ({ ...WEEK, none, sentences, byKind: { ...WEEK.byKind, ...Object.fromEntries(Object.entries(over).map(([k, v]) => [k, { ...WEEK.byKind[k]!, ...v }])) } });
const loadOf = (w: ReadWeek | null, wired = true) => (async () => ({ week: w ?? WEEK, perNight: 20, wired })) as never;
await provesAsync({ ...C, id: 'v6888.s8.r3.the_health_line_renders_from_a_stub_load_says_none_yet_when_nothing_is_scored_and_follows_the_pills', sourceRef: 'MacReadScore.tsx MacReadScoreLine (data-ins-health-mac-read, data-ins-mac-read-line), readScoreLine' }, async () => {
  clean();
  const w = week({ timer: { right: 9, wrong: 1 }, play: { right: 3, falseStarts: 2 } });
  let m = await mount(<MacReadScoreLine load={loadOf(w)} />);
  try {
    const surface = q(m.host, '[data-ins-health-mac-read]')!; assert.ok(surface, 'the line is in Health'); assert.match(surface.textContent!, /Mac commands read on this Mac/);
    assert.equal(q(m.host, '[data-ins-mac-read-line]')!.textContent, readScoreLine(w, commandKindsNow()));
    assert.match(q(m.host, '[data-ins-mac-read-line]')!.textContent!, /on 30 of your sentences this week: Play something you name 3 right, 2 false starts; Timers 9 right, 1 wrong; 14 that must not act, 2 acted on\. On this Mac: /);
    await act(async () => { for (const k of ALONE_COMMAND_KINDS) setCommandKind(k, false); await settle(); });
    assert.match(q(m.host, '[data-ins-mac-read-line]')!.textContent!, /Every kind goes to the deep brain\.$/, 'his pills reach the line');
  } finally { await m.unmount(); clean(); }
  m = await mount(<MacReadScoreLine load={loadOf(week({}, { n: 0, falseStarts: 0 }, 0))} />);
  try { assert.match(q(m.host, '[data-ins-mac-read-line]')!.textContent!, /^Mac commands read on this Mac: none of your sentences scored this week yet\. On this Mac: /); } finally { await m.unmount(); }
  m = await mount(<MacReadScoreLine load={loadOf(null, false)} />);
  try { assert.match(q(m.host, '[data-ins-mac-read-line]')!.textContent!, /^Mac commands read on this Mac: none of your sentences scored this week yet\./, 'not wired: none yet'); } finally { await m.unmount(); }
  m = await mount(<MacReadScoreLine load={(async () => { throw new Error('launcher down'); }) as never} />);
  try { assert.match(q(m.host, '[data-ins-mac-read-line]')!.textContent!, /none of your sentences scored this week yet/, 'a launcher that fails: the same, never an error'); } finally { await m.unmount(); }
  let release: () => void = () => undefined; const gate = new Promise<void>(r => { release = r; });
  m = await mount(<MacReadScoreLine load={(async () => { await gate; return { week: WEEK, perNight: 20, wired: true }; }) as never} />);
  try { assert.equal(q(m.host, '[data-ins-health-mac-read]'), null, 'nothing before the load arrives'); await act(async () => { release(); await settle(); }); assert.ok(q(m.host, '[data-ins-health-mac-read]')); } finally { await m.unmount(); clean(); }
});
await provesAsync({ ...C, id: 'v6888.s8.r4.todays_idea_is_hidden_when_there_is_none_shows_a_slip_first_and_a_ready_kind_and_follows_the_pills', sourceRef: 'MacReadScore.tsx TaiReadIdeas (data-tai-today-read-ideas, data-tai-read-idea); sleepRead.mjs readIdeas' }, async () => {
  clean();
  const none = { n: 100, falseStarts: 0 };
  // nothing earned: hidden
  let m = await mount(<TaiReadIdeas load={loadOf(week({ timer: { right: 30 } }, none, 130))} />);
  try { assert.equal(q(m.host, '[data-tai-today-read-ideas]'), null, 'a live kind with no slip and no kind earned: no idea'); } finally { await m.unmount(); }
  for (const [label, load] of [['not wired', loadOf(null, false)], ['a launcher that fails', (async () => { throw new Error('launcher down'); }) as never]] as const) {
    m = await mount(<TaiReadIdeas load={load} />);
    try { assert.equal(q(m.host, '[data-tai-today-read-ideas]'), null, `${label}: hidden`); } finally { await m.unmount(); }
  }
  // a slip on a live kind, then a ready kind
  const w = week({ timer: { right: 30, falseStarts: 1 }, shortcut: { right: 20 } }, none, 160);
  m = await mount(<TaiReadIdeas load={loadOf(w)} />);
  try {
    const ideas = qa(m.host, '[data-tai-read-idea]'); assert.deepEqual(ideas.map(i => i.getAttribute('data-tai-read-idea')), ['slip', 'ready'], 'the slip first');
    assert.match(m.host.textContent!, /An idea about your Mac commands/); assert.match(ideas[0]!.textContent!, /slipped on Timers \(1 false start, 0 wrong\)\./); assert.match(ideas[0]!.textContent!, /Abilities › Automations & Retention › Advanced › Mac commands/);
    assert.match(ideas[1]!.textContent!, /Your shortcuts: 20 right, none wrong, with no false start on 100 sentences that must not act\./);
    assert.equal(qa(m.host, 'button').length, 0, 'never a switch: words only');
    // he reads shortcuts on this Mac: the ready idea goes; he sends timers to the deep brain: the slip goes
    await act(async () => { setCommandKind('shortcut', true); await settle(); });
    assert.deepEqual(qa(m.host, '[data-tai-read-idea]').map(i => i.getAttribute('data-tai-read-idea')), ['slip']);
    await act(async () => { setCommandKind('timer', false); await settle(); });
    assert.equal(q(m.host, '[data-tai-today-read-ideas]'), null, 'with nothing left to say the card goes');
  } finally { await m.unmount(); clean(); }
});

finishEvidenceSuite('v6.8.8.8 s8 Gates R and M2 mounted: the per-kind command pills, Teach her, the Health line and Today\'s read idea');
