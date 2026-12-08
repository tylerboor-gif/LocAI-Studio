// v6.8.8.5 session 3, Gate C2 and C3: TIA notices a new model and runs the intake; Astra's T6, T7 and T8.
//
//   C2  noticing   a provider-listed chat model LocAI has not wired in is offered to speak up once ('new-model', Important and Chatty,
//                  not Off); startStanding looks at freshDiscoveries on start and on every new look, once per model.
//   C2  intake     words naming a detected model start that model's intake the way the card does: stage 3 is integrationJob's own
//                  request (file, acceptance, LocAI's code, `integrates`); under stage 3 nothing starts and she says what is left.
//   T6             a Hub action on a turn LocAI Voice has not settled is held and starts nothing; one start per turn.
//   T7             a job Ty names wins over a wrong number; an unspoken number with two jobs asks which; an answer with two open
//                  questions is carried only when one is named.
//   T8             her status covers every open Hub job (Ty's too, a fifth of hers) and says a held job in the Hub's own words.
// Real speak-up decision, startStanding, modelDiscovery, modelIntake, taiIntake, taiHub, turn.ts and the hybrid brain; the Hub's
// commands are a spy (the card's own start is compared against what it receives); the models and the speech host are stand-ins. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { speaksFor, decideSpeakUp, type SpeakUpSetting, type SpeakUpKind } from '../../src/utils/tai/standing/speakUp';
import { startStanding, runStartBrief, newModelLine, modelSaid, type StandingHost } from '../../src/utils/tai/standing/live';
import { recordRawCatalog, pendingDiscoveries, freshDiscoveries, packetFor, learnAndIntegrate, updatePacketFact, PACKET_FIELD_KIND, type PacketField, __resetDiscoveriesForTests } from '../../src/utils/modelDiscovery';
import { integrationJob, markReady, parameterRows, intakeStage, readinessMissing, __resetIntakeForTests } from '../../src/utils/modelIntake';
import { intakeFromWords } from '../../src/utils/tai/controls/taiIntake';
import { setPacketRunner } from '../../src/utils/tai/analyst/runs';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createTypedRouter, type Decide } from '../../src/utils/tai/router/router';
import type { HubSense } from '../../src/utils/tai/controls/seam';
import { taiHubSense, pick, namedJob, saidNumbers } from '../../src/utils/tai/controls/turn';
import { setTaiHubHost, resetTaiHubForTests, startFromWords, carryAnswer, askFor, openAsks, hubFactLine, statusJobs, taiHubView, HUB_FACT_JOBS, type TaiHubHost } from '../../src/utils/tai/controls/taiHub';
import { syncTaiHub, hubRowId, resetHubBridgeForTests } from '../../src/utils/tai/controls/bridge';
import { createJobQueue } from '../../src/utils/tai/jobs/queue';
import { saveHubLimits } from '../../src/utils/tai/controls/limits';
import { HUB_CAPABILITY_ID } from '../../src/utils/tai/capabilities/declared';
import { setDispatchInputsForTests, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests, setCapabilitySwitch } from '../../src/utils/tai/shortcutPrefs';
import { JOB_STATE_WORD } from '../../src/components/TaiJobs';
import type { HubJob } from '../../src/utils/hub';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';


/* v6.8.8.7 s4 (D1): at LocAI's start the new-model line folds into the start brief (once per start, tested in v6887-s4-her-day.ts). These proofs are
   about the per-model look that follows it, so the start's brief is spent first (nothing was missed, no model is fresh yet). */
await runStartBrief({ say: async () => 'spoken', sayInConversation: async () => true, conversation: () => ({ live: false, replyActive: false, ownerSpeaking: false }), lastStopAt: () => null, openToday: () => {} }, { freshDiscoveries: () => [] });
const claim = undefined as never;
const ID = (s: string) => `v6885.s3.c23.${s}`;
console.warn = () => {};
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

/* ── C2 · the speak-up decision ────────────────────────────────────────────────────────────────────────────────────────────── */
proves({ claim, id: ID('c2.new_model_is_a_speak_up_kind_important_and_chatty_speak_off_does_not'), evidence: 'production-behavior', sourceRef: 'standing/speakUp.ts speaksFor / decideSpeakUp (SpeakUpKind "new-model")' }, () => {
  const kind: SpeakUpKind = 'new-model';
  const facts = (setting: SpeakUpSetting, over = {}) => ({ setting, kind, quiet: null, at: new Date(2026, 0, 5, 14, 0), scribing: false, replyActive: false, ownerSpeaking: false, atMac: true, ...over });
  assert.equal(speaksFor({ setting: 'off', kind, atMac: true }), null, 'Off: never');
  assert.equal(speaksFor({ setting: 'important', kind, atMac: true }), 'a provider listed a new model');
  assert.equal(speaksFor({ setting: 'chatty', kind, atMac: true }), 'a provider listed a new model');
  assert.equal(decideSpeakUp(facts('off')).act, 'board', 'Off: the board only');
  assert.deepEqual([decideSpeakUp(facts('important')).act, decideSpeakUp(facts('chatty')).act], ['speak', 'speak']);
  assert.equal(decideSpeakUp(facts('important', { ownerSpeaking: true })).act, 'wait', 'she waits while Ty is talking, as for any line');
  assert.equal(decideSpeakUp(facts('important', { quiet: { start: '13:00', end: '15:00' } })).act, 'board', 'quiet hours keep it on the board');
  assert.equal(decideSpeakUp(facts('important', { scribing: true })).act, 'board', 'not while she takes minutes');
  // the other kinds are as they were
  assert.equal(speaksFor({ setting: 'important', kind: 'suggestion', atMac: true }), null);
});

