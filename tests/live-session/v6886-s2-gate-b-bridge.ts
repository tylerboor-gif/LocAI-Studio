// v6.8.8.6 session 2, Gate B (B5) — the reminder bridge: she acknowledges Ty and bridges in her own words, then LocAI shows the
// reminder exactly ("Reminder: …", marked LocAI's), then she answers. Each test names the OLD fault in its message: the reminder
// cut in as the first words of the reply before she had said anything, and a reminder lead was summarised as hers when Apple
// compacted a long conversation. Real withTriggerNotices, hostText, appleLightPrompt, qwenTurnNote, createAppleBrain,
// createQwenResponder and createHybridBrain with scripted brains and a scripted launcher. Nothing reads today's date. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { withTriggerNotices, REMINDER_MARK, REMINDER_LEAD_LINE, LEAD_MAX_CHARS, reminderBlock } from '../../src/utils/tai/triggers/nextConversation';
import { withoutHost, modelTurn, modelHistory, hostFact } from '../../src/utils/tai/hostText';
import { appleLightPrompt, createAppleBrain, deliveredText } from '../../src/utils/tai/brains/appleBrain';
import { qwenTurnNote, createQwenResponder, QWEN_TURN_NOTE_HEADER } from '../../src/utils/tai/qwenResponder';
import { createHybridBrain, ASSIST_COMPACTION } from '../../src/utils/tai/brains/hybridBrain';
import { carryThread } from '../../src/utils/tai/memory/thread';
import { buildCloudPrompt } from '../../src/utils/tai/brains/cloudPrompt';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const REMINDER = 'Stretch your legs, then call Dr. Okafor (555-0100).';
const BLOCK = `${reminderBlock(REMINDER)}\n\n`;
const notice = { id: 'n1', triggerId: 'stretch', kind: 'reminder', name: 'Stretch', headline: 'Stretch', text: REMINDER, at: 1 };

interface Run { out: string; shown: string[]; routes: Array<Record<string, any>>; hosts: Array<Record<string, any>>; brainSaw: Array<{ text: string; ctx: Record<string, unknown> }>; delivered: string[]; consumed: string[] }
async function run(stream: string[] | null, final: string | ((ctx: TaiResponderContext) => string), say = 'What is the weather?', o: { history?: TaiTurnV1[]; notices?: unknown[] } = {}): Promise<Run> {
  const brainSaw: Run['brainSaw'] = [];
  const brain = { source: 'qwen-local', label: 'q', streaming: true,
    respond: async (text: string, ctx: TaiResponderContext) => { brainSaw.push({ text, ctx: { ...ctx } }); for (const d of stream ?? []) ctx.onText?.(d); return typeof final === 'function' ? final(ctx) : final; } } as unknown as TaiResponder;
  const shown: string[] = [], routes: Array<Record<string, any>> = [], delivered: string[] = [], consumed: string[] = [];
  const r = withTriggerNotices(brain, { notices: async () => (o.notices ?? [notice]) as never, consume: async (id: string) => { consumed.push(id); }, present: async () => undefined, waitMs: 500 });
  const out = await r.respond(say, { turnIndex: 1, history: o.history, onText: (d: string) => shown.push(d), onRoute: (x: never) => routes.push(x), onDelivery: (t: string, cb: (b: 'spoken') => void) => { delivered.push(t); void cb; } } as unknown as TaiResponderContext);
  return { out, shown, routes, hosts: routes.map(x => x.host).filter(Boolean), brainSaw, delivered, consumed };
}
const clean = (r: Run) => assert.ok(!r.shown.join('').includes(REMINDER_MARK) && !r.out.includes(REMINDER_MARK), 'the marker never reaches the shown text or the stored reply');

