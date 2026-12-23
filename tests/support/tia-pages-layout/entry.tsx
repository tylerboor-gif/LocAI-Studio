// v6.8.8.11 Gate Z.0 — the page tests/mounted-ui/v68811-s5-layout.tsx opens in headless Chrome (./run.mjs): TIA's real Abilities,
// Memory, Today and Check-up with the app's own stylesheet. The padding round them stands for the app's sidebar and gutters (310 px),
// so a 1500 px window gives a page of about 1190, as in the app. A stand-in launcher answers the memory list with made-up memories;
// every other request answers 404. Nothing is captured or sent.
import '../../../src/index.css';
import { createRoot } from 'react-dom/client';
import { TaiCapabilitiesView } from '../../../src/components/TaiCapabilitiesView';
import { TaiWorkspaceFrame } from '../../../src/components/TaiWorkspaceFrame';
import { TaiMemoryPanel } from '../../../src/components/TaiMemoryPanel';
import { TaiToday } from '../../../src/components/TaiToday';
import { TiaCheckup } from '../../../src/pages/TiaCheckup';

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
const memory = (i: number) => ({ id: `m${i}`, text: `Made-up memory ${i}: ${'long enough to wrap onto a second line. '.repeat(3)}`, kind: 'fact', source: 'owner', sourceRefs: [], createdAt: 1_700_000_000_000 - i, updatedAt: 1_700_000_000_000 - i, labels: ['studio'] });
globalThis.fetch = (async (url: RequestInfo | URL) => {
  const path = String(url).replace(/^\/launcher/, '');
  if (path === '/tai/memory/status') return json({ manifest: {}, memories: 4, bySource: {}, vectors: {}, pending: 0, path: '/made-up', journal: '', embedderAvailable: false });
  if (path.startsWith('/tai/memory/list')) return json({ memories: [1, 2, 3, 4].map(memory) });
  return json({}, 404);
}) as typeof fetch;

const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const until = async (ok: () => boolean, what: string) => { const end = Date.now() + 15_000; while (!ok()) { if (Date.now() > end) throw new Error(`${what} did not show`); await wait(30); } };
const shown = (e: Element | null) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
const widthOf = (s: string) => document.querySelector(s)?.getBoundingClientRect().width ?? 0;
/** How many columns the visible ones of these stand in: their distinct left edges. */
const columns = (els: Array<Element | null>) => new Set(els.filter(shown).map(e => Math.round(e!.getBoundingClientRect().left))).size;
const PARTS = ['.tmem-side', '.tmem-pane', '.tmem-brief'];
const part = (s: string) => document.querySelector(`.tmem-split > ${s}`);
const memoryNow = () => ({ columns: columns(PARTS.map(part)), visible: PARTS.filter(s => shown(part(s))), toggle: shown(document.querySelector('[data-tai-briefing-toggle]')) });

async function run() {
  await until(() => !!document.querySelector('[data-tai-memory-inspector]') && !!document.querySelector('[data-tai-today-brains]') && !!document.querySelector('[data-ins-check-run]') && !!document.querySelector('[data-tai-capability]'), 'the four pages');
  const before = memoryNow();
  const toggle = document.querySelector<HTMLElement>('[data-tai-briefing-toggle]')!;
  let pressed: ReturnType<typeof memoryNow> | null = null;
  if (shown(toggle)) { toggle.click(); await wait(50); pressed = memoryNow(); toggle.click(); await wait(50); }
  const pages = Object.fromEntries([['abilities', '[data-tai-workspace="tai-capabilities"]', '[data-tai-capabilities]'], ['memory', '[data-tai-workspace="tai-memory"]', '[data-tai-memory]'],
    ['today', '[data-tai-workspace="tai-today"]', '.tai-today'], ['checkup', '.ins-lens', '.ins-lens > .ins-grid']].map(([k, page, body]) => {
    const p = document.querySelector<HTMLElement>(page!)!;
    return [k, { page: widthOf(page!), body: widthOf(body!), overflow: p.scrollWidth - p.clientWidth }];
  }));
  const top = document.querySelector('.ins-top');
  return { width: window.innerWidth, room: widthOf('[data-room]'), scrollWidth: document.documentElement.scrollWidth, pages, memory: before, pressed,
    runCardColumns: columns(top ? Array.from(top.children) : []), todayColumns: columns(Array.from(document.querySelector('.tai-today .ui-page-columns')?.children ?? [])) };
}
(window as unknown as { tiaLayout: unknown }).tiaLayout = { run };
createRoot(document.getElementById('root')!).render(<main style={{ padding: '24px 24px 24px 286px', boxSizing: 'border-box', background: 'var(--bg)' }}><div data-room>
  <TaiWorkspaceFrame area="tai-capabilities"><TaiCapabilitiesView /></TaiWorkspaceFrame>
  <TaiWorkspaceFrame area="tai-memory"><TaiMemoryPanel /></TaiWorkspaceFrame>
  <TaiWorkspaceFrame area="tai-today"><TaiToday /></TaiWorkspaceFrame>
  <TiaCheckup active />
</div></main>);
