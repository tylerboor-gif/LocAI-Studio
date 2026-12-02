// v6.8.7.4 — the TAI transcript sheet, mounted: one header, Ty and TAI told apart at a glance, the detail line in plain words
// ("answered by Qwen"), timings folded behind a Disclosure, and the export menu kept next to its button inside the sheet.
// The test DOM has no layout, so element boxes are stubbed: the trigger has a fixed box, and the menu's box is its own
// top/left plus the sheet's origin (what a real browser reports for a fixed element inside a blurred panel).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiTranscriptSheet } from '../../src/components/TaiTranscriptHistory';
import { ExportButton } from '../../src/components/ExportButton';
import { newTaiSession, reduceTaiSession, type TaiSessionV1, type TaiSessionEvent } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = () => new Promise(r => setTimeout(r, 15));
const click = async (el: Element | null | undefined) => { assert.ok(el, 'element to click'); await act(async () => { el!.dispatchEvent(new domWindow.Event('click', { bubbles: true })); await settle(); }); };
const ev = (s: TaiSessionV1, e: TaiSessionEvent) => reduceTaiSession(s, { ...e, epoch: s.epoch } as TaiSessionEvent);
function conversation(seat = true): TaiSessionV1 {
  let s: TaiSessionV1 = { ...newTaiSession({ sessionId: 'sheet-1', mode: seat ? 'qwen-text' : 'qwen-apple', at: 1 }), state: 'listening' } as TaiSessionV1;
  s = ev(s, { type: 'user.final', at: 2, turnId: 'u1', text: 'What is on my list today?', source: 'typed' } as TaiSessionEvent);
  s = ev(s, { type: 'response.started', at: 3, responseId: 'r1', source: seat ? 'qwen-local' : 'qwen-apple' } as TaiSessionEvent);
  s = ev(s, { type: 'response.route', at: 4, responseId: 'r1', route: { answeredBy: 'qwen', ...(seat ? { deepBrain: 'qwen' } : {}), tier: 'rules', routeMs: 12 } } as TaiSessionEvent);
  s = ev(s, { type: 'response.generated', at: 5, responseId: 'r1', text: 'Two things: the dentist and the rent.', cumulative: false } as TaiSessionEvent);
  s = ev(s, { type: 'response.completed', at: 6, responseId: 'r1', audible: false } as TaiSessionEvent);
  return { ...s, state: 'stopped' } as TaiSessionV1;
}

// Layout stubs: the sheet's origin is (100, 200) in the window; a menu's box is its own top/left from that origin.
const ORIGIN = { top: 200, left: 100 };
let trigger = { top: 300, bottom: 328, left: 560, right: 700, width: 140, height: 28 };
const elProto = domWindow.Element.prototype as unknown as { getBoundingClientRect: () => unknown };
const htmlProto = domWindow.HTMLElement.prototype;
const savedRect = elProto.getBoundingClientRect;
const savedHeight = Object.getOwnPropertyDescriptor(htmlProto, 'offsetHeight');
elProto.getBoundingClientRect = function (this: Element) {
  const px = (v: string | null | undefined) => parseFloat(v ?? '0') || 0;
  if (this.getAttribute('role') === 'menu') { const st = (this as HTMLElement).style; const top = ORIGIN.top + px(st.top), left = ORIGIN.left + px(st.left); return { top, left, bottom: top + 120, right: left + 232, width: 232, height: 120 }; }
  if (this.getAttribute('aria-label') === 'Export conversation') return { ...trigger, x: trigger.left, y: trigger.top };
  return { top: 0, left: 0, bottom: 0, right: 0, width: 0, height: 0 };
};
Object.defineProperty(htmlProto, 'offsetHeight', { configurable: true, get(this: HTMLElement) { return this.getAttribute('role') === 'menu' ? 120 : 0; } });
Object.assign(globalThis, { innerWidth: 1200, innerHeight: 800 });
const menuBox = () => { const m = document.querySelector('[role="menu"]') as HTMLElement; assert.ok(m, 'the export menu is open'); return { m, top: ORIGIN.top + parseFloat(m.style.top), left: ORIGIN.left + parseFloat(m.style.left) }; };

const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
const session = conversation();
const mount = async () => { await act(async () => { root.render(<TaiTranscriptSheet record={null} session={session} onClose={() => {}} exportChoice={<ExportButton label="Export conversation" formats={['markdown', 'json']} onExport={() => 'x.md'} />} />); await settle(); }); };