/* ── the contract's constants ─────────────────────────────────────────────────────────────────────────────────────── */
proves({ ...C, id: 'v6886.s2b.b5_the_lead_line_names_the_marker_and_carries_no_reminder_text', sourceRef: 'nextConversation REMINDER_LEAD_LINE, REMINDER_MARK, reminderBlock' }, () => {
  assert.ok(REMINDER_LEAD_LINE.includes(REMINDER_MARK), 'the model is told the marker');
  assert.ok(!REMINDER_LEAD_LINE.includes(REMINDER), 'it carries no reminder text: the model never sees the words it must not reword');
  assert.match(REMINDER_LEAD_LINE, /Do not repeat or reword the reminder/);
  assert.equal(reminderBlock('  Take pills \n'), 'Reminder: Take pills', 'LocAI\'s block trims its own text and labels it');
  assert.equal(LEAD_MAX_CHARS, 280);
});

/* ── the new order: bridge, reminder, answer ──────────────────────────────────────────────────────────────────────── */
await provesAsync({ ...C, id: 'v6886.s2b.b5_streamed_bridge_then_exact_reminder_then_her_answer_in_that_order', sourceRef: 'nextConversation.withTriggerNotices (take, place)' }, async () => {
  const bridge = 'Sure, the weather in a moment, but first a reminder you set:';
  const r = await run([`${bridge} [[remin`, 'der]] It will', ' be sunny.'], `${bridge} ${REMINDER_MARK} It will be sunny.`);
  assert.equal(r.out, `${bridge} ${BLOCK}It will be sunny.`, 'old behaviour: the reminder text came first, before she had said a word');
  clean(r);
  assert.equal(r.shown[0], `${bridge} ${BLOCK}`, 'her bridge is shown first, with LocAI\'s block right behind it, as soon as the marker is complete (split across chunks)');
  assert.ok(r.out.indexOf(bridge) < r.out.indexOf(`Reminder: ${REMINDER}`) && r.out.indexOf(`Reminder: ${REMINDER}`) < r.out.indexOf('It will be sunny.'));
  assert.deepEqual(r.hosts, [{ kind: 'reminder', leadChars: BLOCK.length, leadAt: bridge.length + 1 }], 'LocAI\'s span is the block alone: it starts after her bridge and a space');
  assert.equal(r.out.slice(bridge.length + 1, bridge.length + 1 + BLOCK.length), BLOCK, 'and leadAt/leadChars point exactly at it');
  assert.deepEqual(r.delivered, [`Reminder: ${REMINDER}`], 'the delivery that consumes the notice is the exact reminder block (not her bridge)');
});

await provesAsync({ ...C, id: 'v6886.s2b.b5_the_streamed_text_equals_the_final_reply_when_the_answer_follows_the_marker', sourceRef: 'nextConversation.withTriggerNotices (streamed == returned)' }, async () => {
  const bridge = 'Of course, one thing first:';
  const r = await run([`${bridge} ${REMINDER_MARK}It is `, 'sunny.'], `${bridge} ${REMINDER_MARK}It is sunny.`);
  assert.equal(r.shown.join(''), r.out, 'what Ty saw streaming is what is stored');
  clean(r);
});

await provesAsync({ ...C, id: 'v6886.s2b.b5_no_leading_whitespace_after_the_block_streamed_or_returned', sourceRef: 'nextConversation.withTriggerNotices (fresh: leading whitespace of the first chunk after the block)' }, async () => {
  // Her answer's first streamed chunk starts with spaces/newline (after the marker, in the same chunk or in the next one).
  const sameChunk = await run(['Quick one first: [[reminder]]  \n It is ', 'sunny.'], 'Quick one first: [[reminder]]  \n It is sunny.');
  assert.equal(sameChunk.out, `Quick one first: ${BLOCK}It is sunny.`, 'old behaviour: the streamed text kept a leading space the returned text did not (or the reverse)');
  assert.equal(sameChunk.shown.join(''), sameChunk.out, 'streamed and returned agree'); clean(sameChunk);
  const nextChunk = await run(['Quick one first: [[reminder]]', '  \n It is ', ' sunny.'], 'Quick one first: [[reminder]]  \n It is  sunny.');
  assert.equal(nextChunk.shown.join(''), nextChunk.out, 'whitespace-only first chunk after the block is dropped, so streamed == returned');
  assert.ok(nextChunk.out.startsWith(`Quick one first: ${BLOCK}It is`), nextChunk.out); assert.ok(!nextChunk.out.slice(nextChunk.out.indexOf(BLOCK) + BLOCK.length).startsWith(' '), 'no space opens her answer');
  // No bridge within the limit: her whole text follows the reminder, still with no leading whitespace.
  const long = ' ' + 'z'.repeat(LEAD_MAX_CHARS + 5);
  const late = await run([long, ' tail'], `${long} tail`);
  assert.ok(late.out.startsWith(BLOCK + 'z'), 'the reminder leads and her text follows without a leading space'); assert.equal(late.shown.join(''), late.out); clean(late);
});

