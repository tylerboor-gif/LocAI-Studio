// ── acceptance.ts (v6.8.5) — Test Lab Acceptance checks and the exportable report ──
//
// One smoke check per native capability, each runnable alone and non-destructive by default. Milestones add their
// checks here; the Mac loop a check belongs to is recorded so the owner runs only that loop's checks.
// The report holds statuses, timings, versions and the environment fingerprint. It never holds personal content:
// no transcripts, calendar titles or screen text; checks record counts and hashes instead.
import { APP_VERSION } from '../../types';
import { nativeCapabilities, nativeConsent, nativeConsentGrant, nativeInvoke, nativeSmokeRestart, nativeStatus, speechPath, speechRetainedStats, NativeCallError, type NativeStatus } from './nativeClient';
import { smokeCalendarPreview, smokeCalendarRead, smokeLanguage, smokeScreen, smokeSpotlight, smokeVision, type SmokeOutcome } from './senses/smoke';
import { CAMERA_SMOKE_PURPOSE, TAI_CAMERA_USE } from './cameraPolicy';
import { memoryPut, memoryRemove, memorySearch } from './memory/client';
import { recallFor } from './memory/withMemory';
import { createQwenResponder } from './qwenResponder';
import { loadLab } from '../governor/store';
import { APPLE_CANDIDATE_ID, appleBuildOf, appleRunNeedsRegrade } from '../governor/protocol';
import { currentAppleBuild } from './appleBuild';
import { backgroundStatus } from './ambient/background';
import { PERF_MODES, baselineFor, comparePerf, perfRuns } from './perf/baselines';
/** Plain words for LocAI Voice's ambient rejection categories (Ambient.swift rejectionReason). */
const AMBIENT_REJECTION_WORDS: Record<string, string> = {
  'no-wake-word': 'had no wake phrase', 'greeting-then-other': 'began with a greeting and another word', 'greeting-then-ty': 'began "Hey Ty" (your name)', 'ty-first': 'began with your name "Ty"',
  'tai-not-standalone': 'began with TAI but ran straight on (no pause or comma)', 'greeting-then-tai-unmatched': 'began with a greeting and TAI that is not one of your wake phrases',
  'spelled-letters': 'spelled T-A-I as letters', 'fused-greeting': 'ran "Hey" and TAI into one word', 'tai-or-ty-later': 'had TAI or Ty later in the utterance, not at its start', empty: 'were empty',
};
import { runSyntheticStall, getStallSnapshot, startStallMonitor } from '../perf/stallMonitor';
import { appleDecide } from './router/router';
import { validateTypedRoute } from './router/intents';
import { personaFor } from './persona';
import { BRAIN_MANIFESTS } from './brains/manifests';
import { telemetryTurns, fetchTelemetryExport, flushTelemetry, benchRuns } from './telemetry/client';
import { lastLookSummary, qwenVisionStatus, runVisionCheck, type LookSource } from './senses/look';

export type CheckStatus = 'not-run' | 'running' | 'pass' | 'fail' | 'needs-owner' | 'not-applicable';
export type MacLoop = 'A' | 'B' | 'C' | 'Final' | 'Vision';
export interface CheckOutcome { status: Exclude<CheckStatus, 'not-run' | 'running'>; detail: string; metrics?: Record<string, number | string | boolean | null>; ownerQuestion?: string; view?: SmokeOutcome['view'] }
/** `manual`: runs only from its own button (it captures something), never from "Run this loop's checks". */
export interface AcceptanceCheck { id: string; capability: string; loop: MacLoop; title: string; passMeans: string; manual?: string; run: () => Promise<CheckOutcome> }
/** `view` is shown on screen only; buildAcceptanceReport never copies it. */
export interface CheckRecord { id: string; capability: string; loop: MacLoop; status: CheckStatus; detail: string; metrics?: CheckOutcome['metrics']; ownerQuestion?: string; ownerAnswer?: 'yes' | 'no'; ms?: number; at?: string; view?: SmokeOutcome['view'] }

const FIXED_SENTENCE = 'This is TAI, speaking through LocAI Voice on this Mac.';
const LONG_SENTENCE = 'This is a longer sentence so that you can interrupt TAI in the middle of it. Keep listening, and the speech should stop the moment LocAI sends interrupt.';

const micState = (s: NativeStatus): string => {
  const voice = s.apps.voice.manifest?.find(m => m.id === 'voice');
  const p = voice?.permission as { microphone?: string } | undefined;
  return p?.microphone ?? 'Unknown';
};

