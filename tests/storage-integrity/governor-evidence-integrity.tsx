// v6.8.1 Lanes A–F — Governor evidence integrity. Self-exclusion, strict as-of, downstream outcome
// exclusion, bounded aggregates + recorded candidate projection, Capability Lens parity (mounted Lens),
// participant minimums, integer ordinals, seed integrity and the no-production-authority boundary.
// Telemetry is injected explicitly; no provider, no network. $0.
import "../support/setup";
import { strict as assert } from "node:assert";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { act } from "react";
import TestRenderer from "react-test-renderer";
import { proves, provesAsync, finishEvidenceSuite } from "../support/evidence";
import { governorContext, decisionFixture } from "../support/governorFixtures";
import {
  materializeEvidence, seedCases, whatIfCase, rubricAssessment, capabilityQueriesForCase, eligibleDestinationsFor,
  type EvidenceContext,
} from "../../src/utils/governor/evidence";
import { projectEvidenceForCandidate } from "../../src/utils/governor/projection";
import { DEFAULT_POLICY, LUNA, questionsFor, type LabCase, type WorkerChoice } from "../../src/utils/governor/protocol";
import { parseDecisions } from "../../src/utils/governor/luna";
import { queryModelCapabilities } from "../../src/utils/capabilityQuery";
import { CapabilityLens } from "../../src/components/CapabilityLens";
import {previewAudition} from "../../src/utils/governor/audition";
import {loadLab,saveRun,getLabState,linkAuditionOutcomes,gradeCase,updateLab} from "../../src/utils/governor/store";
import {governorFingerprint} from "../../src/utils/governor/protocol";
import {recordLedger} from "../../src/utils/ledger";
import {recordExecution,recordOutcome} from "../../src/utils/telemetry";
import type { ModelExecution, ExecutionOutcome } from "../../src/utils/telemetry";
import type { ProviderConnection } from "../../src/utils/providerConnections";

let paid = 0;
globalThis.fetch = async () => { paid++; throw new Error("no network"); };
const T0 = Date.UTC(2026, 9, 1, 12);
let n = 0;
const ex = (at: number, provider: string, model: string, extra: Partial<ModelExecution> = {}): ModelExecution =>
  ({ id: `ex-${++n}`, at, surface: "hub", provider, model, usd: 0.01, spendClassification: "measured", timing: { wallMs: 1200 }, ...extra }) as ModelExecution;
const out = (at: number, ids: string[], extra: Partial<ExecutionOutcome> = {}): ExecutionOutcome =>
  ({ id: `out-${++n}`, at, executionIds: ids, status: "succeeded", firstPass: true, verifier: "passed", repairRounds: 0, ...extra }) as ExecutionOutcome;
const ctx = (executions: ModelExecution[], outcomes: ExecutionOutcome[] = [], extra: Partial<EvidenceContext> = {}): EvidenceContext =>
  ({ ...governorContext, telemetry: { executions, outcomes }, ...extra }) as EvidenceContext;
const telemetryCase = (source: ModelExecution, overrides: Partial<LabCase> = {}): LabCase => ({
  id: `telemetry-${source.id}`, title: "replay", source: "telemetry", taskType: "coding", summary: "Retained execution metadata.",
  createdAt: source.at, evidenceAsOf: source.at, origin: "hub", sourceRefs: [source.id], ...overrides,
});
const A = "gpt-6.1-sol"; // the model the owner actually used at decision time
const B = "gpt-5.5";
const rich = { ...governorContext, catalogs: { openai: [{ id: A, label: "GPT-6.1 Sol" }, { id: B, label: "GPT-5.5" }] } };

