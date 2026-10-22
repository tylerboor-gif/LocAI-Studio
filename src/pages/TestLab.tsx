import { createPortal } from "react-dom";
import { createTaiTranscriptRecorder } from "../utils/tai/transcriptStore";
import { createSessionEvidence } from "../utils/tai/sessionEvidence";
import { createLookRetention } from "../utils/tai/lookRetention";
import { cachedAppearance, cacheAppearance, saveAppearance, type SavedAppearanceDoc } from "../utils/tai/appearancePrefs";
import { TaiAppearancePanel } from "../components/TaiAppearancePanel";
import { APP_VERSION } from "../types";
import { TaiSessionUsage } from "../components/TaiSessionUsage";
import { TaiTranscriptHistory } from "../components/TaiTranscriptHistory";
import { subscribeGeminiLiveProfiles, geminiLiveProfilesVersion, readGeminiLiveProfiles } from "../utils/tai/geminiLiveProfiles";
import { TaiRetrievalApprovals } from "../components/TaiRetrievalApprovals";
import {loadTaiBehavior,saveTaiBehavior} from '../utils/tai/behaviorPrefs';
import {TaiBehaviorEditor} from '../components/tai/TaiBehaviorEditor';
import { useTaiVoices } from '../utils/tai/useVoiceDiscovery';
import { TestLabShell } from "../components/TestLabShell";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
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
import { useLabComposer } from "../utils/testLab/useLabComposer";
import { LabComposer, LabComposerHelp } from "../components/LabComposer";
import { TestPlans } from "../components/TestPlans";
import { type RadialContext, type RadialSource, type RehearsalReceipt } from "../components/RadialSendTo";
import type { CloudProviderId } from "../globalNavigation";
import { TaiCompanion } from "../components/tai/TaiCompanion";
import { readDroppedImageText } from "../utils/tai/senses/vision";
import { createMemoryObserver } from "../utils/tai/memory/observer";
import { armAmbient, getAmbient } from "../utils/tai/ambient/ambient";
import { useAmbientLifecycle } from "../utils/tai/ambient/useAmbientLifecycle";
import { TaiAlwaysOnPanel } from "../components/TaiAlwaysOnPanel";
import { createQwenResponder } from "../utils/tai/qwenResponder";
import { nativeEnsure } from "../utils/tai/nativeClient";
import { TaiNativeRail, TaiRailStatus } from "../components/TaiNativeRail";
import { TaiVisionEvidence, TaiVisionInspect } from "../components/TaiVisionEvidence";
import { discardLook, lookState, lookVision, subscribeLook } from "../utils/tai/senses/look";
import type { TaiTransportOption, TaiModelCardView } from "../components/tai/TaiConversation";
import { TaiModelSettings } from "../components/TaiModelSettings";
import { MODEL_CARDS, cardForMode, configId, modelConfigValues, subscribeModelConfig, modelConfigVersion, type TaiConfigValues } from "../utils/tai/modelConfig";
import { createTaiController, TRANSPORT_ORDER, TRANSPORT_LABEL } from "../utils/tai/host";
import { testLabObserver } from "../utils/tai/testLabBridge";
import { createTaiTelemetry } from "../utils/tai/telemetry/session";
import { createTypedRouter } from "../utils/tai/router/router";
import { loadVoicePrefs, saveVoicePrefs, loadTaiTransportPreference, saveTaiTransportPreference, type VoicePrefs } from "../utils/tai/voicePrefs";
import type { TaiReadiness, TaiSessionMode } from "../utils/tai/sessionProtocol";
import { READINESS_COPY } from '../utils/tai/sessionProtocol';
import { VoicePill, ComposerReadiness } from '../components/tai/TaiConversation';
import { TaiTuningWorkspace, type TuningArea } from "../components/TaiTuningWorkspace";
import { createTuningSession } from "../utils/tai/tuning/tuningSession";

/** v6.8.5 voice closure (#60) — a second view of the SAME TAI, beside TAI Companion in the Test Lab header. It is a view,
 *  not an experiment: it has no lifecycle record (the experiments store is unchanged, so earlier builds still read it). */
