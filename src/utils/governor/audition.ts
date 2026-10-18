import { emitTestLabEvent } from "../testLab/events";
import {
  governorFingerprint,
  newId,
  LUNA,
  candidateRetirement,
  questionsFor,
  type LabCase,
  type AuditionRun,
  type AuditionResult,
} from "./protocol";
import { materializeEvidence, type EvidenceContext } from "./evidence";
import { projectEvidenceForCandidate } from "./projection";
import { getLabState, saveRun, loadLab, linkAuditionOutcomes } from "./store";
import { adapterFor } from "./adapter";
/** A stored v6.8.0 preview has no projection; it must be previewed again, never sent raw. */
export function requireProjection(r: AuditionResult) {
  if (!r.projection) throw new Error("This preview predates candidate evidence projection; create a new preview");
  return r.projection;
}
/** Preview freezes the exact payload. No asynchronous authority reads after approval. */
export function previewAudition(
  cases: LabCase[],
  context: EvidenceContext,
  candidateId = LUNA.id,
): AuditionRun {
  const state = getLabState(),
    prefs = state.preferences;
  const candidate = state.candidates.find((c) => c.id === candidateId);
  if (!candidate) throw new Error("Candidate configuration is missing");
  /* v6.8.3.3 GOV-03 — a retired candidate is history only; it is never previewed for a new audition. */
  if (candidateRetirement(candidate)) throw new Error(`${candidate.label} is retired (${candidateRetirement(candidate)!.qualification}); choose an active candidate.`);
  adapterFor(candidate);
  const runId = newId("audition");
  return JSON.parse(
    JSON.stringify({
      id: runId,
      createdAt: Date.now(),
      candidate: structuredClone(candidate),
      protocolVersion: 1,
      ceilingUsd: Math.min(
        prefs.policy.spendCeilingUsd,
        prefs.policy.maxAutomaticSpendUsd ?? Infinity,
      ),
      allowUnknownExposure: prefs.allowUnknownExposure,
      status: "running",
      results: cases.map((c) => {
        const snapshot = materializeEvidence(c, context);
        /* v6.8.1 §30 — the candidate receives a recorded projection, never the raw snapshot. */
        const projection = projectEvidenceForCandidate(snapshot, candidate, {
          scope: prefs.scope === "compact" ? "compact" : "standard",
          includeOutcomes: !!prefs.includeOutcomes,
          includeCostLatency: !!prefs.includeCostLatency,
        });
        const questions = questionsFor(snapshot);
        questions.version = prefs.questionRevision;
        questions.questions = questions.questions.map((q) =>
          q.kind !== "unsupported" && !candidate.capabilities[q.kind]
            ? {
                id: q.id,
                kind: "unsupported",
                instructions: q.instructions,
                reason: "Candidate does not natively support this judgment kind",
              }
            : { ...q, instructions: prefs.questionInstructions?.[q.id] ?? q.instructions },
        );
        const eligibleChoices = { destinations: snapshot.eligibleDestinations, models: snapshot.eligibleModels };
        const decision = {
          version: 1, id: `${runId}:${snapshot.id}`, authority: "advisory", caseId: c.id,
          origin: c.origin, taskClass: c.taskType, snapshotId: snapshot.id, evidenceAsOf: snapshot.evidenceAsOf,
          candidateId: candidate.id, modelVersion: candidate.model, adapterVersion: candidate.adapterVersion,
          protocolVersion: 1, questionSetVersion: questions.version, projectorVersion: projection.version,
          policySnapshotId: governorFingerprint(snapshot.policy), policy: structuredClone(snapshot.policy),
          capabilitySnapshotId: governorFingerprint({ eligibleChoices, exclusions: snapshot.exclusions }),
          eligibleChoices: structuredClone(eligibleChoices),
        };
        return { caseId: c.id, snapshot, projection, questions, decision, status: "not-started", answers: [], dispatch: { attempted: false } };
      }),
    }),
  );
}
/** v6.8.5 Gate D — before execution, which cases this candidate can answer at all. A case with no answerable question
 *  (for Apple: its evidence and questions exceed the on-device context budget) is left out of the preview with its
 *  measurement, instead of failing at dispatch and stopping every later case. Evidence is never shortened to fit. */
export interface ExcludedCase { caseId: string; evidenceChars: number; questions: number; reason: string }
export function withoutUnanswerableCases(preview: AuditionRun): { preview: AuditionRun | null; excluded: ExcludedCase[] } {
  const adapter = adapterFor(preview.candidate), excluded: ExcludedCase[] = [];
  const kept = preview.results.filter((r) => {
    const projection = requireProjection(r), a = adapter.answerable(projection, r.questions);
    if (a.answerable.length) return true;
    excluded.push({ caseId: r.caseId, evidenceChars: JSON.stringify(projection.payload).length, questions: r.questions.questions.length,
      reason: Object.values(a.unsupported)[0] ?? "No question can be answered by this candidate." });
    return false;
  });
  return { preview: kept.length ? { ...preview, results: kept } : null, excluded };
}

