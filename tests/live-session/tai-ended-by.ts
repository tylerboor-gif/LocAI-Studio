// v6.8.5 (Mac loop A observation 2) — a reply cut off by ending the session is never presented as a barge-in.
// The reducer records why an unfinished reply ended; the transcript, stored copy and export say so. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { newTaiSession, reduceTaiSession, transcriptLines, ENDED_BY_LABEL, type TaiSessionEvent, type TaiSessionV1, type TaiAssistantTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, finishEvidenceSuite } from '../support/evidence';

const ev = (s: TaiSessionV1, e: Record<string, unknown>) => ({ epoch: s.epoch, at: 2, ...e }) as TaiSessionEvent;
function speaking(): TaiSessionV1 {
  let s = newTaiSession({ sessionId: 's', mode: 'qwen-local', at: 1 });
  for (const e of [{ type: 'session.connected' }, { type: 'response.started', responseId: 'r1', source: 'qwen-local' }, { type: 'response.generated', responseId: 'r1', text: 'one two three four', cumulative: true }, { type: 'playback.started', responseId: 'r1' }, { type: 'playback.progress', responseId: 'r1', heardText: 'one two', heardMs: 400 }])
    s = reduceTaiSession(s, ev(s, e));
  return s;
}
const reply = (s: TaiSessionV1) => s.turns.find(t => t.role === 'assistant') as TaiAssistantTurnV1;
const note = (s: TaiSessionV1) => transcriptLines(s).find(l => l.who === 'TAI')!.note;

proves({ claim: ['v685.session_end_cause'], id: 'v685.loopa.stop_is_not_barge_in', evidence: 'production-behavior', sourceRef: 'sessionProtocol.reduceTaiSession interruption.detected / session.stopped / error → endedBy; transcriptLines' }, () => {
  const stopped = reduceTaiSession(speaking(), ev(speaking(), { type: 'session.stopped', reason: 'stopped by owner' }));
  assert.equal(reply(stopped).delivery, 'interrupted'); assert.equal(reply(stopped).endedBy, 'session-stopped');
  assert.match(note(stopped), /^cut off when the session was stopped · /); assert.doesNotMatch(note(stopped), /when you spoke/);
  const s1 = speaking(); const barged = reduceTaiSession(s1, ev(s1, { type: 'interruption.detected', cause: 'user-speech' }));
  assert.equal(reply(barged).endedBy, 'barge-in'); assert.match(note(barged), /^interrupted when you spoke/);
  const after = reduceTaiSession(barged, ev(barged, { type: 'session.stopped', reason: 'stopped by owner' }));
  assert.equal(reply(after).endedBy, 'barge-in', 'stopping later does not rewrite how the reply actually ended');
  const s2 = speaking(); const control = reduceTaiSession(s2, ev(s2, { type: 'interruption.detected', cause: 'stop-control' }));
  assert.equal(reply(control).endedBy, 'interrupt-control'); assert.match(note(control), /^stopped with the interrupt control/);
  const s3 = speaking(); const kw = reduceTaiSession(s3, ev(s3, { type: 'interruption.detected', cause: 'keyword' }));
  assert.equal(reply(kw).endedBy, 'barge-in');
  const s4 = speaking(); const failed = reduceTaiSession(s4, ev(s4, { type: 'error', reason: 'x', retryable: true }));
  assert.equal(reply(failed).endedBy, 'error');
  const s5 = speaking(); const ended = reduceTaiSession(s5, ev(s5, { type: 'playback.ended', responseId: 'r1', heardText: 'one two', heardMs: 400, completed: false }));
  assert.equal(reply(ended).endedBy, undefined); assert.match(note(ended), /^interrupted · /, 'an unexplained stop stays plainly "interrupted", never guessed');
  assert.equal(ENDED_BY_LABEL['session-stopped'], 'cut off when the session was stopped');
});

finishEvidenceSuite('v6.8.5 loop A observation 2 — how an unfinished reply ended');
