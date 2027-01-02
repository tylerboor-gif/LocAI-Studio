// v6.8.8.8 session 5, Gate H (parts): the proofs that need no Mac and no model. H2 the wrapper withTriggerNotices hands the inner
// responder the history whole and takes out only its own notice turns (a Mac command the deep brain ran, a reminder lead, ordinary
// turns stay; hostText.modelTurn, in each reader, cuts a lead once). H7 on_this_mac carries what_is, so commandToolCall then
// macCommandOf gives a named play back with its type under the short list. H6 the short list still fits the private cloud's bound and
// no sentence of the probe's samples or the replay is in any tool description or the tools rule. Real here: triggers/nextConversation.ts,
// hostText.ts, mac/macCommand.ts commandToolCall, turn/deepTools.ts macCommandOf, turn/tools.ts, scripts/locai-pcc-service.mjs
// MAX_TOOLS_CHARS. Stubbed: the inner responder (records what it was given) and the notice list. Made-up data, no date, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { MAX_TOOLS_CHARS } from '../../scripts/locai-pcc-service.mjs';
import { MAC_HISTORY_SENTENCES } from '../../scripts/probe/probes/replay-readers-lib.mjs';
import { withTriggerNotices, NOTICE_REASON, reminderBlock } from '../../src/utils/tai/triggers/nextConversation';
import { modelTurn, modelHistory } from '../../src/utils/tai/hostText';
import { commandToolCall, type MacCommand } from '../../src/utils/tai/mac/macCommand';
import { macCommandOf, asOperation, toolArgs } from '../../src/utils/tai/turn/deepTools';
// v6.9.1 s1 (rule 19): one list (turn/tools.ts spineTools) with SPINE_RULE; the realtime voices keep on_this_mac.
import { spineTools, SPINE_RULE } from '../../src/utils/tai/turn/tools';
import { ON_THIS_MAC_TOOL } from '../../src/utils/tai/brains/realtimeDeclarations';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const readJson = (p: string) => JSON.parse(readFileSync(p, 'utf8')) as Record<string, any>;

/* ── H2: the wrapper takes out only its own notice turns ──────────────────────────────────────────────────────────── */
const user = (id: string, text: string) => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: 1, updatedAt: 1, revisions: 0 }) as unknown as TaiTurnV1;
const reply = (id: string, text: string, route?: Record<string, unknown>) => ({ id, role: 'assistant', responseId: id, source: 'qwen-local', generatedText: text, heardText: text, heardMs: 0, delivery: 'heard', startedAt: 1, updatedAt: 1, ...(route ? { route } : {}) }) as unknown as TaiTurnV1;

await provesAsync({ ...C, id: 'v6888.s5.h2.with_no_notice_due_the_inner_responder_gets_the_history_whole_minus_only_notice_turns', sourceRef: 'triggers/nextConversation.ts withTriggerNotices, NOTICE_REASON; hostText.ts modelTurn' }, async () => {
  const LEAD = `${reminderBlock('Water the made-up fern.')}\n\n`;
  const history: TaiTurnV1[] = [
    user('u1', 'Set a timer for 30 seconds.'),
    reply('a1', 'Okay, 30 seconds.', { host: { kind: 'status', whole: true }, macCommand: { kind: 'set_timer', outcome: 'ran', by: 'deep-brain' } }),
    user('u2', 'What is the sky like?'),
    reply('a2', `${LEAD}Clear and blue.`, { host: { kind: 'reminder', leadChars: LEAD.length } }),
    user('u3', 'Hello TAI'),
    reply('a3', 'Water the made-up fern.', { reason: NOTICE_REASON, host: { kind: 'reminder', whole: true } }),
    user('u4', 'Thanks.'), reply('a4', 'Any time.'),
  ];
  let given: TaiTurnV1[] = [];
  const inner = { source: 'qwen-local', label: 'q', streaming: true, respond: async (_t: string, ctx: TaiResponderContext) => { given = (ctx.history ?? []) as TaiTurnV1[]; return 'ok'; } } as unknown as TaiResponder;
  const r = withTriggerNotices(inner, { notices: async () => [], consume: async () => undefined, present: async () => undefined, waitMs: 50, replay: () => false });
  await r.respond('And later?', { turnIndex: 1, history: [...history] } as unknown as TaiResponderContext);
  assert.deepEqual(given.map(t => t.id), ['u1', 'a1', 'u2', 'a2', 'u3', 'u4', 'a4'], 'only the turn whose route.reason is the notice reason is out (v6.8.8.8 s5: the wrapper no longer renders history for a model)');
  const mac = given.find(t => t.id === 'a1') as TaiTurnV1 & { generatedText: string };
  assert.equal(mac.generatedText, 'Okay, 30 seconds.', 'a host-whole Mac command turn is handed over unchanged');
  assert.equal((mac as unknown as { route: { macCommand: { kind: string } } }).route.macCommand.kind, 'set_timer', 'with its macCommand record (what the deep history is written from)');
  const lead = given.find(t => t.id === 'a2') as TaiTurnV1 & { generatedText: string };
  assert.equal(lead.generatedText, `${LEAD}Clear and blue.`, 'a reminder-lead turn still has its lead: the wrapper does not cut it');
  assert.equal((modelTurn(lead) as unknown as { generatedText: string }).generatedText, 'Clear and blue.', 'the reader cuts it, once');
  assert.equal(JSON.stringify(modelHistory(given)).includes('Water the made-up fern'), false, 'and a reader never sees the lead text');
  assert.equal(given.length, history.length - 1, 'the wrapper took out exactly one turn');
  assert.ok(history.some(t => t.id === 'a3'), 'the caller\'s own history array is not changed');
});

