// ── senses/deskScan.ts (v6.8.8.1 Gate C) — Scan: a 3D copy of a desk object, made on this Mac by SHARP ──
//
// One scan is one run of LocAI Shape (scripts/tai-native/shape.mjs) through the launcher's scan route
// (`POST /tai/native/shape/scan`, its own per-use desk-lab grant). The input is always way (b) (Ty, 11-24): the object's
// box from the frame around its at-rest cut-out, keeping only the Gaussians inside its outline (`objectLift scanInputs`
// "context"). Way (a), the cut-out on grey, is the probe's comparison only; its grey backdrop never comes onto the stage.
// Hand-captured views are not scanned (hand capture is frozen): an object with no context copy (only the newest 8 keep
// one) gets SET_IT_DOWN. Every large input and output goes by file on the Mac; the browser only learns a file name.
//
// TIA never says a scan is done before the file exists (house rule 4): a scan is `ok` only when the launcher answered
// with the file's name and its size. Each scan writes one TIA Activity row: "Scanned <name>" with its time and size, or
// "Scan didn't finish" with the reason in plain words. While a scan runs, the orb shows the magenta frame-and-sweep of
// "what's on my screen" (horizonBus `screen` / `examining`), for the life of the run only (`scanVision`).
import { launcherGet, launcherPost, nativeConsentGrant, NativeCallError } from '../nativeClient';
import { activityAppend, type ActivityEntryInput } from '../activity/client';
import { DESK_LAB_PURPOSE } from './objectLift';

/** Ty's values (11-24). The share of SHARP's Gaussians kept after the outline mask and the front-surface trim: all of them
 *  (his re-check: 0.5 → 1.0 for detail; at 700,000 Gaussians the frame rate held at 84–100 a second). */
export const SCAN_DECIMATE = 1;
/** How far yaw and pitch may turn a 3D copy, either way, in degrees: what SHARP's one view can show (Ty may change it after trying it). */
export const SHARP_TILT_DEG = 45;
/** The largest scan the stage takes, in bytes (objects.mjs MAX_SHAPE_BYTES is the same number). */
export const MAX_SHAPE_BYTES = 40 * 1024 * 1024;
export const SCAN_LINE = 'Scanning · about 15 seconds';
export const SCAN_FIRST_LINE = 'Scanning · the first scan takes up to a minute';
export const SET_IT_DOWN = 'Set it down again and take your hand away so I can scan it.';
export const POINT_TO_SCAN = 'Point at what you want me to scan, then ask me again.';
export const SCAN_CANCELLED = 'Scan cancelled. The copy stays a photo.';
export const SCAN_CAPABILITY = 'sense.desk.scan';
/** Ty's one-time model setup (house rule 5: LocAI never downloads it). The same command as sharp-model.mjs SHARP_SETUP_COMMAND. */
export const SCAN_SETUP_COMMAND = 'node scripts/sharp-setup.mjs';
/** Names a scan file the launcher wrote into `.locai/tai/scans/`. Nothing else is ever asked for. */
export const SCAN_FILE = /^scan-[0-9a-f]{16}\.ply$/;

/** Every way a scan can end without a file, in plain words (TIA Activity and the copy's line). */
export const SCAN_REASONS: Readonly<Record<string, string>> = Object.freeze({
  'no-model': `SHARP’s model is not installed. Run ${SCAN_SETUP_COMMAND} in the LocAI folder.`,
  cancelled: 'It was cancelled.',
  stopped: 'It ran out of memory: the Mac stopped the scanner before it finished.',
  'timed-out': 'It took too long and was stopped.',
  'runner-failed': 'The scanner failed.',
  busy: 'Another scan was running.',
  'no-picture': SET_IT_DOWN,
  'no-context': SET_IT_DOWN,
  'too-large': `The scan was larger than ${MAX_SHAPE_BYTES / 1024 / 1024} MB, so it was not kept.`,
  'desk-lab-off': 'The Desk Lab stopped.',
  'launcher-offline': 'LocAI isn’t answering, so nothing was scanned.',
});
export const scanReason = (code: string) => SCAN_REASONS[code] ?? SCAN_REASONS['runner-failed']!;

export interface ScanStatus { installed: boolean; compiled: boolean; running: boolean; message: string | null }
export type ScanOutcome =
  | { ok: true; file: string; bytes: number; gaussians: number; wallMs: number; compiledNow: boolean; scannedAt: number;
      /** Gaussians inside the outline, and those trimmed as lying behind the surface the camera saw (-1: not said) */ inMask?: number; trimmed?: number }
  | { ok: false; code: string; reason: string };

/** What the launcher says about SHARP now. Unknown (LocAI not answering) reads as not installed, never as ready. */
export async function scanStatus(): Promise<ScanStatus> {
  try {
    const s = await launcherGet<{ running?: boolean; compiled?: boolean; model?: { installed?: boolean }; message?: string }>('/tai/native/shape/status');
    return { installed: s.model?.installed === true, compiled: s.compiled === true, running: s.running === true, message: s.message ?? null };
  } catch { return { installed: false, compiled: false, running: false, message: SCAN_REASONS['launcher-offline']! }; }
}

export interface DeskScanDeps {
  grant?: () => Promise<string>;
  post?: <T>(path: string, body: unknown, signal?: AbortSignal) => Promise<T>;
  activity?: (e: ActivityEntryInput) => Promise<unknown>;
  now?: () => number;
}

/** One scan of a desk object by its desk-memory picture id. Resolves, never rejects. `signal` cancels it: the request
 *  closes (the launcher kills the scanner and keeps no file) and a cancel is sent as well. One Activity row either way. */