const TAI_TUNING_VIEW = { id: "tai-tuning", name: "TAI Tuning", description: "Live voice calibration for the same TAI: levels, thresholds and turn-taking, applied without restarting him." } as const;
const TEST_LAB_TABS = [...EXPERIMENTS, TAI_TUNING_VIEW];

/** v6.8.5.2 (#69) — the curated model cards as plain data for TAI's conversation view. Provider accents stay in the rail. */
const CARD_MODES: Record<string, TaiModelCardView["modes"]> = {
  "apple-intelligence": [{ mode: "apple-intelligence", label: "Apple voice" }], qwen: [{ mode: "qwen-local", label: "Apple voice" }, { mode: "qwen-text", label: "Text only" }],
  "qwen-apple": [{ mode: "qwen-apple", label: "Apple voice" }], "xai-realtime": [{ mode: "xai-realtime", label: "Grok voice" }],
  "gemini-live-free": [{ mode: "gemini-live-free", label: "Gemini voice" }], "gemini-live-paid": [{ mode: "gemini-live-paid", label: "Gemini voice" }],
};
const ACCENT: Record<string, TaiModelCardView["accent"]> = { "apple-intelligence": "apple", qwen: "qwen", "qwen-apple": "hybrid", "xai-realtime": "xai", "gemini-live-free": "gemini", "gemini-live-paid": "gemini" };
const TAI_CARDS: TaiModelCardView[] = MODEL_CARDS.map(c => ({ id: c.id, title: c.title, family: c.family, modes: CARD_MODES[c.id], residency: c.residency, egress: c.egress, voice: c.voice, model: c.model, note: c.note, accent: ACCENT[c.id] }));
/** Identity of the settings a mode would start with (an approval for a paid or Live session is bound to it). */
const startConfigId = (mode: TaiSessionMode, v: TaiConfigValues) => { const card = MODEL_CARDS.find(c => c.id === cardForMode(mode)); return card?.sections.length ? card.sections.map(s => configId(s, v[s])).join("+") : undefined; };

/** v6.8.5 M9 — local voice options that can listen ambiently (LocAI Voice). */
const AMBIENT_MODES: ReadonlySet<TaiSessionMode> = new Set(["qwen-apple", "apple-intelligence", "qwen-local"]);
/** v6.8.5 M6 — text in a dropped image, read by LocAI Senses on this Mac (one consent per image; nothing kept). */
const readImageText = async (dataUri: string, signal: AbortSignal) => { const r = await readDroppedImageText(dataUri, { signal }); return { text: r.text, lines: r.lines.length }; };

/**
 * Test Lab hosts TAI; it is not TAI's brain. This page owns LocAI authority for the experiment — navigation via
 * the Composer, starting/stopping the TAI Live Session, lifecycle records — and hands TAI only state + callbacks.
 */