await provesAsync({ ...C, id: 'v6886.s2b.b5_a_brain_that_does_not_stream_still_gets_its_bridge_placed', sourceRef: 'nextConversation.withTriggerNotices (whole-reply path)' }, async () => {
  const r = await run(null, `Got it. ${REMINDER_MARK} The answer is 4.`);
  assert.equal(r.out, `Got it. ${BLOCK}The answer is 4.`);
  assert.equal(r.shown.join(''), r.out, 'shown once, in order, from the whole reply');
  assert.deepEqual(r.hosts, [{ kind: 'reminder', leadChars: BLOCK.length, leadAt: 'Got it. '.length }]);
  clean(r);
});

await provesAsync({ ...C, id: 'v6886.s2b.b5_a_marker_first_leaves_no_bridge_and_no_leadAt', sourceRef: 'nextConversation.withTriggerNotices (empty bridge)' }, async () => {
  const r = await run([`${REMINDER_MARK}Answer.`], `${REMINDER_MARK}Answer.`);
  assert.equal(r.out, `${BLOCK}Answer.`);
  assert.deepEqual(r.hosts, [{ kind: 'reminder', leadChars: BLOCK.length }], 'no bridge: LocAI\'s span starts at 0 (leadAt left out)');
  clean(r);
});

await provesAsync({ ...C, id: 'v6886.s2b.b5_no_marker_the_reminder_leads_as_before_and_nothing_is_lost', sourceRef: 'nextConversation.withTriggerNotices (no marker)' }, async () => {
  const r = await run(['It is sunny', ' and mild.'], 'It is sunny and mild.');
  assert.equal(r.out, `${BLOCK}It is sunny and mild.`, 'a brain that ignores leadIn: the reminder leads and her answer follows');
  assert.deepEqual(r.hosts, [{ kind: 'reminder', leadChars: BLOCK.length }]);
  assert.equal(r.shown.join(''), r.out); clean(r);
  assert.deepEqual(r.delivered, [`Reminder: ${REMINDER}`]);
  const non = await run(null, 'Plain reply.');
  assert.equal(non.out, `${BLOCK}Plain reply.`, 'the same for a brain that does not stream');
});

await provesAsync({ ...C, id: 'v6886.s2b.b5_a_marker_after_the_lead_limit_means_the_reminder_leads', sourceRef: 'nextConversation.withTriggerNotices (LEAD_MAX_CHARS)' }, async () => {
  const long = 'w'.repeat(LEAD_MAX_CHARS + 20);
  const streamed = await run([long, `${REMINDER_MARK} more`], `${long}${REMINDER_MARK} more`);
  assert.ok(streamed.out.startsWith(BLOCK), 'no marker within the limit: the reminder leads');
  assert.equal(streamed.out, `${BLOCK}${long} more`, 'her whole text follows, the late marker removed');
  assert.deepEqual(streamed.hosts, [{ kind: 'reminder', leadChars: BLOCK.length }]);
  clean(streamed);
  assert.equal(streamed.shown.join(''), streamed.out);
  const whole = await run(null, `${long} ${REMINDER_MARK} tail`);
  assert.ok(whole.out.startsWith(BLOCK), 'the same for a reply that arrives whole');
  assert.equal(whole.out.includes(REMINDER_MARK), false); assert.ok(whole.out.endsWith('tail'));
  assert.deepEqual(whole.hosts, [{ kind: 'reminder', leadChars: BLOCK.length }]);
  const edge = await run(null, `${'e'.repeat(LEAD_MAX_CHARS)}${REMINDER_MARK}x`);
  assert.deepEqual(edge.hosts.map(h => h.leadAt), ['e'.repeat(LEAD_MAX_CHARS).length + 1], 'a bridge of exactly the limit is still a bridge');
});

