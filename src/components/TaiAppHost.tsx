import { launcherClaims, registerActionClaimTransport } from '../utils/tai/capabilities/actionClaims';
import { readHeyTia, subscribeHeyTia, heyTiaRevision, heyTiaRearms, heyTiaWantsListening, HEY_TIA_MINUTES } from '../utils/tai/ambient/heyTia';   // v6.8.8.7 s4 (D3)
import { TaiDocumentCard } from './TaiDocumentCard';
import { attachDocument, attachedDocument, clearAttachedDocument, DOCUMENT_ATTACH_TYPES, isDocumentFile, subscribeAttachedDocument } from '../utils/tai/documents/inPlay';
import type { TaiDocumentAttach } from './tai/TaiImageDrop';
/** v6.8.8.9 s3 (D4.1): the composer's document attach, handed to TIA's image drop (components/tai calls no launcher). */
const TAI_DOCUMENT_ATTACH: TaiDocumentAttach = { types: DOCUMENT_ATTACH_TYPES, isDocument: isDocumentFile, attach: f => attachDocument(f), attached: attachedDocument, subscribe: subscribeAttachedDocument, clear: clearAttachedDocument };   // v6.8.8.9 s3 (D4.2)
import { TaiTermsCards, TaiTermsPills, useBookings, useTermsHidden, useTermsShown } from './TaiTermsCard';
import { watchNativeBuilding } from '../utils/tai/nativeBuilding';
import { DeepChoicePills } from './TaiDeepChoice';
import { registerDeepChoiceHost } from '../utils/tai/brains/deepChoice';
import { taiPrefGet, taiPrefSet } from '../utils/tai/prefsStore';
import { observeVoiceStartFailure } from '../utils/tai/voiceStartFailure';   // v6.8.8 Gate A2 (A2-5): a voice start that could not start is in TIA Activity
import { setPacketRunner } from '../utils/tai/analyst/runs';
import { deepReaderSource } from '../utils/tai/analyst/deepAsk';
import { registerSpeedScriptHost } from '../utils/tai/telemetry/speedScript';
import { taiJobs, registerJobRerun } from '../utils/tai/jobs/client';
import { startStanding, sayWhenQuiet, countSaid, registerSuggestionHost, type StandingHost } from '../utils/tai/standing/live';
import { startJobDelivery } from '../utils/tai/jobs/conversation';
import { TaiDoingLine, TaiJobsBadge } from './TaiJobs';
import { noteUnheardCause } from '../utils/tai/telemetry/turnTimings';
import { noteReplacingCause, replySpeaking, setReplySpeakingProbe } from '../utils/tai/floor/replySpeaking';
import { stopTripPreparationReads } from '../utils/tai/hands/tripPreparation';
import { nativeExecutionPresence, subscribeNativeExecution, stopNativeExecution } from '../utils/tai/hands/nativeExecution';
import { TaiCapabilitiesWorkspace } from './TaiCapabilitiesWorkspace';
import { LookSourcesSettings } from './LookSourcesSettings';
import {taiSessionPresentation, replyInProgress} from './tai/sessionPresentation';
/* ── TaiAppHost (v6.8.5.3 Gate A) — the one persistent TAI ─────────────────────────────────────────────────────────
 * Mounted once by the app shell, outside every keep-alive page, so TAI's lifetime is LocAI's rather than Test Lab's.
 * It owns the session controller, transcript recorder and evidence, memory, telemetry, look retention, the tuning
 * session, the saved appearance, the Universal Composer state and the single TaiCompanion (one TaiScene, one horizon
 * canvas, the dock ring). Test Lab and TAI Tuning are presentations of it: Test Lab publishes where it is and what is
 * selected (taiHostBridge); the host renders the full stage into Test Lab and the Mini everywhere else.
 *
 * Lifetime rules (plan §5.4): navigation never stops or recreates a session, and Mini becoming visible never starts
 * one. Ambient listening, readiness probes and the Test Lab rail controls still exist only while Test Lab is visible.
 * Close/Stop keep their stop semantics, and the session ends when the experiment is archived or LocAI closes.
 *
 * A standalone Test Lab (tests, harnesses) mounts this same host inline (`embedded`); there is never a second host.
 */
import { clearTaiStartAction, composerMountedCount, publishTaiStartAction, subscribeTaiStartAction } from '../utils/tai/sessionStartAction';
import { createPortal } from 'react-dom';
import { TAI_ROUTE_EVENT } from './tai/useTaiDock';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { getPendingApprovals, subscribeApprovals } from '../utils/toolApproval';   // v6.8.8.6 2B (B2b item 9)
import { createTaiTranscriptRecorder } from '../utils/tai/transcriptStore';
import { createSessionEvidence } from '../utils/tai/sessionEvidence';
import { createLookRetention } from '../utils/tai/lookRetention';
import { cachedAppearance, cacheAppearance, saveAppearance, type SavedAppearanceDoc } from '../utils/tai/appearancePrefs';
import { TaiAppearancePanel } from './TaiAppearancePanel';
import { NativeCapabilitiesLab } from './NativeCapabilitiesLab';
import { TaiRemoteAccessPanel } from './TaiRemoteAccessPanel';
import { VaultKeysCard } from './VaultKeysCard';   // v6.8.8.13 s3 (Gate B2)
import { TaiHomeCard } from './TaiHomeCard';   // v6.8.8.13 s3 (Gate A2)
import { APP_VERSION } from '../types';
import { TaiSessionUsage } from './TaiSessionUsage';
import { TaiTranscriptHistory } from './TaiTranscriptHistory';
import { setStallContext } from '../utils/perf/stallMonitor';
import { subscribeGeminiLiveProfiles, geminiLiveProfilesVersion, readGeminiLiveProfiles } from '../utils/tai/geminiLiveProfiles';
import { TaiRetrievalApprovals } from './TaiRetrievalApprovals';
import { loadTaiBehavior, subscribeTaiBehavior, taiBehaviorVersion } from '../utils/tai/behaviorPrefs';
import { TaiPersonalityPanel } from './TaiPersonalityPanel';
import { useTaiVoices } from '../utils/tai/useVoiceDiscovery';
import { parseCommand, type NavigationPlan } from '../utils/testLab/commands';
import { horizon } from './tai/horizon/horizonBus';
import { setTaiNavigator, type NavOutcome } from '../utils/tai/navIntent';
import { destinationFor, type GlobalDestinationId } from '../globalNavigation';
import type { SpaceId } from '../spaces';
import { useLabComposer, type ComposerSayOutcome } from '../utils/testLab/useLabComposer';
import { LabComposer, LabComposerHelp } from './LabComposer';
import { TaiThreadLine } from './TaiThreadLine';   // v6.8.7.4 D3: "Continuing from 2:14 pm" and Start fresh
import type { RadialContext, RadialSource, RehearsalReceipt } from './RadialSendTo';
import { TaiCompanion, type TaiCompanionProps } from './tai/TaiCompanion';
import { readDroppedImageText } from '../utils/tai/senses/vision';
import { createMemoryObserver } from '../utils/tai/memory/observer';
import { armAmbient, getAmbient, armedPhrases, loadWakeSetup } from '../utils/tai/ambient/ambient';
import { useAmbientLifecycle } from '../utils/tai/ambient/useAmbientLifecycle';
import { BackgroundPresenceRetiredNotice, AmbientListeningSetting } from './TaiAlwaysOnPanel';
import { TaiReadinessCheck, TaiReadinessReport, READINESS_WORD } from './TaiReadinessCheck';   // v6.8.8.9 s9 (C1): the one button, in Settings › System & Remote
import { checkTaiReadiness, type ReadinessReport } from '../utils/tai/taiReadiness';
import { fetchPocketRoster, resolveEffectiveVoice, resolveEffectiveVoiceDetailed, composerVoices, type PocketRoster } from '../utils/tai/effectiveVoice';
import { createKeepReady, syncKeepWarm, postKeepReadyTrace, partsNotReady, KEEP_READY_MODES, KEEP_READY_START_DELAY_MS } from '../utils/tai/keepReady';
import { submitTypedTurn, TYPED_START_MODES } from '../utils/tai/typedTurn';
import { subscribeVault, vaultState } from '../utils/vaultClient';   // v6.8.8.13 Gate Z.0.3
import { storedAuxiliaryCredentials } from '../utils/providerConnections';
import { watchSpeechLost } from '../utils/tai/speechLost';
import { startDesktopLink } from '../utils/tai/link/desktopLink';   // v6.8.8.13 s4 (Gate C2): TIA Link, with the older relay behind it
import { resolveTaiCapabilities, loadCapabilityInputs } from '../utils/tai/capabilities/resolve';
import { TaiRailLinks, TaiRailStatus, type TaiRailPage } from './TaiNativeRail';
import { TaiMemoryPanel } from './TaiMemoryPanel';
import { DetailPill } from './ui';
import { requestLabView } from '../utils/tai/insights/labNav';
import { TaiVisionEvidence, TaiVisionInspect } from './TaiVisionEvidence';
import { discardLook, giveLook, lookState, lookUnsupportedReason, lookVision, noteLookSurface, subscribeLook } from '../utils/tai/senses/look';
import { lookRetainPreference } from '../utils/tai/senses/lookDirect';
import { SCAN_VISION, scanVisionOn, subscribeScanVision } from '../utils/tai/senses/deskScan';
import { subscribeWindowScan, windowScanNote } from '../utils/tai/hands/appHands';
import { TaiLookConsent } from './TaiLookConsent';
import { VoicePill, type TaiTransportOption, type TaiModelCardView } from './tai/TaiConversation';
import { MicPill } from './TaiMicPill';
import { openShortcut } from '../utils/tai/senses/shortcuts';
import { pendingShortcutQuestion } from '../utils/tai/ownerShortcuts';
import { TaiModelSettings, TaiBrainSettings, TaiModelTools } from './TaiModelSettings';
import { TaiShortcutsPanel } from './TaiShortcutsPanel';
import { loadDeepBrain, subscribeDeepBrain, deepBrainRevision, retireQwenCard } from '../utils/tai/brains/deepSeat';
import { MODEL_CARDS, modelCardFor, liveCardFor, cardForMode, cardVoiceLine, configId, modelConfigValues, subscribeModelConfig, modelConfigVersion, type TaiConfigValues } from '../utils/tai/modelConfig';
import { createTaiController, TRANSPORT_ORDER, TRANSPORT_LABEL } from '../utils/tai/host';
import { testLabObserver } from '../utils/tai/testLabBridge';
import { createTaiTelemetry } from '../utils/tai/telemetry/session';
import { createTypedRouter } from '../utils/tai/router/router';
import { checkVoiceReadiness, ensureVoiceWarm } from '../utils/tai/voiceReadiness';
import { runWarmWalk, warmWalkDone, warmWalkState, warmWalkRevision, subscribeWarmWalk, warmingLine, warmSeatedModel, modelPostureWord, seatWarmNeeded } from '../utils/tai/warmWalk';   // v6.8.8.9 s5 (0.1e)
import { nativeEnsure } from '../utils/tai/nativeClient';
import { seatedLocalModel, seatedName } from '../utils/tai/localModels';
import { loadVoicePrefs, saveVoicePrefs, loadTaiTransportPreference, saveTaiTransportPreference, FIXTURE_TRANSPORTS, fixtureTransportsEnabled, setFixtureTransports, subscribeFixtureTransports, type VoicePrefs } from '../utils/tai/voicePrefs';
import { CapabilitySwitch } from './CapabilitySwitch';
import { READINESS_COPY, type TaiReadiness, type TaiSessionMode } from '../utils/tai/sessionProtocol';
import type { TaiPaidConsent } from '../utils/tai/sessionController';
import { TaiVoiceEngines } from './TaiVoiceEngines';
import { DeskLab } from './DeskLab';
import { KEPT_OBJECT_SLOTS } from './desklab/KeptObjects';
import { TaiVoiceDelivery } from './TaiVoiceDelivery';
import { TaiPocketVoices } from './TaiPocketVoices';
import { personaVoice, setPersonaVoice } from '../utils/tai/personaRecord';
import { DEFAULT_WAKE_PHRASES } from '../utils/tai/ambient/ambient';
import { TaiReliabilityCard } from './TaiReliabilityCard';
import { TaiTuningWorkspace, type TuningArea } from './TaiTuningWorkspace';
import { TaiToday } from './TaiToday';
import { TaiAllowed } from './TaiAllowed';
import { hubRowActions, setHubVoice } from '../utils/tai/controls/seam';
import { buildMorningBrief, type MorningBrief } from '../utils/tai/triggers/brief';
import { dispatchCapability } from '../utils/tai/capabilities/dispatch';
import { createTuningSession } from '../utils/tai/tuning/tuningSession';
import { hostFacts, requestTestLabView, setTaiPassageProbe, testLabFacts, type TaiTestLabFacts } from '../utils/tai/hostBridge';
import { configureScribe, useScribeState, sayHostLine } from '../utils/tai/scribe/scribeSession';
import { installCapabilityPhase2 } from '../utils/tai/capabilities/phase2';
import { onVerificationFollowUp } from '../utils/tai/capabilities/verify';
import { TaiVerificationChip } from './TaiVerificationChip';
import { TaiActionsWorkspace } from './TaiActionsWorkspace';
import { TaiKeepSettings } from './TaiKeepSettings';
import { TaiDelivery, actionLine } from './TaiDelivery';
import { HANDS_LIVE } from './tai/TaiCompanion';
import { TaiRemoteGlyph } from './tai/TaiRemoteGlyph';
import { startTriggerRunner } from '../utils/tai/triggers/runner';
import { sayAloud, sayingNow, stopSaying, lastSayStopAt } from '../utils/tai/triggers/sayAloud';
import { FirstLightSettings } from './FirstLightSettings';
import { onFirstLightEntered, setFirstLightVoice, FIRST_LIGHT_SAY, type FirstLightVoice } from '../utils/firstLight';   // v6.9 s4
import { TaiSayingNow } from './TaiSayingNow';
import { createAppleBrain } from '../utils/tai/brains/appleBrain';
import { BrowserLiveView } from './BrowserLiveView';
import { handsPresence, subscribeHandsPresence, pauseHandsForOwnerAction, applyHandsOwnerUtterance } from '../utils/tai/hands/pilot';
import { activityList } from '../utils/tai/activity/client';
import '../utils/tai/capabilities/bindings';
import { loadTtsPrefs, subscribeTtsPrefs, ttsPrefsRevision, isQwenVoice, isPocketVoice, isGeneratedVoice, DEFAULT_TAI_VOICE } from '../utils/tai/ttsPrefs';
import { productionMinutesBrains } from '../utils/tai/scribe/minutesBrains';
import { deliverMinutes, loadMinutes, loadMinutesIndex } from '../utils/tai/scribe/minutesDelivery';
import { loadMinutesPrefs } from '../utils/tai/scribe/scribePrefs';
import { startTaiLibraryRetention } from '../utils/tai/library/taiLibrary';
import { cloudBlockedReason, loadCloudPrefs, subscribeCloudPrefs, cloudPrefsRevision } from '../utils/tai/cloudPrefs';
import type { MeetingMinutes } from '../utils/tai/scribe/minutes';
import { TaiWorkingMode } from './TaiWorkingMode';
import { accentOfCard } from '../utils/tai/brainAccent';
import { paidChoice, paidModelOf, providerName, selectPaidCard, subscribePaidChoice, paidChoiceRevision } from '../utils/tai/brains/paidChoice';
import { paidCardStandingNote, subscribePaidBrainAllowed, paidBrainAllowedRevision } from '../utils/tai/brains/paidBrainPrefs';   // v6.8.8.10 s5 (0.1)
import { readLocalSeatStatus } from '../utils/tai/brains/localSeat';   // v6.8.8.10 s5 (0.2)
import { documentWorkActive, subscribeDocumentWork, documentWorkRevision } from '../utils/tai/documents/docWorkSignal';   // v6.8.8.10 s5 (Gate C2)
import { dockSummary, takeDockPlacements } from './tai/dockStats';
import { emitHandsEvent, currentExecution, currentWork, subscribeExecution } from '../utils/tai/hands/events';
import { watchSleepWork } from '../utils/tai/sleep/sleepWork';
import { endBackground } from '../utils/tai/jobs/background';   // v6.8.8.11 s2 (Gate A)
import { useBackgroundWork } from './useBackgroundWork';
import { thoughtNow } from '../utils/tai/turn/thoughtNow';   // v6.8.8.11 s5 (Gate A)
import { TaiCloudVoicePreviews } from './TaiCloudVoicePreviews';   // v6.8.8.11 s2 (Gate B)
import { previewActive, stopPreview } from '../utils/tai/voicePreviews';
import { noteRealtimeSession, noteRealtimeSelected, sessionSpendUsd } from '../utils/tai/brains/realtimeSpend';
import { isRealtimeVoiceMode, realtimeVoiceFor, realtimeVoiceRoster, REALTIME_VOICE_MODES } from '../utils/tai/realtimeVoices';   // v6.8.8.10 s5 (0.8)
/** v6.8.8 D2: how often Mini TAI's placement counts are written (a row only when there were placements). */
export const DOCK_ROW_MS = 5000;
import { ScribeStrip, ScribeStatusRow, MinutesCards, MinutesViewer, TaiMinutesSettings } from './TaiMinutes';

