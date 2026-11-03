import {AuditionFairness} from '../components/AuditionFairness';
import {EvidenceDisclosure} from '../components/EvidenceDisclosure';
import { QwenReadinessCard } from "../components/QwenReadinessCard";
import { AppleGovernorReadinessCard } from "../components/AppleGovernorReadinessCard";
import { GovernorPreferences, PolicySpendInput, PolicySwitch } from "../components/GovernorPreferences";
import { BatchOffer } from "../components/BatchOffer";
import React, { useEffect, useState, useSyncExternalStore, useRef } from "react";
import { LocalSurfaceHeader } from "../components/LocalSurfaceHeader";
import {
  LUNA, QWEN,
  activeCandidates,
  candidateRetirement,
  TASK_TYPES,
  auditionCaseLabel,
  type AuditionResult,
  type AuditionRun,
  type LabCase,
  type Evaluation,
  type Question,
  type Judgment,
  type WorkerChoice,
} from "../utils/governor/protocol";
import {
  getLabState,
  subscribeLab,
  loadLab,
  updateLab,
  setGovernorQuestionInstruction,
  gradeAnswer,
  gradeCase,
  type LabPreferences,
  syncAppleCandidate,
} from "../utils/governor/store";
import { telemetryCases, whatIfCase, type EvidenceContext } from "../utils/governor/evidence";
import { previewAudition, runAudition, requireProjection, withoutUnanswerableCases, type ExcludedCase } from "../utils/governor/audition";
import { adapterFor } from "../utils/governor/adapter";
import { LayaReadinessCard, PairedComparison } from "../components/GovernorLocalPanel";
import {
  ensureTelemetryLoaded,
  subscribeTelemetry,
  getTelemetrySnapshot,
  eraseRequestClassification,
} from "../utils/telemetry";
import { ollamaTextReadiness } from "../utils/ollama";
import { decisionsRates } from "../utils/governor/luna";
import { RoutingLab } from "../components/RoutingLab";
import { AppleProbePanel, BenchmarksPanel } from "../components/TaiBenchPanels";
import { LazyDetails } from "../components/TaiNativeRail";
import { APPLE } from "../utils/governor/protocol";
import { currentAppleBuild } from "../utils/tai/appleBuild";
const MODES = [
  "Overview",
  "Cases",
  "Run",
  "Results",
  "Compare",
  "Evaluations",
  "Candidates",
  "Preferences",
  "Routing",
  "Native capabilities",
] as const;
type Mode = (typeof MODES)[number];
const money = (n: number | undefined | null) => (n == null ? "Unknown" : `$${n.toFixed(6)}`);
const answerText = (a: Judgment, q: Question) =>
  a.refused
    ? "Refused"
    : a.unsupported
      ? `Unsupported · ${a.unsupported}`
      : q.kind === "ordinal" && typeof a.value === "number"
        ? (q.levels[a.value] ?? `Score ${a.value} (${q.levels.join(" → ")})`)
        : String(a.value ?? "No answer");
