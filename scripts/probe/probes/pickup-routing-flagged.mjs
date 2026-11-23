// v6.8.7.3 pickup-a (D1): conversation routing on this Mac, through the PRODUCTION TypeScript path. The app's own
// hybrid brain, Apple brain, typed router and Qwen responder (src/utils/tai/brains/hybridBrain.ts, appleBrain.ts,
// router/router.ts, qwenResponder.ts) are bundled at run time with esbuild (as the test runner bundles tests) and run
// against the running LocAI launcher, the real LocAI Senses (Apple's on-device model, the typed decision) and the real
// Qwen. Fixed sentences only; the replies are never reported.
// v6.8.8 P1b (item 3): the pre-screen arrangement and its word lists are gone; every turn LocAI's rules do not own takes
// the typed decision. So step 1 now reports that the question took it (`flaggedDecided`, was `flaggedPreScreened`), and
// the decision for steps 3 and 4's fixed sentences is scripted light at the router seam (`lightDecisionScripted`): those
// steps measure Apple's session and the non-answer catch, not the classifier, and the real decision for "Voice test"
// cannot be relied on to say light. Steps 1 and 2 take Apple's real decision.
//   1. Ty's minor-key question takes the typed decision and reaches Qwen       → flaggedReachedQwen, flaggedDecided
//   2. its follow-up carries the conversation (Qwen's generation receipt)       → followUpHistoryTokens, followUpHistoryTurns, followUpSentMessages
//   3. two light turns to Apple: what Apple's own session retains               → retainedTurns, retainedTokens
//   4. a non-answer from Apple is caught before a word is shown or spoken and Qwen answers → nonAnswerCaughtBeforeSpeech.
//      Apple's real reply to a light question is replaced by a fixed non-answer ("I'm not sure what you mean.") at the
//      LocAI Senses seam, because the real model cannot be made to fail on demand; the catch, the hold of first words and
//      the hand-off are production code. Stated on the receipt as `nonAnswerScripted`.
// Nothing is escalated to Apple's private cloud here (pickup-pcc-escalation does that once, with Ty's OK); no routing
// record is written; Qwen is not stopped afterwards.
import { bundleApp, launcherFetch, firstLine } from './pickup-lib.mjs';

export const QUESTION = 'What about a minor chord progression makes us the listener feel sad';
export const FOLLOW_UP = 'Like a minor key in a song.';
export const LIGHT_1 = 'Voice test';
export const LIGHT_2 = 'Say that once more, please.';
export const NON_ANSWER_QUESTION = 'What is the capital city of France?';
export const SCRIPTED_NON_ANSWER = "I'm not sure what you mean.";
const ENTRY = [
  "export { createAppleBrain } from './src/utils/tai/brains/appleBrain';",
  "export { createHybridBrain } from './src/utils/tai/brains/hybridBrain';",
  "export { createTypedRouter, appleDecide } from './src/utils/tai/router/router';",
  "export { createQwenResponder } from './src/utils/tai/qwenResponder';",
  "export { nativeInvoke, setNativeTransportForTests as setNativeTransport } from './src/utils/tai/nativeClient';",
].join('\n');

/** The receipt from what each turn's route and generation receipt said. Pure: tested on Linux.
 *  Checkpoint B receipt (FOLLOW_UP_WITHOUT_HISTORY with followUpHistoryTokens -1): a Qwen turn reports what its request
 *  carried on the generation receipt (qwenResponder.ts: context.onReceipt → contextManifest, history), never on the
 *  route; only Apple puts its manifest on the route (appleBrain.ts). The probe read the route for both.
 *  Same receipt (nonAnswerCaughtBeforeSpeech false): a turn Qwen answers after Apple's caught non-answer is routed
 *  'apple-then-qwen' (hybridBrain.ts), never plain 'qwen'. Each part of the catch is now its own flag. */