/* ── C2 · noticing, through startStanding ──────────────────────────────────────────────────────────────────────────────────── */
await provesAsync({ claim, id: ID('c2.she_notices_a_new_chat_model_once_across_two_looks_and_a_reload'), evidence: ['production-behavior', 'production-callsite'], sourceRef: 'standing/live.ts startStanding (freshDiscoveries on start and subscribeDiscoveries) → speakUp "new-model"; markModelSaid / modelSaid' }, async () => {
  __resetDiscoveriesForTests(); __resetIntakeForTests(); localStorage.removeItem('locai.tai.newModelsSaid.v1');
  const spoken: string[] = [];
  const host: StandingHost = { say: async text => { spoken.push(text); return 'spoken'; }, sayInConversation: async text => { spoken.push(text); return true; }, conversation: () => ({ live: false, replyActive: false, ownerSpeaking: false }), lastStopAt: () => null, openToday: () => {} };
  recordRawCatalog('gemini', ['gemini-flash-latest']);   // v6.8.8.5 Gate D: Google's first read is a baseline (a known id here); the list below is a later read, so its model is news
  recordRawCatalog('gemini', ['gemini-flash-latest', 'gemini-4-noticeone']);
  assert.ok(freshDiscoveries().some(d => d.model === 'gemini-4-noticeone'), 'a fresh discovery: listed, not wired in, not yet looked at');
  const stop = startStanding(host, { startDelayMs: 3_600_000, briefDelayMs: 0 });
  await sleep(120);
  const one = spoken.filter(t => t.includes('gemini-4-noticeone'));
  assert.equal(one.length, 1, `said once on start: ${JSON.stringify(spoken)}`);
  assert.equal(one[0], newModelLine('gemini-4-noticeone', 'gemini'));
  assert.match(one[0], /Google listed a new model, gemini-4-noticeone\. It is on Hub › Squad › New models\./);
  assert.equal(modelSaid('gemini', 'gemini-4-noticeone'), true);
  assert.ok(JSON.parse(localStorage.getItem('locai.tai.newModelsSaid.v1')!).includes('gemini:gemini-4-noticeone'), 'remembered on this Mac');
  // a second look at the same list (the four-hourly read) says nothing new; a different model is said once
  recordRawCatalog('gemini', ['gemini-4-noticeone']);
  recordRawCatalog('gemini', ['gemini-4-noticeone', 'gemini-4-noticetwo']);
  await sleep(120);
  assert.equal(spoken.filter(t => t.includes('gemini-4-noticeone')).length, 1, 'the first model is not said again');
  assert.equal(spoken.filter(t => t.includes('gemini-4-noticetwo')).length, 1, 'the new one is said once');
  recordRawCatalog('gemini', ['gemini-4-noticeone', 'gemini-4-noticetwo']);
  await sleep(60);
  assert.equal(spoken.length, 2, 'two models, two lines, across three looks');
  stop();
  // a "reload": a new standing layer on the same Mac does not say the same model again
  const again: string[] = [];
  const stop2 = startStanding({ ...host, say: async t => { again.push(t); return 'spoken'; }, sayInConversation: async t => { again.push(t); return true; } }, { startDelayMs: 3_600_000, briefDelayMs: 0 });
  await sleep(120); stop2();
  assert.deepEqual(again.filter(t => /noticeone|noticetwo/.test(t)), [], 'said once per model, across reloads');
  // a model that is not a chat model is not announced
  recordRawCatalog('gemini', ['gemini-4-noticeone', 'gemini-4-noticetwo', 'imagen-9-noticepic']);
  const stop3 = startStanding(host, { startDelayMs: 3_600_000, briefDelayMs: 0 }); await sleep(120); stop3();
  assert.equal(spoken.filter(t => t.includes('noticepic')).length, 0, 'only chat models (the ones the Squad can use) are announced');
  // unsubscribed on stop: a look after stop says nothing
  const n = spoken.length; recordRawCatalog('gemini', ['gemini-4-noticelate']); await sleep(80);
  assert.equal(spoken.length, n, 'after stop she no longer watches');
});