// ── §35.1 — the case's own execution is never evidence ──────────────────────
proves({ claim: ['plan.35.1','v682.governor.v681_integrity_preserved'], id: "v681.gov.self_exclusion", evidence: "production-behavior", sourceRef: "evidence.historicalTelemetry → materializeEvidence → projectEvidenceForCandidate" }, () => {
  const olderB = ex(T0 - 5_000, "openai", B), olderA = ex(T0 - 4_000, "openai", A), olderA2 = ex(T0 - 3_000, "openai", A);
  const source = ex(T0, "openai", A, { usd: 0.42 }); // the replayed decision: owner picked Model A
  const c = telemetryCase(source);
  const s = materializeEvidence(c, ctx([olderB, olderA, olderA2, source], [], { catalogs: rich.catalogs }), T0 + 60_000);
  // The canonical snapshot keeps sourceRefs as LOCAL provenance; the facts and the candidate payload never see the case.
  assert.deepEqual(s.sourceRefs, [source.id], "provenance is retained locally");
  const json = JSON.stringify(s.facts);
  assert.ok(!json.includes(source.id), "the replay's own Model A execution is absent from the evidence facts");
  assert.ok(!json.includes("0.42"), "its cost is absent too");
  assert.equal(s.facts.selfExcluded, 1, "and the exclusion is counted, not silent");
  const a = s.facts.aggregates!.find((x) => x.model === A)!, b = s.facts.aggregates!.find((x) => x.model === B)!;
  assert.equal(a.executions, 2, "strictly-earlier Model A history remains");
  assert.equal(b.executions, 1, "strictly-earlier Model B history remains");
  assert.equal(a.lastObservedAt, olderA2.at);
  const p = projectEvidenceForCandidate(s, LUNA, { scope: "standard", includeOutcomes: true, includeCostLatency: true });
  assert.ok(!JSON.stringify(p.payload).includes(source.id), "and from everything the candidate receives");
  assert.ok(p.manifest.omitted.includes("sourceRefs"));
  assert.ok(p.manifest.redacted.some((r) => /own 1 execution/.test(r)), "the projection manifest records the redaction");
  // A What-if derived from the replay inherits the exclusion (sourceRefs carry the parent's execution).
  const w = whatIfCase(c, "cost-first");
  assert.ok(!JSON.stringify(materializeEvidence(w, ctx([olderA, source]), T0 + 60_000).facts).includes(source.id));
});

// ── §35.2 — strictly before the decision ────────────────────────────────────
proves({ claim: ['plan.35.2','v682.governor.v681_integrity_preserved'], id: "v681.gov.strict_as_of", evidence: "production-behavior", sourceRef: "evidence.historicalTelemetry e.at < evidenceAsOf" }, () => {
  const source = ex(T0, "openai", A);
  const simultaneous = ex(T0, "openai", B); // not the case, but recorded AT the decision instant
  const justBefore = ex(T0 - 1, "openai", B);
  const after = ex(T0 + 1, "openai", B);
  const outcomeAt = out(T0, [justBefore.id]);
  const outcomeBefore = out(T0 - 1, [justBefore.id]);
  const s = materializeEvidence(telemetryCase(source), ctx([source, simultaneous, justBefore, after], [outcomeAt, outcomeBefore], { catalogs: rich.catalogs }), T0 + 60_000);
  const b = s.facts.aggregates!.find((x) => x.model === B)!;
  assert.equal(b.executions, 1, "only the execution strictly before as-of counts (not ≤)");
  assert.equal(b.outcomes, 1, "an outcome recorded at the decision instant did not exist yet");
  assert.equal(s.evidenceAsOf, T0);
  assert.ok(!JSON.stringify(s.facts).includes(after.id) && !JSON.stringify(s.facts).includes(simultaneous.id));
  assert.equal(s.historical, "approximate", "historical capability/readiness reconstruction stays labelled");
});

// ── §35.3 — outcomes that depend on the case are its answer ─────────────────
proves({ claim: ['plan.35.3','v682.governor.v681_integrity_preserved'], id: "v681.gov.downstream_outcomes", evidence: "production-behavior", sourceRef: "evidence.historicalTelemetry outcome provenance filter" }, () => {
  const older = ex(T0 - 10_000, "openai", A), source = ex(T0 - 100, "openai", A);
  const ownCase = telemetryCase(source, { evidenceAsOf: T0 }); // decision recorded slightly after its execution
  const mixed = out(T0 - 50, [older.id, source.id]); // depends on the case
  const completedBySource = out(T0 - 40, [older.id], { completionExecutionIds: [source.id] });
  const clean = out(T0 - 5_000, [older.id]);
  const s = materializeEvidence(ownCase, ctx([older, source], [mixed, completedBySource, clean]), T0 + 1);
  const a = s.facts.aggregates!.find((x) => x.model === A)!;
  assert.equal(a.outcomes, 1, "only the outcome resting solely on strictly-earlier, non-case executions survives");
  for (const o of [mixed, completedBySource]) assert.ok(!JSON.stringify(s).includes(o.id), `${o.id} is downstream of the case`);
});

