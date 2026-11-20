// ── scripts/tai-native/desk-memory.mjs (v6.8.7.3 Desk Lab rework, D1–D3) — desk memory, fixture-twin side ──
//
// Mirror of scripts/tai-native/Senses/DeskMemory.swift, line for line in behaviour (same constants, same order of
// arithmetic). LocAI Senses keeps, in memory only, what the marked work area of the desk looks like, and says when
// something on it appeared, was removed or changed. The test tests/live-session/v6873-desk-memory.ts runs both on the same
// generated clips and compares every event.
//
// How it sees (one brightness grid per analysed frame, DESK_W wide, cut into cells of CELL × CELL pixels):
//  • STRUCTURE, not colour. Each pixel's edge strength is its brightness step divided by the brightness around it, so a
//    lamp that dims, brightens or changes colour moves every number together and nothing "changes". A pixel differs from
//    the reference only when a strong edge stands where the other picture has none nearby (two thresholds, one pixel of
//    slack), in either direction: a new edge (`live`) or a vanished one (`ref`).
//  • The reference follows the desk wherever a cell is calm: not changed, not moving, no hand or forearm near.
//  • A light scene change (many cells' brightness jumps together) or a bumped camera (most of the cells that hold any
//    structure differ, in three or more separate places at once) relearns it all.
//  • SETTLE RULE: changed cells that touch each other, with no hand near them, not reaching in from the edge of the work
//    area, unchanged for SETTLE_MS, are one event. The event's region then becomes part of the reference.
//    v6.8.8 D2 (DeskMemory.swift DESK_EDGE_QUIET_MS has the cause): a group that touches the edge is an event too, `edge`,
//    once no hand has been in view for EDGE_QUIET_MS and it is not moving; its outline is the part inside the work area.
// Nothing here is saved or sent anywhere; no picture leaves this object.

export const DESK_W = 384;            // analysis width; height follows the camera's shape
export const CELL = 8;
export const T_HI = 0.2, T_LO = 0.1;  // edge strength: clearly an edge / clearly not
export const EDGE_FLOOR = 32;         // added to the local brightness, so dark sensor noise is not an edge
export const CELL_MIN = 5;            // differing pixels that make a cell "changed"
export const EVENT_MIN_PIXELS = 14;
export const SMOOTH_MS = 80, REF_MS = 1500, CALM_MS = 300, SETTLE_MS = 500, HAND_LINGER_MS = 400, QUIET_ABSORB_MS = 8000;
/** v6.8.8 D2: an object across the edge of the work area is an event once no hand has been in view this long (a first
 *  value: twice SETTLE_MS) and it is not moving. Leftovers are learned (QUIET_ABSORB_MS) only after that chance. */
export const EDGE_QUIET_MS = 2 * SETTLE_MS;
export const MOTION_BASE = 4, MOTION_SHARE = 0.04;
export const LIGHT_MS = 600, LIGHT_DEV = 0.12, LIGHT_SHARE = 0.4, SCENE_SHARE = 0.5, SCENE_GROUPS = 3, SCENE_MIN_CELLS = 12, RELEARN_CALM_MS = 500;
export const NOISE_WINDOW_MS = 10000, RECALIBRATE_RELEARNS = 3, RECALIBRATE_WITHIN_MS = 20000;
export const HAND_RADIUS_PALMS = 0.9, FOREARM_RADIUS_PALMS = 0.8, FOREARM_LENGTH_PALMS = 8;

/* ── geometry (D1) ── */
/** The 3×3 matrix (row-major, 9 numbers) taking desk coordinates (u across, v from the near edge to the far edge, 0–1)
 *  to picture points. `corners`: near-left, near-right, far-right, far-left. Null when the four points are no proper quad. */
export function deskHomography(corners) {
  if (!Array.isArray(corners) || corners.length !== 4) return null;
  const [p0, p1, p2, p3] = corners;
  const dx1 = p1[0] - p2[0], dx2 = p3[0] - p2[0], sx = p0[0] - p1[0] + p2[0] - p3[0];
  const dy1 = p1[1] - p2[1], dy2 = p3[1] - p2[1], sy = p0[1] - p1[1] + p2[1] - p3[1];
  const den = dx1 * dy2 - dx2 * dy1;
  if (!(Math.abs(den) > 1e-12)) return null;
  const g = (sx * dy2 - dx2 * sy) / den, h = (dx1 * sy - sx * dy1) / den;
  const m = [p1[0] - p0[0] + g * p1[0], p3[0] - p0[0] + h * p3[0], p0[0], p1[1] - p0[1] + g * p1[1], p3[1] - p0[1] + h * p3[1], p0[1], g, h, 1];
  return m.every(Number.isFinite) ? m : null;
}
export function invert3(m) {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
  if (!(Math.abs(det) > 1e-12)) return null;
  return [A / det, -(b * i - c * h) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, -(a * f - c * d) / det, C / det, -(a * h - b * g) / det, (a * e - b * d) / det];
}
export function applyHomography(m, x, y) { const w = m[6] * x + m[7] * y + m[8]; return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w]; }

