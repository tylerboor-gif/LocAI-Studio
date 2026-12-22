// v6.8.8 K2 (item 9, Ty 2026-11-20: a control is never a screen away from its label); rewritten for v6.8.8.11 Gate Z.0 (Ty
// 12-22: her pages use the whole canvas; the 1080 px cap is gone) — TIA's supporting pages in a real browser at 900, 1100, 1440,
// 1720 and 2560 px wide. Headless Chrome opens the real Abilities rooms and Memory page inside TaiWorkspaceFrame with the app's
// own stylesheet (tests/support/capability-rows-layout/entry.tsx, run by run.mjs). Abilities, Memory and Check-up's content fill
// their canvas at every width; Permissions' groups stand in more than one column on a wide page and one on a narrow one;
// Automations stands beside the rest when there is room; Memory's list, inspector and Briefing Card are three, two or one
// across. Every source row holds its title, its one On switch, how she uses it and Cloud may see side by side under the same
// words, the switch within 720 px of the title; nothing spills out of a row, rows do not overlap, the page does not scroll
// sideways, no raw pill button; "Cannot run" only on the row whose macOS access was never asked (Calendar). NOT RUN (never a
// pass) where there is no Chromium. $0, no network.
import '../support/setup';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { proves, notRun, finishEvidenceSuite } from '../support/evidence';

type Box = { left: number; top: number; right: number; bottom: number; width: number; height: number };
type Row = { id: string; cls: string; row: Box; title: Box | null; says: Box | null; control: Box | null; runs: Box | null; cloud: Box | null; onSwitches: number; cannotRun: boolean; out: number };
type Shot = { width: number; scrollWidth: number; widths: Record<string, number>; canvas: Record<string, number>; lens: number; groups: Box[]; perms: Box | null; split: Box[]; memory: Array<Box | null>; rows: Row[]; rawPills: number };
const WIDTHS = [900, 1100, 1440, 1720, 2560] as const;
type Result = { notRun?: string; failed?: string; errors?: string[] } & Partial<Record<`w${(typeof WIDTHS)[number]}`, Shot>>;

const S = { claim: 'v688.k2.one_row_per_capability', evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'>, id: 'v688.k2.her_pages_fill_their_canvas_at_every_width',
  sourceRef: 'TaiCapabilitiesView + TaiReadersPanel → TaiCapabilityRow SourceRow; TaiWorkspaceFrame; styles/98-v68811-tia-pages.css; headless Chrome at 900, 1100, 1440, 1720 and 2560 px' };
const run = spawnSync(process.execPath, [join(process.cwd(), 'tests/support/capability-rows-layout/run.mjs')], { encoding: 'utf8', timeout: 180_000, maxBuffer: 1 << 24 });
const line = run.stdout.trim().split('\n').filter(l => l.startsWith('{')).at(-1);
let r: Result = {};
try { r = line ? JSON.parse(line) as Result : { failed: `no result: ${run.stderr.slice(0, 300)}` }; } catch { r = { failed: `unreadable result: ${String(line).slice(0, 200)}` }; }

