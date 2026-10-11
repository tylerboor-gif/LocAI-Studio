import "../support/setup";
import { projectEvidenceForCandidate } from "../../src/utils/governor/projection";
import { ollamaTextReadiness } from "../../src/utils/ollama";
import { strict as assert } from "node:assert";
import { provesAsync, proves, finishEvidenceSuite } from "../support/evidence";
import { governorContext, decisionFixture } from "../support/governorFixtures";
import { materializeEvidence, seedCases } from "../../src/utils/governor/evidence";
import { questionsFor, newId, LUNA } from "../../src/utils/governor/protocol";
import {
  decisionsBody,
  parseDecisions,
  decisionsUsage,
  sendLuna,
} from "../../src/utils/governor/luna";
import { getLedger } from "../../src/utils/ledger";
import { getTelemetrySnapshot } from "../../src/utils/telemetry";
import { economicSnapshot } from "../../src/utils/durableBudget";
const snapshot = materializeEvidence(seedCases()[0], governorContext),
  set = questionsFor(snapshot),
  evidence = projectEvidenceForCandidate(snapshot, LUNA, { scope: "standard", includeOutcomes: true, includeCostLatency: true });
assert.ok(
  snapshot.eligibleModels.length,
  "fixture must exercise actual canonical eligible choices",
);
proves(
  {
    claim: 'governor.protocol',
    id: "v680.protocol.wire",
    evidence: "production-behavior",
    sourceRef: "governor/luna decisionsBody / parseDecisions",
  },
  () => {
    const body = decisionsBody(evidence, set);
    assert.equal(body.model, "gpt-6-luna");
    assert.ok(body.questions.every((q) => q.name));
    assert.ok(!("safety_identifier" in body));
    assert.equal(body.questions.filter((q) => q.type === "predicate").length, 2);
    const raw = decisionFixture(set);
    const reordered = { ...raw, answers: [...raw.answers].reverse() };
    const answers = parseDecisions(reordered, set);
    assert.deepEqual(
      answers.map((a) => a.questionId),
      set.questions.map((q) => q.id),
    );
    assert.equal(
      answers.find((a) => a.questionId === "local_sufficient")?.unsupported,
      "No verified eligible local worker",
    );
    const refused = structuredClone(raw);
    refused.answers[0] = { type: "refusal", name: "route" } as never;
    assert.equal(parseDecisions(refused, set)[0].refused, true);
  },
);
proves(
  {
    claim: 'governor.protocol',
    id: "v680.protocol.fail_closed",
    evidence: "production-behavior",
    sourceRef: "governor/luna parseDecisions",
  },
  () => {
    const raw = decisionFixture(set);
    for (const bad of [
      { ...raw, answers: raw.answers.slice(1) },
      { ...raw, answers: [...raw.answers.slice(0, -1), raw.answers[0]] },
      {
        ...raw,
        answers: raw.answers.map((a, i) =>
          i === 0 ? { ...a, choice: "blocked-secret-model" } : a,
        ),
      },
      { ...raw, answers: raw.answers.map((a, i) => (i === 0 ? { ...a, confidence: 1.1 } : a)) },
    ])
      assert.throws(() => parseDecisions(bad, set));
    const score = structuredClone(raw);
    const ordinal = score.answers.find((a) => a.type === "score")!;
    /* v6.8.1 §6.2 — this regression used to ACCEPT 1.25. A level is an integer index. */
    ordinal.score = 1.25;
    assert.throws(() => parseDecisions(score, set), /ineligible/, "fractional ordinal levels are rejected");
    ordinal.score = 1;
    assert.equal(parseDecisions(score, set).find((a) => a.questionId === ordinal.name)!.value, 1);
    ordinal.score = set.questions.find((q) => q.id === ordinal.name && q.kind === "ordinal") ? 99 : 99;
    assert.throws(() => parseDecisions(score, set), "out-of-bounds levels are rejected");
  },
);
proves(
  {
    claim: 'governor.economics',
    id: "v680.usage.native",
    evidence: "production-behavior",
    sourceRef: "governor/luna decisionsUsage → canonicalEndpointRates(decisions)",
  },
  () => {
    /* v6.8.2 Lane E: this assertion previously required the GENERIC Luna rate (frontierUsageCost),
       which encoded the defect. Decisions settles at its own endpoint price (input only). */
    for (const output of [0, 17]) {
      const receipt = decisionsUsage(decisionFixture(set, output));
      assert.equal(receipt.outputTokens, output);
      assert.equal(receipt.usd, ((receipt.inputTokens! - (receipt.cachedInputTokens ?? 0) - (receipt.cacheWriteTokens ?? 0)) * 0.10) / 1e6, 'fresh input × $0.10/MTok; cache read and cache write are not billed on /v1/decisions');
      assert.equal(receipt.reasoningTokens, 3);
      assert.equal(receipt.serviceUnits?.compute_units, 2);
    }
    assert.equal(decisionsUsage({ answers: [] }).usd, undefined);
    // Input-only usage is priceable on /v1/decisions (v6.8.2 Lane E).
    assert.equal(decisionsUsage({ usage: { input_tokens: 100 } }).usd, (100 * 0.10) / 1e6);
    assert.equal(decisionsUsage({ usage: { output_tokens: 5 } }).usd, undefined);
    assert.equal(
      decisionsUsage({ ...decisionFixture(set), service_tier: "undocumented" }).usd,
      undefined,
    );
  },
);
await provesAsync(
  {
    claim: 'governor.economics',
    id: "v680.decisions.production",
    evidence: "production-behavior",
    sourceRef: "sendLuna → inferenceFetch → durableBudget → ledger / telemetry",
  },
  async () => {
    let calls = 0,
      spend = 0;
    const before = getLedger().length,
      beforeExec = getTelemetrySnapshot().executions.length;
    globalThis.fetch = async (input, init) => {
      calls++;
      assert.equal(input, "/openai/v1/decisions");
      assert.equal(new Headers(init!.headers).get("authorization"), "Bearer fixture-only");
      const body = JSON.parse(String(init!.body));
      assert.deepEqual(body, decisionsBody(evidence, set));
      assert.ok(!JSON.stringify(body).includes("fixture-only"));
      return new Response(JSON.stringify(decisionFixture(set)), {
        headers: { "Content-Type": "application/json" },
      });
    };
    const strict = { id: newId("strict"), ceilingUsd: 0.25 };
    const blocked = await sendLuna({
      apiKey: "fixture-only",
      snapshot,
      evidence,
      questions: set,
      runId: newId("run"),
      budget: strict,
    });
    assert.equal(blocked.status, "blocked");
    assert.equal(calls, 0);
    const budget = { id: newId("approved"), ceilingUsd: 0.25, allowUnknownPricing: true };
    const result = await sendLuna({
      apiKey: "fixture-only",
      snapshot,
      evidence,
      questions: set,
      runId: newId("run"),
      budget,
      onSpend: (n) => (spend += n),
    });
    assert.equal(result.status, "completed");
    assert.equal(calls, 1);
    assert.equal(getLedger().length, before + 1);
    assert.equal(getTelemetrySnapshot().executions.length, beforeExec + 1);
    const row = getLedger().at(-1)!;
    assert.equal(row.operation, "governor-audition");
    assert.equal(row.economicRequestId, result.usage.economicRequestId);
    assert.equal(spend, result.usage.usd);
    assert.equal(economicSnapshot(budget).settledKnownUsd, result.usage.usd);
    const execution = getTelemetrySnapshot().executions.at(-1)!;
    assert.equal(execution.routing?.source, "governor-lab");
    assert.equal(execution.requestSummary, undefined);
  },
);
await provesAsync(
  {
    claim: 'governor.economics',
    id: "v680.decisions.unknown_and_failure",
    evidence: "production-behavior",
    sourceRef: "sendLuna transport / missing-usage settlement",
  },
  async () => {
    let count = 0;
    globalThis.fetch = async () => {
      count++;
      return new Response(JSON.stringify({ answers: decisionFixture(set).answers }));
    };
    const budget = { id: newId("unknown"), ceilingUsd: 0.25, allowUnknownPricing: true };
    const result = await sendLuna({
      apiKey: "fixture-only",
      snapshot,
      evidence,
      questions: set,
      runId: newId("run"),
      budget,
    });
    assert.equal(result.status, "completed");
    assert.equal(result.usage.usd, undefined);
    assert.equal(getTelemetrySnapshot().executions.at(-1)!.usd, null);
    assert.equal(economicSnapshot(budget).unresolvedCount, 1);
    globalThis.fetch = async () => {
      count++;
      throw new Error("Socket dropped");
    };
    const fail = await sendLuna({
      apiKey: "fixture-only",
      snapshot,
      evidence,
      questions: set,
      runId: newId("run"),
      budget: { id: newId("drop"), ceilingUsd: 0.25, allowUnknownPricing: true },
    });
    assert.equal(fail.status, "failed");
    assert.ok(fail.executionId);
    assert.equal(getTelemetrySnapshot().executions.at(-1)!.usd, null);
    assert.equal(count, 2);
    globalThis.fetch = async () => {
      throw new Error("Must not dispatch private evidence");
    };
    await assert.rejects(
      sendLuna({
        apiKey: "fixture-only",
        snapshot: { ...snapshot, policy: { ...snapshot.policy, localOnly: true } },
        evidence,
        questions: set,
        runId: newId("run"),
        budget,
      }),
      /Local-only/,
    );
  },
);
await provesAsync(
  {
    claim: 'governor.economics',
    id: "v680.decisions.shared_ceiling",
    evidence: "production-behavior",
    sourceRef: "sendLuna sequential admissions against the same durable audition wallet",
  },
  async () => {
    let calls = 0;
    globalThis.fetch = async () => {
      calls++;
      const raw = decisionFixture(set);
      raw.usage.input_tokens = 500000;
      return new Response(JSON.stringify(raw));
    };
    const budget = { id: newId("over-ceiling"), ceilingUsd: 0.01, allowUnknownPricing: true };
    const first = await sendLuna({
      apiKey: "fixture-only",
      snapshot,
      evidence,
      questions: set,
      runId: newId("run"),
      budget,
    });
    assert.equal(first.status, "completed");
    assert.ok(
      first.usage.usd! > budget.ceilingUsd,
      "provider actuals are never clipped to a forecast ceiling",
    );
    const second = await sendLuna({
      apiKey: "fixture-only",
      snapshot,
      evidence,
      questions: set,
      runId: newId("run"),
      budget,
    });
    assert.equal(second.status, "blocked");
    assert.equal(calls, 1, "over-ceiling actuals prevent subsequent dispatch");
  },
);
await provesAsync(
  {
    claim: 'governor.evidence',
    id: "v680.local.capability_readiness",
    evidence: "production-behavior",
    sourceRef: "ollamaTextReadiness existing local status + show-model metadata",
  },
  async () => {
    const routes: string[] = [];
    globalThis.fetch = async (input, init) => {
      routes.push(String(input));
      const data =
        input === "/launcher/status"
          ? { ollama: true }
          : input === "/ollama/api/version"
            ? { version: "fixture" }
            : input === "/ollama/api/tags"
              ? {
                  models: [
                    { name: "text-worker" },
                    { name: "embedding-only" },
                    { name: "unknown-model" },
                  ],
                }
              : JSON.parse(String(init?.body)).model === "text-worker"
                ? {
                    capabilities: ["completion", "tools"],
                    modelfile: "private unprojected metadata",
                  }
                : JSON.parse(String(init?.body)).model === "embedding-only"
                  ? { capabilities: ["embedding"] }
                  : { other: "unknown" };
      return new Response(JSON.stringify(data));
    };
    const inspected = await ollamaTextReadiness();
    assert.deepEqual(
      inspected.verifiedTextModels.map((m) => m.name),
      ["text-worker"],
    );
    assert.equal(routes.length, 6);
    assert.ok(
      routes.every((r) => !r.includes("start") && !r.includes("/chat") && !r.includes("/generate")),
    );
    assert.ok(!JSON.stringify(inspected).includes("private unprojected metadata"));
  },
);
finishEvidenceSuite("v6.8.0 Governor Decisions protocol / production wire");
