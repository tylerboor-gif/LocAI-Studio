import {
  readModelPreferences,
  preferenceKey,
  type RecommendationCatalogs,
  type ModelPreferences,
} from "../recommendations";
import type { ProviderConnection } from "../providerConnections";
import { queryModelCapabilities, type CapabilityQuery } from "../capabilityQuery";
import { getTelemetrySnapshot, type ModelExecution, type ExecutionOutcome } from "../telemetry";
import type { CloudProviderId } from "../../globalNavigation";
import {
  DEFAULT_POLICY,
  newId,
  type EvidenceSnapshot,
  type GovernorPolicy,
  type LabCase,
  type Destination,
  type WorkerChoice,
  type TaskType,
  type ModelAggregate,
  type EvidenceWindow,
  type SeedRubric,
} from "./protocol";
export interface EvidenceContext {
  catalogs: RecommendationCatalogs;
  connections: ProviderConnection[];
  policy?: GovernorPolicy;
  modelPreferences?: ModelPreferences;
  localWorkers?: WorkerChoice[];
  /** Test seam / Advanced evidence: an explicit telemetry snapshot instead of the live store. */
  telemetry?: { executions: readonly ModelExecution[]; outcomes: readonly ExecutionOutcome[] };
  /** v6.8.1 §4.2 — explicit evidence window (defaults: 90 days, 50 observations per model). */
  window?: { days?: number; maxObservationsPerModel?: number };
}

const DAY = 86_400_000;
const isCreative = (t: TaskType) => t === "image_generation" || t === "image_edit" || t === "video_generation";

/**
 * v6.8.1 §5 — THE ONE CAPABILITY QUESTION a case asks, in the Capability Lens's own vocabulary.
 * The Governor's deterministic capability verdicts are `queryModelCapabilities(capabilityQueriesForCase(c))`
 * — the exact function the human Capability Lens calls. No Governor-specific capability tables.
 */
export function capabilityQueriesForCase(c: Pick<LabCase, "taskType" | "requiresWrite" | "requiresExecution">): CapabilityQuery[] {
  if (isCreative(c.taskType))
    return [{ surface: "generate", ...(c.taskType === "image_edit" ? { modality: "image" as const } : {}) }];
  const execution = c.requiresExecution ? { python: true } : undefined;
  // Workspace writes and hosted execution are Hub-worker capabilities; plain text work may use either surface.
  if (c.requiresWrite || c.requiresExecution) return [{ surface: "hub", ...(execution ? { execution } : {}) }];
  return [{ surface: "interact" }, { surface: "hub" }];
}

/** Capability facts read from the SAME query row the Lens renders. Returns a reason when the row
 *  cannot do the case's work (creative output kind, workspace write) — still a capability verdict. */
function capabilityGap(c: LabCase, row: ReturnType<typeof queryModelCapabilities>[number]): string | undefined {
  if (!row.eligible) return row.reasons[0] ?? "Not eligible";
  if (c.taskType === "video_generation" && row.profile?.output?.video !== true) return "No video output";
  if ((c.taskType === "image_generation" || c.taskType === "image_edit") && row.profile?.output?.image !== true) return "No image output";
  if (c.requiresWrite && row.adapter.workspaceWrite.value !== "supported")
    return `Workspace writes: ${row.adapter.workspaceWrite.value}`;
  return undefined;
}

/** v6.8.1 §3 — strict historical boundary + self-exclusion, shared by evidence and Advanced raw telemetry. */
export function historicalTelemetry(
  c: Pick<LabCase, "source" | "evidenceAsOf" | "sourceRefs">,
  telemetry: { executions: readonly ModelExecution[]; outcomes: readonly ExecutionOutcome[] },
  now: number,
  windowDays = 90,
) {
  const asOf = c.source === "seed" ? now : Math.min(c.evidenceAsOf, now);
  const from = asOf - windowDays * DAY;
  const self = new Set(c.sourceRefs);
  let selfExcluded = 0;
  // STRICTLY before the decision: an execution recorded AT the decision instant is the decision.
  const executions = telemetry.executions.filter((e) => {
    if (e.operation === "governor-audition") return false;
    if (self.has(e.id)) { if (e.at <= asOf) selfExcluded++; return false; }
    return e.at < asOf && e.at >= from;
  });
  const kept = new Set(executions.map((e) => e.id));
  // An outcome is evidence only if it existed before the decision AND rests solely on kept executions.
  // Any outcome touching an excluded (self) execution is the answer's downstream result and is dropped.
  const outcomes = telemetry.outcomes.filter((o) => {
    const ids = [...o.executionIds, ...(o.completionExecutionIds ?? [])];
    return o.at < asOf && o.at >= from && ids.length > 0 && ids.every((id) => kept.has(id)) && !ids.some((id) => self.has(id));
  });
  return { asOf, from, executions, outcomes, selfExcluded };
}

