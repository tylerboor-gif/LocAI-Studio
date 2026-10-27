// ── smoke686.ts (v6.8.6 owner-Mac round 4) — TEMPORARY microphone diagnostics. Removed again before the refreeze. ──
//
// Gate S's panel was removed in Gate H. The planner's round-4 corrective restores only check 9 (Microphones), with the
// capture counters LocAI Voice now keeps (Voice/InputChoice.swift CaptureDiag): for System default and each real input
// (USB such as the Yeti, built-in, Bluetooth, the iPhone) — requested and bound device at every stage, hardware and node
// formats at tap install, tap buffers, raw peak/RMS before conversion, converter frames and errors, frames yielded to
// the recognizer, recognizer results, and whether the 5-second "no audio" message fired. Scalars only: no audio, no
// words. The report replaces device names and UIDs with stable aliases (dev-1, dev-2 …) and keeps their kinds.
import { nativeStatus, voiceLevels } from './nativeClient';
import { listMicInputs, type MicInput } from './micPrefs';
import { launcherSpeechBridge, type HelperEvent } from './appleSpeechAdapter';

/** Shown only on the v6.8.6 build branch for owner-Mac round 4; removed again before the refreeze (v686-closeout). */
export const SMOKE_686_ENABLED = true;

export type SmokeStatus = 'pass' | 'fail' | 'unknown' | 'owner-look' | 'not-run' | 'running';
export interface OwnerLook { id: string; question: string; answer: 'pass' | 'fail' | null }
export interface SmokeOutcome { status: SmokeStatus; reason: string; diagnostics: Record<string, unknown>; ownerLooks?: OwnerLook[]; thumbnails?: Array<{ label: string; dataUri: string }> }
export interface SmokeResult extends SmokeOutcome { id: string; title: string; ms: number; at: number }
export interface SmokeCheck { id: string; title: string; note?: string; run(ctx: SmokeContext): Promise<SmokeOutcome> }
export interface SmokeContext { signal: AbortSignal; log(line: string): void }

const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>((r, j) => { const t = setTimeout(r, ms); signal?.addEventListener('abort', () => { clearTimeout(t); j(new DOMException('Stopped', 'AbortError')); }, { once: true }); });
const msg = (e: unknown) => String((e as Error)?.message ?? e).slice(0, 400);
const out = (status: SmokeStatus, reason: string, diagnostics: Record<string, unknown> = {}, extra: Partial<SmokeOutcome> = {}): SmokeOutcome => ({ status, reason, diagnostics, ...extra });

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
/** Long enough for the owner to count aloud, and past LocAI Voice's 5-second "no audio" watchdog. */
export const MIC_CAPTURE_MS = 6500;
const KEEP_EVENTS = new Set(['micStarted', 'inputSettling', 'inputSettled', 'inputFormatChanged', 'inputFallback', 'inputLost', 'deviceChanged', 'error', 'micStopped', 'partial', 'final']);
async function captureOne(sp: ReturnType<typeof speech>, input: MicInput | null, signal: AbortSignal) {
  const from = sp.events.length;
  const r = await sp.command({ cmd: 'start', locale: 'en-US', maxSeconds: 60, ...(input ? { inputUID: input.uid } : {}) });
  if (!r.ok) return { started: false, error: String((r.body as { error?: string })?.error ?? r.status) };
  const t0 = Date.now();
  const started = await sp.waitFor(e => e.type === 'micStarted' || e.type === 'error', MIC_START_WAIT_MS, from);
  const timeline = () => sp.events.slice(from).filter(e => KEEP_EVENTS.has(e.type)).slice(0, 40).map(e => ({ type: e.type, ms: e.at - t0, ...(e.type === 'error' ? { code: e.code ?? null } : {}),
    ...(e.type === 'inputSettled' ? { boundUID: e.boundUID ?? null, hwInputFormat: e.hwInputFormat ?? null, nodeOutputFormat: e.nodeOutputFormat ?? null } : {}),
    ...(e.type === 'inputFormatChanged' ? { sampleRate: e.sampleRate ?? null, channels: e.channels ?? null } : {}) }));
  if (!started || started.type !== 'micStarted') return { started: false, error: started ? String(started.message ?? started.code) : `no micStarted within ${MIC_START_WAIT_MS / 1000} s`, events: timeline() };
  const startMs = Date.now() - t0;
  await sleep(MIC_CAPTURE_MS, signal);
  const lv = await voiceLevels().catch(e => ({ error: msg(e) }) as never);
  const evs = sp.events.slice(from);
  return { started: true, startMs, input: started.input ?? null, voiceProcessing: started.voiceProcessing ?? null, startAttempts: started.startAttempts ?? null,
    levelMilli: lv.levelMilli ?? null, levelPeakMilli: lv.levelPeakMilli ?? null, capturing: lv.capturing ?? null,
    capture: (lv as { capture?: unknown }).capture ?? null,
    noAudioMessageInConversation: evs.some(e => e.type === 'error' && e.code === 'input-silent'),
    wordsHeard: evs.filter(e => e.type === 'partial' || e.type === 'final').length,
    events: timeline() };
}
async function stopCapture(sp: ReturnType<typeof speech>) { const from = sp.events.length; await sp.command({ cmd: 'stop' }); await sp.waitFor(e => e.type === 'micStopped', 5000, from); }

