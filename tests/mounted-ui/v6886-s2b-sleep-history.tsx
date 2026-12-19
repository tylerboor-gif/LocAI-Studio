// v6.8.8.6 session 2B Gate H2 (item 1), mounted: Check-up › Sleep history with one pass holding a change of every kind the launcher can write,
// plus malformed records. The page renders, every good change shows its own proof line (the playbook's replay used to take the page down with
// "Cannot read properties of undefined (reading 'after')"), a malformed change shows its reason or the "could not be shown" line, and
// nothing throws. The real SleepHistory; the launcher's /tai/sleep/history answer is a stand-in transport. $0, no network, made-up data.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { SleepHistory } from '../../src/components/SleepHistory';
import { setSleepTransportForTests, type SleepPass } from '../../src/utils/tai/sleep/client';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = async (ms = 40) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const NOON = new Date(2026, 10, 27, 12).getTime();   // a fixed made-up day, never the clock
type Chg = SleepPass['changes'][number];
const chg = (o: Record<string, unknown>): Chg => ({ at: NOON, step: 's', reason: 'Why it changed.', text: null, brains: null, intent: null, pin: null, lesson: null, habit: null, replay: null, evidence: null, watch: null, proven: false, undoneAt: null, undoneBy: null, undoneWhy: null, ...o } as unknown as Chg);
const pass = (o: Record<string, unknown> = {}): SleepPass => ({ passId: 'p1', startedAt: new Date(2026, 10, 27, 2, 10).getTime(), finishedAt: 0, durationMs: 45_000, finished: true, quiet: false, steps: 6, yields: 0, looked: { turns: 40, memories: 22 },
  found: { candidates: 3, drafts: 1, unjudgeable: 0, signals: {} }, privateCloud: { available: true, why: null, calls: 4 }, verdicts: [], changes: [], practice: [], ...o } as unknown as SleepPass);

const GOOD: Chg[] = [
  chg({ id: 'c-lesson', kind: 'decision-lesson', intent: 'chat', lesson: { id: 'l', text: 'who won last night', fields: {} }, replay: { keep: true, guardrail: 'x', sources: { n: 2, before: 0, after: 2 }, set: { n: 61, before: 50, after: 52, lost: [], gained: [] } } }),
  chg({ id: 'c-playbook', kind: 'playbook', step: 'practice', text: 'Step 3 also answers to "Pay now"', reason: 'Practice: step 3 of the parking playbook.', replay: { keep: true, fixed: true, heldOutPassed: 3, heldOut: 3, costBefore: 14, costAfter: 9, why: null }, watch: { seen: 2, of: 5, verdict: 'watching' } }),
  chg({ id: 'c-pin', kind: 'routing-pin', intent: 'calendar', pin: 'deep', evidence: { turnIds: ['t1'], rates: { light: { turns: 6, rate: 0.33 }, deep: { turns: 4, rate: 0 }, windowDays: 7 } } }),
  chg({ id: 'c-habit', kind: 'working-habit', intent: 'writing', habit: { id: 'h', category: 'verbosity', seat: 'apple', text: 'Keep answers to two sentences.' }, evidence: { conversations: 2, pairs: 3, withWins: 3 } }),
  chg({ id: 'c-demote', kind: 'memory-demote', reason: 'Ty corrected this one.', evidence: { turnIds: ['a', 'b'] } }),
  chg({ id: 'c-retire', kind: 'memory-retire', reason: 'It was a scripted line.' }),
  chg({ id: 'c-rewrite', kind: 'memory-rewrite', reason: 'Two memories became one sentence.' }),
  chg({ id: 'c-note', kind: 'note-rewrite', reason: 'Her note was rewritten.' }),
  chg({ id: 'c-removed', kind: 'decision-lesson', reason: 'The lessons slice is full; the oldest unproven lesson left first.' }),
];
// Malformed changes the page can still read: a record with a shape no writer makes.
const ODD: Chg[] = [
  chg({ id: 'm-replay-empty', kind: 'playbook', reason: 'Odd one: replay is empty.', replay: {} }),
  chg({ id: 'm-sources-3', kind: 'decision-lesson', reason: 'Odd two: sources is a number.', replay: { sources: 3 } }),
  chg({ id: 'm-evidence-x', kind: 'routing-pin', reason: 'Odd three: evidence is a string.', evidence: 'x' }),
  chg({ id: 'm-unknown', kind: 'from-the-future', reason: 'Odd four: a kind not known yet.', replay: { sources: { n: 1, after: 1 } } }),
];

const mount = async (passes: unknown[]) => {
  setSleepTransportForTests(async (url) => { assert.ok(String(url).includes('/history'), 'only the history is read'); return new Response(JSON.stringify({ days: 7, watchTurns: 25, passes })); });
  const errs: unknown[] = []; const onErr = (e: unknown) => errs.push(e);
  const realError = console.error; console.error = (...a: unknown[]) => { onErr(a[0]); };   // React logs a caught render error; a guard turns it into a line
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try { await act(async () => root.render(<SleepHistory now={() => NOON} />)   /* s9 Gate C (C4, rule 19): today is the made-up day, so its passes are listed */); await settle(80); } catch (e) { console.error = realError; throw e; }
  return { host, errs, close: async () => { console.error = realError; await act(async () => root.unmount()); host.remove(); setSleepTransportForTests(null); } };
};

