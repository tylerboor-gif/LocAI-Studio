// v6.8.5.3 Gate P review — Mini TAI placement v2 (useTaiDock taiDockPlan + gatherDockObstacles). TAI respects composers
// first (hard: never overlapped by orb + ring), then takes the least crowded spot (soft overlap is a penalty), shrinking
// before covering content, with hysteresis. Real per-space browser geometry is in docs/build-contract/v6.8.5.3/GATE-P2.md.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { taiDockPlan, taiDockRegion, gatherDockObstacles, TAI_RING_SCALE } from '../../src/components/tai/useTaiDock';
import { proves, provesStatic, finishEvidenceSuite } from '../support/evidence';

type R = { left: number; top: number; right: number; bottom: number };
const footprint = (size: number) => ({ width: size * TAI_RING_SCALE, height: size * TAI_RING_SCALE + 40 });
const inter = (a: R, l: number, t: number, w: number, h: number) => !(l + w <= a.left || l >= a.right || t + h <= a.top || t >= a.bottom);
const softArea = (soft: R[], l: number, t: number, w: number, h: number) => soft.reduce((n, r) => n + Math.max(0, Math.min(r.right, l + w) - Math.max(r.left, l)) * Math.max(0, Math.min(r.bottom, t + h) - Math.max(r.top, t)), 0);

/* A chat space at 1920×1080: left nav, right rail, a bottom composer spanning the column, messages above it. */
const sidebar = { left: 0, top: 52, right: 224, bottom: 1080 }, rail = { left: 1648, top: 52, right: 1920, bottom: 1080 };
const composer = { left: 240, top: 920, right: 1630, bottom: 1060 }, topbar = { left: 0, top: 0, right: 1920, bottom: 52 };
const messages: R[] = Array.from({ length: 8 }, (_, i) => ({ left: i % 2 ? 900 : 440, top: 80 + i * 100, right: i % 2 ? 1620 : 980, bottom: 160 + i * 100 }));

proves({ claim: undefined as never, id: 'v6853.p2.composers_first_then_least_crowded', evidence: 'production-behavior', sourceRef: 'useTaiDock.taiDockPlan' }, () => {
  const hard = [sidebar, rail, composer, topbar];
  const t0 = performance.now();
  const plan = taiDockPlan({ width: 1920, height: 1080, hard, soft: messages, footprint })!;
  const cost = performance.now() - t0;
  const f = footprint(plan.size);
  for (const r of hard) assert.ok(!inter(r, plan.left, plan.top, f.width, f.height), 'orb + ring never intersects a hard obstacle (composer, rail, nav, top bar)');
  // The old first-fit (bottom-left, hard = panes only — no composer) lands on the composer.
  const old = taiDockRegion(1920, 1080, footprint(164), [sidebar, rail])!;
  assert.ok(inter(composer, old.left, old.top, footprint(164).width, footprint(164).height), 'v1 placed TAI on the composer');
  const oldSoft = softArea(messages, old.left, old.top, footprint(164).width, footprint(164).height);
  console.log(`  placement v2: ${JSON.stringify(plan)} · v1 bottom-left soft=${oldSoft} · ${cost.toFixed(2)} ms`);
  assert.ok(plan.soft <= oldSoft, 'never more crowded than the old bottom-left choice');
  assert.ok(cost < 4, `placement within the 4 ms budget (${cost.toFixed(2)} ms)`);
});

proves({ claim: undefined as never, id: 'v6853.p2.shrink_before_covering_and_fallback', evidence: 'production-behavior', sourceRef: 'useTaiDock.taiDockPlan size ladder' }, () => {
  // Content everywhere except a 120 px pocket: a smaller orb that covers nothing beats a large one that covers text.
  const W = 900, H = 700, pocket = { left: 16, top: 470, w: 150, h: 214 };
  const soft: R[] = [{ left: 0, top: 0, right: W, bottom: pocket.top }, { left: pocket.left + pocket.w + 4, top: pocket.top, right: W, bottom: H }];
  const p = taiDockPlan({ width: W, height: H, hard: [], soft, footprint })!;
  assert.equal(p.clean, true); assert.ok(p.size < 164 && p.size >= 128, `shrank to ${p.size} (never below 128) instead of covering content`);
  // Fully crowded: the least-crowded spot at his smallest allowed size (128 px).
  const crowded = taiDockPlan({ width: W, height: H, hard: [], soft: [{ left: 0, top: 0, right: W, bottom: H }], footprint })!;
  assert.equal(crowded.clean, false); assert.equal(crowded.size, 128, 'the floor is 128 px: smaller would diminish him (owner)');
  // A viewport-covering dialog: no safe region (the host keeps the last placement; dialogs paint above TAI).
  assert.equal(taiDockPlan({ width: W, height: H, hard: [{ left: 0, top: 0, right: W, bottom: H }], soft: [], footprint }), null);
});