export function score({ flagged, followUp, light2, nonAnswer }) {
  const manifest = followUp?.generation?.contextManifest;
  const hist = manifest?.slices?.history;
  const supplied = (manifest?.supplied ?? []).filter(s => s.kind === 'turn').length;
  const sent = followUp?.generation?.history?.messages, workerKept = followUp?.generation?.workerHistory?.turnIds;
  const retained = light2?.receipt?.contextManifest?.retained;
  const metrics = {
    flaggedReachedQwen: flagged?.receipt?.answeredBy === 'qwen', flaggedDecided: flagged?.receipt?.tier === 'apple-model',
    followUpToQwen: followUp?.receipt?.answeredBy === 'qwen',
    followUpHistoryReported: !!manifest,
    followUpHistoryTokens: Number.isFinite(hist?.tokens) ? hist.tokens : -1, followUpHistoryTurns: supplied,
    followUpSentMessages: Number.isFinite(sent) ? sent : -1, followUpWorkerKeptTurns: Array.isArray(workerKept) ? workerKept.length : -1,
    followUpCarriesQuestion: followUp?.carriesQuestion === true,
    lightToApple: light2?.receipt?.answeredBy === 'apple',
    retainedTurns: Number.isFinite(retained?.turns) ? retained.turns : -1, retainedTokens: Number.isFinite(retained?.tokens) ? retained.tokens : -1,
    appleAnsweredNonAnswerTurn: nonAnswer?.appleAsked === true,
    nonAnswerMarkedApple: nonAnswer?.receipt?.nonAnswer?.by === 'apple', nonAnswerShown: nonAnswer?.shownNonAnswer !== false,
    nonAnswerQwenAnswered: nonAnswer?.receipt?.answeredBy === 'apple-then-qwen',
    nonAnswerScripted: true, lightDecisionScripted: true,
  };
  metrics.nonAnswerCaughtBeforeSpeech = metrics.nonAnswerMarkedApple && !metrics.nonAnswerShown && metrics.nonAnswerQwenAnswered;
  const why = !metrics.flaggedReachedQwen ? 'FLAGGED_NOT_QWEN'
    : !metrics.followUpToQwen ? 'FOLLOW_UP_NOT_QWEN' : !metrics.followUpHistoryReported ? 'FOLLOW_UP_HISTORY_NOT_REPORTED'
    : !metrics.followUpCarriesQuestion || metrics.followUpHistoryTokens <= 0 ? 'FOLLOW_UP_WITHOUT_HISTORY'
    : !metrics.appleAnsweredNonAnswerTurn ? 'NON_ANSWER_NOT_EXERCISED' : !metrics.nonAnswerCaughtBeforeSpeech ? 'NON_ANSWER_NOT_CAUGHT'
    : !metrics.lightToApple ? 'LIGHT_NOT_APPLE' : metrics.retainedTurns < 0 ? 'RETAINED_NOT_REPORTED' : null;
  return why ? { status: 'fail', code: why, metrics } : { status: 'pass', code: 'ROUTED', metrics };
}

