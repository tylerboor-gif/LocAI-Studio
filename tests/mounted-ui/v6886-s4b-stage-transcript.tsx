// v6.8.8.6 session 4B (small items): the stage transcript stays clear of the composer, and follows the newest line.
// Pure: composerClearance, nearBottom. Mounted (the real TaiCompanion stage in jsdom, which has no layout: the elements'
// rects, scroll heights and scrollTop are stubbed; ResizeObserver is a capturing stand-in): the stage carries
// --taui-composer-clear, updated on a ResizeObserver callback and on a window resize; the streamer follows a new line at
// the bottom, stays put after he scrolls up, and follows again at the bottom. Static: 78-ui-blocks.css reads the variable
// for the transcript and the live pop. $0, made-up data, no network, no date.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiCompanion, __resetTaiSessionForTests } from '../../src/components/tai/TaiCompanion';
import { composerClearance, nearBottom, COMPOSER_GAP_PX, NEAR_BOTTOM_PX } from '../../src/components/tai/stageLayout';
import { newTaiSession, reduceTaiSession, type TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

const settle = async (ms = 20) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };

proves({ claim: undefined as never, id: 'v6886.s4b.composerClearance_is_the_overlap_plus_a_gap', evidence: 'production-behavior', sourceRef: 'stageLayout.ts composerClearance' }, () => {
  assert.equal(COMPOSER_GAP_PX, 12);
  assert.equal(composerClearance({ top: 0, bottom: 600 }, { top: 500, bottom: 700 }), 100 + 12, 'a composer 100 px over the stage bottom: clear it and the gap');
  assert.equal(composerClearance({ top: 0, bottom: 600 }, { top: 450, bottom: 700 }, 20), 150 + 20, 'the gap is a parameter');
  assert.equal(composerClearance({ top: 0, bottom: 600 }, { top: 599.5, bottom: 700 }), 1 + 12, 'a fraction rounds up, never under');
  assert.equal(composerClearance({ top: 0, bottom: 600 }, { top: 600, bottom: 700 }), 0, 'a composer starting exactly at the stage bottom needs none');
  assert.equal(composerClearance({ top: 0, bottom: 600 }, { top: 640, bottom: 760 }), 0, 'below the stage: zero');
});
proves({ claim: undefined as never, id: 'v6886.s4b.nearBottom_within_the_slack', evidence: 'production-behavior', sourceRef: 'stageLayout.ts nearBottom' }, () => {
  assert.equal(NEAR_BOTTOM_PX, 24);
  assert.equal(nearBottom({ scrollTop: 300, scrollHeight: 500, clientHeight: 200 }), true, 'exactly at the bottom');
  assert.equal(nearBottom({ scrollTop: 276, scrollHeight: 500, clientHeight: 200 }), true, '24 px short is still near');
  assert.equal(nearBottom({ scrollTop: 275, scrollHeight: 500, clientHeight: 200 }), false, '25 px short is not');
  assert.equal(nearBottom({ scrollTop: 0, scrollHeight: 500, clientHeight: 200 }), false, 'at the top of a long box');
  assert.equal(nearBottom({ scrollTop: 0, scrollHeight: 100, clientHeight: 200 }), true, 'a box that does not overflow is at its bottom');
  assert.equal(nearBottom({ scrollTop: 250, scrollHeight: 500, clientHeight: 200 }, 50), true, 'the slack is a parameter');
});

