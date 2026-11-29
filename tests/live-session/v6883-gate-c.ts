// v6.8.8.3 Gate C, the page-side logic behind Activity and Conversations: who answered a conversation (from the turns' own
// records, never from her words), a title from a summary, the label under a row, and the history index keeping a title Apple's
// model gave and filling in who answered for an entry saved before that was kept. Real modules only: $0, no launcher.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { brainOfTurn, conversationBrains, titleFromSummary } from '../../src/utils/tai/conversationBrains';
import { conversationLabel } from '../../src/components/TaiTranscriptHistory';
import { annotateTaiHistory, saveTaiTranscript, taiHistoryIndex } from '../../src/utils/tai/transcriptStore';
import { TRANSPORT_LABEL } from '../../src/utils/tai/host';
import { newTaiSession } from '../../src/utils/tai/sessionProtocol';
import { idbPutStrict } from '../../src/utils/idb';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const reply = (route: Record<string, unknown> | null, source?: string) => ({ id: `a-${Math.random()}`, role: 'assistant', source, route }) as never;
const you = { id: 'u', role: 'user', source: 'typed', text: 'hi' } as never;

proves({ claim: undefined as never, id: 'v6883.c.who_answered_one_reply', evidence: 'production-behavior', sourceRef: 'conversationBrains.brainOfTurn' }, () => {
  assert.equal(brainOfTurn(you), null, 'a user turn has no brain');
  assert.equal(brainOfTurn(reply({ answeredBy: 'apple' })), 'Apple on device');
  // the deep seat is named by who sat in it (deepBrain), never "Qwen" on a private-cloud turn
  assert.equal(brainOfTurn(reply({ answeredBy: 'qwen', deepBrain: 'pcc' })), 'Private cloud');
  assert.equal(brainOfTurn(reply({ answeredBy: 'apple-then-qwen', deepBrain: 'pcc' })), 'Private cloud');
  assert.equal(brainOfTurn(reply({ answeredBy: 'qwen', deepBrain: 'qwen' })), 'Qwen');
  assert.equal(brainOfTurn(reply({ answeredBy: 'qwen', deepBrain: 'apple' })), 'Apple on device', 'the private cloud\'s fallback is Apple on device');
  // v6.8.8.4 B3: no seat recorded names no brain on a hybrid turn (it ended before the seat reported); Qwen only where the turn's source can only be Qwen
  assert.equal(brainOfTurn(reply({ answeredBy: 'qwen' }, 'apple-intelligence')), null, 'no seat recorded: no brain, never a guess');
  assert.equal(brainOfTurn(reply({ answeredBy: 'apple-then-qwen' }, 'apple-intelligence')), null);
  assert.equal(brainOfTurn(reply({ answeredBy: 'qwen' })), null, 'no seat and no source: none');
  assert.equal(brainOfTurn(reply({ answeredBy: 'qwen' }, 'qwen-local')), 'Qwen', 'a Qwen-only session\'s turn is Qwen');
  assert.equal(brainOfTurn(reply({ answeredBy: 'qwen', deepBrain: 'pcc' }, 'qwen-local')), 'Private cloud', 'a recorded seat wins over the source');
  // a cloud model counts only when it actually answered
  assert.equal(brainOfTurn(reply({ answeredBy: 'cloud', cloud: { state: 'answered' } })), 'A cloud model');
  assert.equal(brainOfTurn(reply({ answeredBy: 'cloud', cloud: { state: 'declined' } })), null);
  assert.equal(brainOfTurn(reply({ answeredBy: 'cloud', cloud: null })), null);
  // no route: the turn's source
  for (const [source, label] of [['gemini-live', 'Gemini Live'], ['xai-realtime', 'Grok Realtime'], ['macgpt', 'MacGPT'], ['apple-intelligence', 'Apple on device'], ['qwen-local', 'Qwen']] as const) assert.equal(brainOfTurn(reply(null, source)), label, source);
  assert.equal(brainOfTurn(reply(null, 'rehearsal')), null, 'a rehearsal line says nothing');
  assert.equal(brainOfTurn(reply(null)), null);
});

proves({ claim: undefined as never, id: 'v6883.c.who_answered_a_conversation', evidence: 'production-behavior', sourceRef: 'conversationBrains.conversationBrains · TaiTranscriptHistory.conversationLabel' }, () => {
  assert.deepEqual(conversationBrains([]), []);
  assert.deepEqual(conversationBrains([you, you]), [], 'user turns alone name nobody');
  const pcc = () => reply({ answeredBy: 'qwen', deepBrain: 'pcc' }), apple = () => reply({ answeredBy: 'apple' });
  assert.deepEqual(conversationBrains([you, apple(), you, pcc(), you, pcc()]), ['Private cloud', 'Apple on device'], 'most replies first');
  assert.deepEqual(conversationBrains([apple(), pcc()]), ['Apple on device', 'Private cloud'], 'a tie keeps the order they answered in');
  assert.deepEqual(conversationBrains([pcc(), pcc()]), ['Private cloud'], 'a private-cloud conversation never says Qwen');
  // the label under a row: the brains that answered; the session's own name only when no reply says
  assert.equal(conversationLabel({ brains: ['Private cloud', 'Apple on device'], mode: 'qwen-apple' }), 'Private cloud and Apple on device');
  assert.equal(conversationLabel({ brains: ['Private cloud'], mode: 'qwen-apple' }), 'Private cloud');
  assert.doesNotMatch(conversationLabel({ brains: ['Private cloud'], mode: 'qwen-apple' }), /Qwen/, 'never the mode name when brains exist');
  // v6.8.8.3 corrective G2: an old hybrid entry with no replies on record says "TIA", never the mode's "Qwen + Apple Intelligence".
  assert.equal(conversationLabel({ brains: [], mode: 'qwen-apple' }), 'TIA', 'an old entry without brains is TIA, not the mode name');
  assert.equal(conversationLabel({ mode: 'qwen-apple' }), 'TIA');
  assert.equal(conversationLabel({ mode: 'text' }), TRANSPORT_LABEL['text'], 'other modes keep their label');
  assert.equal(conversationLabel({ mode: 'not-a-mode' }), 'not-a-mode', 'an unknown mode shows as it is');
});

