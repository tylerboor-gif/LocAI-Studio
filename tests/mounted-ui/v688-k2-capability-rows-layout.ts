// v6.8.8 K2 (item 9, Ty 2026-11-20); rewritten for v6.8.8.11 session 5, Gates C1 and C2 (Ty 12-22: a control is never a screen
// away from its label) — TIA's supporting pages in a real browser at 1440 and at 2560 px wide. Headless Chrome opens the real
// Abilities rooms and Memory page inside TaiWorkspaceFrame with the app's own stylesheet (tests/support/capability-rows-layout/
// entry.tsx, run by run.mjs). Abilities, Memory and Check-up's content are at most 1080 px wide; every source row holds its
// title, its one On switch, how she uses it and Cloud may see side by side, the switch within 720 px of the title; nothing
// spills out of a row, rows do not overlap, the page does not scroll sideways, no raw pill button; "Cannot run" only on the row
// whose macOS access was never asked (Calendar). NOT RUN (never a pass) where there is no Chromium. $0, no network.
import '../support/setup';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { proves, notRun, finishEvidenceSuite } from '../support/evidence';

type Box = { left: number; top: number; right: number; bottom: number; width: number; height: number };
type Row = { id: string; cls: string; row: Box; title: Box | null; says: Box | null; control: Box | null; runs: Box | null; cloud: Box | null; onSwitches: number; cannotRun: boolean; out: number };
type Shot = { width: number; scrollWidth: number; widths: Record<string, number>; rows: Row[]; rawPills: number };
type Result = { notRun?: string; failed?: string; errors?: string[]; w1440?: Shot; w2560?: Shot };

const S = { claim: 'v688.k2.one_row_per_capability', evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'>, id: 'v688.k2.capability_rows_line_up_at_1440_and_2560_px',
  sourceRef: 'TaiCapabilitiesView + TaiReadersPanel → TaiCapabilityRow SourceRow; TaiWorkspaceFrame; styles/98-v68811-tia-pages.css; headless Chrome at 1440 and 2560 px' };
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
    for (const [page, w] of Object.entries(s.widths)) assert.ok(w > 400 && w <= 1080.5, `${px} ${page}: a reading width (${Math.round(w)})`);
    assert.ok(s.rows.length >= 15, `${px}: ${s.rows.length} rows`);
    const ids = s.rows.map(x => x.id);
    for (const id of ['sense.reminders.read', 'sense.contacts.read', 'browser.open', 'sense.calendar.read', 'sense.spotlight.search']) assert.ok(ids.includes(id), `${px}: ${id} has a row`);
    assert.equal(ids.filter(id => id === 'sense.reminders.read').length, 1, `${px}: Reminders once`);
    for (const x of s.rows) {
      const what = `${px} ${x.id}`;
      assert.match(x.cls, /\btai-source\b/, `${what}: the source row`);
      assert.ok(x.row.width <= 1080.5, `${what}: the row is bounded (${Math.round(x.row.width)})`);
      assert.ok(x.title && x.control && x.runs && x.cloud, `${what}: title, switch, how she uses it and Cloud may see are drawn`);
      assert.ok(x.onSwitches <= 1, `${what}: one On switch at most`);   // one LocAI needs says Always on instead
      assert.ok(x.control!.left - x.title!.left <= 720, `${what}: the switch is near its title (${Math.round(x.control!.left - x.title!.left)} px)`);
      const middle = (b: Box) => (b.top + b.bottom) / 2;
      assert.ok(Math.abs(middle(x.control!) - middle(x.runs!)) <= 24 && x.runs!.left >= x.control!.right - 0.5 && x.cloud!.left >= x.runs!.right - 0.5, `${what}: the three answers stand side by side`);
      assert.equal(x.out, 0, `${what}: nothing spills out of the row`);
    }
    for (let i = 0; i < s.rows.length; i++) for (let j = i + 1; j < s.rows.length; j++) {
      const a = s.rows[i]!.row, b = s.rows[j]!.row, overlap = a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
      assert.ok(!overlap, `${px}: ${s.rows[i]!.id} and ${s.rows[j]!.id} overlap`);
    }
    assert.deepEqual(s.rows.filter(x => x.cannotRun).map(x => x.id), ['sense.calendar.read'], `${px}: "Cannot run" only where macOS has not granted access`);
  }
});
finishEvidenceSuite('v6.8.8 K2 — Abilities and Memory keep a reading width: one row per source, its switch beside its title (headless Chrome, 1440 and 2560 px)');
