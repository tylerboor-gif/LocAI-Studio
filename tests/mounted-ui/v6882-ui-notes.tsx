// v6.8.8.2 Gate E UI notes U2–U5 (Ty, 11-25): the bubble opens Mini TIA's conversation (not the drawer); the ideas node is a
// neuron of the stage network (bus: rev, published place); the hybrid card names its deep seat; the pill, bubble and drawer use
// theme tokens. Real components for U4; the bus and modelConfig are pure; U2 is source-static. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiDelivery } from '../../src/components/TaiDelivery';
import { MiniConversation } from '../../src/components/tai/TaiMiniConversation';
import { setIdeaNode, ideaNodeState, publishIdeaNode, ideaNodeAt, miniConversationOpen, setMiniConversationOpen, OPEN_MINI_COMPOSER, __resetDeliveryBusForTests } from '../../src/components/tai/deliveryBus';
import { setAnalystBackingForTests, writeFinding, loadAnalyst } from '../../src/utils/tai/analyst/store';
import { setSleepTransportForTests } from '../../src/utils/tai/sleep/client';
import { modelCardFor, MODEL_CARDS } from '../../src/utils/tai/modelConfig';
import type { Finding } from '../../src/utils/tai/analyst/finding';
import type { TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6882.gate_e' as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = async (ms = 40) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const session = (turns: Array<{ role: 'user' | 'assistant'; text: string }>, state = 'listening'): TaiSessionV1 => ({ sessionId: 'sess-1', state, mode: 'qwen-apple', activeResponseId: null,
  turns: turns.map((t, i) => t.role === 'user' ? { id: `u${i}`, role: 'user', text: t.text, source: 'typed' } : { id: `a${i}`, role: 'assistant', responseId: `r${i}`, generatedText: t.text, heardText: t.text, delivery: 'completed' }) } as unknown as TaiSessionV1);
const idea = (): Finding => ({ id: 'f-1', subject: 'cleanup', kind: 'housekeeping', code: 'stale-branch', title: 'Three old branches can go.', summary: 'They were merged weeks ago.', evidence: [{ kind: 'commit', ref: 'abc' }], createdAt: 1, state: 'open', actions: ['dismiss'] } as unknown as Finding);

await provesAsync({ ...C, id: 'v6882.u4.the_bubble_opens_the_composer_conversation_not_the_drawer', sourceRef: 'TaiDelivery.tsx bubble onClick; deliveryBus requestMiniComposer' }, async () => {
  __resetDeliveryBusForTests();
  let saved: string | null = null;
  setAnalystBackingForTests({ load: async () => saved, save: async t => { saved = t; } });
  await loadAnalyst(); await writeFinding(idea());
  setSleepTransportForTests(async () => new Response(JSON.stringify({ changes: [] })));
  const widthWas = Object.getOwnPropertyDescriptor(window, 'innerWidth');
  Object.defineProperty(window, 'innerWidth', { value: 1200, configurable: true });
  const dock = document.createElement('div'); dock.setAttribute('data-tai-dock', ''); const orb = document.createElement('div'); orb.className = 'tai-dock-orb';
  orb.getBoundingClientRect = () => ({ left: 100, top: 100, width: 60, height: 60, right: 160, bottom: 160, x: 100, y: 100, toJSON: () => ({}) }) as DOMRect;
  dock.append(orb); document.body.append(dock);
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  let opened = 0; const onOpen = () => { opened++; }; window.addEventListener(OPEN_MINI_COMPOSER, onOpen);
  await act(async () => root.render(<TaiDelivery session={session([{ role: 'user', text: 'Morning.' }, { role: 'assistant', text: 'Morning, Ty.' }])} firstReadMs={0} />));
  await settle(80);
  const bubble = document.querySelector<HTMLElement>('[data-tai-bubble]');
  assert.ok(bubble, 'her bubble is beside the Mini orb');
  await act(async () => bubble!.click());
  assert.equal(miniConversationOpen(), true, 'the conversation is open'); assert.equal(opened, 1, 'the composer was asked to open (locai:tai-open-composer)');
  assert.equal(document.querySelector('[data-tai-drawer]'), null, 'the drawer is not opened by the bubble');
  window.removeEventListener(OPEN_MINI_COMPOSER, onOpen);
  await act(async () => root.unmount()); host.remove(); dock.remove();
  if (widthWas) Object.defineProperty(window, 'innerWidth', widthWas); else delete (window as unknown as Record<string, unknown>).innerWidth;
  setSleepTransportForTests(null); setAnalystBackingForTests(null); __resetDeliveryBusForTests();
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

proves({ claim: 'v6882.gate_e' as never, evidence: ['production-behavior'], id: 'v6882.u3.idea_node_rev_changes_with_the_items_and_the_place_goes_stale', sourceRef: 'components/tai/deliveryBus.ts' }, () => {
  __resetDeliveryBusForTests();
  setIdeaNode(1, 'f-1'); const r1 = ideaNodeState().rev; assert.ok(r1 > 0, 'something open pulses');
  setIdeaNode(1, 'f-1'); assert.equal(ideaNodeState().rev, r1, 'the same key: no new pulse');
  setIdeaNode(1, 'f-2'); const r2 = ideaNodeState().rev; assert.ok(r2 > r1, 'a different item with the same count is a change');
  setIdeaNode(2, 'f-2,f-3'); assert.ok(ideaNodeState().rev > r2);
  assert.equal(ideaNodeAt(), null, 'nothing published yet');
  const realNow = Date.now; let t = 1_000_000; Date.now = () => t;
  try {
    publishIdeaNode(320, 210, 0.7);
    assert.deepEqual({ x: ideaNodeAt()!.x, y: ideaNodeAt()!.y, front: ideaNodeAt()!.front }, { x: 320, y: 210, front: 0.7 });
    t += 499; assert.ok(ideaNodeAt(), 'fresh within 500 ms');
    t += 2; assert.equal(ideaNodeAt(), null, 'stale after 500 ms, so the label falls back to the ring');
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

proves({ claim: 'v6882.gate_e' as never, evidence: ['source-static'], id: 'v6882.u2.pill_bubble_drawer_use_theme_tokens', sourceRef: 'src/styles/78-ui-blocks.css .tai-open-pill/.tai-bubble/.tai-drawer' }, () => {
  const css = readFileSync('src/styles/78-ui-blocks.css', 'utf8');
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(m => /\.tai-(open-pill|bubble|drawer)\b/.test(m[1]));
  assert.ok(rules.length >= 3, 'the pill, bubble and drawer rules are found');
  for (const m of rules) { assert.doesNotMatch(m[0], /--surface-2|--text-1/, `${m[1].trim()} uses theme tokens`); }
});

finishEvidenceSuite('v6.8.8.2 Gate E UI notes U2–U5: the bubble opens the composer conversation, the ideas neuron bus, the hybrid card, theme tokens');
