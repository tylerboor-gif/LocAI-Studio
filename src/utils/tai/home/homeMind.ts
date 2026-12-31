// ── home/homeMind.ts (v6.8.8.13 session 3, Gate A2) — TIA's mind with no window: what TIA Home runs ──
//
// Until now TIA lived in a Chrome tab (components/TaiAppHost.tsx): close it and her heartbeat, her timers and her automations stopped.
// This is the part of that host that is hers and not the window's, started by scripts/tai-home/home.mjs in a process of its own:
//   · the same session controller (host.ts), transcript recorder, memory observer and telemetry, over the same launcher routes;
//   · her heartbeat, timers and speaking up (standing/live.ts, `windowless`), and due automations (triggers/runner.ts);
//   · a typed turn from the launcher (`/tai/home/turn`): her answer comes back as text and is not spoken; no microphone is opened.
// What needs a window says so instead of pretending: a card that asks for his yes (toolApproval.ts), a LocAI page to open, a Project.
//
// One mind at a time is the launcher's to keep (scripts/tai-home/service.mjs): it starts this only while no LocAI window holds her, and
// stops it, and waits for it to have stopped, before it lets a window take her back.
//
// v6.8.8.13 session 4: what happens here is said over TIA Link as it happens (`publish`, link/mindSide.ts), so a window that opens later and a
// paired phone both see it, and what a phone asks while no window is open is done here (`link`). A card for a phone's own request can
// be answered on that phone; every other still waits for a window.
import '../capabilities/bindings';
import { createTaiController, DEFAULT_LOCAL_MODE, TRANSPORT_LABEL } from '../host';
import { createTaiTranscriptRecorder } from '../transcriptStore';
import { createSessionEvidence } from '../sessionEvidence';
import { createMemoryObserver } from '../memory/observer';
import { createTaiTelemetry } from '../telemetry/session';
import { createTypedRouter } from '../router/router';
import { submitTypedTurn, TYPED_START_MODES, type TypedMore } from '../typedTurn';
import { startStanding, sayWhenQuiet, countSaid, nativeNotify, lastBeat, type StandingHost } from '../standing/live';
import { startTriggerRunner } from '../triggers/runner';
import { sayAloud, lastSayStopAt, stopSaying } from '../triggers/sayAloud';
import { installCapabilityPhase2 } from '../capabilities/phase2';
import { loadCapabilityInputs, resolveTaiCapabilities } from '../capabilities/resolve';
import { launcherClaims, registerActionClaimTransport } from '../capabilities/actionClaims';
import { createAppleBrain } from '../brains/appleBrain';
import { activityList } from '../activity/client';
import { taiJobs } from '../jobs/client';
import { startMacStore } from '../macStore';
import { taiPrefChangedElsewhere } from '../prefsStore';
import { loadTaiBehavior } from '../behaviorPrefs';
import { loadTaiTransportPreference, loadVoicePrefs } from '../voicePrefs';
import { personaVoice } from '../personaRecord';
import { fetchPocketRoster, resolveEffectiveVoice, type PocketRoster } from '../effectiveVoice';
import { zeroEgressBlocks } from '../cloudPrefs';
import { installLauncherBase } from '../../launcherBase';
import { installVaultDoor, loadVault } from '../../vaultClient';
import { setApprovalSurface, unaskedApprovals, NO_WINDOW_TO_ASK } from '../../toolApproval';
import type { TaiSessionMode } from '../sessionProtocol';
import { createLinkMind } from '../link/mindSide';
import { watchComposer } from '../link/composerContract';
import type { MindAnswer, Publish } from '../link/protocol';

export const HOME_MAX_TEXT = 4000;
/** A reply that has not come by then is answered as "still working"; it goes on, and `state` shows it. */
export const HOME_REPLY_TIMEOUT_MS = 120_000;
/** A conversation held here ends after this long with nothing said, as a spoken one does, so its record and note are written. */
export const HOME_IDLE_END_MS = 10 * 60_000;
/** Why she is not running although no window has her: what was in the browser has not been brought over yet. */
export const HOME_NEEDS_A_WINDOW = 'Open LocAI once in Chrome, so TIA can bring her settings and notes over from it. After that she runs here.';

export interface HomeMindOptions { launcher: string; log?: (line: string) => void;
  /** Tests and the self-check only: the disclosed rehearsal brain (fixtureAdapter.ts): no model, no launcher call for a turn. */ standIn?: boolean;
  /** Tells the launcher, which tells everyone on TIA Link. */ publish?: (type: string, body: unknown) => void;
  /** Tests only. */ beatDelayMs?: number; replyTimeoutMs?: number; idleEndMs?: number }
export type HomeStart = { running: true } | { running: false; why: string; code: 'needs-window' | 'store' };
export interface HomeTurn { accepted: boolean; reason?: string; code?: string; turnId?: string; sessionId?: string; mode?: string; reply?: string | null; done?: boolean; /** something she wanted to do needs his yes, which only a window can ask */ needsWindow?: string }
export interface HomeState { state: string; mode: string; sessionId: string | null; turns: Array<{ id: string; role: string; text: string; at: number | null }>; zeroEgress: boolean; lastBeatAt: number | null }
const ENDED = ['idle', 'stopped', 'error'];
const quietly = <T,>(p: Promise<T>) => p.catch(() => undefined);