/** v6.8.5.2 (#69) — the curated model cards as plain data for TAI's conversation view. Provider accents stay in the rail. */
const CARD_MODES: Record<string, TaiModelCardView['modes']> = {
  'apple-intelligence': [{ mode: 'apple-intelligence', label: 'Her voice' }],   // v6.8.8.9 s2 (E2): the Qwen card is retired
  'qwen-apple': [{ mode: 'qwen-apple', label: 'Her voice' }], 'paid-apple': [{ mode: 'qwen-apple', label: 'Her voice' }], macgpt: [{ mode: 'macgpt', label: 'Her voice' }], 'xai-realtime': [{ mode: 'xai-realtime', label: 'Grok voice' }],
  'gemini-live-free': [{ mode: 'gemini-live-free', label: 'Gemini voice' }], 'gemini-live-paid': [{ mode: 'gemini-live-paid', label: 'Gemini voice' }], 'openai-live': [{ mode: 'openai-live', label: 'GPT voice' }],
};
/** v6.8.8.2 U5: the hybrid card follows the Deep brain setting (modelCardFor). v6.8.8.6 Gate R: each card's voice line is
 *  the voice that will speak for its first mode (`voiceLine`, from effectiveVoice.ts and TIA Voice's stand-in setting). */
const taiCards = (deep: 'pcc' | 'qwen', voiceLine: (cardId: TaiModelCardView['id'], mode: TaiSessionMode) => string = (id) => MODEL_CARDS.find(c => c.id === id)?.voice ?? ''): TaiModelCardView[] => MODEL_CARDS.map(x => liveCardFor(modelCardFor(x, deep), modelConfigValues())).map(c => ({ id: c.id, title: c.title, family: c.family, modes: CARD_MODES[c.id], residency: c.residency, egress: c.egress, voice: voiceLine(c.id, CARD_MODES[c.id][0].mode), model: c.model, note: c.note, accent: accentOfCard(c.id), ...(c.id === 'paid-apple' ? { standing: paidCardStandingNote() } : {})   /* s5 Z0.2: always clickable; the note says why it does not answer */ }));
/** Identity of the settings a mode would start with (an approval for a paid or Live session is bound to it). */
const startConfigId = (mode: TaiSessionMode, v: TaiConfigValues) => { const card = MODEL_CARDS.find(c => c.id === cardForMode(mode)); return card?.sections.length ? card.sections.map(s => configId(s, v[s])).join('+') : undefined; };
/** v6.8.5 M9 — local voice options that can listen ambiently (LocAI Voice). */
/* v6.8.8 Gate T corrective (item 3): a line spoken with no conversation open came out in Apple's fallback voice (Ty,
   11-21 and 11-22: the line after TAI memory › Rewrite now). Cause: a Say asks LocAI Voice for her Pocket voice, and the
   launcher's rule for a Pocket voice that is not loaded at that instant is "the Apple voice speaks now"
   (locai-tai-services.mjs, `pocket-not-ready`), the rule built for a live reply, where a wait is silence in the middle of
   talking. Outside a conversation nothing has loaded her voice, so Apple spoke every time. Here the line waits for her
   voice to load (v6.8.8.9 s5: with no Apple stand-in, below). */
/* v6.8.8.9 s5 (0.1e) [Ty, 12-17: "we don't give her apple's voice"]: a line of hers waits for her voice to load (it is loaded
   at LocAI's start) and is not spoken if it cannot load; an Apple voice never says it. */
const sayInHerVoice = async (text: string, o: { id: string; name: string }, voiceId: () => string | null) => sayAloud(text, o, { voiceId, warmFirst: true });
/** v6.9 s4 (Gate A3): her welcome as First Light ends, in her own Pocket voice and only in it. It is not asked to load here (the
 *  warm walk does that); when it is not ready, or could not say the line, the film plays the recording of her voice. */
const welcomeVoice = (voiceId: () => string | null, live: () => boolean): FirstLightVoice => ({
  ready: async () => { const id = voiceId(); return isPocketVoice(id) && (await checkVoiceReadiness(id)).state === 'ready'; },
  allWarm: () => { const w = warmWalkState(); return w.done && Object.values(w.parts).every(p => p === 'ready' || p === 'not-needed'); },
  say: async line => { const r = await sayAloud(line, { id: FIRST_LIGHT_SAY, name: 'TIA' }, { voiceId, warmFirst: false }); return !r.fallback && (r.outcome === 'spoken' || r.outcome === 'unconfirmed' || r.outcome === 'stopped'); },
  stop: () => { if (sayingNow()?.id === FIRST_LIGHT_SAY) stopSaying(); }, live,
});
const AMBIENT_MODES: ReadonlySet<TaiSessionMode> = new Set(['qwen-apple', 'apple-intelligence', 'qwen-local']);
/** The local ways of talking to her: they all speak in the persona record's voice (v6.8.8 Gate T). */
const LOCAL_VOICE_MODES = ['apple-local', 'qwen-local', 'qwen-apple', 'apple-intelligence', 'macgpt'] as const;
/** v6.8.5 M6 — text in a dropped image, read by LocAI Senses on this Mac (one consent per image; nothing kept). */
const readImageText = async (dataUri: string, signal: AbortSignal) => { const r = await readDroppedImageText(dataUri, { signal }); return { text: r.text, lines: r.lines.length }; };
const ENDED = ['idle', 'stopped', 'error'];
/** The owner picked "System default" for this mode after TAI's default voice had been applied once (see the default-voice effect). */
const systemDefaultChosen = (mode: string): boolean => { try { const a = JSON.parse(taiPrefGet(DEFAULT_APPLIED_KEY) ?? '[]'); return Array.isArray(a) && a.includes(mode); } catch { return false; } };
/** v6.8.6.3 Gate S round 3 (READY-01): the composer's words for the one Check Readiness report. */
const REPORT_COPY: Record<ReadinessReport['overall'], string> = { ready: 'Ready · not listening', partial: 'Partly ready · see Readiness', 'not-ready': 'Not ready · see Readiness' };

export interface TaiAppHostProps {
  /** The app's current page id (route identity). */
  route?: string;
  /** The app's current space (with `route`, which destination the owner is in). */
  space?: string;
  onNavigate: (plan: NavigationPlan) => Promise<void>;
  /** Used only for the loopback xAI client-secret request when the launcher has no server-side key. */
  xaiApiKey?: string;
  radialContext?: RadialContext;
  onTaiImageDraft?: (receipt: RehearsalReceipt, source: RadialSource) => void | Promise<void>;
  /** Standalone Test Lab: the presentation comes straight from the parent and renders inline (no portals). */
  embedded?: { facts: TaiTestLabFacts; lifecycle?: ReactNode; context?: ReactNode };
  /** Test seams forwarded to the one TaiCompanion. */
  companion?: Pick<TaiCompanionProps, 'createRenderer' | 'webgl'>;
}

/** Is the workspace that just committed drawn yet (not an empty lazy mount or a loading placeholder)? */
const destinationReady = () => {
  const main = document.querySelector<HTMLElement>('.main-content');
  if (!main) return true;
  const shown = [...main.children].filter(c => (c as HTMLElement).offsetHeight > 0) as HTMLElement[];
  return shown.some(c => c.offsetHeight >= 48 && !/^\s*Loading\b/.test(c.textContent ?? ''));
};

