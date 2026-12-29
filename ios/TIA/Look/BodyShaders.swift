/// Her disc, ring and light, and the lines and points of her network (src/pocket/tiaBody.ts, SKY_FS and after), in Metal. Built on the phone when the app opens, off the main thread:
/// Xcode's separate Metal tools are then not needed to build the app.
let bodyShaders = """
#include <metal_stdlib>
using namespace metal;
struct Sky { float2 res, c; float4 tint, a, b, d; };
struct Line { float4 ab, col; };
struct Point { float4 ps, col; };
struct Seen { float4 at [[position]]; float4 col; float2 u; };
inline float sq(float x) { return x * x; }
constant float2 corners[4] = { {-1,-1}, {1,-1}, {-1,1}, {1,1} };

vertex Seen sky_v(uint i [[vertex_id]]) { Seen o; o.at = float4(corners[i], 0, 1); o.col = 0; o.u = 0; return o; }
fragment float4 sky_f(Seen in [[stage_in]], constant Sky &s [[buffer(0)]], constant float &dpr [[buffer(1)]]) {
  float R = s.a.x, dark = s.a.y, t = s.a.z, beamA = s.a.w, breath = s.tint.w, rw0 = s.b.x, energy = s.b.y, level = s.b.z, hot = s.b.w, osc = s.d.x, rimA = s.d.y, body = s.d.z, apt = s.d.w; float3 tint = s.tint.rgb;
  float2 p = in.at.xy / dpr, v = (p - s.c) / R; float vr = length(v), px = 1. / R;
  float ws = min(1., 130. / R), wob = 1. + ws * (osc * .004 * sin(atan2(v.y, v.x) * 5. + t * 2.1) + level * .0045 * sin(atan2(v.y, v.x) * 16. - t * 9.)), r = vr / wob;
  float3 skyD = mix(float3(.018, .026, .058), float3(0.), smoothstep(.95, 2.1, r)); skyD += tint * .13 * exp(-max(r - 1., 0.) * 3.6) * (.55 + .45 * breath);
  float3 skyL = mix(float3(.905, .925, .972), float3(.972, .976, .986), smoothstep(1., 2.2, r)); skyL = mix(skyL, mix(float3(1.), tint, .34), .42 * exp(-max(r - 1., 0.) * 4.2));
  skyD *= body; float3 col = mix(skyL, skyD, dark); float inn = 1. - smoothstep(1. - 1.5 * px, 1. + 1.5 * px, r);
  float3 disc = mix(float3(.003, .004, .012), mix(float3(.030, .036, .078), float3(.014, .020, .048), dark), smoothstep(.15, 1., r)); disc += tint * (.020 + .045 * level) * exp(-r * 2.2); disc *= body;
  col = mix(col, disc, inn);
  float w = max((.0085 + .006 * energy + .010 * level) * rw0, 1.1 * px), prof = exp(-sq((r - 1.) / w)) + .4 * exp(-sq((r - 1.022) / (w * .6))) + .22 * exp(-sq((r - 1.) / (w * 5.)));
  float ang = atan2(v.y, v.x), beam = .55 + .45 * cos(ang - t * (.25 + beamA * 1.5) + .6), top = abs(atan2(v.x, -v.y)) / 3.14159;
  float drawn = rimA > .999 ? 1. : (1. - smoothstep(rimA - .03, rimA + .004, top)) * step(.001, rimA), head = rimA > .999 ? 0. : step(.001, rimA) * exp(-sq((top - rimA) / .02));
  float ra = clamp(prof * (.88 + .12 * breath) * (.45 + .55 * beam) * drawn + prof * head * 1.6, 0., 1.);
  float3 rc = mix(float3(.62, .76, 1.), float3(.90, .93, 1.), dark); rc = mix(rc, tint, .52); rc = mix(rc, mix(float3(.86, .16, .20), float3(1., .27, .30), dark), .8 * hot); if (dark < .5) rc = mix(rc, tint * .86, .45);
  col = mix(col, rc, ra); col += mix(float3(.36, .40, .82), tint, .5) * exp(-sq((r - 1.05) / .09)) * beam * .30 * dark * drawn;
  if (apt > .01) {   // the marks of a lens round her ring, while she looks (First Light)
    float tk = ang / 6.28318 * 60., n = floor(tk + .5), lg = step(abs(n - 5. * floor(n / 5.)), .5), on = 1. - smoothstep(.04, .10, abs(fract(tk + .5) - .5)), bd = smoothstep(1.035, 1.037, r) * (1. - smoothstep(1.055 + .02 * lg, 1.057 + .02 * lg, r)); col = mix(col, float3(1.), on * bd * apt * (.45 + .55 * lg));
  }
  float dotR = mix(.040, .018, smoothstep(120., 320., R)), d12 = (1. - smoothstep(dotR, dotR + 2. * px, length(v - float2(0., -1.)))) * hot; col = mix(col, float3(1., .27, .30), d12);
  col += (fract(sin(dot(in.at.xy, float2(12.9898, 78.233))) * 43758.5453) - .5) / 255. * 1.5; return float4(col, 1.);
}
vertex Seen line_v(uint i [[vertex_id]], uint n [[instance_id]], const device Line *l [[buffer(0)]], constant float4 &k [[buffer(1)]]) {
  float2 q = float2(corners[i].x * .5 + .5, corners[i].y), a = l[n].ab.xy, b = l[n].ab.zw, d = b - a; float len = max(length(d), .001); float2 m = float2(-d.y, d.x) / len, p = mix(a, b, q.x) + m * q.y * (k.z + 1.);
  Seen o; o.at = float4(p.x / k.x * 2. - 1., 1. - p.y / k.y * 2., 0, 1); o.col = l[n].col; o.u = float2(q.y * (k.z + 1.), k.z); return o;
}
fragment float4 line_f(Seen in [[stage_in]]) { float a = in.col.a * (1. - smoothstep(in.u.y * .5, in.u.y * .5 + 1., abs(in.u.x))); return float4(in.col.rgb * a, 0.); }
vertex Seen point_v(uint i [[vertex_id]], uint n [[instance_id]], const device Point *l [[buffer(0)]], constant float4 &k [[buffer(1)]]) {
  float2 q = corners[i], p = l[n].ps.xy + q * l[n].ps.z; Seen o; o.at = float4(p.x / k.x * 2. - 1., 1. - p.y / k.y * 2., 0, 1); o.col = l[n].col; o.u = q; return o;
}
fragment float4 point_f(Seen in [[stage_in]]) { float r = length(in.u), k = exp(-r * r * 18.) * 1.15 + exp(-r * r * 4.) * .26; k *= 1. - smoothstep(.8, 1., r); return float4(in.col.rgb * in.col.a * k, 0.); }
"""

