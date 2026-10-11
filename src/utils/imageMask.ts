// ── imageMask.ts (v6.6.5.1 §18) — TWO MASK CONVENTIONS, ONE CANVAS ──────────
//
// The Forge/unComfy `MaskCanvas` exports a BLACK-AND-WHITE PNG: white where the
// user painted, black elsewhere, with soft antialiased edges for a feathered
// boundary. Stable Diffusion backends read that luminance.
//
// OpenAI's image-edit contract reads the ALPHA CHANNEL instead: the area to be
// regenerated must be TRANSPARENT, and everything to keep must be opaque. Colour
// is ignored entirely.
//
// Those are not the same image, and sending the Forge export unchanged would be
// exactly backwards in the worst way — a fully opaque PNG has no transparent
// region at all, so the API would have nothing to edit and the turn would come
// back looking like the request was ignored. That is why v6.6.5's reuse was only
// half the job: the canvas is genuinely reusable, its encoding is not.
//
// This converts one to the other, in the browser, with no new dependency:
//
//   painted (white, luminance → 255)  ⇒  alpha 0     (editable)
//   unpainted (black, luminance → 0)  ⇒  alpha 255   (keep)
//
// Antialiased grey survives as partial alpha, which is what keeps the feathered
// edge the brush was designed to produce.
//
// The mask must also match the target image's pixel dimensions, so it is drawn
// into a canvas sized from the target rather than trusting the two to agree.

export interface AlphaMaskResult {
  /** PNG data URI whose alpha channel encodes the editable region. */
  dataUri: string;
  width: number;
  height: number;
  /** How many pixels are fully or partly editable. Zero means an empty mask. */
  editablePixels: number;
}

/** Load an image element from a data URI or URL. */
function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('The image could not be read for masking.'));
    img.src = src;
  });
}

/**
 * Turn a luminance mask into an alpha mask sized to the target image.
 *
 * Returns `null` for an empty mask rather than an all-opaque PNG: "nothing was
 * painted" and "edit nothing" should not be sent as a mask at all, and a mask
 * with no transparent pixel would silently produce an unchanged image.
 */
export async function toAlphaMask(
  luminanceMaskUri: string,
  targetImageUri: string,
): Promise<AlphaMaskResult | null> {
  if (!luminanceMaskUri) return null;
  const [mask, target] = await Promise.all([loadImage(luminanceMaskUri), loadImage(targetImageUri)]);

  const width = target.naturalWidth || target.width;
  const height = target.naturalHeight || target.height;
  if (!width || !height) return null;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  /* Draw the mask scaled to the TARGET's dimensions. The brush canvas is sized
     to whatever the preview was; the API compares the mask to the image. */
  ctx.drawImage(mask, 0, 0, width, height);
  const pixels = ctx.getImageData(0, 0, width, height);
  const d = pixels.data;

  let editablePixels = 0;
  for (let i = 0; i < d.length; i += 4) {
    /* Luminance of the painted stroke. The Forge export is greyscale, so the
       red channel alone is the value; averaging is kept for robustness against
       a tinted export. */
    const lum = (d[i] + d[i + 1] + d[i + 2]) / 3;
    /* Painted (bright) ⇒ editable ⇒ transparent. Unpainted ⇒ keep ⇒ opaque. */
    const alpha = 255 - Math.round(lum);
    if (alpha < 255) editablePixels += 1;
    d[i] = 0; d[i + 1] = 0; d[i + 2] = 0;
    d[i + 3] = alpha;
  }
  if (!editablePixels) return null;

  ctx.putImageData(pixels, 0, 0);
  return { dataUri: canvas.toDataURL('image/png'), width, height, editablePixels };
}

/**
 * The same conversion as a pure function over raw RGBA, so a test can inspect
 * actual alpha values without a DOM. `toAlphaMask` and this share the rule;
 * asserting "a PNG came out" would prove nothing about the channel that matters.
 */
export function luminanceToAlpha(rgba: Uint8ClampedArray): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba.length);
  for (let i = 0; i < rgba.length; i += 4) {
    const lum = (rgba[i] + rgba[i + 1] + rgba[i + 2]) / 3;
    out[i] = 0; out[i + 1] = 0; out[i + 2] = 0;
    out[i + 3] = 255 - Math.round(lum);
  }
  return out;
}

/** Editable (transparent) pixel count for a raw RGBA buffer. */
export function editablePixelCount(rgba: Uint8ClampedArray): number {
  let n = 0;
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] < 255) n += 1;
  return n;
}