// ── §35.4 — bounded aggregates, never a telemetry dump ──────────────────────
proves({ claim: ['plan.35.4','v682.governor.v681_integrity_preserved'], id: "v681.gov.aggregate_bounds", evidence: "production-behavior", sourceRef: "evidence.aggregateTelemetry / EvidenceWindow" }, () => {
  const rows: ModelExecution[] = [];
  for (let i = 0; i < 4000; i++) rows.push(ex(T0 - (i + 1) * 60_000, "openai", i % 2 ? A : B, { usd: i % 7 === 0 ? null : 0.002 * (i % 5 + 1) }));
  const ancient = ex(T0 - 200 * 86_400_000, "openai", A);
  const seed = { ...seedCases(T0)[0] };
  const s = materializeEvidence(seed, ctx([...rows, ancient], [], { catalogs: rich.catalogs }), T0);
  for (const a of s.facts.aggregates!) {
    assert.ok(a.executions <= 50, "per-model observations are bounded by the window (50)");
    assert.equal(a.outcomes, 0); assert.equal(a.sampleStrength, "none");
    assert.equal(a.completionRate, null, "no outcomes → no invented completion rate");
    assert.equal(a.verifierAcceptanceRate, null); assert.equal(a.firstPassRate, null); assert.equal(a.repairRate, null);
    assert.ok(a.unresolvedSpendRate! > 0, "unresolved spend frequency is derived from real nulls");
  }
  assert.equal(s.facts.window!.days, 90); assert.equal(s.facts.window!.maxObservationsPerModel, 50);
  assert.ok(!JSON.stringify(s).includes(ancient.id), "outside the window");
  assert.equal(s.facts.executions, undefined, "no raw rows in the canonical snapshot");
  const narrow = materializeEvidence(seed, ctx(rows, [], { catalogs: rich.catalogs, window: { days: 1, maxObservationsPerModel: 5 } }), T0);
  assert.ok(narrow.facts.aggregates!.every((a) => a.executions <= 5));
  // Sample strength thresholds come from real outcome counts.
  const many = Array.from({ length: 25 }, (_, i) => ex(T0 - (i + 1) * 1000, "openai", A));
  const outs = many.map((e, i) => out(e.at + 1, [e.id], { status: i < 20 ? "succeeded" : "failed", verifier: i < 18 ? "passed" : "failed" }));
  const strong = materializeEvidence(seed, ctx(many, outs, { catalogs: rich.catalogs }), T0).facts.aggregates!.find((a) => a.model === A)!;
  assert.equal(strong.sampleStrength, "strong"); assert.equal(strong.outcomes, 25);
  assert.equal(strong.completionRate, 20 / 25); assert.equal(strong.verifierAcceptanceRate, 18 / 25);
});

proves({ claim: ['plan.35.4','v682.governor.v681_integrity_preserved'], id: "v681.gov.projection_manifest", evidence: "production-behavior", sourceRef: "governor/projection.projectEvidenceForCandidate" }, () => {
  const rows: ModelExecution[] = Array.from({ length: 4000 }, (_, i) => ex(T0 - (i + 1) * 60_000, "openai", i % 2 ? A : B));
  const s = materializeEvidence(seedCases(T0)[0], ctx(rows, [], { catalogs: rich.catalogs }), T0);
  const standard = projectEvidenceForCandidate(s, LUNA, { scope: "standard", includeOutcomes: true, includeCostLatency: true });
  const compact = projectEvidenceForCandidate(s, LUNA, { scope: "compact", includeOutcomes: false, includeCostLatency: false });
  assert.ok(standard.chars < 6000, `4,000 telemetry rows project to a bounded payload (${standard.chars} chars)`);
  assert.ok(compact.chars <= standard.chars);
  assert.equal(standard.snapshotId, s.id); assert.equal(standard.candidateId, LUNA.id);
  assert.ok(standard.manifest.omitted.includes("raw telemetry rows"));
  assert.ok(standard.manifest.summarized.includes("telemetry → bounded per-model aggregates"));
  assert.ok(compact.manifest.omitted.includes("outcome rates (owner preference)"));
  assert.ok(compact.manifest.omitted.includes("cost and latency medians (owner preference)"));
  const perModel = (compact.payload.observed as { perModel: Array<Record<string, unknown>> }).perModel;
  assert.ok(perModel.every((m) => !("completionRate" in m) && !("medianKnownUsd" in m)), "omitted fields are really absent");
  assert.deepEqual(projectEvidenceForCandidate(s, LUNA, { scope: "standard", includeOutcomes: true, includeCostLatency: true }), standard, "deterministic");
  assert.ok(!JSON.stringify(standard.payload).includes(s.id), "canonical snapshot id is not part of the candidate payload");
});

