// v6.8.7.3 pickup-a (D9): how fast TAI goes quiet when Ty talks over him, under each interruption setting
// (`conversational`, `immediate`; src/utils/tai/interruptionPolicy.ts). For each setting, with Ty's OK: LocAI Voice gets
// the setting, starts listening, and TAI reads a fixed paragraph aloud as one reply; Ty says "TIA, wait" over it. From
// LocAI Voice's own events (the stream the app reads; nothing Ty says is kept):
//   voiceToSilenceMs  his voice's onset as LocAI Voice's energy gate saw it (bargeIn.voiceOnsetAt) → the sentence stopped
//                     (ttsEnded.at), both on the Mac's clock
//   detectMs          onset → the interruption was confirmed (bargeIn.detectedAt)
//   stopLatencyMs     confirmed → the synthesizer reported the stop (LocAI Voice's own measure)
// "TIA, wait" names her (TIA since Ty's 11-22 ruling; BargeIn.swift addressNames), so it stops her at once under both settings (a short "mm-hm" would not under conversational;
// the D9 test matrix covers that). Without Ty (--no-ask) it is NOT RUN.
//
// Checkpoint B receipt (c34e6835: CONVERSATIONAL_NOT_STOPPED, immediate stopped): the receipt could not say why. Two
// things in the code fit it and neither is proven: the recognizer wrote his words as something that does not name TAI
// (then conversational only pauses at the sentence end and resumes, while immediate stops), or it wrote exactly
// "TAI wait" after the paragraph's own second sentence had said those words (then LocAI Voice takes it for TAI's echo
// under either setting). So:
//   - the paragraph no longer says the words Ty is asked to say (the echo trap was the probe's own);
//   - each round reports what LocAI Voice decided about what it heard, from its own interruptionDecision, yield,
//     yieldEnded and echoSuppressed events: counts, flags and decision codes only, never a word;
//   - a round that did not stop is coded by that decision (..._NOT_STOPPED_YIELDED, ..._ECHO, ..._NO_DECISION, ...).
// No LocAI Voice behaviour or threshold is changed here.
import { launcher, sleep } from './launcher-client.mjs';
import { speechEvents } from './pickup-lib.mjs';

export const POLICIES = Object.freeze(['conversational', 'immediate']);
export const PARAGRAPH = [
  'This is a barge-in timing test, and I will keep talking until you interrupt me.',
  'Whenever you are ready, say the two words on your screen, in your normal speaking voice.',
  'I am reading a fixed paragraph so that every run hears the same words.',
  'The probe measures the time from your voice to my silence, and nothing you say is kept.',
  'If you have not interrupted me yet, now would be a good moment to do it.',
  'This is the last sentence of the test paragraph.',
];
const WAIT_MS = 45_000;

/** One setting's numbers from the events of its reply. Pure: tested on Linux. */
export function timing(events, replyId) {
  const barge = events.find(e => e.type === 'bargeIn' && e.replyId === replyId && e.cause !== 'yield-expired');
  if (!barge) return { stopped: false, confirmed: false };
  const ended = events.find(e => e.type === 'ttsEnded' && e.completed === false && String(e.utteranceId ?? '').startsWith(`${replyId}-`) && Number(e.at) >= Number(barge.at ?? 0));
  const onset = Number(barge.voiceOnsetAt), detected = Number(barge.detectedAt), silent = Number(ended?.at);
  return { stopped: !!ended, confirmed: true, onsetReported: Number.isFinite(onset),
    voiceToSilenceMs: Number.isFinite(onset) && Number.isFinite(silent) ? Math.max(0, silent - onset) : NaN,
    detectMs: Number.isFinite(onset) && Number.isFinite(detected) ? Math.max(0, detected - onset) : NaN,
    stopLatencyMs: Number.isFinite(Number(ended?.stopLatencyMs)) ? Number(ended.stopLatencyMs) : NaN,
    betweenSentences: barge.betweenSentences === true };
}

/** The interruption decisions LocAI Voice reports (interruptionDecision in BargeIn.swift), as receipt names. */
const DECISIONS = Object.freeze({ echo: 'Echo', 'too-few-words': 'TooFewWords', 'energy-not-qualified': 'EnergyNotQualified', 'energy-expired': 'EnergyExpired',
  'yield-unattributed': 'Yield', 'interrupt-speech': 'Interrupt', 'interrupt-stop': 'Interrupt' });

/** What LocAI Voice decided about what it heard over one reply, from its own events. Counts, flags and codes only (a
 *  decision carries a word COUNT, never the words). Pure: tested on Linux. */
