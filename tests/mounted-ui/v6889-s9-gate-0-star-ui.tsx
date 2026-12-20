// v6.8.8.9 session 9, Gate 0 (0.7) mounted [Ty, 12-19: the star does not belong on the stage]: the star is on her reply in Activity › Conversations (the
// transcript sheet) only. The real TaiConversation over a made-up conversation, handed a `renderStar` the old way (a stand-in that would draw a marker) to
// prove the stage no longer calls it; the real TaiTranscriptSheet with the real StarReply. Made-up text, no model, no network. $0.
// Proves: her reply is on the stage and carries no star (no `data-tai-favorite`, and a leftover `renderStar` prop is never called); the prop is gone from
// TaiConversation and the host no longer passes it; StarReply is still in the transcript sheet, once, on her reply and not on his turn.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiConversation } from '../../src/components/tai/TaiConversation';
import { TaiTranscriptSheet } from '../../src/components/TaiTranscriptHistory';
import { newTaiSession, reduceTaiSession, type TaiSessionV1, type TaiSessionEvent } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const ev = (s: TaiSessionV1, e: TaiSessionEvent) => reduceTaiSession(s, { ...e, epoch: s.epoch } as TaiSessionEvent);
function conversation(): TaiSessionV1 {
  let s: TaiSessionV1 = { ...newTaiSession({ sessionId: 'star-9', mode: 'qwen-text', at: 1 }), state: 'listening' } as TaiSessionV1;
  s = ev(s, { type: 'user.final', at: 2, turnId: 'u1', text: 'What is on my list today?', source: 'typed' } as TaiSessionEvent);
  s = ev(s, { type: 'response.started', at: 3, responseId: 'r1', source: 'qwen-local' } as TaiSessionEvent);
  s = ev(s, { type: 'response.route', at: 4, responseId: 'r1', route: { answeredBy: 'qwen', deepBrain: 'qwen', tier: 'rules', routeMs: 12 } } as TaiSessionEvent);
  s = ev(s, { type: 'response.generated', at: 5, responseId: 'r1', text: 'Two things: the dentist and the rent.', cumulative: false } as TaiSessionEvent);
  s = ev(s, { type: 'response.completed', at: 6, responseId: 'r1', audible: false } as TaiSessionEvent);
  return s;
}
const mountStage = async (extra: Record<string, unknown>) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(<TaiConversation session={conversation()} transports={[{ mode: 'qwen-local', label: 'Qwen', available: true, egress: 'none', billing: 'Local zero', privacy: 'Local only', ratePerMinuteUsd: null, rateSource: null, rateAsOf: null, bargeIn: 'natural' }] as never}
    voices={[]} voiceIds={{}} onVoice={() => {}} onLoadVoices={() => {}} onStart={() => {}} onStop={() => {}} onInterrupt={() => {}} composer={null} {...(extra as object)} />)); await settle(80);
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};

await provesAsync({ ...C, id: 'v6889.s9.0_7.her_reply_on_the_stage_has_no_star_and_a_renderStar_handed_in_is_never_called', sourceRef: 'components/tai/TaiConversation.tsx (renderStar removed)' }, async () => {
  const calls: string[] = [];
  const m = await mountStage({ renderStar: (_s: unknown, id: string) => { calls.push(id); return <span data-star-stand-in={id}>star</span>; } });
  try {
    assert.ok(m.host.textContent!.includes('Two things: the dentist and the rent.'), 'her reply is on the stage (so the missing star is not a missing reply): ' + m.host.textContent!.slice(0, 200));
    assert.deepEqual(calls, [], 'the stage never asks for a star'); assert.equal(m.host.querySelectorAll('[data-star-stand-in], [data-tai-favorite]').length, 0, 'no star on the stage, whoever supplied it');
    assert.equal(document.querySelectorAll('[data-tai-favorite]').length, 0);
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6889.s9.0_7.the_prop_is_gone_the_host_does_not_pass_it_and_the_star_stays_in_the_transcript_sheet_on_her_reply_only', sourceRef: 'TaiConversation.tsx, TaiAppHost.tsx, TaiTranscriptHistory.tsx StarReply' }, async () => {
  const conv = readFileSync('src/components/tai/TaiConversation.tsx', 'utf8'), host = readFileSync('src/components/TaiAppHost.tsx', 'utf8'), sheet = readFileSync('src/components/TaiTranscriptHistory.tsx', 'utf8');
  assert.ok(!/renderStar/.test(conv), 'TaiConversation has no renderStar prop or call (the stage has no star)'); assert.ok(!/renderStar/.test(host), 'the host passes none'); assert.ok(!/StarReply/.test(host), 'and no longer imports StarReply');
  assert.ok(/import\s*\{\s*StarReply\s*\}\s*from\s*'\.\/StarReply'/.test(sheet) && /<StarReply /.test(sheet), 'the transcript sheet keeps StarReply');
  const root = document.createElement('div'); document.body.append(root); const r = createRoot(root);
  try {
    await act(async () => r.render(<TaiTranscriptSheet record={null} session={{ ...conversation(), state: 'stopped' }} onClose={() => {}} />)); await settle(80);
    assert.equal(document.querySelectorAll('[data-tai-favorite]').length, 1, 'one star in the sheet (it opens as a layer on the page)');
    const turns = [...document.querySelectorAll('ol.tai-transcript > li')]; assert.equal(turns[0]!.querySelector('[data-tai-favorite]'), null, 'none on his turn'); assert.ok(turns[1]!.querySelector('[data-tai-favorite]'), 'one on hers');
  } finally { await act(async () => r.unmount()); root.remove(); }
});

finishEvidenceSuite('v6889-s9-gate-0-star-ui');
