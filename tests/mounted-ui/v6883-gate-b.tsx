// v6.8.8.3 Gate B, the parts no neighbouring test owns: the top-bar chip on TIA's tab says the private cloud's quota in words
// (and follows it), and a header with no local tabs is not a tablist. (Her pages, redirects, Memory and Mini's expand are in
// v6863-test-lab-nav, app-root, tai-memory-panel and tai-companion.) Real components; no provider, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TiaQuotaChip } from '../../src/components/TiaQuotaChip';
import { LocalSurfaceHeader } from '../../src/components/LocalSurfaceHeader';
import { BannerSlot } from '../../src/components/TipsSlot';
import { accountChipWords, accountDetail, invalidatePccAccount, setPccAccountTransportForTests, resetPccAccountForTests, type PccAccount } from '../../src/utils/tai/brains/pccAccount';
import { PROVIDER_GLYPH } from '../../src/providerTints';
import { APPLE_STATE_WORDS } from '../../src/utils/tai/brains/pccQuota';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

globalThis.fetch = (async () => { throw new Error('No launcher in this test: the account is stubbed'); }) as typeof fetch;
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
/* v6.8.8.7 s2 (Gate A3): the chip reads LocAI's account, not Apple's gauge. A made-up account, as the launcher sends it. */
const acct = (pcc: Record<string, unknown> = {}): PccAccount => {
  const route = (r: string, o: Record<string, unknown>) => ({ route: r, used: 0, answered: 0, byKind: { conversation: 0, sleep: 0, checks: 0, overrides: 0, proving: 0 }, refusals: [], limit: { value: r === 'pcc' ? 140 : 50, basis: 'outside-estimate', at: null, from: 0 }, left: 0, limited: null, turnFirst: false, reserve: r === 'pcc' ? 60 : 20, ...o });
  return { at: 0, windowMs: 86_400_000, routes: { pcc: route('pcc', { answered: pcc.used ?? 0, ...pcc }), 'cloud-pro': route('cloud-pro', {}) }, checks: { used: 0, budget: 40, left: 40, sleepUsed: 0, sleepCap: 15, sleepLeft: 15 } } as unknown as PccAccount;
};
const serving = (get: () => PccAccount | null): typeof fetch => (async () => { const a = get(); return a ? new Response(JSON.stringify(a), { status: 200 }) : new Response('{}', { status: 503 }); }) as unknown as typeof fetch;

proves({ claim: undefined as never, id: 'v6883.b.quota_words', evidence: 'production-behavior', sourceRef: 'pccAccount.ts accountChipWords (replaced TiaQuotaChip.tiaQuotaWords, v6.8.8.7 s2)' }, () => {
  assert.equal(accountChipWords(null), 'not known');
  assert.equal(accountChipWords(acct({ used: 62 })), '62 of about 140');
  assert.equal(accountChipWords(acct({ used: 0 })), '0 of about 140');
  assert.equal(accountChipWords(acct({ used: 140, limited: { since: 1, lastAt: 1, until: 2, refusals: 1 } })), 'at its limit');
});

proves({ claim: undefined as never, id: 'v6884.b4.apples_state_has_one_wording_in_the_chip_health_and_the_days_line', evidence: 'production-behavior', sourceRef: 'pccQuota.ts APPLE_STATE_WORDS ← pccAccount.ts accountDetail (the day\'s line, Apple\'s gauge once)' }, () => {
  assert.deepEqual({ ...APPLE_STATE_WORDS }, { plenty: 'plenty left', low: 'running low', spent: 'used up' });
  for (const level of ['plenty', 'low', 'spent'] as const) {
    const words = APPLE_STATE_WORDS[level], day = accountDetail(acct({ used: 1 }), words);
    assert.ok(day.includes(`Apple's gauge for apps, which does not count this route: ${words}`), `the day's line says ${words}: ${day}`);
    for (const old of ['below the limit', 'approaching the limit', 'limit reached']) assert.ok(!day.includes(old) && !accountChipWords(acct()).includes(old), `${old} is gone`);
  }
});

await provesAsync({ claim: undefined as never, id: 'v6883.b.chip_shows_the_private_cloud_state_and_follows_it', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TiaQuotaChip → readPccAccount (stubbed launcher) → invalidatePccAccount' }, async () => {
  resetPccAccountForTests();
  let current: PccAccount | null = acct({ used: 2 });
  setPccAccountTransportForTests(serving(() => current));
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try {
    await act(async () => root.render(<TiaQuotaChip />)); await settle(120);
    const chip = () => host.querySelector('[data-tia-quota-chip]') as HTMLElement;
    assert.ok(chip(), 'the chip is there');
    assert.equal(chip().textContent!, `${PROVIDER_GLYPH.apple} 2 of about 140`, 'Apple\'s mark and what is known (no words "Private cloud:")');
    assert.doesNotMatch(chip().textContent!, /\$|spend|session/i, 'she costs nothing in money: no dollar figure');
    // the cloud refuses for its limit: the chip follows without a reload
    current = acct({ used: 140, limited: { since: Date.now(), lastAt: Date.now(), until: Date.now() + 1_800_000, refusals: 1 } });
    await act(async () => { invalidatePccAccount(); }); await settle(120);
    assert.equal(chip().textContent!, `${PROVIDER_GLYPH.apple} at its limit`);
    assert.equal(chip().getAttribute('data-tia-quota-chip'), 'limited');
    // the launcher does not answer: said, never made up
    current = null;
    await act(async () => { invalidatePccAccount(); }); await settle(120);
    assert.equal(chip().textContent!, `${PROVIDER_GLYPH.apple} not known`);
  } finally { await act(async () => root.unmount()); host.remove(); setPccAccountTransportForTests(null); resetPccAccountForTests(); }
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
