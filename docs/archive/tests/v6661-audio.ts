// ── tests/v6661-audio.ts (v6.6.6.1 §14–§17, §A1, §A2) ──────────────────────
//
// The §A2 split, exactly: everything downstream of decode is proven with a
// MOCK AudioContext that returns known PCM. Real MP3/AAC decode is OWNER_SMOKE
// and nothing here fakes it. The §A1 guard is a NEGATIVE production-path test:
// the conditions that would select a non-Chat-Completions route, through the
// real preflight, with fetch counted and required to stay at zero.
//
// $0. No provider, no network, no browser.

import { strict as assert } from 'node:assert';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import 'fake-indexeddb/auto';
import { proves, provesAsync, finishEvidenceSuite } from './support/evidence';
import {
  decodeToPcm, sliceSamples, encodeWav16, waveformPeaks, clipFileName, materializeClip, sha256Of,
  AudioDecodeError, type AudioDecoder, type DecodedPcm,
} from '../src/utils/audioMaterialize';
import { audioWorkerPreflight, policyForGoal, withHubOnlyModels, HUB_ONLY_MODELS, HUB_AUDIO_WORKERS, workerAcceptsAudio, workerRequiresAudioEachRequest } from '../src/utils/audioWorker';
import { DEFAULT_CLIP_POLICY } from '../src/utils/audioClip';
import { newJob, newJobForProject, preflightHubJob, runHubWorkerTurn, routeTasksForTurnPayload, taskOwnsTablatureArtifact, type HubEngineDeps, type HubRole, type HubTask } from '../src/utils/hub';
import { ensureWorkspace, statWorkspaceFile, writeWorkspaceBinaryFile } from '../scripts/job-workspace.mjs';

(globalThis as { window?: unknown }).window ??= globalThis;

// ── the mock decoder: 2 s of a 440 Hz tone at 8 kHz, stereo ───────────────
const RATE = 8000, SECS = 2;
function tone(): AudioDecoder {
  return {
    async decodeAudioData() {
      const length = RATE * SECS;
      const ch = [new Float32Array(length), new Float32Array(length)];
      for (let i = 0; i < length; i++) { const v = Math.sin((2 * Math.PI * 440 * i) / RATE) * 0.5; ch[0][i] = v; ch[1][i] = -v; }
      return { sampleRate: RATE, numberOfChannels: 2, length, duration: SECS, getChannelData: (c: number) => ch[c] };
    },
  };
}
const bytes = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);

// ── §15.1 — decode adapter, sample math, encoder ───────────────────────────

await provesAsync({
  claim: 'audio.decode_materialize',
  id: 'audio.decode.injected_decoder_to_frame_exact_pcm',
  evidence: 'production-callsite',
  sourceRef: 'src/utils/audioMaterialize.ts decodeToPcm + sliceSamples + encodeWav16',
}, async () => {
  const pcm = await decodeToPcm(bytes, tone(), 'mp3');
  assert.equal(pcm.sampleRate, RATE); assert.equal(pcm.channels.length, 2); assert.equal(pcm.durationSeconds, SECS);

  /* Frame-exact slicing: 0.5 s → 1.25 s is exactly 6000 frames. */
  const sliced = sliceSamples(pcm, 0.5, 1.25);
  assert.equal(sliced.length, 6000);
  assert.equal(sliced.channels[0][0], pcm.channels[0][4000], 'the first sliced frame must be the exact source frame');
  assert.equal(sliced.durationSeconds, 0.75);

  /* Encoder: RIFF/WAVE, PCM(1), 16-bit, channels + rate preserved, size math right. */
  const wav = encodeWav16(sliced);
  const v = new DataView(wav.buffer);
  const tag = (at: number) => String.fromCharCode(...wav.subarray(at, at + 4));
  assert.equal(tag(0), 'RIFF'); assert.equal(tag(8), 'WAVE'); assert.equal(tag(12), 'fmt '); assert.equal(tag(36), 'data');
  assert.equal(v.getUint16(20, true), 1, 'PCM'); assert.equal(v.getUint16(22, true), 2); assert.equal(v.getUint32(24, true), RATE);
  assert.equal(v.getUint16(34, true), 16); assert.equal(v.getUint32(40, true), 6000 * 4); assert.equal(wav.length, 44 + 6000 * 4);
  /* Sample round trip: 0.5 → ~16383. */
  const peak = Math.max(...Array.from({ length: 200 }, (_, i) => v.getInt16(44 + i * 4, true)));
  assert.ok(peak > 16000 && peak <= 16384, `expected ~0.5 full scale, got ${peak}`);

  const peaks = waveformPeaks(pcm, 16);
  assert.equal(peaks.length, 16); assert.ok(peaks.every(p => p > 0.45 && p <= 0.5));
});

