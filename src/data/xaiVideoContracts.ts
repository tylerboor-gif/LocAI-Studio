/** Exact Lite contract from the owner-authorized, independently reviewed 2026-10-12 packet.
 * This is data/validation beside the existing xAI transport, not a new dispatch authority.
 * v6.8.8.5 session 4 (Gate G): the facts now live in Lite's one record (data/generativeModelContracts.ts IMAGINE_VIDEO_LITE),
 * because an image or video model is written once there; this file derives what it has always exported from that record. */
import { IMAGINE_VIDEO_LITE as R } from './generativeModelContracts';

const durations = R.limits?.durations ?? [];
export const XAI_VIDEO_LITE = {
  model: R.model, label: R.label,
  modes: (R.modes ?? []) as readonly string[],
  duration: { min: Math.min(...durations), max: Math.max(...durations) }, resolutions: (R.limits?.resolutions ?? []) as readonly string[],
  outputPerSecond: Object.fromEntries((R.pricing.points ?? []).map(p => [p.label, p.usd])) as Record<string, number>,
  inputImageUsd: R.pricing.inputImageUsd as number, verifiedOn: R.verifiedOn,
  sources: R.sources as readonly string[],
  evidenceCommit: R.evidenceCommit as string,
  note: R.note as string,
} as const;

export function xaiVideoModeAllowed(model: string, mode: string): boolean {
  return model !== XAI_VIDEO_LITE.model || XAI_VIDEO_LITE.modes.includes(mode);
}

/** Deny unsupported Lite wire fields before reservation/network. Other models retain their existing sender. */
export function validateLiteBasicBody(model: string, mode: string, body: Record<string, unknown>): void {
  if (model !== XAI_VIDEO_LITE.model) return;
  if (!xaiVideoModeAllowed(model, mode)) throw new Error('Imagine Video 1.5 Lite is qualified only for basic Text-to-Video and Image-to-Video.');
  /* Gate G: the allow-list is the record's wire fields (image only for image-to-video). */
  const allowed = ['model', 'prompt', ...R.wire.fields.filter(f => f !== 'image' || mode === 'image-to-video')];
  const unsupported = Object.keys(body).filter(k => !allowed.includes(k));
  if (unsupported.length) throw new Error(`Lite does not have a verified request contract for: ${unsupported.join(', ')}.`);
  if (body.model !== model || typeof body.prompt !== 'string' || !body.prompt.trim()) throw new Error('Lite requires its exact model ID and a prompt.');
  if (!Number.isInteger(body.duration) || Number(body.duration) < XAI_VIDEO_LITE.duration.min || Number(body.duration) > XAI_VIDEO_LITE.duration.max) throw new Error('Lite duration must be an integer from 1 to 15 seconds.');
  if (!XAI_VIDEO_LITE.resolutions.includes(String(body.resolution))) throw new Error('Lite supports only 480p, 720p or upscaled 1080p.');
  if (mode === 'image-to-video' && !(body.image && typeof body.image === 'object' && typeof (body.image as { url?: unknown }).url === 'string' && (body.image as { url: string }).url)) throw new Error('Lite Image-to-Video requires one source image.');
}