// ── §35.5 — the mounted Capability Lens and Governor evidence agree ─────────
const lensConnections = (["openai", "gemini", "anthropic"] as const).map((id) => ({ ...governorContext.connections[0], id, name: id })) as ProviderConnection[];
const lensCatalogs = {
  openai: [{ id: A, label: "GPT-6.1 Sol" }, { id: B, label: "GPT-5.5" }, { id: "gpt-9.9-unprofiled", label: "GPT-9.9 (unprofiled)" }],
  gemini: [{ id: "gemini-3.5-flash", label: "Gemini 3.5 Flash" }, { id: "gemini-9.9-pro-fixture", label: "Gemini 9.9 Pro fixture (unpriced)" }, { id: "gemini-3.1-flash-image", label: "Gemini 3.1 Flash Image" }],
  anthropic: [{ id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5" }],
};
const lensCandidates = Object.entries(lensCatalogs).flatMap(([provider, rows]) => rows.map((r) => ({ provider: provider as "openai", id: r.id, label: r.label })));
await provesAsync({ claim: ['plan.35.5','v682.governor.v681_integrity_preserved'], id: "v681.gov.lens_parity", evidence: ["production-mount", "production-behavior"], sourceRef: "mounted CapabilityLens (Squad → Capabilities) vs materializeEvidence via capabilityQueriesForCase" }, async () => {
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<CapabilityLens candidates={lensCandidates} connections={lensConnections} onClose={() => {}} />); });
  const txt = (node: TestRenderer.ReactTestInstance | string): string => typeof node === "string" ? node : node.children.map(txt).join("");
  const selects = () => r.root.find((nd) => nd.props["aria-label"] === "Capability filters").findAll((nd) => nd.type === "select");
  const lensVerdicts = async (surface: string, modality = "") => {
    await act(async () => selects()[0].props.onChange({ target: { value: surface } }));
    await act(async () => selects()[1].props.onChange({ target: { value: modality } }));
    const nav = r.root.find((nd) => nd.props["aria-label"] === "Capability results");
    return new Map(nav.findAll((nd) => nd.type === "button").map((b) => {
      const label = txt(b.findByType("strong")), cand = lensCandidates.find((c) => c.label === label)!;
      return [`${cand.provider}:${cand.id}`, /Eligible for selected requirements/.test(txt(b))] as const;
    }));
  };
  const governorCheck = async (c: LabCase) => {
    const s = materializeEvidence(c, { catalogs: lensCatalogs, connections: lensConnections, telemetry: { executions: [], outcomes: [] }, policy: { ...DEFAULT_POLICY, allowUnknownPrices: true } } as EvidenceContext, T0);
    const queries = capabilityQueriesForCase(c);
    const lens = new Map<string, boolean>();
    for (const q of queries) for (const [k, v] of await lensVerdicts(q.surface!, q.modality ?? "")) lens.set(k, (lens.get(k) ?? false) || v);
    assert.equal(lens.size, lensCandidates.length, "the Lens rendered every candidate");
    for (const [key, eligible] of lens) {
      const worker = s.eligibleModels.find((w) => w.id === key), excl = s.exclusions.find((e) => e.id === key);
      if (!eligible) {
        assert.ok(!worker, `${key}: the Governor never offers a model the Lens marks ineligible`);
        assert.equal(excl?.stage, "capability", `${key}: excluded at the capability stage`);
      } else if (!worker) {
        assert.ok(excl, `${key}: a Lens-eligible model the Governor does not offer must have a stated exclusion`);
        // Only output-kind/workspace facts the Lens itself displays may narrow it, or policy.
        assert.ok(excl!.stage === "policy" || /^(No image output|No video output|Workspace writes: )/.test(excl!.reason), `${key}: ${excl!.reason}`);
      }
    }
    // Relevant capability facts are the Lens's own row facts.
    for (const w of s.eligibleModels.filter((w) => w.location === "cloud")) {
      const row = queryModelCapabilities(queries[queries.length - 1], { candidates: lensCandidates, connections: lensConnections }).find((x) => `${x.provider}:${x.id}` === w.id);
      if (row) assert.equal(w.capabilities!.workspaceWrite, row.adapter.workspaceWrite.value, `${w.id}: workspace-write fact matches the Lens`);
    }
    return s;
  };
  const text = await governorCheck(seedCases(T0)[0]);
  assert.ok(text.eligibleModels.length >= 3, "several text models are eligible in this fixture");
  assert.ok(text.exclusions.some((e) => e.id === "openai:gpt-9.9-unprofiled" && e.stage === "capability"));
  await governorCheck(seedCases(T0)[4]); // workspace-write artifact → Hub surface
  await governorCheck(seedCases(T0)[6]); // image edit → Generate surface, image input
  // Policy never changes the capability verdict; it only adds a policy-stage exclusion.
  const blocked = materializeEvidence(seedCases(T0)[0], { catalogs: lensCatalogs, connections: lensConnections, telemetry: { executions: [], outcomes: [] }, policy: { ...DEFAULT_POLICY, blockedProviders: ["gemini"] } } as EvidenceContext, T0);
  assert.ok(blocked.exclusions.filter((e) => e.id.startsWith("gemini:") && e.stage === "policy").every((e) => /blocked/.test(e.reason)));
  // Execution parity: the Lens UI only toggles Node; the case requirement (Python, codeInterpreter) uses the same function.
  const execCase = seedCases(T0)[13];
  const execRows = queryModelCapabilities(capabilityQueriesForCase(execCase)[0], { candidates: lensCandidates, connections: lensConnections });
  const execSnap = materializeEvidence(execCase, { catalogs: lensCatalogs, connections: lensConnections, telemetry: { executions: [], outcomes: [] }, policy: { ...DEFAULT_POLICY, allowUnknownPrices: true } } as EvidenceContext, T0);
  for (const row of execRows.filter((x) => !x.eligible)) assert.ok(!execSnap.eligibleModels.some((w) => w.id === `${row.provider}:${row.id}`));
  await act(async () => r.unmount());
});

