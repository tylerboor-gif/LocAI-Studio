// v6.8.8.11 session 5, Gate C4 (Ty 12-22): Check-up's six tabs are three views and every older name still resolves; the one check
// run never overlaps the Workbench's trial, and a run is silent unless Spoken is on; every family of brains stands side by side,
// six rows always, saying what was not read instead of zero. Pure modules and a stand-in runner. No network, no clock of today. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { LAB_AREAS, LEGACY_TABS, TAI_TABS, labPageFor, loadLabView, placeOfTab, requestLabView, resolveLabLink, saveLabView, takePendingLabView } from '../../src/utils/tai/insights/labNav';
import { createCheckRunner, type CheckRunDeps } from '../../src/utils/tai/insights/checkRunStore';
import { familyRows } from '../../src/components/insights/BrainFamilies';
import { backgroundMark } from '../../src/utils/tai/jobs/background';
import { localBrainId } from '../../src/utils/tai/brains/brainList';
import { LOCAL_MODEL_PROFILES } from '../../src/utils/tai/localModels';
import { insightsSummary, setInsightsTransportForTests } from '../../src/utils/tai/insights/client';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const settle = (ms = 5) => new Promise(r => setTimeout(r, ms));
const KEY = 'locai:decision-lab:view:v1';

await provesAsync({ ...C, id: 'v68811.s5.c4.every_old_tab_link_and_saved_view_lands_on_its_view_and_area', sourceRef: 'insights/labNav.ts LEGACY_TABS, placeOfTab, resolveLabLink, requestLabView, loadLabView' }, async () => {
  localStorage.clear();
  assert.deepEqual(TAI_TABS.map(t => t.label), ['Scoreboard', 'System & Spend', 'Lab']);
  assert.deepEqual(LAB_AREAS.map(a => a.id), ['workbench', 'routing', 'turns', 'acceptance', 'stalls', 'memory']);
  const places: Record<string, unknown> = {
    overview: { tab: 'scoreboard' }, skills: { tab: 'scoreboard' }, health: { tab: 'health' }, routing: { tab: 'lab', area: 'routing' },
    turns: { tab: 'lab', area: 'turns' }, workbench: { tab: 'lab', area: 'workbench' }, scoreboard: { tab: 'scoreboard' }, lab: { tab: 'lab', area: 'workbench' },
  };
  assert.deepEqual(Object.keys(LEGACY_TABS).sort(), ['overview', 'routing', 'skills', 'turns', 'workbench']);
  for (const [name, place] of Object.entries(places)) {
    assert.deepEqual(placeOfTab(name), place, name);
    assert.deepEqual(resolveLabLink(name), { lens: 'tai', ...(place as object) }, `link ${name}`);
    localStorage.setItem(KEY, JSON.stringify({ lens: 'tai', tab: name }));
    assert.deepEqual(loadLabView(), { lens: 'tai', ...(place as object) }, `saved ${name}`);
  }
  for (const [link, tab, area] of [['diagnostics', 'health'], ['tai-diagnostics', 'health'], ['apple-probe', 'lab', 'workbench'], ['benchmarks', 'lab', 'workbench'], ['acceptance', 'lab', 'acceptance'], ['stalls', 'lab', 'stalls'], ['memory', 'lab', 'memory']] as const)
    assert.deepEqual(resolveLabLink(link), { lens: 'tai', tab, ...(area ? { area } : {}) }, link);
  assert.deepEqual(placeOfTab('lab', 'stalls'), { tab: 'lab', area: 'stalls' });
  for (const junk of ['nonsense', 'toString', '', 7, null, undefined]) assert.deepEqual(placeOfTab(junk), { tab: 'scoreboard' }, String(junk));
  assert.equal(resolveLabLink('nonsense'), null);
  localStorage.setItem(KEY, JSON.stringify({ lens: 'tai', tab: 'nonsense', area: 'stalls' }));
  assert.deepEqual(loadLabView(), { lens: 'tai', tab: 'scoreboard' });
  localStorage.setItem(KEY, '{not json'); assert.deepEqual(loadLabView(), { lens: 'tai', tab: 'scoreboard' });

  requestLabView({ lens: 'tai', tab: 'skills' });
  assert.deepEqual(takePendingLabView(), { lens: 'tai', tab: 'scoreboard' }, 'a caller that asks for skills');
  assert.equal(loadLabView().tab, 'scoreboard');
  saveLabView({ lens: 'governor', tab: 'scoreboard', governorTab: 'cases' });
  assert.equal(loadLabView().governorTab, 'cases'); assert.equal(labPageFor(loadLabView()), 'hub-decision-lab');
});

