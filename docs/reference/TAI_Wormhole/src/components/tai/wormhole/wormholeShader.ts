/* ── TAI wormhole — shader (horizon-centred) ────────────────────────────────
 *
 * TAI and his event horizon stay put; space moves around them. Regions, all
 * centred on TAI, from the inside out:
 *
 *   r < rh               the horizon's disc — dark, darker with `u_darkness`
 *   r = rh               the photon ring (same profile as the event horizon)
 *   rh < r < mouth       the tunnel: LocAI's hex lattice in log-polar space,
 *                        streaming INWARD and swallowed at the ring, with an
 *                        accretion glow in the destination's colour at the ring
 *   r > mouth            the page outside: a light veil + a soft ring at the mouth
 *
 * On arrival the destination opens OUTWARD from the ring (rh < r < exit is
 * transparent), so it appears around the black hole, not out of its centre.
 * TAI himself is drawn above this canvas. Output is premultiplied RGBA.
 */
export const WH_VERT = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const WH_FRAG = `#version 300 es
precision highp float;
out vec4 fragColor;

uniform vec2  u_res;      // drawing buffer, device px
uniform float u_dpr;
uniform vec2  u_c;        // TAI's centre, CSS px
uniform float u_rh;       // TAI's horizon radius, CSS px (stays TAI-sized)
uniform float u_mouth;    // outer edge of the tunnel, CSS px
uniform float u_exit;     // destination opening, grows outward from the ring
uniform float u_t;
uniform float u_flow;     // accumulated inward travel
uniform float u_twist;    // frame drag
uniform vec3  u_src;
uniform vec3  u_dst;
uniform float u_mix;      // source → destination tint
uniform float u_veil;     // darkening of the page outside the mouth
uniform float u_ring;     // photon ring brightness
uniform float u_core;     // disc + ring presence (0 before the lift, 1 while TAI carries the move)
uniform float u_darkness; // 0 = tinted, translucent disc … 1 = opaque black
uniform float u_dark;     // theme
uniform float u_alpha;
uniform float u_tunnel;   // 1 = Tunnel style (hex corridor), 0 = Eclipse style (the disc simply grows)

const float TAU = 6.28318530718;
const float SQRT3 = 1.7320508075688772;
float sq(float x) { return x * x; }
float hexEdge(vec2 uv) {
  vec2 r = vec2(1.0, SQRT3), h = r * 0.5;
  vec2 a = mod(uv, r) - h, b = mod(uv - h, r) - h;
  vec2 g = dot(a, a) < dot(b, b) ? a : b;
  g = abs(g);
  return 0.5 - max(dot(g, vec2(0.5, SQRT3 * 0.5)), g.x);
}
float hash(float n) { return fract(sin(n) * 43758.5453); }
vec4 over(vec4 top, vec4 bot) { return top + bot * (1.0 - top.a); }

void main() {
  vec2 p = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y) / u_dpr;
  vec2 v = p - u_c;
  float r = length(v) + 1e-3;
  float ang = atan(v.y, v.x);
  float rh = max(u_rh, 8.0);
  vec3 tint = mix(u_src, u_dst, u_mix);
  vec4 acc = vec4(0.0);

  // ── page outside the mouth: a veil, heavier near the mouth ──
  float outside = smoothstep(u_mouth - 1.5, u_mouth + 1.5, r);
  float veilA = u_veil * (0.5 + 0.5 * exp(-max(r - u_mouth, 0.0) / max(u_mouth, 60.0)));
  acc = vec4(mix(vec3(0.05, 0.06, 0.13), vec3(0.01, 0.01, 0.03), u_dark), 1.0) * clamp(veilA * outside, 0.0, 0.9);

  // ── Eclipse style: between the ring and the mouth there is only the horizon's dark ──
  if (u_tunnel < 0.5 && r < u_mouth + 2.0) {
    vec3 shadow = mix(mix(vec3(0.035, 0.04, 0.09), vec3(0.0, 0.0, 0.006), u_dark), vec3(0.0), u_darkness);
    float inE = 1.0 - smoothstep(u_mouth - 1.5, u_mouth + 1.0, r);
    acc = over(vec4(shadow, 1.0) * inE * step(0.5, u_core + step(rh * 1.05, u_mouth)), acc);
    // one thin photon ring at the edge of the growing dark — nothing else
    float er = exp(-sq((r - u_mouth) / (1.2 + u_mouth * 0.004))) + 0.18 * exp(-sq((r - u_mouth) / (6.0 + u_mouth * 0.02)));
    vec3 erC = mix(vec3(0.70, 0.78, 1.0), vec3(0.88, 0.90, 1.0), u_dark);
    acc = over(vec4(erC, 1.0) * clamp(er * u_ring * 0.85 * step(rh * 1.05, u_mouth), 0.0, 1.0), acc);
  }

  // ── Tunnel style: between the ring and the mouth, streaming into the ring ──
  if (u_tunnel > 0.5 && r > rh && r < u_mouth + 2.0) {
    float N = 22.0, K = N / TAU;
    float z = log(r / rh);                               // 0 at the ring, grows outward
    float u = ang / TAU * N + u_twist * (2.5 - min(z, 2.5)) * 1.6 + u_t * 0.08;
    float w = z * K * SQRT3 + u_flow;                    // flow pulls the lattice toward the ring
    float e = hexEdge(vec2(u, w));
    float fw = max(fwidth(e), 1e-4);
    float line = 1.0 - smoothstep(fw * 0.4, fw * 1.8, e - 0.012);
    line = mix(line, 0.25, smoothstep(0.08, 0.28, fw)); // cells crushed at the ring resolve to glow
    float col = floor(ang / TAU * 140.0);
    float streak = step(0.93, hash(col)) * smoothstep(0.0, 0.25, fract(w * 0.35 + hash(col + 3.1)));
    float accretion = exp(-(r - rh) / (rh * 0.35));      // light gathers where space falls in
    vec3 wall = mix(vec3(0.03, 0.035, 0.09), tint * 0.2, 0.35);
    vec3 lineC = mix(tint, vec3(1.0), 0.35);
    vec3 c = wall + lineC * line * (0.35 + 0.65 * accretion) * 0.9 + lineC * streak * 0.3;
    c = mix(c, mix(u_dst, vec3(1.0), 0.4), clamp(accretion * 0.55 * (0.4 + 0.6 * u_mix), 0.0, 1.0));
    float inA = 1.0 - smoothstep(u_mouth - 2.0, u_mouth + 1.0, r);
    // destination opening outward from the ring
    float open = smoothstep(u_exit - 3.0, u_exit + 16.0, r) + (1.0 - step(rh * 1.001, u_exit));
    acc = over(vec4(c, 1.0) * inA * clamp(open, 0.0, 1.0), acc);
    float rim = exp(-sq((r - u_exit) / (3.0 + u_exit * 0.01))) * step(rh * 1.05, u_exit);
    acc = over(vec4(mix(u_dst, vec3(1.0), 0.5), 1.0) * clamp(rim * 0.8, 0.0, 1.0), acc);
    // soft ring where the tunnel meets the page
    float mr = exp(-sq((r - u_mouth) / (2.0 + u_mouth * 0.008))) * (1.0 - step(u_exit, u_mouth));
    acc = over(vec4(mix(tint, vec3(1.0), 0.5), 1.0) * clamp(mr * 0.5 * u_ring, 0.0, 1.0), acc);
  }

  // ── the black hole: disc and photon ring, present for the whole move ──
  float vr = r / rh;
  vec3 discL = mix(vec3(0.07, 0.07, 0.22), vec3(0.21, 0.21, 0.54), smoothstep(0.15, 1.0, vr));
  vec3 discD = mix(vec3(0.0, 0.0, 0.008), vec3(0.02, 0.02, 0.05), smoothstep(0.2, 1.0, vr));
  vec3 disc = mix(mix(discL, discD, u_dark), vec3(0.0), u_darkness);
  float discA = mix(0.65, 1.0, u_darkness) * (1.0 - smoothstep(0.95, 1.0, vr)) * u_core;
  acc = over(vec4(disc, 1.0) * clamp(discA, 0.0, 1.0), acc);
  float rw = 0.0095;
  float beam = 0.55 + 0.45 * cos(ang - u_t * 0.9 + 0.6);
  float prof = exp(-sq((vr - 1.0) / rw)) + 0.4 * exp(-sq((vr - 1.022) / (rw * 0.6))) + 0.22 * exp(-sq((vr - 1.0) / (rw * 5.0)));
  vec3 ringC = mix(mix(vec3(0.62, 0.76, 1.0), vec3(0.86, 0.89, 1.0), u_dark), mix(tint, vec3(1.0), 0.45), 0.4);
  acc = over(vec4(ringC, 1.0) * clamp(prof * u_ring * u_core * (0.45 + 0.55 * beam), 0.0, 1.0), acc);

  fragColor = acc * u_alpha;
}
`;
