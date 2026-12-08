// v6.8.8.6 session 4B (small item): a reply she began and dropped before any sound was heard no longer shows as a row of its
// own ("TIA …", "interrupted · nothing reported heard"); it folds into the reply that followed, with the detail on demand.
// transcriptLines cases (pure) and the real TaiCompanion stage transcript. Made-up turns; $0, no network, no date.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiCompanion, __resetTaiSessionForTests } from '../../src/components/tai/TaiCompanion';
import { newTaiSession, reduceTaiSession, transcriptLines, type TaiSessionEvent, type TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

let at = 2;
const ev = (s: TaiSessionV1, e: Record<string, unknown>) => ({ epoch: s.epoch, at: at++, ...e }) as TaiSessionEvent;
const step = (s: TaiSessionV1, e: Record<string, unknown>) => reduceTaiSession(s, ev(s, e));
const fresh = () => { at = 2; return step(newTaiSession({ sessionId: 's4b-fold', mode: 'qwen-local', at: 1 }), { type: 'session.connected' }); };
const user = (s: TaiSessionV1, id: string, text: string) => step(s, { type: 'user.final', turnId: id, text, source: 'xai-transcribed' });
/** A reply that was started and then cancelled before playback (no heard text). */
const cancelled = (s: TaiSessionV1, id: string) => step(step(s, { type: 'response.started', responseId: id, source: 'qwen-local' }), { type: 'response.cancelled', responseId: id });
/** A reply that was started, then interrupted by speech before any sound (no heard text). */
const interrupted = (s: TaiSessionV1, id: string) => step(step(s, { type: 'response.started', responseId: id, source: 'qwen-local' }), { type: 'interruption.detected', cause: 'user-speech' });
/** A reply that was shown (text only), so it counts as heard. */
const replied = (s: TaiSessionV1, id: string, text: string) => step(step(step(s, { type: 'response.started', responseId: id, source: 'qwen-local' }), { type: 'response.generated', responseId: id, text, cumulative: true }), { type: 'response.completed', responseId: id });
/** A reply interrupted after some of it was heard. */
const partlyHeard = (s: TaiSessionV1, id: string) => {
  let x = step(s, { type: 'response.started', responseId: id, source: 'qwen-local' });
  x = step(x, { type: 'response.generated', responseId: id, text: 'one two three four', cumulative: true });
  x = step(x, { type: 'playback.started', responseId: id });
  x = step(x, { type: 'playback.progress', responseId: id, heardText: 'one two', heardMs: 400 });
  return step(x, { type: 'interruption.detected', cause: 'user-speech' });
};
const tia = (s: TaiSessionV1) => transcriptLines(s).filter(l => l.who === 'TAI');

proves({ claim: undefined as never, id: 'v6886.s4b.fold.a_dropped_reply_with_a_reply_after_it_folds_into_it', evidence: 'production-behavior', sourceRef: 'sessionProtocol.ts transcriptLines' }, () => {
  let s = user(fresh(), 'u1', 'tell me a made-up story');
  s = interrupted(s, 'r1'); s = replied(s, 'r2', 'Once upon a made-up time.');
  const raw = s.turns.filter(t => t.role === 'assistant').length; assert.equal(raw, 2, 'two assistant turns exist in the session itself (the session is not edited)');
  const lines = transcriptLines(s);
  assert.deepEqual(lines.map(l => l.who), ['You', 'TAI'], 'one row for you, one for TIA');
  const t = lines[1]; assert.equal(t.text, 'Once upon a made-up time.');
  assert.equal(t.folded?.length, 1);
  assert.match(t.folded![0], /^interrupted when you spoke · nothing reported heard/, 'the dropped start\'s own note');
  assert.equal(lines[0].folded, undefined, 'a user row carries none'); assert.equal(t.id, 'a-r2', 'the surviving row is the reply that followed');
  // cancelled before playback folds the same way
  let c = user(fresh(), 'u1', 'hello there'); c = cancelled(c, 'r1'); c = replied(c, 'r2', 'Hi.');
  assert.equal(tia(c).length, 1); assert.match(tia(c)[0].folded![0], /^cancelled before playback/);
});
proves({ claim: undefined as never, id: 'v6886.s4b.fold.heard_text_keeps_its_row_and_an_ending_start_is_kept', evidence: 'production-behavior', sourceRef: 'sessionProtocol.ts transcriptLines' }, () => {
  // dropped but some of it was heard: a row of its own, nothing folded
  let h = user(fresh(), 'u1', 'tell me a made-up story'); h = partlyHeard(h, 'r1'); h = replied(h, 'r2', 'Again, briefly.');
  assert.equal(tia(h).length, 2, 'a reply with heard text keeps its row'); assert.equal(tia(h)[0].text, 'one two'); assert.ok(tia(h).every(l => !l.folded), 'nothing folded');
  // dropped at the end of the session: no reply after it, kept
  let e = user(fresh(), 'u1', 'hello there'); e = interrupted(e, 'r1');
  assert.equal(tia(e).length, 1, 'a dropped start with no reply after it keeps its row'); assert.match(tia(e)[0].note, /nothing reported heard/); assert.equal(tia(e)[0].folded, undefined);
  // dropped, then a turn of his, then a reply: not folded (a user turn sits between)
  let u = user(fresh(), 'u1', 'tell me a made-up story'); u = interrupted(u, 'r1'); u = user(u, 'u2', 'never mind, something else'); u = replied(u, 'r2', 'Sure.');
  assert.deepEqual(transcriptLines(u).map(l => l.who), ['You', 'TAI', 'You', 'TAI'], 'a user turn between: every row stays');
  assert.ok(tia(u).every(l => !l.folded), 'nothing folded across his turn');
  // dropped, then his turn, then nothing: both kept
  let z = user(fresh(), 'u1', 'hello there'); z = interrupted(z, 'r1'); z = user(z, 'u2', 'are you there');
  assert.equal(transcriptLines(z).length, 3);
});
proves({ claim: undefined as never, id: 'v6886.s4b.fold.two_drops_then_a_reply_fold_both_and_the_next_reply_starts_clean', evidence: 'production-behavior', sourceRef: 'sessionProtocol.ts transcriptLines' }, () => {
  let s = user(fresh(), 'u1', 'tell me a made-up story');
  s = interrupted(s, 'r1'); s = cancelled(s, 'r2'); s = replied(s, 'r3', 'The answer.');
  const rows = tia(s); assert.equal(rows.length, 1); assert.equal(rows[0].folded?.length, 2, 'both dropped starts folded into the reply');
  assert.match(rows[0].folded![0], /^interrupted when you spoke · nothing reported heard/); assert.match(rows[0].folded![1], /^cancelled before playback/, 'in order');
  // a later reply after a normal one carries no leftovers
  s = replied(s, 'r4', 'Another.'); const two = tia(s); assert.equal(two.length, 2); assert.equal(two[1].folded, undefined, 'the fold does not leak onto the next reply');
  // a dropped start followed by a dropped start with nothing after: the first folds into the second, which keeps its row
  let t = user(fresh(), 'u1', 'hello there'); t = interrupted(t, 'r1'); t = cancelled(t, 'r2');
  const tr = tia(t); assert.equal(tr.length, 1, 'the last dropped start keeps its row'); assert.equal(tr[0].folded?.length, 1, 'and holds the earlier one'); assert.match(tr[0].folded![0], /^interrupted when you spoke/); assert.match(tr[0].note, /^cancelled before playback/);
});

const props = (session: TaiSessionV1) => ({ session, transports: [], voices: {}, voiceIds: {}, onVoice() {}, onLoadVoices() {}, onStart() {}, onStop() {}, onInterrupt() {}, composer: <div>composer</div> });
await provesAsync({ claim: undefined as never, id: 'v6886.s4b.fold.the_stage_shows_one_tia_row_with_a_folded_pill_that_opens_to_the_note', evidence: 'production-mount', sourceRef: 'TaiCompanion → useTaiConversationParts streamer: foldedPill (DetailPill data-tai-folded)' }, async () => {
  __resetTaiSessionForTests();
  let s = user(fresh(), 'u1', 'tell me a made-up story'); s = interrupted(s, 'r1'); s = replied(s, 'r2', 'Once upon a made-up time.');
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  const settle = async (ms = 20) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
  const click = async (el: Element) => { await act(async () => { const e = document.createEvent('Event'); e.initEvent('click', true, true); el.dispatchEvent(e); }); };
  try {
    await act(async () => root.render(<TaiCompanion active selected webgl={false} conversation={props(s)} />)); await settle();
    const ol = host.querySelector('[data-tai-streamer]')!;
    const rows = [...ol.querySelectorAll(':scope > li')];
    assert.equal(rows.length, 2, 'two rows: his and one TIA');
    assert.deepEqual(rows.map(r => r.getAttribute('data-who')), ['You', 'TAI']);
    assert.ok(!/nothing reported heard/.test(ol.textContent ?? ''), 'the dropped start is not a row, and its note is not shown while the pill is closed');
    const pill = rows[1].querySelector('[data-tai-folded]'); assert.ok(pill, 'the TIA row carries the folded pill'); assert.equal(pill!.getAttribute('data-tai-folded'), '1');
    assert.equal(rows[0].querySelector('[data-tai-folded]'), null, 'his row has none');
    const button = pill!.querySelector('button')!; assert.equal(button.textContent, '1 earlier start dropped', 'titled in words');
    assert.match(rows[1].textContent!, /Once upon a made-up time\./);
    await click(button);
    const shown = host.ownerDocument.body.textContent ?? '';
    assert.match(shown, /Began a reply and dropped it before any of it was heard: interrupted when you spoke · nothing reported heard/, 'opening the pill shows the note');
    // two drops: the pill says so in the plural
    let two = user(fresh(), 'u1', 'hello there'); two = interrupted(two, 'r1'); two = cancelled(two, 'r2'); two = replied(two, 'r3', 'Hi.');
    await act(async () => root.render(<TaiCompanion active selected webgl={false} conversation={props(two)} />)); await settle();
    assert.equal(host.querySelector('[data-tai-streamer] [data-tai-folded] button')!.textContent, '2 earlier starts dropped');
    // a session with no drop has no pill
    const plain = replied(user(fresh(), 'u1', 'hello there'), 'r1', 'Hi.');
    await act(async () => root.render(<TaiCompanion active selected webgl={false} conversation={props(plain)} />)); await settle();
    assert.equal(host.querySelectorAll('[data-tai-folded]').length, 0, 'no pill without a dropped start');
  } finally { await act(async () => root.unmount()); host.remove(); __resetTaiSessionForTests(); }
});
finishEvidenceSuite('v6.8.8.6 s4B: a dropped reply folds into the one that followed');
