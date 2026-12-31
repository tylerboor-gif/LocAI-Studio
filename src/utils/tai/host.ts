import { loadCloudPrefs } from './cloudPrefs';
import { onTaiTranscriptsDeleted } from './transcriptStore';   // v6.8.8.9 s8 (T7)
import { forgetConversationExamples } from './sleep/client';   // v6.8.8.9 s8 (T7)
import { paidAsk, paidChoice, paidChoiceFor, paidName, paidNameFor, paidReadiness, paidModelOf } from './brains/paidBrain';   // v6.8.8.7 s3 (L1)
import { withheldOf, paidLaneRow, paidMaySee } from './brains/paidSight';   // v6.8.8.7 s3 (L2)
import { cloudSafeHistory } from './sourcePolicy';
import { setPaidQueryAsk, pccLineValues, QUERY_LINE_SYSTEM } from './browser/queryWriter';
import { createAppleBrain } from './brains/appleBrain';
import { asQwenBrain } from './brains/qwenBrain';
import { createDeepSeat, webErrandsFor, loadDeepBrain, subscribeDeepBrain } from './brains/deepSeat';
import { hybridLabel } from './brains/deepBrainNames';
import { loadDeepFallback } from './brains/deepChoice';   // v6.8.8.11 s3 (Gate C)
import { cloudBlockedReason, subscribeCloudPrefs, zeroEgressChosen } from './cloudPrefs';
import { readPccAccount } from './brains/pccAccount';
import { PCC_DEEP_MANIFEST } from './brains/manifests';
import { keepTeacherAsk, keepExample } from './teacher/teacher';
import { startRealtimeExamples } from './teacher/realtime';   // v6.8.8.9 s8 (T4)
import { setTeacherSeat, teacherSeat } from './teacher/seat';
import type { BrainManifest } from './contracts';
import { createHybridBrain, type TurnRouter, type HybridEvent } from './brains/hybridBrain';
import { loadLocalBrainPreference, appleFirstActive, type LocalBrainPolicy } from './localBrain';
import { appleContextBasis } from './appleContext';
import { brainForMode } from './brains/manifests';
import { createSenseContext, type HybridSenses } from './senses/senseContext';
import { withHostFirstReads } from './senses/hostFirst';
import { withReaders } from './senses/readers';
import { withShelf } from './senses/shelfReader';   // v6.8.6.5 Gate 6: Shelf questions, searched and checked by the host, answered locally   // v6.8.6.4 Gate 7: Reminders and Mail, read only, answered by the host
import { withMemory } from './memory/withMemory';
import { withHandoverNote } from './memory/withHandoverNote';   // v6.8.7.4 D3: the handover note and the thread, beside memory
import { withNavigation } from './navIntent';
import { withBrowser } from './browser/browserIntent';   // v6.8.7.1: "open apple.com" → LocAI Browser (Read tier)
import { withWebLookup } from './browser/webLookup';
import { withBrowserInteract } from './browser/browserInteract';   // v6.8.7.1 Gate 5: "search that site for X" (Interact tier)   // v6.8.7.1 Gate 3: search and fetch, answered from the pages
import { withCloudLanes, createMacGptBrain } from './brains/cloudLane';
import { withShortcuts, shortcutsForTools } from './ownerShortcuts';
import { withMacCommands } from './mac/commands';   // v6.8.8.7 s4 (H): his yes to her "Asks first" for a Mac command
import { turnToolsFor, wordedTools, toolRuleFor, DOCUMENT_TOOL, LOOK_TOOLS, RECALL_PAST_TOOL, LOCAI_CODE_TOOL, desktopContextTool } from './turn/tools';
import { locaiCodeOffered } from './senses/locaiCode';   // v6.8.8.13 s5 (Gate A)
import { desktopKindsOn } from './senses/desktopBridge';   // v6.8.8.10 s2 (Gate A)
import { withDocuments } from './documents/withDocuments';   // v6.8.8.9 s3 (D3.2)
import { qwenToolsOn, readLocalSeatStatus, localSeatReadyOf, releaseKeptLocalWorker, keptLocalModel, localWorkerKept } from './brains/localSeat';
import { subscribeIdleNote } from './memory/conversationNote';   // v6.8.8.11 s4 (B2)
import { seatedLocalModel, seatedName } from './localModels';   // v6.8.8.9 s4 (G2)   // v6.8.8.9 s1 Gate C (C3)
import { deepToolList, deepToolsOn, toolWordingNow, type DeepSeatBrain } from './router/intents';   // v6.8.8.8 s2 (P1)
import type { TaiResponderContext } from './responder';   // v6.8.8.9 s2 (A1)
import { documentHeld, documentsFollow, subscribeAttachedDocument } from './documents/inPlay';
import { capabilitySwitchOn, subscribeShortcutPrefs } from './shortcutPrefs';   // v6.8.8.11 s3 (A1, A2)   // v6.8.8.9 s8 (0.5)
import { withMicChoice } from './micIntent';
import { withCalendarRequests } from './senses/calendarIntent';
import { withActionTruth } from './capabilities/actionTruth';
import { replayRunning } from './telemetry/replayGate';
import { withTriggerNotices } from './triggers/nextConversation';
import { withScribe } from './scribe/scribeSession';
import { withObjects } from './objects/objectTurns';   // v6.8.7.3 D8: spoken object turns while the Desk Lab runs (keep, show me my …, forget)
import { createLocalTextAdapter } from './localTextAdapter';
/**
 * v6.8.3 Gate C — build a TAI Session Controller with the v6.8.3 transports. Host-agnostic: the caller injects
 * the observer (Test Lab passes testLabObserver(); v6.9 Welcome will pass its own) and the xAI credential source.
 * The credential is used only by the loopback secret broker request; it never reaches TAI components or a socket.
 */
