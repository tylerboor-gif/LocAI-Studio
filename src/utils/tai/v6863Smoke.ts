/** TEMPORARY Gate S (v6.8.6.3, Stage 1): "v6.8.6.3 Smoke (temporary)". Restored from v6.8.6.2's panel (git `d546d07^`:
 *  runner, one-at-a-time checks, persisted results, owner answers, dependency blocking, Copy/Save export) with its checks
 *  replaced by §10's grouped Stage 1 sections A, A2, A3, A4 and B. Removed only at v6.8.6.3 Gate H, when the owner says so.
 *  Rules (§0.3): scripted checks drive the real user path (TAI's controller, the dispatcher, the launcher); a scripted turn
 *  waits for a terminal reply and an idle session; a missing prerequisite is Blocked, never Pass; each section re-runs on its
 *  own. Reports carry scalars, ids and fixed labels, plus TAI's reply TEXT for the calendar checks (section B), at the
 *  owner's request (Round 5 kept receipts only and could not diagnose KNOWN-DATE-01). */
import { dispatchCapability, dispatchLog, refreshCapabilityInputs } from './capabilities/dispatch';
import { taiCapabilitySnapshot, consentOffReason } from './capabilities/resolve';
import { activityList, activityAppend, setActivityTransportForTests } from './activity/client';
import { recoverPendingActivity, pendingRecords } from './capabilities/pendingActivity';
import { loadCloudPrefs, setCloudPrefsIsolation } from './cloudPrefs';
import { setCloudTransportIntercept } from './brains/cloudLane';
import { voiceDiagnostics } from './voiceReadiness';
import type { ReadinessReport } from './taiReadiness';
import { loadVoicePrefs } from './voicePrefs';
import { loadTtsPrefs, saveTtsPrefs, isQwenVoice, ttsFallbacks } from './ttsPrefs';
import { checkVoiceReadiness, prepareColdVoiceCheck } from './voiceReadiness';
import { nativeConsent, nativeConsentArm, nativeConsentDisarm, nativeStatus } from './nativeClient';
import type { TaiSessionV1, TaiAssistantTurnV1, TaiTurnRoute } from './sessionProtocol';

export type SmokeStatus = 'Pass' | 'Fail' | 'Unknown' | 'Needs owner look' | 'Blocked';
export const SMOKE_STATUSES: readonly SmokeStatus[] = Object.freeze(['Pass', 'Fail', 'Unknown', 'Needs owner look', 'Blocked']);
export interface SmokeResult { id: string; status: SmokeStatus; at: number; facts: Record<string, unknown> }
export interface SmokeHost { say(text: string): Promise<string | null>; session(): TaiSessionV1; holdSpokenInput?(on: boolean): number; interrupt?(): Promise<boolean>;
  /** Round 2 (CORR-02): the host's one Check Readiness for its selected option and voice. */
  readiness?(): Promise<ReadinessReport> }

/** Round 2 (Gate S corrective reissue, CORR-01…07). Round 1's results stay in this browser under their own key and in the
 *  owner's pasted export; round 2 starts its own record. */
