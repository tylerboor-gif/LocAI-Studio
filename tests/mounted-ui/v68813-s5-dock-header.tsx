// v6.8.8.13 session 5, Gate C (C4, Ty's smoke): a page's head and its tool lines are measured by what they show, not as one block, so
// Mini TIA may stand in their blank. Real: StudioPageHeader's own nested markup (rendered once from the real component), shownIn,
// gatherDockObstacles, taiDockPlan, the useTaiDock hook and its Move control. Stand-ins: rectangles for layout, a Range that says where
// each element's words are, mocked timers. No browser, no pixels claimed, $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mock } from 'node:test';
import React, { act, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { gatherDockObstacles, shownIn, useTaiDock, HEAD_STRIP, __resetTaiDockForTests, TAI_RING_SCALE, type TaiDockMover } from '../../src/components/tai/useTaiDock';
import { __resetHorizonForTests } from '../../src/components/tai/horizon/horizonBus';
import { StudioPageHeader } from '../../src/components/StudioRail';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

type R = { left: number; top: number; right: number; bottom: number };
const domWindow = document.defaultView!;
/* linkedom names the observed node (the body) as a childList record's target; a browser names the parent the node went into, which the
   dock reads. This observer hands on the browser's target. A text node's new words are, to linkedom, a childList record of that node
   "removed" while it stays where it is; a browser gives a characterData record on the text node, and only to an observer that asked
   for one. This observer does that too. */
const Lined = (domWindow as unknown as { MutationObserver: typeof MutationObserver }).MutationObserver;
class BrowserLikeObserver {
  private of: MutationObserver;
  private words = false;
  constructor(callback: MutationCallback) {
    this.of = new Lined((records, me) => {
      const seen = records.flatMap(r => {
        const changed = r.type === 'childList' && !r.addedNodes.length && r.removedNodes[0]?.nodeType === 3 && r.removedNodes[0].parentNode ? r.removedNodes[0] : null;
        if (changed) return this.words ? [{ type: 'characterData', target: changed, addedNodes: [], removedNodes: [] } as unknown as MutationRecord] : [];
        return [r.type === 'childList' && r.addedNodes[0]?.parentNode ? { type: r.type, target: r.addedNodes[0].parentNode, addedNodes: r.addedNodes, removedNodes: r.removedNodes } as MutationRecord : r];
      });
      if (seen.length) callback(seen, me);
    });
  }
  observe(target: Node, options?: MutationObserverInit) { this.words = !!options?.characterData; this.of.observe(target, { ...options }); }
  disconnect() { this.of.disconnect(); }
}
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node, MutationObserver: BrowserLikeObserver });
Object.assign(globalThis, { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) });
const asRect = (r: R) => ({ ...r, x: r.left, y: r.top, width: r.right - r.left, height: r.bottom - r.top, toJSON() {} }) as DOMRect;
const NOTHING: R = { left: 0, top: 0, right: 0, bottom: 0 };
/** An element is where the fixture put it (set on the element itself, so it holds for every kind of element). */
const box = (el: Element | null | undefined, r: R) => { assert.ok(el, 'an element to place'); (el as HTMLElement).getBoundingClientRect = () => asRect(r); };
/** Where an element's words are, when that is narrower than its box. */
const words = new WeakMap<Element, R>();
const elementProto = Object.getPrototypeOf(document.createElement('div'));
elementProto.getBoundingClientRect = function (this: HTMLElement) {
  const dock = this.closest?.('.tai-dock') as HTMLElement | null;
  if (dock) { const left = parseFloat(dock.style.left) || 0, top = parseFloat(dock.style.top) || 0, w = parseFloat(dock.style.width) || 0; return asRect({ left, top, right: left + w, bottom: top + w }); }
  return asRect(NOTHING);
};
Object.defineProperties(elementProto, { offsetHeight: { configurable: true, get: () => 0 }, offsetWidth: { configurable: true, get: () => 0 } });
(document as unknown as { createRange: unknown }).createRange = () => { let of: Element; return { selectNodeContents: (el: Element) => { of = el; }, getBoundingClientRect: () => asRect(words.get(of) ?? NOTHING) }; };
globalThis.fetch = (async () => { throw new Error('no network in this proof'); }) as typeof fetch;

