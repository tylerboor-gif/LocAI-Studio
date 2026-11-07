// v6.8.6.4 close (Astra R64-04) — a conversation that contains Mail-derived content is local-only.
// A sentinel sentence from a "mail" sits in the history; a non-Mail follow-up then goes through a mocked cloud transport
// (the Shortcuts runner) on every route that could reach one. The sentinel must never arrive, and no lane may run.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { withCloudLanes, createMacGptBrain, runCloudLane, CloudLaneError, resetCloudLaneReadinessForTests } from '../../src/utils/tai/brains/cloudLane';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { BRAIN_MANIFESTS } from '../../src/utils/tai/brains/manifests';
import { CLOUD_PREF_DEFAULTS, type CloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { LANE_SHORTCUTS, type ShortcutRunResult } from '../../src/utils/tai/senses/shortcuts';
import { conversationHasMail, MAIL_LOCAL_ONLY_NOTICE } from '../../src/utils/tai/mailContainment';
import { withReaders } from '../../src/utils/tai/senses/readers';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { newTaiSession, reduceTaiSession, type TaiTurnRoute, type TaiTurnV1, type TaiSessionEvent } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const SENTINEL = 'ZEBRA-QUARTZ-7731: the wire for the mixing desk goes out Friday';
const sent: string[] = [];   // every byte the mocked cloud transport received
const fakeRun = (async (name: string, input: string | null) => {
  sent.push(String(input));
  const text = 'Cloud answer.';
  return { name, outcome: 'ok', text, exitCode: 0, ms: 5, outputBytes: text.length, outputKind: 'text' } as ShortcutRunResult;
}) as never;
const fakeList = (async () => ({ names: [LANE_SHORTCUTS['apple-cloud'], LANE_SHORTCUTS.macgpt], folderMissing: false, ms: 1 })) as never;
const prefs: CloudPrefs = { ...CLOUD_PREF_DEFAULTS };
const deps = () => ({ run: fakeRun, list: fakeList, prefs: () => prefs, readinessTtlMs: 0, bridgeDelayMs: 10_000 });

const user = (id: string, text: string, mailDerived?: boolean): TaiTurnV1 => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: 1, updatedAt: 1, revisions: 0, ...(mailDerived ? { mailDerived } : {}) } as TaiTurnV1);
const reply = (id: string, text: string, mailDerived?: boolean): TaiTurnV1 => ({ id, role: 'assistant', responseId: id, source: 'qwen-local', generatedText: text, heardText: text, heardMs: 0, delivery: 'text-only', startedAt: 2, updatedAt: 2, ...(mailDerived ? { mailDerived } : {}) } as TaiTurnV1);
const mailHistory: TaiTurnV1[] = [user('u1', 'Read me my newest mail'), reply('a1', `Your newest mail says: “${SENTINEL}.”`, true)];
const cleanHistory: TaiTurnV1[] = [user('u1', 'What is a compressor?'), reply('a1', 'A compressor reduces dynamic range.')];

const localAnswers: string[] = [];
const qwen: TaiResponder = { source: 'qwen-local', label: 'qwen', streaming: true, async respond(text, c) { localAnswers.push(text); c.onText?.(`Local: ${text}`); return `Local: ${text}`; } };
const apple = { manifest: BRAIN_MANIFESTS['apple-intelligence'], source: 'apple-intelligence', label: 'apple', streaming: true, lastMetrics: null, readiness: null, async prepare() {}, async prewarm() {}, async summarize() { return { summary: '' }; }, async respond(text: string, c: TaiResponderContext) { localAnswers.push(text); return `Apple local: ${text}`; } } as never;
const hybrid = () => createHybridBrain({ qwen, apple, route: async () => ({ decisionId: 'd', answer: 'qwen', tier: 'apple-model', reason: 'test', intent: 'technical', fastLaneOk: false, needsFreshInformation: false, reasoningDepth: 'deep' }) as never } as never);

async function turn(brain: TaiResponder, text: string, history: TaiTurnV1[]) {
  const routes: TaiTurnRoute[] = [], deltas: string[] = [];
  const out = await brain.respond(text, { turnIndex: 2, history, onRoute: r => routes.push(r), onText: d => deltas.push(d) });
  return { out, routes, deltas, said: deltas.join('') };
}
const reset = () => { sent.length = 0; localAnswers.length = 0; resetCloudLaneReadinessForTests(); };

proves({ claim: ['v6864.mail_local_only'], id: 'v6864.mail.detects', evidence: 'production-behavior', sourceRef: 'mailContainment.ts conversationHasMail' }, () => {
  assert.equal(conversationHasMail(mailHistory), true);
  assert.equal(conversationHasMail(cleanHistory), false);
  assert.equal(conversationHasMail(undefined), false);
});