export const ACCEPTANCE_CHECKS: AcceptanceCheck[] = [
  {
    id: 'broker-supervision', capability: 'Broker supervision', loop: 'A', title: 'Both apps answer; a killed LocAI Senses comes back',
    passMeans: 'Both answer hello and capabilities; Senses restarts within backoff; receipts written',
    async run() {
      const caps = await nativeCapabilities(true);
      const down = (['voice', 'senses'] as const).filter(a => caps.apps[a]?.state !== 'ready');
      if (down.length) return { status: 'fail', detail: `Not running: ${down.map(a => `${a} (${caps.apps[a]?.lastError ?? caps.apps[a]?.state})`).join(', ')}` };
      const ping = await Promise.all((['voice', 'senses'] as const).map(a => nativeInvoke(a, 'system', 'ping', {}, { deadlineMs: 3000 })));
      const restart = await nativeSmokeRestart('senses');
      return { status: restart.ok && ping.every(p => p.receipt?.resultClass === 'ok') ? 'pass' : 'fail', detail: `Both apps answered; Senses restarted in ${restart.restartedInMs} ms.`, metrics: { voicePingMs: ping[0].receipt.ms, sensesPingMs: ping[1].receipt.ms, restartMs: restart.restartedInMs, receipts: ping.length } };
    },
  },
  {
    id: 'voice-identity', capability: 'Voice', loop: 'A', title: 'The microphone belongs to LocAI Voice, not Terminal',
    passMeans: 'LocAI Voice holds the microphone permission under its own identity; System Settings lists LocAI Voice',
    async run() {
      const s = await nativeStatus();
      if (s.apps.voice.state !== 'ready') await nativeInvoke('voice', 'system', 'ping', {}, { deadlineMs: 15000 });
      const after = await nativeStatus();
      const mic = micState(after), bundle = after.apps.voice.hello?.build?.bundle ?? 'Unknown';
      const signing = after.lastBuild?.signing?.identity ?? 'Unknown';
      if (mic === 'granted') return { status: 'needs-owner', detail: `LocAI Voice (${bundle}) holds the microphone permission. Signing: ${signing}.`, metrics: { microphone: mic, bundle, signing }, ownerQuestion: 'Open System Settings → Privacy & Security → Microphone. Is "LocAI Voice" listed and switched on?' };
      if (mic === 'not-requested') return { status: 'needs-owner', detail: 'macOS has not asked yet. Start a Local Apple voice session once; macOS should ask about "LocAI Voice". Then run this check again.', metrics: { microphone: mic, bundle, signing } };
      return { status: 'fail', detail: `Microphone permission for LocAI Voice is ${mic}.`, metrics: { microphone: mic, bundle, signing } };
    },
  },
  {
    id: 'voice-speak', capability: 'Voice', loop: 'A', title: 'TAI speaks a fixed sentence through LocAI Voice',
    passMeans: 'Speech heard',
    async run() {
      const r = await nativeInvoke('voice', 'voice', 'speak', { utteranceId: `smoke-${Date.now()}`, text: FIXED_SENTENCE }, { deadlineMs: 5000 });
      return { status: 'needs-owner', detail: 'LocAI Voice accepted the sentence.', metrics: { acceptMs: r.receipt.ms }, ownerQuestion: `Did you hear: “${FIXED_SENTENCE}”?` };
    },
  },
  {
    id: 'voice-interrupt', capability: 'Voice', loop: 'A', title: 'Interrupting stops speech at once',
    passMeans: 'Interrupt stops audio within one frame',
    async run() {
      await nativeInvoke('voice', 'voice', 'speak', { utteranceId: `smoke-int-${Date.now()}`, text: LONG_SENTENCE }, { deadlineMs: 5000 });
      await new Promise(r => setTimeout(r, 1500));
      const r = await nativeInvoke<{ wasSpeaking?: boolean }>('voice', 'voice', 'interrupt', { cause: 'stop-control' }, { deadlineMs: 3000 });
      return { status: r.result.wasSpeaking ? 'needs-owner' : 'fail', detail: r.result.wasSpeaking ? `Interrupt acknowledged in ${r.receipt.ms} ms while speaking.` : 'LocAI Voice was not speaking when interrupt arrived.', metrics: { interruptMs: r.receipt.ms, roundTripMs: r.receipt.roundTripMs ?? null }, ownerQuestion: 'Did the speech stop immediately, mid-sentence?' };
    },
  },
  {
    id: 'stall-monitor', capability: 'Stall monitor', loop: 'A', title: 'A deliberate 300 ms stall raises the badge with attribution',
    passMeans: 'Badge appears with attribution',
    async run() {
      startStallMonitor();
      const { observedBy, stall } = await runSyntheticStall(300);
      const badge = getStallSnapshot().badge;
      return { status: badge && stall.durationMs >= 250 ? 'pass' : 'fail', detail: `Recorded ${stall.durationMs} ms by ${observedBy}; attribution: ${stall.attribution}.`, metrics: { stallMs: stall.durationMs, observedBy, browserObserved: observedBy !== 'synthetic-measured' } };
    },
  },
  {
    id: 'apple-model', capability: 'Apple model', loop: 'B', title: "Apple's on-device model is Ready, decides, streams and cancels",
    passMeans: 'Ready; schema-valid typed decision; tokens stream; cancel confirmed',
    async run(): Promise<CheckOutcome> {
      const ready = await nativeInvoke<{ state: string; detail: string; osBuild?: string }>('senses', 'appleModel', 'availability', {}, { deadlineMs: 15000 });
      if (ready.result.state !== 'available') return { status: 'fail', detail: `Apple's model is not ready: ${ready.result.state} (${ready.result.detail}).`, metrics: { readiness: ready.result.state } };
      const decision = await appleDecide(DECISION_INPUT);
      const typed = validateTypedRoute(decision.values);
      if (!typed.ok) return { status: 'fail', detail: `The typed decision did not match the schema: ${typed.problems.join('; ')}.`, metrics: { readiness: 'available', decideMs: decision.ms } };
      const sessionId = `acceptance-${Date.now().toString(36)}`;
      await nativeInvoke('senses', 'appleModel', 'open', { sessionId, instructions: personaFor(BRAIN_MANIFESTS['apple-intelligence'], '').text }, { deadlineMs: 15000 });
      try {
        let chunks = 0; let firstMs = null as number | null; const t0 = Date.now();
        const streamed = await nativeInvoke<{ text: string; ttftMs: number | null; totalMs: number }>('senses', 'appleModel', 'respond', { sessionId, prompt: STREAM_PROMPT }, { deadlineMs: 60000, onChunk: () => { chunks++; firstMs ??= Date.now() - t0; } });
        // Cancel: a longer answer, stopped as soon as its first words arrive.
        const ac = new AbortController(); let cancelChunks = 0, cancelled = false, finishedFirst = false;
        try { await nativeInvoke('senses', 'appleModel', 'respond', { sessionId, prompt: CANCEL_PROMPT }, { deadlineMs: 60000, signal: ac.signal, onChunk: () => { if (++cancelChunks === 1) ac.abort(); } }); finishedFirst = true; }
        catch (e) { cancelled = (e as { code?: string }).code === 'cancelled'; }
        const metrics = { readiness: 'available', osBuild: ready.result.osBuild ?? null, decideMs: decision.ms, intent: typed.value.intent, chunks, firstChunkMs: firstMs, ttftMs: streamed.result.ttftMs, totalMs: streamed.result.totalMs, cancelConfirmed: cancelled };
        if (chunks < 2) return { status: 'fail', detail: `The answer arrived in ${chunks} piece(s) instead of streaming.`, metrics };
        if (!cancelled) return { status: 'fail', detail: finishedFirst ? 'The longer answer finished before the cancel took effect.' : 'The cancel did not report as cancelled.', metrics };
        return { status: 'pass', detail: `Ready on macOS ${ready.result.osBuild ?? 'Unknown'}; typed decision "${typed.value.intent}" in ${decision.ms} ms; ${chunks} streamed pieces, first after ${firstMs} ms; cancel confirmed.`, metrics };
      } finally { await nativeInvoke('senses', 'appleModel', 'close', { sessionId }, { deadlineMs: 5000 }).catch(() => undefined); }
    },
  },
  {
    id: 'telemetry', capability: 'Telemetry', loop: 'B', title: 'The last TAI turn was recorded, and the export opens',
    passMeans: 'Record has fingerprint and stage timings; export opens',
    async run() {
      await flushTelemetry();
      const { turns } = await telemetryTurns(1);
      const last = turns[0];
      if (!last) return { status: 'fail', detail: 'No TAI turn has been recorded yet. Talk to TAI once in Test Lab, then run this check again.' };
      const stages = Object.entries(last.stages).filter(([, v]) => Number.isFinite(v)).map(([k]) => k);
      const rows = (JSON.parse(await fetchTelemetryExport('turns', 'json')) as { rows?: unknown[] }).rows?.length ?? 0;
      const metrics = { mode: last.mode, answeredBy: last.answeredBy, fingerprint: !!last.fingerprintId, stages: stages.length, exportRows: rows };
      if (!last.fingerprintId) return { status: 'fail', detail: 'The last turn record has no environment fingerprint.', metrics };
      if (stages.length < 2) return { status: 'fail', detail: `The last turn record has ${stages.length} stage timing(s).`, metrics };
      return { status: 'pass', detail: `Last turn (${last.mode}, answered by ${last.answeredBy}) has a fingerprint and ${stages.length} stage timings (${stages.join(', ')}); the export opened with ${rows} record(s).`, metrics };
    },
  },
  {
    id: 'benchmark-baseline', capability: 'Benchmarks', loop: 'B', title: 'A benchmark baseline is stored for this macOS build',
    passMeans: 'At least one completed benchmark run carries this Mac\'s macOS build',
    async run() {
      const s = await nativeStatus();
      const build = s.apps.senses.hello?.os?.build ?? s.apps.voice.hello?.os?.build ?? null;
      const { runs } = await benchRuns();
      const done = (runs as Array<{ kind?: string; status?: string; suiteId?: string; fingerprint?: { macOS?: { build?: string } } }>).filter(r => r.kind === 'benchmark' && r.status === 'complete');
      const here = done.filter(r => !build || r.fingerprint?.macOS?.build === build);
      const suites = [...new Set(here.map(r => r.suiteId))];
      const metrics = { macOSBuild: build, completedRuns: here.length, suites: suites.join(',') };
      if (!here.length) return { status: 'fail', detail: `No completed benchmark run for macOS ${build ?? 'Unknown'} yet. Open Test Lab → Benchmarks, run the suites, then Export benchmark record.`, metrics };
      return { status: 'needs-owner', detail: `${here.length} completed run(s) for macOS ${build ?? 'Unknown'}: ${suites.join(', ')}.`, metrics, ownerQuestion: 'Did you click "Export benchmark record" and keep the file (it is named locai-afm-bench-<build>-<date>.json)?' };
    },
  },
  {
    id: 'natural-barge-in', capability: 'Voice', loop: 'B', title: 'Talking over TAI stops it (natural barge-in, observed by you)',
    passMeans: 'Speaking over TAI in a live voice session stops its speech, and the transcript says you interrupted it',
    async run() {
      // Tracked separately since Loop A: the explicit interrupt passed there, but a microphone-triggered barge-in in a
      // real conversation has not been observed on v6.8.5. This check records what the owner sees; it proves nothing alone.
      const s = await nativeStatus();
      const metrics = { voiceState: s.apps.voice.state, microphone: micState(s) };
      // Gate B: a stopped LocAI Voice is a missing precondition, not evidence about barge-in (the Oct 17 report recorded
      // it as FAIL; that record stands). Start a session, then run the check again.
      if (s.apps.voice.state !== 'ready') return { status: 'needs-owner', detail: `Not checked: LocAI Voice is ${s.apps.voice.state}. Start a Qwen + Apple Intelligence voice session, then run this check again.`, metrics };
      return { status: 'needs-owner', detail: 'LocAI Voice is running. Use your normal speakers or headphones, and note which.', metrics, ownerQuestion: 'In a "Qwen + Apple Intelligence" voice session, ask a question that needs a long answer and start talking while TAI speaks. Did TAI stop, and does the transcript note say "interrupted when you spoke" (not "stopped" or "cut off")?' };
    },
  },
  {
    id: 'natural-barge-in-c', capability: 'Voice', loop: 'C', title: 'Talking over TAI stops it (after the Gate B correction)',
    passMeans: 'Speaking over TAI stops its speech in each local mode; LocAI Voice counts the barge-in; the transcript says you interrupted it',
    async run() {
      // Loop B found natural barge-in unreliable (owner-observed). LocAI Voice now keys barge-in to the whole reply
      // (BargeIn.swift). This check reads LocAI Voice's scalar counters for the session (no words, no audio) and asks
      // what the owner saw; the counters alone prove nothing about what was heard.
      const s = await nativeStatus();
      const path = await speechPath();
      const metrics: Record<string, number | string | boolean | null> = { voiceState: s.apps.voice.state, microphone: micState(s), speechPath: path };
      if (path === 'legacy') return { status: 'needs-owner', detail: 'LocAI is running the legacy speech helper (LOCAI_TAI_VOICE_PATH=legacy), which keeps the v6.8.3 barge-in unchanged for comparison. Start LocAI the normal way to check the correction.', metrics };
      // Gate C: the counts are kept by the launcher since LocAI started, so this check reads them after the session ended
      // (loop C found LocAI Voice stopped). Levels are only available while LocAI Voice runs.
      const retainedStats = await speechRetainedStats().catch(() => null);
      const live = s.apps.voice.state === 'ready' ? (await nativeInvoke<{ counters: Record<string, number>; noiseFloorMilli: number; lastThresholdMilli: number; peakPlaybackRmsMilli: number }>('voice', 'voice', 'bargeInStats', {}, { deadlineMs: 3000 }).catch(() => null))?.result : null;
      const stats = { noiseFloorMilli: live?.noiseFloorMilli ?? null, lastThresholdMilli: live?.lastThresholdMilli ?? null, peakPlaybackRmsMilli: live?.peakPlaybackRmsMilli ?? null };
      const c = retainedStats?.bargeIn ?? live?.counters ?? {};
      if (!Object.keys(c).length) return { status: 'needs-owner', detail: `Not checked: LocAI Voice has no barge-in counts since LocAI started (it is ${s.apps.voice.state}). Start a voice session, talk over TAI, then run this check again.`, metrics };
      Object.assign(metrics, { replies: c.episodes ?? 0, sentences: c.segments ?? 0, energyQualified: c.energyQualified ?? 0, bargeIns: (c.bargeIn ?? 0) + (c.bargeInBetweenSentences ?? 0),
        echoSuppressed: c.echoSuppressed ?? 0, playbackTurnsSuppressed: c.playbackTurnsSuppressed ?? 0, lateResultsAbsorbed: c.lateResultsAbsorbed ?? 0,
        tooFewWords: c['decision.too-few-words'] ?? 0, energyNotQualified: c['decision.energy-not-qualified'] ?? 0, energyExpired: c['decision.energy-expired'] ?? 0,
        noiseFloorMilli: stats.noiseFloorMilli, thresholdMilli: stats.lastThresholdMilli, peakPlaybackRmsMilli: stats.peakPlaybackRmsMilli });
      // Gate C: per local option, so a mode-dependent failure shows which gate held the interruption back.
      const MODE_WORDS: Record<string, string> = { 'qwen-apple': 'Qwen + Apple Intelligence', 'apple-intelligence': 'Apple Intelligence · on-device', 'qwen-local': 'Qwen + Apple voice (control)', 'apple-local': 'Local Apple voice', macgpt: 'MacGPT · Apple voice', unlabelled: 'unlabelled' };
      const perMode = Object.entries(retainedStats?.bargeInByMode ?? {}).filter(([, m]) => Object.keys(m).length).map(([mode, m]) => {
        const b = (m.bargeIn ?? 0) + (m.bargeInBetweenSentences ?? 0);
        for (const [k, v] of Object.entries({ replies: m.episodes ?? 0, bargeIns: b, tooQuiet: m['decision.energy-not-qualified'] ?? 0, tooFewWords: m['decision.too-few-words'] ?? 0, echo: m.echoSuppressed ?? 0 })) metrics[`${mode}.${k}`] = v;
        return `${MODE_WORDS[mode] ?? mode}: ${m.episodes ?? 0} replies, ${b} barge-ins, ${m['decision.energy-not-qualified'] ?? 0} too quiet, ${m['decision.too-few-words'] ?? 0} too few words, ${m.echoSuppressed ?? 0} echo rejections`;
      });
      // Gate D: why the energy gate refused (levels as counts in 0.001 RMS buckets; no audio) and the owner's own level.
      const sum = (prefix: string) => Object.entries(c).filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k.slice(prefix.length), v] as const).sort((a, b) => b[1] - a[1]);
      const why = sum('nq.').filter(([k]) => !k.includes('.')), peaks = sum('nq.peakMilli.'), owner = sum('owner.levelMilli.');
      for (const [k, v] of [...why.map(([k, v]) => [`nq.${k}`, v] as const), ...peaks.map(([k, v]) => [`nq.peakMilli.${k}`, v] as const), ...owner.map(([k, v]) => [`owner.levelMilli.${k}`, v] as const)]) metrics[k] = v;
      // Voice closure: the capture layout, the level of every device channel and of the recognizer's signal while the
      // owner spoke, per-channel peaks behind each refusal, the threshold in use, energy/recognition alignment, the
      // audible stop and the TAI Tuning changes. Counts only.
      for (const [k, v] of Object.entries(c)) if (/^(input\.|stop\.|align\.|tuning\.|nq\.thresholdMilli\.|nq\.ch\d)/.test(k) || k === 'partialsHeldDuringPlayback') metrics[k] = v;
      const WHY: Record<string, string> = { 'below-half-threshold': 'well under the threshold', 'below-threshold': 'just under the threshold', 'loud-not-sustained': 'loud enough but not for 200 ms' };
      const levels = why.length ? ` Energy refusals: ${why.map(([k, v]) => `${v} ${WHY[k] ?? k}`).join(', ')}; loudest level then (thousandths RMS): ${peaks.map(([k, v]) => `${k}: ${v}`).join(', ')}.` : '';
      const ownerLevel = owner.length ? ` Your speaking level when talking to TAI (thousandths RMS, per turn): ${owner.map(([k, v]) => `${k}: ${v}`).join(', ')}.` : '';
      const detail = `LocAI Voice since LocAI started: ${metrics.replies} replies, ${metrics.bargeIns} barge-ins, ${metrics.energyNotQualified} interruptions too quiet for the energy gate, ${metrics.echoSuppressed} echo rejections.${perMode.length ? ` By option — ${perMode.join('; ')}.` : ''}${levels}${ownerLevel}`;
      return { status: 'needs-owner', detail, metrics, ownerQuestion: 'In each of "Qwen + Apple Intelligence", "Apple Intelligence · on-device" and "Qwen + Apple voice (control)", ask for a long answer and talk over TAI. Did TAI stop every time, with the note "interrupted when you spoke"?' };
    },
  },
  // ── M6 senses (loop C). Smokes are shared with Decision Lab → Native capabilities (senses/smoke.ts). ──
  {
    id: 'vision-text', capability: 'Vision text', loop: 'C', title: 'Vision reads text in a bundled image',
    passMeans: 'The expected string is found in the fixture image',
    async run() { return asCheck(await smokeVision()); },
  },
  {
    id: 'screen-capture', capability: 'Screen capture', loop: 'C', manual: 'Capture my main display', title: 'One capture of your main display, read for text, nothing kept',
    passMeans: 'The capture is taken only after your click (macOS may ask for Screen Recording the first time); text is read; nothing is kept',
    async run() { const o = asCheck(await smokeScreen()); return { ...o, ownerQuestion: 'Was the screen captured only after you clicked, and does the text shown match what was on screen? (Nothing was saved.)' }; },
  },
  {
    id: 'camera-source', capability: 'Camera source', loop: 'C', manual: 'Camera smoke', title: 'Camera smoke: one still on your click, read and discarded; a TAI-side request is refused',
    passMeans: 'Capture happens only on your click; Vision result shown; frame not kept; a TAI-side request is refused. No camera connected: not applicable',
    async run() {
      // 1. A request that is not the owner's smoke is refused by the launcher (no grant) and by LocAI Senses (TAI_CAMERA_USE).
      let taiRefused = false, purposeRefused = false;
      try { await nativeInvoke('senses', 'vision', 'recognizeText', { source: 'camera', purpose: CAMERA_SMOKE_PURPOSE }, { deadlineMs: 8000 }); }
      catch (e) { taiRefused = e instanceof NativeCallError && /cannot use the camera|go-ahead|policy/i.test(e.message); }
      try { await nativeConsentGrant('camera-smoke', { purpose: 'tai' }); } catch { purposeRefused = true; }
      const cams = (await nativeInvoke<{ cameras: unknown[] }>('senses', 'imageSource', 'cameras', {}, { deadlineMs: 8000 })).result.cameras;
      const metrics: Record<string, number | string | boolean | null> = { taiCameraUse: TAI_CAMERA_USE, taiSideRefused: taiRefused, nonSmokePurposeRefused: purposeRefused, cameras: cams.length };
      if (!taiRefused || !purposeRefused) return { status: 'fail', detail: 'A camera request that was not your smoke was not refused.', metrics };
      if (!cams.length) return { status: 'not-applicable', detail: 'No camera is connected. TAI-side requests are refused.', metrics };
      // 2. The owner's smoke: one still, read in LocAI Senses, discarded.
      const grant = await nativeConsentGrant('camera-smoke', { purpose: CAMERA_SMOKE_PURPOSE });
      const r = (await nativeInvoke<{ lines: unknown[]; kept: boolean; width: number; height: number }>('senses', 'vision', 'recognizeText', { source: 'camera' }, { consentRef: grant.consentRef, deadlineMs: 30000 })).result;
      Object.assign(metrics, { lines: r.lines.length, kept: r.kept, width: r.width, height: r.height });
      return { status: r.kept ? 'fail' : 'needs-owner', detail: `One still (${r.width}×${r.height}) was read: ${r.lines.length} line(s) of text; the frame was discarded. TAI-side requests were refused.`, metrics,
        ownerQuestion: 'Did macOS ask about the camera the first time, did the camera light come on only briefly and then turn off?' };
    },
  },
  {
    id: 'natural-language', capability: 'NaturalLanguage', loop: 'C', title: 'Sentence meaning and language are recognised on this Mac',
    passMeans: 'Similar sentences score closer than an unrelated one; French is identified as French',
    async run() { return asCheck(await smokeLanguage()); },
  },
  {
    id: 'calendar-read', capability: 'Calendar read', loop: 'C', title: 'Your next three events are listed (on screen only)',
    passMeans: 'Events shown on screen; the report records counts only',
    async run() {
      const ledger = (await nativeConsent()).capabilities.find(c => c.id === 'calendar-read');
      if (!ledger?.armed) return { status: 'needs-owner', detail: 'Not checked: "Calendar read" is off. Turn it on in Decision Lab → Native capabilities (and allow macOS calendar access there), then run this check again.', metrics: { armed: false } };
      try { const o = asCheck(await smokeCalendarRead()); return { ...o, ownerQuestion: 'Are the events shown here your next upcoming events?' }; }
      catch (e) { return { status: 'fail', detail: (e as Error).message, metrics: { armed: true } }; }
    },
  },
  {
    id: 'calendar-create', capability: 'Calendar create', loop: 'C', title: 'A "LocAI smoke test" preview is built; nothing is written unless you confirm',
    passMeans: 'Preview correct; an optional write happens only after you tick "create a real event" and confirm (Decision Lab → Native capabilities → Calendar create)',
    async run() { const o = asCheck(smokeCalendarPreview()); return { ...o, ownerQuestion: 'Is the preview "LocAI smoke test", starting at the next full hour (for example 3:00 if it is now 2:20), 30 minutes long? (Optional: create it from Decision Lab → Native capabilities and check it appears in Calendar.)' }; },
  },
  {
    id: 'memory-store', capability: 'Memory store', loop: 'C', title: 'TAI remembers a test fact through Apple and Qwen, then forgets it',
    passMeans: 'Both brains recall the test memory from the one launcher-side memory; deleting it removes it',
    async run() {
      // M7: one memory for every brain. Write a test memory, recall it as each brain would, ask each brain, delete it.
      const { memory } = await memoryPut({ text: MEMORY_SMOKE.text, kind: 'fact', source: 'owner', sourceRefs: ['acceptance:memory-store'] });
      const metrics: Record<string, number | string | boolean | null> = {};
      try {
        const recalled = await recallFor(MEMORY_SMOKE.question);
        metrics.packedForApple = !!recalled?.compact.ids.includes(memory.id); metrics.packedForQwen = !!recalled?.full.ids.includes(memory.id);
        metrics.basis = recalled?.full.basis ?? 'none';
        // Apple: a fresh session with TAI's compact persona, given the compact memory exactly as appleBrain gives it.
        const sessionId = `acceptance-memory-${Date.now().toString(36)}`;
        await nativeInvoke('senses', 'appleModel', 'open', { sessionId, instructions: personaFor(BRAIN_MANIFESTS['apple-intelligence'], '').text }, { deadlineMs: 15000 });
        try {
          const a = (await nativeInvoke<{ text: string }>('senses', 'appleModel', 'respond', { sessionId, prompt: `${recalled?.compact.text ?? ''}\n\nThe owner says: ${MEMORY_SMOKE.question}`, stream: false }, { deadlineMs: 60000 })).result.text;
          metrics.appleRecalled = MEMORY_SMOKE.answer.test(a);
        } finally { await nativeInvoke('senses', 'appleModel', 'close', { sessionId }, { deadlineMs: 5000 }).catch(() => undefined); }
        // Qwen: only if it is already running (this check never loads it).
        const qwen = createQwenResponder({ stopOnClose: false });
        const q = await qwen.availability!();
        if (q.state === 'ready') {
          await qwen.prepare!(new AbortController().signal);
          const out = await qwen.respond(MEMORY_SMOKE.question, { turnIndex: 1, ...(recalled ? { memory: recalled } : {}) });
          metrics.qwenRecalled = MEMORY_SMOKE.answer.test(out);
          await qwen.close?.();
        } else metrics.qwenRecalled = 'not-running';
      } finally {
        metrics.deleted = await memoryRemove(memory.id);
        metrics.goneAfterDelete = !(await memorySearch({ text: MEMORY_SMOKE.question, limit: 20 })).hits.some(h => h.memory.id === memory.id);
      }
      const packed = metrics.packedForApple === true && metrics.packedForQwen === true;
      if (!packed || metrics.goneAfterDelete !== true) return { status: 'fail', detail: !packed ? 'The test memory was not recalled for both brains.' : 'The test memory was still found after deleting it.', metrics };
      if (metrics.qwenRecalled === 'not-running') return { status: 'needs-owner', detail: `Apple ${metrics.appleRecalled ? 'recalled' : 'did NOT recall'} the test memory. Not checked for Qwen: start a Qwen session (or Qwen + Apple Intelligence) first, then run this check again.`, metrics };
      const both = metrics.appleRecalled === true && metrics.qwenRecalled === true;
      return { status: both ? 'pass' : 'fail', detail: `Apple ${metrics.appleRecalled ? 'recalled' : 'did NOT recall'} it; Qwen ${metrics.qwenRecalled ? 'recalled' : 'did NOT recall'} it; deleted and gone.`, metrics };
    },
  },
  {
    id: 'apple-governor-audition', capability: 'Apple Governor candidate', loop: 'C', title: 'An Apple-candidate audition has run in Decision Lab on this macOS build',
    passMeans: 'Decision Lab holds a completed audition by Apple Intelligence (on-device) made on the current macOS build',
    async run() {
      const [lab, build] = await Promise.all([loadLab(true), currentAppleBuild()]);
      const current = lab.candidates.find(c => c.id === APPLE_CANDIDATE_ID);
      const apple = lab.runs.filter(r => r.candidate.id === APPLE_CANDIDATE_ID);
      const done = apple.filter(r => r.results.some(x => x.status === 'completed') && appleBuildOf(r.candidate) === build && !appleRunNeedsRegrade(r, current));
      const metrics = { appleRuns: apple.length, onThisBuild: done.length, macOSBuild: build, needsRegrade: apple.filter(r => appleRunNeedsRegrade(r, current)).length };
      if (done.length) return { status: 'pass', detail: `${done.length} completed Apple audition(s) on macOS ${build}.`, metrics };
      return { status: 'needs-owner', detail: 'Not yet: in Decision Lab, choose "Apple Intelligence (on-device)" as the candidate, select a few seed cases, prepare and run the audition (free, on this Mac), then run this check again.', metrics };
    },
  },
  {
    id: 'ambient-listening', capability: 'Ambient listening', loop: 'C', title: 'Ambient listening arms, shows, answers "Hey TAI" and disarms; music wakes nothing',
    passMeans: 'Ambient expression shows; TAI responds to the wake phrase; leaving Test Lab disarms it; music triggers nothing; LocAI Voice reports only counts',
    async run() {
      // Reads LocAI Voice's ambient counters and LocAI's consent ledger (counts and reasons only; no words).
      const s = await nativeStatus();
      const ledger = await nativeConsent();
      const log = ledger.log.filter(e => e.capability === 'ambient-listening');
      // Gate C: LocAI Voice keeps these counts across arms (since it started), so a check run after disarming still sees them.
      const stats = await speechRetainedStats().catch(() => null);
      const c = stats?.ambient ?? {};
      const reasons = Object.fromEntries(Object.entries(c).filter(([k]) => k.startsWith('reject.')).map(([k, v]) => [k.slice(7), v]));
      const metrics: Record<string, number | string | boolean | null> = { armedNow: ledger.capabilities.find(x => x.id === 'ambient-listening')?.armed ?? false, arms: log.filter(e => e.action === 'arm').length,
        disarms: log.filter(e => e.action === 'disarm' || e.action === 'expire').length, lastDisarmReason: String(log.filter(e => e.action === 'disarm' || e.action === 'expire').at(-1)?.reason ?? 'none'),
        wakes: c.wakes ?? 0, addressedTurns: c.addressedTurns ?? 0, unaddressedDiscarded: c.unaddressedDiscarded ?? 0, musicGated: c.musicGated ?? 0, ignoredWhileSpeaking: c.ignoredWhileSpeaking ?? 0,
        voiceState: s.apps.voice.state, countsSince: stats?.since ? 'LocAI started' : 'not read',
        bareWakes: c.bareWakes ?? 0, armedWithHeyTy: c.armedWithHeyTy ?? 0, 'wake.hey-tai': c['wake.hey-tai'] ?? 0, 'wake.tai': c['wake.tai'] ?? 0, 'wake.hey-ty': c['wake.hey-ty'] ?? 0, 'wake.custom': c['wake.custom'] ?? 0,
        ...Object.fromEntries(Object.entries(reasons).map(([k, v]) => [`rejected.${k}`, v])) };
      if (!metrics.arms) return { status: 'needs-owner', detail: 'Not checked yet: switch on Ambient listening in Test Lab (right rail → Ambient listening · background presence), say "Hey TAI, what time is it?", play some music, then leave Test Lab and come back and run this check.', metrics };
      const why = Object.entries(reasons).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${v} ${AMBIENT_REJECTION_WORDS[k] ?? k}`).join('; ');
      const tyHint = (reasons['greeting-then-ty'] ?? 0) + (reasons['ty-first'] ?? 0) > 0 ? ' LocAI Voice heard your name "Ty" where a wake phrase was expected: the recognizer may be writing TAI as Ty. TAI keeps your name out of its wake phrases unless you switch on "Also answer to Hey Ty" in the panel (then someone saying "Hey Ty" to you would wake TAI too; "Ty" alone never does).' : '';
      // Gate D: a recognized wake is not yet an answer. "Addressed turns" are wakes that carried a question to TAI.
      const byPhrase = (['hey-tai', 'tai', 'hey-ty', 'custom'] as const).filter(k => Number(metrics[`wake.${k}`])).map(k => `${metrics[`wake.${k}`]} by "${k.replace('-', ' ')}"`).join(', ');
      const heyTyNote = Number(metrics.armedWithHeyTy) ? ` "Hey Ty" was switched on for ${metrics.armedWithHeyTy} arm(s).` : '';
      const tyHintNow = Number(metrics.armedWithHeyTy) ? '' : tyHint;
      return { status: 'needs-owner', detail: `Armed ${metrics.arms} time(s), ended ${metrics.disarms} time(s) (last: ${metrics.lastDisarmReason}). LocAI Voice since LocAI started: ${metrics.wakes} wake(s) recognized${byPhrase ? ` (${byPhrase})` : ''}, ${metrics.bareWakes} with nothing after them, ${metrics.addressedTurns} addressed turn(s) sent to TAI, ${metrics.unaddressedDiscarded} unaddressed utterance(s) dropped, ${metrics.musicGated} during music.${heyTyNote}${why ? ` Why they did not wake TAI: ${why}.` : ''}${tyHintNow}`, metrics,
        ownerQuestion: 'While armed, did TAI show its ambient look (a slow calm halo), answer your wake phrase ("Hey TAI…", or "Hey Ty…" if you switched it on) out loud, ignore music and other talk, and turn ambient off when you left Test Lab?' };
    },
  },
  {
    id: 'ambient-logic-dropouts', capability: 'Ambient listening', loop: 'C', title: 'A Logic Pro recording shows no dropouts while ambient listening is armed',
    passMeans: 'Recording in Logic Pro while ambient listening is armed shows no dropouts, clicks or "disk too slow" messages; LocAI never changes the audio device',
    async run() {
      return { status: 'needs-owner', detail: 'LocAI Voice reads the microphone without changing the audio device\'s sample rate, buffer size or aggregate devices. Only you can hear a dropout.', metrics: {},
        ownerQuestion: 'With ambient listening armed, record two minutes in Logic Pro and play it back. Was it free of dropouts, clicks and "disk too slow" or "sample rate" messages?' };
    },
  },
  {
    id: 'always-on', capability: 'Background presence', loop: 'C', title: 'Background presence keeps the background layer running and queues calendar reminders',
    passMeans: 'With Background presence and Calendar read on, the background layer is watching and reminders appear in Test Lab before your events',
    async run() {
      const b = await backgroundStatus();
      const metrics = { alwaysOn: b.alwaysOn, watch: b.watch, upcoming: b.upcoming, pending: b.pending, leadMinutes: b.leadMinutes };
      if (!b.alwaysOn) return { status: 'needs-owner', detail: 'Not checked: switch on Background presence (Test Lab → Ambient listening · background presence) and Calendar read (Decision Lab → Native capabilities), then run this check again.', metrics };
      if (b.watch !== 'watching') return { status: 'needs-owner', detail: `Not checked: ${b.reason}`, metrics };
      return { status: 'needs-owner', detail: `Watching your calendar; ${b.upcoming} reminder(s) queued, ${b.pending} due now. ${b.reason}`, metrics, ownerQuestion: `Did a "TAI: … starts at …" reminder appear in Test Lab about ${b.leadMinutes} minutes before an event?` };
    },
  },
  {
    id: 'spotlight', capability: 'Spotlight', loop: 'C', title: 'Spotlight finds a file the smoke writes into locai-spotlight-smoke/',
    passMeans: 'Found with its size and date; only LocAI\'s own smoke folder is searched',
    async run() { return asCheck(await smokeSpotlight()); },
  },
  // ── M10 final acceptance ──
  {
    id: 'perf-baselines', capability: 'Speed pass', loop: 'Final', title: 'Each local option has a speed baseline on this macOS build, and the latest run shows no regression',
    passMeans: 'Qwen + Apple Intelligence, Apple Intelligence · on-device and the Qwen control each have a complete speed-pass baseline on this macOS build; no latest run is flagged slower',
    async run() {
      // Reads the launcher's benchmark store (kind "perf"); never starts a run (that speaks aloud, so only the owner starts it).
      const [runs, current] = await Promise.all([perfRuns(), currentAppleBuild().catch(() => null)]);
      const build = (current && current !== 'unknown' ? current : null) ?? runs.map(r => r.fingerprint?.macOS.build).find(Boolean) ?? null;
      const metrics: Record<string, number | string | boolean | null> = { macOSBuild: build };
      const missing: string[] = [], slower: string[] = [];
      for (const mode of PERF_MODES) {
        const mine = runs.filter(r => r.suiteId === `perf-${mode}` && (r.fingerprint?.macOS.build ?? null) === build).sort((a, b) => b.at - a.at);
        const base = baselineFor(runs, mode, build), latest = mine[0];
        metrics[`${mode}.baseline`] = !!base; metrics[`${mode}.runs`] = mine.length;
        if (!base) { missing.push(mode); continue; }
        const flagged = latest ? comparePerf(latest, base).filter(f => f.verdict === 'regressed').map(f => f.metric) : [];
        metrics[`${mode}.regressed`] = flagged.length;
        if (flagged.length) slower.push(`${mode} (${flagged.join(', ')})`);
      }
      if (missing.length) return { status: 'needs-owner', detail: `Not yet: no speed baseline on macOS ${build ?? 'Unknown'} for ${missing.join(', ')}. Run TAI native → Speed pass (TAI speaks aloud).`, metrics };
      if (slower.length) return { status: 'fail', detail: `Slower than its baseline: ${slower.join('; ')}.`, metrics };
      return { status: 'pass', detail: `Baselines recorded for all three local options on macOS ${build}; the latest runs are not slower.`, metrics };
    },
  },
  {
    id: 'handoff-review', capability: 'Handoff', loop: 'Final', title: 'You have reviewed the v6.8.5 handoff, including what is still open',
    passMeans: 'You read docs/build-contract/v6.8.5/HANDOFF.md (open findings, deviations, what was not tested) and accept or reject it',
    async run() {
      return { status: 'needs-owner', detail: 'The handoff lists every loop result as recorded, each correction, each plan deviation and what was not tested.', metrics: {},
        ownerQuestion: 'Have you read docs/build-contract/v6.8.5/HANDOFF.md, including the open findings, and do you accept v6.8.5 as handed off? (Your answer is recorded; it is not a release.)' };
    },
  },
  /* v6.8.5.1 (#59) — TAI looks. The readiness check uses two synthetic images (no owner content). The two look checks
     capture nothing themselves: they read the latest finished look from Vision Evidence (scalars only, never the image
     or TAI's words) and ask the owner, who saw both the frame and the answer. */
  {
    id: 'vision-readiness', capability: 'Qwen vision', loop: 'Vision', title: 'Local Qwen passes its vision readiness check on this Mac',
    passMeans: 'The running local model names the colour of a circle and a square in a synthetic image and says a blank image is empty',
    async run() {
      const s = await qwenVisionStatus();
      if (s.state !== 'ready') return { status: 'not-applicable', detail: 'Not checked: start a Qwen option first so the local model is loaded. Nothing was shown to it.', metrics: { qwenState: s.state } };
      const r = await runVisionCheck();
      const metrics: Record<string, number | string | boolean | null> = { passed: r.passed, ms: r.ms ?? null, mlxPeakMemoryGb: r.mlxPeakMemoryGb ?? null, fixture: r.fixture };
      for (const c of r.cases ?? []) { metrics[`${c.id}.passed`] = c.passed; metrics[`${c.id}.ms`] = c.ms; metrics[`${c.id}.imageTokens`] = c.imageTokens; }
      if (r.fixture) return { status: 'not-applicable', detail: 'A fixture runtime answered: this is not real image inference.', metrics };
      if (r.error) return { status: 'fail', detail: `The check could not run: ${r.error.message}`, metrics };
      return { status: r.passed ? 'pass' : 'fail', detail: r.passed ? `Both synthetic cases answered correctly in ${r.ms} ms.` : `Expected circle=red, square=blue and "no" for the blank image; got ${(r.cases ?? []).map(c => `${c.id}: "${c.answer}"`).join('; ')}.`, metrics };
    },
  },
  visionLookCheck('camera', 'vision-camera-look', 'TAI, look at me: what am I holding? (one camera still)',
    'TAI names the object you hold, or says honestly it is not sure; the camera light turns off right after the still; nothing is kept',
    'Looking at the frame shown in Vision Evidence: did TAI name what you were holding correctly, or honestly say it was not sure, without inventing anything? Did the camera light turn off right after the still?'),
  visionLookCheck('screen', 'vision-screen-look', "TAI, inspect this LocAI screen: what's wrong? (one window or display)",
    'TAI points to real, visible layout problems (clipping, overflow, alignment, spacing) and keeps guesses apart from what it can see',
    'Looking at the frame shown in Vision Evidence: did TAI point to problems that are really visible there, and label its guesses as guesses, without describing things that are not on the screen?'),
];

function visionLookCheck(source: LookSource, id: string, title: string, passMeans: string, ownerQuestion: string): AcceptanceCheck {
  return { id, capability: 'Qwen vision', loop: 'Vision', title, passMeans, manual: 'Record my latest look',
    async run() {
      const l = lastLookSummary(source);
      if (!l) return { status: 'not-applicable', detail: `No ${source} look yet: use Vision Evidence → Look in TAI Companion, then record it here.` };
      const metrics: Record<string, number | string | boolean | null> = { outcome: l.outcome, discarded: l.discarded, fixture: l.fixture, width: l.width, height: l.height,
        sourceWidth: l.sourceWidth, sourceHeight: l.sourceHeight, imageTokens: l.tokens, captureMs: l.captureMs, prepMs: l.prepMs, modelId: l.modelId,
        runtimeVersion: l.runtimeVersion, configSha256: l.configSha256 ? l.configSha256.slice(0, 12) : null, answerChars: l.answerChars };
      if (l.fixture) return { status: 'not-applicable', detail: 'That look used fixture captures and a fixture runtime: not real vision.', metrics };
      if (l.outcome !== 'answered') return { status: 'fail', detail: `The latest ${source} look did not reach an answer (${l.outcome}).`, metrics };
      return { status: 'needs-owner', detail: `TAI answered one ${source} look at ${new Date(l.at).toLocaleTimeString()}; the image was ${l.discarded ? 'discarded' : 'not reported discarded'}.`, metrics, ownerQuestion };
    } };
}

export const MEMORY_SMOKE = Object.freeze({ text: 'LocAI memory smoke: the studio cat is named Pixel.', question: 'What is the name of the studio cat?', answer: /pixel/i });

function asCheck(o: SmokeOutcome): CheckOutcome { return { status: o.status, detail: o.detail, metrics: o.metrics, ...(o.view ? { view: o.view } : {}) }; }

const DECISION_INPUT = 'What is 12 times 12?';
const STREAM_PROMPT = 'In two short sentences, what does a compressor do to a vocal?';
const CANCEL_PROMPT = 'List twenty tips for recording acoustic guitar at home, one sentence each.';

export const checksForLoop = (loop: MacLoop | 'all') => ACCEPTANCE_CHECKS.filter(c => loop === 'all' || c.loop === loop);

export async function runCheck(check: AcceptanceCheck): Promise<CheckRecord> {
  const t = Date.now();
  try {
    const o = await check.run();
    return { id: check.id, capability: check.capability, loop: check.loop, status: o.status, detail: o.detail, metrics: o.metrics, ownerQuestion: o.ownerQuestion, ms: Date.now() - t, at: new Date().toISOString(), ...(o.view ? { view: o.view } : {}) };
  } catch (e) {
    return { id: check.id, capability: check.capability, loop: check.loop, status: 'fail', detail: String((e as Error)?.message ?? e).slice(0, 400), ms: Date.now() - t, at: new Date().toISOString() };
  }
}

/** An owner answer turns needs-owner into pass or fail; nothing else may be overridden. A record that asks no question
 *  (for example "not checked: start a session first") cannot be answered into a pass. */
export function applyOwnerAnswer(r: CheckRecord, answer: 'yes' | 'no'): CheckRecord {
  if (!r.ownerQuestion || (r.status !== 'needs-owner' && !r.ownerAnswer)) return r;
  return { ...r, ownerAnswer: answer, status: answer === 'yes' ? 'pass' : 'fail' };
}

export interface AcceptanceReport {
  schema: 'locai-native-acceptance/1'; generatedAt: string; locaiVersion: string;
  fingerprint: { macOS: { version: string; build: string }; brokerBuilds: Record<string, string>; signing: string; nativeMode: string };
  checks: CheckRecord[]; summary: Record<CheckStatus, number>;
}
export function buildAcceptanceReport(records: CheckRecord[], status: NativeStatus | null): AcceptanceReport {
  const os = status?.apps.senses.hello?.os ?? status?.apps.voice.hello?.os ?? null;
  const summary = { 'not-run': 0, running: 0, pass: 0, fail: 0, 'needs-owner': 0, 'not-applicable': 0 } as Record<CheckStatus, number>;
  for (const r of records) summary[r.status]++;
  return {
    schema: 'locai-native-acceptance/1', generatedAt: new Date().toISOString(), locaiVersion: APP_VERSION,
    fingerprint: { macOS: { version: os?.version ?? 'Unknown', build: os?.build ?? 'Unknown' }, brokerBuilds: Object.fromEntries((['voice', 'senses'] as const).map(a => [a, status?.apps[a].hello?.build?.id ?? 'Unknown'])), signing: status?.lastBuild?.signing?.identity ?? 'Unknown', nativeMode: status?.mode ?? 'Unknown' },
    checks: records.map(({ id, capability, loop, status: s, detail, metrics, ownerQuestion, ownerAnswer, ms, at }) => ({ id, capability, loop, status: s, detail, metrics, ownerQuestion, ownerAnswer, ms, at })),
    summary,
  };
}
export const acceptanceFileName = (d = new Date()) => `locai-native-acceptance-${d.toISOString().slice(0, 10)}.json`;
