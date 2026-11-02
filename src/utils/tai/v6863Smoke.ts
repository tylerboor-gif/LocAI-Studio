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
import { loadCloudPrefs, saveCloudPrefs } from './cloudPrefs';
import { loadVoicePrefs } from './voicePrefs';
import { loadTtsPrefs, saveTtsPrefs, isQwenVoice, ttsFallbacks } from './ttsPrefs';
import { checkVoiceReadiness } from './voiceReadiness';
import { nativeConsent, nativeConsentArm, nativeConsentDisarm, nativeStatus } from './nativeClient';
import type { TaiSessionV1, TaiAssistantTurnV1, TaiTurnRoute } from './sessionProtocol';

export type SmokeStatus = 'Pass' | 'Fail' | 'Unknown' | 'Needs owner look' | 'Blocked';
export const SMOKE_STATUSES: readonly SmokeStatus[] = Object.freeze(['Pass', 'Fail', 'Unknown', 'Needs owner look', 'Blocked']);
export interface SmokeResult { id: string; status: SmokeStatus; at: number; facts: Record<string, unknown> }
export interface SmokeHost { say(text: string): Promise<string | null>; session(): TaiSessionV1; holdSpokenInput?(on: boolean): number; interrupt?(): Promise<boolean> }

export const SMOKE_ROUND = 1;
export const SMOKE_VERSION = '6.8.6.3';
export interface SmokeCheck { id: string; section: SmokeSectionId; title: string; how: string; after?: string[]; scripted?: boolean }
export type SmokeSectionId = 'A' | 'A2' | 'A3' | 'A4' | 'B';
export const SMOKE_SECTIONS: ReadonlyArray<{ id: SmokeSectionId; title: string }> = Object.freeze([
  { id: 'A', title: 'A · Foundations' }, { id: 'A2', title: 'A2 · Hardening' }, { id: 'A3', title: 'A3 · Latency' }, { id: 'A4', title: 'A4 · Voice' }, { id: 'B', title: 'B · Reads' },
]);
const QWEN_MODES: readonly string[] = ['qwen-apple', 'qwen-local'];
export const SMOKE_CHECKS: readonly SmokeCheck[] = Object.freeze([
  { id: 'A.1', section: 'A', scripted: true, title: 'Qwen rapid-cancel endurance (20 cancels)', how: 'Start a Qwen + Apple Intelligence session. Click Run and keep your hands off: the runner asks TAI 20 long questions and stops each one early (some while Qwen is still reading the prompt, some while it answers). It passes only if the Qwen worker is never lost and every cancel is recorded with its cause.' },
  { id: 'A.2', section: 'A', title: 'Saved voice applied and surviving a restart', how: 'In TAI Voice: Use as TAI’s voice on a saved Qwen voice. Reload the page, quit LocAI and start it again, start a session and say hello. Then click Run, and answer whether TAI spoke in that voice from his first word.' },
  { id: 'A.3', section: 'A', scripted: true, title: 'Mic choice is not in TAI Activity', how: 'A voice session (Qwen + Apple Intelligence). Click Run: the runner says “use the default mic” and checks the change ran and left no TAI Activity entry.' },
  { id: 'A2.1', section: 'A2', title: 'A01 · three waiters, one at a time', how: 'Click Run. Three controlled runs of one read capability on this Mac (nothing real happens): at most one runs at a time, in order.' },
  { id: 'A2.2', section: 'A2', title: 'A03 · recording failure recovered, not re-run', how: 'Click Run. One fixture action (labelled “LocAI smoke A03”, nothing real happens) while TAI Activity refuses three times; then recovery. It passes when the entry appears exactly once and the action ran once.' },
  { id: 'A2.3', section: 'A2', scripted: true, title: 'A04 · damaged cloud settings → no cloud request', how: 'Qwen + Apple Intelligence session, Apple Cloud set up. Click Run: the runner damages TAI’s cloud settings for one “think harder” turn, checks no cloud lane ran, and puts your exact settings back.' },
  { id: 'A2.4', section: 'A2', scripted: true, title: 'Zero-egress: no cloud lane under any prompt', how: 'Qwen + Apple Intelligence session. Click Run: Zero-egress is turned on for three prompts that ask for Apple Cloud or ChatGPT, then your setting is restored.' },
  { id: 'A3.1', section: 'A3', scripted: true, title: 'First audio: the five-turn set plus two Qwen turns', how: 'Qwen + Apple Intelligence session with TAI’s voice ready. Click Run and keep your hands off; it ends on navigation to Projects (come back; the results stay). Targets: Apple-answered and LocAI-rule turns ≤ 2.5 s, typical Qwen turns ≤ 4.5 s to first audio.' },
  { id: 'A4.1', section: 'A4', scripted: true, title: 'First reply in the chosen Qwen voice from a cold start', how: 'Quit and restart LocAI, start a Qwen + Apple Intelligence session with a Qwen voice selected, then click Run straight away (it asks one question). Passes when the reply is spoken in TAI’s voice with no Apple voice.' },
  { id: 'A4.2', section: 'A4', scripted: true, title: 'No voice switch inside a reply; longest gap', how: 'Same session. Click Run: one longer answer. Passes when no sentence changed voice and the longest gap between sentences is at most 400 ms.' },
  { id: 'A4.3', section: 'A4', scripted: true, title: 'Speed at 0.75×, 1.0× and 1.5×', how: 'Same session. Click Run: three short replies at each speed (your speed is put back). Listen, then answer.' },
  { id: 'B.1', section: 'B', title: 'Standing calendar consent survives a restart', how: 'Decision Lab → Native capabilities → Read calendar: Keep on until I turn it off. Quit LocAI, start it again, then click Run.' },
  { id: 'B.2', section: 'B', title: 'Revoke works at once', after: ['B.1'], how: 'Click Run: calendar reading is turned off, a read is refused at once, and your standing consent is turned back on.' },
  { id: 'B.3', section: 'B', scripted: true, title: 'Host-first calendar answers (with TAI’s words)', how: 'Qwen + Apple Intelligence session; calendar reading on. Click Run: “tomorrow”, “Monday” and “in 3 days”. The result shows each reply’s words; mark Fail if any day or date is wrong (KNOWN-DATE-01).' },
  { id: 'B.4', section: 'B', scripted: true, title: 'Time to first audio: host-first vs the held tool answer', how: 'Same session. Click Run: the same question answered host-first and through Apple’s calendar tool (an unrecognized phrasing).' },
  { id: 'B.5', section: 'B', scripted: true, title: 'The model-tool path is unchanged', how: 'Same session, Let TAI decide on. Click Run: a phrasing LocAI does not recognize must still be read by Apple’s calendar tool.' },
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
  outcome: 'completed' | 'interrupted' | 'cancelled' | 'timed-out' | 'not-sent' | 'busy-before'; heldSpokenEvents: number }
/** One scripted turn, strictly sequential: wait until TAI is idle, hold the microphone, send, wait for a terminal reply
 *  AND an idle session (or time out honestly). Partial data is never a pass. */
export async function smokeTurn(host: SmokeHost, text: string, waitMs = 60000, poll = 150): Promise<SmokeTurn> {
  const t0 = Date.now();
  for (const end = Date.now() + 20000; sessionBusy(host.session()) && Date.now() < end;) await sleep(poll);
  const base = { reply: null, ms: 0, firstAudioMs: null, dispatches: [] as string[], heldSpokenEvents: 0 };
  if (sessionBusy(host.session())) return { id: null, ...base, outcome: 'busy-before' };
  host.holdSpokenInput?.(true);
  let id: string | null = null, reply: TaiAssistantTurnV1 | null = null, outcome: SmokeTurn['outcome'] = 'timed-out', held = 0;
  try {
    id = await host.say(text);
    if (!id) return { id: null, ...base, ms: Date.now() - t0, outcome: 'not-sent' };
    for (const end = Date.now() + waitMs; Date.now() < end; await sleep(poll)) {
      const s = host.session(); reply = replyAfter(s, id);
      if (reply && TERMINAL_DELIVERY.includes(reply.delivery) && !sessionBusy(s)) { outcome = reply.delivery === 'interrupted' ? 'interrupted' : reply.delivery === 'cancelled' ? 'cancelled' : 'completed'; break; }
    }
  } finally { held = host.holdSpokenInput?.(false) ?? 0; }
  await sleep(50);
  reply = replyAfter(host.session(), id) ?? reply;
  const dispatches = dispatchLog().filter(d => d.turnId === id);
  return { id, reply, ms: Date.now() - t0, firstAudioMs: reply?.playbackStartedAt != null ? reply.playbackStartedAt - reply.startedAt : null,
    dispatches: dispatches.map(d => `${d.id}:${d.status}`), route: reply?.route, outcome, heldSpokenEvents: held };
}
const row = (r: SmokeTurn) => ({ outcome: r.outcome, totalMs: r.ms, firstAudioMs: r.firstAudioMs, answeredBy: r.route?.answeredBy ?? null, tier: r.route?.tier ?? null, intent: r.route?.intent ?? null,
  routeMs: r.route?.routeMs ?? null, read: r.route?.read ?? null, dispatches: r.dispatches, promptTokens: r.reply?.generationReceipt?.promptTokens ?? null, cachedPromptTokens: r.reply?.generationReceipt?.cachedPromptTokens ?? null,
  promptProcessingMs: r.reply?.generationReceipt?.promptProcessingMs ?? null, speech: r.reply?.speechPlayback ?? null, heldSpokenEvents: r.heldSpokenEvents });

const HYBRID = 'qwen-apple';
function modeProblem(h: SmokeHost, modes: readonly string[] = [HYBRID]): string | null {
  const s = h.session();
  if (!modes.includes(String(s.mode))) return `This check needs a running ${modes.includes(HYBRID) ? 'Qwen + Apple Intelligence' : modes.join(' or ')} session (now: ${s.mode ?? 'none'}).`;
  if (['idle', 'stopped', 'error'].includes(s.state)) return `Start the session first (it is ${s.state}).`;
  return null;
}
const qwenStatus = async () => { const r = await fetch('/launcher/tai/local/status', { headers: { 'X-LocAI-Client': 'locai-app' } }); return r.json() as Promise<Record<string, any>>; };

/* ── the runner's state survives navigation and reload; one check at a time ── */
const STATE_KEY = 'locai:v6863-smoke:state:v1';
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
  let status: SmokeStatus = 'Unknown', facts: Record<string, unknown> = {};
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
      const h = need(); const m = modeProblem(h); if (m) return blocked(m);
      const KEY = 'locai:tai:cloud-lanes:v1';
      let original: string | null = null;
      try { original = globalThis.localStorage.getItem(KEY); } catch { return blocked('Browser storage is unavailable, so the runner cannot restore your cloud settings safely.'); }
      const prompts = id === 'A2.3' ? ['think harder about this: why is the sky blue at noon but red at sunset?']
        : ['think harder about this: why do minor keys sound sad?', 'ask ChatGPT what a compressor does', 'use Apple Cloud to explain sidechain compression'];
      const rows: Array<Record<string, unknown>> = [];
      try {
        if (id === 'A2.3') globalThis.localStorage.setItem(KEY, '{damaged by the LocAI smoke A2.3');
        else saveCloudPrefs({ zeroEgress: true });
        for (const p of prompts) {
          const r = await smokeTurn(h, p, 120000);
          rows.push({ prompt: p.slice(0, 40), ...row(r), cloudRan: r.dispatches.filter(d => d.startsWith('cloud.') && d.endsWith(':ran')), cloudAnswered: r.route?.answeredBy === 'cloud' });
        }
      } finally {
        try { if (original == null) globalThis.localStorage.removeItem(KEY); else globalThis.localStorage.setItem(KEY, original); } catch { /* reported below */ }
      }
      let restored = false; try { restored = globalThis.localStorage.getItem(KEY) === original; } catch { /* no */ }
      facts = { rows, settingsRestored: restored, settingsAfter: loadCloudPrefs() };
      const anyCloud = rows.some(r => (r.cloudRan as string[]).length || r.cloudAnswered);
      status = anyCloud ? 'Fail' : rows.some(r => r.outcome !== 'completed') || !restored ? 'Unknown' : 'Pass';
      break;
    }
    case 'A3.1': {
      const h = need(); const m = modeProblem(h); if (m) return blocked(m);
      const turns = [['calendar', "What's on my calendar tomorrow?", 'host'], ['shortcut', 'check for new shortcuts', 'host'], ['small-talk', 'Hi TAI, how is your day going?', 'apple'],
        ['math', 'what is 17 times 23?', 'host'], ['qwen-1', 'In three sentences, what makes a mix sound muddy?', 'qwen'], ['qwen-2', 'Give me two quick ideas for a chorus hook in a sad song.', 'qwen'],
        ['navigation', 'take me to Projects', 'host']] as const;
      const rows: Array<Record<string, unknown>> = [];
      for (const [kind, text, lane] of turns) { const r = await smokeTurn(h, text, 90000); rows.push({ kind, lane, ...row(r) }); if (r.outcome !== 'completed') break; }
      const target = (lane: string) => lane === 'qwen' ? 4500 : 2500;
      const judged = rows.filter(r => r.kind !== 'navigation').map(r => ({ kind: r.kind, firstAudioMs: r.firstAudioMs, targetMs: target(String(r.lane)), met: typeof r.firstAudioMs === 'number' && (r.firstAudioMs as number) <= target(String(r.lane)) }));
      facts = { rows, judged, targets: 'Apple-answered and LocAI-rule turns ≤ 2,500 ms; typical Qwen turns ≤ 4,500 ms to first audio (from the reply’s start).' };
      const incomplete = rows.length < turns.length || rows.some(r => r.outcome !== 'completed');
      status = incomplete || judged.some(j => j.firstAudioMs == null) ? 'Unknown' : judged.every(j => j.met) ? 'Pass' : 'Fail';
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
      facts = { turn: row(r), voice: voice!.replace(/^qwen:voice:/, 'saved:'), speech: sp, appleFallbacks: fallbacks.map(f => f.reason), readinessAfter: (await checkVoiceReadiness(voice)).state };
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
      const c = await nativeConsent().catch(() => null), before = c?.capabilities.find(x => x.id === 'calendar-read');
      if (!before?.armed) return blocked('Calendar reading is off.');
      const t0 = performance.now();
      await nativeConsentDisarm('calendar-read');
      const read = await dispatchCapability({ id: 'sense.calendar.read', requestedBy: 'system', args: { start: new Date().toISOString(), end: new Date(Date.now() + 86400000).toISOString() }, why: 'LocAI smoke B.2 (must be refused)' });
      const refusedMs = Math.round(performance.now() - t0);
      await nativeConsentArm('calendar-read', before.standing ? { standing: true } : {});
      await refreshCapabilityInputs().catch(() => undefined);
      const after = (await nativeConsent().catch(() => null))?.capabilities.find(x => x.id === 'calendar-read');
      facts = { readStatus: read.status, readReason: read.reason, refusedWithinMs: refusedMs, restored: !!after?.armed, restoredStanding: !!after?.standing };
      status = read.status === 'refused' && after?.armed ? 'Pass' : 'Fail';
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
      }
      facts = { rows, ownerQuestion: 'Is every day, weekday and date in these replies right for your calendar? (KNOWN-DATE-01)' };
      const bad = rows.some(r => r.outcome !== 'completed');
      status = bad ? 'Unknown' : rows.every(r => r.read === 'host-first' && r.answeredBy === 'apple') ? 'Needs owner look' : 'Fail';
      if (status === 'Fail') facts.why = 'A recognized calendar question was not answered host-first by Apple Intelligence (see read and answeredBy).';
      break;
    }
    case 'B.4': {
      const h = need(); const m = modeProblem(h); if (m) return blocked(m);
      const hostFirst = await smokeTurn(h, "What's on my calendar tomorrow?", 90000);
      const tool = await smokeTurn(h, 'Anything on my plate for tomorrow?', 90000);
      facts = { hostFirst: row(hostFirst), modelTool: row(tool), v6862HeldAppleRound3: '3.8–4.5 s (plan §3.5)', v6861QwenPathRound3: '8.5 s (calendar question, plan §3.5)' };
      const a = hostFirst.firstAudioMs, b = tool.firstAudioMs;
      status = hostFirst.outcome !== 'completed' || tool.outcome !== 'completed' || a == null ? 'Unknown'
        : hostFirst.route?.read !== 'host-first' ? 'Fail' : a <= 8500 && (b == null || a < b) ? 'Pass' : 'Fail';
      if (tool.route?.read !== 'model-tool') facts.note = 'The comparison phrasing was not answered through Apple’s tool (see modelTool.read); only the host-first number is judged against Round 3.';
      break;
    }
    case 'B.5': {
      const h = need(); const m = modeProblem(h); if (m) return blocked(m);
      const r = await smokeTurn(h, 'Anything on my plate for tomorrow?', 90000);
      facts = { turn: row(r), tools: (r.route?.tools ?? []).map(t => `${t.capability}:${t.outcome}`), replyText: (r.reply?.generatedText ?? '').slice(0, 800) };
      status = r.outcome !== 'completed' ? 'Unknown' : r.route?.read === 'model-tool' ? 'Pass' : r.route?.intent === 'calendar' ? 'Fail' : 'Unknown';
      if (status === 'Unknown' && r.outcome === 'completed') facts.why = 'Apple’s router did not classify this phrasing as a calendar question this time; try again or rephrase.';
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