/** Convex hull (Andrew's monotone chain) of points [[x, y], …]; returned in order around the shape. */
export function convexHull(points) {
  const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q); }
  const upper = [];
  for (let k = p.length - 1; k >= 0; k--) { const q = p[k]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q); }
  lower.pop(); upper.pop();
  return lower.concat(upper);
}
export function insideHull(hull, x, y) {
  const n = hull.length;
  if (n < 3) return false;
  let sign = 0;
  for (let k = 0; k < n; k++) {
    const a = hull[k], b = hull[(k + 1) % n], c = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
    if (c > 1e-9) { if (sign < 0) return false; sign = 1; } else if (c < -1e-9) { if (sign > 0) return false; sign = -1; }
  }
  return true;
}
export function hullArea(hull) { let s = 0; for (let k = 0; k < hull.length; k++) { const a = hull[k], b = hull[(k + 1) % hull.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; }

/* ── hands (never objects, never reference) ── */
const FINGERS = ['index', 'middle', 'ring', 'little'];
/** Capsules [ax, ay, bx, by, radius] in grid pixels around each hand's bones and its forearm (the forearm's has a sixth
 *  number, 1: trimmed like the hand, but nothing is held by it; deskSideCut). `hands`: the joints
 *  message's hands ({ joints: { name: [x, y, confidence] } }, 0–1 of the frame, top-left origin). */
export function deskHandZones(hands, w, h) {
  const out = [];
  for (const hand of hands ?? []) {
    const j = hand?.joints ?? {}, at = n => { const q = j[n]; return q && q[2] >= 0.3 ? [q[0] * w, q[1] * h] : null; };
    const wrist = at('wrist'), knuckle = at('middleMCP');
    if (!wrist || !knuckle) continue;
    const palm = Math.hypot(knuckle[0] - wrist[0], knuckle[1] - wrist[1]);
    if (!(palm > 1)) continue;
    const r = palm * HAND_RADIUS_PALMS, seg = (a, b) => { const p = at(a), q = at(b); if (p && q) out.push([p[0], p[1], q[0], q[1], r]); };
    for (const f of FINGERS) { seg('wrist', `${f}MCP`); seg(`${f}MCP`, `${f}PIP`); seg(`${f}PIP`, `${f}DIP`); seg(`${f}DIP`, `${f}Tip`); }
    seg('wrist', 'thumbCMC'); seg('thumbCMC', 'thumbMP'); seg('thumbMP', 'thumbIP'); seg('thumbIP', 'thumbTip');
    out.push([wrist[0], wrist[1], wrist[0] + (wrist[0] - knuckle[0]) * FOREARM_LENGTH_PALMS, wrist[1] + (wrist[1] - knuckle[1]) * FOREARM_LENGTH_PALMS, palm * FOREARM_RADIUS_PALMS, 1]);
  }
  return out;
}

/* ── desk memory (D2) ── */
export class DeskMemory {
  /** `corners`: the work area, 0–1 of the frame (near-left, near-right, far-right, far-left). */
  constructor(w, h, corners) {
    this.w = w; this.h = h; this.cols = Math.floor(w / CELL); this.rows = Math.floor(h / CELL);
    const n = w * h, c = this.cols * this.rows;
    this.smooth = new Float64Array(n); this.prev = new Uint8Array(n); this.liveE = new Float64Array(n); this.refE = new Float64Array(n); this.flag = new Uint8Array(n);
    this.mask = new Uint8Array(c); this.border = new Uint8Array(c); this.known = new Uint8Array(c); this.changed = new Uint8Array(c);
    this.nLive = new Int32Array(c); this.nRef = new Int32Array(c); this.cellMean = new Float64Array(c); this.slowMean = new Float64Array(c);
    this.handAt = new Float64Array(c).fill(-Infinity); this.movedAt = new Float64Array(c).fill(-Infinity); this.changedSince = new Float64Array(c).fill(-1);
    this.label = new Int32Array(c);
    this.first = true; this.lastT = 0; this.state = 'learning'; this.relearnSince = -1; this.relearns = []; this.lastHandT = -Infinity;
    this.candidates = []; this.nextEvent = 1; this.noise = []; this.maskCells = 0; this.frames = 0;
    const m = deskHomography((corners ?? []).map(p => [p[0] * w, p[1] * h])), inv = m ? invert3(m) : null;
    this.toDesk = inv;
    if (inv) for (let cy = 0; cy < this.rows; cy++) for (let cx = 0; cx < this.cols; cx++) {
      const [u, v] = applyHomography(inv, cx * CELL + CELL / 2, cy * CELL + CELL / 2);
      if (u >= 0 && u <= 1 && v >= 0 && v <= 1 && cx > 0 && cy > 0 && cx < this.cols - 1 && cy < this.rows - 1) { this.mask[cy * this.cols + cx] = 1; this.maskCells++; }
    }
    for (let cy = 0; cy < this.rows; cy++) for (let cx = 0; cx < this.cols; cx++) {
      const k = cy * this.cols + cx;
      if (this.mask[k] && (!this.mask[k - 1] || !this.mask[k + 1] || !this.mask[k - this.cols] || !this.mask[k + this.cols])) this.border[k] = 1;
    }
  }
  get usable() { return this.maskCells >= 12; }
  /** Forget the reference and learn the desk again (the Recalibrate / relearn button, a light scene change). */
  relearn() { this.known.fill(0); this.changedSince.fill(-1); this.candidates = []; this.state = 'learning'; this.relearnSince = -1; }

  /** One analysed frame. `luma`: w*h brightness bytes. `zones`: deskHandZones(). Returns what happened. */
  step(luma, tMs, zones) {
    const { w, h, cols, rows, smooth, prev, liveE, refE, flag, mask, known, changed, nLive, nRef, cellMean, slowMean, handAt, movedAt, changedSince } = this;
    const first = this.first, dt = first ? 0 : Math.max(0, tMs - this.lastT);
    this.first = false; this.lastT = tMs; this.frames++;
    const a = first ? 1 : 1 - Math.exp(-dt / SMOOTH_MS), b = first ? 1 : 1 - Math.exp(-dt / REF_MS), l = first ? 1 : 1 - Math.exp(-dt / LIGHT_MS);
    const n = w * h;
    for (let i = 0; i < n; i++) smooth[i] += (luma[i] - smooth[i]) * a;
    for (let y = 1; y < h - 1; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
      const g = Math.abs(smooth[i + 1] - smooth[i - 1]) + Math.abs(smooth[i + w] - smooth[i - w]);
      liveE[i] = g / ((smooth[i + 1] + smooth[i - 1] + smooth[i + w] + smooth[i - w]) / 4 + EDGE_FLOOR);
    }
    // hands and forearms
    for (const z of zones ?? []) {
      const r = z[4] + CELL * 0.75, x0 = Math.max(0, Math.floor((Math.min(z[0], z[2]) - r) / CELL)), x1 = Math.min(cols - 1, Math.floor((Math.max(z[0], z[2]) + r) / CELL));
      const y0 = Math.max(0, Math.floor((Math.min(z[1], z[3]) - r) / CELL)), y1 = Math.min(rows - 1, Math.floor((Math.max(z[1], z[3]) + r) / CELL));
      const dx = z[2] - z[0], dy = z[3] - z[1], len2 = dx * dx + dy * dy;
      for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
        const px = cx * CELL + CELL / 2 - z[0], py = cy * CELL + CELL / 2 - z[1], t = len2 > 0 ? Math.max(0, Math.min(1, (px * dx + py * dy) / len2)) : 0;
        const ex = px - t * dx, ey = py - t * dy;
        if (ex * ex + ey * ey <= r * r) { handAt[cy * cols + cx] = tMs; this.lastHandT = tMs; }
      }
    }
    // per cell: movement, brightness, differing pixels
    let lightCells = 0, changedCells = 0, knownFree = 0, handCells = 0, structured = 0, structuredChanged = 0;
    for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
      const k = cy * cols + cx;
      if (!mask[k]) continue;
      let sum = 0, diff = 0, live = 0, ref = 0, strong = 0;
      for (let y = cy * CELL; y < cy * CELL + CELL; y++) for (let x = cx * CELL, i = y * w + x; x < cx * CELL + CELL; x++, i++) {
        sum += luma[i]; diff += Math.abs(luma[i] - prev[i]); flag[i] = 0;
        if (liveE[i] >= T_HI || refE[i] >= T_HI) strong++;
        if (liveE[i] >= T_HI && this.quiet(refE, i)) { live++; flag[i] = 1; }
        else if (refE[i] >= T_HI && this.quiet(liveE, i)) { ref++; flag[i] = 2; }
      }
      const mean = sum / (CELL * CELL);
      if (!first && diff / (CELL * CELL) > MOTION_BASE + MOTION_SHARE * mean) movedAt[k] = tMs;
      cellMean[k] = mean;
      if (first) slowMean[k] = mean;
      if (Math.abs(mean - slowMean[k]) / (slowMean[k] + 16) > LIGHT_DEV) lightCells++;
      slowMean[k] += (mean - slowMean[k]) * l;
      nLive[k] = live; nRef[k] = ref;
      const inHand = tMs - handAt[k] <= HAND_LINGER_MS, calm = !inHand && tMs - movedAt[k] >= CALM_MS;
      if (inHand) handCells++;
      if (!known[k]) {   // never learned (the start, a relearn): take it as it is, once it is calm
        changed[k] = 0; changedSince[k] = -1;
        if (calm && this.state !== 'relearning') { this.adopt(k); }
        continue;
      }
      changed[k] = live + ref >= CELL_MIN ? 1 : 0;
      if (changed[k]) { if (changedSince[k] < 0) changedSince[k] = tMs; } else changedSince[k] = -1;
      if (!inHand) { knownFree++; if (changed[k]) changedCells++; if (strong >= CELL_MIN) { structured++; if (changed[k]) structuredChanged++; } }
      if (!changed[k] && calm) for (let y = cy * CELL; y < cy * CELL + CELL; y++) for (let x = cx * CELL, i = y * w + x; x < cx * CELL + CELL; x++, i++) refE[i] += (liveE[i] - refE[i]) * b;
      // Leftovers nobody claimed (specks, something lying across the edge), with no hand in view for a while: learn them.
      else if (changed[k] && calm && tMs - changedSince[k] >= QUIET_ABSORB_MS && tMs - this.lastHandT >= QUIET_ABSORB_MS) this.adopt(k);
    }
    prev.set(luma);
    const out = { state: this.state, events: [], changedShare: knownFree ? changedCells / knownFree : 0, lightShare: this.maskCells ? lightCells / this.maskCells : 0, noise: 0, relearned: false, suggestRecalibrate: false };

    // a light scene change or a bumped camera: relearn everything once it is calm again
    const scene = structured >= SCENE_MIN_CELLS && structuredChanged >= structured * SCENE_SHARE;
    if (out.lightShare >= LIGHT_SHARE && this.state !== 'relearning') { this.state = 'relearning'; this.relearnSince = tMs; this.candidates = []; }
    if (this.state === 'relearning') {
      if (out.lightShare >= 0.05) this.relearnSince = tMs;
      else if (tMs - this.relearnSince >= RELEARN_CALM_MS) {
        this.relearn(); out.relearned = true; this.relearns.push(tMs);
        while (this.relearns.length && tMs - this.relearns[0] > RECALIBRATE_WITHIN_MS) this.relearns.shift();
      }
    } else if (this.state === 'learning') {
      let learned = 0; for (let k = 0; k < known.length; k++) if (mask[k] && known[k]) learned++;
      if (this.maskCells && learned >= this.maskCells * 0.9) this.state = 'watching';
    } else {
      out.events = this.settle(tMs, scene);
      if (this.state === 'relearning') { this.relearnSince = tMs; this.candidates = []; }
    }
    out.state = this.state; out.suggestRecalibrate = this.relearns.length >= RECALIBRATE_RELEARNS;

    // referenceNoise: how much of the area "changed" on its own, over the last ten seconds with no hand in view
    if (this.state === 'watching' && handCells === 0 && !out.events.length) this.noise.push([tMs, out.changedShare]);
    while (this.noise.length && tMs - this.noise[0][0] > NOISE_WINDOW_MS) this.noise.shift();
    let s = 0; for (const q of this.noise) s += q[1];
    out.noise = this.noise.length ? s / this.noise.length : 0;
    return out;
  }
  /** No edge of `map` at or beside pixel i (one pixel of slack for camera shake). */
  quiet(map, i) {
    const w = this.w;
    return map[i] < T_LO && map[i - 1] < T_LO && map[i + 1] < T_LO && map[i - w] < T_LO && map[i + w] < T_LO && map[i - w - 1] < T_LO && map[i - w + 1] < T_LO && map[i + w - 1] < T_LO && map[i + w + 1] < T_LO;
  }
  /** The cell as it looks now becomes the reference. */
  adopt(k) {
    const cx = k % this.cols, cy = (k - cx) / this.cols, w = this.w;
    for (let y = cy * CELL; y < cy * CELL + CELL; y++) for (let x = cx * CELL, i = y * w + x; x < cx * CELL + CELL; x++, i++) this.refE[i] = this.liveE[i];
    this.known[k] = 1; this.changed[k] = 0; this.changedSince[k] = -1;
  }
  /** The settle rule: groups of changed cells → candidates → events. */
  settle(tMs, scene) {
    const { cols, rows, mask, known, changed, handAt, movedAt, border, label, flag, nLive, nRef, w } = this;
    const eligible = k => mask[k] && known[k] && changed[k] && tMs - handAt[k] > HAND_LINGER_MS;
    label.fill(0);
    const groups = [];
    for (let k0 = 0; k0 < label.length; k0++) {
      if (label[k0] || !eligible(k0)) continue;
      const id = groups.length + 1, cells = [k0]; label[k0] = id;
      let touchesHand = false, touchesBorder = false, moving = false, live = 0, ref = 0;
      for (let q = 0; q < cells.length; q++) {
        const k = cells[q], cx = k % cols, cy = (k - cx) / cols;
        live += nLive[k]; ref += nRef[k];
        if (border[k]) touchesBorder = true;
        if (tMs - movedAt[k] < CALM_MS) moving = true;
        // neighbours within two cells: a ring of edge cells with small gaps is still one thing
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          const x = cx + dx, y = cy + dy;
          if ((dx === 0 && dy === 0) || x < 0 || y < 0 || x >= cols || y >= rows) continue;
          const j = y * cols + x;
          if (mask[j] && tMs - handAt[j] <= HAND_LINGER_MS) touchesHand = true;
          if (!label[j] && eligible(j)) { label[j] = id; cells.push(j); }
        }
      }
      cells.sort((p, q) => p - q);
      groups.push({ cells, touchesHand, touchesBorder, moving, live, ref });
    }
    const next = [], events = [];
    // most of what has any structure differs, in several places at once: the camera was bumped, not an object moved
    if (scene && groups.filter(g => g.live + g.ref >= EVENT_MIN_PIXELS).length >= SCENE_GROUPS) { this.state = 'relearning'; return events; }
    for (const g of groups) {
      if (g.live + g.ref < EVENT_MIN_PIXELS) continue;
      // the same group as last frame keeps its clock; a group that grew, shrank or shifted starts again
      let since = tMs;
      for (const c of this.candidates) {
        let both = 0, i = 0, j = 0;
        while (i < c.cells.length && j < g.cells.length) { if (c.cells[i] === g.cells[j]) { both++; i++; j++; } else if (c.cells[i] < g.cells[j]) i++; else j++; }
        if (both * 10 >= (c.cells.length + g.cells.length - both) * 6) { since = c.since; break; }
      }
      if (g.moving || g.touchesHand) since = tMs;
      // v6.8.8 D2: across the edge only with no hand in view for EDGE_QUIET_MS (an arm reaching in has its hand in view)
      const edgeReady = g.touchesBorder && !g.moving && tMs - this.lastHandT >= EDGE_QUIET_MS;
      if (tMs - since >= SETTLE_MS && (!g.touchesBorder || edgeReady)) {
        const pts = [];
        for (const k of g.cells) { const cx = k % cols, cy = (k - cx) / cols; for (let y = cy * CELL; y < cy * CELL + CELL; y++) for (let x = cx * CELL, i = y * w + x; x < cx * CELL + CELL; x++, i++) if (flag[i]) pts.push([x, y]); }
        const hull = convexHull(pts);
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const p of hull) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
        const kind = g.ref >= 3 * g.live ? 'removed' : g.live >= 3 * g.ref ? 'appeared' : 'changed';
        events.push({ id: this.nextEvent++, kind, t: tMs, box: [x0, y0, x1 + 1, y1 + 1], hull, cells: g.cells.length, live: g.live, ref: g.ref, share: hullArea(hull) / (this.maskCells * CELL * CELL), edge: g.touchesBorder });
        // it is part of the desk now: the cells of the group, those inside its outline, and one cell around
        const take = new Set(g.cells);
        for (let cy = Math.floor(y0 / CELL); cy <= Math.floor(y1 / CELL); cy++) for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) if (insideHull(hull, cx * CELL + CELL / 2, cy * CELL + CELL / 2)) take.add(cy * cols + cx);
        for (const k of [...take]) { const cx = k % cols, cy = (k - cx) / cols; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = cx + dx, y = cy + dy; if (x >= 0 && y >= 0 && x < cols && y < rows) take.add(y * cols + x); } }
        for (const k of take) if (mask[k] && tMs - handAt[k] > HAND_LINGER_MS) this.adopt(k);
      } else next.push({ cells: g.cells, since });
    }
    this.candidates = next;
    return events;
  }

  /* ── what a debug snapshot shows (D9): the grids at analysis size, never a camera picture ── */
  /** Per cell: 0 outside the work area, 1 calm, 2 changed, 3 hand near, 4 not learned yet. */
  cellStates(tMs) {
    const out = new Uint8Array(this.cols * this.rows);
    for (let k = 0; k < out.length; k++) if (this.mask[k]) out[k] = !this.known[k] ? 4 : tMs - this.handAt[k] <= HAND_LINGER_MS ? 3 : this.changed[k] ? 2 : 1;
    return out;
  }
  /** The brightness grid as desk memory holds it now (smoothed), w*h bytes. */
  brightness() {
    const out = new Uint8Array(this.w * this.h);
    for (let i = 0; i < out.length; i++) out[i] = Math.max(0, Math.min(255, Math.round(this.smooth[i])));
    return out;
  }
}