export async function runAudition(
  preview: AuditionRun,
  opts: {
    /** Cloud candidates only; a local candidate never receives it (adapter-scoped credentials). */
    apiKey?: string;
    signal?: AbortSignal;
    onSpend?: (usd: number) => void;
  },
) {
  const run = structuredClone(preview),
    prefs = getLabState().preferences,
    adapter = adapterFor(run.candidate);
  /* v6.8.3.3 GOV-03 — a saved preview of a now-retired candidate is never dispatched. */
  if (candidateRetirement(run.candidate)) throw new Error(`${run.candidate.label} is retired; this preview cannot run. Historical runs remain readable.`);
  if (!run.results.length) throw new Error("Select at least one case");
  if (adapter.requiresApiKey && !opts.apiKey?.trim()) throw new Error("Connect this candidate's provider before running an audition");
  const forecast = run.results.reduce(
    (n, r) => n + (adapter.forecast(requireProjection(r), r.questions).usd ?? Infinity),
    0,
  );
  if (!Number.isFinite(forecast) || forecast > run.ceilingUsd)
    throw new Error("Audition forecast exceeds the admission ceiling or pricing is unknown");
  await saveRun(run, true);
  /* v6.8.1 §25.3 — read-only facts for Test Lab subscribers (TAI). No-op when nobody listens;
     the audition's behavior, spend and authority are unchanged. */
  emitTestLabEvent({ type: "governor.audition-started", cases: run.results.length });
  let settled = false;
  try {
    for (let i = 0; i < run.results.length; i++) {
      if (opts.signal?.aborted) break;
      const r = run.results[i];
      const currentPreferences = (await loadLab(true)).preferences;
      if (
        /* v6.8.3 — local-only privacy blocks CLOUD candidates; a local candidate is exactly what it permits. */
        (currentPreferences.policy.localOnly && run.candidate.location !== "local") ||
        currentPreferences.policy.blockedProviders.includes(run.candidate.provider) ||
        (!currentPreferences.allowUnknownExposure && run.allowUnknownExposure) ||
        Math.min(
          currentPreferences.policy.spendCeilingUsd,
          currentPreferences.policy.maxAutomaticSpendUsd ?? Infinity,
        ) < run.ceilingUsd
      ) {
        run.results[i] = {
          ...r,
          status: "blocked",
          error: "Owner privacy or spend policy changed after preview; create a new preview",
          dispatch: { attempted: false, requestSent: false, endedAt: Date.now() },
        };
        await saveRun(run);
        break;
      }
      const startedAt = Date.now();
      run.results[i] = { ...r, dispatch: { attempted: true, startedAt } };
      const response = await adapter.decide({
        apiKey: adapter.requiresApiKey ? opts.apiKey : undefined,
        snapshot: r.snapshot,
        evidence: requireProjection(r),
        questions: r.questions,
        runId: run.id,
        budget: {
          id: `governor:${run.id}`,
          ceilingUsd: run.ceilingUsd,
          allowUnknownPricing: run.allowUnknownExposure,
        },
        signal: opts.signal,
        retainClassification: prefs.retainClassification,
        onSpend: opts.onSpend,
      });
      const midFlightAbort = !!opts.signal?.aborted && response.status !== "completed";
      run.results[i] = { ...r, ...response, ...(midFlightAbort ? { status: "interrupted" as const } : {}),
        dispatch: { attempted: true, requestSent: response.status !== "blocked", startedAt, endedAt: Date.now() } } as AuditionResult;
      await saveRun(run);
      if (response.status === "blocked" || response.error) break; // No auto retry or widening authority.
    }
    /* Cases that never ran are recorded as such, with the reason — never as "interrupted". */
    const stopper = run.results.find((x) => x.status === "blocked" || x.status === "failed" || x.status === "interrupted");
    for (let i = 0; i < run.results.length; i++)
      if (run.results[i].status === "not-started")
        run.results[i] = { ...run.results[i], status: "skipped", dispatch: { attempted: false, skippedBecause: opts.signal?.aborted ? "the owner cancelled the audition before this case" : stopper ? `case ${stopper.caseId} was ${stopper.status}; later cases are not dispatched automatically` : "the run stopped before this case" } };
    run.status = opts.signal?.aborted
      ? "interrupted"
      : run.results.every((r) => r.status === "completed")
        ? "completed"
        : "partial";
    run.completedAt = Date.now();
    await saveRun(run);
    await linkAuditionOutcomes(run);
    settled = true;
    emitTestLabEvent({
      type: "governor.audition-completed",
      cases: run.results.length,
      ok: run.status === "completed",
    });
    return run;
  } finally {
    if (!settled)
      emitTestLabEvent({
        type: "governor.audition-completed",
        cases: run.results.length,
        ok: false,
      });
  }
}
