// ── firstLight/shaders.ts (v6.9 session 4, Gate A2) — First Light Rev 8's WebGL2 shaders, as Ty approved them ──
//   cosmos       the sky, the six worlds, the two moons, the black hole (rays bent step by step), her hex passage, and her
//                Companion page (honeycomb, lens, depth disc, photon ring, composer opening: from horizonShader.ts and voidGlsl.ts)
//   line, point  her network: anti-aliased ribbons and her own point sprite (taiScene.ts)
//   the rest     time-smear with feedback, a six-level bloom, an anamorphic streak, lens, grade, grain
export const FS_VS = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const VOID_GLSL = `
vec2 voidSample(vec2 p, vec4 V, vec4 S, out float bend, out float rim, out float fade, out float warm) {
  bend = 0.0; rim = 0.0; fade = 1.0; warm = 0.0;
  vec2 dp = p - V.xy;
  if (S.w <= 0.001 || any(greaterThanEqual(abs(dp), V.zw + S.y))) return vec2(0.0);
  vec2 qv = abs(dp) - (V.zw - S.x);
  float d = length(max(qv, 0.0)) + min(max(qv.x, qv.y), 0.0) - S.x;
  float rn = max(S.x, S.y * 0.5);
  vec2 qn = abs(dp) - max(V.zw - rn, vec2(0.0));
  vec2 n = (qn.x > 0.0 && qn.y > 0.0) ? normalize(qn) : (qn.x > qn.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0));
  n *= vec2(dp.x < 0.0 ? -1.0 : 1.0, dp.y < 0.0 ? -1.0 : 1.0);
  float t = clamp(d / max(S.y, 1.0), 0.0, 1.0);
  float fall = (1.0 - t) * (1.0 - t) * (1.0 - t);
  bend = fall * S.w;
  float run = max(V.z - V.w, 0.0);
  warm = smoothstep(run * 0.55, run + V.w * 0.7, abs(dp.x));
  float lit = max(smoothstep(-0.25, 0.65, dp.y / max(V.w, 1.0)), warm);
  rim = bend * lit;
  float enter = smoothstep(0.0, 0.33, t);
  fade = mix(1.0, enter, S.w);
  float pull = (1.0 - t) * (1.0 - t) * (1.0 + 4.0 * t);
  return n * (S.z * pull * S.w);
}
vec2 voidSample2(vec2 p, vec4 V, vec4 S, vec4 V2, vec4 S2, out float bend, out float rim, out float fade, out float warm) {
  float b2, r2, f2, w2;
  vec2 o = voidSample(p, V, S, bend, rim, fade, warm) + voidSample(p, V2, S2, b2, r2, f2, w2);
  if (b2 > bend) { warm = w2; }
  bend = max(bend, b2); rim = max(rim, r2); fade = min(fade, f2);
  return o;
}
vec3 voidRimColor(float warm, float dark) {
  vec3 cool = mix(vec3(0.70, 0.79, 0.99), vec3(0.47, 0.62, 0.95), dark);
  vec3 hot  = mix(vec3(1.00, 0.80, 0.74), vec3(0.98, 0.66, 0.66), dark);
  return mix(cool, hot, warm);
}`;

export const COSMOS_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform vec2  uRes;
uniform float uDpr, uTime, uReal, uStar;
uniform vec3  uCamPos, uCamRight, uCamUp, uCamFwd;
uniform float uTanFov, uAspect;
uniform vec4  uPl[6];      // xyz centre, w radius
uniform vec4  uPlCol[6];   // rgb accent, w crystallised 0..1
uniform vec4  uPlMeta[6];  // x gate, y seed, z kind, w heat (how close the camera is)
uniform vec4  uMoon[2];
uniform float uMoonGate;
uniform float uBH, uBHrs, uDisk, uPinch, uTick;
uniform vec4  uRip;
uniform vec2  uPC;   // where she stands, in the units of sp: the last instant is drawn there
uniform vec3  uBHN;
uniform float uTun, uTunTravel, uTunTwist;
uniform vec3  uTunCol;
uniform float uHome, uRh, uLens, uDrag, uOsc, uBeam, uBreathV, uRing, uRingW, uDark, uEnergy, uCell;
uniform vec2  uHC;
uniform vec3  uRingTint;
uniform vec4  uVoid, uVoidShape, uVoid2, uVoidShape2;
uniform vec4  uShock[3];
uniform vec3  uShockCol[3];

