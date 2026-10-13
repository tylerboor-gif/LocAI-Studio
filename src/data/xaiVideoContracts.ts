/** Exact Lite contract from the owner-authorized, independently reviewed 2026-10-12 packet.
 * This is data/validation beside the existing xAI transport, not a new dispatch authority. */
export const XAI_VIDEO_LITE = {
  model: 'grok-imagine-video-1.5-lite', label: 'Imagine Video 1.5 Lite',
  modes: ['text-to-video', 'image-to-video'] as readonly string[],
  duration: { min: 1, max: 15 }, resolutions: ['480p', '720p', '1080p'] as readonly string[],
  outputPerSecond: { '480p': 0.02, '720p': 0.03, '1080p': 0.14 } as Record<string, number>,
  inputImageUsd: 0.01, verifiedOn: '2026-10-12',
  sources: ['https://docs.x.ai/developers/models/grok-imagine-video-1.5-lite', 'https://docs.x.ai/developers/model-capabilities/video/overview', 'https://docs.x.ai/developers/model-capabilities/video/generation'],
  evidenceCommit: 'ba2e6121b1e9d4c18ccd64433e65483c5780a94f',
  note: 'Basic T2V/I2V only · 1–15s · 1080p upscaled from 720p · native generated audio · $0.01/input image · reviewed 2026-10-12; account entitlement and provider-live billing unverified.',
} as const;

export function xaiVideoModeAllowed(model: string, mode: string): boolean {
  return model !== XAI_VIDEO_LITE.model || XAI_VIDEO_LITE.modes.includes(mode);
}

/** Deny unsupported Lite wire fields before reservation/network. Other models retain their existing sender. */
export function validateLiteBasicBody(model: string, mode: string, body: Record<string, unknown>): void {
  if (model !== XAI_VIDEO_LITE.model) return;
  if (!xaiVideoModeAllowed(model, mode)) throw new Error('Imagine Video 1.5 Lite is qualified only for basic Text-to-Video and Image-to-Video.');
  const allowed = ['model', 'prompt', 'duration', 'resolution', ...(mode === 'image-to-video' ? ['image'] : [])];
  const unsupported = Object.keys(body).filter(k => !allowed.includes(k));
  if (unsupported.length) throw new Error(`Lite does not have a verified request contract for: ${unsupported.join(', ')}.`);
  if (body.model !== model || typeof body.prompt !== 'string' || !body.prompt.trim()) throw new Error('Lite requires its exact model ID and a prompt.');
  if (!Number.isInteger(body.duration) || Number(body.duration) < 1 || Number(body.duration) > 15) throw new Error('Lite duration must be an integer from 1 to 15 seconds.');
  if (!XAI_VIDEO_LITE.resolutions.includes(String(body.resolution))) throw new Error('Lite supports only 480p, 720p or upscaled 1080p.');
  if (mode === 'image-to-video' && !(body.image && typeof body.image === 'object' && typeof (body.image as { url?: unknown }).url === 'string' && (body.image as { url: string }).url)) throw new Error('Lite Image-to-Video requires one source image.');
}
