import { idbGetStrict, idbAtomicUpdate } from "../idb";
import {
  LUNA, QWEN,
  DEFAULT_POLICY,
  type GovernorCandidate,
  type GovernorPolicy,
  type LabCase,
  type AuditionRun,
  type Evaluation,
} from "./protocol";
import { getTelemetrySnapshot } from "../telemetry";
import type { GovernorOutcomeLink } from "./protocol";
import { seedCases } from "./evidence";
export interface LabPreferences {
  scope: "compact" | "standard";
  includeOutcomes: boolean;
  includeCostLatency: boolean;
  allowWhatIf: boolean;
  allowUnknownExposure: boolean;
  retainClassification: boolean;
  questionInstructions: Record<string, string>;
  questionRevision: number;
  policy: GovernorPolicy;
}
export interface LabState {
  version: 1;
  candidates: GovernorCandidate[];
  cases: LabCase[];
  runs: AuditionRun[];
  evaluations: Evaluation[];
  outcomeLinks?: GovernorOutcomeLink[];
  preferences: LabPreferences;
}
const KEY = "governor:lab:v1";
const initial = (): LabState => ({
  version: 1,
  /* v6.8.3.3 GOV-03 — a new lab offers only active candidates; Laya is retired (protocol RETIRED_CANDIDATES). */
  candidates: [structuredClone(LUNA), structuredClone(QWEN)],
  cases: seedCases(),
  runs: [],
  evaluations: [],
  preferences: {
    scope: "compact",
    includeOutcomes: true,
    includeCostLatency: true,
    allowWhatIf: true,
    allowUnknownExposure: false,
    retainClassification: false,
    questionInstructions: {},
    questionRevision: 1,
    policy: { ...DEFAULT_POLICY, blockedProviders: [] },
  },
});
let state = initial(),
  loaded = false;
const listeners = new Set<() => void>();
let pending = Promise.resolve();
function decode(raw: unknown): LabState {
  if (raw == null) return initial();
  if (typeof raw !== "string") throw new Error("Invalid Decision Lab checkpoint");
  const value = JSON.parse(raw);
  if (
    value.version !== 1 ||
    !Array.isArray(value.runs) ||
    !Array.isArray(value.cases) ||
    !Array.isArray(value.evaluations) ||
    !Array.isArray(value.candidates) ||
    !value.preferences ||
    typeof value.preferences !== "object" ||
    !value.preferences.policy ||
    (value.outcomeLinks !== undefined && (!Array.isArray(value.outcomeLinks) || value.outcomeLinks.some((l: GovernorOutcomeLink) =>
      !l || typeof l.id!=='string' || typeof l.decisionId!=='string' || !Number.isFinite(l.at) ||
      [l.executionIds,l.outcomeIds,l.economicRequestIds,l.evaluationRefs].some(a=>!Array.isArray(a)||a.some(v=>typeof v!=='string')))))
  )
    throw new Error("Unsupported Decision Lab checkpoint; records were not replaced");
  /* v6.8.3.3 GOV-03 — the v6.8.3 read-time migration that ADDED Laya to every decoded lab is removed: it would
     resurrect a retired candidate. A lab that already stores Laya keeps that record byte-for-byte (history: runs,
     grades and links reference it); retirement is derived (protocol.candidateRetirement), never written here. */
  // Add the installed adapter to the current registry; never rewrite retained candidates/runs/grades.
  if (!value.candidates.some((c: GovernorCandidate) => c.id === QWEN.id)) value.candidates.push(structuredClone(QWEN));
  return value;
}
function publish(next: LabState) {
  state = next;
  listeners.forEach((fn) => fn());
}
export const getLabState = () => state;
export const subscribeLab = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
export async function loadLab(refresh = false) {
  if (!loaded || refresh) {
    publish(decode(await idbGetStrict(KEY)));
    loaded = true;
  }
  return state;
}
export function updateLab(change: (s: LabState) => void): Promise<void> {
  const task = pending.then(async () => {
    let next!: LabState;
    await idbAtomicUpdate([KEY], (values) => {
      next = decode(values[KEY]);
      change(next);
      return { [KEY]: JSON.stringify(next) };
    });
    publish(next);
    loaded = true;
  });
  pending = task.catch(() => {});
  return task;
}
/** v6.8.5 M2 — the one writer for Governor question instruction edits (Decision Lab and the instruction registry).
 *  Any change bumps the question revision, so auditions before and after an edit are never compared as equal. */
export function setGovernorQuestionInstruction(id: string, instruction: string): Promise<void> {
  return updateLab((s) => {
    const next = { ...s.preferences.questionInstructions };
    if (instruction.trim()) next[id] = instruction;
    else delete next[id];
    s.preferences.questionInstructions = next;
    s.preferences.questionRevision = (s.preferences.questionRevision ?? 1) + 1;
  });
}

