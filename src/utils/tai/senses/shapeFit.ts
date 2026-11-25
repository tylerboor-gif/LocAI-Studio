// ── senses/shapeFit.ts (v6.8.8.1 re-check) — where a 3D copy is drawn so it lands on its photo copy ──
//
// Ty (11-24): the 3D copy landed far too small. Cause: shapeView fitted its camera to the bounding sphere of every
// Gaussian — the sphere around the object's longest diagonal, depth included, and around the spray behind its edges —
// and made that sphere fill 90% of the copy's box, so the object itself covered a fraction of it. Nothing tied the view
// to the photo it replaces.
// The fix ties it to the photo. A SHARP file says which camera made it (its `intrinsic` element: focal length and centre,
// in pixels of the picture SHARP was given, and `image_size`). Each Gaussian's centre seen through that camera lands on
// the pixel it came from, and every kept Gaussian came from inside the object's outline (the scan's mask is the photo's
// own transparency, drawn where the photo sat in that picture). So the Gaussians' box in that picture is the outline's
// box, and the photo's opaque box (alpha ≥ 128, as the mask) is the same outline in the photo. Matching the two gives
// the window of SHARP's picture that the photo copy shows: through it, at orientation zero, the 3D copy covers the
// photo exactly, at the photo copy's size. The canvas is then made larger than the copy by `margin` (same centre), so a
// turned copy is not cut off.
// Everything here is plain arithmetic over the file's bytes and the photo's pixels (no WebGL), so it is tested directly.

/** What a SHARP-layout .ply says about the camera and where its Gaussians fall. Pixels of SHARP's input picture. */
export interface PlyFacts {
  count: number; focal: number; cx: number; cy: number; width: number; height: number;
  /** the Gaussians' centres seen through that camera (z > 0 only) */
  box: { u0: number; u1: number; v0: number; v1: number };
  /** the median depth of those centres, metres (the turning point is on the box's middle ray at this depth) */
  depth: number;
}
/** The photo's opaque part, as fractions of its width and height. */
export interface AlphaBox { x0: number; x1: number; y0: number; y1: number }
/** The view a 3D copy is drawn through: the window of SHARP's picture the canvas shows, how much larger than the copy
 *  the canvas is (the same in both directions, centred), and the turning point (OpenCV metres). */
export interface ShapeFrame {
  full: { width: number; height: number; focal: number };
  window: { x: number; y: number; w: number; h: number };
  margin: number;
  pivot: [number, number, number];
}

const SIZES: Readonly<Record<string, number>> = { char: 1, uchar: 1, int8: 1, uint8: 1, short: 2, ushort: 2, int16: 2, uint16: 2, int: 4, uint: 4, int32: 4, uint32: 4, float: 4, float32: 4, double: 8, float64: 8 };
type Prop = { name: string; type: string };
type Element = { name: string; count: number; props: Prop[] };

/** Reads the header, every vertex centre and the camera elements. Null when it is not a binary little-endian PLY with
 *  float x, y, z and SHARP's `intrinsic` (9) and `image_size` (2) elements. */
export function plyFacts(buf: ArrayBuffer): PlyFacts | null {
  const bytes = new Uint8Array(buf), head = new TextDecoder().decode(bytes.subarray(0, Math.min(bytes.length, 8192)));
  const end = head.indexOf('end_header\n');
  if (!head.startsWith('ply\n') || end < 0 || !/\nformat binary_little_endian 1\.0\n/.test(head.slice(0, end + 1))) return null;
  const elements: Element[] = [];
  for (const line of head.slice(0, end).split('\n')) {
    const w = line.trim().split(/\s+/);
    if (w[0] === 'element' && w.length === 3) elements.push({ name: w[1]!, count: Number(w[2]), props: [] });
    else if (w[0] === 'property') {
      if (w[1] === 'list' || !elements.length || !(w[1]! in SIZES)) return null;
      elements[elements.length - 1]!.props.push({ type: w[1]!, name: w[2]! });
    }
  }
  const view = new DataView(buf);
  const size = (e: Element) => e.props.reduce((n, p) => n + SIZES[p.type]!, 0);
  const read = (type: string, at: number) => type === 'float' || type === 'float32' ? view.getFloat32(at, true) : type === 'double' || type === 'float64' ? view.getFloat64(at, true)
    : type === 'uint' || type === 'uint32' ? view.getUint32(at, true) : type === 'int' || type === 'int32' ? view.getInt32(at, true) : type === 'ushort' || type === 'uint16' ? view.getUint16(at, true)
    : type === 'short' || type === 'int16' ? view.getInt16(at, true) : type === 'uchar' || type === 'uint8' ? view.getUint8(at) : view.getInt8(at);
  let at = end + 'end_header\n'.length;
  let vertex: { at: number; stride: number; x: number; y: number; z: number; count: number } | null = null, intrinsic: number[] | null = null, imageSize: number[] | null = null;
  for (const e of elements) {
    if (!(Number.isInteger(e.count) && e.count >= 0)) return null;
    const stride = size(e), span = stride * e.count;
    if (at + span > buf.byteLength) return null;
    if (e.name === 'vertex') {
      let off = 0; const o: Record<string, number> = {};
      for (const p of e.props) { o[p.name] = p.type === 'float' || p.type === 'float32' ? off : -1; off += SIZES[p.type]!; }
      if (!(o.x! >= 0 && o.y! >= 0 && o.z! >= 0)) return null;
      vertex = { at, stride, x: o.x!, y: o.y!, z: o.z!, count: e.count };
    } else if ((e.name === 'intrinsic' && e.props.length === 1) || (e.name === 'image_size' && e.props.length === 1)) {
      const t = e.props[0]!.type, n = SIZES[t]!, vals = Array.from({ length: e.count }, (_, i) => read(t, at + i * n));
      if (e.name === 'intrinsic') intrinsic = vals; else imageSize = vals;
    }
    at += span;
  }
  if (!vertex || !intrinsic || intrinsic.length !== 9 || !imageSize || imageSize.length !== 2) return null;
  const focal = intrinsic[0]!, cx = intrinsic[2]!, cy = intrinsic[5]!, width = imageSize[0]!, height = imageSize[1]!;
  if (!(focal > 0 && width > 0 && height > 0 && Number.isFinite(cx) && Number.isFinite(cy))) return null;
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity, seen = 0;
  const every = Math.max(1, Math.floor(vertex.count / 50000)), depths: number[] = [];
  for (let i = 0; i < vertex.count; i++) {
    const b = vertex.at + i * vertex.stride, z = view.getFloat32(b + vertex.z, true);
    if (!(z > 1e-6)) continue;
    const u = focal * view.getFloat32(b + vertex.x, true) / z + cx, v = focal * view.getFloat32(b + vertex.y, true) / z + cy;
    if (!(Number.isFinite(u) && Number.isFinite(v))) continue;
    if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
    if (seen++ % every === 0) depths.push(z);
  }
  if (!seen || !(u1 > u0 && v1 > v0)) return null;
  depths.sort((a, b) => a - b);
  return { count: vertex.count, focal, cx, cy, width, height, box: { u0, u1, v0, v1 }, depth: depths[depths.length >> 1]! };
}