proves({ claim: undefined as never, id: 'v6883.c.title_from_a_summary', evidence: 'production-behavior', sourceRef: 'conversationBrains.titleFromSummary' }, () => {
  assert.equal(titleFromSummary('Ty asked about the drummer. Sam is the drummer.'), 'Ty asked about the drummer', 'the first sentence');
  assert.equal(titleFromSummary('  Plan\n  the   studio move  '), 'Plan the studio move', 'whitespace is tidied');
  assert.equal(titleFromSummary('Is the studio free on Friday? Yes.'), 'Is the studio free on Friday', 'a question mark ends the sentence too');
  assert.equal(titleFromSummary('Version 6.8.8 notes'), 'Version 6.8.8 notes', 'a dot inside a number does not end it');
  const long = titleFromSummary('A very long opening sentence with no full stop that just keeps going and going well past any sensible length for a title in a list');
  assert.ok(long.length <= 72 && long.endsWith('…'), long); assert.doesNotMatch(long, /\s…$/, 'cut at a word, no dangling space');
  assert.equal(titleFromSummary(''), '');
});

await provesAsync({ claim: undefined as never, id: 'v6883.c.history_keeps_a_title_and_fills_in_who_answered', evidence: 'production-behavior', sourceRef: 'transcriptStore.saveTaiTranscript / annotateTaiHistory' }, async () => {
  const at = Date.now();
  const mk = (id: string, text: string, route: Record<string, unknown>) => ({ ...newTaiSession({ sessionId: id, mode: 'qwen-apple', at }),
    turns: [{ id: `${id}-u`, role: 'user', source: 'typed', text, status: 'final', startedAt: at, updatedAt: at, revisions: [] }, { id: `${id}-a`, role: 'assistant', responseId: `${id}-r`, source: 'qwen-local', generatedText: 'Sure.', route, startedAt: at, updatedAt: at }] }) as never;
  await saveTaiTranscript(mk('hist-a', 'Plan the studio move for next week', { answeredBy: 'qwen', deepBrain: 'pcc' }), at);
  await saveTaiTranscript(mk('hist-b', 'What is the weather', { answeredBy: 'apple' }), at - 1000);
  let index = await taiHistoryIndex();
  const byId = (i: typeof index, id: string) => i.entries.find(e => e.id === id)!;
  // a new save records who answered, from the turns
  assert.deepEqual(byId(index, 'hist-a').brains, ['Private cloud']); assert.deepEqual(byId(index, 'hist-b').brains, ['Apple on device']);
  assert.equal(byId(index, 'hist-a').summaryTitle, undefined, 'no title until the noticer has written one');
  assert.equal(byId(index, 'hist-a').title, 'Plan the studio move for next week', 'first words in the meantime');

  // nothing to do: no write
  assert.equal(await annotateTaiHistory({}), false, 'nothing to annotate, nothing written');
  // a title arrives from the noticer's episode: kept with the conversation
  assert.equal(await annotateTaiHistory({ 'hist-a': 'Studio move plan' }), true);
  index = await taiHistoryIndex();
  assert.equal(byId(index, 'hist-a').summaryTitle, 'Studio move plan'); assert.equal(byId(index, 'hist-b').summaryTitle, undefined);
  assert.equal(await annotateTaiHistory({ 'hist-a': 'Studio move plan' }), false, 'the same title again writes nothing');
  assert.equal(byId(await taiHistoryIndex(), 'hist-a').title, 'Plan the studio move for next week', 'first words stay as the fallback');

  // a later save of the same conversation keeps its title and refreshes who answered
  await saveTaiTranscript(mk('hist-a', 'Plan the studio move for next week', { answeredBy: 'apple' }), at + 5);
  index = await taiHistoryIndex();
  assert.equal(byId(index, 'hist-a').summaryTitle, 'Studio move plan', 'a save never drops the title'); assert.deepEqual(byId(index, 'hist-a').brains, ['Apple on device']);

  // an entry saved before brains were kept gets them filled in from its record, and a long title is cut
  const raw = { ...index, entries: index.entries.map(e => { const { brains: _b, ...rest } = e; return e.id === 'hist-b' ? rest : e; }) };
  await idbPutStrict('tai:transcripts:index:v1', JSON.stringify(raw));
  assert.equal(byId(await taiHistoryIndex(), 'hist-b').brains, undefined, 'the older entry has no brains');
  assert.equal(await annotateTaiHistory({ 'hist-b': 'x'.repeat(200) }), true);
  index = await taiHistoryIndex();
  assert.deepEqual(byId(index, 'hist-b').brains, ['Apple on device'], 'filled in from the saved turns');
  assert.equal(byId(index, 'hist-b').summaryTitle!.length, 96, 'a title is bounded');
  assert.equal(byId(index, 'hist-a').summaryTitle, 'Studio move plan');
});

finishEvidenceSuite('v6.8.8.3 Gate C — who answered, titles, and the history index (no launcher, no model)');
