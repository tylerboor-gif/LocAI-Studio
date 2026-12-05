// v6.8.8.2 Gate E UI notes U2–U5 (Ty, 11-25): the transcript preview (v6.8.8.4 B5: the top of the composer stack, was the orb's bubble) opens Mini TIA's conversation; the ideas node is a
// neuron of the stage network (bus: rev, published place); the hybrid card names its deep seat; the pill, preview and drawer use
// theme tokens. Real components for U4; the bus and modelConfig are pure; U2 is source-static. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MiniConversation, MiniPreview, useFreshPreview, PREVIEW_FADE_MS } from '../../src/components/tai/TaiMiniConversation';
import { setOpenNode, openNodeState, publishOpenNode, openNodeAt, clearOpenNode, miniConversationOpen, setMiniConversationOpen, __resetDeliveryBusForTests } from '../../src/components/tai/deliveryBus';
import { modelCardFor, MODEL_CARDS } from '../../src/utils/tai/modelConfig';
import type { TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6882.gate_e' as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = async (ms = 40) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const session = (turns: Array<{ role: 'user' | 'assistant'; text: string }>, state = 'listening'): TaiSessionV1 => ({ sessionId: 'sess-1', state, mode: 'qwen-apple', activeResponseId: null,
  turns: turns.map((t, i) => t.role === 'user' ? { id: `u${i}`, role: 'user', text: t.text, source: 'typed' } : { id: `a${i}`, role: 'assistant', responseId: `r${i}`, generatedText: t.text, heardText: t.text, delivery: 'completed' }) } as unknown as TaiSessionV1);

await provesAsync({ ...C, id: 'v6884.b5.the_preview_in_the_composer_stack_opens_the_conversation_and_fades', sourceRef: 'TaiMiniConversation.tsx MiniPreview / useFreshPreview (v6.8.8.4 B5; was TaiDelivery\'s orb bubble); TaiCompanion mounts it in the composer stack (v6884-gate-b-preview.tsx)' }, async () => {
  __resetDeliveryBusForTests();
  // the fade shortened (the preview stays PREVIEW_FADE_MS after the last change while she is not speaking)
  const realSetTimeout = globalThis.setTimeout;
  (globalThis as { setTimeout: unknown }).setTimeout = ((f: () => void, ms?: number, ...a: unknown[]) => realSetTimeout(f, ms === PREVIEW_FADE_MS ? 60 : ms, ...a)) as typeof setTimeout;
  let opened = 0;
  function Probe({ s, action = null }: { s: TaiSessionV1; action?: string | null }) { const lines = useFreshPreview(s, action); return lines ? <MiniPreview lines={lines} onOpen={() => { opened++; setMiniConversationOpen(true); }} /> : <i data-gone />; }
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  const talk = session([{ role: 'user', text: 'Morning.' }, { role: 'assistant', text: 'Morning, Ty.' }]);
  try {
    await act(async () => root.render(<Probe s={talk} />)); await settle(20);
    const preview = host.querySelector<HTMLElement>('[data-tai-mini-preview]');
    assert.ok(preview, 'fresh lines show the preview'); assert.match(preview!.textContent ?? '', /Morning\./); assert.match(preview!.textContent ?? '', /Morning, Ty\./);
    assert.equal(preview!.querySelector('[data-tai-mini-preview-action]'), null, 'no action line when there is none');
    await act(async () => preview!.click());
    assert.equal(opened, 1, 'pressing it opens the conversation'); assert.equal(miniConversationOpen(), true); setMiniConversationOpen(false);
    // her action line is a line of it; the preview fades when nothing changes, and stays while she speaks
    await act(async () => root.render(<Probe s={talk} action="Reading your calendar" />)); await settle(20);
    assert.match(host.querySelector('[data-tai-mini-preview-action]')?.textContent ?? '', /Reading your calendar/);
    await settle(150);
    assert.ok(host.querySelector('[data-gone]'), 'it fades after the last change'); assert.equal(host.querySelector('[data-tai-mini-preview]'), null);
    const speaking = { ...talk, activeResponseId: 'r9' } as TaiSessionV1;
    await act(async () => root.render(<Probe s={speaking} />)); await settle(150);
    assert.ok(host.querySelector('[data-tai-mini-preview]'), 'it stays while she is speaking');
    await act(async () => root.render(<Probe s={session([{ role: 'user', text: 'Bye.' }], 'stopped')} />)); await settle(20);
    assert.equal(host.querySelector('[data-tai-mini-preview]'), null, 'an ended session shows none');
    await act(async () => root.render(<Probe s={session([])} />)); await settle(20);
    assert.equal(host.querySelector('[data-tai-mini-preview]'), null, 'no lines, no preview');
  } finally { (globalThis as { setTimeout: unknown }).setTimeout = realSetTimeout; await act(async () => root.unmount()); host.remove(); __resetDeliveryBusForTests(); }
});