/** The opaque box of an RGBA picture (alpha ≥ 128, as the scan's mask counts it). Null when nothing is opaque. */
export function alphaBox(rgba: ArrayLike<number>, width: number, height: number, threshold = 128): AlphaBox | null {
  let x0 = width, x1 = -1, y0 = height, y1 = -1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (rgba[(y * width + x) * 4 + 3]! < threshold) continue;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return x1 < 0 ? null : { x0: x0 / width, x1: (x1 + 1) / width, y0: y0 / height, y1: (y1 + 1) / height };
}

/** Room around the copy for turning it: the photo's diagonal over its short side, with a little to spare, within limits. */
export const MARGIN_MIN = 1.4, MARGIN_MAX = 2.6;
export const marginFor = (w: number, h: number) => Math.max(MARGIN_MIN, Math.min(MARGIN_MAX, 1.1 * Math.hypot(w, h) / Math.max(1e-6, Math.min(w, h))));

/** The window of SHARP's picture the photo copy shows, then grown by the margin about its centre, and the turning point. */
export function shapeFrame(f: PlyFacts, photo: AlphaBox | null, photoAspect?: number): ShapeFrame {
  const a = photo && photo.x1 - photo.x0 > 0.02 && photo.y1 - photo.y0 > 0.02 ? photo : { x0: 0, x1: 1, y0: 0, y1: 1 };
  const gw = f.box.u1 - f.box.u0, gh = f.box.v1 - f.box.v0;
  let pw = gw / (a.x1 - a.x0), ph = gh / (a.y1 - a.y0);
  let x = f.box.u0 - a.x0 * pw, y = f.box.v0 - a.y0 * ph;
  // the canvas has the photo copy's own shape; a window of another shape (a rounding difference) grows to it about its centre
  if (photoAspect && photoAspect > 0 && Math.abs(pw / ph - photoAspect) > 1e-6) {
    const cxw = x + pw / 2, cyw = y + ph / 2;
    if (pw / ph < photoAspect) pw = ph * photoAspect; else ph = pw / photoAspect;
    x = cxw - pw / 2; y = cyw - ph / 2;
  }
  const margin = marginFor(pw, ph), mw = pw * margin, mh = ph * margin;
  const uc = (f.box.u0 + f.box.u1) / 2, vc = (f.box.v0 + f.box.v1) / 2;
  return {
    full: { width: f.width, height: f.height, focal: f.focal },
    window: { x: x + pw / 2 - mw / 2, y: y + ph / 2 - mh / 2, w: mw, h: mh },
    margin,
    pivot: [(uc - f.cx) / f.focal * f.depth, (vc - f.cy) / f.focal * f.depth, f.depth],
  };
}

/** Where the canvas goes over the copy's own box (CSS percentages of the box): `margin` times its size, same centre. */
export const canvasBox = (margin: number) => { const p = (n: number) => `${Math.round(n * 10000) / 100}%`; return { left: p(-(margin - 1) / 2), top: p(-(margin - 1) / 2), width: p(margin), height: p(margin) }; };

/** The photo's opaque box, read in the browser (a picture at most 512 px on its long side is enough). Null when it cannot be read. */
export async function photoAlphaBox(dataUri: string): Promise<AlphaBox | null> {
  try {
    const img = new Image();
    img.decoding = 'async'; img.src = dataUri;
    await img.decode();
    const k = Math.min(1, 512 / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);
    return alphaBox(ctx.getImageData(0, 0, w, h).data, w, h);
  } catch { return null; }
}