/* ── C2 · intake ───────────────────────────────────────────────────────────────────────────────────────────────────────────── */
type Started = Record<string, unknown>;
const calls: Started[] = [];
let jobsNow: HubJob[] = [];
let startOk = true;
const NOW = () => Date.now();
const mkJob = (id: string, name: string, over: Record<string, unknown> = {}): HubJob => ({ id, name, goal: `Goal of ${name}`, roles: [{ id: 'lead', kind: 'lead', name: 'Lead', model: 'kimi-k2.6' }], tasks: [], status: 'planned', createdAt: 1, updatedAt: NOW(), settings: {}, events: [], thread: [], ...over }) as unknown as HubJob;
let phases: Record<string, string> = {};
const answers: Array<[string, string, string]> = [];
const host = (): TaiHubHost => ({
  jobs: () => jobsNow,
  crew: () => ({ roles: [{ id: 'lead', kind: 'lead', name: 'Lead', provider: 'kimi', model: 'kimi-k2.6' }] as never }),
  view: j => ({ phase: (phases[j.id] ?? 'planning') as never, needs: [] }),
  commands: {
    start: (b: Started) => {
      calls.push(b);
      if (!startOk) return { ok: false, reason: 'The Hub could not start it.' };
      const id = `j${calls.length}`;
      jobsNow = [...jobsNow, mkJob(id, String(b.name ?? String(b.ask).slice(0, 40)), { tai: { startedAt: NOW() } })];
      return { ok: true, jobId: id, planning: true };
    },
    answer: (jobId: string, qid: string, text: string) => { answers.push([jobId, qid, text]); return { ok: true }; },
    stop: () => ({ ok: true }), go: () => ({ ok: true }), state: () => ({ ok: true }),
  } as never,
});
function fresh() {
  resetDispatcherForTests(); resetShortcutPrefsForTests(); resetTaiHubForTests(); resetHubBridgeForTests(); __resetDiscoveriesForTests(); __resetIntakeForTests();
  setDispatchInputsForTests(() => ({ asOf: Date.now(), native: null, consent: null, shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: {}, navigator: true }));
  setCapabilitySwitch(HUB_CAPABILITY_ID, true); saveHubLimits({ perJobUsd: 1, perDayUsd: 3 });
  calls.length = 0; jobsNow = []; phases = {}; answers.length = 0; startOk = true;
  setTaiHubHost(host());
}
/** Every fact a model's transport sends, known with a source, then marked ready: stage 3 (as the card's own proof does it). */
const makeReady = (m: { provider: 'gemini'; model: string }) => {
  const p = packetFor(m.provider, m.model) ?? learnAndIntegrate({ ...m, firstSeenAt: 1 });
  const value = (f: PacketField) => ({ 'yes-no': 'yes', count: 1000, price: 1, names: 'none', text: 'x' } as const)[PACKET_FIELD_KIND[f]];
  for (const row of parameterRows(m)) if (row.state !== 'known') updatePacketFact(p.id, row.field, { value: value(row.field), status: 'known', source: 'fixture page, 12 Nov' } as never);
  markReady(m);
};
const READYM = { provider: 'gemini', model: 'gemini-4-readyfix' } as const;

await provesAsync({ claim, id: ID('c2.words_naming_a_stage_3_model_are_exactly_integrationJobs_request'), evidence: 'production-behavior', sourceRef: 'controls/taiIntake.ts intakeFromWords → modelIntake.integrationJob' }, async () => {
  fresh();
  assert.equal(await intakeFromWords('What is the weather in Lisbon?'), null, 'words naming no detected model: not an intake');
  recordRawCatalog('gemini', ['gemini-4-readyfix']); makeReady(READYM);
  assert.equal(intakeStage(READYM), 3, 'Ready to wire in');
  const got = await intakeFromWords('Please integrate gemini-4-readyfix with the Hub.');
  assert.ok(got && got.kind === 'brief', JSON.stringify(got)?.slice(0, 300));
  const d = pendingDiscoveries().find(x => x.model === READYM.model)!;
  const card = integrationJob({ provider: d.provider, model: d.model, firstSeenAt: d.firstSeenAt, ...(d.facts ? { facts: d.facts } : {}), label: d.facts?.displayName || d.model });
  assert.deepEqual(got.brief, card, 'exactly the request the card builds for this model');
  assert.equal(got.brief.target, 'locai'); assert.deepEqual(got.brief.integrates, [{ provider: 'gemini', model: 'gemini-4-readyfix' }]);
  assert.equal(got.brief.files![0].name, 'wire-in-gemini-4-readyfix.md'); assert.match(got.brief.files![0].text, /Every parameter, by group/);
  assert.ok(got.brief.acceptance.length >= 3 && got.brief.acceptance.every(l => l.includes('gemini-4-readyfix')));
  assert.equal(calls.length, 0, 'building the request starts nothing');
});

