// ── scripts/remote/sealed-lockdown.mjs (v6.8.8.14 session 2, Gate 0.1) — a sealed page can open no direct connection ──
//
// A finished result runs in a frame whose policy shuts the network (link-tickets.mjs RUN_HEADERS). WebRTC is not in that policy: neither Safari nor
// Chromium ships `webrtc 'block'` yet, and check 4 on Ty's iPhone found two addresses. So the page itself loses it. This script stands first in
// every sealed page, before anything of the result's:
//
//   1. The constructors that open a connection or another thread are gone for good (not writable, not configurable; using one is a SecurityError).
//   2. A page gets them back from any NEW window: a frame made of text (`srcdoc`), an `about:blank` one. The policy cannot forbid those (they are
//      not fetched), so no frame can be made: not by element, by markup, by a copy, or by the parser. What got in some other way is taken
//      out before its own script can run (a page of text loads in a later task than the one that put it there).
//   3. Markup goes through one gate where the browser has one (Trusted Types: Chromium, Safari 26 and later), which also stops
//      `javascript:` addresses from replacing the page; and through these wrappers everywhere.
//
// It keeps its own copies of what it calls, so a page that changes `String.prototype` changes nothing here. No Node import: LocAI's own preview
// uses it too (src/utils/interactiveArtifact.ts).

/** Gone from a sealed page. */
export const SEALED_OFF = Object.freeze(['RTCPeerConnection', 'webkitRTCPeerConnection', 'mozRTCPeerConnection', 'RTCDataChannel', 'RTCSessionDescription', 'RTCIceCandidate', 'WebSocket', 'WebSocketStream', 'WebTransport', 'EventSource', 'Worker', 'SharedWorker', 'XSLTProcessor']);
/** Elements that hold another page. */
export const FRAME_TAGS = Object.freeze(['iframe', 'frame', 'frameset', 'object', 'embed', 'portal', 'fencedframe']);