await provesAsync({ ...C, id: 'v6886.s2b.b5_a_second_marker_in_her_answer_is_stripped', sourceRef: 'nextConversation.withTriggerNotices (clean)' }, async () => {
  const r = await run(['Hi. [[reminder]]Answer ', 'one [[reminder]] two.'], 'Hi. [[reminder]]Answer one [[reminder]] two.');
  clean(r);
  assert.ok(r.out.endsWith('Answer one  two.') || r.out.endsWith('Answer one two.'), r.out);
  assert.equal(r.out.split('Reminder: ').length - 1, 1, 'LocAI shows the reminder once');
});

await provesAsync({ ...C, id: 'v6886.s2b.b5_the_brain_is_given_leadIn_and_never_the_reminder_text', sourceRef: 'nextConversation.withTriggerNotices (context.leadIn)' }, async () => {
  const r = await run(null, 'ok');
  const seen = r.brainSaw[0]!;
  assert.equal(seen.ctx.leadIn, REMINDER_LEAD_LINE);
  assert.ok(!seen.text.includes('Stretch') && !JSON.stringify(seen.ctx, (_k, v) => (typeof v === 'function' ? undefined : v)).includes('Stretch your legs'), 'the reminder text reaches no model');
  // Other turns: no notice, a brief, a status: no leadIn.
  assert.equal((await run(null, 'ok', 'What is the weather?', { notices: [] })).brainSaw[0]!.ctx.leadIn, undefined, 'no reminder due: no lead-in line');
  const status = { ...notice, id: 'n2', kind: 'status' };
  assert.equal((await run(null, 'ok', 'What is the weather?', { notices: [status] })).brainSaw[0]!.ctx.leadIn, undefined, 'a status notice does not lead an unrelated answer');
});

await provesAsync({ ...C, id: 'v6886.s2b.b5_greeting_and_update_requests_still_give_the_whole_reply_to_locai', sourceRef: 'nextConversation.withTriggerNotices (say)' }, async () => {
  const r = await run(null, 'should not run', 'Hello TAI');
  assert.equal(r.out, REMINDER, 'a greeting: LocAI says the reminder itself, unchanged');
  assert.deepEqual(r.hosts, [{ kind: 'reminder', whole: true }]); assert.equal(r.brainSaw.length, 0);
});

await provesAsync({ ...C, id: 'v6886.s2b.b5_earlier_turns_reach_the_brain_without_locais_block_but_with_her_bridge', sourceRef: 'nextConversation.withTriggerNotices (modelHistory)' }, async () => {
  const bridge = 'Sure, but first:';
  const prior = { id: 'a0', role: 'assistant', responseId: 'a0', source: 'qwen-local', generatedText: `${bridge} ${BLOCK}Sunny.`, heardText: `${bridge} ${BLOCK}Sunny.`, delivery: 'heard', startedAt: 1, updatedAt: 1, route: { host: { kind: 'reminder', leadChars: BLOCK.length, leadAt: bridge.length + 1 } } } as unknown as TaiTurnV1;
  const user = { id: 'u0', role: 'user', source: 'typed', recognizedOn: 'none', text: 'Weather?', status: 'final', startedAt: 1, updatedAt: 1, revisions: 0 } as unknown as TaiTurnV1;
  const r = await run(null, 'ok', 'And tomorrow?', { history: [user, prior], notices: [] });
  const hist = r.brainSaw[0]!.ctx.history as TaiTurnV1[];
  const a = hist.find(t => t.role === 'assistant') as { generatedText: string };
  assert.equal(a.generatedText, `${bridge} Sunny.`, 'only LocAI\'s span is cut (old: leadChars cut from the start, which would have eaten her bridge and left the reminder)');
  assert.ok(!JSON.stringify(hist).includes('Stretch your legs'));
});