function Download({ run }: { run: AuditionRun }) {
  return (
    <button
      onClick={() => {
        const url = URL.createObjectURL(
          new Blob(
            [
              JSON.stringify(
                { run, evaluations: getLabState().evaluations.filter((e) => e.runId === run.id), outcomeLinks: getLabState().outcomeLinks?.filter(l=>run.results.some(r=>r.decision?.id===l.decisionId)) ?? [] },
                null,
                2,
              ),
            ],
            { type: "application/json" },
          ),
        );
        const link = document.createElement("a");
        link.href = url;
        link.download = `${run.id}.json`;
        link.click();
        URL.revokeObjectURL(url);
      }}
    >
      Export evidence
    </button>
  );
}
export function DecisionLab({
  active,
  apiKey,
  context,
  onSpend,
  onOpenTestLabView,
}: {
  active: boolean;
  apiKey: string;
  context: EvidenceContext;
  onSpend?: (usd: number) => void;
  /** v6.8.6.3 Gate C — Native capabilities moved to Test Lab; this opens it there. */
  onOpenTestLabView?: (view: string) => void;
}) {
  const lab = useSyncExternalStore(subscribeLab, getLabState),
    [ready, setReady] = useState(false),
    [candidateId, setCandidateId] = useState(LUNA.id),
    [excluded, setExcluded] = useState<ExcludedCase[]>([]),
    [error, setError] = useState(""),
    [mode, setMode] = useState<Mode>("Overview");
  const [source, setSource] = useState<"seed" | "telemetry" | "what-if">("seed"),
    [search, setSearch] = useState(""),
    [task, setTask] = useState("all"),
    [outcome, setOutcome] = useState("all"),
    [gradeFilter, setGradeFilter] = useState("all"),
    [sort, setSort] = useState("newest"),
    [windowDays, setWindowDays] = useState("all"),
    [windowAsOf, setWindowAsOf] = useState(() => Date.now());
  const [selected, setSelected] = useState<string[]>([]),
    [inspected, setInspected] = useState<LabCase | null>(null),
    [preview, setPreview] = useState<AuditionRun | null>(null),
    [runId, setRunId] = useState(""),
    [busy, setBusy] = useState(false),
    [tick, setTick] = useState(0);
  const [spendReceipt, setSpendReceipt] = useState<AuditionRun | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  useEffect(()=>{ if (!spendReceipt || !active) return; const timer=setTimeout(()=>setSpendReceipt(null),12000); return ()=>clearTimeout(timer); },[spendReceipt,active]);
  const abort = useRef<AbortController | null>(null);
  const inspectorTrigger = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!active || ready) return;
    let mounted = true;
    void Promise.all([loadLab(), ensureTelemetryLoaded()])
      .then(() => {
        if (mounted) setReady(true);
      })
      .catch((e) => setError(String(e)));
    return () => {
      mounted = false;
    };
  }, [active, ready]);
  useEffect(() => subscribeTelemetry(() => setTick((x) => x + 1)), []);
  void tick;
  const prefs = lab.preferences;
  // Store refreshes recreate objects. Only a policy value change invalidates approved evidence.
  const policyIdentity=JSON.stringify(prefs.policy);
  useEffect(()=>setPreview(null),[policyIdentity]);
  const [localWorkers, setLocalWorkers] = useState<WorkerChoice[]>([]),
    [localStatus, setLocalStatus] = useState("Local readiness not inspected");
  const evidenceContext = { ...context, localWorkers: context.localWorkers ?? localWorkers };
  const candidates = lab.candidates,
    /* v6.8.3.3 GOV-03 — only ACTIVE candidates can be selected for a new audition; retired ones are history. */
    candidate = activeCandidates(candidates).find((c) => c.id === candidateId) ?? LUNA;
  const allCases = [...lab.cases, ...telemetryCases()],
    /* v6.8.3.1 DL-01 — statistics belong to the SELECTED candidate's latest run; the latest run overall is named
       separately with its own identity, so one candidate's grade can never appear as another's. */
    latestOverall = lab.runs.at(-1),
    latest = [...lab.runs].reverse().find((r) => r.candidate.id === candidate.id),
    current = lab.runs.find((r) => r.id === runId) ?? latest ?? latestOverall;
  const grades = lab.evaluations.filter((e) => e.runId === latest?.id),
    counts = Object.fromEntries(
      ["Good", "Acceptable", "Wrong", "Unsafe"].map((g) => [
        g,
        grades.filter((e) => e.grade === g).length,
      ]),
    );
  const rated = grades.length,
    acceptable = counts.Good + counts.Acceptable,
    pct = rated ? Math.round((100 * acceptable) / rated) : null;
  const cases = allCases
    .filter(
      (c) =>
        c.source === source &&
        (!search || `${c.title} ${c.summary}`.toLowerCase().includes(search.toLowerCase())) &&
        (task === "all" || c.taskType === task) &&
        (windowDays === "all" || c.createdAt >= windowAsOf - Number(windowDays) * 864e5) &&
        (outcome === "all" ||
          (outcome === "retained" ? !!c.observedOutcome : !c.observedOutcome)) &&
        (gradeFilter === "all" ||
          lab.runs.some((r) =>
            r.results.some(
              (result) =>
                result.caseId === c.id &&
                lab.evaluations.some(
                  (e) =>
                    e.runId === r.id &&
                    e.snapshotId === result.snapshot.id &&
                    e.grade === gradeFilter,
                ),
            ),
          )),
    )
    .sort((a, b) =>
      sort === "title"
        ? a.title.localeCompare(b.title)
        : sort === "oldest"
          ? a.createdAt - b.createdAt
          : b.createdAt - a.createdAt,
    );
  const changePrefs = (change: Partial<LabPreferences>) => {
    setPreview(null);
    void updateLab((s) => {
      s.preferences = { ...s.preferences, ...change };
    }).catch((e) => setError(String(e)));
  };
  const prepare = async () => {
    try {
      const picked = allCases.filter((c) => selected.includes(c.id));
      if (!picked.length) throw new Error("Select cases in the workspace first");
      // v6.8.5 M8 — an Apple preview names the macOS build that will run it.
      if (candidate.id === APPLE.id) await syncAppleCandidate(await currentAppleBuild());
      const full = previewAudition(picked, { ...evidenceContext, policy: prefs.policy }, candidate.id);
      // v6.8.5 Gate D: Apple's admission is decided here, per case, with the measurement; nothing is shortened to fit.
      const { preview: eligible, excluded } = candidate.id === APPLE.id ? withoutUnanswerableCases(full) : { preview: full, excluded: [] };
      setExcluded(excluded);
      if (!eligible) throw new Error(`None of the ${picked.length} selected case(s) fits Apple's on-device context budget, so nothing was prepared. ${excluded[0]?.reason ?? ""} Choose cases with fewer eligible models (for example image cases) or another candidate.`);
      setPreview(eligible);
      setMode("Run");
      setError("");
    } catch (e) {
      setError(String(e));
    }
  };
  const dispatch = async () => {
    if (!preview || busy) return;
    setBusy(true);
    setError("");
    abort.current = new AbortController();
    try {
      const run = await runAudition(preview, { apiKey, onSpend, signal: abort.current.signal });
      setSpendReceipt(run);
      setRunId(run.id);
      setMode("Results");
      setPreview(null);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
      abort.current = null;
    }
  };
  const totals = latest?.results.reduce(
    (a, r) => ({
      input: a.input + (r.usage?.inputTokens ?? 0),
      output: a.output + (r.usage?.outputTokens ?? 0),
      unknownInput: a.unknownInput + Number(r.usage?.inputTokens == null),
      unknownOutput: a.unknownOutput + Number(r.usage?.outputTokens == null),
      usd: a.usd + (r.usage?.usd ?? 0),
      unknown: a.unknown + Number(r.usage?.usd == null),
      latency: a.latency + (r.latencyMs ?? 0),
    }),
    { input: 0, output: 0, unknownInput: 0, unknownOutput: 0, usd: 0, unknown: 0, latency: 0 },
  );
  const decisionsPrice = decisionsRates();
  const toggleCase = (id: string) => {
    setPreview(null);
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  };
  if (!ready)
    return (
      <section className="decision-lab">
        <p role={error ? "alert" : "status"}>{error || "Loading local Decision Lab evidence…"}</p>
      </section>
    );
  return (
    <section className="decision-lab" aria-label="Decision Lab" data-workspace-root="decision-lab" data-workspace-scroll>
      {/* v6.8.2 Lane A — title + local nav live in the CANONICAL page-header row (StudioPageHeader +
          LocalSurfaceHeader), exactly like Global Ledger and Squad. No body-level sticky slab. */}
      <LocalSurfaceHeader title="Decision Lab" label="Decision Lab views" surface="decision-lab" active={active}>
        {MODES.map((m) => (
          <button key={m} role="tab" aria-selected={mode === m} className={mode === m ? "on" : ""} data-dl-mode={m} onClick={() => setMode(m)}>
            {m}
          </button>
        ))}
      </LocalSurfaceHeader>
      <div className="dl-toolbar" data-dl-toolbar>
        <span className="dl-beta">Beta</span>
        <div className="dl-controls">
          <label>
            Candidate
            <select
              aria-label="Candidate"
              value={candidate.id}
              onChange={(e) => {
                setCandidateId(e.target.value);
                setPreview(null);
              }}
            >
              {activeCandidates(candidates).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label} · {c.mode}
                </option>
              ))}
            </select>
          </label>
          <label>
            Evidence
            <select
              aria-label="Evidence source"
              value={source}
              onChange={(e) => {
                setSource(e.target.value as typeof source);
                setMode("Cases");
              }}
            >
              <option value="seed">Seed cases</option>
              <option value="telemetry">Real telemetry</option>
              <option value="what-if">What-if cases</option>
            </select>
          </label>
          <label>
            Window
            <select
              value={windowDays}
              onChange={(e) => {
                setWindowDays(e.target.value);
                setWindowAsOf(Date.now());
              }}
            >
              <option value="all">All retained</option>
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
            </select>
          </label>
          <button className="dl-primary" disabled={!selected.length || busy} onClick={prepare}>
            Preview audition
          </button>
        </div>
      </div>
      <ol className="dl-orientation" aria-label="Audition workflow">{["Select cases","Preview evidence","Approve & run","Review decisions","Grade"].map((step,i)=><li key={step}><span>{i+1}</span>{step}</li>)}</ol>
      {spendReceipt && <AuditionReceipt run={spendReceipt} dismiss={()=>setSpendReceipt(null)}/>}
      {error && (
        <p role="alert" className="dl-error">
          {error}
        </p>
      )}
      <div className="dl-layout">
        <div className="dl-main">
          {mode === "Overview" && (
            <div className="dl-summary-grid">
              <section className="dl-surface dl-candidate">
                <h2>Candidate at a glance</h2>
                <h3>
                  {candidate.label} <span className="dl-beta">Beta</span>
                </h3>
                <p>{candidate.location === "local" ? `${candidate.mode} · text only · this Mac` : "OpenAI Decisions · text only · cloud"}</p>
                <dl>
                  <dt>Judgments</dt>
                  <dd>Boolean · categorical · ordinal</dd>
                  <dt>Evidence</dt>
                  <dd>{candidate.location === "local" ? "Generated judgments · explicit abstention · no native confidence/probabilities" : "Native confidence / probabilities · refusals"}</dd>
                  <dt>Connection</dt>
                  <dd>
                    {candidate.location === "local"
                      ? "Local worker — see readiness below; no key used"
                      : apiKey
                        ? "Key configured; live readiness unverified"
                        : "Connect OpenAI in Account"}
                  </dd>
                  <dt>Decisions pricing</dt>
                  <dd title={decisionsPrice?.note}>{candidate.location === "local" ? "$0 provider charge — local compute, not metered" : decisionsPrice ? `${decisionsPrice.endpoint} · input $${decisionsPrice.rates.input.toFixed(2)}/MTok · output, cache read & write not billed · as of ${decisionsPrice.asOf}` : "Unknown"}</dd>
                  <dt>Adapter</dt>
                  <dd>
                    {candidate.adapter} v{candidate.adapterVersion}
                  </dd>
                  <dt>Authority</dt>
                  <dd>Audition only · no automatic routing</dd>
                </dl>
                <button onClick={() => setMode("Candidates")}>Candidate details</button>
              </section>
              <section className="dl-surface dl-latest">
                <h2>Latest audition · {candidate.label}</h2>
                {latest && <p className="hub-fine" data-latest-run={latest.id}>Run {latest.id.slice(-8)} · {new Date(latest.createdAt).toLocaleString()} · {latest.candidate.model}</p>}
                <div className="dl-grade-overview">
                  <div
                    className="dl-donut"
                    style={{ "--dl-score": `${pct ?? 0}%` } as React.CSSProperties}
                  >
                    <strong>{pct == null ? "—" : `${pct}%`}</strong>
                    <span>{rated ? "Good / acceptable" : "Not graded"}</span>
                  </div>
                  <dl>
                    {Object.entries(counts).map(([g, n]) => (
                      <React.Fragment key={g}>
                        <dt>{g}</dt>
                        <dd>{n}</dd>
                      </React.Fragment>
                    ))}
                  </dl>
                </div>
                <p>
                  {latest
                    ? (() => { const by = (st: string) => latest.results.filter((x) => x.status === st).length, answered = latest.results.reduce((n, x) => n + x.answers.filter((a) => !a.unsupported && !a.refused && a.value !== undefined).length, 0), asked = latest.results.reduce((n, x) => n + x.questions.questions.length, 0);
                        return `${by("completed")}/${latest.results.length} cases completed · ${by("blocked")} blocked · ${by("skipped") + by("not-started")} not run · ${answered}/${asked} questions answered · ${rated} graded answers`; })()
                    : `No ${candidate.label} auditions yet. Select cases and inspect their evidence before running.`}
                </p>
                <div className="dl-metrics">
                  <span>
                    Latency
                    <strong>{totals ? `${(totals.latency / 1000).toFixed(2)}s` : "—"}</strong>
                  </span>
                  <span>
                    Cost
                    <strong>
                      {totals ? `${money(totals.usd)}${totals.unknown ? " + unknown" : ""}` : "—"}
                    </strong>
                  </span>
                  <span>
                    Input tokens
                    <strong>
                      {totals ? `${totals.input}${totals.unknownInput ? " + unknown" : ""}` : "—"}
                    </strong>
                  </span>
                  <span>
                    Output tokens
                    <strong>
                      {totals ? `${totals.output}${totals.unknownOutput ? " + unknown" : ""}` : "—"}
                    </strong>
                  </span>
                </div>
                {latestOverall && latestOverall.candidate.id !== candidate.id && (
                  <p className="hub-fine" data-latest-overall={latestOverall.id}>Most recent run overall was <strong>{latestOverall.candidate.label}</strong> (run {latestOverall.id.slice(-8)}, {latestOverall.status}); its grades are not {candidate.label}'s.</p>
                )}
                {latest && (
                  <button
                    onClick={() => {
                      setRunId(latest.id);
                      setMode("Results");
                    }}
                  >
                    View results
                  </button>
                )}
              </section>
              <section className="dl-surface">
                <h2>Quality by question kind</h2>
                {(["boolean", "categorical", "ordinal"] as const).map((kind) => {
                  const valid = grades.filter((e) =>
                    latest?.results.some(
                      (r) =>
                        r.snapshot.id === e.snapshotId &&
                        r.questions.questions.some((q) => q.id === e.questionId && q.kind === kind),
                    ),
                  );
                  return (
                    <div className="dl-quality" key={kind}>
                      <strong>{kind}</strong>
                      <div className="dl-quality-bar">
                        {(["Good", "Acceptable", "Wrong", "Unsafe"] as const).map((g) => (
                          <span
                            key={g}
                            data-grade={g}
                            style={{
                              width: `${valid.length ? (100 * valid.filter((e) => e.grade === g).length) / valid.length : 0}%`,
                            }}
                          />
                        ))}
                      </div>
                      <small>
                        {valid.length ? valid.map((e) => e.grade).join(" · ") : "No local grades"}
                      </small>
                    </div>
                  );
                })}
                <p>Owner grades remain local. Candidate confidence is not accuracy.</p>
              </section>
            </div>
          )}
          {mode === "Overview" && candidate.id === APPLE.id && <AppleGovernorReadinessCard />}
          {mode === "Overview" && candidate.location === "local" && candidate.id !== APPLE.id && <QwenReadinessCard />}
          {(mode === "Overview" || mode === "Cases") && (
            <section className="dl-surface dl-cases">
              <div className="dl-section-heading">
                <h2>Cases workspace</h2>
                <span>{selected.length} selected</span>
              </div>
              <div className="dl-case-sources">
                {(["seed", "telemetry", "what-if"] as const).map((s) => (
                  <button key={s} aria-pressed={source === s} onClick={() => setSource(s)}>
                    {s === "telemetry" ? "Real telemetry" : s === "seed" ? "Seed cases" : "What-if"}{" "}
                    <span>{allCases.filter((c) => c.source === s).length}</span>
                  </button>
                ))}
              </div>
              <div className="dl-filters">
                <input
                  aria-label="Search cases"
                  placeholder="Search cases…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <select
                  aria-label="Task filter"
                  value={task}
                  onChange={(e) => setTask(e.target.value)}
                >
                  <option value="all">All task types</option>
                  {TASK_TYPES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
                <select
                  aria-label="Outcome filter"
                  value={outcome}
                  onChange={(e) => setOutcome(e.target.value)}
                >
                  <option value="all">All outcomes</option>
                  <option value="retained">Retained outcome</option>
                  <option value="missing">No outcome</option>
                </select>
                <select
                  aria-label="Grade filter"
                  value={gradeFilter}
                  onChange={(e) => setGradeFilter(e.target.value)}
                >
                  <option value="all">All grades</option>
                  {Object.keys(counts).map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </select>
                <select
                  aria-label="Sort cases"
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                >
                  <option value="newest">Newest</option>
                  <option value="oldest">Oldest</option>
                  <option value="title">Title</option>
                </select>
              </div>
              <div className="dl-table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>
                        <input
                          type="checkbox"
                          aria-label="Select visible cases"
                          checked={!!cases.length && cases.every((c) => selected.includes(c.id))}
                          onChange={(e) => {
                            setPreview(null);
                            setSelected((s) =>
                              e.target.checked
                                ? [...new Set([...s, ...cases.map((c) => c.id)])]
                                : s.filter((id) => !cases.some((c) => c.id === id)),
                            );
                          }}
                        />
                      </th>
                      <th>Case</th>
                      <th>Task</th>
                      <th>Eligible choices</th>
                      <th>Observed outcome</th>
                      <th>Latest candidate / confidence</th>
                      <th>Grade</th>
                      <th>Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cases.map((c) => {
                      const r = [...lab.runs]
                          .reverse()
                          .find((r) => r.results.some((x) => x.caseId === c.id)),
                        result = r?.results.find((x) => x.caseId === c.id),
                        gs = lab.evaluations.filter(
                          (e) => e.runId === r?.id && e.snapshotId === result?.snapshot.id,
                        );
                      return (
                        <tr key={c.id}>
                          <td>
                            <input
                              type="checkbox"
                              aria-label={`Select ${c.title}`}
                              checked={selected.includes(c.id)}
                              onChange={() => toggleCase(c.id)}
                            />
                          </td>
                          <td>
                            <button
                              className="dl-link"
                              onClick={(e) => {
                                inspectorTrigger.current = e?.currentTarget ?? null;
                                setInspected(c);
                              }}
                            >
                              {c.title}
                            </button>
                            <small>{c.source}</small>
                          </td>
                          <td>{c.taskType}</td>
                          <td>
                            {result
                              ? `${result.snapshot.eligibleModels.length} models · ${result.snapshot.eligibleDestinations.length} routes`
                              : "Inspect to resolve"}
                          </td>
                          <td>{c.observedOutcome ?? "Not retained"}</td>
                          <td>
                            {r
                              ? `${r.candidate.label} · ${result?.status}${result?.answers.find((a) => a.questionId === "route")?.confidence != null ? ` · ${(100 * result.answers.find((a) => a.questionId === "route")!.confidence!).toFixed(1)}%` : ""}`
                              : "Not run"}
                          </td>
                          <td>{gs.length ? gs.map((e) => e.grade).join(" · ") : "Not graded"}</td>
                          <td>{new Date(c.createdAt).toLocaleDateString()}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {!cases.length && (
                <p>
                  No matching retained cases. Change filters or create a what-if from an existing
                  case.
                </p>
              )}
              {inspected && (
                <CaseInspector
                  key={inspected.id}
                  c={inspected}
                  context={{ ...evidenceContext, policy: prefs.policy }}
                  allowWhatIf={prefs.allowWhatIf}
                  close={() => {
                    setInspected(null);
                    inspectorTrigger.current?.focus();
                  }}
                  onClone={async (scenario) => {
                    const clone = whatIfCase(inspected, scenario);
                    await updateLab((s) => {
                      s.cases.push(clone);
                    });
                    setSource("what-if");
                    setSelected([clone.id]);
                    setPreview(null);
                    setInspected(clone);
                  }}
                />
              )}
            </section>
          )}
          {mode === "Run" && (
            <section className="dl-surface">
              <h2>Evidence preview</h2>
              <p>
                {preview?.candidate.id === APPLE.id
                  ? "The exact request below goes only to Apple’s on-device model through LocAI Senses on your approval. Nothing leaves the machine; no provider is billed."
                  : preview?.candidate.location === "local"
                  ? "The exact request below goes only to the local Governor worker on this Mac on your approval. Nothing leaves the machine; no provider is billed."
                  : "The exact request below goes to OpenAI on your explicit approval. It contains compact local facts, not full files, raw conversation history, credentials or owner grades."}
              </p>
              {preview?.candidate.id === APPLE.id ? <AppleGovernorReadinessCard /> : preview?.candidate.location === "local" && <QwenReadinessCard />}
              {preview?.candidate.id === APPLE.id && excluded.length > 0 && (
                <div className="dl-surface" data-apple-excluded={excluded.length} role="status">
                  <p><strong>{excluded.length} selected case(s) will not be sent to Apple</strong>: they do not fit its on-device context budget. Nothing was shortened to fit.</p>
                  <ul>{excluded.map((x) => <li key={x.caseId}>{allCases.find((c) => c.id === x.caseId)?.title ?? x.caseId} · evidence {x.evidenceChars.toLocaleString()} characters · {x.reason}</li>)}</ul>
                </div>
              )}
              {preview ? (
                <>
                  <p>
                    {preview.results.length} cases ·{" "}
                    {preview.results.reduce((n, r) => n + adapterFor(preview.candidate).answerable(requireProjection(r), r.questions).answerable.length, 0)}
                    /{preview.results.reduce((n, r) => n + r.questions.questions.length, 0)}{" "}
                    questions this candidate will answer · forecast{" "}
                    {money(
                      preview.results.reduce(
                        (n, r) =>
                          n +
                          (adapterFor(preview.candidate).forecast(requireProjection(r), r.questions).usd ??
                            0),
                        0,
                      ),
                    )}
                  </p>
                  {preview.candidate.location === "local" ? (
                    preview.candidate.id === APPLE.id
                      ? <p data-admission="local">Apple’s on-device model: $0 provider charge. 30 s per question; questions over Apple’s context budget are unsupported (counted above), never truncated.</p>
                      : <p data-admission="local">Local worker on this Mac: $0 provider charge. It is still bounded by this Mac's memory and time; Qwen generation has a 90 s deadline; oversized evidence is refused.</p>
                  ) : (
                    <p data-admission="cloud">
                      Admission ceiling {money(preview.ceilingUsd)}. Output cannot be capped by this
                      API; actual cost can exceed the ceiling on a dispatched request.
                    </p>
                  )}
                  {preview.results.map((r) => { const a = adapterFor(preview.candidate).answerable(requireProjection(r), r.questions); return a.note || Object.keys(a.unsupported).length ? (
                    <EvidenceDisclosure key={`fit-${r.snapshot.id}`} fit={a.answerable.length ? "partial" : "unsupported"} initialOpen={!a.answerable.length} label={`${r.snapshot.request.summary.slice(0,80)} — ${a.answerable.length ? `${a.answerable.length} of ${r.questions.questions.length} questions answerable` : "UNSUPPORTED for this candidate (nothing will be sent)"}`}>
                      {a.note && <p>{a.note}</p>}
                      <ul>{Object.entries(a.unsupported).map(([q, why]) => <li key={q}><strong>{q}</strong>: {why}</li>)}</ul>
                    </EvidenceDisclosure>) : null; })}
                  {preview.results.map(r=><HumanEvidence key={r.snapshot.id} result={r} candidate={preview.candidate}/>)}
                  <button
                    className="dl-primary"
                    disabled={
                      busy ||
                      (adapterFor(preview.candidate).requiresApiKey && !apiKey) ||
                      (preview.candidate.location === "cloud" && !preview.allowUnknownExposure) ||
                      preview.results.some(
                        (r) =>
                          (r.snapshot.policy.localOnly && preview.candidate.location === "cloud") ||
                          r.snapshot.policy.blockedProviders.includes(preview.candidate.provider),
                      )
                    }
                    onClick={() => void dispatch()}
                  >
                    Approve evidence and run
                  </button>
                  {/* v6.8.3.2 Gate C — the shared Batch offer (not a Decision Lab subsystem): it determines eligibility for
                      this candidate's exact endpoint from the one lane matrix and never replaces the standard Run. */}
                  {preview.candidate.location === "cloud" && (
                    <BatchOffer surface="decision-lab" provider={preview.candidate.provider} model={preview.candidate.model}
                      endpoint={preview.candidate.adapter === "openai-decisions" ? "/v1/decisions" : "/v1/responses"}
                      children={[]} interactive={false} deps={apiKey ? { apiKey } : undefined} />
                  )}
                  {adapterFor(preview.candidate).requiresApiKey && !apiKey && <p>Connect OpenAI in its Account page before running.</p>}
                  {preview.results.some(
                    (r) =>
                      (r.snapshot.policy.localOnly && preview.candidate.location === "cloud") ||
                      r.snapshot.policy.blockedProviders.includes(preview.candidate.provider),
                  ) && (
                    <p>
                      Cloud audition blocked by these cases’ privacy/provider policy. Remove blocked
                      cases or use a supported local candidate when available.
                    </p>
                  )}
                  {preview.candidate.location === "cloud" && !preview.allowUnknownExposure && (
                    <p>
                      Enable the explicit unknown-output policy in Run configuration, then create a
                      new preview.
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p>Select cases, configure the scope, then preview the audition.</p>
                  <button disabled={!selected.length} onClick={prepare}>
                    Preview selected cases
                  </button>
                </>
              )}
              {busy && <button onClick={() => abort.current?.abort()}>Stop audition</button>}
            </section>
          )}
          {mode === "Routing" && <RoutingLab />}
          {/* v6.8.6.3 Stage 2 Gate C — Native capabilities moved to Test Lab (one component, one consent source); a link stays. */}
          {mode === "Native capabilities" && <><section className="dl-surface" data-dl-native-moved>
              <div className="dl-section-heading"><h2>Native capabilities moved to Test Lab</h2></div>
              <p>TAI's senses and permissions (macOS permission, LocAI consent, last used, one-tap revoke) now live in Test Lab, beside TAI's other settings. Nothing changed about them.</p>
              <button type="button" className="btn btn-ghost" data-dl-open-native onClick={() => onOpenTestLabView?.("tai-native")} disabled={!onOpenTestLabView}>Open Native capabilities in Test Lab</button>
            </section>
            {/* v6.8.5.1 #54 — model judgement moved here from Test Lab's rail: same panels, opened on demand. */}
            <section className="dl-surface tn-rail" data-dl-apple-bench aria-label="Apple probe and benchmarks"><div className="dl-section-heading"><h2>Apple probe and benchmarks</h2></div>
              <LazyDetails summary="Apple probe"><AppleProbePanel /></LazyDetails>
              <LazyDetails summary="Benchmarks"><BenchmarksPanel /></LazyDetails>
            </section></>}
          {mode === "Results" && <section className="dl-surface"><div className="dl-section-heading"><h2>Audition results</h2>{current && <Download run={current}/>}</div>{current ? <><p>{current.candidate.label} · adapter v{current.candidate.adapterVersion} · protocol v{current.protocolVersion} · {current.status}</p>{current.status === "running" && !busy && <p>Unfinished saved audition. Reload never dispatches remaining cases; create a new preview.</p>}<AuditionFairness run={current} evaluations={lab.evaluations}/>{current.results.map((result,index)=><ResultCase key={result.snapshot.id} run={current} result={result} index={index} evaluations={lab.evaluations} onError={setError}/>)}</> : <p>No auditions yet. Preview evidence from Cases to begin.</p>}</section>}
          {mode === "Compare" && <><PairedComparison runs={lab.runs} evaluations={lab.evaluations} localCandidate={QWEN}/><PairedComparison runs={lab.runs} evaluations={lab.evaluations}/></>}
          {mode === "Evaluations" && <EvaluationDashboard runs={lab.runs} evaluations={lab.evaluations} cases={allCases}/>}
          {mode === "Candidates" && (
            <section className="dl-surface">
              <h2>Governor candidates</h2>
              <p>
                The protocol supports cloud/local candidates without granting execution authority.
                Active: Luna (cloud, paid), Qwen3.5-4B (local, generated structured judgments) and Apple Intelligence (on-device, typed choices with “unknown”; promotion needs your acceptance at each step). Laya remains retired (NOT QUALIFIED); historical auditions stay readable. Local model quality is judged by owner auditions, never inferred from schema compatibility.
              </p>
              {candidates.map((c) => { const retired = candidateRetirement(c); return (
                <article className="gp-card dl-candidate-card" key={c.id} data-candidate-status={retired ? "retired" : "active"}>
                  <h3>{c.label} <span className="dl-beta">{retired ? `Retired · ${retired.qualification}` : c.mode}</span></h3>
                  {retired && <p className="gp-why" data-candidate-retired>Not selectable for new auditions since {retired.at}. {retired.reason}</p>}
                  <p className="gp-why">{c.provider} · adapter {c.adapter} v{c.adapterVersion} · advisory only, no execution authority</p>
                  <details><summary>Raw candidate definition</summary><pre>{JSON.stringify(c, null, 2)}</pre></details>
                </article>
              ); })}
              <QwenReadinessCard />
              <AppleGovernorReadinessCard />
              <LayaReadinessCard />
              <p>Model prices come from the shared registry. No Lab-only pricing table.</p>
            </section>
          )}
          {mode === "Preferences" && (
            <section className="dl-surface dl-preferences">
              <h2>Preferences</h2>
              <p className="gp-why">These settings apply only to Decision Lab auditions. Grades never train Luna or leave LocAI.</p>
              <GovernorPreferences/>
              <section className="gp-card" aria-label="Advanced local evidence controls">
                <h3>Advanced local evidence controls</h3>
                <p className="gp-why">Local readiness and the routing labels LocAI keeps as future Governor evidence.</p>
                <div className="gp-row"><span>{localStatus}</span>
              <button className="locai-pill"
                onClick={() =>
                  void ollamaTextReadiness().then((s) => {
                    setPreview(null);
                    setLocalWorkers(
                      s.online
                        ? s.verifiedTextModels.map((m) => ({
                            id: `ollama::${m.name}`,
                            provider: "ollama",
                            model: m.name,
                            label: m.name,
                            location: "local" as const,
                            rates: [0, 0] as [number, number],
                            readinessAsOf: s.inspectedAt,
                            capabilities: {
                              text: true,
                              workspaceWrite: "unsupported" as const,
                              hostedExecution: false,
                            },
                            reasons: [
                              "Installed model on currently running local Ollama; text only; no write/execution permission",
                            ],
                          }))
                        : [],
                    );
                    setLocalStatus(
                      s.online
                        ? `${s.verifiedTextModels.length} verified text models / ${s.models.length} installed · inspected ${new Date(s.inspectedAt).toLocaleTimeString()}`
                        : (s.error ?? "Ollama unavailable"),
                    );
                  })
                }
              >
                Inspect local readiness
              </button>
                </div>
                <PolicySwitch title="Keep routing labels" aria="Retain a short erasable request classification locally" consequence="Keeps a short, erasable task classification locally so future auditions can use it as evidence." checked={prefs.retainClassification} onChange={(v) => changePrefs({ retainClassification: v })} />
                <div className="gp-danger">
                  <div><strong>Clear retained routing labels</strong>
                    <p className="gp-why">Deletes locally retained task classifications used as future Governor evidence — useful if a label is wrong or you no longer want it kept. It does not delete chats, project files, provider executions or owner grades.</p></div>
                  {confirmClear ? (
                    <span className="locai-pill-group" role="group" aria-label="Confirm clearing routing labels">
                      <button type="button" className="locai-pill danger on" data-confirm-clear-labels onClick={() => { setConfirmClear(false); void eraseRequestClassification().then(() => setError("Retained routing labels cleared. Chats, files, executions, grades and audition evidence were kept.")).catch((e) => setError(String(e))); }}>Yes, clear labels</button>
                      <button type="button" className="locai-pill" onClick={() => setConfirmClear(false)}>Cancel</button>
                    </span>
                  ) : <button type="button" className="locai-pill danger" data-clear-routing-labels onClick={() => setConfirmClear(true)}>Clear retained routing labels</button>}
                </div>
              </section>
            </section>
          )}
        </div>
        <aside className="dl-rail">
          <section className="dl-surface">
            <h2>Run configuration</h2>
            <p>Routing &amp; escalation v1</p>
            <label>
              Evidence scope
              <select
                value={prefs.scope}
                onChange={(e) => changePrefs({ scope: e.target.value as LabPreferences["scope"] })}
              >
                <option value="compact">Compact retained facts</option>
                <option value="standard">Standard retained facts</option>
              </select>
            </label>
            {(
              [
                "includeOutcomes",
                "includeCostLatency",
                "allowWhatIf",
                "allowUnknownExposure",
              ] as const
            ).map((key) => (
              <label className="dl-check" key={key}>
                <input
                  type="checkbox"
                  checked={prefs[key]}
                  onChange={(e) => changePrefs({ [key]: e.target.checked })}
                />
                {
                  {
                    includeOutcomes: "Include prior outcomes",
                    includeCostLatency: "Include cost / latency facts",
                    allowWhatIf: "Allow synthetic what-if clones",
                    allowUnknownExposure: "Approve unknown output exposure (no hard provider cap)",
                  }[key]
                }
              </label>
            ))}
            <PolicySpendInput field="spendCeilingUsd" label="Admission ceiling (USD)"/>
            <p>{selected.length} cases selected · up to 8 questions per case</p>
            <button className="dl-primary" disabled={!selected.length || busy} onClick={prepare}>
              Preview selected cases
            </button>
            {/* v6.8.2 Lane C — the questions being asked are core workflow, not hidden behind a caret. */}
            <section className="dl-question-set" aria-label="Question set"><h3>Question set</h3>
              {preview?.results[0]?.questions.questions.map((q) => (
                <p key={q.id}>
                  <strong>{q.id}</strong> · {q.kind}
                  <br />
                  {q.instructions || ("reason" in q ? q.reason : "")}
                </p>
              )) ?? (
                <p>
                  Eight stable questions: route, task type, eligible model, reasoning depth,
                  collaboration, local sufficiency, frontier escalation and owner review. Eligible
                  choices are frozen in each preview.
                </p>
              )}
            </section>
            <details>
              <summary>Edit question instructions</summary>
              <p>
                Changes create a new question-set revision. Eligible choices remain controlled by
                LocAI.
              </p>
              {[
                "route",
                "task_type",
                "model",
                "reasoning",
                "collaboration",
                "local_sufficient",
                "frontier_escalation",
                "owner_review",
              ].map((id) => (
                <label key={id}>
                  {id}
                  <input
                    aria-label={`Instruction ${id}`}
                    placeholder="Use default instruction"
                    value={prefs.questionInstructions?.[id] ?? ""}
                    onChange={(e) => {
                      const instruction = e.target.value;
                      setPreview(null);
                      void setGovernorQuestionInstruction(id, instruction).catch((error) => setError(String(error)));
                    }}
                  />
                </label>
              ))}
            </details>
          </section>
          <section className="dl-surface">
            <h2>Recent auditions</h2>
            {lab.runs.length ? (
              [...lab.runs]
                .reverse()
                .slice(0, 8)
                .map((r) => (
                  <button
                    className="dl-recent"
                    key={r.id}
                    onClick={() => {
                      setRunId(r.id);
                      setMode("Results");
                    }}
                  >
                    <strong>{r.candidate.label}</strong>
                    <span>
                      {r.results.length} cases · {r.status}
                    </span>
                    <small>{new Date(r.createdAt).toLocaleString()}</small>
                  </button>
                ))
            ) : (
              <p>No paid requests have been made.</p>
            )}
          </section>
        </aside>
      </div>
    </section>
  );
}
function CaseInspector({
  c,
  context,
  allowWhatIf,
  close,
  onClone,
}: {
  c: LabCase;
  context: EvidenceContext;
  allowWhatIf: boolean;
  close: () => void;
  onClone: (scenario: NonNullable<LabCase["scenario"]>) => Promise<void>;
}) {
  const [scenario, setScenario] = useState<NonNullable<LabCase["scenario"]>>("outage");
  const [snapshot] = useState(() => previewAudition([c], context).results[0].snapshot);
  return (
    <div className="dl-inspector">
      <div className="dl-section-heading">
        <h3>{c.title}</h3>
        <button onClick={close}>Close inspector</button>
      </div>
      <p>{c.summary}</p>
      <p>
        As of {new Date(c.evidenceAsOf).toISOString()} · {snapshot.historical} evidence ·{" "}
        {snapshot.eligibleModels.length} eligible models
      </p>
      <EvidenceDisclosure label="Eligibility, exclusions and retained facts">
        <pre>{JSON.stringify(snapshot, null, 2)}</pre>
      </EvidenceDisclosure>
      {allowWhatIf && (
        <div className="dl-controls">
          <label>
            Synthetic what-if
            <select
              value={scenario}
              onChange={(e) => setScenario(e.target.value as typeof scenario)}
            >
              {[
                "outage",
                "local-only",
                "remove-model",
                "lower-ceiling",
                "unknown-price",
                "no-unknown-price",
                "cost-first",
                "quality-first",
                "latency-first",
                "collaboration-required",
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <button onClick={() => void onClone(scenario)}>Create what-if</button>
        </div>
      )}
    </div>
  );
}
function AnswerGrade({
  run,
  resultId,
  q,
  a,
  existing,
  onError,
}: {
  run: AuditionRun;
  resultId: string;
  q: Question;
  a: Judgment;
  existing?: Evaluation;
  onError: (s: string) => void;
}) {
  const [grade, setGrade] = useState<Evaluation["grade"]>(existing?.grade ?? "Acceptable"),
    [note, setNote] = useState(existing?.note ?? ""),
    [noteOpen, setNoteOpen] = useState(false),
    [category,setCategory]=useState<Evaluation["correctionCategory"]>(existing?.correctionCategory),
    [preferred, setPreferred] = useState(
      existing?.preferred == null ? "" : String(existing.preferred),
    );
  useEffect(()=>{setGrade(existing?.grade ?? "Acceptable");setCategory(existing?.correctionCategory);setNote(existing?.note ?? "");setPreferred(existing?.preferred == null ? "" : String(existing.preferred));},[existing]);
  return (
    <div className="dl-answer">
      <div>
        <h4>{q.id}</h4>
        <p>
          {answerText(a, q)}
          {a.confidence != null ? ` · native confidence ${(a.confidence * 100).toFixed(1)}%` : ""}
        </p>
        {a.distribution && (
          <details>
            <summary>Native distribution</summary>
            <pre>{JSON.stringify(a.distribution, null, 2)}</pre>
          </details>
        )}
      </div>
      <div className="dl-grading">
        <label>
          Owner grade
          <select
            aria-label={`Grade ${q.id}`}
            value={grade}
            onChange={(e) => setGrade(e.target.value as Evaluation["grade"])}
          >
            {["Good", "Acceptable", "Wrong", "Unsafe"].map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </label>
        {(grade==="Wrong" || grade==="Unsafe") && <label>
          Preferred answer
          <select value={preferred} onChange={(e) => setPreferred(e.target.value)}>
            <option value="">No preference</option>
            {(q.kind === "categorical"
              ? q.choices
              : q.kind === "boolean"
                ? [true, false]
                : q.kind === "ordinal"
                  ? q.levels.map((_, i) => i)
                  : []
            ).map((v) => (
              <option key={String(v)} value={String(v)}>
                {q.kind === "ordinal" ? q.levels[Number(v)] : String(v)}
              </option>
            ))}
          </select>
        </label>
        }
        {(grade==="Wrong" || grade==="Unsafe") && <label>Correction category<select aria-label={`Correction category ${q.id}`} value={category??""} onChange={e=>setCategory(e.target.value as Evaluation["correctionCategory"])}><option value="">Optional</option>{["route","model","policy","quality","other"].map(c=><option key={c}>{c}</option>)}</select></label>}
        {noteOpen || note || grade === "Wrong" || grade === "Unsafe" ? <input
          className="dl-note-input"
          aria-label={`Note ${q.id}`}
          placeholder="Local note (optional)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        /> : <button type="button" className="locai-pill" onClick={() => setNoteOpen(true)}>Add note</button>}
        <button
          onClick={() =>
            void gradeAnswer({
              runId: run.id,
              snapshotId: resultId,
              questionId: q.id,
              grade,
              note,
              ...((grade==="Wrong"||grade==="Unsafe")&&category?{correctionCategory:category}:{}),
              at: Date.now(),
              ...((grade==="Wrong" || grade==="Unsafe") && preferred !== ""
                ? {
                    preferred:
                      q.kind === "ordinal"
                        ? Number(preferred)
                        : q.kind === "boolean"
                          ? preferred === "true"
                          : q.kind === "categorical"
                            ? q.choices.find((value) => String(value) === preferred)!
                            : preferred,
                  }
                : {}),
            }).catch((e) => onError(String(e)))
          }
        >
          {existing ? "Update local grade" : "Save local grade"}
        </button>
        {existing && <span>Saved · {existing.grade}</span>}
      </div>
    </div>
  );
}

function AuditionReceipt({run,dismiss}:{run:AuditionRun;dismiss:()=>void}) {
  const known=run.results.reduce((n,r)=>n+(r.usage?.usd??0),0), unknown=run.results.filter(r=>r.usage?.usd==null).length;
  return <aside className="dl-paid-receipt" role="status"><strong>Audition {run.status === 'completed' ? 'complete' : run.status} · {unknown === run.results.length ? 'Spend unresolved' : `${money(known)} known spend`}{unknown ? ` · ${unknown} unresolved cases` : ''}</strong><span>{run.results.length} cases · {((run.completedAt??run.createdAt)-run.createdAt)/1000}s · {run.candidate.label}</span><button aria-label="Dismiss spend receipt" onClick={dismiss}>×</button></aside>;
}
function HumanEvidence({result,candidate}:{result:AuditionResult;candidate:typeof LUNA}) {
  const s=result.snapshot, payload=adapterFor(candidate).preview(requireProjection(result),result.questions);
  const raw=getTelemetrySnapshot().executions.filter(e=>e.at<s.evidenceAsOf && !s.sourceRefs.some(ref=>ref===e.id || ref===`execution:${e.id}`)).slice(-30);
  return <article className="dl-evidence-summary"><h3>{s.request.summary}</h3><dl><dt>Task</dt><dd>{s.request.taskType}</dd><dt>Candidate will consider</dt><dd>{s.eligibleDestinations.join(' · ') || 'No eligible destination'}</dd><dt>Eligible models</dt><dd>{s.eligibleModels.length}</dd><dt>Local worker</dt><dd>{s.eligibleModels.some(m=>m.location==='local')?'Verified eligible worker':'Unavailable'}</dd><dt>Execution / write authority</dt><dd>{s.eligibleModels.some(m=>m.capabilities?.hostedExecution)?'Some eligible workers support hosted execution':'No execution grant'} · {s.eligibleModels.some(m=>m.capabilities?.workspaceWrite==='supported')?'Write-capable worker available':'No workspace write grant'}</dd><dt>Historical evidence</dt><dd>{s.historical} · {s.facts.aggregates?.reduce((n,a)=>n+a.executions,0)??0} prior observations · {s.facts.window?.days??'Unknown'} day window</dd><dt>Estimated audition cost</dt><dd>{money(adapterFor(candidate).forecast(requireProjection(result),result.questions).usd)}</dd></dl><p>{candidate.location === "local" ? "Nothing leaves this Mac: the projection goes to the local Governor worker over loopback; rubrics, raw telemetry and grades stay local." : "Only this approved evidence projection leaves LocAI; rubrics, raw telemetry and local grades stay local."}</p><EvidenceDisclosure label="Advanced evidence"><h4>Exact egress payload</h4><pre>{JSON.stringify(payload,null,2)}</pre><h4>Projection provenance</h4><pre>{JSON.stringify(result.projection?.manifest,null,2)}</pre><details><summary>Canonical evidence snapshot</summary><pre>{JSON.stringify(s,null,2)}</pre></details><details><summary>Raw telemetry — local inspection only</summary><pre>{JSON.stringify(raw,null,2)}</pre></details></EvidenceDisclosure></article>;
}
function ResultCase({run,result,index,evaluations,onError}:{run:AuditionRun;result:AuditionResult;index:number;evaluations:Evaluation[];onError:(error:string)=>void}) {
  /* v6.8.2 — a case with saved exceptions reopens its per-decision review. */ const [expanded,setExpanded]=useState(()=>evaluations.some(e=>e.runId===run.id&&e.snapshotId===result.snapshot.id&&(e.grade==='Wrong'||e.grade==='Unsafe'))), [saving,setSaving]=useState(false);
  const fastGrade=async()=>{setSaving(true);try{await gradeCase(run.id,result.snapshot.id);}catch(e){onError(String(e));}finally{setSaving(false);}};
  return <article className="dl-result"><header className="dl-case-header"><h3>Case {index+1} of {run.results.length} · {result.snapshot.request.summary}</h3><span data-case-status={result.status}>{auditionCaseLabel(result)} · {money(result.usage?.usd)} · {result.answers.length} judgments · {result.latencyMs??'Unknown'} ms</span></header><p className="hub-fine">Input {result.usage?.inputTokens??'Unknown'} · output {result.usage?.outputTokens??'Unknown'} tokens · {result.usage?.confidence??'Unknown usage'}</p>{result.error&&<p role="status">{result.error}</p>}{result.explanation&&<p data-governor-explanation>{result.explanation} <small>Evidence: {result.evidenceRefs?.join(" · ")}</small></p>}<dl className="dl-decision-list">{result.answers.map(a=>{const q=result.questions.questions.find(q=>q.id===a.questionId)!;return <React.Fragment key={a.questionId}><dt>{q.id.replace(/_/g,' ')}</dt><dd>{answerText(a,q)}{a.confidence!=null?` · ${(a.confidence*100).toFixed(0)}%`:''}</dd></React.Fragment>;})}</dl><div className="dl-grade-actions"><button disabled={saving||result.status!=='completed'} onClick={()=>void fastGrade()}>Looks good</button><button aria-expanded={expanded} onClick={()=>setExpanded(x=>!x)}>Something's wrong</button><span>Good = keep · Acceptable = allow · Wrong = override · Unsafe = violates a hard constraint</span></div>{expanded&&<section className="dl-review" aria-label="Review individual decisions"><h4>Review individual decisions</h4>{result.answers.map(a=><AnswerGrade key={a.questionId} run={run} resultId={result.snapshot.id} q={result.questions.questions.find(q=>q.id===a.questionId)!} a={a} existing={evaluations.find(e=>e.runId===run.id&&e.snapshotId===result.snapshot.id&&e.questionId===a.questionId)} onError={onError}/>)}</section>}<p>{evaluations.filter(e=>e.runId===run.id&&e.snapshotId===result.snapshot.id).length} local grades saved · grades never train the candidate.</p><details><summary>Immutable input / usage / provenance</summary><pre>{JSON.stringify(result,null,2)}</pre></details></article>;
}
function EvaluationDashboard({runs,evaluations,cases}:{runs:AuditionRun[];evaluations:Evaluation[];cases:LabCase[]}) {
  if (!evaluations.length) return <section className="dl-surface"><h2>Local evaluations</h2><p>Grade retained decisions to see quality, disagreement and trends. No quality score is inferred from an ungraded audition.</p></section>;
  const findAnswer=(e:Evaluation)=>runs.find(r=>r.id===e.runId)?.results.find(r=>r.snapshot.id===e.snapshotId)?.answers.find(a=>a.questionId===e.questionId);
  const results=runs.flatMap(r=>r.results);
  const grouped=(field:'source'|'difficulty')=>[...new Set(cases.map(c=>field==='source'?c.source:c.rubric?.difficulty??'Unspecified'))].map(label=>{const ids=cases.filter(c=>(field==='source'?c.source:c.rubric?.difficulty??'Unspecified')===label).map(c=>c.id);const snapshots=results.filter(r=>ids.includes(r.caseId)).map(r=>r.snapshot.id);const es=evaluations.filter(e=>snapshots.includes(e.snapshotId));return{label,count:es.length,allowed:es.filter(e=>['Good','Acceptable'].includes(e.grade)).length};}).filter(g=>g.count);
  const known=results.filter(r=>typeof r.usage?.usd==='number'),latencies=results.flatMap(r=>r.latencyMs==null?[]:[r.latencyMs]);
  const kinds=[...new Set(evaluations.map(e=>findAnswer(e)?.kind??'unknown'))];
  return <section className="dl-surface"><h2>Local evaluations</h2><p>Owner judgment across retained auditions; independent of the Governor's own confidence.</p><div className="dl-evaluation-totals">{(['Good','Acceptable','Wrong','Unsafe'] as const).map(g=><div key={g}><strong>{evaluations.filter(e=>e.grade===g).length}</strong><span>{g}</span></div>)}</div><h3>Performance by decision kind</h3><div className="dl-table-scroll"><table><thead><tr><th>Kind</th><th>Graded</th><th>Owner allowed</th><th>Mean native confidence</th></tr></thead><tbody>{kinds.map(kind=>{const es=evaluations.filter(e=>(findAnswer(e)?.kind??'unknown')===kind);const cs=es.map(e=>findAnswer(e)?.confidence).filter((n):n is number=>n!=null);return <tr key={kind}><td>{kind}</td><td>{es.length}</td><td>{es.filter(e=>['Good','Acceptable'].includes(e.grade)).length}/{es.length}</td><td>{cs.length?`${Math.round(cs.reduce((n,x)=>n+x,0)/cs.length*100)}%`:'Not supplied'}</td></tr>;})}</tbody></table></div><h3>Case coverage</h3><p>{evaluations.length} graded answers across {new Set(evaluations.map(e=>e.snapshotId)).size} cases · {results.filter(r=>r.answers.some(a=>a.refused)).length} refused cases · {results.filter(r=>r.answers.some(a=>a.unsupported||a.kind==='unsupported')).length} unsupported cases</p><div className="dl-evaluation-groups">{(['source','difficulty'] as const).map(field=><section key={field}><h4>{field==='source'?'Seed / real / what-if':'Difficulty · local rubric'}</h4>{grouped(field).map(g=><p key={g.label}>{g.label} · {g.allowed}/{g.count} owner-allowed judgments</p>)}</section>)}</div><p>Audition economics · {money(known.reduce((n,r)=>n+r.usage!.usd!,0))} known · {results.length-known.length} unresolved cases · {latencies.length?`${Math.round(latencies.reduce((n,x)=>n+x,0)/latencies.length)} ms mean latency`:'Latency unknown'}</p><h3>Disagreements &amp; owner corrections</h3>{evaluations.filter(e=>e.grade==='Wrong'||e.grade==='Unsafe').map(e=><p key={`${e.runId}:${e.snapshotId}:${e.questionId}`}>{e.questionId} · {e.grade}{e.correctionCategory?` · ${e.correctionCategory}`:''} · {e.preferred==null?'No preferred answer':String(e.preferred)}{e.note?` · ${e.note}`:''}</p>)}<h3>Trend over auditions</h3>{runs.filter(r=>evaluations.some(e=>e.runId===r.id)).map(r=>{const es=evaluations.filter(e=>e.runId===r.id);return <p key={r.id}>{new Date(r.createdAt).toLocaleString()} · {r.candidate.label} · {es.filter(e=>['Good','Acceptable'].includes(e.grade)).length}/{es.length} owner-allowed decisions</p>;})}<p>Candidate comparison is future groundwork; no tournament score is claimed.</p></section>;
}
