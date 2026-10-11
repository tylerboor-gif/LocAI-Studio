import "../support/setup";
import { strict as assert } from "node:assert";
import { provesAsync, proves, finishEvidenceSuite } from "../support/evidence";
import { governorContext } from "../support/governorFixtures";
import { DEFAULT_POLICY, questionsFor, newId } from "../../src/utils/governor/protocol";
import {
  materializeEvidence,
  seedCases,
  whatIfCase,
  telemetryCases,
} from "../../src/utils/governor/evidence";
import {
  loadLab,
  getLabState,
  updateLab,
  saveRun,
  gradeAnswer,
  resetLabProjectionForTests,
} from "../../src/utils/governor/store";
import { previewAudition } from "../../src/utils/governor/audition";
import {
  recordExecution,
  recordOutcome,
  getTelemetrySnapshot,
  eraseRequestClassification,
} from "../../src/utils/telemetry";
import { __forceIdbOpenNullForTests, __resetIdbOpenForTests } from "../../src/utils/idb";
proves(
  {
    claim: 'governor.evidence',
    id: "v680.evidence.asof_and_eligibility",
    evidence: "production-behavior",
    sourceRef: "materializeEvidence → canonical recommendations / retained telemetry",
  },
  () => {
    assert.equal(seedCases().length, 25);
    const at = Date.now() - 10000,
      earlier = recordExecution({
        at: at - 1,
        surface: "hub",
        provider: "openai",
        model: "gpt-6.1-sol",
        usd: 0.02,
        spendClassification: "derived",
        requestSummary: "Locally retained classification",
        taskClass: "coding",
      });
    const later = recordExecution({
      at: at + 100,
      surface: "hub",
      provider: "openai",
      model: "gpt-6.1-sol",
      usd: 1,
      spendClassification: "derived",
    });
    const outcome = recordOutcome({
      at: at + 200,
      executionIds: [earlier.id],
      status: "succeeded",
      firstPass: true,
      verifier: "passed",
      reviewer: "skipped",
      repairRounds: 0,
    });
    const c = {
      ...seedCases()[0],
      source: "telemetry" as const,
      evidenceAsOf: at,
      sourceRefs: [earlier.id],
    };
    const prior = recordExecution({
      at: at - 5000,
      surface: "hub",
      provider: "openai",
      model: "gpt-6.1-sol",
      usd: 0.01,
      spendClassification: "derived",
    });
    const s = materializeEvidence(c, governorContext);
    /* v6.8.1 §3 — the v6.8.0 version of this test asserted that the case's OWN execution
       (its sourceRef) appeared in its evidence: the answer leak. The invariant is the opposite. */
    const agg = s.facts.aggregates!.find((a) => a.model === "gpt-6.1-sol")!;
    assert.equal(s.facts.selfExcluded, 1, "the case's own execution is excluded and counted");
    assert.equal(agg.executions, 1, "only the strictly-earlier, unrelated execution remains");
    assert.equal(agg.lastObservedAt, prior.at);
    assert.equal(agg.outcomes, 0, "the self execution's downstream outcome is excluded too");
    assert.ok(!JSON.stringify(s).includes(later.id), "nothing after the decision time");
    assert.ok(!JSON.stringify(s).includes(outcome.id));
    assert.equal(s.facts.executions, undefined, "no raw telemetry rows in v6.8.1 snapshots");
    assert.equal(s.historical, "approximate");
    assert.ok(s.eligibleModels.length);
    assert.equal(
      materializeEvidence(c, {
        ...governorContext,
        catalogs: {
          openai: [...governorContext.catalogs.openai, ...governorContext.catalogs.openai],
        },
      }).eligibleModels.length,
      s.eligibleModels.length,
    );
    assert.equal(
      materializeEvidence(c, {
        ...governorContext,
        modelPreferences: { "openai::gpt-6.1-sol": { disabled: true } },
      }).eligibleModels.length,
      0,
    );
    const denied = materializeEvidence(c, {
      ...governorContext,
      policy: { ...DEFAULT_POLICY, blockedProviders: ["openai"] },
    });
    assert.equal(denied.eligibleModels.length, 0);
    assert.equal(denied.eligibleDestinations.length, 0);
    const unknown = materializeEvidence(c, {
      ...governorContext,
      catalogs: { openai: [{ id: "invented-model" }] },
    });
    assert.equal(unknown.eligibleModels.length, 0);
    const local = materializeEvidence(
      { ...c, scenario: "local-only" },
      {
        ...governorContext,
        localWorkers: [
          {
            id: "ollama::verified",
            model: "verified",
            provider: "ollama",
            label: "Installed local model",
            location: "local",
            rates: [0, 0],
            readinessAsOf: Date.now(),
            capabilities: { text: true, workspaceWrite: "unsupported", hostedExecution: false },
            reasons: ["Owner inspected existing local status"],
          },
        ],
      },
    );
    assert.ok(local.eligibleModels.length);
    assert.equal(
      materializeEvidence(c, {
        ...governorContext,
        policy: { ...DEFAULT_POLICY, localOnly: true },
        localWorkers: [
          {
            ...local.eligibleModels[0],
            capabilities: { ...local.eligibleModels[0].capabilities!, text: "unknown" },
          },
        ],
      }).eligibleModels.length,
      0,
    );
    assert.ok(local.eligibleModels.every((m) => m.location === "local"));
    assert.equal(
      questionsFor(local).questions.find((q) => q.id === "local_sufficient")!.kind,
      "boolean",
    );
    assert.equal(
      materializeEvidence({ ...c, requiresWrite: true, scenario: "local-only" }, governorContext)
        .eligibleModels.length,
      0,
    );
    const clone = whatIfCase(c, "remove-model");
    assert.equal(clone.source, "what-if");
    assert.equal(clone.parentId, c.id);
    assert.notEqual(clone.id, c.id);
    assert.equal(c.scenario, undefined);
    assert.ok(telemetryCases().some((c) => c.sourceRefs.includes(earlier.id)));
  },
);
await provesAsync(
  {
    claim: 'governor.persistence',
    id: "v680.lab.immutable_reload_and_grades",
    evidence: "production-behavior",
    sourceRef: "Lab store strict IDB / previewAudition / gradeAnswer",
  },
  async () => {
    await loadLab();
    const run = previewAudition([seedCases()[0]], governorContext);
    run.results[0].answers = [
      { questionId: "route", kind: "categorical", value: "interact", confidence: 0.8 },
    ];
    run.results[0].status = "completed";
    run.status = "completed";
    await saveRun(run);
    await assert.rejects(saveRun(run, true), /already been dispatched/);
    await gradeAnswer({
      runId: run.id,
      snapshotId: run.results[0].snapshot.id,
      questionId: "route",
      grade: "Wrong",
      preferred: "projects",
      note: "Owner rationale stays local",
      at: Date.now(),
    });
    await updateLab((s) => {
      s.preferences.policy.blockedProviders = ["openai"];
    });
    resetLabProjectionForTests();
    await loadLab();
    const restored = getLabState().runs.find((r) => r.id === run.id)!;
    assert.deepEqual(restored, run);
    assert.equal(
      getLabState().evaluations.find((e) => e.runId === run.id)!.note,
      "Owner rationale stays local",
    );
    assert.ok(restored.results[0].snapshot.eligibleModels.length);
    assert.ok(!JSON.stringify(restored).includes("Owner rationale"));
    await assert.rejects(saveRun({ ...run, id: run.id }), /immutable/);
    await assert.rejects(
      gradeAnswer({
        runId: run.id,
        snapshotId: "not-a-snapshot",
        questionId: "route",
        grade: "Good",
        note: "",
        at: Date.now(),
      }),
    );
    await updateLab((s) => {
      s.preferences.policy = { ...DEFAULT_POLICY };
    });
  },
);
await provesAsync(
  {
    claim: 'governor.persistence',
    id: "v680.lab.strict_storage_and_erasure",
    evidence: "production-behavior",
    sourceRef: "strict IDB store and telemetry classification erasure",
  },
  async () => {
    const before = getLabState();
    __forceIdbOpenNullForTests();
    try {
      // openDb strict retries real IndexedDB; simulate a genuinely unavailable store.
      const previous = globalThis.indexedDB;
      Object.defineProperty(globalThis, "indexedDB", { configurable: true, value: undefined });
      __forceIdbOpenNullForTests();
      try {
        await assert.rejects(
          updateLab((s) => {
            s.cases.push({ ...seedCases()[0], id: newId("must-not-save") });
          }),
        );
        assert.equal(getLabState(), before);
      } finally {
        Object.defineProperty(globalThis, "indexedDB", { configurable: true, value: previous });
        __resetIdbOpenForTests();
      }
    } finally {
      __resetIdbOpenForTests();
    }
    const e = recordExecution({
      surface: "hub",
      provider: "openai",
      model: "gpt-6.1-sol",
      usd: 0.02,
      spendClassification: "derived",
      requestSummary: "Sensitive short summary",
      jobTypeLabel: "Coding",
    });
    await new Promise((r) => setTimeout(r, 20));
    await eraseRequestClassification();
    const erased = getTelemetrySnapshot().executions.find((x) => x.id === e.id)!;
    assert.equal(erased.requestSummary, undefined);
    assert.equal(erased.jobTypeLabel, undefined);
    assert.equal(erased.usd, 0.02);
  },
);
finishEvidenceSuite("v6.8.0 governor evidence / immutable local records");
