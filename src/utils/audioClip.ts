// ── audioClip.ts (v6.6.6 §25–§32) — A CLIP IS A RANGE, NOT A NEW RECORDING ──
//
// Mission Control can already take Project files, Roundtable files, a previous
// job and external input as sources. Audio is the same idea: point at a file,
// say which part matters, and let a worker read exactly that.
//
// THE ORIGINAL IS CANONICAL (§29). A clip is a RANGE over an audio file, stored
// as a selection plus provenance. Selecting 0:30–1:15 never rewrites, trims or
// replaces the source, and clearing a selection returns the whole file. The
// materialized clip is a derived artifact that can be thrown away and remade.
//
// THE RANGE MODEL IS GENERIC (§28). `min`/`max` bounds are POLICY passed in by
// the caller, not constants baked into the type. The plan's 30s–3m guidance for
// a first pass is a default here and nothing more; a future surface that wants
// 10 seconds or 20 minutes changes a policy object, not a schema.
//
// MATERIALIZATION IS CONTAINED AND MAY BE UNAVAILABLE (§30). Cutting real audio
// needs a media tool that is not part of the app. That acquisition goes through
// Controlled Dependency Access like everything else — and when it is not
// approved, the source reports honestly that the clip cannot be materialized
// rather than silently sending the whole file.

export interface ClipRangePolicy {
  /** Shortest useful selection, in seconds. */
  minSeconds: number;
  /** Longest selection this surface accepts, in seconds. */
  maxSeconds: number;
  /** Granularity for keyboard nudges and snapping. */
  stepSeconds: number;
}

/**
 * §28 — the first-pass policy, as a VALUE. The plan suggests roughly 30s–3m;
 * that guidance lives here where it can be changed, not in the range type.
 */
export const DEFAULT_CLIP_POLICY: ClipRangePolicy = {
  minSeconds: 30,
  maxSeconds: 180,
  stepSeconds: 1,
};

/** A policy for a surface with no opinion — any range the file allows. */
export function unboundedPolicy(durationSeconds: number): ClipRangePolicy {
  return { minSeconds: 0, maxSeconds: durationSeconds, stepSeconds: 1 };
}

export interface AudioSourceFile {
  id: string;
  name: string;
  /** Total length. Selections are clamped to it. */
  durationSeconds: number;
  bytes: number;
  mimeType: string;
  /** Where the file came from — Project, Gallery, upload. Provenance only. */
  origin: string;
}

export interface ClipRange {
  startSeconds: number;
  endSeconds: number;
}

export interface AudioClipSelection {
  file: AudioSourceFile;
  /** Absent means the WHOLE file — the canonical default (§29). */
  range?: ClipRange;
  /** The clip actually cut for workers, when one exists (§30). */
  materialized?: {
    path: string;
    bytes: number;
    sha256?: string;
    at: number;
  };
}

export const wholeFile = (file: AudioSourceFile): AudioClipSelection => ({ file });