await provesAsync({ ...C, id: 'v6886.s2b.h2.check_up_sleep_history_renders_every_kind_with_its_own_proof_line', sourceRef: 'SleepHistory.tsx ← sleep/proof.ts proofLine; GET /launcher/tai/sleep/history' }, async () => {
  const m = await mount([pass({ changes: GOOD })]);
  try {
    assert.ok(m.host.querySelector('[data-sleep-history="1"]'), 'the page renders (it used to fail at the playbook change)');
    await act(async () => { m.host.querySelector<HTMLButtonElement>('[data-sleep-pass="p1"] .ui-disclosure-button')!.click(); }); await settle();
    const proof = (id: string) => m.host.querySelector(`[data-sleep-change="${id}"] [data-sleep-proof]`)?.textContent;
    assert.equal(m.host.querySelectorAll('[data-sleep-change]').length, GOOD.length, 'every change is listed');
    assert.equal(proof('c-lesson'), 'Replay on Apple: 2 of 2 source turns right (was 0); routing set 52 of 61, lost none.');
    assert.equal(proof('c-playbook'), 'Practice replay: the failing run now passes; 3 of 3 held-out runs pass; steps and retries 9 (were 14).');
    assert.equal(proof('c-pin'), 'Evidence: trouble on 33% of 6 light turns, 0% of 4 deep turns, over 7 days.');
    assert.equal(proof('c-habit'), 'Dream test: the answer with the habit won 3 of 3; seen in 2 conversations.');
    assert.equal(proof('c-demote'), 'Ty corrected this one. (2 turns of evidence)');
    assert.equal(proof('c-retire'), 'It was a scripted line.');
    assert.equal(proof('c-rewrite'), 'Two memories became one sentence.');
    assert.equal(proof('c-note'), 'Her note was rewritten.');
    assert.equal(proof('c-removed'), 'The lessons slice is full; the oldest unproven lesson left first.');
    assert.match(m.host.querySelector('[data-sleep-change="c-playbook"]')!.textContent!, /Playbook change/);
    assert.match(m.host.querySelector('[data-sleep-change="c-playbook"]')!.textContent!, /Watch: 2 of 5 practice runs seen\./, 'a playbook watch counts practice runs, not turns');
    assert.equal(m.host.querySelector('[data-sleep-unreadable]'), null, 'nothing here is unreadable');
    assert.equal(m.errs.length, 0, 'nothing was thrown or logged');
  } finally { await m.close(); }
});

await provesAsync({ ...C, id: 'v6886.s2b.h2.check_up_a_malformed_change_shows_its_reason_and_never_takes_the_page_down', sourceRef: 'SleepHistory.tsx proofLine, RowGuard' }, async () => {
  const m = await mount([pass({ changes: [GOOD[1]!, ...ODD, GOOD[0]!] })]);
  try {
    assert.ok(m.host.querySelector('[data-sleep-history="1"]'), 'the page renders');
    await act(async () => { m.host.querySelector<HTMLButtonElement>('[data-sleep-pass="p1"] .ui-disclosure-button')!.click(); }); await settle();
    for (const c of ODD) {
      const li = m.host.querySelector(`[data-sleep-change="${c.id}"]`);
      assert.ok(li, `${c.id}: still listed`);
      assert.equal(li!.querySelector('[data-sleep-proof]')!.textContent, c.reason, `${c.id}: its stored reason`);
    }
    assert.match(m.host.querySelector('[data-sleep-change="c-playbook"] [data-sleep-proof]')!.textContent!, /^Practice replay:/, 'the good ones around them are untouched');
    assert.match(m.host.querySelector('[data-sleep-change="c-lesson"] [data-sleep-proof]')!.textContent!, /^Replay on Apple:/);
    assert.equal(m.errs.length, 0, 'nothing was thrown');
  } finally { await m.close(); }
});

await provesAsync({ ...C, id: 'v6886.s2b.h2.check_up_a_change_or_pass_that_cannot_be_drawn_shows_a_line_not_a_dead_page', sourceRef: 'SleepHistory.tsx RowGuard (a null change, a pass with no looked-at record)' }, async () => {
  // A null change and a pass missing its "looked" record: the render error is caught per change and per pass.
  const m = await mount([
    pass({ passId: 'p-null-change', changes: [GOOD[1]!, null as unknown as Chg, GOOD[0]!] }),
    pass({ passId: 'p-no-looked', startedAt: new Date(2026, 10, 27, 5, 0).getTime(), looked: undefined }),
  ]);
  try {
    assert.ok(m.host.querySelector('[data-sleep-history="2"]'), 'the page still renders');
    assert.ok(m.host.querySelector('[data-sleep-pass="p-null-change"]'), 'the good pass is listed');
    assert.ok(m.host.querySelector('[data-sleep-unreadable]'), 'the unreadable record says so');
    assert.match(m.host.textContent!, /could not be shown/);
    await act(async () => { m.host.querySelector<HTMLButtonElement>('[data-sleep-pass="p-null-change"] .ui-disclosure-button')!.click(); }); await settle();
    assert.ok(m.host.querySelector('[data-sleep-change="c-playbook"]') && m.host.querySelector('[data-sleep-change="c-lesson"]'), 'the changes either side of the bad one are shown');
  } finally { await m.close(); }
});

finishEvidenceSuite('v6.8.8.6 session 2B Gate H2 mounted — Check-up renders a change of every kind with its own proof line; a malformed record never takes the page down');
