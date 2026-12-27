// v6.8.2.2 Lane D — PERMANENT production-path regression for owner Roundtable Session 3 (2026-10-09, c3-final).
// Mounted RoundtableWorkspace → production makeRunRoundtableSpeaker → shared inferenceBroker + durable ledger → native
// provider wires (Kimi Chat Completions + standalone Search Basic, Z.ai, Anthropic, DeepSeek, Qwen, xAI, OpenAI, Gemini).
// Only the network edge is replaced. $0 — no provider, no network.
//
// Deliberately imports NOTHING introduced by v6.8.2.2 from src/, so the identical file runs against unmodified c3
// (detached worktree) and must FAIL there: docs/qualification/v6.8.2.2/regression-c3.log vs regression-final.log.
// Posture is set through the persisted project config only (c3 ignores the field and runs its hard veto).
//
// Evidence boundary (owner-recovered Session 3 evidence): Kimi's OWN seat receipt reconciled as "derived" and its
// requests settle complete in this replay — they are exonerated. The request that held the LIVE ledger block was never
// identified (screenshots carry no per-request rows). These cases therefore prove the BUG CLASS — any single unbounded
// record, and any UI-side dollar counter, can no longer stop unrelated seats — not the identity of the live request.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { replaySession3, SEATS, evidenceTable } from '../support/session3Replay';
import { provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

let traceIndex=0;
function capture(r:any){if(process.env.LOCAI_REPLAY_EVIDENCE==='1'){const dir='docs/qualification/v6.8.2.2/traces';mkdirSync(dir,{recursive:true});writeFileSync(`${dir}/case-${++traceIndex}.json`,JSON.stringify({summary:r.turn.map((m:any)=>({speaker:m.speaker,status:m.participation?.status,reason:m.participation?.reason,substantive:m.participation?.status==='completed'&&m.content.length>20})),table:evidenceTable(r),spendLine:r.spendLine,notice:r.spendNotice,stop:r.errorBanner},null,2));}}
const status = (r: { turn: any[] }) => Object.fromEntries(r.turn.filter((m: any) => m.participation).map((m: any) => [m.speaker, m.participation.status]));
const reasonOf = (r: { turn: any[] }, s: string) => String(r.turn.find((m: any) => m.speaker === s)?.participation?.reason ?? '');
const sentTo = (r: { calls: Array<{ url: string }> }, re: RegExp) => r.calls.filter(c => re.test(c.url)).length;
const WIRE: Record<string, RegExp> = { zai: /\/zai\//, deepseek: /\/deepseek\//, alibaba: /\/alibaba-api\//, xai: /^\/v1\//, gemini: /\/gemini\//, kimi: /\/kimi\/v1\/chat/, anthropic: /\/anthropic\//, gpt: /\/openai\// };
const CLONED = /earlier unreported billing on this budget is unbounded/;
const advisory = (targetUsd: number) => ({ spendCeiling: targetUsd, spendPosture: { schema: 1, mode: 'advisory', targetUsd, origin: 'user-selection', confirmedAt: 1 } });
const hard = (targetUsd: number) => ({ spendCeiling: targetUsd, spendPosture: { schema: 1, mode: 'hard', targetUsd, origin: 'user-selection', confirmedAt: 1 } });
const UNVERIFIED = ['zai', 'alibaba', 'xai'];

/* ── 0. The former UI-side dollar stop cannot exist in source (structural half of the "cannot recreate" proof). ── */
provesStatic({ claim: ['v6822.roundtable.one_budget_control', 'v6822.roundtable.no_error_spam'], id: 'v6822.rt.no_spentThisRun_gate', sourceRef: 'src/utils/roundtableRunner.ts runRoundtableDebate; src/components/RoundtableWorkspace.tsx runDebate' }, () => {
  const src = (readFileSync('src/utils/roundtableRunner.ts', 'utf8') + readFileSync('src/components/RoundtableWorkspace.tsx', 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(src, /spentThisRun/, 'no executable reference to the former continuation dollar counter');
  assert.doesNotMatch(src, /cfg\.spendCeiling\s*[-<>]=?/, 'no comparison of a UI dollar total against the ceiling');
  assert.match(src, /refusalScopeOf\(e\)/, 'seat failures branch on the broker refusal scope, not message text');
});

/* ── 1. Advisory, owner's Session 3 sequence, target deliberately crossed by Kimi (Smoke B shape). ── */
await provesAsync({ claim: ['v6822.spend.posture_explicit', 'v6822.roundtable.independent_seats', 'v6822.roundtable.real_continuations', 'v6822.spend.accounting_always_on', 'v6822.kimi.tool_receipt_parity'], id: 'v6822.rt.advisory_session3_target_crossed', evidence: ['production-mount', 'production-callsite', 'wire-request', 'production-behavior'], sourceRef: 'RoundtableWorkspace(advisory $0.01) → broker metering → Kimi K3 + Search Basic → seven later seats' }, async () => {
  const r = await replaySession3({ shape: 'documented-both', hops: 'sequential', spend: advisory(0.01) });
  capture(r); const st = status(r);
  for (const s of SEATS) assert.equal(st[s], 'completed', `${s} completed under Advisory after the target was crossed (${reasonOf(r, s)})`);
  assert.equal(sentTo(r, /\/kimi\/v1\/tools\/search$/), 1, 'exactly one real Search Basic invocation');
  assert.match(r.spendNotice, /passed your \$0\.01 target/, 'one loud, nonblocking Advisory notice');
  assert.equal(r.spendNotice.split(' | ').length, 1, 'the notice is not repeated per seat');
  assert.doesNotMatch(JSON.stringify(r.turn) + r.errorBanner, CLONED);
  const kimiReqs = r.requests.filter((q: any) => q.provider === 'kimi');
  assert.ok(kimiReqs.length >= 3 && kimiReqs.every((q: any) => q.state === 'settled'), 'every Kimi request (inference hops + Search Basic) settled on the ledger — metering on in Advisory');
  const kimi = r.turn.find((m: any) => m.speaker === 'kimi');
  assert.equal(kimi.receipt?.billing?.reconciliationStatus, 'derived', "Kimi's seat receipt reconciles as derived (the live screenshot's status)");
  assert.ok((kimi.receipt?.billing?.toolUsd ?? 0) >= 0.002 - 1e-9, 'Search Basic fee is a separate tool line');
  assert.ok((kimi.workLog ?? []).some((e: any) => e.tool === 'web_search' && e.evidenceId), 'Search Basic is a chronological row in the seat activity, linked to its evidence');
});

/* ── 2. Advisory: the first seat leaves a genuinely UNBOUNDED unreported charge (the cascade trigger on c3). ── */
await provesAsync({ claim: ['v6822.roundtable.independent_seats', 'v6822.spend.accounting_always_on', 'v6822.roundtable.global_total'], id: 'v6822.rt.advisory_unbounded_first_no_cascade', evidence: ['production-mount', 'production-callsite', 'wire-request', 'production-behavior'], sourceRef: 'GLM (unverified cap, no usage frame) first → broker unknown exposure → later seats' }, async () => {
  const r = await replaySession3({ shape: 'documented-both', hops: 'sequential', glmNoUsage: true, order: ['zai', ...SEATS.filter(s => s !== 'zai')], spend: advisory(1) });
  capture(r); const st = status(r);
  for (const s of SEATS) assert.equal(st[s], 'completed', `${s} completed despite an earlier unbounded charge (${reasonOf(r, s)})`);
  const unknown = r.requests.filter((q: any) => q.exposure && q.exposure.amountUsd == null);
  assert.equal(unknown.length, 1, 'the unbounded charge stays on the ledger — never folded into $0');
  assert.equal(unknown[0].provider, 'zai');
  assert.match(r.spendLine, /Unresolved: \d+ requests? \(1 unbounded\)/, `and stays visible in the spend line: ${r.spendLine}`);
  assert.doesNotMatch(JSON.stringify(r.turn) + r.errorBanner, CLONED);
});

/* ── 3. Owner-selected Hard Stop, Session 3 order: inadmissible requests refused ALONE, before sending. ── */
await provesAsync({ claim: ['v6822.spend.hard_admission_truth', 'v6822.spend.bounded_uncertainty', 'v6822.roundtable.independent_seats', 'v6822.roundtable.no_error_spam'], id: 'v6822.rt.hard_session3_per_request', evidence: ['production-mount', 'production-callsite', 'wire-request', 'production-behavior'], sourceRef: 'RoundtableWorkspace(hard $1) → broker strictBoundUnproven → per-request refusal' }, async () => {
  const r = await replaySession3({ shape: 'documented-both', hops: 'sequential', glmNoUsage: true, spend: hard(1) });
  capture(r); const st = status(r);
  for (const s of ['kimi', 'anthropic', 'gpt', 'deepseek', 'gemini']) assert.equal(st[s], 'completed', `${s} (documented cap) completed under Hard Stop (${reasonOf(r, s)})`);
  for (const s of UNVERIFIED) {
    assert.equal(st[s], 'skipped', `${s}: unproven maximum → refused`);
    assert.match(reasonOf(r, s), /does not document a finite maximum/, `${s}: request-scoped reason`);
    assert.equal(sentTo(r, WIRE[s]), 0, `${s}: proof no request was sent`);
  }
  assert.equal(r.requests.filter((q: any) => q.exposure && q.exposure.amountUsd == null).length, 0, 'no unbounded record can arise under Hard Stop');
  assert.doesNotMatch(JSON.stringify(r.turn) + r.errorBanner, CLONED);
  assert.doesNotMatch(r.errorBanner, /strict operation stopped/, 'per-request refusals never become an operation stop');
});

/* ── 4. The exact c3 failure configuration: saved table WITHOUT a posture (legacy-hard), first seat unbounded. ── */
await provesAsync({ claim: ['v6822.spend.posture_explicit', 'v6822.roundtable.independent_seats', 'v6822.spend.scope_isolation'], id: 'v6822.rt.legacy_hard_no_cascade', evidence: ['production-mount', 'production-callsite', 'wire-request', 'production-behavior'], sourceRef: 'pre-6.8.2.2 saved table (spendCeiling only) → legacy-hard posture' }, async () => {
  const r = await replaySession3({ shape: 'documented-both', hops: 'sequential', glmNoUsage: true, order: ['zai', ...SEATS.filter(s => s !== 'zai')], spend: { spendCeiling: 1 } });
  capture(r); const st = status(r);
  for (const s of ['kimi', 'anthropic', 'gpt', 'deepseek', 'gemini']) assert.equal(st[s], 'completed', `${s} completed (c3: refused by the cloned budget error)`);
  assert.equal(sentTo(r, WIRE.zai), 0, 'legacy-hard keeps hard intent: the unbounded seat is refused before sending');
  assert.ok(r.inherited, 'the inherited Hard Stop is labeled, never silently relaxed');
  assert.doesNotMatch(JSON.stringify(r.turn) + r.errorBanner, CLONED);
});

/* ── 5. Hard: an expensive seat that cannot fit is skipped; the cheaper seat after it still runs. ── */
await provesAsync({ claim: ['v6822.spend.hard_admission_truth', 'v6822.roundtable.independent_seats'], id: 'v6822.rt.hard_expensive_then_cheap', evidence: ['production-mount', 'production-callsite', 'wire-request', 'production-behavior'], sourceRef: 'hard $0.05 · Kimi 8,192-token cap then Claude 256-token cap' }, async () => {
  const r = await replaySession3({ shape: 'documented-both', hops: 'sequential', kimiSearch: false, order: ['kimi', 'anthropic'], spend: { ...hard(0.05), params: { anthropic: { maxTokens: 256, outputOverrideModel: 'claude-sonnet-5-5', thinkingMode: 'off' } } } });
  capture(r); const st = status(r);
  assert.equal(st.kimi, 'skipped', `Kimi's provable maximum exceeds $0.05 (${reasonOf(r, 'kimi')})`);
  assert.match(reasonOf(r, 'kimi'), /exceeds the \$[\d.]+ left of \$0\.05\. Not sent; cheaper seats can still run/);
  assert.equal(sentTo(r, WIRE.kimi), 0);
  assert.equal(st.anthropic, 'completed', `the cheaper seat still runs (${reasonOf(r, 'anthropic')})`);
});

/* ── 6. Hard: the strict target is genuinely exhausted → no new dispatch, ONE summary, accurate unsent count. ── */
/* v6.8.8.13 s2: $0.041, not $0.040. A Roundtable seat's Claude request now carries its cache markers, and the hard bound counts the
   request's bytes, so the same seat's maximum is a hair over $0.040. */
await provesAsync({ claim: ['v6822.spend.hard_admission_truth', 'v6822.roundtable.no_error_spam', 'v6822.roundtable.global_total'], id: 'v6822.rt.hard_exhausted_single_summary', evidence: ['production-mount', 'production-callsite', 'wire-request', 'production-behavior'], sourceRef: 'hard $0.04 · Claude reports 4,000 output tokens (provider actual beyond estimate) → ledger exhausted' }, async () => {
  const r = await replaySession3({ shape: 'documented-both', hops: 'sequential', kimiSearch: false, claudeOutputTokens: 4000, order: ['anthropic', 'kimi', 'gpt'], spend: { ...hard(0.041), params: { anthropic: { maxTokens: 256, outputOverrideModel: 'claude-sonnet-5-5', thinkingMode: 'off' } } } });
  capture(r); const st = status(r);
  assert.equal(st.anthropic, 'completed');
  assert.equal(st.kimi, 'skipped'); assert.equal(st.gpt, 'skipped');
  assert.equal(sentTo(r, WIRE.kimi) + sentTo(r, WIRE.gpt), 0, 'no new paid dispatch after exhaustion');
  const stops = r.errorBanner.split(' | ').filter(t => /Hard Stop target \$0\.04 reached/.test(t));
  assert.equal(stops.length, 1, `one operation-level explanation (${r.errorBanner})`);
  assert.match(stops[0], /2 seats not sent: Kimi, GPT/);
  for (const s of ['kimi', 'gpt']) assert.doesNotMatch(reasonOf(r, s), /\$\d/, 'unsent seats carry a compact pointer, not a cloned dollar paragraph');
});

finishEvidenceSuite('v6.8.2.2 · Roundtable continuity: Advisory without hidden veto, Hard Stop per request, no spentThisRun/broker cascade · $0');
