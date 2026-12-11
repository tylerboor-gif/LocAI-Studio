// v6.8.8.7 session 2, Gate J3 mounted: the conversation replay's arrangement pills. Both labels show; choosing one asks the
// plan again for that arrangement; the start button is disabled when the plan is not allowed and the line shows the plan's
// words; with an allowed plan, pressing start calls the run with the chosen arrangement. Fake run and plan, made-up data. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ReplayArrangementPills, ReplayButton, useConversationReplay } from '../../src/components/insights/ConversationReplay';
import { REPLAY_TURNS, type ReplayArrangement, type runConversationReplay } from '../../src/utils/tai/telemetry/replay';
import type { PccPlan } from '../../src/utils/tai/brains/pccAccount';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = (ms = 30) => new Promise(r => setTimeout(r, ms));
const q = (h: Element, sel: string) => h.querySelector(sel) as HTMLElement | null;
const click = async (el: Element | null) => { assert.ok(el, 'the element to click exists'); await act(async () => { (el as HTMLElement).click(); await settle(); }); };

const ALLOWED: PccPlan = { allowed: true, why: null, line: 'Plenty of calls left for this.' };
const FORBID: PccPlan = { allowed: false, why: 'check-budget', line: 'The checks have used their share today.' };

function Harness({ run, plan }: { run: typeof runConversationReplay; plan: (a: ReplayArrangement) => Promise<PccPlan> }) {
  const replay = useConversationReplay(run, plan as never);
  return <div><ReplayArrangementPills replay={replay} /><ReplayButton replay={replay} disabled={false} /></div>;
}
const mount = async (run: typeof runConversationReplay, plan: (a: ReplayArrangement) => Promise<PccPlan>) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(<Harness run={run} plan={plan} />); await settle(); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const noRun = (async () => { throw new Error('should not run'); }) as unknown as typeof runConversationReplay;

await provesAsync({ ...C, id: 'v6887.s2.j3.pills_show_both_labels_and_choosing_asks_the_plan_again', sourceRef: 'ConversationReplay.tsx ReplayArrangementPills, useConversationReplay' }, async () => {
  const asked: ReplayArrangement[] = [];
  const m = await mount(noRun, async a => { asked.push(a); return ALLOWED; });
  try {
    const labels = [...m.host.querySelectorAll('[role="radio"]')].map(b => b.textContent);
    assert.deepEqual(labels, ['As she is', 'Deep brain first, with tools', 'On-device decision first'], 'the three pills show for the private cloud');   // v6.8.8.8 s2 (P3); s3 (A0): the third is the older arrangement
    assert.equal(q(m.host, '[data-sk-replay-arrangement]')?.getAttribute('data-sk-replay-arrangement'), 'as-is', 'she starts as she is');
    assert.equal(asked[0], 'as-is', 'the plan was asked for the first arrangement');
    const before = asked.length;
    await click(q(m.host, '[data-segment="deep-first"]'));
    assert.equal(q(m.host, '[data-sk-replay-arrangement]')?.getAttribute('data-sk-replay-arrangement'), 'deep-first');
    assert.equal(q(m.host, '[data-segment="deep-first"]')?.getAttribute('aria-checked'), 'true');
    assert.ok(asked.length > before && asked.at(-1) === 'deep-first', 'choosing one asks the plan again for that arrangement');
    assert.match(q(m.host, '[data-sk-replay-plan]')?.textContent ?? '', /Plenty of calls left for this\./, 'the line shows the plan\'s words');
    assert.match(q(m.host, '[data-sk-replay-this-run]')?.textContent ?? '', new RegExp(`about ${REPLAY_TURNS.length} private-cloud calls`), 'and the calls this arrangement spends (rewritten in v6.8.8.8 s1 B4: they are in the run line now)');
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6887.s2.j3.start_disabled_when_the_plan_is_not_allowed', sourceRef: 'ConversationReplay.tsx ReplayButton, useConversationReplay.start' }, async () => {
  let ran = 0;
  const m = await mount((async () => { ran++; throw new Error('no'); }) as unknown as typeof runConversationReplay, async () => FORBID);
  try {
    const btn = q(m.host, '[data-sk-replay-start]') as HTMLButtonElement;
    assert.equal(btn.disabled, true, 'the start button is disabled');
    assert.equal(q(m.host, '[data-sk-replay-plan]')?.getAttribute('data-sk-replay-plan'), 'not-now');
    assert.match(q(m.host, '[data-sk-replay-plan]')?.textContent ?? '', /The checks have used their share today\./, 'the line shows the plan\'s words');
    await click(btn); assert.equal(ran, 0, 'pressing it starts nothing');
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6887.s2.j3.allowed_plan_start_calls_the_run_with_the_chosen_arrangement', sourceRef: 'ConversationReplay.tsx useConversationReplay.start' }, async () => {
  const calls: Array<ReplayArrangement | undefined> = [];
  const run = (async (o: { arrangement?: ReplayArrangement }) => { calls.push(o.arrangement); return new Promise(() => undefined); }) as unknown as typeof runConversationReplay;
  const m = await mount(run, async () => ALLOWED);
  try {
    await click(q(m.host, '[data-segment="deep-first"]'));
    const btn = q(m.host, '[data-sk-replay-start]') as HTMLButtonElement;
    assert.equal(btn.disabled, false, 'an allowed plan enables start');
    await click(btn);
    assert.deepEqual(calls, ['deep-first'], 'the run was called once with the chosen arrangement');
    assert.ok(q(m.host, '[data-sk-replay-stop]'), 'while it runs the button is Stop and the pills are gone');
    assert.equal(q(m.host, '[data-sk-replay-arrangement]'), null);
  } finally { await m.unmount(); }
});

finishEvidenceSuite('v6887-s2-replay-pills');
