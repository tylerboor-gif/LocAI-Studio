// Probe (Gate 6 echo experiment): does TAI hear himself less when his speech plays through the LISTENING engine (where
// Apple's voice processing can subtract what it renders) than through the separate engine? A VERIFY, not a fact.
// With the owner's OK and the owner silent, for each route: start LocAI Voice with voice processing on, have TAI say four
// fixed sentences in his current voice, stop, and count from LocAI Voice's own counters:
//   selfTriggers   barge-ins and yields while only TAI was speaking (the owner stays quiet) — lower is better
//   echoRejected   speech recognised as TAI's own echo and rejected
// It also records whether voice processing was ENABLED (not just requested) and which route actually played. Numbers
// only. The better route ships behind a setting only if this shows a clear win (Owner Stop B decides).
import { launcher, pocketVoice, sleep } from './launcher-client.mjs';
const SENTENCES = ['This is a short echo test.', 'I am speaking so the microphone can hear me.', 'Please stay quiet while I talk.', 'That is the last test sentence.'];
const sum = (o, keys) => keys.reduce((n, k) => n + (Number(o?.[k]) || 0), 0);
const SELF = ['bargeIn', 'bargeInBetweenSentences', 'decision.yield', 'yield.started'];
const ECHO = ['echoSuppressed', 'playbackTurnsSuppressed'];
// Owner Stop B fix: the foundations-b receipt (1d6c528) said LISTENING_ROUTE_NOT_USED with every count 0 and could not
// say why. Now Pocket is warmed (and confirmed ready) before each route, the first-audio bound is generous, and the run
// counts per route how many generated sentences played on which engine, how many Apple spoke instead (by reason) and
// LocAI Voice's own refusal reason, so a NOT-USED result names its cause.
const ROUTES = ['separate', 'listening'];
const diff = (a, b) => Object.fromEntries(Object.keys({ ...a, ...b }).map(k => [k, (Number(a?.[k]) || 0) - (Number(b?.[k]) || 0)]));
async function warmPocket(ctx, voiceId) {
  if (!voiceId) return true;
  await launcher(ctx, '/tai/pocket/warm', { voiceId }, 60_000);
  for (let i = 0; i < 30; i++) {
    const r = await launcher(ctx, `/tai/pocket/readiness?voiceId=${encodeURIComponent(voiceId)}`);
    if (r.body?.state === 'ready') return true;
    await sleep(1000);
  }
  return false;
}
async function oneRoute(ctx, route, voiceId) {
  const before = await launcher(ctx, '/tai/speech/retained-stats');
  const start = await launcher(ctx, '/tai/speech/command', { cmd: 'start', voiceProcessing: true, playbackRoute: route, maxSeconds: 120 });
  if (!start.ok) return { error: `START_${start.status}` };
  await sleep(2500);
  const warm = await warmPocket(ctx, voiceId);
  for (const [i, text] of SENTENCES.entries()) {
    const utteranceId = `echo-${route}-${i}`;
    await launcher(ctx, '/tai/speech/command', voiceId ? { cmd: 'speakGenerated', utteranceId, text, voiceId, replyId: `echo-${route}`, whenNotReady: 'apple', firstAudioMs: 5000, final: i === SENTENCES.length - 1 } : { cmd: 'speak', utteranceId, text, replyId: `echo-${route}` });
    await sleep(1500 + text.split(' ').length * 450);
  }
  await launcher(ctx, '/tai/speech/command', { cmd: 'replyEnd', replyId: `echo-${route}` });
  await sleep(1500);
  const after = await launcher(ctx, '/tai/speech/retained-stats');
  await launcher(ctx, '/tai/speech/command', { cmd: 'stop' });
  await sleep(1500);
  const b = before.body?.bargeIn ?? {}, a = after.body?.bargeIn ?? {};
  const starts = diff(after.body?.playbackRoutes, before.body?.playbackRoutes), fb = diff(after.body?.generatedFallbacks, before.body?.generatedFallbacks);
  return { selfTriggers: sum(a, SELF) - sum(b, SELF), echoRejected: sum(a, ECHO) - sum(b, ECHO), vpEnabled: after.body?.voiceProcessing?.enabled === true, vpRequested: after.body?.voiceProcessing?.requested === true,
    // Older launchers have no per-route counts: fall back to the last route (the 1d6c528 behaviour).
    routeCounted: !!after.body?.playbackRoutes, routeUsed: after.body?.playbackRoute ?? null,
    generated: (starts.separate ?? 0) + (starts.listening ?? 0), onListening: starts.listening ?? 0,
    appleStoodIn: Object.values(fb).reduce((n, v) => n + Math.max(0, v), 0), refused: after.body?.routeRefused ?? null, warm };
}
export async function run(ctx) {
  const status = await launcher(ctx, '/tai/speech/retained-stats');
  if (status.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const ok = await ctx.ask(['Echo experiment (about 2 minutes).', 'End any TIA voice session first. TIA will speak 8 short test sentences aloud through your speakers while LocAI Voice listens with echo cancellation on.', 'Please stay silent until it finishes. Start? Type y (yes) or s (skip):'].join('\n'));
  if (!/^y/i.test(String(ok ?? '').trim())) return { status: 'not-run', code: 'OWNER_SKIPPED' };
  const pv = await pocketVoice(ctx);
  const voiceId = pv.voiceId ?? null;
  const runs = {};
  for (const route of ROUTES) runs[route] = await oneRoute(ctx, route, voiceId);
  const { separate, listening } = runs;
  if (separate.error || listening.error) return { status: 'fail', code: separate.error ?? listening.error };
  const usedListening = listening.routeCounted ? listening.onListening > 0 && listening.onListening === listening.generated : listening.routeUsed === 'listening';
  const metrics = { separate_selfTriggers: separate.selfTriggers, separate_echoRejected: separate.echoRejected, listening_selfTriggers: listening.selfTriggers, listening_echoRejected: listening.echoRejected,
    vpEnabled: separate.vpEnabled && listening.vpEnabled, vpRequested: separate.vpRequested && listening.vpRequested, listeningRouteUsed: usedListening, pocketVoice: !!voiceId,
    ...(listening.routeCounted ? { separate_generated: separate.generated, listening_generated: listening.generated, listening_onListening: listening.onListening, separate_appleStoodIn: separate.appleStoodIn, listening_appleStoodIn: listening.appleStoodIn, pocketWarm: separate.warm && listening.warm } : {}) };
  if (!metrics.vpEnabled) return { status: 'fail', code: 'VOICE_PROCESSING_NOT_ENABLED', metrics };
  // Inconclusive, never a pass: each route must have played generated speech, all of it on the route asked for.
  if (voiceId && listening.routeCounted && (separate.generated === 0 || listening.generated === 0)) return { status: 'fail', code: 'NO_GENERATED_SPEECH', metrics };
  if (!usedListening) {
    const why = listening.refused === 'voice-processing-off' ? 'LISTENING_REFUSED_VP_OFF' : listening.refused === 'listening-engine-stopped' ? 'LISTENING_REFUSED_ENGINE_STOPPED' : 'LISTENING_ROUTE_NOT_USED';
    return { status: 'fail', code: why, metrics };
  }
  const win = listening.selfTriggers < separate.selfTriggers;
  return { status: 'pass', code: win ? 'LISTENING_FEWER_SELF_TRIGGERS' : listening.selfTriggers === separate.selfTriggers ? 'NO_DIFFERENCE' : 'SEPARATE_FEWER_SELF_TRIGGERS', metrics };
}