/* ── hostText: withoutHost / modelTurn with leadAt ───────────────────────────────────────────────────────────────── */
const BR = 'Sure, first a reminder:', ANS = 'The kick sits two dB too loud.';
const FULL = `${BR} ${BLOCK}${ANS}`;
const HOST = { kind: 'reminder' as const, leadChars: BLOCK.length, leadAt: BR.length + 1 };
const assistant = (generatedText: string, heardText: string, host: typeof HOST | { kind: 'reminder'; leadChars?: number; whole?: boolean }) => ({ id: 'a1', role: 'assistant', responseId: 'a1', source: 'qwen-apple', generatedText, heardText, heardMs: 0, delivery: 'heard', startedAt: 1, updatedAt: 1, route: { host } }) as unknown as TaiTurnV1 & { role: 'assistant' };

proves({ ...C, id: 'v6886.s2b.b5_withoutHost_cuts_only_locais_span_after_her_bridge', sourceRef: 'hostText.withoutHost (leadAt)' }, () => {
  assert.equal(withoutHost(FULL, HOST), `${BR} ${ANS}`, 'bridge and answer stay, the block goes');
  assert.equal(withoutHost(`${BLOCK}${ANS}`, { kind: 'reminder', leadChars: BLOCK.length }), ANS, 'no bridge: as before (cut from the start)');
  assert.equal(withoutHost(`${BLOCK}${ANS}`, { kind: 'reminder', leadChars: BLOCK.length, leadAt: 0 }), ANS, 'leadAt 0 is the start');
  assert.equal(withoutHost(FULL, { kind: 'reminder', whole: true, leadAt: 3 }), '', 'a whole-reply host mark still empties it');
  assert.equal(withoutHost(FULL, null), FULL);
  assert.equal(withoutHost(`${BR} ${BLOCK}`.trimEnd(), HOST), BR, 'a bridge then only the reminder: the bridge is what is left');
  assert.equal(withoutHost(FULL, { kind: 'reminder', leadAt: BR.length + 1 }), FULL, 'a mark with no length cuts nothing');
});

proves({ ...C, id: 'v6886.s2b.b5_modelTurn_reads_what_was_heard_the_same_way', sourceRef: 'hostText.modelTurn / heardWithoutHost' }, () => {
  const at = HOST.leadAt, n = HOST.leadChars;
  const read = (heard: string) => modelTurn(assistant(FULL, heard, HOST));
  assert.equal(read(FULL).generatedText, `${BR} ${ANS}`);
  assert.equal(read(FULL).heardText, `${BR} ${ANS}`, 'all heard: bridge and answer');
  assert.equal(read(FULL.slice(0, 8)).heardText, FULL.slice(0, 8), 'heard stopped inside her bridge: the bridge words she said are kept (old behaviour: a heard range shorter than the lead was emptied)');
  assert.equal(read(FULL.slice(0, at)).heardText, FULL.slice(0, at), 'heard exactly the bridge');
  assert.equal(read(FULL.slice(0, at + 5)).heardText, BR, 'heard stopped inside LocAI\'s reminder: only her bridge is hers');
  assert.equal(read(FULL.slice(0, at + n)).heardText, BR, 'heard all of the reminder and none of her answer');
  assert.equal(read(FULL.slice(0, at + n + 7)).heardText, `${BR} ${ANS.slice(0, 7)}`, 'heard into her answer: bridge and the part of the answer');
  assert.equal(read('').heardText, '');
  assert.ok(!JSON.stringify(read(FULL)).includes('Dr. Okafor'), 'the reminder text is nowhere in what a model may read');
  // Without a bridge nothing changed.
  const lead = (heard: string) => modelTurn(assistant(`${BLOCK}${ANS}`, heard, { kind: 'reminder', leadChars: BLOCK.length }));
  assert.equal(lead(BLOCK.slice(0, 10)).heardText, '', 'a heard range inside the lead heard none of her answer (unchanged)');
  assert.equal(lead(`${BLOCK}${ANS.slice(0, 4)}`).heardText, ANS.slice(0, 4));
  assert.equal(modelTurn(assistant('X', 'X', { kind: 'reminder', whole: true })).heardText, '');
});

