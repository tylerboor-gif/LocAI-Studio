/* ── The field shader (v5.0) ──────────────────────────────────────────────────
 *
 * GLSL ES 3.00, as template strings. No loader plugin, no build-step change,
 * nothing new in `package.json` — `tsc -b && vite build` stays the gate exactly
 * as it was.
 *
 * WHY A SHADER AND NOT ELEMENTS. The v4.x honeycomb is one `<path>` inside one
 * `<pattern>`, painted onto one `<rect>`. It has no per-tile identity, so there
 * has never been anything to swirl, subdivide or ripple — which is why every
 * previous attempt to make it react ended in CSS that could not reach.
 *
 * The naive fix is one DOM node per hexagon: about 420 visible at 1440×900, and
 * ~1,100 for a full-bleed field with the overscan a warp needs. Transforming
 * 1,100 nodes on `pointermove` is precisely the pattern ARCHITECTURE's
 * performance budget forbids, and it is what stuttered in the prototype.
 *
 * A distance field has no such cost, because it never enumerates anything. The
 * lattice is evaluated analytically at each pixel: `mod` into a cell, measure
 * to the nearest edge, draw. ELEVEN HUNDRED TILES AND ELEVEN THOUSAND COST
 * EXACTLY THE SAME, and every effect below is a domain warp — a transform of
 * the sample coordinate BEFORE the lattice lookup, so swirl, subdivision and
 * ripple are arithmetic rather than animation.
 *
 * THE FOUR BEHAVIOURS, and where each one lives:
 *   swirl      `warpAndPulse`, the rotation block — angle falls off with radius
 *   expand     the same block — a radial scale, driven by dwell
 *   multiply   `main`, the second lattice at 2× frequency, cross-faded by pool
 *   ripple     `warpAndPulse`, the impulse loop — a gaussian ring at the
 *              wavefront, displacing outward AND brightening as it passes
 *
 * COORDINATE SPACE. Everything is CSS pixels with a TOP-LEFT origin, so pointer
 * and impulse coordinates arrive from the DOM needing no conversion. `main`
 * flips `gl_FragCoord.y` once, at the top, and nothing downstream has to think
 * about it again. Getting this wrong makes the cursor light track a mirror
 * image of the pointer, which is a very confusing bug to look at.
 */

export const VERT = `#version 300 es
// Full-screen triangle from gl_VertexID. No buffers, no attributes, no VBO to
// allocate or bind — three vertices generated arithmetically. A quad would
// need two triangles and a seam down the diagonal where derivatives disagree.
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const FRAG = `#version 300 es
precision highp float;

out vec4 fragColor;

uniform vec2  u_res;          // drawing-buffer size in CSS px
uniform float u_time;         // seconds
uniform vec2  u_pointer;      // CSS px, top-left origin
uniform float u_pointerActive;
uniform float u_speed;        // 0..1, normalised pointer speed
uniform float u_dwell;        // 0..1, how long the pointer has been still
uniform vec4  u_impulses[8];  // xy = origin, z = age (s), w = kind + strength
uniform int   u_impulseCount;
uniform vec3  u_ink;          // lattice line colour (theme-aware)
uniform vec3  u_tint1;        // space palette
uniform vec3  u_tint2;
uniform vec3  u_tint3;
uniform float u_strength;     // master intensity, 0 turns the field off
uniform float u_cell;         // lattice cell size, CSS px
uniform float u_reveal;       // 0..1 entry fade
uniform float u_dpr;          // device pixels per CSS pixel
uniform float u_ambient;      // 0 = still until touched, 1 = alive on its own
uniform vec4  u_void;         // v6.8.5.2: the composer opening — centre xy, half size zw (CSS px)
uniform vec4  u_voidShape;    // corner radius, band (px beyond the edge), push (max px), amount 0..1

const float SQRT3 = 1.7320508075688772;

// Hex metric: distance from a cell centre, reaching 0.5 at the flat edge.
float hexDist(vec2 p) {
  p = abs(p);
  return max(dot(p, vec2(0.5, SQRT3 * 0.5)), p.x);
}