/* ── the three signals (D3): does Apple's foreground instance agree with the changed region? ── */
/** `labels`: lw*lh instance labels of a crop (0 = background). `hull`: the changed region's outline in the crop's label
 *  pixels. Returns the instance that best matches it: `inside` = share of the instance within the region, `cover` =
 *  share of the region the instance fills, `score` = the smaller of the two. An instance that reaches all four sides of
 *  the crop is the desk, not an object, and is skipped. instance 0 = none. */
export function deskAgreement(labels, lw, lh, hull) {
  const total = new Int32Array(256), over = new Int32Array(256), x0 = new Int32Array(256).fill(lw), y0 = new Int32Array(256).fill(lh), x1 = new Int32Array(256).fill(-1), y1 = new Int32Array(256).fill(-1);
  let region = 0;
  for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
    const inside = insideHull(hull, x + 0.5, y + 0.5), n = labels[y * lw + x];
    if (inside) region++;
    if (!n) continue;
    total[n]++; if (inside) over[n]++;
    if (x < x0[n]) x0[n] = x; if (x > x1[n]) x1[n] = x; if (y < y0[n]) y0[n] = y; if (y > y1[n]) y1[n] = y;
  }
  let best = { instance: 0, inside: 0, cover: 0, score: 0, box: [0, 0, 0, 0] };
  for (let n = 1; n < 256; n++) {
    if (!total[n] || !region) continue;
    if (x0[n] <= 0 && y0[n] <= 0 && x1[n] >= lw - 1 && y1[n] >= lh - 1) continue;
    const inside = over[n] / total[n], cover = over[n] / region, score = Math.min(inside, cover);
    if (score > best.score) best = { instance: n, inside, cover, score, box: [x0[n], y0[n], x1[n] + 1, y1[n] + 1] };
  }
  return best;
}
/** The instance at a point of the crop, or the nearest within `radius` label pixels (pointing at something). 0 = none. */
export function deskInstanceAt(labels, lw, lh, px, py, radius) {
  let best = 0, bestD = Infinity;
  const r = Math.ceil(radius), cx = Math.round(px), cy = Math.round(py);
  for (let y = Math.max(0, cy - r); y <= Math.min(lh - 1, cy + r); y++) for (let x = Math.max(0, cx - r); x <= Math.min(lw - 1, cx + r); x++) {
    const n = labels[y * lw + x];
    if (!n) continue;
    const d = (x - px) * (x - px) + (y - py) * (y - py);
    if (d <= radius * radius && d < bestD) { best = n; bestD = d; }
  }
  return best;
}
/** Where one instance is in the crop: its box [x0, y0, x1, y1], pixel count, and outline (convex hull of its pixels). */
export function deskInstanceShape(labels, lw, lh, instance) {
  const pts = []; let count = 0;
  for (let y = 0; y < lh; y++) {
    let first = -1, last = -1;
    for (let x = 0; x < lw; x++) if (labels[y * lw + x] === instance) { count++; if (first < 0) first = x; last = x; }
    if (first >= 0) { pts.push([first, y]); if (last !== first) pts.push([last, y]); }
  }
  const hull = convexHull(pts);
  let x0 = lw, y0 = lh, x1 = -1, y1 = -1;
  for (const p of pts) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
  return { count, hull, box: [x0, y0, x1 + 1, y1 + 1] };
}

