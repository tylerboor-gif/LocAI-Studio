// v6.8.8.6 session 2, Gate B (B5) — the reminder bridge: she acknowledges Ty and bridges in her own words, then LocAI shows the
// reminder exactly ("Reminder: …", marked LocAI's), then she answers. Each test names the OLD fault in its message: the reminder
// cut in as the first words of the reply before she had said anything, and a reminder lead was summarised as hers when Apple
// compacted a long conversation. K2 (6C) removed the bridge (marker, lead-in line); what stays is hostText reading older stored turns with `leadAt`, and the K2 test that
// no brain sees a reminder or marker on turns 1 to 4. Real withTriggerNotices, hostText, createHybridBrain with scripted brains and a scripted launcher. Nothing reads today's date. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { withTriggerNotices, reminderBlock } from '../../src/utils/tai/triggers/nextConversation';
import { withoutHost, modelTurn, modelHistory, hostFact } from '../../src/utils/tai/hostText';
import { deliveredText } from '../../src/utils/tai/brains/appleBrain';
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

/* B5 bridge tests retired in K2 (rule 19): REMINDER_MARK, REMINDER_LEAD_LINE, LEAD_MAX_CHARS and leadIn are gone. */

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
  // v6.8.8.8 s5 (H2): the wrapper hands the history whole (only its own notice turns leave); the reader cuts LocAI's span, once.
  const a = hist.find(t => t.role === 'assistant') as { generatedText: string };
  assert.equal(a.generatedText, `${bridge} ${BLOCK}Sunny.`, 'the wrapper leaves a reminder-lead turn as stored (it no longer renders history for a model)');
  const read = modelHistory(hist).find(t => t.role === 'assistant') as { generatedText: string };
  assert.equal(read.generatedText, `${bridge} Sunny.`, 'the reader (hostText) cuts only LocAI\'s span (old: leadChars cut from the start, which would have eaten her bridge and left the reminder)');
  assert.ok(!JSON.stringify(modelHistory(hist)).includes('Stretch your legs'));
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

/* ── K2: the bridge is gone; the reminder is LocAI's line, once, and never reaches a brain ──────────────────────────── */
await provesAsync({ ...C, id: 'v6886.s6c.k2_reminder_first_word_for_word_then_her_answer_once_and_no_brain_sees_it_on_turns_1_to_4', sourceRef: 'nextConversation.withTriggerNotices (K2: block, host fact, answer)' }, async () => {
  const seen: Array<{ turn: number; text: string; ctx: Record<string, unknown>; history: TaiTurnV1[] }> = [];
  let turn = 0;
  const brain = { source: 'qwen-local', label: 'q', streaming: true,
    respond: async (text: string, ctx: TaiResponderContext) => { seen.push({ turn, text, ctx: { ...ctx }, history: (ctx.history ?? []) as TaiTurnV1[] }); const a = `Answer ${turn}.`; ctx.onText?.(a); return a; } } as unknown as TaiResponder;
  let due: unknown[] = [notice];
  const r = withTriggerNotices(brain, { notices: async () => due as never, consume: async () => undefined, present: async () => undefined, waitMs: 500 });
  const history: TaiTurnV1[] = [];
  const outs: string[] = [];
  const shownAll: string[][] = [];
  const asks = ['What is the weather?', 'And tomorrow?', 'Thanks, and the day after?', 'One more: the weekend?'];
  for (let i = 0; i < asks.length; i++) {
    turn = i + 1;
    const routes: Array<Record<string, any>> = [], shown: string[] = [];
    const out = await r.respond(asks[i]!, { turnIndex: turn, history: [...history], light: true, onText: (d: string) => shown.push(d), onRoute: (x: never) => routes.push(x), onDelivery: () => undefined } as unknown as TaiResponderContext);
    outs.push(out); shownAll.push(shown);
    due = [];   // the app consumes a notice once it is displayed (consume/present are stubbed here)
    if (i === 0) {
      assert.ok(out.startsWith(`Reminder: ${REMINDER}\n\n`), 'LocAI\'s reminder line leads, word for word');
      assert.equal(out, `${BLOCK}Answer 1.`);
      assert.equal(shown[0], BLOCK, 'LocAI\'s block is shown before the model runs');
      assert.deepEqual(routes.map(x => x.host).filter(Boolean), [{ kind: 'reminder', leadChars: BLOCK.length }], 'the host fact marks exactly the block');
    }
    // What the app stores: the full reply, with the host fact on the route (and the user turn before it).
    const host = routes.map(x => x.host).filter(Boolean)[0];
    history.push(userT(`u${turn}`, asks[i]!), { id: `a${turn}`, role: 'assistant', responseId: `a${turn}`, source: 'qwen-local', generatedText: out, heardText: out, heardMs: 0, delivery: 'heard', startedAt: at0, updatedAt: at0, ...(host ? { route: { host } } : {}) } as unknown as TaiTurnV1);
  }
  assert.equal(seen.length, 4, 'one brain call per turn');
  for (const s of seen) {
    const blob = JSON.stringify({ text: s.text, history: modelHistory(s.history) }, (_k, v) => (typeof v === 'function' ? undefined : v));
    assert.ok(!blob.includes('Stretch your legs') && !blob.includes('Dr. Okafor') && !blob.includes('Reminder:'), `turn ${s.turn}: the reminder is in nothing a brain reads (history as hostText renders it for a model)`);
    assert.ok(!blob.includes('[['), `turn ${s.turn}: no marker is in anything sent to the brain`);
    assert.ok(!('leadIn' in s.ctx), `turn ${s.turn}: no lead-in line is given to the brain`);
  }
  assert.equal(seen[3]!.history.filter(t => t.role === 'assistant').length, 3, 'turn 4 still sees her three earlier answers');
  assert.ok(modelHistory(seen[3]!.history).some(t => t.role === 'assistant' && t.generatedText === 'Answer 1.'), 'turn 1\'s answer, without LocAI\'s block');
  assert.deepEqual(outs.slice(1), ['Answer 2.', 'Answer 3.', 'Answer 4.'], 'the reminder is said once: turns 2 to 4 carry none of it');
  assert.ok(shownAll.slice(1).every(s => !s.join('').includes('Reminder') && !s.join('').includes('[[')));
});

finishEvidenceSuite('v6.8.8.6 session 2 Gate B (B5) — the reminder bridge: her words, LocAI\'s exact reminder, her answer; no history path gives the reminder to a model · scripted brains · $0');