/* ── the one run ── */
const BRAIN = { id: localBrainId('k'), name: 'Local K', tint: 'qwen', ms: 0, pccCalls: 0, usd: 0, subjects: ['qwen'], localModel: 'k' } as never;
const result = (state: string) => ({ progress: { state, done: 3, total: 3 }, since: 1, records: [], judged: [] });
function held() {
  const asked: Array<{ silent?: boolean; signal?: AbortSignal; progress?: (p: unknown) => void }> = [];
  let finish: () => void = () => undefined;
  const run = (async (o: { silent?: boolean; signal?: AbortSignal; onProgress?: (p: unknown) => void }) => {
    asked.push({ silent: o.silent, signal: o.signal, progress: o.onProgress });
    await new Promise<void>(res => { finish = res; o.signal?.addEventListener('abort', () => res(), { once: true }); });
    return result(o.signal?.aborted ? 'stopped' : 'finished');
  }) as never;
  return { asked, run, finish: () => finish() };
}

await provesAsync({ ...C, id: 'v68811.s5.c4.a_check_and_a_trial_never_run_at_once_and_each_is_silent_unless_spoken', sourceRef: 'insights/checkRunStore.ts busy, begin, beginTrial, mark' }, async () => {
  const check = held(), trial = held();
  const deps: CheckRunDeps = { runReplay: check.run, seat: () => () => undefined, hold: async () => ({ held: true, release: async () => undefined }) };
  const r = createCheckRunner(deps);
  r.setCheck('replay');
  assert.equal(r.get().spoken, false); assert.equal(r.get().trial.spoken, false);

  r.start([BRAIN], null); await settle();
  assert.equal(r.get().running, true); assert.equal(check.asked[0]!.silent, true, 'off by default: shown, not spoken');
  r.beginTrial(trial.run, false); await settle();
  assert.equal(trial.asked.length, 0, 'no trial while a check runs'); assert.equal(r.get().trial.running, false);
  check.finish(); await settle();
  assert.equal(r.get().running, false); assert.equal(r.get().ended, 1); assert.equal(backgroundMark('checkup-running'), null);

  r.beginTrial(trial.run, false); await settle();
  assert.equal(trial.asked[0]!.silent, true);
  r.start([BRAIN], null); await settle();
  assert.equal(check.asked.length, 1, 'no check while a trial runs'); assert.equal(r.get().running, false);
  trial.asked[0]!.progress!({ state: 'running', done: 1, total: 4 });
  assert.equal(backgroundMark('checkup-running')!.level, 0.25); assert.match(backgroundMark('checkup-running')!.line, /sentence 2 of 4/);
  backgroundMark('checkup-running')!.cancel!(); await settle();
  assert.equal(trial.asked[0]!.signal!.aborted, true, 'its Stop stops the trial'); assert.equal(r.get().trial.running, false); assert.equal(backgroundMark('checkup-running'), null);

  r.setSpoken(true); r.start([BRAIN], null); await settle();
  assert.equal(check.asked[1]!.silent, false, 'Spoken on'); check.finish(); await settle();
  r.setTrial({ spoken: true }); r.beginTrial(trial.run, false); await settle();
  assert.equal(trial.asked[1]!.silent, false); trial.finish(); await settle();
  r.reset();
});

/* ── every family ── */
const at = 1_000_000;
const rec = (o: Record<string, unknown>, firstMs?: number) => ({ at, answeredBy: 'qwen', ...o, ...(firstMs == null ? {} : { stages: { turnStart: 0, brainFirstToken: firstMs } }) });

