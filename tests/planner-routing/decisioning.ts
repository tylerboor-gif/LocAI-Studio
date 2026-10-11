// v6.6.6.4 Gate M — decisioning on existing telemetry, leaderboard evidence,
// and published-price provenance. $0 — no provider, no network.
import '../support/fixtures';
import { strict as assert } from 'node:assert';
import { recordExecution, recordOutcome, aggregateLessons, observedTaskClasses } from '../../src/utils/telemetry';
import { recommendModels, selectRecommendation, leaderboardRows, sortLeaderboard } from '../../src/utils/recommendations';
import { PRICE_SOURCES, freshnessOf, publishedTextPrices, sortPriceRows, recordPriceVerification, effectiveSource } from '../../src/utils/pricingProvenance';
import { proves, finishEvidenceSuite } from '../support/evidence';
import { PRICE_CHANGES, rateAsOf } from '../../src/data/priceChangeLog';
import { priceFor } from '../../src/utils/pricing';

const connections = ['openai', 'kimi', 'zai', 'anthropic', 'xai'].map(id => ({ id, credentialPresent: true, configComplete: true, configValues: {} })) as never;
/** Record `n` tasks for a model in a task class, `ok` of which succeeded first-pass and verified. */
function tasks(provider: string, model: string, taskClass: string, n: number, ok: number, extra: { calls?: number; usd?: number; repair?: number } = {}) {
  for (let i = 0; i < n; i++) {
    const e = recordExecution({ surface: 'hub', provider, model, usd: extra.usd ?? 0.01, spendClassification: 'settled', taskClass, jobId: `job-${taskClass}` } as never);
    recordOutcome({ executionIds: [e.id], status: i < ok ? 'succeeded' : 'failed', firstPass: i < ok, verifier: i < ok ? 'passed' : 'failed', repairRounds: extra.repair ?? 0, taskClass, jobId: `job-${taskClass}` } as never);
  }
  for (let i = 0; i < (extra.calls ?? 0); i++) recordExecution({ surface: 'hub', provider, model, usd: 0.001, spendClassification: 'settled', taskClass, jobId: 'traffic' } as never);
}
tasks('kimi', 'kimi-k3', 'tablature', 20, 17);             // proven, 85%
tasks('xai', 'grok-4.6', 'tablature', 2, 2);               // 2 lucky tasks
tasks('openai', 'gpt-audio-1.5', 'tablature', 20, 20);      // perfect evidence, but cannot write files
tasks('zai', 'glm-5.3', 'website', 0, 0, { calls: 500 });   // traffic only
tasks('anthropic', 'claude-sonnet-5', 'website', 12, 11);   // strong on OTHER work

proves({ claim: 'decisioning.evidence_weighted', id: 'v6664.m.scoped_aggregation', evidence: 'production-behavior', sourceRef: 'src/utils/telemetry.ts aggregateLessons({ taskClass })' }, () => {
  const tab = aggregateLessons('model', { taskClass: 'tablature' });
  assert.ok(tab.some(a => a.key === 'kimi::kimi-k3') && !tab.some(a => a.key === 'anthropic::claude-sonnet-5'), 'scope isolates task classes');
  assert.equal(tab.find(a => a.key === 'kimi::kimi-k3')!.tasks, 20);
  assert.ok(observedTaskClasses().includes('tablature') && observedTaskClasses().includes('website'));
});

proves({ claim: 'decisioning.evidence_weighted', id: 'v6664.m.leaderboard_discipline', evidence: 'production-behavior', sourceRef: 'src/utils/recommendations.ts leaderboardRows + sortLeaderboard' }, () => {
  const rows = sortLeaderboard(leaderboardRows(aggregateLessons('model', { taskClass: 'tablature' })), 'evidence');
  const kimi = rows.find(r => r.model === 'kimi-k3')!, grok = rows.find(r => r.model === 'grok-4.6')!;
  assert.equal(grok.completionRate, 1, 'Grok\'s raw rate is 100%…');
  assert.equal(grok.strength, 'provisional');
  assert.ok(kimi.evidenceScore! > grok.evidenceScore!, '…but 2 lucky tasks do not outrank 20 proven ones');
  assert.match(grok.explanation, /Promising, not proven/);
  assert.equal(kimi.strength, 'settled');
  assert.ok(Math.abs(kimi.evidenceScore! - kimi.performance! * kimi.confidence) < 0.001, 'the composite is inspectable: performance × confidence');
  const traffic = sortLeaderboard(leaderboardRows(aggregateLessons('model', { taskClass: 'website' })), 'evidence');
  const glm = traffic.find(r => r.model === 'glm-5.3')!;
  assert.equal(glm.evidenceScore, null, '500 calls, 0 tasks: calls are traffic, not quality');
  assert.equal(traffic[traffic.length - 1].model, 'glm-5.3', 'a model with no measurement sorts last, never as zero');
});

proves({ claim: 'decisioning.capability_hard_gate', id: 'v6664.m.hard_gate', evidence: 'production-behavior', sourceRef: 'src/utils/recommendations.ts recommendModels ← hubModelContract' }, () => {
  const catalogs = { openai: [{ id: 'gpt-audio-1.5' }], kimi: [{ id: 'kimi-k3' }], zai: [{ id: 'glm-5.3' }] } as never;
  const ranked = recommendModels(catalogs, connections, { taskClass: 'tablature', requires: { workspaceWrite: true } }, {}, aggregateLessons('model'), aggregateLessons('model', { taskClass: 'tablature' }));
  const audio = ranked.find(r => r.model === 'gpt-audio-1.5')!;
  assert.equal(audio.eligible, false, 'perfect evidence cannot buy back eligibility');
  assert.match(audio.exclusion!, /workspace writing is not supported/);
  assert.match(ranked.find(r => r.model === 'glm-5.3')!.exclusion!, /workspace writing is not verified/, 'Unknown is not eligible for a hard requirement');
  assert.equal(ranked[0].model, 'kimi-k3');
  // recommendationId + override evidence preserved.
  const sel = selectRecommendation(ranked, ranked.find(r => r.model === 'kimi-k3')!.id);
  assert.equal(sel.userOverrode, false); assert.ok(sel.recommendationId);
});

