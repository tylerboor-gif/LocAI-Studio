// v6.8.8.7 session 2, Gate A3 mounted: TIA's chip and "Private cloud today" read LocAI's own account of its calls to Apple's
// private cloud (the launcher's /tai/pcc/account), not Apple's gauge. The chip says "62 of about 140" with a title naming the
// 24 hours and that 140 is an outside estimate; at its limit it says so, since when, when it tries again, and who answers
// meanwhile. The day's detail names Apple's gauge once, as what it is, and splits the calls by what they were for.
// Made-up accounts, a stubbed launcher, fixed timestamps, no model, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TiaQuotaChip } from '../../src/components/TiaQuotaChip';
import { PrivateCloudToday } from '../../src/components/PrivateCloudToday';
import { accountChipWords, accountLine, accountDetail, invalidatePccAccount, setMeanwhileWords, setPccAccountTransportForTests, resetPccAccountForTests, type PccAccount } from '../../src/utils/tai/brains/pccAccount';
import { PROVIDER_GLYPH } from '../../src/providerTints';
import { setPccServeTransportForTests } from '../../src/utils/tai/brains/pccServe';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const NOW = new Date(2026, 10, 28, 15, 0).getTime();                       // a fixed made-up clock
const clock = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
globalThis.fetch = (async () => { throw new Error('No launcher in this test: the account is stubbed'); }) as typeof fetch;

const route = (r: string, o: Record<string, unknown>) => ({ route: r, used: 0, answered: 0, refused: 0, notReached: 0, byKind: { conversation: 0, sleep: 0, checks: 0, overrides: 0, proving: 0 }, refusals: [], limit: { value: r === 'pcc' ? 140 : 50, basis: 'outside-estimate', at: null, from: 0 }, left: 0, limited: null, turnFirst: false, reserve: r === 'pcc' ? 77 : 28, ...o });
const acct = (pcc: Record<string, unknown> = {}, pro: Record<string, unknown> = {}): PccAccount => ({ at: NOW, windowMs: 86_400_000, routes: { pcc: route('pcc', pcc), 'cloud-pro': route('cloud-pro', pro) }, checks: { used: 12, budget: 40, left: 28, sleepUsed: 5, sleepCap: 15, sleepLeft: 10 } }) as unknown as PccAccount;
const served = (get: () => PccAccount | null): typeof fetch => (async () => { const a = get(); return a ? new Response(JSON.stringify(a), { status: 200 }) : new Response('{}', { status: 503 }); }) as unknown as typeof fetch;

const mountChip = async () => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(<TiaQuotaChip />)); await settle(120);
  return { chip: () => host.querySelector('[data-tia-quota-chip]') as HTMLElement, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};

await provesAsync({ ...C, id: 'v6887.s2.a3.chip_counted_says_62_of_about_140_and_whose_figure', sourceRef: 'TiaQuotaChip → readPccAccount → accountChipWords, accountLine' }, async () => {
  resetPccAccountForTests(); setPccAccountTransportForTests(served(() => acct({ used: 62, answered: 62, byKind: { conversation: 40, sleep: 10, checks: 12 } })));
  const m = await mountChip();
  try {
    assert.equal(m.chip().textContent!, `${PROVIDER_GLYPH.apple} 62 of about 140`);
    assert.equal(m.chip().getAttribute('data-tia-quota-chip'), 'counted');
    const title = m.chip().getAttribute('title')!;
    assert.match(title, /62 answered in the last 24 hours, of about 140/); assert.match(title, /outside estimate/, 'the figure is said to be an estimate until learned');
    assert.doesNotMatch(title, /at its limit/);
  } finally { await m.unmount(); setPccAccountTransportForTests(null); resetPccAccountForTests(); }
});

await provesAsync({ ...C, id: 'v6887.s2.a3.chip_learned_limit_says_where_it_was_learned', sourceRef: 'pccAccount.ts accountLine (basis learned)' }, async () => {
  resetPccAccountForTests(); setPccAccountTransportForTests(served(() => acct({ used: 30, answered: 30, limit: { value: 90, basis: 'learned', at: NOW - 3_600_000, from: 4 } })));
  const m = await mountChip();
  try {
    assert.equal(m.chip().textContent!, `${PROVIDER_GLYPH.apple} 30 of about 90`);
    const title = m.chip().getAttribute('title')!;
    assert.match(title, /learned on this Mac/); assert.doesNotMatch(title, /outside estimate/);
  } finally { await m.unmount(); setPccAccountTransportForTests(null); resetPccAccountForTests(); }
});

await provesAsync({ ...C, id: 'v6887.s2.a3.chip_limited_says_since_when_until_when_and_who_answers_meanwhile', sourceRef: 'TiaQuotaChip → accountChipWords, accountLine, setMeanwhileWords' }, async () => {
  const since = NOW - 600_000, until = NOW + 1_200_000;
  resetPccAccountForTests(); setMeanwhileWords(() => 'Qwen answers deep questions meanwhile.');
  setPccAccountTransportForTests(served(() => acct({ used: 140, limited: { since, lastAt: since, until, refusals: 1 } })));
  const m = await mountChip();
  try {
    assert.equal(m.chip().textContent!, `${PROVIDER_GLYPH.apple} at its limit`); assert.equal(m.chip().getAttribute('data-tia-quota-chip'), 'limited');
    const title = m.chip().getAttribute('title')!;
    assert.ok(title.includes(`at its limit since ${clock(since)}`), title);
    assert.ok(title.includes(`Trying again about ${clock(until)}`), title);
    assert.ok(title.includes('Qwen answers deep questions meanwhile.'), 'the depth chart says who answers meanwhile');
  } finally { await m.unmount(); setPccAccountTransportForTests(null); resetPccAccountForTests(); }
});