export async function runDeskScan(o: { pictureId: number; name: string }, signal: AbortSignal, deps: DeskScanDeps = {}): Promise<ScanOutcome> {
  const now = deps.now ?? (() => Date.now()), post = deps.post ?? launcherPost, t0 = now();
  const grant = deps.grant ?? (async () => (await nativeConsentGrant('desk-lab', { purpose: DESK_LAB_PURPOSE })).consentRef);
  const onAbort = () => { void post('/tai/native/shape/cancel', {}).catch(() => undefined); };
  signal.addEventListener('abort', onAbort, { once: true });
  let out: ScanOutcome;
  try {
    const consentRef = await grant();
    if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
    const r = await post<{ ok?: boolean; code?: string; file?: string; bytes?: number; gaussiansAfter?: number; gaussiansInMask?: number; gaussiansTrimmed?: number; wallMs?: number; compiledNow?: boolean }>(
      '/tai/native/shape/scan', { object: o.pictureId, way: 'context', decimate: SCAN_DECIMATE, consentRef }, signal);
    if (r.ok === true && typeof r.file === 'string' && SCAN_FILE.test(r.file) && typeof r.bytes === 'number' && r.bytes > 0)
      out = { ok: true, file: r.file, bytes: r.bytes, gaussians: typeof r.gaussiansAfter === 'number' ? r.gaussiansAfter : -1, wallMs: typeof r.wallMs === 'number' ? r.wallMs : Math.round(now() - t0), compiledNow: r.compiledNow === true, scannedAt: now(),
        inMask: typeof r.gaussiansInMask === 'number' ? r.gaussiansInMask : -1, trimmed: typeof r.gaussiansTrimmed === 'number' ? r.gaussiansTrimmed : -1 };
    else { const code = signal.aborted ? 'cancelled' : String(r.code ?? 'runner-failed'); out = { ok: false, code, reason: scanReason(code) }; }
  } catch (e) {
    const code = signal.aborted || (e as Error)?.name === 'AbortError' ? 'cancelled' : e instanceof NativeCallError ? e.code : 'runner-failed';
    out = { ok: false, code, reason: scanReason(code) };
  } finally { signal.removeEventListener('abort', onAbort); }
  try { await (deps.activity ?? activityAppend)(scanActivity(o.name, out, now())); } catch { /* the row never breaks a scan */ }
  return out;
}

/** The TIA Activity row for one scan (numbers and plain words; no picture, no path). */
export function scanActivity(name: string, r: ScanOutcome, at: number): ActivityEntryInput {
  const mb = (b: number) => `${Math.round(b / 1e5) / 10} MB`;
  return {
    id: `act-desk-scan-${at.toString(36)}-${Math.random().toString(36).slice(2, 8)}`, createdAt: at, capabilityId: SCAN_CAPABILITY,
    title: r.ok ? `Scanned ${name}` : 'Scan didn’t finish', method: 'native-sense', effect: 'create', status: r.ok ? 'ran' : r.code === 'cancelled' ? 'cancelled' : 'failed',
    reason: r.ok ? `A 3D copy made on this Mac by SHARP in ${Math.round(r.wallMs / 100) / 10} s, ${mb(r.bytes)}. It is deleted when the Desk Lab stops unless you keep it.` : `${name}: ${r.reason}`,
    why: { turnId: null, sessionId: null, paraphrase: 'You asked TIA to scan an object on your desk.', requestedBy: 'owner-intent', origin: 'local' },
    where: { app: 'shape', shortcut: null, module: 'shape' }, approval: { policy: 'auto', by: 'the Desk Lab run', at: null, what: 'Made on this Mac · not sent anywhere' },
    inputs: 'the object’s picture at rest', verification: { spec: null, channel: null }, duplicateKey: null, undo: null, money: null, globalLedgerRefs: [],
    evidence: r.ok ? { bytes: r.bytes, gaussians: r.gaussians, inMask: r.inMask ?? -1, trimmed: r.trimmed ?? -1, wallMs: r.wallMs, compiledNow: r.compiledNow, onDevice: true } : { code: r.code, onDevice: true },
  };
}

/** v6.8.8.1 Gate D: a 3D copy's file from the launcher on this Mac: a scratch scan while the Desk Lab runs, or a kept
 *  object's shape.ply. Raw bytes; nothing is fetched from anywhere else. */
export async function shapeBytes(src: { scan: string | null; kept: string | null }, signal?: AbortSignal, fetchImpl: typeof fetch = (...a) => fetch(...a)): Promise<ArrayBuffer> {
  const path = src.kept ? `/launcher/tai/objects/shape?id=${encodeURIComponent(src.kept)}` : src.scan && SCAN_FILE.test(src.scan) ? `/launcher/tai/native/shape/file?name=${encodeURIComponent(src.scan)}` : null;
  if (!path) throw new Error('no-shape');
  const r = await fetchImpl(path, { headers: { 'X-LocAI-Client': 'locai-app' }, cache: 'no-store', signal });
  if (!r.ok) throw new Error(`http-${r.status}`);
  const b = await r.arrayBuffer();
  if (b.byteLength > MAX_SHAPE_BYTES) throw new Error('too-large');
  return b;
}

/* ── the orb's scan state: on for the life of a scan only ── */
let scanning = false;
const fns = new Set<() => void>();
export const scanVisionOn = () => scanning;
export function subscribeScanVision(fn: () => void): () => void { fns.add(fn); return () => { fns.delete(fn); }; }
export function setScanVision(on: boolean) { if (on === scanning) return; scanning = on; for (const f of [...fns]) f(); }
/** What the orb shows while a scan runs: the magenta frame-and-sweep of "what's on my screen", no new colour or shape. */
export const SCAN_VISION = Object.freeze({ kind: 'screen' as const, stage: 'examining' as const, note: null });
