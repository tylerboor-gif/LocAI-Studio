// ── audioCdaFallback.ts (v6.6.6.1 recovery §3) — WHEN THE BROWSER CANNOT DECODE ─
//
// ⚠️ THE DEFECT THIS CLOSES. `audioMaterialize.ts` and `audioWorker.ts` both
// told the owner that "Controlled Dependency Access can supply approved media
// tooling instead." That sentence was true of the architecture and false of the
// product: Audio had no callsite into CDA at all. Every CDA consumer lived in
// the code-job UI. So an owner with a FLAC or an exotic AAC hit a dead end with
// a helpful message pointing at a door that was not connected to anything.
//
// This is the connection. It creates no new acquirer, no Audio-specific
// downloader and no new network surface: it uses `requestDependency`,
// `approveDependency` and `acquireDependency` — the same request/approve/acquire
// authority the code jobs use, with the same approved-registry allowlist and
// the same offline refusal.
//
// §3.3 is honoured honestly: `audioFallbackPlan` returns `null` when nothing
// safe can decode the format, and the UI then says the fallback does NOT apply
// rather than offering a button that cannot work.

import type { DependencyReceipt, DependencyRequest } from './dependencyAccess';
import { requestDependency, approveDependency, acquireDependency, describeDependencyRequest } from './dependencyAccess';

/**
 * §3.2 — the exact bounded requirement for a format, or `null`.
 *
 * ⚠️ NARROW ON PURPOSE. Each entry is one npm package from the one approved npm
 * registry, chosen because it decodes in-process without a system codec, a
 * native build or a second network host. A format that needs anything else gets
 * no entry, and the product says so.
 */
/**
 * §3.2 — the exact bounded requirement for a format, or `null`.
 *
 * ⚠️ THESE ARE REAL PACKAGES WITH REAL APIS, VERIFIED.
 * An earlier version of this table listed packages against an invented
 * `decodeToPcm` contract that nothing implements, so approving the request
 * would have acquired a real package and then been refused by the very route
 * that asked for it. Each entry below is a published package whose named
 * export exposes `decodeFile(Uint8Array)`; the launcher's
 * `scripts/heal/audioDecoders.mjs` drives that API and nothing else. A format
 * with no such package gets NO entry, and the product says so (§3.3).
 */
const MEDIA_TOOLS: Record<string, { name: string; version: string; className: string; reason: string }> = {
  flac: { name: '@wasm-audio-decoders/flac', version: '0.2.3', className: 'FLACDecoder', reason: 'Decode FLAC inside the contained workspace so the selected range can be cut to WAV; this browser cannot decode it.' },
  ogg: { name: 'ogg-opus-decoder', version: '1.6.16', className: 'OggOpusDecoder', reason: 'Decode Ogg/Opus inside the contained workspace so the selected range can be cut to WAV; this browser cannot decode it.' },
  opus: { name: 'ogg-opus-decoder', version: '1.6.16', className: 'OggOpusDecoder', reason: 'Decode Opus inside the contained workspace so the selected range can be cut to WAV; this browser cannot decode it.' },
  mp3: { name: 'mpg123-decoder', version: '1.0.4', className: 'MPEGDecoder', reason: 'Decode MP3 inside the contained workspace so the selected range can be cut to WAV; this browser cannot decode it.' },
};

/** The exported class the launcher constructs — part of the approval record. */
export function approvedToolClassName(format: string): string | null {
  return MEDIA_TOOLS[(format || '').toLowerCase()]?.className ?? null;
}

export interface AudioFallbackPlan {
  format: string;
  missingCapability: string;
  request: DependencyRequest;
  /** Exactly what the owner reads before approving. */
  summary: string[];
}

/**
 * §3.2/§3.3 — what would be needed to decode this format locally.
 *
 * Returns `null` when no safe bounded tool covers it. The caller must then tell
 * the owner the fallback does not apply — never imply one exists.
 */
export function audioFallbackPlan(format: string, missingCapability: string, requestedBy: string): AudioFallbackPlan | null {
  const tool = MEDIA_TOOLS[(format || '').toLowerCase()];
  if (!tool) return null;
  const built = requestDependency({
    ecosystem: 'npm', name: tool.name, version: tool.version,
    registry: 'registry.npmjs.org', reason: tool.reason, requestedBy, scope: 'one-time',
  });
  if (!built.ok || !built.request) return null;
  return {
    format, missingCapability, request: built.request,
    summary: [...describeDependencyRequest(built.request), `Decoder used: ${tool.className}.decodeFile() — the package's own published API.`],
  };
}

/** The reason text when no tool covers a format — §3.3, said plainly. */
export function noFallbackReason(format: string): string {
  return `This browser cannot decode ${format || 'this format'}, and LocAI has no bounded, approved media tool for it. `
    + 'Convert the file to WAV, MP3 or M4A outside LocAI and attach that instead. '
    + 'LocAI will not reach for an arbitrary download to work around it.';
}

export interface AudioFallbackResult {
  ok: boolean;
  receipt?: DependencyReceipt;
  error?: string;
}

/**
 * §3.2 steps 3–4 — the owner has approved; acquire exactly that package.
 *
 * `acquireDependency` is the existing seam, so the launcher's offline gate,
 * registry allowlist and receipt shape all apply unchanged. Nothing here
 * downloads anything itself.
 */
export async function acquireAudioFallback(jobId: string, plan: AudioFallbackPlan): Promise<AudioFallbackResult> {
  const approval = approveDependency(plan.request);
  const receipt = await acquireDependency(jobId, plan.request, approval, 'job');
  if (!receipt.ok) return { ok: false, receipt, error: receipt.error ?? 'Acquisition failed.' };
  return { ok: true, receipt };
}

/**
 * §3.2 steps 5–7 — decode and cut through the acquired tool, in the contained
 * workspace, and return the same provenance shape the browser path produces.
 *
 * The launcher owns this: the acquired package lives in the contained
 * workspace, not in the browser, so the cut happens where the tool is. The
 * receipt travels into the derivative's provenance so a materialized clip can
 * always say which materializer produced it.
 */
export async function materializeViaCda(jobId: string, args: {
  sourceBase64: string; sourceName: string; format: string;
  startSeconds: number; endSeconds: number; receipt: DependencyReceipt;
}): Promise<{ ok: boolean; path?: string; base64?: string; clipSha256?: string; sourceSha256?: string; sampleRate?: number; channels?: number; error?: string }> {
  const response = await fetch('/launcher/workspace/audio-cda-materialize', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jobId, ...args, dependency: { name: args.receipt.name, resolvedVersion: args.receipt.resolvedVersion, requestId: args.receipt.requestId } }),
  });
  const body = await response.json().catch(() => ({})) as { ok?: boolean; error?: string } & Record<string, unknown>;
  if (!response.ok || !body.ok) return { ok: false, error: String(body.error ?? `Contained materialization failed (HTTP ${response.status}).`) };
  return body as never;
}
