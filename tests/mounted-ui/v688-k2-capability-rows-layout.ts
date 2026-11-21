// v6.8.8 K2 (item 9, Ty 2026-11-20) — TAI › What TAI can do in a real browser at 1440 and at 2560 px wide. Headless
// Chrome opens the real TaiCapabilitiesWorkspace with the app's own stylesheet (tests/support/capability-rows-layout/
// entry.tsx, run by run.mjs). For every capability row, in both lists: it is the shared SettingRow; its chips sit on one
// line under its label; its facts run at the row's full width under the label and the switch; its switch (one at most)
// is at the row's right edge and inside it; nothing in the row spills out of it; rows do not overlap; the page does not
// scroll sideways; no raw pill button; "Cannot run" only on the one row whose macOS access was never asked (Calendar).
// NOT RUN (never a pass) where there is no Chromium. Cause it guards: the second list was built by hand (`tai-capability-
// row` with raw `locai-pill` buttons) and did not line up with the first. $0, no camera, no network, no picture kept.
import '../support/setup';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { proves, notRun, finishEvidenceSuite } from '../support/evidence';

type Box = { left: number; top: number; right: number; bottom: number; width: number; height: number };
type Row = { id: string; cls: string; row: Box; label: Box | null; chips: Box | null; pills: Array<Box | null>; control: Box | null; help: Box | null; switches: number; cannotRun: boolean; out: number };
type Shot = { width: number; scrollWidth: number; rows: Row[]; rawPills: number };
type Result = { notRun?: string; failed?: string; errors?: string[]; w1440?: Shot; w2560?: Shot };

const S = { claim: 'v688.k2.one_row_per_capability', evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'>, id: 'v688.k2.capability_rows_line_up_at_1440_and_2560_px',
  sourceRef: 'TaiCapabilitiesWorkspace → TaiCapabilitiesView + TaiReadersPanel → ui SettingRow (chips, helpFull; .ui-setting-chips, .ui-setting-wide in 78-ui-blocks.css); headless Chrome at 1440 and 2560 px' };
const run = spawnSync(process.execPath, [join(process.cwd(), 'tests/support/capability-rows-layout/run.mjs')], { encoding: 'utf8', timeout: 180_000, maxBuffer: 1 << 24 });
const line = run.stdout.trim().split('\n').filter(l => l.startsWith('{')).at(-1);
let r: Result = {};
try { r = line ? JSON.parse(line) as Result : { failed: `no result: ${run.stderr.slice(0, 300)}` }; } catch { r = { failed: `unreadable result: ${String(line).slice(0, 200)}` }; }

if (r.notRun) notRun(S, `headless Chrome not available: ${r.notRun}`);
else proves(S, () => {
  assert.equal(r.failed, undefined, r.failed);
  assert.deepEqual(r.errors, [], 'the page threw nothing');
  const within = (outer: Box, inner: Box, what: string) => assert.ok(inner.left >= outer.left - 0.5 && inner.right <= outer.right + 0.5 && inner.top >= outer.top - 0.5 && inner.bottom <= outer.bottom + 0.5, `${what}: ${JSON.stringify(inner)} inside ${JSON.stringify(outer)}`);
  for (const key of ['w1440', 'w2560'] as const) {
    const s = r[key]!, px = key === 'w1440' ? 1440 : 2560;
    assert.ok(s, `${px}: measured`); assert.equal(s.width, px, `${px}: the window is ${px} px wide`);
    assert.ok(s.scrollWidth <= px, `${px}: no sideways scroll (${s.scrollWidth})`);
    assert.equal(s.rawPills, 0, `${px}: no raw pill button`);
    assert.ok(s.rows.length >= 15, `${px}: ${s.rows.length} rows`);
    const ids = s.rows.map(x => x.id);
    for (const id of ['sense.reminders.read', 'sense.contacts.read', 'browser.open', 'sense.calendar.read', 'sense.spotlight.search', 'memory.recall']) assert.ok(ids.includes(id), `${px}: ${id} has a row`);
    assert.equal(ids.filter(id => id === 'sense.reminders.read').length, 1, `${px}: Reminders once`);
    for (const x of s.rows) {
      const what = `${px} ${x.id}`;
      assert.match(x.cls, /\bui-setting-row\b/, `${what}: the shared SettingRow`);
      assert.ok(x.label && x.chips && x.control && x.help, `${what}: label, chips, control and facts are drawn`);
      within(x.row, x.label!, `${what} label`); within(x.row, x.chips!, `${what} chips`); within(x.row, x.control!, `${what} control`); within(x.row, x.help!, `${what} facts`);
      assert.ok(x.chips!.top >= x.label!.bottom - 0.5, `${what}: the chips are under the label`);
      const tops = x.pills.filter(Boolean).map(p => Math.round(p!.top));
      assert.ok(tops.length >= 2 && Math.max(...tops) - Math.min(...tops) <= 1, `${what}: the chips are one line (${tops.join(', ')})`);
      assert.ok(x.help!.top >= Math.max(x.chips!.bottom, x.control!.top) - 0.5, `${what}: the facts are under the label and the switch`);
      assert.ok(x.help!.width >= x.row.width - 1, `${what}: the facts run at the row's full width (${Math.round(x.help!.width)} of ${Math.round(x.row.width)})`);
      assert.ok(x.row.right - x.control!.right <= 1, `${what}: the control is at the row's right edge`);
      assert.ok(x.control!.left > x.label!.left + x.row.width / 2, `${what}: the control is on the right, apart from the label`);
      assert.ok(x.switches <= 1, `${what}: one switch at most`);
      assert.equal(x.out, 0, `${what}: nothing spills out of the row`);
    }
    // rows of one list follow each other without overlapping
    const sorted = [...s.rows].sort((a, b) => a.row.top - b.row.top);
    for (let i = 1; i < sorted.length; i++) assert.ok(sorted[i]!.row.top >= sorted[i - 1]!.row.bottom - 0.5, `${px}: ${sorted[i]!.id} starts below ${sorted[i - 1]!.id}`);
    assert.deepEqual(s.rows.filter(x => x.cannotRun).map(x => x.id), ['sense.calendar.read'], `${px}: "Cannot run" only where macOS has not granted access`);
  }
});
finishEvidenceSuite('v6.8.8 K2 — What TAI can do: one row per capability, lined up at 1440 and 2560 px (headless Chrome)');
