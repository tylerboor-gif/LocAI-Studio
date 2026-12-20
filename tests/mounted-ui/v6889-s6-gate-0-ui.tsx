// v6.8.8.9 session 6, Gate 0 mounted (0.4 the lost voice is said where he is looking, 0.6 the room reading, 0.7 the worker's lines
// are a popover pill, 0.2 each app's largest main-thread lag). The real TaiReliabilityCard and the real TaiConversation over the
// real session reducer; a stand-in launcher answers the status routes. Made-up data only. No model, no network. $0.
// Proves: 1 the card's worker lines are a DetailPill (a button that opens a dialog), never a <details>; the room row and each app's
//   lag row show the launcher's numbers; 2 a session whose LocAI Voice was lost shows the line in the transcript
//   ([data-tai-voice-lost-line]) beside the turns.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiReliabilityCard } from '../../src/components/TaiReliabilityCard';
import { TaiConversation } from '../../src/components/tai/TaiConversation';
import { newTaiSession, reduceTaiSession, type TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = async (ms = 80) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
globalThis.fetch = (async (input: RequestInfo | URL) => {
  const path = String(input);
  if (path.endsWith('/tai/local/status')) return new Response(JSON.stringify({ state: 'ready', configured: { profile: 'made-up' }, workerLines: ['made-up line one', 'made-up line two'],
    lastRoom: { profile: 'made-up', launch: { availableMb: 1536, pressure: 'warning', needGb: 4.4 }, ready: null } }), { status: 200 });
  if (path.endsWith('/tai/native/status')) return new Response(JSON.stringify({ apps: { voice: { state: 'ready', mainLagMs: 40, maxMainLagMs: 4172 }, senses: { state: 'ready', mainLagMs: 10, maxMainLagMs: 300 } } }), { status: 200 });
  return new Response('{}', { status: 404 });
}) as typeof fetch;
const mount = async (node: React.ReactNode) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(node)); await settle(150);
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const q = (h: ParentNode, s: string) => h.querySelector(s) as HTMLElement | null;

await provesAsync({ ...C, id: 'v6889s6.0_7.the_workers_lines_are_a_popover_pill_and_the_room_and_lag_rows_show_the_launchers_numbers', sourceRef: 'TaiReliabilityCard.tsx (DetailPill worker lines, data-tai-diag-room, data-tai-diag-main-lag)' }, async () => {
  const session = newTaiSession({ sessionId: 's6-made-up', mode: 'qwen-apple', at: 1 });
  const m = await mount(<TaiReliabilityCard session={session} voiceId={null} />);
  try {
    const lines = q(m.host, '[data-tai-diag-worker-lines]'); assert.ok(lines, 'the worker lines are there');
    assert.equal(lines!.querySelector('details'), null, 'not a caret fold'); assert.equal(m.host.querySelector('details[data-tai-diag-worker-lines]'), null);
    const pill = lines!.querySelector('button.ui-detail-pill'); assert.ok(pill, 'a pill'); assert.equal(pill!.getAttribute('aria-haspopup'), 'dialog'); assert.equal(pill!.getAttribute('aria-expanded'), 'false');
    assert.ok(!document.body.textContent!.includes('made-up line one'), 'the lines are not drawn until asked');
    await act(async () => { (pill as HTMLElement).click(); }); await settle(50);
    assert.equal(pill!.getAttribute('aria-expanded'), 'true'); assert.ok(document.body.textContent!.includes('made-up line one'), 'opening it shows the lines');
    await act(async () => { (pill as HTMLElement).click(); }); await settle(20);
    const room = q(m.host, '[data-tai-diag-room]'); assert.ok(room, 'the room row'); assert.equal(room!.getAttribute('data-tai-diag-room'), 'warning'); assert.ok(room!.textContent!.includes('1.5 GB free') && room!.textContent!.includes('4.4 GB'), room!.textContent!);
    const voice = q(m.host, '[data-tai-diag-main-lag="voice"]'); assert.ok(voice, 'LocAI Voice\'s lag row'); assert.equal(voice!.getAttribute('data-max-lag-ms'), '4172');
    assert.equal(q(m.host, '[data-tai-diag-main-lag="senses"]')!.getAttribute('data-max-lag-ms'), '300');
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6889s6.0_4.the_lost_voice_line_is_in_the_transcript_where_he_is_looking', sourceRef: 'TaiConversation.tsx withLost (data-tai-voice-lost-line)' }, async () => {
  let s: TaiSessionV1 = newTaiSession({ sessionId: 's6-made-up-2', mode: 'qwen-apple', at: 1 });
  s = reduceTaiSession(s, { type: 'user.final', epoch: s.epoch, at: 2, turnId: 'u1', text: 'a made-up question', source: 'apple-transcribed' } as never);
  assert.equal(s.turns.length, 1);
  s = reduceTaiSession(s, { type: 'voice.lost', epoch: s.epoch, at: 5, line: 'LocAI Voice stopped unexpectedly (code 1). It was started again.', restart: 'ready' } as never);
  assert.ok(s.voiceLost, 'the reducer holds it');
  const noop = () => {};
  const m = await mount(<TaiConversation session={s} transports={[]} voices={{}} voiceIds={{}} onVoice={noop} onLoadVoices={noop} onStart={noop} onStop={noop} onInterrupt={noop} {...({} as object)} />);
  try {
    const line = q(m.host, '[data-tai-voice-lost-line]'); assert.ok(line, 'the line is shown in the transcript');
    assert.equal(line!.getAttribute('data-tai-voice-lost-line'), 'ready'); assert.equal(line!.getAttribute('data-who'), 'LocAI'); assert.ok(line!.textContent!.includes('It was started again.'));
  } finally { await m.unmount(); }
});

finishEvidenceSuite('v6.8.8.9 s6 Gate 0 mounted: the worker lines are a pill, the room and lag rows, the lost voice line');