if (r.notRun) notRun(S, `headless Chrome not available: ${r.notRun}`);
else proves(S, () => {
  assert.equal(r.failed, undefined, r.failed);
  assert.deepEqual(r.errors, [], 'the page threw nothing');
  const within = (outer: Box, inner: Box, what: string) => assert.ok(inner.left >= outer.left - 0.5 && inner.right <= outer.right + 0.5 && inner.top >= outer.top - 0.5 && inner.bottom <= outer.bottom + 0.5, `${what}: ${JSON.stringify(inner)} inside ${JSON.stringify(outer)}`);
  const columns = (boxes: Box[]) => new Set(boxes.map(b => Math.round(b.left))).size;
  for (const px of WIDTHS) {
    const s = r[`w${px}`]!;
    assert.ok(s, `${px}: measured`); assert.equal(s.width, px, `${px}: the window is ${px} px wide`);
    assert.ok(s.scrollWidth <= px, `${px}: no sideways scroll (${s.scrollWidth})`);
    assert.equal(s.rawPills, 0, `${px}: no raw pill button`);
    // the whole canvas: no page stops short of the room it has, whatever the window
    for (const [page, room] of Object.entries(s.canvas)) assert.ok(room >= px - 90 && s.widths[page]! >= room - 4, `${px} ${page}: fills its canvas (${Math.round(s.widths[page]!)} of ${Math.round(room)})`);
    assert.ok(s.lens >= px - 60 && s.widths.checkup! >= s.lens - 4, `${px} checkup: fills its page (${Math.round(s.widths.checkup!)} of ${Math.round(s.lens)})`);
    // Permissions & Sources: groups side by side when there is room for two, one under the other when there is not
    assert.ok(s.groups.length >= 5 && s.perms, `${px}: the source groups`);
    const across = columns(s.groups);
    if (px >= 1440) assert.ok(across >= 2, `${px}: more than one column (${across})`);
    if (px <= 900) assert.equal(across, 1, `${px}: one column (${across})`);
    assert.ok(s.groups.every(g => g.left >= s.perms!.left - 0.5 && g.right <= s.perms!.right + 0.5), `${px}: every group inside the page`);
    // Automations & Retention: two sides on a wide page, one under the other on a narrow one
    assert.equal(s.split.length, 2, `${px}: two sides`);
    if (px >= 1440) assert.ok(s.split[1]!.left >= s.split[0]!.right - 0.5, `${px}: side by side`);
    if (px <= 900) assert.ok(s.split[1]!.top >= s.split[0]!.bottom - 0.5, `${px}: one under the other`);
    // Memory: the list, the inspector and the Briefing Card
    const [side, pane, brief] = s.memory;
    assert.ok(side && pane, `${px}: the list and the inspector`);
    if (px >= 1440) { assert.ok(brief && pane!.left >= side!.right - 0.5 && brief.left >= pane!.right - 0.5, `${px}: three across`); }
    else { assert.equal(brief, null, `${px}: the card waits for its button`); assert.ok(pane!.left >= side!.right - 0.5, `${px}: the list beside the inspector`); }
  }
});
if (!r.notRun) proves({ ...S, id: 'v688.k2.each_source_row_keeps_its_switch_beside_its_title_and_its_three_answers_side_by_side' }, () => {
  assert.equal(r.failed, undefined, r.failed);
  for (const px of WIDTHS) {
    const s = r[`w${px}`]!;
    assert.ok(s.rows.length >= 15, `${px}: ${s.rows.length} rows`);
    const ids = s.rows.map(x => x.id);
    for (const id of ['sense.reminders.read', 'sense.contacts.read', 'browser.open', 'sense.calendar.read', 'sense.spotlight.search']) assert.ok(ids.includes(id), `${px}: ${id} has a row`);
    assert.equal(ids.filter(id => id === 'sense.reminders.read').length, 1, `${px}: Reminders once`);
    for (const x of s.rows) {
      const what = `${px} ${x.id}`;
      assert.match(x.cls, /\btai-source\b/, `${what}: the source row`);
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
  // said together, so one run names every width and row that fails it
  const below = WIDTHS.flatMap(px => { const out = r[`w${px}`]!.rows.filter(x => x.control!.left < x.title!.right - 0.5); return out.length ? [`${px} px: ${out.length} of ${r[`w${px}`]!.rows.length} rows (row ${Math.round(out[0]!.row.width)} px, e.g. ${out[0]!.id})`] : []; });
  assert.deepEqual(below, [], 'each switch stands beside its title, not under it');
});
finishEvidenceSuite('v6.8.8 K2 — her pages fill their canvas: one row per source, its switch beside its title (headless Chrome, 900 to 2560 px)');