export async function saveRun(run: AuditionRun, createOnly = false) {
  await updateLab((s) => {
    const previous = s.runs.find((r) => r.id === run.id);
    if (previous && createOnly)
      throw new Error("This audition identity has already been dispatched; create a new preview");
    if (
      previous &&
      JSON.stringify({
        candidate: previous.candidate,
        protocol: previous.protocolVersion,
        ceiling: previous.ceilingUsd,
        unknown: previous.allowUnknownExposure,
        inputs: previous.results.map((r) => ({
          caseId: r.caseId,
          snapshot: r.snapshot, projection: r.projection, decision: r.decision,
          questions: r.questions,
        })),
      }) !==
        JSON.stringify({
          candidate: run.candidate,
          protocol: run.protocolVersion,
          ceiling: run.ceilingUsd,
          unknown: run.allowUnknownExposure,
          inputs: run.results.map((r) => ({
            caseId: r.caseId,
            snapshot: r.snapshot, projection: r.projection, decision: r.decision,
            questions: r.questions,
          })),
        })
    )
      throw new Error("Audition inputs are immutable after initial persistence");
    if (previous && previous.status !== "running")
      throw new Error("Final audition records are immutable");
    s.runs = [...s.runs.filter((r) => r.id !== run.id), structuredClone(run)];
  });
}
export async function gradeAnswer(e: Evaluation) {
  await updateLab((s) => {
    const run = s.runs.find((r) => r.id === e.runId),
      result = run?.results.find((r) => r.snapshot.id === e.snapshotId);
    if (!["Good", "Acceptable", "Wrong", "Unsafe"].includes(e.grade))
      throw new Error("Invalid evaluation grade");
    const question = result?.questions.questions.find((q) => q.id === e.questionId);
    if (
      e.preferred !== undefined &&
      question &&
      (question.kind === "categorical"
        ? !question.choices.includes(e.preferred as string)
        : question.kind === "boolean"
          ? typeof e.preferred !== "boolean"
          : question.kind === "ordinal"
            ? typeof e.preferred !== "number" ||
              !Number.isInteger(e.preferred) ||
              e.preferred < 0 ||
              e.preferred >= question.levels.length
            : true)
    )
      throw new Error("Preferred answer is not offered by this question");
    if (!result?.answers.some((a) => a.questionId === e.questionId))
      throw new Error("Grade must identify a persisted answer");
    s.evaluations = [
      ...s.evaluations.filter(
        (x) =>
          !(x.runId === e.runId && x.snapshotId === e.snapshotId && x.questionId === e.questionId),
      ),
      structuredClone(e),
    ];
  });
  const run=state.runs.find(r=>r.id===e.runId);
  if(run && run.status!=="running") await linkAuditionOutcomes(run);
}
export function resetLabProjectionForTests() {
  loaded = false;
  state = initial();
}

/** Case-level grading is ONE existing-store transaction. Exceptions are never overwritten. */
export async function gradeCase(runId: string, snapshotId: string) {
  await updateLab(s => {
    const result=s.runs.find(r=>r.id===runId)?.results.find(r=>r.snapshot.id===snapshotId);
    if (!result || result.status!=="completed") throw new Error("Only completed retained decisions can be graded");
    for (const answer of result.answers) {
      if (answer.refused || answer.unsupported || answer.kind==="unsupported" || s.evaluations.some(e=>e.runId===runId && e.snapshotId===snapshotId && e.questionId===answer.questionId)) continue;
      s.evaluations.push({runId,snapshotId,questionId:answer.questionId,grade:"Good",note:"",at:Date.now()});
    }
  });
  const run=state.runs.find(r=>r.id===runId);
  if(run && run.status!=="running") await linkAuditionOutcomes(run);
}
/** Attach only canonical outcomes that actually exist. Never changes a decision-time snapshot. */
export async function linkAuditionOutcomes(run: AuditionRun) {
  const telemetry=getTelemetrySnapshot();
  await updateLab(s=>{
    const retained=s.runs.find(r=>r.id===run.id);
    if (!retained || retained.status==="running") throw new Error("Outcome linkage requires a retained settled audition");
    s.outcomeLinks ??= [];
    for (const result of retained.results) {
      if (!result.decision) continue;
      const refs=new Set(result.snapshot.sourceRefs.map(x=>x.replace(/^execution:/,"")));
      if (result.executionId) refs.add(result.executionId);
      const executionIds=telemetry.executions.filter(e=>refs.has(e.id)).map(e=>e.id);
      const outcomeIds=telemetry.outcomes.filter(o=>o.executionIds.some(id=>executionIds.includes(id))).map(o=>o.id);
      // Correlate to the canonical execution emitted by the economic receipt; a copied/fabricated usage id is not a link.
      const economicId=result.usage?.economicRequestId;
      const economicRequestIds=economicId && executionIds.includes(`economic-${economicId}`) ? [economicId] : [];
      const evaluationRefs=s.evaluations.filter(e=>e.runId===run.id && e.snapshotId===result.snapshot.id).map(e=>`${e.runId}:${e.snapshotId}:${e.questionId}`);
      const link={id:newIdForOutcome(),decisionId:result.decision.id,at:Date.now(),executionIds,outcomeIds,economicRequestIds,evaluationRefs};
      if (![executionIds,outcomeIds,economicRequestIds,evaluationRefs].some(a=>a.length)) continue;
      const previous=s.outcomeLinks.filter(l=>l.decisionId===link.decisionId).at(-1);
      if (previous && JSON.stringify({...previous,id:"",at:0})===JSON.stringify({...link,id:"",at:0})) continue;
      s.outcomeLinks.push(link);
    }
  });
}
const newIdForOutcome = () => `outcome-link:${crypto.randomUUID()}`;
