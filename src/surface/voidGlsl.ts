/* ── The composer void, as ONE GLSL function shared by both lattice renderers (v6.8.5.3 Gate P) ─────────────────────
 *
 * The Surface Field (field.glsl.ts) and the TAI horizon (horizonShader.ts) both draw the honeycomb behind the composer;
 * whichever is on screen there owns the void. Both splice this exact source, and both receive the same cell-relative
 * envelope (voidLattice.ts cellRelativeVoid), so the bend, rim and fade are identical across the 0.78–1 handoff band:
 * no seam, no second canvas, context, pass or per-pixel JS.
 *
 * The bend (Gate P sign-off: the hexes FALL INWARD): the sample point moves OUTWARD along the edge normal by
 * push × pull(t), t = d / band, pull(t) = (1 − t)²(1 + 4t). The ring of lattice nearest the lip has already slipped over
 * the edge into the opening (pull(0) = 1), the cells just outside it are drawn toward the hole and compress against the
 * lip (s′ = 1 + push·pull′/band > 1 near the lip), and the pull eases to nothing — zero value and zero slope — at the
 * band's edge. Push is kept to ≈ 0.4 cell so the outer slope stays mild (s′ ≥ 0.66): no stretched rectangles, no fold.
 * (Gate P review used an inward sample, s = d − push·fall, which compressed the cells but pushed them AWAY from the hole.)
 * Lighting (Gate P review — a hole under a surface lit from above): the top inner wall is in shadow, so the TOP cells stay
 * plain; light lands on the bottom lip and the rounded ends, cool-white at the centre and warm (peach in light, amber-pink
 * in dark) at the ends. Lines fade to zero over the last third of the band, so the lattice descends into the opening.
 */
export const VOID_GLSL = `
// V = centre xy, half size zw (CSS px). S = corner radius, band, push, amount. Returns the sample offset.
// bend: 1 at the lip → 0 at the band's edge (all sides). rim: the lit part of it. fade: lattice descending into the
// opening. warm: the pill's ends.
vec2 voidSample(vec2 p, vec4 V, vec4 S, out float bend, out float rim, out float fade, out float warm) {
  bend = 0.0; rim = 0.0; fade = 1.0; warm = 0.0;
  vec2 dp = p - V.xy;
  if (S.w <= 0.001 || any(greaterThanEqual(abs(dp), V.zw + S.y))) return vec2(0.0);
  vec2 qv = abs(dp) - (V.zw - S.x);
  float d = length(max(qv, 0.0)) + min(max(qv.x, qv.y), 0.0) - S.x;
  // Push direction turns around a softer corner (at least half the band) so the lattice is never sheared 90° at once.
  float rn = max(S.x, S.y * 0.5);
  vec2 qn = abs(dp) - max(V.zw - rn, vec2(0.0));
  vec2 n = (qn.x > 0.0 && qn.y > 0.0) ? normalize(qn) : (qn.x > qn.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0));
  n *= vec2(dp.x < 0.0 ? -1.0 : 1.0, dp.y < 0.0 ? -1.0 : 1.0);
  float t = clamp(d / max(S.y, 1.0), 0.0, 1.0);
  float fall = (1.0 - t) * (1.0 - t) * (1.0 - t);
  bend = fall * S.w;                                       // geometry: the whole perimeter
  float run = max(V.z - V.w, 0.0);                       // half-length of the straight run between the rounded ends
  warm = smoothstep(run * 0.55, run + V.w * 0.7, abs(dp.x));
  // Light from above: bottom lip and the ends catch it; the top run stays in the wall's shadow.
  float lit = max(smoothstep(-0.25, 0.65, dp.y / max(V.w, 1.0)), warm);
  rim = bend * lit;
  float enter = smoothstep(0.0, 0.33, t);
  fade = mix(1.0, enter, S.w);
  float pull = (1.0 - t) * (1.0 - t) * (1.0 + 4.0 * t);
  return n * (S.z * pull * S.w);
}
// v6.8.5.3 D2 (owner) — both openings: the composer and the Mini orb (a circle at its photon ring). They never overlap
// (the Mini treats composers as hard obstacles), so offsets add and the strongest bend/rim/fade wins.
vec2 voidSample2(vec2 p, vec4 V, vec4 S, vec4 V2, vec4 S2, out float bend, out float rim, out float fade, out float warm) {
  float b2, r2, f2, w2;
  vec2 o = voidSample(p, V, S, bend, rim, fade, warm) + voidSample(p, V2, S2, b2, r2, f2, w2);
  if (b2 > bend) { warm = w2; }
  bend = max(bend, b2); rim = max(rim, r2); fade = min(fade, f2);
  return o;
}
// Reference rim colours. dark 0..1.
vec3 voidRimColor(float warm, float dark) {
  vec3 cool = mix(vec3(0.70, 0.79, 0.99), vec3(0.47, 0.62, 0.95), dark);
  vec3 hot  = mix(vec3(1.00, 0.80, 0.74), vec3(0.98, 0.66, 0.66), dark);
  return mix(cool, hot, warm);
}
`;