try {
  await mount();
  const sheet = document.querySelector('[role="dialog"]') as HTMLElement;

  await provesAsync({ ...C, id: 'v6874.sheet.one_header', sourceRef: 'TaiTranscriptSheet → HubSheet header only' }, async () => {
    assert.equal(sheet.querySelectorAll('header').length, 1, 'a single header');
    assert.equal(sheet.querySelector('header strong')?.textContent, 'TIA transcript');   // v6.8.8 Gate A item 9 (Ty's ruling, 11-22: her spaces read TIA)
    assert.match(sheet.querySelector('header')?.textContent ?? '', /Current conversation/, 'the conversation kind is in that one header');
    assert.equal(sheet.querySelector('.tai-review-heading'), null, 'no second heading inside the body');
    assert.equal(sheet.querySelectorAll('[aria-label="Close"]').length, 1, 'one close control');
  });

  await provesAsync({ ...C, id: 'v6874.sheet.ty_and_tai_are_told_apart', sourceRef: 'TaiTranscriptSheet turn markers (data-speaker, tai-turn--ty/--tai, Surface levels)' }, async () => {
    const turns = [...sheet.querySelectorAll('ol.tai-transcript > li')];
    assert.equal(turns.length, 2);
    assert.equal(turns[0].getAttribute('data-speaker'), 'ty'); assert.equal(turns[1].getAttribute('data-speaker'), 'tai');
    assert.ok(turns[0].classList.contains('tai-turn--ty') && !turns[0].classList.contains('tai-turn--tai'));
    assert.ok(turns[1].classList.contains('tai-turn--tai') && !turns[1].classList.contains('tai-turn--ty'));
    assert.notEqual(turns[0].querySelector('.ui-surface')?.className, turns[1].querySelector('.ui-surface')?.className, 'different surface levels');
    assert.match(turns[0].querySelector('.tai-review-speaker')?.textContent ?? '', /^You/);
    assert.equal(turns[1].querySelector('.tai-review-speaker')?.textContent, 'TIA');
  });

  await provesAsync({ ...C, id: 'v6874.sheet.plain_detail_and_folded_timings', sourceRef: 'TaiTranscriptSheet answeredByPhrase + Disclosure(Timings)' }, async () => {
    const tai = sheet.querySelectorAll('ol.tai-transcript > li')[1];
    assert.match(tai.querySelector('.tai-turn-detail')?.textContent ?? '', /answered by Qwen/);
    assert.doesNotMatch(tai.textContent ?? '', /→|Rules/, 'no arrows or internal routing names in the open view');
    const fold = tai.querySelector('.ui-disclosure-button') as HTMLElement;
    assert.equal(fold.getAttribute('aria-expanded'), 'false');
    assert.doesNotMatch(tai.textContent ?? '', /Rules → Qwen/, 'timings are not shown until opened');
    await click(fold);
    assert.equal(fold.getAttribute('aria-expanded'), 'true');
    assert.match(tai.querySelector('.ui-disclosure-body')?.textContent ?? '', /Rules → Qwen/, 'timings appear once opened');
    // v6.8.8.4 B3: a deep turn with no recorded seat names no brain (production's deep seat always records one).
    await act(async () => { root.render(<TaiTranscriptSheet record={null} session={conversation(false)} onClose={() => {}} />); await settle(); });
    assert.doesNotMatch(document.querySelector('ol.tai-transcript > li:nth-child(2) .tai-turn-detail')?.textContent ?? '', /Qwen/, 'a hybrid deep turn with no seat recorded names no brain');
    await mount();
  });

  await provesAsync({ ...C, id: 'v6874.export.menu_stays_next_to_its_button', sourceRef: 'ExportButton place(): trigger box → fixed coordinates converted to the sheet origin, flip, scroll/resize' }, async () => {
    const btn = sheet.querySelector('button[aria-label="Export conversation"]') as HTMLElement;
    await click(btn);
    let b = menuBox();
    assert.ok(sheet.contains(b.m), 'portaled into the sheet, not the page body');
    assert.equal(b.top, trigger.bottom + 6, 'opens just below its button');
    assert.equal(b.left, trigger.right - 232, 'right edges line up');
    // scrolling moves the button; the menu follows
    trigger = { ...trigger, top: 340, bottom: 368 };
    await act(async () => { document.dispatchEvent(new domWindow.Event('scroll', { bubbles: true })); await settle(); });
    b = menuBox(); assert.equal(b.top, 374, 'follows the button on scroll');
    // no room below: flips above
    await click(btn); // close
    assert.equal(document.querySelector('[role="menu"]'), null);
    trigger = { top: 750, bottom: 778, left: 560, right: 700, width: 140, height: 28 };
    await click(btn);
    b = menuBox(); assert.equal(b.top, 750 - 6 - 120, 'flips above the button near the bottom of the window');
    // keeps inside the window on the left
    trigger = { top: 300, bottom: 328, left: 4, right: 60, width: 56, height: 28 };
    await act(async () => { domWindow.dispatchEvent(new domWindow.Event('resize')); (globalThis as unknown as { dispatchEvent: (e: Event) => void }).dispatchEvent(new Event('resize')); await settle(); });
    b = menuBox(); assert.equal(b.left, 8, 'never runs off the left edge');
    await click(btn);
  });
} finally {
  await act(async () => root.unmount()); host.remove();
  elProto.getBoundingClientRect = savedRect;
  if (savedHeight) Object.defineProperty(htmlProto, 'offsetHeight', savedHeight); else delete (htmlProto as { offsetHeight?: unknown }).offsetHeight;
}
finishEvidenceSuite('v6874 transcript sheet (mounted; element boxes stubbed, the test DOM has no layout)');