provesStatic({ claim: undefined as never, id: 'v6886.s4b.css_reads_the_clearance_for_the_transcript_and_the_live_pop', sourceRef: 'src/styles/78-ui-blocks.css' }, () => {
  const css = readFileSync('src/styles/78-ui-blocks.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = (sel: string) => css.split('}').map(r => r.trim()).find(r => r.startsWith(sel + ' {'));
  const streamer = rule('.tai-panel[data-taui] .tai-streamer'), pop = rule('.tai-panel[data-taui] .taui-live-pop');
  assert.ok(streamer, 'the transcript has a rule in this sheet');
  assert.match(streamer!, /bottom:\s*max\(32px,\s*var\(--taui-composer-clear,\s*0px\)\)/, 'the transcript sits at the larger of its 32 px and the composer clearance');
  assert.ok(pop, 'the live pop has its rule');
  assert.match(pop!, /bottom:\s*calc\(max\(32px,\s*var\(--taui-composer-clear,\s*0px\)\)\s*\+\s*8px\s*\+/, 'the live pop adds the same clearance');
});

// ---- the mounted stage -------------------------------------------------------------------------------------------------
type Rect = { top: number; bottom: number };
let stageRect: Rect = { top: 0, bottom: 600 }, composerRect: Rect = { top: 500, bottom: 700 };
const rectOf = (top: number, bottom: number): DOMRect => ({ top, bottom, left: 0, right: 100, width: 100, height: bottom - top, x: 0, y: top, toJSON() { return {}; } }) as DOMRect;
// linkedom (the test DOM) has no global Element: find the prototype that owns getAttribute.
const ElementProto = (() => { let p = Object.getPrototypeOf(document.createElement('div')); while (p && !Object.prototype.hasOwnProperty.call(p, 'getAttribute')) p = Object.getPrototypeOf(p); return p as Element; })();
const realRect = ElementProto.getBoundingClientRect;
ElementProto.getBoundingClientRect = function (this: Element) {
  if (this.classList.contains('taui-stage')) return rectOf(stageRect.top, stageRect.bottom);
  if (this.classList.contains('taui-conversation')) return rectOf(composerRect.top, composerRect.bottom);
  return realRect.call(this);
};
const observers: Array<{ cb: () => void; seen: Element[]; gone: boolean }> = [];
const realRO = (globalThis as { ResizeObserver?: unknown }).ResizeObserver;
(globalThis as { ResizeObserver?: unknown }).ResizeObserver = class { rec: { cb: () => void; seen: Element[]; gone: boolean };
  constructor(cb: () => void) { this.rec = { cb, seen: [], gone: false }; observers.push(this.rec); }
  observe(el: Element) { this.rec.seen.push(el); } unobserve() {} disconnect() { this.rec.gone = true; } };
// The streamer's scroll geometry: jsdom has none. scrollHeight and clientHeight are stubbed; scrollTop is a stored value
// (the real setter clamps to scrollHeight - clientHeight, so this stand-in does too).
const geom = new WeakMap<Element, { scrollHeight: number; clientHeight: number; scrollTop: number }>();
const g = (el: Element) => { let v = geom.get(el); if (!v) { v = { scrollHeight: 0, clientHeight: 0, scrollTop: 0 }; geom.set(el, v); } return v; };
// v6.9 s7: the stage plan reads the stage's padding once a line is said; the test DOM has no getComputedStyle.
(globalThis as { getComputedStyle?: unknown }).getComputedStyle ??= () => ({ paddingBottom: '0px', position: 'static', getPropertyValue: () => '' });
const restore: Array<() => void> = [];
const defineStreamer = (prop: 'scrollHeight' | 'clientHeight' | 'scrollTop') => {
  const old = Object.getOwnPropertyDescriptor(ElementProto, prop);
  Object.defineProperty(ElementProto, prop, { configurable: true,
    get(this: Element) { return this.hasAttribute('data-tai-streamer') ? g(this)[prop] : (old?.get ? old.get.call(this) : 0); },
    set(this: Element, v: number) { if (this.hasAttribute('data-tai-streamer')) { const x = g(this); x.scrollTop = Math.max(0, Math.min(v, x.scrollHeight - x.clientHeight)); } else old?.set?.call(this, v); } });
  restore.push(() => { if (old) Object.defineProperty(ElementProto, prop, old); else delete (ElementProto as unknown as Record<string, unknown>)[prop]; });
};
defineStreamer('scrollHeight'); defineStreamer('clientHeight'); defineStreamer('scrollTop');

const initial = () => newTaiSession({ sessionId: 's4b-stage', mode: 'xai-realtime', at: 1 });
const say = (s: TaiSessionV1, n: number, text: string) => reduceTaiSession(s, { type: 'user.final', epoch: s.epoch, at: 10 + n, turnId: `u${n}`, text, source: 'xai-transcribed' });
const props = (session: TaiSessionV1) => ({ session, transports: [], voices: {}, voiceIds: {}, onVoice() {}, onLoadVoices() {}, onStart() {}, onStop() {}, onInterrupt() {}, composer: <div data-fixture-composer>composer</div> });

await provesAsync({ claim: undefined as never, id: 'v6886.s4b.stage_sets_composer_clear_and_the_streamer_follows_the_newest_line', evidence: 'production-mount', sourceRef: 'TaiCompanion TaiStage → useComposerClearance; TaiConversation streamer → useStickToBottom' }, async () => {
  __resetTaiSessionForTests();
  let session = reduceTaiSession(initial(), { type: 'session.connected', epoch: 1, at: 2 });
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  const render = (s: TaiSessionV1) => act(async () => root.render(<TaiCompanion active selected webgl={false} conversation={props(s)} />));
  try {
    await render(session); await settle();
    const stage = host.querySelector<HTMLElement>('.taui-stage')!, convo = host.querySelector<HTMLElement>('.taui-conversation')!;
    assert.ok(stage && convo, 'the stage and the composer column mount');
    // (b) the clearance
    assert.equal(stage.style.getPropertyValue('--taui-composer-clear'), '112px', 'set on mount: 100 px of overlap plus the 12 px gap');
    const mine = observers.filter(o => !o.gone && o.seen.includes(stage) && o.seen.includes(convo));
    assert.equal(mine.length, 2, 'two ResizeObservers watch the stage and the composer column: the clearance and (v6.9 s7) the stage plan');
    composerRect = { top: 420, bottom: 700 };   // the composer grew by 80 px
    assert.equal(stage.style.getPropertyValue('--taui-composer-clear'), '112px', 'nothing changes until something tells it');
    await act(async () => { for (const o of mine) o.cb(); });
    assert.equal(stage.style.getPropertyValue('--taui-composer-clear'), '192px', 'a ResizeObserver callback re-measures');
    composerRect = { top: 560, bottom: 700 };
    await act(async () => { window.dispatchEvent(new Event('resize')); });
    assert.equal(stage.style.getPropertyValue('--taui-composer-clear'), '52px', 'a window resize re-measures');
    composerRect = { top: 640, bottom: 760 };
    await act(async () => { window.dispatchEvent(new Event('resize')); });
    assert.equal(stage.style.getPropertyValue('--taui-composer-clear'), '0px', 'a composer below the stage clears nothing');
    composerRect = { top: 500, bottom: 700 };

    // (d) following the newest line
    const ol = () => host.querySelector<HTMLElement>('[data-tai-streamer]')!;
    const box = (scrollHeight: number) => { const v = g(ol()); v.scrollHeight = scrollHeight; v.clientHeight = 200; };
    const scrollTo = async (top: number) => { g(ol()).scrollTop = top; await act(async () => { const e = document.createEvent('Event'); e.initEvent('scroll', false, false); ol().dispatchEvent(e); }); };
    const top = () => g(ol()).scrollTop;
    box(500);
    session = say(session, 1, 'first made-up line'); await render(session);
    assert.equal(top(), 300, 'at the bottom (the start) a new line is followed to scrollHeight');
    box(700); session = say(session, 2, 'second made-up line'); await render(session);
    assert.equal(top(), 500, 'and the next one too');
    await scrollTo(100);   // he scrolls up to read
    box(900); session = say(session, 3, 'third made-up line'); await render(session);
    assert.equal(top(), 100, 'scrolled up: a new line leaves it where he put it');
    box(1100); session = say(session, 4, 'fourth made-up line'); await render(session);
    assert.equal(top(), 100, 'and the next');
    await scrollTo(900);   // back to the bottom (1100 - 200)
    assert.equal(top(), 900);
    box(1300); session = say(session, 5, 'fifth made-up line'); await render(session);
    assert.equal(top(), 1100, 'back at the bottom: it follows again');
    // a growing last line (same count) also follows while at the bottom
    box(1500); session = { ...session, turns: session.turns.map((t, i, a) => i === a.length - 1 && t.role === 'user' ? { ...t, text: t.text + ' and a longer tail' } : t) }; await render(session);
    assert.equal(top(), 1300, 'a last line that grows is followed too');
    // wiring: the streamer has the scroll handler and is the element the hook scrolls
    assert.equal(ol().getAttribute('aria-label'), 'Live conversation');
  } finally {
    await act(async () => root.unmount()); host.remove(); __resetTaiSessionForTests();
    const left = observers.filter(o => !o.gone).length; assert.equal(left, 0, 'every ResizeObserver is disconnected on unmount');
  }
});

for (const r of restore) r();
if (realRect) ElementProto.getBoundingClientRect = realRect; else delete (ElementProto as unknown as Record<string, unknown>).getBoundingClientRect;
(globalThis as { ResizeObserver?: unknown }).ResizeObserver = realRO;
finishEvidenceSuite('v6.8.8.6 s4B: the stage transcript clears the composer and follows the newest line');
