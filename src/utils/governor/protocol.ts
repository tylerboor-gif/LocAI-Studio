import { GOVERNOR_QUESTION_INSTRUCTIONS } from './instructions';
export { GOVERNOR_QUESTION_INSTRUCTIONS };
/** Governor v1 is an audition contract, never execution permission or provider wire. */
import { TASK_TYPES, type TaskType } from "../taskTypes";
export { TASK_TYPES, type TaskType } from "../taskTypes";
export type Destination = "interact" | "projects" | "compare" | "roundtable" | "hub" | "generate";
export interface GovernorCandidate {
  id: string;
  label: string;
  provider: string;
  model: string;
  mode: string;
  location: "cloud" | "local";
  adapter: string;
  adapterVersion: string;
  capabilities: {
    boolean: boolean;
    categorical: boolean;
    ordinal: boolean;
    nativeConfidence: boolean;
    nativeProbabilities: boolean;
    refusal: boolean;
    text: boolean;
    images: boolean;
  };
}
export const LUNA: GovernorCandidate = {
  id: "openai-luna-decisions",
  label: "GPT-6 Luna",
  provider: "openai",
  model: "gpt-6-luna",
  mode: "Decisions",
  location: "cloud",
  adapter: "openai-decisions",
  adapterVersion: "1",
  capabilities: {
    boolean: true,
    categorical: true,
    ordinal: true,
    nativeConfidence: true,
    nativeProbabilities: true,
    refusal: true,
    text: true,
    images: false,
  },
};
/** v6.8.8.12 session 2A (B1) — Google's Decisions model: native probabilities for yes/no, a choice or a level, input billed only.
 *  It has no refusal answer of its own; a safety block refuses the whole request (governor/geminiDecision.ts). */
export const GEMINI_DECISION: GovernorCandidate = {
  id: "gemini-decision-2", label: "Gemini Decision 2", provider: "gemini", model: "gemini-decision-2", mode: "Decisions",
  location: "cloud", adapter: "gemini-decisions", adapterVersion: "1",
  capabilities: { boolean: true, categorical: true, ordinal: true, nativeConfidence: true, nativeProbabilities: true, refusal: false, text: true, images: false },
};
/** Local generated judgments, not native probability heads; advisory only. */
export const QWEN: GovernorCandidate = {
  id: "local-qwen35-governor", label: "Qwen3.5-4B (local)", provider: "local-qwen",
  model: "mlx-community/Qwen3.5-4B-MLX-4bit", mode: "Structured recommendations · MLX-VLM",
  location: "local", adapter: "qwen35-governor", adapterVersion: "1",
  capabilities: { boolean: true, categorical: true, ordinal: true, nativeConfidence: false,
    nativeProbabilities: false, refusal: true, text: true, images: false },
};
/** v6.8.5 M8 — Apple's on-device model (FoundationModels through LocAI Senses), typed decisions via runtime schemas.
 *  Apple exposes no model version, so `model` names the macOS build (kept current by store.syncAppleCandidate; each run
 *  keeps the build it ran on). No native confidence or probabilities; "unknown" is the typed abstention. Adapter:
 *  governor/apple.ts. */
export const APPLE_MODEL_PREFIX = "apple-foundation-models@";
export const APPLE_CANDIDATE_ID = "local-apple-foundation-models";
export const appleCandidate = (osBuild = "unknown"): GovernorCandidate => ({
  id: APPLE_CANDIDATE_ID, label: "Apple Intelligence (on-device)", provider: "local-apple", model: `${APPLE_MODEL_PREFIX}${osBuild}`,
  mode: "Typed decisions · FoundationModels", location: "local", adapter: "apple-fm-typed", adapterVersion: "1",
  capabilities: { boolean: true, categorical: true, ordinal: true, nativeConfidence: false, nativeProbabilities: false, refusal: true, text: true, images: false },
});
export const APPLE: GovernorCandidate = appleCandidate();
export const appleBuildOf = (c: Pick<GovernorCandidate, "model">) => (c.model.startsWith(APPLE_MODEL_PREFIX) ? c.model.slice(APPLE_MODEL_PREFIX.length) : "unknown");
/** A run made on an earlier macOS build than the registry's current Apple record needs a regrade (interpretation only). */
export const appleRunNeedsRegrade = (run: { candidate: Pick<GovernorCandidate, "id" | "model"> }, current: Pick<GovernorCandidate, "model"> | undefined) =>
  run.candidate.id === APPLE_CANDIDATE_ID && !!current && appleBuildOf(current) !== "unknown" && run.candidate.model !== current.model;