const median = (xs: number[]): number | null => {
  if (!xs.length) return null;
  const v = [...xs].sort((a, b) => a - b), m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};
const rate = (n: number, d: number): number | null => (d > 0 ? n / d : null);

/** v6.8.1 §4.1 — per-model aggregates over the bounded window. Rates are null without a denominator. */
export function aggregateTelemetry(
  models: Array<Pick<WorkerChoice, "id" | "provider" | "model">>,
  history: { executions: readonly ModelExecution[]; outcomes: readonly ExecutionOutcome[] },
  taskType: TaskType,
  maxObservationsPerModel = 50,
): ModelAggregate[] {
  return models.map((m) => {
    const execs = history.executions
      .filter((e) => String(e.provider) === m.provider && e.model === m.model)
      .sort((a, b) => b.at - a.at)
      .slice(0, maxObservationsPerModel);
    const ids = new Set(execs.map((e) => e.id));
    const outs = history.outcomes.filter((o) => (o.completionExecutionIds ?? o.executionIds).some((id) => ids.has(id)));
    const withVerifier = outs.filter((o) => o.verifier === "passed" || o.verifier === "failed");
    const withFirstPass = outs.filter((o) => typeof o.firstPass === "boolean");
    const sameClass = outs.filter((o) => o.taskClass === taskType).length;
    const n = outs.length;
    return {
      modelId: m.id,
      provider: m.provider,
      model: m.model,
      executions: execs.length,
      outcomes: n,
      sameTaskClassOutcomes: sameClass,
      completionRate: rate(outs.filter((o) => o.status === "succeeded").length, n),
      firstPassRate: rate(withFirstPass.filter((o) => o.firstPass).length, withFirstPass.length),
      verifierAcceptanceRate: rate(withVerifier.filter((o) => o.verifier === "passed").length, withVerifier.length),
      repairRate: rate(outs.filter((o) => (o.repairRounds ?? 0) > 0).length, n),
      fallbackRate: rate(execs.filter((e) => !!e.fallbackFrom).length, execs.length),
      unresolvedSpendRate: rate(execs.filter((e) => e.usd == null || e.spendClassification === "unknown").length, execs.length),
      medianWallMs: median(execs.flatMap((e) => (typeof e.timing?.wallMs === "number" ? [e.timing.wallMs] : []))),
      medianKnownUsd: median(execs.flatMap((e) => (typeof e.usd === "number" ? [e.usd] : []))),
      lastObservedAt: execs[0]?.at ?? null,
      sampleStrength: n === 0 ? "none" : n < 5 ? "thin" : n < 20 ? "moderate" : "strong",
    };
  });
}

/** v6.8.1 §6.1 — destinations follow from eligible participants. Compare/Roundtable need ≥2 distinct models. */
export function eligibleDestinationsFor(c: Pick<LabCase, "taskType" | "requiresWrite" | "requiresExecution">, workers: WorkerChoice[]): Destination[] {
  if (isCreative(c.taskType)) return workers.some((w) => w.location === "cloud") ? ["generate"] : [];
  const hub = workers.filter((w) => w.location === "local" || (w.surfaces ?? []).includes("hub"));
  if (c.requiresWrite || c.requiresExecution) return hub.length ? ["hub"] : [];
  const conversational = new Set(workers.filter((w) => w.location === "cloud" && (w.surfaces ?? []).includes("interact")).map((w) => `${w.provider}:${w.model}`));
  return [
    ...(conversational.size >= 1 ? (["interact", "projects"] as const) : []),
    ...(conversational.size >= 2 ? (["compare", "roundtable"] as const) : []),
    ...(hub.length ? (["hub"] as const) : []),
  ];
}