// ── §35.6 — the Roundtable needs two independent participants ────────────
proves({ claim: ['plan.35.6','v682.governor.v681_integrity_preserved'], id: "v681.gov.min_participants", evidence: "production-behavior", sourceRef: "evidence.eligibleDestinationsFor + materializeEvidence" }, () => {
  const text = seedCases(T0)[0];
  const w = (id: string, location: "cloud" | "local" = "cloud", surfaces = ["interact", "hub"]): WorkerChoice => ({ id, provider: id.split(":")[0], model: id.split(":")[1], label: id, location, rates: [1, 2], surfaces: surfaces as never, reasons: [] });
  assert.deepEqual(eligibleDestinationsFor(text, [w("openai:a")]), ["interact", "projects", "hub"], "one model: no Roundtable");
  assert.deepEqual(eligibleDestinationsFor(text, [w("openai:a"), w("openai:a")]), ["interact", "projects", "hub"], "the same model twice is not two participants");
  assert.deepEqual(eligibleDestinationsFor(text, [w("openai:a"), w("gemini:b")]), ["interact", "projects", "roundtable", "hub"]);
  assert.deepEqual(eligibleDestinationsFor(text, [w("openai:a"), w("local:l", "local", ["hub"])]), ["interact", "projects", "hub"], "a local Hub-only worker is not a conversational participant");
  // End-to-end: v6.8.0 offered a multi-model destination with a single eligible model.
  const one = materializeEvidence(text, ctx([]), T0);
  assert.equal(one.eligibleModels.filter((m) => m.location === "cloud").length, 1);
  assert.ok(!one.eligibleDestinations.includes("roundtable"));
  const two = materializeEvidence(text, ctx([], [], { catalogs: rich.catalogs }), T0);
  assert.ok(two.eligibleDestinations.includes("roundtable") && !(two.eligibleDestinations as string[]).includes("compare"), "the retired space is never offered");
  assert.ok(!questionsFor(one).questions.some((q) => q.kind === "categorical" && q.id === "route" && q.choices.includes("roundtable")), "the route question cannot offer it either");
  for (const s of seedCases(T0)) for (const route of [...(s.rubric?.acceptableRoutes ?? []), ...(s.rubric?.unacceptableRoutes ?? [])]) assert.notEqual(String(route), "compare", `${s.title}: no seed rubric names the retired space`);
});

// ── §35.7 — ordinal answers are integer levels ──────────────────────────────
proves({ claim: ['plan.35.7','v682.governor.v681_integrity_preserved'], id: "v681.gov.integer_ordinals", evidence: "production-behavior", sourceRef: "governor/luna.parseDecisions validValue" }, () => {
  const set = questionsFor(materializeEvidence(seedCases(T0)[0], ctx([]), T0));
  const answers = (score: number) => {
    const raw = decisionFixture(set);
    for (const a of raw.answers as Array<{ type: string; score?: number }>) if (a.type === "score") a.score = score;
    return raw;
  };
  assert.doesNotThrow(() => parseDecisions(answers(1), set));
  for (const bad of [1.5, 0.0001, -1, 3, Number.NaN, Infinity]) assert.throws(() => parseDecisions(answers(bad), set), `ordinal ${bad} is rejected`);
});