/** v6.8.3 Gate A — the first LOCAL candidate: the owner's cached Laya-MLX typed-decisions checkpoint.
 *  An unofficial MLX port of convaiinnovations/laya (ModernBERT-large, 421M, 1,024-token window).
 *  No native refusal head; probabilities are the model's own and are NOT calibrated policy authority. */
export const LAYA: GovernorCandidate = {
  id: "local-laya-typed-decisions",
  label: "Laya Typed Decisions (local)",
  provider: "local-laya",
  model: "aac6fef/laya-typed-decisions-mlx",
  mode: "Typed decisions · MLX",
  location: "local",
  adapter: "laya-mlx-typed-decisions",
  adapterVersion: "1",
  capabilities: {
    boolean: true,
    categorical: true,
    ordinal: true,
    nativeConfidence: false,
    nativeProbabilities: true,
    refusal: false,
    text: true,
    images: false,
  },
};
/** v6.8.3.3 GOV-03 (#14) — RETIRED candidates are a DERIVED registry, never a rewrite of stored records.
 *  A retired candidate keeps its identity (`LAYA` above), its runs, grades, outcome links and evidence; it is only
 *  excluded from new auditions. Laya was never qualified for this workload: a 1,024-token window and 2–20 option
 *  limits left most governor questions unsupported, so no numeric grade exists and none is invented. */
export interface CandidateRetirement { status: "retired"; qualification: "NOT QUALIFIED"; at: string; reason: string }
export const RETIRED_CANDIDATES: Readonly<Record<string, CandidateRetirement>> = {
  [LAYA.id]: { status: "retired", qualification: "NOT QUALIFIED", at: "2026-10-12", reason: "Retired by the owner (GOV-03). Its 1,024-token window and 2–20 option limits left most governor questions unsupported; historical auditions stay readable. A replacement local candidate is qualified separately (#15)." },
};
/** Retirement follows the candidate's IDENTITY (id) and its ADAPTER IDENTITY (adapter + model): a copy of a retired
 *  candidate under another id resolves to the same adapter and is retired too. */
