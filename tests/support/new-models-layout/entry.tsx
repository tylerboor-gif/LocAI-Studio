// v6.8.8.12 session 2A (B3): the page tests/mounted-ui/v68812-s2a-new-models-layout.tsx opens in headless Chrome (./run.mjs): the real
// Squad page on New models, with the app's own stylesheet, inside the same ancestors the app gives it (app shell, main column, page
// mount). The models a provider "listed" are made up; nothing reaches a network.
import '../../../src/index.css';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { HubAccountPage } from '../../../src/components/HubAccount';
import { recordRawCatalog } from '../../../src/utils/modelDiscovery';

globalThis.fetch = (async () => new Response('{}', { headers: { 'Content-Type': 'application/json' } })) as typeof fetch;
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const until = async (ok: () => unknown, what: string) => { const end = Date.now() + 10_000; while (!ok()) { if (Date.now() > end) throw new Error(`${what} did not show`); await wait(20); } };
const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector(s) as T | null;
const $$ = (s: string) => Array.from(document.querySelectorAll<HTMLElement>(s));
const frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

async function run() {
  recordRawCatalog('openai', ['gpt-9-first-listed-fixture', 'gpt-9-second-listed-fixture-with-a-rather-long-name-from-the-provider', 'gpt-9-third', 'gpt-9-fourth', 'gpt-9-fifth']);
  recordRawCatalog('gemini', ['gemini-helium-fixture', 'gemini-9-neon-fixture']);
  /* The mount's style is KeepAlive's `fill` (CrashGuard.tsx). */
  flushSync(() => createRoot($('#root')!).render(
    <div className="app-shell" data-ui="studio" data-space="hub" data-page="hub-account" style={{ display: 'block' }}>
      <main className="main-content scrollbar-thin" style={{ height: '100vh', boxSizing: 'border-box' }}>
        <div data-page-mount="hub-account" style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, minWidth: 0, width: '100%' }}>
          <HubAccountPage active initialView="new-models" connections={[]} catalogs={{} as never} />
        </div>
      </main>
    </div>));
  await until(() => $$('.nm-grid > article').length >= 7, 'the cards');
  await wait(100);
  const main = $('main')!, page = $('.nm-page')!;
  const columns = new Set(Array.from($('.nm-grid')!.querySelectorAll<HTMLElement>(':scope > article')).map(c => Math.round(c.getBoundingClientRect().left))).size;
  const overflow = () => Math.max(main.scrollWidth - main.clientWidth, page.scrollWidth - page.clientWidth, document.documentElement.scrollWidth - innerWidth);
  const bare = { overflow: overflow(), bar: !!$('.nm-selectbar') };
  for (const b of $$('[data-nm-select]').slice(0, 3)) flushSync(() => (b as HTMLButtonElement).click());
  await until(() => $('.nm-selectbar'), 'the bar');
  await wait(100);
  const max = main.scrollHeight - main.clientHeight;
  const at: Array<Record<string, number | string | boolean>> = [];
  for (const part of [0, 0.2, 0.45, 0.7, 1]) {
    main.scrollTop = Math.round(max * part);
    await frame();
    const bar = $('.nm-selectbar')!.getBoundingClientRect(), box = main.getBoundingClientRect(), cards = $$('.nm-grid > article').map(c => c.getBoundingClientRect());
    const covering = [0.1, 0.5, 0.9].every(x => !!document.elementFromPoint(bar.left + bar.width * x, bar.top + 3)?.closest('.nm-selectbar'));
    const left = Math.min(...cards.map(c => c.left)), right = Math.max(...cards.map(c => c.right));
    at.push({
      part,
      /* From the bar's foot to the window's foot, and the cards that can be seen in that strip. */
      gap: Math.round(box.bottom - bar.bottom),
      under: cards.filter(c => c.bottom > bar.bottom + 1 && c.top < box.bottom - 1 && c.bottom > 0).length,
      onTop: covering,
      bg: getComputedStyle($('.nm-selectbar')!).backgroundColor,
      short: Math.round(Math.max(bar.left - left, right - bar.right, 0)),
      coversACard: cards.some(c => c.bottom > bar.top + 1 && c.top < bar.bottom - 1),
    });
  }
  return { page: Math.round(page.getBoundingClientRect().width), columns, bare, overflow: overflow(), scrollable: max, padBottom: getComputedStyle(main).paddingBottom, at,
    scheme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light', ink: getComputedStyle(page).color };
}
(window as unknown as { nmLayout: unknown }).nmLayout = { run };
