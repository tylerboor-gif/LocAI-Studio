// v6.8.8.12 session 2A (B3): the page tests/mounted-ui/v68812-s2a-new-models-layout.tsx opens in headless Chrome (./run.mjs): the real
// Squad page on New models, with the app's own stylesheet, inside the same ancestors the app gives it (app shell, main column, page
// mount). The models a provider "listed" are made up; nothing reaches a network.
import '../../../src/index.css';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { HubAccountPage } from '../../../src/components/HubAccount';
import { learnAndIntegrate, recordRawCatalog, updatePacketFact, type PacketFact, type PacketField } from '../../../src/utils/modelDiscovery';
import { setPacketRun } from '../../../src/utils/tai/analyst/runs';

globalThis.fetch = (async () => new Response('{}', { headers: { 'Content-Type': 'application/json' } })) as typeof fetch;
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const until = async (ok: () => unknown, what: string) => { const end = Date.now() + 10_000; while (!ok()) { if (Date.now() > end) throw new Error(`${what} did not show`); await wait(20); } };
const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector(s) as T | null;
const $$ = (s: string) => Array.from(document.querySelectorAll<HTMLElement>(s));
const frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

/** A card as it stands after a look-up: Claude Opus 9.9's facts, its prices waiting for him (v6.8.8.12 s3, A3), under a made-up name:
 *  Opus 5.6 itself is wired now (Gate Z.0.1) and has no card here; no job will ever integrate "Opus 9.9". */
function gathered() {
  recordRawCatalog('anthropic', [{ id: 'claude-opus-9-9', displayName: 'Claude Opus 9.9', maxInputTokens: 1_000_000, maxOutputTokens: 128_000 } as never]);
  const id = learnAndIntegrate({ provider: 'anthropic', model: 'claude-opus-9-9', firstSeenAt: Date.now(), account: undefined } as never).id;
  const at = { by: 'tia' as const, lookedAt: Date.now(), pagesRead: ['https://platform.claude.com/docs/en/models/opus-9-9/overview'] }, page = { sourceUrl: at.pagesRead[0], sourceTitle: 'Claude Opus 9.9 - Claude Platform Docs', fetchedAt: Date.now(), passage: 'Input $4 / MTok Output $20 / MTok' };
  const known: Array<[PacketField, string]> = [['modalities.input', 'Text and images'], ['modalities.output', 'text'], ['thinking', 'Adaptive (always on)'], ['reasoning.defaultEffort', 'medium'], ['lifecycle.deprecation', 'Not sooner than December 21, 2027']];
  for (const [f, value] of known) updatePacketFact(id, f, { ...at, ...page, value, status: 'known', source: page.sourceTitle } as PacketFact);
  for (const [f, stated, amount] of [['pricing.input', '$4 / MTok', 4], ['pricing.output', '$20 / MTok', 20], ['pricing.cachedInput', '$0.20 / MTok', 0.2]] as const) updatePacketFact(id, f, { ...at, value: null, status: 'unknown', source: 'waiting', candidate: { stated, amount, ...page } } as PacketFact);
  for (const f of ['tools.functionCalling', 'tools.hosted', 'temperature', 'pricing.tools'] as const) updatePacketFact(id, f, { ...at, value: null, status: 'unknown', source: 'looked', why: 'the pages read do not state it for this model' } as PacketFact);
  setPacketRun({ key: 'anthropic:claude-opus-9-9', state: 'done', step: 'Done', done: 18, total: 18, at: Date.now(), reader: 'Claude Sonnet 5.5', usd: 0.0213 });
}

async function run() {
  localStorage.setItem('locai-anthropic-key', 'made-up'); localStorage.setItem('grok-studio-gemini-key', 'made-up'); localStorage.setItem('grok-studio-openai-key', 'made-up');
  gathered();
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
    const bar = $('.nm-selectbar')!.getBoundingClientRect(), box = main.getBoundingClientRect(), cards = $$('.nm-grid > article').map(c => c.getBoundingClientRect()).filter(c => c.width > 0);   // v6.8.8.13 s5 (C5): a card in the closed "Wired in recently" fold has no box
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
  $('[data-discovery="anthropic:claude-opus-9-9"]')!.scrollIntoView(); await frame();   // a picture is taken of the gathered card
  /* v6.8.8.12 s3 (A3): the gathered card: its one strip and one table, and nothing of either past the card's edges. */
  const g = $('[data-discovery="anthropic:claude-opus-9-9"]')!, edge = g.getBoundingClientRect();
  const parts = Array.from(g.querySelectorAll<HTMLElement>('[data-nm-strip] button, li[data-fact], li[data-fact] > *'));
  const card = {
    strips: g.querySelectorAll('[data-nm-strip]').length, tables: g.querySelectorAll('[data-nm-facts]').length, rows: g.querySelectorAll('li[data-fact]').length,
    stripAboveFacts: g.querySelector('[data-nm-strip]')!.getBoundingClientRect().bottom <= g.querySelector('[data-nm-facts]')!.getBoundingClientRect().top + 1,
    outside: parts.filter(n => { const r = n.getBoundingClientRect(); return r.width > 0 && (r.right > edge.right + 1 || r.left < edge.left - 1); }).length,
  };
  return { card, page: Math.round(page.getBoundingClientRect().width), columns, bare, overflow: overflow(), scrollable: max, padBottom: getComputedStyle(main).paddingBottom, at,
    scheme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light', ink: getComputedStyle(page).color };
}
(window as unknown as { nmLayout: unknown }).nmLayout = { run };