await provesAsync({ claim: ['v6864.mail_local_only'], id: 'v6864.mail.sentinel_never_reaches_cloud', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'cloudLane.ts withCloudLanes / createMacGptBrain / runCloudLane' }, async () => {
  // Automatic escalation (the typed route says "deep"): the follow-up is not about mail, but the conversation is.
  reset();
  const brain = withCloudLanes(hybrid(), deps());
  let r = await turn(brain, 'Why does parallel compression sound louder?', mailHistory);
  assert.deepEqual(sent, [], 'automatic Apple Cloud did not run'); assert.equal(localAnswers.length, 1, 'a local brain answered');
  assert.match(String(r.routes.find(x => x.reason)?.reason), /includes mail/);
  // Explicit Apple Cloud and explicit MacGPT phrases: blocked, one-line notice, local answer.
  for (const phrase of ['Think harder about parallel compression', 'Ask ChatGPT about parallel compression']) {
    reset(); r = await turn(brain, phrase, mailHistory);
    assert.deepEqual(sent, [], phrase); assert.equal(localAnswers.length, 1, phrase);
    assert.equal(r.said.split(MAIL_LOCAL_ONLY_NOTICE).length - 1, 1, 'the one-line notice is shown once'); assert.ok(!r.said.includes('\n'), 'one line');
  }
  // MacGPT as the selected brain.
  reset();
  const macgpt = createMacGptBrain({ fallback: qwen, deps: deps() });
  r = await turn(macgpt, 'What mastering chain suits a drum bus?', mailHistory);
  assert.deepEqual(sent, [], 'selected MacGPT did not run'); assert.equal(localAnswers.length, 1); assert.match(r.out, new RegExp(MAIL_LOCAL_ONLY_NOTICE));
  // The choke point itself refuses, whatever called it (recipe, trigger, a future caller).
  reset();
  for (const lane of ['apple-cloud', 'macgpt'] as const) {
    await assert.rejects(runCloudLane(lane, 'anything', { turnIndex: 2, history: mailHistory }, { trigger: 'explicit', deps: deps() }), (e: unknown) => e instanceof CloudLaneError && e.route.leftThisMac === false && e.route.reason === MAIL_LOCAL_ONLY_NOTICE);
  }
  assert.deepEqual(sent, []);
  assert.ok(!sent.some(s => s.includes('ZEBRA-QUARTZ-7731')), 'the sentinel never reached the mocked transport');
});

await provesAsync({ claim: ['v6864.mail_local_only'], id: 'v6864.mail.reader_marks_the_turn_end_to_end', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'senses/readers.ts withReaders → response.route → reduceTaiSession → conversationHasMail → withCloudLanes' }, async () => {
  // The real Mail host wrapper quotes a message; the real reducer folds its route into the session; the follow-up goes to the cloud lane wrapper.
  const list = { mode: 'search', accounts: ['icloud'], unread: 1, matched: 1, messages: [{ ref: 'm1', account: 'icloud', from: 'Sam <sam@example.com>', subject: 'Desk wire', date: new Date().toISOString(), unread: true }] };
  const body = { ref: 'm1', from: 'Sam <sam@example.com>', subject: 'Desk wire', date: new Date().toISOString(), account: 'icloud', truncated: false, body: `${SENTINEL}. Thanks.` };
  const dispatch = (async (req: { id: string }) => ({ status: 'ran', result: { value: req.id === 'sense.mail.read' ? list : body } })) as never;
  const reader = withReaders(qwen, { dispatch });
  const routes: TaiTurnRoute[] = [];
  const said = await reader.respond('summarize the email from Sam', { turnIndex: 1, onRoute: r => routes.push(r) });
  assert.ok(said.includes('ZEBRA-QUARTZ-7731'), 'the host quoted the mail');
  assert.ok(routes.some(r => r.mailDerived === true), 'the reply is marked Mail-derived');
  let ss = newTaiSession({ sessionId: 's', mode: 'qwen-local', at: 1 });
  const step = (e: Record<string, unknown>) => { ss = reduceTaiSession(ss, { epoch: ss.epoch, at: 2, ...e } as TaiSessionEvent); };
  step({ type: 'response.started', responseId: 'r1', source: 'qwen-local' });
  step({ type: 'response.generated', responseId: 'r1', text: said, cumulative: true });
  for (const r of routes) step({ type: 'response.route', responseId: 'r1', route: r });
  assert.ok(ss.turns.some(t => t.role === 'assistant' && t.mailDerived === true), 'the reducer marks the assistant turn');
  assert.equal(conversationHasMail(ss.turns), true);
  // A reminders answer carries no mail, so it does not taint the conversation.
  const rr: TaiTurnRoute[] = [];
  const remDispatch = (async () => ({ status: 'ran', result: { value: { scope: 'today', items: [], counts: { open: 0, overdue: 0, today: 0 }, lists: 1 } } })) as never;
  await withReaders(qwen, { dispatch: remDispatch }).respond('anything due today?', { turnIndex: 1, onRoute: r => rr.push(r) });
  assert.ok(!rr.some(r => r.mailDerived), 'reminders are not Mail-derived');
  // The follow-up through the mocked cloud transport.
  reset();
  const out = await withCloudLanes(hybrid(), deps()).respond('Think harder about parallel compression', { turnIndex: 2, history: ss.turns });
  assert.deepEqual(sent, [], 'nothing reached the cloud transport'); assert.match(out, /Local|Apple local/);
});

await provesAsync({ claim: ['v6864.mail_local_only'], id: 'v6864.mail.clean_conversations_unchanged', evidence: 'production-behavior', sourceRef: 'cloudLane.ts (control: no Mail, the lane still runs)' }, async () => {
  reset();
  const brain = withCloudLanes(hybrid(), deps());
  const r = await turn(brain, 'Think harder about parallel compression', cleanHistory);
  assert.equal(sent.length, 1, 'without Mail the cloud lane still runs'); assert.equal(r.out, 'Cloud answer.');
});

finishEvidenceSuite('v6.8.6.4 close · Mail-derived conversations are local-only · mocked cloud transport · $0');
