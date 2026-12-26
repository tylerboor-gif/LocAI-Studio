// ── scripts/remote/pocket-icon.mjs (v6.8.8.14 session 1, Gate A1) — her picture for the Home Screen, drawn, not stored ──
//
// The app's icon is TIA as she rests: a dark body on the night ground, her photon ring brighter to one side, and a few of her neurons. It is
// drawn here from the same numbers as her body (the ring's profile, the resting tint) and written as a PNG, so there is no picture in the
// repository to go stale (house rule 8). iOS rounds the corners itself, so the ground goes to every edge.
import { deflateSync } from 'node:zlib';

const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const t = Buffer.concat([Buffer.from(type, 'latin1'), data]), out = Buffer.alloc(t.length + 8); out.writeUInt32BE(data.length, 0); t.copy(out, 4); out.writeUInt32BE(crc(t), t.length + 4); return out; };
export function png(size, pixel) {
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0, o = 0; y < size; y++) { raw[o++] = 0; for (let x = 0; x < size; x++) for (const v of pixel(x, y)) raw[o++] = Math.max(0, Math.min(255, Math.round(v * 255))); }
  const head = Buffer.alloc(13); head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const GROUND = [0.0196, 0.0275, 0.0588], TINT = [0.42, 0.62, 1];   // #05070f; taiModel.ts TAI_BASE_COLOR
const NODES = Array.from({ length: 34 }, (_, i) => { const y = 1 - 2 * (i + 0.5) / 34, r = Math.sqrt(1 - y * y), a = i * 2.399963; return [Math.cos(a) * r, y * 0.94, Math.sin(a) * r]; }).filter((p) => p[2] > -0.1);
/** `size` pixels square. `inset`: how much of it she fills (an icon that may be cropped to a circle needs more room round her). */
export function pocketIcon(size, inset = 0.33) {
  const c = size / 2, R = size * inset, px = 1 / R;
  return png(size, (x, y) => {
    const u = (x + 0.5 - c) / R, v = (y + 0.5 - c) / R, r = Math.hypot(u, v), beam = 0.6 + 0.4 * Math.cos(Math.atan2(v, u) + 2.3);
    const halo = Math.exp(-Math.max(r - 1, 0) * 3.4) * 0.16, inside = Math.max(0, Math.min(1, (1 - r) / (2 * px) + 0.5));
    const w = 0.03, ring = (Math.exp(-(((r - 1) / w) ** 2)) + 0.35 * Math.exp(-(((r - 1.04) / (w * 0.7)) ** 2)) + 0.2 * Math.exp(-(((r - 1) / (w * 5)) ** 2))) * (0.35 + 0.75 * beam);
    let glow = inside * 0.5 * Math.exp(-r * r * 7);
    if (inside > 0) for (const p of NODES) { const d = Math.hypot(u - p[0] * 0.8, v - p[1] * 0.8); glow += Math.exp(-((d / (0.045 + 0.02 * p[2])) ** 2)) * (0.35 + 0.5 * p[2]); }
    return [0, 1, 2].map((i) => { const ground = GROUND[i] * (1 - inside * 0.55) + TINT[i] * halo * (1 - inside), light = TINT[i] * 0.45 + 0.55; return ground + glow * (TINT[i] * 0.7 + 0.3) + ring * light; });
  });
}
