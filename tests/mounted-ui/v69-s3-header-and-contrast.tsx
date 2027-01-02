// v6.9 session 3 (Gate A). Protects: Test Bench's four views are the page header's tabs (none in its body, none published while it is not
// on screen); in headless Chrome, light and dark, the shared primary and danger buttons and the red notice read at 4.5 to 1 or better on
// the page and on a card, a code block's three buttons are at least 28 px tall with 12 px words and a ring for the keyboard, the header's
// tabs cover nothing and are not cut at 820, 1440, 1720 and 3440 px, and every page's chosen header tab looks the same and not like a
// chosen list filter. Real: StudioPageHeader, TestBench, MessageContent, the shared blocks, every stylesheet. Stand-ins: no launcher.
// Mini TIA beside these tabs: v68813-s5-dock-header.tsx. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TestBench } from '../../src/pages/TestBench';
import { StudioPageHeader } from '../../src/components/StudioRail';
import { setGitHubTransportForTests } from '../../src/utils/githubClient';
import { proves, provesAsync, notRun, finishEvidenceSuite } from '../support/evidence';

(Object.getPrototypeOf(document.createElement('div')) as { scrollIntoView: () => void }).scrollIntoView = () => {};
const json = () => new Response('{"ok":true,"value":[]}', { headers: { 'Content-Type': 'application/json' } });
globalThis.fetch = (async () => json()) as typeof fetch;
setGitHubTransportForTests((async () => json()) as unknown as typeof fetch);

await provesAsync({ claim: undefined as never, evidence: 'production-mount', id: 'v69.s3.header.test_benchs_four_views_are_the_page_headers_tabs', sourceRef: 'pages/TestBench ← LocalSurfaceHeader surface="test-bench" → StudioRail.StudioPageHeader BannerSlot' }, async () => {
  const host = document.createElement('div'); document.querySelector('.app-shell')!.appendChild(host);
  const root = createRoot(host);
  const show = (active: boolean) => act(async () => { root.render(<><StudioPageHeader space="Hub" page="Test Bench" surfaceKey="hub-bench" /><TestBench runs={[]} active={active} /></>); });
  const tabs = () => Array.from(host.querySelectorAll<HTMLElement>('[data-page-header-nav="test-bench"] [role="tab"]'));
  try {
    await show(false);
    assert.equal(host.querySelector('[data-page-header-nav]'), null, 'nothing is published while the page is not on screen');
    await show(true);
    const nav = host.querySelector('.studio-pagehead > .studio-pagehead-row [data-page-header-nav="test-bench"]');
    assert.ok(nav, 'the tabs stand in the header’s row');
    assert.equal(nav.getAttribute('role'), 'tablist');
    assert.deepEqual(tabs().map(t => t.textContent), ['New run', 'Runs', 'Report', 'GitHub Actions']);
    assert.equal(host.querySelector('[data-page="test-bench"] [role="tab"]'), null, 'and none in the page’s body');
    for (const [i, view] of [[1, 'runs'], [2, 'report'], [3, 'actions'], [0, 'new']] as const) {
      await act(async () => { tabs()[i]!.click(); });
      assert.equal(host.querySelector('[data-scroll-owner]')!.getAttribute('data-scroll-owner'), view);
      assert.deepEqual(tabs().map(t => t.getAttribute('aria-selected')), [0, 1, 2, 3].map(n => String(n === i)), `${view}: one selected`);
      assert.deepEqual(tabs().map(t => t.classList.contains('on')), [0, 1, 2, 3].map(n => n === i), `${view}: and it alone has the pill`);
    }
    assert.equal(host.querySelector('.bench-head, .bench-views, .bench-view-btn'), null, 'the floating head is gone');
    await show(false);
    assert.equal(host.querySelector('[data-page-header-nav]'), null, 'and they leave with the page');
  } finally { await act(async () => root.unmount()); host.remove(); }
});

