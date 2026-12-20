// ── scripts/tai-native/hands-walk.mjs (v6.8.8.9 session 7, Gate H1) — the place walk's bounds and its twin ──
//
// Cause (Ty's 12-18 hands-native-notes: ready `no-document`, places 0, walk 0 ms, with a note showing in Notes): a quick look
// (400 elements, depth 18) decided "no document" before the walk that finds places to type ran, and that walk went depth
// first, so a long list (the notes list) used up its budget before the note's text was reached.
//
// LocAI Senses' walk (Senses/HandsFront.swift handsTypingPlaces) goes level by level from the front window. "no-document" is
// said only after a whole walk (not cut short) met no text area and found no place; a walk cut short is `walk-out-of-time`.
// The bounds below are the Swift walk's (a test reads both); the stand-in LocAI Senses (fixture-senses.mjs) walks a made-up
// window with the same function, so it cannot answer what the real walk would not.

export const PLACES_WALK = Object.freeze({ maxElements: 1500, maxDepth: 24, maxMs: 1500, maxChildren: 500, placesMax: 9 });
const TYPING_ROLES = new Set(['AXTextArea', 'AXTextField']);

/** A made-up window's walk, level by level, as the Swift walk. A node: `{ role, subrole?, usable?, children? }` (`usable`
 *  stands for the Swift checks of a place: visible in the window, enabled, insertion settable, not a search field). `cost`
 *  is the ms one element takes to read (a stand-in for a slow app). Pure. */
export function placesWalk(root, { cost = 0 } = {}) {
  const out = { places: 0, visited: 0, ms: 0, cutShort: false, byTime: false, textAreas: 0 };
  let level = [root], depth = 0;
  walking: while (level.length && depth < PLACES_WALK.maxDepth) {
    const next = [];
    for (const e of level) {
      if (out.ms >= PLACES_WALK.maxMs) { out.cutShort = true; out.byTime = true; break walking; }
      if (out.visited >= PLACES_WALK.maxElements) { out.cutShort = true; break walking; }
      if (out.places > PLACES_WALK.placesMax) break walking;
      out.visited++; out.ms += cost;
      if (e.subrole === 'AXSecureTextField') continue;
      if (e.role === 'AXTextArea') out.textAreas++;
      if (TYPING_ROLES.has(e.role)) { if (e.usable !== false) out.places++; continue; }
      next.push(...(e.children ?? []).slice(0, PLACES_WALK.maxChildren));
    }
    level = next; depth++;
  }
  return { ...out, hasDocument: out.textAreas > 0 || out.places > 0 };
}
/** The readiness a walk decides when nothing has the focus: null (there is somewhere to type), `walk-out-of-time` (cut
 *  short before it met one) or `no-document` (a whole walk met none). Pure. */
export const walkReadiness = (w) => (w.hasDocument ? null : w.cutShort ? 'walk-out-of-time' : 'no-document');

/** Made-up windows for the stand-in (`--behave notes-rows`, `notes-empty`, `notes-huge`). */
const row = (i) => ({ role: 'AXRow', children: [{ role: 'AXCell', children: [{ role: 'AXStaticText' }, { role: 'AXStaticText' }] }] });
export function madeUpWindow(kind) {
  const list = (n) => ({ role: 'AXScrollArea', children: [{ role: 'AXOutline', children: Array.from({ length: n }, (_, i) => row(i)) }] });
  const note = { role: 'AXScrollArea', children: [{ role: 'AXTextArea' }] };
  if (kind === 'notes-rows') return { role: 'AXWindow', children: [{ role: 'AXSplitGroup', children: [list(600), note] }] };   // 600 list rows before the note
  if (kind === 'notes-empty') return { role: 'AXWindow', children: [{ role: 'AXSplitGroup', children: [list(40)] }] };
  if (kind === 'notes-huge') return { role: 'AXWindow', children: [{ role: 'AXSplitGroup', children: [{ role: 'AXGroup', children: Array.from({ length: 4 }, () => list(500)) }, { role: 'AXGroup', children: [{ role: 'AXGroup', children: [{ role: 'AXGroup', children: [note] }] }] }] }] };
  return null;
}