export function decisionFacts(events, replyId, policy) {
  const d = events.filter(e => e.type === 'interruptionDecision' && e.replyId === replyId);
  const facts = { decisions: d.length, decidedEcho: 0, decidedTooFewWords: 0, decidedEnergyNotQualified: 0, decidedEnergyExpired: 0, decidedYield: 0, decidedInterrupt: 0, decidedOther: 0 };
  for (const e of d) facts[`decided${DECISIONS[e.decision] ?? 'Other'}`]++;
  const yieldEnds = events.filter(e => e.type === 'yieldEnded' && e.replyId === replyId);
  const words = d.map(e => Number(e.wordCount)).filter(Number.isFinite);
  return { ...facts,
    recognitionLed: d.filter(e => /^recognition-/.test(String(e.basis ?? ''))).length,   // the words carried it: the energy gate had refused
    energyQualified: d.some(e => Number(e.energyAgeMs) >= 0),
    maxWords: words.length ? Math.max(...words) : 0,
    policyApplied: d.length ? d.every(e => e.policy === policy) : true,
    yields: events.filter(e => e.type === 'yield' && e.replyId === replyId).length,
    yieldResumed: yieldEnds.filter(e => e.outcome === 'resumed').length,
    yieldExpired: yieldEnds.filter(e => e.outcome === 'expired').length,
    turnsDropped: events.filter(e => e.type === 'echoSuppressed' && e.reason === 'playback-turn-without-confirmed-interruption').length,
    echoTurns: events.filter(e => e.type === 'echoSuppressed' && !e.reason).length };
}

/** Why a round did not stop, as a code: the interruption was confirmed but no sentence was cut; TAI only paused; or
 *  the last kind of thing LocAI Voice decided. Pure. */
export function notStoppedCode(t, f) {
  if (t.confirmed) return 'CONFIRMED_NO_SILENCE';
  if (!f.policyApplied) return 'OTHER_POLICY';
  if (f.yieldExpired) return 'YIELD_EXPIRED';
  if (f.yields || f.decidedYield) return 'YIELDED';
  if (!f.decisions) return f.echoTurns ? 'ECHO' : 'NO_DECISION';
  if (f.decidedInterrupt) return 'ACCEPTED_NO_BARGE_IN';
  return f.decidedEcho ? 'ECHO' : f.decidedEnergyNotQualified ? 'ENERGY_NOT_QUALIFIED' : f.decidedEnergyExpired ? 'ENERGY_EXPIRED'
    : f.decidedTooFewWords ? 'TOO_FEW_WORDS' : 'OTHER_DECISION';
}

async function oneSetting(ctx, policy, events) {
  const set = await launcher(ctx, '/tai/speech/command', { cmd: 'interruptionPolicy', policy });
  if (!set.ok || set.body?.forwarded === false) return { error: 'POLICY_NOT_APPLIED' };
  const start = await launcher(ctx, '/tai/speech/command', { cmd: 'start', maxSeconds: 90 });
  if (!start.ok) return { error: `START_${start.status || 'FAILED'}` };
  try {
    await sleep(ctx.settleMs ?? 2000);
    const go = await ctx.ask(`Setting "${policy}". Press Enter, and when TIA starts reading, say "TIA, wait" in your normal voice (type s to skip):`);
    if (/^s/i.test(String(go ?? '').trim())) return { skipped: true };
    const replyId = `probe-bargein-${policy}-${Date.now()}`;
    const from = events.length;
    const mine = () => events.slice(from);
    const deadline = Date.now() + WAIT_MS;
    for (const [i, text] of PARAGRAPH.entries()) {
      const utteranceId = `${replyId}-s${i + 1}`;
      await launcher(ctx, '/tai/speech/command', { cmd: 'speak', utteranceId, text, replyId, ...(i === PARAGRAPH.length - 1 ? { final: true } : {}) });
      while (Date.now() < deadline && !mine().some(e => e.type === 'ttsEnded' && e.utteranceId === utteranceId)) await sleep(20);
      if (mine().some(e => e.type === 'bargeIn' && e.replyId === replyId)) break;
    }
    await launcher(ctx, '/tai/speech/command', { cmd: 'replyEnd', replyId });
    await sleep(300);
    return { ...timing(mine(), replyId), facts: decisionFacts(mine(), replyId, policy) };
  } finally { await launcher(ctx, '/tai/speech/command', { cmd: 'stop' }); await sleep(ctx.settleMs ? 50 : 800); }
}