await provesAsync({ ...C, id: 'v6882.u4.mini_conversation_shows_lines_and_action_and_collapses_when_the_session_ends', sourceRef: 'tai/TaiMiniConversation.tsx MiniConversation' }, async () => {
  __resetDeliveryBusForTests();
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  setMiniConversationOpen(true);
  const s = session([{ role: 'user', text: 'What is on today?' }, { role: 'assistant', text: 'Two meetings.' }]);
  await act(async () => root.render(<MiniConversation session={s} action="Reading your calendar" now={() => 0} />));
  const convo = host.querySelector('[data-tai-mini-convo]');
  assert.ok(convo, 'the conversation renders');
  assert.match(convo!.textContent ?? '', /What is on today\?/); assert.match(convo!.textContent ?? '', /Two meetings\./);
  assert.match(host.querySelector('[data-tai-mini-convo-action]')?.textContent ?? '', /Reading your calendar/, 'the action line is shown');
  assert.equal(miniConversationOpen(), true, 'still open while the session runs');
  await act(async () => root.render(<MiniConversation session={session([{ role: 'user', text: 'Bye.' }], 'stopped')} now={() => 0} />));
  assert.equal(host.querySelector('[data-tai-mini-convo]'), null, 'nothing is drawn once the session is stopped');
  assert.equal(miniConversationOpen(), false, 'setMiniConversationOpen(false) when the session ends');
  await act(async () => root.unmount()); host.remove(); __resetDeliveryBusForTests();
});

// Rewritten (rule 19, v6.8.8.6 Gate V): the single ideas API (setIdeaNode ...) is replaced by per-kind setOpenNode ... ; the id keeps its claim for the ideas kind.
proves({ claim: 'v6882.gate_e' as never, evidence: ['production-behavior'], id: 'v6882.u3.idea_node_rev_changes_with_the_items_and_the_place_goes_stale', sourceRef: 'components/tai/deliveryBus.ts' }, () => {
  __resetDeliveryBusForTests();
  setOpenNode('ideas', 1, 'f-1'); const r1 = openNodeState('ideas').rev; assert.ok(r1 > 0, 'something open pulses');
  setOpenNode('ideas', 1, 'f-1'); assert.equal(openNodeState('ideas').rev, r1, 'the same key: no new pulse');
  setOpenNode('ideas', 1, 'f-2'); const r2 = openNodeState('ideas').rev; assert.ok(r2 > r1, 'a different item with the same count is a change');
  setOpenNode('ideas', 2, 'f-2,f-3'); assert.ok(openNodeState('ideas').rev > r2);
  assert.equal(openNodeAt('ideas'), null, 'nothing published yet');
  const realNow = Date.now; let t = 1_000_000; Date.now = () => t;
  try {
    publishOpenNode('ideas', 320, 210, 0.7);
    assert.deepEqual(openNodeAt('ideas'), { x: 320, y: 210, front: 0.7 });
    t += 499; assert.ok(openNodeAt('ideas'), 'fresh within 500 ms');
    t += 2; assert.equal(openNodeAt('ideas'), null, 'stale after 500 ms, so the label falls back to the ring');
    publishOpenNode('ideas', 1, 2, 1); assert.ok(openNodeAt('ideas')); clearOpenNode('ideas'); assert.equal(openNodeAt('ideas'), null, 'cleared');
  } finally { Date.now = realNow; }
  __resetDeliveryBusForTests();
});