import { TaiSessionController } from './sessionController';
import type { TaiSessionEvent, TaiSessionMode, TaiSessionV1 } from './sessionProtocol';
import { setHybridSeat, setHybridPaid } from './sessionProtocol';
import type { TaiVoiceAdapter } from './voiceAdapter';
import { createFixtureAdapter } from './fixtureAdapter';
import { createAppleSpeechAdapter } from './appleSpeechAdapter';
import { createXaiRealtimeAdapter, launcherBrokerStatus, launcherSecretMinter } from './xaiRealtimeAdapter';
import { createBrowserAudio } from './browserAudio';
import { createOpenaiLiveAdapter, launcherLiveSession, launcherLiveStatus, ZERO_EGRESS_STOP } from './openaiLiveAdapter';   // v6.8.8.13 s5 (Gate B2)
import { createLivePeer } from './openaiLivePeer';
import { OPENAI_LIVE_CHANNEL } from '../../../scripts/openai-live-wire.mjs';
import { storedAuxiliaryCredentials } from '../providerConnections';
import { pictureFromDataUri, INLINE_MAX_PICTURE_BYTES } from './bench/applePicture';
import { recordVoiceReceipt, recoverVoiceReceipt } from './voiceReceipt';
import { governorAdviceTools } from './capabilities/governorAdvice';   // v6.8.8.9 s9 (S9)
import type { TurnTool } from './turn/tools';
import { withDesk } from './senses/withDesk';
import { createQwenResponder } from './qwenResponder';
import { createQwenConductor } from './qwenConductor';
import type { EvidenceContext } from '../governor/evidence';
import { createGeminiLiveAdapter, type GeminiLiveResumption } from './geminiLiveAdapter';
import { readGeminiLiveProfiles, geminiLiveCredential } from './geminiLiveProfiles';
import { geminiLiveBrokerStatus, mintGeminiLiveToken } from './geminiLiveBroker';
import { modelConfigValues, configReceipt, geminiActivityDetection, geminiLiveSessionOf, type TaiConfigValues } from './modelConfig';
import { realtimeVoicesBlockedReason, realtimeLookAllowed, cloudLookAllowed } from './realtimePrefs';   // v6.8.8.10 s3 (A3, C1), s4 (0.5)
import { cloudPictureOf, type CloudPicture } from './senses/cloudPicture';   // v6.8.8.10 s3 (C1)
import { directLook } from './senses/lookDirect';
import { previewSha256, finishLook, discardCapture } from './senses/look';
import { realtimeToolList, realtimeSourcesNow, runRealtimeTool } from './brains/realtimeTools';   // v6.8.8.10 s3 (Gate B)
import { currentCapabilitySnapshot } from './capabilities/dispatch';
import { withDeskFirst } from './senses/deskFirst';
import { withPointingAsk } from './senses/pointingAsk';
import { sharedTurnRouter } from './router/router';
import { withMacSense } from './standing/macTurn';
/** The desk's own first step, then (Desk Lab off) the one clarifying question for a pointing question with nothing to point at. */
// v6.8.8.2 F3: the pointing ask is given the turn's shared routing decision (createTaiController below).
const deskFirstThenAskWith = (decide?: import('./senses/pointingAsk').PointingAskDeps['decide']) => <T extends import('./responder').TaiResponder>(r: T): T => withDeskFirst(withPointingAsk(r, decide ? { decide } : {}));
import { withJobs } from './jobs/conversation';
import { fullCapabilityFacts } from './capabilities/personaFacts';
/** v6.8.6.2 Gate G — Qwen's full persona names what LocAI can do, from the capability snapshot (switched-off and unready
 *  capabilities are absent; nothing implies spending). */
const capabilityFacts = () => fullCapabilityFacts(currentCapabilitySnapshot());

/* v6.8.5 M3 — Apple Intelligence takes the local place of the old fixture-dialogue option, which stays reachable
   under Rehearsal. Qwen + Apple Intelligence is the default (first) local option; Qwen + Apple voice is kept
   unchanged as the control. */
export const TRANSPORT_ORDER: TaiSessionMode[] = ['text', 'qwen-apple', 'apple-intelligence', 'qwen-local', 'qwen-text', 'macgpt', 'xai-realtime', 'gemini-live-free', 'gemini-live-paid', 'openai-live', 'apple-local', 'fixture'];
export const DEFAULT_LOCAL_MODE: TaiSessionMode = 'qwen-apple';
export const TRANSPORT_LABEL: Record<TaiSessionMode, string> = { text: 'Notes only · no model', 'qwen-text':'Local Qwen · text only', fixture: 'Rehearsal (no audio)', 'apple-local': 'Rehearsal · Apple voice, fixture dialogue', 'qwen-local': 'Qwen + Apple voice (control)', 'apple-intelligence': 'Apple Intelligence · on-device', 'qwen-apple': 'Qwen + Apple Intelligence', macgpt: 'MacGPT · ChatGPT via Apple Intelligence', 'xai-realtime': 'Grok voice · paid', 'gemini-live-free':'Gemini Live · Free profile', 'gemini-live-paid':'Gemini Live · Paid profile', 'openai-live': 'GPT Live · paid' };
/* v6.8.8.2 Gate F (F4): the hybrid's name follows the Deep brain setting (brains/deepBrainNames.ts hybridLabel), so no
   screen says "Qwen + Apple Intelligence" while Apple's private cloud holds the deep seat. Read at each use. */
Object.defineProperty(TRANSPORT_LABEL, 'qwen-apple', { get: () => hybridLabel(loadDeepBrain(), paidName()), enumerable: true, configurable: true });
/* v6.8.8.9 s6 (0b.6): the two local-only modes name the model in the seat. */
Object.defineProperty(TRANSPORT_LABEL, 'qwen-text', { get: () => `Local ${seatedName()} · text only`, enumerable: true, configurable: true });
Object.defineProperty(TRANSPORT_LABEL, 'qwen-local', { get: () => `${seatedName()} + Apple voice (control)`, enumerable: true, configurable: true });
setHybridSeat(() => loadDeepBrain());
/* v6.8.8.9 s3 (A1): a worker LocAI kept loaded between conversations (the local seat with her tools) is stopped the moment
   his Deep brain leaves Qwen or her tools go off (brains/localSeat.ts). Watched once, from the first controller. */
