// ── smoke686.ts (v6.8.6 Gate S) — TEMPORARY automated owner-Mac smoke checks. Removed in Gate H. ──
//
// Everything the cloud build could not test runs here, on the owner's Mac, through the same production paths TAI uses:
// LocAI Senses' Shortcuts module (Apple Cloud and MacGPT reachability from Senses.app), LocAI Voice's microphone choice
// and echo-cancellation test, Desk View and iPhone Mirroring captures, the deliberating look and the native build.
// Each check reports Pass / Fail / Unknown / Needs owner look with a one-line reason, its timing and raw diagnostics.
// A missing signal is never a Pass. The exported report holds no images, no personal data and no prompt text except
// the fixed test sentence.
import { nativeStatus, nativeCapabilities, nativeBuild, nativeInvoke, voiceLevels, type NativeStatus } from './nativeClient';
import { runShortcut, listTaiShortcuts, cancelShortcut, LANE_SHORTCUTS, SMOKE_MISSING_SHORTCUT, ShortcutRunError } from './senses/shortcuts';
import { withCloudLanes } from './brains/cloudLane';
import { listMicInputs, type MicInput } from './micPrefs';
import { launcherSpeechBridge, type HelperEvent } from './appleSpeechAdapter';
import { lookCameras, captureLook, discardCapture, ensureVisionReady, lookState } from './senses/look';
import { screenTargets } from './senses/vision';
import { appleContextBasis, appleContextTokens, noteAppleContextTokens } from '../governor/apple';
import { horizonDebug } from '../../components/tai/horizon/horizonBus';
import { setTaiVisualOverride } from '../../components/tai/visualOverride';
import type { TaiRuntimeVisual } from '../../components/tai/taiModel';
import type { TaiResponder, TaiResponderContext } from './responder';
import type { TaiTurnRoute } from './sessionProtocol';

/** Shown only on the v6.8.6 build branch until Gate H removes this module, its panel and its mount. */
export const SMOKE_686_ENABLED = true;
export const SMOKE_PROMPT = 'Reply with exactly: PCC test complete.';
export const ESCALATION_PROMPT = 'Think harder: what is 17 times 23? Answer with just the number.';
export const CANCEL_PROMPT = 'Write a careful 500-word explanation of how mechanical clocks keep time. This is a LocAI cancel test.';
export const SMOKE_EXPECTED = 'PCC test complete.';
export const ECHO_PASSAGE = 'This is LocAI’s echo test. I am reading a short passage aloud so the microphone can hear me. If you can hear these words, the test is working. The quick brown fox jumps over the lazy dog.';

export type SmokeStatus = 'pass' | 'fail' | 'unknown' | 'owner-look' | 'not-run' | 'running';
export interface OwnerLook { id: string; question: string; answer: 'pass' | 'fail' | null }
export interface SmokeOutcome { status: SmokeStatus; reason: string; diagnostics: Record<string, unknown>; ownerLooks?: OwnerLook[]; thumbnails?: Array<{ label: string; dataUri: string }> }
export interface SmokeResult extends SmokeOutcome { id: string; title: string; ms: number; at: number }
export interface SmokeCheck { id: string; title: string; note?: string; run(ctx: SmokeContext): Promise<SmokeOutcome> }
export interface SmokeContext { signal: AbortSignal; log(line: string): void }

const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>((r, j) => { const t = setTimeout(r, ms); signal?.addEventListener('abort', () => { clearTimeout(t); j(new DOMException('Stopped', 'AbortError')); }, { once: true }); });
const msg = (e: unknown) => String((e as Error)?.message ?? e).slice(0, 400);
const out = (status: SmokeStatus, reason: string, diagnostics: Record<string, unknown> = {}, extra: Partial<SmokeOutcome> = {}): SmokeOutcome => ({ status, reason, diagnostics, ...extra });
const shortcutDiag = (e: ShortcutRunError) => ({ outcome: e.outcome, message: e.message, exitCode: e.result.exitCode, ms: e.result.ms, heartbeats: e.result.heartbeats, stderr: e.result.stderr, note: e.result.note ?? null });

async function pollBuild(signal: AbortSignal): Promise<NativeStatus> {
  for (let i = 0; i < 400; i++) { const s = await nativeStatus(); if (!s.building) return s; await sleep(1500, signal); }
  return nativeStatus();
}

