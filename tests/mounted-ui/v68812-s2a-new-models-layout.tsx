// v6.8.8.12 session 2A (B3): Hub › Squad › New models in headless Chrome, light and dark, inside the app's own main column.
// Protects the columns by the page's width (one under 900 px, two at a laptop window, three from 1900 px), that nothing is wider
// than the page, and, with cards picked, that the bar for them is flush with the foot of the window at every scroll position,
// spans the cards, is opaque and on top, and at the end of the page covers none. Real: the Squad page, every stylesheet, the app
// shell's attributes. Stand-ins: made-up models (the page is tests/support/new-models-layout/entry.tsx). $0.
// v6.8.8.12 s3 (A3): also a card after a look-up (Claude Opus 9.9, a made-up unwired model): one strip above one table, nothing of either past the card.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { proves, notRun, finishEvidenceSuite } from '../support/evidence';

type At = { part: number; gap: number; under: number; onTop: boolean; bg: string; short: number; coversACard: boolean };
type Shot = { card: { strips: number; tables: number; rows: number; stripAboveFacts: boolean; outside: number }; page: number; columns: number; bare: { overflow: number; bar: boolean }; overflow: number; scrollable: number; at: At[]; scheme: string; ink: string };
type Result = { notRun?: string; failed?: string; errors?: string[] } & Record<string, unknown>;
const BROWSER = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const COLUMNS = { ...BROWSER, id: 'v68812.s2a.nm_layout.columns_by_page_width', sourceRef: 'styles/100-v68812-mission.css .nm-page / .nm-grid (container nm) on NewModelsSpace; headless Chrome, light and dark' };
const BAR = { ...BROWSER, id: 'v68812.s2a.nm_layout.the_bar_is_the_foot_of_the_window', sourceRef: 'styles/100-v68812-mission.css .nm-selectbar inside .main-content' };

/** What the browser opens; run.mjs beside it bundles and measures it. */
const OPENED = 'tests/support/new-models-layout/entry.tsx';
assert.ok(existsSync(join(process.cwd(), OPENED)), `${OPENED} is the page this test measures`);
const run = spawnSync(process.execPath, [join(process.cwd(), 'tests/support/new-models-layout/run.mjs')], { encoding: 'utf8', timeout: 180_000, maxBuffer: 1 << 24 });
const line = run.stdout.trim().split('\n').filter(l => l.startsWith('{')).at(-1);
let r: Result = {};
try { r = line ? JSON.parse(line) as Result : { failed: `no result: ${run.stderr.slice(0, 300)}` }; } catch { r = { failed: `unreadable result: ${String(line).slice(0, 200)}` }; }

/* The window's main column, and the columns of cards it takes. */
const VIEWS = [[620, 1], [960, 1], [1190, 2], [1440, 2], [1720, 2], [2560, 3]] as const;
const shot = (width: number, scheme: string) => { const s = r[`w${width}-${scheme}`] as Shot | undefined; assert.ok(s, `${width} ${scheme}: measured`); return s; };
const CARD = { ...BROWSER, id: 'v68812.s3.nm_layout.a_gathered_card_is_one_strip_over_one_table', sourceRef: 'styles/100-v68812-mission.css .nm-strip / .nm-table on NewModelsSpace; headless Chrome, light and dark' };
if (r.notRun) { notRun(CARD, `headless Chrome not available: ${r.notRun}`); notRun(COLUMNS, `headless Chrome not available: ${r.notRun}`); notRun(BAR, `headless Chrome not available: ${r.notRun}`); }
else {
  proves(COLUMNS, () => {
    assert.equal(r.failed, undefined, r.failed);
    assert.deepEqual(r.errors, [], 'the page threw nothing');
    for (const [width, columns] of VIEWS) for (const scheme of ['light', 'dark']) {
      const s = shot(width, scheme), at = `${width} px window ${scheme} (page ${s.page})`;
      assert.equal(s.scheme, scheme);
      assert.ok(columns === 1 ? s.page < 900 : columns === 2 ? s.page >= 900 && s.page < 1900 : s.page >= 1900, `${at}: the fixture is at the width it means`);
      assert.equal(s.columns, columns, `${at}: columns`);
      assert.equal(s.bare.bar, false, `${at}: no bar until something is picked`);
      assert.ok(Math.max(s.bare.overflow, s.overflow) <= 1, `${at}: wider than the page by ${Math.max(s.bare.overflow, s.overflow)}`);
    }
    assert.notEqual(shot(1440, 'light').ink, shot(1440, 'dark').ink, 'dark is really dark');
  });
  proves(CARD, () => {
    assert.equal(r.failed, undefined, r.failed);
    for (const [width] of VIEWS) for (const scheme of ['light', 'dark']) {
      const c = shot(width, scheme).card, at = `${width} ${scheme}`;
      assert.deepEqual([c.strips, c.tables], [1, 1], at);
      assert.ok(c.rows >= 10, `${at}: its facts are rows (${c.rows})`);
      assert.equal(c.stripAboveFacts, true, `${at}: the buttons stand above the facts`);
      assert.equal(c.outside, 0, `${at}: ${c.outside} part(s) past the card's edge`);
    }
  });
  proves(BAR, () => {
    assert.equal(r.failed, undefined, r.failed);
    const found: string[] = [];
    for (const [width] of VIEWS) for (const scheme of ['light', 'dark']) {
      const s = shot(width, scheme);
      assert.ok(s.scrollable > 500, 'the page scrolls');
      for (const a of s.at) {
        const at = `${width} ${scheme} at ${a.part}`;
        if (a.part < 1 && Math.abs(a.gap) > 1) found.push(`${at}: the bar stops ${a.gap}px above the foot${a.under ? `, ${a.under} card(s) showing under it` : ''}`);
        if (a.short > 0) found.push(`${at}: the bar is ${a.short}px short of the cards' width`);
        if (!a.onTop) found.push(`${at}: something is drawn over the bar`);
        if (!/^rgb\(|^color\(srgb [^/)]+\)$/.test(a.bg)) found.push(`${at}: the bar is not opaque (${a.bg})`);
        if (a.part === 1 && (a.under || a.coversACard)) found.push(`${at}: at the end of the page a card is under the bar`);
      }
    }
    assert.deepEqual(found, []);
  });
}
finishEvidenceSuite('v6.8.8.12 s2A B3 · the New models page’s layout in headless Chrome · $0');
