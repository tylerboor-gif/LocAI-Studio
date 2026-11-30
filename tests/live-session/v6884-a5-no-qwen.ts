// v6.8.8.4 Gate A5, "Qwen" on a private-cloud session. Ty (11-30): actual transcript exports and the streaming transcript
// on the big stage still say Qwen while Apple's private cloud holds the deep seat. Cause: the reason rewrite ran only when
// a route recorded its seat, and a turn the deep seat never answered (a web lookup, a turn cut short, a rules line) records
// none; the export's Mode and Source lines and the lifecycle detail printed the internal id or the old default name.
// These cases drive the real reducer, transcript lines, Markdown export and lifecycle evidence for a hybrid ('qwen-apple')
// session whose deep seat is the private cloud and fail on the word Qwen anywhere LocAI's own text says it; the flip side
// (the seat on Qwen, or a route that records Qwen) still names Qwen. Real modules; $0, no network. Neutral sentences.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { newTaiSession, reduceTaiSession, transcriptLines, hybridSeat, setHybridSeat, hybridModeName, sessionModeName, type TaiSessionEvent, type TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { taiTranscriptRecord } from '../../src/utils/tai/transcriptStore';
import { taiTranscriptMarkdown } from '../../src/utils/tai/transcriptExport';
import { createSessionEvidence, projectEvidence } from '../../src/utils/tai/sessionEvidence';
import { modeLabel } from '../../src/components/insights/turnsView';
import type { TaiTurnRecord } from '../../src/utils/tai/telemetry/types';
import { brainFacts, personaFor } from '../../src/utils/tai/persona';
import { qwenSystemLayers } from '../../src/utils/tai/qwenPrompt';
import { PCC_DEEP_MANIFEST, BRAIN_MANIFESTS } from '../../src/utils/tai/brains/manifests';
import { proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6884.gate_a5' as never, evidence: 'production-behavior' as const };

/** Run `f` with the Deep brain setting reading `seat`; the getter is restored afterwards, pass or fail. */
function withSeat<T>(seat: 'pcc' | 'qwen', f: () => T): T {
  const was = hybridSeat(); setHybridSeat(() => seat);
  try { return f(); } finally { setHybridSeat(() => was); }
}

type Route = Record<string, unknown>;
/** The router's real wording (router.ts), with the seat left out or recorded as the case needs. */
const FRESH: Route = { answeredBy: 'qwen', tier: 'apple-model', intent: 'lookup', reason: 'Needs fresh information: Qwen answers through its approved tools.' };
const LOOKED_UP: Route = { answeredBy: 'qwen', tier: 'apple-model', intent: 'lookup', reason: 'Needs fresh information: Qwen answers through its approved tools.', escalationReason: 'Qwen needs current facts, so LocAI looked them up first.',
  webLookup: { sources: [{ title: 'Pottery notes', url: 'https://example.com/notes', fetchedAt: 5 }] } };
const CUT_SHORT: Route = { answeredBy: 'qwen', tier: 'rules', reason: 'Ty asked for the deep brain by name: Qwen answers.' };
const BY_NAME: Route = { answeredBy: 'qwen', tier: 'apple-model', intent: 'chat', reason: 'Ty asked for the deep brain by name (the typed decision read it): Qwen answers.' };

/** One hybrid session: it is requested, connected, and answers each (question, reply, route) in turn. */
function drive(turns: Array<{ q: string; a: string; route: Route }>): { s: TaiSessionV1; events: TaiSessionEvent[] } {
  let s = newTaiSession({ sessionId: 's-a5', mode: 'qwen-apple', at: 0 }); const events: TaiSessionEvent[] = []; let at = 1;
  const send = (e: Record<string, unknown>) => { const ev = { epoch: s.epoch, at: at++, ...e } as TaiSessionEvent; events.push(ev); s = reduceTaiSession(s, ev); };
  send({ type: 'session.requested', mode: 'qwen-apple', egress: 'none' });
  send({ type: 'session.connected' });
  turns.forEach((t, i) => {
    send({ type: 'user.final', turnId: `u${i}`, text: t.q, source: 'apple-transcribed' });
    send({ type: 'response.started', responseId: `r${i}`, source: 'qwen-apple' });
    send({ type: 'response.route', responseId: `r${i}`, route: t.route });
    send({ type: 'response.generated', responseId: `r${i}`, text: t.a, cumulative: false });
    send({ type: 'response.completed', responseId: `r${i}`, audible: false });
  });
  return { s, events };
}

/** Every line of LocAI's own text the owner can read for this session: route reasons, transcript lines, the export. */
function surfaces(s: TaiSessionV1, events: TaiSessionEvent[], observedUnder?: 'pcc' | 'qwen'): Record<string, string[]> {
  const lines = transcriptLines(s);
  const routes = s.turns.filter(t => t.role === 'assistant').map(t => (t as { route?: { reason?: string; escalationReason?: string } }).route ?? {});
  // the lifecycle timeline is observed event by event, as the host does, and the telemetry records join by session
  const records = s.turns.filter(t => t.role === 'assistant').map((t, i) => ({ turnId: `r${i}`, sessionId: s.sessionId, mode: 'qwen-apple', at: i, answeredBy: 'qwen', route: (t as { route?: unknown }).route ?? null,
    outcome: { cancelledByBargeIn: false, endedBy: null, delivery: 'heard' } }) as unknown as TaiTurnRecord);
  const evidence = createSessionEvidence({ telemetryRecords: () => records });
  // the timeline names the hybrid when each event is observed (the setting then), as the host does
  for (const e of events) observedUnder ? withSeat(observedUnder, () => evidence.observe(e, s)) : evidence.observe(e, s);
  const ev = evidence.snapshot(s);
  const md = taiTranscriptMarkdown(taiTranscriptRecord(s, 100, projectEvidence(ev)));
  return {
    'route reason': routes.map(r => r.reason ?? ''), 'escalation reason': routes.map(r => r.escalationReason ?? ''),
    'transcript label': lines.map(l => l.label), 'transcript note': lines.map(l => l.note),
    'lifecycle detail': ev.timeline.events.map(e => e.detail ?? ''), 'Markdown export': md.split('\n'),
  };
}
const withQwen = (x: Record<string, string[]>) => Object.entries(x).flatMap(([k, ls]) => ls.filter(l => /qwen/i.test(l)).map(l => `${k}: ${l}`));

const PCC_TURNS = [
  { q: 'What is the weather like on the coast today', a: 'It looks mild and clear.', route: FRESH },                       // the seat never reported (Ty's line)
  { q: 'Look up when the pottery studio opens', a: 'It opens at nine.', route: LOOKED_UP },                          // a web lookup answered, no deepBrain
  { q: 'Please think about the garden plan by name', a: 'Here is a first outline.', route: CUT_SHORT },                  // cut short before the seat reported
  { q: 'Think harder about the shelf order', a: 'Books first, then jars.', route: BY_NAME },                          // asked for the deep brain by name
  { q: 'What did I say about the kettle', a: 'The kettle is on the left shelf.', route: { answeredBy: 'qwen', tier: 'apple-model', deepBrain: 'pcc', reason: 'Qwen answers from the pages.', escalationReason: 'Qwen is not enough here.' } },
];

proves({ ...C, id: 'v6884.a5.a_private_cloud_session_never_says_qwen_in_a_reason_a_line_the_export_or_the_lifecycle', sourceRef: 'sessionProtocol.ts inBrainTerms (seat from the setting) / sessionModeName / transcriptLines; transcriptExport.ts; sessionEvidence.ts describe' }, () => {
  const bad = withSeat('pcc', () => { const { s, events } = drive(PCC_TURNS); return withQwen(surfaces(s, events)); });
  assert.deepEqual(bad, [], `the word Qwen reached the owner on a private-cloud session:\n${bad.join('\n')}`);
});

proves({ ...C, id: 'v6884.a5.the_private_cloud_session_names_the_private_cloud_where_it_used_to_say_qwen', sourceRef: 'sessionProtocol.ts inBrainTerms / hybridModeName; transcriptExport.ts Mode and Source lines' }, () => {
  withSeat('pcc', () => {
    const { s, events } = drive(PCC_TURNS); const x = surfaces(s, events), md = x['Markdown export']!.join('\n');
    assert.match(x['route reason'][0]!, /^Needs fresh information: Apple's private cloud answers through its approved tools\.$/, 'a route that records no seat reads in the setting\'s seat');
    assert.match(x['escalation reason'][1]!, /^Apple's private cloud needs current facts/);
    assert.match(x['route reason'][2]!, /Apple's private cloud answers\.$/);
    assert.match(md, /^Mode: Apple Intelligence \+ private cloud · model:/m, 'the export\'s Mode line names the hybrid, not the id qwen-apple');
    assert.doesNotMatch(md, /Mode: qwen-apple/); assert.doesNotMatch(md, /^Source: qwen-apple/m, 'a reply\'s Source line is a name too');
    assert.match(md, /^Source: Private cloud · /m, 'the reply that recorded its seat prints it'); assert.match(md, /^Source: Apple Intelligence \+ private cloud · /m, 'a reply with no seat recorded prints the session\'s name');
    assert.ok(x['lifecycle detail'].some(d => /^Apple Intelligence \+ private cloud · egress none$/.test(d)), `session.requested names the hybrid: ${x['lifecycle detail']}`);
    const notes = x['transcript note'].filter((_, i) => i % 2 === 1).join('\n');
    assert.match(notes, /Apple Intelligence \+ private cloud · /); assert.doesNotMatch(notes, /on this Mac · /, 'a private-cloud reply is not "on this Mac"');
    assert.equal(sessionModeName(s), 'Apple Intelligence + private cloud'); assert.equal(hybridModeName(), 'Apple Intelligence + private cloud');
  });
});

proves({ ...C, id: 'v6884.a5.a_route_that_records_the_private_cloud_reads_so_even_if_the_setting_has_since_changed', sourceRef: 'sessionProtocol.ts inBrainTerms (the route\'s own seat wins), sessionModeName (latest reply\'s seat)' }, () => {
  const { s, events } = withSeat('pcc', () => drive([{ q: 'What did I say about the kettle', a: 'The kettle is on the left shelf.', route: PCC_TURNS[4]!.route }]));
  const bad = withSeat('qwen', () => withQwen(surfaces(s, events, 'pcc')));
  assert.deepEqual(bad, [], `a recorded private-cloud seat outlives the setting:\n${bad.join('\n')}`);
});

proves({ ...C, id: 'v6884.a5.with_qwen_in_the_deep_seat_or_a_route_that_records_qwen_the_same_surfaces_say_qwen', sourceRef: 'sessionProtocol.ts inBrainTerms / sessionModeName / transcriptLines; transcriptExport.ts' }, () => {
  // the setting on Qwen: reasons keep the word, the session is named for it, the reply is "on this Mac"
  withSeat('qwen', () => {
    const { s, events } = drive([PCC_TURNS[0]!, PCC_TURNS[1]!, PCC_TURNS[3]!]); const x = surfaces(s, events), md = x['Markdown export']!.join('\n');
    assert.equal(x['route reason'][0], 'Needs fresh information: Qwen answers through its approved tools.');
    assert.equal(x['escalation reason'][1], 'Qwen needs current facts, so LocAI looked them up first.');
    assert.match(x['route reason'][2]!, /: Qwen answers\.$/);
    assert.match(md, /^Mode: Qwen \+ Apple Intelligence · model:/m); assert.doesNotMatch(md, /Mode: qwen-apple/);
    assert.match(md, /^Source: Qwen \+ Apple Intelligence · /m);
    assert.ok(x['lifecycle detail'].some(d => d === 'Qwen + Apple Intelligence · egress none'), `${x['lifecycle detail']}`);
    assert.match(x['transcript note'].join('\n'), /Qwen \+ Apple Intelligence on this Mac · /);
    assert.equal(sessionModeName(s), 'Qwen + Apple Intelligence');
  });
  // the setting on the private cloud but the turn recorded Qwen in the seat: the record is what is true, Qwen is named
  withSeat('pcc', () => {
    const { s, events } = drive([{ q: 'What did I say about the kettle', a: 'The kettle is on the left shelf.', route: { answeredBy: 'qwen', tier: 'apple-model', deepBrain: 'qwen', reason: 'Qwen answers from the pages.' } }]);
    const x = surfaces(s, events), md = x['Markdown export']!.join('\n');
    assert.equal(x['route reason'][0], 'Qwen answers from the pages.');
    assert.match(md, /^Source: Qwen · /m); assert.match(md, /^Mode: Qwen \+ Apple Intelligence · /m, 'the session is named for the seat its replies recorded');
    assert.match(x['transcript note'].join('\n'), /Qwen \+ Apple Intelligence on this Mac · /);
  });
});

proves({ ...C, id: 'v6884.a5.a_session_that_is_not_the_hybrid_is_named_as_before', sourceRef: 'sessionProtocol.ts sessionModeName; transcriptExport.ts Mode line' }, () => {
  withSeat('pcc', () => {
    const s = newTaiSession({ sessionId: 's-local', mode: 'qwen-local', at: 0 });
    assert.equal(sessionModeName(s), null);
    assert.match(taiTranscriptMarkdown(taiTranscriptRecord(s, 100)), /^Mode: qwen-local · model:/m, 'only the hybrid\'s id is replaced by a name');
  });
});

proves({ ...C, id: 'v6884.a5.the_turns_page_names_the_hybrid_by_its_seat', sourceRef: 'insights/turnsView.ts modeLabel' }, () => {
  withSeat('pcc', () => { assert.equal(modeLabel('qwen-apple'), 'Apple with the private cloud'); assert.doesNotMatch(modeLabel('qwen-apple'), /Qwen/); });
  withSeat('qwen', () => assert.equal(modeLabel('qwen-apple'), "Qwen with Apple's help"));
  assert.equal(modeLabel('qwen-local'), 'Qwen on its own', 'a Qwen-only session is Qwen on either setting'); assert.equal(modeLabel('unknown-mode'), 'unknown-mode');
});

proves({ ...C, id: 'v6884.a6.her_own_prompt_facts_name_no_qwen_when_the_deep_seat_is_the_private_cloud', sourceRef: 'persona.ts brainFacts (apple-cloud / fm-serve fact), personaFor, qwenSystemLayers with PCC_DEEP_MANIFEST (apple-r8: "…or pick Qwen or the on-device model?")' }, () => {
  // Cause: the private cloud's fact said "Qwen, a local model, answers when Ty chooses him", so she offered Qwen as a choice to make in conversation.
  const facts = brainFacts(PCC_DEEP_MANIFEST).join(' ');
  assert.match(facts, /Private Cloud Compute/); assert.match(facts, /fm serve/);
  assert.doesNotMatch(facts, /Qwen/i, facts);
  assert.doesNotMatch(facts, /answers when Ty chooses/i, 'no choice offered in conversation');
  assert.match(facts, /Deep brain setting/, 'the choice lives in Ty\'s setting, not in her talk');
  for (const rendering of ['full', 'compact', 'realtime-voice'] as const) assert.doesNotMatch(brainFacts(PCC_DEEP_MANIFEST, rendering).join(' '), /Qwen/i, rendering);
  // The persona text built for that seat (every rendering, the deep seat's system message included): not one Qwen.
  for (const text of [personaFor(PCC_DEEP_MANIFEST).text, personaFor({ ...PCC_DEEP_MANIFEST, persona: 'compact' }).text, qwenSystemLayers({ brain: PCC_DEEP_MANIFEST }).text, qwenSystemLayers({ brain: PCC_DEEP_MANIFEST }).fixed])
    assert.doesNotMatch(text, /Qwen/i, text.match(/.{40}Qwen.{40}/i)?.[0]);
});

proves({ ...C, id: 'v6884.a6.with_qwen_in_the_seat_her_prompt_facts_still_say_what_they_say', sourceRef: 'persona.ts brainFacts (on-device-launcher fact), qwenSystemLayers with the Qwen manifest' }, () => {
  const qwen = brainFacts(BRAIN_MANIFESTS.qwen).join(' ');
  assert.match(qwen, /You run on a local model on this Mac; this conversation does not leave it\./, qwen);
  assert.match(qwenSystemLayers({ brain: BRAIN_MANIFESTS.qwen }).text, /You run on a local model on this Mac/);
  // The other lanes keep their own sentences: the Shortcut lane its transport, Apple on device itself.
  assert.match(brainFacts(BRAIN_MANIFESTS['apple-cloud']).join(' '), /TAI Cloud shortcut/);
  assert.match(brainFacts(BRAIN_MANIFESTS['apple-intelligence']).join(' '), /Apple's on-device model/);
});

finishEvidenceSuite('v6.8.8.4 Gate A5: a private-cloud hybrid session never says Qwen in a reason, line, export or lifecycle detail; Qwen in the seat still does');