await provesAsync({ ...C, id: 'v68811.s5.c4.six_families_always_with_the_middle_first_words_and_nothing_unread_shown_as_zero', sourceRef: 'insights/BrainFamilies.tsx familyRows' }, async () => {
  const ids = ['apple', ...LOCAL_MODEL_PROFILES.map(p => localBrainId(p.key)), 'apple-cloud', 'paid', 'realtime'];
  assert.equal(ids.length, 6, 'two local models today');
  const none = familyRows([], { account: null, paid: { usd: 0, turns: 0, unpriced: 0 }, realtimeTodayUsd: 0 });
  assert.deepEqual(none.map(r => r.id), ids, 'six rows with nothing at all');
  assert.ok(none.every(r => r.turns === 0 && r.first === null), 'and no made-up time');
  assert.equal(none[3]!.cost, '$0 · what is left was not read');
  assert.ok(!/\b0 of\b/.test(none[3]!.cost), 'never zero left');

  const [first, second] = LOCAL_MODEL_PROFILES;
  const records = [
    rec({ answeredBy: 'apple' }, 1000), rec({ answeredBy: 'apple' }, 9000), rec({ answeredBy: 'apple' }, 2000), rec({ answeredBy: 'apple', at: 5 }, 100),
    rec({ localModel: first!.key }, 1000), rec({ localModel: first!.key }, 3000), rec({ localModel: second!.key }),
    rec({ route: { deepBrain: 'pcc' } }, 4000), rec({ route: { deepBrain: 'cloud-pro' } }, 4000),
    rec({ route: { deepBrain: 'paid', paidModel: 'some-model' } }, 500),
    rec({ mode: 'xai-realtime' }), rec({ mode: 'gemini-live-paid' }), rec({ answeredBy: 'none' }, 1),
  ];
  const account = { routes: { pcc: { left: 3, limit: { value: 10 } }, 'cloud-pro': { left: 0, limit: { value: 5 } } } } as never;
  const rows = familyRows(records as never, { since: at, account, paid: { usd: 0.5, turns: 4, unpriced: 2 }, realtimeTodayUsd: 0.25 });
  assert.deepEqual(rows.map(r => r.id), ids);
  assert.deepEqual(rows.map(r => r.turns), [3, 2, 1, 2, 1, 2], 'each record in its family; the one before the period and the unanswered one in none');
  assert.deepEqual(rows.map(r => r.first), [2, 1, null, 4, 0.5, null], 'the middle turn, in seconds');
  assert.equal(rows[3]!.cost, '$0 · private cloud 3 of about 10 left · Cloud Pro 0 of about 5 left');
  assert.equal(rows[4]!.cost, '$0.50 in this period · 2 without a price');
  assert.equal(rows[5]!.cost, 'about $0.25 today');
});

/* ── an answer that cannot be read ── */
const cut = () => { let body!: ReadableStreamDefaultController<Uint8Array>; const stream = new ReadableStream<Uint8Array>({ start(c) { body = c; c.enqueue(new TextEncoder().encode('{"turns":')); } }); return { stream, fail: (e: Error) => body.error(e) }; };

await provesAsync({ ...C, id: 'v68811.s5.c4.a_summary_whose_body_cannot_be_read_is_refused_not_answered_empty', sourceRef: 'insights/client.ts readAnswer' }, async () => {
  try {
    const broken = cut();
    setInsightsTransportForTests((async () => new Response(broken.stream)) as typeof fetch);
    const read = insightsSummary('7d'); await settle(); broken.fail(new TypeError('terminated'));
    await assert.rejects(read, /terminated/, 'the body broke part way');

    setInsightsTransportForTests((async (_: string, init?: RequestInit) => {
      const half = cut();
      init!.signal!.addEventListener('abort', () => half.fail(new DOMException('This operation was aborted', 'AbortError')), { once: true });
      return new Response(half.stream);
    }) as typeof fetch);
    const ac = new AbortController(), left = insightsSummary('7d', ac.signal); await settle(); ac.abort();
    await assert.rejects(left, (e: Error) => e.name === 'AbortError', 'he left while it was arriving');

    setInsightsTransportForTests((async () => Response.json({ error: 'x' }, { status: 503 })) as typeof fetch);
    await assert.rejects(insightsSummary('7d'), { message: 'x' }, 'a refusal says its own words');

    const unread = cut();
    setInsightsTransportForTests((async () => new Response(unread.stream, { status: 503 })) as typeof fetch);
    const refused = insightsSummary('7d'); await settle(); unread.fail(new TypeError('terminated'));
    await assert.rejects(refused, { message: 'LocAI answered 503.' }, 'a refusal with no readable body');
  } finally { setInsightsTransportForTests(null); }
});

finishEvidenceSuite('v68811-s5-gate-c4');