export async function run(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const lf = launcherFetch(ctx);
  const up = await lf('/launcher/tai/speech/status').then(r => r.ok, e => (e?.cause?.code ?? e?.code) === 'ECONNREFUSED' ? null : false);
  if (up === null) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  ctx.event?.('bundling the app\'s routing code');
  const app = ctx.app ?? await bundleApp(ctx.root, ENTRY, 'routing');
  app.setNativeTransport(lf);
  const realFetch = globalThis.fetch;
  globalThis.fetch = lf;   // the app's other reads (routing rules) go to the running launcher too
  const shown = { now: '' };
  let scriptNonAnswer = false, appleAsked = false;
  // The LocAI Senses seam: everything goes to the real Apple model; only step 4 replaces Apple's reply text.
  const invoke = async (appName, module, op, args, io = {}) => {
    if (!(scriptNonAnswer && op === 'respond' && String(args?.prompt ?? '').includes(NON_ANSWER_QUESTION))) return app.nativeInvoke(appName, module, op, args, io);
    appleAsked = true;
    const { onChunk, ...rest } = io;
    const real = await app.nativeInvoke(appName, module, op, { ...args, stream: false }, rest);
    onChunk?.({ delta: SCRIPTED_NON_ANSWER });
    return { ...real, result: { ...real.result, text: SCRIPTED_NON_ANSWER, chars: SCRIPTED_NON_ANSWER.length } };
  };
  const qwen = app.createQwenResponder({ fetchImpl: lf, stopOnClose: false });
  const apple = app.createAppleBrain({ sessionPrefix: 'probe-pickup', refusalAsReply: false, tools: false, invoke });
  // P1b: steps 3 and 4's fixed sentences get a scripted light decision; every other sentence takes Apple's real one.
  const SCRIPTED_LIGHT = [LIGHT_1, LIGHT_2, NON_ANSWER_QUESTION];
  const decide = (prompt, signal, deskFact, hub, exchange) => SCRIPTED_LIGHT.includes(prompt)
    ? Promise.resolve({ values: { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false }, ms: 0 })
    : app.appleDecide(prompt, signal, deskFact, hub, exchange);   // v6.8.8 close (F2): a follow-up's exchange, as the app sends it
  const route = app.createTypedRouter({ decide, rules: async () => ({ rules: [] }), record: () => undefined });
  const hybrid = app.createHybridBrain({ qwen, apple, route, assists: false, localBrain: () => ({ preference: 'automatic', windowBasis: 'runtime-reported' }) });
  const history = []; let n = 0;
  const ask = async (text) => {
    const id = `probe-u${++n}`, at = Date.now();
    const user = { id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: at, updatedAt: at, revisions: 0 };
    let receipt = {}, generation = null; shown.now = '';
    const out = await hybrid.respond(text, { turnIndex: n, history: [...history], currentTurnId: id, sessionId: 'probe-pickup', onRoute: r => { receipt = { ...receipt, ...r }; }, onReceipt: g => { generation = g; }, onText: d => { shown.now += d; }, signal: AbortSignal.timeout(180_000) });
    history.push(user, { id: `probe-a${n}`, role: 'assistant', responseId: `probe-r${n}`, source: 'qwen-apple', generatedText: out, heardText: out, heardMs: 0, delivery: 'heard', startedAt: at, updatedAt: at, route: receipt });
    return { receipt, generation, shown: shown.now };
  };
  const step = { name: 'prepare' };
  try {
    ctx.event?.('preparing Qwen and Apple');
    await hybrid.prepare(AbortSignal.timeout(120_000));
    step.name = 'flagged'; ctx.event?.('the minor-key question');
    const flagged = await ask(QUESTION);
    step.name = 'follow-up'; ctx.event?.('the follow-up');
    const followUp = await ask(FOLLOW_UP);
    const qwenSaw = followUp.generation?.contextManifest?.supplied ?? [];
    followUp.carriesQuestion = qwenSaw.some(s => s.id === 'probe-u1');   // the question's turn id, never its text
    await hybrid.close(); history.length = 0; n = 0;
    await hybrid.prepare(AbortSignal.timeout(120_000));   // Checkpoint A receipt (LIGHT_THREW): a closed brain must be prepared again before its next turn
    step.name = 'light'; ctx.event?.('two light turns');
    await ask(LIGHT_1);
    const light2 = await ask(LIGHT_2);
    await hybrid.close(); history.length = 0; n = 0;
    await hybrid.prepare(AbortSignal.timeout(120_000));   // Checkpoint A receipt (LIGHT_THREW): a closed brain must be prepared again before its next turn
    step.name = 'non-answer'; ctx.event?.('a non-answer from Apple');
    scriptNonAnswer = true;
    const na = await ask(NON_ANSWER_QUESTION);
    const nonAnswer = { ...na, appleAsked, shownNonAnswer: /not sure what you mean/i.test(na.shown) };
    return score({ flagged, followUp, light2, nonAnswer });
  } catch (e) {
    const msg = firstLine(e?.message ?? e);
    const code = /qwen|local model|worker/i.test(msg) && step.name === 'prepare' ? 'QWEN_NOT_READY' : /apple intelligence|unavailable/i.test(msg) && step.name === 'prepare' ? 'AFM_UNAVAILABLE' : `${step.name.toUpperCase().replace(/-/g, '_')}_THREW`;
    return { status: code.endsWith('_NOT_READY') || code === 'AFM_UNAVAILABLE' ? 'not-run' : 'fail', code, detail: { step: step.name, error: msg } };
  } finally {
    await hybrid.close().catch(() => undefined);
    globalThis.fetch = realFetch;
    app.setNativeTransport(null);
  }
}
