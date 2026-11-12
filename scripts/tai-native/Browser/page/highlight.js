// LocAI Browser page script (v6.8.7.1 D4) — the body of an async function run in the "locai" content world.
// Arguments: observationId (string), ref (string), clear (boolean). Draws one ring (fixed position, pointer-events none)
// on the target of a current observation, after scrolling it into view, and returns its box. LocAI's ring is registered
// as its own node, so drawing it never counts as a page change. Nothing on the page is pressed or changed.
const L = window.__locai || (window.__locai = { domRevision: 0, observations: {}, order: [], ring: null, mine: new WeakSet() });
if (L.ring) { try { L.ring.remove(); } catch (e) {} L.ring = null; }
if (clear) return { cleared: true };
const o = L.observations[observationId];
if (!o) return { error: 'unknown-observation' };
const el = o.refs[ref];
if (!el || !el.isConnected) return { error: 'unknown-ref' };
try { el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); } catch (e) { try { el.scrollIntoView(); } catch (e2) {} }
const r = el.getBoundingClientRect ? el.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 };
const ring = document.createElement('div');
L.mine.add(ring);
ring.setAttribute('aria-hidden', 'true');
ring.style.cssText = `position:fixed;left:${Math.round(r.left) - 4}px;top:${Math.round(r.top) - 4}px;width:${Math.round(r.width) + 8}px;height:${Math.round(r.height) + 8}px;border:3px solid #7c5cff;border-radius:8px;box-shadow:0 0 0 4px rgba(124,92,255,.25);pointer-events:none;z-index:2147483647;`;
(document.body || document.documentElement).appendChild(ring);
L.ring = ring;
return { box: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }, domRevision: L.domRevision };
