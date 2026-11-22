/* ── TAI event horizon V4 — shader ──────────────────────────────────────────
 *
 * V2's horizon (lensed hexes, depth disc, photon ring, breathing, frame drag,
 * travelling warp), drawn on the SAME lattice the Living Surface draws, so the
 * two meet without a seam:
 *
 *   geometry  pointy-top hexes, spacing --sf-cell, origin at the viewport's
 *             top-left (field.glsl.ts hexEdge). The Lit/Calm Canvas2D tiers put
 *             rows 0.2887 cells higher; `u_offY` follows whichever tier is live.
 *   handoff   over e ∈ [0.78, 1] of the window ellipse, V4 fades out exactly as
 *             the CSS hole in `.surface-field` fades in (60-v6835-horizon.css), and
 *             the lens displacement is already zero there, so both draw the same
 *             lines in the same place at the field's own resting strength.
 *   inside    V2's look: crisp lines, V2 contrast, lens, disc, ring.
 *
 * Output is premultiplied RGBA; transparent outside the window.
 *
 * v6.8.5.1 (#59) — TIA's vision response at the photon ring: frame corner brackets with a scan line for a screen look; for
 * a camera look (v6.8.5.3 Gate E) TIA herself is the lens — the ring tightens and goes crisp, the honeycomb racks focus,
 * a faint chromatic edge settles out, and the real shutter is one brief ring contraction with a flash. Nothing is drawn
 * over her core. Zero presence draws nothing, so every other state is pixel-identical.
 *
 * v6.8.6.6 — a desk look ("TAI, look at my desk") is related to the screen look but reads differently at a glance: a warm
 * amber tabletop drawn in perspective (narrow far edge, wide near edge), round object markers instead of window panes,
 * and a scanner bar that crosses the desk from left to right instead of a line running down the screen.
 */

export const HZ_VERT = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

import { VOID_GLSL } from '../../../surface/voidGlsl';

