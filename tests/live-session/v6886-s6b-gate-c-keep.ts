// v6.8.8.6 session 6B Gate C, item C3: she keeps what Ty tells her to keep, in the turn (the app's side).
// Proves, with made-up memories and a scripted store call (no model, no network): which request choices read as a keep under
// each wording (keepAsked), what the reply seat is told for each thing the store did (keptLine), the keep's wait and its
// never-throws rule, the one-turn memory of what was just kept (takeJustKept), a turn kept in its turn being marked
// (keptInTurn), and the light seat's new non-answer: his own message said back (opensWithHisWords, nonAnswer hisWords).
// The keep wordings (n1k, n1s) are not live: under n1a (live) every keep path is off, and keepLive() says so. The paths that
// run only under a keep wording are proved here through the functions' own wording argument; the store's side is in
// scripts/tai-store/keep-told.test.mjs.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { keepAsked, requestOf, LIVE_REQUEST_WORDING, KEEP_REQUEST, REQUEST_WORDING_CHOICES } from '../../src/utils/tai/router/intents';
import { keepThisTurn, keptLine, keptInTurn, takeJustKept, keepLive, resetKeepToldForTests, KEEP_WAIT_MS, type KeepToldCall } from '../../src/utils/tai/memory/keepTold';
import { opensWithHisWords, nonAnswer, HIS_WORDS, HIS_WORDS_MIN } from '../../src/utils/tai/router/conversation';
import type { TaiMemory } from '../../src/utils/tai/contracts';

const C = { claim: undefined as never };
const mem = (id: string, text: string) => ({ id, text } as unknown as TaiMemory);
const called: Array<{ turn: { id: string; text: string }; o: Record<string, unknown> }> = [];
const store = (r: Awaited<ReturnType<KeepToldCall>>): KeepToldCall => (async (turn: { id: string; text: string }, o: Record<string, unknown> = {}) => { called.push({ turn, o }); return r; }) as unknown as KeepToldCall;

proves({ ...C, id: 'v6886.s6b.c3_keepAsked_reads_a_keep_only_where_the_wording_has_one', evidence: 'production-behavior', sourceRef: 'intents.ts keepAsked, REQUEST_WORDING_CHOICES' }, () => {
  assert.equal(LIVE_REQUEST_WORDING, 'n1a', 'the live wording has no keep: every keep path below is off in the product');
  assert.equal(keepAsked(KEEP_REQUEST, 'n1k'), 'keep');
  assert.equal(keepAsked('save', 'n1s'), 'save-or-keep', 'n1s widens save: the keep module then judges between a memory and the save flow');
  assert.equal(keepAsked(KEEP_REQUEST, 'n1a'), null, 'a keep under n1a is not a keep');
  assert.equal(keepAsked('save', 'n1a'), null); assert.equal(keepAsked('save', 'n1k'), null, 'n1k keeps through its own choice, not through save');
  for (const w of ['n1a', 'n1c', 'n1d', 'n1s'] as const) assert.equal(keepAsked(KEEP_REQUEST, w), null, `${w} has no keep choice`);
  for (const r of ['none', 'search', 'act', null, undefined] as const) assert.equal(keepAsked(r as never, 'n1k'), null, `${String(r)} is no keep`);
  assert.deepEqual([...(REQUEST_WORDING_CHOICES.n1k ?? [])], [KEEP_REQUEST], 'the keep choice is added by n1k alone');
  assert.equal(requestOf({ request: 'keep' }), 'keep', 'the decision reader passes a keep through (only a wording that offers it ever asks for it)');
  assert.equal(requestOf({ request: 'elephant' }), 'none');
  assert.equal(keepLive(), false, 'under n1a keepLive is false: the observer and the brain run as before');
});