await provesAsync({ ...C, id: 'v6887.s2.a3.chip_unknown_when_the_launcher_does_not_answer_and_follows_a_change', sourceRef: 'TiaQuotaChip → invalidatePccAccount' }, async () => {
  let current: PccAccount | null = null;
  resetPccAccountForTests(); setPccAccountTransportForTests(served(() => current));
  const m = await mountChip();
  try {
    assert.equal(m.chip().textContent!, `${PROVIDER_GLYPH.apple} not known`); assert.equal(m.chip().getAttribute('data-tia-quota-chip'), 'unknown');
    assert.match(m.chip().getAttribute('title')!, /cannot be read right now/);
    current = acct({ used: 7, answered: 7 }); await act(async () => { invalidatePccAccount(); }); await settle(120);
    assert.equal(m.chip().textContent!, `${PROVIDER_GLYPH.apple} 7 of about 140`, 'a change reads again without a reload');
  } finally { await m.unmount(); setPccAccountTransportForTests(null); resetPccAccountForTests(); }
});

proves({ ...C, evidence: 'production-behavior', id: 'v6887.s2.a3.turn_first_says_the_wait_has_passed_and_a_conversation_tries_it_first', sourceRef: 'pccAccount.ts accountLine (turnFirst)' }, () => {
  const line = accountLine(acct({ used: 140, answered: 140, turnFirst: true }), NOW);
  assert.match(line, /refused for its limit and its wait has passed: your next question tries it first/);
  assert.equal(accountChipWords(acct({ used: 140, answered: 140, turnFirst: true })), '140 of about 140', 'past its wait it is no longer "at its limit"');
});

proves({ ...C, evidence: 'production-behavior', id: 'v6887.s2.a3.detail_names_apples_gauge_once_and_splits_the_day', sourceRef: 'pccAccount.ts accountDetail' }, () => {
  const a = acct({ used: 62, answered: 62, byKind: { conversation: 40, checks: 12, sleep: 10, overrides: 0, proving: 0 }, refusals: [{ at: NOW - 7_200_000, stood: 58, purpose: 'turn' }] });
  const withGauge = accountDetail(a, 'running low', NOW);
  const gauge = "Apple's gauge for apps, which does not count this route";
  assert.equal(withGauge.split(gauge).length - 1, 1, 'named exactly once'); assert.ok(withGauge.includes(`${gauge}: running low`));
  assert.match(withGauge, /62 answered: 40 in conversation, 12 in check-ups and probes, 10 while she slept/);
  assert.match(withGauge, /refused for its limit once \(.*after 58\)/, 'the refusal and the count that stood');
  assert.match(withGauge, /Cloud Pro: 0 answered of about 50/); assert.match(withGauge, /28 of 40 left, sleep at most 15; conversation keeps at least 77/);
  assert.ok(!accountDetail(a, null, NOW).includes("Apple's gauge"), 'no gauge given: none is said');
  assert.ok(accountDetail(acct({ limited: { since: NOW, lastAt: NOW, until: NOW + 1, refusals: 1 } }, { limited: { since: NOW, lastAt: NOW, until: NOW + 60_000, refusals: 1 } }), null, NOW).includes('Cloud Pro: at its limit until about'));
});

await provesAsync({ ...C, id: 'v6887.s2.a3.private_cloud_today_mounts_the_detail_and_adds_the_failure_only_when_the_last_call_failed', sourceRef: 'src/components/PrivateCloudToday.tsx ← accountDetail, lastFailureLine' }, async () => {
  const receipt = (ok: boolean) => ({ id: 'r', at: NOW - 1_800_000, model: 'pcc', purpose: 'turn', ok, httpStatus: 200, firstTextMs: null, totalMs: 900, promptChars: 10, outputChars: 0, finishReason: null, toolCalls: 0, error: ok ? null : { code: 'stream-ended-early', body: 'Daily limit reached' } });
  const status = (receipts: unknown[]) => ({ state: 'ready', reason: null, receipts, usage: { today: { calls: 62 }, learned: {}, keptDays: 60, account: acct({ used: 62, answered: 62, byKind: { conversation: 40, checks: 12, sleep: 10, overrides: 0, proving: 0 } }) } });
  let body: unknown = status([receipt(false)]);
  setPccServeTransportForTests((async () => new Response(JSON.stringify(body), { status: 200 })) as unknown as typeof fetch);
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try {
    await act(async () => root.render(<PrivateCloudToday />)); await settle(120);
    const el = () => host.querySelector('[data-private-cloud-today]') as HTMLElement;
    assert.match(el().textContent!, /62 answered: 40 in conversation, 12 in check-ups and probes, 10 while she slept/); assert.equal(el().getAttribute('data-private-cloud-today'), '62');
    assert.match(el().textContent!, /Last call did not answer .*Apple said "Daily limit reached"/, 'the last call failed: Apple\'s words');
    body = status([receipt(true)]);
    await act(async () => root.unmount()); const root2 = createRoot(host);
    await act(async () => root2.render(<PrivateCloudToday />)); await settle(120);
    assert.doesNotMatch(el().textContent!, /Last call/, 'the last call answered: no failure part');
    await act(async () => root2.unmount());
    body = { state: 'ready', receipts: [], usage: null }; const root3 = createRoot(host);
    await act(async () => root3.render(<PrivateCloudToday />)); await settle(120);
    assert.equal(el().getAttribute('data-private-cloud-today'), 'unknown'); assert.match(el().textContent!, /not known/);
    await act(async () => root3.unmount());
  } finally { host.remove(); setPccServeTransportForTests(null); }
});

finishEvidenceSuite('v6.8.8.7 session 2 Gate A3 — the allowance chip and the day\'s detail read LocAI\'s account (no pixels claimed)');