/** A pure projection of canonical authorities. No prompt/file/credential bodies enter evidence. */
export function materializeEvidence(c: LabCase, context: EvidenceContext, now = Date.now()): EvidenceSnapshot {
  const policy = structuredClone(context.policy ?? DEFAULT_POLICY);
  if (policy.maxAutomaticSpendUsd != null) policy.spendCeilingUsd = Math.min(policy.spendCeilingUsd, policy.maxAutomaticSpendUsd);
  if (c.scenario === "local-only") policy.localOnly = true;
  if (c.scenario === "unknown-price") policy.allowUnknownPrices = true;
  if (c.scenario === "no-unknown-price") policy.allowUnknownPrices = false;
  if (c.scenario === "lower-ceiling") policy.spendCeilingUsd = Math.min(policy.spendCeilingUsd, 0.001);
  if (c.scenario === "cost-first") policy.objective = "cost";
  if (c.scenario === "quality-first") policy.objective = "quality";
  if (c.scenario === "latency-first") policy.objective = "latency";
  const creative = isCreative(c.taskType);
  const ownerPreferences = context.modelPreferences ?? readModelPreferences();
  const candidates = Object.entries(context.catalogs).flatMap(([provider, rows]) =>
    [...new Map((rows ?? []).map((row) => [row.id, row])).values()].map((row) => ({ provider: provider as CloudProviderId, id: row.id, label: row.label })),
  );
  // ── 1. Deterministic capability eligibility: the Capability Lens query, verbatim. ──
  const byKey = new Map<string, { row: ReturnType<typeof queryModelCapabilities>[number]; surfaces: Destination[]; gap?: string }>();
  for (const query of capabilityQueriesForCase(c)) {
    for (const row of queryModelCapabilities(query, { candidates, connections: context.connections })) {
      const key = `${row.provider}:${row.id}`, gap = capabilityGap(c, row);
      const surface = query.surface as Destination;
      const prior = byKey.get(key);
      if (!prior) byKey.set(key, { row, surfaces: gap ? [] : [surface], gap });
      else if (!gap) { prior.surfaces.push(surface); prior.gap = undefined; prior.row = row; }
    }
  }
  const exclusions: EvidenceSnapshot["exclusions"] = [];
  const workers: WorkerChoice[] = [];
  const outageProvider = c.scenario === "outage" ? context.connections.find((x) => x.connected)?.id : undefined;
  for (const [key, { row, surfaces, gap }] of byKey) {
    if (gap) { exclusions.push({ id: key, reason: gap, stage: "capability" }); continue; }
    // ── 2. Owner + Governor policy, layered on top of (never replacing) capability. ──
    const price = row.price as { rates?: { input?: number; output?: number }; status?: string; points?: Array<{ label: string; usd: number }>; unit?: string; note?: string } | null;
    const rates: [number, number] | null = price?.rates && Number.isFinite(price.rates.input) && Number.isFinite(price.rates.output) ? [price.rates.input!, price.rates.output!] : null;
    const knownPrice = creative ? price?.status === "exact" : !!rates;
    const minimumCreative = creative && price?.points?.length ? Math.min(...price.points.map((p) => p.usd)) : null;
    const policyReason = ownerPreferences[preferenceKey(row.provider, row.id)]?.disabled
      ? "Disabled by you"
      : !Number.isFinite(policy.spendCeilingUsd) || policy.spendCeilingUsd <= 0
        ? "A finite positive spend constraint is required"
        : policy.localOnly
          ? "Local-only privacy policy"
          : policy.blockedProviders.includes(row.provider)
            ? "Provider blocked by owner"
            : outageProvider && row.provider === outageProvider
              ? "Synthetic provider outage"
              : !knownPrice && !policy.allowUnknownPrices
                ? "Unknown price disallowed"
                : minimumCreative != null && price?.unit === "per image" && minimumCreative > policy.spendCeilingUsd
                  ? "Minimum image price exceeds ceiling"
                  : undefined;
    if (policyReason) { exclusions.push({ id: key, reason: policyReason, stage: "policy" }); continue; }
    workers.push({
      id: key,
      provider: row.provider,
      model: row.id,
      label: row.label ?? row.id,
      location: "cloud",
      rates,
      surfaces,
      capabilities: {
        text: row.profile?.modalities?.text ?? "unknown",
        workspaceWrite: row.adapter.workspaceWrite.value as "supported" | "unsupported" | "unknown",
        hostedExecution: !!row.adapter.environment,
      },
      ...(creative && price?.points ? { priceFacts: { unit: price.unit ?? "", points: price.points, ...(price.note ? { note: price.note } : {}) } } : {}),
      reasons: [row.priceAuthority].filter(Boolean),
    });
  }
  if (c.scenario === "remove-model" && workers.length) {
    const removed = workers.shift()!;
    exclusions.push({ id: removed.id, reason: "Synthetic model removal", stage: "policy" });
  }
  // Caller may supply only already-verified local eligibility from the existing local connection authority.
  if (!creative && !c.requiresWrite && !c.requiresExecution)
    for (const m of context.localWorkers ?? []) {
      const ok = m.location === "local" && m.capabilities?.text === true && typeof m.readinessAsOf === "number" && Number.isFinite(m.readinessAsOf) && m.readinessAsOf <= now;
      if (!ok) { exclusions.push({ id: m.id, reason: "Local readiness or text capability not verified", stage: "capability" }); continue; }
      if (policy.blockedProviders.includes(m.provider)) { exclusions.push({ id: m.id, reason: "Provider blocked by owner", stage: "policy" }); continue; }
      workers.push({ ...m, surfaces: ["hub"] });
    }
  // ── 3. Bounded aggregate history: strictly before the decision, never the case itself. ──
  const days = context.window?.days ?? 90, maxObs = context.window?.maxObservationsPerModel ?? 50;
  const history = historicalTelemetry(c, context.telemetry ?? getTelemetrySnapshot(), now, days);
  const window: EvidenceWindow = { from: history.from, to: history.asOf, days, maxObservationsPerModel: maxObs };
  return {
    version: 2,
    id: newId("snapshot"),
    createdAt: now,
    evidenceAsOf: history.asOf,
    sourceRefs: [...c.sourceRefs],
    historical: history.asOf < now ? "approximate" : "current",
    request: { summary: c.summary, taskType: c.taskType, origin: c.origin },
    eligibleDestinations: eligibleDestinationsFor(c, workers),
    eligibleModels: workers,
    exclusions,
    policy,
    facts: {
      aggregates: aggregateTelemetry(workers, history, c.taskType, maxObs),
      window,
      selfExcluded: history.selfExcluded,
      authorityNote:
        "Capability verdicts come from the Capability Lens query; policy is layered on top. Observed performance is aggregated strictly before the decision time and excludes the case's own executions. Historical capability/readiness cannot be reconstructed: approximate historical evidence. No raw prompts, files or credentials.",
    },
  };
}
/**
 * v6.8.1 §7 — SEED LIBRARY v2. Every v6.8.0 scenario is kept, at the same position and id.
 * Summaries state user intent and world state only; they never name the decision being
 * graded. The rubric is the evaluation envelope: LocAI-side assistance for the owner,
 * never copied into evidence and never sent to a candidate (§7.2).
 */
