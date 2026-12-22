// v6.8.8.11 s5 (Gate C, rule 19): four rooms, nine masters; the Mac commands card is under Advanced.
// v6.8.8.11 Gate Z.0 (rule 19; Ty 12-22: her pages use the whole canvas): the 1080 px cap is gone and the page is measured at
// 900, 1100, 1440, 1720 and 2560 px: it is as wide as its canvas; the masters stand at most four across and never under about
// 300 px, so three by three is no longer promised; the four readouts are in one row from 1100 px (they wrap at 900).
// v6.8.8.9 session 10 (Z1, Z2) — TIA › Abilities in a real browser at 1440 and at 2560 px wide. Headless Chrome opens the real
// TaiCapabilitiesWorkspace (it opens on Controls) with the app's own stylesheet (tests/support/controls-layout/entry.tsx, run by
// run.mjs). Cause it guards (his screenshot of 12-19): the Controls page's root was `tai-controls`, the side rail's name, whose
// rules (51-v681-tai.css: flex-wrap, centred) shrank every block to its content: four readouts stacked in one narrow column and
// the masters squeezed into the middle of a 2,576-pixel page. Checked: the page's root is its own name and as wide as the page;
// the four readouts are in one row (equal tops, left to right, inside the page); each section's card grid is as wide as the
// page's content (within 4 px); the nine masters three by three; the sections in the board's order; no sideways scroll.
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
const WIDTHS = [900, 1100, 1440, 1720, 2560] as const;
type Result = { notRun?: string; failed?: string; errors?: string[] } & Partial<Record<`w${(typeof WIDTHS)[number]}`, { controls: Controls; mac: Mac }>>;

const S = { claim: 'v6889.s10.z1.controls_fills_its_page', evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'>, id: 'v6889.s10.z1.controls_fills_its_page_and_the_mac_commands_card_stacks_at_every_width',
  sourceRef: 'TaiControls.tsx (tai-controls-page) + 96-v6889-tai-controls.css; MacCommandPills.tsx in TaiCapabilitiesView\'s Advanced grid; headless Chrome at 900, 1100, 1440, 1720 and 2560 px' };
const run = spawnSync(process.execPath, [join(process.cwd(), 'tests/support/controls-layout/run.mjs')], { encoding: 'utf8', timeout: 180_000, maxBuffer: 1 << 24 });
const line = run.stdout.trim().split('\n').filter(l => l.startsWith('{')).at(-1);
let r: Result = {};
try { r = line ? JSON.parse(line) as Result : { failed: `no result: ${run.stderr.slice(0, 300)}` }; } catch { r = { failed: `unreadable result: ${String(line).slice(0, 200)}` }; }

