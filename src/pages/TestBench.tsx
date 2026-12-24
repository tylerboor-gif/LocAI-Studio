/**
 * TestBench (v6.6.6 §8–§18) — QUALIFY THE RELEASE.
 *
 *   Mission Control manufactures.  V&V inspects the artifact.
 *   Test Bench qualifies the factory.
 *
 * v6.8.8.12 session 2B: a fourth, GitHub Actions (components/ActionsRunner.tsx): it starts and watches the workflows on GitHub through the
 * launcher, and has nothing to do with the three below, which qualify a release from local lanes.
 * Three views, deliberately (§10): New Run · Runs · Report. No dashboard, no
 * build-history wall, no second Mission Control. The report is the feature; the
 * rest exists to produce one.
 *
 * IT IMPORTS ONLY THE BROWSER-SAFE HALF. `bench/report.ts` holds the lanes,
 * manifest, gate, delta and rendering; `bench/lanes.ts` and `bench/runner.ts`
 * execute commands and hash files through `node:*` and are not reachable from
 * here — `tests/v666-bench.ts` asserts that boundary so a later import cannot
 * quietly drag Node built-ins into the bundle.
 *
 * NOTHING HERE SPENDS MONEY (§16/§17). Deterministic lanes run local commands
 * via the bench service; Live Canary is a separate arming step that does not
 * exist as an automatic path, and AI review is off by default and can only
 * downgrade a verdict (§18).
 */
import { useCallback, useMemo, useState } from 'react';
import { parseBenchProgress } from '../utils/bench/runHistory';
import { usePublishTips } from '../components/TipsSlot';
import {
  BENCH_LANES, casesForLanes, evaluateReleaseGate, compareManifests, CURRENT_BENCH_RELEASE,
  type QualificationManifest, type BenchInputIdentity,
} from '../utils/bench';
import { BENCH_PROFILES } from '../utils/bench/profiles';
import { PERMANENT_SUITES, releaseManifest } from '../utils/bench/suites';
import { ActionsRunner } from '../components/ActionsRunner';
import { WorkQueueDevUtilities } from '../components/WorkQueueDevUtilities';
import { hasFixableFailures, canNominateBaseline, type BaselineCandidate } from '../utils/benchHandoff';
import type { BenchVerdict } from '../utils/bench';

type View = 'new' | 'runs' | 'report' | 'actions';
const VIEW_TITLE: Record<View, string> = { new: 'Configure and start a deterministic qualification run.', runs: 'Every immutable run record, newest first.', report: 'What the most recent run actually proved about this candidate.', actions: 'Start and watch the workflows that run on GitHub and on your CI Mac.' };

const VERDICT_TONE: Record<BenchVerdict, string> = {
  PROVEN: 'ok', SUPPORTED: 'ok', CONTRADICTED: 'bad', UNPROVEN: 'warn',
  OWNER_SMOKE: 'human', LIVE_CANARY: 'human', BLOCKED: 'bad',
};

/**
 * §7 (audit) — what the verdict words mean, in one place, so the report can
 * explain itself without turning into another wall of copy.
 */
const TERM_HELP: Record<string, string> = {
  Proven: 'A lane ran and every assertion it emitted passed. Evidence comes from those assertions, never from a zero exit code.',
  Contradicted: 'A lane ran and something it asserted failed, or it exited non-zero. The claim it speaks to is not settled.',
  Unaccounted: 'A required claim in the frozen build plan that nothing in this run proved, deferred or queued for a person.',
  'Human/provider queue': 'Claims a machine cannot settle: OWNER_SMOKE needs a person to look, LIVE_CANARY needs one real provider call.',
  'Plan coverage': 'Required claims in the frozen build plan that this run accounted for, out of the total the plan declares.',
  'Release gate': 'PASS only when every required claim is accounted for, no integrity failure was found, and every claim owner actually ran.',
  'Baseline Candidate': 'A nomination. It does not replace the accepted baseline — accepting one is a separate, explicit decision.',
};

/** §10.6 — a run the browser is TRACKING, not a fetch it is waiting on. */
export interface LiveBenchRun {
  token: string;
  state: 'running' | 'done' | 'failed';
  startedAt: number;
  finishedAt?: number | null;
  profile: string;
  lanes: string[];
  candidate: string;
  runId?: string | null;
  exitCode?: number | null;
  output?: string;
}