proves({ ...C, id: 'v6886.s2b.b5_the_route_host_fact_round_trips_through_hostFact', sourceRef: 'hostText.hostFact (leadAt)' }, () => {
  assert.deepEqual((hostFact(HOST) as { host: unknown }).host, HOST);
});

/* ── every history path reads a bridged reply through modelTurn ──────────────────────────────────────────────────── */
const at0 = 1_700_000_000_000;
const userT = (id: string, text: string): TaiTurnV1 => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: at0, updatedAt: at0, revisions: 0 });
const bridged = assistant(FULL, FULL, HOST);

proves({ ...C, id: 'v6886.s2b.b5_apple_cloud_and_carried_history_keep_her_bridge_and_drop_the_reminder', sourceRef: 'appleBrain.deliveredText; cloudPrompt.buildCloudPrompt; memory/thread.carryThread; hostText.modelHistory' }, () => {
  assert.equal(deliveredText(bridged), `${BR} ${ANS}`);
  assert.equal(modelHistory([userT('u1', 'q'), bridged]).find(t => t.role === 'assistant')!.generatedText, `${BR} ${ANS}`);
  const cloud = buildCloudPrompt({ lane: 'apple-cloud', persona: 'P', turn: 'T', history: [userT('u1', 'q'), bridged, userT('u2', 'next')] }).text;
  assert.ok(!cloud.includes('Dr. Okafor') && !cloud.includes('Reminder:'), 'the cloud prompt never carries LocAI\'s reminder');
  assert.ok(cloud.includes(ANS) && cloud.includes(BR));
  const t = carryThread({ sessionId: 'p', mode: 'qwen-apple', endedAt: at0, restrictionsKnown: true, turns: [userT('u1', 'Is the kick too loud?'), bridged] } as never, null, at0 + 60_000)!;
  const all = t.turns.map(x => (x.role === 'user' ? x.text : x.generatedText)).join('\n');
  assert.ok(!all.includes('Dr. Okafor') && all.includes(ANS), 'the carried thread: her answer, not the reminder');
});