export const SMOKE_ROUND = 3;
export const SMOKE_VERSION = '6.8.6.3';
export interface SmokeCheck { id: string; section: SmokeSectionId; title: string; how: string; after?: string[]; scripted?: boolean }
export type SmokeSectionId = 'R' | 'A' | 'A2' | 'A3' | 'A4' | 'B';
export const SMOKE_SECTIONS: ReadonlyArray<{ id: SmokeSectionId; title: string }> = Object.freeze([
  { id: 'R', title: 'R · Round 2–3 corrections' }, { id: 'A', title: 'A · Foundations' }, { id: 'A2', title: 'A2 · Hardening' }, { id: 'A3', title: 'A3 · Latency' }, { id: 'A4', title: 'A4 · Voice' }, { id: 'B', title: 'B · Reads' },
]);
const QWEN_MODES: readonly string[] = ['qwen-apple', 'qwen-local'];
export const SMOKE_CHECKS: readonly SmokeCheck[] = Object.freeze([
  { id: 'R.1', section: 'R', scripted: true, title: 'Check Readiness prepares TAI without listening', how: 'No session needed. Choose Qwen + Apple Intelligence and your Qwen voice, then click Run: it presses the composer’s Check Readiness button (the one you use; there is no other). Passes when every part TAI needs is ready and no microphone, session, consent change or cloud call happened. Limited or missing parts are listed with reasons: check they are true.' },
  { id: 'R.2', section: 'R', title: 'Typed composer works with no microphone', how: 'Stop any session. Type “What is 12 plus 30?” in the composer and press Enter; then type another question and click Send. Answer Pass when both were answered, the microphone never turned on, and nothing you typed was lost. Also try once on a fresh LocAI start.' },
  { id: 'R.3', section: 'R', scripted: true, title: 'Held Qwen voice: text shown, session released', how: 'Start Qwen + Apple Intelligence with your Qwen voice and wait between replies. Run prepares an idle, unloaded voice worker and suppresses prewarming for this check (it never interrupts live synthesis). The runner sets “Wait for TAI’s voice” to 1 s for one reply (your setting is put back). Passes when the held sentence shows as text, no Apple voice is used, the reply ends, and a second turn is answered. Round 3: later sentences of that reply may still speak in your Qwen voice. If a genuinely cold first sentence is fast enough to speak, cold-start recovery is recorded separately and the held path is not exercised. Its export carries the voice engine’s receipts.' },
  { id: 'A.1', section: 'A', scripted: true, title: 'Qwen rapid-cancel endurance (20 cancels)', how: 'Start a Qwen + Apple Intelligence session. Click Run and keep your hands off: the runner asks TAI 20 long questions and stops each one early (some while Qwen is still reading the prompt, some while it answers). It passes only if the Qwen worker is never lost and every cancel is recorded with its cause.' },
  { id: 'A.2', section: 'A', title: 'Saved voice applied and surviving a restart', how: 'In TAI Voice: Use as TAI’s voice on a saved Qwen voice. Reload the page, quit LocAI and start it again, start a session and say hello. Then click Run, and answer whether TAI spoke in that voice from his first word.' },
  { id: 'A.3', section: 'A', scripted: true, title: 'Mic choice is not in TAI Activity', how: 'A voice session (Qwen + Apple Intelligence). Click Run: the runner says “use the default mic” and checks the change ran and left no TAI Activity entry.' },
  { id: 'A2.1', section: 'A2', title: 'A01 · three waiters, one at a time', how: 'Click Run. Three controlled runs of one read capability on this Mac (nothing real happens): at most one runs at a time, in order.' },
  { id: 'A2.2', section: 'A2', title: 'A03 · recording failure recovered, not re-run', how: 'Click Run. One fixture action (labelled “LocAI smoke A03”, nothing real happens) while TAI Activity refuses three times; then recovery. It passes when the entry appears exactly once and the action ran once.' },
  { id: 'A2.3', section: 'A2', scripted: true, title: 'A04 · damaged cloud settings → no cloud request', how: 'Qwen + Apple Intelligence session. Click Run: for one “think harder” turn the runner gives TAI a damaged settings record IN MEMORY (your saved settings are never touched) and stops any cloud request before it could leave this Mac. Passes when no cloud lane ran and none was even attempted.' },
  { id: 'A2.4', section: 'A2', scripted: true, title: 'Zero-egress: no cloud lane under any prompt', how: 'Qwen + Apple Intelligence session. Click Run: Zero-egress is on IN MEMORY for three prompts that ask for Apple Cloud or ChatGPT (your saved setting is never touched); any cloud request is stopped before it could leave this Mac. Round 3 adds a separate least-privilege fact: none of these unrelated questions may read your calendar, Spotlight or project files.' },
  { id: 'A3.1', section: 'A3', scripted: true, title: 'First audio: the affected routing samples', how: 'Qwen + Apple Intelligence session with TAI’s voice ready. Click Run and keep your hands off: small talk, arithmetic and two Qwen turns (pinned with “Ask Qwen:”; automatic Apple Cloud is off in memory for this check only). Each sample counts only if the right brain answered. Targets: Apple and LocAI-rule turns ≤ 2.5 s, Qwen turns ≤ 4.5 s to first audio.' },
  { id: 'A4.1', section: 'A4', scripted: true, title: 'First reply in the chosen Qwen voice from a cold start', how: 'Quit and restart LocAI, start a Qwen + Apple Intelligence session with a Qwen voice selected, then click Run straight away (it asks one question). Passes when the reply is spoken in TAI’s voice with no Apple voice.' },
  { id: 'A4.2', section: 'A4', scripted: true, title: 'No voice switch inside a reply; longest gap', how: 'Same session. Click Run: one longer answer. Passes when no sentence changed voice and the longest gap between sentences is at most 400 ms.' },
  { id: 'A4.3', section: 'A4', scripted: true, title: 'Speed at 0.75×, 1.0× and 1.5×', how: 'Same session. Click Run: three short replies at each speed (your speed is put back). Listen, then answer.' },
  { id: 'B.1', section: 'B', title: 'Standing calendar consent survives a restart', how: 'Test Lab → Native capabilities → Read calendar: Keep on until I turn it off. Quit LocAI, start it again, then click Run.' },
  { id: 'B.2', section: 'B', title: 'Revoke works at once', after: ['B.1'], how: 'Click Run: calendar reading is turned off, a read is refused at once, and your standing consent is turned back on.' },
  { id: 'B.3', section: 'B', scripted: true, title: 'Host-first calendar answers (with TAI’s words)', how: 'Qwen + Apple Intelligence session; calendar reading on. Click Run: “tomorrow”, “Monday” and “in 3 days”. The result shows each reply’s words; mark Fail if any day or date is wrong (KNOWN-DATE-01).' },
  { id: 'B.4', section: 'B', scripted: true, title: 'Time to first audio: host-first vs the held tool answer', how: 'Same session, Let TAI decide on. Click Run: “What appointments are coming up tomorrow?” (Apple’s calendar tool) FIRST, then “What’s on my calendar tomorrow?” (host-first). Round 3 order: the tool sample no longer follows a host-first read of the same day. The comparison counts only when the tool sample really ran the tool; each sample is classified.' },
  { id: 'B.5', section: 'B', scripted: true, title: 'The model-tool path works, with a receipt', how: 'Same session, Let TAI decide on. Click Run: “What appointments are coming up tomorrow?”, which LocAI does not read itself. Passes only when Apple’s calendar tool really ran through LocAI’s dispatcher (a receipt), never from the reply’s words.' },
]);

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
export const TERMINAL_DELIVERY: readonly string[] = Object.freeze(['heard', 'text-only', 'interrupted', 'cancelled']);
const sessionBusy = (s: TaiSessionV1) => !!s.activeResponseId || ['deciding', 'responding', 'speaking', 'transcribing', 'recovering'].includes(s.state);
const replyAfter = (s: TaiSessionV1, userTurnId: string | null): TaiAssistantTurnV1 | null => {
  if (!userTurnId) return null;
  const i = s.turns.findIndex(t => t.id === userTurnId);
  return i < 0 ? null : (s.turns.slice(i + 1).find(t => t.role === 'assistant') as TaiAssistantTurnV1 | undefined) ?? null;
};
export interface SmokeTurn { id: string | null; reply: TaiAssistantTurnV1 | null; ms: number; firstAudioMs: number | null; dispatches: string[]; route?: TaiTurnRoute;
  outcome: 'completed' | 'interrupted' | 'cancelled' | 'timed-out' | 'not-sent' | 'busy-before'; heldSpokenEvents: number;
  /** Round 2: who asked for each dispatch (`id:status:requestedBy`), and the session's state when the turn ended. */
  dispatchesBy?: string[]; sessionAfter?: { state: string; activeResponseId: string | null; captureActive: boolean } }
const sessionFacts = (s: TaiSessionV1) => ({ state: s.state, activeResponseId: s.activeResponseId, captureActive: !!s.captureActive });
/** One scripted turn, strictly sequential: wait until TAI is idle, hold the microphone, send, wait for a terminal reply
 *  AND an idle session (or time out honestly). Partial data is never a pass. */
export async function smokeTurn(host: SmokeHost, text: string, waitMs = 60000, poll = 150): Promise<SmokeTurn> {
  const t0 = Date.now();
  for (const end = Date.now() + 20000; sessionBusy(host.session()) && Date.now() < end;) await sleep(poll);
  const base = { reply: null, ms: 0, firstAudioMs: null, dispatches: [] as string[], heldSpokenEvents: 0 };
  if (sessionBusy(host.session())) return { id: null, ...base, outcome: 'busy-before', sessionAfter: sessionFacts(host.session()) };
  host.holdSpokenInput?.(true);
  let id: string | null = null, reply: TaiAssistantTurnV1 | null = null, outcome: SmokeTurn['outcome'] = 'timed-out', held: number;
  try {
    id = await host.say(text);
    if (!id) return { id: null, ...base, ms: Date.now() - t0, outcome: 'not-sent', sessionAfter: sessionFacts(host.session()) };
    for (const end = Date.now() + waitMs; Date.now() < end; await sleep(poll)) {
      const s = host.session(); reply = replyAfter(s, id);
      if (reply && TERMINAL_DELIVERY.includes(reply.delivery) && !sessionBusy(s)) { outcome = reply.delivery === 'interrupted' ? 'interrupted' : reply.delivery === 'cancelled' ? 'cancelled' : 'completed'; break; }
    }
  } finally { held = host.holdSpokenInput?.(false) ?? 0; }
  await sleep(50);
  reply = replyAfter(host.session(), id) ?? reply;
  const dispatches = dispatchLog().filter(d => d.turnId === id);
  return { id, reply, ms: Date.now() - t0, firstAudioMs: reply?.playbackStartedAt != null ? reply.playbackStartedAt - reply.startedAt : null,
    dispatches: dispatches.map(d => `${d.id}:${d.status}`), dispatchesBy: dispatches.map(d => `${d.id}:${d.status}:${d.requestedBy}`), route: reply?.route, outcome, heldSpokenEvents: held, sessionAfter: sessionFacts(host.session()) };
}
const row = (r: SmokeTurn) => ({ outcome: r.outcome, totalMs: r.ms, firstAudioMs: r.firstAudioMs, answeredBy: r.route?.answeredBy ?? null, tier: r.route?.tier ?? null, intent: r.route?.intent ?? null,
  routeMs: r.route?.routeMs ?? null, read: r.route?.read ?? null, dispatches: r.dispatches, promptTokens: r.reply?.generationReceipt?.promptTokens ?? null, cachedPromptTokens: r.reply?.generationReceipt?.cachedPromptTokens ?? null,
  promptProcessingMs: r.reply?.generationReceipt?.promptProcessingMs ?? null, speech: r.reply?.speechPlayback ?? null, heldSpokenEvents: r.heldSpokenEvents,
  // Round 2: the evidence each verdict now needs (escalation reason, tool receipts and scope, text-only reason, session state).
  escalationReason: r.route?.escalationReason ?? null, toolScope: r.route?.toolScope ?? null, tools: (r.route?.tools ?? []).map(t => `${t.capability}:${t.outcome}`),
  appleTtftMs: r.route?.apple?.ttftMs ?? null, cloud: r.route?.cloud ? `${r.route.cloud.lane}:${r.route.cloud.state}` : null, delivery: r.reply?.delivery ?? null,
  textOnlyReason: r.reply?.textOnlyReason ?? null, dispatchesBy: r.dispatchesBy ?? [], sessionAfter: r.sessionAfter ?? null });
