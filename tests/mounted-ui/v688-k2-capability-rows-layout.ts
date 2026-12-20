// v6.8.8 K2 (item 9, Ty 2026-11-20), rewritten for v6.8.8.3 corrective G2 (Ty: "I should not have to turn my head from reading
// a toggle's description to see the toggle") — TIA › Abilities in a real browser at 1440 and at 2560 px wide. Headless
// Chrome opens the real TaiCapabilitiesWorkspace with the app's own stylesheet (tests/support/capability-rows-layout/
// entry.tsx, run by run.mjs). For every ability card: it is the shared Card; its switch (one at most) is on the title line,
// right beside the label and its status chip (never at the far edge of a wide card); its description is on its own line
// under the title, at the card's width; nothing in the card spills out of it; cards do not overlap; the page does not
// scroll sideways; no raw pill button; no old full-width setting row; "Cannot run" only on the card whose macOS access was never asked (Calendar).
// NOT RUN (never a pass) where there is no Chromium. Cause it guards: the second list was built by hand (`tai-capability-
// row` with raw `locai-pill` buttons) and did not line up with the first. $0, no camera, no network, no picture kept.
import '../support/setup';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { proves, notRun, finishEvidenceSuite } from '../support/evidence';

type Box = { left: number; top: number; right: number; bottom: number; width: number; height: number };
type Row = { id: string; cls: string; row: Box; head: Box | null; label: Box | null; status: Box | null; control: Box | null; text: Box | null; switches: number; allSwitches: number; cannotRun: boolean; out: number };
type Shot = { width: number; scrollWidth: number; rows: Row[]; rawPills: number; oldRows: number };
type Result = { notRun?: string; failed?: string; errors?: string[]; w1440?: Shot; w2560?: Shot };

const S = { claim: 'v688.k2.one_row_per_capability', evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'>, id: 'v688.k2.capability_rows_line_up_at_1440_and_2560_px',
  sourceRef: 'TaiCapabilitiesView (every area; v6.8.8.9 s9: the workspace opens on Controls) + TaiReadersPanel → ui SettingRow (chips, helpFull; .ui-setting-chips, .ui-setting-wide in 78-ui-blocks.css); headless Chrome at 1440 and 2560 px' };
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
    assert.equal(s.oldRows, 0, `${px}: no old full-width setting row`);
    for (const x of s.rows) {
      const what = `${px} ${x.id}`;
      assert.match(x.cls, /\bui-card\b/, `${what}: the shared Card`);
      assert.ok(x.head && x.label && x.text, `${what}: title line, label and description are drawn`);
      within(x.row, x.label!, `${what} label`); within(x.row, x.text!, `${what} description`);
      assert.ok(x.text!.top >= x.head!.bottom - 0.5, `${what}: the description is on its own line under the title line`);
      assert.ok(x.text!.width >= x.row.width * 0.8, `${what}: the description takes the card's width (${Math.round(x.text!.width)} of ${Math.round(x.row.width)})`);
      if (x.control) {
        within(x.row, x.control, `${what} control`);
        // in the title block (above the description): on the label's own line, or, when a long title and its chip fill the card, wrapped directly under it
        const sameLine = x.control.top < x.label!.bottom + 0.5 && x.control.bottom > x.label!.top - 0.5;
        assert.ok(x.control.top >= x.head!.top - 0.5 && x.control.bottom <= x.head!.bottom + 0.5 && x.control.bottom <= x.text!.top + 0.5, `${what}: the control is in the title block, above the description`);
        assert.ok(sameLine || x.control.top - x.label!.bottom <= 12, `${what}: the control is on the label's line or right under it (${Math.round(x.control.top - x.label!.bottom)} px below)`);
        if (sameLine) { const edge = Math.max(x.label!.right, x.status?.right ?? 0); assert.ok(x.control.left - edge <= 120, `${what}: the control sits beside the label and its status chip (${Math.round(x.control.left - edge)} px apart), not at the far edge`); }
      }
      assert.ok(x.switches <= 1 && x.switches === x.allSwitches, `${what}: one switch at most, and it is the one on the title line (${x.switches} of ${x.allSwitches})`);
      assert.equal(x.out, 0, `${what}: nothing spills out of the card`);
    }
    // cards in the grid never overlap
    for (let i = 0; i < s.rows.length; i++) for (let j = i + 1; j < s.rows.length; j++) {
      const a = s.rows[i]!.row, b = s.rows[j]!.row, overlap = a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
      assert.ok(!overlap, `${px}: ${s.rows[i]!.id} and ${s.rows[j]!.id} overlap`);
    }
    assert.deepEqual(s.rows.filter(x => x.cannotRun).map(x => x.id), ['sense.calendar.read'], `${px}: "Cannot run" only where macOS has not granted access`);
  }
});
finishEvidenceSuite('v6.8.8 K2 — What TAI can do: one card per ability, its switch beside its label at 1440 and 2560 px (headless Chrome)');
