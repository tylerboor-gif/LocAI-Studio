// v6.8.7.3 D5 — a web answer's sources as pills, mounted for real: on the stage's conversation while the reply is still
// streaming, expanded (title, address, when read, the passage, Open), by keyboard (aria-expanded, Escape closes and puts
// focus back on the pill), and in the saved conversation. The session comes from the production reducer; no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiConversation } from '../../src/components/tai/TaiConversation';
import { TaiTranscriptSheet } from '../../src/components/TaiTranscriptHistory';
import { newTaiSession, reduceTaiSession, type TaiSessionV1, type TaiSessionEvent } from '../../src/utils/tai/sessionProtocol';
import { taiTranscriptRecord } from '../../src/utils/tai/transcriptStore';
import { webSourcesOf } from '../../src/utils/tai/browser/webSources';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: 'v6873.d5_source_pills', evidence: 'production-mount' as const };
const settle = () => new Promise(r => setTimeout(r, 15));
const click = async (el: Element | null | undefined) => { assert.ok(el, 'element to click'); await act(async () => { el!.dispatchEvent(new domWindow.Event('click', { bubbles: true })); await settle(); }); };
const key = async (el: Element | null | undefined, k: string) => { assert.ok(el); await act(async () => { const ev = new domWindow.Event('keydown', { bubbles: true }); Object.defineProperty(ev, 'key', { value: k }); el!.dispatchEvent(ev); await settle(); }); };

const READ_AT = new Date(2026, 10, 13, 14, 2).getTime();
const sources = webSourcesOf([
  { label: 'W1', doc: { url: 'https://www.bbc.co.uk/news/bridge', title: 'Lumen Bridge opens to walkers', fetchedAt: READ_AT }, text: 'The Lumen Bridge opened to walkers on Tuesday morning.' },
  { label: 'W2', doc: { url: 'https://example.com/city/bridge', title: 'City notes', fetchedAt: READ_AT }, text: 'It is 840 metres long.' },
  { label: 'W3', doc: { url: 'https://www.bbc.co.uk/news/bridge', title: 'Lumen Bridge opens to walkers', fetchedAt: READ_AT }, text: 'Cyclists follow next month.' },
]);
const ev = (s: TaiSessionV1, e: TaiSessionEvent) => reduceTaiSession(s, { ...e, epoch: s.epoch } as TaiSessionEvent);
function streaming(): TaiSessionV1 {
  let s: TaiSessionV1 = { ...newTaiSession({ sessionId: 'pills-1', mode: 'qwen-text', at: 1 }), state: 'listening' } as TaiSessionV1;
  s = ev(s, { type: 'user.final', at: 2, turnId: 'u1', text: 'When did the bridge open?', source: 'typed' } as TaiSessionEvent);
  s = ev(s, { type: 'response.started', at: 3, responseId: 'r1', source: 'qwen-local' } as TaiSessionEvent);
  s = ev(s, { type: 'response.generated', at: 4, responseId: 'r1', text: 'Looking that up. ', cumulative: false } as TaiSessionEvent);
  return s;
}

const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
const show = async (s: TaiSessionV1) => { await act(async () => { root.render(<TaiConversation session={s} transports={[]} preferredMode="qwen-text" onSelectMode={() => {}} voices={{}} voiceIds={{}} onVoice={() => {}} onLoadVoices={() => {}} onStart={() => {}} onStop={() => {}} onInterrupt={() => {}} composer={null} />); await settle(); }); };
const pills = () => [...host.querySelectorAll('[data-tai-sources="r1"] .ui-pill')];

await provesAsync({ ...C, id: 'v6873.d5.pills_appear_while_streaming', sourceRef: 'webLookup answerFromDocs onRoute(webLookup.sources) → reducer response.route → TaiConversation turnExtras → SourcePills → PillGroup' }, async () => {
  let s = streaming();
  await show(s);
  assert.equal(pills().length, 0, 'no sources known yet: no pills');
  s = ev(s, { type: 'response.route', at: 5, responseId: 'r1', route: { answeredBy: 'none', tier: 'rules', intent: 'web', webLookup: { sources } } } as TaiSessionEvent);
  await show(s);
  assert.deepEqual(pills().map(p => p.textContent), ['bbc.co.uk', 'example.com'], 'one pill per site, the site’s name on it, as soon as LocAI knows them');
  const t = s.turns.find(x => x.role === 'assistant')!;
  assert.ok(t.role === 'assistant' && t.delivery !== 'heard', 'still streaming: the reply has not finished');
  // a later route update from the brain (no sources of its own) keeps the pills
  s = ev(s, { type: 'response.route', at: 6, responseId: 'r1', route: { answeredBy: 'qwen', reason: 'answered from the pages' } } as TaiSessionEvent);
  s = ev(s, { type: 'response.generated', at: 7, responseId: 'r1', text: 'It opened on Tuesday [W1].', cumulative: false } as TaiSessionEvent);
  await show(s);
  assert.equal(pills().length, 2);
  assert.doesNotMatch(host.querySelector('[data-tai-streamer], .tai-transcript')?.textContent ?? '', /Sources:/);
});

