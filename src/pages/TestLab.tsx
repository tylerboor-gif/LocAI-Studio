import { createPortal } from "react-dom";
import { TestLabShell } from "../components/TestLabShell";
import { useCallback, useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { NavigationPlan } from "../utils/testLab/commands";
import { emitTestLabEvent } from "../utils/testLab/events";
import { type RadialContext, type RadialSource, type RehearsalReceipt } from "../components/RadialSendTo";
import type { CloudProviderId } from "../globalNavigation";
import TaiAppHost from "../components/TaiAppHost";
import { hostFacts, testLabFacts, TEST_LAB_DEFAULTS, TAI_SETTINGS_VIEWS, loadTestLabView, resolveTestLabView, saveTestLabView, settingsAreaFor, takeRequestedTestLabView, type TaiTestLabFacts } from "../utils/tai/hostBridge";

const COMPANION = { id: "tai-companion", name: "TIA Companion" } as const;
const VIEWS: ReadonlyArray<{ id: string; name: string }> = [COMPANION, ...TAI_SETTINGS_VIEWS];

/**
 * TIA's pages (v6.8.8.3 Gate B: her own top-bar tab; before, the Hub's Test Lab). This component presents TIA; it is
 * neither her brain nor her lifetime. The app-shell TaiAppHost owns the session, composer and the one companion; this
 * page tells the host where its stage, settings view and rails are (taiHostBridge). Without an app host (standalone,
 * tests) it mounts that same host inline.
 *
 * Which page shows is the app's route (`view`, from the `tia-…` page id); standalone it keeps its own. The experiment
 * lifecycle that Test Lab carried (owner evaluation, promote, bundle, archive) is out of the UI: TIA is not an
 * experiment any more, and an archived record can no longer switch her off. Its saved records are untouched.
 */
export function TestLab({
  active = true, settingsRailEl, usageRailEl, view, onView,
  onNavigate, xaiApiKey, radialContext = { catalogs: {}, connections: [] }, onTaiImageDraft, hostedTai = false,
}: {
  active?: boolean;
  settingsRailEl?: HTMLElement | null;
  usageRailEl?: HTMLElement | null;
  /** The view the app's route selects (a view id, current or retired). Absent standalone. */
  view?: string;
  /** Ask the app to open a view's page (the route stays the app's). Absent standalone. */
  onView?: (id: string) => void;
  radialContext?: RadialContext;
  onTaiImageDraft?: (receipt: RehearsalReceipt, source: RadialSource) => void | Promise<void>;
  onRadialNavigate?: (provider: CloudProviderId, page: string, image: string) => Promise<void>;
  loadGalleryImage?: (id: string) => Promise<string>;
  onNavigate: (plan: NavigationPlan) => Promise<void>;
  /** Used only for the loopback xAI client-secret request when the launcher has no server-side key. */
  xaiApiKey?: string;
  /** v6.8.5.3 Gate A — the app shell mounts the persistent TAI host; this page only presents it. */
  hostedTai?: boolean;
}) {
  const [own, setOwn] = useState<string>(() => loadTestLabView() ?? COMPANION.id);
  const selected = resolveTestLabView(view) ?? own;
  const select = useCallback((requested: string) => {
    const id = resolveTestLabView(requested);
    if (!id || id === selected) return;
    if (onView) onView(id); else setOwn(id);
    const next = VIEWS.find(v => v.id === id);
    if (next) emitTestLabEvent({ type: "experiment.changed", experimentId: next.id, name: next.name });
  }, [selected, onView]);
  const settingsArea = settingsAreaFor(selected), tuningView = settingsArea != null, companion = selected === COMPANION.id;
  /* Saved navigation (this browser) and a request made from another page ("Open This Mac" from Check-up). */
  useEffect(() => { saveTestLabView(selected); }, [selected]);
  useEffect(() => {
    if (!active) return;
    const t = setTimeout(() => { const want = takeRequestedTestLabView(); if (want) select(want); }, 0);   // after the commit
    return () => clearTimeout(t);
  }, [active, select]);

  /* v6.8.5.3 Gate A — tell the persistent host where TIA is presented. */
  const host = useSyncExternalStore(hostFacts.subscribe, hostFacts.get, hostFacts.get);
  const [stageEl, setStageEl] = useState<HTMLElement | null>(null), [tuningEl, setTuningEl] = useState<HTMLElement | null>(null);
  const facts = useMemo<TaiTestLabFacts>(() => ({
    active, selected: companion, tuningView, settingsArea, stageMode: companion, taiMounted: true,
    stageEl, tuningEl, settingsRailEl: settingsRailEl ?? null, usageRailEl: usageRailEl ?? null, requestView: select,
  }), [active, companion, tuningView, settingsArea, stageEl, tuningEl, settingsRailEl, usageRailEl, select]);
  useLayoutEffect(() => { if (hostedTai) testLabFacts.set(facts); }, [hostedTai, facts]);
  useLayoutEffect(() => () => { if (hostedTai) testLabFacts.set({ ...TEST_LAB_DEFAULTS }); }, [hostedTai]);

  const contextNode = (
    <div className="taui-context" data-taui-context>
      <h2 className="taui-title">{COMPANION.name}</h2>
      <p>Talk or type to TIA; “/” prepares a destination draft. Nothing sends, spends or acts on its own.</p>
    </div>
  );
  return (
    <TestLabShell active={active} view={selected} name={VIEWS.find(v => v.id === selected)?.name ?? COMPANION.name} companion={companion}>
      {host.error && <div role="alert" className="tl-error">{host.error}</div>}
      {/* One TIA for all of LocAI (v6.8.5.3 Gate A): the app-shell host renders the stage into the first slot and the
          selected settings page into the next; standalone, the same host mounts here inline. The stage slot keeps its
          tree position on every page, so her one canvas is never remounted. */}
      {hostedTai ? <>
        <div ref={setStageEl} data-tai-stage-slot style={{ display: "contents" }} />
        {tuningView && <div ref={setTuningEl} data-tai-tuning-slot style={{ display: "contents" }} />}
        {companion && host.contextEl && createPortal(contextNode, host.contextEl)}
      </> : <TaiAppHost embedded={{ facts, context: contextNode }}
        onNavigate={onNavigate} xaiApiKey={xaiApiKey} radialContext={radialContext} onTaiImageDraft={onTaiImageDraft} />}
    </TestLabShell>
  );
}