const W = 1440, H = 900;
Object.assign(globalThis, { innerWidth: W, innerHeight: H });
const overlaps = (a: R, b: R) => !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
const grow = (r: R, by: number): R => ({ left: r.left - by, top: r.top - by, right: r.right + by, bottom: r.bottom + by });
const within = (outer: R, inner: R) => inner.left >= outer.left && inner.top >= outer.top && inner.right <= outer.right && inner.bottom <= outer.bottom;
const rect = (left: number, top: number, right: number, bottom: number): R => ({ left, top, right, bottom });
const C = { claim: undefined as never, evidence: 'production-mount' as const };

/* ── the head, as StudioPageHeader writes it: every row the width of the page, the words at its left, buttons at the far right ── */
const HEAD = rect(0, 52, W, 372);
const SHOWN = {
  eyebrow: rect(20, 60, 90, 76), title: rect(20, 90, 260, 130), greeting: rect(320, 94, 560, 122), time: rect(580, 96, 700, 120),
  action: rect(1280, 90, 1360, 120), second: rect(1370, 90, 1420, 120), tab: rect(20, 170, 600, 200), hint: rect(20, 250, 720, 270), picture: rect(20, 300, 200, 360),
};
const NAMES = Object.entries(SHOWN);
const mk = (into: Element, tag: string, cls: string, at: R, text?: string) => { const el = document.createElement(tag); if (cls) el.className = cls; if (text) el.textContent = text; box(el, at); into.append(el); return el; };
/** A block whose box runs the width of the page and whose words are short. */
const line = (into: Element, tag: string, cls: string, shown: R, text: string) => { const el = mk(into, tag, cls, rect(0, shown.top, W, shown.bottom), text); words.set(el, shown); return el; };
const pagehead = (content: HTMLElement) => {
  const head = mk(content, 'div', 'studio-pagehead', HEAD);
  line(head, 'div', 'studio-eyebrow', SHOWN.eyebrow, 'TIA');
  const row = mk(head, 'div', 'studio-pagehead-row', rect(0, 90, W, 240));
  line(row, 'h1', 'studio-pagetitle', SHOWN.title, 'Voice');
  const actions = mk(row, 'div', 'workspace-header-actions', rect(0, 90, W, 120));
  mk(actions, 'button', '', SHOWN.action, 'Act'); mk(actions, 'button', '', SHOWN.second, 'Go');
  const banner = mk(row, 'div', 'studio-banner', rect(0, 90, W, 240));
  const nav = mk(banner, 'nav', 'page-header-nav', SHOWN.tab); nav.setAttribute('role', 'tablist'); mk(nav, 'button', '', SHOWN.tab, 'Tab');
  const hello = mk(banner, 'div', 'test-lab-greeting', rect(0, 90, W, 130));
  words.set(mk(hello, 'span', 'test-lab-hello', SHOWN.greeting, 'Good morning'), SHOWN.greeting);
  words.set(mk(hello, 'time', '', SHOWN.time, 'Thursday'), SHOWN.time);
  mk(head, 'img', '', SHOWN.picture);
  line(head, 'p', 'studio-pagehint', SHOWN.hint, 'What this page is for.');
  mk(head, 'div', 'spacer', rect(720, 90, 1270, 370));   // an empty stretcher: nothing to stand off
  return head;
};
const BELOW: R[] = [rect(0, 372, 720, H), rect(720, 372, W, H)];
const textBelow = (content: HTMLElement) => { for (const r of BELOW) mk(content, 'p', '', r, 'text'); };