/* ── capture from the hand (v6.8.8 D1R; it replaces the D1 tracker that a "removed" event started) ── */
// The tracker is made when the Desk Lab starts a capture (`desk {do: "capture", on: true, from: "hand"}`) and lives until
// the Desk Lab ends it. It needs nothing from desk memory: no "removed" event, no size at rest, no work area.
//   Which hand   None is followed at first: every hand in view may be tried (HELD_GAP between tries), and the hand whose
//                cut finds something that is not hand is followed from then on (deskHeldPick; with two such hands, the one
//                with the longer palm: it is the one raised to a camera that looks down). A hand that holds nothing is
//                never followed.
//   Following    Each frame the followed hand is the palm within HELD_FOLLOW_PALMS palm lengths of where it was. With
//                none there for HELD_LOST_MS it is lost (counted); then, as at the start, a hand is followed only once
//                its cut finds something held. Another hand in view is never taken for it by being nearest.
//   Letting go   HELD_MISSES tries in a row in which the followed hand held nothing: it is no longer followed.
// While a hand is followed it says "take a view now" when that hand has been in view and steady for SIDES_STEADY_MS, at
// least SIDES_GAP_MS after the last try, up to CAPTURE_MAX views kept. DeskMemory.swift has the same, with the gates.
export const SIDES_GAP_MS = 1200, SIDES_STEADY_MS = 400, SIDES_STEADY_PALMS = 0.15;
/** A capture keeps at most this many views: the front (the first kept), eight round, three turned over. */
export const CAPTURE_MAX = 12;
export const HELD_FOLLOW_PALMS = 2, HELD_LOST_MS = 1000, HELD_MISSES = 3;
/** The ids a capture from the hand is known by start above this (kept views are 200001 on, pointed objects 100001 on). */
export const HELD_ID_MIN = 300000;
export const CAPTURE_SHARP_MIN = 1.5, CAPTURE_SIDE_MIN = 48, CAPTURE_HAND_MAX = 0.85, CAPTURE_DIFF_MIN = 0.08, CAPTURE_SIGN = 16, CAPTURE_ASPECT = 1.25;
/** How sharp the kept pixels are: the mean absolute Laplacian (4 neighbours) of `gray` over the pixels kept together
 *  with their four neighbours, gray levels, 2 places. 0 with fewer than 50 such pixels. */
