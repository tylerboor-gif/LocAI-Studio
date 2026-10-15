// v6.8.4.1 R3 — Gemini Live Start/Stop freeze root cause.
//
// Owner recording 2026-10-15: after Start, the whole UI (orb, status strip, rail) froze three times for 1.5–2.0 s while
// CONNECTING, and once for 1.8 s after Stop. Conversation itself was smooth. Cause: every durable-wallet publish anywhere
// in the app (the Live session's own `tai-live:*` wallet included: hydrate, admit, dispatch, settle) re-ran Hub's job
// economics projection over EVERY job, with a linear ledger scan per request. Cost grew with Hub history, which is why
// clean builder environments never reproduced it.
//
// These checks prove the fix: listeners learn which wallets changed, and Hub does no work for wallets it does not own.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { subscribeBudgets, hydrateBudgets, flushBudgetWrites } from '../../src/utils/durableBudget';
import { ensureJobsLoaded, setJobs, getJobs, subscribeJobs, newJob } from '../../src/utils/hub';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
import { economicSnapshot } from '../../src/utils/durableBudget';
import { getRequestTrace } from '../../src/utils/requestTrace';
import { readGeminiLiveProfiles } from '../../src/utils/tai/geminiLiveProfiles';
import { geminiLiveSetup } from '../../src/utils/tai/geminiLiveProtocol';
import { mintGeminiLiveToken, settleGeminiLiveToken } from '../../src/utils/tai/geminiLiveBroker';
import { geminiLiveConsentProblem } from '../../src/utils/tai/geminiLiveConsent';
import type { TaiPaidConsent } from '../../src/utils/tai/sessionController';

await provesAsync({ claim: 'v6841.gemini_start_freeze', id: 'v6841r3.budget_publish_names_changed_wallets', evidence: 'production-behavior', sourceRef: 'durableBudget.transact → publish(changedIds)' }, async () => {
  const seen: string[][] = [];
  const off = subscribeBudgets(ids => { seen.push([...ids]); });
  await hydrateBudgets([{ id: 'tai-live:r3-a', ceilingUsd: 0.25, mode: 'advisory' }]);
  await flushBudgetWrites();
  off();
  assert.deepEqual(seen, [['tai-live:r3-a']], 'a TAI wallet change names only that wallet');
});

await provesAsync({ claim: 'v6841.gemini_start_freeze', id: 'v6841r3.hub_ignores_foreign_wallets', evidence: 'production-behavior', sourceRef: 'hub.ts subscribeBudgets → projectJobEconomics(touched only)' }, async () => {
  await ensureJobsLoaded();
  setJobs(Array.from({ length: 25 }, (_, i) => newJob(`r3 job ${i}`, 'r3-project', 'freeze regression')));
  const before = getJobs();
  let hubEmits = 0;
  const off = subscribeJobs(() => { hubEmits++; });

  // The exact wallet traffic a Gemini Live start and stop produce.
  for (let i = 0; i < 4; i++) await hydrateBudgets([{ id: `tai-live:r3-session-${i}`, ceilingUsd: 0.25, mode: 'advisory' }]);
  await flushBudgetWrites();
  assert.equal(hubEmits, 0, 'Hub must not recompute or re-render for a TAI Live wallet');
  assert.equal(getJobs(), before, 'job array identity is unchanged, so no Hub subscriber re-renders');

  // A change to one Hub job's own wallet still projects, and only that job changes identity.
  const target = before[7];
  await hydrateBudgets([{ id: `hub:${target.id}:job`, ceilingUsd: 5, committedUsd: target.totalUsd }]);
  await flushBudgetWrites();
  off();
  const after = getJobs();
  after.forEach((job, i) => { if (i !== 7) assert.equal(job, before[i], `untouched job ${i} keeps its identity`); });
});