let keptWorkerWatched = false;
const watchKeptWorker = () => {
  if (keptWorkerWatched) return; keptWorkerWatched = true;
  // v6.8.8.9 s4 (G2): and the moment he chooses another local model (one local model is loaded at a time).
  // v6.8.8.9 s5 (0.1e): she stays loaded while LocAI is open and she holds the seat, her tools on or off.
  const check = () => { const kept = keptLocalModel(); if (loadDeepBrain() !== 'qwen' || (kept && kept !== seatedLocalModel().key)) void releaseKeptLocalWorker(); };
  subscribeDeepBrain(check);
};
/* v6.8.8.11 s4 (Gate B2): the Briefing Card changed while no conversation is open, and it ends her kept start: a local model kept
   loaded reads its start again now, in idle time (only what changed is read), so his next first turn does not wait for it. */
let rereadStart: (() => void) | null = null;
const watchIdleNote = (warm: () => Promise<unknown>) => {
  if (!rereadStart) subscribeIdleNote(() => rereadStart?.());
  rereadStart = () => { if (localWorkerKept() && loadDeepBrain() === 'qwen') void warm().catch(() => undefined); };
};
/* v6.8.8.7 s5 (U2): "Apple + Paid Cloud" selected: the hybrid's name and its session's privacy name the paid model. */
setHybridPaid(() => { const c = paidChoice(), m = c ? paidModelOf(c.model) : undefined; return m ? { name: m.label, provider: m.provider } : null; });

/** v6.8.8.7 s4 (M2): "deep brain first" applies whenever the deep brain can answer: not while the cloud is blocked (zero
 *  egress); with a paid model selected, when it is ready (its key is there); else the private cloud holds the seat, is not
 *  limited and its launcher is not down. Conversation's reserve holds back checks only, never how she answers. Pure. */
/* v6.8.8.9 s1 Gate C (C3): with Qwen in the deep seat (no paid model chosen), "deep brain first" applies when his switch "Qwen
   uses her tools" is on and the worker is ready or can be started. A cloud block never applies to a model on this
   Mac. Absent (`localTools` undefined), the local seat never goes first, as before. */
/** v6.8.8.10 Gate Z0.2: whether a chosen paid card answers, for deep-first readiness: chosen, and not held off by Paid
 *  brain off or Zero-egress (`switch-off`; it then counts as not chosen and the next brain in line is judged). Pure. */
/* v6.8.8.11 s3 (Gate C). Cause: a chosen card with no key was still judged as the one that answers, so deep brain first was off
   for the whole conversation, though the deep seat had already gone on to the next brain in line ("has no key in Accounts, so
   the next brain in line answers"). Whatever keeps it from answering, the next brain is judged. */
export const paidAnswersOf = (chosen: boolean, r: { ready: boolean; why?: string }): boolean => chosen && r.ready;
export function deepFirstReadyOf(i: { blocked: boolean; paidChosen: boolean; paidReady: boolean; deepSetting: 'pcc' | 'qwen';
  account: { down?: unknown; routes: { pcc: { limited?: unknown } } } | null; localTools?: boolean; localReady?: boolean;
  /** v6.8.8.11 s3 (Gate C): his "Qwen first": the model on this Mac takes every deep turn, before any card or seat (deepSeat.ts chooseDeep). */ localFirst?: boolean;
  /** Gate C: his standing choice when the private cloud cannot answer ends at the model on this Mac (deepChoice.ts `cloud-pro-qwen`). */ localUnderstudy?: boolean }): boolean {
  /* v6.8.8.11 s3 (Gate C): one rule, in the order the deep seat chooses (deepSeat.ts chart): deep brain first applies when the
     brain this turn comes to, or the one it hands a turn on to, can use her tools now. Before, "Qwen first" was judged as the
     private cloud's turn, and a private cloud at its limit or with its window closed sent every turn to the on-device split
     although the model on this Mac was next in line with her tools on. */
  const local = !!i.localTools && !!i.localReady;
  if (i.localFirst) return local;
  if (i.paidChosen && !i.blocked) return i.paidReady;
  if (i.deepSetting === 'qwen') return local;
  const r = i.account?.routes.pcc;
  return (!i.blocked && !!r && !r.limited && !i.account?.down) || (!!i.localUnderstudy && local);
}

/** v6.8.8.10 s3 (Gate C1), s4 (0.5): one camera snapshot for a realtime voice's look_camera: only by the one picture policy
 *  every cloud brain reads (realtimePrefs.ts realtimeLookAllowed: tools in cloud voice sessions, her camera ability, and What
 *  they may see › pictures and looks); taken through the direct look (its per-use grant, LocAI Senses' single-use capture,
 *  the warmed second frame of an empty one), and the frame sent is the confirmed one (its hash is the slot's). The look's
 *  receipt keeps counts and the hash; the bytes are never kept. */