/* ── H7: on_this_mac carries what_is ────────────────────────────────────────────────────────────────────────────────── */
proves({ ...C, id: 'v6888.s5.h7.a_play_that_names_what_it_is_keeps_it_through_on_this_mac_and_back', sourceRef: 'mac/macCommand.ts commandToolCall; turn/deepTools.ts macCommandOf' }, () => {
  const play: MacCommand = { kind: 'play', app: 'music', what: 'Made-Up Band', whatIs: 'artist' };
  const call = commandToolCall(play, new Set(['mac_hands']))!;
  assert.deepEqual(call, { name: 'mac_hands', args: { action: 'media', media_action: 'play', app: 'music', what: 'Made-Up Band', what_is: 'artist' } });
  const read = asOperation({ id: 'c', name: call.name, arguments: JSON.stringify(call.args) });
  assert.deepEqual(macCommandOf(read.name, toolArgs(read.arguments)), play, 'and back, with its type');
  assert.deepEqual(macCommandOf('on_this_mac', { kind: 'media', app: 'music', action: 'play', what: 'Made-Up Band', what_is: 'artist' }), play, 'the realtime voices\' on_this_mac keeps it too');
});

proves({ ...C, id: 'v6888.s5.h7.on_this_macs_parameters_list_what_is_as_an_optional_property', sourceRef: 'turn/tools.ts ON_THIS_MAC_TOOL' }, () => {
  const p = ON_THIS_MAC_TOOL.function.parameters as { properties: Record<string, { type: string }>; required?: string[] };
  assert.equal(p.properties.what_is?.type, 'string'); assert.ok(!(p.required ?? []).includes('what_is'), 'optional');
  assert.ok('what' in p.properties, 'beside what');
  const mac = spineTools().find(t => t.function.name === 'mac_hands')!.function.parameters as { properties: Record<string, { type: string }>; required: readonly string[] };
  assert.equal(mac.properties.what_is?.type, 'string'); assert.ok(!mac.required.includes('what_is')); assert.ok('what' in mac.properties, 'the one list\'s mac_hands has both');
});

/* ── H6: the lists still fit, and say nothing the probes ask ────────────────────────────────────────────────────────── */
const LISTS = { screen: spineTools(), noScreen: spineTools({ screen: false }) };
proves({ ...C, id: 'v6888.s5.h6.the_short_and_full_lists_fit_the_private_clouds_bound', sourceRef: 'turn/tools.ts spineTools; scripts/locai-pcc-service.mjs MAX_TOOLS_CHARS' }, () => {
  for (const [k, list] of Object.entries(LISTS)) assert.ok(JSON.stringify(list).length <= MAX_TOOLS_CHARS, `${k}: ${JSON.stringify(list).length} of ${MAX_TOOLS_CHARS}`);
  const twenty = Array.from({ length: 20 }, (_, i) => ({ name: `Made-Up Shortcut ${i + 1}` }));
  assert.ok(JSON.stringify(spineTools({ shortcuts: twenty })).length <= MAX_TOOLS_CHARS, 'with twenty shortcuts');
});

proves({ claim: undefined as never, evidence: 'source-static', id: 'v6888.s5.h6.no_sentence_of_the_samples_the_replay_or_the_mac_history_is_in_a_tool_description_or_the_rule', sourceRef: 'turn/tools.ts spineTools, SPINE_RULE; brains/realtimeDeclarations.ts ON_THIS_MAC_TOOL; scripts/probe/command-samples.json, replay-script.json, replay-readers-lib.mjs MAC_HISTORY_SENTENCES' }, () => {
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
  const all = norm(JSON.stringify([ON_THIS_MAC_TOOL, ...LISTS.screen, ...LISTS.noScreen]) + SPINE_RULE);
  const samples = readJson('scripts/probe/command-samples.json'), replay = readJson('scripts/probe/replay-script.json');
  const sentences = [...samples.commands, ...samples.stays, ...samples.pairs, ...replay.turns, ...MAC_HISTORY_SENTENCES].map((c: { text: string }) => norm(c.text)).filter(Boolean);
  assert.ok(sentences.length > 38, 'the samples, the replay and the mac-history sentences were read');
  assert.deepEqual(sentences.filter(s => all.includes(s)), [], 'no sentence of the samples, the replay or the mac-history is in any tool or the rule');
});

finishEvidenceSuite('v6.8.8.8 session 5 Gate H (parts) — the wrapper takes out only its own notice turns; on_this_mac carries what_is; the lists fit the bound and hold no probe sentence');
