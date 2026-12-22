// v6.8.8.9 session 10 (Z1, Z2) — the page the Controls layout test opens in headless Chrome (tests/mounted-ui/
// v6889-s10-lane-u-controls-layout.ts, run by ./run.mjs): TIA › Abilities (the real TaiCapabilitiesWorkspace, which opens on
// Controls) with the app's own stylesheet, at the browser's full width. `controlsLayout.run()` measures Controls;
// `controlsLayout.mac()` opens This Mac by its tab and measures its cards. No launcher: LocAI's consent list answers an empty
// list and every other request 404, which the page treats as "not checked". Nothing is captured or sent.
import '../../../src/index.css';
import { createRoot } from 'react-dom/client';
import { TaiCapabilitiesWorkspace } from '../../../src/components/TaiCapabilitiesWorkspace';
import { TaiWorkspaceFrame } from '../../../src/components/TaiWorkspaceFrame';

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
globalThis.fetch = (async (url: RequestInfo | URL) => {
  const path = String(url).replace(/^\/launcher/, '');
  if (path === '/tai/native/consent') return json({ capabilities: [], log: [] });
  return json({}, 404);
}) as typeof fetch;

type Box = { left: number; top: number; right: number; bottom: number; width: number; height: number };
const boxOf = (e: Element | null): Box | null => { if (!e) return null; const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
const q = (sel: string) => document.querySelector(sel);
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
/** An element's content box: its border box less its padding and border. */
const contentOf = (e: Element | null): Box | null => {
  if (!e) return null; const b = boxOf(e)!, s = getComputedStyle(e), n = (v: string) => parseFloat(v) || 0;
  const left = b.left + n(s.paddingLeft) + n(s.borderLeftWidth), right = b.right - n(s.paddingRight) - n(s.borderRightWidth);
  const top = b.top + n(s.paddingTop) + n(s.borderTopWidth), bottom = b.bottom - n(s.paddingBottom) - n(s.borderBottomWidth);
  return { left, top, right, bottom, width: right - left, height: bottom - top };
};

/** Abilities › Overview, at the width the browser has now. */
async function run() {
  await wait(300);
  const root = q('[data-tai-controls]');
  const group = (g: string) => q(`[data-tai-controls-group="${g}"]`);
  const gridOf = (g: string) => group(g)?.querySelector(':scope > .ui-card-grid') ?? null;
  return {
    width: window.innerWidth, scrollWidth: document.documentElement.scrollWidth,
    rootClass: root?.className ?? null, root: boxOf(root), rootContent: contentOf(root),
    readouts: Array.from(document.querySelectorAll('[data-tai-controls] [data-tai-readout]')).map(e => ({ id: e.getAttribute('data-tai-readout'), box: boxOf(e) })),
    strip: boxOf(q('[data-tai-controls-readouts]')),
    groups: ['masters'].map(g => ({ id: g, box: boxOf(group(g)), grid: boxOf(gridOf(g)) })),
    masters: Array.from(document.querySelectorAll('[data-tai-controls-group="masters"] [data-tai-control-master]')).map(e => ({ id: e.getAttribute('data-tai-control-master'), box: boxOf(e) })),
    alwaysAsks: boxOf(q('[data-tai-always-asks]')),
  };
}
/** Abilities › Automations & Retention › Advanced: its card grid and the cards in it. */
async function mac() {
  (q('[role="tab"][data-tab="automations"]') as HTMLElement | null)?.click();
  await wait(300); (q('[data-tai-advanced-toggle]') as HTMLElement | null)?.click();
  const end = Date.now() + 20000;
  while (!q('[data-tai-ability-group="advanced"] [data-tai-mac-command-pills]')) { if (Date.now() > end) throw new Error('Advanced did not mount'); await wait(100); }
  await wait(300);
  const grid = q('[data-tai-ability-group="advanced"] > .ui-card-grid'), card = q('[data-tai-mac-command-pills]');
  const cards = grid ? Array.from(grid.children) : [];
  return {
    width: window.innerWidth, scrollWidth: document.documentElement.scrollWidth,
    grid: boxOf(grid), card: boxOf(card), inGrid: !!card && card.parentElement === grid, cardInCard: !!card?.parentElement?.closest('.ui-card'),
    cards: cards.map(c => ({ cls: c.className, mac: c.hasAttribute('data-tai-mac-command-pills'), box: boxOf(c) })),
  };
}
(window as unknown as { controlsLayout: unknown }).controlsLayout = { run, mac };
createRoot(document.getElementById('root')!).render(<main data-page style={{ padding: 24, boxSizing: 'border-box', background: 'var(--bg)' }}><TaiWorkspaceFrame area="tai-capabilities"><TaiCapabilitiesWorkspace /></TaiWorkspaceFrame></main>);