let mover: { current: TaiDockMover | null } = { current: null };
function Dock() {
  const orb = useRef<HTMLDivElement>(null), m = useRef<TaiDockMover | null>(null); mover = m;
  useTaiDock(true, true, orb, m);
  return <div className="tai-dock"><div className="tai-dock-orb" ref={orb} /></div>;
}
type Page = { dock: HTMLElement; content: HTMLElement; spot: () => R; placements: () => number; change: (body: () => void) => Promise<void> };
const mounted = async (fill: (content: HTMLElement) => void, body: (p: Page) => Promise<void>) => {
  __resetTaiDockForTests(); __resetHorizonForTests();
  const bar = document.createElement('div'); bar.setAttribute('role', 'toolbar'); document.body.append(bar); box(bar, rect(0, 0, W, 52));
  const content = document.createElement('div'); document.body.append(content); fill(content);
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  mock.timers.enable({ apis: ['setTimeout'] });
  const pass = async (ms: number) => { await act(async () => { mock.timers.tick(ms); await Promise.resolve(); }); await act(async () => { mock.timers.tick(0); await Promise.resolve(); mock.timers.tick(0); }); };
  try {
    await act(async () => root.render(<Dock />)); await pass(0);
    const dock = host.querySelector('.tai-dock') as HTMLElement;
    await body({
      dock, content,
      spot: () => { const size = parseFloat(dock.style.width), g = size * (TAI_RING_SCALE - 1) / 2, left = parseFloat(dock.style.left) - g, top = parseFloat(dock.style.top) - g; return rect(left, top, left + size * TAI_RING_SCALE, top + size * TAI_RING_SCALE + 36); },
      placements: () => Number(dock.dataset.taiDockPlacements),
      change: async f => { await act(async () => { f(); await Promise.resolve(); }); await pass(0); },
    });
  } finally { await act(async () => root.unmount()); mock.timers.reset(); host.remove(); bar.remove(); content.remove(); __resetTaiDockForTests(); __resetHorizonForTests(); }
};
const gathered = (content: HTMLElement) => { const dock = mk(content, 'div', 'tai-dock', NOTHING); return gatherDockObstacles(document, dock); };
/* 16 px less the half pixel the planner's rounding of a spot can take */
const offAll = (spot: R, shown: ReadonlyArray<[string, R]>, margin = 15.5) => { for (const [name, r] of shown) assert.ok(!overlaps(spot, grow(r, margin)), `off the head's ${name} by ${margin} px: ${JSON.stringify(spot)}`); };

await provesAsync({ ...C, id: 'v68813.s5.dock.the_fixture_is_the_real_page_header_and_its_strip_is_the_one_measured', sourceRef: 'StudioRail.StudioPageHeader; useTaiDock HEAD_STRIP, shownIn' }, async () => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try {
    await act(async () => root.render(<StudioPageHeader space="TIA" page="Voice" surfaceKey="tia-voice" hint="What this page is for." />));
    const head = host.querySelector('.studio-pagehead')!;
    assert.deepEqual([...head.children].map(c => c.className), ['studio-eyebrow', 'studio-pagehead-row', 'studio-pagehint'], 'the rows the fixture copies');
    assert.equal(head.querySelector('.studio-pagehead-row > h1.studio-pagetitle')?.textContent, 'Voice');
    for (const el of [head, ...head.querySelectorAll('div, h1, p')]) box(el, rect(0, 60, W, 200));
    words.set(head.querySelector('.studio-eyebrow')!, SHOWN.eyebrow); words.set(head.querySelector('h1')!, SHOWN.title); words.set(head.querySelector('p')!, SHOWN.hint);
    assert.deepEqual(shownIn(head), [SHOWN.eyebrow, SHOWN.title, SHOWN.hint], 'its words where they are, and no full-width block');
  } finally { await act(async () => root.unmount()); host.remove(); }
});

await provesAsync({ ...C, id: 'v68813.s5.dock.a_head_is_hard_where_it_shows_something_and_nowhere_else', sourceRef: 'useTaiDock.shownIn, gatherDockObstacles (hard, walls, ownerHard, soft)' }, async () => {
  const content = document.createElement('div'); document.body.append(content);
  try {
    pagehead(content);
    const o = gathered(content);
    const byPlace = (a: R, b: R) => a.top - b.top || a.left - b.left;
    const expected = Object.values(SHOWN).sort(byPlace);
    for (const [kind, list] of [['hard', o.hard], ['walls', o.walls], ['ownerHard', o.ownerHard]] as const) {
      const got = [...new Map(list.map(r => [JSON.stringify(r), r])).values()].sort(byPlace);
      assert.deepEqual(got, expected, `${kind}: every word, tab, button and picture, and nothing else (no block, no spacer)`);
    }
    assert.equal(o.soft.length, 0, 'a head\'s words are hard already: not content as well');
  } finally { content.remove(); }
});

await provesAsync({ ...C, id: 'v68813.s5.dock.she_seats_in_the_empty_right_half_of_a_wide_page_head', sourceRef: 'useTaiDock choose, gatherDockObstacles HEAD_STRIP' }, async () => {
  await mounted(c => { pagehead(c); textBelow(c); }, async p => {
    const s = p.spot();
    assert.equal(p.dock.dataset.taiDockPlacement, 'clear', JSON.stringify(s));
    assert.ok(overlaps(s, HEAD), `in the header: ${JSON.stringify(s)}`);
    assert.ok(s.left >= W / 2, `in its right half: ${JSON.stringify(s)}`);
    offAll(s, NAMES);
    assert.ok(BELOW.every(r => !overlaps(s, r)), 'and on no text of the page');
  });
});