export default function TaiAppHost({ route, space, onNavigate, xaiApiKey, radialContext = { catalogs: {}, connections: [] }, onTaiImageDraft, embedded, companion }: TaiAppHostProps) {
  const published = useSyncExternalStore(testLabFacts.subscribe, testLabFacts.get, testLabFacts.get);
  // v6.8.8.4 A5: the browser task's step for Mini's glass pill (read here: TaiCompanion stays inside its containment).
  const execution = useSyncExternalStore(subscribeExecution, currentExecution, currentExecution);
  const browserStep = actionLine({ execution });
  // v6.8.8.6 Gate V (V1): what she is working on now (one state for every long job), for the stage and Mini TIA's look.
  const work = useSyncExternalStore(subscribeExecution, currentWork, currentWork);
  /* v6.8.8.8 s10 (H7): her hands' action look, from the execution state (no new setting): typing or pressing while it works,
     "Yours" for 4 s the instant his mouse or keyboard paused her, then gone. */
  const [yoursUntil, setYoursUntil] = useState(0);
  useEffect(() => {
    if (execution?.environment !== 'native-window' || !execution.act || execution.state !== 'paused') return;
    const until = execution.updatedAt + 4000; setYoursUntil(until);
    const t = setTimeout(() => setYoursUntil(0), Math.max(0, until - Date.now()));
    return () => clearTimeout(t);
  }, [execution?.taskId, execution?.state, execution?.updatedAt, execution?.environment, execution?.act]);
  const handsAction = useMemo<import('./tai/TaiCompanion').HandsActionLook | null>(() => {
    if (execution?.environment !== 'native-window' || !execution.act) return null;
    if (execution.state === 'working') { const m = /^Pressing (.+) in .+$/.exec(execution.caption); return { act: execution.act, app: execution.title || 'the app', state: 'acting', ...(execution.act === 'press' && m ? { control: m[1] } : {}) }; }
    return execution.state === 'paused' && yoursUntil > 0 ? { act: execution.act, app: execution.title || 'the app', state: 'yours' } : null;
  }, [execution, yoursUntil]);
  useEffect(() => watchSleepWork(), []);   // the sleep pass (and practice in it) while this page is open
  const facts = embedded?.facts ?? published;
  const labActive = facts.active;

  /* v6.8.8.3 Gate B: TIA is always there. Before, an archived Test Lab experiment record switched her off; Test Lab is
     gone from the UI, so nothing could switch her back on. The saved records are untouched. */
  // v6.8.8 Gate A (item 2): the New models card asks TIA for a model's facts; her host runs it (never the Hub itself).
  // v6.8.8.12 s2B (0.3): and says which of her brains would read the pages, so the card can say when his own key pays.
  useEffect(() => setPacketRunner(async (target, o) => { const { preparePacketFor } = await import('../utils/tai/analyst/live'); await preparePacketFor(target as never, { requestedBy: 'owner-intent', ...o }); }, deepReaderSource), []);
  const taiMounted = true;

  const [error, setError] = useState('');
  const [transcriptStatus, setTranscriptStatus] = useState('');
  const [xaiApiKeyRef] = useState(() => ({ key: undefined as string | undefined }));
  const [evidenceContextRef] = useState(() => ({ current: radialContext }));
  evidenceContextRef.current = radialContext;
  const [testLabObserverRef] = useState(() => testLabObserver());
  const [memoryObserver] = useState(() => createMemoryObserver());   // v6.8.5 M7: TAI learns what the owner asks him to remember
  const [telemetry] = useState(() => createTaiTelemetry());
  /* v6.8.5.1 #65 — each retained conversation carries its own evidence inside the existing transcript record. */
  const [sessionEvidence] = useState(() => createSessionEvidence({ telemetryRecords: () => telemetry.records() }));
  const [recorder] = useState(() => createTaiTranscriptRecorder(setTranscriptStatus, { evidence: sessionEvidence }));
  const [lookRetention] = useState(() => createLookRetention());   // v6.8.5.2: the owner's per-frame Save image with conversation
  const [tuningSession] = useState(() => createTuningSession());   // TAI Tuning drafts, answers and evidence survive navigation
  const [controller] = useState(() => createTaiController({ observe: (event, session) => { if (event.type === 'user.speech-started' || event.type === 'user.typed' || event.type === 'session.stopped') { stopTripPreparationReads(); stopNativeExecution(); } if (event.type === 'user.final' || event.type === 'user.typed') void applyHandsOwnerUtterance(event.text); testLabObserverRef(event, session); recorder.observe(event, session); lookRetention.observe(event, session); telemetry.observe(event, session); observeVoiceStartFailure(event, session); memoryObserver.observe(event, session); tuningSession.observe(event, session); }, getXaiApiKey: () => xaiApiKeyRef.key, getEvidenceContext: () => evidenceContextRef.current, onHybridEvent: e => telemetry.onHybridEvent(e), route: createTypedRouter() }));
  xaiApiKeyRef.key = xaiApiKey || undefined;
  const profileVersion = useSyncExternalStore(subscribeGeminiLiveProfiles, geminiLiveProfilesVersion);
  const nativeHandsTask = useSyncExternalStore(subscribeNativeExecution, nativeExecutionPresence, nativeExecutionPresence);
  const handsTask = useSyncExternalStore(subscribeHandsPresence, handsPresence, handsPresence);
  const session = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  useEffect(() => { noteRealtimeSession(session); }, [session]);
  useSyncExternalStore(subscribeDocumentWork, documentWorkRevision, documentWorkRevision);   // v6.8.8.10 s5 (Gate C2)
  const background = useBackgroundWork();   // v6.8.8.11 s2 (Gate A): the sleep pass, a check-up and her note, while they run
  /* A conversation ends the sleep pass at once in the launcher, and the page's next read of it is up to 20 s away: the mark ends
     with the conversation's start, so a short one is not followed by a "Dreaming" that is over. If the pass does go on (a cloud voice
     session), the next read says so. */
  const conversing = session.sessionId != null && !['idle', 'stopped', 'error'].includes(session.state);
  useEffect(() => { if (conversing) endBackground('dreaming'); }, [conversing]);
  const documentWorkNow = documentWorkActive();   // v6.8.8.9 s9 (0.8): the realtime voices' estimate on the top bar's chip
  const paidRev = useSyncExternalStore(subscribePaidChoice, paidChoiceRevision, paidChoiceRevision);   // v6.8.8.7 s4 (P1): the paid card is selected or left
  useSyncExternalStore(subscribePaidBrainAllowed, paidBrainAllowedRevision, paidBrainAllowedRevision);   // v6.8.8.10 s5 (0.1): his Paid brain switch blocks or frees the card
  const [transportState, setTransportState] = useState<Partial<Record<TaiSessionMode, { available: boolean | null; reason?: string; readiness?: TaiReadiness }>>>({});
  const voiceAdapterFor = useCallback((mode: TaiSessionMode) => controller.adapterFor(mode), [controller]);
  const { voices, discovery: voiceDiscovery, load: loadVoices } = useTaiVoices(voiceAdapterFor);
  const [voiceIds, setVoiceIds] = useState<VoicePrefs>(() => loadVoicePrefs());
  /* v6.8.6.5 Checkpoint B: Pocket's own roster (the owner's manifest, through the launcher) is read at startup. It does not wait
     for LocAI Voice or for the dropdown, so the effective voice is known before keep-ready, readiness and the composer need it. */
  const [pocketRoster, setPocketRoster] = useState<PocketRoster | null>(null);
  const pocketRosterRef = useRef<PocketRoster | null>(null); useLayoutEffect(() => { pocketRosterRef.current = pocketRoster; });
  useEffect(() => {
    let dead = false, timer: ReturnType<typeof setTimeout> | undefined;
    const attempt = async (n: number) => { const r = await fetchPocketRoster(); if (dead) return; if (r) { setPocketRoster(r); return; } if (n < 6) timer = setTimeout(() => void attempt(n + 1), Math.min(30_000, 2_000 * 2 ** n)); };   // the launcher may still be starting
    void attempt(0);
    return () => { dead = true; clearTimeout(timer); };
  }, []);

  const [preferredMode, setPreferredMode] = useState(() => { retireQwenCard(); return loadTaiTransportPreference(); });   // v6.8.8.9 s2 (E2)
  useEffect(() => {
    if (['apple-local', 'qwen-local', 'qwen-apple', 'apple-intelligence', 'macgpt', 'xai-realtime', 'gemini-live-free', 'gemini-live-paid', 'openai-live'].includes(preferredMode)) loadVoices(preferredMode);   // s5 (0.8): a realtime card's static roster too
  }, [preferredMode, loadVoices]);
  /* v6.8.5.3 Gate E — rehearsal transports are diagnostics only (TAI Tuning › Diagnostics); hiding them never ends a session. */
  const fixtures = useSyncExternalStore(subscribeFixtureTransports, fixtureTransportsEnabled, fixtureTransportsEnabled);
  useEffect(() => { if (!fixtures && FIXTURE_TRANSPORTS.has(preferredMode)) setPreferredMode('text'); }, [fixtures, preferredMode]);
  /* v6.8.5.3 Gate C — the selected communication style; a change reaches a live local session from its next turn. */
  const behaviorVersion = useSyncExternalStore(subscribeTaiBehavior, taiBehaviorVersion, taiBehaviorVersion);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const behavior = useMemo(() => loadTaiBehavior(), [behaviorVersion]);
  useEffect(() => { controller.applyBehavior(behavior); }, [behavior, controller]);
  const [sessionBusy, setSessionBusy] = useState(false);
  /* v6.8.5.2 — the model-card settings, and what the live session started with (session-bound settings stay as started). */
  const configVersion = useSyncExternalStore(subscribeModelConfig, modelConfigVersion);
  const [startedWith, setStartedWith] = useState<TaiConfigValues | null>(null);
  /* One Universal Composer state for the full stage and the Mini whisper: a draft survives every route change. */
  /* v6.8.5.3 Gate D2 — navigation TAI asks for (a composer destination, a conversational "take me to Projects") plays
     the longer "ask" passage, and resolves only once the route has actually committed: TAI never says it opened a
     destination before it did. Manual navigation plays the "quick" one. The route authority stays App's. */
  const passageKind = useRef<'quick' | 'ask'>('quick');
  const routeNow = useRef({ route, space }); routeNow.current = { route, space };
  const commitWaiters = useRef(new Set<() => void>());
  const embeddedRoute = route === undefined;
  const navigateAsked = useCallback(async (plan: NavigationPlan): Promise<NavOutcome> => {
    const before = routeNow.current;
    // v6.8.5.3 Gate E reissue (C): asking for the place you are already in is "already", not a failure (nothing changes).
    const alreadyThere = !!before.route && !!before.space && destinationFor(before.route, before.space as SpaceId) === plan.destination && !plan.entityId && !plan.page;
    passageKind.current = 'ask';
    const committed = new Promise<boolean>(resolve => {
      const done = () => { commitWaiters.current.delete(done); clearTimeout(timer); resolve(routeNow.current.route !== before.route || routeNow.current.space !== before.space); };
      const timer = setTimeout(done, 1500);
      commitWaiters.current.add(done);
    });
    try { await onNavigate(plan); } catch (e) { passageKind.current = 'quick'; for (const w of [...commitWaiters.current]) w(); if (e instanceof Error && /changed|unavailable/i.test(e.message)) throw e; return 'failed'; }
    // Embedded (standalone Test Lab, no shell route to observe): the original contract — a resolved request opened it.
    if (embeddedRoute) { for (const w of [...commitWaiters.current]) w(); passageKind.current = 'quick'; return 'committed'; }
    const ok = await committed;
    if (!ok) passageKind.current = 'quick';
    return ok ? 'committed' : alreadyThere || (!!plan.prompt || !!plan.entityId) && destinationFor(routeNow.current.route ?? '', routeNow.current.space as SpaceId) === plan.destination ? 'already' : 'failed';
  }, [onNavigate, embeddedRoute]);
  useEffect(() => setTaiPassageProbe(() => horizon.passageAvailable), []);
  const composerNavigate = useCallback((plan: NavigationPlan) => navigateAsked(plan), [navigateAsked]);
  useEffect(() => setTaiNavigator(async (destination: GlobalDestinationId) => {
    const { route: r, space: sp } = routeNow.current;
    if (r && sp && destinationFor(r, sp as SpaceId) === destination) return 'already';
    const parsed = parseCommand(`/${destination}`, { projects: [], roundtables: [] });
    return parsed.status === 'ready' ? navigateAsked(parsed.plan) : 'failed';
  }), [navigateAsked]);
  /* v6.8.5.3 Gate E reissue (C): the composer's microphone relays the conversation's own Start (sessionStartAction). */
  const composersMounted = useSyncExternalStore(subscribeTaiStartAction, composerMountedCount, composerMountedCount);
  useEffect(() => () => clearTaiStartAction(), []);
  /* v6.8.6.1 Gate B–D — taking minutes: production brains, delivery to the minutes project, the transcript retention
     schedule (hourly and now), and the Apple Cloud polish offered only when the "TAI Cloud" lane is set up. */
  const scribe = useScribeState();
  useSyncExternalStore(subscribeTtsPrefs, ttsPrefsRevision, ttsPrefsRevision);
  const qwenOnlyVoices = false;   // v6.8.6.6 Gate 5d: Qwen3-TTS removed
  /* The polish is offered while the owner's Apple Cloud lane is on (v6.8.6 smoke: it works from LocAI Senses). Nothing is
     probed on render; whether the lane answers is learned when the minutes are written, and a failure is said there. */
  useSyncExternalStore(subscribeCloudPrefs, cloudPrefsRevision, cloudPrefsRevision);
  const cloudReady = loadCloudPrefs().appleCloud && !cloudBlockedReason();
  const cloudReadyRef = useRef(false); cloudReadyRef.current = cloudReady;
  const [viewingMinutes, setViewingMinutes] = useState<MeetingMinutes | null>(null);
  useEffect(() => {
    if (!taiMounted) return;
    configureScribe({ brains: productionMinutesBrains, cloudAvailable: () => cloudReadyRef.current, onMinutes: async m => { await deliverMinutes(m, { sessionId: controller.getSnapshot().sessionId }); } });
    void loadMinutesIndex().catch(() => undefined);
    return startTaiLibraryRetention(() => loadMinutesPrefs().transcriptRetentionDays);
  }, [taiMounted, controller]);
  const openMinutesById = useCallback((id: string) => { void loadMinutes(id).then(m => { if (m) setViewingMinutes(m); }); }, []);
  const scribeStrip = ['starting', 'scribing', 'stopping'].includes(scribe.phase) ? <ScribeStrip onOpenMinutes={openMinutesById} /> : undefined;
  /* v6.8.6.3 Gate S round 2 (CORR-03): typing to TAI is explicit owner engagement. With no conversation running, a typed
     turn starts the selected LOCAL option for typed conversation only (no microphone), then sends; a paid or Live option
     still needs its own start and consent. The draft is cleared only when the controller accepted the turn. Same
     dispatcher, cloud preferences and Activity contracts as a spoken turn (the same adapter and brain answer it). */
  const typedStartingRef = useRef(false);
  const startSessionRef = useRef<((mode: TaiSessionMode, consent?: TaiPaidConsent, o?: { capture?: boolean }) => Promise<void>) | null>(null);   // set after startSession is defined
  const preferredModeRef = useRef(preferredMode); useLayoutEffect(() => { preferredModeRef.current = preferredMode; });
  const voiceIdsRef = useRef(voiceIds); useLayoutEffect(() => { voiceIdsRef.current = voiceIds; });
  const submitTyped = useCallback((text: string): Promise<ComposerSayOutcome> => submitTypedTurn(controller, text, {
    preferredMode: preferredModeRef.current, label: TRANSPORT_LABEL[preferredModeRef.current], starting: typedStartingRef,
    start: async (mode) => { await startSessionRef.current?.(mode, undefined, { capture: false }); } }), [controller]);
  const composer = useLabComposer({ active: taiMounted, onNavigate: composerNavigate, onSay: submitTyped });
  // v6.8.7.4 D0: Health's speed check types its fixed questions through this same typed turn (telemetry/speedScript.ts).
  useEffect(() => {
    if (!taiMounted) return;
    // v6.8.7.4 Gate 3: the speed check's last sentence starts a second conversation (it ends this one first, as Stop does).
    const active = () => { const s = controller.getSnapshot(); return s.activeResponseId ? s.turns.find(t => t.role === 'assistant' && t.responseId === s.activeResponseId) ?? null : null; };
    registerSpeedScriptHost({ say: text => submitTyped(text), replyActive: () => replyInProgress(controller.getSnapshot()), endConversation: () => controller.stop('speed check: a second conversation'),
      // Checkpoint A (P2): the check moves on at the answer's first sound and ends the reply itself, marked as its own doing.
      answerState: () => { const t = active(); return { firstSound: !!t && t.role === 'assistant' && t.playbackStartedAt != null, textDone: !!t && t.role === 'assistant' && t.textCompletedAt != null }; },
      endReply: async () => { noteUnheardCause('script-ended'); await controller.interrupt('stop-control'); },
      // v6.8.8.7 Gate R: the conversation replay ends an open conversation before its first sentence.
      conversationLive: () => { const s = controller.getSnapshot(); return !!s.sessionId && !ENDED.includes(s.state); } });
    return () => registerSpeedScriptHost(null);
  }, [taiMounted, submitTyped, controller]);
  /* v6.8.6.3 Stage 2 Gate D — Remote TAI: a paired phone's messages run here, as typed turns through the same controller
     and governed dispatcher (src/utils/tai/remote/remoteRelay.ts), handed over by TIA Link (src/utils/tai/link/desktopLink.ts, below). */
  /* v6.8.6.3 Stage 3 Gate G — due trigger runs execute here, through the governed dispatcher under origin trigger:<id>.
     The on-device Apple model writes briefs and reminders with no tools; idle when no trigger is on. */
  useEffect(() => {
    let brain: ReturnType<typeof createAppleBrain> | null = null;
    return startTriggerRunner({
      compose: async (prompt, signal) => { brain ??= createAppleBrain({ sessionPrefix: 'trigger', tools: false, refusalAsReply: false }); return brain.respond(prompt, { turnIndex: 0, history: [], signal } as never); },
      activity: () => activityList({ limit: 200 }),
      // v6.8.7.3 D4: a Say automation speaks in TAI's current voice, with or without a conversation open.
      // v6.8.7.4 Gate 6: through the same turn rules as a reply (never over Ty or TAI; a Stop drops it; not while taking minutes).
      // v6.8.7.4 (R3, the close): counted by the heartbeat's speaking-up counters like every other spoken line.
      say: async (text, o) => { const r = await sayWhenQuiet(standingHostRef.current, () => sayInHerVoice(text, o, () => hostVoiceRef.current()),
        () => ({ outcome: 'stopped' as const, heard: '' }), () => ({ outcome: 'unavailable' as const, heard: '', detail: 'TIA was taking minutes' })); void countSaid(text, r.outcome); return r; },
    });
  }, []);
  /* v6.8.7.4 Gate 6: Today's "Make today's brief": the same reads and on-device writing as the brief automation, only when asked. */
  const briefBrain = useRef<ReturnType<typeof createAppleBrain> | null>(null);
  const buildBriefNow = useCallback((): Promise<MorningBrief> => buildMorningBrief({ dispatch: dispatchCapability, turnId: `today-brief-${Date.now()}`, now: new Date(), weather: null,
    activity: () => activityList({ limit: 200 }),
    compose: async (prompt, signal) => { briefBrain.current ??= createAppleBrain({ sessionPrefix: 'trigger', tools: false, refusalAsReply: false }); return briefBrain.current.respond(prompt, { turnIndex: 0, history: [], signal } as never); } }), []);
  /* The saved "Idle work" choice reaches the jobs queue as soon as TAI's host mounts. */
  /* v6.8.7.4 Gate 6: the standing layer while LocAI is open (the heartbeat, speaking up, the board, suggestions). */
  const hostVoiceRef = useRef<() => string | null>(() => null);
  const standingHostRef = useRef<StandingHost>({ say: async () => 'unavailable', sayInConversation: async () => false, conversation: () => ({ live: false, replyActive: false, ownerSpeaking: false }), lastStopAt: () => lastSayStopAt(), openToday: () => {} });
  standingHostRef.current = {
    say: async (text, o) => (await sayInHerVoice(text, o, () => hostVoiceRef.current())).outcome,
    sayInConversation: text => sayHostLine(text),
    conversation: () => { const s = controller.getSnapshot(), last = s.turns.at(-1); return { live: !!s.sessionId && !ENDED.includes(s.state), replyActive: replyInProgress(s), ownerSpeaking: !!last && last.role === 'user' && last.status !== 'final' }; },
    lastStopAt: () => lastSayStopAt(),
    openToday: () => facts.requestView?.('tai-today'),
    openNeed: t => { const hub = t.view === 'hub' ? hubRowActions() : null; if (hub) hub.open(t.id); else facts.requestView?.(t.view === 'hub' ? 'tai-today' : t.view as never); },   // v6.8.8.12 s1 (A3)
    // v6.8.8.7 s4 (D1): the start brief is written on this Mac (Apple on device, no tools), as Today's brief is.
    composeBrief: async prompt => { briefBrain.current ??= createAppleBrain({ sessionPrefix: 'trigger', tools: false, refusalAsReply: false }); return briefBrain.current.respond(prompt, { turnIndex: 0, history: [] } as never); },
  };
  useEffect(() => { registerSuggestionHost({ submitTyped: (t: string) => submitTyped(t) }); return () => registerSuggestionHost(null); }, [submitTyped]);
  // v6.8.8.7 s2 (Gate D2): a pill after "the private cloud could not answer" sends his question again through the composer's turn.
  useEffect(() => { registerDeepChoiceHost({ resend: (t: string) => submitTyped(t) }); return () => registerDeepChoiceHost(null); }, [submitTyped]);
  // v6.8.8 D2 (cause J): Mini TAI's placements, counted by the dock (tai/dockStats.ts), written as one numbers-only
  // `tai-dock` row every few seconds while there are any (the probe stage desk-3, part dock, reads them).
  useEffect(() => {
    const flush = () => { const ps = takeDockPlacements(); if (ps.length) void emitHandsEvent('tai-dock', 'tai-dock', dockSummary(ps)); };
    const timer = setInterval(flush, DOCK_ROW_MS), hidden = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', hidden);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', hidden); flush(); };
  }, []);
  // v6.8.8.6 session 2 (Gate A5): every action that changes something is claimed at the launcher before it runs.
  useEffect(() => { registerActionClaimTransport(launcherClaims); return () => registerActionClaimTransport(null); }, []);
  useEffect(() => (taiMounted ? startStanding({ say: (t, o) => standingHostRef.current.say(t, o), sayInConversation: t => standingHostRef.current.sayInConversation(t), conversation: () => standingHostRef.current.conversation(), lastStopAt: () => standingHostRef.current.lastStopAt(), openToday: () => standingHostRef.current.openToday(), openNeed: t => standingHostRef.current.openNeed!(t), composeBrief: p => standingHostRef.current.composeBrief!(p) }) : undefined), [taiMounted]);
  useEffect(() => startDesktopLink({
    submit: (text, origin, more) => submitTypedTurn(controller, text, { preferredMode: preferredModeRef.current, label: TRANSPORT_LABEL[preferredModeRef.current], starting: typedStartingRef, origin, ...(more ? { more } : {}),
      start: async (mode) => { await startSessionRef.current?.(mode, undefined, { capture: false }); } }),
    session: () => controller.getSnapshot(),
    stop: async () => { taiJobs.stopAll('owner-stop'); stopSaying(); noteUnheardCause('owner-stop'); await controller.interrupt('stop-control'); },
    capabilities: async () => resolveTaiCapabilities(await loadCapabilityInputs()).entries.map(c => ({ id: c.id, title: c.title, effect: c.effect, enabled: c.enabled, readiness: c.readiness })),
    microphoneAsked: () => controller.microphoneAsked, end: reason => controller.stop(reason),   // v6.8.8.14 s3 (0.2): a conversation only his iPhone began
    subscribe: f => controller.subscribe(f), mode: () => { const s = controller.getSnapshot(); return s.sessionId && !ENDED.includes(s.state) ? s.mode : preferredModeRef.current; },
  }), [controller]);
  useEffect(() => watchSpeechLost(controller), [controller]);   // v6.8.8.14 s3 (0.2)
  const composerHint = session.mode === 'text' ? (preferredMode === 'text' ? `Notes mode records text without a model. Select and start Local ${seatedName()} text/Apple voice, Grok, Gemini Live or GPT Live for replies.`
    : TYPED_START_MODES.has(preferredMode) ? `Enter starts ${TRANSPORT_LABEL[preferredMode] ?? preferredMode} for typing (the microphone stays off) and sends this to TIA.` : `Start ${TRANSPORT_LABEL[preferredMode] ?? preferredMode} first; typing does not start a paid or Live session.`) : 'Enter sends this to TIA in the current session.';

  /* v6.8.5.1 #57 — TAI's saved look: this browser's copy of the saved file restores it on launch without any request. */
  const [savedLook, setSavedLook] = useState<SavedAppearanceDoc | null>(() => cachedAppearance());
  const appearance = useMemo(() => ({
    saved: savedLook?.source === 'saved' && savedLook.appearance ? { appearance: savedLook.appearance, savedAt: savedLook.savedAt ?? null } : null,
    onSave: async (look: import('./tai/TaiCompanion').TaiAppearance) => {
      try { const doc = await saveAppearance(look as unknown as Record<string, unknown>, APP_VERSION); cacheAppearance(doc); setSavedLook(doc); return { ok: true, message: 'Saved' }; }
      catch (e) { return { ok: false, message: e instanceof Error ? e.message : String(e) }; }
    },
    // v6.8.6.3 Gate C: the saved-appearance file view moved from TAI Tuning → Appearance into the TAI Companion's
    // graphics fold (same component, same store; it reads the file only when its fold is opened).
    panel: <TaiAppearancePanel current={savedLook} onDoc={setSavedLook} />,
  }), [savedLook]);
  /* v6.8.5.1 #54/#60 — diagnostics live in TAI Tuning; the chosen Tuning area survives navigation. */
  const [rehearsalEl, setRehearsalEl] = useState<HTMLDivElement | null>(null);
  /* v6.8.6.2 Gates E/F — after each action: Activity Ledger, verification, the turn's chip, the one follow-up line (spoken
     in a live voice session, shown in the turn's row always), verified-outcome memory. Installed once by the host. */
  const [activityFocus, setActivityFocus] = useState<string | null>(null);
  useEffect(() => installCapabilityPhase2(), []);
  // v6.8.6.2 Gate S R1 (PERF-01): each recorded stall notes what TAI was doing (state only; no content).
  // v6.8.7.4 D1.7: a newer turn or Desk Lab event waits for a speaking reply, so it notes no stop cause then.
  useEffect(() => setReplySpeakingProbe(() => replySpeaking(controller.getSnapshot())), [controller]);
  // v6.8.7.4 D4: jobs. After a start, the jobs LocAI's restart interrupted come back to the board (offered, never re-run
  // silently); a finished job that outlived its turn is said in the conversation when it is on and neither is speaking,
  // otherwise it stays a card; "Run it again" types Ty's own words back in.
  useEffect(() => {
    if (!taiMounted) return;   // TAI appearing reads nothing from the launcher: the offered jobs are read when the board is shown or a turn begins
    const offs = ['web-lookup', 'desk-look', 'private-cloud'].map(kind => registerJobRerun(kind, job => (job.input ? submitTyped(job.input) : undefined)));
    const stop = startJobDelivery({ say: sayHostLine, conversation: () => {
      const s = controller.getSnapshot(), last = s.turns.at(-1);
      return { live: !!s.sessionId && !ENDED.includes(s.state), sessionId: s.sessionId ?? null, replyActive: replyInProgress(s), ownerSpeaking: !!last && last.role === 'user' && last.status !== 'final' };
    } });
    return () => { stop(); for (const off of offs) off(); };
  }, [taiMounted, controller, submitTyped]);
  /* v6.8.7.5 Gate 8 — what happens to a Hub job TAI started between turns (the plan becoming ready, a member asking, a
     result arriving) is said in the conversation when nobody is speaking. TAI's host lends its voice; the bridge that
     uses it starts where the Hub's engine is (utils/tai/controls/hostApp.ts). */
  useEffect(() => {
    if (!taiMounted) return;
    return setHubVoice({ say: sayHostLine, conversation: () => {
      const s = controller.getSnapshot(), last = s.turns.at(-1);
      return { live: !!s.sessionId && !ENDED.includes(s.state), replyActive: replyInProgress(s), ownerSpeaking: !!last && last.role === 'user' && last.status !== 'final' };
    } });
  }, [taiMounted, controller]);
  useEffect(() => { setStallContext(() => { const s = controller.getSnapshot(); return `TAI ${s.mode ?? 'none'} · ${s.state}${s.activeResponseId ? ' · replying' : ''}`; }); return () => setStallContext(null); }, [controller]);
  useEffect(() => onVerificationFollowUp(f => { const s = controller.getSnapshot(); if (f.sessionId && f.sessionId === s.sessionId && !ENDED.includes(s.state)) void sayHostLine(f.text); }), [controller]);
  /* v6.8.6.3 Gate S round 3 (READY-01): ONE Check Readiness, the Universal Composer's button. It runs the shared readiness
     coordinator (taiReadiness: native apps, the model, TAI's voice, consent reported, the option's own availability as one
     part) for the option the composer shows; the rail and the composer show that same report. Round 2: the composer
     button ran only the transport probe while a second, same-named rail button ran the coordinator. One run at a time. */
  const [readiness, setReadiness] = useState<{ mode: TaiSessionMode; report: ReadinessReport | null; checking: boolean; error?: string } | null>(null);
  const readinessRun = useRef<Promise<ReadinessReport> | null>(null);
  const checkReadiness = useCallback((mode: TaiSessionMode, o: { prepare?: boolean; quiet?: boolean } = {}): Promise<ReadinessReport> => {
    if (readinessRun.current) { if (!o.quiet) setReadiness(r => r ? { ...r, checking: true } : r); return readinessRun.current; }
    // v6.8.6.5 close: a quiet pass (the keep-ready watch) updates the indicator's report without flashing "Checking…".
    if (!o.quiet) setReadiness(r => ({ mode, report: r?.mode === mode ? r.report : null, checking: true }));
    const a = mode === 'text' || mode === 'fixture' ? null : controller.adapterFor(mode);
    const run = checkTaiReadiness({ mode, voiceId: effectiveVoiceRef.current(mode), ...(o.prepare ? { prepare: true } : {}),
      ...(a ? { deps: { transportAvailability: async () => { try { const r = await a.availability(); return { available: r.available, reason: r.reason, state: r.state }; } finally { a.dispose(); } } } } : {}) })
      .then(report => { setReadiness({ mode, report, checking: false });
        const t = report.items.find(i => i.id === 'transport');   // start gating keeps the option's own availability
        if (t && t.state !== 'not-needed') setTransportState(x => ({ ...x, [mode]: { available: t.state === 'ready' ? true : t.state === 'unavailable' ? false : null, reason: t.reason } }));
        return report; },
      e => { setReadiness({ mode, report: null, checking: false, error: String((e as Error)?.message ?? e).slice(0, 200) }); throw e; })
      .finally(() => { readinessRun.current = null; });
    readinessRun.current = run;
    return run;
  }, [controller]);
  /* v6.8.6.5 close — "Keep TAI ready while LocAI is open" (on by default). The scheduler only decides when; the work is the one
     readiness coordinator above (prepare: Pocket with the selected voice, Apple's model, Qwen, the native helpers, staggered).
     It never opens the microphone, starts a session, changes a consent or calls a cloud service. Off: nothing here runs. */
  const keepReadyOn = loadTtsPrefs().keepReady;
  const keepReadyRef = useRef<ReturnType<typeof createKeepReady> | null>(null);
  const keepReadyState = useRef({ on: keepReadyOn, mode: undefined as TaiSessionMode | undefined, voice: null as string | null, live: false });
  useEffect(() => {
    const k = createKeepReady({
      enabled: () => keepReadyState.current.on,
      target: () => { const m = keepReadyState.current.mode; return m ? { mode: m, voiceId: effectiveVoiceRef.current(m) } : null; },
      busy: () => keepReadyState.current.live || !!readinessRun.current,
      check: (t, o) => checkReadiness(t.mode, { prepare: o.prepare, quiet: true }),
      // Checkpoint B: say what keep-ready decided (mode, the voice and where it came from, the Pocket state, why it skipped) so the probe
      // and Diagnostics see the app's real selection instead of assuming one. Ids and state words only; loopback to the launcher.
      note: (e) => {
        const m = keepReadyState.current.mode, d = m ? resolveEffectiveVoiceDetailed({ saved: voiceIdsRef.current[m], systemDefaultChosen: systemDefaultChosen(m), roster: pocketRosterRef.current }) : null;
        const item = e.kind === 'pass' ? e.report.items.find(i => i.id === 'tai-voice') : undefined;
        void postKeepReadyTrace({ kind: e.kind, ...(e.kind === 'skip' ? { why: e.why } : { prepared: e.prepared, overall: e.report.overall, notReady: partsNotReady(e.report), pocketState: item?.state }),
          mode: e.target?.mode ?? m, composerMode: m, preferredMode: preferredModeRef.current, voiceId: e.target?.voiceId ?? d?.voiceId ?? null, voiceSource: d?.source ?? 'none', rosterLoaded: !!pocketRosterRef.current, keepReadyOn: keepReadyState.current.on });
      },
    });
    keepReadyRef.current = k; if (warmWalkState().done) k.kick('start');   // 0.1e: otherwise the warm walk kicks it when it ends
    return () => { k.stop(); keepReadyRef.current = null; };
  }, [checkReadiness]);
  // Mount sends nothing to the launcher (it learns the flag with the Pocket load and each spoken sentence); only a change does.
  const keepReadySeen = useRef(keepReadyOn);
  useEffect(() => { keepReadyState.current.on = keepReadyOn; if (keepReadySeen.current === keepReadyOn) return; keepReadySeen.current = keepReadyOn; void syncKeepWarm(keepReadyOn); if (keepReadyOn) keepReadyRef.current?.kick('enabled'); }, [keepReadyOn]);
  // v6.8.6.3 Gate C: deep links open the matching Test Lab header pill.
  const openActivity = useCallback((id: string) => { setActivityFocus(id); facts.requestView?.('tai-activity'); }, [facts]);
  /* v6.8.8.3 Gate B: model health is TIA › Check-up; TIA's memory is its own page. */
  const openPage = useCallback((page: TaiRailPage) => { if (page === 'checkup') requestLabView('scoreboard'); else facts.requestView?.(page); }, [facts]);
  const openMemory = useCallback(() => { facts.requestView?.('tai-memory'); }, [facts]);

  /* v6.8.5.3 Gate B — looks work from Mini TAI on any workspace. A look is bound to the workspace it was asked on: a
     route change before its capture cancels it (noteLookSurface). An unused capture still ends with the session. */
  useEffect(() => { noteLookSurface(route ?? null); }, [route]);
  useEffect(() => () => discardLook('session-ended'), []);
  const lookSessionLive = !ENDED.includes(session.state);
  const look = useSyncExternalStore(subscribeLook, lookState);
  // v6.8.8.1 C4: while a Desk Lab scan runs, the orb shows the magenta frame-and-sweep of "what's on my screen" (no new
  // colour or shape), for the life of the scan only; otherwise the look's own lifecycle, as before.
  const scanning = useSyncExternalStore(subscribeScanVision, scanVisionOn, scanVisionOn);
  // v6.8.8.8 s9A (B10): while she reads a window (hands/appHands.ts readWindow), the same frame-and-sweep, naming the app.
  const windowScan = useSyncExternalStore(subscribeWindowScan, windowScanNote, windowScanNote);
  const vision = useMemo(() => scanning ? SCAN_VISION : windowScan ? { ...SCAN_VISION, note: windowScan } : lookVision(look), [look, scanning, windowScan]);
  // v6.8.7.3 D7: the Desk Lab asks TAI to look at an enlarged copy through this conversation (the existing look path).
  const deskTai = useMemo(() => ({
    unavailable: () => !lookSessionLive ? 'Start a conversation with TIA and she’ll look at what you enlarge.' : lookUnsupportedReason(session.mode),
    ask: (text: string) => controller.say(text),
    // Desk Lab rework D11: is a conversation on, and can its model see?
    live: () => lookSessionLive, cantSee: () => lookUnsupportedReason(session.mode),
  }), [lookSessionLive, session.mode, controller]);
  const lookOwner = useRef({ epoch: session.epoch, mode: session.mode });
  useEffect(() => {
    const changed = lookOwner.current.epoch !== session.epoch || lookOwner.current.mode !== session.mode;
    lookOwner.current = { epoch: session.epoch, mode: session.mode };
    if (!lookSessionLive || changed) discardLook(changed ? 'mode-changed' : 'session-ended');
  }, [lookSessionLive, session.mode, session.epoch]);
  /* Navigation never ends a session (Gate A). Archiving TAI or closing LocAI does. */
  useEffect(() => { if (!taiMounted) void controller.stop('TIA unavailable'); }, [taiMounted, controller]);
  useEffect(() => () => { void controller.stop('LocAI closed').finally(() => recorder.dispose()); }, [controller, recorder]);

  /* Readiness is probed for the transport the owner has picked; every probe is epoch-guarded and forgotten when Test Lab
     is left (it is re-checked on return, below). It asks LocAI's own launcher only, never a provider. */
  const [probeSeq] = useState(() => ({ n: 0, latest: {} as Partial<Record<TaiSessionMode, number>>, /** the key each was checked with */ key: {} as Partial<Record<TaiSessionMode, string>>, /** the launcher had answered in this window by then */ up: {} as Partial<Record<TaiSessionMode, boolean>> }));
  /* What a cloud voice's check depends on: whether its key is here (LocAI Vault's or this browser's), read again when LocAI Vault says otherwise. */
  useSyncExternalStore(subscribeVault, vaultState, vaultState);
  const voiceKey = (m: TaiSessionMode): string => !REALTIME_VOICE_MODES.includes(m) ? '' : String(m === 'openai-live' ? !!storedAuxiliaryCredentials().openai : m === 'xai-realtime' ? !!xaiApiKey : profileVersion);
  const voiceKeyRef = useRef(voiceKey); useLayoutEffect(() => { voiceKeyRef.current = voiceKey; });
  const probe = useCallback(async (mode: TaiSessionMode) => {
    if (mode === 'text' || mode === 'fixture') return;
    const seq = ++probeSeq.n; probeSeq.latest[mode] = seq; probeSeq.key[mode] = voiceKeyRef.current(mode); probeSeq.up[mode] = vaultState().read;
    setTransportState((x) => ({ ...x, [mode]: { available: null, readiness: 'checking' } }));
    const a = controller.adapterFor(mode);
    let result: { available: boolean | null; reason?: string; readiness?: TaiReadiness };
    try { const r = a ? await a.availability() : { available: false, reason: 'Not installed', state: 'unavailable' as const }; result = { available: r.available, reason: r.reason, readiness: r.state ?? (r.available ? 'ready' : 'unavailable') }; }
    catch (e) { result = { available: false, reason: String(e instanceof Error ? e.message : e), readiness: 'launcher-offline' }; }
    finally { a?.dispose(); }
    if (probeSeq.latest[mode] !== seq) return;
    setTransportState((x) => ({ ...x, [mode]: result }));
  }, [controller, probeSeq]);
  const previousSessionState = useRef(session.state);
  useEffect(() => {
    const previous = previousSessionState.current;
    previousSessionState.current = session.state;
    if (labActive && taiMounted && !ENDED.includes(previous) && ['stopped', 'error'].includes(session.state)) void probe(session.mode);
  }, [session.state, session.mode, probe, labActive, taiMounted]);
  useEffect(() => { if (!labActive) { probeSeq.latest = {}; setTransportState({}); } }, [labActive, probeSeq]);
  /* v6.8.8.13 Gate Z.0.3 (Ty, 12-25: GPT Live said "Unavailable." until he picked another card and came back). Cause: only a click on a card
     checked it, and only with no conversation on. A voice picked during a conversation and left after it, one already picked when LocAI
     opened or when he came back to this page, and one whose key LocAI Vault named a moment later were never checked, and "never checked"
     read as "Unavailable.". Her brains on this Mac are looked at again by keep-ready; a cloud voice by nothing. So the pick itself is what is
     checked: whenever it is the next conversation's and has no answer for the key that is here now, or was told the launcher is not there and
     the launcher has answered since. */
  const nextVoiceKey = voiceKey(preferredMode), betweenConversations = ENDED.includes(session.state) || session.mode === 'text';
  const toldOffline = transportState[preferredMode]?.readiness === 'launcher-offline', launcherUp = vaultState().read;
  useEffect(() => {
    if (!labActive || !taiMounted || !betweenConversations || (probeSeq.latest[preferredMode] !== undefined && probeSeq.key[preferredMode] === nextVoiceKey && !(toldOffline && launcherUp && !probeSeq.up[preferredMode]))) return;
    void probe(preferredMode);
  }, [labActive, taiMounted, betweenConversations, preferredMode, nextVoiceKey, toldOffline, launcherUp, probe, probeSeq]);

  const transports = useMemo<TaiTransportOption[]>(() => TRANSPORT_ORDER.filter(mode => fixtures || !FIXTURE_TRANSPORTS.has(mode)).map((mode) => {
    const a = mode === 'text' ? null : controller.adapterFor(mode);
    const d = a?.disclosure;
    a?.dispose();
    /* v6.8.8.11 Gate Z.0. Cause: with "Apple + Paid Cloud" chosen the rail still said "No cost. No paid provider request.": the session is the
       same one, and its own words know nothing of the paid brain in the deep seat. */
    const paidDeep = mode === 'qwen-apple' ? paidModelOf(paidChoice()?.model ?? '') : undefined, key = paidDeep ? providerName(paidDeep.provider) : '';
    return {
      mode, label: TRANSPORT_LABEL[mode], available: transportState[mode]?.available ?? (mode === 'text' || mode === 'fixture' ? true : null), reason: transportState[mode]?.reason,
      readiness: mode === 'text' || mode === 'fixture' ? 'ready' : transportState[mode]?.readiness,
      resumeExpiresAt: a?.resumptionAvailable?.(voiceIds[mode] ?? null)?.expiresAt,
      costClass: d?.costClass, tokenRatesLabel: d?.tokenRatesLabel, profileId: d?.profileId, profileRevision: d?.profileRevision, tier: d?.tier,
      egress: d?.egress ?? 'none',
      ...(paidDeep ? { costWord: 'On your key.', billing: `Deep turns are billed to your ${key} key; quick ones, answered on this Mac, cost nothing. Each turn says its cost.`,
        privacy: `macOS recognizes and speaks on this Mac; audio never leaves it and is not stored. A deep question goes to ${key}, with only the sources you let it see. Headphones make talking over TIA reliable.` }
        : { billing: d?.billing ?? 'Nothing is sent anywhere.', privacy: d?.privacy ?? 'Typed text stays in this session.' }),
      ratePerMinuteUsd: d?.ratePerMinuteUsd ?? null, rateSource: d?.rateSource ?? null, rateAsOf: d?.rateAsOf ?? null, ...(d?.takes ? { takes: d.takes } : {}),
      bargeIn: a?.capabilities.bargeIn ?? 'stop-control-only',
      configId: startConfigId(mode, modelConfigValues()),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [controller, transportState, profileVersion, session.recovery, session.sessionId, voiceIds, configVersion, fixtures, paidRev]);

  // Successful validation metadata is not a credential replacement.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const profileRevisions = useMemo(() => readGeminiLiveProfiles().map(p => `${p.id}:${p.revision}`).join('|'), [profileVersion]);
  useEffect(() => { probeSeq.latest['gemini-live-free'] = ++probeSeq.n; probeSeq.latest['gemini-live-paid'] = ++probeSeq.n;
    setTransportState(x => ({ ...x, 'gemini-live-free': undefined, 'gemini-live-paid': undefined })); }, [profileRevisions, probeSeq]);
  const startSession = async (mode: TaiSessionMode, consent?: TaiPaidConsent, o: { capture?: boolean } = {}) => {
    setSessionBusy(true); setError('');
    setStartedWith(modelConfigValues());
    // v6.8.8.9 s9 (C1): readiness is checked by itself when a conversation starts (quiet: the status line, the side rail's report and Settings › System & Remote show it; it never delays the start)
    if (mode !== 'text' && mode !== 'fixture') void checkReadiness(mode, { quiet: true }).catch(() => undefined);
    try {
      if (o.capture !== false) await warmWalkDone();   // 0.1e: the microphone opens when her voice, Senses and her model are warm; typing never waits
      await controller.start(mode, { voiceId: effectiveVoiceFor(mode), consent, behavior, ...(o.capture === false ? { capture: false } : {}) }); }
    catch (e) { setError(String(e instanceof Error ? e.message : e)); }
    finally { setSessionBusy(false); }
  };
  useLayoutEffect(() => { startSessionRef.current = startSession; });
  /* v6.8.5 M9 — ambient listening (armed by the owner each time, Test Lab only). v6.8.6.5 Gate 1b: Always on / Background presence removed. */
  const liveState = useCallback(() => controller.getSnapshot().state, [controller]);
  const stopSession = useCallback((reason: string) => controller.stop(reason), [controller]);
  const { ambient, endAmbient } = useAmbientLifecycle({ active: labActive, sessionState: session.state, liveState, stopSession });
  const [ambientError, setAmbientError] = useState('');
  const live = !ENDED.includes(session.state);
  const ownerStop = useCallback(() => { taiJobs.stopAll('owner-stop'); stopSaying(); pauseHandsForOwnerAction(); discardLook('session-ended'); noteUnheardCause('owner-stop'); void controller.stop('stopped by owner'); }, [controller]);
  useEffect(() => {
    const emergencyStop = (e: KeyboardEvent) => {
      const current = controller.getSnapshot();
      if (e.repeat || !e.ctrlKey || !e.altKey || e.metaKey || !(e.code === 'Period' || e.key === '.')) return;
      // v6.8.8.11 s2 (Gate B): a voice preview he is hearing is what Stop means; it never ends "Hey TIA" listening under it.
      if (previewActive()) { e.preventDefault(); e.stopPropagation(); stopPreview(); }
      else if (current.mode !== 'text' && !ENDED.includes(current.state)) { e.preventDefault(); e.stopPropagation(); ownerStop(); }
      else if (sayingNow()) { e.preventDefault(); e.stopPropagation(); stopSaying(); }   // v6.8.7.3 D4: a Say with no conversation open
    };
    window.addEventListener('keydown', emergencyStop, true);
    return () => window.removeEventListener('keydown', emergencyStop, true);
  }, [controller, ownerStop]);
  const canArm = AMBIENT_MODES.has(preferredMode) && !live && !sessionBusy;
  /* v6.8.8.7 s4 (D3): "Hey TIA" while LocAI is open. With his standing yes, ambient listening is armed at start and again
     whenever it ends while LocAI is open (its time, the day, a conversation that ended, leaving TIA's pages), unless he
     turned it off himself. One try a minute at most, so a refusal never loops. */
  useSyncExternalStore(subscribeHeyTia, heyTiaRevision, heyTiaRevision);
  useEffect(() => { void readHeyTia(); }, []);
  const heyTiaTriedAt = useRef(0), heyTiaWasArmed = useRef(false);
  useEffect(() => {
    if (heyTiaWasArmed.current && !ambient.armed && ambient.endedBy) heyTiaRearms(ambient.endedBy);
    heyTiaWasArmed.current = ambient.armed;
    if (!taiMounted || ambient.armed || !canArm || !heyTiaWantsListening() || Date.now() - heyTiaTriedAt.current < 60_000) return;
    heyTiaTriedAt.current = Date.now();
    void armAmbientListening({ wakePhrases: armedPhrases(loadWakeSetup().phrases), minutes: HEY_TIA_MINUTES });
  });
  const armAmbientListening = async (o: { wakePhrases: string[]; minutes: number }) => {
    setAmbientError('');
    if (!AMBIENT_MODES.has(preferredMode)) { setAmbientError('Choose a local voice option first.'); return; }
    try { await armAmbient(o); await startSession(preferredMode); if (ENDED.includes(controller.getSnapshot().state)) throw new Error(controller.getSnapshot().error?.reason ?? 'The session did not start.'); }
    catch (e) { await endAmbient('session-ended'); setAmbientError(String(e instanceof Error ? e.message : e)); }
  };
  // v6.8.6.3 Gate A (§3.2): choosing a Qwen3-TTS voice loads it now, so TAI's first reply is already in that voice.
  // v6.8.6.4 Gate 6: choosing a Kyutai Pocket TTS voice loads it too (model and voice state, kept warm).
  /* v6.8.6.4 Owner Stop B: Paul (Kyutai Pocket TTS) is TAI's default voice. Applied ONCE per local mode, only where no voice
     was chosen and Paul is installed (listed by the owner's manifest); choosing "System default" afterwards is respected. */
  useEffect(() => {
    let applied: string[] = []; try { applied = JSON.parse(taiPrefGet(DEFAULT_APPLIED_KEY) ?? '[]'); if (!Array.isArray(applied)) applied = []; } catch { applied = []; }
    const next = { ...voiceIds }; let changed = false;
    for (const mode of LOCAL_VOICE_MODES) {
      if (applied.includes(mode) || (!voices[mode] && !pocketRoster)) continue;
      const dflt = resolveEffectiveVoice({ saved: null, roster: pocketRoster }) ?? (voices[mode]?.some(v => v.id === DEFAULT_TAI_VOICE) ? DEFAULT_TAI_VOICE : null);
      if (!next[mode] && dflt) { next[mode] = dflt; changed = true; applied.push(mode); }
      else if (next[mode]) applied.push(mode);
    }
    try { taiPrefSet(DEFAULT_APPLIED_KEY, JSON.stringify(applied)); } catch { /* page only */ }
    if (changed) { setVoiceIds(next); saveVoicePrefs(next); }
  }, [voices, pocketRoster]);   // eslint-disable-line react-hooks/exhaustive-deps
  /* The one place the voice is decided (effectiveVoice.ts): saved → manifest default → first installed Pocket voice. */
  // v6.8.8.10 s5 (0.8): a realtime card speaks with its own roster's voice (realtimeVoices.ts), never her Pocket voice's id.
  const effectiveVoiceFor = (mode: TaiSessionMode, prefs: VoicePrefs = voiceIds): string | null => isRealtimeVoiceMode(mode) ? realtimeVoiceFor(mode, prefs[mode]) : resolveEffectiveVoice({ saved: prefs[mode], systemDefaultChosen: systemDefaultChosen(mode), roster: pocketRoster });
  const effectiveVoiceRef = useRef<(m: TaiSessionMode) => string | null>(() => null);
  useLayoutEffect(() => { effectiveVoiceRef.current = (m) => resolveEffectiveVoice({ saved: voiceIdsRef.current[m], systemDefaultChosen: systemDefaultChosen(m), roster: pocketRosterRef.current }); });
  /* v6.8.8 Gate T (items 1, 2): her voice is one voice, held by the persona record. "Use for TIA" on the voice card, and a
     voice picked in the composer for a local option, set it and every local option's choice with it. "System default" in the
     composer (an empty id) stays that one option's own choice, as before. Realtime options keep their own voice lists. */
  const chooseHerVoice = (id: string) => { if (!id || isQwenVoice(id)) return; setPersonaVoice(id); const next = { ...voiceIds }; for (const m of LOCAL_VOICE_MODES) next[m] = id; setVoiceIds(next); saveVoicePrefs(next); if (isGeneratedVoice(id)) void ensureVoiceWarm(id); };
  const chooseVoice = (mode: TaiSessionMode, id: string) => { if (isQwenVoice(id)) return; if (id && (LOCAL_VOICE_MODES as readonly string[]).includes(mode)) { chooseHerVoice(id); return; } const next = { ...voiceIds, [mode]: id || undefined }; setVoiceIds(next); saveVoicePrefs(next); if (isGeneratedVoice(id)) void ensureVoiceWarm(id); };
  /* What she says with no conversation open (an automation's Say, a job update): her own voice from the record; else the
     chosen option's voice. Cause (item 7, part): this read the chosen option's voice only, so with Notes only chosen it fell
     to the manifest default, not the voice Ty picked. */
  useLayoutEffect(() => { hostVoiceRef.current = () => personaVoice() ?? effectiveVoiceRef.current(preferredModeRef.current) ?? effectiveVoiceRef.current('qwen-apple'); });
  // …and at LocAI start, when the preferred mode already has one. A Pocket voice loads at start only when the owner chose
  // "at LocAI start"; otherwise with the first voice session (the adapter warms it on connect).
  /* v6.8.8.9 s5 (0.1e): at LocAI's start, in order, each ready before the next: LocAI Voice with her voice loaded, LocAI
     Senses, then the local model in the seat with its stable start read (warmWalk.ts). "Load the voice" is removed: her voice
     loads at start, always. Keep-ready's own first pass follows the walk, so nothing loads beside it. */
  useEffect(() => {
    if (!KEEP_READY_MODES.has(preferredModeRef.current)) { keepReadyRef.current?.kick('start'); return; }
    const ac = new AbortController();
    /* v6.9 s4 (Gate A3): as he enters First Light the walk starts at once, so that her voice is loaded when the film ends. It is
       the same walk, once: whichever comes first starts it. */
    let begun = false;
    const begin = () => { if (begun) return; begun = true; clearTimeout(t); offEnter(); void runWarmWalk({
      voice: async () => { const v = await nativeEnsure('voice'); if (v.state !== 'ready') return { ok: false, reason: v.lastError ?? `LocAI Voice is ${v.state}.` };
        const id = hostVoiceRef.current?.() ?? null; if (!isPocketVoice(id)) return { ok: true };
        const w = await ensureVoiceWarm(id); return w.state === 'ready' ? { ok: true } : { ok: false, reason: w.reason ?? `Her voice is ${w.state}.` }; },
      senses: async () => { const v = await nativeEnsure('senses'); return v.state === 'ready' ? { ok: true } : { ok: false, reason: v.lastError ?? `LocAI Senses is ${v.state}.` }; },
      seatedModel: () => { if (loadDeepBrain() !== 'qwen') return null; const p = seatedLocalModel(); return { key: p.key, label: p.label }; },
      model: (signal) => controller.warmLocalSeat(signal),
    }, ac.signal).finally(() => keepReadyRef.current?.kick('start')); };
    // one turn later, never inside this effect: StrictMode's first mount (npm run dev) is taken down at once, and would stop the only walk there is
    let t = setTimeout(begin, KEEP_READY_START_DELAY_MS); let offEnter: () => void = () => {}; offEnter = onFirstLightEntered(() => { if (begun) return; clearTimeout(t); t = setTimeout(begin, 0); });
    return () => { clearTimeout(t); offEnter(); ac.abort(); };
  }, [controller]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setFirstLightVoice(welcomeVoice(() => hostVoiceRef.current?.() ?? null, () => keepReadyState.current.live)); return () => setFirstLightVoice(null); }, []);
  useSyncExternalStore(subscribeWarmWalk, warmWalkRevision, warmWalkRevision);
  const warmNow = warmWalkState();
  /* v6.8.8.9 s6 (0.3): a part that failed says why in the composer until a conversation starts (then the conversation says it). */
  const warmLine = warmNow.done && !ENDED.includes(session.state) ? null : warmingLine(warmNow);
  // v6.8.6.5 close: keep-ready follows the chosen option and voice; a change prepares the new one (the first run is the delayed start).
  // Keep-ready follows the option the owner actually talks through: the composer's (a live session's own, else the chosen one),
  // and the voice that option resolves to, which may only be known once Pocket's roster arrives (that also kicks a prepare).
  const composerLive = !ENDED.includes(session.state) && session.mode !== 'text';
  useSyncExternalStore(subscribeDeepBrain, deepBrainRevision);   // v6.8.8.2 U5
  const deepBrainNow = loadDeepBrain();
  /* v6.8.8.9 s6 (0.5): he chose another local model in the side rail after LocAI's start: it is loaded (the launcher stops the
     first and waits for it to be gone), its stable start read, and the composer says "Getting ready: <model>" until it is. */
  const seatKeyNow = deepBrainNow === 'qwen' ? seatedLocalModel().key : null;
  useEffect(() => {
    if (!seatKeyNow || warmWalkState().startedAt == null) return;   // LocAI's own start walk loads the first
    const p = seatedLocalModel(), loaded = warmWalkState();
    if (loaded.modelLabel === p.label && (loaded.parts.model === 'ready' || loaded.parts.model === 'warming')) return;
    void warmSeatedModel({ key: p.key, label: p.label }, (signal) => controller.warmLocalSeat(signal));
  }, [seatKeyNow, controller]);
  const composerMode = composerLive ? session.mode : preferredMode;
  useEffect(() => { noteRealtimeSelected(composerMode); }, [composerMode]);   // v6.8.8.10 s5 (0.6): a paid realtime card keeps the top bar's chip
  /* v6.8.8.10 s5 (0.2): switching onto the local hybrid card (Qwen + Apple with a local model seated, the paid card not
     chosen) with that model not loaded loads it through warmSeatedModel, so the composer says "Loading <model>" until it is
     ready (warmWalk.ts seatWarmNeeded: never when the worker already runs it or a load is under way). */
  const localCardNow = !composerLive && composerMode === 'qwen-apple' && !paidChoice() && !!seatKeyNow;
  const localCardWas = useRef(localCardNow);   // LocAI's start is the start walk's (voice first); only a switch onto the card loads here
  useEffect(() => {
    const was = localCardWas.current; localCardWas.current = localCardNow;
    if (!localCardNow || was) return;
    let current = true; const p = seatedLocalModel();
    void readLocalSeatStatus().then(st => {
      if (!current || !seatWarmNeeded({ seat: { key: p.key, label: p.label }, walk: warmWalkState(), workerReady: st ? st.state === 'ready' && (!st.configured?.profile || st.configured.profile === p.key) : null })) return;
      void warmSeatedModel({ key: p.key, label: p.label }, (signal) => controller.warmLocalSeat(signal));
    });
    return () => { current = false; };
  }, [localCardNow, seatKeyNow, controller]);
  const keepReadyMode = composerMode;
  const keepReadyVoice = effectiveVoiceFor(keepReadyMode);
  useEffect(() => {
    const st = keepReadyState.current, first = st.mode === undefined, changed = !first && (st.mode !== keepReadyMode || st.voice !== keepReadyVoice);
    st.mode = keepReadyMode; st.voice = keepReadyVoice;
    if (changed) keepReadyRef.current?.kick('mode');
  }, [keepReadyMode, keepReadyVoice]);
  useEffect(() => { keepReadyState.current.live = live; }, [live]);
  // A running session owns its transport and voice. Menu choices update the existing next-session preference only.
  const composerReport = readiness?.mode === composerMode ? readiness : null;
  const composerReadiness = composerReport ? { readiness: composerReport.checking ? 'checking' as const : undefined, reason: undefined } : undefined;
  const composerHasVoice = ['apple-local', 'qwen-local', 'apple-intelligence', 'qwen-apple', 'macgpt', 'xai-realtime', 'gemini-live-free', 'gemini-live-paid', 'openai-live'].includes(composerMode);
  const localModes = ['qwen-local', 'qwen-text', 'qwen-apple', 'apple-intelligence', 'apple-local', 'macgpt'];
  const notReadyParts = composerReport?.report?.items.filter(i => i.state !== 'ready' && i.state !== 'not-needed' && i.id !== 'microphone').map(i => `${i.label}: ${i.reason ?? i.state}`) ?? [];
  const composerStatus = warmLine ? warmLine : composerReport?.checking ? READINESS_COPY.checking
    : composerReport?.error ? `Check Readiness failed · ${composerReport.error}`
    : composerReport?.report ? `${REPORT_COPY[composerReport.report.overall]}${notReadyParts.length ? ` · ${notReadyParts.join(' · ')}` : ''} · Microphone not opened`
    : composerReadiness?.readiness
    ? `${READINESS_COPY[composerReadiness.readiness]}${composerReadiness.reason ? ` · ${composerReadiness.reason}` : ''}`
    : ['text', 'fixture'].includes(composerMode) ? composerMode === 'fixture' ? 'No provider call · Fixture (diagnostics)' : 'No provider call · Notes only'
    : localModes.includes(composerMode) ? 'Loads locally on Start · No provider call'
    : 'Readiness not checked · No session started';
  const composerCompactStatus = warmLine ? warmLine : composerReport?.checking ? READINESS_COPY.checking : composerReport?.error ? 'Check failed' : composerReport?.report ? REPORT_COPY[composerReport.report.overall]
    : composerReadiness?.readiness ? READINESS_COPY[composerReadiness.readiness]
    : ['text', 'fixture'].includes(composerMode) ? 'No provider call'
    : localModes.includes(composerMode) ? 'Local · Not started' : 'Not checked';
  const stopReply = useCallback(() => { taiJobs.stopAll('owner-stop'); void controller.interrupt('stop-control'); }, [controller]);   // Stage 3 U.3 (LocAI Voice's interrupt also cuts a Say being spoken)
  const composerLiveStatus=taiSessionPresentation(session,ambient.armed&&!ambient.engaged&&session.captureActive?'hot':null,modelPostureWord(warmNow));   // s7 (G4)
  const composerFeedback = <span title={composerStatus} data-composer-readiness-state={composerReport?.checking ? 'checking' : composerReport?.error ? 'failed' : composerReport?.report?.overall ?? 'unchecked'}>{composerCompactStatus}</span>;
  // v6.8.8.6 session 5B (R8): while LocAI's Mac apps build at start, the stage says so (the launcher's own status).
  const [nativeBuilding, setNativeBuilding] = useState<string | null>(null);
  useEffect(() => watchNativeBuilding(setNativeBuilding), []);
  // v6.8.8.6 session 5B (G2): the bookings, read once by the host (and again when an errand or booking changes here).
  const { bookings, reload: reloadBookings } = useBookings(0);
  // v6.8.8.6 session 6 (H9): the card is a popover beside the stage (TaiDelivery) or, in Mini, where he is talking. It no
  // longer sits in the stage's approvals slot, so it never shifts the stage or the composer.
  const termsBookings = useTermsShown(bookings, replyInProgress(session)), terms = useTermsHidden(termsBookings);   // v6.9 s7 (B1): he can hide a card; news about the booking shows it again
  const termsCard = terms.cards.length ? <TaiTermsCards bookings={terms.cards} onChanged={() => void reloadBookings()} onHide={terms.hide} /> : null;
  const termsPill = terms.hidden.length ? <TaiTermsPills bookings={terms.hidden} onShow={terms.show} /> : null, termsAsleep = termsBookings.length ? <TaiTermsPills bookings={termsBookings} onShow={terms.show} /> : null;
  /* v6.8.8.11 s2 (Gate B): why a cloud voice preview may not play now: its sound would go into his minutes, or into a conversation
     that is listening. Waiting for "Hey TIA" is not a conversation (LocAI Voice drops what is not said to her). */
  const previewBlocked = ['starting', 'scribing', 'stopping'].includes(scribe.phase) ? 'TIA is taking minutes, so voice previews wait.'
    : live && session.mode !== 'text' && !(ambient.armed && !ambient.engaged) ? 'A voice conversation is open. End it to hear a preview.' : null;
  const composerControls = <>
    {composerHasVoice ? <VoicePill key={composerMode} compact label="Voice" mode={composerMode} value={effectiveVoiceFor(composerMode) ?? undefined} voices={isRealtimeVoiceMode(composerMode) ? voices[composerMode] ?? realtimeVoiceRoster(composerMode) : composerVoices(voices[composerMode], pocketRoster)} settling={voices[composerMode] === undefined && voiceDiscovery[composerMode]?.state !== 'error'} discovery={isRealtimeVoiceMode(composerMode) ? { state: 'ready' } : voices[composerMode] === undefined && pocketRoster && voiceDiscovery[composerMode]?.state !== 'loading' ? { state: 'ready' } : voiceDiscovery[composerMode]} qwenOnlyVoices={qwenOnlyVoices}
      onOpen={() => loadVoices(composerMode)} onRefresh={() => loadVoices(composerMode, true)} onPick={id => chooseVoice(composerMode, id)}
      sessionNote={composerLive ? `Active voice: ${session.voice.label ?? session.voice.id ?? 'default'}. Changes apply when you start a new session.` : undefined} />
      : <button className="btn btn-ghost taui-voice-pill" disabled title="This transport has no spoken voice.">Voice · text only</button>}
    {['qwen-local', 'apple-intelligence', 'qwen-apple', 'macgpt'].includes(composerMode) && <MicPill live={composerLive} />}
    <DeepChoicePills />
  </>;

  /* Back to Test Lab: the slots its context and owner-evaluation panes portal into, a start error, the composer refresh. */
  const [contextEl, setContextEl] = useState<HTMLElement | null>(null), [lifecycleEl, setLifecycleEl] = useState<HTMLElement | null>(null);
  const [diagnosticsEl, setDiagnosticsEl] = useState<HTMLElement | null>(null);
  // v6.8.8.6 2B (B2b item 9): whether a review card waits in TIA's approvals (Mini shows it when the stage is hidden).
  const taiApprovalWaiting = useSyncExternalStore(subscribeApprovals, () => getPendingApprovals().some(a => a.provider === 'tai-local'));   // v6.8.8.6 2B: the Diagnostics pill's place, below the TIA Native status
  const composerRef = useRef(composer); useLayoutEffect(() => { composerRef.current = composer; });
  const [refreshComposer] = useState(() => () => composerRef.current.refresh());
  useLayoutEffect(() => { hostFacts.set({ error, contextEl, lifecycleEl, refreshComposer }); }, [error, contextEl, lifecycleEl, refreshComposer]);
  useLayoutEffect(() => () => hostFacts.set({ error: '', contextEl: null, lifecycleEl: null, refreshComposer: null }), []);

  /* Route identity: once the destination has committed, the Mini dock re-measures (it never assumes a layout).
     v6.8.5.3 Gate D2 — and TAI opens the Hex Tunnel for it. The route has ALREADY committed (navigation is never delayed
     by the animation, and a navigation that does not commit plays nothing), so its arrival reaction is earned; it lands
     as the destination emerges. A rapid second navigation replaces the run (no stacking). If the destination is still
     an empty lazy mount at 60 % of the run, the passage holds once, at most +250 ms, then shows it as it is. */
  const lastRoute = useRef(route);
  useEffect(() => {
    if (lastRoute.current === route) return;
    lastRoute.current = route;
    window.dispatchEvent(new CustomEvent(TAI_ROUTE_EVENT, { detail: { route } }));
    for (const done of [...commitWaiters.current]) done();
    const kind = passageKind.current; passageKind.current = 'quick';
    if (!horizon.passageAvailable) return;
    const id = horizon.tunnel(kind);
    horizon.tunnelArrive(id, true);
    const S = horizon.state.settings;
    const check = setTimeout(() => { if (!destinationReady()) horizon.tunnelHold(id, 250); }, (kind === 'ask' ? S.tunnelAskMs : S.tunnelQuickMs) * 0.6);
    return () => clearTimeout(check);
  }, [route]);

  if (!taiMounted) return null;
  // v6.8.8.11 s5 (Gate B): the readiness check of the brain he has picked, and its word on the rail's pill.
  const checkedNow = readiness?.mode === composerMode ? readiness : null, readinessNow = { report: checkedNow?.report ?? null, checking: !!checkedNow?.checking, error: checkedNow?.error,
    hint: !checkedNow ? undefined : checkedNow.checking ? 'Checking…' : checkedNow.error ? 'Check failed' : checkedNow.report ? READINESS_WORD[checkedNow.report.overall] : undefined };
  const thought = thoughtNow(session);   // v6.8.8.11 s5 (Gate A): the newest reply's thinking, only when its model really sent some
  const portal = (node: ReactNode, el: HTMLElement | null) => embedded ? node : el ? createPortal(node, el) : null;
  const slot = (set: (el: HTMLElement | null) => void, name: string) => <div ref={set} data-tai-host-slot={name} style={{ display: 'contents' }} />;
  const selected = labActive && facts.selected;
  // v6.8.8.2 E2: the simulation's presence, for the stage and for Mini TIA's bubble.
  const handsProp = nativeHandsTask ? { id: nativeHandsTask.id, state: (nativeHandsTask.state === 'running' ? 'acting' : nativeHandsTask.state === 'confirmed' ? 'completed' : nativeHandsTask.state === 'paused' ? 'paused/stopped' : 'uncertain') as import('./tai/taiModel').HandsPresence, detail: nativeHandsTask.detail, onStop: stopNativeExecution }
    : handsTask?.started ? { id: handsTask.id, state: (handsTask.activity ?? 'paused/stopped') as import('./tai/taiModel').HandsPresence, detail: handsTask.detail, onStop: pauseHandsForOwnerAction } : undefined;
  return (
    <>
      {/* v6.8.7.3 D4: while a Say automation speaks (with or without a conversation open), what he is saying and Stop. */}
      <TaiSayingNow />
      {/* v6.8.6.4 Gate 5: the signal bars hold steady once TAI's reply has started (text or audio). */}
      {/* v6.8.8.2 E2: Mini TIA's bubble carries her action line; the drawer carries the browser task's live view. */}
      {taiMounted && <TaiDelivery thought={thought} work={background.nodes} session={session} termsCard={termsCard} hands={handsProp && HANDS_LIVE.includes(handsProp.state) ? `Simulation · ${handsProp.state}` : null} liveView={<BrowserLiveView onResume={() => { void submitTyped('go ahead'); }} />} />}
      {taiMounted && <TaiRemoteGlyph answering={!!session.activeResponseId && session.turns.some(t => t.role === 'assistant' && t.responseId === session.activeResponseId && (t.generatedText.length > 0 || t.delivery === 'playing'))} />}
      {/* v6.8.8.11 s5 (Gate B; Ty 12-22, locked): the end of the rail: Shortcuts, Readiness and Diagnostics as quiet pills, the
          links to her pages, then this session's usage last. Readiness says its result on the pill's own line. */}
      {labActive && facts.usageRailEl && createPortal(<>
        <div className="tai-rail-folds" data-tai-rail-folds="host">
          <DetailPill title="Shortcuts" data-tai-rail-fold="shortcuts"><TaiShortcutsPanel /></DetailPill>
          <DetailPill title="Readiness" hint={readinessNow.hint} data-tai-rail-fold="readiness"><TaiReadinessReport report={readinessNow.report} checking={readinessNow.checking} error={readinessNow.error} modeLabel={TRANSPORT_LABEL[composerMode] ?? composerMode} /></DetailPill>
          <div ref={setDiagnosticsEl} data-tai-diagnostics-slot />
        </div>
        <TaiRailStatus />
        <TaiRailLinks onOpen={openPage} />
        <BackgroundPresenceRetiredNotice /><TaiSessionUsage session={session} /></>, facts.usageRailEl)}
      {/* v6.8.5.3 Gate B — the one retained approval: an ambient-originated look request (fail-closed in 8 s). */}
      <TaiLookConsent />
      <TaiCompanion openingFilm={<FirstLightSettings />}
        micStartError={error || undefined}
        nativeBuilding={nativeBuilding}
        working={work}
        handsAction={handsAction}
        background={background.look}   // v6.8.8.11 s2 (Gate A)
        thought={thought}   // v6.8.8.11 s5 (Gate A)
        documentWork={documentWorkNow}   // v6.8.8.10 s5 (Gate C2): her Document work look while a document tool runs
        dockSpendUsd={sessionSpendUsd(session)}   // v6.8.8.10 s5 (0.7): Mini TIA's dock reads the chip's own figure, computed here
        onOpenCompanion={() => requestTestLabView('tai-companion')}
        dockBadge={<TaiJobsBadge />}
        doing={<TaiDoingLine />}
        doingOnStage={<TaiDoingLine foreground />}   // v6.8.8.10 s5 (Z0.6): the stage's corner: foreground work only
        browserStep={browserStep}
        {...companion}
        active
        routeKey={`${space ?? ''}:${route ?? ''}`}
        stageHost={embedded ? undefined : facts.stageEl}
        readoutSeat={facts.stageHeaderEl}
        stageVisible={labActive}
        renderSettings={facts.settingsRailEl && labActive ? node => createPortal(node, facts.settingsRailEl!) : undefined}
        workingMode={<TaiWorkingMode local={['apple-intelligence', 'qwen-apple', 'qwen-local', 'qwen-text'].includes(composerMode)} />}
        imageDraft={onTaiImageDraft ? { context: radialContext, onOpenDraft: onTaiImageDraft, onReadText: readImageText, documents: TAI_DOCUMENT_ATTACH, onAskTai: text => { noteReplacingCause('replaced'); void controller.say(`Here is text read from an image I gave you:\n\n${text.slice(0, 4000)}`); },
          // v6.8.8.2 R2: "Ask TIA" about the picture itself: armed as a look (giveLook), then his typed question or next turn takes it.
          onAskImage: async (uri, name, question) => {
            const why = !lookSessionLive ? 'Start a conversation with TIA first, then ask her about the picture.' : lookUnsupportedReason(session.mode);
            if (why) throw new Error(why);
            await giveLook({ dataUri: uri, name, retain: lookRetainPreference() });
            if (question) { noteReplacingCause('replaced'); void controller.say(question); }
          } } : undefined}
        selected={selected}
        ambient={{ armed: ambient.armed, engaged: ambient.engaged, wakePhrase: ambient.wakePhrases[0] ?? DEFAULT_WAKE_PHRASES[0] }}
        vision={vision}
        appearance={appearance}
        liveView={<BrowserLiveView onResume={() => { void submitTyped('go ahead'); }} />}
        hands={handsProp}
        scribing={scribe.phase === 'starting' || scribe.phase === 'scribing' || scribe.phase === 'stopping'}
        scribeBeat={scribe.heard}
        diagnosticsHost={rehearsalEl}
        lifecycle={facts.selected ? (embedded ? embedded.lifecycle : slot(setLifecycleEl, 'lifecycle')) : undefined}
        context={facts.stageMode ? (embedded ? embedded.context : slot(setContextEl, 'context')) : undefined}
        conversation={{
          session, transports, voices, voiceDiscovery, voiceIds: { ...voiceIds, ...Object.fromEntries(REALTIME_VOICE_MODES.map(m => [m, realtimeVoiceFor(m, voiceIds[m])])) } /* s5 (0.8): each realtime card's voice as it will speak */, preferredMode, qwenOnlyVoices, onSelectMode: (mode, o) => { setPreferredMode(mode); if (!o?.sessionOnly) saveTaiTransportPreference(mode); }, busy: sessionBusy,
          paidSelected: !!paidChoice(), onSelectPaid: on => { try { selectPaidCard(on); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } },
          cards: taiCards(deepBrainNow, (cardId, mode) => { const id = effectiveVoiceFor(mode); return cardVoiceLine(cardId, { voiceId: id, voiceName: id ? voices[mode]?.find(v => v.id === id)?.label ?? pocketRoster?.voices.find(v => v.id === id)?.label : null }); }),
          modelSettings: (mode, isLive) => <TaiModelSettings mode={mode} live={isLive} startedWith={isLive ? startedWith : null} />,
          modelTools: mode => <TaiModelTools mode={mode} />,
          /* v6.8.8.11 Gate Z.0 (Ty 12-22). Cause: "Apple + Paid Cloud" runs in the same session mode, so its card showed Deep brain (whose
             choice it never uses) above its own picker. The mode alone does not say which card is chosen; the paid choice does. */
          brainSettings: mode => mode === 'qwen-apple' && !paidChoice() ? <TaiBrainSettings /> : null,
          wakePhrases: mode => AMBIENT_MODES.has(mode) ? <DetailPill title="Wake phrases" hint={ambient.armed ? `On · “${ambient.wakePhrases[0]}”` : undefined} data-tai-rail-fold="wake"><section className="taui-wake" data-tai-wake-phrases><AmbientListeningSetting ambient={ambient} modeLabel={TRANSPORT_LABEL[preferredMode] ?? preferredMode} canArm={canArm} error={ambientError} onArm={o => void armAmbientListening(o)} onDisarm={() => void endAmbient('owner')} /></section></DetailPill> : null,
          usagePanel: !facts.usageRailEl ? <TaiSessionUsage session={session} /> : undefined,
          // v6.8.6.3 Stage 3 U.5: the conversation library lives in TAI Activity; the companion keeps the live exchange and one link.
          diagnosticsSlot: facts.usageRailEl ? diagnosticsEl : null,
          historyPanel: facts.usageRailEl ? undefined : <button type="button" className="locai-pill" data-tai-history-link onClick={() => facts.requestView?.('tai-activity')}>Conversations and history · Activity</button>,
          behaviorEditor: <TaiPersonalityPanel session={session} compact />,
          onVoice: chooseVoice, onLoadVoices: loadVoices, onProbe: (mode) => void probe(mode), composerOwnsControls: true,
          onStartAction: publishTaiStartAction, composerMounted: composersMounted > 0,
          onVoiceOn: () => { void controller.startCapture().then(r => { if (!r.started && r.reason) setError(r.reason); }); },
          onStart: (mode, consent) => void (getAmbient().armed ? endAmbient('owner').then(() => startSession(mode, consent)) : startSession(mode, consent)),   // a live session ends ambient first
          onStop: ownerStop,
          onInterrupt: () => { taiJobs.stopAll('owner-stop'); stopSaying(); noteUnheardCause('owner-stop'); void controller.interrupt('stop-control'); },
          composer: <LabComposer m={composer} quick liveStatus={composerLiveStatus} replyActive={replyInProgress(session)} onStopReply={stopReply} controls={composerControls} feedback={composerFeedback} conversationHint={composerHint} scribeStrip={scribeStrip} />,
          renderComposer: (presentation, o) => <LabComposer m={composer} quick liveStatus={presentation==='full'?composerLiveStatus:undefined} replyActive={replyInProgress(session)} onStopReply={stopReply} controls={composerControls} feedback={composerFeedback} presentation={presentation} autoFocus={o?.autoFocus} conversationHint={composerHint} scribeStrip={scribeStrip} />,
          afterTurns: <><TaiThreadLine session={session} /><MinutesCards sessionId={session.sessionId} onOpen={setViewingMinutes} /><ScribeStatusRow /></>,
          // v6.8.6.3 Gate C: Voice engines moved from this siderail fold to the TAI Voice pill (one component, same store).
          // v6.8.8 Gate C: Listening & minutes left this rail for What TAI can do › Discover capabilities (below).
          approvals: <TaiRetrievalApprovals />, approvalWaiting: taiApprovalWaiting, termsCard, termsPill, termsAsleep, tools: <LabComposerHelp m={composer} />,
          vision: <TaiVisionEvidence session={session} onAsk={text => { noteReplacingCause('replaced'); return controller.say(text); }} onStartLocal={() => startSession('qwen-local')} />,
          onSay: text => { noteReplacingCause('replaced'); void controller.say(text); },
          shortcutAsk: pendingShortcutQuestion, onOpenShortcuts: () => void openShortcut().catch(() => undefined),
          renderVisionEvidence: (s, responseId, onClose) => <TaiVisionInspect session={s} responseId={responseId} onClose={onClose} />,
          renderDocumentCard: (doc, responseId) => <TaiDocumentCard doc={doc} turnId={responseId} />,   // v6.8.8.9 s3 (D4.2)
          renderTurnChip: userTurnId => <TaiVerificationChip turnId={userTurnId} onOpen={openActivity} />,
        }}
      />
      {viewingMinutes && <MinutesViewer minutes={viewingMinutes} onClose={() => setViewingMinutes(null)} />}
      {/* v6.8.5 voice closure — TAI Tuning: the same session and controller; TAI docks while this view is open. */}
      {facts.tuningView && labActive && portal(<TaiTuningWorkspace session={session} tuningSession={tuningSession} area={(facts.settingsArea ?? 'voice') as TuningArea}
        voiceEngines={<><section className="ttune-card" aria-label="Voice engines" data-tai-voice-engines-home><header className="ttune-card-head"><h3>Voice engines</h3></header><TaiVoiceEngines onChange={() => { for (const mode of ['apple-local','qwen-local','qwen-apple','apple-intelligence','macgpt'] as const) if (voices[mode]) loadVoices(mode, true); }} /></section>
          <TaiCloudVoicePreviews xaiApiKey={xaiApiKey || undefined} blocked={previewBlocked} />
          {/* v6.8.7.2 D9: this session's voice reliability and the rehearsal transports live with TAI's voice. */}
          <section className="ttune-card" aria-label="Voice reliability" data-tai-voice-reliability><DetailPill title="Voice reliability" hint={`Is ${seatedName()} ready, is the voice ready, and the last replies' speech receipts.`}><TaiReliabilityCard session={session} voiceId={voiceIds[preferredMode] ?? null} voiceLabel={id => Object.values(voices).flatMap(v => v ?? []).find(v => v.id === id)?.label ?? null} /></DetailPill></section>
          <section className="ttune-card" aria-label="Rehearsal sessions" data-ttune-fixtures><header className="ttune-card-head"><h3>Rehearsal sessions</h3></header><p className="tai-fine">Scripted conversations with no model, for trying TIA's screens.</p>
            <div ref={setRehearsalEl} data-tai-rehearsal-slot />
            <CapabilitySwitch glyph="◇" label="Rehearsal sessions" blurb="Scripted conversations, no model" hint="Lists the rehearsal sessions in TIA's session rail. Real conversations never need them." on={fixtures} onToggle={setFixtureTransports} />
            <p className="tai-fine" role="status" data-ttune-fixtures-state={fixtures ? 'on' : 'off'}>{fixtures ? 'On · rehearsal sessions are listed in the session rail.' : 'Off · only real conversations are listed.'}</p>
          </section></>}
        voiceDelivery={<><TaiVoiceDelivery voiceId={effectiveVoiceFor(preferredMode) ?? voiceIds['qwen-apple']} /><TaiPocketVoices activeVoiceId={personaVoice() ?? effectiveVoiceFor(preferredMode)} onUse={chooseHerVoice} /></>}
        today={<TaiToday buildBrief={buildBriefNow} readAloud={text => standingHostRef.current.say(text, { id: `today-brief-${Date.now()}`, name: 'TIA' })} openNeed={t => standingHostRef.current.openNeed?.(t)} />}
        memory={<div className="tai-memory-page" data-tai-memory-page><TaiMemoryPanel /></div>}
        capabilities={<TaiCapabilitiesWorkspace allowed={<TaiAllowed onOpenReaders={() => facts.requestView?.('tai-capabilities')} />} minutes={<TaiMinutesSettings cloudAvailable={cloudReady} />} vision={<LookSourcesSettings />}
          keep={<TaiKeepSettings currentSessionId={session.sessionId} saveStatus={transcriptStatus} />} />}
        activity={<div className="tai-activity-workspace" data-tai-activity-workspace><TaiActionsWorkspace focusId={activityFocus} onOpenMemory={openMemory}
          conversations={<TaiTranscriptHistory session={session} flush={recorder.flush} current={recorder.current} />} /></div>}
        onInterruptionPolicy={() => void (controller.currentAdapter as { setInterruptionPolicy?: () => Promise<void> } | null)?.setInterruptionPolicy?.().catch(() => undefined)}
        native={<><div className="ttune-native-side" data-tai-native-side><TaiReadinessCheck mode={composerMode} modeLabel={TRANSPORT_LABEL[composerMode] ?? composerMode} voiceId={effectiveVoiceFor(composerMode)} check={o => checkReadiness(o.mode)} /><TaiHomeCard /><VaultKeysCard />{<section className="ttune-card" aria-label="Vision preferences" data-tai-vision-preferences><DetailPill title="Vision" hint="What TIA looks at, and the evidence for each look."><div className="ttune-diag-groups" data-ttune-diag-groups><TaiVisionEvidence diagnostics session={session} onAsk={text => controller.say(text)} onStartLocal={() => startSession('qwen-local')} /></div></DetailPill></section>}</div><TaiRemoteAccessPanel /><NativeCapabilitiesLab /></>}
        deskLab={<DeskLab tai={deskTai} {...KEPT_OBJECT_SLOTS} />} />, facts.tuningEl)}
    </>
  );
}

const DEFAULT_APPLIED_KEY = 'locai:tai:default-voice-applied:v1';
