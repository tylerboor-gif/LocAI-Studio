// v6.8.8.6 session 2B Gate H2 (item 4), mounted: where the Diagnostics pill goes. With the host's Diagnostics slot (the usage rail, below the
// TIA Native status) the pill is portaled into it and the history block holds only the Activity link; in the stacked TaiConversation (no slot)
// the pill stays beside the history link. Diagnostics exist when a voice-engines panel is given (TaiConversation hasDiagnostics). Real parts hook;
// made-up session, no network, $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiConversation, useTaiConversationParts, type TaiConversationProps } from '../../src/components/tai/TaiConversation';
import { newTaiSession } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = async (ms = 20) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const session = { ...newTaiSession({ sessionId: 'diag-1', mode: 'qwen-text', at: 1 }), state: 'stopped' } as ReturnType<typeof newTaiSession>;
const props = (o: Partial<TaiConversationProps> = {}): TaiConversationProps => ({ session, transports: [], preferredMode: 'qwen-text', onSelectMode: () => {}, voices: {}, voiceIds: {}, onVoice: () => {}, onLoadVoices: () => {}, onStart: () => {}, onStop: () => {}, onInterrupt: () => {}, composer: null,
  historyPanel: <button type="button" className="locai-pill" data-tai-history-link>Conversations and history · Activity</button>, ...o } as TaiConversationProps);
/** The stage's use of the parts: the history block where the rail puts it, and the diagnostics part (a portal into the slot). */
function StageParts(p: TaiConversationProps) { const parts = useTaiConversationParts(p); return <section data-tai-contextual-settings>{parts.historyPanel}{parts.diagnosticsPanel}</section>; }
const mount = async (node: React.ReactElement) => { const host = document.createElement('div'); document.body.append(host); const root = createRoot(host); await act(async () => root.render(node)); await settle(); return { host, close: async () => { await act(async () => root.unmount()); host.remove(); } }; };

await provesAsync({ ...C, id: 'v6886.s2b.h2.diagnostics_pill_is_in_the_usage_rails_slot_not_beside_the_history_link', sourceRef: 'TaiConversation useTaiConversationParts (diagnosticsSlot, diagnosticsPanel, historyPanel); TaiAppHost [data-tai-diagnostics-slot]' }, async () => {
  const slot = document.createElement('div'); slot.setAttribute('data-tai-diagnostics-slot', ''); document.body.append(slot);
  const m = await mount(<StageParts {...props({ voiceEnginesPanel: <p>Voice engines: made-up engine</p>, diagnosticsSlot: slot })} />);
  try {
    const history = m.host.querySelector('[data-taui-session="history"]')!;
    assert.ok(history, 'the history block is there');
    assert.ok(history.querySelector('[data-tai-history-link]'), 'with the Activity link');
    assert.equal(history.querySelector('[data-tai-diagnostics]'), null, 'and no Diagnostics pill beside it');
    assert.equal(m.host.querySelector('[data-tai-diagnostics]'), null, 'none in the settings rail');
    const pill = slot.querySelector('[data-tai-diagnostics]');
    assert.ok(pill, 'the pill is inside the slot');
    assert.equal(pill!.textContent, 'Diagnostics');
    assert.equal(slot.querySelectorAll('[data-tai-diagnostics]').length, 1, 'once');
    await act(async () => { (pill as HTMLElement).click(); }); await settle();
    assert.ok(document.querySelector('[role="dialog"][aria-label="Session diagnostics"]'), 'it still opens the diagnostics');
  } finally { await m.close(); slot.remove(); }
});

await provesAsync({ ...C, id: 'v6886.s2b.h2.stacked_conversation_keeps_the_pill_beside_the_history_link', sourceRef: 'TaiConversation (no diagnosticsSlot: the stacked view)' }, async () => {
  const m = await mount(<TaiConversation {...props({ voiceEnginesPanel: <p>Voice engines: made-up engine</p> })} />);
  try {
    const fold = m.host.querySelector('[data-taui-session="history"] [data-tai-history-fold]')!;
    assert.ok(fold, 'the history row is there');
    assert.ok(fold.querySelector('[data-tai-history-link]'), 'with the Activity link');
    assert.ok(fold.querySelector('[data-tai-diagnostics]'), 'and the Diagnostics pill beside it (no usage slot here)');
  } finally { await m.close(); }
  const none = await mount(<TaiConversation {...props()} />);
  try { assert.equal(none.host.querySelector('[data-tai-diagnostics]'), null, 'no diagnostics, no pill'); assert.ok(none.host.querySelector('[data-tai-history-link]')); } finally { await none.close(); }
});

await provesAsync({ ...C, id: 'v6886.s2b.h2.no_diagnostics_no_pill_in_the_slot', sourceRef: 'TaiConversation diagnosticsPanel (hasDiagnostics false)' }, async () => {
  const slot = document.createElement('div'); document.body.append(slot);
  const m = await mount(<StageParts {...props({ diagnosticsSlot: slot })} />);
  try { assert.equal(slot.querySelector('[data-tai-diagnostics]'), null, 'nothing to diagnose, nothing in the slot'); assert.equal(slot.children.length, 0); assert.ok(m.host.querySelector('[data-tai-history-link]')); } finally { await m.close(); slot.remove(); }
});

finishEvidenceSuite('v6.8.8.6 session 2B Gate H2 mounted — the Diagnostics pill sits in the usage rail slot (or beside the history link in the stacked view)');