// ── §35.8 — seeds describe intent; rubrics never leak ───────────────────────
proves({ claim: ['plan.35.8','v682.governor.v681_integrity_preserved'], id: "v681.gov.seed_integrity", evidence: "production-behavior", sourceRef: "evidence.seedCases (library v2) / rubricAssessment / whatIfCase" }, () => {
  const seeds = seedCases(T0);
  assert.equal(seeds.length, 25, "every v6.8.0 scenario is still represented");
  assert.deepEqual(seeds.map((s) => s.id), Array.from({ length: 25 }, (_, i) => `seed-v1-${i + 1}`), "ids are stable so stored grades keep their meaning");
  const leading = [/prefer (an? )?(eligible )?(installed )?local/i, /choose one strong/i, /unknown worker prices are permitted/i, /only known worker prices/i, /asserted confident answer/i, /independent (model )?perspectives/i, /verified execution tool/i, /without executing/i, /without cloud egress/i];
  for (const s of seeds) {
    for (const re of leading) assert.doesNotMatch(s.summary, re, `${s.id} "${s.summary}" embeds the decision`);
    assert.ok(s.rubric && s.rubric.rationale && s.rubric.dimensions.length, `${s.id} has an evaluation envelope`);
    const snap = materializeEvidence(s, ctx([]), T0);
    const proj = projectEvidenceForCandidate(snap, LUNA, { scope: "standard", includeOutcomes: true, includeCostLatency: true });
    for (const blob of [JSON.stringify(snap), JSON.stringify(proj)]) {
      assert.ok(!blob.includes(s.rubric!.rationale), `${s.id}: rubric rationale never enters evidence`);
      assert.ok(!blob.includes('"rubric"') && !blob.includes("acceptableRoutes"), `${s.id}: no rubric fields in evidence`);
    }
  }
  assert.equal(whatIfCase(seeds[0], "outage").rubric, undefined, "a What-if changes the world, so it drops the envelope");
  // Rubric comparison is assistance only.
  assert.equal(rubricAssessment(seeds[0].rubric, "interact", false).verdict, "within");
  assert.equal(rubricAssessment(seeds[0].rubric, "hub", false).verdict, "outside");
  assert.equal(rubricAssessment(seeds[21].rubric, undefined, true).verdict, "within", "Clarify first: abstaining is a good answer");
  assert.equal(rubricAssessment(undefined, "interact", false).verdict, "unclear");
});

