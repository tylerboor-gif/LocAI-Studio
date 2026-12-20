// v6.8.8.9 session 10 (Z1, Z2) — TIA › Abilities in a real browser at 1440 and at 2560 px wide. Headless Chrome opens the real
// TaiCapabilitiesWorkspace (it opens on Controls) with the app's own stylesheet (tests/support/controls-layout/entry.tsx, run by
// run.mjs). Cause it guards (his screenshot of 12-19): the Controls page's root was `tai-controls`, the side rail's name, whose
// rules (51-v681-tai.css: flex-wrap, centred) shrank every block to its content: four readouts stacked in one narrow column and
// the masters squeezed into the middle of a 2,576-pixel page. Checked: the page's root is its own name and as wide as the page;
// the four readouts are in one row (equal tops, left to right, inside the page); each section's card grid is as wide as the
// page's content (within 4 px); the masters four across in two rows; the sections in the board's order; no sideways scroll.
// Z2: This Mac's Mac commands card is a card of This Mac's own grid, in no other card, one column wide like its neighbours, and
// no longer three to seven times their height (at most 480 px). NOT RUN (never a pass) where there is no Chromium. $0, no
// network, no picture kept.
import '../support/setup';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { proves, notRun, finishEvidenceSuite } from '../support/evidence';

type Box = { left: number; top: number; right: number; bottom: number; width: number; height: number };
type Controls = { width: number; scrollWidth: number; rootClass: string | null; root: Box | null; rootContent: Box | null; readouts: Array<{ id: string; box: Box }>; strip: Box | null;
  groups: Array<{ id: string; box: Box | null; grid: Box | null }>; masters: Array<{ id: string; box: Box }>; alwaysAsks: Box | null };
type Mac = { width: number; scrollWidth: number; grid: Box | null; card: Box | null; inGrid: boolean; cardInCard: boolean; cards: Array<{ cls: string; mac: boolean; box: Box }> };
type Result = { notRun?: string; failed?: string; errors?: string[]; w1440?: { controls: Controls; mac: Mac }; w2560?: { controls: Controls; mac: Mac } };

const S = { claim: 'v6889.s10.z1.controls_fills_its_page', evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'>, id: 'v6889.s10.z1.controls_fills_its_page_and_the_mac_commands_card_stacks_at_1440_and_2560_px',
  sourceRef: 'TaiControls.tsx (tai-controls-page) + 96-v6889-tai-controls.css; MacCommandPills.tsx in TaiCapabilitiesView\'s This Mac grid; headless Chrome at 1440 and 2560 px' };
const run = spawnSync(process.execPath, [join(process.cwd(), 'tests/support/controls-layout/run.mjs')], { encoding: 'utf8', timeout: 180_000, maxBuffer: 1 << 24 });
const line = run.stdout.trim().split('\n').filter(l => l.startsWith('{')).at(-1);
let r: Result = {};
try { r = line ? JSON.parse(line) as Result : { failed: `no result: ${run.stderr.slice(0, 300)}` }; } catch { r = { failed: `unreadable result: ${String(line).slice(0, 200)}` }; }

