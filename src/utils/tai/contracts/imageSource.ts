// ── contracts/imageSource.ts (v6.8.5 M6) — ImageSourceContract v1 ──
// All image analysis goes through one contract. A source declares an id, a kind, its consent requirement and readiness,
// and still() and frames() (Swift counterpart: scripts/tai-native/Senses/ImageSources.swift). Vision, and any future
// image-capable brain, consumes only this contract and never knows where the pixels came from. Adding a source later
// changes one adapter, not Vision. Pixels stay inside LocAI Senses; the browser receives what Vision found.
export const IMAGE_SOURCE_CONTRACT_VERSION = 1 as const;

export type ImageSourceKind = 'drop' | 'screen' | 'camera';
export type ImageSourceConsent = 'owner-provided' | 'each-capture' | 'owner-initiated-only';

export interface ImageSourceManifest {
  contract: typeof IMAGE_SOURCE_CONTRACT_VERSION;
  id: string;
  kind: ImageSourceKind;
  consent: ImageSourceConsent;
  /** ready · unavailable · built-not-enabled (camera) · not-applicable (no device) */
  readiness: string;
  detail: string;
}

/** What Vision returns for one still, whichever source produced it. */
export interface RecognizedText {
  source: string;
  text: string;
  lines: Array<{ text: string; confidence: number }>;
  width: number;
  height: number;
  captureMs: number;
  recognizeMs: number;
  /** Always false in v6.8.5: nothing is kept unless the owner saves it. */
  kept: false;
  /** Screen captures (Gate C): Vision's text-height floor and two blankness scalars of a 64×36 grey thumbnail. */
  minimumTextHeight?: number;
  meanLuminance?: number;
  luminanceSpread?: number;
  /** Gate D: tiles read at full resolution besides the whole image (large captures only). */
  tiles?: number;
}

/** The operations every source offers, as LocAI Senses implements them. */
export interface ImageSource {
  readonly manifest: ImageSourceManifest;
  /** One image, analysed in LocAI Senses. */
  still(args: Record<string, unknown>, opts?: { consentRef?: string; signal?: AbortSignal }): Promise<RecognizedText>;
  /** A bounded frame stream (camera only; refused for TIA in v6.8.5). */
  frames?(args: Record<string, unknown>, opts?: { signal?: AbortSignal }): Promise<never>;
}

export const toImageSourceManifest = (s: { id: string; kind: string; consent: string; readiness: string; detail?: string }): ImageSourceManifest => ({
  contract: IMAGE_SOURCE_CONTRACT_VERSION, id: s.id, kind: s.kind as ImageSourceKind, consent: s.consent as ImageSourceConsent, readiness: s.readiness, detail: s.detail ?? '',
});