// Nearest hexagon in a unit lattice. Returns distance to the cell EDGE:
// 0.5 at the centre, 0.0 exactly on the boundary.
//
// The two candidate lattices (offset by half a cell) and picking the closer of
// the two is the standard construction — a hex grid is two interleaved
// rectangular grids, and dot(a,a) < dot(b,b) chooses between them without a
// branch that could diverge across a warp.
float hexEdge(vec2 uv, out vec2 id) {
  vec2 r = vec2(1.0, SQRT3);
  vec2 h = r * 0.5;
  vec2 a = mod(uv, r) - h;
  vec2 b = mod(uv - h, r) - h;
  vec2 gv = dot(a, a) < dot(b, b) ? a : b;
  id = uv - gv;
  return 0.5 - hexDist(gv);
}

/**
 * The domain warp, and the brightness the same events contribute.
 *
 * Displacement and glow are computed together because they share every
 * expensive term — the distance to each impulse, its wavefront position and its
 * decay envelope. Splitting them into two loops would double the cost to
 * produce two halves of one effect.
 */
float voidRim = 0.0;   // set by warpAndPulse: 1 at the opening's edge, 0 beyond the band (lights the bent cells)
float voidFade = 1.0;  // nearest bent cells lose intensity as they disappear behind the opaque lip

