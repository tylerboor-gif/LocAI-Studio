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
 * v6.8.5.1 (#59) — TAI's vision response, inside the photon ring only: a seven-blade aperture/iris for a camera look
 * (opening per look stage, one shutter flash when a capture has really come back) and frame corner brackets with a
 * scan line for a screen look. Zero presence draws nothing, so every other state is pixel-identical.
 */

export const HZ_VERT = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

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
uniform float u_lens, u_depth, u_ring, u_ringW, u_drag, u_osc, u_beam, u_inflow;
uniform float u_time, u_energy, u_dark, u_opacity, u_stretch;
uniform vec2  u_dir;
uniform vec4  u_rip[4];    // xy, age, kind + strength (0 warp displacement, 1 speech light)
uniform vec2  u_ripGain;   // warp px, speech light gain
uniform float u_breath;    // hex breath amount
uniform float u_breathV;   // breath level 0..1 (shared with the dock ring)
uniform vec3  u_ringTint;
uniform vec3  u_stage;     // x = stage left edge, y = right edge (CSS px), z = taper width (px). Distortion fades to 0 at the edges.
uniform vec3  u_aperture;  // camera look: presence, opening (0.2–1), shutter flash
uniform vec3  u_scan;      // screen look: frame presence, sweep position (0–1), sweep strength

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

void main() {
  vec2 p = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y) / u_dpr;
  vec2 v = p - u_c;
  float e = length(v / u_win);                       // window ellipse coordinate
  if (e >= 1.0) { fragColor = vec4(0.0); return; }
  float W = 1.0 - smoothstep(0.78, 1.0, e);          // handoff weight (CSS hole = 1 - W)
  // Stage taper: full V2 distortion near TAI, none over the rails (they show the backdrop's own lattice).
  float stg = smoothstep(0.0, u_stage.z, min(p.x - u_stage.x, u_stage.y - p.x));
  float inner = (1.0 - smoothstep(0.42, 0.78, e)) * stg;  // V2 style inside, backdrop style at the edges

  float rt = length(v) + 1e-3;
  vec2 n = v / rt;
  float par = dot(v, u_dir);
  vec2 ve = v - u_dir * par + u_dir * par / (1.0 + u_stretch);
  float r = length(ve) + 1e-3;
  float vr = r / u_rh;

  // ── V2 lens, windowed so displacement is exactly zero from e = 0.78 outward
  float Rc = 0.78 * rt / max(e, 1e-3);               // distance to the e = 0.78 contour along this ray
  float k = 0.81 / max(1.0 - u_rh / Rc, 0.25);
  float defl = u_lens * k * u_rh * u_rh * max(1.0 / max(r, u_rh * 0.36) - 1.0 / Rc, 0.0);
  defl *= 1.0 - smoothstep(0.6, 0.78, e);
  vec2 sv = v - n * defl * stg;
  sv += n * u_inflow * u_rh * 0.035 * (0.5 + 0.5 * sin(u_time * 1.3)) * inner / max(vr, 1.0);
  float q = 1.0 / max(vr, 0.6);
  float ang = u_drag * u_lens * q * q * (1.0 + 0.18 * sin(u_time * u_osc)) * inner;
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
  vec2 src = u_c + sv;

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
  vec4 acc = vec4(lc, 1.0) * clamp(line * la, 0.0, 1.0) * W;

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
  // ── v6.8.5.1 vision response, inside the ring and under it (presence 0 draws nothing)
  vec3 visCol = mix(vec3(0.62, 0.76, 1.0), vec3(0.86, 0.89, 1.0), u_dark) * u_ringTint;
  float pxu = 1.0 / max(u_rh, 1.0);                  // one CSS px in horizon units
  if (u_aperture.x > 0.001) {
    float sector = 6.2831853 / 7.0;
    float ta = atan(v.y, v.x) + (1.0 - u_aperture.y) * 1.1;
    float m = mod(ta, sector) - sector * 0.5;
    float apo = u_aperture.y * cos(sector * 0.5) * 0.94;   // the opening's apothem
    float pd = vr * cos(m);
    float blade = smoothstep(apo - pxu, apo + pxu, pd) * (1.0 - smoothstep(0.93, 0.985, vr));
    float sp = mod(ta + vr * 1.6, sector);
    float seam = exp(-sq(min(sp, sector - sp) * vr / (1.1 * pxu))) * blade;
    vec3 bladeCol = mix(vec3(0.05, 0.06, 0.10), vec3(0.02, 0.025, 0.05), u_dark);
    acc = over(vec4(bladeCol, 1.0) * blade * 0.86 * u_aperture.x, acc);
    acc = over(vec4(visCol, 1.0) * seam * 0.5 * u_aperture.x, acc);
    float rim = exp(-sq((pd - apo) / (1.4 * pxu))) * (1.0 - smoothstep(0.9, 0.98, vr));
    acc = over(vec4(visCol, 1.0) * rim * 0.55 * u_aperture.x, acc);
    acc = over(vec4(1.0, 0.98, 0.94, 1.0) * clamp(u_aperture.z * 0.35 * (1.0 - smoothstep(0.0, 1.0, vr)), 0.0, 1.0), acc);
  }
  if (u_scan.x > 0.001) {
    vec2 qv = v / u_rh;
    float fs = 0.6, mx = max(abs(qv.x), abs(qv.y));
    float bracket = exp(-sq((mx - fs) / (1.6 * pxu))) * smoothstep(fs * 0.52, fs * 0.6, min(abs(qv.x), abs(qv.y)));
    float inside = 1.0 - smoothstep(fs - pxu, fs + pxu, mx);
    float sy = mix(-fs, fs, u_scan.y);
    float scanLine = exp(-sq((qv.y - sy) / (1.4 * pxu))) * inside;
    float trail = smoothstep(sy - 0.18, sy, qv.y) * (1.0 - step(sy, qv.y)) * inside * 0.16;
    acc = over(vec4(visCol, 1.0) * clamp(bracket * 0.85 * u_scan.x, 0.0, 1.0), acc);
    acc = over(vec4(visCol, 1.0) * clamp((scanLine * 0.6 + trail) * u_scan.z, 0.0, 1.0), acc);
  }
  float beam = 0.55 + 0.45 * cos(atan(v.y, v.x) - u_time * u_beam + 0.6);
  float rw = (0.0085 + 0.006 * u_energy) * u_ringW;
  float prof = exp(-sq((vr - 1.0) / rw)) + 0.4 * exp(-sq((vr - 1.022) / (rw * 0.6))) + 0.22 * exp(-sq((vr - 1.0) / (rw * 5.0)));
  float breathRing = 0.9 + 0.1 * u_breathV;          // the ring breathes, very lightly
  float ra = clamp(prof * ringOn * breathRing * (0.45 + 0.55 * beam), 0.0, 1.0);
  vec3 rc = mix(vec3(0.62, 0.76, 1.0), vec3(0.86, 0.89, 1.0), u_dark) * u_ringTint;
  acc = over(vec4(rc, 1.0) * ra, acc);
  float ha = clamp(u_dark * ringOn * exp(-sq((vr - 1.06) / 0.10)) * beam * 0.35, 0.0, 1.0);
  acc = over(vec4(0.36, 0.40, 0.82, 1.0) * ha, acc);

  fragColor = acc * u_opacity * u_on;
}
`;
