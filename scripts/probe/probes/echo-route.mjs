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
async function oneRoute(ctx, route, voiceId) {
  const before = await launcher(ctx, '/tai/speech/retained-stats');
  const start = await launcher(ctx, '/tai/speech/command', { cmd: 'start', voiceProcessing: true, playbackRoute: route, maxSeconds: 120 });
  if (!start.ok) return { error: `START_${start.status}` };
  await sleep(2500);
  for (const [i, text] of SENTENCES.entries()) {
    const utteranceId = `echo-${route}-${i}`;
    await launcher(ctx, '/tai/speech/command', voiceId ? { cmd: 'speakGenerated', utteranceId, text, voiceId, replyId: `echo-${route}`, whenNotReady: 'apple', final: i === SENTENCES.length - 1 } : { cmd: 'speak', utteranceId, text, replyId: `echo-${route}` });
    await sleep(1500 + text.split(' ').length * 450);
  }
  await launcher(ctx, '/tai/speech/command', { cmd: 'replyEnd', replyId: `echo-${route}` });
  await sleep(1500);
  const after = await launcher(ctx, '/tai/speech/retained-stats');
  await launcher(ctx, '/tai/speech/command', { cmd: 'stop' });
  await sleep(1500);
  const b = before.body?.bargeIn ?? {}, a = after.body?.bargeIn ?? {};
  return { selfTriggers: sum(a, SELF) - sum(b, SELF), echoRejected: sum(a, ECHO) - sum(b, ECHO), vpEnabled: after.body?.voiceProcessing?.enabled === true, vpRequested: after.body?.voiceProcessing?.requested === true, routeUsed: after.body?.playbackRoute ?? null };
}
export async function run(ctx) {
  const status = await launcher(ctx, '/tai/speech/retained-stats');
  if (status.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const ok = await ctx.ask(['Echo experiment (about 2 minutes).', 'End any TAI voice session first. TAI will speak 8 short test sentences aloud through your speakers while LocAI Voice listens with echo cancellation on.', 'Please stay silent until it finishes. Start? Type y (yes) or s (skip):'].join('\n'));
  if (!/^y/i.test(String(ok ?? '').trim())) return { status: 'not-run', code: 'OWNER_SKIPPED' };
  const pv = await pocketVoice(ctx);
  const voiceId = pv.voiceId ?? null;
  const separate = await oneRoute(ctx, 'separate', voiceId);
  const listening = await oneRoute(ctx, 'listening', voiceId);
  if (separate.error || listening.error) return { status: 'fail', code: separate.error ?? listening.error };
  const metrics = { separate_selfTriggers: separate.selfTriggers, separate_echoRejected: separate.echoRejected, listening_selfTriggers: listening.selfTriggers, listening_echoRejected: listening.echoRejected,
    vpEnabled: separate.vpEnabled && listening.vpEnabled, vpRequested: separate.vpRequested && listening.vpRequested, listeningRouteUsed: listening.routeUsed === 'listening', pocketVoice: !!voiceId };
  if (!metrics.vpEnabled) return { status: 'fail', code: 'VOICE_PROCESSING_NOT_ENABLED', metrics };
  if (!metrics.listeningRouteUsed) return { status: 'fail', code: 'LISTENING_ROUTE_NOT_USED', metrics };
  const win = listening.selfTriggers < separate.selfTriggers;
  return { status: 'pass', code: win ? 'LISTENING_FEWER_SELF_TRIGGERS' : listening.selfTriggers === separate.selfTriggers ? 'NO_DIFFERENCE' : 'SEPARATE_FEWER_SELF_TRIGGERS', metrics };
}