export function createHomeMind(o: HomeMindOptions) {
  installLauncherBase(o.launcher);
  installVaultDoor();   // a provider key is LocAI Vault's or it is not here at all
  setApprovalSurface(false);
  const log = o.log ?? (() => {});
  const telemetry = createTaiTelemetry(), memory = createMemoryObserver();
  const recorder = createTaiTranscriptRecorder(undefined, { evidence: createSessionEvidence({ telemetryRecords: () => telemetry.records() }) });
  const controller = createTaiController({ textOnly: true, route: createTypedRouter(), onHybridEvent: e => telemetry.onHybridEvent(e),
    observe: (event, session) => { if (o.standIn) return; recorder.observe(event, session); telemetry.observe(event, session); memory.observe(event, session); } });
  const starting = { current: false }, offs: Array<() => void> = [];
  let roster: PocketRoster | null = null, running = false, idle: ReturnType<typeof setTimeout> | null = null;

  const busy = () => { const s = controller.getSnapshot(); return !ENDED.includes(s.state) && s.activeResponseId != null; };
  const voice = () => personaVoice() ?? resolveEffectiveVoice({ saved: loadVoicePrefs()[DEFAULT_LOCAL_MODE], roster });
  const say = (text: string, w: { id: string; name: string }) => sayAloud(text, w, { voiceId: voice, warmFirst: true });
  const written = (() => { let brain: ReturnType<typeof createAppleBrain> | null = null; return async (prompt: string, signal?: AbortSignal) => { brain ??= createAppleBrain({ sessionPrefix: 'trigger', tools: false, refusalAsReply: false }); return brain.respond(prompt, { turnIndex: 0, history: [], ...(signal ? { signal } : {}) } as never); }; })();
  /* `live` while she is answering, so a line of hers waits for it. A conversation typed here has no voice of its own: a line is said
     aloud as it is when none is open. */
  const standing: StandingHost = { say: async (t, w) => (await say(t, w)).outcome, sayInConversation: async () => false,
    conversation: () => ({ live: busy(), replyActive: busy(), ownerSpeaking: false }), lastStopAt: () => lastSayStopAt(), openToday: () => {}, composeBrief: p => written(p) };

  /* One typed turn on its own: from the launcher's own route, or a phone's with who asked bound to it. */
  const submit = async (text: string, origin?: Parameters<Parameters<typeof createLinkMind>[0]['submit']>[1], more?: TypedMore) => {
    if (idle) clearTimeout(idle);
    const m = mode(); if (o.standIn && ENDED.includes(controller.getSnapshot().state)) await begin(m);
    return submitTypedTurn(controller, text, { preferredMode: m, label: TRANSPORT_LABEL[m], starting, start: begin, ...(origin ? { origin } : {}), ...(more ? { more } : {}) });
  };
  const quietSoon = () => { if (idle) clearTimeout(idle); idle = setTimeout(() => { if (!busy()) void quietly(controller.stop('ended after a quiet stretch')); }, o.idleEndMs ?? HOME_IDLE_END_MS); idle.unref?.(); };
  let composer: ReturnType<typeof watchComposer> | null = null, composerChanged: (() => void) | null = null;
  const link = createLinkMind({ where: 'home', publish: ((type, body) => o.publish?.(type, body)) as Publish, session: () => controller.getSnapshot(), subscribe: f => controller.subscribe(f), submit,
    stop: async () => { taiJobs.stopAll('owner-stop'); stopSaying(); await controller.interrupt('stop-control'); }, capabilities: async () => resolveTaiCapabilities(await loadCapabilityInputs()).entries.map(c => ({ id: c.id, title: c.title, effect: c.effect, enabled: c.enabled, readiness: c.readiness })),
    mode: () => mode(), composer: () => composer?.now() ?? null, subscribeComposer: f => { composerChanged = f; return () => { composerChanged = null; }; } });
  /** Something asked over TIA Link while no window is open. */
  async function handleLink(kind: string, body: Record<string, unknown>): Promise<MindAnswer> {
    if (!running) return { ok: false, code: 'tia-not-available', reason: 'TIA is not running here now.' };
    try { return await link.handle(kind, body); } finally { if (kind === 'turn' || kind === 'say') quietSoon(); }
  }

  async function start(): Promise<HomeStart> {
    if (running) return { running: true };
    const store = await startMacStore();
    if (store.needsWindow || store.stillInBrowser?.length) return { running: false, code: 'needs-window', why: HOME_NEEDS_A_WINDOW };
    if (!store.onMac) return { running: false, code: 'store', why: store.reason ?? 'TIA’s store on this Mac did not answer.' };
    running = true;
    if (o.publish) { composer = watchComposer(() => composerChanged?.()); offs.push(() => composer?.stop()); link.start(); link.everything(); offs.push(() => link.stop()); }
    if (o.standIn) return { running: true };
    registerActionClaimTransport(launcherClaims); offs.push(() => registerActionClaimTransport(null));   // an action a window or she already took is not taken twice
    offs.push(installCapabilityPhase2());
    void loadVault();
    void fetchPocketRoster().then(r => { roster = r; });
    offs.push(startTriggerRunner({ compose: written, activity: () => activityList({ limit: 200 }), notify: (title, body) => { void quietly(nativeNotify(`home-${title}`, body)); return 'requested'; },
      say: async (text, w) => { const r = await sayWhenQuiet(standing, () => say(text, w), () => ({ outcome: 'stopped' as const, heard: '' }), () => ({ outcome: 'unavailable' as const, heard: '', detail: 'TIA was taking minutes' })); void countSaid(text, r.outcome); link.notice({ id: `said-${w.id}-${Date.now().toString(36)}`, text, at: Date.now(), kind: 'said' }); return r; } }));
    offs.push(startStanding(standing, { windowless: true, ...(o.beatDelayMs !== undefined ? { startDelayMs: o.beatDelayMs } : {}) }));
    log('TIA is running here: no LocAI window has her');
    return { running: true };
  }
  /** She stops here: nothing new starts, what she was saying ends, and the conversation's record is written before this resolves. */
  async function stop(why: string): Promise<void> {
    if (!running) return;
    running = false;
    if (idle) clearTimeout(idle);
    for (const off of offs.splice(0).reverse()) { try { off(); } catch { /* the others still stop */ } }
    taiJobs.stopAll('owner-stop'); stopSaying();
    if (!ENDED.includes(controller.getSnapshot().state)) await quietly(controller.stop(why));
    await quietly(recorder.flush());
  }

  const mode = (): TaiSessionMode => { if (o.standIn) return 'fixture'; const m = loadTaiTransportPreference(); return TYPED_START_MODES.has(m) ? m : DEFAULT_LOCAL_MODE; };
  const begin = (m: TaiSessionMode) => controller.start(m, { voiceId: null, behavior: loadTaiBehavior(), capture: false }).then(() => undefined);
  /** One typed turn, by the same path as the composer's (typedTurn.ts), and her reply's text. */
  async function turn(text: string): Promise<HomeTurn> {
    if (!running) return { accepted: false, code: 'NOT_RUNNING', reason: 'TIA is not running here now.' };
    if (typeof text !== 'string' || !text.trim() || text.length > HOME_MAX_TEXT) return { accepted: false, code: 'NOTHING_TO_SEND', reason: `Send 1 to ${HOME_MAX_TEXT} characters.` };
    const before = unaskedApprovals(), out = await submit(text);
    if (!out.accepted) return { accepted: false, code: out.code, reason: out.reason };
    const { reply, done } = await replyOf(out.turnId!, out.done);
    quietSoon();
    const s = controller.getSnapshot();
    return { accepted: true, turnId: out.turnId, sessionId: s.sessionId, mode: s.mode, reply, done, ...(unaskedApprovals() > before ? { needsWindow: `Something she wanted to do needs your yes, and ${NO_WINDOW_TO_ASK}` } : {}) };
  }
  async function replyOf(turnId: string, finished: Promise<void> | undefined): Promise<{ reply: string | null; done: boolean }> {
    let over = false; void finished?.then(() => { over = true; }, () => { over = true; });
    for (const until = Date.now() + (o.replyTimeoutMs ?? HOME_REPLY_TIMEOUT_MS); ;) {
      const s = controller.getSnapshot(), i = s.turns.findIndex(t => t.id === turnId), r = i >= 0 ? s.turns.slice(i + 1).find(t => t.role === 'assistant') : undefined;
      const text = r?.role === 'assistant' ? r.generatedText || null : null;
      if (r?.role === 'assistant' && (r.textCompletedAt != null || ['heard', 'text-only', 'interrupted', 'cancelled'].includes(r.delivery))) return { reply: text, done: true };
      if (ENDED.includes(s.state) || (over && !s.activeResponseId)) return { reply: text, done: true };
      if (Date.now() > until || !running) return { reply: text, done: false };
      await new Promise(f => setTimeout(f, 50));
    }
  }
  const state = (): HomeState => {
    const s = controller.getSnapshot();
    return { state: s.state, mode: s.mode, sessionId: s.sessionId ?? null, zeroEgress: zeroEgressBlocks() !== null, lastBeatAt: lastBeat()?.at ?? null,
      turns: s.turns.slice(-20).map(t => ({ id: t.id, role: t.role, text: (t.role === 'assistant' ? t.generatedText : t.text).slice(0, HOME_MAX_TEXT), at: (t as { startedAt?: number; at?: number }).startedAt ?? (t as { at?: number }).at ?? null })) };
  };
  return { start, stop, turn, state, link: handleLink, prefChanged: taiPrefChangedElsewhere, running: () => running };
}
export type HomeMind = ReturnType<typeof createHomeMind>;