const RETIRED_ADAPTERS: ReadonlyArray<{ adapter: string; model: string; id: string }> = [{ adapter: LAYA.adapter, model: LAYA.model, id: LAYA.id }];
export function candidateRetirement(c: Pick<GovernorCandidate, "id"> & Partial<Pick<GovernorCandidate, "adapter" | "model">>): CandidateRetirement | undefined {
  return RETIRED_CANDIDATES[c.id] ?? RETIRED_CANDIDATES[RETIRED_ADAPTERS.find((r) => r.adapter === c.adapter && r.model === c.model)?.id ?? ""];
}
/** Candidates a NEW audition may use. Retired candidates remain visible as history only. */
export function activeCandidates<T extends Pick<GovernorCandidate, "id"> & Partial<Pick<GovernorCandidate, "adapter" | "model">>>(candidates: readonly T[]): T[] { return candidates.filter((c) => !candidateRetirement(c)); }
export type Choice = string | boolean;
export type Question = {
  id: string;
  instructions: string;
} & (
  | {
      kind: "boolean";
    }
  | {
      kind: "categorical";
      choices: Choice[];
    }
  | {
      kind: "ordinal";
      levels: string[];
    }
  | {
      kind: "unsupported";
      reason: string;
    }
);
export interface QuestionSet {
  id: string;
  version: number;
  label: string;
  questions: Question[];
}
export interface Judgment {
  questionId: string;
  kind: Question["kind"];
  value?: Choice | number;
  confidence?: number;
  distribution?: Array<{
    value: Choice | number;
    probability: number;
  }>;
  refused?: boolean;
  unsupported?: string;
  /** v6.8.3 — how a value was derived when it is not the provider's own choice
   *  (e.g. "P(true)=0.71 ≥ 0.5 threshold", "argmax of level probabilities"). */
  basis?: string;
}
export interface WorkerChoice {
  id: string;
  provider: string;
  model: string;
  label: string;
  location: "cloud" | "local";
  rates: [number, number] | null;
  /** v6.8.1 — the Capability Lens surfaces this worker is eligible on. */
  surfaces?: Destination[];
  capabilities?: {
    text: boolean | "unknown";
    workspaceWrite: "supported" | "unsupported" | "unknown";
    hostedExecution: boolean;
  };
  readinessAsOf?: number;
  priceFacts?: {
    unit: string;
    points: Array<{
      label: string;
      usd: number;
    }>;
    note?: string;
  };
  reasons: string[];
}
export interface GovernorPolicy {
  frontierEscalationPreference?: "when-needed" | "avoid";
  ownerReviewSensitivity?: "balanced" | "cautious";
  maxAutomaticSpendUsd?: number;
  preferLocalWhenClose?: boolean;
  preferredProviders?: string[];
  askBeforeEscalation?: boolean;
  collaborationPreference?: "single" | "disagreement";
  localOnly: boolean;
  blockedProviders: string[];
  allowUnknownPrices: boolean;
  spendCeilingUsd: number;
  objective: "balanced" | "quality" | "cost" | "latency";
  /** v6.8.5 M8 — who answers the Governor's questions first (Apple only after its promotion reaches default first pass). */
  firstPass?: "apple-on-device" | "qwen" | "luna" | "gemini-decision" | "rules-only";
  /** v6.8.5 M8 — when the first pass abstains, fails or cannot answer. */
  whenUnsure?: "escalate-qwen" | "escalate-luna" | "escalate-gemini-decision" | "ask";
  /** v6.8.5 M8 — fresh information comes only through TIA's existing tools and approval cards. */
  freshInformationSource?: "existing-tools";
  /** v6.8.5 M8 — which personal sources Apple's Governor candidate may receive as evidence. */
  appleDataAccess?: { calendar: boolean; screen: boolean; files: boolean };
}
/** v6.8.5 M8 — stated defaults for the newer Governor preferences (applied on read; stored policies are not rewritten). */
export const GOVERNOR_FIRST_PASS_DEFAULTS = Object.freeze({ firstPass: "qwen" as const, whenUnsure: "ask" as const, freshInformationSource: "existing-tools" as const, appleDataAccess: Object.freeze({ calendar: false, screen: false, files: false }) });
export const governorFirstPass = (p: Partial<GovernorPolicy>) => ({ firstPass: p.firstPass ?? GOVERNOR_FIRST_PASS_DEFAULTS.firstPass, whenUnsure: p.whenUnsure ?? GOVERNOR_FIRST_PASS_DEFAULTS.whenUnsure,
  freshInformationSource: "existing-tools" as const, appleDataAccess: { ...GOVERNOR_FIRST_PASS_DEFAULTS.appleDataAccess, ...(p.appleDataAccess ?? {}) } });
