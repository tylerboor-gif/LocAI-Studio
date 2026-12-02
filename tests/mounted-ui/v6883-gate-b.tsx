// v6.8.8.3 Gate B, the parts no neighbouring test owns: the top-bar chip on TIA's tab says the private cloud's quota in words
// (and follows it), and a header with no local tabs is not a tablist. (Her pages, redirects, Memory and Mini's expand are in
// v6863-test-lab-nav, app-root, tai-memory-panel and tai-companion.) Real components; no provider, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TiaQuotaChip, tiaQuotaWords } from '../../src/components/TiaQuotaChip';
import { LocalSurfaceHeader } from '../../src/components/LocalSurfaceHeader';
import { BannerSlot } from '../../src/components/TipsSlot';
import { privateCloudTodayLine } from '../../src/utils/tai/brains/pccServe';
import { notePccEscalation, notePccQuotaError, resetPccQuotaForTests, pccQuotaLine, APPLE_STATE_WORDS, type PccQuota } from '../../src/utils/tai/brains/pccQuota';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

globalThis.fetch = (async () => { throw new Error('No launcher in this test: Apple\'s own quota figure cannot be read, so LocAI\'s count is used'); }) as typeof fetch;
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const q = (level: PccQuota['level'], countToday = 0, basis: PccQuota['basis'] = 'apple'): PccQuota => ({ basis, level, resetAt: null, countToday, at: Date.now() });

proves({ claim: undefined as never, id: 'v6883.b.quota_words', evidence: 'production-behavior', sourceRef: 'TiaQuotaChip.tiaQuotaWords' }, () => {
  assert.equal(tiaQuotaWords(null), 'checking…');
  assert.equal(tiaQuotaWords(q('plenty')), 'plenty left');
  assert.equal(tiaQuotaWords(q('low')), 'running low');   // v6.8.8.4 B4: Apple's state has one wording (APPLE_STATE_WORDS)
  assert.equal(tiaQuotaWords(q('spent')), 'used up');
  // Apple's figure unavailable: LocAI's own count, in words (never a made-up level)
  assert.equal(tiaQuotaWords(q('unknown', 1, 'locai-count')), 'used once today');
  assert.equal(tiaQuotaWords(q('unknown', 3, 'locai-count')), 'used 3 times today');
  assert.equal(tiaQuotaWords(q('unknown', 0, 'locai-count')), 'used 0 times today');
});

proves({ claim: undefined as never, id: 'v6884.b4.apples_state_has_one_wording_in_the_chip_health_and_the_days_line', evidence: 'production-behavior', sourceRef: 'pccQuota.ts APPLE_STATE_WORDS ← TiaQuotaChip.tiaQuotaWords, pccQuotaLine (Health, Routing), pccServe.ts privateCloudTodayLine' }, () => {
  assert.deepEqual({ ...APPLE_STATE_WORDS }, { plenty: 'plenty left', low: 'running low', spent: 'used up' });
  const state = { plenty: 'below-limit', low: 'approaching-limit', spent: 'limit-reached' } as const, now = Date.now();
  for (const level of ['plenty', 'low', 'spent'] as const) {
    const words = APPLE_STATE_WORDS[level];
    assert.equal(tiaQuotaWords(q(level)), words, `the chip says ${words}`);
    assert.match(pccQuotaLine(q(level)), new RegExp(`^Apple's private cloud: ${words}\\b`), `Health and Routing say ${words}`);
    const day = privateCloudTodayLine({ usage: { today: { calls: 1, answered: 1, viaServe: 1, viaShortcut: 0, appleState: state[level], appleStateAt: now, lastChangedAt: null, resetAt: null }, learned: { learnedFrom: 0, periods: 0, beforeApproaching: null, beforeReached: null, approachingSamples: 0, reachedSamples: 0 }, keptDays: 60 } }, now);
    assert.ok(day.includes(`Apple: ${words}`), `the day's line says ${words}: ${day}`);
    for (const old of ['below the limit', 'approaching the limit', 'limit reached']) assert.ok(!day.includes(old) && !tiaQuotaWords(q(level)).includes(old) && !pccQuotaLine(q(level)).includes(old), `${old} is gone`);
  }
  // a reading that is not Apple's own keeps LocAI's count in words, as before
  assert.equal(tiaQuotaWords(q('unknown', 2, 'locai-count')), 'used 2 times today');
});

await provesAsync({ claim: undefined as never, id: 'v6883.b.chip_shows_the_private_cloud_state_and_follows_it', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TiaQuotaChip → readPccQuota (locai-count when Apple\'s figure is unreadable) → subscribePccQuota' }, async () => {
  localStorage.clear(); resetPccQuotaForTests();
  notePccEscalation(); notePccEscalation();
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try {
    await act(async () => root.render(<TiaQuotaChip />)); await settle(120);
    const chip = () => host.querySelector('[data-tia-quota-chip]') as HTMLElement;
    assert.ok(chip(), 'the chip is there');
    assert.match(chip().textContent!, /^Private cloud: used 2 times today$/, 'it names the private cloud and what is known');
    assert.doesNotMatch(chip().textContent!, /\$|spend|session/i, 'she costs nothing in money: no dollar figure');
    // the cloud answers that its allowance is used up: the chip follows without a reload
    await act(async () => { notePccQuotaError(); }); await settle(120);
    assert.match(chip().textContent!, /^Private cloud: used up$/);
    assert.equal(chip().getAttribute('data-tia-quota-chip'), 'spent');
  } finally { await act(async () => root.unmount()); host.remove(); localStorage.clear(); resetPccQuotaForTests(); }
});

await provesAsync({ claim: undefined as never, id: 'v6883.b.header_without_tabs_is_not_a_tablist', evidence: ['production-mount'], sourceRef: 'LocalSurfaceHeader → PageHeaderNav (empty children)' }, async () => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  const page = (withTabs: boolean) => <><BannerSlot /><LocalSurfaceHeader label="Companion" surface="v6883-probe" active>{withTabs ? [<button key="a" role="tab" aria-selected="true">A</button>, <button key="b" role="tab" aria-selected="false">B</button>] : null}</LocalSurfaceHeader></>;
  try {
    await act(async () => root.render(page(false))); await settle();
    const nav = () => host.querySelector('[data-page-header-nav="v6883-probe"]') as HTMLElement;
    assert.ok(nav(), 'the slot is still published (the header places its readout against it)');
    assert.equal(nav().getAttribute('role'), null, 'with no children it is not a tablist');
    assert.equal(nav().getAttribute('aria-hidden'), 'true', 'and it is hidden from assistive technology');
    assert.equal(host.querySelectorAll('[role="tablist"]').length, 0);
    await act(async () => root.render(page(true))); await settle();
    assert.equal(nav().getAttribute('role'), 'tablist', 'with tabs it is the tablist it always was');
    assert.equal(nav().getAttribute('aria-hidden'), null);
    assert.equal(nav().querySelectorAll('[role="tab"]').length, 2);
  } finally { await act(async () => root.unmount()); host.remove(); }
});

finishEvidenceSuite('v6.8.8.3 Gate B — the quota chip and the header with no tabs (no pixels claimed)');