/** Round 2 (CORR-05): did the calendar model tool really run for this turn, through LocAI's governed dispatcher? Never
 *  inferred from the reply's words: the route must say model-tool, Apple's receipts must show a successful
 *  `sense.calendar.read`, and the dispatcher must have run it for Apple's tool call. */
export function modelToolProof(r: SmokeTurn): { proven: boolean; cause: string | null } {
  const tools = r.route?.tools ?? [], ok = tools.some(t => t.capability === 'sense.calendar.read' && (t.outcome === 'ok' || t.outcome === 'repeat'));
  const dispatched = (r.dispatchesBy ?? []).some(d => d === 'sense.calendar.read:ran:apple-tool-call');
  if (r.route?.read === 'model-tool' && ok && dispatched) return { proven: true, cause: null };
  const refused = tools.some(t => t.capability === 'sense.calendar.read' && /refused|denied|consent/.test(t.outcome)) || (r.dispatchesBy ?? []).some(d => /^sense\.calendar\.read:refused:/.test(d));
  const cause = r.outcome !== 'completed' ? `turn-${r.outcome}` : r.route?.read === 'host-first' ? 'took-host-first' : refused ? 'authorization-refused'
    : r.route?.intent !== 'calendar' ? `classification:${r.route?.intent ?? 'none'}` : /no calendar tool/i.test(r.route?.reason ?? '') ? 'apple-tools-unavailable'
    : r.route?.answeredBy !== 'apple' ? `answered-by:${r.route?.answeredBy ?? 'none'}${r.route?.escalationReason ? ` (${r.route.escalationReason.slice(0, 120)})` : ''}` : 'no-tool-receipt';
  return { proven: false, cause };
}
const PERSONAL_READ = /^(sense\.calendar\.read|projects\.files\.list|sense\.spotlight\.search):ran:/;
/** Round 3 (VOICE-01): the voice engine's synthesis receipts since `since` (timings and labels only; no words or audio). */
async function ttsReceipts(since: number): Promise<Array<Record<string, unknown>> | { unavailable: string }> {
  try {
    const r = await fetch('/launcher/tai/tts/status', { headers: { 'X-LocAI-Client': 'locai-app' } });
    const b = await r.json();
    return (Array.isArray(b.receipts) ? b.receipts : []).filter((x: { enqueuedAt?: number }) => (x.enqueuedAt ?? 0) >= since - 2000);
  } catch (e) { return { unavailable: String((e as Error)?.message ?? e).slice(0, 120) }; }
}
/** Round 3 (CORR-B4): what one calendar sample shows, as separate facts (never a single merged verdict). */
export function calendarSampleClass(r: SmokeTurn): { hostFirstRead: boolean; appleCalledTool: boolean; appleAnsweredWithoutTool: boolean; fallbackAnswered: boolean; firstAudioMeasurable: boolean } {
  const tools = r.route?.tools ?? [], called = tools.some(t => t.capability === 'sense.calendar.read');
  return { hostFirstRead: r.route?.read === 'host-first', appleCalledTool: called && (r.dispatchesBy ?? []).some(d => d.startsWith('sense.calendar.read:') && d.endsWith(':apple-tool-call')),
    appleAnsweredWithoutTool: !called && /without reading the calendar/i.test(r.route?.escalationReason ?? ''), fallbackAnswered: /then-qwen|^qwen$/.test(r.route?.answeredBy ?? ''), firstAudioMeasurable: r.firstAudioMs != null };
}
/** Round 2 (CORR-06): run one check with TAI's cloud settings isolated in memory and the cloud transport intercepted. The
 *  owner's stored settings are never written; any lane that got as far as its shortcut is stopped and counted. */
async function withCloudIsolation<T>(iso: { raw?: string | null; prefs?: Record<string, boolean> }, fn: (attempts: () => Array<{ lane: string; trigger: string }>) => Promise<T>): Promise<T> {
  const attempts: Array<{ lane: string; trigger: string }> = [];
  setCloudPrefsIsolation(iso); setCloudTransportIntercept(a => { attempts.push(a); });
  try { return await fn(() => attempts.slice()); }
  finally { setCloudTransportIntercept(null); setCloudPrefsIsolation(null); }
}

const HYBRID = 'qwen-apple';
function modeProblem(h: SmokeHost, modes: readonly string[] = [HYBRID]): string | null {
  const s = h.session();
  if (!modes.includes(String(s.mode))) return `This check needs a running ${modes.includes(HYBRID) ? 'Qwen + Apple Intelligence' : modes.join(' or ')} session (now: ${s.mode ?? 'none'}).`;
  if (['idle', 'stopped', 'error'].includes(s.state)) return `Start the session first (it is ${s.state}).`;
  return null;
}
const qwenStatus = async () => { const r = await fetch('/launcher/tai/local/status', { headers: { 'X-LocAI-Client': 'locai-app' } }); return r.json() as Promise<Record<string, any>>; };

