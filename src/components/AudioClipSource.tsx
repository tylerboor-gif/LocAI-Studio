/**
 * AudioClipSource (v6.6.6.1 §14/§15) — THE CANONICAL AUDIO SOURCE UI.
 *
 * Replaces the two `<input type="range">` sliders and a fake path with what
 * §14 requires: a real waveform, play/pause, a scrub cursor, current time, a
 * selected-range overlay with start/end handles, direct time inputs, keyboard
 * alternatives, Reset / Use Full File / Use Clip / Play Selection, and a compact
 * selected state. Materialization writes REAL BYTES into the contained
 * workspace through the launcher (§15.3) and records both hashes.
 *
 * The range MODEL stays in `utils/audioClip.ts` (generic, policy-parameterised);
 * decode/slice/encode live in `utils/audioMaterialize.ts` with the decoder
 * injected (§A2). This component is the production callsite for both.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { JobSettings } from '../utils/hub';
import { DEFAULT_CLIP_POLICY, formatTimecode, nudgeRange, validateRange, type ClipRangePolicy } from '../utils/audioClip';
import {
  decodeToPcm, materializeClip, waveformPeaks, bytesToBase64, base64ToBytes,
  AudioDecodeError, type DecodedPcm,
} from '../utils/audioMaterialize';
import { Badge, Button, ButtonRow, DetailPill, Field, Surface } from './ui';
import { materializeWorkspaceAudio } from '../utils/jobWorkspace';
import { audioFallbackPlan, noFallbackReason, acquireAudioFallback, materializeViaCda, type AudioFallbackPlan } from '../utils/audioCdaFallback';

/** v6.6.6.5 Gate J — VISUAL ONLY: is waveform bar i inside the selected range? (No effect on clipping or bytes.) */
export function waveBarSelected(i: number, n: number, width: number, x0: number, x1: number): boolean {
  if (n <= 0) return false;
  const center = (i + 0.5) * (width / n);
  return center >= Math.min(x0, x1) && center <= Math.max(x0, x1);
}

type AudioSource = NonNullable<JobSettings['audioSource']>;