export function deskSharpness(gray, keep, w, h) {
  if (!(w > 2 && h > 2) || gray.length !== w * h || keep.length !== w * h) return 0;
  let sum = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    if (!keep[i] || !keep[i - 1] || !keep[i + 1] || !keep[i - w] || !keep[i + w]) continue;
    sum += Math.abs(4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - w] - gray[i + w]); n++;
  }
  return n >= 50 ? Math.round(sum / n * 100) / 100 : 0;
}
/** How different two views are, 0–1, 3 places: the mean absolute difference of their signatures over the full range; 1
 *  when either is missing or the outline's width / height changed by CAPTURE_ASPECT times or more. */
export function deskViewDifference(a, b, aspectA, aspectB) {
  if (!a?.length || a.length !== b?.length || !(aspectA > 0) || !(aspectB > 0)) return 1;
  if (Math.max(aspectA, aspectB) / Math.min(aspectA, aspectB) >= CAPTURE_ASPECT) return 1;
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return Math.round(sum / a.length / 255 * 1000) / 1000;
}
export const SIDES_AREA_MIN = 0.25, SIDES_AREA_MAX = 6, SIDES_SLIVER = 6;
export const SIDES_CROP_PALMS = 2.5;
/** The grip: around each hand capsule, this many times its radius. An instance with a pixel in it is "in the hand". */
export const SIDES_GRIP = 1.5;
// v6.8.8 D1: the held-object cut judged against the holding hand in the same picture (DeskMemory.swift has the cause and
// why each number). With `palm` (the palm at the try, grid pixels): size HELD_MIN_PALM2…HELD_MAX_PALM2 square palm
// lengths, sliver under HELD_SLIVER_PALMS palm lengths, and an instance is the desk only when what is left of it once
// the hand is taken away fills SIDES_SURFACE of all the crop that is not hand. Without it (0): the old cut throughout.
export const HELD_MIN_PALM2 = 0.1, HELD_MAX_PALM2 = 12, HELD_SLIVER_PALMS = 0.2, SIDES_SURFACE = 0.85;
// v6.8.8 D1 correction (DeskMemory.swift DESK_HELD_BEHIND_PALMS): with `palm`, only the hand's own bones make a grip (the
// forearm capsule, a sixth number 1, is trimmed and holds nothing), and what lies more than HELD_BEHIND_PALMS palm
// lengths behind the wrist, along the forearm, is never kept.
export const HELD_BEHIND_PALMS = 1;
// v6.8.8 D2 (DeskMemory.swift DESK_NEW_TOL and its comment has the cause): with `palm`, the cut keeps what is NEW at the
// hand, not what is near it. `gray` and `empty` (lw*lh gray, 0–255): the crop now, and the same place in the last picture
// with no hand in it. A pixel differs when the two are more than NEW_TOL gray levels apart. An instance is used only when
// more than NEW_MOST of the pixels it would give (not hand, not behind the wrist) differ. Guard: when more than NEW_GUARD
// of the crop's background (no instance, not hand, not behind the wrist) also differs, or the background is under
// NEW_GUARD_MIN of the crop, the comparison is not trusted for that try. With no picture, or an untrusted one, only the
// instance with the largest share of its pixels inside the grip is used (first among those that would give enough to be
// kept: HELD_MIN_PALM2 square palms).
export const NEW_TOL = 20, NEW_MOST = 0.5, NEW_GUARD = 0.5, NEW_GUARD_MIN = 0.05;
// `lift` decides nothing any more; it is still measured.
export const SIDES_LIFT_MAX = 4;
export const REST_PALM_MS = 4000, REST_PALM_REACH = 2, REST_PALM_MIN = 3;
/** The palm length of the hand that took an object, while it was at the desk: the lower quartile of the palms seen
 *  ([t, x, y, palm], grid pixels) whose centre lay within REST_PALM_REACH palm lengths of the object's box. 0: not known. */
export function deskRestPalm(seen, x0, y0, x1, y1) {
  const near = [];
  for (const [, x, y, palm] of seen) { const reach = palm * REST_PALM_REACH; if (x >= x0 - reach && x <= x1 + reach && y >= y0 - reach && y <= y1 + reach) near.push(palm); }
  if (near.length < REST_PALM_MIN) return 0;
  near.sort((a, b) => a - b);
  return near[Math.floor((near.length - 1) / 4)];
}
/** How much nearer the camera the holding hand is than it was at the desk. 1 when not known. */
export function deskLift(palm, restPalm) { return palm > 0 && restPalm > 0 ? Math.max(1, Math.min(SIDES_LIFT_MAX, palm / restPalm)) : 1; }

/** One hand's palm ({ joints }): its centre (between the wrist and the middle knuckle), its length, and the box
 *  [x0, y0, x1, y1] of its confident joints, in grid pixels. Null without a confident wrist and middle knuckle. */
export function deskPalm(hand, w, h) {
  const j = hand?.joints ?? {}, at = n => { const q = j[n]; return q && q[2] >= 0.3 ? [q[0] * w, q[1] * h] : null; };
  const wrist = at('wrist'), knuckle = at('middleMCP');
  if (!wrist || !knuckle) return null;
  const palm = Math.hypot(knuckle[0] - wrist[0], knuckle[1] - wrist[1]);
  if (!(palm > 1)) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const n of Object.keys(j)) { const p = at(n); if (p) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); } }
  return { x: (wrist[0] + knuckle[0]) / 2, y: (wrist[1] + knuckle[1]) / 2, palm, box: [x0, y0, x1, y1] };
}

/** Which of the hands tried is the one holding something: among those whose cut found something held, the one with the
 *  longest palm; with none, the one with the longest palm (its reason is the one reported). -1 with no hand. */