/* ── in headless Chrome ── */
type Bench = { scheme: string; width: number; controls: number; onTitle: boolean; onControls: string[]; clipped: string[]; pageOver: number; navRight: number };
type Blocks = { scheme: string; ratios: Record<string, number>; pills: Record<string, string>; unchosen: string; chip: string; code: Array<{ name: string; height: number; font: number; type: string | null }>; focus: Array<{ name: string; keyboard: boolean; ring: boolean }> };
type Result = { notRun?: string; failed?: string; errors?: string[] } & Record<string, unknown>;
const P = (id: string, sourceRef: string) => ({ claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'>, id, sourceRef });
const CHECKS: Array<[ReturnType<typeof P>, (r: Result) => void]> = [
  [P('v69.s3.contrast.buttons_and_red_notices_read_at_4_5_to_1_light_and_dark', 'styles/78-ui-blocks.css --ui-accent, --ui-danger, .ui-button--primary/--danger, .ui-alert'), r => {
    for (const scheme of ['light', 'dark']) {
      const b = r[`blocks-${scheme}`] as Blocks;
      assert.equal(b.scheme, scheme);
      assert.equal(Object.keys(b.ratios).length, 6);
      for (const [what, v] of Object.entries(b.ratios)) assert.ok(v >= 4.5, `${scheme}: ${what} reads at ${v} to 1`);
    }
  }],
  [P('v69.s3.codeblock.its_buttons_are_28_px_with_12_px_words_and_a_keyboard_ring', 'components/MessageContent CodeBlock [data-code-actions] ← ui.Button size sm'), r => {
    for (const scheme of ['light', 'dark']) {
      const b = r[`blocks-${scheme}`] as Blocks;
      assert.deepEqual(b.code.map(c => c.name), ['Preview', 'Copy', 'Download']);
      for (const c of b.code) {
        assert.ok(c.height >= 28, `${scheme}: ${c.name} is ${c.height} px tall`);
        assert.ok(c.font >= 12, `${scheme}: ${c.name}'s words are ${c.font} px`);
        assert.equal(c.type, 'button', `${scheme}: ${c.name}`);
      }
      assert.deepEqual(b.focus, ['Preview', 'Copy', 'Download'].map(name => ({ name, keyboard: true, ring: true })), `${scheme}: Tab reaches each and shows where it is`);
    }
  }],
  [P('v69.s3.header.test_benchs_tabs_cover_nothing_and_are_not_cut_820_to_3440', 'pages/TestBench under StudioPageHeader; styles/41-v6668.css .page-header-nav'), r => {
    for (const scheme of ['light', 'dark']) for (const width of [820, 1440, 1720, 3440]) {
      const m = r[`bench-${width}-${scheme}`] as Bench, at = `${width} ${scheme}`;
      assert.equal(m.width, width, at); assert.equal(m.scheme, scheme, at);
      assert.ok(m.controls >= 5, `${at}: the page's own controls were measured (${m.controls})`);
      assert.equal(m.onTitle, false, `${at}: the tabs lie on the title`);
      assert.deepEqual(m.onControls, [], `${at}: the tabs lie on a control of the page`);
      assert.deepEqual(m.clipped, [], `${at}: cut, or outside the header's row`);
      assert.ok(m.pageOver <= 1, `${at}: wider than the page by ${m.pageOver}`);
    }
  }],
  [P('v69.s3.pills.every_pages_chosen_header_tab_looks_the_same_and_not_like_a_chosen_filter', 'styles/78-ui-blocks.css .page-header-nav button.on and .ui-chip.is-selected'), r => {
    for (const scheme of ['light', 'dark']) {
      const b = r[`blocks-${scheme}`] as Blocks;
      assert.deepEqual(Object.keys(b.pills), ['squad', 'ledger', 'decision-lab', 'tia-checkup', 'about', 'test-bench']);
      assert.equal(new Set(Object.values(b.pills)).size, 1, `${scheme}: ${JSON.stringify(b.pills)}`);
      assert.notEqual(b.pills.squad, b.unchosen, `${scheme}: the chosen one shows`);
      assert.notEqual(b.pills.squad!.split(' | ')[0], b.chip.split(' | ')[0], `${scheme}: tinted, not the filter's black (white at night) pill`);
    }
  }],
];

/** What the browser opens; run.mjs beside it bundles and measures it. */
const OPENED = 'tests/support/header-contrast/entry.tsx';
assert.ok(existsSync(join(process.cwd(), OPENED)), `${OPENED} is the page this test measures`);
const run = spawnSync(process.execPath, [join(process.cwd(), 'tests/support/header-contrast/run.mjs')], { encoding: 'utf8', timeout: 120_000, maxBuffer: 1 << 24 });
const line = run.stdout.trim().split('\n').filter(l => l.startsWith('{')).at(-1);
let r: Result = {};
try { r = line ? JSON.parse(line) as Result : { failed: `no result: ${run.stderr.slice(0, 300)}` }; } catch { r = { failed: `unreadable result: ${String(line).slice(0, 200)}` }; }
for (const [claim, check] of CHECKS) {
  if (r.notRun) notRun(claim, `headless Chrome not available: ${r.notRun}`);
  else proves(claim, () => { assert.equal(r.failed, undefined, r.failed); assert.deepEqual(r.errors, [], 'the page threw nothing'); check(r); });
}
finishEvidenceSuite('v6.9 s3 · Test Bench’s header tabs, light and dark contrast, code block buttons · $0');
