// v6.8.8.13 session 2, Gate B.2 (audit gap 8): the composer's image control has Off, starts there, and decides whether the image
// tool travels. The real panel, then the real ChatPage with the real OpenAI sender; the only stand-in is global `fetch`.
// Made-up key, no network, no model, $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act, useState } from 'react';
import TestRenderer from 'react-test-renderer';
import { ConversationImagePanel } from '../../src/components/ConversationImagePanel';
import { ChatPage } from '../../src/pages/Chat';
import { createConversation, ensureConversationsLoaded, flushConversations } from '../../src/utils/conversationStore';
import { recordImage, type ImageGenerationToolConfig } from '../../src/utils/interactImaging';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: ['production-mount'] as ['production-mount'] };
const text = (n: any): string => typeof n === 'string' ? n : n.children.map(text).join('');
const open = async (r: TestRenderer.ReactTestRenderer) => act(async () => r.root.findByProps({ 'data-image-summary': true }).props.onClick());
const choose = async (r: TestRenderer.ReactTestRenderer, label: 'Off' | 'Auto' | 'New' | 'Edit') => {
  // The page has other radio groups with an "Off" and an "Auto"; only the image control's own are read.
  const panel = r.root.findByProps({ 'data-panel': 'conversation-imaging' });
  const radio = panel.findAll(n => n.type === 'button' && n.props.role === 'radio').find(n => text(n) === label);
  assert.ok(radio, `the image control has no "${label}" choice`);
  assert.ok(!radio.props.disabled, `"${label}" cannot be chosen`);
  await act(async () => radio.props.onClick());
};
await ensureConversationsLoaded();
const conversation = () => createConversation('openai-chat', 'openai', {}).id;

await provesAsync({ ...C, id: 'v68813.s2b.image_panel_off_is_default_and_hands_no_tool', sourceRef: 'ConversationImagePanel → onConfigure' }, async () => {
  const id = conversation();
  recordImage(id, { url: 'data:image/png;base64,AAAA' });   // something to edit
  const exposed = { generation: true, editing: true, partials: false };
  const got: Array<ImageGenerationToolConfig | null> = [];
  const last = () => got[got.length - 1] as any;
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<ConversationImagePanel conversationId={id} exposed={exposed} onConfigure={tool => got.push(tool)} />); });
  assert.equal(last(), null, 'with nothing chosen the panel must hand no image tool');
  await open(r);
  for (const [label, action] of [['Auto', 'auto'], ['New', 'generate'], ['Edit', 'edit']] as const) {
    await choose(r, label);
    assert.ok(last(), `${label} must hand the image tool`);
    assert.equal(last().type, 'image_generation', label);
    assert.equal(last().action ?? 'auto', action, `${label}: the tool asks for the wrong action`);
  }
  await choose(r, 'Off');
  assert.equal(last(), null, 'Off again must take the tool away');
  await act(async () => r.unmount());

  got.length = 0;
  await act(async () => { r = TestRenderer.create(<ConversationImagePanel conversationId={id} exposed={exposed} railOn onConfigure={tool => got.push(tool)} />); });
  assert.equal(last()?.type, 'image_generation', '"Image generation" on in the settings must start the panel at Auto');
  await open(r);
  await choose(r, 'Off');
  assert.equal(last(), null, 'the panel\'s Off must decide over the settings switch');
  await act(async () => r.unmount());
});

await provesAsync({ ...C, evidence: ['production-mount', 'wire-request'] as never, id: 'v68813.s2b.chat_sends_image_tool_only_when_chosen', sourceRef: 'ChatPage → ConversationImagePanel → sendChatMessage → provider body' }, async () => {
  const id = conversation();
  const sent: any[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)); sent.push(body);
    const events = String(url).includes('/v1/responses')
      ? [{ type: 'response.output_text.delta', delta: 'ok' }, { type: 'response.completed', response: { id: `resp_${sent.length}`, status: 'completed', output: [], usage: { input_tokens: 1, output_tokens: 1 } } }]
      : [{ choices: [{ delta: { content: 'ok' }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1 } }];
    return new Response(events.map(e => `data: ${JSON.stringify(e)}\n\n`).join('') + 'data: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } });
  }) as typeof fetch;
  function Host() {
    const [messages, setMessages] = useState<any[]>([]), [input, setInput] = useState('What is a comet?');
    return <>
      <button data-type-again onClick={() => setInput('And an asteroid?')} />
      <ChatPage sessionKey="openai-chat" scopeKey={`openai-chat::${id}`} provider="gpt" apiKey="made-up" apiBase="/openai" config={{ model: 'gpt-6.2-sol', temperature: 1, maxTokens: 512, systemPrompt: '' } as never}
        messages={messages} setMessages={setMessages} input={input} setInput={setInput} onSpend={() => {}} costPer1M={[1, 1]} />
    </>;
  }
  let r!: TestRenderer.ReactTestRenderer;
  const carriesImageTool = (body: any) => (body.tools ?? []).some((t: any) => t.type === 'image_generation');
  const sendOne = async () => {
    const before = sent.length;
    const enabled = () => r.root.findAllByType('button').find(b => b.props.onClick?.name === 'handleSend' && !b.props.disabled);
    // Send waits for the composer's own loading (files, sources). Yield until it says it is ready, not for a set time.
    for (let turn = 0; turn < 500 && !enabled(); turn++) await act(async () => { await new Promise(resolve => setImmediate(resolve)); });
    assert.ok(enabled(), 'the composer offers no enabled Send');
    await act(async () => { await enabled()!.props.onClick(); });
    assert.equal(sent.length, before + 1, 'one Send must make one request');
    return sent[before];
  };
  try {
    await act(async () => { r = TestRenderer.create(<Host />); });
    assert.ok(!carriesImageTool(await sendOne()), 'an ordinary message carried the image tool although nobody chose it');
    await open(r);
    await choose(r, 'Auto');
    await act(async () => r.root.findByProps({ 'data-type-again': true }).props.onClick());
    assert.ok(carriesImageTool(await sendOne()), 'Auto was chosen and the request carries no image tool');
  } finally {
    await act(async () => r?.unmount());
    globalThis.fetch = original;
  }
});
await flushConversations();
finishEvidenceSuite('Image Off default and choice, on the real panel and the real ChatPage request; no live provider call');