async function liveCameraLook(o: { what: string; signal: AbortSignal; sessionId?: string }): Promise<{ ok: true; picture: CloudPicture; discard: () => Promise<unknown> } | { ok: false; said: string; code: string }> {
  if (!realtimeLookAllowed()) return { ok: false, said: 'Pictures and looks are off for cloud brains (Abilities › Overview › What cloud brains may see), so LocAI took no photo. Say so.', code: 'off' };
  const r = await directLook({ source: 'camera', question: o.what || null, origin: 'active-speech', heard: o.what || 'look', signal: o.signal, ...(o.sessionId ? { sessionId: o.sessionId } : {}), brain: 'cloud' });
  if (r.kind === 'reply') return { ok: false, said: `LocAI did not take a photo: ${r.text}`, code: 'not-taken' };
  const c = r.look.capture, receipt = { source: 'camera' as const, consent: 'camera-look' as const, origin: 'active-speech' as const, bytes: c.bytes, width: c.width, height: c.height, sha256: c.sha256, discarded: true };
  try {
    const picture = await cloudPictureOf(c, previewSha256);
    finishLook('answered', { ...receipt, outcome: 'answered' }, 'Sent to the cloud voice as one frame with its tool result; not kept.', { operationId: r.look.operationId });
    return { ok: true, picture, discard: () => discardCapture(picture.imageRef) };
  } catch (e) {
    void discardCapture(c.imageRef).catch(() => undefined);
    finishLook('failed', { ...receipt, outcome: 'failed' }, String((e as Error)?.message ?? e).slice(0, 200), { operationId: r.look.operationId });
    return { ok: false, said: 'LocAI could not send the photo; nothing was sent. Say so.', code: (e as { code?: string }).code ?? 'failed' };
  }
}
/** v6.8.6.3 Gate A (A04): Zero-egress means nothing leaves this Mac, so a cloud voice session does not connect. */
const zeroEgressBlocksSession = () => { const why = cloudBlockedReason(); return why ? `${why.replace(/\.$/, '')}: this cloud voice session was not connected. ${zeroEgressChosen() ? 'Turn Zero-egress off' : 'Choose again'} in Abilities to use it.` : null; };
/** v6.8.8.13 s5 (B2): the cloud voices, named once for the two rules that end or refuse one: Zero-egress and his Cloud voice
 *  sessions switch. */
const CLOUD_VOICES: readonly string[] = ['google-live', 'xai-realtime', 'openai-live'];
export const isCloudVoice = (egress: string): boolean => CLOUD_VOICES.includes(egress);
/* v6.8.8.13 s1 (Gate 0.3). Cause: Zero-egress was asked only as a session starts, so turning it on in the middle of a cloud voice
   conversation left the microphone streaming to Google or xAI until the session's limit. It ends there and then; a
   conversation held on this Mac goes on (its deep turns are refused as they are asked). */
