// Probe (v6.8.6.5 close, stage knowing-b): "Keep TAI ready while LocAI is open", measured on the owner's Mac by the running LocAI.
// Posts numbers and pass/fail only (house rule 1): no words, no memory content.
//
//   1. Cold start until each part reports ready. The probe cannot restart LocAI for you and does not force anything cold.
//      Start LocAI fresh (`npm run dev`), open it in the browser, then run the stage straight away: from its first look the
//      probe watches LocAI Senses, LocAI Voice, Qwen, Kyutai Pocket TTS with THE VOICE THE APP SELECTED (read from the launcher's keep-ready trace; it is not assumed to be Paul), and Apple's on-device model until
//      each reports ready, and records when. `launcherAgeAtStartMs` says how long LocAI had been up at the first look and
//      `coldStart` is false when everything was already ready (then the ready times are 0, not a cold measurement).
//   2. Which engine spoke the first reply. One short fixed word ("Ready.") is spoken through the real generated-speech path
//      with the Apple stand-in allowed. Pocket spoke it only if the launcher's receipt for that sentence says `spokenBy: pocket` and completed;
//      anything else fails the probe (expected: Pocket). It is audible once.
//   3. Memory with everything warm: the resident memory of the Pocket and Qwen workers and of the two helper apps, their sum,
//      and the system's free-memory percentage (`memory_pressure`). Reported, never gated.
// It never opens the microphone, starts a session, changes a consent or calls a cloud service. If LocAI is not open in a
// browser, nothing prepares TAI by itself. Checkpoint B: instead of waiting out the whole time, the probe stops within seconds with
// the specific reason the app's own trace gives: APP_NEVER_PREPARED (no trace: LocAI not open in a browser, or an older build),
// APP_SKIPPED_<WHY> (keep-ready decided to do nothing), APP_VOICE_NOT_POCKET (the app resolved Apple or no voice), APP_VOICE_NOT_INSTALLED,
// POCKET_WARM_FAILED (the launcher's warm attempt was refused for a reason a retry cannot fix). Readiness is never weakened: a pass still
// needs the app's voice READY and the first reply spoken by Pocket in that same voice, with the readiness and the speech receipt agreeing.
import { spawnSync } from 'node:child_process';
import { launcher, sleep as realSleep } from './launcher-client.mjs';

const mb = (kb) => Math.round(Number(kb) / 1024);
const SENTENCE = 'Ready.';
/** AppleModelModule's `availability` answers `{ state: 'available' | 'unavailable-…', detail, osBuild, … }`: it has no `available` flag. */
export const appleAvailable = (result) => result?.state === 'available';

/** A terminal reason from the app's own trace, or null while it may still be working. `elapsed` is ms since the first look. */
export function diagnose({ trace, lastPass, lastWarm, list, elapsed, graceMs = 10_000, noTraceMs = 20_000 }) {
  if (!trace) return elapsed >= noTraceMs ? { code: 'APP_NEVER_PREPARED' } : null;
  if (elapsed < graceMs) return null;
  if (trace.kind === 'skip' && ['off', 'no-target', 'mode-not-local'].includes(trace.why)) return { code: `APP_SKIPPED_${String(trace.why).toUpperCase().replace(/-/g, '_')}` };
  if (lastPass && !String(lastPass.voiceId ?? '').startsWith('pocket:')) return { code: 'APP_VOICE_NOT_POCKET' };
  if (lastPass && !list.some(v => v.id === lastPass.voiceId)) return { code: 'APP_VOICE_NOT_INSTALLED' };
  const permanent = ['no-manifest', 'bad-manifest', 'voice-unknown', 'voice-missing', 'not-installed', 'runtime'];
  if (lastPass && lastWarm && lastWarm.ok === false && lastWarm.voice === String(lastPass.voiceId).slice('pocket:'.length) && permanent.includes(lastWarm.code)) return { code: 'POCKET_WARM_FAILED' };
  return null;
}