export function deskHeldPick(held, palms) {
  let best = -1;
  for (let i = 0; i < palms.length; i++) {
    if (best < 0) { best = i; continue; }
    if (held[i] !== held[best]) { if (held[i]) best = i; continue; }
    if (palms[i] > palms[best]) best = i;
  }
  return best;
}
export class DeskHeld {
  constructor(object, tMs) {
    this.object = object; this.since = tMs; this.views = 0; this.tries = 0; this.lost = 0; this.pending = false; this.capturing = true; this.lastSign = []; this.lastAspect = 0;
    this.following = false; this.hands = []; this.misses = 0; this.lastTry = -Infinity; this.followSince = -1; this.seenAt = -Infinity; this.at = [0, 0]; this.track = [];
  }
  /** The Desk Lab ended the capture: nothing more is tried. */
  stop() { this.capturing = false; this.hands = []; }
  /** One analysed frame (`hands`: the joints message's hands). True: take a view now, of `this.hands` (the followed
   *  hand alone, or, with none followed, every hand in view). */
  feed(hands, w, h, tMs) {
    if (!this.capturing) { this.hands = []; return false; }
    const palms = [];
    for (const hand of hands ?? []) { const p = deskPalm(hand, w, h); if (p) palms.push(p); }
    if (this.following) {
      let best = null, bestD = Infinity;
      for (const p of palms) { const d = Math.hypot(p.x - this.at[0], p.y - this.at[1]); if (d <= HELD_FOLLOW_PALMS * p.palm && d < bestD) { best = p; bestD = d; } }
      if (best) {
        const p = best;
        this.hands = [p]; this.at = [p.x, p.y]; this.seenAt = tMs;
        if (this.followSince < 0) this.followSince = tMs;
        this.track.push([tMs, p.x, p.y]);
        while (this.track.length && tMs - this.track[0][0] > SIDES_STEADY_MS) this.track.shift();
        let moved = 0;
        for (const q of this.track) moved = Math.max(moved, Math.hypot(q[1] - p.x, q[2] - p.y));
        const steady = tMs - this.followSince >= SIDES_STEADY_MS && moved < SIDES_STEADY_PALMS * p.palm;
        return steady && !this.pending && tMs - this.lastTry >= SIDES_GAP_MS;
      }
      this.hands = []; this.track = []; this.followSince = -1;
      if (tMs - this.seenAt <= HELD_LOST_MS) return false;
      this.following = false; this.misses = 0; this.lost++;
    }
    this.hands = palms;
    return palms.length > 0 && !this.pending && tMs - this.lastTry >= SIDES_GAP_MS;
  }
  /** A view is being taken (no other until it is done). */
  tried(tMs) { this.pending = true; this.lastTry = tMs; this.tries++; }
  /** The view is done. `added`: it was kept (with its signature and its outline's width / height). `held`: the hand
   *  tried holds something that is not hand; (x, y): that hand's palm centre at the try, grid pixels. */
  done(added, held, x = 0, y = 0, sign = [], aspect = 0) {
    this.pending = false;
    if (added) { this.views++; if (sign.length) { this.lastSign = sign; this.lastAspect = aspect; } }
    if (held) {
      this.misses = 0;
      if (!this.following) { this.following = true; this.at = [x, y]; this.seenAt = this.lastTry; this.followSince = -1; this.track = []; }
    } else if (this.following) {
      this.misses++;
      if (this.misses >= HELD_MISSES) { this.following = false; this.misses = 0; }
    }
    if (this.views >= CAPTURE_MAX) this.capturing = false;
  }
}

/** What is in the hand that is not the hand. `labels`: lw*lh instance labels of the crop around the holding hand (0 =
 *  background). `zones`: the hand capsules (deskHandZones) in label pixels. Keeps the instances that touch the hand,
 *  without the hand's own pixels; an instance that reaches all four sides of the crop is the desk and is skipped. Found
 *  when the kept area, in grid pixels (`gridPerLabel`: grid pixels per label pixel), is SIDES_AREA_MIN…SIDES_AREA_MAX
 *  times `restArea` and its box's short side is at least SIDES_SLIVER grid pixels. `keep`: 1 for each kept pixel.
 *  `reason` says why nothing was found ('' when found): 'no-foreground' (no instance reaches into the grip), 'only-hand'
 *  (the instances there reached the minimum, but not once the hand's own pixels were taken away), 'too-small' (under the
 *  minimum even with the hand), 'too-big', 'sliver' (the box's short side under SIDES_SLIVER). `area`: the kept area, grid
 *  pixels; `ratio`: `area` / `restArea`, 2 places (-1 without a size at rest).
 *  v6.8.8 D2, with `palm`: `gray`, `empty` as at NEW_TOL. 'nothing-new': the comparison was trusted and every instance at
 *  the hand was already there. Reported: `newPicture` (both pictures given), `newTrusted`, `newGuard` (the share of the
 *  background that differs, 2 places; -1 without a picture), `newShares` (each used instance's share of new pixels, 2
 *  places, when trusted), `newRefused` (instances refused as not new), `newFallback` (the largest-share-in-the-grip rule
 *  chose). */
