// v6.8.7.3 D1 — conversation routing: Apple for quick things, Qwen when it needs thinking, Apple's private cloud third.
// The production hybrid brain, Apple brain, typed router and cloud-lane wrapper over a fake LocAI Senses invoke, a
// scripted Qwen, a scripted "TAI Cloud" shortcut and a scripted quota. Ty's three turns (transcript tai-mwf8qtxp-ppa32g,
// 2026-11-13) are replayed first. $0, no model, no network.
import '../support/setup';
import assert from 'node:assert/strict';
import { createAppleBrain, appleCatchUpDetail } from '../../src/utils/tai/brains/appleBrain';
import { createHybridBrain, type RouteDecision } from '../../src/utils/tai/brains/hybridBrain';
import { withCloudLanes, resetCloudLaneReadinessForTests, KEPT_ON_MAC_NOTICE } from '../../src/utils/tai/brains/cloudLane';
import { createTypedRouter } from '../../src/utils/tai/router/router';
import { APPLE_EXIT_SENTINEL, APPLE_EXIT_LINE, followsQwen, staysWithThread, completeRequest, nonAnswer, clarifyingReply, createReplyGate } from '../../src/utils/tai/router/conversation';
import { CLOUD_PREF_DEFAULTS, type CloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { LANE_SHORTCUTS, ShortcutRunError, type ShortcutRunResult } from '../../src/utils/tai/senses/shortcuts';
import { autoEscalationAllowed, pccQuotaLine, readPccQuota, notePccEscalation, notePccQuotaError, looksLikeQuotaError, resetPccQuotaForTests, type PccQuota } from '../../src/utils/tai/brains/pccQuota';
import { routingRuleInWords, type LocalBrainPolicy } from '../../src/utils/tai/localBrain';
import { reduceTaiSession, newTaiSession, type TaiTurnRoute, type TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { escalationLabel } from '../../src/components/tai/taiModel';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const AUTO27: LocalBrainPolicy = { preference: 'automatic', windowBasis: 'runtime-reported' };
const QUESTION = 'What about a minor chord progression makes us the listener feel sad';
const FOLLOW_UP = 'Like a minor key in a song.';
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

interface RigOpts {
  policy?: LocalBrainPolicy | null; holdMs?: number;
  /** What Apple's model says to a prompt (streamed in pieces). */
  apple?: (prompt: string) => string | string[]; appleDelayMs?: number;
  /** The typed decision Apple's router model returns for a turn, and how long it takes. */
  decide?: (text: string) => Record<string, unknown>; decideMs?: number;
  qwen?: (text: string, c: TaiResponderContext) => string;
  prefs?: Partial<CloudPrefs>; quota?: Partial<PccQuota>; cloudAnswer?: string; cloudFails?: string;
}
const LIGHT = { intent: 'small-talk', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false };
const MUSIC = { intent: 'music-studio', fast_lane_ok: false, needs_fresh_information: false, reasoning_depth: 'moderate', needs_frontier: false };
const DEEP = { intent: 'technical', fast_lane_ok: false, needs_fresh_information: false, reasoning_depth: 'deep', needs_frontier: false };

function rig(o: RigOpts = {}) {
  resetCloudLaneReadinessForTests(); resetPccQuotaForTests();
  const applePrompts: string[] = [], appleAborted: boolean[] = [], decided: string[] = [], qwenSaw: Array<{ text: string; history: readonly TaiTurnV1[]; signal?: AbortSignal }> = [], cloudRuns: string[] = [];
  const appleBrain = createAppleBrain({ sessionPrefix: 'v6873', refusalAsReply: false, refuseOverWindow: () => false,
    invoke: (async (_app: string, _module: string, op: string, args: any, io: any) => {
      let result: any = {};
      if (op === 'availability') result = { state: 'available', osBuild: '27A1', contextTokens: 8192 };
      else if (op === 'respond') {
        applePrompts.push(args.prompt);
        const said = o.apple ? o.apple(args.prompt) : 'Apple reply.';
        const pieces = Array.isArray(said) ? said : [said];
        const i = appleAborted.push(false) - 1;
        for (const piece of pieces) {
          if (o.appleDelayMs) await sleep(o.appleDelayMs);
          if (io?.signal?.aborted) { appleAborted[i] = true; throw new DOMException('Cancelled', 'AbortError'); }
          io?.onChunk?.({ delta: piece });
        }
        if (io?.signal?.aborted) { appleAborted[i] = true; throw new DOMException('Cancelled', 'AbortError'); }
        const text = pieces.join('');
        result = { text, ttftMs: 1, totalMs: 2, chars: text.length, estTokens: 3, prewarmed: false, turn: 1, compacted: false, overflowEvents: 0,
          contextAccounting: { basis: 'native-components', retainedTranscriptTokens: 42, retainedTurns: 2, retainedBasis: 'session-turns-counted', imageTokens: null } };
      }
      return { result, receipt: { resultClass: 'ok', osBuild: '27A1', ms: 2 } };
    }) as never });
  const qwen: TaiResponder = { source: 'qwen-local', label: 'Qwen', streaming: true, model: { requested: 'qwen3.5-4b', resolved: 'qwen3.5-4b-mlx' },
    async respond(text, c) { qwenSaw.push({ text, history: c.history ?? [], signal: c.signal }); const a = o.qwen ? o.qwen(text, c) : `Qwen explains: ${text}`; c.onText?.(a); return a; } };
  const route = createTypedRouter({ record: () => undefined, rules: async () => ({ rules: [], thresholds: {}, changes: [] }) as never,
    decide: async (text) => { decided.push(text); if (o.decideMs) await sleep(o.decideMs); return { values: o.decide ? o.decide(text) : LIGHT, ms: o.decideMs ?? 1 }; } });
  const hybrid = createHybridBrain({ qwen, apple: appleBrain, route, assists: false, ...(o.policy === null ? {} : { localBrain: () => o.policy ?? AUTO27 }),
    ...(o.holdMs != null ? { decisionHoldMs: o.holdMs, lateDecisionCapMs: o.holdMs } : {}) });   // v6.8.8.2 C1: no second wait here; v6882-gate-c covers it
  const prefs: CloudPrefs = { ...CLOUD_PREF_DEFAULTS, ...o.prefs };
  const quota: PccQuota = { basis: 'apple', level: 'plenty', resetAt: null, countToday: 0, at: Date.now(), ...o.quota };
  const brain = withCloudLanes(hybrid, { prefs: () => prefs, quota: async () => quota, readinessTtlMs: 0, bridgeDelayMs: 60_000,
    list: (async () => ({ names: [LANE_SHORTCUTS['apple-cloud']], folderMissing: false, ms: 1 })) as never,
    run: (async (name: string, input: string | null) => {
      cloudRuns.push(String(input));
      const res = (outcome: ShortcutRunResult['outcome'], extra: Partial<ShortcutRunResult> = {}): ShortcutRunResult => ({ name, outcome, text: null, exitCode: 0, ms: 30, outputBytes: 0, outputKind: 'empty', stderr: '', heartbeats: 1, killed: false, receipt: null, ...extra });
      if (o.cloudFails) throw new ShortcutRunError('nonzero-exit', 'The shortcut failed (exit 1).', res('nonzero-exit', { exitCode: 1, stderr: o.cloudFails }));
      const text = o.cloudAnswer ?? 'A fuller answer from the private cloud.';
      return res('ok', { text, outputKind: 'text', outputBytes: text.length });
    }) as never });
  const history: TaiTurnV1[] = []; let n = 0;
  /** One turn the way a session supplies it: the conversation so far as history, route events merged like the reducer. */
  const ask = async (text: string, extra: Partial<TaiResponderContext> = {}) => {
    const id = `u${++n}`, at = Date.now();
    const user: TaiTurnV1 = { id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: at, updatedAt: at, revisions: 0 };
    let receipt = { answeredBy: 'none' } as TaiTurnRoute; const shown: string[] = [];
    const out = await brain.respond(text, { turnIndex: n, history: [...history], currentTurnId: id, sessionId: 's', onRoute: r => { receipt = { ...receipt, ...r }; }, onText: d => shown.push(d), ...extra });
    history.push(user, { id: `a${n}`, role: 'assistant', responseId: `r${n}`, source: 'qwen-apple', generatedText: out, heardText: out, heardMs: 0, delivery: 'heard', startedAt: at, updatedAt: at, route: receipt } as TaiTurnV1);
    return { out, receipt, shown: shown.join(''), applePrompts: applePrompts.slice(), appleCalls: applePrompts.length, appleAborted: appleAborted.slice(), decided: decided.slice(), cloudRuns: cloudRuns.slice() };
  };
  return { ask, qwenSaw, hybrid, history, close: () => hybrid.close!() };
}
const ready = async (o: RigOpts = {}) => { const r = rig(o); await r.hybrid.prepare!(new AbortController().signal); return r; };

/* ── Ty's transcript, replayed ── */
await provesAsync({ ...C, id: 'v6873.d1.transcript_replay_routes_and_carries', sourceRef: 'hybridBrain.respond → router.createTypedRouter (every unrecognised turn is decided) → qwen.respond with the conversation' }, async () => {
  const r = await ready({ decide: t => (/voice test/i.test(t) ? LIGHT : MUSIC), apple: () => 'Loud and clear.' });
  const one = await r.ask('Voice test');
  assert.equal(one.receipt.answeredBy, 'apple', 'a quick thing: Apple answers'); assert.equal(one.out, 'Loud and clear.');
  assert.deepEqual(one.receipt.answeredModel, { requested: 'apple-on-device', resolved: 'apple-on-device · macOS 27A1' }, 'the label names Apple, who answered');
  const two = await r.ask(QUESTION);
  assert.equal(two.receipt.answeredBy, 'qwen', 'the minor-key question routes to Qwen');
  assert.equal(two.receipt.tier, 'apple-model'); assert.equal(two.receipt.intent, 'music-studio');
  // v6.8.8 P1b: no word list flags a turn any more; the typed decision judged it, and it is not a follow-up (Apple answered turn one).
  assert.equal(two.receipt.preScreen, undefined); assert.equal(two.decided.length, 2, 'both turns took the typed decision');
  assert.doesNotMatch(two.shown, /Loud and clear/, "nothing of the answer Apple began alongside the decision was shown");
  assert.match(two.out, /^Qwen explains: What about a minor chord progression/);
  assert.deepEqual(two.receipt.answeredModel, { requested: 'qwen3.5-4b', resolved: 'qwen3.5-4b-mlx' }, 'the label names Qwen, who answered');
  const three = await r.ask(FOLLOW_UP);
  assert.equal(three.receipt.answeredBy, 'qwen', 'a follow-up to a turn Qwen answered stays with Qwen'); assert.equal(three.receipt.preScreen, 'follow-up');
  // P1b: the follow-up is read from state (Qwen answered the turn before) and still takes the decision, alongside Qwen's head start.
  assert.equal(three.receipt.tier, 'apple-model'); assert.equal(three.decided.length, 3); assert.equal(three.receipt.headStart, 'adopted');
  const saw = r.qwenSaw.at(-1)!;
  assert.ok(saw.history.some(t => t.role === 'user' && t.text === QUESTION), 'the follow-up carries the question');
  assert.ok(saw.history.some(t => t.role === 'assistant' && /^Qwen explains: What about a minor chord progression/.test(t.generatedText)), 'and the answer it follows');
  assert.notEqual(three.receipt.nonAnswer?.by, 'qwen');
  await r.close();
});

await provesAsync({ ...C, id: 'v6873.d1.qwen_non_answer_escalates_once_with_permission_only', sourceRef: 'hybridBrain reply gate → context.cloudAuto(decision, qwen-non-answer) → runCloudLane (auto)' }, async () => {
  const nonAnswerQwen = () => 'Could you clarify what you mean by sad?';
  const on = await ready({ decide: () => MUSIC, qwen: nonAnswerQwen });
  const t = await on.ask(QUESTION);
  assert.equal(t.cloudRuns.length, 1, 'one automatic escalation'); assert.equal(t.receipt.answeredBy, 'cloud');
  assert.equal(t.receipt.cloud?.trigger, 'auto'); assert.equal(t.receipt.cloud?.destination, 'apple-private-cloud-compute'); assert.equal(t.receipt.cloud?.state, 'answered');
  assert.match(t.receipt.escalationReason!, /Qwen's reply was not an answer .* Apple's private cloud answered\./);
  assert.deepEqual(t.receipt.nonAnswer, { by: 'qwen', kind: 'wording' });
  assert.doesNotMatch(t.shown, /clarify/, "Qwen's non-answer was never shown or spoken"); assert.match(t.shown, /A fuller answer from the private cloud\./);
  assert.deepEqual(t.receipt.answeredModel, { requested: 'apple-private-cloud-compute', resolved: `shortcut:${LANE_SHORTCUTS['apple-cloud']}` });
  await on.close();
  // The owner's setting off: ask-only. Qwen's reply stands and nothing leaves the Mac.
  const off = await ready({ decide: () => MUSIC, qwen: nonAnswerQwen, prefs: { autoEscalate: false } });
  const u = await off.ask(QUESTION);
  assert.equal(u.cloudRuns.length, 0, 'with the setting off TAI does not reach for the cloud'); assert.equal(u.receipt.answeredBy, 'qwen'); assert.match(u.shown, /clarify/);
  await off.close();
  // If the cloud fails, Qwen's answer stands (shown after the failure line), and it is not tried twice.
  const fails = await ready({ decide: () => MUSIC, qwen: nonAnswerQwen, cloudFails: 'Error: Use Model failed.' });
  const f = await fails.ask(QUESTION);
  assert.equal(f.cloudRuns.length, 1); assert.equal(f.receipt.answeredBy, 'qwen'); assert.match(f.shown, /clarify/); assert.match(f.receipt.escalationReason!, /escalation-failed/);
  await fails.close();
});

await provesAsync({ ...C, id: 'v6873.d1.deep_question_skips_qwen_and_quota_or_private_sources_hold_it', sourceRef: 'cloudLane.withCloudLanes cloudAuto: autoEscalates, cloudSafeHistory, pccQuota.autoEscalationAllowed' }, async () => {
  const deep = await ready({ decide: () => DEEP });
  const d = await deep.ask('Explain how a transformer attention head could be reverse engineered from weights alone');
  assert.equal(d.receipt.answeredBy, 'cloud', 'deep: Qwen is skipped'); assert.equal(d.cloudRuns.length, 1);
  // v6.8.8 P1b: on a turn that follows nothing of Qwen's, Apple's light answer is what starts alongside the decision; the
  // cloud answered, so it ended unheard, and Qwen was never started.
  assert.equal(d.receipt.headStart, undefined); assert.doesNotMatch(d.shown, /Qwen explains|Apple reply/);
  assert.equal(deep.qwenSaw.length, 0, 'Qwen was not asked at all');
  await deep.close();
  // v6.8.7.4 D1.1, by state since P1b: after a turn Qwen answered, Qwen starts alongside the decision; the cloud answered
  // the deep follow-up, so that head start ended unheard.
  const deepAfter = await ready({ decide: t => (/minor chord/.test(t) ? MUSIC : DEEP) });
  await deepAfter.ask(QUESTION);
  const d2 = await deepAfter.ask('Explain how a transformer attention head could be reverse engineered from weights alone');
  assert.equal(d2.receipt.answeredBy, 'cloud'); assert.equal(d2.cloudRuns.length, 1);
  assert.equal(d2.receipt.headStart, 'dropped'); assert.doesNotMatch(d2.shown, /Qwen explains: Explain how/);
  assert.ok(deepAfter.qwenSaw.length >= 1 && deepAfter.qwenSaw.slice(1).every(q => q.signal?.aborted), 'the Qwen request begun for the follow-up was cancelled');
  await deepAfter.close();
  // Little left: TAI keeps the rest for "think harder" and says so on the receipt.
  const low = await ready({ decide: () => DEEP, quota: { level: 'low', resetAt: Date.now() + 3 * 86_400_000 } });
  const l = await low.ask('Explain how a transformer attention head could be reverse engineered from weights alone');
  assert.equal(l.cloudRuns.length, 0); assert.equal(l.receipt.answeredBy, 'qwen'); assert.match(l.receipt.cloudHeld!, /running low.*keeping the rest for when you say "think harder"/);
  const asked = await low.ask('Think harder about that.');
  assert.equal(asked.cloudRuns.length, 1, '"think harder" still goes while it is only low'); assert.equal(asked.receipt.cloud?.trigger, 'explicit');
  await low.close();
  // Spent: said plainly; the shortcut is not run and failed.
  const spent = await ready({ decide: () => DEEP, quota: { level: 'spent', resetAt: Date.now() + 86_400_000 } });
  const s = await spent.ask('Think harder: why is the sky blue?');
  assert.equal(s.cloudRuns.length, 0, 'the shortcut is not run when the quota is spent'); assert.match(s.shown, /^Apple's private cloud is used up until tomorrow, so here's my answer from this Mac\./);
  // v6.8.8 P1b: right after Qwen answered, the turn is a follow-up by state. It takes the typed decision alongside Qwen's
  // head start (before P1b a word-list rule kept it with Qwen with no decision), and Qwen answers; the quota is spent, so nothing goes up.
  const s2 = await spent.ask('Explain how a transformer attention head could be reverse engineered from weights alone');
  assert.equal(s2.cloudRuns.length, 0); assert.equal(s2.receipt.answeredBy, 'qwen'); assert.equal(s2.receipt.tier, 'apple-model'); assert.equal(s2.receipt.preScreen, 'follow-up');
  assert.equal(s2.decided.length, s.decided.length + 1, 'the follow-up took one typed decision'); assert.equal(s2.receipt.headStart, 'adopted'); assert.match(s2.receipt.cloudHeld!, /used up/);
  await spent.close();
  const spentFresh = await ready({ decide: () => DEEP, quota: { level: 'spent', resetAt: Date.now() + 86_400_000 } });
  const s3 = await spentFresh.ask('Explain how a transformer attention head could be reverse engineered from weights alone');
  assert.equal(s3.cloudRuns.length, 0); assert.match(s3.receipt.cloudHeld!, /used up/);
  await spentFresh.close();
  // v6.8.8.2 Gate B (B1), rewritten on Ty's own ruling (11-24): "PCC may read all of Ty's private sources … this applies to
  // the Apple Cloud lane only, never MacGPT". An earlier turn made from Mail now goes with Apple's private-cloud request.
  // MacGPT is still given none of it (tests/live-session/v6882-gate-b.ts, macgpt_still_gets_no_private_source).
  const mail = await ready({ decide: () => MUSIC, qwen: () => 'Could you clarify what you mean?' });
  const at = Date.now();
  mail.history.push({ id: 'm1', role: 'user', source: 'typed', recognizedOn: 'none', text: 'Read my latest email', status: 'final', startedAt: at, updatedAt: at, revisions: 0 },
    { id: 'm2', role: 'assistant', responseId: 'rm', source: 'qwen-apple', generatedText: 'It says the invoice is due.', heardText: '', heardMs: 0, delivery: 'heard', startedAt: at, updatedAt: at, mailDerived: true, route: { answeredBy: 'none', mailDerived: true } } as TaiTurnV1);
  const m = await mail.ask(QUESTION);
  assert.equal(m.cloudRuns.length, 1); assert.match(m.cloudRuns[0]!, /invoice/, "the Mail-derived turn goes to Apple's private cloud, by Ty's ruling"); assert.doesNotMatch(m.shown, /Mail stays on this Mac/);
  await mail.close();
  // A turn that itself carries what LocAI read on this Mac cannot go at all: Qwen's answer stands and TAI says so.
  const read = await ready({ decide: () => MUSIC, qwen: () => 'Could you clarify what you mean?' });
  const h = await read.ask(QUESTION, { hostData: { text: 'From your Shelf: a private note.', items: [] } });
  assert.equal(h.cloudRuns.length, 0, 'restricted content never goes'); assert.equal(h.receipt.answeredBy, 'qwen');
  assert.match(h.receipt.cloudHeld!, /uses what LocAI read on this Mac, which stays here/); assert.ok(h.shown.startsWith(`${KEPT_ON_MAC_NOTICE} `), 'TAI says he kept it on the Mac'); assert.match(h.shown, /clarify/, "Qwen's answer stands");
  await read.close();
});

/* ── Apple's exit and the non-answer catch ── */
await provesAsync({ ...C, id: 'v6873.d1.apple_exit_and_non_answers_are_caught_before_speech', sourceRef: 'hybridBrain.appleAnswer → conversation.createReplyGate; appleBrain prompt carries APPLE_EXIT_LINE' }, async () => {
  // The sentinel, streamed in pieces: never shown, Qwen answers, the receipt says Apple handed it up.
  const exit = await ready({ apple: () => ['PASS_', 'TO_QWEN'] });
  const e = await exit.ask('Give me a rhyme for orange');
  assert.equal(e.receipt.answeredBy, 'apple-then-qwen'); assert.match(e.receipt.escalationReason!, /^Apple handed this question up/);
  assert.doesNotMatch(e.shown, /PASS_TO_QWEN|PASS_/, 'the sentinel is never shown or spoken'); assert.match(e.shown, /^Qwen explains/);
  assert.deepEqual(e.receipt.nonAnswer, { by: 'apple', kind: 'sentinel' });
  assert.ok(e.applePrompts[0]!.includes(APPLE_EXIT_LINE), "Apple's instructions for the turn give him the exit");
  assert.deepEqual(e.receipt.answeredModel, { requested: 'qwen3.5-4b', resolved: 'qwen3.5-4b-mlx' }, 'labelled with the model that answered');
  await exit.close();
  // A clarifying question in reply to a complete question (what happened on 2026-11-13).
  const clar = await ready({ apple: () => ['Are you asking about ', 'a specific song?'] });
  const c = await clar.ask('Is a tomato a fruit or a vegetable in cooking');
  assert.equal(c.receipt.answeredBy, 'apple-then-qwen'); assert.match(c.receipt.escalationReason!, /was not an answer .* not shown or spoken/); assert.doesNotMatch(c.shown, /specific song/);
  await clar.close();
  // "Not sure what you mean" wording, cut off as soon as the first sentence is in.
  const word = await ready({ apple: () => ["I'm not sure what you mean. ", 'Could you say more? ', 'Lots more text that is never generated.'], appleDelayMs: 2 });
  const w = await word.ask('Is a tomato a fruit or a vegetable in cooking');
  assert.equal(w.receipt.answeredBy, 'apple-then-qwen'); assert.deepEqual(w.receipt.nonAnswer, { by: 'apple', kind: 'wording' }); assert.deepEqual(w.appleAborted, [true], "Apple's generation was cancelled once caught");
  await word.close();
  // A request that truly lacks something may get one clarifying question; never two in a row.
  // (Since v6.8.8.2 the same line twice is caught as a 'repeat' first, so the second question is worded differently here.)
  const twice = await ready({ apple: (p) => (/usual one/i.test(p) ? 'Which of your reminders is the usual one?' : 'Which reminder do you mean?') });
  const first = await twice.ask('Remind me');
  assert.equal(first.receipt.answeredBy, 'apple', 'an incomplete request may be asked about'); assert.equal(first.shown, 'Which reminder do you mean?');
  const second = await twice.ask('The usual one');
  assert.equal(second.receipt.answeredBy, 'apple-then-qwen', 'a second clarifying question in a row is caught'); assert.deepEqual(second.receipt.nonAnswer, { by: 'apple', kind: 'clarifying-twice' });
  await twice.close();
  // A real answer streams through untouched, first sentence first.
  const fine = await ready({ apple: () => ['Botanically a fruit. ', 'Cooks treat it as a vegetable.'] });
  const f = await fine.ask('Is a tomato a fruit or a vegetable in cooking');
  assert.equal(f.receipt.answeredBy, 'apple'); assert.equal(f.shown, 'Botanically a fruit. Cooks treat it as a vegetable.');
  await fine.close();
});

/* ── The decision alongside Apple's answer ── */
await provesAsync({ ...C, id: 'v6873.d1.parallel_decision_holds_apples_first_words', sourceRef: 'hybridBrain.speculateApple + Promise.race(route, DECISION_HOLD_MS)' }, async () => {
  // The decision arrives inside the hold and says Qwen: Apple's answer is cancelled unspoken.
  const toQwen = await ready({ holdMs: 200, decideMs: 20, decide: () => MUSIC, apple: () => ['Apple ', 'would ', 'say ', 'this.'], appleDelayMs: 15 });
  const q = await toQwen.ask('Something short and odd');
  assert.equal(q.receipt.answeredBy, 'qwen'); assert.equal(q.receipt.arrangement, 'parallel'); assert.doesNotMatch(q.shown, /Apple would/, 'nothing Apple said was shown');
  await sleep(40); assert.equal(q.appleCalls, 1, 'Apple had started alongside the decision');
  await toQwen.close();
  // The decision says Apple: his held words are released and the answer is his.
  const toApple = await ready({ holdMs: 200, decideMs: 20, decide: () => LIGHT, apple: () => ['Sure. ', 'Here you go.'] });
  const a = await toApple.ask('Something short and odd');
  assert.equal(a.receipt.answeredBy, 'apple'); assert.equal(a.shown, 'Sure. Here you go.'); assert.equal(a.receipt.tier, 'apple-model'); assert.equal(a.appleCalls, 1, 'the speculative answer is the answer (no second call)');
  await toApple.close();
  // The decision is late: after the hold Apple's words go ahead, and the receipt says so.
  const late = await ready({ holdMs: 20, decideMs: 150, decide: () => MUSIC, apple: () => 'Quick answer.' });
  const l = await late.ask('Something short and odd');
  assert.equal(l.receipt.answeredBy, 'apple'); assert.equal(l.receipt.decisionLate, true); assert.match(l.receipt.reason!, /took longer than 20 ms/); assert.equal(l.shown, 'Quick answer.');
  await late.close();
  // A recognized light turn takes no router model and no speculation.
  const sum = await ready({});
  const s = await sum.ask('What is 12 plus 30?');
  assert.equal(s.decided.length, 0); assert.equal(s.receipt.intent, 'math'); assert.equal(s.receipt.answeredBy, 'apple'); assert.doesNotMatch(s.applePrompts[0]!, /PASS_TO_QWEN/, 'simple turns are answered as before');
  await sum.close();
});

// v6.8.8 P1b (item 3): the 'prescreen' arrangement is removed (a short turn no word list flagged went to Apple with no
// decision). Every unrecognised turn takes the typed decision, whatever its wording or length.
await provesAsync({ ...C, id: 'v6873.d1.every_unrecognised_turn_is_decided_and_owner_choices', sourceRef: 'hybridBrain (one typed decision per unrecognised turn) + localBrainChoice (apple-first, qwen-first) + macOS 26 typed route' }, async () => {
  const pre = await ready({ decide: () => MUSIC });
  const short = await pre.ask('Something short and odd');
  assert.equal(short.decided.length, 1, 'a short turn with no question word is decided too'); assert.equal(short.receipt.answeredBy, 'qwen', 'and the decision, not its wording, says who answers'); assert.equal(short.receipt.arrangement, 'parallel');
  assert.doesNotMatch(short.shown, /Apple reply/, "Apple's answer begun alongside was not shown");
  const next = await pre.ask(QUESTION);
  assert.equal(next.decided.length, 2, 'the turn after it is decided as well'); assert.equal(next.receipt.answeredBy, 'qwen');
  await pre.close();
  const appleFirst = await ready({ policy: { preference: 'apple-first', windowBasis: 'fallback' }, decide: () => MUSIC });
  const af = await appleFirst.ask(QUESTION);
  assert.equal(af.decided.length, 0); assert.equal(af.receipt.answeredBy, 'apple'); assert.match(af.receipt.reason!, /^Apple first \(your setting\)/);
  await appleFirst.close();
  const qwenFirst = await ready({ policy: { preference: 'qwen-first', windowBasis: 'runtime-reported' } });
  const qf = await qwenFirst.ask('Hello there'); assert.equal(qf.receipt.answeredBy, 'qwen'); assert.equal(qf.appleCalls, 0);
  await qwenFirst.close();
  // macOS 26 (no runtime-reported window): the typed route decides before anyone answers, as it always has.
  const mac26 = await ready({ policy: { preference: 'automatic', windowBasis: 'fallback' }, decide: () => MUSIC });
  const m = await mac26.ask('Something short and odd');
  assert.equal(m.decided.length, 1); assert.equal(m.receipt.answeredBy, 'qwen'); assert.equal(m.appleCalls, 0); assert.equal(m.receipt.arrangement, undefined);
  await mac26.close();
});

/* ── History and honest labels ── */
await provesAsync({ ...C, id: 'v6873.d1.apple_follow_up_carries_the_last_exchange_in_full', sourceRef: 'appleBrain.appleCatchUpDetail (newest two lines unbounded by the 600-character line cap) + contextManifest.retained' }, async () => {
  const long = `A minor key sounds sad because ${'the third is lowered and the ear hears tension, '.repeat(20)}and that is the heart of it.`;
  assert.ok(long.length > 900);
  const at = Date.now(), turn = (id: string, role: 'user' | 'assistant', text: string): TaiTurnV1 => role === 'user'
    ? { id, role, source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: at, updatedAt: at, revisions: 0 }
    : { id, role, responseId: id, source: 'qwen-apple', generatedText: text, heardText: text, heardMs: 0, delivery: 'heard', startedAt: at, updatedAt: at } as TaiTurnV1;
  const history = [turn('old-q', 'user', `An older question ${'x'.repeat(700)}`), turn('old-a', 'assistant', `An older answer ${'y'.repeat(700)}`), turn('last-q', 'user', QUESTION), turn('last-a', 'assistant', long)];
  const c = appleCatchUpDetail(history, { ids: new Set(), ownReplyAfter: null }, 'now');
  assert.ok(c.text.includes(QUESTION) && c.text.includes(long), 'the last question and answer are carried whole');
  assert.ok(c.supplied.includes('last-q') && c.supplied.includes('last-a')); assert.ok(c.partial.includes('old-q') && c.partial.includes('old-a'), 'older lines keep the per-line bound, reported as partial');
  // Through the brain: the manifest lists the earlier turns supplied and what Apple's own session retains.
  const r = await ready({ apple: () => 'Yes, like that.' });
  r.history.push(...history.slice(2));
  const t = await r.ask('Thanks, and briefly?');
  const m = t.receipt.contextManifest!;
  assert.ok(m.supplied.some(s => s.id === 'last-q') && m.supplied.some(s => s.id === 'last-a'), 'the manifest shows the earlier turns it supplied');
  assert.deepEqual(m.retained, { turns: 2, tokens: 42, basis: 'session-turns-counted' }, "and what Apple's retained session covers, measured");
  assert.ok(t.applePrompts[0]!.includes(long));
  await r.close();
});

proves({ ...C, id: 'v6873.d1.reply_label_follows_who_answered', sourceRef: 'sessionProtocol reducer: response.route answeredModel → turn.model; taiModel.escalationLabel; localBrain.routingRuleInWords' }, () => {
  let s = newTaiSession({ sessionId: 's', mode: 'qwen-apple', at: 1 });
  s = reduceTaiSession(s, { type: 'response.started', epoch: s.epoch, at: 2, responseId: 'r1', source: 'qwen-apple', model: { requested: 'qwen3.5-4b', resolved: 'qwen3.5-4b-mlx' } });
  s = reduceTaiSession(s, { type: 'response.route', epoch: s.epoch, at: 3, responseId: 'r1', route: { answeredBy: 'apple', answeredModel: { requested: 'apple-on-device', resolved: 'apple-on-device · macOS 27A1' } } });
  const a = s.turns.find(t => t.role === 'assistant')!;
  assert.deepEqual((a as { model?: unknown }).model, { requested: 'apple-on-device', resolved: 'apple-on-device · macOS 27A1' }, "the reply's model field names the model that answered");
  assert.equal(escalationLabel({ lane: 'apple-cloud', shortcut: 'TAI Cloud', elapsedMs: 14_000 }), 'Thinking harder (Apple’s private cloud) · 14s');
  assert.match(routingRuleInWords('automatic', { appleCloud: true, autoEscalate: true }), /Apple Intelligence answers quick things.*Qwen answers anything that needs explaining.*private cloud comes third/);
  assert.match(routingRuleInWords('automatic', { appleCloud: true, autoEscalate: false }), /only when you say "think harder"/);
});

/* ── The deterministic pieces ── */
proves({ ...C, id: 'v6873.d1.state_rules_and_non_answer_rules', sourceRef: 'router/conversation.ts followsQwen, staysWithThread, completeRequest, nonAnswer, clarifyingReply, createReplyGate' }, () => {
  // v6.8.8 P1b (item 3): the pre-screen's word lists are gone. A follow-up is read from who answered the turn before,
  // and the thread stays with Qwen only on the conversation's state; neither reads the turn's words.
  for (const by of ['qwen', 'apple-then-qwen', 'cloud']) assert.equal(followsQwen(by), true, by);
  for (const by of ['apple', 'none', null, undefined]) assert.equal(followsQwen(by), false, String(by));
  assert.equal(staysWithThread({}), false); assert.equal(staysWithThread({ continues: true }), true); assert.equal(staysWithThread({ previousCutShort: true }), true); assert.equal(staysWithThread({ previousAsked: true }), true);
  assert.equal(completeRequest(QUESTION), true); assert.equal(completeRequest('Voice test'), false); assert.equal(completeRequest('Remind me'), false);
  // Grammar only: an opener or a question mark makes a request complete; a question word in mid-sentence no longer does.
  assert.equal(completeRequest('Tell me about the minor key in a song'), true); assert.equal(completeRequest('That compressor setting sounds off to me?'), true);
  assert.equal(completeRequest('I would like to know how a compressor works'), false);
  assert.equal(clarifyingReply('Which one? The red or the blue?'), true); assert.equal(clarifyingReply('The red one. Want more?'), false);
  assert.equal(nonAnswer(QUESTION, 'Could you clarify what you mean by sad?')?.kind, 'wording');
  assert.equal(nonAnswer(QUESTION, 'Do you mean in pop music or in classical?')?.kind, 'clarifying');
  assert.equal(nonAnswer(QUESTION, "I'm not sure what you mean by that.")?.kind, 'wording');
  assert.equal(nonAnswer(QUESTION, "I can't help with that.")?.kind, 'wording');
  assert.equal(nonAnswer('Remind me', 'What should I remind you about?'), null, 'a request that lacks something may be asked about');
  assert.equal(nonAnswer('Remind me', 'And when?', { previousWasClarifying: true })?.kind, 'clarifying-twice');
  assert.equal(nonAnswer(QUESTION, ` ${APPLE_EXIT_SENTINEL}. `, { sentinel: true })?.kind, 'sentinel'); assert.equal(nonAnswer(QUESTION, APPLE_EXIT_SENTINEL), null, 'only where the sentinel is offered');
  assert.equal(nonAnswer(QUESTION, 'Minor keys lower the third, which we hear as darker. Does that help?'), null, 'an answer that ends with a question is an answer');
  // The gate: a normal answer is released at its first sentence; held text is never lost.
  const out: string[] = [], g = createReplyGate({ question: QUESTION, sentinel: true, emit: d => out.push(d) });
  g.push('Minor keys '); g.push('lower the third. '); assert.equal(out.join(''), 'Minor keys lower the third. '); g.push('More.'); assert.equal(g.end(), null); assert.equal(out.join(''), 'Minor keys lower the third. More.');
  const held: string[] = [], h = createReplyGate({ question: 'Voice test', emit: d => held.push(d) });
  h.push('Loud and clear'); assert.equal(held.length, 0, 'held until judged'); assert.equal(h.end(), null); assert.equal(held.join(''), 'Loud and clear');
});

await provesAsync({ ...C, id: 'v6873.d1.quota_state_and_locai_count', sourceRef: 'brains/pccQuota.ts readPccQuota, autoEscalationAllowed, pccQuotaLine, notePccEscalation, notePccQuotaError' }, async () => {
  const now = new Date(2031, 2, 4, 10, 0, 0).getTime();   // a day no other case in this file touches
  const plenty = await readPccQuota({ now: () => now, read: async () => ({ state: 'below-limit', limitReached: false, resetAtMs: now + 4 * 86_400_000 }) });
  assert.equal(plenty.basis, 'apple'); assert.equal(plenty.level, 'plenty'); assert.equal(autoEscalationAllowed(plenty).allowed, true);
  assert.match(pccQuotaLine(plenty), /^Apple's private cloud: plenty left, resets \w+day$/);
  const low = await readPccQuota({ now: () => now, read: async () => ({ state: 'approaching-limit', limitReached: false, resetAtMs: now + 86_400_000 }) });
  assert.equal(low.level, 'low'); assert.equal(autoEscalationAllowed(low).allowed, false); assert.equal(pccQuotaLine(low), "Apple's private cloud: running low, resets tomorrow");
  const spent = await readPccQuota({ now: () => now, read: async () => ({ state: 'limit-reached', limitReached: true, resetAtMs: null }) });
  assert.equal(spent.level, 'spent'); assert.equal(autoEscalationAllowed(spent).allowed, false);
  // The read does not work on this Mac: LocAI counts its own escalations, labelled as LocAI's count.
  const fail = async () => { throw new Error('privateCloud is not available'); };
  const none = await readPccQuota({ now: () => now, read: fail });
  assert.equal(none.basis, 'locai-count'); assert.equal(none.countToday, 0); assert.equal(autoEscalationAllowed(none).allowed, true); assert.match(pccQuotaLine(none), /used 0 times today \(LocAI's count/);
  notePccEscalation(now); notePccEscalation(now);
  assert.match(pccQuotaLine(await readPccQuota({ now: () => now, read: fail })), /used 2 times today \(LocAI's count/);
  assert.equal(looksLikeQuotaError('Error: The usage limit has been reached for this model.'), true); assert.equal(looksLikeQuotaError('Error: Use Model failed.'), false);
  notePccQuotaError(now);
  const after = await readPccQuota({ now: () => now, read: fail });
  assert.equal(after.level, 'spent', 'a quota error from the shortcut means spent until tomorrow'); assert.equal(autoEscalationAllowed(after).allowed, false);
  const next = await readPccQuota({ now: () => now + 86_400_000, read: fail });
  assert.equal(next.level, 'unknown', 'tomorrow it is usable again'); assert.equal(next.countToday, 0);
});

finishEvidenceSuite("v6.8.7.3 D1 — conversation routing: Apple for quick things, Qwen for thinking, Apple's private cloud third; non-answers caught before speech; history carried; honest labels");