/// First Light's black hole (tiaBody.ts, HOLE_FS): light bent round a mass, and a thin hot disc. Its shadow is exactly the size of her ring. Traced small, and laid under her.
let holeShaders = """
#include <metal_stdlib>
using namespace metal;
struct Hole { float4 place, turn; };
struct Seen { float4 at [[position]]; float2 u; };
constant float2 corners[4] = { {-1,-1}, {1,-1}, {-1,1}, {1,1} };
constant float ROUT = 12.5;
inline float sq(float x) { return x * x; }
inline float h3(float3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
inline float n3(float3 p) { float3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + float3(1,0,0)), f.x), mix(h3(i + float3(0,1,0)), h3(i + float3(1,1,0)), f.x), f.y), mix(mix(h3(i + float3(0,0,1)), h3(i + float3(1,0,1)), f.x), mix(h3(i + float3(0,1,1)), h3(i + float3(1,1,1)), f.x), f.y), f.z); }
inline float rg(float3 p) { float a = 0., w = .55; for (int i = 0; i < 3; i++) { a += w * (1. - abs(n3(p) * 2. - 1.)); p = p * 2.1 + float3(1.7, 9.2, 3.1); w *= .5; } return a; }
inline float2 rt(float2 q, float a) { float s = sin(a), k = cos(a); return float2(k * q.x - s * q.y, s * q.x + k * q.y); }
static float3 disk(float3 hp, float rr, float3 v, float3 N, float RIN, float t, float pull) {
  float3 e1 = normalize(cross(N, float3(0., 0., 1.))), e2 = cross(N, e1); float2 q = float2(dot(hp, e1), dot(hp, e2)); float w = 2.2 * pow(rr, -1.5), ph = t * .42, ta = fract(ph), tb = fract(ph + .5);
  float n1 = rg(float3(rt(q, w * (ta - .5) * 22.) * .5, rr * 2.1)), n2 = rg(float3(rt(q, w * (tb - .5) * 22.) * .5 + 7.3, rr * 2.1)), nz = n1 * (1. - abs(ta - .5) * 2.) + n2 * (1. - abs(tb - .5) * 2.);
  float outer = mix(ROUT, RIN + .6, pull), band = smoothstep(RIN, RIN + .45, rr) * (1. - smoothstep(outer * .5, outer, rr)), temp = pow(RIN / rr, .75); float3 vd = normalize(cross(N, hp)); float be = .30 * sqrt(RIN / rr), dop = 1. / max(1. - be * dot(vd, -normalize(v)), .5);
  float lanes = .62 + .38 * sin(rr * 7. + nz * 9. + n1 * 4.), I = band * (.05 + 1.25 * nz * nz * lanes) * temp * temp * dop * dop * dop; float3 k = mix(float3(1., .50, .16), float3(1., .90, .74), clamp(temp * dop * .85 - .12, 0., 1.));
  return k * I * 1.15 + float3(1., .74, .44) * exp(-sq((rr - RIN - .12) / .15)) * .7 * dop;
}
vertex Seen hole_v(uint i [[vertex_id]]) { Seen o; o.at = float4(corners[i], 0, 1); o.u = float2(corners[i].x * .5 + .5, .5 - corners[i].y * .5); return o; }
/// `size`: points across one pixel of this small picture.
fragment float4 hole_f(Seen in [[stage_in]], constant Hole &h [[buffer(0)]], constant float &size [[buffer(1)]]) {
  float t = h.turn.x, tilt = h.turn.y, roll = h.turn.z, pull = h.turn.w, R = h.place.z, RIN = mix(2.6, 1.52, smoothstep(.45, 1., pull)); const float D = 30.; float s = 2.598 * sqrt(1. - 1. / D) / D, f = R / (s / sqrt(1. - s * s));
  float2 g = in.at.xy * size, p = rt(float2(g.x - h.place.x, h.place.y - g.y), roll); float3 v = normalize(float3(p / f, 1.)), q = float3(0., 0., -D), acc = float3(0.), N = normalize(float3(0., cos(tilt), -sin(tilt))); float tr = 1., b = dot(q, v), d2 = dot(q, q) - b * b;
  if (d2 < 17. * 17.) {
    q += v * max(0., -b - 17.5); float3 hv = cross(q, v); float h2 = dot(hv, hv);
    for (int i = 0; i < 64; i++) {
      float r2 = dot(q, q), r = sqrt(r2); if (r < 1.) break; if (r > 18.5 && dot(q, v) > 0.) break; float dt = clamp(.13 * r, .05, 2.2); v += -1.5 * h2 * q / (r2 * r2 * r) * dt; float3 n = q + v * dt; float s0 = dot(q, N), s1 = dot(n, N);
      if (s0 * s1 < 0.) { float3 hp = mix(q, n, s0 / (s0 - s1)); float rr = length(hp); if (rr > RIN && rr < ROUT) { float3 e = disk(hp, rr, v, N, RIN, t, pull); acc += tr * e; tr *= 1. - clamp(dot(e, float3(.3)), 0., .85); } }
      q = n;
    }
  }
  return float4(1. - exp(-acc * 1.25), 1.);
}
fragment float4 copy_f(Seen in [[stage_in]], texture2d<float> pic [[texture(0)]], constant float &gain [[buffer(0)]]) { constexpr sampler s(filter::linear, address::clamp_to_edge); return float4(pic.sample(s, in.u).rgb * gain, 0.); }
"""