await provesAsync({ ...C, id: 'v6873.d5.pill_expands_with_details_and_keyboard', sourceRef: 'ui PillGroup (aria-expanded, aria-controls, Escape, focus back) · SourcePills SourceDetail' }, async () => {
  const [bbc, ex] = pills();
  assert.equal(bbc.getAttribute('aria-expanded'), 'false'); assert.equal(bbc.getAttribute('type'), 'button');
  assert.equal(host.querySelector('[data-tai-sources="r1"] [role="group"]')?.getAttribute('aria-label'), 'Sources for this reply: 2 sites');
  await click(bbc);
  assert.equal(bbc.getAttribute('aria-expanded'), 'true');
  const panel = host.querySelector('.ui-pill-panel');
  assert.ok(panel, 'the panel it controls is shown');
  assert.equal(panel!.id, bbc.getAttribute('aria-controls'), 'aria-controls names the panel');
  assert.equal(panel!.getAttribute('role'), 'region');
  const text = panel!.textContent ?? '';
  assert.match(text, /Lumen Bridge opens to walkers/); assert.match(text, /https:\/\/www\.bbc\.co\.uk\/news\/bridge/); assert.match(text, /Read /);
  assert.match(text, /opened to walkers on Tuesday morning/); assert.match(text, /Cyclists follow next month/, 'both passages from that page');
  const open = panel!.querySelector('a');
  assert.equal(open?.textContent, 'Open'); assert.equal(open?.getAttribute('href'), 'https://www.bbc.co.uk/news/bridge'); assert.equal(open?.getAttribute('rel'), 'noopener noreferrer');
  // the other pill opens instead (one at a time)
  await click(ex);
  assert.equal(bbc.getAttribute('aria-expanded'), 'false'); assert.equal(ex.getAttribute('aria-expanded'), 'true');
  assert.match(host.querySelector('.ui-pill-panel')?.textContent ?? '', /840 metres/);
  // Escape inside the panel closes it and puts focus back on its pill
  let focused: Element | null = null;
  const origFocus = domWindow.HTMLElement.prototype.focus;
  domWindow.HTMLElement.prototype.focus = function (this: Element) { focused = this; };
  try { await key(host.querySelector('.ui-pill-panel a'), 'Escape'); } finally { domWindow.HTMLElement.prototype.focus = origFocus; }
  assert.equal(host.querySelector('.ui-pill-panel'), null, 'Escape closed it'); assert.equal(ex.getAttribute('aria-expanded'), 'false');
  assert.equal(focused, ex, 'focus went back to the pill');
  // Escape on the pill itself, and a second click, close too
  await click(bbc); await key(bbc, 'Escape'); assert.equal(bbc.getAttribute('aria-expanded'), 'false');
  await click(bbc); await click(bbc); assert.equal(bbc.getAttribute('aria-expanded'), 'false');
});

await provesAsync({ ...C, id: 'v6873.d5.pills_in_the_saved_conversation', sourceRef: 'transcriptStore taiTranscriptRecord (route kept) → TaiTranscriptSheet → SourcePills' }, async () => {
  let s = streaming();
  s = ev(s, { type: 'response.route', at: 5, responseId: 'r1', route: { answeredBy: 'none', tier: 'rules', intent: 'web', webLookup: { sources } } } as TaiSessionEvent);
  s = ev(s, { type: 'response.generated', at: 6, responseId: 'r1', text: 'It opened on Tuesday [W1].', cumulative: false } as TaiSessionEvent);
  s = ev(s, { type: 'response.completed', at: 7, responseId: 'r1', audible: false } as TaiSessionEvent);
  const record = taiTranscriptRecord({ ...s, state: 'stopped' } as TaiSessionV1);
  await act(async () => { root.render(<TaiTranscriptSheet record={record} session={s} onClose={() => {}} />); await settle(); });
  const saved = [...document.querySelectorAll('[data-tai-sources="r1"] .ui-pill')];
  assert.deepEqual(saved.map(p => p.textContent), ['bbc.co.uk', 'example.com'], 'the saved conversation shows the same pills');
  await click(saved[1]);
  assert.match(document.querySelector('.ui-pill-panel')?.textContent ?? '', /https:\/\/example\.com\/city\/bridge/);
  await act(async () => root.unmount()); host.remove();
});

finishEvidenceSuite('v6873 source pills (mounted; production reducer and record)');