export function endCloudVoiceOnZeroEgress(controller: Pick<TaiSessionController, 'getSnapshot' | 'stop'>): () => void {
  return subscribeCloudPrefs(() => {
    const s = controller.getSnapshot();
    if (isCloudVoice(s.privacy.egress) && s.state !== 'stopped' && s.state !== 'idle' && cloudBlockedReason()) void controller.stop(ZERO_EGRESS_STOP);
  });
}
export function createTaiController(opts: { observe?: (e: TaiSessionEvent, s: TaiSessionV1) => void; getXaiApiKey?: () => string | undefined; getEvidenceContext?: () => EvidenceContext; route?: TurnRouter; onHybridEvent?: (e: HybridEvent) => void; senses?: HybridSenses;
  /** v6.8.5.2 — the TAI model-card settings (defaults to the saved ones). Per-turn values are read at each turn; session-bound
   *  ones (Apple guardrails, Gemini activity detection) are read when a session's adapter is created, i.e. at Start. */
  getModelConfig?: () => TaiConfigValues;
  /** v6.8.8.13 s3 (Gate A2): TIA Home: replies are shown, never spoken, and no microphone or LocAI Voice is started. */
  textOnly?: boolean }) {
  const speech = opts.textOnly ? { textOnly: true } : {};
  // v6.8.8.2 F3: one routing decision per turn, shared by the pointing ask and the hybrid.
  const route = opts.route ? sharedTurnRouter(opts.route) : undefined;
  const deskFirstThenAsk = deskFirstThenAskWith(route ? (text, context) => route(text, context, { appleReady: true }) : undefined);
  const cfg = opts.getModelConfig ?? modelConfigValues;
  const sampling = () => { const q = cfg().qwen; return { ...q, configId: configReceipt('qwen', q).configId }; };   // v6.8.8.9 s6 (0b.1): the fingerprint names the seated profile
  const apple = () => cfg().apple;
  // Opaque provider handles remain memory-only, bound to the exact profile revision and credential.
  const resumptions=new Map<string,{state:GeminiLiveResumption;credential:string}>();
  const google=(tier:'free'|'paid')=>{
    const profile=readGeminiLiveProfiles().find(p=>p.tier===tier)!, credential=geminiLiveCredential(profile.id);
    const section=tier==='free'?'geminiFree' as const:'geminiPaid' as const, vad=cfg()[section], activity=geminiActivityDetection(vad);
    const live=geminiLiveSessionOf(vad);   // v6.8.8.10 s3 (A3): the model and Live 1's thinking level, fixed at Start
    return createGeminiLiveAdapter({profile,hasCredential:()=>!!credential&&geminiLiveCredential(profile.id)===credential,activity,config:configReceipt(section,vad),model:live.model,thinkingLevel:live.thinkingLevel,
      // v6.8.8.10 s3 (Gate B2): her tools as his switches allow (none while off), run through LocAI (brains/realtimeTools.ts)
      toolList:()=>realtimeToolList(realtimeSourcesNow({vision:true}))   /* s4 (0.5): the adapter offers tools only on a model that takes them (Live 1), and it takes pictures */,runTool:(call,o)=>runRealtimeTool(call,o) as never,
      // v6.8.8.10 s3 (Gate C1): "What am I holding?": one look as every look is taken, for a cloud receiver (senses/cloudPicture.ts)
      look:o=>liveCameraLook(o),
      readiness:()=>geminiLiveBrokerStatus(!!credential),mint:(ctx,handle,tools)=>{if(!credential||geminiLiveCredential(profile.id)!==credential)throw new Error('Selected Live credential changed; reselect and review consent.');return mintGeminiLiveToken(profile,credential,ctx,handle,undefined,activity,{model:live.model,thinkingLevel:live.thinkingLevel,...(tools?.length?{tools}:{})});},
      socket:url=>new WebSocket(url) as unknown as import('./xaiRealtimeAdapter').MinimalSocket,
      audio:createBrowserAudio({inputSampleRateHz:16000,outputSampleRateHz:24000,precisePlayback:true}),
      getResumption:()=>{const r=resumptions.get(profile.id);return r&&r.credential===credential&&r.state.revision===profile.revision?r.state:null;},
      setResumption:state=>{if(state&&credential)resumptions.set(profile.id,{state,credential});else resumptions.delete(profile.id);},
    });
  };
  // v6.8.8.2 Gate B (B5): with the private cloud in the deep seat, automatic escalation through the Shortcut stands aside.
  const deepIsPcc = () => loadDeepBrain() === 'pcc' && !cloudBlockedReason(loadCloudPrefs());
  const pictureToCloud = () => !cloudBlockedReason(loadCloudPrefs());
  /* v6.8.8.9 s3 (D3.2, D3.4): the document tool only on a turn with a document in play, and for the paid brain only with
     his "your documents" switch; every other turn's list is what it was. */
  const docTool = (c: TaiResponderContext | undefined, brain: DeepSeatBrain | undefined) => (c?.document && (brain !== 'paid' || paidMaySee('documents')) ? { extra: [DOCUMENT_TOOL] } : {});
  // v6.8.8.9 s9 (S9): the Governor's model advice is a tool she may call only while his switch is on (off by default; never a word match)
  /* v6.8.8.10 s2 (Gate A): `desktop_context`, only while one of the Desktop Bridge switches is on (with the kinds on), and for
     the paid brain only with "what you have open" on in what it may see. */
  const desktopTool = (brain: DeepSeatBrain | undefined): readonly TurnTool[] => { if (brain === 'paid' && !paidMaySee('desktop')) return []; const t = desktopContextTool(desktopKindsOn()); return t ? [t] : []; };
  /* v6.8.8.11 s3 (A1): look_camera and look_screen, only while his "Camera and screen" ability is on. A model on this Mac looks
     itself; the private cloud's looks go to it when it takes pictures, else to Apple on this Mac (qwenResponder.ts lookBrain);
     the paid brain is offered neither unless "pictures and looks" is on in what it may see (house rule 1). */
  const lookTools = (brain: DeepSeatBrain | undefined): readonly TurnTool[] => ((brain === 'paid' ? cloudLookAllowed() : capabilitySwitchOn('sense.look')) ? LOOK_TOOLS : []);
  /* v6.8.8.11 s4 (Gate C): recall_past, for every deep brain with tools; the paid brain only with "her memory of you" on. */
  const recallTool = (brain: DeepSeatBrain | undefined): readonly TurnTool[] => (brain === 'paid' && !paidMaySee('memory') ? [] : [RECALL_PAST_TOOL]);
  /* v6.8.8.13 s5 (Gate A): locai_code, only while "Read LocAI's source code" is on; the paid brain also needs "LocAI's own source code" on. */
  const codeTool = (brain: DeepSeatBrain | undefined): readonly TurnTool[] => (locaiCodeOffered(brain ?? 'local') ? [LOCAI_CODE_TOOL] : []);
  const toolsFor = (c: TaiResponderContext | undefined, brain: DeepSeatBrain | undefined) => { const doc = docTool(c, brain) as { extra?: readonly TurnTool[] }, extra = [...(doc.extra ?? []), ...desktopTool(brain), ...lookTools(brain), ...recallTool(brain), ...codeTool(brain), ...(governorAdviceTools() as unknown as readonly TurnTool[])];
    return turnToolsFor(deepToolList(brain), { shortcuts: shortcutsForTools(), errandQuestion: c?.errandQuestion, errandEarlier: c?.errandEarlier, webErrands: webErrandsFor(brain), screen: brain !== 'paid' || paidMaySee('desk'), ...(extra.length ? { extra } : {}) }); };
  /* v6.8.8.9 s2 (A1): the local seat's tools before any turn (deepSeat.ts askQwen offers the same list when his Deep brain
     is Qwen and her tools are on), so Qwen's first warm read carries them; null with the switch off. */
  /* v6.8.8.9 s8 (0.5). Cause (Ty's 12-18 document turns: first word at 19 s, `cachedPromptTokens` 0, `warmRead.differs.toolsSame`
     false): the warm read carried the tools of a turn without a document. While a document is with her (attached for the next
     turn, or held in this conversation) her seat's tools carry the document tool, as that turn's will, and attaching one
     makes the warm read again (subscribeSeatTools). */
  const localSeatTools = () => (loadDeepBrain() === 'qwen' && deepToolsOn('local') ? wordedTools(toolsFor(documentHeld() ? ({ document: true } as unknown as TaiResponderContext) : undefined, 'local'), toolWordingNow('local')) as readonly unknown[] : null);   // B1: in her wording
  /* v6.8.8.9 s3 (A2): their rule, the end of her stable start; (A1) her worker stays loaded between conversations while she
     holds the seat with her tools. */
  const localSeatRule = () => { const t = localSeatTools(); return t ? toolRuleFor(toolWordingNow('local'), t) : null; };   // s3 (0.1): with desktop_context's line while it is offered
  /* v6.8.8.11 s3 (A2): told on every change of what decides the seat's tools: a document into or out of play, and his switches
     (camera and screen, the Desktop Bridge, the Governor's advice, his shortcuts). The warm read asks only when the start differs. */
  const subscribeSeatTools = (f: () => void) => { const offs = [subscribeAttachedDocument(f), subscribeShortcutPrefs(f)]; return () => { for (const off of offs) off(); }; };
  /* v6.8.8.9 s5 (0.1e): the local seat's responder, as a conversation builds it (its tools, their rule, its kept worker). */
  const localSeatResponder = () => { const seat = { seatTools: localSeatTools, seatRule: localSeatRule, keepWorker: () => loadDeepBrain() === 'qwen', subscribeSeatTools };
    return opts.getEvidenceContext ? createQwenConductor({ getEvidenceContext: opts.getEvidenceContext, getSampling: sampling, capabilityFacts, transport: 'qwen-local', pictureToCloud, ...seat }) : createQwenResponder({ getSampling: sampling, capabilityFacts, transport: 'qwen-local', pictureToCloud, ...seat }); };
  /* v6.8.8.9 s8 (Gate T): the teacher's seat before any conversation brain is built (a realtime conversation builds none), so
     his realtime turns and his stars find each student's responder; a conversation's hybrid brain registers its own after. */
  const teacherToolsFor = (c: TaiResponderContext | undefined, brain: 'pcc' | 'paid' | 'local') => (!deepToolsOn(brain) ? null : brain === 'local' ? wordedTools(toolsFor(c, 'local'), toolWordingNow('local')) as readonly unknown[]
    : toolsFor(c, brain) as readonly unknown[]);   // v6.8.8.11 s3 (A1): the very list the deep seat hands it, her looks included
  const teacherLocalRule = () => toolRuleFor(toolWordingNow('local'), toolsFor(undefined, 'local')), teacherLocalSeated = () => loadDeepBrain() === 'qwen' && !paidChoice();
  if (!teacherSeat()) { const r = (transport: 'pcc' | 'paid' | 'qwen-local') => createQwenResponder({ getSampling: sampling, capabilityFacts, transport, pictureToCloud, ...(transport === 'qwen-local' ? { seatTools: localSeatTools, seatRule: localSeatRule } : { brain: PCC_DEEP_MANIFEST }) });
    setTeacherSeat({ pcc: r('pcc'), paid: r('paid'), local: r('qwen-local'), localRule: teacherLocalRule, localSeated: teacherLocalSeated, toolsFor: teacherToolsFor }); }
  startRealtimeExamples();   // v6.8.8.9 s8 (T4): his realtime conversations' turns become examples for the free student
  // v6.8.8.9 s8 (T7): a conversation he deletes takes its teaching examples with it (the launcher's sleep store).
  onTaiTranscriptsDeleted(ids => { for (const id of ids) void forgetConversationExamples(id).catch(() => null); });
  const hybridBrain = () => {
    // v6.8.8.2 B6: a picture may go to the private cloud only while nothing blocks the cloud (zero egress, unreadable settings).
    const senses = opts.senses ?? createSenseContext();   // one sense context for the hybrid and the deep brain's tools
    // v6.8.8.7 s4 (H): her tools and his shortcuts; v6.8.8.8 s2 (P1): each deep brain's own named list (router/intents.ts LIVE_DEEP_TOOL_LIST)
    watchKeptWorker(); watchIdleNote(async () => localSeatResponder().warmStart?.(new AbortController().signal));
    const responderOf = (transport: 'qwen-local' | 'pcc' | 'cloud-pro' | 'paid', brain?: BrainManifest) => { const seat = transport === 'qwen-local' ? { seatTools: localSeatTools, seatRule: localSeatRule, keepWorker: () => loadDeepBrain() === 'qwen', subscribeSeatTools } : {};   // s5 (0.1e): kept while she holds the seat
      return opts.getEvidenceContext ? createQwenConductor({ getEvidenceContext: opts.getEvidenceContext, getSampling: sampling, capabilityFacts, transport, brain, pictureToCloud, ...seat }) : createQwenResponder({ getSampling: sampling, capabilityFacts, transport, brain, pictureToCloud, ...seat }); };
    // v6.8.8.2 Gate B: the deep seat. The private cloud by default (Ty, 11-24), Qwen on demand and as every fallback.
    // After Gate B (Ty, 11-25, B7): the private cloud's fallback is Apple on device (resident), never Qwen; Qwen loads only
    // when Ty picks him. B9: the one control (Deep brain) decides; zero egress or unreadable settings keep everything here.
    // v6.8.8.7 s2 (Gate D): Apple on device no longer takes deep turns (its separate `deep` session is gone). When the
    // private cloud cannot answer, the depth chart (deepChoice.ts) decides: Cloud Pro (the "TAI Cloud Pro" shortcut, given
    // the private cloud's own prompt), then Qwen or Ty's choice. Who is limited is read from LocAI's account (A2).
    // v6.8.8.7 s3 (L1): the paid deep brain he chose (for this run of LocAI only) is a fourth transport on the private cloud's
    // pattern: the same prompt, through the inference broker on his own key. It writes queries too, while it can answer.
    setPaidQueryAsk(async (prompt, signal, conversation) => pccLineValues(await paidAsk(QUERY_LINE_SYSTEM(), prompt, signal, {}, conversation)));
    const pccSeat = responderOf('pcc', PCC_DEEP_MANIFEST), paidSeat = responderOf('paid', PCC_DEEP_MANIFEST);
    // v6.8.8.8 s8 (Gate M2): "Teach her" asks through these same responders and tool lists (teacher/seat.ts).
    // v6.8.8.8 s9A (D3, Ty 12-13): the paid brain is handed read_window when "your desk and screen descriptions" alone is on.
    // v6.8.8.9 s8 (Gate T): and the local seat's own responder (the same one the deep seat holds), in her wording.
    const localSeat = responderOf('qwen-local');
    setTeacherSeat({ pcc: pccSeat, paid: paidSeat, local: localSeat, localRule: teacherLocalRule, localSeated: teacherLocalSeated, toolsFor: teacherToolsFor });
    const qwen = asQwenBrain(createDeepSeat({ pcc: pccSeat, qwen: localSeat, cloudPro: responderOf('cloud-pro', PCC_DEEP_MANIFEST),
      paid: paidSeat, paidState: (c) => { const turn = { turnId: c.currentTurnId, signal: c.signal }, r = paidReadiness(turn); return { chosen: !!paidChoiceFor(turn), name: paidNameFor(turn), ready: r.ready, ...(r.ready ? {} : { why: r.why }), withheld: withheldOf(c.readFrom)?.words ?? null }; },   // L2: this turn's sources he left off
      // L2: the writer quotes the last exchange; lineage is read over the whole conversation, then the last four turns are checked.
      paidMayWrite: (h) => { const all = h ?? [], recent = new Set(all.slice(-4).map(t => t.id)); return !cloudSafeHistory(all, paidLaneRow(), { paid: true }).withheld.some(w => recent.has(w.id)); },
      preference: () => loadLocalBrainPreference(), limit: async () => (await readPccAccount())?.routes.pcc.limited?.until ?? null,
      cloudAllowed: () => !cloudBlockedReason(loadCloudPrefs()), toolDeps: { senses, ...(opts.getEvidenceContext ? { evidence: opts.getEvidenceContext } : {}) }, teacher: keepTeacherAsk, example: keepExample,   // v6.8.8.9 s8 (Gate T, T3)   // v6.8.8.8 s8 (Gate M)
      toolList: (c, brain) => toolsFor(c, brain) }));
    // v6.8.7 decision 4: one deterministic local-brain policy for the route and for Apple's over-window refusal.
    const localBrain = (): LocalBrainPolicy => ({ preference: loadLocalBrainPreference(), windowBasis: appleContextBasis() });
    const hybrid = createHybridBrain({ qwen, apple: createAppleBrain({ sessionPrefix: 'hybrid', refusalAsReply: false, config: apple, tools: true, refuseOverWindow: () => appleFirstActive(localBrain()) }), route, senses, localBrain, label: () => hybridLabel(loadDeepBrain(), paidName()),   // v6.8.8.2 Gate F (F4)
      /* v6.8.8.7 s4 (M2): "deep brain first" applies whenever the deep brain can answer: a paid model selected (and its key
         there), or the private cloud up and not limited. Conversation's reserve holds back checks only, never how she
         answers (on 12-08 it sent every replay turn to split at 97 of about 140). */
      deepFirstReady: async (turn) => {
        /* v6.8.8.10 Gate Z0.2: the paid card chosen while Paid brain is off (or under Zero-egress) does not answer: the next
           brain in line does, deep-first as with the card not chosen (the deep seat says the paid brain's line once). */
        const pr = paidReadiness(turn), paidAnswers = paidAnswersOf(!!paidChoiceFor(turn), pr);
        const setting = loadDeepBrain(), localFirst = loadLocalBrainPreference() === 'qwen-first', blocked = !!cloudBlockedReason(loadCloudPrefs()), localUnderstudy = loadDeepFallback() === 'cloud-pro-qwen';
        const account = localFirst || (paidAnswers && !blocked) || setting !== 'pcc' ? null : await readPccAccount();
        const rule = { blocked, paidChosen: paidAnswers, paidReady: pr.ready, deepSetting: setting, account, localFirst, localUnderstudy };
        // C3: the local worker is asked only when the turn may come to it with her tools on (Gate C: also as the private cloud's understudy).
        return deepFirstReadyOf(rule) || (qwenToolsOn() && deepFirstReadyOf({ ...rule, localTools: true, localReady: true }) && localSeatReadyOf(await readLocalSeatStatus()));
      } });
    hybrid.onEvent = opts.onHybridEvent;
    return hybrid;
  };
  const factories: Partial<Record<TaiSessionMode, () => TaiVoiceAdapter>> = {
    fixture: () => createFixtureAdapter(),
    'apple-local': () => createAppleSpeechAdapter(),
    // v6.8.6 Gate B: every local option carries TAI's cloud lanes (explicit phrases; the hybrid also escalates
    // automatically from its typed route), inside withMemory so a lane gets the same recall. Text sessions never bridge.
    'qwen-text':()=>createLocalTextAdapter(withActionTruth(withJobs(withScribe(withDesk(deskFirstThenAsk(withObjects(withTriggerNotices(withBrowserInteract(withBrowser(withNavigation(withReaders(withShelf(withWebLookup(withMacSense(withCalendarRequests(withMacCommands(withShortcuts(withHandoverNote(withMemory(withCloudLanes(opts.getEvidenceContext ? createQwenConductor({getEvidenceContext:opts.getEvidenceContext,brain:brainForMode('qwen-text'),getSampling:sampling,capabilityFacts}) : createQwenResponder({brain:brainForMode('qwen-text'),getSampling:sampling,capabilityFacts}), { voice: false, retireAppleCloud: true })), { mode: 'qwen-text' }))))))))))))))))))),
    // v6.8.6.1 Gate B: every local option starts scribe mode from "TAI, take minutes" (host action), and while scribing
    // no turn reaches a brain (scribeSession.ts withScribe).
    // v6.8.5.3 Gate D2: every local option routes a clear "take me to Projects" through the host (navIntent.ts), never the model.
    // v6.8.5 M7: every local option recalls from TAI's one memory (the control keeps its pipeline; its memory is the shared one).
    'qwen-local': () => createAppleSpeechAdapter({ ...speech, mode: 'qwen-local', responder: withActionTruth(withJobs(withScribe(withDesk(deskFirstThenAsk(withObjects(withTriggerNotices(withBrowserInteract(withBrowser(withNavigation(withMicChoice(withReaders(withShelf(withWebLookup(withMacSense(withCalendarRequests(withMacCommands(withShortcuts(withHandoverNote(withMemory(withCloudLanes(opts.getEvidenceContext ? createQwenConductor({ getEvidenceContext: opts.getEvidenceContext, getSampling: sampling, capabilityFacts }) : createQwenResponder({ getSampling: sampling, capabilityFacts }), { voice: true, retireAppleCloud: true })), { mode: 'qwen-local' }))))))))))))))))))) }),
    'apple-intelligence': () => createAppleSpeechAdapter({ ...speech, mode: 'apple-intelligence', responder: withActionTruth(withJobs(withScribe(withObjects(withTriggerNotices(withBrowserInteract(withBrowser(withNavigation(withMicChoice(withReaders(withShelf(withWebLookup(withMacSense(withCalendarRequests(withMacCommands(withShortcuts(withHandoverNote(withMemory(withCloudLanes(withHostFirstReads(createAppleBrain({ config: apple, tools: true }), opts.senses ?? createSenseContext(), 'apple'), { voice: true, retireAppleCloud: true })), { mode: 'apple-intelligence' }))))))))))))))))) }),   // v6.8.6.3 Gate B: host-first calendar reads
    'qwen-apple': () => createAppleSpeechAdapter({ ...speech, mode: 'qwen-apple', responder: withActionTruth(withJobs(withScribe(deskFirstThenAsk(withObjects(withTriggerNotices(withBrowserInteract(withBrowser(withNavigation(withMicChoice(withReaders(withShelf(withWebLookup(withMacSense(withCalendarRequests(withMacCommands(withShortcuts(withHandoverNote(withMemory(withCloudLanes(withDocuments(hybridBrain()), { voice: true, deepIsPcc, retireAppleCloud: true })), { mode: 'qwen-apple' })))))))))))))))))) }),
    // v6.8.6 Gate B: MacGPT, selected by the owner. Its fallback is the default local brain (Qwen + Apple Intelligence),
    // loaded only if MacGPT fails. Apple voice; nothing here starts a paid provider.
    macgpt: () => createAppleSpeechAdapter({ ...speech, mode: 'macgpt', responder: withActionTruth(withJobs(withScribe(withObjects(withTriggerNotices(withBrowserInteract(withBrowser(withNavigation(withMicChoice(withReaders(withShelf(withMacSense(withCalendarRequests(withMacCommands(withShortcuts(withHandoverNote(withMemory(withCloudLanes(createMacGptBrain({ fallback: hybridBrain() }), { voice: true, retireAppleCloud: true })), { mode: 'macgpt' })))))))))))))))) }),
    'gemini-live-free':()=>google('free'),
    'gemini-live-paid':()=>google('paid'),
    'xai-realtime': () => createXaiRealtimeAdapter({
      mintSecret: launcherSecretMinter(opts.getXaiApiKey),
      brokerStatus: launcherBrokerStatus(() => !!opts.getXaiApiKey?.()),
      socket: (url, protocols) => new WebSocket(url, protocols) as unknown as import('./xaiRealtimeAdapter').MinimalSocket,
      audio: createBrowserAudio(),
      // v6.8.8.10 s3 (Gate B3): her tools as his switches allow (none while off), run through LocAI (brains/realtimeTools.ts)
      toolList: () => realtimeToolList(realtimeSourcesNow({ vision: false })), runTool: (call, o) => runRealtimeTool(call, o) as never,
    }),
    /* v6.8.8.13 s5 (Gate B2): GPT Live. His key is the page's, or LocAI Vault's mark for it; the launcher makes the session. */
    'openai-live': () => { const key = () => storedAuxiliaryCredentials().openai, live = cfg().openaiLive;
      return createOpenaiLiveAdapter({ open: launcherLiveSession(key), status: launcherLiveStatus(() => !!key()), peer: () => createLivePeer(OPENAI_LIVE_CHANNEL), eagerness: live.speechEagerness, config: configReceipt('openaiLive', live), cloudBlocked: () => !!cloudBlockedReason(),
        toolList: () => realtimeToolList(realtimeSourcesNow({ vision: true })), runTool: (call, o) => runRealtimeTool(call, o) as never, look: o => liveCameraLook(o),
        fit: async (uri, max) => (await pictureFromDataUri(uri, Math.min(max, INLINE_MAX_PICTURE_BYTES)))?.image ?? null }); },
  };
  // v6.8.5: the session controller is frozen authority (v6.8.4.2 preserved hashes), so the new on-device modes get
  // the same "an adapter error ends the session" rule as qwen-local here, from the observer, instead of inside it.
  const endsOnError = new Set<TaiSessionMode>(['apple-intelligence', 'qwen-apple', 'macgpt']);
  void recoverVoiceReceipt().catch(() => undefined);   // v6.8.8.9 s9 (0.8): a realtime conversation left open by a crash
  const controller: TaiSessionController = new TaiSessionController({ adapters: factories, replayMark: replayRunning /* v6.8.8.8 s1 (B1) */, onClosed: recordVoiceReceipt, egressBlocked: egress => zeroEgressBlocksSession() ?? (isCloudVoice(egress) ? realtimeVoicesBlockedReason() : null) /* v6.8.8.10 s3 (A3): his standing Realtime cloud voices switch */, observe: (e, s) => {
    // v6.8.8.11 s3 (A2): what a conversation had open ends with it, before the next one's start is read.
    if (e.type === 'session.requested') documentsFollow(s.sessionId); else if (e.type === 'session.stopped') documentsFollow(null);
    opts.observe?.(e, s);
    if (e.type === 'error' && s.state === 'error' && endsOnError.has(s.mode)) queueMicrotask(() => void controller.stop('Adapter connection ended'));
  } });
  endCloudVoiceOnZeroEgress(controller);
  /* v6.8.8.9 s5 (0.1e): the last step of the warm walk at LocAI's start: the local model in the seat, loaded with its stable
     start read, left loaded for his first conversation. Not seated: nothing. */
  return Object.assign(controller, { warmLocalSeat: async (signal: AbortSignal): Promise<string> => (loadDeepBrain() === 'qwen' ? (await localSeatResponder().warmStart?.(signal)) ?? 'none' : 'not-seated') });
}
