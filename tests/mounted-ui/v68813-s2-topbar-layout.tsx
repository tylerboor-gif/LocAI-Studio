// v6.8.8.13 session 2, Gate C5: the top bar in headless Chrome, light and dark, at five window widths. The search field used to be
// centred over the row and covered the tabs at 1440 and 1920 px. Now nothing in the bar is drawn over anything else: the tabs keep
// their width while there is anything else to give up, and Quick Ask gives way first. Real: the top bar, Quick Ask, the New models
// and Ticket pills, every stylesheet. Stand-ins: a copy of the right-hand side's markup with made-up figures
// (tests/support/topbar-layout/). $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { GLOBAL_DESTINATIONS } from '../../src/globalNavigation';
import { TOP_BAR_STEPS } from '../../src/utils/topBarFit';
import { proves, notRun, finishEvidenceSuite } from '../support/evidence';

type Look = { steps: string[]; found: string[]; tabs: number; position: string; order: boolean; tabsCut: number; words: number; rightInside: boolean };
type Shot = { plain: Look; loaded: Look; narrow: Look; back: Look; short: string[]; ask: null | { focused: boolean; inPanel: boolean; onTop: boolean }; scheme: string; ink: string };
type Result = { notRun?: string; failed?: string; errors?: string[] } & Record<string, unknown>;
const PAGE = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'>, id: 'v68813.s2.topbar.nothing_is_drawn_over_the_tabs', sourceRef: 'styles/03-studio-chrome.css top-bar row + utils/topBarFit.ts on StudioTopBar; headless Chrome, light and dark' };

/** What the browser opens; run.mjs beside it bundles and measures it. */
const OPENED = 'tests/support/topbar-layout/entry.tsx';
assert.ok(existsSync(join(process.cwd(), OPENED)), `${OPENED} is the page this test measures`);
const run = spawnSync(process.execPath, [join(process.cwd(), 'tests/support/topbar-layout/run.mjs')], { encoding: 'utf8', timeout: 180_000, maxBuffer: 1 << 24 });
const line = run.stdout.trim().split('\n').filter(l => l.startsWith('{')).at(-1);
let r: Result = {};
try { r = line ? JSON.parse(line) as Result : { failed: `no result: ${run.stderr.slice(0, 300)}` }; } catch { r = { failed: `unreadable result: ${String(line).slice(0, 200)}` }; }

if (r.notRun) notRun(PAGE, `headless Chrome not available: ${r.notRun}`);
else proves(PAGE, () => {
  assert.equal(r.failed, undefined, r.failed);
  assert.deepEqual(r.errors, [], 'the page threw nothing');
  const found: string[] = [];
  for (const width of [1100, 1280, 1440, 1680, 1920]) for (const scheme of ['light', 'dark']) {
    const s = r[`w${width}-${scheme}`] as Shot | undefined; assert.ok(s, `${width} ${scheme}: measured`);
    assert.equal(s.scheme, scheme);
    for (const kind of ['plain', 'loaded', 'narrow', 'back'] as const) {
      const l = s[kind], at = `${width} px ${scheme} ${kind}`;
      assert.equal(l.tabs, GLOBAL_DESTINATIONS.length, `${at}: every destination has its tab`);
      for (const x of l.found) found.push(`${at}: ${x}`);
      if (['absolute', 'fixed'].includes(l.position)) found.push(`${at}: the search region is taken out of the row (${l.position})`);
      if (!l.order) found.push(`${at}: the search region is not between the tabs and the right-hand controls`);
      if (!l.rightInside) found.push(`${at}: the right-hand controls leave the bar`);
      assert.deepEqual(l.steps, TOP_BAR_STEPS.slice(0, l.steps.length), `${at}: steps are taken in order`);
      assert.equal(l.words, l.steps.includes('labels') ? 0 : 2, `${at}: About and the backup are words, or their marks alone`);
      // The tabs give up no width of their own until the very last step.
      if (!l.steps.includes('scroll') && l.tabsCut > 1) found.push(`${at}: the tab row is narrower than its tabs by ${l.tabsCut}`);
    }
    assert.ok(s.narrow.steps.includes('scroll'), `${width} ${scheme}: a 760 px bar ends at the scrolling tabs (${s.narrow.steps})`);
    assert.deepEqual(s.back.steps, s.loaded.steps, `${width} ${scheme}: room given back is used again`);
    assert.ok(s.short.includes('search'), `${width} ${scheme}: at 1100 px the field is a button`);
    assert.deepEqual(s.ask, { focused: true, inPanel: true, onTop: true }, `${width} ${scheme}: the button opens the field, ready to type`);
  }
  assert.deepEqual(found, []);
  // A wide window keeps more than a narrow one.
  const steps = (w: number) => (r[`w${w}-light`] as Shot).plain.steps.length;
  assert.ok(steps(1920) < steps(1100), `1920 gives up less than 1100 (${steps(1920)} < ${steps(1100)})`);
  assert.ok(!(r['w1920-light'] as Shot).plain.steps.includes('tabs'), 'at 1920 the tabs are at their full size');
  assert.notEqual((r['w1440-light'] as Shot).ink, (r['w1440-dark'] as Shot).ink, 'dark is really dark');
});
finishEvidenceSuite('v6.8.8.13 s2 Gate C5 · the top bar’s layout in headless Chrome · $0');