await provesAsync({ ...C, id: 'v68813.s5.dock.ty_may_put_her_on_a_heads_blank_and_not_on_its_words', sourceRef: 'useTaiDock TaiDockMover.canPlace over ownerHard' }, async () => {
  await mounted(c => { pagehead(c); textBelow(c); }, async () => {
    assert.equal(mover.current!.canPlace(1000, 230), true, 'the head\'s blank');
    for (const name of ['title', 'greeting', 'action', 'tab', 'hint', 'picture'] as const) { const r = SHOWN[name]; assert.equal(mover.current!.canPlace((r.left + r.right) / 2, (r.top + r.bottom) / 2), false, `not on its ${name}`); }
  });
});

await provesAsync({ ...C, id: 'v68813.s5.dock.something_new_in_the_head_moves_her_only_when_it_claims_her_spot', sourceRef: 'useTaiDock MutationObserver (HEAD_STRIP childList)' }, async () => {
  await mounted(c => { pagehead(c); textBelow(c); }, async p => {
    const own = p.spot(), row = p.content.querySelector('.studio-pagehead-row')!, before = p.placements();
    const far = rect(20, 210, 120, 236); assert.ok(!overlaps(own, grow(far, 16)));
    await p.change(() => { mk(row, 'button', '', far, 'Far'); });
    assert.equal(p.placements(), before + 1, 'measured again'); assert.deepEqual(p.spot(), own, 'she stays');
    const onHer = rect(own.left + 20, own.top + 20, own.left + 100, own.top + 60);
    await p.change(() => { mk(row, 'button', '', onHer, 'On her'); });
    assert.ok(!overlaps(p.spot(), grow(onHer, 15.5)), `off what arrived: ${JSON.stringify(p.spot())}`); assert.notDeepEqual(p.spot(), own);
    offAll(p.spot(), NAMES);
  });
});

await provesAsync({ ...C, id: 'v68813.s5.dock.a_longer_title_written_into_the_head_moves_her_off_it', sourceRef: 'useTaiDock MutationObserver (HEAD_STRIP characterData)' }, async () => {
  await mounted(c => { pagehead(c); textBelow(c); }, async p => {
    const own = p.spot(), h1 = p.content.querySelector('h1')!, before = p.placements();
    // another chat's title: the same element and the same text node, new words, now reaching under where she stands
    const long = rect(20, own.top + 10, own.left + 60, own.top + 50);
    await p.change(() => { words.set(h1, long); (h1.firstChild as Text).nodeValue = 'A much longer made-up title'; });
    assert.ok(p.placements() > before, 'measured again for new words alone');
    assert.ok(!overlaps(p.spot(), grow(long, 15.5)), `off the longer title: ${JSON.stringify(p.spot())}`); assert.notDeepEqual(p.spot(), own);
  });
});

await provesAsync({ ...C, id: 'v68813.s5.dock.a_tool_line_is_free_beside_its_words_and_button', sourceRef: 'useTaiDock HEAD_STRIP .tai-workspace-tools' }, async () => {
  const label = rect(20, 90, 200, 110), button = rect(1320, 84, 1420, 116);
  const tools = (c: HTMLElement) => {
    const strip = mk(c, 'div', 'tai-workspace-tools', HEAD);
    words.set(mk(strip, 'span', '', rect(0, 90, W, 110), 'Your workspace'), label); mk(strip, 'button', '', button, 'Customize');
    mk(strip, 'div', '', rect(300, 60, 1200, 370));   // an empty spacer
  };
  await mounted(c => { tools(c); textBelow(c); }, async p => {
    const s = p.spot();
    assert.equal(p.dock.dataset.taiDockPlacement, 'clear', JSON.stringify(s)); assert.ok(overlaps(s, HEAD), `in the strip: ${JSON.stringify(s)}`);
    offAll(s, [['words', label], ['button', button]]);
    assert.equal(mover.current!.canPlace(700, 220), true); assert.equal(mover.current!.canPlace(110, 250) && mover.current!.canPlace(1340, 250), true, 'under them is free too');
    assert.equal(mover.current!.canPlace(110, 160), false, 'not over the words'); assert.equal(mover.current!.canPlace(1340, 160), false, 'not over the button');
  });
});

