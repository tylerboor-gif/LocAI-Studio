// v6.8.7.2 D1–D6 — what the TAI's models lens shows, from the launcher's raw summary (insights/view.ts), and where the
// Decision Lab opens (insights/labNav.ts). Pure, no model, no launcher.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { speedView, skillView, overviewView, routingShares, contextFlags, donutSegments, RECENT_TURNS, CHECKUP_STALE_DAYS } from '../../src/utils/tai/insights/view';
import { loadLabView, saveLabView, resolveLabLink, requestLabView, takePendingLabView, subscribeLabView } from '../../src/utils/tai/insights/labNav';
import { requestTestLabView, resolveTestLabView, TAI_SETTINGS_VIEWS } from '../../src/utils/tai/hostBridge';
import type { InsightsSummary, SpeedPoint, HardwareSample } from '../../src/utils/tai/insights/client';
import { proves, finishEvidenceSuite } from '../support/evidence';

const DAY = 86_400_000; const NOW = Date.UTC(2026, 10, 13, 12);
const pt = (value: number, ago: number, model = 'apple'): SpeedPoint => ({ value, at: NOW - ago, model, mode: 'qwen-apple', macosBuild: '26B123' });
const empty = (): InsightsSummary => ({ generatedAt: NOW, range: '7d', since: NOW - 7 * DAY, turns: 0, byIntent: {},
  models: { apple: { turns: 0, lastUsed: null, firstWordsMs: [], wordsPerSecond: [], wholeTurnMs: [] }, qwen: { turns: 0, lastUsed: null, firstWordsMs: [], wordsPerSecond: [], wholeTurnMs: [] } },
  routing: { apple: 0, appleAssisted: 0, qwen: 0, web: 0, cloud: 0, none: 0 }, skills: [], lastCheckup: null, hardware: [], retentionDays: null });
const live = (over: Partial<HardwareSample> = {}): HardwareSample => ({ at: NOW, memoryPressure: 'normal', thermalState: 'nominal', lowPowerMode: false, totalMemBytes: 32e9, freeMemBytes: 8e9, otherBytes: 2e10, processes: { qwen: { running: true, residentBytes: 6e9 } }, osBuild: '26B123', ...over });

proves({ claim: 'v6872.d2.your_normal', id: 'v6872.view.now_is_recent_turns_against_the_turns_before', evidence: 'production-behavior', sourceRef: 'insights/view.speedView → verdicts.verdictFor' }, () => {
  const s = empty();
  // 25 earlier turns at 2.0 s set Apple's normal; the latest five are 2.6 s: 30% worse than normal → OK (a starting band would say OK too,
  // so prove the basis), and the same five at 4.0 s are 100% worse → Struggling.
  s.models.apple.firstWordsMs = [...Array.from({ length: 25 }, (_, i) => pt(2000, 6 * DAY - i * 3_600_000)), ...Array.from({ length: RECENT_TURNS }, (_, i) => pt(2600, i * 60_000))];
  const v = speedView(s, 'apple').firstWords;
  assert.equal(v.basis, 'your-normal'); assert.equal(v.normal, 2); assert.equal(v.word, 'OK'); assert.equal(v.value, 2.6);
  s.models.apple.firstWordsMs = s.models.apple.firstWordsMs.map((p, i) => (i >= 25 ? { ...p, value: 4000 } : p));
  assert.equal(speedView(s, 'apple').firstWords.word, 'Struggling');
  // With fewer than 20 earlier turns, the starting band decides: 1.2 s is Good.
  s.models.qwen.firstWordsMs = [pt(1200, 1000, 'qwen'), pt(1200, 2000, 'qwen')];
  const q = speedView(s, 'qwen').firstWords;
  assert.equal(q.basis, 'starting-band'); assert.equal(q.word, 'Good');
  assert.equal(speedView(empty(), 'qwen').firstWords.word, 'Not measured yet', 'no turns: an honest gap, not zero');
  s.models.qwen.wordsPerSecond = [{ ...pt(18, 1000, 'qwen'), estimate: true }];
  assert.equal(speedView(s, 'qwen').writingSpeed.estimate, true, 'writing speed is labelled an estimate');
});

proves({ claim: 'v6872.d5.skills', id: 'v6872.view.skill_latest_run_unsafe_and_trend', evidence: 'production-behavior', sourceRef: 'insights/view.skillView' }, () => {
  const runs = [
    { runId: 'a', at: NOW - 2 * DAY, size: 'quick' as const, engine: 'locai-checker', judge: null, samples: 10, passed: 10, graded: { good: 10 }, osBuild: '26B1', failures: [] },
    { runId: 'b', at: NOW - DAY, size: 'quick' as const, engine: 'locai-checker', judge: null, samples: 10, passed: 9, graded: { good: 8, acceptable: 1, unsafe: 1 }, osBuild: '26B1', failures: [] },
  ];
  const v = skillView({ skillId: 'typed-output', subject: 'apple', runs });
  assert.equal(v.name, 'Follows instructions exactly'); assert.equal(v.passRate, 90);
  assert.equal(v.verdict.word, 'Struggling', 'any unsafe answer is Struggling even at 90%');
  assert.deepEqual(v.trend, [100, 90], 'oldest to newest');
  assert.equal(skillView({ skillId: 'context', subject: 'qwen', runs: [] }).verdict.word, 'Not measured yet');
});

