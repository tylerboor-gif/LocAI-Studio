// v6.8.5.1 #61 — the shared export menu (Roundtable, Interact, Code, Projects, Compare) is portaled to document.body so
// scrolling columns cannot clip it. Its outside-press handler only knew the trigger's box, so pressing a menu item
// (mousedown, then click) closed the menu on mousedown and the item was gone before its click: no file. Reproduced here
// with the real user event order; the portal is kept. Also: keyboard access, Escape and outside press still close it,
// one press is one download, a complete multi-seat Roundtable bundle survives in all three formats, and a failed export
// says so instead of looking like success. Mounted with React; downloads are recorded by the test DOM.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ExportButton } from '../../src/components/ExportButton';
import { exportMessageFrom, renderExport, type ExportBundle } from '../../src/utils/conversationExport';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const downloads = (globalThis as { __v64downloads: string[] }).__v64downloads;
const press = (el: Element, type: string) => { const e = document.createEvent('Event'); e.initEvent(type, true, true); el.dispatchEvent(e); };
const key = (el: EventTarget, k: string) => { const e = document.createEvent('Event') as Event & { key: string }; e.initEvent('keydown', true, true); Object.defineProperty(e, 'key', { value: k }); el.dispatchEvent(e); };
// The test DOM has no focus model: record focus() calls, as tai-stabilization does. Never hand a DOM node to
// assert.equal: printing a linkedom node on failure never finishes.
const elementProto = Object.getPrototypeOf(Object.getPrototypeOf(document.createElement('button')));
let focusedNode: Element | null = null;
const savedFocus = Object.getOwnPropertyDescriptor(elementProto, 'focus'), savedActive = Object.getOwnPropertyDescriptor(document, 'activeElement');
Object.defineProperty(elementProto, 'focus', { configurable: true, value(this: Element) { focusedNode = this; } });
Object.defineProperty(document, 'activeElement', { configurable: true, get: () => focusedNode });
const focused = (el: Element, why: string) => assert.ok(document.activeElement === el, `${why} (focused: ${document.activeElement?.tagName} "${document.activeElement?.textContent?.slice(0, 30)}")`);
const seats = [
  { role: 'user', content: 'Design sprint for Hub #3', ts: 1 },
  { role: 'assistant', speaker: 'Claude', model: 'claude-opus-5-5', content: 'Plan A', ts: 2, inputTokens: 1200, outputTokens: 300, cost: 0.02, receipt: { provider: 'anthropic', confidence: 'provider-reported' }, participation: { status: 'completed' } },
  { role: 'assistant', speaker: 'DeepSeek', model: 'deepseek-chat', content: 'Plan B', ts: 3, inputTokens: 900, outputTokens: 250, cost: 0.001, participation: { status: 'completed' } },
  { role: 'assistant', speaker: 'GPT-6.1 Sol', model: 'gpt-6.1-sol', content: '', ts: 4, participation: { status: 'failed', reason: 'provider error' }, failure: { stage: 'provider', class: 'provider-error', title: 'Provider error', safeMessage: 'No tool call found for function call output with call_id=call_1', sentToProvider: true } },
  { role: 'assistant', speaker: 'Qwen', model: 'qwen-max', content: 'Plan C (incomplete)', ts: 5, participation: { status: 'completed' }, deliveryWarning: 'stopped before finishing' },
];
const bundle = (): ExportBundle => ({ title: 'Hub #3 — design sprint', surface: 'Roundtable', messages: seats.map(m => exportMessageFrom(m)) });