/** Production decoder: the browser's AudioContext, when there is one. */
function browserDecoder(): { decodeAudioData: AudioContext['decodeAudioData'] } | null {
  const Ctor = (globalThis as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext
    ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  const ctx = new Ctor();
  return { decodeAudioData: (data: ArrayBuffer) => ctx.decodeAudioData(data) };
}

export function AudioClipSource({ source, jobId, policy = DEFAULT_CLIP_POLICY, tablature, onChange, onRemove }: {
  source: AudioSource;
  /** The contained job whose workspace receives the derivative. */
  jobId?: string;
  policy?: ClipRangePolicy;
  /** §14.4 — the tablature workflow enforces the 30s–3m policy. */
  tablature?: boolean;
  onChange: (next: AudioSource) => void;
  onRemove: () => void;
}) {
  const a = source;
  const file = useMemo(() => ({ id: a.sourceAssetId ?? a.name, name: a.name, durationSeconds: a.durationSeconds, bytes: a.originalBytes, mimeType: a.mimeType, origin: 'upload' }), [a]);
  const range = useMemo(() => ({ startSeconds: a.startSeconds, endSeconds: a.endSeconds }), [a.startSeconds, a.endSeconds]);
  const effectivePolicy = tablature ? policy : { minSeconds: 0, maxSeconds: a.durationSeconds, stepSeconds: 1 };
  const validation = validateRange(range, file, effectivePolicy);
  const isWhole = a.startSeconds === 0 && a.endSeconds === a.durationSeconds;

  /* ── decode once for the waveform; the same PCM is what gets sliced ─────── */
  const [pcm, setPcm] = useState<DecodedPcm | null>(null);
  const [decodeProblem, setDecodeProblem] = useState<string>('');
  useEffect(() => {
    let live = true;
    setPcm(null); setDecodeProblem('');
    const decoder = browserDecoder();
    decodeToPcm(base64ToBytes(a.originalBase64), decoder, a.format)
      .then(p => { if (live) setPcm(p); })
      .catch(e => { if (live) setDecodeProblem(e instanceof AudioDecodeError ? `${e.message} (missing: ${e.capability})` : String(e)); });
    return () => { live = false; };
  }, [a.originalBase64, a.format]);
  const peaks = useMemo(() => (pcm ? waveformPeaks(pcm, 112) : []), [pcm]);

  /* ── playback ──────────────────────────────────────────────────────────── */
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const stopAt = useRef<number | null>(null);
  const url = useMemo(() => URL.createObjectURL(new Blob([base64ToBytes(a.originalBase64)], { type: a.mimeType })), [a.originalBase64, a.mimeType]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  const onTime = () => {
    const el = audioRef.current; if (!el) return;
    setTime(el.currentTime);
    /* §14.3 — Play Selection stops AT the end. No playback beyond the range. */
    if (stopAt.current !== null && el.currentTime >= stopAt.current) { el.pause(); el.currentTime = stopAt.current; stopAt.current = null; setPlaying(false); }
  };
  const play = (from?: number, until?: number) => {
    const el = audioRef.current; if (!el) return;
    if (from !== undefined) el.currentTime = from;
    stopAt.current = until ?? null;
    void el.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  };
  const pause = () => { audioRef.current?.pause(); stopAt.current = null; setPlaying(false); };
  const seek = (t: number) => { const el = audioRef.current; if (el) { el.currentTime = Math.max(0, Math.min(a.durationSeconds, t)); setTime(el.currentTime); } };

  /* ── selection ─────────────────────────────────────────────────────────── */
  const setRange = useCallback((startSeconds: number, endSeconds: number) => {
    const s = Math.max(0, Math.min(startSeconds, a.durationSeconds));
    const e = Math.max(s, Math.min(endSeconds, a.durationSeconds));
    const whole = s === 0 && e === a.durationSeconds;
    onChange({
      ...a, startSeconds: s, endSeconds: e,
      /* Changing the range invalidates the derivative. A whole-file scope is
         the original and needs no derivative. */
      materialized: whole, payloadBase64: whole ? a.originalBase64 : a.payloadBase64,
      /* §7 — a whole-file scope has no derivative, so it has no contained
         path. Only a materialized clip earns one, and only from the launcher. */
      containedPath: undefined, clipSha256: undefined, path: '',
      startMs: Math.round(s * 1000), endMs: Math.round(e * 1000), selectedDurationSeconds: e - s,
    });
  }, [a, onChange]);
  const nudge = (edge: 'start' | 'end', delta: number) => { const n = nudgeRange(range, edge, delta, file, effectivePolicy); setRange(n.startSeconds, n.endSeconds); };

  /* Drag handles on the waveform. Pointer events, with keyboard as the
     non-drag alternative (§14.2). */
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragging = useRef<'start' | 'end' | 'scrub' | null>(null);
  const timeAt = (clientX: number) => {
    const box = svgRef.current?.getBoundingClientRect(); if (!box || !box.width) return 0;
    return Math.max(0, Math.min(a.durationSeconds, ((clientX - box.left) / box.width) * a.durationSeconds));
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragging.current) return;
    const t = timeAt(e.clientX);
    if (dragging.current === 'start') setRange(Math.min(t, a.endSeconds - effectivePolicy.stepSeconds), a.endSeconds);
    else if (dragging.current === 'end') setRange(a.startSeconds, Math.max(t, a.startSeconds + effectivePolicy.stepSeconds));
    else seek(t);
  };
  const endDrag = () => { dragging.current = null; };

  /* ── materialize: decode → slice → WAV → REAL FILE ─────────────────────── */
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  /* §3 (recovery) — the CDA fallback is a real path from here, not copy. */
  const [fallback, setFallback] = useState<AudioFallbackPlan | null>(null);
  const [fallbackBlocked, setFallbackBlocked] = useState('');

  /* §3.2 steps 3–7: owner approves → existing acquisition seam → contained
     decode/cut with the approved tool → normalized WAV in the workspace →
     provenance records the CDA materializer and the dependency receipt. */
  const runFallback = async () => {
    if (!fallback || !jobId) return;
    setBusy(true); setProblem('');
    try {
      const acquired = await acquireAudioFallback(jobId, fallback);
      if (!acquired.ok || !acquired.receipt) throw new Error(acquired.error ?? 'Acquisition failed.');
      const cut = await materializeViaCda(jobId, {
        sourceBase64: a.originalBase64, sourceName: a.name, format: a.format,
        startSeconds: a.startSeconds, endSeconds: a.endSeconds, receipt: acquired.receipt,
      });
      if (!cut.ok || !cut.path || !cut.base64) throw new Error(cut.error ?? 'Contained materialization failed.');
      onChange({
        ...a, payloadBase64: cut.base64, materialized: true, path: `/${cut.path}`,
        containedPath: cut.path, clipSha256: cut.clipSha256, sourceSha256: cut.sourceSha256,
        startMs: Math.round(a.startSeconds * 1000), endMs: Math.round(a.endSeconds * 1000),
        selectedDurationSeconds: a.endSeconds - a.startSeconds,
        normalizedFormat: 'wav-pcm16', materializer: 'cda', missingCapability: undefined,
        cdaReceipt: { name: acquired.receipt.name, resolvedVersion: acquired.receipt.resolvedVersion, requestId: acquired.receipt.requestId, sha256: acquired.receipt.sha256 },
        format: 'wav', mimeType: 'audio/wav',
      });
      setFallback(null);
    } catch (e) { setProblem(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };
  const materialize = async () => {
    setBusy(true); setProblem('');
    try {
      if (!validation.ok) throw new Error(validation.problem);
      if (!jobId) throw new Error('Save this Hub draft before materializing its selected clip.');
      const clip = await materializeClip({
        sourceBytes: base64ToBytes(a.originalBase64), sourceName: a.name, sourceFormat: a.format,
        startSeconds: a.startSeconds, endSeconds: a.endSeconds, decoder: browserDecoder(),
      });
      const base64 = bytesToBase64(clip.wav);
      /* §15.3 — audio is a generic job file. The workspace bridge creates the
         job workspace; it does not require or create a repository code job. */
      const w = await materializeWorkspaceAudio(jobId, { fileName: clip.fileName, base64, clipSha256: clip.clipSha256 });
      if (!w.ok || !w.path) throw new Error(w.error || 'The derivative could not be written to the job workspace.');
      if (w.sha256 !== clip.clipSha256) throw new Error('The workspace reported a different hash for the written clip.');
      const containedPath = w.path;
      onChange({
        ...a, payloadBase64: base64, materialized: true,
        path: containedPath ? `/${containedPath}` : '',
        containedPath, clipSha256: clip.clipSha256, sourceSha256: clip.sourceSha256,
        startMs: clip.startMs, endMs: clip.endMs, selectedDurationSeconds: clip.selectedDurationSeconds,
        normalizedFormat: 'wav-pcm16', materializer: 'web-audio', missingCapability: undefined,
        format: 'wav', mimeType: 'audio/wav',
      });
    } catch (e) {
      /* §15.2 — say exactly what is missing; CDA is the fallback the owner may
         approve, never something this component performs. */
      const msg = e instanceof Error ? e.message : String(e);
      setProblem(msg);
      if (e instanceof AudioDecodeError) {
        onChange({ ...a, materialized: false, missingCapability: e.capability, containedPath: undefined, clipSha256: undefined });
        /* §3.2 step 2 / §3.3 — offer the exact bounded requirement, or say
           plainly that no fallback exists. Never imply one that does not. */
        const plan = audioFallbackPlan(a.format, e.capability, `Audio clip for ${a.name}`);
        setFallback(plan); setFallbackBlocked(plan ? '' : noFallbackReason(a.format));
      }
    } finally { setBusy(false); }
  };

  /* v6.8.8.12 s1 (Gate B): the trimmer as Ty locked it: what is selected on one line, the waveform with the selection in green, one
     row to listen and set the seconds, one row of actions; hashes and paths open from Details. Nothing about decoding,
     cutting or what is sent changed. */
  const W = 1200, H = 100;
  const x = (t: number) => (a.durationSeconds ? (t / a.durationSeconds) * W : 0);
  const selLen = a.endSeconds - a.startSeconds;
  const ready = a.materialized && (isWhole || !!a.clipSha256);
  const step = effectivePolicy.stepSeconds;
  const setStart = (want: number) => setRange(Math.max(0, Math.min(want, a.endSeconds - step)), a.endSeconds);
  const setStop = (want: number) => setRange(a.startSeconds, Math.min(a.durationSeconds, Math.max(want, a.startSeconds + step)));
  const arrows = (edge: 'start' | 'end') => (e: React.KeyboardEvent) => { if (e.key === 'ArrowLeft') { e.preventDefault(); nudge(edge, -step); } if (e.key === 'ArrowRight') { e.preventDefault(); nudge(edge, step); } };

  return (
    <div className="clip-trim" data-audio-source data-audio-ready={ready ? 'true' : 'false'}>
      <audio ref={audioRef} src={url} preload="metadata" onTimeUpdate={onTime} onEnded={() => setPlaying(false)} onPause={() => setPlaying(false)} />

      {/* §14.5 — what is selected, always visible. */}
      <div className="clip-trim-head" data-audio-summary>
        <strong className="clip-trim-name">{a.name}</strong>
        <span className="clip-trim-range">{isWhole ? `${formatTimecode(selLen)} · the whole file` : `${formatTimecode(a.startSeconds)} to ${formatTimecode(a.endSeconds)} · ${Math.round(selLen)} sec`}</span>
        <Badge tone={ready ? 'good' : 'warn'} data-clip-state={ready ? (isWhole ? 'whole' : 'ready') : 'not-cut'}>{ready ? (isWhole ? 'Whole file' : 'Clip ready') : 'Not cut yet'}</Badge>
        <DetailPill className="clip-trim-details" title="Details" hint={undefined}>
          <dl className="clip-trim-facts" data-audio-facts>
            <div><dt>What is sent</dt><dd>{isWhole ? 'The whole file, as attached. There is no separate clip.' : a.clipSha256 ? 'Only the clip, cut to a WAV in this job’s own workspace.' : 'Nothing yet: cut the clip first.'}</dd></div>
            {a.clipSha256 && <div><dt>Clip</dt><dd><code>{a.clipSha256.slice(0, 12)}</code>{a.containedPath ? <> · <code>{a.containedPath}</code></> : null}</dd></div>}
            {a.sourceSha256 && <div><dt>Source</dt><dd><code>{a.sourceSha256.slice(0, 12)}</code></dd></div>}
            <div><dt>File</dt><dd>{a.mimeType || a.format} · {formatTimecode(a.durationSeconds)} · {Math.round(a.originalBytes / 1024).toLocaleString()} KB, kept on this Mac</dd></div>
            {tablature && <div><dt>Tablature</dt><dd>{formatTimecode(policy.minSeconds)} to {formatTimecode(policy.maxSeconds)}, checked again before the job runs.</dd></div>}
            {a.materializer === 'cda' && a.cdaReceipt && (
              <div data-audio-cda-receipt><dt>Cut by</dt><dd>Approved tool {a.cdaReceipt.name}{a.cdaReceipt.resolvedVersion ? `@${a.cdaReceipt.resolvedVersion}` : ''} · request {a.cdaReceipt.requestId}</dd></div>
            )}
          </dl>
        </DetailPill>
      </div>

      {/* §14.1 — waveform, cursor, the selected range and its two handles. */}
      <svg ref={svgRef} className="audio-wave" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Waveform with selected range"
        onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerLeave={endDrag}
        onPointerDown={e => { if ((e.target as Element).getAttribute('data-handle')) return; dragging.current = 'scrub'; seek(timeAt(e.clientX)); }}>
        <rect x={0} y={0} width={W} height={H} className="audio-wave-bg" />
        {peaks.length > 0 && peaks.map((p, i) => { const bw = W / peaks.length, h = Math.max(3, p * (H - 12)); return <rect key={i} x={i * bw + bw * 0.12} y={(H - h) / 2} width={bw * 0.76} height={h} rx={bw * 0.2} className={`audio-wave-bar${waveBarSelected(i, peaks.length, W, x(a.startSeconds), x(a.endSeconds)) ? ' is-in' : ''}`} />; })}
        <rect x={x(a.startSeconds)} y={0} width={Math.max(0, x(a.endSeconds) - x(a.startSeconds))} height={H} className="audio-wave-sel" data-selection />
        <line x1={x(time)} x2={x(time)} y1={0} y2={H} className="audio-wave-cursor" data-cursor />
        <rect data-handle="start" x={x(a.startSeconds) - 7} y={0} width={14} height={H} className="audio-wave-handle" onPointerDown={e => { e.stopPropagation(); dragging.current = 'start'; (e.target as Element).setPointerCapture?.(e.pointerId); }} />
        <rect data-handle="end" x={x(a.endSeconds) - 7} y={0} width={14} height={H} className="audio-wave-handle" onPointerDown={e => { e.stopPropagation(); dragging.current = 'end'; (e.target as Element).setPointerCapture?.(e.pointerId); }} />
      </svg>
      {!peaks.length && !decodeProblem && <p className="ui-note" role="status">Reading the waveform…</p>}
      {decodeProblem && <p className="ui-note" data-decode-problem>{decodeProblem}</p>}

      {/* §14.1 to §14.3 — listen, and set the seconds. §6 (audit): Start and Stop cannot cross; the handles drag the same range. */}
      <div className="clip-trim-row">
        <Button data-play onClick={() => (playing ? pause() : play())}>{playing ? 'Pause' : 'Play'}</Button>
        <Button data-play-selection title="Plays only the selected part: from Start, and stops at Stop." onClick={() => play(a.startSeconds, a.endSeconds)}>Preview selection</Button>
        <span className="clip-trim-time" data-current-time>{formatTimecode(time)} / {formatTimecode(a.durationSeconds)}</span>
        <span className="clip-trim-range-fields" data-audio-range>
          <label>Start (s) <Field type="number" width="sm" aria-label="Audio clip start" data-audio-start min={0} max={Math.max(0, a.endSeconds - step)} step={step} value={Math.round(a.startSeconds)}
            onChange={e => { const want = Number(e.target.value); if (Number.isFinite(want)) setStart(want); }} onKeyDown={arrows('start')} /></label>
          <label>Stop (s) <Field type="number" width="sm" aria-label="Audio clip stop" data-audio-stop min={Math.min(a.durationSeconds, a.startSeconds + step)} max={Math.round(a.durationSeconds)} step={step} value={Math.round(a.endSeconds)}
            onChange={e => { const want = Number(e.target.value); if (Number.isFinite(want)) setStop(want); }} onKeyDown={arrows('end')} /></label>
          <span className="clip-trim-selected">Selected <strong data-selected-duration>{formatTimecode(selLen)}</strong></span>
        </span>
      </div>
      {!validation.ok && <p className="ui-note is-bad" role="alert" data-range-problem>{validation.problem}{validation.corrected ? ` Suggested: ${formatTimecode(validation.corrected.startSeconds)} to ${formatTimecode(validation.corrected.endSeconds)}.` : ''}</p>}

      <div className="clip-trim-row" data-clip-actions>
        <Button variant="primary" data-use-clip disabled={busy || isWhole || !validation.ok}
          title={isWhole ? 'Select a part of the file first, with the handles or the seconds.' : 'Cuts exactly the selected part to a WAV in this job’s own workspace. Only those bytes are sent.'}
          onClick={() => void materialize()}>{busy ? 'Cutting…' : a.clipSha256 ? 'Re-cut the clip' : 'Cut the clip'}</Button>
        <Button data-use-full disabled={isWhole} onClick={() => setRange(0, a.durationSeconds)}>Use the full file</Button>
        <Button data-reset disabled={isWhole && time === 0} title="The whole file again, from its start." onClick={() => { pause(); seek(0); if (!isWhole) setRange(0, a.durationSeconds); }}>Reset</Button>
        <Button variant="danger" data-audio-remove onClick={onRemove}>Remove</Button>
      </div>
      {problem && <p className="ui-note is-bad" role="alert" data-materialize-problem>{problem}</p>}

      {/* §3.2 — the approval the owner actually reads before anything is fetched. */}
      {fallback && (
        <Surface level={2} as="div" data-audio-cda>
          <strong>This browser cannot decode {a.format}. LocAI can obtain one approved tool to do it.</strong>
          <ul>{fallback.summary.map(line => <li key={line}>{line}</li>)}</ul>
          <p className="ui-note">
            Nothing is downloaded until you approve. Only this package, only from the approved registry, only into this job’s
            contained workspace, and the clip is cut there, not in the browser.
          </p>
          <ButtonRow>
            <Button variant="primary" data-audio-cda-approve disabled={busy || !jobId} onClick={() => void runFallback()}>
              {busy ? 'Acquiring…' : `Approve ${fallback.request.name}@${fallback.request.version} and cut the clip`}
            </Button>
            <Button variant="quiet" onClick={() => setFallback(null)}>Not now</Button>
          </ButtonRow>
        </Surface>
      )}
      {fallbackBlocked && <p className="ui-note" data-audio-cda-blocked>{fallbackBlocked}</p>}
    </div>
  );
}