await provesAsync({ claim, id: ID('c2.a_voice_start_of_a_stage_3_model_creates_the_cards_job'), evidence: ['production-behavior', 'production-callsite'], sourceRef: 'taiHub.startFromWords → hub.escalate start (brief) → commands.start; HubWorkspace.startFromBrief' }, async () => {
  fresh();
  recordRawCatalog('gemini', ['gemini-4-readyfix']); makeReady(READYM);
  const d = pendingDiscoveries().find(x => x.model === READYM.model)!;
  const brief = integrationJob({ provider: d.provider, model: d.model, firstSeenAt: d.firstSeenAt, ...(d.facts ? { facts: d.facts } : {}), label: d.facts?.displayName || d.model });
  const said = await startFromWords('Integrate gemini-4-readyfix with the Hub, please.', { turnId: 'c2-1', sessionId: 's' });
  assert.ok(said.jobId, said.text); assert.equal(calls.length, 1);
  const hers = calls[0];
  /* the card: HubWorkspace.startFromBrief(ask, acceptance, files, 'locai', roles) → commands.start({ ask, acceptance, roles, files, repository: { rootId: 'self' }, integrates, settings }) */
  const cards = { ask: brief.ask, acceptance: brief.acceptance, files: brief.files, repository: { rootId: 'self' }, integrates: brief.integrates };
  assert.equal(hers.ask, cards.ask, 'the ask names the model, as the card\'s does');
  assert.deepEqual(hers.acceptance, cards.acceptance, 'the same acceptance lines');
  assert.deepEqual(hers.files, cards.files, 'the same brief file: its name, text and size');
  assert.deepEqual(hers.repository, cards.repository, 'a job on LocAI\'s own code');
  assert.deepEqual(hers.integrates, cards.integrates, 'recording the model it wires in');
  assert.equal(hers.name, brief.name); assert.equal(hers.filesFrom, 'box'); assert.equal(hers.startedBy, 'tai');
  assert.ok((hers.roles as unknown[]).length >= 1 && hers.settings, 'her crew and her limits (per job, hard stop, owner away) are the job\'s');
  assert.notEqual(hers.ask, 'Integrate gemini-4-readyfix with the Hub, please.', 'not just the spoken words, as before Gate C');
  assert.match(said.text, /I’ve started it/);
  // words that name no detected model still start as they always did
  const plain = await startFromWords('Write me a short welcome note.', { turnId: 'c2-2' });
  assert.ok(plain.jobId); assert.equal(calls[1].ask, 'Write me a short welcome note.'); assert.equal(calls[1].repository, undefined); assert.equal(calls[1].integrates, undefined); assert.equal(calls[1].files, undefined);
});

await provesAsync({ claim, id: ID('c2.a_model_below_stage_3_starts_nothing_says_what_is_left_and_starts_gathering'), evidence: 'production-behavior', sourceRef: 'taiIntake.intakeFromWords (readinessMissing, requestPacketRun)' }, async () => {
  fresh();
  const asked: string[] = [];
  const undo = setPacketRunner(async t => { asked.push(t.model); });
  try {
    recordRawCatalog('gemini', ['gemini-4-unlisted-fixture']);
    const m = { provider: 'gemini', model: 'gemini-4-unlisted-fixture' } as const;
    assert.ok(intakeStage(m) < 3 && readinessMissing(m).length > 0);
    const said = await startFromWords('Integrate gemini-4-unlisted-fixture with the Hub.', { turnId: 'c2-3' });
    assert.deepEqual([said.jobId, said.refused, calls.length], [null, true, 0], 'no job, nothing sent to the Hub');
    assert.match(said.text, /isn’t ready to wire in yet: still unknown: /);
    assert.ok(readinessMissing(m).slice(0, 2).every(w => said.text.includes(w)), `it names what is left: ${said.text}`);
    assert.match(said.text, /I’ve started gathering its facts/);
    assert.deepEqual(asked, ['gemini-4-unlisted-fixture'], 'a facts run was requested, once');
    // the key is freed: after Ty fills the facts in and marks it ready, the same turn can start it
    makeReady(m);
    assert.equal(intakeStage(m), 3);
    const ok = await startFromWords('Integrate gemini-4-unlisted-fixture with the Hub.', { turnId: 'c2-3' });
    assert.ok(ok.jobId, 'a refused start does not take the turn\'s one start'); assert.equal(calls.length, 1);
  } finally { undo(); }
  // a facts run already gathered by TIA is not asked for again; with no runner registered the intake still answers
  fresh();
  recordRawCatalog('gemini', ['gemini-4-unlisted-fixture']);
  const noRunner = await startFromWords('Integrate gemini-4-unlisted-fixture with the Hub.', { turnId: 'c2-4' });
  assert.equal(noRunner.jobId, null); assert.equal(calls.length, 0);
  // a model already wired in
  fresh();
  const wired = await intakeFromWords('Integrate gpt-5.4 with the Hub.');
  assert.equal(wired, null, 'a wired-in model is not a "detected" one: the words are an ordinary start');
});

