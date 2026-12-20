// v6.8.8.9 session 7, Gate N (N4) mounted: the real TaiConversation shows LocAI's exact receipt under her sentence when the turn's macCommand was said by
// her ('hers'), and nothing when LocAI's own line was said ('locai') or no phraser was asked. Made-up turns; no model, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiConversation } from '../../src/components/tai/TaiConversation';
import { newTaiSession } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const host = document.createElement('div'); document.body.appendChild(host);
const root = createRoot(host), at = 1_800_000_000_000;
const session = (macCommand: Record<string, unknown>, text: string) => ({ ...newTaiSession({ sessionId: 'n4', mode: 'qwen-local', at }), state: 'listening', turns: [
  { id: 'u', role: 'user', source: 'typed', text: 'Open TextEdit.', status: 'final', startedAt: at, updatedAt: at, revisions: [] },
  { id: 'a', role: 'assistant', responseId: 'r', source: 'qwen-local', generatedText: text, startedAt: at, updatedAt: at, route: { answeredBy: 'none', macCommand } }] }) as never;
const STEPS = [{ cmd: { kind: 'open_app', name: 'TextEdit' }, line: 'TextEdit is open.', outcome: 'done' }, { cmd: { kind: 'open_app', name: 'Notes' }, line: 'Notes is open.', outcome: 'done' }];
const show = async (macCommand: Record<string, unknown>, text: string) => {
  await act(async () => root.render(<TaiConversation session={session(macCommand, text)} transports={[{ mode: 'qwen-local', label: 'Qwen', available: true, egress: 'none', billing: 'Local zero', privacy: 'Local only', ratePerMinuteUsd: null, rateSource: null, rateAsOf: null, bargeIn: 'natural' }]}
    voices={[]} voiceDiscovery={undefined as never} voiceIds={{}} onVoice={() => {}} onLoadVoices={() => {}} onStart={() => {}} onStop={() => {}} onInterrupt={() => {}} composer={null} />));
  return host.querySelector('[data-tai-mac-receipt]') as HTMLElement | null;
};
await provesAsync({ claim: undefined as never, id: 'v6889s7.n4.the_transcript_shows_the_receipt_under_her_sentence_only_when_she_said_it', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'TaiConversation.tsx data-tai-mac-receipt (macCommand.said === hers)' }, async () => {
  const hers = await show({ kind: 'open_app', outcome: 'done', by: 'command-read', said: 'hers', steps: STEPS }, 'Both are open for you.');
  assert.ok(hers, 'the receipt is shown'); assert.equal(hers!.textContent, 'TextEdit is open. Notes is open.', 'LocAI\'s exact lines, in order'); assert.match(host.textContent ?? '', /Both are open for you\./, 'her sentence is the reply');
  assert.equal(await show({ kind: 'open_app', outcome: 'done', by: 'command-read', said: 'locai', saidWhy: 'late', steps: STEPS }, 'TextEdit is open. Notes is open.'), null, 'LocAI\'s own line: no second copy');
  assert.equal(await show({ kind: 'open_app', outcome: 'done', by: 'command-read', steps: STEPS }, 'TextEdit is open. Notes is open.'), null, 'no phraser asked: as before');
  await act(async () => root.render(<></>));
});
finishEvidenceSuite('v6889-s7-gate-n-ui');