/* Runs in the sealed page. Written as a function so it is checked like any code; sent as its text. It may use nothing from outside itself. */
function lockdown(OFF, FRAMES) {
  'use strict';
  const W = globalThis, D = document, define = Object.defineProperty, descriptor = Object.getOwnPropertyDescriptor, protoOf = Object.getPrototypeOf, apply = Reflect.apply;
  const own = (f) => Function.prototype.call.bind(f), text = String, lower = own(text.prototype.toLowerCase), has = own(text.prototype.includes), list = own(Array.prototype.includes), cut = own(text.prototype.slice), lastOf = own(text.prototype.lastIndexOf), Err = DOMException;
  const no = (what) => { throw new Err('A sealed page may not use ' + what + '.', 'SecurityError'); };
  const fixed = (o, k, d) => { try { define(o, k, { ...d, configurable: false }); return true; } catch { return false; } };

  for (const k of OFF) {
    const gone = { [k]: function () { no(k); } }[k];
    try { delete W[k]; } catch { /* fixed below */ }
    for (let o = W; o; o = protoOf(o)) if (descriptor(o, k)) fixed(o, k, { value: gone, writable: false, enumerable: false });
    fixed(W, k, { value: gone, writable: false, enumerable: false });
  }

  const frame = (tag) => { const t = lower(tag); return list(FRAMES, has(t, ':') ? cut(t, lastOf(t, ':') + 1) : t); };
  const MARKUP = [...FRAMES.map((t) => '<' + t), 'shadowrootmode'];
  const holds = (html) => { const h = lower(html); for (let i = 0; i < MARKUP.length; i++) if (has(h, MARKUP[i])) return true; return false; };
  const clean = (html) => { const h = text(html); if (holds(h)) no('a frame'); return h; };
  /** XML names a frame with a prefix of its own. */
  const cleanXml = (xml) => { const h = clean(xml), l = lower(h); for (let i = 0; i < FRAMES.length; i++) if (has(l, ':' + FRAMES[i])) no('a frame'); return h; };

  // Markup, wherever it can be handed over.
  const wrapCall = (o, k, at, by = clean) => { const d = o && descriptor(o, k), f = d && d.value; if (typeof f === 'function') fixed(o, k, { writable: false, enumerable: d.enumerable, value: { [k](...a) { if (a.length > at) a[at] = by(a[at]); return apply(f, this, a); } }[k] }); };
  const wrapSet = (o, k) => { const d = o && descriptor(o, k); if (d && d.set) fixed(o, k, { enumerable: d.enumerable, get: d.get, set(v) { apply(d.set, this, [v === null ? '' : clean(v)]); } }); };
  for (const o of [Element.prototype, W.ShadowRoot && ShadowRoot.prototype, HTMLElement.prototype]) { wrapSet(o, 'innerHTML'); wrapSet(o, 'outerHTML'); wrapCall(o, 'setHTMLUnsafe', 0); wrapCall(o, 'setHTML', 0); }
  wrapCall(Element.prototype, 'insertAdjacentHTML', 1); wrapCall(Range.prototype, 'createContextualFragment', 0); wrapCall(W.DOMParser && DOMParser.prototype, 'parseFromString', 0, cleanXml); wrapCall(Document, 'parseHTMLUnsafe', 0); wrapCall(Document, 'parseHTML', 0);
  // Text written into the page while it is read can be handed over in halves, so it cannot be judged: not at all.
  for (const o of [Document.prototype, W.HTMLDocument && HTMLDocument.prototype]) for (const k of ['write', 'writeln', 'open']) if (o) fixed(o, k, { value: { [k]() { no('document.' + k); } }[k], writable: false, enumerable: true });
  // Elements by name, and copies of one that would have had to exist.
  for (const [k, at] of [['createElement', 0], ['createElementNS', 1]]) { const f = Document.prototype[k]; fixed(Document.prototype, k, { writable: false, enumerable: true, value: { [k](...a) { a[at] = text(a[at]); if (frame(a[at])) no('a frame'); return apply(f, this, a); } }[k] }); }

  // No frame's window can be reached, should one ever stand.
  for (const C of ['HTMLIFrameElement', 'HTMLFrameElement', 'HTMLObjectElement', 'HTMLEmbedElement']) { const P = W[C] && W[C].prototype; if (!P) continue; for (const k of ['contentWindow', 'contentDocument']) fixed(P, k, { get() { return null; }, enumerable: true }); for (const k of ['src', 'srcdoc', 'data']) if (descriptor(P, k)) fixed(P, k, { get() { return ''; }, set() { no('a frame'); }, enumerable: true }); if (descriptor(P, 'getSVGDocument')) fixed(P, 'getSVGDocument', { value() { return null; }, writable: false }); fixed(W, C, { value: W[C], writable: false, enumerable: false }); }

  // The last net: whatever put one in, it is out again before its page is read.
  const q = own(Element.prototype.querySelectorAll), out = own(Element.prototype.remove), nameOf = own(descriptor(Element.prototype, 'localName').get), recordAdded = own(descriptor(MutationRecord.prototype, 'addedNodes').get), WHICH = FRAMES.join(',');
  const sweep = (n) => { let name; try { name = nameOf(n); } catch { return; /* words, not an element */ } if (frame(name)) { out(n); return; } const all = q(n, WHICH); for (let i = all.length - 1; i >= 0; i--) out(all[i]); };
  const seen = (rs) => { for (let i = 0; i < rs.length; i++) { const a = recordAdded(rs[i]); for (let k = 0; k < a.length; k++) sweep(a[k]); } };
  const Watch = MutationObserver, watch = own(MutationObserver.prototype.observe), all = { childList: true, subtree: true }, watchers = [];
  const look = (root) => { const w = new Watch(seen); watch(w, root, all); watchers.push(w); };
  look(D);
  const attach = Element.prototype.attachShadow;
  if (attach) fixed(Element.prototype, 'attachShadow', { writable: false, enumerable: true, value: { attachShadow(o) { const r = apply(attach, this, [o]); look(r); return r; } }.attachShadow });

  // Where the browser asks one policy about every piece of markup and script, that policy is this one, and there is no second.
  try {
    if (W.trustedTypes && W.trustedTypes.createPolicy) {
      W.trustedTypes.createPolicy('default', { createHTML: (s) => { const h = text(s); return holds(h) ? null : h; }, createScript: (s, _type, sink) => (has(lower(text(sink)), 'location') ? null : text(s)), createScriptURL: () => null });
      try { delete W.trustedTypes; } catch { /* its own prototype holds it */ }
      for (let o = W; o; o = protoOf(o)) if (descriptor(o, 'trustedTypes')) fixed(o, 'trustedTypes', { value: undefined, writable: false, enumerable: false });
    }
  } catch { /* a page that has its own policies already is read by the wrappers above */ }
}

export const LOCKDOWN_SCRIPT = `<script data-locai-sealed="">(${lockdown.toString()})(${JSON.stringify(SEALED_OFF)},${JSON.stringify(FRAME_TAGS)})</script>`;
const FIRST = `<!doctype html>${LOCKDOWN_SCRIPT}`;
const NAMED = new RegExp(`<(/?)(${FRAME_TAGS.join('|')})(?=[\\s/>])`, 'gi');

/** A page with the lockdown first in it. Frames written into its markup become elements that do nothing, and a closed shadow tree in it an open
 *  attribute, so the parser makes none before the lockdown could see it. Sealed once: a page that already begins so is given back as it is. */
export function sealPage(html) {
  const page = String(html ?? '');
  if (page.startsWith(FIRST)) return page;
  return FIRST + page.replace(/^[\s\uFEFF]*<!doctype[^>]*>/i, '').replace(NAMED, '<$1x-no-$2').replace(/shadowrootmode/gi, 'data-no-shadow');
}