if (r.notRun) notRun(S, `headless Chrome not available: ${r.notRun}`);
else proves(S, () => {
  assert.equal(r.failed, undefined, r.failed);
  assert.deepEqual(r.errors, [], 'the page threw nothing');
  const near = (a: number, b: number, px: number) => Math.abs(a - b) <= px;
  for (const px of WIDTHS) {
    const c = r[`w${px}`]?.controls, m = r[`w${px}`]?.mac;
    assert.ok(c && m, `${px}: measured`); assert.equal(c.width, px, `${px}: the window is ${px} px wide`);
    assert.ok(c.scrollWidth <= px && m.scrollWidth <= px, `${px}: no sideways scroll (${c.scrollWidth}, ${m.scrollWidth})`);
    // the page's own root, as wide as the page
    assert.equal(c.rootClass, 'tai-controls-page', `${px}: the page's own root name`);
    const page = c.rootContent!; assert.ok(page.width >= px - 48 - 40 && page.width <= px - 48 + 0.5, `${px}: the page fills its canvas (${Math.round(page.width)})`);
    // the four readouts, in one row where there is room for four
    assert.deepEqual(c.readouts.map(x => x.id), ['leaves', 'spend', 'own', 'listening'], `${px}: the four readouts`);
    assert.ok(c.readouts.every(x => x.box.left >= page.left - 1 && x.box.right <= page.right + 1), `${px}: every readout inside the page`);
    if (px >= 1100) {
      const top0 = c.readouts[0]!.box.top;
      assert.ok(c.readouts.every(x => near(x.box.top, top0, 0.5)), `${px}: the readouts in one row (tops ${c.readouts.map(x => Math.round(x.box.top)).join(', ')})`);
      for (let i = 1; i < 4; i++) assert.ok(c.readouts[i]!.box.left >= c.readouts[i - 1]!.box.right - 0.5, `${px}: readout ${i + 1} beside readout ${i}`);
      assert.ok(near(c.readouts[0]!.box.left, page.left, 1) && near(c.readouts[3]!.box.right, page.right, 1), `${px}: the readouts span the page (${Math.round(c.readouts[0]!.box.left)}–${Math.round(c.readouts[3]!.box.right)} of ${Math.round(page.left)}–${Math.round(page.right)})`);
    }
    // each section's grid is as wide as the page's content, in the board's order
    assert.deepEqual(c.groups.map(g => g.id), ['masters']);
    for (const g of c.groups) { assert.ok(g.box && g.grid, `${px}: ${g.id} drawn`); assert.ok(near(g.grid!.left, page.left, 4) && near(g.grid!.width, page.width, 4), `${px}: ${g.id}'s grid is as wide as the page's content (${Math.round(g.grid!.width)} of ${Math.round(page.width)})`); }
    assert.ok(c.readouts[0]!.box.bottom <= c.groups[0]!.box!.top, `${px}: the readouts, then the masters`);
    assert.ok(c.alwaysAsks && c.alwaysAsks.top >= c.groups[0]!.box!.bottom - 0.5 && near(c.alwaysAsks.left, page.left, 1), `${px}: the "always asks" line last, at the page's left`);
    // the nine masters: two to four across, none squeezed, the first row across the whole page
    assert.equal(c.masters.length, 9, `${px}: nine masters`);
    const tops = [...new Set(c.masters.map(x => Math.round(x.box.top)))], first = c.masters.filter(x => Math.round(x.box.top) === tops[0]);
    assert.ok(first.length >= 2 && first.length <= 4, `${px}: at most four across (${first.length})`);
    assert.ok(c.masters.every(x => x.box.width >= 300 - 4), `${px}: none under about 300 px (${Math.round(Math.min(...c.masters.map(x => x.box.width)))})`);
    if (px >= 1440) assert.equal(first.length, 4, `${px}: four across on a wide page`);
    assert.ok(near(first[0]!.box.left, page.left, 1) && near(first.at(-1)!.box.right, page.right, 1), `${px}: the first row spans the page`);
    assert.ok(m.inGrid && m.card && m.grid, `${px}: the Mac commands card is a card of Advanced's grid`);
    assert.equal(m.cardInCard, false, `${px}: in no other card`);
    const others = m.cards.filter(x => !x.mac);
    assert.ok(others.length >= 2 && others.every(x => /\bui-card\b/.test(x.cls)) && m.cards.find(x => x.mac)!.cls.split(' ').every(k => others[0]!.cls.split(' ').includes(k)), `${px}: the same shared Card as its neighbours`);
    assert.ok(near(m.card.width, others[0]!.box.width, 1), `${px}: one column wide, like its neighbours (${Math.round(m.card.width)} and ${Math.round(others[0]!.box.width)})`);
    assert.ok(m.card.height <= 480, `${px}: as compact as its neighbours, not a tall list (${Math.round(m.card.height)} px)`);
  }
});
finishEvidenceSuite('v6.8.8.9 session 10 (Z1, Z2) — Abilities › Controls fills its page, and the Mac commands card stacks with Advanced\'s cards, at 900 to 2560 px (headless Chrome)');