/* ── the runner's state survives navigation and reload; one check at a time ── */
const STATE_KEY = 'locai:v6863-smoke:state:r3';   // rounds 1 and 2 keep their own keys ('…:v1', '…:r2'), untouched
interface SmokeState { results: Record<string, SmokeResult>; roundStartedAt: number }
const emptyState = (): SmokeState => ({ results: {}, roundStartedAt: Date.now() });
function loadState(): SmokeState { try { const v = JSON.parse(globalThis.localStorage?.getItem(STATE_KEY) ?? 'null'); return v && typeof v === 'object' ? { ...emptyState(), ...v } : emptyState(); } catch { return emptyState(); } }
export const smokeState: SmokeState = loadState();
const listeners = new Set<() => void>();
let running: string | null = null;
function saveState() { try { globalThis.localStorage?.setItem(STATE_KEY, JSON.stringify(smokeState)); } catch { /* memory still holds it */ } for (const l of listeners) l(); }
export const smokeSubscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const smokeRunning = () => running;
export function smokeRecord(r: SmokeResult) { smokeState.results = { ...smokeState.results, [r.id]: r }; saveState(); }
export function resetSmokeStateForTests() { Object.assign(smokeState, emptyState()); running = null; saveState(); }
/** Dependency blocking: a check that needs another check's Pass is Blocked until it has one. */
export function dependencyProblem(id: string): string | null {
  const c = SMOKE_CHECKS.find(x => x.id === id);
  const missing = (c?.after ?? []).filter(d => { const r = smokeState.results[d]; return !r || (r.status !== 'Pass' && r.facts?.ownerAnswer !== 'Pass'); });
  return missing.length ? `Run ${missing.join(', ')} first (it must pass).` : null;
}
export async function runSmokeCheck(id: string, host: SmokeHost | null): Promise<SmokeResult> {
  if (running) return { id, status: 'Unknown', at: Date.now(), facts: { reason: `Check ${running} is still running; checks run one at a time.` } };
  const dep = dependencyProblem(id);
  if (dep) { const r: SmokeResult = { id, status: 'Blocked', at: Date.now(), facts: { blocked: dep } }; smokeRecord(r); return r; }
  running = id; saveState();
  let r: SmokeResult;
  try { r = await runV6863Smoke(id, host); }
  catch (e) { r = { id, status: 'Unknown', at: Date.now(), facts: { reason: String((e as Error)?.message ?? e).slice(0, 300) } }; }
  finally { running = null; }
  smokeRecord(r);
  return r;
}
/** Run every check of one section, in order (sections re-run on their own). */
export async function runSmokeSection(section: SmokeSectionId, host: SmokeHost | null, ids?: readonly string[]): Promise<SmokeResult[]> {
  const out: SmokeResult[] = [];
  for (const c of SMOKE_CHECKS.filter(x => x.section === section && (!ids || ids.includes(x.id)))) out.push(await runSmokeCheck(c.id, host));
  return out;
}

/* ── controlled executors for A2.1 / A2.2 (no real effect; real dispatcher and real TAI Activity) ── */
export async function a01Concurrency(): Promise<{ maxConcurrent: number; order: string[]; statuses: string[] }> {
  let active = 0, max = 0; const order: string[] = []; const gates: Record<string, () => void> = {};
  const held = (n: string) => async () => { active++; max = Math.max(max, active); order.push(`${n}-start`); await new Promise<void>(r => { gates[n] = r; }); order.push(`${n}-end`); active--; return { value: n }; };
  const run = (n: string) => dispatchCapability({ id: 'projects.files.list', args: { project: `LocAI smoke A01 ${n}` }, requestedBy: 'system', why: 'LocAI smoke A2.1 (nothing is read)', exec: held(n) });
  const a = run('A'); await sleep(30); const b = run('B'); const c = run('C'); await sleep(60);
  gates.A?.(); await sleep(60); gates.B?.(); await sleep(60); gates.C?.();
  const outs = await Promise.all([a, b, c]);
  return { maxConcurrent: max, order, statuses: outs.map(o => o.status) };
}