vec2 warpAndPulse(vec2 p, out float pulse) {
  vec2 q = p;
  pulse = 0.0;

  /* THE VOID (v6.8.5.2) — the composer is an opening in the surface, and the lattice bends into it.
     Signed distance to the composer's rounded rectangle, measured on the UNWARPED pixel so the opening never moves with
     the cursor. Within the band beyond its edge the sample point is pushed OUTWARD along the edge normal: cells near the
     rim are drawn from farther out, so the honeycomb appears pulled down into the opening. The falloff is a squared
     smoothstep: full push at the edge, zero push WITH ZERO SLOPE at the band's outer edge, so there is no seam. Inside
     the opening (d < 0) the push stays at its edge value and the opaque composer covers it: no singularity is visible.
     One distance evaluation per fragment near the opening, skipped entirely when no composer is open. */
  vec2 dp = p - u_void.xy;
  // Only fragments inside the opening's box grown by the band do any of this: the rest of the screen pays one compare.
  if (u_voidShape.w > 0.001 && all(lessThan(abs(dp), u_void.zw + u_voidShape.y))) {
    vec2 qv = abs(dp) - (u_void.zw - u_voidShape.x);
    float d = length(max(qv, 0.0)) + min(max(qv.x, qv.y), 0.0) - u_voidShape.x;
    // The push DIRECTION turns around a softer corner (at least half the band) than the drawn one, so the lattice is
    // not sheared through a 90 degree turn inside a 22 px radius. Continuous everywhere outside the opening.
    float rn = max(u_voidShape.x, u_voidShape.y * 0.5);
    vec2 qn = abs(dp) - max(u_void.zw - rn, vec2(0.0));
    vec2 n = (qn.x > 0.0 && qn.y > 0.0) ? normalize(qn) : (qn.x > qn.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0));
    n *= vec2(dp.x < 0.0 ? -1.0 : 1.0, dp.y < 0.0 ? -1.0 : 1.0);
    float t = clamp(d / max(u_voidShape.y, 1.0), 0.0, 1.0);
    float fall = 1.0 - t * t * (3.0 - 2.0 * t);
    fall *= fall;
    q += n * (u_voidShape.z * fall * u_voidShape.w);
    voidRim = fall * u_voidShape.w;
    float enter = clamp(d / 3.0, 0.0, 1.0);
    voidFade = mix(1.0, enter * enter * (3.0 - 2.0 * enter), u_voidShape.w);
  }

  if (u_pointerActive > 0.5) {
    vec2 d = q - u_pointer;
    float r = length(d);

    // A fast cursor drags a wider wake than a slow one. This is the single
    // detail that makes the surface feel like a material rather than a mask:
    // it responds to HOW you move, not only to where you are.
    float radius = 210.0 + u_speed * 280.0;
    float fall = exp(-r / radius);

    // SWIRL — rotate about the pointer by an angle that dies with distance.
    float ang = fall * (0.42 + u_speed * 0.85);
    float s = sin(ang), c = cos(ang);
    d = mat2(c, -s, s, c) * d;

    // EXPAND / CONTRACT — a radial scale on the same falloff. Holding still
    // lets it breathe: dwell fades the oscillation in, so stillness becomes a
    // state the surface acknowledges rather than an absence of input.
    float breath = sin(u_time * 1.45) * 0.5 + 0.5;
    float amount = 0.20 + 0.17 * breath * u_dwell;
    q = u_pointer + d * (1.0 - fall * amount);
  }

  /* AMBIENT DRIFT — Welcome only, and deliberately so.
     Everywhere else the field is still until you approach it, because a
     surface that moves on its own while you are trying to read a transcript or
     judge an image is competing with the thing you came for. Welcome is the
     front door: a headline, seven doors, the archive. Nothing here needs
     concentration. It can afford to breathe, and as of v5.2.0 it is supposed
     to be OBVIOUS about it — the previous values (t*0.05, 26px) were a
     whisper against the cursor spotlight, which is why Welcome looked still.

     u_ambient is 0 on every other screen (--sf-ambient is only set under
     [data-welcome=on]). Changing the mapping here cannot move Chat or
     Gallery. A slow domain drift rather than a scroll or a fade — the
     lattice appears to settle and shift like something under water, and
     because it is a warp of the sample coordinate it costs the same as
     not doing it. */
  if (u_ambient > 0.0) {
    float t = u_time * 0.14;
    q += vec2(sin(t * 1.7 + q.y * 0.0045), cos(t * 1.3 + q.x * 0.0041)) * 52.0 * u_ambient;
  }

  for (int i = 0; i < 8; i++) {
    if (i >= u_impulseCount) break;
    vec4 im = u_impulses[i];
    float age = im.z;
    float kind = floor(im.w);
    float strength = fract(im.w);

    // A tap is quick and tight. A route change is faster and broader, so it
    // reads as the app moving rather than as something being pressed. A
    // completion is slow and soft — an exhale, not a knock.
    float speed = kind < 0.5 ? 780.0 : (kind < 1.5 ? 1180.0 : 560.0);
    float width = kind < 0.5 ? 52.0  : (kind < 1.5 ? 86.0   : 104.0);
    float life  = kind < 0.5 ? 2.9   : (kind < 1.5 ? 2.2    : 2.0);

    vec2 d = q - im.xy;
    float r = length(d) + 1e-4;

    // Gaussian ring travelling outward at the wavefront, rather than a
    // sine over the whole plane: a wave that never ends looks like water,
    // and this is a solid being struck.
    float front = speed * age;
    float x = (r - front) / width;
    float band = exp(-x * x);
    float decay = exp(-age * life);
    float amp = strength * band * decay;

    q += (d / r) * amp * 17.0;
    pulse += amp;
  }
  return q;
}