/** mm:ss, the only format anyone reads a clip in. */
export function formatTimecode(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

export interface RangeValidation {
  ok: boolean;
  /** A sentence, not a code. Empty when ok. */
  problem?: string;
  /** The range clamped into legality, so a UI can offer a correction. */
  corrected?: ClipRange;
}

/**
 * §28 — validate a selection against the FILE and the POLICY, separately.
 * A range can be illegal because the file is shorter than it, or because the
 * surface does not accept it; those are different problems and say so.
 */
export function validateRange(
  range: ClipRange,
  file: AudioSourceFile,
  policy: ClipRangePolicy = DEFAULT_CLIP_POLICY,
): RangeValidation {
  const start = Math.max(0, Math.min(range.startSeconds, file.durationSeconds));
  const end = Math.max(0, Math.min(range.endSeconds, file.durationSeconds));
  if (end <= start) {
    return { ok: false, problem: 'The clip ends before it starts.', corrected: { startSeconds: start, endSeconds: Math.min(file.durationSeconds, start + policy.minSeconds) } };
  }
  const length = end - start;
  if (file.durationSeconds < policy.minSeconds) {
    /* The file itself is shorter than the minimum. Refusing the SELECTION here
       would be blaming the owner for the file, so the whole file is the answer. */
    return { ok: true, corrected: { startSeconds: 0, endSeconds: file.durationSeconds } };
  }
  if (length < policy.minSeconds) {
    return {
      ok: false,
      problem: `This surface needs at least ${formatTimecode(policy.minSeconds)} of audio; that selection is ${formatTimecode(length)}.`,
      corrected: { startSeconds: start, endSeconds: Math.min(file.durationSeconds, start + policy.minSeconds) },
    };
  }
  if (length > policy.maxSeconds) {
    return {
      ok: false,
      problem: `This surface accepts at most ${formatTimecode(policy.maxSeconds)}; that selection is ${formatTimecode(length)}.`,
      corrected: { startSeconds: start, endSeconds: start + policy.maxSeconds },
    };
  }
  return { ok: true };
}

/** §27 — keyboard nudging, so the picker is not drag-only. */
export function nudgeRange(
  range: ClipRange,
  edge: 'start' | 'end',
  deltaSeconds: number,
  file: AudioSourceFile,
  policy: ClipRangePolicy = DEFAULT_CLIP_POLICY,
): ClipRange {
  const next = edge === 'start'
    ? { ...range, startSeconds: range.startSeconds + deltaSeconds }
    : { ...range, endSeconds: range.endSeconds + deltaSeconds };
  const clampedStart = Math.max(0, Math.min(next.startSeconds, file.durationSeconds));
  const clampedEnd = Math.max(0, Math.min(next.endSeconds, file.durationSeconds));
  /* Edges may not cross, and the result is clamped to the file. Policy limits
     are reported by `validateRange` rather than silently enforced here — a
     nudge that snapped back would feel broken. */
  if (edge === 'start') return { startSeconds: Math.min(clampedStart, range.endSeconds - policy.stepSeconds), endSeconds: range.endSeconds };
  return { startSeconds: range.startSeconds, endSeconds: Math.max(clampedEnd, range.startSeconds + policy.stepSeconds) };
}

/** §29 — clearing a selection restores the whole file. Nothing was lost. */
export function clearRange(selection: AudioClipSelection): AudioClipSelection {
  return { file: selection.file };
}

export function rangeOf(selection: AudioClipSelection): ClipRange {
  return selection.range ?? { startSeconds: 0, endSeconds: selection.file.durationSeconds };
}

export function clipLength(selection: AudioClipSelection): number {
  const r = rangeOf(selection);
  return r.endSeconds - r.startSeconds;
}

/**
 * §32 — the ready-to-create summary. It must name the file AND the range, so
 * the owner can see before pressing Create that a two-hour recording is going
 * in as ninety seconds of it.
 */
export function describeSelection(selection: AudioClipSelection): string {
  const { file } = selection;
  if (!selection.range) {
    return `${file.name} · whole file (${formatTimecode(file.durationSeconds)})`;
  }
  const r = selection.range;
  return `${file.name} · ${formatTimecode(r.startSeconds)}–${formatTimecode(r.endSeconds)} `
    + `(${formatTimecode(clipLength(selection))} of ${formatTimecode(file.durationSeconds)})`;
}

/** §29 — provenance the worker and the owner both see. */
export function clipProvenance(selection: AudioClipSelection): string[] {
  const lines = [
    `Source: ${selection.file.name} (${selection.file.origin})`,
    `Original length: ${formatTimecode(selection.file.durationSeconds)} — unchanged`,
  ];
  if (selection.range) {
    lines.push(`Selected: ${formatTimecode(selection.range.startSeconds)}–${formatTimecode(selection.range.endSeconds)}`);
    lines.push('The original file is not modified. The clip is a derived copy.');
  } else {
    lines.push('No range selected — the whole file is in scope.');
  }
  if (selection.materialized) {
    lines.push(`Contained clip: ${selection.materialized.path} (${selection.materialized.bytes} B)`);
  }
  return lines;
}

// ── §30 — materialization ──────────────────────────────────────────────────

export interface MaterializationCapability {
  /** Whether a media tool capable of cutting audio is present. */
  available: boolean;
  /** The tool, when present. */
  tool?: string;
  /** What would have to be approved, when absent. */
  requires?: { ecosystem: 'npm'; name: string; version: string; registry: string; reason: string };
}

/**
 * §30/§6 — what it would take to cut a clip. Returned as a Controlled
 * Dependency Access request rather than an instruction to install something,
 * because acquisition belongs to that seam and to nothing else.
 */
export function materializationRequirement(available: boolean, tool?: string): MaterializationCapability {
  if (available) return { available: true, tool };
  return {
    available: false,
    requires: {
      ecosystem: 'npm',
      name: 'ffmpeg-static',
      version: '5.2.0',
      registry: 'registry.npmjs.org',
      reason: 'Cut the selected audio range into a contained clip a worker can read.',
    },
  };
}

export interface MaterializationOutcome {
  ok: boolean;
  selection: AudioClipSelection;
  /** Present when the clip could not be cut. A sentence the owner can act on. */
  blocked?: string;
}

/**
 * §30 — materialize the selection into the contained workspace.
 *
 * When the media tool is unavailable this REFUSES and says so. It deliberately
 * does not fall back to sending the whole file: silently widening scope from
 * ninety seconds to two hours would change what the job costs and what the
 * model sees, without the owner ever being told.
 */
export function planMaterialization(
  selection: AudioClipSelection,
  capability: MaterializationCapability,
): MaterializationOutcome {
  if (!selection.range) {
    /* Nothing to cut — the whole file is already the scope, and no tool is
       needed to send a file that exists. */
    return { ok: true, selection };
  }
  if (!capability.available) {
    return {
      ok: false,
      selection,
      blocked: 'This clip cannot be cut yet: no audio tool is available in the contained workspace. '
        + `Approve Controlled Dependency Access for ${capability.requires?.name}@${capability.requires?.version} to continue. `
        + 'The whole file will not be sent instead — that would change the scope and the cost without telling you.',
    };
  }
  return { ok: true, selection };
}

/** Deterministically cut an uncompressed WAV without mutating the original. */
export function slicePcmWavBase64(base64: string, startSeconds: number, endSeconds: number): { base64: string; bytes: number } {
  const raw = atob(base64);
  const bytes = Uint8Array.from(raw, c => c.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  const text = (at: number, n: number) => String.fromCharCode(...bytes.slice(at, at + n));
  if (text(0, 4) !== 'RIFF' || text(8, 4) !== 'WAVE') throw new Error('Range materialization currently supports PCM WAV files only.');
  let at = 12; let dataHeader = -1; let dataStart = -1; let dataLength = 0; let byteRate = 0; let blockAlign = 0; let audioFormat = 0;
  while (at + 8 <= bytes.length) {
    const id = text(at, 4); const size = view.getUint32(at + 4, true);
    if (id === 'fmt ') { audioFormat = view.getUint16(at + 8, true); byteRate = view.getUint32(at + 16, true); blockAlign = view.getUint16(at + 20, true); }
    if (id === 'data') { dataHeader = at; dataStart = at + 8; dataLength = Math.min(size, bytes.length - dataStart); break; }
    at += 8 + size + (size % 2);
  }
  if (audioFormat !== 1 || dataStart < 0 || !byteRate || !blockAlign) throw new Error('Range materialization requires an uncompressed PCM WAV file.');
  const first = Math.max(0, Math.min(dataLength, Math.floor(startSeconds * byteRate / blockAlign) * blockAlign));
  const last = Math.max(first, Math.min(dataLength, Math.floor(endSeconds * byteRate / blockAlign) * blockAlign));
  const payload = bytes.slice(dataStart + first, dataStart + last);
  const out = new Uint8Array(dataStart + payload.length);
  out.set(bytes.slice(0, dataStart)); out.set(payload, dataStart);
  const outView = new DataView(out.buffer);
  outView.setUint32(4, out.length - 8, true); outView.setUint32(dataHeader + 4, payload.length, true);
  let encoded = ''; const chunk = 0x8000;
  for (let i = 0; i < out.length; i += chunk) encoded += String.fromCharCode(...out.subarray(i, i + chunk));
  return { base64: btoa(encoded), bytes: out.length };
}