const float SQRT3 = 1.7320508075688772;
float sq(float x) { return x * x; }
float hash31(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float noise3(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash31(i), hash31(i + vec3(1,0,0)), f.x), mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x), mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm3(vec3 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise3(p); p = p * 2.04 + vec3(13.1, 7.7, 5.3); a *= 0.5; } return v; }
float fbm5(vec3 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { v += a * noise3(p); p = p * 2.03 + vec3(13.1, 7.7, 5.3); a *= 0.5; } return v; }
float ridged3(vec3 p) {
  float v = 0.0, a = 0.5, prev = 1.0;
  for (int i = 0; i < 5; i++) { float n = 1.0 - abs(2.0 * noise3(p) - 1.0); n *= n; v += n * a * prev; prev = n; p = p * 2.08 + vec3(7.3, 11.1, 3.7); a *= 0.52; }
  return v;
}
float hexEdge(vec2 uv) {
  vec2 r = vec2(1.0, SQRT3), h = r * 0.5;
  vec2 a = mod(uv, r) - h, b = mod(uv - h, r) - h;
  vec2 g = dot(a, a) < dot(b, b) ? a : b;
  g = abs(g);
  return 0.5 - max(dot(g, vec2(0.5, SQRT3 * 0.5)), g.x);
}
vec3 hexCell(vec2 uv) {
  vec2 r = vec2(1.0, SQRT3), h = r * 0.5;
  vec2 a = mod(uv, r) - h, b = mod(uv - h, r) - h;
  vec2 g = dot(a, a) < dot(b, b) ? a : b;
  vec2 c = uv - g; g = abs(g);
  return vec3(0.5 - max(dot(g, vec2(0.5, SQRT3 * 0.5)), g.x), c);
}
vec2 rot2(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
vec3 blackbody(float t) {
  vec3 c0 = vec3(0.45, 0.07, 0.02), c1 = vec3(0.96, 0.40, 0.10), c2 = vec3(1.00, 0.76, 0.42), c3 = vec3(1.00, 0.96, 0.88), c4 = vec3(0.84, 0.91, 1.00);
  float x = clamp(t, 0.0, 1.0) * 4.0;
  if (x < 1.0) return mix(c0, c1, x);
  if (x < 2.0) return mix(c1, c2, x - 1.0);
  if (x < 3.0) return mix(c2, c3, x - 2.0);
  return mix(c3, c4, x - 3.0);
}
vec4 over(vec4 top, vec4 bot) { return top + bot * (1.0 - top.a); }
${VOID_GLSL}

// ── sky ────────────────────────────────────────────────────────────────────────────────────────────────────────
vec3 starfield(vec3 rd, float ignite) {
  vec3 col = vec3(0.0003, 0.0004, 0.0009);
  vec3 gal = normalize(vec3(0.32, 0.86, -0.39));
  float plane = exp(-abs(dot(rd, gal)) * 8.5);
  float dust = fbm3(rd * 3.8 + vec3(1.7, 0.0, -2.1));
  float lane = smoothstep(0.44, 0.68, fbm3(rd * 7.4 + vec3(4.1, 2.2, 0.9)));
  vec3 mw = mix(vec3(0.020, 0.016, 0.014), vec3(0.030, 0.040, 0.066), dust);
  col += mw * plane * dust * dust * 1.6 * (1.0 - 0.8 * lane) * ignite;
  for (int L = 0; L < 4; L++) {
    float sc = L == 0 ? 150.0 : (L == 1 ? 300.0 : (L == 2 ? 520.0 : 880.0));
    vec3 p = rd * sc, id = floor(p), f = fract(p) - 0.5;
    float h = hash31(id + float(L) * 43.0);
    float th = L == 0 ? 0.988 : (L == 1 ? 0.982 : (L == 2 ? 0.975 : 0.955));
    if (h > th) {
      vec3 off = (vec3(hash31(id + 1.1), hash31(id + 2.3), hash31(id + 3.7)) - 0.5) * 0.62;
      float d = length(f - off);
      float bright = pow((h - th) / (1.0 - th), 2.4);
      float sharp = L == 0 ? 240.0 : (L == 1 ? 300.0 : (L == 2 ? 380.0 : 420.0));
      float tw = 0.9 + 0.1 * sin(uReal * (1.8 + float(L)) + h * 90.0);
      vec3 sc3 = blackbody(0.46 + 0.54 * hash31(id + 7.9));
      float reveal = smoothstep(0.0, 1.0, ignite * 1.5 - hash31(id + 9.3) * 0.5);
      col += sc3 * exp(-d * d * sharp) * bright * tw * reveal * (L == 0 ? 9.0 : (L == 1 ? 3.0 : (L == 2 ? 1.3 : 0.55)));
    }
  }
  return col;
}

// ── the black hole: null rays in a Schwarzschild field, stepped; a thin disc with Doppler beaming ─────────────────
const float RIN = 2.6, ROUT = 12.5;
vec3 diskEmit(vec3 hp, float rr, vec3 v) {
  vec3 e1 = normalize(cross(uBHN, vec3(0.0, 0.0, 1.0))), e2 = cross(uBHN, e1);
  vec2 q = vec2(dot(hp, e1), dot(hp, e2));
  float w = 2.2 * pow(rr, -1.5), ph = uReal * 0.42;
  float ta = fract(ph), tb = fract(ph + 0.5);
  float n1 = ridged3(vec3(rot2(q, w * (ta - 0.5) * 22.0) * 0.5, rr * 2.1));
  float n2 = ridged3(vec3(rot2(q, w * (tb - 0.5) * 22.0) * 0.5 + 7.3, rr * 2.1));
  float nz = n1 * (1.0 - abs(ta - 0.5) * 2.0) + n2 * (1.0 - abs(tb - 0.5) * 2.0);
  float band = smoothstep(RIN, RIN + 0.45, rr) * (1.0 - smoothstep(ROUT * 0.5, ROUT, rr));
  float temp = pow(RIN / rr, 0.75);
  vec3 vdir = normalize(cross(uBHN, hp));
  float beta = 0.30 * sqrt(RIN / rr);
  float dop = 1.0 / max(1.0 - beta * dot(vdir, -normalize(v)), 0.5);
  float lanes = 0.62 + 0.38 * sin(rr * 7.0 + nz * 9.0 + n1 * 4.0);
  float I = band * (0.05 + 1.25 * nz * nz * lanes) * temp * temp * dop * dop * dop;
  vec3 c = mix(vec3(1.0, 0.50, 0.16), vec3(1.0, 0.90, 0.74), clamp(temp * dop * 0.85 - 0.12, 0.0, 1.0));
  return c * I * 1.15 + vec3(1.0, 0.95, 0.88) * exp(-sq((rr - RIN - 0.2) / 0.22)) * 0.9 * dop;
}
vec3 bhTrace(vec3 ro, vec3 rd, float rs, out float trans, out vec3 outDir) {
  trans = 1.0; outDir = rd;
  vec3 p = ro / rs, v = rd, acc = vec3(0.0);
  float b = dot(p, v), d2 = dot(p, p) - b * b;
  const float R0 = 34.0;
  if (d2 > R0 * R0 || (b > 0.0 && dot(p, p) > R0 * R0)) return acc;
  float tIn = -b - sqrt(max(R0 * R0 - d2, 0.0));
  if (tIn > 0.0) p += v * tIn;
  vec3 hv = cross(p, v);
  float h2 = dot(hv, hv);
  for (int i = 0; i < 60; i++) {
    float r2 = dot(p, p), r = sqrt(r2);
    if (r < 1.0) { trans = 0.0; break; }
    if (r > R0 * 1.02 && dot(p, v) > 0.0) break;
    float dt = clamp(0.13 * r, 0.05, 2.2);
    v += -1.5 * h2 * p / (r2 * r2 * r) * dt;
    vec3 pn = p + v * dt;
    float s0 = dot(p, uBHN), s1 = dot(pn, uBHN);
    if (s0 * s1 < 0.0) {
      vec3 hp = mix(p, pn, s0 / (s0 - s1));
      float rr = length(hp);
      if (rr > RIN && rr < ROUT) { vec3 e = diskEmit(hp, rr, v); acc += trans * e; trans *= 1.0 - clamp(dot(e, vec3(0.3)), 0.0, 0.85); }
    }
    p = pn;
  }
  outDir = normalize(v);
  return acc;
}

// ── her Companion page ─────────────────────────────────────────────────────────────────────────────────────────
vec3 homePage(vec2 p) {
  vec3 lightBg = vec3(0.955, 0.958, 0.976);
  lightBg = mix(lightBg, vec3(0.82, 0.84, 0.99), exp(-dot(vUv - vec2(0.08, 0.92), vUv - vec2(0.08, 0.92)) * 3.2) * 0.65);
  lightBg = mix(lightBg, vec3(0.82, 0.96, 0.94), exp(-dot(vUv - vec2(0.92, 0.92), vUv - vec2(0.92, 0.92)) * 3.2) * 0.65);
  lightBg = mix(lightBg, vec3(0.98, 0.90, 0.88), exp(-dot(vUv - vec2(0.88, 0.08), vUv - vec2(0.88, 0.08)) * 3.0) * 0.45);
  vec3 darkBg = vec3(0.020, 0.027, 0.051);   // #05070d, her stage
  darkBg += vec3(0.020, 0.028, 0.060) * exp(-dot(vUv - vec2(0.15, 0.85), vUv - vec2(0.15, 0.85)) * 3.0);
  darkBg += vec3(0.014, 0.038, 0.044) * exp(-dot(vUv - vec2(0.85, 0.85), vUv - vec2(0.85, 0.85)) * 3.0);
  vec3 page = mix(lightBg, darkBg, uDark);

  vec2 v = p - uHC;
  float rt = length(v) + 1e-3;
  vec2 n = v / rt;
  float vr = rt / uRh;
  float win = uRh * 2.75;
  float e0 = rt / win;
  float inner = 1.0 - smoothstep(0.42, 0.78, e0);
  // V2 lens, windowed so the displacement is exactly zero from e = 0.78 outward
  float Rc = 0.78 * win;
  float k = 0.81 / max(1.0 - uRh / Rc, 0.25);
  float defl = uLens * k * uRh * uRh * max(1.0 / max(rt, uRh * 0.36) - 1.0 / Rc, 0.0);
  defl *= 1.0 - smoothstep(0.6, 0.78, e0);
  vec2 sv = v - n * defl;
  float q = 1.0 / max(vr, 0.6);
  float ang = uDrag * uLens * q * q * (1.0 + 0.18 * sin(uOsc)) * inner;
  sv = rot2(sv, ang);
  float restExt = smoothstep(1.01, 1.14, vr) * inner;
  vec2 resting = v - n * defl;
  resting -= n * (uBreathV - 0.5) * 0.04 * uRh * 0.04 * 25.0 * inner;
  sv = mix(sv, resting, restExt * 0.85);
  float vBend, vRim, vFade, vWarm;
  vec2 vOff = voidSample2(p, uVoid, uVoidShape, uVoid2, uVoidShape2, vBend, vRim, vFade, vWarm);
  sv = mix(sv, v, clamp(vBend * 1.6, 0.0, 1.0));
  vec2 src = uHC + sv + vOff;

  vec2 uv = src / uCell;
  float he = hexEdge(uv);
  float fw = max(fwidth(he), 1e-5);
  float hw = 0.55 * uDpr;
  float crisp = 1.0 - smoothstep(fw * max(hw - 0.7, 0.0), fw * (hw + 0.7), he);
  crisp = mix(crisp, clamp(4.0 * hw * fw, 0.0, 1.0), smoothstep(0.10, 0.30, fw * uDpr));
  float restLine = 1.0 - smoothstep(0.35, 1.35, abs(he) / fw);
  float line = mix(crisp, restLine, restExt);

  vec3 ink = mix(vec3(0.435, 0.471, 0.569), vec3(0.624, 0.663, 0.776), uDark);
  float near = clamp(1.0 / vr, 0.0, 1.0);
  float n2 = near * near, n3 = n2 * near;
  vec3 lcL = mix(vec3(0.42, 0.43, 0.53), vec3(0.17, 0.19, 0.47), n2);
  vec3 lcD = mix(vec3(0.55, 0.60, 0.82), vec3(0.70, 0.76, 1.00), n2);
  vec3 innerCol = mix(lcL, lcD, uDark);
  float bandG = smoothstep(0.95, 1.06, vr) * exp(-max(vr - 1.04, 0.0) * 1.5);
  float innerA = mix(0.16, 0.10, uDark) * (1.0 + uLens * 2.6 * n3) * (1.0 + 0.04 * 0.9 * 12.0 * uBreathV * bandG);
  float hide = smoothstep(0.995, 1.04, vr);
  float edgeA = mix(0.30, 0.13, uDark);
  float la = mix(edgeA, innerA, inner) * hide;
  vec3 lc = mix(ink, innerCol, inner);
  la += vRim * (0.30 + 0.25 * vWarm);
  lc = mix(lc, voidRimColor(vWarm, uDark), vRim * 0.75);
  page = mix(page, lc, clamp(line * la, 0.0, 1.0) * vFade);

  // lensing shadow, depth disc, inner edge, photon ring, dark haze
  float sh = 0.92 * exp(-max(vr - 1.0, 0.0) * 2.4) * smoothstep(0.95, 1.05, vr) * (1.0 - uDark);
  page *= 1.0 - 0.16 * sh;
  vec3 vL = mix(vec3(0.002, 0.003, 0.009), vec3(0.014, 0.017, 0.038), smoothstep(0.15, 1.0, vr));
  vec3 vD = mix(vec3(0.0, 0.0, 0.004), vec3(0.008, 0.011, 0.025), smoothstep(0.2, 1.0, vr));
  float va = clamp(1.0 - smoothstep(0.94, 1.0, vr), 0.0, 1.0);
  page = mix(page, mix(vL, vD, uDark), va);
  page *= 1.0 - clamp(0.14 * uRing * (1.0 - uDark) * exp(-sq((vr - 0.985) / 0.008)), 0.0, 1.0);
  float beam = 0.55 + 0.45 * cos(atan(v.y, v.x) - uBeam + 0.6);
  float rw = (0.0085 + 0.006 * uEnergy) * uRingW;
  float prof = exp(-sq((vr - 1.0) / rw)) + 0.4 * exp(-sq((vr - 1.022) / (rw * 0.6))) + 0.22 * exp(-sq((vr - 1.0) / (rw * 5.0)));
  float ra = clamp(prof * uRing * (0.9 + 0.1 * uBreathV) * (0.45 + 0.55 * beam), 0.0, 1.0);
  vec3 rc = mix(vec3(0.62, 0.76, 1.0), vec3(0.86, 0.89, 1.0), uDark) * uRingTint;
  page = mix(page, rc, ra);
  float ha = clamp(uDark * uRing * exp(-sq((vr - 1.06) / 0.10)) * beam * 0.35, 0.0, 1.0);
  page = mix(page, vec3(0.36, 0.40, 0.82), ha);
  // the composer and the droplet are openings: nothing but depth inside them
  vec2 dq = abs(p - uVoid.xy) - (uVoid.zw - uVoidShape.x);
  float dv = length(max(dq, 0.0)) + min(max(dq.x, dq.y), 0.0) - uVoidShape.x;
  float inV = (1.0 - smoothstep(-1.0, 0.5, dv)) * step(0.5, uVoidShape.w);
  vec2 dq2 = abs(p - uVoid2.xy) - (uVoid2.zw - uVoidShape2.x);
  float dv2 = length(max(dq2, 0.0)) + min(max(dq2.x, dq2.y), 0.0) - uVoidShape2.x;
  inV = max(inV, (1.0 - smoothstep(-1.0, 0.5, dv2)) * step(0.5, uVoidShape2.w));
  page = mix(page, mix(vec3(0.014, 0.017, 0.036), vec3(0.006, 0.008, 0.020), uDark), inV);
  float lip = exp(-sq(dv / 1.1)) * step(0.5, uVoidShape.w) + exp(-sq(dv2 / 1.1)) * step(0.5, uVoidShape2.w);
  page = mix(page, voidRimColor(vWarm, uDark), clamp(lip * 0.42 * smoothstep(0.1, 0.9, (p.y - uVoid.y) / max(uVoid.w, 1.0)), 0.0, 1.0));
  // everything above is in display space, as the page is; the film works in linear light
  return pow(max(page, 0.0), vec3(2.2)) + rc * ra * 0.7 * uDark;
}

void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec2 sp = vec2(ndc.x * uAspect, ndc.y);
  float sr = length(sp);
  vec3 rd0 = normalize(uCamFwd + uCamRight * (sp.x * uTanFov) + uCamUp * (sp.y * uTanFov));
  vec3 rd = rd0;
  vec3 col;

  // sky, through the hole if she has opened one
  float trans = 1.0;
  vec3 disk = vec3(0.0);
  if (uBH > 0.001 && uBHrs > 0.5) disk = bhTrace(uCamPos, rd0, uBHrs, trans, rd);
  col = starfield(rd, uStar) * trans + disk * uDisk;

  vec3 sunDir = normalize(vec3(-0.62, 0.44, 0.64));

  // ── the six worlds: raw first, then laid over with her lattice from one pole to the other ──
  float closestT = 1e9;
  vec3 plAcc = vec3(0.0);
  float plA = 0.0;
  for (int i = 0; i < 6; i++) {
    float gate = uPlMeta[i].x, rad = uPl[i].w;
    if (gate < 0.01 || rad < 0.5) continue;
    vec3 cPos = uPl[i].xyz, oc = uCamPos - cPos;
    float b = dot(oc, rd0), c = dot(oc, oc) - rad * rad, h = b * b - c;
    float cry = uPlCol[i].w, heat = uPlMeta[i].w, kind = uPlMeta[i].z, seed = uPlMeta[i].y;
    vec3 acc = uPlCol[i].rgb;
    float dRay = length(oc - rd0 * max(-b, 0.0));
    if (b < 0.0 && dRay < rad * 3.0) {
      float rim = max(dRay - rad * 0.985, 0.0) / rad;
      float raw = 1.0 - 0.72 * cry;
      vec3 qd = normalize((uCamPos + rd0 * (-b)) - cPos);
      float stream = 0.55 + 0.9 * pow(fbm3(qd * 3.2 + vec3(seed, uTime * 0.05, 0.0)), 2.0);
      if (kind < 0.5) col += mix(acc * vec3(1.0, 0.45, 0.78), vec3(1.0, 0.86, 0.92), exp(-rim * 14.0)) * (exp(-rim * 6.0) * stream * 0.5 + exp(-rim * 30.0) * 0.8) * (0.5 + 0.7 * heat) * raw * gate;
      else if (kind < 1.5) col += mix(acc, vec3(0.75, 0.95, 1.0), exp(-rim * 30.0)) * exp(-rim * 22.0) * (0.30 + 0.3 * heat) * smoothstep(-0.5, 0.4, dot(qd, sunDir)) * raw * gate;
      else col += mix(acc, vec3(1.0), 0.25 * exp(-rim * 14.0)) * exp(-rim * 9.0) * stream * (0.16 + 0.22 * heat) * raw * gate;
      col += acc * exp(-rim * 16.0) * 0.16 * cry * gate;
    }
    if (h > 0.0) {
      float tHit = -b - sqrt(h);
      if (tHit > 0.0 && tHit < closestT) {
        closestT = tHit;
        vec3 N = normalize(uCamPos + rd0 * tHit - cPos);
        float ndv = max(dot(N, -rd0), 0.0), ndl = dot(N, sunDir);
        float lit = smoothstep(-0.14, 0.58, ndl), rim = pow(1.0 - ndv, 3.6);
        float lat = acos(clamp(N.y, -1.0, 1.0)) / 3.14159265;
        float front = cry * 1.18 - 0.09;
        float behind = smoothstep(front + 0.012, front - 0.012, lat);
        float laser = exp(-sq((lat - front) / 0.0045)) * smoothstep(0.0, 0.05, cry) * (1.0 - smoothstep(0.95, 1.0, cry)) * (0.72 + 0.75 * uTick);
        float glowAhead = exp(-max(lat - front, 0.0) * 22.0) * (1.0 - behind) * smoothstep(0.0, 0.05, cry) * (1.0 - smoothstep(0.95, 1.0, cry));
        vec3 fp = N * 2.5 + vec3(0.0, uTime * 0.045, 0.0) + seed;
        vec3 warp = vec3(fbm3(fp + vec3(0.0, uTime * 0.04, 0.0)), fbm3(fp + vec3(11.3, 0.0, uTime * 0.03)), fbm3(fp + vec3(23.7, -uTime * 0.04, 0.0)));
        float detail = smoothstep(0.15, 0.7, heat);
        vec3 raw;
        if (kind < 0.5) {
          // Generate: a star seen in hydrogen light. Granulation, bright plage, dark filaments, limb darkening.
          float gran = ridged3(N * 6.0 + (warp - 0.5) * 1.6 + seed);
          float fine = ridged3(N * 22.0 + (warp - 0.5) * 3.0 + seed * 2.0);
          float micro = detail > 0.01 ? fbm5(N * 90.0 + seed * 3.0) : 0.5;
          float g = clamp(gran * 0.8 + fine * 0.42 + (micro - 0.5) * 0.4 * detail, 0.0, 1.0);
          float plage = smoothstep(0.55, 0.82, fbm3(N * 2.2 + seed + uTime * 0.01));
          float fil = smoothstep(0.60, 0.90, ridged3(N * 2.4 + warp * 0.8 + seed * 3.0)) * (1.0 - plage);
          float limb = 0.22 + 0.78 * pow(ndv, 0.7);
          vec3 deep = vec3(0.16, 0.008, 0.055), mid = acc * vec3(1.0, 0.48, 0.80), hot = vec3(1.0, 0.80, 0.88);
          raw = mix(deep, mid, smoothstep(0.12, 0.55, g));
          raw = mix(raw, hot * 1.7, smoothstep(0.58, 0.98, g));
          raw += hot * plage * g * 0.9;
          raw *= limb * (1.0 - 0.82 * fil);
          raw *= 0.82;
          raw += mid * pow(1.0 - ndv, 4.5) * (0.9 + 1.2 * heat);
        } else if (kind < 1.5) {
          // Interact: a storm giant. Banded, sheared, cloud tops catching the sun, lightning under the deck.
          vec3 q3 = vec3(N.x * 3.0, N.y * 9.0, N.z * 3.0) + (warp - 0.5) * 1.8 + seed;
          vec3 tng = normalize(sunDir - N * dot(sunDir, N) + 1e-4);
          vec3 Ns = N + tng * 0.03;
          float bands = sin(N.y * 15.0 + (warp.x - 0.5) * 5.0 + seed) * 0.5 + 0.5;
          float clouds = fbm5(q3) + (detail > 0.01 ? (fbm5(q3 * 7.0) - 0.5) * 0.24 * detail : 0.0);
          float clouds2 = fbm5(vec3(Ns.x * 3.0, Ns.y * 9.0, Ns.z * 3.0) + (warp - 0.5) * 1.8 + seed);
          float shade = clamp(1.0 + (clouds - clouds2) * 9.0, 0.35, 1.5);
          float cl = clamp(0.08 + 0.62 * clouds + 0.30 * bands, 0.0, 1.0);
          vec3 lo = vec3(0.0, 0.010, 0.020), mid = acc * vec3(0.22, 0.50, 0.56), hi = mix(acc, vec3(0.85, 1.0, 0.97), 0.3);
          vec3 alb = mix(lo, mid, smoothstep(0.18, 0.58, cl));
          alb = mix(alb, hi, smoothstep(0.60, 0.92, cl));
          float storm = ridged3(N * 6.4 + seed);
          float bolt = pow(ridged3(N * 9.0 + floor(uReal * 16.0) * 3.7 + seed), 9.0);
          float lightning = smoothstep(0.55, 0.85, storm) * bolt * step(0.45, noise3(vec3(N.xz * 5.0, floor(uReal * 16.0)))) * 3.0;
          raw = alb * (0.015 + 1.05 * lit) * shade + vec3(0.75, 1.0, 0.98) * lightning * 5.0;
          raw += mix(acc, vec3(0.6, 0.95, 1.0), 0.5) * rim * (0.7 + 0.6 * heat) * (0.2 + 0.8 * lit);
        } else if (kind < 2.5) {
          // Projects: black basalt split by blue fire.
          float crust = fbm5(N * 6.0 + seed) + (detail > 0.01 ? (fbm5(N * 40.0 + seed) - 0.5) * 0.3 * detail : 0.0);
          float fiss = pow(ridged3(N * 4.6 + (warp - 0.5) * 1.1 + seed), 3.0);
          float fine = pow(ridged3(N * 13.0 + seed * 2.0), 4.0);
          vec3 basalt = vec3(0.007, 0.009, 0.014) * (0.4 + 0.9 * crust) + vec3(0.05, 0.08, 0.16) * lit * (0.25 + 0.5 * crust);
          vec3 fire = mix(acc * vec3(0.5, 0.75, 1.0), vec3(0.85, 0.95, 1.0), fiss) * (fiss * 5.0 + fine * 1.2 * fiss);
          raw = basalt + fire * (1.0 - 0.62 * detail) + mix(acc, vec3(0.7, 0.85, 1.0), 0.4) * rim * (0.5 + 0.5 * heat);
        } else if (kind < 3.5) {
          // Compare and Roundtable: two bodies shearing each other.
          vec3 q3 = vec3(N.x * 3.0, N.y * 7.0, N.z * 3.0) + (warp - 0.5) * 1.5 + seed;
          float shear = ridged3(q3);
          float sfine = detail > 0.01 ? ridged3(q3 * 5.0) : 0.0;
          float sv = clamp(shear + sfine * 0.3 * detail, 0.0, 1.0);
          vec3 dark = acc * vec3(0.10, 0.07, 0.20), mid = acc * 0.62, pale = vec3(0.90, 0.88, 1.0);
          vec3 alb = mix(dark, mid, smoothstep(0.1, 0.6, sv));
          raw = alb * (0.03 + 0.8 * lit) + pale * pow(sv, 5.0) * (0.25 + 0.6 * lit) + mix(acc, pale, 0.4) * rim * (0.6 + 0.5 * heat);
          if (uRip.w > 0.001) {
            // where the two met: rock gone to lava, cooling outward into glowing cracks
            float dr = length(cPos + N * rad - uRip.xyz) / rad;
            float melt = exp(-dr * dr * 1.9) * uRip.w;
            float crack = pow(ridged3(N * 8.0 + seed + vec3(0.0, uTime * 0.12, 0.0)), 3.0);
            vec3 lava = mix(vec3(1.0, 0.20, 0.03), vec3(1.0, 0.86, 0.58), clamp(melt * 1.5 - 0.35 + crack * melt, 0.0, 1.0));
            // the seam itself, where one sphere runs into the other
            float seam = abs(length(cPos + N * rad - (2.0 * uRip.xyz - cPos)) - rad) / rad;
            float weld = (exp(-seam * seam * 900.0) * 9.0 + exp(-seam * 11.0) * 1.6) * smoothstep(0.0, 0.25, uRip.w) * step(length(uRip.xyz - cPos), rad * 0.985);
            raw = raw * (1.0 - 0.5 * uRip.w) * (1.0 - 0.7 * clamp(melt * 1.3, 0.0, 1.0))
                + lava * (melt * melt * 4.5 + crack * (smoothstep(0.08, 0.6, melt) * 3.2 + 0.55 * uRip.w))
                + vec3(1.0, 0.72, 0.36) * weld;
          }
        } else {
          // Hub: obsidian run through with molten gold.
          float vein = pow(ridged3(N * 5.2 + (warp - 0.5) * 1.2 + seed), 2.6);
          float fine = pow(ridged3(N * 15.0 + seed), 5.0);
          float facets = fbm5(N * 9.0 + seed) + (detail > 0.01 ? (fbm5(N * 50.0 + seed) - 0.5) * 0.3 * detail : 0.0);
          vec3 obs = vec3(0.006, 0.007, 0.010) + vec3(0.10, 0.09, 0.075) * lit * (0.2 + 0.5 * facets);
          vec3 spec = vec3(1.0, 0.92, 0.78) * pow(max(dot(reflect(rd0, N), sunDir), 0.0), 38.0) * 1.6 * lit;
          vec3 gold = mix(vec3(1.0, 0.46, 0.06), vec3(1.0, 0.86, 0.50), vein) * (vein * 4.2 + fine * 0.9);
          raw = obs + spec + gold + vec3(1.0, 0.80, 0.40) * rim * (0.6 + 0.5 * heat);
        }
        // Laid over: dark glass etched with her honeycomb, the fire still under it.
        vec3 an = pow(abs(N), vec3(8.0)); an /= (an.x + an.y + an.z);
        float hx = hexEdge(N.yz * 11.0) * an.x + hexEdge(N.zx * 11.0) * an.y + hexEdge(N.xy * 11.0) * an.z;
        float etch = 1.0 - smoothstep(0.0, 0.03, hx);
        vec3 glass = vec3(0.0010, 0.0014, 0.0032) + acc * (0.010 * lit + 0.16 * rim) + acc * etch * (0.015 + 0.06 * lit + 0.10 * rim) + vec3(1.0) * pow(max(dot(reflect(rd0, N), sunDir), 0.0), 420.0) * 1.2 + min(raw * raw, vec3(4.0)) * 0.010;
        vec3 surf = mix(raw, glass, behind);
        surf += mix(acc, vec3(1.0, 0.98, 0.94), 0.8) * (laser * 7.0 + glowAhead * 0.6);
        plAcc = surf * gate; plA = gate;
      }
    }
  }
  if (uMoonGate > 0.01) {
    for (int m = 0; m < 2; m++) {
      vec3 mPos = uMoon[m].xyz; float mRad = uMoon[m].w;
      vec3 oc = uCamPos - mPos;
      float b = dot(oc, rd0), c = dot(oc, oc) - mRad * mRad, h = b * b - c;
      if (h > 0.0) {
        float tHit = -b - sqrt(h);
        if (tHit > 0.0 && tHit < closestT) {
          closestT = tHit;
          vec3 N = normalize(uCamPos + rd0 * tHit - mPos);
          float lit = smoothstep(-0.05, 0.55, dot(N, sunDir));
          float rim = pow(1.0 - max(dot(N, -rd0), 0.0), 3.0);
          vec3 tng = normalize(sunDir - N * dot(sunDir, N) + 1e-4);
          float hgt = fbm5(N * 7.0 + float(m) * 4.0), hgt2 = fbm5((N + tng * 0.02) * 7.0 + float(m) * 4.0);
          float relief = clamp(1.0 + (hgt - hgt2) * 5.0, 0.55, 1.45);
          float mare = smoothstep(0.42, 0.62, fbm5(N * 2.4 + float(m) * 9.0));
          float fineM = fbm5(N * 34.0 + float(m) * 2.0);
          float ray = pow(ridged3(N * 3.2 + float(m) * 2.0), 5.0);
          vec3 mc = mix(vec3(0.21, 0.215, 0.23), vec3(0.12, 0.125, 0.135), mare) * (0.9 + 0.18 * fineM) + vec3(0.10) * ray;
          plAcc = (mc * lit * relief * 1.25 + vec3(0.003, 0.004, 0.007) + vec3(0.55, 0.62, 0.78) * rim * 0.10 * lit) * uMoonGate;
          plA = uMoonGate;
        }
      }
    }
  }
  col = mix(col, plAcc, plA);

  // ── her passage: the honeycomb rolled into a tube, seen down its axis ──
  if (uTun > 0.002) {
    float rr = max(sr, 0.015);
    float K = 26.0 / 6.28318530718;
    float dpt = 0.62 / rr;
    vec2 tuv = vec2(atan(sp.y, sp.x) * K + uTunTwist * min(dpt, 6.0), -K * dpt - uTunTravel);
    vec3 hc = hexCell(tuv);
    float te = hc.x;
    float tfw = (2.0 / uRes.y) / rr * K * max(1.0, dpt) * 0.9;
    float tl = 1.0 - smoothstep(0.0, tfw * 1.2, te - tfw * 0.3);
    float crush = smoothstep(0.06, 0.24, tfw);
    tl = mix(tl, 0.20, crush);
    float id = fract(sin(dot(floor(hc.yz * vec2(2.0, 1.1547) + 0.5), vec2(12.9898, 78.233))) * 43758.5453);
    float fog = clamp(1.0 - exp(-0.55 * dpt), 0.0, 1.0);
    float mid = smoothstep(0.04, 0.32, fog) * (1.0 - 0.55 * smoothstep(0.62, 0.95, fog));
    float lit = step(0.90, id) * (0.55 + 0.45 * sin(id * 91.0 + uTunTravel * 2.4)) * smoothstep(0.02, 0.12, te) * (1.0 - crush);
    vec3 tcol = mix(uTunCol, vec3(0.80, 0.86, 1.0), 0.35);
    vec3 tun = tcol * (tl * (0.25 + 2.2 * mid) + lit * 0.35 * (1.0 - fog)) * smoothstep(0.0, 0.06, sr);
    tun += mix(uTunCol, vec3(1.0), 0.6) * exp(-sr * 9.0) * 1.6;
    col = col * (1.0 - 0.25 * uTun) + tun * uTun;
  }

  // ── the last instant: everything drawn to a point ──
  if (uPinch > 0.001) {
    vec2 pp = sp - uPC;
    float core = exp(-dot(pp, pp) / max(0.00016, 0.0032 * (1.0 - uPinch * 0.92)));
    float streak = exp(-abs(pp.y) * 110.0) * exp(-abs(pp.x) * (3.5 + 8.5 * uPinch));
    col = mix(col, vec3(0.0), smoothstep(0.0, 0.85, uPinch));
    col += vec3(1.0, 0.95, 0.86) * (core * 6.0 + streak * 2.2) * sin(uPinch * 3.14159) * 1.4;
  }

  // ── home ──
  vec2 pcss = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
  if (uHome > 0.001) col = mix(col, homePage(pcss), uHome);
  for (int i = 0; i < 3; i++) {
    if (uShock[i].z <= 0.001) continue;
    float d = length(pcss - uHC);
    float ring = exp(-sq((d - uShock[i].x) / max(uShock[i].y, 1.0)));
    col += uShockCol[i] * ring * uShock[i].z;
  }
  fragColor = vec4(max(col, 0.0), 1.0);
}`;

// Her network's lines, as ribbons with a soft edge.
export const LINE_VS = `#version 300 es
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec3 iA;
layout(location = 2) in vec3 iB;
layout(location = 3) in vec4 iCol;
layout(location = 4) in float iW;
uniform mat4 uVP;
uniform vec2 uRes;
uniform float uDpr;
out vec4 vCol;
out float vAcross;
out float vHalf;
void main() {
  vec4 a = uVP * vec4(iA, 1.0), b = uVP * vec4(iB, 1.0);
  const float NW = 0.5;
  if (a.w < NW && b.w < NW) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  if (a.w < NW) a = mix(a, b, (NW - a.w) / (b.w - a.w));
  if (b.w < NW) b = mix(b, a, (NW - b.w) / (a.w - b.w));
  vec2 sa = a.xy / a.w * uRes * 0.5, sb = b.xy / b.w * uRes * 0.5;
  vec2 d = sb - sa;
  float len = length(d);
  vec2 dir = len > 1e-4 ? d / len : vec2(1.0, 0.0);
  vec2 nrm = vec2(-dir.y, dir.x);
  float hw = max(iW * uDpr * 0.5, 0.35);
  float ext = hw + 1.25;
  vec4 p = mix(a, b, aCorner.x);
  vec2 s = mix(sa, sb, aCorner.x) + nrm * aCorner.y * ext;
  gl_Position = vec4(s / (uRes * 0.5) * p.w, 0.0, p.w);
  vAcross = aCorner.y * ext; vHalf = hw; vCol = iCol;
}`;
export const LINE_FS = `#version 300 es
precision highp float;
in vec4 vCol;
in float vAcross;
in float vHalf;
uniform vec3 uClip;   // centre (device px, y up), radius
uniform float uClipOn;
out vec4 fragColor;
void main() {
  float a = 1.0 - smoothstep(vHalf - 0.35, vHalf + 0.70, abs(vAcross));
  if (uClipOn > 0.001) a *= mix(1.0, 1.0 - smoothstep(uClip.z * 0.985, uClip.z, length(gl_FragCoord.xy - uClip.xy)), uClipOn);
  fragColor = vec4(vCol.rgb * vCol.a * a, 1.0);
}`;

// Her point sprite (taiScene.ts FS), sized as hers is.
export const PT_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aCol;
layout(location = 2) in float aSize;
layout(location = 3) in float aAlpha;
uniform mat4 uVP;
uniform mat4 uView;
uniform float uPx;
uniform float uMin;
out vec3 vC;
out float vA;
void main() {
  vec4 mv = uView * vec4(aPos, 1.0);
  float d = max(-mv.z, 20.0);
  float px = aSize * uPx * max(420.0 / d, uMin);
  float cl = max(px, 1.6 * uPx);
  vC = aCol;
  vA = aAlpha * min(1.0, (px * px) / (cl * cl) * 1.6 + 0.12);
  gl_PointSize = min(cl, 150.0 * uPx);
  gl_Position = uVP * vec4(aPos, 1.0);
  if (mv.z > -2.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
export const PT_FS = `#version 300 es
precision highp float;
in vec3 vC;
in float vA;
uniform vec3 uClip;
uniform float uClipOn;
out vec4 fragColor;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float r = length(p) * 2.0;
  if (r > 1.0) discard;
  float g = (1.0 - smoothstep(0.0, 0.3, r)) + (1.0 - smoothstep(0.0, 1.0, r)) * 0.3;
  float a = g * vA;
  if (uClipOn > 0.001) a *= mix(1.0, 1.0 - smoothstep(uClip.z * 0.985, uClip.z, length(gl_FragCoord.xy - uClip.xy)), uClipOn);
  fragColor = vec4(vC * a, 1.0);
}`;

// ── post ───────────────────────────────────────────────────────────────────────────────────────────────────────
export const SMEAR_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uScene, uHist;
uniform vec2 uCenter, uDir;
uniform float uK, uZoom, uBlur, uDecay;
void main() {
  vec2 d = vUv - uCenter;
  vec3 cur;
  if (uBlur > 1e-4) {
    cur = vec3(0.0);
    for (int i = 0; i < 10; i++) { float t = float(i) / 9.0; cur += texture(uScene, uCenter + d * (1.0 - uBlur * t) + uDir * t * uBlur).rgb; }
    cur *= 0.1;
  } else cur = texture(uScene, vUv).rgb;
  vec3 o = cur;
  if (uK > 1e-4) {
    vec3 hist = texture(uHist, uCenter + d * (1.0 - uZoom) - uDir * uZoom).rgb;
    o = mix(cur, max(cur, hist * uDecay), uK);
  }
  fragColor = vec4(o, 1.0);
}`;
export const BLOOM_DOWN_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform float uFirst, uThresh;
vec3 pre(vec3 c) {
  if (uFirst < 0.5) return c;
  float br = max(c.r, max(c.g, c.b));
  float soft = clamp(br - uThresh + 0.35, 0.0, 0.7);
  soft = soft * soft / (4.0 * 0.35 + 1e-4);
  float w = max(soft, br - uThresh) / max(br, 1e-4);
  return min(c * w, vec3(24.0));
}
void main() {
  vec2 t = uTexel;
  vec3 a = pre(texture(uTex, vUv + t * vec2(-2, 2)).rgb), b = pre(texture(uTex, vUv + t * vec2(0, 2)).rgb), c = pre(texture(uTex, vUv + t * vec2(2, 2)).rgb);
  vec3 d = pre(texture(uTex, vUv + t * vec2(-2, 0)).rgb), e = pre(texture(uTex, vUv).rgb), f = pre(texture(uTex, vUv + t * vec2(2, 0)).rgb);
  vec3 g = pre(texture(uTex, vUv + t * vec2(-2, -2)).rgb), h = pre(texture(uTex, vUv + t * vec2(0, -2)).rgb), i = pre(texture(uTex, vUv + t * vec2(2, -2)).rgb);
  vec3 j = pre(texture(uTex, vUv + t * vec2(-1, 1)).rgb), k = pre(texture(uTex, vUv + t * vec2(1, 1)).rgb), l = pre(texture(uTex, vUv + t * vec2(-1, -1)).rgb), m = pre(texture(uTex, vUv + t * vec2(1, -1)).rgb);
  vec3 o = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
  fragColor = vec4(o, 1.0);
}`;
export const BLOOM_UP_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uTex;
uniform vec2 uTexel;
void main() {
  vec2 t = uTexel;
  vec3 o = texture(uTex, vUv).rgb * 4.0;
  o += (texture(uTex, vUv + t * vec2(-1, 0)).rgb + texture(uTex, vUv + t * vec2(1, 0)).rgb + texture(uTex, vUv + t * vec2(0, -1)).rgb + texture(uTex, vUv + t * vec2(0, 1)).rgb) * 2.0;
  o += texture(uTex, vUv + t * vec2(-1, -1)).rgb + texture(uTex, vUv + t * vec2(1, -1)).rgb + texture(uTex, vUv + t * vec2(-1, 1)).rgb + texture(uTex, vUv + t * vec2(1, 1)).rgb;
  fragColor = vec4(o / 16.0, 1.0);
}`;
export const STREAK_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uTex;
uniform float uStep;
void main() {
  vec3 o = vec3(0.0); float ws = 0.0;
  for (int i = -8; i <= 8; i++) { float w = exp(-float(i * i) / 24.0); o += texture(uTex, vUv + vec2(float(i) * uStep, 0.0)).rgb * w; ws += w; }
  fragColor = vec4(o / ws, 1.0);
}`;
export const COMPOSITE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uScene, uBloom, uStreak;
uniform float uTime, uFlash, uLight, uBloomGain, uStreakGain, uExposure, uChroma, uHeat, uAspect, uFade, uGrain, uLeak, uLeakSide;
uniform vec3 uLeakCol;
uniform vec2 uHeatC;
float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y); }
vec3 aces(vec3 x) { const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14; return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0); }
void main() {
  vec2 uv = vUv;
  if (uHeat > 0.001) {
    // heat between the lens and the surface: the picture swims, hardest toward the heat
    vec2 hp = (uv - uHeatC) * vec2(uAspect, 1.0);
    float w = uHeat * (0.35 + 0.65 * exp(-dot(hp, hp) * 2.0));
    uv += w * 0.0045 * vec2(vnoise(uv * vec2(9.0, 26.0) + vec2(0.0, -uTime * 1.6)) - 0.5, vnoise(uv * vec2(22.0, 8.0) + vec2(uTime * 1.3, 4.0)) - 0.5);
  }
  vec2 cc = uv - 0.5;
  float r2 = dot(cc * vec2(uAspect, 1.0), cc * vec2(uAspect, 1.0));
  float ca = (0.0008 + uChroma * 0.0042) * (0.2 + r2 * 3.0) * (1.0 - uLight);
  vec3 col = vec3(texture(uScene, uv + cc * ca).r, texture(uScene, uv).g, texture(uScene, uv - cc * ca).b);
  vec3 bloom = texture(uBloom, uv).rgb;
  vec3 streak = texture(uStreak, uv).rgb;
  col += bloom * uBloomGain + streak * vec3(0.55, 0.72, 1.0) * uStreakGain;
  col *= uExposure;
  if (uLeak > 0.001) {
    // light leaking in past the edge of the gate on a hit
    vec2 lq = (uv - vec2(uLeakSide, 0.58)) * vec2(uAspect, 1.0);
    float lk = exp(-dot(lq, lq) * 1.5) * (0.7 + 0.3 * vnoise(uv * 3.0 + uTime));
    col += uLeakCol * lk * uLeak;
  }
  col += vec3(1.0, 0.97, 0.92) * uFlash * 6.0;
  vec3 mapped = aces(col * 1.05);
  col = mix(mapped, clamp(col, 0.0, 1.0), uLight * 0.86);
  float vig = 1.0 - smoothstep(0.30, 1.25, sqrt(r2)) * 0.42 * (1.0 - uLight * 0.9);
  col *= vig;
  col = pow(max(col, 0.0), vec3(1.0 / 2.2));
  // grain, re-rolled 24 times a second, weighted to the mid-tones
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  float gr = hash21(gl_FragCoord.xy * 0.37 + floor(uTime * 24.0) * 7.13) - 0.5;
  col += gr * uGrain * (0.25 + 0.75 * (1.0 - abs(lum * 2.0 - 1.0))) * (1.0 - uLight * 0.8);
  col *= uFade;
  fragColor = vec4(col, 1.0);
}`;