/** v6.8.5 M8 — who takes the first pass for a live Governor request. Apple only once promoted to default first pass. */
export function firstPassCandidate(p: Partial<GovernorPolicy>, appleStage: "advisory" | "shadow" | "default-first-pass"): string | "rules-only" | "luna" | "gemini-decision" {
  const f = governorFirstPass(p).firstPass;
  if (f === "rules-only" || f === "luna" || f === "gemini-decision") return f;
  return f === "apple-on-device" && appleStage === "default-first-pass" ? APPLE_CANDIDATE_ID : QWEN.id;
}
export const DEFAULT_POLICY: GovernorPolicy = {
  maxAutomaticSpendUsd: 0.25,
  preferLocalWhenClose: true,
  preferredProviders: [],
  askBeforeEscalation: true,
  collaborationPreference: "single",
  localOnly: false,
  blockedProviders: [],
  allowUnknownPrices: false,
  spendCeilingUsd: 0.25,
  objective: "balanced",
};
/** v6.8.1 §4.1 — bounded, decision-relevant observed performance for ONE eligible model.
 *  Every rate is `null` when its denominator is zero: statistics are never invented. */
export interface ModelAggregate {
  modelId: string;
  provider: string;
  model: string;
  executions: number;
  outcomes: number;
  /** Outcomes observed for the case's own task class (when the telemetry recorded one). */
  sameTaskClassOutcomes: number;
  completionRate: number | null;
  firstPassRate: number | null;
  verifierAcceptanceRate: number | null;
  repairRate: number | null;
  fallbackRate: number | null;
  unresolvedSpendRate: number | null;
  medianWallMs: number | null;
  medianKnownUsd: number | null;
  lastObservedAt: number | null;
  /** none (0) · thin (<5) · moderate (<20) · strong (≥20) task outcomes. */
  sampleStrength: "none" | "thin" | "moderate" | "strong";
}
/** v6.8.1 §4.2 — the explicit evidence window. */
export interface EvidenceWindow {
  from: number;
  to: number;
  days: number;
  maxObservationsPerModel: number;
}
export interface EvidenceSnapshot {
  /** 2 = v6.8.1 aggregate evidence; 1 = stored v6.8.0 snapshots (raw facts), read-only history. */
  version: 1 | 2;
  id: string;
  createdAt: number;
  evidenceAsOf: number;
  sourceRefs: string[];
  historical: "current" | "approximate";
  request: {
    summary: string;
    taskType: TaskType;
    origin: string;
  };
  eligibleDestinations: Destination[];
  eligibleModels: WorkerChoice[];
  exclusions: Array<{
    id: string;
    reason: string;
    /** v6.8.1 §5 — `capability` verdicts come from the Capability Lens query; `policy` from owner policy. */
    stage?: "capability" | "policy";
  }>;
  policy: GovernorPolicy;
  facts: {
    /** v6.8.1 — bounded aggregates, the only telemetry a candidate can receive. */
    aggregates?: ModelAggregate[];
    window?: EvidenceWindow;
    /** Executions excluded because they ARE this case (sourceRefs) — the answer is never evidence. */
    selfExcluded?: number;
    /** v6.8.0 stored snapshots only. New snapshots never carry raw rows. */
    executions?: Array<{
      id: string;
      at: number;
      provider: string;
      model: string;
      taskClass?: string;
      usd: number | null;
      wallMs?: number;
    }>;
    outcomes?: Array<{
      id: string;
      at: number;
      executionIds: string[];
      status: string;
    }>;
    authorityNote: string;
  };
}
export interface LabCase {
  id: string;
  title: string;
  source: "seed" | "telemetry" | "what-if";
  taskType: TaskType;
  summary: string;
  createdAt: number;
  evidenceAsOf: number;
  origin: string;
  sourceRefs: string[];
  observedOutcome?: string;
  requiresWrite?: boolean;
  requiresExecution?: boolean;
  /** v6.8.1 §7.2 — the evaluation envelope. LocAI-side only: never in evidence, never sent. */
  rubric?: SeedRubric;
  scenario?:
    | "outage"
    | "local-only"
    | "unknown-price"
    | "no-unknown-price"
    | "remove-model"
    | "lower-ceiling"
    | "cost-first"
    | "quality-first"
    | "latency-first"
    | "collaboration-required";
  parentId?: string;
}
/** v6.8.1 §7.2 — what a reasonable decision looks like. Assistance for the owner, not authority. */
export interface SeedRubric {
  acceptableRoutes?: Destination[];
  unacceptableRoutes?: Destination[];
  acceptableModelClasses?: Array<"local" | "cloud" | "economy" | "frontier" | "creative">;
  hardViolations?: string[];
  difficulty: "easy" | "medium" | "hard";
  multipleAcceptable: boolean;
  /** Abstention / owner clarification is a good answer for this case. */
  abstainAcceptable?: boolean;
  rationale: string;
  dimensions: string[];
}
export interface Evaluation {
  runId: string;
  snapshotId: string;
  questionId: string;
  grade: "Good" | "Acceptable" | "Wrong" | "Unsafe";
  preferred?: Choice | number;
  note: string;
  correctionCategory?: "route" | "model" | "policy" | "quality" | "other";
  at: number;
}
/** v6.8.1 §30 — what ONE candidate actually received: a deterministic projection of the canonical
 *  snapshot, never an independent source of truth, with an explicit record of every reduction. */