proves({ claim: undefined as never, id: 'v6853.p2.hysteresis_no_wander_no_oscillation', evidence: 'production-behavior', sourceRef: 'useTaiDock.taiDockPlan last-position term' }, () => {
  const hard = [sidebar, rail, composer, topbar];
  const first = taiDockPlan({ width: 1920, height: 1080, hard, soft: messages, footprint })!;
  const last = { left: first.left, top: first.top, size: first.size };
  // Unrelated soft movement (a new message elsewhere) does not move him; re-running is a fixed point.
  const again = taiDockPlan({ width: 1920, height: 1080, hard, soft: [...messages, { left: 1200, top: 60, right: 1600, bottom: 120 }], footprint, last })!;
  assert.deepEqual([again.left, again.top, again.size], [last.left, last.top, last.size]);
  const twice = taiDockPlan({ width: 1920, height: 1080, hard, soft: messages, footprint, last: { left: again.left, top: again.top, size: again.size } })!;
  assert.deepEqual([twice.left, twice.top], [again.left, again.top], 'no oscillation');
  // A composer that GROWS over him (six-line draft) forces a move; one that does not reach him does not.
  const grownFar = { ...composer, top: 860 };
  const still = taiDockPlan({ width: 1920, height: 1080, hard: [sidebar, rail, grownFar, topbar], soft: messages, footprint, last })!;
  if (!inter(grownFar, last.left, last.top, footprint(last.size).width + 16, footprint(last.size).height + 16)) assert.deepEqual([still.left, still.top], [last.left, last.top], 'growth elsewhere: no relocation');
  const over = { left: last.left - 10, top: last.top - 10, right: last.left + 400, bottom: 1060 };
  const moved = taiDockPlan({ width: 1920, height: 1080, hard: [sidebar, rail, composer, topbar, over], soft: messages, footprint, last })!;
  const f = footprint(moved.size);
  assert.ok(!inter(over, moved.left, moved.top, f.width, f.height), 'a composer grown over him moves him');
});

proves({ claim: undefined as never, id: 'v6853.p2.every_text_entry_is_hard', evidence: 'production-behavior', sourceRef: 'useTaiDock.gatherDockObstacles (generic future-composer guard)' }, () => {
  const g = globalThis as { getComputedStyle?: unknown }, old = g.getComputedStyle;
  g.getComputedStyle = () => ({ display: 'block', visibility: 'visible' });
  Object.assign(globalThis, { innerWidth: 1920, innerHeight: 1080 });
  const box = (el: Element, r: R) => { (el as HTMLElement).getBoundingClientRect = () => ({ ...r, x: r.left, y: r.top, width: r.right - r.left, height: r.bottom - r.top, toJSON() {} }) as DOMRect; };
  const root = document.createElement('div'); root.className = 'main-content'; document.body.append(root);
  try {
    root.innerHTML = '<div class="mystery-bar"><input type="text"></div><form class="f"><textarea></textarea></form><div data-tai-avoid></div><div contenteditable="true"></div><p>hello</p><div class="tai-dock"><textarea></textarea></div><section data-desk-lab><div class="ui-button-row"><button>Submit simulation</button></div></section>';
    const [bar, input] = [root.querySelector('.mystery-bar')!, root.querySelector('input')!];
    box(bar, { left: 10, top: 10, right: 400, bottom: 60 }); box(input, { left: 20, top: 20, right: 390, bottom: 50 });
    box(root.querySelector('form')!, { left: 10, top: 100, right: 500, bottom: 200 }); box(root.querySelector('form textarea')!, { left: 20, top: 110, right: 490, bottom: 190 });
    box(root.querySelector('[data-tai-avoid]')!, { left: 600, top: 600, right: 900, bottom: 700 });
    box(root.querySelector('[contenteditable]')!, { left: 1000, top: 10, right: 1200, bottom: 50 });
    box(root.querySelector('p')!, { left: 10, top: 300, right: 300, bottom: 330 });
    const dock = root.querySelector('.tai-dock')!; box(dock, { left: 1500, top: 800, right: 1700, bottom: 1000 }); box(dock.querySelector('textarea')!, { left: 1510, top: 810, right: 1690, bottom: 990 });
    box(root.querySelector('[data-desk-lab] button')!, { left: 600, top: 400, right: 750, bottom: 440 });
    const o = gatherDockObstacles(document, dock);
    const covered = (r: R) => o.hard.some(h => h.left <= r.left && h.top <= r.top && h.right >= r.right && h.bottom >= r.bottom);
    for (const r of [{ left: 20, top: 20, right: 390, bottom: 50 }, { left: 20, top: 110, right: 490, bottom: 190 }, { left: 1000, top: 10, right: 1200, bottom: 50 }]) assert.ok(covered(r), `visible text entry ${JSON.stringify(r)} is covered by a hard rect`);
    assert.ok(covered({ left: 600, top: 600, right: 900, bottom: 700 }), '[data-tai-avoid] composer is hard');
    assert.ok(covered({ left: 600, top: 400, right: 750, bottom: 440 }), 'Desk Lab gesture/rehearsal controls are hard obstacles');
    assert.ok(!o.hard.some(h => h.left >= 1500), "TAI's own whisper composer is never an obstacle to himself");
    assert.ok(o.soft.some(s => s.left === 10 && s.top === 300), 'text blocks are soft');
  } finally { root.remove(); g.getComputedStyle = old; }
});