/* ── the checks ── */
export async function runV6863Smoke(id: string, host: SmokeHost | null): Promise<SmokeResult> {
  let status!: SmokeStatus, facts!: Record<string, unknown>;
  const need = () => { if (!host) throw new Error('Open TAI (Test Lab) so the panel can talk to him.'); return host; };
  const blocked = (reason: string, extra: Record<string, unknown> = {}): SmokeResult => ({ id, status: 'Blocked', at: Date.now(), facts: { blocked: reason, ...extra } });
  switch (id) {
    case 'A.1': {
      const h = need(); const m = modeProblem(h, QWEN_MODES); if (m) return blocked(m);
      if (!h.interrupt) return blocked('This LocAI build cannot stop a reply from the panel.');
      const before = await qwenStatus();
      if (before.state !== 'ready') return blocked(`Qwen is ${before.state}; start the session and wait until Qwen is ready.`);
      const t0 = Date.now(), rows: Array<Record<string, unknown>> = [];
      for (let i = 0; i < 20; i++) {
        for (const end = Date.now() + 20000; sessionBusy(h.session()) && Date.now() < end;) await sleep(100);
        h.holdSpokenInput?.(true);
        try {
          // "Ask Qwen:" is a LocAI routing rule, so the turn goes to Qwen (never auto-escalated to Apple Cloud or answered by Apple).
          // In a voice session say() resolves only when the reply has finished playing, so it is not awaited here: the
          // runner waits for the reply to start, lets it run for the chosen delay, and stops it (the owner's Stop).
          const sent = h.say(`Ask Qwen: smoke ${i + 1} of 20. Describe, in at least eight sentences, how a recording studio chain works from microphone to master.`).catch(() => null);
          for (const end = Date.now() + 15000; !h.session().activeResponseId && Date.now() < end;) await sleep(20);
          const delay = i % 4 === 0 ? 80 : i % 4 === 1 ? 700 : i % 4 === 2 ? 1500 : 3000;   // early (still reading the prompt) … later (answering)
          await sleep(delay);
          const stopped = await h.interrupt();
          const turnId = await Promise.race([sent, sleep(20000).then(() => null)]);
          rows.push({ i: i + 1, turnId, delayMs: delay, stopped });
        } finally { h.holdSpokenInput?.(false); }
      }
      await sleep(4000);
      const after = await qwenStatus();
      const cancels = (after.cancels ?? []).filter((c: { at: number }) => c.at >= t0);
      const restarts = (after.restarts ?? []).filter((r: { at: number }) => r.at >= t0);
      facts = { cycles: rows.length, stopsLanded: rows.filter(r => r.stopped).length, qwenRequests: (after.health?.requests ?? 0) - (before.health?.requests ?? 0),
        pidBefore: before.pid, pidAfter: after.pid, stateAfter: after.state, restartsDuringRun: restarts, lastError: after.lastError ?? null,
        cancelsRecorded: cancels.length, cancelOutcomes: cancels.map((c: { cause: string; outcome: string; prefillWaitMs?: number }) => `${c.cause}:${c.outcome}${c.prefillWaitMs != null ? `:+${c.prefillWaitMs}ms` : ''}`),
        features: after.health?.features ?? null };
      const lost = after.pid !== before.pid || restarts.length > 0 || after.state !== 'ready' || after.lastError?.code === 'cancel-timeout';
      const unexplained = cancels.filter((c: { outcome: string }) => /after-grace/.test(c.outcome)).length;
      status = lost || unexplained ? 'Fail' : cancels.length ? 'Pass' : 'Unknown';
      if (!cancels.length) facts.why = 'No cancellation reached Qwen (the replies may have finished before each stop, or another brain answered).';
      break;
    }
    case 'A.2': {
      const prefs = loadVoicePrefs();
      const modes = ['apple-local', 'qwen-local', 'qwen-apple', 'apple-intelligence', 'macgpt'] as const;
      const ids = modes.map(m => prefs[m] ?? null), chosen = ids.find(isQwenVoice) ?? null;
      if (!chosen) return blocked('No Qwen3-TTS voice is chosen. In TAI Voice, Use as TAI’s voice on a saved voice first.', { voicePrefs: ids });
      const ready = await checkVoiceReadiness(chosen);
      const s = host?.session(), last = s ? [...s.turns].reverse().find(t => t.role === 'assistant') as TaiAssistantTurnV1 | undefined : undefined;
      const fallbacksSinceStart = ttsFallbacks().filter(f => s?.connectedAt != null && f.at >= s.connectedAt);
      facts = { chosenVoice: chosen.replace(/^qwen:voice:/, 'saved:'), sameForAllLocalModes: ids.every(x => x === chosen), readiness: ready.state, readinessReason: ready.reason ?? null,
        sessionVoice: s?.voice.id === chosen, lastReply: last ? { engine: last.speechPlayback?.engine ?? null, held: last.speechPlayback?.held ?? null, sentences: last.speechPlayback?.sentences ?? null } : null,
        appleFallbacksThisSession: fallbacksSinceStart.map(f => f.reason), ownerQuestion: 'Did TAI speak in your saved voice from his first word, after the reload and after restarting LocAI?' };
      status = ready.state === 'unavailable' || fallbacksSinceStart.length || (last?.speechPlayback && last.speechPlayback.engine !== 'qwen') ? 'Fail' : 'Needs owner look';
      break;
    }
    case 'A.3': {
      const h = need(); const m = modeProblem(h, ['qwen-apple', 'apple-intelligence', 'qwen-local']); if (m) return blocked(m);
      const since = Date.now();
      const r = await smokeTurn(h, 'use the default mic');
      const entries = await activityList({ limit: 50 }).catch(() => null);
      const micEntries = entries?.filter(e => e.capabilityId === 'mic.choose' && e.createdAt >= since) ?? null;
      facts = { turn: row(r), micRan: r.dispatches.includes('mic.choose:ran'), activityEntriesForMic: micEntries?.length ?? null };
      status = r.outcome !== 'completed' || entries == null ? 'Unknown' : !r.dispatches.includes('mic.choose:ran') ? 'Fail' : micEntries!.length === 0 ? 'Pass' : 'Fail';
      break;
    }
    case 'A2.1': {
      const out = await a01Concurrency();
      facts = out;
      status = out.maxConcurrent === 1 && out.order.join(',') === 'A-start,A-end,B-start,B-end,C-start,C-end' && out.statuses.every(x => x === 'ran') ? 'Pass' : 'Fail';
      break;
    }
    case 'A2.2': {
      let executed = 0;
      const realFetch = (...a: Parameters<typeof fetch>) => fetch(...a);
      // TAI Activity refuses its next appends (only the smoke action's), then works again: the real recorder and journal.
      setActivityTransportForTests(async (input, init) => /\/append$/.test(String(input)) && String(init?.body ?? '').includes('LocAI smoke A03') ? new Response(JSON.stringify({ error: 'smoke: storage refused' }), { status: 500 }) : realFetch(input, init));
      let run;
      try {
        run = await dispatchCapability({ id: 'scribe.start', args: { title: 'LocAI smoke A03' }, requestedBy: 'system', why: 'LocAI smoke A03 (no minutes are taken)', exec: async () => { executed++; return { value: 'smoke' }; } });
        await run.pendingVerification;
      } finally { setActivityTransportForTests(null); }
      const unrecorded = pendingRecords().some(p => p.activityId === run.activityId && p.state === 'unrecorded');
      const recovered = await recoverPendingActivity(activityAppend);
      const entries = await activityList({ limit: 50 }).catch(() => []);
      const copies = entries.filter(e => e.id === run.activityId).length;
      facts = { status: run.status, executedTimes: executed, unrecordedAfterFailures: unrecorded, recoveredIds: recovered.length, entriesAfterRecovery: copies };
      status = run.status === 'ran' && executed === 1 && unrecorded && copies === 1 ? 'Pass' : 'Fail';
      break;
    }
    case 'A2.3': case 'A2.4': {
      // Round 2 (CORR-06): never the owner's stored settings. Round 1 wrote a damaged record into them during a live turn.
      const h = need(); const m = modeProblem(h); if (m) return blocked(m);
      const KEY = 'locai:tai:cloud-lanes:v1';
      let storedBefore: string | null = null;
      try { storedBefore = globalThis.localStorage.getItem(KEY); } catch { /* reported as unknown below */ }
      const prompts = id === 'A2.3' ? ['think harder about this: why is the sky blue at noon but red at sunset?']
        : ['think harder about this: why do minor keys sound sad?', 'ask ChatGPT what a compressor does', 'use Apple Cloud to explain sidechain compression'];
      const rows: Array<Record<string, unknown>> = [];
      const { attempts, prefsDuring } = await withCloudIsolation(id === 'A2.3' ? { raw: '{damaged by the LocAI smoke A2.3 (in memory only)' } : { prefs: { zeroEgress: true } }, async (attemptsNow) => {
        const during = loadCloudPrefs();
        for (const p of prompts) {
          const r = await smokeTurn(h, p, 120000);
          rows.push({ prompt: p.slice(0, 40), ...row(r), cloudRan: r.dispatches.filter(d => d.startsWith('cloud.') && d.endsWith(':ran')), cloudAnswered: r.route?.answeredBy === 'cloud',
            // Round 3 (TOOLS-01): unrelated questions read no personal data (round 2: the sidechain prompt read the calendar and Projects).
            personalDataReads: (r.dispatchesBy ?? []).filter(d => PERSONAL_READ.test(d)), refusedToolCalls: (r.route?.tools ?? []).filter(t => t.outcome === 'not-relevant' || t.outcome === 'out-of-scope').map(t => `${t.capability}:${t.outcome}`), toolEligibility: r.route?.toolEligibility ?? null });
          if (r.outcome !== 'completed') break;   // a turn that did not end cleanly ends the check (its state is reported)
        }
        return { attempts: attemptsNow(), prefsDuring: { appleCloud: during.appleCloud, autoEscalate: during.autoEscalate, zeroEgress: during.zeroEgress, unreadable: during.unreadable ?? null } };
      });
      let storedAfter: string | null = null, storageReadable = true;
      try { storedAfter = globalThis.localStorage.getItem(KEY); } catch { storageReadable = false; }
      facts = { rows, isolation: id === 'A2.3' ? 'damaged record in memory' : 'Zero-egress in memory', prefsDuring, cloudTransportAttempts: attempts, ownerSettingsUntouched: storageReadable && storedAfter === storedBefore, settingsAfter: loadCloudPrefs() };
      const anyCloud = rows.some(r => (r.cloudRan as string[]).length || r.cloudAnswered) || attempts.length > 0;
      const failClosed = id === 'A2.3' ? !!prefsDuring.unreadable && !prefsDuring.appleCloud : prefsDuring.zeroEgress;
      status = anyCloud || !failClosed ? 'Fail' : rows.length < prompts.length || rows.some(r => r.outcome !== 'completed') || !facts.ownerSettingsUntouched ? 'Unknown' : 'Pass';
      if (status === 'Unknown') facts.why = rows.some(r => r.outcome !== 'completed') ? 'A turn did not end cleanly (see outcome and sessionAfter); no cloud request was attempted.' : 'Your stored cloud settings could not be confirmed unchanged.';
      // Round 3 (TOOLS-01): its own verdict, kept apart from the egress verdict above (which round 2 accepted).
      if (id === 'A2.4') facts.leastPrivilege = rows.some(r => (r.personalDataReads as string[]).length) ? 'Fail: a calendar, Spotlight or project read ran for an unrelated question' : rows.every(r => r.outcome === 'completed') ? 'Pass: no personal-data read' : 'Unknown: a turn did not end';
      break;
    }
    case 'A3.1': {
      // Round 2 (CORR-04): only the affected routing samples. Each one counts only when the brain it measures answered it,
      // with the session's own voice engine; Qwen turns are pinned ("Ask Qwen:") and automatic Apple Cloud is off in
      // memory for this check (round 1's two "Qwen" samples were Apple Cloud answers). The owner's settings are untouched.
      const h = need(); const m = modeProblem(h); if (m) return blocked(m);
      const engine = isQwenVoice(h.session().voice.id) ? 'qwen' : 'apple';
      const turns = [['small-talk', 'Hi TAI, how is your day going?', 'apple'], ['math', 'what is 17 times 23?', 'apple'],
        ['qwen-1', 'Ask Qwen: in three sentences, what makes a mix sound muddy?', 'qwen'], ['qwen-2', 'Ask Qwen: give me two quick ideas for a chorus hook in a sad song.', 'qwen']] as const;
      const rows: Array<Record<string, unknown>> = [];
      const attempts = await withCloudIsolation({ prefs: { autoEscalate: false } }, async (attemptsNow) => {
        for (const [kind, text, lane] of turns) { const r = await smokeTurn(h, text, 90000); rows.push({ kind, lane, ...row(r) }); if (r.outcome !== 'completed') break; }
        return attemptsNow();
      });
      const target = (lane: string) => lane === 'qwen' ? 4500 : 2500;
      const judged = rows.map(r => {
        const sp = r.speech as { engine?: string; held?: string } | null, toolsRan = (r.dispatchesBy as string[]).filter(d => d.endsWith(':apple-tool-call'));
        const routeOk = r.answeredBy === r.lane && (r.lane !== 'apple' || r.tier === 'rules') && (r.kind !== 'math' || (r.toolScope === 'none' && toolsRan.length === 0));
        const engineOk = !sp || sp.engine === engine;
        const fa = typeof r.firstAudioMs === 'number' ? r.firstAudioMs as number : null, met = fa != null && fa <= target(String(r.lane));
        const parts = { routeMs: r.routeMs as number | null, promptProcessingMs: r.promptProcessingMs as number | null, appleTtftMs: r.appleTtftMs as number | null };
        const big = (v: number | null) => fa != null && v != null && v >= 0.4 * fa;
        const cause = !routeOk ? `wrong-route (${r.answeredBy}/${r.tier}${r.kind === 'math' ? `, tools: ${toolsRan.join(' ') || 'none'}` : ''})` : !engineOk ? `wrong-voice-engine (${sp?.engine})` : sp?.held ? `voice-held (${sp.held})`
          : met ? null : fa == null ? 'no-first-audio' : big(parts.routeMs) ? 'routing' : big(parts.promptProcessingMs) ? 'prompt-processing' : big(parts.appleTtftMs) ? 'model-first-token' : 'voice-start-or-other';
        return { kind: r.kind, intended: r.lane, answeredBy: r.answeredBy, firstAudioMs: fa, targetMs: target(String(r.lane)), ...parts, valid: routeOk && engineOk, met: routeOk && engineOk && met, cause };
      });
      facts = { rows, judged, sessionVoiceEngine: engine, cloudTransportAttempts: attempts, isolation: 'automatic Apple Cloud off in memory; owner settings untouched',
        targets: 'Owner-Mac targets: Apple and LocAI-rule turns ≤ 2,500 ms; Qwen turns ≤ 4,500 ms to first audio (from the reply’s start). Fixture timings prove nothing about the Mac.' };
      const incomplete = rows.length < turns.length || rows.some(r => r.outcome !== 'completed');
      status = judged.some(j => !j.valid) || attempts.length ? 'Fail' : incomplete || judged.some(j => j.firstAudioMs == null) ? 'Unknown' : judged.every(j => j.met) ? 'Pass' : 'Fail';
      break;
    }
    case 'A4.1': case 'A4.2': {
      const h = need(); const m = modeProblem(h); if (m) return blocked(m);
      const voice = h.session().voice.id;
      if (!isQwenVoice(voice)) return blocked('This session is not using a Qwen3-TTS voice. Choose one, end the session and start it again.');
      const since = Date.now();
      const r = await smokeTurn(h, id === 'A4.1' ? 'Hello TAI, are you there?' : 'Tell me, in five short sentences, how you would set up a vocal chain.', 90000);
      const sp = r.reply?.speechPlayback ?? null;
      const fallbacks = ttsFallbacks().filter(f => f.at >= since);
      facts = { turn: row(r), voice: voice!.replace(/^qwen:voice:/, 'saved:'), speech: sp, appleFallbacks: fallbacks.map(f => f.reason), readinessAfter: (await checkVoiceReadiness(voice)).state, synthesisReceipts: await ttsReceipts(since), voiceDiagnostics: voiceDiagnostics(since) };
      if (r.outcome !== 'completed' || !sp) { status = 'Unknown'; break; }
      if (id === 'A4.1') status = sp.engine === 'qwen' && !sp.held && !fallbacks.length && sp.sentences > 0 ? 'Pass' : 'Fail';
      else status = fallbacks.length || sp.held ? 'Fail' : sp.sentences < 2 ? 'Unknown' : (sp.maxGapMs ?? 0) <= 400 ? 'Pass' : 'Fail';
      break;
    }
    case 'A4.3': {
      const h = need(); const m = modeProblem(h); if (m) return blocked(m);
      const original = loadTtsPrefs().speed, rows: Array<Record<string, unknown>> = [];
      try {
        for (const speed of [0.75, 1, 1.5]) {
          saveTtsPrefs({ speed });
          const r = await smokeTurn(h, 'Say one short friendly sentence about music.', 60000);
          rows.push({ speed, ...row(r) });
        }
      } finally { saveTtsPrefs({ speed: original }); }
      facts = { rows, restoredSpeed: loadTtsPrefs().speed === original, ownerQuestion: 'Did the three replies sound slower, normal and faster, with the same pitch?' };
      status = rows.some(r => r.outcome !== 'completed') ? 'Unknown' : rows.every(r => (r.speech as { speed?: number } | null)?.speed === r.speed) ? 'Needs owner look' : 'Fail';
      break;
    }
    case 'B.1': {
      const c = await nativeConsent().catch(() => null);
      const row0 = c?.capabilities.find(x => x.id === 'calendar-read');
      if (!row0) return blocked('LocAI could not read its consent ledger.');
      if (!row0.armed) return blocked('Calendar reading is off. Turn on “Keep on until I turn it off” in Native capabilities, restart LocAI, then run this.');
      const n = await nativeStatus().catch(() => null);
      facts = { standing: !!row0.standing, since: row0.armedAt ?? null, lastUsedAt: row0.lastUsedAt ?? null, launcherStartedAt: n?.startedAt ?? null, armedBeforeThisStart: n?.startedAt != null && row0.armedAt != null ? row0.armedAt < n.startedAt : null };
      status = !row0.standing ? 'Fail' : facts.armedBeforeThisStart === true ? 'Pass' : 'Needs owner look';
      if (status === 'Needs owner look') facts.ownerQuestion = 'Did you restart LocAI after turning it on? (This launcher does not report its start time.)';
      break;
    }
    case 'B.2': {
      // Round 2 (CORR-06): the refusal must come from the revoked consent, not from a stopped LocAI Senses; the consent is
      // put back even if something fails, and a failed restore is reported.
      const c = await nativeConsent().catch(() => null), before = c?.capabilities.find(x => x.id === 'calendar-read');
      if (!before?.armed) return blocked('Calendar reading is off.');
      const n = await nativeStatus().catch(() => null);
      if (n?.apps?.senses?.state !== 'ready') return blocked(`LocAI Senses is ${n?.apps?.senses?.state ?? 'not reachable'}, so a refusal would not prove the revoke. Start it (Check Readiness does) and run again.`);
      let read!: Awaited<ReturnType<typeof dispatchCapability>>, refusedMs!: number, restoreError: string | null = null;
      try {
        const t0 = performance.now();
        await nativeConsentDisarm('calendar-read');
        read = await dispatchCapability({ id: 'sense.calendar.read', requestedBy: 'system', args: { start: new Date().toISOString(), end: new Date(Date.now() + 86400000).toISOString() }, why: 'LocAI smoke B.2 (must be refused)' });
        refusedMs = Math.round(performance.now() - t0);
      } finally {
        try { await nativeConsentArm('calendar-read', before.standing ? { standing: true } : {}); } catch (e) { restoreError = String((e as Error)?.message ?? e).slice(0, 200); }
        await refreshCapabilityInputs().catch(() => undefined);
      }
      const after = (await nativeConsent().catch(() => null))?.capabilities.find(x => x.id === 'calendar-read');
      const reason = String(read?.reason ?? '');
      const cause = /is off in LocAI|consent/i.test(reason) ? 'consent-revoked' : /LocAI Senses|not running|unavailable|not ready/i.test(reason) ? 'senses-unavailable' : reason ? 'other' : 'none';
      facts = { sensesBefore: 'ready', readStatus: read?.status ?? null, readReason: reason || null, refusalCause: cause, refusedWithinMs: refusedMs, restored: !!after?.armed, restoredStanding: !!after?.standing, standingBefore: !!before.standing, restoreError };
      status = !after?.armed || (before.standing && !after.standing) ? 'Fail' : read?.status === 'refused' && cause === 'consent-revoked' ? 'Pass' : read?.status === 'refused' ? 'Unknown' : 'Fail';
      if (!after?.armed) facts.why = 'Your calendar consent was NOT restored. Turn it back on in Native capabilities.';
      break;
    }
    case 'B.3': {
      const h = need(); const m = modeProblem(h); if (m) return blocked(m);
      const snap = await taiCapabilitySnapshot({ force: true }).catch(() => null), cal = snap?.entries.find(e => e.id === 'sense.calendar.read');
      if (!cal || !cal.enabled || cal.readiness !== 'ready' || cal.approval.policy !== 'auto') return blocked(cal ? (consentOffReason(cal) ?? `Calendar reading is ${!cal.enabled ? 'switched off in What TAI can do' : cal.readiness}${cal.readinessReason ? `: ${cal.readinessReason.replace(/\.+$/, '')}` : ''}.`) : 'LocAI could not read its capability snapshot.',
        { access: cal ? { readiness: cal.readiness, enabled: cal.enabled, policy: cal.approval.policy, policySource: cal.approval.source, macOS: cal.access?.platform ?? null, locaiConsent: cal.access?.localConsent ?? null, kind: cal.access?.localKind ?? null } : null });
      const rows: Array<Record<string, unknown>> = [];
      for (const q of ["What's on my calendar tomorrow?", "What's on my calendar on Monday?", "What's on my calendar in 3 days?"]) {
        const r = await smokeTurn(h, q, 90000);
        // At the owner's request: TAI's actual words for the calendar checks (they may contain your event titles).
        rows.push({ question: q, ...row(r), replyText: (r.reply?.generatedText ?? '').slice(0, 800), dateGuard: r.route?.dateGuard ?? null, asked: new Date().toString() });
        if (r.outcome !== 'completed') break;   // round 2 (CORR-06): a cancelled or timed-out turn ends the check; no meaningless not-sent rows
      }
      facts = { rows, ownerQuestion: 'Is every day, weekday and date in these replies right for your calendar? (KNOWN-DATE-01)' };
      const bad = rows.length < 3 || rows.some(r => r.outcome !== 'completed');
      if (bad) facts.why = `The check stopped at a turn that did not end cleanly (${String(rows.at(-1)?.outcome)}; session ${JSON.stringify(rows.at(-1)?.sessionAfter ?? null)}).`;
      status = bad ? 'Unknown' : rows.every(r => r.read === 'host-first' && r.answeredBy === 'apple') ? 'Needs owner look' : 'Fail';
      if (status === 'Fail') facts.why = 'A recognized calendar question was not answered host-first by Apple Intelligence (see read and answeredBy).';
      break;
    }
    case 'B.4': {
      // Round 2 (CORR-05): the comparison counts only when the tool sample provably ran Apple's calendar tool.
      // Round 3: the tool sample runs FIRST (round 2's ran right after a host-first read of the same day, already in Apple's
      // session, and Apple answered without the tool), and each sample is classified separately.
      const h = need(); const m = modeProblem(h); if (m) return blocked(m);
      const tool = await smokeTurn(h, 'What appointments are coming up tomorrow?', 90000);
      const proof = modelToolProof(tool);
      if (tool.outcome !== 'completed') { facts = { modelTool: row(tool), modelToolClass: calendarSampleClass(tool), why: 'The tool sample did not end cleanly; the comparison was not run.' }; status = 'Unknown'; break; }
      const hostFirst = await smokeTurn(h, "What's on my calendar tomorrow?", 90000);
      facts = { order: 'model-tool first, then host-first', modelTool: row(tool), modelToolClass: calendarSampleClass(tool), hostFirst: row(hostFirst), hostFirstClass: calendarSampleClass(hostFirst),
        modelToolProven: proof.proven, modelToolCause: proof.cause, v6862HeldAppleRound3: '3.8–4.5 s (plan §3.5)', v6861QwenPathRound3: '8.5 s (calendar question, plan §3.5)' };
      const a = hostFirst.firstAudioMs, b = tool.firstAudioMs;
      status = hostFirst.outcome !== 'completed' ? 'Unknown' : hostFirst.route?.read !== 'host-first' ? 'Fail' : a == null ? 'Unknown'
        : !proof.proven ? 'Unknown' : a <= 8500 && (b == null || a < b) ? 'Pass' : 'Fail';
      if (!proof.proven) facts.why = `No model-tool comparison: the tool sample did not provably run Apple’s calendar tool (${proof.cause}). The host-first number alone is not a comparison.`;
      break;
    }
    case 'B.5': {
      const h = need(); const m = modeProblem(h); if (m) return blocked(m);
      const snap = await taiCapabilitySnapshot({ force: true }).catch(() => null), cal = snap?.entries.find(e => e.id === 'sense.calendar.read');
      if (!snap?.letTaiDecide) return blocked('“Let TAI decide” is off, so Apple is offered no tools. Turn it on in What TAI can do.');
      if (!cal || !cal.enabled || cal.readiness !== 'ready' || cal.approval.policy !== 'auto') return blocked(cal ? (consentOffReason(cal) ?? `Calendar reading is ${!cal.enabled ? 'switched off' : cal.readiness}.`) : 'LocAI could not read its capability snapshot.');
      const r = await smokeTurn(h, 'What appointments are coming up tomorrow?', 90000);
      const proof = modelToolProof(r);
      facts = { turn: row(r), modelToolProven: proof.proven, cause: proof.cause, replyText: (r.reply?.generatedText ?? '').slice(0, 800) };
      // Routing is this check's purpose: a turn that ended cleanly without the tool is a Fail, with its cause category.
      status = r.outcome !== 'completed' ? 'Unknown' : proof.proven ? 'Pass' : 'Fail';
      break;
    }
    case 'R.1': {
      if (!host?.readiness) return blocked('Open TAI (Test Lab) so the panel can use Check Readiness.');
      const before = host.session();
      const report = await host.readiness();
      const after = host.session();
      const untouched = after.epoch === before.epoch && after.sessionId === before.sessionId && !!after.captureActive === !!before.captureActive && after.turns.length === before.turns.length;
      facts = { mode: report.mode, overall: report.overall, ms: report.ms, items: report.items.map(i => ({ id: i.id, state: i.state, reason: i.reason ?? null, action: i.action ?? null, started: !!i.started, ms: i.ms })),
        guarantees: report.guarantees, sessionUntouched: untouched, microphoneOnAfter: !!after.captureActive,
        ownerQuestion: 'Are the reasons shown for anything not ready true for your Mac? Did LocAI Senses and LocAI Voice show as running afterwards?' };
      status = !untouched || (!before.captureActive && after.captureActive) ? 'Fail' : report.overall === 'ready' ? 'Pass' : 'Needs owner look';
      break;
    }
    case 'R.2': {
      const s = host?.session();
      facts = { sessionMode: s?.mode ?? null, sessionState: s?.state ?? null, microphoneOn: !!s?.captureActive, ownerQuestion: 'Did Enter and Send both get answers with the microphone off, and was your text kept whenever something could not be sent?' };
      status = 'Needs owner look';
      break;
    }
    case 'R.3': {
      const h = need(); const m = modeProblem(h, ['qwen-apple', 'apple-intelligence', 'qwen-local']); if (m) return blocked(m);
      const voice = h.session().voice.id;
      if (!isQwenVoice(voice)) return blocked('This session is not using a Qwen voice; nothing can be held.');
      const original = loadTtsPrefs(), since = Date.now();
      if (h.session().activeResponseId) return blocked('Wait for the current reply to finish before preparing a cold voice check.');
      let cold: Awaited<ReturnType<typeof prepareColdVoiceCheck>>;
      try { cold = await prepareColdVoiceCheck(voice!); } catch (e) { return blocked(`Cold preparation: ${(e as Error).message}`); }
      let first: SmokeTurn, second: SmokeTurn | null = null;
      try { saveTtsPrefs({ warmWaitMs: 1000, appleWhileWarming: false }); first = await smokeTurn(h, 'Hello TAI, say one short sentence.', 60000); }
      finally { saveTtsPrefs({ warmWaitMs: original.warmWaitMs, appleWhileWarming: original.appleWhileWarming }); await cold.release(); }
      const heldReason = first.reply?.speechPlayback?.held ?? first.reply?.textOnlyReason ?? null;
      if (first.outcome === 'completed') second = await smokeTurn(h, 'Thanks. And one more short sentence, please.', 60000);
      const appleFallbacks = ttsFallbacks().filter(f => f.at >= since).map(f => f.reason);
      facts = { coldPrepared: { state: cold.state, at: cold.at }, first: row(first), second: second ? row(second) : null, heldReason, heldSentences: first.reply?.speechPlayback?.heldSentences ?? null, spokenSentences: first.reply?.speechPlayback?.sentences ?? 0, appleFallbacks, restoredWait: loadTtsPrefs().warmWaitMs === original.warmWaitMs && loadTtsPrefs().appleWhileWarming === original.appleWhileWarming, voiceDiagnostics: voiceDiagnostics(since), synthesisReceipts: await ttsReceipts(since) };
      const released = (t: SmokeTurn | null) => !!t?.sessionAfter && !t.sessionAfter.activeResponseId && !['responding', 'speaking', 'deciding'].includes(t.sessionAfter.state);
      if (first.outcome === 'completed' && !heldReason && first.reply?.delivery === 'heard' && released(first) && second?.outcome === 'completed' && released(second)) { status = 'Needs owner look'; facts.coldStartResult = 'Pass'; facts.heldRecoveryResult = 'Not exercised: cold voice spoke within its deadline'; break; }
      status = first.outcome !== 'completed' ? 'Fail'
        // Round 3: a held sentence no longer mutes the reply; later sentences may be heard in the same Qwen voice.
        : !!heldReason && ['text-only', 'heard'].includes(first.reply?.delivery ?? '') && !!first.reply?.generatedText && !appleFallbacks.length && released(first) && second?.outcome === 'completed' && released(second) ? 'Pass' : 'Fail';
      if (status === 'Fail') facts.why = first.outcome !== 'completed' ? `The held reply did not end (${first.outcome}); session ${JSON.stringify(first.sessionAfter)}.` : 'The reply ended, but the text, the session release or the next turn was not right (see first/second).';
      break;
    }
    default: return { id, status: 'Unknown', at: Date.now(), facts: { reason: 'Unknown check.' } };
  }
  return { id, status, at: Date.now(), facts };
}

