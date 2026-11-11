// LocAI Browser page script (v6.8.7.1 D2) — installed at document start in the isolated "locai" content world.
// Page scripts cannot see or change anything here. Keeps one revision counter that any structural DOM change bumps, so
// an observation taken before the change is stale. LocAI's own highlight ring (registered in L.mine) never counts.
(() => {
  if (window.__locai) return;
  const L = window.__locai = { domRevision: 0, observations: {}, order: [], ring: null, mine: new WeakSet() };
  const ours = (n) => { for (let p = n; p; p = p.parentNode) if (L.mine.has(p)) return true; return false; };
  const counts = (r) => {
    if (ours(r.target)) return false;
    const nodes = [...(r.addedNodes || []), ...(r.removedNodes || [])];
    return !(r.type === 'childList' && nodes.length && nodes.every(n => L.mine.has(n)));
  };
  const start = () => {
    try {
      new MutationObserver((records) => { if (records.some(counts)) L.domRevision++; })
        .observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true,
          attributeFilter: ['href', 'disabled', 'hidden', 'aria-hidden', 'value', 'type', 'name', 'action', 'method', 'role'] });
    } catch (e) { L.observerError = String((e && e.message) || e); }
  };
  if (document.documentElement) start(); else document.addEventListener('DOMContentLoaded', start, { once: true });
})();