export const HZ_FRAG = `#version 300 es
precision highp float;
out vec4 fragColor;

uniform vec2  u_res;       // drawing buffer, device px
uniform float u_dpr;       // device px per CSS px
uniform vec2  u_view;      // viewport, CSS px (field wash coordinates)

uniform vec2  u_c;         // lens centre, CSS px (includes motion lag)
uniform float u_rh;        // horizon radius
uniform vec2  u_win;       // window ellipse radii
uniform float u_on;        // lattice/lens presence
uniform float u_blackPoint, u_restExterior;
uniform float u_lens, u_depth, u_ring, u_ringW, u_drag, u_inflow;
uniform float u_oscPhase, u_beamPhase; // integrated on the CPU (v6.8.5.3 Gate S): never time × a changing speed
uniform float u_time, u_energy, u_dark, u_opacity, u_stretch;
uniform vec2  u_dir;
uniform vec4  u_rip[4];    // xy, age, kind + strength (0 warp displacement, 1 speech light)
uniform vec2  u_ripGain;   // warp px, speech light gain
uniform float u_breath;    // hex breath amount
uniform float u_breathV;   // breath level 0..1 (shared with the dock ring)
uniform vec3  u_ringTint;
uniform vec3  u_stage;     // x = stage left edge, y = right edge (CSS px), z = taper width (px). Distortion fades to 0 at the edges.
uniform vec3  u_aperture;  // camera look: presence, opening (0.2–1), shutter flash
uniform float u_hot;       // v6.8.5.3 Gate E reissue: ambient microphone actually capturing (red ring + 12 o'clock dot)
uniform float u_mic;       // v6.8.6: live microphone still capturing during another state (12 o'clock dot only; ring keeps its tint)
uniform vec4 u_sight;     // damped focus, confirmed lock pulse, one-shot camera request, kind (1 camera, 2 screen, 3 desk)
uniform vec4 u_scanDetail; // frame morph, schematic regions, attention phase, actual model examination
uniform vec3  u_scan;      // screen look: frame presence, sweep position (0–1), sweep strength
uniform vec4  u_tunnel;    // v6.8.5.3 Gate D: Hex Tunnel presence, travel (cells), rotational shear, glow
uniform vec4  u_tunnelB;   // mouth radius, exit radius (CSS px), perspective exponent, isotropic radius r0 (CSS px)
uniform vec2  u_win0;      // the resting window: lens and line style never follow the tunnel's grown window
uniform vec4  u_void;      // v6.8.5.3 Gate P: the composer opening (centre xy, half size zw) — same data as the Surface Field
uniform vec4  u_voidShape; // radius, band, push, amount — the one cell-relative envelope (voidLattice cellRelativeVoid)
uniform vec4  u_void2, u_voidShape2; // v6.8.5.3 D2: the Mini orb's opening (same layout; the Surface Field draws it too)

// Living Surface lattice + palette (read from LocAI's own tokens, never changed)
uniform float u_cell;      // --sf-cell
uniform float u_offY;      // 0 on Living, 0.2887 on Lit/Calm (Canvas2D tile origin)
uniform float u_crisp;     // edge line style: 0 = shader's soft line, 1 = Canvas2D's 1.1 px stroke
uniform float u_edgeA;     // the backdrop's resting line alpha on this tier
uniform vec3  u_ink, u_t1, u_t2, u_t3;

const float SQRT3 = 1.7320508075688772;
float sq(float x) { return x * x; }

// field.glsl.ts hexEdge — 0.5 at the centre, 0 on the edge.
float hexEdge(vec2 uv) {
  vec2 r = vec2(1.0, SQRT3), h = r * 0.5;
  vec2 a = mod(uv, r) - h, b = mod(uv - h, r) - h;
  vec2 g = dot(a, a) < dot(b, b) ? a : b;
  g = abs(g);
  return 0.5 - max(dot(g, vec2(0.5, SQRT3 * 0.5)), g.x);
}
vec4 over(vec4 top, vec4 bot) { return top + bot * (1.0 - top.a); }
float tHash(float n) { return fract(sin(n) * 43758.5453); }
// hexEdge plus the cell's centre (for per-cell shading in the tunnel walls).
vec3 hexCell(vec2 uv) {
  vec2 r = vec2(1.0, SQRT3), h = r * 0.5;
  vec2 a = mod(uv, r) - h, b = mod(uv - h, r) - h;
  vec2 g = dot(a, a) < dot(b, b) ? a : b;
  vec2 c = uv - g; g = abs(g);
  return vec3(0.5 - max(dot(g, vec2(0.5, SQRT3 * 0.5)), g.x), c);
}
${VOID_GLSL}

void main() {
  vec2 p = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y) / u_dpr;
  vec2 v = p - u_c;
  float e = length(v / u_win);                       // window ellipse coordinate (grown to the viewport during a tunnel)
  if (e >= 1.0) { fragColor = vec4(0.0); return; }
  float W = 1.0 - smoothstep(0.78, 1.0, e);          // handoff weight (CSS hole = 1 - W)
  // Lens and line style follow the RESTING window, so growing the window for a tunnel changes no resting pixel: outside
  // it the horizon simply draws the backdrop's own lattice where the CSS hole has taken the backdrop away.
  float e0 = length(v / u_win0);
  // Stage taper: full V2 distortion near TAI, none over the rails (they show the backdrop's own lattice).
  float stg = smoothstep(0.0, u_stage.z, min(p.x - u_stage.x, u_stage.y - p.x));
  float inner = (1.0 - smoothstep(0.42, 0.78, e0)) * stg;  // V2 style inside, backdrop style at the edges

  float rt = length(v) + 1e-3;
  vec2 n = v / rt;
  float par = dot(v, u_dir);
  vec2 ve = v - u_dir * par + u_dir * par / (1.0 + u_stretch);
  float r = length(ve) + 1e-3;
  float vr = r / u_rh;
  // The same horizon, transitioning from its circle toward the reference's spatial frame. No second scene.
  if (u_scanDetail.x > 0.001) {
    vec2 bq = ve / u_rh;
    bool deskBox = u_sight.w > 2.5;
    if (deskBox) bq.x *= 1.0 - 0.30 * bq.y;          // desk: a tabletop in perspective, narrow far edge
    vec2 box = abs(bq) - (deskBox ? vec2(1.0, 0.50) : vec2(0.97, 0.58));
    float boxDistance = length(max(box, 0.0)) + min(max(box.x, box.y), 0.0) - 0.12;
    vr = 1.0 + mix(vr - 1.0, boxDistance, u_scanDetail.x);
  }

  // ── V2 lens, windowed so displacement is exactly zero from e = 0.78 outward
  float Rc = 0.78 * rt / max(e0, 1e-3);               // distance to the e = 0.78 contour along this ray
  float k = 0.81 / max(1.0 - u_rh / Rc, 0.25);
  float defl = u_lens * k * u_rh * u_rh * max(1.0 / max(r, u_rh * 0.36) - 1.0 / Rc, 0.0);
  defl *= 1.0 - smoothstep(0.6, 0.78, e0);
  vec2 sv = v - n * defl * stg;
  sv += n * u_inflow * u_rh * 0.035 * (0.5 + 0.5 * sin(u_time * 1.3)) * inner / max(vr, 1.0);
  float q = 1.0 / max(vr, 0.6);
  float ang = u_drag * u_lens * q * q * (1.0 + 0.18 * sin(u_oscPhase)) * inner;
  float cs = cos(ang), sn = sin(ang);
  sv = vec2(cs * sv.x - sn * sv.y, sn * sv.x + cs * sv.y);

  // ── ripples: warp displaces (minimize/restore), speech adds light only
  float outside = smoothstep(1.0, 1.15, vr) * inner;
  float speechGlow = 0.0;
  for (int i = 0; i < 4; i++) {
    vec4 R = u_rip[i];
    if (R.w <= 0.0) continue;
    float kind = floor(R.w), str = fract(R.w);
    vec2 dv = p - R.xy; float dd = length(dv) + 1e-3;
    float x = (dd - R.z * u_rh * 1.6) / (0.22 * u_rh);
    float env = exp(-x * x) * exp(-R.z * 1.6) * str * outside;
    if (kind < 0.5) sv += (dv / dd) * sin(x * 3.0) * env * u_ripGain.x;
    else speechGlow += env * u_ripGain.y;
  }
  // Resting exterior only: keep the gravitational shape but replace angular drift
  // with a continuous, bounded radial breath. Accepted voice and FLIP mapping is untouched.
  float restExterior = u_restExterior * smoothstep(1.01, 1.14, vr) * inner;
  vec2 resting = v - n * defl * stg;
  resting -= n * (u_breathV - 0.5) * u_breath * u_rh * 0.04 * inner;
  sv = mix(sv, resting, restExterior);
  // v6.8.5.3 Gate P — the composer void, exactly as the Surface Field draws it (shared GLSL + envelope). TIA's own lens
  // and swirl yield inside the void band, so the cells compress and roll over the lip instead of stretching.
  float vBend, vRim, vFade, vWarm;
  vec2 vOff = voidSample2(p, u_void, u_voidShape, u_void2, u_voidShape2, vBend, vRim, vFade, vWarm);
  sv = mix(sv, v, clamp(vBend * 1.6, 0.0, 1.0));
  // Gate D: while the passage opens, the flat honeycomb outside its mouth is drawn toward it (space falling in).
  float tunM = u_tunnelB.x, tunX = u_tunnelB.y, tunFe = max(6.0, tunM * 0.035), tunXe = max(10.0, tunX * 0.10);
  float tunOpen = u_tunnel.x * smoothstep(tunX - tunXe, tunX + tunXe, rt);
  if (tunOpen > 0.001) sv -= n * tunOpen * u_cell * 0.85 * exp(-max(rt - tunM, 0.0) / max(0.22 * min(u_view.x, u_view.y), 60.0));
  vec2 src = u_c + sv + vOff;

  // ── lattice, on the backdrop's own geometry
  vec2 uv = src / u_cell + vec2(0.0, u_offY);
  float he = hexEdge(uv);
  float fw = max(fwidth(he), 1e-5);
  // soft (Living shader) line
  float aa = fw + 0.0015;
  float soft = 1.0 - smoothstep(0.055 - aa, 0.055 + aa, he);
  soft = mix(soft, 0.22, smoothstep(0.10, 0.30, aa));
  // crisp (V2 / Canvas2D 1.1 px) line, density-aware
  float hw = 0.55 * u_dpr;
  float crisp = 1.0 - smoothstep(fw * max(hw - 0.7, 0.0), fw * (hw + 0.7), he);
  crisp = mix(crisp, clamp(4.0 * hw * fw, 0.0, 1.0), smoothstep(0.10, 0.30, fw * u_dpr));
  float edgeLine = mix(soft, crisp, u_crisp);
  float line = mix(edgeLine, crisp, inner);
  // Pixel-distance antialiasing keeps resting exterior segments continuous under lensing.
  float restLine = 1.0 - smoothstep(0.35, 1.35, abs(he) / fw);
  line = mix(line, restLine, restExterior);
  // v6.8.5.3 Gate E — rack focus (TIA is the lens): while she finds the subject the honeycomb just around her is soft
  // (wider, lower-contrast lines), and it snaps sharp on the real shutter. Line width and alpha only, no blur pass.
  float defocus = u_sight.x * u_aperture.x * smoothstep(0.98, 1.06, vr) * (1.0 - smoothstep(1.3, 2.7, vr));
  line = mix(line, (1.0 - smoothstep(0.0, 0.17, he)) * 0.55, defocus);

  // colours: backdrop ink/wash at the edge, V2 line colours inside
  vec2 nv = p / u_view;
  vec3 wash = mix(u_t1, u_t2, smoothstep(0.0, 1.0, nv.x));
  wash = mix(wash, u_t3, smoothstep(0.30, 1.0, nv.y) * 0.5);
  vec3 edgeCol = mix(u_ink, mix(u_ink, wash, 0.12), 1.0 - u_crisp);
  float near = clamp(1.0 / vr, 0.0, 1.0);
  float n2 = near * near, n3 = n2 * near;
  vec3 lcL = mix(vec3(0.42, 0.43, 0.53), vec3(0.17, 0.19, 0.47), u_on * n2);
  vec3 lcD = mix(vec3(0.55, 0.60, 0.82), vec3(0.70, 0.76, 1.00), u_on * n2);
  vec3 innerCol = mix(lcL, lcD, u_dark);
  // hex breath: strongest just outside the ring, tapering by ~2.4 Rh
  float bandG = smoothstep(0.95, 1.06, vr) * exp(-max(vr - 1.04, 0.0) * 1.5);
  float innerA = mix(0.16, 0.10, u_dark) * (1.0 + u_lens * 2.6 * n3) * (1.0 + u_breath * 0.9 * u_breathV * bandG)
               + speechGlow * bandG;
  float hide = mix(1.0, smoothstep(0.995, 1.04, vr), u_on);
  float la = mix(u_edgeA, innerA, inner * u_on) * hide;
  vec3 lc = mix(edgeCol, innerCol, inner * u_on);
  la += vRim * (0.30 + 0.25 * vWarm);
  la *= 1.0 - 0.35 * defocus;
  lc = mix(lc, voidRimColor(vWarm, u_dark), vRim * 0.75);
  vec4 acc = vec4(lc, 1.0) * clamp(line * la, 0.0, 1.0) * W * vFade;


  // ── v6.8.5.3 Gate D — the Hex Tunnel ("TIA opens a passage"). The SAME honeycomb, rolled into a cylinder whose far end
  // is TAI's photon ring and viewed down its axis: a wall cell at depth d lands at screen radius ∝ 1/d, so cells keep a
  // constant count around the passage and foreshorten toward her (perspective), while those near the viewer stretch past.
  // u_tunnelB.z blends conformal log-polar (0, flat) to full perspective (1+). The passage OPENS from the photon ring
  // outward (mouth) and the destination emerges from the ring outward (exit), so it begins and ends on the flat lattice.
  // Walls are shaded per cell (directional key light, edge occlusion, depth fog), lines brighten toward the viewer, a
  // few cells carry light, and light gathers where the corridor meets the ring. TAI's disc and ring are drawn after.
  float tunIn = u_tunnel.x * smoothstep(tunX - tunXe, tunX + tunXe, rt) * (1.0 - smoothstep(tunM - tunFe, tunM + tunFe, rt)) * smoothstep(1.0, 1.015, vr);
  vec3 tunRc = mix(vec3(0.62, 0.76, 1.0), vec3(0.86, 0.89, 1.0), u_dark) * u_ringTint;
  if (tunIn > 0.001) {
    float TAU_ = 6.28318530718;
    float pa = max(u_tunnelB.z, 0.12), r0 = max(u_tunnelB.w, u_rh * 1.2);
    float N = max(12.0, floor(TAU_ * r0 / (max(u_cell, 8.0) * 1.35) + 0.5));   // cells around: LocAI's cell, a little closer
    float K = N / TAU_;
    float rr = max(rt, u_rh);
    float dpt = pow(r0 / rr, pa);                                  // depth term: 1 at r0, growing toward TAI
    vec2 tuv = vec2(atan(v.y, v.x) * K + u_tunnel.z * min(dpt, 6.0) * 0.9, -K / pa * dpt - u_tunnel.y);
    vec3 hc = hexCell(tuv);
    float te = hc.x;
    float tfw = max(fwidth(te), 1e-4);
    float tl = 1.0 - smoothstep(0.0, tfw * 1.4, te - tfw * 0.55 - 0.004);   // ~1 px lines at every depth
    float crush = smoothstep(0.06, 0.24, tfw);                     // far cells resolve to a soft glow, never moiré
    tl = mix(tl, 0.22, crush);
    float id = fract(sin(dot(floor(hc.yz * vec2(2.0, 1.1547) + 0.5), vec2(12.9898, 78.233))) * 43758.5453);
    float fog = clamp(1.0 - exp(-0.55 * dpt), 0.0, 1.0);           // 0 near the viewer … 1 at the far end
    float key = 0.5 + 0.5 * dot(n, normalize(vec2(-0.55, -0.83))); // walls facing the key light catch it
    float occl = mix(0.72, 1.0, smoothstep(0.0, 0.16, te));        // cells read as tiles, not a drawn grid
    float glow = u_tunnel.w;
    vec3 deep = mix(vec3(0.075, 0.085, 0.20), vec3(0.006, 0.008, 0.024), u_dark);
    vec3 wallC = (deep + tunRc * (0.05 + 0.10 * key) * (0.7 + 0.6 * id) * (1.0 - fog)) * occl;
    float wallA = mix(0.08, 0.16, u_dark) + fog * mix(0.46, 0.52, u_dark);
    vec4 tc = vec4(wallC, 1.0) * wallA;
    vec3 lineC = mix(innerCol, mix(tunRc, vec3(1.0), 0.25), clamp(u_dark + smoothstep(0.10, 0.45, fog), 0.0, 1.0));
    // Lines are crispest at mid depth; cells rushing past the viewer stay quiet, the far end resolves into light.
    float mid = smoothstep(0.04, 0.32, fog) * (1.0 - 0.55 * smoothstep(0.62, 0.95, fog));
    float lineA = glow * (0.10 + 0.52 * mid) * (0.55 + 0.7 * key) * (1.0 - 0.5 * crush);
    tc = over(vec4(lineC, 1.0) * clamp(tl * lineA, 0.0, 1.0), tc);
    float lit = step(0.955, id) * (0.55 + 0.45 * sin(id * 91.0 + u_tunnel.y * 2.4)) * smoothstep(0.02, 0.12, te) * (1.0 - crush);
    tc = over(vec4(tunRc, 1.0) * clamp(lit * glow * (0.12 + 0.30 * (1.0 - fog)), 0.0, 1.0), tc);
    float accretion = exp(-(rt - u_rh) / (u_rh * 0.38 + 6.0));
    tc = over(vec4(mix(tunRc, vec3(1.0), 0.3), 1.0) * clamp(accretion * mix(0.28, 0.45, u_dark) * glow, 0.0, 1.0), tc);
    acc = mix(acc, tc * W * vFade, tunIn);
  }
  // The passage's two edges: a fine rim where the mouth meets the page and where the destination emerges.
  if (u_tunnel.x > 0.001) {
    float rimM = (exp(-sq((rt - tunM) / (1.4 + tunM * 0.003))) + 0.22 * exp(-sq((rt - tunM) / (8.0 + tunM * 0.02)))) * (1.0 - smoothstep(0.96, 1.0, tunM / max(length(u_win), 1.0) * 1.414));
    // The destination's edge is a soft glow, not a drawn circle: the corridor's far end arriving, not an expanding ring.
    float rimX = exp(-sq((rt - tunX) / (6.0 + tunX * 0.05))) * step(u_rh * 1.03, tunX) * (1.0 - smoothstep(0.7, 1.0, tunX / max(length(u_win), 1.0) * 1.414));
    acc = over(vec4(mix(tunRc, vec3(1.0), 0.35), 1.0) * clamp((rimM * 0.45 + rimX * 0.16) * u_tunnel.x * u_tunnel.w * W * vFade, 0.0, 1.0), acc);
  }
  // ── V2: lensing shadow, depth disc, inner edge, photon ring, dark haze
  float ringOn = clamp(u_ring, 0.0, 1.8) * u_on;
  float sh = u_on * u_depth * exp(-max(vr - 1.0, 0.0) * 2.4) * smoothstep(0.95, 1.05, vr) * (1.0 - u_dark);
  acc = over(vec4(0.0, 0.0, 0.0, 0.16 * sh), acc);
  vec3 vL = mix(vec3(0.002, 0.003, 0.009), vec3(0.014, 0.017, 0.038), smoothstep(0.15, 1.0, vr));
  vec3 vD = mix(vec3(0.0, 0.0, 0.004), vec3(0.008, 0.011, 0.025), smoothstep(0.2, 1.0, vr));
  // Black point controls shadow density, not a sub-perceptual change to near-zero RGB.
  float va = clamp(u_depth * mix(0.45, 1.0, u_blackPoint) * u_on * (1.0 - smoothstep(0.94, 1.0, vr)), 0.0, 1.0);
  acc = over(vec4(mix(mix(vL, vD, u_dark), vec3(0.0), u_blackPoint), 1.0) * va, acc);
  acc = over(vec4(0.0, 0.0, 0.0, clamp(0.14 * ringOn * (1.0 - u_dark) * exp(-sq((vr - 0.985) / 0.008)), 0.0, 1.0)), acc);
  // ── Owner sight reference, adapted to one still. Presence zero preserves the resting horizon.
  vec3 cameraCol = mix(vec3(0.30, 0.70, 0.60), vec3(0.25, 0.88, 0.52), u_sight.z);
  vec3 screenCol = mix(vec3(0.62, 0.32, 0.75), vec3(1.0, 0.42, 0.83), u_dark);
  vec3 deskCol = mix(vec3(0.78, 0.50, 0.16), vec3(1.0, 0.72, 0.36), u_dark);
  bool deskLook = u_sight.w > 2.5;
  vec3 visCol = deskLook ? deskCol : u_sight.w < 1.5 ? cameraCol : screenCol;
  float pxu = 1.0 / max(u_rh, 1.0);
  if (u_aperture.x > 0.001) {
    // v6.8.5.3 Gate E — TIA herself is the lens: no blades, barrel or glass OVER her core.
    // v6.8.5.3 Gate E reissue (owner: bold, universally recognizable, never blocking the core) — a camera's optics drawn
    // INTO the photon ring's inner edge, nothing inside ~0.8 Rh:
    //   · a lens focus scale: 60 fine ticks on the inner circumference, every 5th long and brighter;
    //   · a fixed focus index (a notch at 12 o'clock). While TIA finds the subject the scale is racked off the index by the
    //     real focus error (u_sight.x, damped hunting); on the real shutter it registers on the index;
    //   · six iris-blade EDGES in the rim band only (lines, no fill), closing briefly with the real shutter (u_sight.y).
    // Presence follows the real look stages; reduced motion gets them static.
    float TAU_A = 6.28318530718, k = u_aperture.x;
    vec2 q = v / u_rh; float qr = vr / max(u_aperture.y, 0.5);
    float ang = atan(q.x, -q.y);                                   // 0 at 12 o'clock, clockwise
    float rack = u_sight.x * 0.11;                                 // the focus error, as rotation of the scale
    float tk = (ang - rack) / TAU_A * 60.0;
    float tickD = abs(fract(tk + 0.5) - 0.5) * (TAU_A / 60.0) * qr; // arc distance to the nearest tick (Rh units)
    float major = 1.0 - step(0.5, abs(mod(floor(tk + 0.5), 5.0)));
    float tIn = mix(0.915, 0.865, major);
    float tickA = (1.0 - smoothstep(0.55 * pxu, 1.35 * pxu + 0.0015, tickD)) * smoothstep(tIn - 0.006, tIn, qr) * (1.0 - smoothstep(0.958, 0.966, qr));
    vec3 optic = mix(visCol * vec3(0.42, 0.62, 0.55), mix(visCol, vec3(1.0), 0.35), u_dark);   // dark ink on light, light ink on dark
    acc = over(vec4(optic, 1.0) * clamp(tickA * k * mix(0.62, 0.95, major), 0.0, 1.0), acc);
    // The fixed focus index: a small triangle just inside the ring at 12 o'clock, pointing out to the scale.
    float iy = -q.y, ix = abs(q.x);
    float notch = step(0.835, iy) * (1.0 - step(0.872, iy)) * (1.0 - smoothstep(0.0, 1.2 * pxu, ix - (0.872 - iy) * 0.55));
    acc = over(vec4(mix(vec3(0.08, 0.22, 0.18), vec3(1.0), u_dark), 1.0) * notch * k * 0.95, acc);
    // Iris-blade edges: six tangent lines of an aperture of radius rA, visible only between rA and the ring.
    float rA = mix(0.80, 0.745, u_sight.y);
    float blades = 0.0;
    for (int i = 0; i < 6; i++) {
      float th = float(i) * TAU_A / 6.0 + 0.32 + rack * 0.5;
      vec2 n = vec2(cos(th), sin(th)), t = vec2(-n.y, n.x);
      float d = abs(dot(q, n) - rA), along = dot(q, t);
      blades = max(blades, (1.0 - smoothstep(0.5 * pxu, 1.3 * pxu + 0.001, d)) * step(0.0, along));
    }
    blades *= smoothstep(rA, rA + 0.02, qr) * (1.0 - smoothstep(0.84, 0.86, qr));
    acc = over(vec4(optic, 1.0) * clamp(blades * k * 0.75, 0.0, 1.0), acc);
    // The small, honest sensor tally ON the ring while the native one-shot request is in progress (privacy indicator).
    float tally = (1.0 - smoothstep(.012,.025,abs(v.x/u_rh))) * (1.0 - smoothstep(.008,.018,abs(v.y/u_rh + u_aperture.y)));
    acc = over(vec4(.24,.92,.52,1.) * tally * u_sight.z * u_aperture.x, acc);
  }
  if (u_scan.x > .001) {
    vec2 qv = v / u_rh;
    // Perspective schematic surface, not detected bounding boxes. Draw only after approved pixels reach Qwen.
    vec2 surface = deskLook ? vec2(qv.x * (1.0 - qv.y * .30), qv.y / .54) : vec2(qv.x * (1.0 - qv.y * .08), qv.y / .64);
    float frameD = max(abs(surface.x),abs(surface.y));
    float frameInside = 1.0 - smoothstep(.86,.89,frameD);
    float bracket = exp(-sq((frameD - .91)/(1.4*pxu))) * smoothstep(.52,.70,min(abs(surface.x),abs(surface.y)));
    acc = over(vec4(visCol,1.) * bracket * .85 * u_scan.x,acc);
    if (u_scanDetail.y > .001) {
      vec2 gridUv = surface * vec2(6.,5.);
      vec2 gridD = abs(fract(gridUv+.5)-.5);
      float gridLine = 1.0 - smoothstep(.008,.02,min(gridD.x,gridD.y));
      float reveal = 1.0 - smoothstep(mix(-1.,1.,u_scanDetail.y), mix(-1.,1.,u_scanDetail.y)+.18,surface.y);
      float grid = gridLine * frameInside * reveal;
      acc = over(vec4(visCol,1.) * grid * .13 * u_scan.x,acc);
      // A bounded set of schematic attention regions mirrors the reference, without claiming object detection.
      for(int i=0;i<7;i++) {
        vec2 center; vec2 halfSize;
        if (deskLook) {
          // Round markers where things usually sit on a desk; schematic attention, never claimed detections.
          if(i==0){center=vec2(-.58,-.42);halfSize=vec2(.16,.16);}
          else if(i==1){center=vec2(.10,-.48);halfSize=vec2(.34,.16);}
          else if(i==2){center=vec2(.64,-.30);halfSize=vec2(.12,.12);}
          else if(i==3){center=vec2(-.30,.22);halfSize=vec2(.22,.20);}
          else if(i==4){center=vec2(.30,.30);halfSize=vec2(.26,.18);}
          else if(i==5){center=vec2(.72,.40);halfSize=vec2(.10,.10);}
          else{center=vec2(-.72,.52);halfSize=vec2(.12,.12);}
          float de=(length((surface-center)/halfSize)-1.0)*min(halfSize.x,halfSize.y);
          float ring=exp(-sq(de/(1.0*pxu)));
          float litD=smoothstep(float(i)/9.,float(i)/9.+.2,u_scanDetail.y);
          acc=over(vec4(visCol,1.) * (ring*.34 + (1.-smoothstep(-.01,0.,de))*.03) * litD * u_scan.x,acc);
          continue;
        }
        if(i==0){center=vec2(0.,-.74);halfSize=vec2(.80,.07);}
        else if(i==1){center=vec2(-.68,.10);halfSize=vec2(.12,.65);}
        else if(i==2){center=vec2(-.28,-.35);halfSize=vec2(.20,.19);}
        else if(i==3){center=vec2(.20,-.35);halfSize=vec2(.20,.19);}
        else if(i==4){center=vec2(.66,-.35);halfSize=vec2(.17,.19);}
        else if(i==5){center=vec2(-.04,.36);halfSize=vec2(.44,.36);}
        else{center=vec2(.66,.36);halfSize=vec2(.17,.36);}
        vec2 box=abs(surface-center)-halfSize;
        float d=length(max(box,0.))+min(max(box.x,box.y),0.);
        float outline=exp(-sq(d/(1.0*pxu)));
        float lit=smoothstep(float(i)/9.,float(i)/9.+.2,u_scanDetail.y);
        acc=over(vec4(visCol,1.) * (outline*.30 + (1.-smoothstep(-.01,0.,d))*.024) * lit * u_scan.x,acc);
      }
      // Attention moves only during actual examination; reduced motion fixes it at the first focus point.
      vec2 focus = deskLook ? (u_scanDetail.z < 1. ? vec2(.10,-.48) : mod(floor(u_scanDetail.z),4.)<1. ? vec2(-.58,-.42) : mod(floor(u_scanDetail.z),4.)<2. ? vec2(.30,.30) : mod(floor(u_scanDetail.z),4.)<3. ? vec2(-.30,.22) : vec2(.64,-.30))
        : u_scanDetail.z < 1. ? vec2(-.04,.36) : mod(floor(u_scanDetail.z),4.)<1. ? vec2(.20,-.35) : mod(floor(u_scanDetail.z),4.)<2. ? vec2(-.68,.1) : mod(floor(u_scanDetail.z),4.)<3. ? vec2(.66,.36) : vec2(-.04,.36);
      float fd=length(surface-focus);
      float point=exp(-sq(fd/.022)) + .3*exp(-sq((fd-.075)/(.008+pxu)));
      acc=over(vec4(visCol,1.)*point*.65*u_scan.x,acc);
    }
    // A scan represents model examination, never source selection or capture success.
    float sy=mix(-.88,.88,u_scan.y);
    float sc = deskLook ? surface.x : surface.y;    // desk: a scanner bar crossing left to right; screen: a line running down
    float scanLine=exp(-sq((sc-sy)/(1.5*pxu)))*frameInside;
    float trail=smoothstep(sy-.20,sy,sc)*(1.0-step(sy,sc))*frameInside*.16;
    acc=over(vec4(visCol,1.)*clamp((scanLine*.6+trail)*u_scan.z,0.,1.),acc);
  }
  float beam = 0.55 + 0.45 * cos(atan(v.y, v.x) - u_beamPhase + 0.6);
  // Camera look: the ring tightens (u_aperture.y < 1; one brief extra contraction for the real shutter) and goes crisp.
  float lensK = u_aperture.x, vrR = vr / max(u_aperture.y, 0.5);
  float rw = (0.0085 + 0.006 * u_energy) * u_ringW * mix(1.0, 0.55, lensK);
  float prof = exp(-sq((vrR - 1.0) / rw)) + 0.4 * exp(-sq((vrR - 1.022) / (rw * 0.6))) + 0.22 * exp(-sq((vrR - 1.0) / (rw * 5.0)));
  float breathRing = 0.9 + 0.1 * u_breathV;          // the ring breathes, very lightly
  float ra = clamp(prof * ringOn * breathRing * (0.45 + 0.55 * beam), 0.0, 1.0);
  vec3 rc = mix(vec3(0.62, 0.76, 1.0), vec3(0.86, 0.89, 1.0), u_dark) * u_ringTint;
  rc = mix(rc, visCol, max(u_aperture.x, u_scan.x) * .65);
  // Ambient microphone hot: a restrained red ring (the core stays calm; live listening's red core is not reproduced).
  vec3 hotCol = mix(vec3(0.86, 0.16, 0.20), vec3(1.0, 0.30, 0.32), u_dark);
  rc = mix(rc, hotCol, 0.82 * u_hot);
  acc = over(vec4(rc, 1.0) * ra, acc);
  float dotOn = max(u_hot, u_mic);
  if (dotOn > 0.001) {
    // …and one clear red indicator dot ON the ring at 12 o'clock, for as long as the microphone is capturing (ambient, or
    // v6.8.6 live listening while TIA transcribes, processes, deliberates or speaks).
    float hd = length(v / u_rh - vec2(0.0, -1.0));
    float dot12 = 1.0 - smoothstep(0.034, 0.034 + 1.5 * pxu, hd);
    acc = over(vec4(hotCol, 1.0) * dot12 * dotOn, acc);
    acc = over(vec4(1.0, 0.9, 0.9, 1.0) * (1.0 - smoothstep(0.0, 0.016, hd)) * 0.35 * dotOn, acc);
  }
  if (lensK > 0.001) {
    // A faint chromatic edge, scaled by the focus error and settling to zero as she finds focus.
    float ce = u_sight.x * lensK * 0.012, cw = rw * 0.8;
    acc = over(vec4(1.0, 0.25, 0.30, 1.0) * clamp(exp(-sq((vrR - 1.0 - ce) / cw)) * ringOn * 0.35 * u_sight.x, 0.0, 1.0), acc);
    acc = over(vec4(0.25, 0.45, 1.0, 1.0) * clamp(exp(-sq((vrR - 1.0 + ce) / cw)) * ringOn * 0.35 * u_sight.x, 0.0, 1.0), acc);
    // The real shutter's short light flash, on the ring and just outside it (never over the core).
    acc = over(vec4(1.0, 0.98, 0.94, 1.0) * clamp(u_aperture.z * (prof * 0.6 + 0.22 * exp(-sq((vrR - 1.04) / 0.05))), 0.0, 1.0), acc);
  }
  float ha = clamp(u_dark * ringOn * exp(-sq((vr - 1.06) / 0.10)) * beam * 0.35, 0.0, 1.0);
  acc = over(vec4(0.36, 0.40, 0.82, 1.0) * ha, acc);

  fragColor = acc * u_opacity * u_on;
}
`;
