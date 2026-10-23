/* ── The composer void, as ONE GLSL function shared by both lattice renderers (v6.8.5.3 Gate P) ─────────────────────
 *
 * The Surface Field (field.glsl.ts) and the TAI horizon (horizonShader.ts) both draw the honeycomb behind the composer;
 * whichever is on screen there owns the void. Both splice this exact source, and both receive the same cell-relative
 * envelope (voidLattice.ts cellRelativeVoid), so the bend, rim and fade are identical across the 0.78–1 handoff band:
 * no seam, no second canvas, context, pass or per-pixel JS.
 *
 * The bend: the sample point moves INWARD along the edge normal (toward the opening) by push × fall(d), with
 * fall = (1 − smoothstep(d / band))². The sampled distance s(d) = d − push·fall(d) has slope 1 + push·|fall′| ≥ 1, so the
 * cells COMPRESS as they near the lip and roll over it into the recess (foreshortening), and the mapping never folds.
 * (v6.8.5.2 sampled outward: slope < 1, cells stretched into rectangles at the edge.)
 *
 * Lighting from the owner's reference render: a neutral/cool reflected rim along the top and middle, warm (peach /
 * salmon in light, amber-pink in dark) concentrated at the pill's rounded ends, fading into the bent cells.
 */
export const VOID_GLSL = `
// V = centre xy, half size zw (CSS px). S = corner radius, band, push, amount. Returns the sample offset.
// rim: 1 at the lip → 0 at the band's edge. fade: lattice disappearing into the opening. warm: the pill's ends.
vec2 voidSample(vec2 p, vec4 V, vec4 S, out float rim, out float fade, out float warm) {
  rim = 0.0; fade = 1.0; warm = 0.0;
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
  float fall = 1.0 - t * t * (3.0 - 2.0 * t);
  fall *= fall;
  rim = fall * S.w;
  float enter = clamp(d / 3.0, 0.0, 1.0);
  fade = mix(1.0, enter * enter * (3.0 - 2.0 * enter), S.w);
  float run = max(V.z - V.w, 0.0);                       // half-length of the straight run between the rounded ends
  warm = smoothstep(run * 0.55, run + V.w * 0.7, abs(dp.x));
  return -n * (S.z * fall * S.w);
}
// Reference rim colours. dark 0..1.
vec3 voidRimColor(float warm, float dark) {
  vec3 cool = mix(vec3(0.70, 0.79, 0.99), vec3(0.47, 0.62, 0.95), dark);
  vec3 hot  = mix(vec3(1.00, 0.80, 0.74), vec3(0.98, 0.66, 0.66), dark);
  return mix(cool, hot, warm);
}
`;