/* ── T6 ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
const base = { intent: 'unknown', fast_lane_ok: false, needs_fresh_information: false, reasoning_depth: 'moderate', needs_frontier: false };
const AUTO = () => ({ preference: 'automatic', windowBasis: 'runtime-reported' }) as never;
function brainRig(sense: HubSense, values: Record<string, unknown>) {
  const decide: Decide = async () => ({ values: { ...base, ...values }, ms: 5 });
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], respond: async () => 'apple answer', summarize: async () => ({ summary: '', ms: 0 }) };
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async () => 'qwen answer' };
  const brain = createHybridBrain({ qwen: qwen as never, apple: apple as never, route: createTypedRouter({ decide, rules: async () => ({ rules: [] }) as never, record: () => {} }), hub: sense, localBrain: AUTO, qwenHeadStart: () => false });
  return brain;
}
const turn = (id: string, settled: boolean | undefined, routes: Array<Record<string, unknown>>, shown: string[]) =>
  ({ turnIndex: 1, currentTurnId: id, sessionId: 's', origin: 'active-speech', history: [], ...(settled === undefined ? {} : { turnSettled: settled }), onRoute: (r: Record<string, unknown>) => routes.push(r), onText: (t: string) => shown.push(t) }) as never;

await provesAsync({ claim, id: ID('t6.an_unsettled_start_is_held_starts_nothing_and_a_settled_re_read_starts_one_job'), evidence: ['production-behavior', 'production-callsite'], sourceRef: 'brains/hybridBrain.ts Hub branch (turnSettled === false → hold, hostDeferred "hub") → controls/turn.ts → taiHub.startFromWords' }, async () => {
  fresh();
  const FRAGMENT = 'Build me a small web page with', FULL = 'Build me a small web page with a countdown to Friday and check that it works.';
  const brain = brainRig(taiHubSense, { work_size: 'job' });
  await brain.prepare(new AbortController().signal);
  const routes: Array<Record<string, unknown>> = [], shown: string[] = [];
  const held = await brain.respond(FRAGMENT, turn('t6-1', false, routes, shown));
  assert.equal(held, '', 'she says nothing'); assert.equal(calls.length, 0, 'no job started, nothing spent');
  const route = Object.assign({}, ...routes);
  assert.deepEqual([route.request, route.hostDeferred, route.answeredBy], ['hold', 'hub', 'none']);
  assert.equal(jobsNow.length, 0);
  // the settled re-read of the same turn (his next words joined it): one job
  const said = await brain.respond(FULL, turn('t6-1', true, [], []));
  assert.match(said, /^I’ve started it: /); assert.equal(calls.length, 1, 'one job started'); assert.equal(calls[0].ask, FULL);
  // the same turn read a third time (a revised sentence restarts the reply): the first job is named, nothing new starts
  const again = await brain.respond(FULL, turn('t6-1', true, [], []));
  assert.match(again, /^That’s already started: /); assert.equal(calls.length, 1, 'still one job');
  // a turn that says nothing about settling is acted on as before (typed turns carry no flag)
  const typed = await brain.respond('Build me another page about Saturn with a quiz.', turn('t6-2', undefined, [], []));
  assert.match(typed, /^I’ve started it: /); assert.equal(calls.length, 2);
});

await provesAsync({ claim, id: ID('t6.start_answer_stop_and_a_job_sized_turn_are_held_while_unsettled_a_report_is_not'), evidence: 'production-behavior', sourceRef: 'brains/hybridBrain.ts Hub branch (acts: work_size job, start, answer, stop)' }, async () => {
  const FACT = { fact: 'The owner also has the Hub. Ty\'s Hub jobs: 1. “Countdown page” (the crew is working)', jobs: true, listed: ['j1'] };
  const runs: string[] = [];
  const sense: HubSense = { fact: () => FACT, mine: () => true, run: async (d, text) => { runs.push(`${d.workSize}/${d.hubRequest}`); return `ran ${text}`; } };
  const cases: Array<[string, Record<string, unknown>, boolean]> = [
    ['work_size job', { work_size: 'job' }, true],
    ['answer', { work_size: 'reply', hub_request: 'answer', hub_job: '1' }, true], ['stop', { work_size: 'reply', hub_request: 'stop', hub_job: '1' }, true],
    ['report', { work_size: 'reply', hub_request: 'report', hub_job: '1' }, false],
  ];
  for (const [name, values, held] of cases) {
    runs.length = 0;
    const brain = brainRig(sense, values); await brain.prepare(new AbortController().signal);
    const routes: Array<Record<string, unknown>> = [];
    const out = await brain.respond(`words for ${name}`, turn(`t6-${name}`, false, routes, []));
    if (held) { assert.deepEqual(runs, [], `${name}: held, the Hub was not called`); assert.equal(out, '', name); assert.equal(Object.assign({}, ...routes).request, 'hold'); }
    else { assert.deepEqual(runs, ['reply/report'], `${name}: a report changes nothing and is not held`); assert.equal(out, 'ran words for report'); }
    // settled: always acted on
    runs.length = 0;
    const brain2 = brainRig(sense, values); await brain2.prepare(new AbortController().signal);
    const out2 = await brain2.respond(`words for ${name}`, turn(`t6b-${name}`, true, [], []));
    assert.equal(runs.length, 1, `${name}: settled, the Hub is called`); assert.equal(out2, `ran words for ${name}`);
  }
});

await provesAsync({ claim, id: ID('t6.one_start_per_turn_by_turn_id_or_by_the_same_words_and_a_failed_start_frees_the_key'), evidence: 'production-behavior', sourceRef: 'taiHub.startFromWords (startsByTurn, START_ONCE_MS)' }, async () => {
  fresh();
  const W = 'Make me a birthday card for Ana.';
  const a = await startFromWords(W, { turnId: 'k1' });
  assert.ok(a.jobId); assert.equal(calls.length, 1);
  const b = await startFromWords('Make me a birthday card for Ana, with a cake on it.', { turnId: 'k1' });
  assert.equal(b.jobId, a.jobId, 'the same turn: the same job'); assert.ok(b.text.startsWith('That’s already started: '), b.text); assert.equal(calls.length, 1, 'nothing new started');
  // two calls at once
  const [c, d] = await Promise.all([startFromWords('Draw me a map of Lisbon.', { turnId: 'k2' }), startFromWords('Draw me a map of Lisbon.', { turnId: 'k2' })]);
  assert.equal(calls.length, 2, 'concurrent calls for one turn start one job'); assert.equal(c.jobId, d.jobId);
  // no turn id: the same words within two minutes
  const e = await startFromWords('Plan a trip to Porto.'); const f = await startFromWords('plan a trip to porto!');
  assert.equal(calls.length, 3); assert.equal(e.jobId, f.jobId); assert.ok(f.text.startsWith('That’s already started'));
  const g = await startFromWords('Plan a different trip to Faro.'); assert.notEqual(g.jobId, e.jobId); assert.equal(calls.length, 4, 'other words are another job');
  // a different turn with the same words is another turn, so another job
  const h = await startFromWords(W, { turnId: 'k3' }); assert.ok(h.jobId); assert.notEqual(h.jobId, a.jobId); assert.equal(calls.length, 5);
  // a failed start frees the key
  startOk = false;
  const bad = await startFromWords('Write a poem about the sea.', { turnId: 'k4' });
  assert.equal(bad.jobId, null); assert.equal(calls.length, 6);
  startOk = true;
  const retry = await startFromWords('Write a poem about the sea.', { turnId: 'k4' });
  assert.ok(retry.jobId, 'the retry starts it'); assert.equal(calls.length, 7); assert.ok(!retry.text.startsWith('That’s already started'));
});

/* ── T7 ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
const question = (id: string, roleId: string, text: string) => ({ id, kind: 'question', roleId, text, status: 'open', at: 1 });
await provesAsync({ claim, id: ID('t7.a_named_job_beats_a_wrong_number_an_unspoken_number_with_two_jobs_asks_which'), evidence: 'production-behavior', sourceRef: 'controls/turn.ts namedJob / saidNumbers / pick' }, async () => {
  fresh();
  const j1 = mkJob('a', 'Countdown page'), j2 = mkJob('b', 'Welcome note for members'), j3 = mkJob('c', 'Countdown clock for the garden');
  jobsNow = [j1, j2]; phases = { a: 'running', b: 'running' };
  const fact = { fact: '', jobs: true, listed: ['a', 'b'] };
  // name beats a wrong number
  assert.equal(namedJob('How is the countdown page going?', [j1, j2])?.id, 'a');
  assert.equal(pick({ hubRequest: 'report', hubJob: 2 }, fact, 'How is the countdown page going?').job?.id, 'a', 'Ty said the name; the model\'s number 2 was wrong');
  assert.equal(pick({ hubRequest: 'report', hubJob: 1 }, fact, 'How is the welcome note for members going?').job?.id, 'b', 'and the other way round');
  // a number Ty said that matches the decision's counts
  assert.deepEqual(saidNumbers('stop job two, please'), [2]); assert.deepEqual(saidNumbers('How is it going?'), []); assert.deepEqual(saidNumbers('the first one'), [1]); assert.deepEqual(saidNumbers('the third one'), [3]); assert.deepEqual(saidNumbers('job one'), [1]);
  assert.equal(pick({ hubRequest: 'stop', hubJob: 2 }, fact, 'Stop job two.').job?.id, 'b');
  // the decision's number alone, with two jobs listed and none said: ask which, by name
  const unspoken = pick({ hubRequest: 'report', hubJob: 2 }, fact, 'How is it going?');
  assert.equal(unspoken.job, null); assert.equal(unspoken.ask, 'Which Hub job do you mean? 1: “Countdown page”, 2: “Welcome note for members”.');
  // a number Ty said that is not the decision's: not trusted either
  assert.equal(pick({ hubRequest: 'report', hubJob: 2 }, fact, 'Report on job one.').job, null);
  // one job listed: the only one is meant
  assert.equal(pick({ hubRequest: 'report', hubJob: 3 }, { fact: '', jobs: true, listed: ['a'] }, 'How is it going?').job?.id, 'a');
  assert.equal(pick({ hubRequest: 'report', hubJob: 1 }, { fact: '', jobs: true, listed: ['a'] }, 'How is it going?').job?.id, 'a');
  // two jobs sharing a word: a name that fits both is not a name
  jobsNow = [j1, j3]; phases.c = 'running';
  assert.equal(namedJob('How is the countdown going?', [j1, j3]), null, 'one shared word names neither');
  assert.equal(namedJob('How is the countdown clock going?', [j1, j3])?.id, 'c');
  // through the turn
  jobsNow = [j1, j2];
  const via = await taiHubSense.run({ hubRequest: 'report', hubJob: 2 }, 'How is the countdown page going?', { origin: 'active-speech', currentTurnId: 't7', sessionId: 's' } as never, fact as never);
  assert.match(via!, /“Countdown page”/); assert.doesNotMatch(via!, /Welcome note/);
  const ask = await taiHubSense.run({ hubRequest: 'report', hubJob: 2 }, 'How is it going?', { origin: 'active-speech', currentTurnId: 't7b', sessionId: 's' } as never, fact as never);
  assert.match(ask!, /^Which Hub job do you mean\?/);
});

await provesAsync({ claim, id: ID('t7.an_answer_with_two_open_questions_is_not_carried_until_one_is_named'), evidence: 'production-behavior', sourceRef: 'taiHub.askFor / carryAnswer ← controls/turn.ts' }, async () => {
  fresh();
  const one = mkJob('a', 'Countdown page', { thread: [question('q1', 'lead', 'Which colour?')] }), two = mkJob('b', 'Welcome note', { thread: [question('q1', 'lead', 'Which colour?'), question('q2', 'lead', 'How long should it be?')] });
  jobsNow = [one, two]; phases = { a: 'planning', b: 'planning' };
  assert.equal(openAsks(one).length, 1); assert.equal(openAsks(two).length, 2);
  // one open question takes the answer
  assert.deepEqual(carryAnswer(one, 'Dark blue.'), { ok: true, text: 'I’ve passed your answer to Lead.', questionId: 'q1' });
  assert.deepEqual(answers, [['a', 'q1', 'Dark blue.']]);
  // two open questions and none named: nothing is carried; she lists them and asks which
  answers.length = 0;
  const listed = carryAnswer(two, 'Two sentences.');
  assert.deepEqual([listed.ok, listed.questionId], [false, null]); assert.deepEqual(answers, [], 'nothing carried on a guess');
  assert.match(listed.text, /has 2 questions waiting: 1, Lead: “Which colour\?”; 2, Lead: “How long should it be\?”\. Which one are you answering\?/);
  // named
  assert.deepEqual(carryAnswer(two, 'Question two: two sentences.'), { ok: true, text: 'I’ve passed your answer to Lead.', questionId: 'q2' });
  assert.deepEqual(answers, [['b', 'q2', 'Question two: two sentences.']], 'the second question, not the oldest');
  answers.length = 0;
  assert.equal(carryAnswer(two, 'For the second question: two sentences.').questionId, 'q2');
  assert.equal(carryAnswer(two, 'The first one: dark blue.').questionId, 'q1');
  assert.equal(carryAnswer(two, 'question 1, dark blue').questionId, 'q1');
  assert.equal(carryAnswer(two, 'question three, dark blue').ok, false, 'a question that is not there names none');
  assert.equal(askFor(openAsks(two), 'Blue.'), null); assert.equal(askFor(openAsks(one), 'Blue.')?.id, 'q1');
  assert.equal(answers.length, 3, 'the three named answers were carried; "question three" was not');
  // through the turn
  answers.length = 0;
  const fact = { fact: '', jobs: true, listed: ['b'] };
  const ctx = { origin: 'active-speech', currentTurnId: 't7c', sessionId: 's' } as never;
  const said = await taiHubSense.run({ hubRequest: 'answer', hubJob: 1 }, 'Two sentences.', ctx, fact as never);
  assert.match(said!, /Which one are you answering\?/); assert.deepEqual(answers, []);
  assert.match((await taiHubSense.run({ hubRequest: 'answer', hubJob: 1 }, 'The second question: two sentences.', ctx, fact as never))!, /I’ve passed your answer to Lead\./);
  assert.deepEqual(answers, [['b', 'q2', 'The second question: two sentences.']]);
});

await provesAsync({ claim, id: ID('t7.the_ordinal_second_one_says_one_number_not_two'), evidence: 'production-behavior', sourceRef: 'controls/turn.ts saidNumbers / pick ("the second one": "one" is read as a second number)' }, async () => {
  fresh();
  const j1 = mkJob('a', 'Countdown page'), j2 = mkJob('b', 'Welcome note for members');
  jobsNow = [j1, j2]; phases = { a: 'running', b: 'running' };
  const fact = { fact: '', jobs: true, listed: ['a', 'b'] };
  assert.deepEqual(saidNumbers('Stop the second one.'), [2], '"second one" is the number 2 only');
  assert.equal(pick({ hubRequest: 'stop', hubJob: 2 }, fact, 'Stop the second one.').job?.id, 'b');
  assert.equal(pick({ hubRequest: 'stop', hubJob: 1 }, fact, 'Stop the second one.').job, null, 'a decision that says 1 for "the second one" is not trusted');
});

/* ── T8 ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
await provesAsync({ claim, id: ID('t8.status_lists_every_open_job_and_a_held_one_reads_queued_in_the_hubs_own_words'), evidence: ['production-behavior', 'production-callsite'], sourceRef: 'taiHub.statusJobs / hubFactLine / heldWords; taiHubView (held → "queued"); bridge mirror; TaiJobs JOB_STATE_WORD' }, async () => {
  fresh();
  const now = Date.now(), H = 3600_000;
  const hers = (i: number, name: string) => mkJob(`h${i}`, name, { tai: { startedAt: now - (10 - i) * 60_000 }, updatedAt: now - (10 - i) * 60_000 });
  const five = ['Her job one', 'Her job two', 'Her job three', 'Her job four', 'Her job five'].map((n, i) => hers(i + 1, n));
  const tys = mkJob('ty1', 'Ty’s own welcome page', { updatedAt: now - 5_000 });
  const held = mkJob('held1', 'Held with a plan', { tai: { startedAt: now - 20 * 60_000 }, updatedAt: now - 3_000, tasks: [{ id: 't1', status: 'done' }, { id: 't2', status: 'pending' }] as never });
  const noPlan = mkJob('held2', 'Held no plan', { tai: { startedAt: now - 21 * 60_000 }, updatedAt: now - 2_000 });
  const other = mkJob('held3', 'Held by the Hub', { tai: { startedAt: now - 22 * 60_000 }, updatedAt: now - 1_000 });
  const ended = (id: string, name: string, ageH: number, tai: boolean) => mkJob(id, name, { ...(tai ? { tai: { startedAt: now - 9 * H } } : {}), updatedAt: now - ageH * H, status: 'done', objectiveDisposition: 'accepted', events: [{ type: 'artifact.accepted' }] as never });
  const endedRecent = ended('end1', 'Her finished job', 1, true), endedOld = ended('end2', 'Her old finished job', 8, true), tyEnded = ended('end3', 'Ty’s finished job', 1, false);
  const archived = mkJob('arch', 'An archived job', { updatedAt: now - 500, archivedAt: now - 400 } as never);
  jobsNow = [...five, tys, held, noPlan, other, endedRecent, endedOld, tyEnded, archived];
  phases = Object.fromEntries(five.map(j => [j.id, 'running']));
  Object.assign(phases, { ty1: 'running', held1: 'draft', held2: 'draft', held3: 'blocked', end1: 'complete', end2: 'complete', end3: 'complete', arch: 'running' });
  const ids = statusJobs(now).map(j => j.id);
  assert.equal(HUB_FACT_JOBS, 8); assert.equal(ids.length, 8, 'up to eight');
  assert.deepEqual(ids, ['held3', 'held2', 'held1', 'ty1', 'h5', 'h4', 'h3', 'h2'], 'open jobs, hers and Ty\'s, most recently changed first; ended ones only after them and only hers');
  assert.ok(!ids.includes('arch') && !ids.includes('end2') && !ids.includes('end3'), 'not archived, not ended long ago, not Ty\'s ended one');
  // with room left: Her recent finished job follows the open ones (only five of hers listed above, so drop the extras)
  jobsNow = [five[0], five[1], tys, endedRecent, endedOld, tyEnded];
  assert.deepEqual(statusJobs(now).map(j => j.id), ['ty1', 'h2', 'h1', 'end1'], 'hers that ended in the last six hours come after the open ones');
  // the fact line
  jobsNow = [...five, tys, held, noPlan, other];
  const f = hubFactLine()!;
  assert.deepEqual([f.jobs, f.listed.length], [true, 8]);
  assert.match(f.fact, /Ty's Hub jobs: 1\. “Held by the Hub”/);
  assert.ok(f.fact.includes('“Ty’s own welcome page” (started by Ty)'), 'a Ty-started job is listed and marked');
  assert.equal((f.fact.match(/\(started by Ty\)/g) ?? []).length, 1, 'her own are not marked');
  assert.ok(f.fact.includes('“Her job two”'), 'her fifth open job is listed');
  const heldLine = (name: string) => f.fact.split(/ \d\. /).find(s => s.includes(`“${name}”`))!;
  assert.match(heldLine('Held with a plan'), /Not running: it has a plan and the crew is not working \(1 of 2 tasks done\)\./, 'the Hub\'s own line, not "waiting for the owner"');
  assert.match(heldLine('Held no plan'), /Not planned yet: it has no plan, and the Lead is not planning it right now\./);
  assert.match(heldLine('Held by the Hub'), /Not running: the Hub shows it as “blocked”\./);
  assert.doesNotMatch(f.fact, /held, waiting for the owner/); assert.doesNotMatch(f.fact, /Hub ›/, 'no path in the line');
  assert.match(heldLine('Her job five'), /\(the crew is working/);
  // the view: queued, not waiting on Ty
  for (const j of [held, noPlan, other]) { const v = taiHubView(j); assert.deepEqual([v.phase, v.state], ['held', 'queued'], j.name); }
  assert.equal(JOB_STATE_WORD[taiHubView(held).state as 'queued'], 'Waiting', 'Today says "Waiting"');
  phases.nogoal = 'draft'; jobsNow = [mkJob('nogoal', 'No goal', { goal: '', tai: { startedAt: now } })];
  assert.deepEqual([taiHubView(jobsNow[0]).phase, taiHubView(jobsNow[0]).state], ['held', 'waiting-on-you'], 'a job that needs a goal really is waiting on Ty');
  // the board mirror
  jobsNow = [held, other];
  const queue = createJobQueue(), said: string[] = [];
  await syncTaiHub({ queue, say: async t => { said.push(t); return true; }, conversation: () => ({ live: true, replyActive: false, ownerSpeaking: false }) } as never);
  assert.equal(queue.get(hubRowId('held1'))?.state, 'queued', 'the board row says Waiting');
  assert.equal(queue.get(hubRowId('held3'))?.state, 'queued');
});

finishEvidenceSuite('v6.8.8.5 session 3 · Gate C2 and C3: TIA notices a new model and runs the intake; one start per turn, the job Ty names, her whole status · $0');