/** v6.6.6.8 TB-01 — why Run is (not) available, in the owner's words. Pure. */
export function benchReadiness(s: { baseline: boolean; contract: boolean; candidate: boolean; caseCount: number; launcher: boolean; busy: boolean }): { ready: boolean; items: Array<{ key: string; label: string; ok: boolean }>; blocker?: string } {
  const items = [
    { key: 'baseline', label: 'Baseline', ok: s.baseline },
    { key: 'contract', label: 'Build contract', ok: s.contract },
    { key: 'candidate', label: 'Candidate', ok: s.candidate },
  ];
  const missing = items.filter(i => !i.ok).map(i => i.label);
  const blocker = s.busy ? 'A run is starting.'
    : !s.launcher ? 'Cannot run: the local launcher is not connected (start LocAI with the dev launcher).'
      : missing.length ? `Cannot run Full Release: add the ${missing.join(', ')}.`
        : !s.caseCount ? 'Cannot run: no lane with cases is selected.' : undefined;
  return { ready: !blocker, items, blocker };
}

/* v6.6.6.8 TB-03 — the owner's guide to the Bench, in the page's Tips. A
   constant node (never rebuilt per render) published only while visible. */
export const BENCH_TIPS = (
  <div className="hub-tips" data-bench-tips>
    <div className="hub-tips-h">Test Bench</div>
    <p><strong>Full Release</strong> runs version, typecheck and build plus every suite the current release manifest marks release-blocking. Use it to qualify a candidate for release.</p>
    <p><strong>Targeted lanes</strong> run only the lanes you pick (Hub, Wire, UI…). Fast feedback while fixing something; a targeted run is never a release verdict.</p>
    <p><strong>Release blockers</strong> are failures in a release-blocking suite or an unaccounted required claim: the release gate refuses until they are fixed. <strong>Advisory findings</strong> are reported but do not block.</p>
    <p><strong>UNQUALIFIED</strong> means a suite has nothing that can prove anything (for example it is empty). It is never a pass, and the release gate treats it as unproven.</p>
    <p><strong>source-static vs behavior.</strong> A check that only reads source text is labelled source-static and can never satisfy a behavioral claim; behavioral claims must run production code.</p>
    <p><strong>$0 fixture canaries</strong> drive the real Hub with only the model's reply substituted, and assert zero provider calls. They prove LocAI's plumbing, not a model's intelligence.</p>
    <p><strong>Current tree vs uploaded ZIP.</strong> "Use current LocAI tree" qualifies the code this app is running from; staging a ZIP qualifies exactly that package (its identity is hashed before anything runs).</p>
    <p><strong>Build contract.</strong> The primary build plan plus any corrective addenda, in order. Later addenda may override an earlier claim; the report keeps every source.</p>
  </div>
);