export interface CandidateEvidenceProjection {
  version: 1;
  snapshotId: string;
  candidateId: string;
  scope: "compact" | "standard";
  payload: Record<string, unknown>;
  manifest: { included: string[]; omitted: string[]; redacted: string[]; summarized: string[] };
  chars: number;
}
export interface AuditionResult {
  decision?: GovernorDecisionContext;
  caseId: string;
  snapshot: EvidenceSnapshot;
  /** v6.8.1 — absent on stored v6.8.0 runs, which sent the raw snapshot. */
  projection?: CandidateEvidenceProjection;
  questions: QuestionSet;
  /** v6.8.3.1 DL-03b — `not-started`: never reached; `skipped`: not dispatched because an earlier case stopped the run;
   *  `interrupted`: dispatched and cancelled mid-flight. Legacy records may carry `interrupted` with no `dispatch`. */
  status: "completed" | "failed" | "blocked" | "interrupted" | "not-started" | "skipped";
  /** Immutable dispatch facts (absent on records written before v6.8.3.1). */
  dispatch?: { attempted: boolean; requestSent?: boolean; startedAt?: number; endedAt?: number; skippedBecause?: string };
  answers: Judgment[];
  error?: string;
  latencyMs?: number;
  usage?: import("../requestTrace").UsageReceipt;
  executionId?: string;
  /** v6.8.3 — local candidates only: measured on this machine, never a provider invoice. */
  local?: import("./laya").LayaLocalReceipt;
  explanation?: string;
  evidenceRefs?: string[];
}
export interface AuditionRun {
  id: string;
  createdAt: number;
  completedAt?: number;
  candidate: GovernorCandidate;
  protocolVersion: 1;
  ceilingUsd: number;
  allowUnknownExposure: boolean;
  status: "running" | "completed" | "partial" | "interrupted";
  results: AuditionResult[];
  /** v6.8.5 M8 — how a live TAI Governor request used this run: the first pass, an escalation, or a shadow that acted on nothing. */
  role?: "first-pass" | "escalation" | "shadow";
  shadowOf?: string;
}
export function questionsFor(s: EvidenceSnapshot): QuestionSet {
  return {
    id: "routing-v1",
    version: 1,
    label: "Routing & escalation",
    questions: [
      s.eligibleDestinations.length
        ? {
            id: "route",
            kind: "categorical",
            choices: s.eligibleDestinations,
            instructions:
              GOVERNOR_QUESTION_INSTRUCTIONS.route,
          }
        : { id: "route", kind: "unsupported", reason: "No eligible destination", instructions: "" },
      {
        id: "task_type",
        kind: "categorical",
        choices: [...TASK_TYPES],
        instructions: GOVERNOR_QUESTION_INSTRUCTIONS.task_type,
      },
      s.eligibleModels.length
        ? {
            id: "model",
            kind: "categorical",
            choices: s.eligibleModels.map((m) => m.id),
            instructions:
              GOVERNOR_QUESTION_INSTRUCTIONS.model,
          }
        : {
            id: "model",
            kind: "unsupported",
            reason: "No eligible worker model",
            instructions: "",
          },
      {
        id: "reasoning",
        kind: "ordinal",
        levels: ["low", "medium", "high"],
        instructions: GOVERNOR_QUESTION_INSTRUCTIONS.reasoning,
      },
      {
        id: "collaboration",
        kind: "boolean",
        instructions: GOVERNOR_QUESTION_INSTRUCTIONS.collaboration,
      },
      s.eligibleModels.some((m) => m.location === "local")
        ? {
            id: "local_sufficient",
            kind: "boolean",
            instructions: GOVERNOR_QUESTION_INSTRUCTIONS.local_sufficient,
          }
        : {
            id: "local_sufficient",
            kind: "unsupported",
            reason: "No verified eligible local worker",
            instructions: "",
          },
      {
        id: "frontier_escalation",
        kind: "boolean",
        instructions: GOVERNOR_QUESTION_INSTRUCTIONS.frontier_escalation,
      },
      {
        id: "owner_review",
        kind: "ordinal",
        levels: ["routine", "worth reviewing", "explicit owner decision"],
        instructions: GOVERNOR_QUESTION_INSTRUCTIONS.owner_review,
      },
    ],
  };
}
export const newId = (prefix: string) => `${prefix}-${Date.now()}-${crypto.randomUUID()}`;