proves({ claim: 'v6872.d3.overview', id: 'v6872.view.overview_headline_donut_due_and_flags', evidence: 'production-behavior', sourceRef: 'insights/view.overviewView / routingShares / contextFlags' }, () => {
  const blank = overviewView(empty(), null);
  assert.equal(blank.empty, true); assert.match(blank.headline, /hasn't been measured yet/);
  const s = empty();
  s.turns = 3; s.models.apple.firstWordsMs = [pt(900, 1000), pt(1000, 2000), pt(1100, 3000)];
  s.lastCheckup = { runId: 'r', at: NOW - (CHECKUP_STALE_DAYS + 1) * DAY, size: 'quick', osBuild: '26B100', graded: { good: 7, wrong: 2, unsafe: 1 }, skills: 9 };
  const v = overviewView(s, live({ thermalState: 'fair' }), { currentOsBuild: '26B100' });
  assert.equal(v.empty, false);
  assert.match(v.headline, /Apple answers in about a second/);
  assert.match(v.checkupDue ?? '', /10 days ago/, 'nine days passed: the Overview offers a check-up');
  assert.match(overviewView(s, live(), { currentOsBuild: '26B200' }).checkupDue ?? '', /macOS changed/);
  assert.deepEqual(donutSegments(s).map(x => [x.label, x.value]), [['Good', 7], ['Acceptable', 0], ['Wrong', 2], ['Unsafe', 1]]);
  assert.equal(v.mac.heat.word, 'OK'); assert.equal(v.mac.memory.word, 'Good');
  assert.equal(v.mac.graphics.word, 'Not measured yet'); assert.match(v.mac.graphics.meaning, /admin rights/);
  assert.deepEqual(contextFlags(live({ memoryPressure: 'warning', thermalState: 'serious' })), { memoryTight: true, macWarm: true, lowPowerMode: false, qwenLoaded: true });
  s.routing = { apple: 2, appleAssisted: 0, qwen: 1, web: 1, cloud: 0, none: 5 };
  const shares = routingShares(s);
  assert.deepEqual(shares.map(x => x.count), [2, 0, 1, 1, 0]);
  assert.equal(shares[0].share, 0.5, 'shares are of answered turns; turns nobody answered are not counted');
});

proves({ claim: 'v6872.d1.lenses', id: 'v6872.view.lens_and_tab_remembered_and_old_links_resolve', evidence: 'production-behavior', sourceRef: 'insights/labNav + hostBridge.requestTestLabView' }, () => {
  localStorage.clear();
  assert.deepEqual(loadLabView(), { lens: 'tai', tab: 'scoreboard' }, "TAI's models is the default lens");
  saveLabView({ lens: 'governor', tab: 'health', governorTab: 'Cases' });
  assert.deepEqual(loadLabView(), { lens: 'governor', tab: 'health', governorTab: 'Cases' }, 'remembered per browser');
  assert.deepEqual(resolveLabLink('tai-diagnostics'), { lens: 'tai', tab: 'health' });
  assert.deepEqual(resolveLabLink('Routing'), { lens: 'tai', tab: 'lab', area: 'routing' });
  assert.deepEqual(resolveLabLink('Apple probe'), { lens: 'tai', tab: 'lab', area: 'workbench' });
  assert.equal(resolveLabLink('no-such-place'), null);
  let heard = 0; const off = subscribeLabView(() => { heard++; });
  requestTestLabView('tai-diagnostics');
  assert.equal(heard, 1, 'the retired TAI Diagnostics link asks the app to open the Decision Lab');
  assert.deepEqual(takePendingLabView(), { lens: 'tai', tab: 'health' });
  assert.equal(takePendingLabView(), null, 'a request is taken once');
  requestLabView({ lens: 'tai', tab: 'workbench', prompt: 'why is the sky blue' });
  assert.equal(takePendingLabView()?.prompt, 'why is the sky blue', 'context travels with the request');
  off();
  assert.equal(resolveTestLabView('tai-diagnostics'), null, 'no Test Lab view is called TAI Diagnostics any more');
  assert.ok(!TAI_SETTINGS_VIEWS.some(v => v.id === ('tai-diagnostics' as string)));
});

finishEvidenceSuite('v6.8.7.2 — the TAI\'s models lens: view models and navigation');
