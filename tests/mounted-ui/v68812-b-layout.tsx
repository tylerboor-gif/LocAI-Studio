// v6.8.8.12 session 1, Gate B: the new-job page in headless Chrome, light and dark, at the widths the app gives the form (about 1170
// in a 1720 px window, 890 in 1440, 2000 on a wide screen, and 520). Two columns down to 720 px of page and one below; nothing wider
// than the page; no control leaving its card or cutting its own words; and the stage's readout pill keeping one width while its live
// figures change. Real: the page, its strip, every stylesheet. Stand-ins: a made-up draft, project, clip and plan, and a copy of the
// readout's markup (tests/support/new-job-layout/). $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { proves, notRun, finishEvidenceSuite } from '../support/evidence';

type Look = { columns: number; page: number; overflow: number; formOverflow: number; outside: string[]; clipped: string[] };
type Shot = { project: Look; audio: Look; team: Look; hud: Array<{ at: string; width: number; height: number }>; scheme: string; ink: string };
type Result = { notRun?: string; failed?: string; errors?: string[] } & Record<string, unknown>;
const BROWSER = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const PAGE = { ...BROWSER, id: 'v68812.b.layout.the_new_job_page_fits_at_every_width', sourceRef: 'styles/99-v68812-new-job.css (container hnj) on HubNewJob; headless Chrome, light and dark' };
const HUD = { ...BROWSER, id: 'v68812.b.layout.the_readout_pill_keeps_one_width', sourceRef: 'styles/97-v68810-stage-drawer.css [data-hud] minimum widths' };

/** What the browser opens; run.mjs beside it bundles and measures it. */
const OPENED = 'tests/support/new-job-layout/entry.tsx';
assert.ok(existsSync(join(process.cwd(), OPENED)), `${OPENED} is the page this test measures`);
const run = spawnSync(process.execPath, [join(process.cwd(), 'tests/support/new-job-layout/run.mjs')], { encoding: 'utf8', timeout: 180_000, maxBuffer: 1 << 24 });
const line = run.stdout.trim().split('\n').filter(l => l.startsWith('{')).at(-1);
let r: Result = {};
try { r = line ? JSON.parse(line) as Result : { failed: `no result: ${run.stderr.slice(0, 300)}` }; } catch { r = { failed: `unreadable result: ${String(line).slice(0, 200)}` }; }

/* Window-independent: the form's width, and how many columns it takes. */
const WIDTHS = [[1170, 2], [890, 2], [2000, 2], [520, 1]] as const;
const shot = (form: number, scheme: string) => { const s = r[`f${form}-${scheme}`] as Shot | undefined; assert.ok(s, `${form} ${scheme}: measured`); return s; };
if (r.notRun) { notRun(PAGE, `headless Chrome not available: ${r.notRun}`); notRun(HUD, `headless Chrome not available: ${r.notRun}`); }
else {
  proves(PAGE, () => {
    assert.equal(r.failed, undefined, r.failed);
    assert.deepEqual(r.errors, [], 'the page threw nothing');
    const found: string[] = [];
    for (const [form, columns] of WIDTHS) for (const scheme of ['light', 'dark']) {
      const s = shot(form, scheme);
      assert.equal(s.scheme, scheme);
      for (const kind of ['project', 'audio', 'team'] as const) {
        const l = s[kind], at = `${form} px ${scheme} ${kind}`;
        assert.ok(l.page <= form && l.page >= form - 20, `${at}: the page takes the width (${l.page})`);
        if (l.columns !== columns) found.push(`${at}: ${l.columns} columns, not ${columns}`);
        if (l.overflow > 1 || l.formOverflow > 1) found.push(`${at}: wider than the page by ${Math.max(l.overflow, l.formOverflow)}`);
        for (const x of l.outside) found.push(`${at}: outside the page: ${x}`);
        for (const x of l.clipped) found.push(`${at}: ${x}`);
      }
    }
    assert.deepEqual(found, []);
    assert.notEqual(shot(1170, 'light').ink, shot(1170, 'dark').ink, 'dark is really dark');
  });
  proves(HUD, () => {
    assert.equal(r.failed, undefined, r.failed);
    for (const scheme of ['light', 'dark']) {
      const hud = shot(1170, scheme).hud;
      assert.equal(hud.length, 18);
      assert.ok(hud[0]!.width > 200, `the pill is drawn (${hud[0]!.width})`);
      assert.deepEqual([...new Set(hud.map(h => h.width))], [hud[0]!.width], `one width: ${hud.map(h => `${h.at}=${h.width}`).join(', ')}`);
      assert.deepEqual([...new Set(hud.map(h => h.height))], [hud[0]!.height], 'and one height');
    }
  });
}
/* The pill the page draws is a copy; it names the figures as the stage does. */
const stage = readFileSync('src/components/tai/TaiCompanion.tsx', 'utf8');
for (const k of ['quality', 'fps', 'energy', 'focus', 'bloom']) assert.ok(stage.includes(`<div data-hud="${k}">`), `the stage draws ${k}`);
finishEvidenceSuite('v6.8.8.12 s1 Gate B · the new-job page’s layout in headless Chrome, and the readout’s steady width · $0');