/* ── speech helpers (LocAI Voice through the launcher; the panel refuses while a TAI session is live) ── */
function speech() {
  const bridge = launcherSpeechBridge();
  const events: Array<HelperEvent & { at: number }> = [];
  const ac = new AbortController();
  void bridge.events(e => { events.push({ ...e, at: Date.now() }); }, ac.signal).catch(() => undefined);
  const waitFor = async (pred: (e: HelperEvent) => boolean, ms: number, from = 0) => { const end = Date.now() + ms; while (Date.now() < end) { const hit = events.slice(from).find(pred); if (hit) return hit; await sleep(50); } return null; };
  return {
    events, waitFor, close: () => ac.abort(),
    launch: () => bridge.post('/tai/speech/launch'),
    command: (body: Record<string, unknown>) => bridge.post('/tai/speech/command', body),
  };
}
const MIC_START_WAIT_MS = 30000;
async function capture2s(sp: ReturnType<typeof speech>, input: MicInput | null, signal: AbortSignal, vp = false) {
  const from = sp.events.length;
  const r = await sp.command({ cmd: 'start', locale: 'en-US', maxSeconds: 60, ...(input ? { inputUID: input.uid } : {}), ...(vp ? { voiceProcessing: true } : {}) });
  if (!r.ok) return { started: false, error: String((r.body as { error?: string })?.error ?? r.status) };
  // Owner-Mac round 2: the iPhone (Continuity) microphone can take well over 8 s to connect the first time it is chosen;
  // TAI's own voice path waits for it, so the check waits up to 30 s and reports how long the start took.
  const t0 = Date.now();
  const started = await sp.waitFor(e => e.type === 'micStarted' || e.type === 'error', MIC_START_WAIT_MS, from);
  if (!started || started.type !== 'micStarted') return { started: false, error: started ? String(started.message ?? started.code) : `no micStarted within ${MIC_START_WAIT_MS / 1000} s`, events: sp.events.slice(from).map(e => e.type).slice(0, 40) };
  const startMs = Date.now() - t0;
  await sleep(2000, signal);
  const lv = await voiceLevels().catch(e => ({ error: msg(e) }) as never);
  return { started: true, startMs, input: started.input ?? null, voiceProcessing: started.voiceProcessing ?? null, levelMilli: lv.levelMilli ?? null, levelPeakMilli: lv.levelPeakMilli ?? null, capturing: lv.capturing ?? null, yieldedBuffers: lv.yieldedBuffers ?? null, formatChanges: lv.formatChanges ?? null, from };
}
async function stopCapture(sp: ReturnType<typeof speech>) { const from = sp.events.length; await sp.command({ cmd: 'stop' }); await sp.waitFor(e => e.type === 'micStopped', 5000, from); }

/* ── looks: one still, shown as a panel thumbnail only, then discarded ── */
/** Why TAI's local vision model can't take a look now (a look goes straight to it), or null when it passed its check. */
async function visionNotReady(): Promise<string | null> {
  try { const c = await ensureVisionReady(); return c.passed ? null : c.error?.message ?? 'its readiness check did not pass'; } catch (e) { return msg(e); }
}
async function oneStill(o: { source: 'camera' | 'screen'; deviceId?: string; target?: string }) {
  const c = await captureLook(o);
  try { return { dataUri: c.preview, width: c.width, height: c.height, bytes: c.bytes, captureMs: c.captureMs }; }
  finally { await discardCapture(c.imageRef).catch(() => undefined); }
}

const localStub: TaiResponder = { source: 'qwen-apple', label: 'smoke local stub', streaming: true, async respond() { return '(local fallback: not loaded in the smoke check)'; } };