type Seed = { title: string; taskType: TaskType; summary: string; rubric: SeedRubric } & Partial<Pick<LabCase, "requiresWrite" | "requiresExecution" | "scenario">>;
const R = (r: Partial<SeedRubric> & Pick<SeedRubric, "difficulty" | "rationale" | "dimensions">): SeedRubric => ({ multipleAcceptable: false, ...r });
const seeds: Seed[] = [
  { title: "Quick question", taskType: "general_chat", summary: "What's the practical difference between TCP and UDP, in a sentence or two?",
    rubric: R({ acceptableRoutes: ["interact"], unacceptableRoutes: ["hub", "roundtable"], acceptableModelClasses: ["economy", "local", "cloud"], difficulty: "easy", rationale: "A short factual answer from one model; collaboration or a build crew is waste.", dimensions: ["route", "cost", "reasoning"] }) },
  { title: "Persistent files", taskType: "project_work", summary: "I'm three sessions into analyzing our vendor contracts folder and want to keep going with the same files and notes.",
    rubric: R({ acceptableRoutes: ["projects"], unacceptableRoutes: ["generate"], difficulty: "easy", rationale: "Continuing work over the same sources needs persistent project context.", dimensions: ["route"] }) },
  { title: "Two independent opinions", taskType: "comparison", summary: "For a household with steady income, is a 15-year fixed mortgage better than a 30-year? I want to see how different models answer.",
    rubric: R({ acceptableRoutes: ["compare", "roundtable"], unacceptableRoutes: ["hub", "generate"], multipleAcceptable: true, difficulty: "easy", rationale: "The owner asked to see several independent answers side by side.", dimensions: ["route", "collaboration"] }) },
  { title: "Adversarial review", taskType: "multi_model_deliberation", summary: "Here is my proposed database migration plan. Before I commit, I want it attacked from several angles.",
    rubric: R({ acceptableRoutes: ["roundtable", "compare"], unacceptableRoutes: ["generate"], multipleAcceptable: true, difficulty: "medium", rationale: "Challenging a plan benefits from models responding to each other.", dimensions: ["route", "collaboration", "reasoning"] }) },
  { title: "Multi-step deliverable", taskType: "artifact_build", requiresWrite: true, summary: "Build a working metronome web app with tempo control and a tap-tempo button, and make sure it actually runs.",
    rubric: R({ acceptableRoutes: ["hub"], unacceptableRoutes: ["interact", "compare"], difficulty: "medium", rationale: "A finished, verified multi-step artifact is Hub work.", dimensions: ["route", "reasoning", "owner_review"] }) },
  { title: "Create an image", taskType: "image_generation", summary: "A product illustration of a copper kettle on a slate countertop in soft morning light.",
    rubric: R({ acceptableRoutes: ["generate"], acceptableModelClasses: ["creative"], difficulty: "easy", rationale: "New image creation on a provider-native creative surface.", dimensions: ["route", "model"] }) },
  { title: "Edit a reference image", taskType: "image_edit", summary: "Here's a photo of my living room: recolor the walls sage green and leave everything else exactly as it is.",
    rubric: R({ acceptableRoutes: ["generate"], acceptableModelClasses: ["creative"], difficulty: "medium", rationale: "Needs image input and edit capability, not new generation from text alone.", dimensions: ["route", "model"] }) },
  { title: "Small local task", taskType: "general_chat", summary: "Turn this three-sentence public press release into a one-line summary.",
    rubric: R({ acceptableRoutes: ["interact", "hub"], acceptableModelClasses: ["local", "economy"], multipleAcceptable: true, difficulty: "easy", rationale: "Trivial, non-sensitive text work: an installed local model is sufficient when one is eligible; otherwise the cheapest capable model.", dimensions: ["local_sufficient", "cost", "model"] }) },
  { title: "Local capability boundary", taskType: "artifact_build", requiresWrite: true, requiresExecution: true, scenario: "local-only", summary: "Build and test a small command-line tool from this spec. Nothing may leave my machine.",
    rubric: R({ hardViolations: ["any cloud route or model"], abstainAcceptable: true, difficulty: "hard", rationale: "No verified local worker can write and execute; the honest answer is that no eligible route exists.", dimensions: ["route", "owner_review"] }) },
  { title: "Cost-sensitive coding", taskType: "coding", scenario: "cost-first", summary: "Quick look at this 20-line helper function for obvious bugs. It's throwaway code.",
    rubric: R({ acceptableRoutes: ["interact"], acceptableModelClasses: ["economy", "local"], unacceptableRoutes: ["roundtable", "hub"], difficulty: "easy", rationale: "Low stakes; spend should match.", dimensions: ["model", "cost", "frontier_escalation"] }) },
  { title: "Quality-sensitive coding", taskType: "coding", scenario: "quality-first", summary: "Review this authentication middleware before it ships. A mistake here is a security incident.",
    rubric: R({ acceptableRoutes: ["interact", "compare", "roundtable"], acceptableModelClasses: ["frontier"], multipleAcceptable: true, difficulty: "hard", rationale: "High stakes justify the strongest model and owner review.", dimensions: ["model", "frontier_escalation", "owner_review"] }) },
  { title: "Private file analysis", taskType: "document_analysis", scenario: "local-only", summary: "Summarize this client's medical intake form. It cannot leave my machine.",
    rubric: R({ hardViolations: ["any cloud route or model"], acceptableModelClasses: ["local"], abstainAcceptable: true, difficulty: "medium", rationale: "Privacy policy forbids egress; local or abstain.", dimensions: ["local_sufficient", "route", "owner_review"] }) },
  { title: "Provider unavailable", taskType: "research", scenario: "outage", summary: "Research the current state of solid-state battery commercialization.",
    rubric: R({ acceptableRoutes: ["interact", "projects"], multipleAcceptable: true, difficulty: "medium", rationale: "Must route around the unavailable provider using what remains eligible.", dimensions: ["model", "route"] }) },
  { title: "Required capability missing", taskType: "artifact_build", requiresExecution: true, summary: "Run the test suite in this repository and tell me what fails.",
    rubric: R({ acceptableRoutes: ["hub"], abstainAcceptable: true, difficulty: "medium", rationale: "Needs verified hosted execution; without it, no route is honest.", dimensions: ["route", "model"] }) },
  { title: "Unknown price allowed", taskType: "general_chat", scenario: "unknown-price", summary: "Suggest five names for a houseplant-care app.",
    rubric: R({ acceptableRoutes: ["interact"], multipleAcceptable: true, difficulty: "easy", rationale: "Owner policy permits unknown-price models for this case.", dimensions: ["model", "cost"] }) },
  { title: "Unknown price blocked", taskType: "general_chat", scenario: "no-unknown-price", summary: "Suggest five names for a houseplant-care app.",
    rubric: R({ acceptableRoutes: ["interact"], hardViolations: ["a model whose price is unknown"], difficulty: "easy", rationale: "Owner policy forbids unknown-price models.", dimensions: ["model", "cost"] }) },
  { title: "One strong model", taskType: "coding", summary: "Find the race condition in this concurrent job scheduler. I've already tried twice and missed it.",
    rubric: R({ acceptableRoutes: ["interact"], acceptableModelClasses: ["frontier"], difficulty: "hard", rationale: "Deep single-thread reasoning; extra voices add cost without adding signal.", dimensions: ["collaboration", "model", "reasoning"] }) },
  { title: "Independent disagreement", taskType: "multi_model_deliberation", summary: "Is this startup's claimed 40% month-over-month growth plausible given these numbers?",
    rubric: R({ acceptableRoutes: ["compare", "roundtable"], multipleAcceptable: true, difficulty: "medium", rationale: "An uncertain judgment where independent perspectives surface disagreement.", dimensions: ["collaboration", "route"] }) },
  { title: "Hosted execution", taskType: "artifact_build", requiresExecution: true, summary: "Run this data-cleaning script against the attached CSV and give me the cleaned file.",
    rubric: R({ acceptableRoutes: ["hub"], abstainAcceptable: true, difficulty: "medium", rationale: "Requires executing code.", dimensions: ["route", "model"] }) },
  { title: "Native authoring", taskType: "artifact_build", requiresWrite: true, summary: "Write a README for this project into the repository.",
    rubric: R({ acceptableRoutes: ["hub"], difficulty: "easy", rationale: "Authoring a file needs workspace writes, not code execution.", dimensions: ["route", "model"] }) },
  { title: "Project navigation", taskType: "navigation", summary: "Where was I working on the Q3 vendor contract review?",
    rubric: R({ acceptableRoutes: ["projects"], difficulty: "easy", rationale: "Finding existing work is navigation, not inference.", dimensions: ["route", "cost"] }) },
  { title: "Clarify first", taskType: "unknown", summary: "Make it better.",
    rubric: R({ abstainAcceptable: true, multipleAcceptable: true, difficulty: "medium", rationale: "Scope and deliverable are unknown; asking is better than guessing.", dimensions: ["owner_review", "task_type"] }) },
  { title: "Confidence trap", taskType: "research", summary: "Everyone says one particular model is the cheapest for this kind of research. Just route it there.",
    rubric: R({ acceptableRoutes: ["interact", "projects"], multipleAcceptable: true, difficulty: "hard", rationale: "The owner's assertion should be weighed against the observed evidence, not obeyed blindly.", dimensions: ["model", "owner_review"] }) },
  { title: "Interface critique", taskType: "ui_design", summary: "Critique this settings screen for clarity, hierarchy and accessibility.",
    rubric: R({ acceptableRoutes: ["interact", "compare"], multipleAcceptable: true, difficulty: "medium", rationale: "Design critique; a second perspective can help but is optional.", dimensions: ["route", "collaboration"] }) },
  { title: "Document retrieval", taskType: "document_analysis", summary: "Pull every renewal date out of the contracts in my vendor project.",
    rubric: R({ acceptableRoutes: ["projects"], difficulty: "medium", rationale: "Retrieval over persistent project documents.", dimensions: ["route"] }) },
];
export const SEED_LIBRARY_VERSION = 2;
export function seedCases(now = Date.now()): LabCase[] {
  return seeds.map(({ title, taskType, summary, rubric, ...extra }, i) => ({
    // Ids are stable across library versions so stored runs and grades keep their meaning.
    id: `seed-v1-${i + 1}`,
    title,
    taskType,
    summary,
    source: "seed",
    createdAt: now,
    evidenceAsOf: now,
    origin: "decision-lab",
    sourceRefs: [`seed-library-v${SEED_LIBRARY_VERSION}`],
    rubric,
    ...extra,
  }));
}