proves({ claim: 'decisioning.evidence_weighted', id: 'v6664.m.task_class_first', evidence: 'production-behavior', sourceRef: 'src/utils/recommendations.ts scoped evidence' }, () => {
  const catalogs = { anthropic: [{ id: 'claude-sonnet-5' }] } as never;
  const forWebsite = recommendModels(catalogs, connections, { taskClass: 'website' }, {}, aggregateLessons('model'), aggregateLessons('model', { taskClass: 'website' }))[0];
  const forTab = recommendModels(catalogs, connections, { taskClass: 'tablature' }, {}, aggregateLessons('model'), aggregateLessons('model', { taskClass: 'tablature' }))[0];
  assert.ok(forWebsite.reasons.some(r => /Evidence is from website work/.test(r)));
  assert.ok(forTab.reasons.some(r => /No tablature evidence yet — using evidence from other work at half weight/.test(r)));
  assert.ok(forWebsite.score > forTab.score, 'evidence from the same kind of work counts for more');
});

proves({ claim: 'pricing.provenance_freshness', id: 'v6664.m.price_provenance', evidence: 'production-behavior', sourceRef: 'src/utils/pricingProvenance.ts PRICE_SOURCES + freshnessOf + publishedTextPrices' }, () => {
  for (const p of ['gpt', 'anthropic', 'gemini', 'kimi', 'xai', 'deepseek', 'zai', 'alibaba']) {
    const src = PRICE_SOURCES.find(s => s.provider === p && s.unit === 'text-tokens');
    assert.ok(src && /^https:\/\//.test(src.sourceUrl), `${p} has a first-party source`);
  }
  assert.equal(PRICE_SOURCES.find(s => s.provider === 'deepseek')!.asOf, undefined, 'an undated table is not given a date');
  const now = Date.parse('2026-09-22T12:00:00Z');
  assert.equal(freshnessOf('2026-09-08', now).freshness, 'fresh');
  assert.equal(freshnessOf('2026-08-15', now).freshness, 'aging');
  assert.equal(freshnessOf('2026-06-01', now).freshness, 'stale');
  assert.equal(freshnessOf(undefined, now).freshness, 'unverified');
  const rows = publishedTextPrices([{ provider: 'kimi', model: 'kimi-k3' }, { provider: 'gpt', model: 'gpt-5.6-sol' }, { provider: 'gpt', model: 'no-such-model' }, { provider: 'deepseek', model: 'deepseek-flash' }], now);
  const unknown = rows.find(r => r.model === 'no-such-model')!;
  assert.equal(unknown.status, 'unknown'); assert.equal(unknown.inputPerM, undefined, 'Unknown is never $0');
  assert.equal(rows.find(r => r.model === 'deepseek-flash')!.freshness, 'unverified');
  const sorted = sortPriceRows(rows, 'input');
  assert.equal(sorted[sorted.length - 1].model, 'no-such-model', 'unknown sorts last');
  for (let i = 1; i < sorted.length - 1; i++) assert.ok((sorted[i - 1].inputPerM ?? 0) <= (sorted[i].inputPerM ?? 0), 'cheapest → most expensive by the declared basis');
  // Owner re-verification: an audited event that refreshes provenance, never edits a rate.
  const before = rows.find(r => r.model === 'deepseek-flash')!.inputPerM;
  const v = recordPriceVerification('deepseek', 'text-tokens', 'Checked the DeepSeek page — unchanged.', now);
  const eff = effectiveSource(PRICE_SOURCES.find(s => s.provider === 'deepseek')!);
  assert.equal(eff.asOfBasis, 'owner-verified'); assert.equal(eff.asOf, v.date);
  const after = publishedTextPrices([{ provider: 'deepseek', model: 'deepseek-flash' }], now)[0];
  assert.equal(after.freshness, 'fresh'); assert.equal(after.inputPerM, before, 'verification never changes the rate');
});

proves({ claim: 'pricing.provenance_freshness', id: 'v6664.m.change_record', evidence: 'production-behavior', sourceRef: 'src/data/priceChangeLog.ts PRICE_CHANGES + rateAsOf' }, () => {
  const codex = PRICE_CHANGES.filter(c => c.model === 'gpt-5.3-codex');
  assert.deepEqual(codex.map(c => [c.field, c.from, c.to]).sort(), [['cached-input', null, 0.175], ['input', null, 1.75], ['output', null, 14]], 'every field records from → to');
  assert.ok(codex.every(c => c.changedOn === '2026-09-22' && /^https:\/\/developers\.openai\.com/.test(c.source)));
  assert.deepEqual(priceFor('gpt', 'gpt-5.3-codex').rate, [1.75, 14], 'the table now holds the verified rate');
  assert.equal(rateAsOf('gpt', 'gpt-5.3-codex', 'input', 1.75, '2026-09-01'), null, 'history before the correction re-prices at what the table held then (Unknown)');
  assert.equal(rateAsOf('gpt', 'gpt-5.3-codex', 'input', 1.75, '2026-09-23'), 1.75);
});

finishEvidenceSuite('v6.6.6.4 Gate M — decisioning, leaderboard, pricing provenance');