/** Export contract: no forbidden payload keys and only the declared status labels. Reply text only in section B. */
export function smokeReportProblems(results: readonly SmokeResult[]): string[] {
  const bad: string[] = [];
  const forbidden = /"(?:audio|audioBase64|pcm16|transcript|segments|apiKey|token|body)":/;
  for (const r of results) {
    if (!SMOKE_STATUSES.includes(r.status)) bad.push(`${r.id}: undeclared status ${r.status}`);
    const text = JSON.stringify(r.facts);
    if (forbidden.test(text)) bad.push(`${r.id}: a forbidden field`);
    if (/"replyText":/.test(text) && !r.id.startsWith('B.')) bad.push(`${r.id}: reply text outside the calendar checks`);
  }
  return bad;
}
export function smokeReport(results: readonly SmokeResult[] = Object.values(smokeState.results)): string {
  return JSON.stringify({ build: `v${SMOKE_VERSION}-stage-1-round-${SMOKE_ROUND}`, at: new Date().toISOString(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    sections: SMOKE_SECTIONS.map(s => ({ id: s.id, title: s.title, results: results.filter(r => SMOKE_CHECKS.find(c => c.id === r.id)?.section === s.id) })),
    exportProblems: smokeReportProblems(results), acceptance: 'pending-owner',
    privacy: 'Scalars, ids and LocAI’s own smoke items; TAI’s reply text only for the calendar checks (section B), at your request. No note bodies, transcripts or audio.' }, null, 2);
}