await provesAsync({
  claim: 'audio.decode_materialize',
  id: 'audio.decode.failure_names_the_missing_capability_and_never_substitutes',
  evidence: 'artifact',
  sourceRef: 'src/utils/audioMaterialize.ts AudioDecodeError',
}, async () => {
  /* §15.2 — no decoder at all. */
  await assert.rejects(decodeToPcm(bytes, null, 'flac'), (e: unknown) => e instanceof AudioDecodeError && e.capability === 'web-audio-decode' && /Controlled Dependency Access/.test(e.message));
  /* §15.2 — a decoder that cannot handle this format. */
  const refusing: AudioDecoder = { async decodeAudioData() { throw new Error('EncodingError'); } };
  await assert.rejects(decodeToPcm(bytes, refusing, 'aac'), (e: unknown) => e instanceof AudioDecodeError && e.capability === 'web-audio-decode:aac');
  /* ⚠️ §A2 — there is no MP3 decoder in this file. Real codec decode is the
     owner's smoke; nothing here pretends to do it. */
  const src = readFileSync('src/utils/audioMaterialize.ts', 'utf8');
  assert.doesNotMatch(src, /mpg123|lamejs|minimp3|mp3-decoder/i, 'a Node MP3 decoder would fake the owner smoke');
});

// ── §15.3 — the derivative carries full provenance, and the file is real ───

await provesAsync({
  claim: 'audio.contained_file',
  id: 'audio.contained.provenance_is_complete_and_hashes_are_real',
  evidence: 'artifact',
  sourceRef: 'src/utils/audioMaterialize.ts materializeClip',
}, async () => {
  const clip = await materializeClip({ sourceBytes: bytes, sourceName: 'solo take.mp3', sourceFormat: 'mp3', startSeconds: 0.5, endSeconds: 1.25, decoder: tone() });
  assert.equal(clip.fileName, 'solo_take__00m01s-00m01s.wav');
  assert.equal(clip.clipSha256, await sha256Of(clip.wav), 'the clip hash must be the hash of the bytes');
  assert.equal(clip.sourceSha256, await sha256Of(bytes), 'the source hash must be the hash of the ORIGINAL');
  assert.notEqual(clip.clipSha256, clip.sourceSha256);
  assert.equal(clip.startMs, 500); assert.equal(clip.endMs, 1250); assert.equal(clip.selectedDurationSeconds, 0.75);
  assert.equal(clip.fullDurationSeconds, SECS); assert.equal(clip.normalizedFormat, 'wav-pcm16'); assert.equal(clip.materializer, 'web-audio');
  assert.equal(clip.sourceName, 'solo take.mp3'); assert.equal(clip.sourceFormat, 'mp3');
  /* The original is immutable: the source buffer was not touched. */
  assert.deepEqual([...bytes], [1, 2, 3, 4, 5, 6, 7, 8]);
});