if (r.notRun) notRun(S, `headless Chrome not available: ${r.notRun}`);
else proves(S, () => {
  assert.equal(r.failed, undefined, r.failed);
  assert.deepEqual(r.errors, [], 'the page threw nothing');
  const near = (a: number, b: number, px: number) => Math.abs(a - b) <= px;
  for (const key of ['w1440', 'w2560'] as const) {
    const px = key === 'w1440' ? 1440 : 2560, c = r[key]?.controls, m = r[key]?.mac;
    assert.ok(c && m, `${px}: measured`); assert.equal(c.width, px, `${px}: the window is ${px} px wide`);
    assert.ok(c.scrollWidth <= px && m.scrollWidth <= px, `${px}: no sideways scroll (${c.scrollWidth}, ${m.scrollWidth})`);
    // the page's own root, as wide as the page
    assert.equal(c.rootClass, 'tai-controls-page', `${px}: the page's own root name`);
    const page = c.rootContent!; assert.ok(page.width >= px - 48 - 4, `${px}: the page's root takes the page's width (${Math.round(page.width)} of ${px - 48})`);
    // the four readouts in one row
    assert.deepEqual(c.readouts.map(x => x.id), ['leaves', 'spend', 'own', 'listening'], `${px}: the four readouts`);
    const top0 = c.readouts[0]!.box.top;
    assert.ok(c.readouts.every(x => near(x.box.top, top0, 0.5)), `${px}: the readouts in one row (tops ${c.readouts.map(x => Math.round(x.box.top)).join(', ')})`);
    for (let i = 1; i < 4; i++) assert.ok(c.readouts[i]!.box.left >= c.readouts[i - 1]!.box.right - 0.5, `${px}: readout ${i + 1} beside readout ${i}`);
    assert.ok(near(c.readouts[0]!.box.left, page.left, 1) && near(c.readouts[3]!.box.right, page.right, 1), `${px}: the readouts span the page (${Math.round(c.readouts[0]!.box.left)}–${Math.round(c.readouts[3]!.box.right)} of ${Math.round(page.left)}–${Math.round(page.right)})`);
    // each section's grid is as wide as the page's content, in the board's order
    assert.deepEqual(c.groups.map(g => g.id), ['local', 'seat', 'cloud']);
    for (const g of c.groups) { assert.ok(g.box && g.grid, `${px}: ${g.id} drawn`); assert.ok(near(g.grid!.left, page.left, 4) && near(g.grid!.width, page.width, 4), `${px}: ${g.id}'s grid is as wide as the page's content (${Math.round(g.grid!.width)} of ${Math.round(page.width)})`); }
    assert.ok(c.readouts[0]!.box.bottom <= c.groups[0]!.box!.top && c.groups[0]!.box!.bottom <= c.groups[1]!.box!.top && c.groups[1]!.box!.bottom <= c.groups[2]!.box!.top, `${px}: readouts, TIA on this Mac, the brain in the seat, cloud and paid brains, in that order`);
    assert.ok(c.alwaysAsks && c.alwaysAsks.top >= c.groups[2]!.box!.bottom - 0.5 && near(c.alwaysAsks.left, page.left, 1), `${px}: the "always asks" line last, at the page's left`);
    // the masters four across, in two rows, across the page
    assert.equal(c.masters.length, 8, `${px}: eight masters`);
    const rows = [...new Set(c.masters.map(x => Math.round(x.box.top)))];
    assert.equal(rows.length, 2, `${px}: the masters in two rows (${rows.join(', ')})`);
    assert.equal(c.masters.filter(x => Math.round(x.box.top) === rows[0]).length, 4, `${px}: four in the first row`);
    assert.ok(near(c.masters[0]!.box.left, page.left, 1) && near(c.masters[3]!.box.right, page.right, 1), `${px}: the first row spans the page`);
    // Z2: the Mac commands card is one of This Mac's stacked cards
    assert.ok(m.inGrid && m.card && m.grid, `${px}: the Mac commands card is a card of This Mac's grid`);
    assert.equal(m.cardInCard, false, `${px}: in no other card`);
    const others = m.cards.filter(x => !x.mac);
    assert.ok(others.length >= 5 && others.every(x => /\bui-card\b/.test(x.cls)) && m.cards.find(x => x.mac)!.cls.split(' ').every(k => others[0]!.cls.split(' ').includes(k)), `${px}: the same shared Card as its neighbours`);
    assert.ok(near(m.card.width, others[0]!.box.width, 1), `${px}: one column wide, like its neighbours (${Math.round(m.card.width)} and ${Math.round(others[0]!.box.width)})`);
    assert.ok(m.card.height <= 480, `${px}: as compact as its neighbours, not a tall list (${Math.round(m.card.height)} px)`);
  }
});
finishEvidenceSuite('v6.8.8.9 session 10 (Z1, Z2) — Abilities › Controls fills its page, and the Mac commands card stacks with This Mac\'s cards, at 1440 and 2560 px (headless Chrome)');
