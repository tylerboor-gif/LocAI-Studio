/**
 * v6.8.3 Gate A — Decision Lab additions for the LOCAL Governor audition.
 *
 *  (v6.8.6.6 Gate 5e: the retired Laya worker's Start/Stop card is removed; Laya stays readable as history.)
 *  PairedComparison    latest Laya run vs latest Luna run on the SAME case ids: per-question
 *                      values side by side, disagreements, coverage and grades by decision class.
 *                      No single "win rate": classes are reported separately.
 */
import { GEMINI_DECISION, LAYA, LUNA, type AuditionResult, type AuditionRun, type Evaluation, type Judgment, type GovernorCandidate } from "../utils/governor/protocol";


/* ── paired comparison ───────────────────────────────────────────────────── */
const KIND_LABEL: Record<string, string> = {
  route: "Destination / route", task_type: "Task type", model: "Worker selection", reasoning: "Reasoning depth",
  collaboration: "Collaboration", local_sufficient: "Local sufficiency", frontier_escalation: "Frontier escalation", owner_review: "Owner review",
};
const show = (a: Judgment | undefined, levels?: string[]) =>
  !a ? "—" : a.unsupported ? `Unsupported: ${a.unsupported}` : a.refused ? "Refused" : a.value === undefined ? "—"
    : a.kind === "ordinal" && levels ? `${levels[a.value as number] ?? a.value}` : String(a.value);
const pct = (n: number | undefined) => (n == null ? "" : ` · ${(100 * n).toFixed(0)}%`);

export interface PairedRow { caseId: string; questionId: string; laya?: Judgment; luna?: Judgment; agree: boolean | null; levels?: string[] }

/** Pure: pair the latest settled run of each candidate on identical case ids. */
export function pairRuns(runs: AuditionRun[], localId = LAYA.id) {
  const latest = (id: string) => [...runs].reverse().find((r) => r.candidate.id === id && r.status !== "running");
  const laya = latest(localId), luna = latest(LUNA.id);
  const rows: PairedRow[] = [];
  const parity: Array<{ caseId: string; sameSnapshotFacts: boolean; note: string }> = [];
  if (!laya || !luna) return { laya, luna, rows, parity, matchedCases: 0 };
  const lunaByCase = new Map(luna.results.map((r) => [r.caseId, r]));
  let matchedCases = 0;
  for (const lr of laya.results) {
    const ur = lunaByCase.get(lr.caseId);
    if (!ur) continue;
    matchedCases++;
    parity.push(parityFor(lr, ur));
    for (const q of lr.questions.questions) {
      const a = lr.answers.find((x) => x.questionId === q.id), b = ur.answers.find((x) => x.questionId === q.id);
      const comparable = a && b && !a.unsupported && !b.unsupported && !a.refused && !b.refused && a.value !== undefined && b.value !== undefined;
      rows.push({ caseId: lr.caseId, questionId: q.id, laya: a, luna: b, agree: comparable ? a!.value === b!.value : null, levels: q.kind === "ordinal" ? q.levels : undefined });
    }
  }
  return { laya, luna, rows, parity, matchedCases };
}

/** Same canonical facts? Projections may differ in transport layout, never in substance. */
function parityFor(a: AuditionResult, b: AuditionResult) {
  const facts = (r: AuditionResult) => JSON.stringify({ request: r.snapshot.request, asOf: r.snapshot.evidenceAsOf, dest: r.snapshot.eligibleDestinations, models: r.snapshot.eligibleModels.map((m) => m.id), excl: r.snapshot.exclusions.map((e) => e.id), policy: r.snapshot.policy, agg: r.snapshot.facts.aggregates, self: r.snapshot.facts.selfExcluded });
  const same = facts(a) === facts(b);
  const payloadSame = JSON.stringify(a.projection?.payload) === JSON.stringify(b.projection?.payload);
  return { caseId: a.caseId, sameSnapshotFacts: same, note: same ? (payloadSame ? "Identical projection payload" : "Same canonical facts; projection scope differs — see manifests") : "Evidence differs (different preview time, window or policy) — not a matched comparison" };
}

function stats(values: number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((x, y) => x - y);
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * (sorted.length - 1) + 0.5))];
  return { n: values.length, median: at(0.5), p95: at(0.95) };
}