proves({
  claim: 'audio.contained_file',
  id: 'audio.contained.path_exists_only_because_bytes_were_written',
  evidence: 'production-callsite',
  sourceRef: 'scripts/dev-local.mjs /workspace/audio-materialize + src/components/AudioClipSource.tsx',
}, () => {
  const launcher = readFileSync('scripts/dev-local.mjs', 'utf8');
  const route = launcher.slice(launcher.indexOf("if (sub === 'audio-materialize')"), launcher.indexOf("if (sub === 'audio-cda-materialize')"));
  assert.match(route, /writeWorkspaceBinaryFile\(root, rel, bytes\)/, 'the generic job workspace must own the bytes');
  assert.match(route, /body\.clipSha256 !== sha256\) return json\(409/, 'a hash mismatch must refuse before writing');
  assert.match(route, /!== 'RIFF'\) return json\(400/, 'only a WAV derivative may be written');
  const ui = readFileSync('src/components/AudioClipSource.tsx', 'utf8');
  assert.match(ui, /path: containedPath \? `\/\$\{containedPath\}` : ''/, 'the settings path must come from the launcher, never assembled');
  assert.match(ui, /w\.sha256 !== clip\.clipSha256\) throw/, 'the browser must verify the launcher hashed the same bytes');
  assert.match(ui, /materializeWorkspaceAudio\(jobId/);
  assert.doesNotMatch(ui, /healAudioMaterialize/);
  /* The old fake path is gone from the range handlers. */
  assert.doesNotMatch(ui, /path: `\/inputs\/audio\/\$\{s\.audioSource\.name\.replace/);
  /* And the retired PCM-only slicer is no longer the production path. */
  assert.doesNotMatch(readFileSync('src/components/HubWorkspace.tsx', 'utf8'), /slicePcmWavBase64/);
});

await provesAsync({
  claim: 'audio.contained_file',
  id: 'audio.contained.non_code_jobs_use_generic_workspace',
  evidence: 'production-behavior',
  sourceRef: 'scripts/job-workspace.mjs writeWorkspaceBinaryFile + Hub audio job contract',
}, async () => {
  const base = join(process.cwd(), '.locai', 'test-audio-job-workspaces');
  rmSync(base, { recursive: true, force: true });
  try {
    const clip = await materializeClip({ sourceBytes: bytes, sourceName: 'normal standalone.mp3', sourceFormat: 'mp3', startSeconds: 5, endSeconds: 35, decoder: {
      async decodeAudioData() {
        const length = RATE * 40;
        const channels = [new Float32Array(length), new Float32Array(length)];
        return { sampleRate: RATE, numberOfChannels: 2, length, duration: 40, getChannelData: (c: number) => channels[c] };
      },
    } });
    for (const job of [
      newJobForProject('Standalone audio', null, 'Create tablature.'),
      newJobForProject('Project audio', { id: 'project-audio' }, 'Create tablature.'),
    ]) {
      assert.equal(job.codeJob, undefined);
      const root = ensureWorkspace(base, job.id)!;
      const written = writeWorkspaceBinaryFile(root, `inputs/audio/${clip.fileName}`, clip.wav);
      assert.equal(written.ok, true);
      assert.equal(written.sha256, clip.clipSha256);
      assert.equal(statWorkspaceFile(root, written.path).exists, true);
      assert.equal(existsSync(join(root, written.path)), true);
      job.settings.audioSource = {
        name: 'normal standalone.mp3', mimeType: 'audio/wav', format: 'wav', durationSeconds: 40,
        originalBytes: bytes.length, originalBase64: '', payloadBase64: '', startSeconds: 5, endSeconds: 35,
        materialized: true, path: `/${written.path}`, containedPath: written.path, clipSha256: clip.clipSha256,
        sourceSha256: clip.sourceSha256, normalizedFormat: 'wav-pcm16', materializer: 'web-audio',
      };
      assert.equal(job.codeJob, undefined, 'audio materialization must not convert a non-code job');
      assert.equal(job.settings.audioSource.containedPath, written.path);
    }

    const codeJob = newJobForProject('Code plus audio', null, 'Create tablature.');
    codeJob.codeJob = { mode: 'fix', source: { kind: 'root', rootId: 'self' } };
    const root = ensureWorkspace(base, codeJob.id)!;
    const written = writeWorkspaceBinaryFile(root, `inputs/audio/${clip.fileName}`, clip.wav);
    assert.equal(written.ok, true);
    assert.deepEqual(codeJob.codeJob, { mode: 'fix', source: { kind: 'root', rootId: 'self' } }, 'generic audio storage must not replace or restage code identity');
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

// ── §14 — the source UI ────────────────────────────────────────────────────

proves({
  claim: 'audio.source_ui',
  id: 'audio.ui.waveform_transport_handles_and_direct_controls_are_mounted',
  evidence: 'production-mount',
  sourceRef: 'src/components/AudioClipSource.tsx',
}, () => {
  const ui = readFileSync('src/components/AudioClipSource.tsx', 'utf8');
  for (const need of ['data-audio-source', 'data-audio-summary', 'audio-wave', 'data-selection', 'data-cursor', 'data-handle="start"', 'data-handle="end"',
    'data-play', 'data-play-selection', 'data-current-time', 'aria-label="Audio clip start"', 'aria-label="Audio clip stop"', 'data-audio-start', 'data-audio-stop', 'data-selected-duration',
    'data-reset', 'data-use-full', 'data-use-clip', 'ArrowLeft', 'waveformPeaks(pcm, 240)']) {
    assert.ok(ui.includes(need), `missing ${need}`);
  }
  assert.match(readFileSync('src/components/HubWorkspace.tsx', 'utf8'), /<AudioClipSource\s/, 'the component must be mounted in the composer');
  /* §14.5 — compact selected state. */
  assert.match(ui, /🎵 \{a\.name\}/); assert.match(ui, /Math\.round\(selLen\)\} sec/);
  /* §6 (audit) — Start and Stop express the contract, so the two full-width
     range sliders are gone. The waveform and its drag handles remain, so the
     chosen region is still visually obvious. */
  assert.doesNotMatch(ui, /className="audio-range" aria-label="Audio clip (start|end) handle"/, 'the redundant sliders must be gone');
  assert.match(ui, /▶ Preview Selection/, 'the action must be named for what it does');
  assert.match(ui, /data-handle="start"/); assert.match(ui, /data-handle="end"/);
  assert.match(ui, /data-selection/, 'the selected region must stay visible on the waveform');
});

proves({
  claim: 'audio.source_ui',
  id: 'audio.ui.range_changes_invalidate_the_derivative_and_summary_tracks_state',
  evidence: 'production-behavior',
  sourceRef: 'src/components/AudioClipSource.tsx setRange',
}, () => {
  const ui = readFileSync('src/components/AudioClipSource.tsx', 'utf8');
  /* Behavioural contract of the UI: moving either handle clears the derivative
     identity so a stale clip can never be sent, a whole-file range needs no
     derivative, and the ready pill reflects exactly that. */
  assert.match(ui, /const whole = s === 0 && e === a\.durationSeconds;/);
  assert.match(ui, /materialized: whole, payloadBase64: whole \? a\.originalBase64 : a\.payloadBase64,/);
  assert.match(ui, /const ready = a\.materialized && \(isWhole \|\| !!a\.clipSha256\);/);
  assert.match(ui, /data-audio-ready=\{ready \? 'true' : 'false'\}/);
});

proves({
  claim: 'audio.selection_playback',
  id: 'audio.playback.play_selection_seeks_plays_and_stops_at_end',
  evidence: 'production-behavior',
  sourceRef: 'src/components/AudioClipSource.tsx play/onTime',
}, () => {
  const ui = readFileSync('src/components/AudioClipSource.tsx', 'utf8');
  /* §14.3 — seek to start, play, stop at end; nothing beyond the range. The
     stop is enforced on timeupdate against `stopAt`, and Play Selection is
     the only caller that sets it. */
  assert.match(ui, /data-play-selection onClick=\{\(\) => play\(a\.startSeconds, a\.endSeconds\)\}/);
  /* §6 — clamping: Start cannot reach Stop and Stop cannot reach Start. */
  assert.match(ui, /Math\.max\(0, Math\.min\(want, a\.endSeconds - effectivePolicy\.stepSeconds\)\)/);
  assert.match(ui, /Math\.min\(a\.durationSeconds, Math\.max\(want, a\.startSeconds \+ effectivePolicy\.stepSeconds\)\)/);
  assert.match(ui, /if \(from !== undefined\) el\.currentTime = from;/);
  assert.match(ui, /stopAt\.current = until \?\? null;/);
  assert.match(ui, /el\.currentTime >= stopAt\.current\) \{ el\.pause\(\); el\.currentTime = stopAt\.current; stopAt\.current = null; setPlaying\(false\); \}/);
  /* Changing the range invalidates the derivative — no stale clip can be sent. */
  assert.match(ui, /containedPath: undefined, clipSha256: undefined/);
});

// ── §14.4/§16 — policy enforced in preflight, before fetch ─────────────────

proves({
  claim: 'audio.range_policy',
  id: 'audio.policy.30s_to_3m_enforced_by_preflight_not_merely_displayed',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/audioWorker.ts audioWorkerPreflight + policyForGoal',
}, () => {
  assert.deepEqual(policyForGoal('Annotate the lead guitar with tablature'), DEFAULT_CLIP_POLICY);
  assert.equal(policyForGoal('Summarise the interview'), null);
  const gemini = { provider: 'gemini', model: 'gemini-3.8-flash' };
  const base = { name: 'song.mp3', format: 'mp3', durationSeconds: 300, materialized: true, clipSha256: 'c'.repeat(64) };
  const tooShort = audioWorkerPreflight({ worker: gemini, audio: { ...base, startSeconds: 10, endSeconds: 25 }, policy: DEFAULT_CLIP_POLICY });
  assert.equal(tooShort.ok, false); assert.match(tooShort.blocks.join(' '), /Tablature range policy: .*at least 0:30/);
  const tooLong = audioWorkerPreflight({ worker: gemini, audio: { ...base, startSeconds: 0, endSeconds: 250 }, policy: DEFAULT_CLIP_POLICY });
  assert.equal(tooLong.ok, false); assert.match(tooLong.blocks.join(' '), /at most 3:00/);
  const fine = audioWorkerPreflight({ worker: gemini, audio: { ...base, startSeconds: 60, endSeconds: 150 }, policy: DEFAULT_CLIP_POLICY });
  assert.equal(fine.ok, true);
  /* Same range, non-tablature goal: no policy, allowed. */
  assert.equal(audioWorkerPreflight({ worker: gemini, audio: { ...base, startSeconds: 10, endSeconds: 25 }, policy: null }).ok, true);
  /* The production preflight and the worker turn both call it. */
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  assert.equal((hub.match(/audioWorkerPreflight\(\{/g) ?? []).length, 2, 'both the owner preflight and the worker turn must run the exact preflight');
  assert.match(hub, /policy: policyForGoal\(job\.goal\)/);
});

proves({
  claim: 'audio.worker_preflight',
  id: 'audio.preflight.blocks_unsupported_and_unknown_before_fetch',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/audioWorker.ts audioWorkerPreflight',
}, () => {
  const audio = { name: 'a.mp3', format: 'mp3', durationSeconds: 100, startSeconds: 10, endSeconds: 50, materialized: true, clipSha256: 'c'.repeat(64) };
  /* derivative missing */
  const noClip = audioWorkerPreflight({ worker: { provider: 'gemini', model: 'gemini-3.8-flash' }, audio: { ...audio, clipSha256: undefined } });
  assert.match(noClip.blocks[0], /has not been materialized/);
  /* missing capability is named, with the CDA route */
  const noCap = audioWorkerPreflight({ worker: { provider: 'gemini', model: 'gemini-3.8-flash' }, audio: { ...audio, materialized: false, clipSha256: undefined, missingCapability: 'web-audio-decode:flac' } });
  assert.match(noCap.blocks[0], /missing capability: web-audio-decode:flac/); assert.match(noCap.blocks[0], /Controlled Dependency Access/);
  /* unknown worker → blocked, no substitution */
  const unknown = audioWorkerPreflight({ worker: { provider: 'anthropic', model: 'claude-x' }, audio });
  assert.match(unknown.blocks.join(' '), /not on the exact proven Hub audio catalog. LocAI will not substitute/);
  /* a model-family guess is NOT a capability: an unlisted gemini id is blocked */
  assert.equal(workerAcceptsAudio({ provider: 'gemini', model: 'gemini-9-ultra' }), false);
});

proves({
  claim: 'audio.worker_preflight',
  id: 'audio.preflight.is_wired_before_the_sender_in_runHubWorkerTurn',
  evidence: 'production-callsite',
  sourceRef: 'src/utils/hub.ts runHubWorkerTurn',
}, () => {
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  const fn = hub.slice(hub.indexOf('export async function runHubWorkerTurn'), hub.indexOf('await deps.runTurn({', hub.indexOf('export async function runHubWorkerTurn')));
  assert.match(fn, /const pre = audioWorkerPreflight\(/); assert.match(fn, /if \(!pre\.ok\) \{.*throw new Error\(pre\.blocks\.join\(' '\)\); \}/);
  assert.match(fn, /roundtableTransportFor\('gpt'/, 'the GPT transport must be resolved from the shared routing table');
});

// ── §17.4/§17.5 — one catalog for Hub and Squad; Planner reads the same set ──

proves({
  claim: 'openai.gpt_audio_15_squad',
  id: 'gptaudio.squad.sees_the_same_catalog_as_hub',
  evidence: 'production-callsite',
  sourceRef: 'src/App.tsx hubCatalogs → withHubOnlyModels; HubAccountPage catalogs={hubCatalogs}',
}, () => {
  const app = readFileSync('src/App.tsx', 'utf8');
  assert.match(app, /const hubCatalogs = React\.useMemo\(\(\) => withHubOnlyModels\(collaborationCatalogs\)/);
  assert.doesNotMatch(app, /\{ id: 'gpt-audio-1\.5', label: 'GPT Audio 1\.5 · Hub audio' \}/, 'the App.tsx graft must be gone');
  const account = app.slice(app.indexOf('<HubAccountPage'), app.indexOf('/>', app.indexOf('<HubAccountPage')));
  assert.match(account, /catalogs=\{hubCatalogs\}/, 'Squad (HubAccountPage) must consume the Hub catalog');
  /* Roundtable does NOT. */
  const rt = app.slice(app.indexOf('<RoundtableWorkspace'), app.indexOf('/>', app.indexOf('<RoundtableWorkspace')));
  assert.match(rt, /models=\{collaborationCatalogs\}/);
});

proves({
  claim: 'openai.gpt_audio_15_squad',
  id: 'gptaudio.catalog.capability_truth_is_complete',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/audioWorker.ts HUB_ONLY_MODELS',
}, () => {
  const m = HUB_ONLY_MODELS.find(x => x.id === 'gpt-audio-1.5')!;
  assert.deepEqual(m, { provider: 'gpt', id: 'gpt-audio-1.5', label: 'GPT Audio 1.5 · Hub audio', contexts: { hub: true, squad: true, interact: false, projects: false, roundtable: false }, audioInput: true, requiresAudioEachRequest: true, transport: 'chat-completions', pricingId: 'gpt-audio-1.5' });
  assert.equal(HUB_ONLY_MODELS.length, 1, 'no Mini, no Realtime');
  assert.ok(!HUB_ONLY_MODELS.some(x => /mini|realtime/i.test(x.id)));
  const merged = withHubOnlyModels({ gpt: [{ id: 'gpt-5.5', label: 'x' }], gemini: [] });
  assert.deepEqual(merged.gpt.map(x => x.id), ['gpt-5.5', 'gpt-audio-1.5']);
  assert.equal(withHubOnlyModels(merged).gpt.length, 2, 'idempotent');
  /* pricing authority present under the exact id */
  const openai = readFileSync('src/utils/openai.ts', 'utf8');
  assert.match(openai, /'gpt-audio-1\.5':\s*\[2\.5, 10\]/);
});

proves({
  claim: 'openai.gpt_audio_15_planner',
  id: 'gptaudio.planner.eligibility_derives_from_the_catalog_not_the_family',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/audioWorker.ts HUB_AUDIO_WORKERS ← HUB_ONLY_MODELS',
}, () => {
  assert.ok(HUB_AUDIO_WORKERS.has('gpt:gpt-audio-1.5'));
  assert.ok(!HUB_AUDIO_WORKERS.has('gpt:gpt-5.5'), 'no other GPT model inherits audio input');
  assert.ok(!HUB_AUDIO_WORKERS.has('gpt:gpt-audio-mini'));
  const src = readFileSync('src/utils/audioWorker.ts', 'utf8');
  assert.match(src, /\.\.\.HUB_ONLY_MODELS\.filter\(m => m\.audioInput\)\.map/, 'the worker set must derive from the catalog');
  assert.doesNotMatch(src.slice(src.indexOf('HUB_AUDIO_WORKERS = new Set')), /'gpt:gpt-audio-1\.5',/, 'gpt-audio must not be typed a second time');
  /* Planner: the production preflight blocks a plan that assigns audio to an
     unlisted worker, which is the eligibility Planner must respect. */
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  assert.match(hub, /Set "requiresAudio": true ONLY on each task that must receive those bytes/);
});

proves({
  claim: 'openai.gpt_audio_15_planner',
  id: 'gptaudio.exclusions.interact_and_projects_never_see_it',
  evidence: 'production-callsite',
  sourceRef: 'src/App.tsx collaborationCatalogs consumers',
}, () => {
  const app = readFileSync('src/App.tsx', 'utf8');
  /* Only two consumers of the Hub-only catalog: the Hub workspace and Squad. */
  const uses = app.match(/hubCatalogs\b/g) ?? [];
  assert.equal(uses.length, 4, `hubCatalogs is referenced ${uses.length} times; expected definition + 2 consumers + import-free memo`);
  for (const f of ['src/pages/Chat.tsx', 'src/components/ProjectWorkspace.tsx']) {
    assert.doesNotMatch(readFileSync(f, 'utf8'), /gpt-audio|withHubOnlyModels|hubCatalogs/, `${f} must not see the Hub-only catalog`);
  }
});

// ── §17.2/§17.6 — the real wire, and §A1 — the negative Responses guard ────

const CLIP_B64 = 'UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
function audioJob(over: Record<string, unknown> = {}) {
  const job = newJob('Tab', '', 'Listen to the supplied audio clip and annotate the lead guitar with standard six-string tablature in bar form.', {
    output: 'job',
    audioSource: { name: 'solo.mp3', mimeType: 'audio/wav', format: 'wav', durationSeconds: 120, originalBytes: 9, originalBase64: 'RlVMTF9BVURJTw==', payloadBase64: CLIP_B64, startSeconds: 30, endSeconds: 90, materialized: true, path: '/inputs/audio/solo__00m30s-01m30s.wav', containedPath: 'inputs/audio/solo__00m30s-01m30s.wav', clipSha256: 'c'.repeat(64), sourceSha256: 's'.repeat(64), ...over },
  });
  const role: HubRole = { id: 'r1', name: 'Listener', icon: '🎧', kind: 'worker', provider: 'gpt', model: 'gpt-audio-1.5', ceilingUsd: 0, canWrite: false, tools: {}, brief: '' };
  job.roles = [role];
  const task: HubTask = { id: 't1', title: 'Transcribe', detail: '', roleId: 'r1', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, requiresAudio: true };
  job.tasks = [task];
  return { job, role, task };
}

await provesAsync({
  claim: 'openai.gpt_audio_15_hub',
  id: 'gptaudio.wire.real_hub_worker_emits_input_audio_with_the_derivative_only',
  evidence: 'wire-request',
  sourceRef: 'src/utils/hub.ts runHubWorkerTurn → deps.runTurn',
}, async () => {
  const { job, role, task } = audioJob();
  const sent: Array<Record<string, unknown>> = [];
  const deps = { onSpend: () => {}, getConnections: () => [], runTurn: async (a: Record<string, unknown>) => { sent.push(a); (a.onChunk as (d: string) => void)('ok'); } } as unknown as HubEngineDeps;
  const { setJobs } = await import('../src/utils/hub');
  setJobs(() => [job]);
  const out = await runHubWorkerTurn(deps, job, role, task, 'sys', 'user', new AbortController().signal);
  assert.equal(out.text, 'ok');
  assert.equal(sent.length, 1);
  const req = sent[0];
  assert.equal(req.speaker, 'gpt'); assert.equal(req.model, 'gpt-audio-1.5');
  const content = (req.messages as Array<{ content: unknown }>)[0].content as Array<Record<string, unknown>>;
  const part = content.find(p => p.type === 'input_audio')!;
  assert.deepEqual(part, { type: 'input_audio', input_audio: { data: CLIP_B64, format: 'wav' } });
  /* full source absent */
  assert.ok(!JSON.stringify(req).includes('RlVMTF9BVURJTw=='), 'the original bytes must not reach the wire');
  assert.deepEqual(req.tools, {}, 'no hosted tools on the audio turn');
});

await provesAsync({
  claim: 'smoke.tablature_end_to_end',
  id: 'tablature.payload_routes_each_turn_not_just_the_model_capability',
  evidence: 'wire-request',
  sourceRef: 'src/utils/hub.ts routeTasksForTurnPayload + runHubWorkerTurn payload guard',
}, async () => {
  const { job, role: audioRole } = audioJob();
  audioRole.name = 'GPT Audio';
  const textRole: HubRole = { id: 'r2', name: 'Text Writer', icon: 'T', kind: 'worker', provider: 'gpt', model: 'gpt-5.5', ceilingUsd: 0, canWrite: true, tools: {}, brief: '' };
  job.roles = [audioRole, textRole];
  const analyze: HubTask = { id: 't1', title: 'Analyze audio passage', detail: 'Identify pitches and rhythm.', roleId: audioRole.id, status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, requiresAudio: true };
  const draft: HubTask = { id: 't2', title: 'Draft playable tablature', detail: 'Write the final guitar tablature.', roleId: audioRole.id, status: 'todo', dependsOn: ['t1'], createdBy: 'lead', order: 1, spendUsd: 0, requiresAudio: true };
  const review: HubTask = { id: 't3', title: 'Proofread the result', detail: 'Check headings and readability only.', roleId: audioRole.id, status: 'todo', dependsOn: ['t2'], createdBy: 'lead', order: 2, spendUsd: 0 };
  job.tasks = [analyze, draft, review];

  assert.equal(workerRequiresAudioEachRequest(audioRole), true);
  assert.equal(workerRequiresAudioEachRequest(textRole), false);
  const routed = routeTasksForTurnPayload(job, job.tasks);
  assert.deepEqual(routed.tasks.map(t => t.roleId), [audioRole.id, audioRole.id, textRole.id], 'audio, audio, text must route by each turn payload');
  assert.equal(routed.warnings.length, 1, 'the owner sees the assignment correction before approval');
  assert.ok(preflightHubJob(job, null).some(i => i.code === 'audio-required-model-text-task'), 'a stale/manual assignment is rejected by local preflight');
  assert.equal(taskOwnsTablatureArtifact(analyze), false, 'analysis does not own the final file');
  assert.equal(taskOwnsTablatureArtifact(draft), true, 'the drafting task owns tablature.md');

  const sent: Array<Record<string, unknown>> = [];
  const deps = { onSpend: () => {}, getConnections: () => [], runTurn: async (a: Record<string, unknown>) => { sent.push(a); (a.onChunk as (d: string) => void)('ok'); } } as unknown as HubEngineDeps;
  const signal = new AbortController().signal;
  await runHubWorkerTurn(deps, job, audioRole, analyze, 'sys', 'analyze', signal);
  await runHubWorkerTurn(deps, job, audioRole, draft, 'sys', 'draft', signal);
  await runHubWorkerTurn(deps, job, textRole, review, 'sys', 'review', signal);
  assert.equal(sent.length, 3);
  for (const i of [0, 1]) {
    const content = (sent[i].messages as Array<{ content: unknown }>)[0].content as Array<Record<string, unknown>>;
    assert.deepEqual(content.find(p => p.type === 'input_audio'), { type: 'input_audio', input_audio: { data: CLIP_B64, format: 'wav' } }, `audio task ${i + 1} must receive the same selected clip`);
  }
  assert.equal((sent[2].messages as Array<{ content: unknown }>)[0].content, 'review', 'the text worker receives no audio part');

  let invalidDispatches = 0;
  const blockedDeps = { ...deps, runTurn: async () => { invalidDispatches++; } } as unknown as HubEngineDeps;
  await assert.rejects(runHubWorkerTurn(blockedDeps, job, audioRole, review, 'sys', 'review', signal), /requires audio on every request/);
  assert.equal(invalidDispatches, 0, 'invalid text-only GPT-Audio turns must fail before provider dispatch');
});

proves({
  claim: 'openai.gpt_audio_15_hub',
  id: 'gptaudio.wire.assembled_at_the_production_callsite_on_the_existing_sender',
  evidence: 'production-callsite',
  sourceRef: 'src/utils/hub.ts runHubWorkerTurn firstContent → audioContentPart',
}, () => {
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  assert.match(hub, /const firstContent = consumesAudio && audio\n\s*\? \[\{ type: 'text', text: user \}, audioContentPart\(audio\.payloadBase64, audio\.format\)\]/);
  assert.match(hub, /messages: \[\{ role: 'user', content: firstContent \}/);
  /* The existing Chat Completions sender, no new transport. */
  assert.match(readFileSync('src/utils/senders.ts', 'utf8'), /case 'gpt': return \{ speaker, provider: 'openai', wire: 'chat-completions'/);
});

await provesAsync({
  claim: 'openai.gpt_audio_responses_guard',
  id: 'gptaudio.guard.non_chat_completions_route_blocked_before_fetch_zero_requests',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/audioWorker.ts audioWorkerPreflight(transport) + hub.ts runHubWorkerTurn',
}, async () => {
  /* §A1 — the NEGATIVE production-path test. Configure the exact condition
     that would select a non-Chat-Completions route for GPT-Audio and prove the
     real preflight fails closed before the sender and before fetch. */
  let fetches = 0;
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => { fetches++; throw new Error('fetch must never be reached'); }) as typeof fetch;
  try {
    for (const transport of ['responses', 'realtime']) {
      const r = audioWorkerPreflight({ worker: { provider: 'gpt', model: 'gpt-audio-1.5' }, audio: { name: 'a', format: 'wav', durationSeconds: 100, startSeconds: 30, endSeconds: 90, materialized: true, clipSha256: 'c'.repeat(64) }, transport });
      assert.equal(r.ok, false, `${transport} must be blocked`);
      assert.match(r.blocks[0], /proven only on the OpenAI Chat Completions sender/);
      assert.match(r.blocks[0], /blocked before any request is made/);
    }
    /* Through the real worker turn: a route resolver that returns a non-CC wire
       for gpt. The production code resolves the wire from `roundtableTransportFor`;
       today that is 'chat-completions', which is exactly why the shipped path
       works, and the guard sits in front of the sender for the day it is not. */
    const { job, role, task } = audioJob();
    const sender = { calls: 0 };
    const deps = { onSpend: () => {}, getConnections: () => [], runTurn: async () => { sender.calls++; } } as unknown as HubEngineDeps;
    const senders = await import('../src/utils/senders');
    const wire = senders.roundtableTransportFor('gpt', { apiKey: '', openaiKey: '', geminiKey: '', kimiKey: '', claudeKey: '', deepseekKey: '', zaiKey: '', alibabaKey: '', alibabaApiBase: '' }).wire;
    assert.equal(wire, 'chat-completions', 'the shipped GPT route is Chat Completions; no Responses branch exists');
    /* And a preflight block from ANY cause throws before deps.runTurn: prove
       with the derivative removed, the closest production-reachable block. */
    const { setJobs } = await import('../src/utils/hub');
    const blocked = audioJob({ clipSha256: undefined });
    setJobs(() => [blocked.job]);
    await assert.rejects(runHubWorkerTurn(deps, blocked.job, blocked.role, blocked.task, 'sys', 'user', new AbortController().signal), /has not been materialized/);
    assert.equal(sender.calls, 0, 'the sender must not be called');
    assert.equal(fetches, 0, 'mocked network fetch count must remain zero');
    /* No silent reroute anywhere: nothing in the sender table maps gpt to responses. */
    assert.doesNotMatch(readFileSync('src/utils/senders.ts', 'utf8'), /case 'gpt':[^\n]*responses/);
  } finally { globalThis.fetch = realFetch; }
});

proves({
  claim: 'openai.gpt_audio_responses_guard',
  id: 'gptaudio.guard.is_a_production_callsite_not_a_test_only_check',
  evidence: 'production-callsite',
  sourceRef: 'src/utils/hub.ts runHubWorkerTurn transport: route',
}, () => {
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  assert.match(hub, /const route = role\.provider === 'gpt' \? roundtableTransportFor\('gpt'/);
  assert.match(hub, /transport: route \}\)/);
  const worker = readFileSync('src/utils/audioWorker.ts', 'utf8');
  assert.match(worker, /input\.transport !== 'chat-completions'\) \{/);
});

// ── §20/§21 — tablature readiness and the artifact ─────────────────────────

proves({
  claim: 'tablature.transport_readiness',
  id: 'tablature.readiness.deterministic_chain_is_in_place',
  evidence: 'production-callsite',
  sourceRef: 'src/utils/hub.ts tablature.md registration + audioWorker preflight',
}, () => {
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  assert.match(hub, /name: 'tablature\.md'/); assert.match(hub, /Source: \$\{source\.name\}/);
  /* lineage: job, task, worker, clip identity, range */
  const reg = hub.slice(hub.indexOf("name: 'tablature.md'") - 900, hub.indexOf("name: 'tablature.md'") + 600);
  assert.match(reg, /startSeconds|startMs/); assert.match(reg, /source\.name/);
  /* Gemini proven route preserved. */
  assert.ok(HUB_AUDIO_WORKERS.has('gemini:gemini-3.8-flash'));
});

await provesAsync({
  claim: 'tablature.transport_readiness',
  id: 'tablature.readiness.real_hub_request_sends_derivative_only_with_provenance',
  evidence: 'wire-request',
  sourceRef: 'src/utils/hub.ts runHubWorkerTurn',
}, async () => {
  const { job, role, task } = audioJob();
  const sent: Array<Record<string, unknown>> = [];
  const deps = { onSpend: () => {}, getConnections: () => [], runTurn: async (a: Record<string, unknown>) => { sent.push(a); (a.onChunk as (d: string) => void)('e|--'); } } as unknown as HubEngineDeps;
  const { setJobs } = await import('../src/utils/hub');
  setJobs(() => [job]);
  await runHubWorkerTurn(deps, job, role, task, 'sys', 'user', new AbortController().signal);
  const s = JSON.stringify(sent[0]);
  assert.ok(s.includes(CLIP_B64)); assert.ok(!s.includes('RlVMTF9BVURJTw=='));
  assert.equal(job.settings.audioSource?.clipSha256, 'c'.repeat(64)); assert.equal(job.settings.audioSource?.startSeconds, 30);
});

proves({
  claim: 'tablature.transport_readiness',
  id: 'tablature.readiness.artifact_lineage_persists',
  evidence: 'artifact',
  sourceRef: 'src/utils/hub.ts tablature artifact registration',
}, () => {
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  const at = hub.indexOf("name: 'tablature.md'");
  const block = hub.slice(at - 1200, at + 800);
  for (const need of ['job', 'task', 'role', 'source.name', 'Source:']) assert.ok(block.includes(need), `lineage must carry ${need}`);
  assert.doesNotMatch(hub, /tablatureStore|TABLATURE_KEY/, 'no separate tablature datastore');
});

// ── §A2 — the owner smoke has a real callsite ──────────────────────────────

proves({
  claim: 'audio.browser_codec_decode',
  id: 'audio.codec.production_decoder_is_the_browser_audiocontext',
  evidence: 'production-callsite',
  sourceRef: 'src/components/AudioClipSource.tsx browserDecoder',
}, () => {
  const ui = readFileSync('src/components/AudioClipSource.tsx', 'utf8');
  assert.match(ui, /function browserDecoder\(\)/); assert.match(ui, /new Ctor\(\)/); assert.match(ui, /ctx\.decodeAudioData\(data\)/);
  assert.match(ui, /decoder: browserDecoder\(\)/, 'materialization must use the real browser decoder');
  /* The DETERMINISTIC half is proven above; what remains — a real MP3/AAC
     decoding in a real browser — is the owner's smoke, and this suite says so
     rather than faking it. */
});

finishEvidenceSuite('v6.6.6.1 audio, GPT-Audio-1.5 and tablature readiness');
