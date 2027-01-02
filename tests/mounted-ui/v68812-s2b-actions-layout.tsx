// v6.8.8.12 session 2B (Gate B): Test Bench › GitHub Actions in headless Chrome, light and dark. Protects: nothing wider than the
// page, the runs and the board side by side from a 1440 px window, the run's own bar showing its real steps done (80% of the going
// run; GitHub's setting up and tidying are not counted), the step going right now shown, no log for a run that has not failed and the
// failed job's opened by itself, and a page that throws nothing (v6.8.8.12 s3, B2: the live monitor). Real: TestBench, every stylesheet, this
// checkout's workflow files. Stand-ins: made-up runs (tests/support/actions-layout/). $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { proves, notRun, finishEvidenceSuite } from '../support/evidence';

type M = { head: { labels: string[]; tabs: number[]; overlaps: string[]; band: number }; overflow: number; inside: string[]; beside: boolean; logs: number; rows: number; running: string[]; watch: string; polling: string; barPercent: number; looks: string[]; scheme: string };
type Result = { notRun?: string; failed?: string; errors?: string[] } & Record<string, unknown>;
const LAYOUT = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'>, id: 'v68812.s2b.actions_layout.fits_the_page_and_reads_as_two_columns_with_the_live_monitor', sourceRef: 'styles/101-v68812-s2b.css .gha-* on components/ActionsRunner; headless Chrome, light and dark' };

/** What the browser opens; run.mjs beside it bundles and measures it. */
const OPENED = 'tests/support/actions-layout/entry.tsx';
assert.ok(existsSync(join(process.cwd(), OPENED)), `${OPENED} is the page this test measures`);
const run = spawnSync(process.execPath, [join(process.cwd(), 'tests/support/actions-layout/run.mjs')], { encoding: 'utf8', timeout: 180_000, maxBuffer: 1 << 24 });
const line = run.stdout.trim().split('\n').filter(l => l.startsWith('{')).at(-1);
let r: Result = {};
try { r = line ? JSON.parse(line) as Result : { failed: `no result: ${run.stderr.slice(0, 300)}` }; } catch { r = { failed: `unreadable result: ${String(line).slice(0, 200)}` }; }

if (r.notRun) notRun(LAYOUT, `headless Chrome not available: ${r.notRun}`);
else proves(LAYOUT, () => {
  assert.equal(r.failed, undefined, r.failed);
  assert.deepEqual(r.errors, [], 'the page threw nothing');
  for (const width of [820, 1440, 1720]) for (const scheme of ['light', 'dark']) {
    const s = r[`w${width}-${scheme}`] as { going: M; failed: M } | undefined;
    assert.ok(s, `${width} ${scheme}: measured`);
    for (const [when, m] of [['going', s.going], ['failed', s.failed]] as const) {
      const at = `${width} ${scheme}, ${when}`;
      assert.equal(m.scheme, scheme);
      assert.ok(m.overflow <= 1, `${at}: wider than the page by ${m.overflow}`);
      if (width >= 1440) assert.equal(m.beside, true, `${at}: two columns`);
      else assert.equal(m.beside, false, `${at}: one column`);
      assert.deepEqual(m.inside, [], `${at}: something wider than its card`);
      assert.ok(m.rows >= 10, `${at}: the real steps are rows (${m.rows})`);
      assert.deepEqual(m.head.labels, ['Workflow', 'Branch'], `${at}: the launch panel's two labels`);
      assert.ok(m.head.tabs[0]! > 0 && m.head.tabs[1]! > 0, `${at}: the views are shown in the page header`);
      assert.deepEqual(m.head.overlaps, [], `${at}: the views lie on a label`);
      assert.ok(m.head.band >= 0 && m.head.band <= 24, `${at}: the first panel starts ${m.head.band} px under the header`);
    }
    assert.equal(s.going.barPercent, 80, `${width} ${scheme}: 8 of 10 real steps done`);
    assert.equal(s.failed.barPercent, 90, `${width} ${scheme}: stopped where it failed`);
    assert.deepEqual(s.going.running, ['Probe stage sandbox-ci'], `${width} ${scheme}: Running now`);
    assert.deepEqual(s.failed.running, []);
    assert.equal(s.going.polling, 'live', 'something is going');
    assert.equal(s.going.watch, 'Watching · 5 s live');
    assert.equal(s.going.logs, 0, 'no log before it is opened');
    assert.equal(s.failed.logs, 1);
  }
});
finishEvidenceSuite('v6.8.8.12 s2B · Test Bench › GitHub Actions layout in headless Chrome · $0');