await provesAsync({ ...C, id: 'v6886.s2b.b5_the_compaction_summary_is_made_from_her_words_not_locais_reminder', sourceRef: 'hybridBrain summaryLine → modelTurn' }, async () => {
  const transcripts: string[] = [];
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], respond: async () => 'apple',
    summarize: async (t: string) => { transcripts.push(t); return { summary: 'SUMMARY', ms: 5 }; } };
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async () => 'qwen' };
  const brain = createHybridBrain({ qwen: qwen as never, apple: apple as never, route: async () => ({ decisionId: 'd', answer: 'qwen', tier: 'rules', reason: 'test' }) });
  await brain.prepare(new AbortController().signal);
  const pad = 'p'.repeat(900);
  const reply = (id: string, text: string): TaiTurnV1 => ({ id, role: 'assistant', responseId: id, source: 'qwen-local', generatedText: text, heardText: text, delivery: 'completed', startedAt: 1, updatedAt: 1 } as unknown as TaiTurnV1);
  const older = Array.from({ length: ASSIST_COMPACTION.minTurns + 4 }, (_, i) => (i % 2 ? reply(`a${i}`, `answer ${i} ${pad}`) : userT(`u${i}`, `question ${i} ${pad}`)));
  older[3] = assistant(`${BR} ${BLOCK}${ANS} ${pad}`, `${BR} ${BLOCK}${ANS} ${pad}`, HOST);
  const recent = Array.from({ length: ASSIST_COMPACTION.keepRecent }, (_, i) => (i % 2 ? reply(`ra${i}`, 'r') : userT(`ru${i}`, 'q')));
  await brain.respond('next', { history: [...older, ...recent] } as never);
  await new Promise(r => setTimeout(r, 30));
  assert.ok(transcripts.length >= 1, 'a summary was asked for');
  assert.doesNotMatch(transcripts[0]!, /Dr\. Okafor|Reminder: Stretch/, 'old behaviour: the reminder lead was summarised as something TIA said, so Apple\'s compaction summary carried it into later turns');
  assert.ok(transcripts[0]!.includes(`TIA: ${BR} ${ANS}`), 'her bridge and answer are summarised');
});

/* ── the prompts carry the lead-in ───────────────────────────────────────────────────────────────────────────────── */
proves({ ...C, id: 'v6886.s2b.b5_light_prompt_and_qwen_turn_note_carry_leadIn_and_only_when_given', sourceRef: 'appleBrain.appleLightPrompt, qwenResponder.qwenTurnNote' }, () => {
  assert.equal(appleLightPrompt({ catchUp: 'Earlier.', leadIn: REMINDER_LEAD_LINE }, 'Hi.'), `Earlier.\n\n${REMINDER_LEAD_LINE}\n\nTy says: Hi.`, 'the lead-in is a part of the prompt, before Ty\'s words');
  assert.equal(appleLightPrompt({ catchUp: 'Earlier.' }, 'Hi.'), 'Earlier.\n\nTy says: Hi.', 'without it the prompt is unchanged');
  const last = appleLightPrompt({ catchUp: 'c', dateLine: 'd', notNow: 'n', hostRead: 'h', memory: 'm', hostData: 'hd', working: 'w', continues: true, aboutTy: true, appleExit: true, leadIn: 'LEAD' }, 'Q');
  assert.ok(last.indexOf('LEAD') > last.indexOf('Ty says') - 'LEAD\n\n'.length - 1 && last.endsWith('LEAD\n\nTy says: Q'), 'last of the notes, then Ty\'s words');
  const note = qwenTurnNote({ now: 'It is noon.', leadIn: REMINDER_LEAD_LINE });
  assert.ok(note.startsWith(QWEN_TURN_NOTE_HEADER) && note.endsWith(REMINDER_LEAD_LINE), 'Qwen\'s note ends with it');
  assert.equal(qwenTurnNote({ now: 'It is noon.' }), `${QWEN_TURN_NOTE_HEADER}\nIt is noon.`, 'without it, unchanged');
});