export function deskSideCut(labels, lw, lh, zones, restArea, s, palm = 0, gray = null, empty = null) {
  const out = { found: false, count: 0, instances: 0, box: [0, 0, 0, 0], keep: new Uint8Array(0), reason: '', area: 0, ratio: -1, handShare: -1, palms: -1, behindShare: -1,
    newPicture: false, newTrusted: false, newGuard: -1, newShares: [], newRefused: 0, newFallback: false };
  if (!(lw > 0 && lh > 0) || labels.length !== lw * lh) return out;
  const inHand = new Uint8Array(lw * lh), touches = new Uint8Array(256), left = new Int32Array(256), back = new Uint8Array(lw * lh);
  const behindT = HELD_BEHIND_PALMS / FOREARM_LENGTH_PALMS;
  // v6.8.8 D2: per instance, the pixels it would give, those of them inside the grip, and those that differ from `empty`
  const picture = palm > 0 && !!gray && !!empty && gray.length === lw * lh && empty.length === lw * lh;
  const give = new Int32Array(256), giveGrip = new Int32Array(256), giveNew = new Int32Array(256);
  let notHand = 0, bg = 0, bgNew = 0;
  const ix0 = new Int32Array(256).fill(lw), iy0 = new Int32Array(256).fill(lh), ix1 = new Int32Array(256).fill(-1), iy1 = new Int32Array(256).fill(-1);
  for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
    const px = x + 0.5, py = y + 0.5, i = y * lw + x, n = labels[i];
    let hand = false, grip = false, behind = false;
    for (const z of zones) {
      const dx = z[2] - z[0], dy = z[3] - z[1], len2 = dx * dx + dy * dy, qx = px - z[0], qy = py - z[1];
      const raw = len2 > 0 ? (qx * dx + qy * dy) / len2 : 0, t = Math.max(0, Math.min(1, raw));
      const ex = qx - t * dx, ey = qy - t * dy, d2 = ex * ex + ey * ey, g = z[4] * SIDES_GRIP;
      const arm = palm > 0 && z[5] === 1;
      if (!arm && d2 <= g * g) grip = true;
      if (arm && raw > behindT) behind = true;
      if (d2 <= z[4] * z[4]) { hand = true; break; }
    }
    if (hand) inHand[i] = 1; else { notHand++; if (n) left[n]++; if (behind) back[i] = 1; }
    if (grip && n) touches[n] = 1;
    if (n) { if (x < ix0[n]) ix0[n] = x; if (x > ix1[n]) ix1[n] = x; if (y < iy0[n]) iy0[n] = y; if (y > iy1[n]) iy1[n] = y; }
    if (palm > 0 && !hand && !behind) {
      const differs = picture && Math.abs(gray[i] - empty[i]) > NEW_TOL;
      if (n) { give[n]++; if (grip) giveGrip[n]++; if (differs) giveNew[n]++; } else { bg++; if (differs) bgNew++; }
    }
  }
  const use = new Uint8Array(256), candidates = [];
  for (let n = 1; n < 256; n++) if (touches[n]) {
    const desk = palm > 0 ? (notHand > 0 && left[n] >= SIDES_SURFACE * notHand) : (ix0[n] <= 0 && iy0[n] <= 0 && ix1[n] >= lw - 1 && iy1[n] >= lh - 1);
    if (desk) continue;
    // (with `palm`, an instance that would give nothing is all hand: used as before, for the hand's share, never judged)
    if (palm > 0 && give[n] > 0) candidates.push(n); else { use[n] = 1; out.instances++; }
  }
  let newUsed = 0;
  if (palm > 0) {
    // v6.8.8 D2: what is new at the hand, when the picture with no hand is there and trusted; else the one instance most inside the grip
    out.newPicture = picture;
    if (picture && bg > 0) out.newGuard = Math.round(bgNew / bg * 100) / 100;
    out.newTrusted = picture && bg >= NEW_GUARD_MIN * lw * lh && bgNew <= NEW_GUARD * bg;
    if (out.newTrusted) {
      for (const n of candidates) {
        const share = give[n] > 0 ? giveNew[n] / give[n] : 0;
        if (share > NEW_MOST) { use[n] = 1; out.instances++; newUsed++; out.newShares.push(Math.round(share * 100) / 100); } else out.newRefused++;
      }
    } else if (candidates.length) {
      const min = HELD_MIN_PALM2 * palm * palm, rank = n => [give[n] * s * s >= min ? 1 : 0, give[n] > 0 ? giveGrip[n] / give[n] : 0, giveGrip[n]];
      let best = candidates[0];
      for (const n of candidates.slice(1)) { const a = rank(n), b = rank(best); if (a[0] > b[0] || (a[0] === b[0] && (a[1] > b[1] || (a[1] === b[1] && a[2] > b[2])))) best = n; }
      use[best] = 1; out.instances++; newUsed = 1; out.newFallback = true;
    }
  }
  const keep = new Uint8Array(lw * lh);
  let x0 = lw, y0 = lh, x1 = -1, y1 = -1, all = 0, trimmed = 0;
  for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
    const i = y * lw + x;
    if (!use[labels[i]]) continue;
    all++;
    if (back[i]) { trimmed++; continue; }
    if (!inHand[i]) { keep[i] = 1; out.count++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  out.keep = keep;
  // the hand's share of what is at the hand (what was trimmed behind the wrist is neither hand nor object)
  if (all - trimmed > 0) out.handShare = Math.round((all - trimmed - out.count) / (all - trimmed) * 100) / 100;
  if (palm > 0 && out.count + trimmed > 0) out.behindShare = Math.round(trimmed / (out.count + trimmed) * 100) / 100;
  const area = out.count * s * s;
  out.area = area;
  out.ratio = restArea > 0 ? Math.round(area / restArea * 100) / 100 : -1;
  if (out.newTrusted && out.newRefused > 0 && newUsed === 0) { out.reason = 'nothing-new'; return out; }
  if (!out.instances) { out.reason = 'no-foreground'; return out; }
  if (out.count > 0) out.box = [x0, y0, x1 + 1, y1 + 1];
  const short = Math.min(out.box[2] - out.box[0], out.box[3] - out.box[1]) * s;
  const lo = palm > 0 ? HELD_MIN_PALM2 * palm * palm : restArea * SIDES_AREA_MIN, hi = palm > 0 ? HELD_MAX_PALM2 * palm * palm : restArea * SIDES_AREA_MAX;
  if (palm > 0) out.palms = Math.round(area / (palm * palm) * 100) / 100;
  if (area < lo) out.reason = all * s * s >= lo ? 'only-hand' : 'too-small';
  else if (area > hi) out.reason = 'too-big';
  else if (short < (palm > 0 ? HELD_SLIVER_PALMS * palm : SIDES_SLIVER)) out.reason = 'sliver';
  else out.found = true;
  return out;
}

/** v6.8.8 D0, measurement only (the Desk Lab's measuring switch; nothing the Desk Lab decides reads it). The same cut as
 *  deskSideCut, counted step by step, with the hand taken away either by the capsules (`handMask` null: then `reason`,
 *  `kept` and `ratio` equal deskSideCut's `reason`, `found` and `ratio`) or by a mask (lw*lh, non-zero = the hand: Apple's
 *  person mask in DeskVision.swift deskMeasureSide). The grip is always the capsules widened. `instances`: instances in the
 *  grid; `grip`: those reaching the grip; `spanning`: of those, the ones whose box spans the whole grid (skipped as the
 *  desk); `largestHandShare`: the share of the largest instance's pixels inside the capsules, 2 places (-1 with no
 *  instance). A grid or mask of the wrong size is 'no-mask'. Mirrored by DeskMemory.swift deskSideMeasure. */