// ── Tier-separated consent: Free is never gated on financial approval; Paid still is. ──
await provesAsync({ claim: 'v6841.gemini_tier_consent', id: 'v6841r3.free_needs_no_spend_authority_paid_does', evidence: 'production-behavior', sourceRef: 'geminiLiveConsentProblem (shared by controller, adapter, minter)' }, async () => {
  const base = { capMs: 120_000, tools: [] as string[], audioEgressConsent: true, profileRevision: 0, voiceId: null, acknowledgedPrivacy: 'terms', pricingAsOf: '2026-10-14' };
  const subject = (tier: 'free' | 'paid') => ({ profileId: tier === 'free' ? 'gemini-live-free' : 'gemini-existing-paid', profileRevision: 0, tier, privacy: 'terms', rateAsOf: '2026-10-14' });
  const free: TaiPaidConsent = { ...base, tier: 'free', profileId: 'gemini-live-free' };
  assert.equal(geminiLiveConsentProblem(free, subject('free'), null), null, 'Free: privacy/egress/duration is the whole approval');
  assert.match(geminiLiveConsentProblem({ ...free, audioEgressConsent: false }, subject('free'), null) ?? '', /egress/, 'Free still requires explicit audio egress');
  const paidNoMoney: TaiPaidConsent = { ...base, tier: 'paid', profileId: 'gemini-existing-paid' };
  assert.match(geminiLiveConsentProblem(paidNoMoney, subject('paid'), null) ?? '', /Advisory/, 'Paid without financial authority is refused');
  assert.match(geminiLiveConsentProblem({ ...paidNoMoney, allowUnknownExposure: true, budgetMode: 'hard', budgetUsd: .25 }, subject('paid'), null) ?? '', /Hard Stop/);
  assert.equal(geminiLiveConsentProblem({ ...paidNoMoney, allowUnknownExposure: true, budgetMode: 'advisory', budgetUsd: .25 }, subject('paid'), null), null);
  assert.match(geminiLiveConsentProblem({ ...free, profileId: 'gemini-existing-paid' }, subject('free'), null) ?? '', /different/, 'a Free approval never authorizes the Paid profile');
});

await provesAsync({ claim: 'v6841.gemini_tier_consent', id: 'v6841r3.free_mint_metered_without_owner_spend_claim', evidence: 'production-behavior', sourceRef: 'mintGeminiLiveToken → inferenceFetch → durable wallet + request trace' }, async () => {
  const free = readGeminiLiveProfiles().find(p => p.tier === 'free')!;
  let network = 0;
  const oldFetch = globalThis.fetch;
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => { network++; const b = JSON.parse(String(init?.body)); return Response.json({ kind: 'ok', profileId: free.id, tier: 'free', value: 'short-ephemeral', expiresAt: Date.now() + 200000, newSessionExpiresAt: Date.now() + 60000, setup: geminiLiveSetup({ behavior: b.behavior }) }); }) as typeof fetch;
  try {
    const sessionId = 'r3-free-' + crypto.randomUUID();
    const ctx: any = { sessionId, signal: new AbortController().signal, voiceId: null, sink: { emit() {} }, consent: { profileId: free.id, tier: 'free', audioEgressConsent: true, capMs: 60000, tools: [] } };
    const token = await mintGeminiLiveToken(free, 'free-fixture-key', ctx, '');
    assert.equal(network, 1, 'Free mints with no budget/Advisory fields in the approval');
    await settleGeminiLiveToken(token, free, 1, false); await flushBudgetWrites();
    const snap = economicSnapshot({ id: `tai-live:${sessionId}`, ceilingUsd: 0, mode: 'advisory' });
    assert.equal(snap.requests.length, 1, 'still metered: one durable request');
    assert.equal(snap.requests[0].confidence, 'unknown', 'never recorded as a settled free invoice');
    const trace = getRequestTrace().find(t => t.actionId === sessionId)!;
    assert.match(trace.note ?? '', /Free-tier metering record/);
    assert.doesNotMatch(trace.note ?? '', /Owner approved Unknown spend/, 'the owner was not asked to approve spend, so the trace must not say so');
  } finally { globalThis.fetch = oldFetch; }
});

finishEvidenceSuite('v6.8.4.1 R3 Gemini Live start/stop freeze');