proves({ ...C, id: 'v6886.s6b.c3_the_line_the_reply_seat_is_given_says_only_what_the_store_did', evidence: 'production-behavior', sourceRef: 'keepTold.ts keptLine' }, () => {
  const a = mem('m1', 'Ty keeps bees behind the barn.'), b = mem('m2', 'Ty keeps bees behind the shed.');
  const kept = keptLine({ kept: a }, true);
  assert.equal(kept.outcome, 'kept'); assert.match(kept.line, /You just kept this in Ty's Memory/); assert.match(kept.line, /bees behind the barn/);
  assert.equal(keptLine({ kept: a, duplicate: true }, true).outcome, 'already');
  const fix = keptLine({ kept: b, corrected: { id: 'm1', text: a.text } }, false);
  assert.equal(fix.outcome, 'corrected'); assert.match(fix.line, /barn/); assert.match(fix.line, /shed/, 'it names what it was and what it is now');
  const gone = keptLine({ kept: null, corrected: { id: 'm1', text: a.text }, removed: true }, false);
  assert.equal(gone.outcome, 'removed'); assert.match(gone.line, /gone from his Memory/);
  const refused = keptLine({ kept: null, refused: 'explicit-only:health' }, true);
  assert.equal(refused.outcome, 'not-kept'); assert.match(refused.line, /Do not say you kept it/, 'a refused keep must never be reported as kept'); assert.equal(refused.refused, 'explicit-only:health');
  const quiet = keptLine({ kept: null, refused: 'no-correction' }, false);
  assert.deepEqual([quiet.line, quiet.outcome], ['', 'no-correction'], 'a turn that kept nothing and asked nothing says nothing');
  assert.ok(!/["]{2}/.test(keptLine({ kept: mem('m3', 'Ty said "hi"   there') }, true).line), 'quotes in his words cannot break the line');
});

provesAsync({ ...C, id: 'v6886.s6b.c3_keepThisTurn_asks_the_store_once_and_remembers_the_keep_for_his_next_turn_only', evidence: 'production-behavior', sourceRef: 'keepTold.ts keepThisTurn, takeJustKept, keptInTurn' }, async () => {
  resetKeepToldForTests(); called.length = 0;
  const a = mem('m1', 'Ty keeps bees behind the barn.');
  const r = await keepThisTurn({ sessionId: 's1', turnId: 't1', text: 'remember my bees are behind the barn', asked: true, prior: null, call: store({ kept: a }) });
  assert.equal(r.outcome, 'kept'); assert.equal(r.memoryId, 'm1');
  assert.equal(called.length, 1); assert.equal(called[0].o.correctOnly, undefined, 'a keep is not read as a correction only');
  assert.equal(keptInTurn('t1'), true, 'the turn is marked: the observer does not learn from it again');
  assert.equal(keptInTurn('t9'), false); assert.equal(keptInTurn(undefined), false);
  const j = takeJustKept('s1');
  assert.deepEqual(j, { id: 'm1', text: a.text, turnId: 't1' });
  assert.equal(takeJustKept('s1'), null, 'taken once: a later turn finds nothing pending');
  assert.equal(takeJustKept(undefined), null);
  // His next turn: not a keep, so only a correction is read, with what she kept.
  called.length = 0;
  const c = await keepThisTurn({ sessionId: 's1', turnId: 't2', text: 'no, behind the shed', asked: false, prior: j, call: store({ kept: mem('m2', 'Ty keeps bees behind the shed.'), corrected: { id: 'm1', text: a.text } }) });
  assert.equal(c.outcome, 'corrected'); assert.equal(called[0].o.correctOnly, true, 'not asked: the read is of a correction only');
  assert.deepEqual(called[0].o.kept, { id: 'm1', text: a.text}, 'the store is told which memory was just kept');
  assert.equal(takeJustKept('s1')?.id, 'm2', 'the corrected memory is the one just kept now');
  // Nothing asked and nothing pending: the store is not called.
  called.length = 0;
  const none = await keepThisTurn({ sessionId: 's1', turnId: 't3', text: 'what time is it', asked: false, prior: null, call: store({ kept: null }) });
  assert.deepEqual([none.outcome, none.line, called.length], ['no-correction', '', 0]);
  const noTurn = await keepThisTurn({ sessionId: 's1', text: 'x', asked: true, prior: null, call: store({ kept: null }) });
  assert.equal(noTurn.outcome, 'no-correction', 'a turn with no id is not kept');
});

provesAsync({ ...C, id: 'v6886.s6b.c3_a_slow_or_failing_store_never_holds_or_breaks_the_reply', evidence: 'production-behavior', sourceRef: 'keepTold.ts keepThisTurn waitMs, abort, catch' }, async () => {
  resetKeepToldForTests();
  assert.equal(KEEP_WAIT_MS, 5000, 'the keep may hold the reply five seconds at most');
  let aborted = false;
  const slow = (async (_t: unknown, _o: unknown, signal?: AbortSignal) => new Promise((_res, rej) => { signal?.addEventListener('abort', () => { aborted = true; rej(new Error('aborted')); }); })) as unknown as KeepToldCall;
  const late = await keepThisTurn({ sessionId: 's1', turnId: 't1', text: 'remember my bees', asked: true, prior: null, call: slow, waitMs: 5 });
  assert.deepEqual([late.outcome, late.line], ['late', ''], 'past the wait, the reply goes on without the line');
  assert.equal(aborted, true, 'the waiting call is told to stop');
  assert.equal(keptInTurn('t1'), false, 'a keep that did not finish is not marked as kept');
  const boom = await keepThisTurn({ sessionId: 's1', turnId: 't2', text: 'remember my bees', asked: true, prior: null, call: (async () => { throw new Error('store down'); }) as unknown as KeepToldCall });
  assert.deepEqual([boom.outcome, boom.line], ['failed', ''], 'a store that throws is a quiet failure');
  const ac = new AbortController(); ac.abort();
  const gone = await keepThisTurn({ sessionId: 's1', turnId: 't3', text: 'remember my bees', asked: true, prior: null, signal: ac.signal, call: slow, waitMs: 1000 });
  assert.equal(gone.line, '', 'an aborted turn gives no line');
  const refused = await keepThisTurn({ sessionId: 's1', turnId: 't4', text: 'remember my pills', asked: true, prior: null, call: store({ kept: null, refused: 'explicit-only:health' }) });
  assert.equal(refused.outcome, 'not-kept'); assert.equal(keptInTurn('t4'), false, 'a refused keep is not marked: the observer may still read the turn');
  assert.equal(takeJustKept('s1'), null, 'a refused keep leaves nothing pending');
});

proves({ ...C, id: 'v6886.s6b.c3_his_message_said_back_is_a_non_answer_and_a_reply_that_quotes_a_few_words_is_not', evidence: 'production-behavior', sourceRef: 'conversation.ts opensWithHisWords, nonAnswer hisWords' }, () => {
  const his = 'Remember that I live in Springfield, Ohio.';
  assert.ok(HIS_WORDS_MIN >= 4);
  assert.equal(opensWithHisWords('Remember that I live in Springfield, Ohio. It is Tuesday.', his), true, 'his whole message first, then more: caught');
  assert.equal(opensWithHisWords('remember that i live in springfield, ohio', his), true, 'case and the closing stop aside');
  assert.equal(opensWithHisWords('Got it, you live in Springfield, Ohio, and I will remember that.', his), false, 'her own sentence that uses some of his words is an answer');
  assert.equal(opensWithHisWords('You said remember that I live in Springfield, Ohio.', his), false, 'quoting him inside an answer is not his message');
  assert.equal(opensWithHisWords('Good morning.', 'Good morning.'), false, 'a short greeting said back is still a greeting');
  assert.equal(opensWithHisWords('anything', undefined), false); assert.equal(opensWithHisWords('', his), false);
  assert.equal(nonAnswer(his, his, { hisWords: true }), HIS_WORDS, 'with the flag, his message said back is a non-answer for the deep seat to answer');
  assert.equal(nonAnswer(his, his), null, 'without the flag the check is off');
  assert.equal(nonAnswer(his, 'Got it, Springfield, Ohio. I have that.', { hisWords: true }), null, 'a real answer is not caught');
  const two = 'Remember I live in Springfield. Also I keep two bees.';
  assert.equal(opensWithHisWords('Remember I live in Springfield. Also I keep two bees. Done.', two), true, 'a two-sentence message is judged on both sentences');
  assert.equal(opensWithHisWords('Remember I live in Springfield. Noted.', two), false, 'only the first of two sentences said back is not his whole message');
});

void finishEvidenceSuite('v6.8.8.6 session 6B Gate C — C3 keep: the request reading per wording, the reply seat\'s line per outcome, the wait, the one-turn memory, his words said back');