export function TestLab({
  active = true, settingsRailEl, usageRailEl,
  onNavigate, xaiApiKey, radialContext = { catalogs: {}, connections: [] }, onTaiImageDraft,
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
}) {
  const [records, setRecords] = useState<ExperimentRecord[] | null>(null),
    [selected, setSelected] = useState<string>(EXPERIMENTS[0].id),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [planSheet, setPlanSheet] = useState(false),
    [planCount, setPlanCount] = useState<number | null>(null),
    [notice, setNotice] = useState("");
  /* ── TAI Live Session: one reusable controller per Test Lab mount ── */
  const [transcriptStatus,setTranscriptStatus]=useState('');

  const [xaiApiKeyRef] = useState(() => ({ key: undefined as string | undefined }));
  const [evidenceContextRef] = useState(() => ({ current: radialContext }));
  evidenceContextRef.current = radialContext;
  const [testLabObserverRef]=useState(()=>testLabObserver());
  const [memoryObserver] = useState(() => createMemoryObserver());   // v6.8.5 M7: TAI learns what the owner asks him to remember
  const [telemetry] = useState(() => createTaiTelemetry());
  /* v6.8.5.1 #65 — each retained conversation carries its own evidence (lifecycle, turn telemetry references, window-scoped
     LocAI Voice counters, calibration, consent, looks) inside the existing transcript record. */
  const [sessionEvidence] = useState(() => createSessionEvidence({ telemetryRecords: () => telemetry.records() }));
  const [recorder]=useState(()=>createTaiTranscriptRecorder(setTranscriptStatus,{evidence:sessionEvidence}));
  const [lookRetention] = useState(() => createLookRetention());   // v6.8.5.2: the owner's per-frame Save image with conversation
  const [tuningSession] = useState(() => createTuningSession());   // TAI Tuning drafts, answers and evidence survive tab switches
  const [controller] = useState(() => createTaiController({ observe: (event,session)=>{testLabObserverRef(event,session);recorder.observe(event,session);lookRetention.observe(event,session);telemetry.observe(event,session);memoryObserver.observe(event,session);tuningSession.observe(event,session);}, getXaiApiKey: () => xaiApiKeyRef.key, getEvidenceContext: () => evidenceContextRef.current, onHybridEvent: e => telemetry.onHybridEvent(e), route: createTypedRouter() }));
  xaiApiKeyRef.key = xaiApiKey || undefined;
  const profileVersion = useSyncExternalStore(subscribeGeminiLiveProfiles,geminiLiveProfilesVersion);
  const session = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  const [transportState, setTransportState] = useState<Partial<Record<TaiSessionMode, { available: boolean | null; reason?: string; readiness?: TaiReadiness }>>>({});
  const voiceAdapterFor = useCallback((mode: TaiSessionMode) => controller.adapterFor(mode), [controller]);
  const { voices, discovery: voiceDiscovery, load: loadVoices } = useTaiVoices(voiceAdapterFor);
  const [voiceIds, setVoiceIds] = useState<VoicePrefs>(() => loadVoicePrefs());
  const [preferredMode, setPreferredMode] = useState(loadTaiTransportPreference);
  const [behavior,setBehavior]=useState(()=>loadTaiBehavior());
  const [sessionBusy, setSessionBusy] = useState(false);
  /* v6.8.5.2 — the model-card settings, and what the live session started with (session-bound settings stay as started). */
  const configVersion = useSyncExternalStore(subscribeModelConfig, modelConfigVersion);
  const [startedWith, setStartedWith] = useState<TaiConfigValues | null>(null);
  const composer = useLabComposer({ active, onNavigate, onSay: async (text) => { await controller.say(text); } });
  const composerHint = session.mode === "text" ? "Notes mode records text without a model. Select and start Local Qwen text/Apple voice, Grok or Gemini Live for replies." : "Enter sends this to TAI in the current session.";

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
  const tuningView = selected === TAI_TUNING_VIEW.id;
  /* v6.8.5.1 #57 — TAI's saved look: this browser's copy of the saved file restores it on launch without any request;
     Save writes the launcher's file first and only then updates the copy. */
  const [savedLook, setSavedLook] = useState<SavedAppearanceDoc | null>(() => cachedAppearance());
  const appearance = useMemo(() => ({
    saved: savedLook?.source === "saved" && savedLook.appearance ? { appearance: savedLook.appearance, savedAt: savedLook.savedAt ?? null } : null,
    onSave: async (look: import("../components/tai/TaiCompanion").TaiAppearance) => {
      try { const doc = await saveAppearance(look as unknown as Record<string, unknown>, APP_VERSION); cacheAppearance(doc); setSavedLook(doc); return { ok: true, message: "Saved" }; }
      catch (e) { return { ok: false, message: e instanceof Error ? e.message : String(e) }; }
    },
  }), [savedLook]);
  /* v6.8.5.1 #54/#60 — the diagnostics moved from the rail into TAI Tuning; the chosen Tuning area survives tab switches. */
  const [tuningArea, setTuningArea] = useState<TuningArea>("voice");
  const openDiagnostics = useCallback(() => {
    setTuningArea("diagnostics");
    if (selected !== TAI_TUNING_VIEW.id) { setSelected(TAI_TUNING_VIEW.id); emitTestLabEvent({ type: "experiment.changed", experimentId: TAI_TUNING_VIEW.id, name: TAI_TUNING_VIEW.name }); }
  }, [selected]);
  const setRecord = (next: ExperimentRecord) =>
    setRecords((list) => (list ?? []).map((r) => (r.id === next.id ? next : r)));

  /* v6.8.5.1 (#59) — a look's image lives only while Test Lab is open; an unused capture ends with the session. */
  useEffect(() => { if (!active) discardLook("left-test-lab"); }, [active]);
  useEffect(() => () => discardLook("left-test-lab"), []);
  const lookSessionLive = !["idle", "stopped", "error"].includes(session.state);
  const look = useSyncExternalStore(subscribeLook, lookState);
  const vision = useMemo(() => lookVision(look), [look]);
  const lookOwner = useRef({ epoch: session.epoch, mode: session.mode });
  useEffect(() => {
    const changed = lookOwner.current.epoch !== session.epoch || lookOwner.current.mode !== session.mode;
    lookOwner.current = { epoch: session.epoch, mode: session.mode };
    if (!lookSessionLive || changed) discardLook(changed ? "mode-changed" : "session-ended");
  }, [lookSessionLive, session.mode, session.epoch]);
  /* No idle background listening: leaving Test Lab, archiving TAI or unmounting ends any live session. */
  useEffect(() => { if (!active || !taiMounted) void controller.stop(!active ? "Test Lab closed" : "TAI unavailable"); }, [active, taiMounted, controller]);
  useEffect(() => () => { void controller.stop("Test Lab unmounted").finally(()=>recorder.dispose()); }, [controller,recorder]);

  /* Readiness is probed only when the owner picks a transport — nothing touches the network on render, and a probe
     never opens a paid connection or a microphone. */
  /* v6.8.3.1 A-03 — every probe shows "checking" first and is epoch-guarded: a slow earlier answer can never
     overwrite a later one, and readiness is forgotten when Test Lab is left (it is re-checked on return). */
  const [probeSeq] = useState(() => ({ n: 0, latest: {} as Partial<Record<TaiSessionMode, number>> }));
  const probe = useCallback(async (mode: TaiSessionMode) => {
    if (mode === "text" || mode === "fixture") return;
    const seq = ++probeSeq.n; probeSeq.latest[mode] = seq;
    setTransportState((x) => ({ ...x, [mode]: { available: null, readiness: "checking" } }));
    const a = controller.adapterFor(mode);
    let result: { available: boolean | null; reason?: string; readiness?: TaiReadiness };
    try { const r = a ? await a.availability() : { available: false, reason: "Not installed", state: "unavailable" as const }; result = { available: r.available, reason: r.reason, readiness: r.state ?? (r.available ? "ready" : "unavailable") }; }
    catch (e) { result = { available: false, reason: String(e instanceof Error ? e.message : e), readiness: "launcher-offline" }; }
    finally { a?.dispose(); }
    if (probeSeq.latest[mode] !== seq) return;               // superseded by a newer check
    setTransportState((x) => ({ ...x, [mode]: result }));
  }, [controller, probeSeq]);
  const previousSessionState = useRef(session.state);
  useEffect(() => {
    const previous = previousSessionState.current;
    previousSessionState.current = session.state;
    if (active && taiMounted && !['idle','stopped','error'].includes(previous) && ['stopped','error'].includes(session.state)) void probe(session.mode);
  }, [session.state, session.mode, probe, active, taiMounted]);
  useEffect(() => { if (!active) { probeSeq.latest = {}; setTransportState({}); } }, [active, probeSeq]);

  const transports = useMemo<TaiTransportOption[]>(() => TRANSPORT_ORDER.map((mode) => {
    const a = mode === "text" ? null : controller.adapterFor(mode);
    const d = a?.disclosure;
    a?.dispose();
    return {
      mode, label: TRANSPORT_LABEL[mode], available: transportState[mode]?.available ?? (mode === "text" || mode === "fixture" ? true : null), reason: transportState[mode]?.reason,
      readiness: mode === "text" || mode === "fixture" ? "ready" : transportState[mode]?.readiness,
      resumeExpiresAt:a?.resumptionAvailable?.(voiceIds[mode]??null)?.expiresAt,
      costClass:d?.costClass,tokenRatesLabel:d?.tokenRatesLabel,profileId:d?.profileId,profileRevision:d?.profileRevision,tier:d?.tier,
      egress: d?.egress ?? "none", billing: d?.billing ?? "Nothing is sent anywhere.", privacy: d?.privacy ?? "Typed text stays in this session.",
      ratePerMinuteUsd: d?.ratePerMinuteUsd ?? null, rateSource: d?.rateSource ?? null, rateAsOf: d?.rateAsOf ?? null,
      bargeIn: a?.capabilities.bargeIn ?? "stop-control-only",
      configId: startConfigId(mode, modelConfigValues()),
    };
  }), [controller, transportState, profileVersion, session.recovery, session.sessionId, voiceIds, configVersion]);

  // Successful validation metadata is not a credential replacement.
  const profileRevisions = useMemo(() => readGeminiLiveProfiles().map(p=>`${p.id}:${p.revision}`).join('|'), [profileVersion]);
  useEffect(() => { probeSeq.latest['gemini-live-free']=++probeSeq.n;probeSeq.latest['gemini-live-paid']=++probeSeq.n;
    setTransportState(x=>({...x,'gemini-live-free':undefined,'gemini-live-paid':undefined})); },[profileRevisions,probeSeq]);
  const startSession = async (mode: TaiSessionMode, consent?: import("../utils/tai/sessionController").TaiPaidConsent) => {
    setSessionBusy(true); setError("");
    setStartedWith(modelConfigValues());
    try { await controller.start(mode, { voiceId: voiceIds[mode] ?? null, consent, behavior }); }
    catch (e) { setError(String(e instanceof Error ? e.message : e)); }
    finally { setSessionBusy(false); }
  };
  /* v6.8.5 M9 — ambient listening (armed by the owner each time) and Always on (warm brain, background layer). */
  const liveState = useCallback(() => controller.getSnapshot().state, [controller]);
  const stopSession = useCallback((reason: string) => controller.stop(reason), [controller]);
  const { ambient, endAmbient } = useAmbientLifecycle({ active, sessionState: session.state, liveState, stopSession });
  const [ambientError, setAmbientError] = useState("");
  const live = !["idle", "stopped", "error"].includes(session.state);
  const canArm = AMBIENT_MODES.has(preferredMode) && !live && !sessionBusy;
  const armAmbientListening = async (o: { wakePhrases: string[]; minutes: number }) => {
    setAmbientError("");
    if (!AMBIENT_MODES.has(preferredMode)) { setAmbientError("Choose a local voice option first."); return; }
    try { await armAmbient(o); await startSession(preferredMode); if (["idle", "stopped", "error"].includes(controller.getSnapshot().state)) throw new Error(controller.getSnapshot().error?.reason ?? "The session did not start."); }
    catch (e) { await endAmbient("session-ended"); setAmbientError(String(e instanceof Error ? e.message : e)); }
  };
  const warmBrain = () => {
    // Always on: keep the selected local brain loaded (Qwen) and LocAI Senses running (Apple). Explicit, owner-started.
    if (preferredMode === "qwen-apple" || preferredMode === "qwen-local") void createQwenResponder({ stopOnClose: false }).prepare?.(new AbortController().signal).catch(() => undefined);
    if (preferredMode === "qwen-apple" || preferredMode === "apple-intelligence") void nativeEnsure("senses").catch(() => undefined);
  };
  const chooseVoice = (mode: TaiSessionMode, id: string) => { const next = { ...voiceIds, [mode]: id || undefined }; setVoiceIds(next); saveVoicePrefs(next); };
  // A running session owns its transport and voice. Menu choices update the existing next-session preference only.
  const composerLive = !['idle', 'stopped', 'error'].includes(session.state) && session.mode !== 'text';
  const composerMode = composerLive ? session.mode : preferredMode;
  const composerReadiness = transportState[composerMode];
  const composerHasVoice = ['apple-local', 'qwen-local', 'apple-intelligence', 'qwen-apple', 'xai-realtime', 'gemini-live-free', 'gemini-live-paid'].includes(composerMode);
  const composerStatus = composerReadiness?.readiness
    ? `${READINESS_COPY[composerReadiness.readiness]}${composerReadiness.reason ? ` · ${composerReadiness.reason}` : ''}`
    : ['text','fixture'].includes(composerMode) ? 'No provider call · Notes and rehearsal only'
    : ['qwen-local','qwen-text','qwen-apple','apple-intelligence','apple-local'].includes(composerMode) ? 'Loads locally on Start · No provider call'
    : 'Readiness not checked · No session started';
  const composerCompactStatus = composerReadiness?.readiness ? READINESS_COPY[composerReadiness.readiness]
    : ['text','fixture'].includes(composerMode) ? 'No provider call'
    : ['qwen-local','qwen-text','qwen-apple','apple-intelligence','apple-local'].includes(composerMode) ? 'Local · Not started' : 'Not checked';
  const composerFeedback = <span title={composerStatus} data-composer-readiness-state={composerReadiness?.readiness??'unchecked'}>{composerCompactStatus}</span>;
  const composerControls = <>
    {composerHasVoice ? <VoicePill key={composerMode} compact label="Voice" mode={composerMode} value={voiceIds[composerMode]} voices={voices[composerMode]} discovery={voiceDiscovery[composerMode]}
      onOpen={() => loadVoices(composerMode)} onRefresh={() => loadVoices(composerMode, true)} onPick={id => chooseVoice(composerMode, id)}
      sessionNote={composerLive ? `Active voice: ${session.voice.label ?? session.voice.id ?? 'default'}. Changes apply when you start a new session.` : undefined} />
      : <button className="btn btn-ghost taui-voice-pill" disabled title="This transport has no spoken voice.">Voice · text only</button>}
    <ComposerReadiness mode={composerMode} readiness={composerReadiness?.readiness} reason={composerReadiness?.reason} onProbe={() => void probe(composerMode)} />
  </>;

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
  /* v6.8.3.1 G-01 — the TAI experiment owns the canvas as a prototype of the future home screen. */
  const stageMode = selected === "tai-companion" && taiMounted && !!record && record.status !== "archived";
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
      <p className="hub-fine">Kept exactly as saved. TAI's own proposal is separate and never borrows this one.</p>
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
          ? "Type or speak to TAI. “/” opens a destination with an unsent draft; plain text and voice talk to TAI. Nothing sends, spends or acts on its own."
          : "Pick an image, then a provider, then a Generate destination. Nothing is sent."}
      </p></>}
      {error && (
        <div role="alert" className="tl-error">
          {error}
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
                    await composer.refresh();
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
      {usageRailEl&&active&&taiMounted&&createPortal(<><p className="tai-fine" data-tai-usage-provenance>Retained session facts · {session.mode}{session.billing ? ` · ${session.billing.profileId} · ${session.billing.tier}` : ''}. Separate from the next selected transport.</p><TaiSessionUsage session={session}/><TaiAlwaysOnPanel ambient={ambient} modeLabel={TRANSPORT_LABEL[preferredMode] ?? preferredMode} canArm={canArm} error={ambientError} onArm={o => void armAmbientListening(o)} onDisarm={() => void endAmbient("owner")} onWarm={warmBrain}/><TaiRailStatus onOpenDiagnostics={openDiagnostics}/></>,usageRailEl)}
      {taiMounted && (
        <TaiCompanion
          active={active}
          renderSettings={settingsRailEl && active ? node=>createPortal(node,settingsRailEl) : undefined}
          imageDraft={onTaiImageDraft ? { context: radialContext, onOpenDraft: onTaiImageDraft, onReadText: readImageText, onAskTai: text => { void controller.say(`Here is text read from an image I gave you:\n\n${text.slice(0, 4000)}`); } } : undefined}
          selected={selected === "tai-companion"}
          ambient={{ armed: ambient.armed, wakePhrase: ambient.wakePhrases[0] ?? "Hey TAI" }}
          vision={vision}
          appearance={appearance}
          lifecycle={selected === "tai-companion" ? <>{lifecycleBlock}{legacyPanel}</> : undefined}
          context={stageMode ? (
            <div className="taui-context" data-taui-context>
              <p className="taui-eyebrow">Test Lab · home-screen prototype</p>
              <h2 className="taui-title">{experiment.name}</h2>
              <p>Talk or type to TAI; “/” prepares a destination draft. Nothing sends, spends or acts on its own.</p>
              <dl className="taui-facts"><dt>Lifecycle</dt><dd>{record?.status ?? "Loading…"}</dd><dt>Production authority</dt><dd>None · experiment only</dd></dl>
            </div>
          ) : undefined}
          conversation={{
            session, transports, voices, voiceDiscovery, voiceIds, preferredMode, onSelectMode:mode=>{setPreferredMode(mode);saveTaiTransportPreference(mode);}, busy: sessionBusy,
            cards: TAI_CARDS, modelSettings: (mode, isLive) => <TaiModelSettings mode={mode} live={isLive} startedWith={isLive ? startedWith : null} />,
            usagePanel:!usageRailEl?<TaiSessionUsage session={session}/>:undefined,
            historyPanel:<TaiTranscriptHistory session={session} saveStatus={transcriptStatus} flush={recorder.flush} current={recorder.current}/>,
            behaviorEditor: <TaiBehaviorEditor saved={behavior} appliedHash={session.behaviorHash} live={!["idle","stopped","error"].includes(session.state)} onSave={text=>setBehavior(saveTaiBehavior(text))}/>,
            onVoice: chooseVoice, onLoadVoices: loadVoices, onProbe: (mode) => void probe(mode), composerOwnsControls: true,
            onStart: (mode, consent) => void (getAmbient().armed ? endAmbient("owner").then(() => startSession(mode, consent)) : startSession(mode, consent)),   // a live session ends ambient first
            onStop: () => { discardLook("session-ended"); void controller.stop("stopped by owner"); },
            onInterrupt: () => void controller.interrupt("stop-control"),
            composer: <LabComposer m={composer} quick controls={composerControls} feedback={composerFeedback} conversationHint={composerHint} />,
            renderComposer: (presentation, o) => <LabComposer m={composer} quick controls={composerControls} feedback={composerFeedback} presentation={presentation} autoFocus={o?.autoFocus} conversationHint={composerHint} />,
            approvals:<TaiRetrievalApprovals/>,tools: <LabComposerHelp m={composer}/>,
            vision:<TaiVisionEvidence session={session} onAsk={text=>controller.say(text)} onStartLocal={()=>startSession("qwen-local")}/>,
            renderVisionEvidence:(s,responseId,onClose)=><TaiVisionInspect session={s} responseId={responseId} onClose={onClose}/>,
          }}
        />
      )}
      {/* v6.8.5 voice closure — TAI Tuning: the same session and controller; TAI docks while this view is open. */}
      {tuningView && active && <TaiTuningWorkspace session={session} tuningSession={tuningSession} area={tuningArea} onArea={setTuningArea}
        onInterruptionPolicy={() => void (controller.currentAdapter as { setInterruptionPolicy?: () => Promise<void> } | null)?.setInterruptionPolicy?.().catch(() => undefined)}
        diagnostics={<TaiNativeRail onRate={telemetry.rate} sessionLive={live}/>}
        appearance={<TaiAppearancePanel current={savedLook} onDoc={setSavedLook}/>} />}
      {notice && <p role="status">{notice}</p>}
    </TestLabShell>
  );
}