proves({ claim: 'v6882.gate_e' as never, evidence: ['production-behavior'], id: 'v6882.u5.the_hybrid_card_names_its_deep_seat', sourceRef: 'utils/tai/modelConfig.ts modelCardFor' }, () => {
  const hybrid = MODEL_CARDS.find(c => c.id === 'qwen-apple')!;
  const pcc = modelCardFor(hybrid, 'pcc');
  assert.equal(pcc.title, 'Apple + Private Cloud'); assert.notEqual(pcc.residency, 'On this Mac', 'deep turns leave the Mac, so it never says On this Mac');
  const qwen = modelCardFor(hybrid, 'qwen');
  assert.equal(qwen.title, 'Qwen + Apple'); assert.equal(qwen.residency, 'On this Mac');
  for (const c of MODEL_CARDS.filter(c => c.id !== 'qwen-apple')) { assert.equal(modelCardFor(c, 'pcc'), c); assert.equal(modelCardFor(c, 'qwen'), c); }
});

proves({ claim: 'v6882.gate_e' as never, evidence: ['source-static'], id: 'v6882.u2.pill_preview_drawer_use_theme_tokens', sourceRef: 'src/styles/78-ui-blocks.css .tai-open-node/.tai-mini-preview/.tai-drawer' }, () => {
  const css = readFileSync('src/styles/78-ui-blocks.css', 'utf8');
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(m => /\.tai-(open-node|mini-preview|drawer)\b/.test(m[1]));
  assert.ok(rules.length >= 3, 'the open-node (v6.8.8.6: was the pill), preview and drawer rules are found');
  for (const m of rules) { assert.doesNotMatch(m[0], /--surface-2|--text-1/, `${m[1].trim()} uses theme tokens`); }
});

// v6.8.8.4 A5 (Ty: "the glass transcript pill has been removed"): Gate B left the preview as bare text, so it had no material of its own.
proves({ claim: 'v6882.gate_e' as never, evidence: ['source-static'], id: 'v6884.a5.the_preview_pill_has_its_own_glass', sourceRef: 'src/styles/78-ui-blocks.css .tai-mini-preview' }, () => {
  const css = readFileSync('src/styles/78-ui-blocks.css', 'utf8');
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(m => m[1]!.trim() === '.tai-mini-preview');   // (a reduced-motion rule is another)
  assert.ok(rules.length >= 1, 'the pill has a rule of its own');
  const body = rules.map(m => m[2]).join('\n');
  assert.match(body, /border:\s*1px solid var\(--ui-glass-border\)/, 'a glass border'); assert.match(body, /(?<!-webkit-)backdrop-filter:\s*var\(--ui-blur\)/, 'the blur');
  assert.match(body, /background:\s*color-mix\(in srgb, var\(--bg-panel-strong\) 90%, transparent\)/, 'a panel-strong tint'); assert.doesNotMatch(body, /background:\s*transparent/, 'not bare text');
  assert.match(body, /box-shadow:[^;]*--ui-glass-edge[^;]*--ui-glass-shadow/, 'the glass edge and shadow'); assert.match(body, /border-radius:\s*14px/); assert.match(body, /width:\s*260px/);
});

finishEvidenceSuite('v6.8.8.2 Gate E UI notes U2–U5: the preview opens the composer conversation, the ideas neuron bus, the hybrid card, theme tokens');