export async function run(ctx, { maxWaitMs = 90_000, pollMs = 500, exec = ctx.exec ?? ((c, a) => spawnSync(c, a, { encoding: 'utf8', timeout: 10_000 })), sleep = ctx.sleep ?? realSleep, now = () => Date.now() } = {}) {
  const native0 = await launcher(ctx, '/tai/native/status');
  if (native0.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!native0.ok) return { status: 'fail', code: `HTTP_${native0.status || 'ERROR'}` };
  const voices = await launcher(ctx, '/tai/pocket/voices');
  if (!voices.ok || !voices.body?.ok) return { status: 'not-run', code: 'POCKET_NOT_SET_UP' };
  const list = (voices.body.voices ?? []).filter(v => v.installed);
  if (!list.length) return { status: 'not-run', code: 'NO_POCKET_VOICE_INSTALLED' };
  let voice = null;   // the voice the APP selected, learned from its trace (never assumed)
  const qwen0 = await launcher(ctx, '/tai/local/status');
  const qwenInstalled = !!(qwen0.body?.configured?.pythonExists && qwen0.body?.configured?.modelExists);

  const t0 = now();
  const parts = {
    senses: { expected: true }, voiceApp: { expected: true }, apple: { expected: true }, pocket: { expected: true }, qwen: { expected: qwenInstalled },
  };
  const look = async () => {
    const [n, q, ps] = await Promise.all([launcher(ctx, '/tai/native/status'), launcher(ctx, '/tai/local/status'), launcher(ctx, '/tai/pocket/status')]);
    const traces = Array.isArray(ps.body?.appTrace) ? ps.body.appTrace : [];
    const trace = traces[0] ?? null, lastPass = traces.find(t => t.kind === 'pass') ?? null, lastWarm = ps.body?.lastWarm ?? null;
    const selected = lastPass?.voiceId && list.find(v => v.id === lastPass.voiceId);
    if (selected) voice = selected;
    const p = voice ? await launcher(ctx, `/tai/pocket/readiness?voiceId=${encodeURIComponent(voice.id)}`) : { body: {} };
    const ready = { senses: n.body?.apps?.senses?.state === 'ready', voiceApp: n.body?.apps?.voice?.state === 'ready', qwen: q.body?.state === 'ready', pocket: p.body?.state === 'ready', apple: false };
    if (ready.senses) {   // availability only: no Apple session is opened and nothing is generated
      const a = await launcher(ctx, '/tai/native/invoke', { app: 'senses', module: 'appleModel', op: 'availability', args: {}, deadlineMs: 5000 });
      ready.apple = a.ok && appleAvailable(a.body?.result);
    }
    return { ready, native: n.body, qwen: q.body, pocketStatus: ps.body, trace, lastPass, lastWarm };
  };
  let first = true, atFirstLook = 0, snap, early = null;
  for (;;) {
    snap = await look();
    early = diagnose({ trace: snap.trace, lastPass: snap.lastPass, lastWarm: snap.lastWarm, list, elapsed: now() - t0 });
    if (early) break;
    for (const [k, p] of Object.entries(parts)) if (p.expected && p.ms === undefined && snap.ready[k]) { p.ms = first ? 0 : now() - t0; if (first) atFirstLook++; }
    first = false;
    const pending = Object.entries(parts).filter(([, p]) => p.expected && p.ms === undefined);
    if (!pending.length || now() - t0 >= maxWaitMs) break;
    await sleep(pollMs);
  }
  const expected = Object.values(parts).filter(p => p.expected), readyParts = expected.filter(p => p.ms !== undefined);
  const allReady = readyParts.length === expected.length;
  const metrics = {
    launcherAgeAtStartMs: typeof native0.body?.startedAt === 'number' ? Math.max(0, t0 - native0.body.startedAt) : undefined,
    coldStart: atFirstLook < expected.length,
    partsExpected: expected.length, partsReady: readyParts.length, partsReadyAtFirstLook: atFirstLook,
    sensesReadyMs: parts.senses.ms, voiceAppReadyMs: parts.voiceApp.ms, pocketReadyMs: parts.pocket.ms, appleReadyMs: parts.apple.ms, qwenReadyMs: parts.qwen.ms,
    allReadyMs: allReady ? Math.max(...expected.map(p => p.ms)) : undefined,
    qwenColdStartMs: typeof snap.qwen?.coldStartMs === 'number' ? snap.qwen.coldStartMs : undefined,
  };
  // What the app itself selected and did (booleans and counts only; the reason is the result code).
  const w = snap.pocketStatus?.worker, vid = voice ? voice.id.slice('pocket:'.length) : null;
  Object.assign(metrics, {
    appTraceSeen: !!snap.trace, appPrepared: !!snap.lastPass?.prepared, appVoiceIsPocket: String(snap.lastPass?.voiceId ?? '').startsWith('pocket:'),
    appVoiceSaved: snap.lastPass?.voiceSource === 'saved', appVoiceFromDefault: ['manifest-default', 'first-installed'].includes(snap.lastPass?.voiceSource), appVoiceSystemDefault: snap.lastPass?.voiceSource === 'system-default',
    appRosterLoaded: snap.lastPass?.rosterLoaded === true || snap.trace?.rosterLoaded === true, appKeepReadyOn: snap.trace?.keepReadyOn === true,
    appVoiceIsPaul: voice?.id === 'pocket:paul', warmAttempted: !!snap.lastWarm, warmOk: snap.lastWarm?.ok === true,
    workerModelLoaded: w?.modelLoaded === true, selectedVoiceLoaded: !!vid && Array.isArray(w?.voices) && w.voices.includes(vid), workerCrashed: !!snap.pocketStatus?.crash,
    ...(typeof snap.pocketStatus?.crash?.count === 'number' ? { workerCrashCount: snap.pocketStatus.crash.count } : {}),
  });

  // 2. Which engine spoke the first reply (only meaningful once LocAI Voice is up).
  let reply = null;
  if (parts.voiceApp.ms !== undefined && voice && !early && parts.pocket.ms !== undefined) {
    const before = await launcher(ctx, '/tai/pocket/status');
    const seen = new Set((before.body?.receipts ?? []).map(r => r.id));
    const utteranceId = `probe-ready-${now().toString(36)}`;
    await launcher(ctx, '/tai/speech/command', { cmd: 'speakGenerated', utteranceId, replyId: utteranceId, final: true, text: SENTENCE, voiceId: voice.id, whenNotReady: 'apple', firstAudioMs: 1500 });
    const end = now() + 20_000;
    while (now() < end) {
      const s = await launcher(ctx, '/tai/pocket/status');
      const rec = (s.body?.receipts ?? []).find(r => r.utteranceId === utteranceId && !seen.has(r.id));
      if (rec && rec.outcome !== 'queued' && rec.outcome !== 'running') { reply = rec; break; }
      await sleep(250);
    }
    metrics.firstReplySpokenByPocket = !!(reply && reply.spokenBy === 'pocket' && reply.outcome === 'completed' && reply.voice === voice.id.slice('pocket:'.length));
    metrics.receiptVoiceMatchesReadiness = !!(reply && reply.voice === voice.id.slice('pocket:'.length));   // the launcher's own receipt field: pocket · apple · text-only
    metrics.firstReplySpokenByApple = !!(reply && reply.spokenBy === 'apple');
    if (reply && typeof reply.warmAtEnqueue === 'boolean') metrics.firstReplyPocketWasWarm = reply.warmAtEnqueue;
    if (reply && typeof reply.ttfaMs === 'number') metrics.firstReplyFirstAudioMs = reply.ttfaMs;
  }

  // 3. Memory with everything warm (resident memory; reported, never gated).
  const rss = (pid) => { if (!Number.isInteger(pid)) return undefined; const r = exec('ps', ['-o', 'rss=', '-p', String(pid)]); const n = Number(String(r?.stdout ?? '').trim()); return Number.isFinite(n) && n > 0 ? mb(n) : undefined; };
  const pocketStatus = await launcher(ctx, '/tai/pocket/status');
  const pocketRss = typeof pocketStatus.body?.worker?.rssMb === 'number' ? Math.round(pocketStatus.body.worker.rssMb) : undefined;
  const apps = snap.native?.apps ?? {};
  Object.assign(metrics, { pocketRssMb: pocketRss, qwenRssMb: rss(snap.qwen?.pid), sensesRssMb: rss(apps.senses?.pid), voiceRssMb: rss(apps.voice?.pid) });
  const sum = [metrics.pocketRssMb, metrics.qwenRssMb, metrics.sensesRssMb, metrics.voiceRssMb].filter(x => typeof x === 'number');
  if (sum.length) metrics.totalWarmRssMb = sum.reduce((a, b) => a + b, 0);
  const mp = /free percentage:\s*(\d{1,3})%/i.exec(String(exec('memory_pressure', ['-Q'])?.stdout ?? ''));
  if (mp) metrics.systemFreePercent = Number(mp[1]);
  for (const k of Object.keys(metrics)) if (metrics[k] === undefined) delete metrics[k];
  // v6.8.6.6: a receipt keeps the first 24 metrics only. ready-a lost the first-reply facts behind the readiness list, so the
  // verdict's own facts come first.
  if (reply === null && metrics.firstReplySpokenByPocket === false) metrics.firstReplyNoReceipt = true;
  if (reply?.fallbackReason) metrics[`firstReplyFallback_${String(reply.fallbackReason).replace(/[^a-zA-Z0-9]/g, '_').slice(0, 24)}`] = true;
  if (reply?.slowPhase) metrics[`firstReplySlowWhile_${reply.slowPhase === 'waiting-for-worker' ? 'waiting' : 'synthesizing'}`] = true;
  const FIRST = /^(firstReply|receiptVoice|coldStart|partsReady$|partsExpected|appPrepared|appVoiceIsPocket|warmOk|workerModelLoaded|selectedVoiceLoaded)/;
  const ordered = Object.fromEntries([...Object.entries(metrics).filter(([k]) => FIRST.test(k)), ...Object.entries(metrics).filter(([k]) => !FIRST.test(k))]);
  for (const k of Object.keys(metrics)) delete metrics[k];
  Object.assign(metrics, ordered);

  if (early) return { status: 'fail', code: early.code, metrics };
  if (!allReady) return { status: 'fail', code: 'PARTS_NOT_READY', metrics };
  if (parts.voiceApp.ms !== undefined && !metrics.firstReplySpokenByPocket) return { status: 'fail', code: 'FIRST_REPLY_NOT_POCKET', metrics };
  return { status: 'pass', code: metrics.coldStart ? 'OK' : 'OK_ALREADY_WARM', metrics };
}