export function TestBench({ runs, onRun, onStage, busy, live, onDismissLive, onSendToHubForFix, onNominateBaseline, baselineCandidates, acceptedBaseline, onAcceptBaseline, active = true }: {
  active?: boolean;
  /** Immutable run records, newest first. Loaded from docs/qualification/runs. */
  runs: QualificationManifest[];
  /** Starts a deterministic run. The page never executes anything itself. */
  onRun?: (input: { profile: string; lanes: string[]; baseline: string; plan: string; addenda?: string[]; candidate: string }) => void;
  /** Stages an owner-selected input through the bounded launcher intake. */
  onStage?: (role: 'baseline' | 'build-plan' | 'build-plan-addendum' | 'candidate', file: File) => Promise<{ path: string; name: string; bytes: number; sha256: string }>;
  busy?: boolean;
  /** §10.6 — the run currently being tracked, if any. */
  live?: LiveBenchRun | null;
  onDismissLive?: () => void;
  /** §8.1 — hand this run's exact failure evidence to a bounded Hub repair job. */
  onSendToHubForFix?: (manifest: QualificationManifest, previous: QualificationManifest | null) => void;
  /** §9.1 — nominate this candidate. Nomination, never promotion. */
  onNominateBaseline?: (manifest: QualificationManifest) => void;
  /** Existing nominations, so the report can say this run is already nominated. */
  baselineCandidates?: BaselineCandidate[];
  /** §2.2 — the accepted baseline, and the owner's explicit promotion action. */
  acceptedBaseline?: BaselineCandidate;
  onAcceptBaseline?: (candidateId: string) => void;
}) {
  usePublishTips('hub-bench', BENCH_TIPS, active);
  const [view, setView] = useState<View>(runs.length ? 'report' : 'new');
  const [profile, setProfile] = useState('full-release');
  const [lanes, setLanes] = useState<string[]>(() => BENCH_PROFILES.find(p => p.id === 'full-release')?.lanes ?? ['core']);
  const [baseline, setBaseline] = useState<{ path: string; name: string; bytes: number; sha256: string } | null>(null);
  const [plan, setPlan] = useState<{ path: string; name: string; bytes: number; sha256: string } | null>(null);
  /* v6.6.6.8 TB-04 — ordered corrective addenda after the primary plan. */
  const [addenda, setAddenda] = useState<Array<{ path: string; name: string; bytes: number; sha256: string }>>([]);
  /* ⚠️ §10.5 — THE CANDIDATE USED TO BE THE STRING '.'.
     `const candidate = '.'` meant the Test Bench could only ever qualify the
     tree it was running inside. A repair candidate, a colleague's build, or the
     ZIP the last Build From Plan job produced could not be qualified at all —
     which makes the fix-pass loop in §8 impossible. Arbitrary candidate intake
     is the input; "use the current tree" survives as the convenience it always
     should have been. */
  const [candidateFile, setCandidateFile] = useState<{ path: string; name: string; bytes: number; sha256: string } | null>(null);
  const [useCurrentTree, setUseCurrentTree] = useState(true);
  const candidate = useCurrentTree ? '.' : (candidateFile?.path ?? '');
  const [stageError, setStageError] = useState('');
  const [selected, setSelected] = useState(0);
  const [openClaim, setOpenClaim] = useState<string | null>(null);

  const current = runs[selected] ?? null;
  const previous = runs[selected + 1] ?? null;
  const gate = useMemo(() => (current ? evaluateReleaseGate(current) : null), [current]);
  const delta = useMemo(() => (current ? compareManifests(previous, current) : null), [current, previous]);
  const caseCount = useMemo(() => casesForLanes(lanes, profile).length, [lanes, profile]);
  const manifest = useMemo(() => releaseManifest(CURRENT_BENCH_RELEASE), []);

  const toggleLane = useCallback((id: string) => {
    setLanes(prev => (prev.includes(id) ? prev.filter(l => l !== id) : [...prev, id]));
  }, []);
  const stage = useCallback(async (role: 'baseline' | 'build-plan' | 'build-plan-addendum' | 'candidate', file: File) => {
    if (!onStage) return;
    setStageError('');
    try {
      const input = await onStage(role, file);
      if (role === 'baseline') setBaseline(input);
      else if (role === 'build-plan-addendum') setAddenda(a => [...a, input]);
      else if (role === 'candidate') { setCandidateFile(input); setUseCurrentTree(false); }
      else setPlan(input);
    } catch (error) { setStageError(error instanceof Error ? error.message : String(error)); }
  }, [onStage]);

  return (
    <div className="bench" data-page="test-bench">
      {/* §10.1 — ONE page title. The studio shell already renders "Test Bench"
          from the nav registry (`StudioPageHeader`); the page's own <h1> was
          the duplicate and is gone. The sub-line and the view tabs stay. */}
      <header className="bench-head">
        <div>
          {/* §7 (audit) — the shell already titles this page; a second line of
              explanatory copy at the top was redundant chrome. The meaning now
              lives on the terms themselves, as tooltips. */}
        </div>
        {/* audit §2 — a compact floating cluster, not a page-width slab. */}
        <nav className="bench-views" role="tablist" aria-label="Test Bench views" data-bench-actions>
          {(['new', 'runs', 'report', 'actions'] as const).map(v => (
            <button key={v} type="button" role="tab" aria-selected={view === v}
              className={`bench-view-btn ${view === v ? 'on' : ''}`}
              onClick={() => setView(v)}
              title={VIEW_TITLE[v]}>
              {v === 'new' ? 'New run' : v === 'runs' ? `Runs${runs.length ? ` (${runs.length})` : ''}` : v === 'actions' ? 'GitHub Actions' : 'Report'}
            </button>
          ))}
        </nav>
      </header>

      {/* v6.6.6.9 G3 — a launched run never vanishes: its status stays visible
          above EVERY view (New run / Runs / Report) until dismissed. */}
      {live && (() => {
        const prog = parseBenchProgress(live.output);
        const end = live.finishedAt ?? undefined;
        const elapsed = Math.max(0, Math.round(((end ?? Date.now()) - live.startedAt) / 1000));
        const reportIdx = live.runId ? runs.findIndex(r => (r as { runId?: string }).runId === live.runId) : -1;
        return (
          <div className={`bench-status bench-status-${live.state}`} role="status" aria-live="polite" data-bench-status={live.state}>
            <strong>{live.state === 'running' ? 'Running' : live.state === 'done' ? 'Complete' : 'Failed'}</strong>
            <code>{live.runId ?? live.token}</code>
            <span>started {new Date(live.startedAt).toLocaleTimeString()}{end ? ` · finished ${new Date(end).toLocaleTimeString()}` : ''} · {elapsed}s</span>
            {prog && <span data-bench-progress>{prog.done}/{prog.total} cases{live.state === 'running' && prog.current ? ` · ${prog.current}` : ''}</span>}
            {live.state !== 'running' && <span data-bench-outcome>exit {live.exitCode ?? '—'}</span>}
            {reportIdx >= 0 && <button type="button" className="btn btn-primary btn-sm" data-open-report onClick={() => { setSelected(reportIdx); setView('report'); }}>Open report</button>}
            {live.state !== 'running' && onDismissLive && <button type="button" className="hub-linkbtn" onClick={onDismissLive}>Dismiss</button>}
          </div>
        );
      })()}

      {/* v6.6.6.9 G1 — each view has ONE deliberate scroll owner (the page no
          longer hides overflow and leaves New run / Runs unreachable). */}
      <div className="bench-scroll" data-scroll-owner={view} tabIndex={-1}>
      {view === 'actions' && <ActionsRunner active={active} />}

      {view === 'new' && (
        <section className="bench-card">
          {/* v6.6.6.8 TB-03 — what this page is for, in the owner's terms. */}
          <div className="bench-purpose" data-bench-purpose>
            <p><strong>Test Bench qualifies a candidate against LocAI's permanent behavioral contracts and this release's build contract.</strong> Deterministic runs cost $0.</p>
            <dl className="bench-input-guide">
              <div><dt>Baseline</dt><dd>The version or tree the candidate is compared against (usually the last accepted release ZIP).</dd></div>
              <div><dt>Build contract</dt><dd>What the release promised to change: the primary build plan plus any corrective addenda, in order.</dd></div>
              <div><dt>Candidate</dt><dd>The tree or package being qualified: the current LocAI working tree, or an uploaded ZIP.</dd></div>
            </dl>
          </div>
          <h2 className="bench-h2">Inputs</h2>
          <p className="hub-fine">Each input is identified by hash before anything runs. An absent comparison input blocks the release verdict without discarding what the lanes prove.</p>
          <div className="bench-inputs" data-shared-intake>
            <label className="bench-input-card"><strong>Baseline</strong><span>{baseline ? baseline.name : 'Choose the comparison ZIP'}</span>
              {baseline && <small>{(baseline.bytes / 1048576).toFixed(1)} MB · SHA {baseline.sha256.slice(0, 12)} · staged</small>}
              <input type="file" accept=".zip,application/zip" onChange={e => { const f = e.target.files?.[0]; if (f) void stage('baseline', f); }} />
              {/* §2.3 — the accepted baseline is usable here without locating
                  the old ZIP again, whenever its source is still on disk. */}
              {acceptedBaseline?.frozenPath && (
                <button type="button" className={`bench-candidate-current ${baseline?.path === acceptedBaseline.frozenPath ? 'on' : ''}`}
                  data-use-accepted-baseline
                  aria-pressed={baseline?.path === acceptedBaseline.frozenPath}
                  onClick={() => setBaseline({ path: acceptedBaseline.frozenPath!, name: acceptedBaseline.candidateLabel, bytes: acceptedBaseline.frozenBytes ?? 0, sha256: acceptedBaseline.candidateSha256 })}
                  title={`Accepted baseline, promoted from qualification run ${acceptedBaseline.qualificationRunId}.`}>
                  Use accepted baseline · {acceptedBaseline.candidateLabel}
                </button>
              )}
            </label>
            {/* v6.6.6.8 TB-04 — the BUILD CONTRACT: one primary plan + ordered corrective addenda. */}
            <div className="bench-input-card" data-build-contract>
              <strong>Build contract</strong>
              <span>{plan ? plan.name : 'Choose the primary build plan (Markdown)'}</span>
              {plan && <small>Primary · {plan.bytes.toLocaleString()} bytes · SHA {plan.sha256.slice(0, 12)} · staged</small>}
              <label className="bench-candidate-pick"><span>{plan ? 'Replace primary plan' : 'Stage primary plan'}</span>
                <input type="file" accept=".md,text/markdown,text/plain" onChange={e => { const f = e.target.files?.[0]; if (f) void stage('build-plan', f); }} />
              </label>
              {addenda.length > 0 && (
                <ol className="bench-addenda" data-addenda>
                  {addenda.map((a, i) => (
                    <li key={a.sha256 + i} data-addendum={i + 1}>
                      <span>Addendum {i + 1} · {a.name}</span><small>SHA {a.sha256.slice(0, 12)}</small>
                      <button type="button" className="hub-linkbtn" aria-label={`Remove addendum ${i + 1}`} onClick={() => setAddenda(x => x.filter((_, j) => j !== i))}>Remove</button>
                    </li>
                  ))}
                </ol>
              )}
              <label className="bench-candidate-pick"><span>Add corrective addendum</span>
                <input type="file" accept=".md,text/markdown,text/plain" disabled={!plan} data-add-addendum onChange={e => { const f = e.target.files?.[0]; if (f) void stage('build-plan-addendum', f); }} />
              </label>
              <small className="hub-fine">Later addenda may explicitly override an earlier claim; the report keeps every source and override.</small>
            </div>
            <div className="bench-input-card" data-candidate-intake>
              <strong>Candidate</strong>
              {/* v6.6.6.9 G2 — the selection is AFFIRMED, never a silent true → true. */}
              <span className="bench-candidate-ack" data-candidate-selected={useCurrentTree ? 'current-tree' : candidateFile ? 'zip' : 'none'}>
                {useCurrentTree ? '✓ Current LocAI tree selected · identity calculated immediately before run'
                  : candidateFile ? `✓ ZIP selected · ${candidateFile.name} · ${(candidateFile.bytes / 1048576).toFixed(1)} MB · SHA ${candidateFile.sha256.slice(0, 12)}`
                    : 'No candidate selected — stage a ZIP or use the current tree'}
              </span>
              <label className="bench-candidate-pick">
                <span>Stage a candidate</span>
                <input type="file" accept=".zip,application/zip"
                  onChange={e => { const f = e.target.files?.[0]; if (f) void stage('candidate', f); }} />
              </label>
              <button type="button" className={`bench-candidate-current ${useCurrentTree ? 'on' : ''}`}
                aria-pressed={useCurrentTree}
                onClick={() => setUseCurrentTree(true)}>
                {useCurrentTree ? '✓ Using current LocAI tree' : 'Use current LocAI tree'}
              </button>
            </div>
          </div>
          {stageError && <p className="bench-stage-error" role="alert">{stageError}</p>}

          <h2 className="bench-h2">Lanes</h2>
          <label className="hub-field bench-profile"><span>Qualification profile</span>
            <select value={profile} onChange={e => { const id = e.target.value; setProfile(id); setLanes(BENCH_PROFILES.find(p => p.id === id)?.lanes ?? []); }}>
              {BENCH_PROFILES.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </label>
          <div className="bench-lanes">
            {BENCH_LANES.map(l => {
              const n = casesForLanes([l.id]).length;
              return (
                <button key={l.id} type="button" aria-pressed={lanes.includes(l.id)} disabled={!n}
                  className={`bench-lane ${lanes.includes(l.id) ? 'on' : ''}`}
                  title={n ? `${n} deterministic case${n === 1 ? '' : 's'}` : 'No cases are defined for this lane yet.'}
                  onClick={() => toggleLane(l.id)}>
                  <span className="bench-lane-name">{l.label}</span>
                  <small className="bench-lane-desc">{l.description}</small>
                  <span className="bench-lane-count">{n || '—'}</span>
                </button>
              );
            })}
          </div>

          {/* v6.6.6.6 Gate K4 — Work Queue developer fixtures live here, not on the production queue. */}
          <WorkQueueDevUtilities />

          {/* v6.6.6.6 Gate B — the permanent suites and the release manifest.
              Suites are stable folders; the manifest only says which ones block
              this release and which regressions are new in it. */}
          <details className="bench-suites" data-permanent-suites>
            <summary>
              <span>Permanent suites · release manifest v{CURRENT_BENCH_RELEASE}</span>
              <small className="hub-fine">{manifest?.releaseBlocking.length ?? 0} release-blocking · {manifest?.newRegressions.length ?? 0} new regressions</small>
            </summary>
            {/* v6.6.6.8 TB-02 — a bounded, keyboard-scrollable pane; the summary stays visible. */}
            <ul className="bench-suite-list" data-suites-pane tabIndex={0} role="region" aria-label="Permanent suites">
              {PERMANENT_SUITES.map(s => (
                <li key={s.id} data-suite={s.id} data-blocking={manifest?.releaseBlocking.includes(s.id) ? 'yes' : 'no'}>
                  <strong>{s.label}</strong>
                  <small className="hub-fine">{s.description}{s.replacesHubPreset ? ` · formerly the “${s.replacesHubPreset}” Hub preset` : ''}</small>
                  <span className={`bench-suite-chip ${manifest?.releaseBlocking.includes(s.id) ? 'on' : ''}`}>{manifest?.releaseBlocking.includes(s.id) ? 'Blocks release' : 'Advisory'}</span>
                </li>
              ))}
            </ul>
          </details>

          {/* §16 — the run policy card. Everything that could cost money, stated
              before the button, not after the invoice. */}
          <div className="bench-policy" data-run-policy>
            <span className="bench-policy-item ok">$0 deterministic</span>
            <span className="bench-policy-item">Network: off</span>
            <span className="bench-policy-item">Live canary: disarmed</span>
            <span className="bench-policy-item">AI review: off</span>
            <span className="bench-policy-item">{caseCount} case{caseCount === 1 ? '' : 's'} selected</span>
            <span className="bench-policy-item">Dependencies: offline</span>
          </div>

          {/* v6.6.6.8 TB-01 — a disabled Run always says exactly what is missing. */}
          {(() => {
            const ready = benchReadiness({ baseline: !!baseline, contract: !!plan, candidate: useCurrentTree || !!candidateFile, caseCount, launcher: !!onRun, busy: !!busy });
            return (
              <div className="bench-run-row" data-run-readiness={ready.ready ? 'ready' : 'blocked'}>
                <ul className="bench-readiness" aria-label="Release inputs">
                  {ready.items.map(i => <li key={i.key} data-ready-item={i.key} data-ok={i.ok ? 'yes' : 'no'}><span aria-hidden>{i.ok ? '✓' : '✕'}</span> {i.label}</li>)}
                </ul>
                <button type="button" className="btn btn-primary" data-run-bench
                  disabled={!ready.ready}
                  onClick={() => onRun?.({ profile, lanes, baseline: baseline?.path ?? '', plan: plan?.path ?? '', addenda: addenda.map(a => a.path), candidate })}>
                  {busy ? 'Starting…' : `Run ${caseCount} deterministic case${caseCount === 1 ? '' : 's'}`}
                </button>
                {!ready.ready && <p className="bench-run-blocker" role="status" data-run-blocker>{ready.blocker}</p>}
              </div>
            );
          })()}

          {/* ── §10.6 — NO FIRE-AND-FORGET QUALIFICATION ────────────────────
              A run has an id, a state and an end. The browser tracks it rather
              than holding a pending fetch, so "still running" and "the launcher
              died" are distinguishable and a completed run points at the
              immutable record it wrote. */}
          {live && (
            <div className={`bench-live ${live.state}`} data-live-run>
              <div className="bench-live-head">
                <span className={`bench-verdict ${live.state === 'running' ? 'human' : live.state === 'done' ? 'ok' : 'bad'}`}
                  title={live.state === 'running' ? 'The runner is still executing lanes.' : live.state === 'done' ? 'The run finished and wrote an immutable record. A refused gate is still a completed run.' : 'The run produced no immutable manifest; nothing was recorded as evidence.'}>
                  {live.state === 'running' ? 'RUNNING' : live.state === 'done' ? 'COMPLETE' : 'FAILED'}
                </span>
                <code>{live.runId ?? live.token}</code>
                <span className="hub-fine">
                  {live.profile} · {live.lanes.join(', ')} · candidate <code>{live.candidate}</code>
                </span>
              </div>
              <span className="hub-fine">
                started {new Date(live.startedAt).toLocaleTimeString()}
                {live.finishedAt ? ` · finished ${new Date(live.finishedAt).toLocaleTimeString()}` : ' · in progress'}
                {typeof live.exitCode === 'number' ? ` · exit ${live.exitCode}` : ''}
              </span>
              {live.state === 'done' && (
                <span className="hub-fine">
                  The immutable record is written. A refused gate is not a failed run — open Report to read what the lanes proved.
                </span>
              )}
              {live.state === 'failed' && (
                <span className="hub-fine">This run produced no immutable manifest. Nothing was recorded as evidence.</span>
              )}
              {live.output && <details className="bench-live-output"><summary>Runner output</summary><pre>{live.output}</pre></details>}
              {live.state !== 'running' && onDismissLive && (
                <button type="button" className="hub-linkbtn" onClick={onDismissLive}>Dismiss</button>
              )}
            </div>
          )}
          {!onRun && <p className="hub-fine">Start LocAI with <code>npm run dev</code> to enable the bounded local Test Bench controller.</p>}
        </section>
      )}

      {view === 'runs' && (
        <section className="bench-card">
          <h2 className="bench-h2">Runs</h2>
          {!runs.length && <p className="hub-fine">No runs yet. A run is immutable once written, and the version-named qualification file is a promoted alias of one of them.</p>}
          <ul className="bench-runs">
            {runs.map((r, i) => {
              const g = evaluateReleaseGate(r);
              return (
                <li key={`${r.generatedAt}-${i}`}>
                  <button type="button" className={`bench-run ${i === selected ? 'on' : ''}`}
                    onClick={() => { setSelected(i); setView('report'); }}>
                    <span className={`bench-verdict ${g.ok ? 'ok' : 'bad'}`}>{g.ok ? 'PASS' : 'FAIL'}</span>
                    <span className="bench-run-id">{r.candidate}</span>
                    <span className="hub-fine">{new Date(r.generatedAt).toLocaleString()}</span>
                    <span className="hub-fine">{r.claims.filter(c => c.verdict === 'PROVEN').length} proven</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {view === 'report' && (current ? (
        <section className="bench-card bench-card--report" data-bench-report>
          {/* §14 — the summary a person reads first. */}
          <div className="bench-summary">
            <strong>
              {current.claims.filter(c => c.verdict === 'PROVEN').length} Proven ·{' '}
              {current.claims.filter(c => c.verdict === 'CONTRADICTED').length} Contradicted ·{' '}
              {current.ownerSmoke.length} Owner Smoke · {current.liveCanaries.length} Live Canary
            </strong>
            {delta && (
              <span className="hub-fine">
                +{delta.newlyProven.length} newly proven · {delta.regressions.length} regressions
                {delta.promoted.length ? ` · ${delta.promoted.length} promoted` : ''}
              </span>
            )}
          </div>

          <div className={`bench-gate ${gate?.ok ? 'ok' : 'bad'}`}>
            <strong title={TERM_HELP['Release gate']}>Release gate: {gate?.ok ? 'PASS' : 'FAIL'}</strong>
            {gate?.reasons.map(r => <span key={r} className="bench-gate-reason">{r}</span>)}
            {!gate?.ok && gate?.evidenceCollected && (
              /* A blocked gate is not an absence of evidence. */
              <span className="hub-fine">
                Lanes still ran: {gate.laneSummary?.proven} proven, {gate.laneSummary?.contradicted} contradicted,
                {' '}{gate.laneSummary?.unproven} unproven.
              </span>
            )}
          </div>

          {/* ── §8.1/§9.1 — WHAT THIS RUN LETS YOU DO NEXT ──────────────────
              A red run and a green run each end with one useful action, and
              until v6.6.6.1 neither had anywhere to go. Both are explicit: the
              fix pass creates a job for the owner to approve, and the
              nomination does NOT replace the accepted baseline. */}
          <div className="bench-actions" data-run-actions>
            {hasFixableFailures(current) && (
              <div className="bench-action">
                <button type="button" className="btn btn-primary" data-send-to-hub
                  disabled={!onSendToHubForFix}
                  onClick={() => onSendToHubForFix?.(current, previous)}>
                  ⇢ Send to Hub for Fix
                </button>
                <span className="hub-fine">
                  Creates a bounded repair job carrying this run's exact evidence — failing assertions with their
                  source references, the commands and their exit codes, the frozen plan and claim manifest, and the
                  candidate identity. You approve it before anything runs; nothing repairs itself.
                </span>
              </div>
            )}
            {(() => {
              const nomination = canNominateBaseline(current, !!gate?.ok);
              const already = baselineCandidates?.find(c => c.qualificationRunId === current.runId);
              if (!nomination.ok && !already) return null;
              return (
                <div className="bench-action">
                  <button type="button" className="btn btn-primary" data-mark-baseline title={TERM_HELP['Baseline Candidate']}
                    disabled={!onNominateBaseline || !nomination.ok || !!already}
                    onClick={() => onNominateBaseline?.(current)}>
                    {already ? `◆ Nominated · ${already.promotionState}` : '◆ Mark as Baseline Candidate'}
                  </button>
                  <span className="hub-fine">
                    {already
                      ? 'This candidate is nominated. Promoting it to the accepted baseline is a separate, explicit decision.'
                      : 'Nominates this exact candidate. It does not replace the accepted baseline — a later failed candidate can never overwrite it.'}
                  </span>
                  {/* §2.2 — the explicit promotion. Nothing promotes on its own. */}
                  {already && already.promotionState === 'nominated' && (
                    <button type="button" className="btn btn-ghost" data-accept-baseline
                      disabled={!onAcceptBaseline}
                      onClick={() => onAcceptBaseline?.(already.id)}
                      title="Makes this nominated candidate the accepted baseline future runs compare against. Durable, and reversible only by promoting another.">
                      ◆ Accept as Baseline
                    </button>
                  )}
                  {acceptedBaseline && (
                    <span className="hub-fine" data-accepted-baseline>
                      Accepted baseline: {acceptedBaseline.candidateLabel} ({acceptedBaseline.candidateSha256.slice(0, 12)}) · run {acceptedBaseline.qualificationRunId}
                    </span>
                  )}
                </div>
              );
            })()}
          </div>

          <div className="bench-pipeline" aria-label="Qualification pipeline">
            {[
              ['1', 'Inputs', current.inputs?.every(i => i.present) ? 'Identified' : 'Incomplete'],
              ['2', 'Deterministic lanes', `${current.tests.passed} passed`],
              ['3', 'Plan coverage', `${current.planCoverage.accounted}/${current.planCoverage.total} accounted`],
              ['4', 'Release gate', gate?.ok ? 'PASS' : 'FAIL'],
            ].map(([step, label, state]) => <div className="bench-pipeline-step" key={step}><b>{step}</b><span>{label}</span><small>{state}</small></div>)}
          </div>

          {/* §7 — each figure explains itself on hover/focus. */}
          <div className="bench-metrics">
            {([
              ['Proven', current.claims.filter(c => c.verdict === 'PROVEN').length],
              ['Contradicted', current.claims.filter(c => c.verdict === 'CONTRADICTED').length],
              ['Unaccounted', current.planCoverage.unaccounted.length],
              ['Human/provider queue', current.ownerSmoke.length + current.liveCanaries.length],
            ] as Array<[string, number]>).map(([label, value]) => (
              <div key={label} className="bench-metric" tabIndex={0} title={TERM_HELP[label]}>
                <strong>{value}</strong><span>{label}</span>
              </div>
            ))}
          </div>

          <section className="bench-coverage" aria-label="Build plan coverage">
            <div><strong>Corrective plan coverage</strong><span>{current.planCoverage.accounted} accounted · {current.planCoverage.deferred} deferred · {current.planCoverage.unaccounted.length} missing</span></div>
            <progress max={Math.max(1, current.planCoverage.total)} value={current.planCoverage.accounted + current.planCoverage.deferred} />
          </section>

          {delta && <section className="bench-delta" aria-label="Regression delta">
            <div><strong>{delta.trueRegressions.length}</strong><span>True regressions</span></div>
            <div><strong>{delta.inheritedDefects.length}</strong><span>Inherited defects</span></div>
            <div><strong>{delta.resolvedBaselineDefects.length}</strong><span>Baseline defects fixed</span></div>
            <div><strong>{delta.baselineKnownFailures.length}</strong><span>Baseline known red</span></div>
          </section>}

          <h2 className="bench-h2">Claims and evidence</h2>
          <div className="bench-claim-list">
              {current.claims.map(c => (
                <article key={c.id} className="bench-claim-card">
                  <div>
                    <button type="button" className="bench-claim-btn"
                      aria-expanded={openClaim === c.id}
                      onClick={() => setOpenClaim(openClaim === c.id ? null : c.id)}>
                      {c.title}
                    </button>
                    {/* §15 — forensic detail lives in the drawer, not the default view. */}
                    {openClaim === c.id && (
                      <ul className="bench-evidence">
                        {c.evidence.map((e, i) => (
                          <li key={i}><code>{e.kind}</code> <code>{e.ref}</code>{e.detail ? ` — ${e.detail}` : ''}</li>
                        ))}
                        {!c.evidence.length && <li className="hub-fine">No evidence was recorded for this claim.</li>}
                      </ul>
                    )}
                  </div>
                  <span className={`bench-verdict ${VERDICT_TONE[c.verdict]}`}>{c.verdict}</span>
                  <span className="hub-fine">{c.evidence[0] ? `${c.evidence[0].kind}: ${c.evidence[0].ref}` : '—'}</span>
                </article>
              ))}
          </div>

          {(current.ownerSmoke.length > 0 || current.liveCanaries.length > 0) && (
            <>
              <h2 className="bench-h2">Needs a person</h2>
              <p className="hub-fine">These do not block packaging. They are what the machine cannot settle.</p>
              <ul className="bench-human">
                {current.ownerSmoke.map(s => <li key={s}><span className="bench-verdict human">OWNER_SMOKE</span> {s}</li>)}
                {current.liveCanaries.map(s => <li key={s}><span className="bench-verdict human">LIVE_CANARY</span> {s}</li>)}
              </ul>
            </>
          )}

          {current.deferments.length > 0 && (
            <>
              <h2 className="bench-h2">Explicit deferments</h2>
              <ul className="bench-human">{current.deferments.map(d => <li key={d}>{d}</li>)}</ul>
            </>
          )}

          <BenchInputs inputs={(current as QualificationManifest & { inputs?: BenchInputIdentity[] }).inputs} manifest={current} />
        </section>
      ) : (
        <section className="bench-card"><p className="hub-fine">No run selected. Start one from New run.</p></section>
      ))}
      </div>
    </div>
  );
}

/** §9 — the identity of what was compared, always visible on the report. */
function BenchInputs({ inputs, manifest }: { inputs?: BenchInputIdentity[]; manifest: QualificationManifest }) {
  return (
    <>
      <h2 className="bench-h2">Inputs</h2>
      <ul className="bench-human">
        {inputs?.length
          ? inputs.map(i => (
            <li key={i.role}>
              <code>{i.role}</code> {i.present ? i.label : <em>absent</em>}
              {i.sha256 ? <span className="hub-fine"> · {i.identityBasis ?? 'hash'} <code>{i.sha256.slice(0, 16)}</code></span> : null}
            </li>
          ))
          : (
            <>
              <li><code>baseline</code> {manifest.baseline || <em>absent</em>}</li>
              <li><code>candidate</code> {manifest.candidate}</li>
              <li><code>build plan</code> {manifest.buildPlan || <em>absent</em>}</li>
            </>
          )}
      </ul>
    </>
  );
}