await provesAsync({ ...C, id: 'v6886.s2b.b5_apple_brain_sends_the_lead_in_on_a_light_and_a_full_turn', sourceRef: 'appleBrain.respond (context.leadIn → prompt)' }, async () => {
  const prompts: string[] = [];
  const invoke = (async (_a: string, _m: string, op: string, args: Record<string, any>, o?: { onChunk?: (c: unknown) => void }) => {
    if (op === 'availability') return { result: { state: 'available', detail: '', osBuild: 'test' }, receipt: {} };
    if (op === 'open') return { result: { guardrails: 'default', workingProfile: 'turn-profiles', profiles: 'native', turnLine: true }, receipt: {} };
    if (op === 'respond') { prompts.push(String(args.prompt)); o?.onChunk?.({ delta: 'ok' }); return { result: { text: 'ok', ttftMs: 1, totalMs: 2, chars: 2, estTokens: 1, prewarmed: false, turn: 1, compacted: false, overflowEvents: 0, profiles: true, profile: args.profile }, receipt: { resultClass: 'ok', osBuild: 'test' } }; }
    if (op === 'countTokens') return { result: { counts: (args.texts as string[]).map(t => Math.ceil(t.length / 4)) }, receipt: {} };
    return { result: {}, receipt: {} };
  }) as never;
  const brain = createAppleBrain({ invoke, tools: true, sessionPrefix: 'b5' });
  await brain.prepare!(new AbortController().signal);
  const ctx = (id: string, extra: Record<string, unknown>) => ({ turnIndex: 1, history: [userT(id, 'Who are you?')], currentTurnId: id, sessionId: 's', ...extra }) as never;
  await brain.respond('Tell me a joke.', ctx('u1', { light: true, leadIn: REMINDER_LEAD_LINE }));
  await brain.respond('Tell me another.', ctx('u2', { leadIn: REMINDER_LEAD_LINE }));
  await brain.respond('And one more.', ctx('u3', { light: true }));
  const withLead = prompts.filter(p => p.includes(REMINDER_LEAD_LINE));
  assert.equal(withLead.length, 2, `the two turns that were given leadIn carry it, the third does not (${prompts.length} prompts)`);
  for (const p of withLead) assert.ok(p.indexOf(REMINDER_LEAD_LINE) < p.lastIndexOf('Ty says:'), 'before Ty\'s words');
  assert.ok(!prompts[2]!.includes(REMINDER_LEAD_LINE));
});

await provesAsync({ ...C, id: 'v6886.s2b.b5_qwen_sends_the_lead_in_in_the_turn_note', sourceRef: 'qwenResponder.respond (context.leadIn → qwenTurnNote)' }, async () => {
  const identity = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', contextTokens: 16384, fixture: false, configSha256: 'a'.repeat(64) };
  const generates: Array<{ requestId: string; messages: Array<{ role: string; content: string }> }> = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input), body = init?.body ? JSON.parse(String(init.body)) : undefined;
    if (url.endsWith('/status')) return Response.json({ state: 'ready', configured: { pythonExists: true, modelExists: true }, health: { identity } });
    if (url.endsWith('/generate')) { generates.push(body); return new Response([{ type: 'started', identity }, { type: 'context', promptTokens: 9 }, { type: 'text', text: 'Sure.' }, { type: 'completed', metrics: { outputTokens: 1 } }].map(p => JSON.stringify({ ...p, requestId: body.requestId })).join('\n'), { headers: { 'Content-Type': 'application/x-ndjson' } }); }
    return Response.json({ ok: true });
  }) as typeof fetch;
  const q = createQwenResponder({ fetchImpl, pollMs: 1 });
  await q.prepare!(new AbortController().signal); await new Promise(r => setTimeout(r, 5));
  await q.respond('What is the weather?', { turnIndex: 1, currentTurnId: 'u1', leadIn: REMINDER_LEAD_LINE } as never);
  await q.respond('And tomorrow?', { turnIndex: 2, currentTurnId: 'u2' } as never);
  const last = (i: number) => generates[i]!.messages.at(-1)!.content;
  assert.ok(last(0).startsWith(QWEN_TURN_NOTE_HEADER) && last(0).includes(REMINDER_LEAD_LINE), 'the turn note carries the lead-in line');
  assert.ok(!last(1).includes(REMINDER_LEAD_LINE), 'only the turn that was given one');
  assert.ok(!generates[0]!.messages[0]!.content.includes(REMINDER_LEAD_LINE), 'never in the system message: the warm prefix is unchanged');
  await q.close!();
});

finishEvidenceSuite('v6.8.8.6 session 2 Gate B (B5) — the reminder bridge: her words, LocAI\'s exact reminder, her answer; no history path gives the reminder to a model · scripted brains · $0');