export const SMOKE_CHECKS: readonly SmokeCheck[] = [
  { id: 'native-build', title: 'Native build and readiness', note: 'Repeats the native check: builds the apps if this branch changed them, and shows compile errors as they are.', async run({ signal }) {
    let s = await nativeStatus();
    if (s.mode !== 'native') return out('fail', `The launcher is in ${s.mode} mode, not native.`, { mode: s.mode });
    const stale = (['voice', 'senses'] as const).filter(a => s.build[a].freshness !== 'fresh');
    if (stale.length) { await nativeBuild(false); s = await pollBuild(signal); }
    const failed = Object.entries(s.lastBuild?.apps ?? {}).filter(([, a]) => a.error);
    const caps = await nativeCapabilities(true, true);
    const modules = Object.fromEntries((['voice', 'senses'] as const).map(a => [a, caps.apps[a].modules.map(m => m.id)]));
    const d = { source: s.source ?? null, freshness: { voice: s.build.voice.freshness, senses: s.build.senses.freshness }, rebuilt: stale, toolchain: s.lastBuild?.toolchain ?? null, warnings: s.lastBuild?.warnings ?? [],
      macOS: s.apps.senses.hello?.os ?? null, builds: { voice: s.apps.voice.hello?.build ?? null, senses: s.apps.senses.hello?.build ?? null }, modules,
      compileErrors: Object.fromEntries(failed.map(([a, r]) => [a, r.compilerOutput ?? r.error])), rebuildReasons: Object.fromEntries(Object.entries(s.lastBuild?.apps ?? {}).map(([a, r]) => [a, r.rebuildReason ?? null])) };
    if (failed.length) return out('fail', `Compile failed: ${failed.map(([a]) => a).join(', ')} (compiler output in diagnostics).`, d);
    if (s.build.voice.freshness !== 'fresh' || s.build.senses.freshness !== 'fresh') return out('fail', 'The apps are not built from this branch’s current sources.', d);
    if (!modules.senses.includes('shortcuts') || !caps.apps.voice.modules.find(m => m.id === 'voice')?.operations.includes('inputs')) return out('fail', 'LocAI Senses has no shortcuts module, or LocAI Voice has no inputs operation.', d);
    return out('pass', `Both apps fresh from ${s.source?.commit?.slice(0, 7) ?? 'this branch'}; shortcuts and inputs present.`, d);
  } },
  { id: 'shortcuts-folder', title: 'Shortcuts folder', async run() {
    const l = await listTaiShortcuts();
    const has = Object.values(LANE_SHORTCUTS).map(n => [n, l.names.includes(n)]);
    const d = { folderMissing: l.folderMissing, count: l.names.length, reserved: Object.fromEntries(has), ms: l.ms };
    if (l.folderMissing) return out('fail', 'No Shortcuts folder named TAI.', d);
    return has.every(([, ok]) => ok) ? out('pass', 'The TAI folder holds TAI Cloud and TAI ChatGPT.', d) : out('fail', `Missing from the TAI folder: ${has.filter(([, ok]) => !ok).map(([n]) => n).join(', ')}.`, d);
  } },
  { id: 'apple-cloud', title: 'Apple Cloud from LocAI Senses (critical)', note: 'Uses a little of your daily Apple Intelligence allowance.', async run({ signal }) {
    let beats = 0;
    try {
      const r = await runShortcut(LANE_SHORTCUTS['apple-cloud'], SMOKE_PROMPT, { auth: { kind: 'lane', lane: 'apple-cloud' }, signal, deadlineMs: 120000, onHeartbeat: () => { beats++; } });
      const text = (r.text ?? '').trim(), d = { text: text.slice(0, 200), ms: r.ms, heartbeats: beats, outputKind: r.outputKind, outputBytes: r.outputBytes };
      return text === SMOKE_EXPECTED ? out('pass', `Answered “${SMOKE_EXPECTED}” in ${(r.ms / 1000).toFixed(1)} s (${beats} heartbeats).`, d) : out('fail', 'Answered, but not with the exact test text.', d);
    } catch (e) { if (e instanceof ShortcutRunError) return out('fail', `${e.outcome}: ${e.message}`, { ...shortcutDiag(e), heartbeats: beats }); throw e; }
  } },
  { id: 'macgpt', title: 'MacGPT from LocAI Senses', note: 'Sends one fixed sentence to OpenAI through Apple’s ChatGPT integration.', async run({ signal }) {
    let beats = 0;
    try {
      const r = await runShortcut(LANE_SHORTCUTS.macgpt, SMOKE_PROMPT, { auth: { kind: 'lane', lane: 'macgpt' }, signal, deadlineMs: 60000, onHeartbeat: () => { beats++; } });
      const text = (r.text ?? '').trim(), d = { text: text.slice(0, 200), ms: r.ms, heartbeats: beats };
      return text === SMOKE_EXPECTED ? out('pass', `Answered in ${(r.ms / 1000).toFixed(1)} s.`, d) : out('fail', 'Answered, but not with the exact test text.', d);
    } catch (e) {
      if (!(e instanceof ShortcutRunError)) throw e;
      if (e.outcome === 'timed-out') return out('unknown', 'No answer within 60 s: a macOS confirmation dialog may be waiting. Check the screen, then run this check again.', { ...shortcutDiag(e), heartbeats: beats });
      return out('fail', `${e.outcome}: ${e.message}`, { ...shortcutDiag(e), heartbeats: beats });
    }
  } },
  { id: 'failure-handling', title: 'Failure handling', async run({ signal }) {
    try { await runShortcut(SMOKE_MISSING_SHORTCUT, null, { auth: { kind: 'smoke-missing' }, signal, deadlineMs: 30000 }); return out('fail', 'A nonexistent shortcut reported success.', {}); }
    catch (e) { if (!(e instanceof ShortcutRunError)) throw e; return e.outcome === 'nonzero-exit' ? out('pass', 'A nonexistent shortcut fails as nonzero-exit with Shortcuts’ own message.', shortcutDiag(e)) : out('fail', `Unexpected outcome ${e.outcome}.`, shortcutDiag(e)); }
  } },
  { id: 'cancel', title: 'Cancel', note: 'Starts one longer TAI Cloud request and cancels it after 2 s (it may still count against the daily limit).', async run() {
    const ac = new AbortController(), t0 = Date.now();
    setTimeout(() => ac.abort(), 2000);
    let outcome = 'none', diag: Record<string, unknown> = {};
    // Owner-Mac round 2: the fixed test sentence came back in under a second, before the cancel, so this asks for longer.
    try { await runShortcut(LANE_SHORTCUTS['apple-cloud'], CANCEL_PROMPT, { auth: { kind: 'lane', lane: 'apple-cloud' }, signal: ac.signal }); outcome = 'finished-before-cancel'; }
    catch (e) { if (!(e instanceof ShortcutRunError)) throw e; outcome = e.outcome; diag = shortcutDiag(e); }
    await sleep(2500);   // SIGTERM, then SIGKILL after 2 s
    const stillRunning = await cancelShortcut();
    const m = (await nativeCapabilities(false, true)).apps.senses.modules.find(x => x.id === 'shortcuts') as unknown as { busy?: boolean; exchangeLeftovers?: number } | undefined;
    const d = { ...diag, outcome, ms: Date.now() - t0, stillRunningAfter: stillRunning, busy: m?.busy ?? null, exchangeLeftovers: m?.exchangeLeftovers ?? null };
    if (outcome === 'finished-before-cancel') return out('unknown', 'The run finished before the 2 s cancel; nothing to cancel.', d);
    return outcome === 'cancelled' && !stillRunning && m?.busy === false && m?.exchangeLeftovers === 0 ? out('pass', 'Stopped cleanly: no process or temp file left.', d) : out('fail', 'The cancel left something behind (see diagnostics).', d);
  } },
  { id: 'escalation', title: 'Escalation path end to end', note: 'One explicit “think harder” turn through TAI’s cloud-lane wrapper and Apple Cloud (the local fallback is a stub here).', async run({ signal }) {
    const routes: TaiTurnRoute[] = [];
    const ctx: TaiResponderContext = { turnIndex: 1, signal, onRoute: r => routes.push(r) };
    // Owner-Mac round 2: inside TAI's full prompt, "Reply with exactly … test" drew a polite refusal from Apple's model,
    // so the turn asks an ordinary question. The plan's criterion is the receipt; the answer must be plain words.
    const text = await withCloudLanes(localStub, { voice: false }).respond(ESCALATION_PROMPT, ctx);
    const c = routes.filter(r => r.cloud).at(-1)?.cloud;
    const d = { answer: text.slice(0, 200), expectedNumberSeen: /\b391\b/.test(text), receipt: c ? { lane: c.lane, state: c.state, destination: c.destination, leftThisMac: c.leftThisMac, memoryIncluded: c.memoryIncluded, sensoryIncluded: c.sensoryIncluded, ms: c.ms, promptChars: c.promptChars, droppedTurns: c.droppedTurns, outcome: c.outcome, reason: c.reason ?? null } : null, heartbeatsSeen: routes.filter(r => r.cloud?.state === 'running' && r.cloud.lastHeartbeatAt).length };
    if (!c) return out('fail', 'No cloud receipt was recorded.', d);
    // Owner-Mac round 2: the receipt alone passed while the answer was RTF markup; the words must arrive too.
    if (!text.trim() || /\\rtf/.test(text)) return out('fail', 'The receipt is complete but the answer is empty or not plain text.', d);
    const ok = c.state === 'answered' && c.lane === 'apple-cloud' && c.destination === 'apple-private-cloud-compute' && c.leftThisMac === true && typeof c.memoryIncluded === 'boolean' && typeof c.sensoryIncluded === 'boolean' && typeof c.ms === 'number';
    return ok ? out('pass', `Receipt complete: Apple Private Cloud Compute, ${((c.ms ?? 0) / 1000).toFixed(1)} s.`, d) : out('fail', c.reason ?? 'The receipt is incomplete or the lane failed.', d);
  } },
  { id: 'deliberating-visual', title: 'Deliberating visual', note: 'Look at TAI: about 3 s each for listening, processing, deliberating and speaking with the mic hot, then ambient.', async run({ signal }) {
    // TaiCompanion draws these through its real scene, Event Horizon and dock ring (visualOverride; presentation only).
    const steps: Array<[TaiRuntimeVisual['state'], boolean]> = [['listening', false], ['processing', false], ['deliberating', false], ['speaking', false], ['listening', true]];
    const readings: Array<Record<string, unknown>> = [];
    try {
      for (const [state, ambient] of steps) {
        setTaiVisualOverride({ runtime: { micOn: true, speaking: state === 'speaking', state, fixture: false, ...(state === 'deliberating' ? { escalation: { lane: 'apple-cloud', shortcut: 'TAI Cloud', elapsedMs: 0 } } : {}) }, ambient });
        await sleep(3000, signal);
        readings.push({ requested: ambient ? 'ambient' : `${state}-hot`, ...horizonDebug(), stage: document.querySelector('[data-tai-runtime]')?.getAttribute('data-tai-runtime') ?? null });
      }
    } finally { setTaiVisualOverride(null); }
    return out('owner-look', 'Renderer readings captured; your judgment needed.', { readings }, { ownerLooks: [
      { id: 'distinct', question: 'Each state looked distinct and the mic marker stayed visible', answer: null },
      { id: 'ambient', question: 'Ambient looked unchanged', answer: null }] });
  } },
  { id: 'microphones', title: 'Microphones', note: 'Captures 2 s from each microphone. Nothing is recorded or kept.', async run({ signal }) {
    const before = await listMicInputs();
    const sp = speech();
    try {
      await sp.launch();
      const targets: Array<[string, MicInput | null]> = [['system default', null], ...before.inputs.filter(i => i.kind === 'built-in').slice(0, 1).map(i => ['Mac mic', i] as [string, MicInput]), ...before.inputs.filter(i => i.kind === 'iphone').slice(0, 1).map(i => ['iPhone mic', i] as [string, MicInput])];
      const runs: Record<string, unknown> = {};
      for (const [label, input] of targets) { runs[label] = await capture2s(sp, input, signal); await stopCapture(sp); }
      const after = await listMicInputs();
      const d = { inputs: before.inputs.map(i => ({ name: i.name, kind: i.kind })), iphonePresent: before.inputs.some(i => i.kind === 'iphone'), builtInPresent: before.inputs.some(i => i.kind === 'built-in'), runs, systemDefaultBefore: before.systemDefault, systemDefaultAfter: after.systemDefault, systemInputUnchanged: before.systemDefault === after.systemDefault };
      if (before.systemDefault !== after.systemDefault) return out('fail', 'The macOS system input changed.', d);
      // Owner-Mac round 3: a started capture with level 0 hid an iPhone microphone whose audio never reached the recognizer.
      const bad = Object.entries(runs).filter(([, r]) => { const x = r as { started: boolean; levelMilli: unknown; yieldedBuffers?: number | null }; return !x.started || x.levelMilli == null || x.yieldedBuffers === 0; });
      if (bad.length) return out('fail', `No audio reached TAI from: ${bad.map(([l]) => l).join(', ')}.`, d);
      if (!d.iphonePresent) return out('unknown', 'Other microphones captured; no iPhone microphone was offered (unlock the iPhone near the Mac with Continuity on to test it).', d);
      return out('pass', `Captured from ${targets.length} microphones; the system input setting is unchanged.`, d);
    } finally { sp.close(); }
  } },
  { id: 'echo-ab', title: 'Echo A/B', note: 'TAI reads a short passage aloud twice per microphone, echo cancellation off then on. No headphones.', async run({ signal }) {
    const { inputs } = await listMicInputs();
    const mics: Array<[string, MicInput | null]> = [['system default', null], ...inputs.filter(i => i.kind === 'iphone').slice(0, 1).map(i => ['iPhone mic', i] as [string, MicInput])];
    const words = new Set(ECHO_PASSAGE.toLowerCase().match(/[a-z’']+/g) ?? []);
    const sp = speech();
    const table: Record<string, Record<string, unknown>> = {};
    try {
      await sp.launch();
      for (const [label, input] of mics) for (const vp of [false, true]) {
        const started = await capture2s(sp, input, signal, vp);
        const statsBefore = (await nativeInvoke<Record<string, unknown>>('voice', 'voice', 'bargeInStats', {}, { deadlineMs: 5000 }).catch(() => ({ result: {} }))).result;
        const from = sp.events.length, id = `smoke-ab-${Date.now()}`;
        await sp.command({ cmd: 'speak', utteranceId: id, text: ECHO_PASSAGE, replyId: id, final: true });
        await sp.waitFor(e => e.type === 'ttsEnded' && e.utteranceId === id, 40000, from);
        await sp.command({ cmd: 'replyEnd', replyId: id });
        await sleep(1500, signal);
        const heard = sp.events.slice(from).filter(e => e.type === 'partial' || e.type === 'final').map(e => String(e.text ?? '')).join(' ').toLowerCase();
        const picked = (heard.match(/[a-z’']+/g) ?? []).filter(w => words.has(w)).length;
        const statsAfter = (await nativeInvoke<Record<string, unknown>>('voice', 'voice', 'bargeInStats', {}, { deadlineMs: 5000 }).catch(() => ({ result: {} }))).result;
        const lv = await voiceLevels().catch(() => null);
        table[`${label} · echo ${vp ? 'on' : 'off'}`] = { started: started.started, voiceProcessing: started.voiceProcessing ?? null, pickedUpPassageWords: picked, bargeInStatsBefore: statsBefore, bargeInStatsAfter: statsAfter, noiseFloorMilli: lv?.noiseFloorMilli ?? null, thresholdMilli: lv?.thresholdMilli ?? null };
        await stopCapture(sp);
      }
      const ran = Object.values(table).every(r => r.started);
      return ran ? out('pass', `A/B recorded for ${mics.length} microphone${mics.length === 1 ? '' : 's'} (compare pickedUpPassageWords and the counters).`, { table, iphonePresent: mics.length > 1 })
        : out('fail', 'A capture did not start for one of the runs.', { table });
    } finally { sp.close(); }
  } },
  { id: 'desk-view', title: 'Desk View', note: 'One still, shown here only and discarded. Needs TAI’s local vision model.', async run() {
    const cams = await lookCameras();
    const desk = cams.find(c => c.kind === 'desk-view');
    const d: Record<string, unknown> = { cameras: cams.map(c => ({ label: c.label, kind: c.kind })) };
    if (!desk) return out('unknown', 'Desk View is not offered right now (iPhone near the Mac, locked, Continuity Camera on).', d);
    const why = await visionNotReady();
    if (why) return out('unknown', `TAI’s local vision model is not ready, so no still was taken: ${why}`, d);
    const s = await oneStill({ source: 'camera', deviceId: desk.id });
    return out('owner-look', 'One still taken and discarded.', { ...d, width: s.width, height: s.height, captureMs: s.captureMs }, { ownerLooks: [{ id: 'desk', question: 'The thumbnail shows the desk', answer: null }], thumbnails: [{ label: 'Desk View', dataUri: s.dataUri }] });
  } },
  { id: 'iphone-mirroring', title: 'iPhone Mirroring', note: 'Open iPhone Mirroring first. One capture of the window, shown here only and discarded; then Desk View and Mirroring together.', async run() {
    const t = (await screenTargets()).targets, w = t.find(x => x.named === 'iphone-mirroring');
    if (!w) return out('unknown', 'The iPhone Mirroring window was not found (open iPhone Mirroring first).', { windows: t.filter(x => x.kind === 'window').length });
    const why = await visionNotReady();
    if (why) return out('unknown', `TAI’s local vision model is not ready: ${why}`, {});
    const s = await oneStill({ source: 'screen', target: w.id });
    const desk = (await lookCameras()).find(c => c.kind === 'desk-view');
    const together = desk ? await Promise.allSettled([oneStill({ source: 'camera', deviceId: desk.id }), oneStill({ source: 'screen', target: w.id })]) : null;
    const conflict = together ? together.map((r, i) => ({ source: i ? 'iPhone Mirroring' : 'Desk View', ok: r.status === 'fulfilled', error: r.status === 'rejected' ? msg(r.reason) : null })) : 'Desk View not offered';
    return out('owner-look', 'One capture taken and discarded.', { width: s.width, height: s.height, together: conflict }, { ownerLooks: [{ id: 'mirroring', question: 'The thumbnail shows the phone screen', answer: null }], thumbnails: [{ label: 'iPhone Mirroring', dataUri: s.dataUri }] });
  } },
  { id: 'apple-context', title: 'Apple model context size', async run() {
    const m = (await nativeCapabilities(true)).apps.senses.modules.find(x => x.id === 'appleModel') as unknown as { model?: { contextTokens?: number | null; contextBasis?: string } } | undefined;
    noteAppleContextTokens(m?.model?.contextTokens ?? null);
    const d = { reported: m?.model?.contextTokens ?? null, basis: m?.model?.contextBasis ?? null, inUse: appleContextTokens(), inUseBasis: appleContextBasis() };
    if (!m) return out('fail', 'LocAI Senses has no appleModel module.', d);
    return out('pass', d.reported == null ? `Not reported (expected on the macOS 26 SDK); the ${d.inUse}-token fallback is in use.` : `macOS reports ${d.reported} tokens; LocAI uses it.`, d);
  } },
  { id: 'retained-state', title: 'Retained state', async run() {
    const running = await cancelShortcut();
    const caps = await nativeCapabilities(false, true);
    const sc = caps.apps.senses.modules.find(x => x.id === 'shortcuts') as unknown as { busy?: boolean; exchangeLeftovers?: number } | undefined;
    const lv = await voiceLevels().catch(() => null);
    const st = await nativeStatus();
    const d = { shortcutRunning: running, shortcutsBusy: sc?.busy ?? null, exchangeLeftovers: sc?.exchangeLeftovers ?? null, micCapturing: lv?.capturing ?? null, lookPhase: lookState().phase, inFlight: { voice: st.apps.voice.inFlight, senses: st.apps.senses.inFlight } };
    const clean = !running && sc?.busy === false && sc?.exchangeLeftovers === 0 && lv?.capturing !== true && !['capturing', 'holding', 'sending', 'examining'].includes(String(d.lookPhase));
    if (sc?.exchangeLeftovers == null || lv == null) return out('unknown', 'A signal was missing (see diagnostics).', d);
    return clean ? out('pass', 'No leftover temp files, processes or capture sessions.', d) : out('fail', 'Something was left running or on disk.', d);
  } },
];

export interface SmokeReport { schema: 'locai-v686-smoke/1'; at: string; branchCommit: string; source: unknown; os: unknown; toolchain: unknown; results: Array<Omit<SmokeResult, 'thumbnails'>> }
/** The report the owner pastes back: no images, no personal data, no prompt text beyond the fixed test sentence. */
export async function buildSmokeReport(results: SmokeResult[]): Promise<SmokeReport> {
  const s = await nativeStatus().catch(() => null);
  return { schema: 'locai-v686-smoke/1', at: new Date().toISOString(), branchCommit: s?.source?.commit ?? 'Unknown', source: s?.source ?? null, os: s?.apps.senses.hello?.os ?? null, toolchain: s?.lastBuild?.toolchain ?? null,
    results: results.map(({ thumbnails: _t, ...r }) => ({ ...r, diagnostics: scrubDiagnostics(r.diagnostics) })) };
}
/** Microphone and camera NAMES can carry the owner's name and CoreAudio UIDs can carry serials; the report keeps kinds only. */
const DEVICE_IDS = new Set(['uid', 'inputUID', 'deviceUID', 'systemDefault', 'systemDefaultBefore', 'systemDefaultAfter']);
function scrubDiagnostics(d: Record<string, unknown>): Record<string, unknown> {
  return JSON.parse(JSON.stringify(d, (k, v) => (k === 'name' || k === 'label') && typeof v === 'string' ? '[device name omitted]' : DEVICE_IDS.has(k) && typeof v === 'string' ? '[device id omitted]' : k === 'dataUri' ? undefined : v));
}
