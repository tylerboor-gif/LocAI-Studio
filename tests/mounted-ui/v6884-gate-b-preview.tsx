// v6.8.8.4 Gate B (5): the transcript preview is the top of Mini TIA's composer stack, placed by the composer's own placement and
// never from the orb. In Mini, with fresh lines and the composer closed, TaiCompanion shows the preview inside
// [data-tai-whisper] (never a `.tai-bubble`); not when the composer is open; pressing it opens the conversation in the
// composer. Real TaiCompanion with stub GL and a hand-built session (neutral lines, house rule 1). No pixels claimed. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type * as THREE from 'three';
import { TaiCompanion, __resetTaiSessionForTests } from '../../src/components/tai/TaiCompanion';
import { __resetTaiDockForTests } from '../../src/components/tai/useTaiDock';
import { __resetHorizonForTests } from '../../src/components/tai/horizon/horizonBus';
import { __resetDeliveryBusForTests, miniConversationOpen } from '../../src/components/tai/deliveryBus';
import type { TaiConversationProps } from '../../src/components/tai/TaiConversation';
import { newTaiSession, type TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

globalThis.fetch = (async () => Response.json({ ok: true })) as typeof fetch;
const make = (canvas: HTMLCanvasElement) => ({ domElement: canvas, setClearColor() {}, setPixelRatio() {}, setSize() {}, render() {}, dispose() {}, forceContextLoss() {} } as unknown as THREE.WebGLRenderer);
const createElement = document.createElement.bind(document);
const g = globalThis as unknown as { getComputedStyle?: unknown; innerWidth: number; innerHeight: number; requestAnimationFrame?: unknown; cancelAnimationFrame?: unknown };
if (typeof g.getComputedStyle !== 'function') g.getComputedStyle = () => ({ display: 'block', visibility: 'visible', opacity: '1', getPropertyValue: () => '' });
g.innerWidth = 1440; g.innerHeight = 900;
if (typeof g.requestAnimationFrame !== 'function') { g.requestAnimationFrame = (f: (t: number) => void) => setTimeout(() => f(Date.now()), 16) as unknown as number; g.cancelAnimationFrame = (id: number) => clearTimeout(id); }
const elementProto = Object.getPrototypeOf(createElement('div'));
Object.defineProperties(elementProto, { clientWidth: { configurable: true, get: () => 640 }, clientHeight: { configurable: true, get: () => 400 }, offsetHeight: { configurable: true, get: () => 120 }, offsetWidth: { configurable: true, get: () => 200 } });
elementProto.getBoundingClientRect = function (this: Element) {
  const d = this.classList?.contains('tai-dock') ? { left: 1300, top: 740, width: 132, height: 132 } : { left: 0, top: 0, width: 640, height: 400 };
  return { ...d, x: d.left, y: d.top, right: d.left + d.width, bottom: d.top + d.height, toJSON() {} };
};
const settle = async (ms = 80) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const props = (el: Element) => (el as unknown as Record<string, Record<string, (e?: unknown) => void>>)[Object.keys(el).find(k => k.startsWith('__reactProps'))!]!;

const session = (state = 'listening'): TaiSessionV1 => ({ ...newTaiSession({ sessionId: 'sess-prev', mode: 'qwen-apple', at: 0 }), state,
  turns: [{ id: 'u0', role: 'user', text: 'Is the kettle in the left cupboard?', source: 'typed', updatedAt: Date.now() }, { id: 'a1', role: 'assistant', responseId: 'r1', generatedText: 'Yes, it is on the left shelf.', heardText: 'Yes, it is on the left shelf.', delivery: 'completed', updatedAt: Date.now() }] } as unknown as TaiSessionV1);
const conversation = (s: TaiSessionV1): TaiConversationProps => ({ session: s, transports: [], voices: {}, voiceIds: {}, onVoice() {}, onLoadVoices() {}, onStart() {}, onStop() {}, onInterrupt() {},
  composer: <textarea id="tl-command" />, renderComposer: () => <textarea id="tl-command" data-fake-composer /> }) as unknown as TaiConversationProps;

await provesAsync({ claim: 'v6884.gate_b' as never, id: 'v6884.b5.the_preview_is_inside_the_composer_stack_in_mini_and_opens_the_conversation', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiCompanion previewOpen / MiniPreview / useFreshPreview (TaiMiniConversation.tsx)' }, async () => {
  __resetTaiSessionForTests(); __resetTaiDockForTests(); __resetHorizonForTests(); __resetDeliveryBusForTests();
  const el = createElement('div'); document.body.append(el);
  const root = createRoot(el);
  const render = (node: ReactNode) => act(async () => root.render(node));
  const q = (sel: string) => document.querySelector<HTMLElement>(sel);
  try {
    await render(<TaiCompanion active selected={false} webgl createRenderer={make} conversation={conversation(session())} />); await settle(160);
    assert.ok(q('[data-tai-summon]'), 'TAI is the Mini');
    const stack = q('[data-tai-mini-stack="preview"]');
    assert.ok(stack, 'fresh lines, composer closed: the preview shows');
    assert.ok(stack!.hasAttribute('data-tai-whisper') && stack!.classList.contains('tai-whisper') && stack!.classList.contains('is-preview'), 'it is the composer\'s own stack, not a layer of its own');
    const preview = stack!.querySelector<HTMLElement>('[data-tai-mini-preview]')!;
    assert.ok(preview, 'the preview is inside the stack');
    assert.match(preview.textContent ?? '', /Is the kettle in the left cupboard\?/); assert.match(preview.textContent ?? '', /Yes, it is on the left shelf\./);
    // never a bubble placed from the orb
    assert.ok(q('.tai-bubble') === null && q('[data-tai-bubble]') === null && q('[data-tai-ribbon]') === null, 'no bubble beside the orb');
    // it is placed by the composer's placement (left/top/width on the stack), beside the orb at 1300, never from the orb itself
    const left = parseFloat(stack!.style.left), top = parseFloat(stack!.style.top);
    assert.ok(Number.isFinite(left) && Number.isFinite(top) && left < 1300, `placed with the composer, beside the orb (left ${stack!.style.left})`);
    assert.equal(document.querySelectorAll('[data-tai-whisper]').length, 1, 'one stack: the preview or the composer, never both');

    // pressing it opens the conversation in the composer: the stack becomes the composer, with the conversation above it
    await act(async () => props(preview).onClick!()); await settle();
    assert.equal(miniConversationOpen(), true, 'the conversation is open');
    assert.ok(q('[data-tai-mini-stack="preview"]') === null && q('[data-tai-mini-preview]') === null, 'the preview gives way to the composer');
    const composer = q('[data-tai-whisper]');
    assert.ok(composer && !composer.classList.contains('is-preview'), 'the composer stack is open');
    assert.ok(composer!.querySelector('[data-fake-composer]'), 'it holds the composer'); assert.ok(composer!.querySelector('[data-tai-mini-convo]'), 'and the conversation grew out of it');
    assert.equal(document.querySelectorAll('[data-tai-whisper]').length, 1);

    // with the composer open the preview is not shown again, even as the lines change
    await render(<TaiCompanion active selected={false} webgl createRenderer={make} conversation={conversation({ ...session(), turns: [...session().turns, { id: 'u2', role: 'user', text: 'And the cups?', source: 'typed' }] as never })} />); await settle(80);
    assert.ok(q('[data-tai-mini-preview]') === null, 'no preview over the open composer');
  } finally { await act(async () => root.unmount()); el.remove(); __resetDeliveryBusForTests(); }
});

await provesAsync({ claim: 'v6884.gate_b' as never, id: 'v6884.b5.no_preview_without_fresh_lines_when_the_session_ended_or_off_mini', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiCompanion previewOpen (canWhisper, whisperOpen, convoOpen); useFreshPreview (ended, no lines)' }, async () => {
  __resetTaiSessionForTests(); __resetTaiDockForTests(); __resetHorizonForTests(); __resetDeliveryBusForTests();
  const el = createElement('div'); document.body.append(el);
  const root = createRoot(el);
  const render = (node: ReactNode) => act(async () => root.render(node));
  const q = (sel: string) => document.querySelector<HTMLElement>(sel);
  try {
    await render(<TaiCompanion active selected={false} webgl createRenderer={make} conversation={conversation({ ...session(), turns: [] })} />); await settle(120);
    assert.ok(q('[data-tai-mini-preview]') === null && q('[data-tai-whisper]') === null, 'no lines: no stack');
    await render(<TaiCompanion active selected={false} webgl createRenderer={make} conversation={conversation(session('stopped'))} />); await settle(120);
    assert.ok(q('[data-tai-mini-preview]') === null, 'an ended session shows no preview');
    await render(<TaiCompanion active selected webgl createRenderer={make} conversation={conversation(session())} />); await settle(120);
    assert.ok(q('[data-tai-mini-preview]') === null && q('.tai-bubble') === null, 'not in the full stage: the preview is the Mini\'s');
    await render(<TaiCompanion active={false} selected={false} webgl createRenderer={make} conversation={conversation(session())} />); await settle(120);
    assert.ok(q('[data-tai-mini-preview]') === null, 'not while TAI is not active');
  } finally { await act(async () => root.unmount()); el.remove(); __resetDeliveryBusForTests(); }
});

finishEvidenceSuite('v6.8.8.4 Gate B (5): the transcript preview is the top of Mini TIA\'s composer stack, opens the conversation, and is never a bubble placed from the orb (no pixels claimed)');