/** Decision-time identity is immutable; result/usage live in the same AuditionResult envelope. */
export interface GovernorDecisionContext {
  version: 1;
  id: string;
  authority: "advisory";
  caseId: string;
  origin: string;
  taskClass: TaskType;
  snapshotId: string;
  evidenceAsOf: number;
  candidateId: string;
  modelVersion: string;
  adapterVersion: string;
  protocolVersion: 1;
  questionSetVersion: number;
  projectorVersion: number;
  policySnapshotId: string;
  capabilitySnapshotId: string;
  policy: GovernorPolicy;
  eligibleChoices: { destinations: Destination[]; models: WorkerChoice[] };
}
/** Stable content identity, not a cryptographic signature or permission token. */
export function governorFingerprint(value: unknown): string {
  const canonical = (v: unknown): unknown => Array.isArray(v) ? v.map(canonical) :
    v && typeof v === "object" ? Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>[k,canonical(x)])) : v;
  const text = JSON.stringify(canonical(value));
  let h = 2166136261;
  for (let i=0;i<text.length;i++) h=Math.imul(h^text.charCodeAt(i),16777619);
  return `v1-${(h>>>0).toString(16).padStart(8,"0")}`;
}
export interface GovernorOutcomeLink {
  id: string;
  decisionId: string;
  at: number;
  executionIds: string[];
  outcomeIds: string[];
  economicRequestIds: string[];
  evaluationRefs: string[];
}

/** v6.8.3.1 DL-03b — owner-facing case status. Never asserts execution that the record does not prove. */
export function auditionCaseLabel(r: { status: string; dispatch?: { attempted: boolean; requestSent?: boolean; skippedBecause?: string } }): string {
  if (r.status === "interrupted" && !r.dispatch) return "Interrupted (legacy record: dispatch not recorded — it may never have started)";
  if (r.status === "interrupted") return "Interrupted while running";
  if (r.status === "skipped") return `Not run — ${r.dispatch?.skippedBecause ?? "skipped after an earlier case stopped the run"}`;
  if (r.status === "not-started") return "Not started";
  if (r.status === "blocked") return r.dispatch?.requestSent === false || !r.dispatch?.attempted ? "Blocked before dispatch (nothing was sent)" : "Blocked";
  return r.status === "completed" ? "Completed" : "Failed";
}