void main() {
  // To CSS pixels, top-left origin, so pointer maths needs no conversion.
  //
  // ⚠️ THE /u_dpr IS LOAD-BEARING AND WAS MISSING IN THE FIRST v5.0 BUILD.
  // gl_FragCoord is in DRAWING-BUFFER pixels; u_res, u_pointer and every
  // impulse are in CSS pixels. On a 1x display the two are identical and
  // everything looks right, which is exactly why it survived review. At the
  // 1.5x cap the lattice renders 1.5x too small, the cursor pool sits at 2/3
  // of the distance to the pointer, and the vertical flip goes negative over
  // the lower half of the screen — so the light tracks a point that is not
  // the cursor. Convert once, here, and nothing downstream has to know.
  vec2 px = vec2(gl_FragCoord.x, u_res.y * u_dpr - gl_FragCoord.y) / u_dpr;

  float pulse;
  vec2 warped = warpAndPulse(px, pulse);
  vec2 uv = warped / u_cell;

  // Pool of light around the pointer. Also the cross-fade weight for the
  // second lattice below, so the subdivision arrives exactly where the light
  // does and the two never disagree about where "near the cursor" is.
  float pool = 0.0;
  if (u_pointerActive > 0.5) {
    float r = length(px - u_pointer);
    pool = exp(-r / (240.0 + u_speed * 230.0));
  }

  vec2 id;
  float e = hexEdge(uv, id);
  float aa = fwidth(e) + 0.0015;
  float lw = 0.055;
  float line = 1.0 - smoothstep(lw - aa, lw + aa, e);

  // MULTIPLY — a second lattice at double frequency, faded in under the
  // cursor. The cells appear to subdivide as you approach rather than simply
  // brighten, which is the difference between a surface that is lit and one
  // that is responding.
  vec2 id2;
  float e2 = hexEdge(uv * 2.0, id2);
  float aa2 = fwidth(e2) + 0.0015;
  float line2 = 1.0 - smoothstep(lw * 1.35 - aa2, lw * 1.35 + aa2, e2);
  // Welcome (u_ambient > 0) keeps a standing subdivision so the lattice is
  // visibly alive before you touch it. Everywhere else ambient is 0 and this
  // collapses to pool — the original "subdivide under the cursor" rule.
  float near = pool + u_ambient * (0.24 + 0.14 * sin(u_time * 0.65 + (px.x + px.y) * 0.002));
  line = max(line, line2 * near * 0.8);

  // Palette across the viewport, so the field is never one flat colour and the
  // provider spaces stay distinguishable at a glance.
  vec2 n = px / u_res;
  vec3 wash = mix(u_tint1, u_tint2, smoothstep(0.0, 1.0, n.x));
  wash = mix(wash, u_tint3, smoothstep(0.30, 1.0, n.y) * 0.5);

  // Ink where the field is at rest; the space's own colour where it is
  // excited. The lattice tells you which space you are in without a label.
  // Ink at rest, the space's own colour where it is excited. Weighted toward
  // ink at rest so the quiet lattice stays neutral and does not haze the page
  // with a tint.
  vec3 col = mix(u_ink, wash, clamp(0.12 + u_ambient * 0.24 + pool * 0.95 + pulse * 1.1, 0.0, 1.0));
  col = mix(col, vec3(0.78, 0.85, 0.96), voidRim * 0.7); // narrow neutral/cool reflection, independent of provider wash

  /* ⚠️ THE RESTING VALUE IS THE WHOLE DESIGN, and the first v5.0 build got it
     badly wrong at 0.34. A constant third of full intensity everywhere is not
     an ambient surface, it is WALLPAPER: the lattice reads as a heavy static
     texture, it fights every piece of text sitting on it, and because it looks
     the same whether you are moving or not, the reactive part — which is the
     entire point — becomes invisible against its own background.

     Ty's spec was "still by default, alive on proximity". Still has to mean
     ALMOST NOT THERE. At 0.055 the lattice is a whisper you notice only as
     texture in the corner of your eye; the pool and the ripple then have room
     to be genuinely dramatic, because they are rising out of nothing instead
     of adding a third to a value that was already loud. Overt on response,
     silent at rest — that is what makes it read as a material rather than a
     wallpaper. */
  // A slow diagonal swell, so the ambient lattice is never uniformly bright:
  // the light appears to move THROUGH the field rather than pulse in place.
  float amb = u_ambient * (0.22 + 0.14 * sin(u_time * 0.55 + (px.x + px.y) * 0.0016));
  // The bent cells around the void catch a little light, so the deformation reads at rest (whisper-quiet elsewhere).
  float intensity = 0.055 + amb + pool * 1.55 + pulse * 2.4 + voidRim * 0.42;
  float a = clamp(line * intensity, 0.0, 1.0) * u_strength * u_reveal * voidFade;

  // Premultiplied: the context is created with the default
  // 'premultipliedAlpha: true', and straight alpha there produces dark fringes
  // wherever the lattice fades out — which on a 1px line is the whole line.
  fragColor = vec4(col * a, a);
}
`;