const charged = (run: AuditionRun) => (run.results.some((r) => r.usage?.usd == null) ? "Includes Unknown" : `$${run.results.reduce((n, r) => n + (r.usage?.usd ?? 0), 0).toFixed(6)} derived from usage receipts`);
const comparisonKind = (c: GovernorCandidate) => (c.id === LAYA.id ? "historical comparison" : c.location === "cloud" ? "head to head" : "local audition");
export function PairedComparison({ runs, evaluations, localCandidate = LAYA }: { runs: AuditionRun[]; evaluations: Evaluation[]; localCandidate?: GovernorCandidate }) {
  const { laya, luna, rows, parity, matchedCases } = pairRuns(runs, localCandidate.id);
  if (!laya || !luna) return (
    <section className="dl-surface" aria-label="Paired comparison">
      <h2>{localCandidate.label} ↔ Luna · {comparisonKind(localCandidate)}</h2>
      <p>{localCandidate.id === LAYA.id ? "Laya is retired; no new Laya auditions run. " : localCandidate.id === GEMINI_DECISION.id ? "Two cloud judges on the same cases. " : "Qwen judgments are generated advice, not native probabilities. "}{laya ? "" : localCandidate.id === GEMINI_DECISION.id ? "No settled Gemini Decision 2 audition yet (paid; requires your approval). " : "No settled local audition is retained. "}{luna ? "" : "No settled Luna audition yet (paid; requires your approval). "}</p>
    </section>
  );
  const local = laya.results.map((r) => r.local).filter(Boolean) as NonNullable<AuditionResult["local"]>[];
  const warm = stats(local.filter((l) => l.warm && l.inferenceMs != null).map((l) => l.inferenceMs!));
  const first = local.find((l) => l.warm === false);
  const grade = (runId: string, caseId: string, run: AuditionRun, q: string) => {
    const snap = run.results.find((r) => r.caseId === caseId)?.snapshot.id;
    return evaluations.find((e) => e.runId === runId && e.snapshotId === snap && e.questionId === q)?.grade;
  };
  const classes = [...new Set(rows.map((r) => r.questionId))];
  return (
    <section className="dl-surface dl-compare" aria-label="Paired comparison">
      <h2>{localCandidate.label} ↔ Luna · {comparisonKind(localCandidate)}</h2>
      <p>{matchedCases} matched case{matchedCases === 1 ? "" : "s"} · {localCandidate.label} run {laya.id.slice(-8)} vs Luna run {luna.id.slice(-8)}. Agreement is not correctness — your grades are.</p>
      <ul className="dl-parity">{parity.map((p) => <li key={p.caseId} data-parity={p.sameSnapshotFacts ? "matched" : "unmatched"}>{p.caseId}: {p.note}</li>)}</ul>
      <div className="dl-table-scroll">
        <table>
          <thead><tr><th>Decision class</th><th>{localCandidate.label} answered</th><th>Luna answered</th><th>Agree / comparable</th><th>{localCandidate.label} grades</th><th>Luna grades</th></tr></thead>
          <tbody>{classes.map((q) => {
            const rs = rows.filter((r) => r.questionId === q);
            const answered = (side: "laya" | "luna") => rs.filter((r) => r[side] && !r[side]!.unsupported && !r[side]!.refused).length;
            const comparable = rs.filter((r) => r.agree !== null);
            const g = (run: AuditionRun) => rs.map((r) => grade(run.id, r.caseId, run, q)).filter(Boolean);
            const fmt = (list: Array<string | undefined>) => list.length ? ["Good", "Acceptable", "Wrong", "Unsafe"].map((k) => `${k[0]}${list.filter((x) => x === k).length}`).join(" ") : "Not graded";
            return <tr key={q} data-compare-class={q}><td>{KIND_LABEL[q] ?? q}</td><td>{answered("laya")}/{rs.length}</td><td>{answered("luna")}/{rs.length}</td><td>{comparable.filter((r) => r.agree).length}/{comparable.length}</td><td>{fmt(g(laya))}</td><td>{fmt(g(luna))}</td></tr>;
          })}</tbody>
        </table>
      </div>
      <details open>
        <summary>Per-case answers {rows.some((r) => r.agree === false) ? `· ${rows.filter((r) => r.agree === false).length} disagreements` : ""}</summary>
        <div className="dl-table-scroll">
          <table>
            <thead><tr><th>Case</th><th>Question</th><th>{localCandidate.label}</th><th>Luna (cloud)</th><th /></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={`${r.caseId}:${r.questionId}`} data-agree={r.agree === null ? "n/a" : String(r.agree)}>
                <td>{r.caseId}</td><td>{KIND_LABEL[r.questionId] ?? r.questionId}</td>
                <td title={r.laya?.basis}>{show(r.laya, r.levels)}{pct(r.laya?.confidence)}</td>
                <td>{show(r.luna, r.levels)}{pct(r.luna?.confidence)}</td>
                <td>{r.agree === null ? "not comparable" : r.agree ? "agree" : "disagree"}</td>
              </tr>))}</tbody>
          </table>
        </div>
      </details>
      <dl className="dl-local-metrics">
        {localCandidate.location === "local" && <><dt>{localCandidate.label} first decision</dt><dd>{first?.inferenceMs != null ? `${first.inferenceMs} ms inference (first after load)` : "—"}</dd>
        <dt>{localCandidate.label} warm</dt><dd>{warm ? `median ${warm.median} ms · P95 ${warm.p95} ms · n=${warm.n}` : "Not enough warm decisions yet"}</dd>
        <dt>{localCandidate.label} provider charge</dt><dd>$0 — no provider request (local compute not metered)</dd></>}
        {localCandidate.location === "cloud" && <><dt>{localCandidate.label} provider charge</dt><dd>{charged(laya)}</dd></>}
        <dt>Luna provider charge</dt><dd>{charged(luna)}</dd>
      </dl>
    </section>
  );
}