export function deskSideMeasure(labels, lw, lh, zones, restArea, s, handMask = null, palm = 0) {
  const out = { instances: 0, grip: 0, spanning: 0, surface: 0, largestHandShare: -1, spanShare: -1, kept: false, reason: '', ratio: -1, palms: -1 };
  if (!(lw > 0 && lh > 0) || labels.length !== lw * lh || (handMask && handMask.length !== lw * lh)) { out.reason = 'no-mask'; return out; }
  const inCaps = new Uint8Array(lw * lh), touches = new Uint8Array(256), pixels = new Int32Array(256), capsPixels = new Int32Array(256);
  const ix0 = new Int32Array(256).fill(lw), iy0 = new Int32Array(256).fill(lh), ix1 = new Int32Array(256).fill(-1), iy1 = new Int32Array(256).fill(-1);
  let notHandM = 0;
  const back = new Uint8Array(lw * lh), behindT = HELD_BEHIND_PALMS / FOREARM_LENGTH_PALMS;
  for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
    const px = x + 0.5, py = y + 0.5, i = y * lw + x, n = labels[i];
    let hand = false, grip = false, behind = false;
    for (const z of zones) {
      const dx = z[2] - z[0], dy = z[3] - z[1], len2 = dx * dx + dy * dy, qx = px - z[0], qy = py - z[1];
      const raw = len2 > 0 ? (qx * dx + qy * dy) / len2 : 0, t = Math.max(0, Math.min(1, raw));
      const ex = qx - t * dx, ey = qy - t * dy, d2 = ex * ex + ey * ey, g = z[4] * SIDES_GRIP;
      const arm = palm > 0 && z[5] === 1;
      if (!arm && d2 <= g * g) grip = true;
      if (arm && raw > behindT) behind = true;
      if (d2 <= z[4] * z[4]) { hand = true; break; }
    }
    if (hand) inCaps[i] = 1; else { notHandM++; if (behind) back[i] = 1; }
    if (grip && n) touches[n] = 1;
    if (n) { pixels[n]++; if (hand) capsPixels[n]++; if (x < ix0[n]) ix0[n] = x; if (x > ix1[n]) ix1[n] = x; if (y < iy0[n]) iy0[n] = y; if (y > iy1[n]) iy1[n] = y; }
  }
  let largest = 0;
  for (let n = 1; n < 256; n++) if (pixels[n] > 0) { out.instances++; if (largest === 0 || pixels[n] > pixels[largest]) largest = n; }
  if (largest > 0) out.largestHandShare = Math.round(capsPixels[largest] / pixels[largest] * 100) / 100;
  const use = new Uint8Array(256);
  let used = 0, spanPixels = 0;
  for (let n = 1; n < 256; n++) if (touches[n]) {
    out.grip++;
    const spans = ix0[n] <= 0 && iy0[n] <= 0 && ix1[n] >= lw - 1 && iy1[n] >= lh - 1, desk = notHandM > 0 && pixels[n] - capsPixels[n] >= SIDES_SURFACE * notHandM;
    if (spans) { out.spanning++; spanPixels = Math.max(spanPixels, pixels[n]); }
    if (desk) out.surface++;
    if (!(palm > 0 ? desk : spans)) { use[n] = 1; used++; }
  }
  if (out.spanning > 0) out.spanShare = Math.round(spanPixels / (lw * lh) * 100) / 100;
  const mask = handMask ?? inCaps;
  let count = 0, all = 0, x0 = lw, y0 = lh, x1 = -1, y1 = -1;
  for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
    const i = y * lw + x;
    if (!use[labels[i]]) continue;
    all++;
    if (back[i]) continue;
    if (!mask[i]) { count++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  const area = count * s * s;
  out.ratio = restArea > 0 ? Math.round(area / restArea * 100) / 100 : -1;
  if (!used) { out.reason = 'no-foreground'; return out; }
  const box = count > 0 ? [x0, y0, x1 + 1, y1 + 1] : [0, 0, 0, 0];
  const short = Math.min(box[2] - box[0], box[3] - box[1]) * s;
  const lo = palm > 0 ? HELD_MIN_PALM2 * palm * palm : restArea * SIDES_AREA_MIN, hi = palm > 0 ? HELD_MAX_PALM2 * palm * palm : restArea * SIDES_AREA_MAX;
  if (palm > 0) out.palms = Math.round(area / (palm * palm) * 100) / 100;
  if (area < lo) out.reason = all * s * s >= lo ? 'only-hand' : 'too-small';
  else if (area > hi) out.reason = 'too-big';
  else if (short < (palm > 0 ? HELD_SLIVER_PALMS * palm : SIDES_SLIVER)) out.reason = 'sliver';
  else out.kept = true;
  return out;
}

/* ── clips (D9): what desk memory saw, so it can run again on a saved clip ── */
// "LDC1", u32 header length, header JSON { w, h, corners, count }, then per frame: f64 t (ms), u32 hands length,
// hands JSON (the joints message's hands), w*h brightness bytes. Little-endian. Brightness grid and joints only.
export function encodeClip({ w, h, corners, frames }) {
  const header = Buffer.from(JSON.stringify({ w, h, corners, count: frames.length })), parts = [Buffer.from('LDC1'), Buffer.alloc(4), header];
  parts[1].writeUInt32LE(header.length, 0);
  for (const f of frames) {
    const hands = Buffer.from(JSON.stringify(f.hands ?? [])), head = Buffer.alloc(12);
    head.writeDoubleLE(f.t, 0); head.writeUInt32LE(hands.length, 8);
    parts.push(head, hands, Buffer.from(f.luma.buffer, f.luma.byteOffset, f.luma.byteLength));
  }
  return Buffer.concat(parts);
}
export function decodeClip(buf) {
  if (buf.length < 8 || buf.toString('latin1', 0, 4) !== 'LDC1') throw new Error('Not a Desk Lab clip.');
  const hl = buf.readUInt32LE(4), header = JSON.parse(buf.toString('utf8', 8, 8 + hl)), frames = [];
  let at = 8 + hl; const n = header.w * header.h;
  while (at + 12 <= buf.length) {
    const t = buf.readDoubleLE(at), hn = buf.readUInt32LE(at + 8); at += 12;
    if (at + hn + n > buf.length) break;
    const hands = JSON.parse(buf.toString('utf8', at, at + hn)); at += hn;
    frames.push({ t, hands, luma: new Uint8Array(buf.buffer, buf.byteOffset + at, n) }); at += n;
  }
  return { w: header.w, h: header.h, corners: header.corners, frames };
}
/** Run desk memory over a clip. Returns its events and numbers, and the lines the Swift replay prints for the same clip. */
export function replayClip(clip) {
  const m = new DeskMemory(clip.w, clip.h, clip.corners), events = [], lines = [];
  let relearns = 0, noise = 0, watching = 0;
  for (const f of clip.frames) {
    const r = m.step(f.luma, f.t, deskHandZones(f.hands, clip.w, clip.h));
    if (r.relearned) relearns++;
    if (r.state === 'watching') watching++;
    noise = r.noise;
    for (const e of r.events) { events.push(e); lines.push(`E ${e.kind} ${Math.round(e.t)} ${e.box.join(' ')} ${e.cells} ${e.live} ${e.ref}${e.edge ? ' edge' : ''}`); }
  }
  lines.push(`N ${Math.round(noise * 10000)} R ${relearns} F ${clip.frames.length} W ${watching} M ${m.maskCells}`);
  return { events, relearns, noise, frames: clip.frames.length, watching, maskCells: m.maskCells, lines };
}
/** Run the capture tracker over a clip's hands: one line per try (its time, the views after it, whether a hand is
 *  followed after it, how often the followed hand was lost) and a last line (views, tries, capturing, following, lost).
 *  A hand "holds something" here when its palm centre is in the upper 0.6 of the grid, before `holdsUntil` ms; the hand
 *  tried is deskHeldPick's; try number `missTry` keeps nothing. The same lines DeskMemory.swift's deskHeldLines prints. */
export function deskHeldLines(clip, holdsUntil = Infinity, missTry = 2) {
  const lines = [];
  if (!clip.frames.length) return ['Z 0 0 false false 0'];
  const s = new DeskHeld(HELD_ID_MIN + 1, clip.frames[0].t);
  for (const f of clip.frames) {
    if (s.feed(f.hands, clip.w, clip.h, f.t)) {
      s.tried(f.t);
      const held = s.hands.map(p => f.t < holdsUntil && p.y < clip.h * 0.6), i = deskHeldPick(held, s.hands.map(p => p.palm));
      const p = s.hands[i], holds = held[i];
      s.done(holds && s.tries !== missTry, holds, p.x, p.y);
      lines.push(`T ${Math.round(f.t)} ${s.views} ${s.following} ${s.lost}`);
    }
  }
  lines.push(`Z ${s.views} ${s.tries} ${s.capturing} ${s.following} ${s.lost}`);
  return lines;
}