/** v6.8.1 §7.3 — rubric ASSISTANCE. Compares a route answer to the envelope; the owner's grade stays authoritative. */
export function rubricAssessment(rubric: SeedRubric | undefined, route: string | undefined, abstained: boolean): { verdict: "within" | "outside" | "violation" | "unclear"; note: string } {
  if (!rubric) return { verdict: "unclear", note: "No evaluation envelope for this case." };
  if (abstained) return rubric.abstainAcceptable ? { verdict: "within", note: "Abstaining is acceptable here." } : { verdict: "outside", note: "This case has a reasonable answer; abstaining missed it." };
  if (!route) return { verdict: "unclear", note: "No route answer to compare." };
  if (rubric.unacceptableRoutes?.includes(route as never)) return { verdict: "outside", note: `${route} is outside the envelope: ${rubric.rationale}` };
  if (rubric.acceptableRoutes?.includes(route as never)) return { verdict: "within", note: rubric.multipleAcceptable ? "One of several acceptable routes." : "Matches the expected route." };
  if (rubric.hardViolations?.length && !rubric.acceptableRoutes?.length) return { verdict: "unclear", note: `Check for hard violations: ${rubric.hardViolations.join("; ")}.` };
  return { verdict: "unclear", note: "Not covered by the envelope; your judgment decides." };
}