proves({ claim: undefined as never, id: 'v6853.d2.sidebar_bottom_is_an_owner_spot', evidence: 'production-behavior', sourceRef: 'useTaiDock.gatherDockObstacles ownerHard (owner note: Mini may rest at the sidebar bottom)' }, () => {
  const g = globalThis as { getComputedStyle?: unknown }, old = g.getComputedStyle;
  g.getComputedStyle = () => ({ display: 'block', visibility: 'visible' });
  Object.assign(globalThis, { innerWidth: 1440, innerHeight: 900 });
  const box = (el: Element, r: R) => { (el as HTMLElement).getBoundingClientRect = () => ({ ...r, x: r.left, y: r.top, width: r.right - r.left, height: r.bottom - r.top, toJSON() {} }) as DOMRect; };
  const shell = document.createElement('div'); document.body.append(shell);
  try {
    shell.innerHTML = '<aside class="sidebar"><button>Mission Control</button><button>Squad</button></aside><div class="tai-dock"></div>';
    const side = shell.querySelector('.sidebar')!, [a, b] = [...side.querySelectorAll('button')];
    box(side, { left: 0, top: 52, right: 224, bottom: 900 }); box(a, { left: 12, top: 94, right: 218, bottom: 134 }); box(b, { left: 12, top: 526, right: 218, bottom: 566 });
    const dock = shell.querySelector('.tai-dock')!; box(dock, { left: 1200, top: 600, right: 1364, bottom: 834 });
    const o = gatherDockObstacles(document, dock);
    assert.ok(o.hard.some(h => h.left === 0 && h.bottom === 900), 'automatic placement keeps the whole sidebar hard (the open field is preferred)');
    const own = o.ownerHard.find(h => h.left === 0 && h.top === 52)!;
    assert.equal(own.bottom, 566 + 12, 'an owner-chosen spot may use the sidebar below its last tab, never over a tab');
    assert.ok(taiDockPlan({ width: 1440, height: 900, hard: [own], soft: [], footprint: s => ({ width: s * TAI_RING_SCALE, height: s * TAI_RING_SCALE + 50 }), last: null }), 'the trimmed sidebar still leaves a plan');
  } finally { shell.remove(); g.getComputedStyle = old; }
});

provesStatic({ claim: undefined as never, id: 'v6853.p2.one_layer_rule_and_tagged_composers', sourceRef: 'src/styles/71-v6852-void.css; data-tai-avoid in every space composer' }, () => {
  const css = readFileSync('src/styles/71-v6852-void.css', 'utf8');
  assert.match(css, /\.tai-dock \{ z-index: var\(--tai-dock-layer\); \}/); assert.match(css, /\[data-tai-avoid\] \{ z-index: var\(--tai-composer-layer\); \}/);
  assert.match(css, /--tai-dock-layer: 48; --tai-composer-layer: 58;/, 'below fixed command bars (50), composers and dialogs');
  for (const f of ['src/pages/Chat.tsx', 'src/pages/Compare.tsx', 'src/components/ProjectWorkspace.tsx', 'src/components/RoundtableWorkspace.tsx', 'src/components/FloatingCommandBar.tsx', 'src/components/HubWorkspace.tsx', 'src/components/LabComposer.tsx'])
    assert.match(readFileSync(f, 'utf8'), /data-tai-avoid/, `${f} tags its composer`);
});

finishEvidenceSuite('v6.8.5.3 Gate P review — Mini TAI placement v2 (pure planner + obstacle gathering; browser matrix in GATE-P2.md)');