export async function run(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const status = await launcher(ctx, '/tai/speech/status');
  if (status.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (status.body?.path === 'legacy') return { status: 'not-run', code: 'LEGACY_VOICE_PATH' };
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const ok = await ctx.ask(['Barge-in timing (about 2 minutes, two rounds).', 'End any TIA voice session in LocAI first. In each round TIA reads a fixed paragraph aloud; say "TIA, wait" over her.', 'Start? Type y (yes) or s (skip):'].join('\n'));
  if (!/^y/i.test(String(ok ?? '').trim())) return { status: 'not-run', code: 'OWNER_SKIPPED' };
  // LocAI Voice is started the way a session starts it (launch; the first run after a change builds it once).
  let launched = await launcher(ctx, '/tai/speech/launch', {});
  for (let waited = 0; launched.ok && launched.body?.building === true; waited += 2000) {
    if (waited > 240_000) return { status: 'fail', code: 'VOICE_BUILD_TIMEOUT' };
    await sleep(2000);
    launched = await launcher(ctx, '/tai/speech/launch', {});
  }
  if (!launched.ok) return { status: 'fail', code: `VOICE_LAUNCH_HTTP_${launched.status || 0}`, detail: { error: String(launched.body?.error ?? '').slice(0, 200) } };
  const events = [];
  let ready = false;
  // Only scalar facts of the events this probe reads are kept (never a partial's or final's words).
  const KEPT = ['bargeIn', 'ttsEnded', 'ttsStarted', 'yield', 'yieldEnded', 'interruptionDecision', 'echoSuppressed'];
  const stream = await speechEvents(ctx, e => { if (e?.type === 'ready') ready = true; if (KEPT.includes(e?.type)) events.push({ type: e.type, at: e.at, replyId: e.replyId, utteranceId: e.utteranceId, completed: e.completed, cause: e.cause, voiceOnsetAt: e.voiceOnsetAt, detectedAt: e.detectedAt, stopLatencyMs: e.stopLatencyMs, betweenSentences: e.betweenSentences,
    decision: e.decision, accepted: e.accepted, policy: e.policy, wordCount: e.wordCount, energyAgeMs: e.energyAgeMs, basis: e.basis, outcome: e.outcome, reason: e.reason }); });
  if (!stream.ok) return stream.notRunning ? { status: 'not-run', code: 'LOCAI_NOT_RUNNING' } : stream.status === 409 ? { status: 'not-run', code: 'SPEECH_STREAM_BUSY' } : { status: 'fail', code: `EVENTS_HTTP_${stream.status}` };
  await launcher(ctx, '/tai/speech/command', { cmd: 'hello' });
  for (let i = 0; i < 150 && !ready; i++) await sleep(100);
  if (!ready) { await stream.close(); return { status: 'fail', code: 'VOICE_NOT_READY' }; }
  const metrics = {}, failures = [];
  try {
    for (const policy of POLICIES) {
      ctx.event?.(`round ${policy}`);
      const r = await oneSetting(ctx, policy, events);
      if (r.skipped) { metrics[`${policy}_ran`] = false; continue; }
      if (r.error) { failures.push(`${policy.toUpperCase()}_${r.error}`); continue; }
      metrics[`${policy}_ran`] = true; metrics[`${policy}_stopped`] = r.stopped;
      for (const [k, v] of Object.entries(r.facts)) metrics[`${policy}_${k}`] = v;
      if (!r.stopped) { failures.push(`${policy.toUpperCase()}_NOT_STOPPED_${notStoppedCode(r, r.facts)}`); continue; }
      metrics[`${policy}_onsetReported`] = r.onsetReported;
      for (const k of ['voiceToSilenceMs', 'detectMs', 'stopLatencyMs']) if (Number.isFinite(r[k])) metrics[`${policy}_${k}`] = r[k];
      metrics[`${policy}_betweenSentences`] = r.betweenSentences;
      if (!r.onsetReported) failures.push(`${policy.toUpperCase()}_ONSET_NOT_REPORTED`);   // a LocAI Voice from before v6.8.7.3
    }
  } finally { await stream.close(); await launcher(ctx, '/tai/speech/command', { cmd: 'interruptionPolicy', policy: 'conversational' }); }
  if (failures.length) return { status: 'fail', code: failures[0], metrics, detail: { failures: failures.join(' ') } };
  if (!POLICIES.every(p => metrics[`${p}_ran`])) return { status: 'not-run', code: 'OWNER_SKIPPED_A_ROUND', metrics };
  return { status: 'pass', code: 'MEASURED', metrics };
}