/* v6.9 s3 (A1): Test Bench's four views stand in the page header's own row beside the title; its own zero-height `.bench-head` is gone. */
await provesAsync({ ...C, id: 'v69.s3.dock.test_benchs_views_in_the_page_header_are_hard_and_the_rows_blank_is_free', sourceRef: 'useTaiDock HEAD_STRIP .studio-pagehead over the header\'s .page-header-nav[data-page-header-nav="test-bench"]' }, async () => {
  assert.ok(!HEAD_STRIP.includes('.bench-head'), `the retired head is named nowhere: ${HEAD_STRIP}`);
  const title = rect(20, 150, 180, 190);
  const views = ['New run', 'Runs', 'Report', 'GitHub Actions'].map((name, i) => [name, rect(220 + i * 100, 156, 310 + i * 100, 184)] as [string, R]);
  const strip = rect(216, 150, 624, 190);
  /* the tab list is measured as the one box it shows (shownIn), its buttons inside it */
  const shown: Array<[string, R]> = [['title', title], ['tabs', strip]];
  const bench = (c: HTMLElement) => {
    const head = mk(c, 'div', 'studio-pagehead', HEAD), row = mk(head, 'div', 'studio-pagehead-row', rect(0, 150, W, 190));
    line(row, 'h1', 'studio-pagetitle', title, 'Test Bench');
    const banner = mk(row, 'div', 'studio-banner', rect(200, 150, W, 190));
    const nav = mk(banner, 'nav', 'page-header-nav', strip); nav.setAttribute('role', 'tablist'); nav.setAttribute('data-page-header-nav', 'test-bench');
    for (const [name, at] of views) mk(nav, 'button', '', at, name).setAttribute('role', 'tab');
  };
  const content = document.createElement('div'); document.body.append(content);
  try {
    bench(content); const o = gathered(content);
    const byPlace = (a: R, b: R) => a.top - b.top || a.left - b.left;
    const got = [...new Map(o.hard.map(r => [JSON.stringify(r), r])).values()].sort(byPlace);
    assert.deepEqual(got, shown.map(([, r]) => r).sort(byPlace), `only the title and the strip of four views are hard: ${JSON.stringify(got)}`);
  } finally { content.remove(); }
  await mounted(c => { bench(c); textBelow(c); }, async p => {
    assert.equal(p.dock.dataset.taiDockPlacement, 'clear', JSON.stringify(p.spot()));
    offAll(p.spot(), shown);
    assert.equal(mover.current!.canPlace(1200, 170), true, 'the row\'s blank right side is free');
    for (const [name, r] of [['title', title], ...views] as Array<[string, R]>) assert.equal(mover.current!.canPlace((r.left + r.right) / 2, (r.top + r.bottom) / 2), false, `not on ${name}`);
  });
});

await provesAsync({ ...C, id: 'v68813.s5.dock.in_a_window_full_of_controls_she_still_covers_nothing_a_head_shows', sourceRef: "useTaiDock choose ('least'), gatherDockObstacles walls" }, async () => {
  // the head's own buttons are tiny, so covering them would be the cheapest thing on the page if they were only controls
  const shown: Array<[string, R]> = [], SPARSE = rect(480, 440, 840, 800), controls: R[] = [];
  await mounted(c => {
    const head = mk(c, 'div', 'studio-pagehead', HEAD);
    for (let top = 60; top < 370; top += 100) for (let left = 20; left < W; left += 100) { const r = rect(left, top, left + 5, top + 5); shown.push([`button ${left},${top}`, r]); mk(head, 'button', '', r, 'h'); }
    const page = mk(c, 'div', 'tai-workspace-content', NOTHING);
    const button = (left: number, top: number, size: number) => { const r = rect(left, top, left + size, top + size); controls.push(r); mk(page, 'button', '', r, 'b'); };
    for (let top = 372; top < H; top += 120) for (let left = 0; left < W; left += 120) if (!within(SPARSE, rect(left, top, left + 1, top + 1))) button(left, top, 100);
    for (let top = SPARSE.top + 20; top < SPARSE.bottom; top += 100) for (let left = SPARSE.left + 20; left < SPARSE.right; left += 100) button(left, top, 30);
  }, async p => {
    const s = p.spot();
    assert.equal(p.dock.dataset.taiDockPlacement, 'least-crowded', JSON.stringify(s));
    offAll(s, shown, 3.5);
  });
});

finishEvidenceSuite('v6.8.8.13 s5 C4: a page head and its tool lines by what they show, not as one wall');