await provesAsync({ claim: ['v6851.export_menu'], id: 'v6851.e.menu_item_press_downloads_once_and_the_portal_stays', evidence: ['production-mount'], sourceRef: 'ExportButton (portaled menu) outside-press test now includes the menu; menu item → downloadConversation → anchor click' }, async () => {
  const host = document.createElement('div'); document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<ExportButton compact bundle={bundle} />));
    const trigger = host.querySelector('button')!;
    assert.equal(trigger.getAttribute('aria-label'), 'Export transcript', 'a discoverable, named control even when compact');
    await act(async () => trigger.click());
    const menu = document.body.querySelector('[role="menu"]')!;
    assert.ok(menu && !host.contains(menu), 'still portaled to document.body (not clipped by scrolling columns)');
    const items = [...menu.querySelectorAll('[role="menuitem"]')] as HTMLButtonElement[];
    focused(items[0], 'the first format is focused for the keyboard');
    const before = downloads.length;
    // The real order of a mouse press: mousedown (document listener), then click on the same item.
    await act(async () => press(items[0], 'mousedown'));
    assert.ok(items[0].isConnected, 'pressing a menu item does not close the menu before its click');
    await act(async () => items[0].click());
    assert.equal(downloads.length, before + 1, 'exactly one download');
    assert.match(downloads.at(-1)!, /^Hub-3-design-sprint_\d{4}-\d{2}-\d{2}\.md$/, downloads.at(-1));
    assert.equal(document.body.querySelector('[role="menu"]'), null, 'and then the menu closes');
    assert.match(host.querySelector('[role="status"]')?.textContent ?? '', /Download started: Hub-3-design-sprint_.*\.md/, 'a visible outcome');
    focused(trigger, 'focus returns to the trigger');
    // Outside press and Escape still dismiss without downloading.
    await act(async () => trigger.click());
    await act(async () => press(document.body, 'mousedown'));
    assert.equal(document.body.querySelector('[role="menu"]'), null, 'outside press closes');
    await act(async () => trigger.click());
    await act(async () => key(document, 'Escape'));
    assert.equal(document.body.querySelector('[role="menu"]'), null, 'Escape closes');
    focused(trigger, 'focus returns to the trigger');
    assert.equal(downloads.length, before + 1, 'no extra downloads');
  } finally { await act(async () => root.unmount()); host.remove(); }
});

await provesAsync({ claim: ['v6851.export_menu'], id: 'v6851.e.roundtable_bundle_complete_in_every_format', evidence: ['production-behavior'], sourceRef: 'exportMessageFrom → renderExport markdown/text/json for a five-message, four-seat Roundtable with a failed seat, receipts and a delivery warning' }, async () => {
  const b = bundle();
  const json = JSON.parse(renderExport(b, 'json'));
  assert.equal(json.messages.length, 5, 'no participant dropped');
  assert.equal(json.messages[3].participation.status, 'failed'); assert.match(json.messages[3].failure.safeMessage, /call_id=call_1/);
  assert.deepEqual(json.messages[1].usage.receipt, { provider: 'anthropic', confidence: 'provider-reported' });
  assert.equal(json.messages[2].usage.cost, 0.001); assert.equal(json.messages[4].deliveryWarning, 'stopped before finishing');
  for (const f of ['markdown', 'text'] as const) {
    const t = renderExport(b, f);
    for (const who of ['Claude', 'DeepSeek', 'GPT-6.1 Sol', 'Qwen']) assert.ok(t.toLowerCase().includes(who.toLowerCase()), `${f} names ${who}`);
    assert.match(t, /Seat failed — provider error/, `${f} says the failed seat failed instead of a bare "(empty)"`);
    assert.match(t, /call_id=call_1/); assert.match(t, /Delivery warning: stopped before finishing/);
  }
});

await provesAsync({ claim: ['v6851.export_menu'], id: 'v6851.e.a_failed_export_says_so', evidence: ['production-mount'], sourceRef: 'ExportButton → bundle()/downloadConversation throws → role=alert beside the trigger, nothing downloaded' }, async () => {
  const host = document.createElement('div'); document.body.append(host);
  const root = createRoot(host);
  const broken = (): ExportBundle => { throw new Error('transcript unavailable'); };
  try {
    await act(async () => root.render(<ExportButton bundle={broken} />));
    await act(async () => host.querySelector('button')!.click());
    const item = document.body.querySelector('[role="menuitem"]') as HTMLButtonElement;
    const before = downloads.length;
    await act(async () => { press(item, 'mousedown'); item.click(); });
    assert.equal(downloads.length, before, 'nothing was downloaded');
    assert.match(document.body.querySelector('[role="alert"]')?.textContent ?? '', /Export failed: transcript unavailable/);
  } finally { await act(async () => root.unmount()); host.remove(); }
});

if (savedFocus) Object.defineProperty(elementProto, 'focus', savedFocus); else delete elementProto.focus;
if (savedActive) Object.defineProperty(document, 'activeElement', savedActive); else delete (document as { activeElement?: unknown }).activeElement;
finishEvidenceSuite('v6.8.5.1 #61 — shared export menu (mounted; downloads recorded by the test DOM, not a real browser download)');