type CaptureRun = Awaited<ReturnType<typeof captureOne>> & { capture?: { yieldedFrames?: number; tapBuffers?: number; rawPeakMilli?: number } | null };
/** Audio reached the recognizer: the tap delivered buffers and frames were handed to SpeechAnalyzer. */
export const audioReachedTai = (r: CaptureRun) => r.started === true && (r.capture?.tapBuffers ?? 0) > 0 && (r.capture?.yieldedFrames ?? 0) > 0;

export const SMOKE_CHECKS: readonly SmokeCheck[] = [
  { id: 'microphones', title: 'Microphones (round 4 diagnostics)', note: `Captures ${MIC_CAPTURE_MS / 1000} s from System default and each real microphone (your Yeti, the iPhone…). Count aloud from one to five during each capture. Echo cancellation off. Nothing is recorded or kept.`, async run({ signal }) {
    const before = await listMicInputs();
    const sp = speech();
    try {
      await sp.launch();
      const real = before.inputs.filter(i => i.kind !== 'virtual').slice(0, 4);
      const targets: Array<[string, MicInput | null]> = [['system default', null], ...real.map((i, n) => [`${i.kind} mic ${n + 1}`, i] as [string, MicInput])];
      const runs: Record<string, CaptureRun> = {};
      for (const [label, input] of targets) { runs[label] = await captureOne(sp, input, signal); await stopCapture(sp); }
      const after = await listMicInputs();
      const d = { inputs: before.inputs.map(i => ({ uid: i.uid, name: i.name, kind: i.kind, isDefault: i.isDefault })), iphonePresent: before.inputs.some(i => i.kind === 'iphone'),
        captureMs: MIC_CAPTURE_MS, runs, systemDefaultBefore: before.systemDefault, systemDefaultAfter: after.systemDefault, systemInputUnchanged: before.systemDefault === after.systemDefault };
      if (before.systemDefault !== after.systemDefault) return out('fail', 'The macOS system input changed.', d);
      const bad = Object.entries(runs).filter(([, r]) => !audioReachedTai(r));
      if (bad.length) return out('fail', `No audio reached TAI from: ${bad.map(([l]) => l).join(', ')}.`, d);
      if (!d.iphonePresent) return out('unknown', 'Audio reached TAI from every microphone offered, but no iPhone microphone was offered (unlock the iPhone near the Mac).', d);
      return out('pass', `Audio reached TAI from all ${targets.length} captures; the system input setting is unchanged.`, d);
    } finally { sp.close(); }
  } },
];

export interface SmokeReport { schema: 'locai-v686-smoke/1'; at: string; branchCommit: string; source: unknown; os: unknown; toolchain: unknown; results: Array<Omit<SmokeResult, 'thumbnails'>> }
/** The report the owner pastes back: no audio, no words, no device names; device UIDs become stable aliases. */
export async function buildSmokeReport(results: SmokeResult[]): Promise<SmokeReport> {
  const s = await nativeStatus().catch(() => null);
  const alias = new Map<string, string>();
  return { schema: 'locai-v686-smoke/1', at: new Date().toISOString(), branchCommit: s?.source?.commit ?? 'Unknown', source: s?.source ?? null, os: s?.apps.senses.hello?.os ?? null, toolchain: s?.lastBuild?.toolchain ?? null,
    results: results.map(({ thumbnails: _t, ...r }) => ({ ...r, diagnostics: scrubDiagnostics(r.diagnostics, alias) })) };
}
/** Keys that hold a CoreAudio device UID (they can carry serials): replaced by dev-1, dev-2 … consistently in one report,
 *  so "bound" can still be compared with "requested". Names can carry the owner's name: omitted, kinds kept. */
const DEVICE_IDS = new Set(['uid', 'inputUID', 'deviceUID', 'requested', 'requestedUID', 'boundUID', 'chosenUID', 'systemDefault', 'systemDefaultBefore', 'systemDefaultAfter']);
export function scrubDiagnostics(d: Record<string, unknown>, alias = new Map<string, string>()): Record<string, unknown> {
  const id = (v: string) => { if (!alias.has(v)) alias.set(v, `dev-${alias.size + 1}`); return alias.get(v)!; };
  return JSON.parse(JSON.stringify(d, (k, v) => (k === 'name' || k === 'label') && typeof v === 'string' ? '[device name omitted]' : DEVICE_IDS.has(k) && typeof v === 'string' ? id(v) : k === 'dataUri' ? undefined : v));
}
