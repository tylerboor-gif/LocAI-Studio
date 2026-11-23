import { createPortal } from "react-dom";
import { TestLabShell } from "../components/TestLabShell";
import { useCallback, useLayoutEffect, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { NavigationPlan } from "../utils/testLab/commands";
import {
  EXPERIMENTS,
  LEGACY_EXPERIMENTS,
  legacyComposerRecord,
  loadExperiments,
  saveExperiment,
  proposalFileName,
  type ExperimentRecord,
  type ExperimentStatus,
} from "../utils/testLab/experiments";
import { emitTestLabEvent } from "../utils/testLab/events";
import { TestPlans } from "../components/TestPlans";
import { type RadialContext, type RadialSource, type RehearsalReceipt } from "../components/RadialSendTo";
import type { CloudProviderId } from "../globalNavigation";
import TaiAppHost from "../components/TaiAppHost";
import { hostFacts, testLabFacts, TEST_LAB_DEFAULTS, TAI_SETTINGS_VIEWS, loadTestLabView, resolveTestLabView, saveTestLabView, settingsAreaFor, takeRequestedTestLabView, type TaiTestLabFacts } from "../utils/tai/hostBridge";

/** v6.8.5 voice closure (#60) introduced TAI Tuning as a second view of the SAME TAI. v6.8.6.3 Stage 2 Gate C: the header
 *  row is TAI's settings home instead (TAI Companion · TAI Voice · What TIA can do · TAI Activity · TAI Diagnostics ·
 *  Native capabilities); each settings pill is a view, not an experiment, with no lifecycle record (the experiments store
 *  is unchanged, so earlier builds still read it). The retired "TAI Tuning" id maps to TAI Voice. */
const TEST_LAB_TABS = [...EXPERIMENTS, ...TAI_SETTINGS_VIEWS];

/**
 * Test Lab presents TIA; it is neither TIA's brain nor her lifetime. Since v6.8.5.3 (Gate A) the app-shell TaiAppHost
 * owns the session, composer and the one companion; this page owns the experiment's lifecycle records and tells the
 * host where its stage, tuning view and rails are (taiHostBridge). Without an app host (standalone, tests) it mounts
 * that same host inline.
 */

export function TestLab({
  active = true, settingsRailEl, usageRailEl,
  onNavigate, xaiApiKey, radialContext = { catalogs: {}, connections: [] }, onTaiImageDraft, hostedTai = false,
}: {
  active?: boolean;
  settingsRailEl?:HTMLElement|null;
  usageRailEl?:HTMLElement|null;
  radialContext?: RadialContext;
  onTaiImageDraft?: (receipt: RehearsalReceipt, source: RadialSource) => void | Promise<void>;
  onRadialNavigate?: (provider: CloudProviderId, page: string, image: string) => Promise<void>;
  loadGalleryImage?: (id:string)=>Promise<string>;
  onNavigate: (plan: NavigationPlan) => Promise<void>;
  /** Used only for the loopback xAI client-secret request when the launcher has no server-side key. */
  xaiApiKey?: string;
  /** v6.8.5.3 Gate A — the app shell mounts the persistent TAI host; this page only presents it. */
  hostedTai?: boolean;
}) {
  const [records, setRecords] = useState<ExperimentRecord[] | null>(null),
    [selected, setSelected] = useState<string>(() => loadTestLabView() ?? EXPERIMENTS[0].id),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [planSheet, setPlanSheet] = useState(false),
    [planCount, setPlanCount] = useState<number | null>(null),
    [notice, setNotice] = useState("");
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    void loadExperiments()
      .then((records) => { if (!cancelled) setRecords(records); })
      .catch((e) => { if (!cancelled) setError(String(e)); });
    return () => { cancelled = true; };
  }, [active]);
  const record = records?.find((r) => r.id === selected) ?? null;
  const taiRecord = records?.find((r) => r.id === "tai-companion") ?? null;
  const taiMounted = !!taiRecord && taiRecord.status !== "archived";
  const experiment = EXPERIMENTS.find((e) => e.id === selected) ?? EXPERIMENTS[0];
  const settingsArea = settingsAreaFor(selected), tuningView = settingsArea != null;
  /* Gate C: saved navigation (this browser) and the cross-page "Open in Test Lab" request (Decision Lab). */
  useEffect(() => { saveTestLabView(selected); }, [selected]);
  useEffect(() => {
    if (!active) return;
    const t = setTimeout(() => {   // after the commit, so becoming active never renders twice synchronously
      const want = takeRequestedTestLabView();
      if (want && want !== selected) { setSelected(want); const next = TEST_LAB_TABS.find(e => e.id === want); if (next) emitTestLabEvent({ type: "experiment.changed", experimentId: next.id, name: next.name }); }
    }, 0);
    return () => clearTimeout(t);
  }, [active, selected]);
  const setRecord = (next: ExperimentRecord) =>
    setRecords((list) => (list ?? []).map((r) => (r.id === next.id ? next : r)));

  /* v6.8.5.3 Gate A — tell the persistent host where TIA is presented. */
  const host = useSyncExternalStore(hostFacts.subscribe, hostFacts.get, hostFacts.get);
  const [stageEl, setStageEl] = useState<HTMLElement | null>(null), [tuningEl, setTuningEl] = useState<HTMLElement | null>(null);
  const requestView = useCallback((requested: string) => {
    const id = resolveTestLabView(requested);
    const view = TAI_SETTINGS_VIEWS.find(v => v.id === id);
    if (view && selected !== view.id) { setSelected(view.id); emitTestLabEvent({ type: "experiment.changed", experimentId: view.id, name: view.name }); }
  }, [selected]);
  const stageModeFact = selected === "tai-companion" && taiMounted && !!record && record.status !== "archived";
  const facts = useMemo<TaiTestLabFacts>(() => ({
    active, selected: selected === "tai-companion", tuningView, settingsArea, stageMode: stageModeFact, taiMounted: records ? taiMounted : null,
    stageEl, tuningEl, settingsRailEl: settingsRailEl ?? null, usageRailEl: usageRailEl ?? null, requestView,
  }), [active, selected, tuningView, settingsArea, stageModeFact, records, taiMounted, stageEl, tuningEl, settingsRailEl, usageRailEl, requestView]);
  useLayoutEffect(() => { if (hostedTai) testLabFacts.set(facts); }, [hostedTai, facts]);
  useLayoutEffect(() => () => { if (hostedTai) testLabFacts.set({ ...TEST_LAB_DEFAULTS }); }, [hostedTai]);

  const lifecycle = async (status: ExperimentStatus) => {
    if (!record) return;
    setBusy(true);
    setError("");
    try {
      setRecord(await saveExperiment(record, status));
      setNotice(
        status === "promotion-plan"
          ? "Production proposal saved locally. No production behavior changed."
          : `Experiment status saved: ${status}.`,
      );
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };
  const legacy = legacyComposerRecord(records);
  const contextNode = (
    <div className="taui-context" data-taui-context>
      <p className="taui-eyebrow">Test Lab · home-screen prototype</p>
      <h2 className="taui-title">{experiment.name}</h2>
      <p>Talk or type to TIA; “/” prepares a destination draft. Nothing sends, spends or acts on its own.</p>
      <dl className="taui-facts"><dt>Lifecycle</dt><dd>{record?.status ?? "Loading…"}</dd><dt>Production authority</dt><dd>None · experiment only</dd></dl>
    </div>
  );
  /* v6.8.3.1 G-01 — the TAI experiment owns the canvas as a prototype of the future home screen. */
  const stageMode = stageModeFact;
  const lifecycleBlock = record && (
          <div className="tl-lifecycle">
            <h3>Owner evaluation</h3>
            <label>
              Notes
              <textarea
                aria-label="Owner evaluation notes"
                value={record.note}
                onChange={(e) => setRecord({ ...record, note: e.target.value })}
                placeholder="What worked? What should change before production?"
              />
            </label>
            <div className="tl-actions">
              <button
                className="btn btn-ghost"
                disabled={busy}
                onClick={() => void lifecycle(record.status)}
              >
                Save notes
              </button>
              <button
                className="btn btn-ghost"
                disabled={busy}
                onClick={() => void lifecycle("owner-tested")}
              >
                Mark owner-tested
              </button>
              <button
                className="btn btn-ghost"
                disabled={busy || record.status === "experiment"}
                title={
                  record.status === "experiment"
                    ? "Record owner testing before proposing promotion"
                    : "Create a proposal; does not install production behavior"
                }
                onClick={() => void lifecycle("promotion-plan")}
              >
                Promote — create plan
              </button>
              <button
                className="btn btn-ghost"
                data-bundle-experiments
                aria-expanded={planSheet}
                title="Group several Test Lab experiments into a local owner-evaluation plan. Does not promote or install anything."
                onClick={() => setPlanSheet(true)}
              >
                Bundle experiments{planCount ? ` · ${planCount}` : ""}
              </button>
              <button
                className="btn btn-ghost"
                disabled={busy}
                onClick={() => void lifecycle("archived")}
              >
                Archive
              </button>
            </div>
            <p className="hub-fine">
              <strong>Promote</strong> proposes a later production build of this experiment.{" "}
              <strong>Bundle</strong> groups experiments into a local test plan — nothing is promoted.
            </p>
            {record.plan && (
              <details>
                <summary>Production proposal</summary>
                <pre>{record.plan}</pre>
                <button
                  className="btn btn-ghost"
                  onClick={() => {
                    const url = URL.createObjectURL(
                      new Blob([record.plan!], { type: "text/markdown" }),
                    );
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = proposalFileName(record.id);
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                  }}
                >
                  Download proposal
                </button>
              </details>
            )}
          </div>
  );
  const legacyPanel = selected === "tai-companion" && legacy && (
    <details className="tl-legacy" data-legacy-composer>
      <summary>Universal Composer evaluation (retired {LEGACY_EXPERIMENTS[0].retiredIn}, merged into TAI) · read-only</summary>
      <dl><dt>Status</dt><dd>{legacy.status}</dd><dt>Owner notes</dt><dd>{legacy.note || "None recorded"}</dd>{legacy.updatedAt ? <><dt>Last saved</dt><dd>{new Date(legacy.updatedAt).toLocaleString()}</dd></> : null}</dl>
      {legacy.plan && <><pre>{legacy.plan}</pre><button className="btn btn-ghost" onClick={() => { const url = URL.createObjectURL(new Blob([legacy.plan!], { type: "text/markdown" })); const a = document.createElement("a"); a.href = url; a.download = proposalFileName(legacy.id); a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }}>Download Composer proposal</button></>}
      <p className="hub-fine">Kept exactly as saved. TIA's own proposal is separate and never borrows this one.</p>
    </details>
  );
  return (
    <TestLabShell
      active={active}
      experiments={TEST_LAB_TABS}
      selected={selected}
      status={record?.status ?? "Loading…"}
      immersive={stageMode || tuningView}
      onSelect={(id) => {
        if (id === selected) return;
        setSelected(id);
        setNotice("");
        const next = TEST_LAB_TABS.find((e) => e.id === id);
        if (next) emitTestLabEvent({ type: "experiment.changed", experimentId: next.id, name: next.name });
      }}
    >
      <TestPlans open={planSheet} onClose={() => setPlanSheet(false)} currentExperimentId={selected} onCount={setPlanCount} />
      {!stageMode && !tuningView && <><div className="tl-title">
        <h2>{experiment.name}</h2>
        <span className="tl-status">Prototype</span>
      </div>
      <p>
        {selected === "tai-companion"
          ? "Type or speak to TIA. “/” opens a destination with an unsent draft; plain text and voice talk to TIA. Nothing sends, spends or acts on its own."
          : "Pick an image, then a provider, then a Generate destination. Nothing is sent."}
      </p></>}
      {(error || host.error) && (
        <div role="alert" className="tl-error">
          {error || host.error}
        </div>
      )}
      {tuningView ? null : !record ? (
        <div>
          <p role="status">Experiment controls unavailable until local storage loads.</p>
          {error && (
            <button
              className="btn btn-ghost"
              onClick={() => {
                setError("");
                void loadExperiments()
                  .then(async (records) => {
                    await host.refreshComposer?.();
                    setRecords(records);
                  })
                  .catch((e) => setError(String(e)));
              }}
            >
              Retry local storage
            </button>
          )}
        </div>
      ) : record.status === "archived" ? (
        <div>
          <p>This experiment is archived. Its notes and proposal are kept.</p>
          <button
            className="btn btn-ghost"
            disabled={busy}
            onClick={() => void lifecycle(record.priorStatus ?? "experiment")}
          >
            Restore experiment
          </button>
        </div>
      ) : null}
      {/* One TaiCompanion instance at one stable tree position, mounted for as long as Test Lab is, so its single
          canvas survives experiment switches and can live docked. It now hosts the conversation surface. */}
      {/* One TIA for all of LocAI (v6.8.5.3 Gate A): the app-shell host renders the stage into this slot and TAI
          Tuning into the next; standalone, the same host mounts here inline. */}
      {hostedTai ? <>
        <div ref={setStageEl} data-tai-stage-slot style={{ display: "contents" }} />
        {tuningView && <div ref={setTuningEl} data-tai-tuning-slot style={{ display: "contents" }} />}
        {stageModeFact && host.contextEl && createPortal(contextNode, host.contextEl)}
        {selected === "tai-companion" && host.lifecycleEl && createPortal(<>{lifecycleBlock}{legacyPanel}</>, host.lifecycleEl)}
      </> : <TaiAppHost embedded={{ facts, lifecycle: selected === "tai-companion" ? <>{lifecycleBlock}{legacyPanel}</> : undefined, context: contextNode }}
        onNavigate={onNavigate} xaiApiKey={xaiApiKey} radialContext={radialContext} onTaiImageDraft={onTaiImageDraft} />}
      {notice && <p role="status">{notice}</p>}
    </TestLabShell>
  );
}