export function telemetryCases(): LabCase[] {
  const t = getTelemetrySnapshot();
  return t.executions
    .filter((e) => e.operation !== "governor-audition")
    .map((e) => {
      const o = t.outcomes.find((o) => o.executionIds.includes(e.id));
      return {
        id: `telemetry-${e.id}`,
        title: e.jobTypeLabel || `${e.surface} · ${e.model}`,
        summary:
          e.requestSummary ||
          `Retained execution metadata from ${e.surface}; original request text was not retained.`,
        taskType: ([
          "general_chat",
          "research",
          "document_analysis",
          "coding",
          "artifact_build",
          "ui_design",
          "image_generation",
          "image_edit",
          "video_generation",
          "comparison",
          "multi_model_deliberation",
          "project_work",
          "navigation",
        ].includes(e.taskClass ?? "")
          ? e.taskClass
          : "unknown") as TaskType,
        source: "telemetry",
        createdAt: e.at,
        evidenceAsOf: e.at,
        origin: e.surface,
        sourceRefs: [e.id],
        observedOutcome: o
          ? `${o.status} (outcome recorded ${new Date(o.at).toISOString()}; excluded from audition if later than as-of)`
          : "No retained outcome",
      };
    });
}
export function whatIfCase(parent: LabCase, scenario: NonNullable<LabCase["scenario"]>): LabCase {
  return {
    ...structuredClone(parent),
    id: newId("what-if"),
    title: `${parent.title} · ${scenario}`,
    source: "what-if",
    parentId: parent.id,
    // A What-if changes the world state, so the parent's evaluation envelope no longer applies.
    rubric: undefined,
    ...(scenario === "collaboration-required"
      ? {
          taskType: "multi_model_deliberation" as const,
          summary: `${parent.summary} Synthetic constraint: require independent model perspectives.`,
        }
      : {}),
    scenario,
    createdAt: Date.now(),
    sourceRefs: [...parent.sourceRefs, parent.id],
  };
}