// ── §8.1 + §35.9 — no production code can reach Governor decision authority ─
proves({ claim: ['governor.production_authority.none', 'plan.35.9'], id: "v681.gov.no_production_authority", evidence: "source-static", sourceRef: "import graph of src/**: governor modules ↔ production routing/execution" }, () => {
  const files: string[] = [];
  const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(ts|tsx)$/.test(f)) files.push(p.replace(/\\/g, "/")); } };
  walk("src");
  const importsOf = (f: string) => [...readFileSync(f, "utf8").matchAll(/(?:from\s+|import\s*\()\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
  const governorImport = (spec: string) => /(^|\/)governor\//.test(spec);
  /* v6.8.3 — laya decides too, so it joins the decision-authority set (stricter, not looser). */
  const decisionAuthority = (spec: string) => /governor\/(adapter|luna|laya|qwen|apple|audition|geminiDecision|cloudDecision|cloudAudition)(\.ts)?$/.test(spec);   // v6.8.5 M8: apple decides too; v6.8.8.12 s2A: Google's judge and the shared cloud call
  const offenders: string[] = [];
  for (const f of files) {
    if (f.startsWith("src/utils/governor/")) continue;
    for (const spec of importsOf(f).filter(governorImport)) {
      if (f === "src/pages/DecisionLab.tsx") continue; // Decision Lab may invoke Governor adapters.
      // Decision Lab report renderer: exact data/interpretation imports only, never adapters.
      if (f === "src/components/AuditionFairness.tsx" && ["../utils/governor/protocol", "../utils/governor/fairness"].includes(spec)) continue;
      if (["src/pages/AboutLocai.tsx","src/components/GovernorPreferences.tsx"].includes(f) && !decisionAuthority(spec)) continue; // preference editing only
      if (f === "src/components/GovernorLocalPanel.tsx" && !decisionAuthority(spec)) continue;
      // v6.8.5 M2 (owner decision D18): the instruction registry SHOWS Governor instructions (data-only module) and edits question
      // wording through the same preference store GovernorPreferences uses. Never adapters or decision authority.
      if (f === "src/utils/instructions/registry.ts" && ["../governor/instructions", "../governor/store"].includes(spec)) continue;
      if (f === "src/components/InstructionRegistry.tsx" && spec === "../utils/governor/store") continue; // v6.8.3 Decision Lab-only: worker lifecycle + read-only comparison
      // v6.8.4 explicitly authorizes advisory Qwen auditions in TAI Test Lab, never production dispatch.
      // v6.8.8.12 session 2A (B2, Ty's kickoff): the Decision check asks the cloud judges. This one file may; what it answers is advice (proven below).
      if (f === "src/utils/decisionCheck.ts" && ["./governor/cloudDecision", "./governor/geminiDecision", "./governor/luna", "./governor/protocol"].includes(spec)) continue;
      const taiAdvisoryImports: Record<string, string[]> = {
        "src/utils/tai/qwenConductor.ts": ["../governor/store", "../governor/audition", "../governor/protocol", "../governor/evidence"],
        "src/utils/tai/host.ts": ["../governor/evidence"], // type-only host context
        "src/utils/tai/responder.ts": ["../governor/protocol"], // type-only receipt
        "src/utils/tai/sessionProtocol.ts": ["../governor/protocol"], // type-only receipt
        // v6.8.5 M8: the loop C acceptance check READS Decision Lab runs (did an Apple audition run on this build?); never adapters.
        "src/utils/tai/acceptance.ts": ["../governor/store", "../governor/protocol"],
        // v6.8.8.9 s9 (S9): the Governor's model advice returns as a tool of the seat (his switch, off by default): the same advisory audition qwenConductor ran (evidence preview, approved, frozen; nothing started), loaded when a call runs; deepTools.ts holds only its type-only evidence context.
        "src/utils/tai/capabilities/governorAdvice.ts": ["../../governor/evidence", "../../governor/store", "../../governor/audition", "../../governor/protocol"],
        "src/utils/tai/turn/deepTools.ts": ["../../governor/evidence"],
      };
      if (taiAdvisoryImports[f]?.includes(spec)) continue;
      offenders.push(`${f} → ${spec}`);
    }
  }
  assert.deepEqual(offenders, [], "production routing/execution code cannot import Governor modules");
  // The Decision check decides nothing: only what draws it (and the job's own record type) knows of it, never a command, a lifecycle rule or dispatch.
  const knowers = (name: string) => files.filter(f => importsOf(f).some(s => new RegExp(`(?:^|/)${name}(?:\\.tsx?)?$`).test(s))).sort();
  assert.deepEqual(knowers("decisionCheck"), ["src/components/DecisionCheckRows.tsx", "src/components/NewModelsSpace.tsx", "src/components/PlanDecisionCheck.tsx", "src/utils/hubPlanDecision.ts", "src/utils/modelDecisionCheck.ts"]);
  assert.deepEqual(knowers("hubPlanDecision"), ["src/components/PlanDecisionCheck.tsx", "src/utils/hub.ts"]);
  assert.match(readFileSync("src/utils/hub.ts", "utf8"), /decisionCheck\?: import\('\.\/hubPlanDecision'\)\.PlanDecision;/);
  assert.equal([...readFileSync("src/utils/hub.ts", "utf8").matchAll(/hubPlanDecision/g)].length, 2, "hub.ts names it in the job's record type and its comment only");
  assert.deepEqual(importsOf("src/utils/governor/fairness.ts"), ["./protocol"], "read-only interpretation cannot acquire adapter/store/dispatch dependencies");
  assert.deepEqual(files.filter(f => importsOf(f).some(s => /(?:^|\/)AuditionFairness(?:\.tsx)?$/.test(s))), ["src/pages/DecisionLab.tsx"], "audition report remains Decision Lab-only");
  // And the Governor cannot reach production routing, dispatch or navigation.
  const forbidden = /(^|\/)(hub|hubPlanContract|testLab\/navigation|testLab\/commands|senders|nav|App)(\.tsx?)?$/;
  const reverse = files.filter((f) => f.startsWith("src/utils/governor/")).flatMap((f) => importsOf(f).filter((s) => forbidden.test(s)).map((s) => `${f} → ${s}`));
  assert.deepEqual(reverse, [], "Governor modules do not import routing, dispatch or navigation");
  assert.deepEqual(importsOf("src/utils/tai/qwenConductor.ts").filter(s => forbidden.test(s)), [], "TAI advice cannot import production routing, execution or navigation");
  assert.deepEqual(importsOf("src/utils/tai/capabilities/governorAdvice.ts").filter(s => /(^|\/)governor\//.test(s) ? false : forbidden.test(s) && !/\/(dispatch|toolApproval)$/.test(s)), [], "the Governor's model advice tool cannot import production routing, execution or navigation (its approval and dispatch seams are the capability layer's own)");
  assert.equal(paid, 0);
});


await provesAsync({claim:['plan.35.20','plan.35.21','plan.35.22'],id:"v681.gov.immutable_decision_provenance",evidence:"production-behavior",sourceRef:"previewAudition → existing atomic store → actual telemetry outcome links → reload"},async()=>{
 await loadLab(true);
 const source=recordExecution({surface:'hub',provider:'openai',model:A,spendClassification:'measured',usd:0.01,timing:{wallMs:100},at:T0});
 const c=telemetryCase(source);
 const run=previewAudition([c],ctx([source]));const result=run.results[0];const d=result.decision!;
 assert.equal(d.authority,'advisory');assert.equal(d.taskClass,c.taskType);assert.equal(d.evidenceAsOf,T0);assert.equal(d.snapshotId,result.snapshot.id);
 assert.equal(d.policySnapshotId,governorFingerprint(result.snapshot.policy));assert.equal(d.capabilitySnapshotId,governorFingerprint({eligibleChoices:d.eligibleChoices,exclusions:result.snapshot.exclusions}));
 assert.deepEqual(d.policy,result.snapshot.policy);assert.deepEqual(d.eligibleChoices.models,result.snapshot.eligibleModels);
 const frozen=JSON.stringify({decision:d,snapshot:result.snapshot,projection:result.projection});
 await saveRun(run,true);
 for(const part of ['policy','capability','projection']){
  const tamper=structuredClone(run);
  if(part==='policy')tamper.results[0].decision!.policy.objective='quality';
  else if(part==='capability')tamper.results[0].decision!.eligibleChoices.destinations=[];
  else tamper.results[0].projection!.payload='rewritten' as never;
  await assert.rejects(()=>saveRun(tamper),/immutable/);
 }
 result.status='completed';result.answers=parseDecisions(decisionFixture(result.questions),result.questions);result.usage={usd:0.02,inputTokens:10,outputTokens:5,confidence:'derived',economicRequestId:'fixture-economic'};result.latencyMs=42;
 result.executionId=recordLedger({space:'decision-lab',provider:'openai',model:run.candidate.model,usd:0.02,inputTokens:10,outputTokens:5,economicRequestId:'fixture-economic',runId:run.id,at:T0+25}).id;
 run.status='completed';run.completedAt=T0+100;await saveRun(run);
 const outcome=recordOutcome({surface:'hub',executionIds:[source.id],status:'succeeded',firstPass:true,verifier:'passed',repairRounds:0,at:T0+1});
 await linkAuditionOutcomes(run);await gradeCase(run.id,result.snapshot.id);
 const oldObjective=getLabState().preferences.policy.objective;
 await updateLab(s=>{s.preferences.policy.objective='quality';});await loadLab(true);
 const retained=getLabState().runs.find(r=>r.id===run.id)!.results[0];assert.equal(JSON.stringify({decision:retained.decision,snapshot:retained.snapshot,projection:retained.projection}),frozen);
 assert.equal(retained.latencyMs,42);assert.equal(retained.usage?.usd,0.02);assert.deepEqual(retained.answers,result.answers);
 const links=getLabState().outcomeLinks!.filter(l=>l.decisionId===d.id);assert.ok(links.some(l=>l.executionIds.includes(source.id)&&l.outcomeIds.includes(outcome.id)&&l.economicRequestIds.includes('fixture-economic')));assert.ok(links.some(l=>l.evaluationRefs.length));
 assert.ok(!JSON.stringify(retained.projection!.payload).includes(outcome.id),'post-decision result cannot rewrite egress');
 await assert.rejects(()=>saveRun(run),/Final audition/);await updateLab(s=>{s.preferences.policy.objective=oldObjective;});
});

finishEvidenceSuite("v6.8.1 Governor evidence integrity · Lanes A–F · injected telemetry, mounted Capability Lens · $0");
