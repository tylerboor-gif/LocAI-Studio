// v6.8.8.10 session 1, Gate A3 (the page): her thinking is shown under her reply as a "Thought" pill, never as the reply's words.
// The real components/tai/TaiConversation.tsx mounted over sessions built by the real reducer (sessionProtocol.ts reduceTaiSession: a reply with
// thinking, a reply with none, a reply whose thinking is only spaces). No launcher, no provider, no model. $0.
// Proves: a "Thought" pill (data-tai-thought) is rendered only under a reply that has thought text; the thinking is not in the page until the pill
// is clicked (so not in the reply's line), appears in the popover after the click, and the reply's own line never holds it; a reply with no
// thinking, or only spaces, has no pill.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiConversation } from '../../src/components/tai/TaiConversation';
import { newTaiSession, reduceTaiSession, type TaiSessionEvent, type TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const g = globalThis as { getComputedStyle?: (el: Element) => unknown };
Object.assign(globalThis, { innerWidth: 1440, innerHeight: 900 });
if (typeof g.getComputedStyle !== 'function') g.getComputedStyle = (el: Element) => ({ display: (el as HTMLElement).closest?.('[hidden]') ? 'none' : 'block', visibility: 'visible', getPropertyValue: () => '' });
const settle = async (ms = 40) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };

const THOUGHT = 'He wants the date, so I weigh today against the calendar.', REPLY = 'It is the sixth.';
let s: TaiSessionV1 = newTaiSession({ sessionId: 's-a3', mode: 'text', at: 1 });
const ev = (e: Record<string, unknown>) => { s = reduceTaiSession(s, { epoch: s.epoch, at: 10, ...e } as TaiSessionEvent); };
ev({ type: 'response.started', responseId: 'r-with', source: 'qwen-local' }); ev({ type: 'response.generated', responseId: 'r-with', text: REPLY, cumulative: false }); ev({ type: 'response.thought', responseId: 'r-with', text: THOUGHT });
ev({ type: 'response.completed', responseId: 'r-with', audible: false });
ev({ type: 'response.started', responseId: 'r-none', source: 'qwen-local' }); ev({ type: 'response.generated', responseId: 'r-none', text: 'A reply with no thinking.', cumulative: false }); ev({ type: 'response.completed', responseId: 'r-none', audible: false });
ev({ type: 'response.started', responseId: 'r-blank', source: 'qwen-local' }); ev({ type: 'response.generated', responseId: 'r-blank', text: 'A reply with blank thinking.', cumulative: false }); ev({ type: 'response.thought', responseId: 'r-blank', text: '   ' });
ev({ type: 'response.completed', responseId: 'r-blank', audible: false });

await provesAsync({ claim: undefined as never, evidence: ['production-mount', 'production-behavior'], id: 'v68810.s1.a3.a_thought_pill_only_under_a_reply_with_thinking_and_the_text_only_after_a_click', sourceRef: 'components/tai/TaiConversation.tsx (DetailPill data-tai-thought) over reduceTaiSession' }, async () => {
  const el = document.createElement('div'); document.body.append(el); const root = createRoot(el);
  await act(async () => root.render(<TaiConversation session={s} transports={[]} preferredMode="qwen-text" voices={{}} voiceIds={{}} onVoice={() => {}} onLoadVoices={() => {}} onStart={() => {}} onStop={() => {}} onInterrupt={() => {}} composer={null} />)); await settle();
  const pills = [...document.querySelectorAll('[data-tai-thought]')];
  assert.equal(pills.length, 1, 'one pill, for the one reply with thinking'); assert.equal(pills[0]!.getAttribute('data-tai-thought'), 'r-with');
  assert.equal(pills[0]!.querySelector('button')?.textContent, 'Thought');
  assert.ok(document.body.textContent!.includes(REPLY), 'her reply is on the page');
  assert.ok(!document.body.textContent!.includes(THOUGHT), 'her thinking is not on the page before the click: not in the reply\'s line');
  assert.ok(!document.body.textContent!.includes('weigh today'));
  await act(async () => { (pills[0]!.querySelector('button') as HTMLButtonElement).click(); }); await settle();
  const shown = document.querySelector('.tai-thought-text'); assert.ok(shown, 'the popover holds her thinking after the click'); assert.equal(shown!.textContent, THOUGHT);
  assert.ok(!pills[0]!.textContent!.includes(THOUGHT), 'and it is in the popover, not in the reply\'s own line');
  await act(async () => root.unmount()); el.remove();
});
finishEvidenceSuite('v68810-s1-a3-thought-ui');
