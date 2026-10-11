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
  const peaks = useMemo(() => (pcm ? waveformPeaks(pcm, 240) : []), [pcm]);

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

  const W = 600, H = 96;
  const x = (t: number) => (a.durationSeconds ? (t / a.durationSeconds) * W : 0);
  const selLen = a.endSeconds - a.startSeconds;
  const ready = a.materialized && (isWhole || !!a.clipSha256);

  return (
    <div className="audio-source-card" data-audio-source data-audio-ready={ready ? 'true' : 'false'}>
      <audio ref={audioRef} src={url} preload="metadata" onTimeUpdate={onTime} onEnded={() => setPlaying(false)} onPause={() => setPlaying(false)} />

      {/* §14.5 — compact selected state, always visible. */}
      <div className="audio-source-summary" data-audio-summary>
        <strong>🎵 {a.name}</strong>
        <span><code>{formatTimecode(a.startSeconds)}–{formatTimecode(a.endSeconds)}</code> · {Math.round(selLen)} sec</span>
        <span className={`nj-pill ${ready ? 'on' : ''}`}>{ready ? (isWhole ? 'whole file' : 'clip ready') : 'range needs materialization'}</span>
        {a.clipSha256
          ? <span className="hub-fine">clip {a.clipSha256.slice(0, 12)} · source {a.sourceSha256?.slice(0, 12)}{a.containedPath ? ` · ${a.containedPath}` : ''}</span>
          : isWhole && <span className="hub-fine">whole file sent as attached · no contained derivative</span>}
      </div>

      {/* §14.1 — waveform, cursor, selected-range overlay, handles. */}
      <svg ref={svgRef} className="audio-wave" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Waveform with selected range"
        onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerLeave={endDrag}
        onPointerDown={e => { if ((e.target as Element).getAttribute('data-handle')) return; dragging.current = 'scrub'; seek(timeAt(e.clientX)); }}>
        <rect x={0} y={0} width={W} height={H} className="audio-wave-bg" />
        {peaks.length
          ? peaks.map((p, i) => { const bw = W / peaks.length; const h = Math.max(1, p * (H - 6)); return <rect key={i} x={i * bw} y={(H - h) / 2} width={Math.max(1, bw - 1)} height={h} className={waveBarSelected(i, peaks.length, W, x(a.startSeconds), x(a.endSeconds)) ? 'audio-wave-bar is-in' : 'audio-wave-bar'} />; })
          : <text x={W / 2} y={H / 2} textAnchor="middle" className="audio-wave-empty">{decodeProblem ? 'local decode unavailable' : 'decoding…'}</text>}
        <rect x={x(a.startSeconds)} y={0} width={Math.max(0, x(a.endSeconds) - x(a.startSeconds))} height={H} className="audio-wave-sel" data-selection />
        <line x1={x(time)} x2={x(time)} y1={0} y2={H} className="audio-wave-cursor" data-cursor />
        <rect data-handle="start" x={x(a.startSeconds) - 4} y={0} width={8} height={H} className="audio-wave-handle" onPointerDown={e => { e.stopPropagation(); dragging.current = 'start'; (e.target as Element).setPointerCapture?.(e.pointerId); }} />
        <rect data-handle="end" x={x(a.endSeconds) - 4} y={0} width={8} height={H} className="audio-wave-handle" onPointerDown={e => { e.stopPropagation(); dragging.current = 'end'; (e.target as Element).setPointerCapture?.(e.pointerId); }} />
      </svg>
      {decodeProblem && <p className="hub-fine" data-decode-problem>{decodeProblem}</p>}

      {/* §14.1/§14.3 — transport. */}
      <div className="audio-transport hub-plan-failure-actions">
        <button type="button" className="btn btn-ghost" data-play onClick={() => (playing ? pause() : play())}>{playing ? '❚❚ Pause' : '▶ Play'}</button>
        <button type="button" className="btn btn-ghost" data-play-selection onClick={() => play(a.startSeconds, a.endSeconds)} title="Plays only the selected region: seeks to Start, plays, stops at Stop. Nothing outside the selection is played.">▶ Preview Selection</button>
        <span className="hub-fine" data-current-time>{formatTimecode(time)} / {formatTimecode(a.durationSeconds)}</span>
      </div>

      {/* §14.2 — direct time controls and keyboard alternatives. */}
      {/* §6 (audit) — Start and Stop say the whole contract, so the two
          full-width range sliders are gone. The waveform above still shows the
          selection and its handles still drag it; these fields are the precise
          way to say the same thing, clamped so they cannot cross. */}
      <div className="audio-range-grid" data-audio-range>
        <label className="hub-field"><span>Start (seconds)</span>
          <input type="number" aria-label="Audio clip start" data-audio-start
            min={0} max={Math.max(0, a.endSeconds - effectivePolicy.stepSeconds)} step={effectivePolicy.stepSeconds}
            value={Math.round(a.startSeconds)}
            onChange={e => {
              const want = Number(e.target.value);
              if (!Number.isFinite(want)) return;
              setRange(Math.max(0, Math.min(want, a.endSeconds - effectivePolicy.stepSeconds)), a.endSeconds);
            }}
            onKeyDown={e => { if (e.key === 'ArrowLeft') { e.preventDefault(); nudge('start', -effectivePolicy.stepSeconds); } if (e.key === 'ArrowRight') { e.preventDefault(); nudge('start', effectivePolicy.stepSeconds); } }} />
        </label>
        <label className="hub-field"><span>Stop (seconds)</span>
          <input type="number" aria-label="Audio clip stop" data-audio-stop
            min={Math.min(a.durationSeconds, a.startSeconds + effectivePolicy.stepSeconds)} max={Math.round(a.durationSeconds)} step={effectivePolicy.stepSeconds}
            value={Math.round(a.endSeconds)}
            onChange={e => {
              const want = Number(e.target.value);
              if (!Number.isFinite(want)) return;
              setRange(a.startSeconds, Math.min(a.durationSeconds, Math.max(want, a.startSeconds + effectivePolicy.stepSeconds)));
            }}
            onKeyDown={e => { if (e.key === 'ArrowLeft') { e.preventDefault(); nudge('end', -effectivePolicy.stepSeconds); } if (e.key === 'ArrowRight') { e.preventDefault(); nudge('end', effectivePolicy.stepSeconds); } }} />
        </label>
        <div className="hub-field"><span>Selected</span><strong data-selected-duration>{formatTimecode(selLen)}</strong></div>
      </div>
      {!validation.ok && <p className="bench-stage-error" role="alert" data-range-problem>{validation.problem}{validation.corrected ? ` Suggested: ${formatTimecode(validation.corrected.startSeconds)}–${formatTimecode(validation.corrected.endSeconds)}.` : ''}</p>}
      {tablature && <p className="hub-fine">Tablature policy: {formatTimecode(policy.minSeconds)}–{formatTimecode(policy.maxSeconds)}. Enforced before Run, not merely shown.</p>}

      <div className="audio-source-actions hub-plan-failure-actions">
        <button type="button" className="btn btn-ghost" data-reset disabled={isWhole} onClick={() => setRange(0, a.durationSeconds)}>Reset</button>
        <button type="button" className="btn btn-ghost" data-use-full disabled={isWhole} onClick={() => setRange(0, a.durationSeconds)}>Use Full File</button>
        <button type="button" className="btn btn-primary" data-use-clip disabled={busy || isWhole || !validation.ok}
          title="Cuts exactly the selected region to a WAV in this job's contained workspace. Only those bytes are sent."
          onClick={() => void materialize()}>
          {busy ? 'Materializing…' : a.clipSha256 ? '✓ Clip materialized · Re-cut' : 'Use Clip'}
        </button>
        <button type="button" className="hub-linkbtn" onClick={onRemove}>Remove</button>
      </div>
      {problem && <p className="bench-stage-error" role="alert" data-materialize-problem>{problem}</p>}

      {/* §3.2 — the approval the owner actually reads before anything is fetched. */}
      {fallback && (
        <div className="hub-recovery audio-cda" data-audio-cda>
          <strong>This browser cannot decode {a.format}. LocAI can obtain one approved tool to do it.</strong>
          <ul>{fallback.summary.map(line => <li key={line}>{line}</li>)}</ul>
          <span className="hub-fine">
            Nothing is downloaded until you approve. Only this package, only from the approved registry, only into this job's
            contained workspace — and the clip is cut there, not in the browser.
          </span>
          <div className="hub-plan-failure-actions">
            <button type="button" className="btn btn-primary" data-audio-cda-approve disabled={busy || !jobId} onClick={() => void runFallback()}>
              {busy ? 'Acquiring…' : `Approve ${fallback.request.name}@${fallback.request.version} and cut the clip`}
            </button>
            <button type="button" className="hub-linkbtn" onClick={() => setFallback(null)}>Not now</button>
          </div>
        </div>
      )}
      {fallbackBlocked && <p className="hub-fine" data-audio-cda-blocked>{fallbackBlocked}</p>}
      {a.materializer === 'cda' && a.cdaReceipt && (
        <span className="hub-fine" data-audio-cda-receipt>
          Cut by approved tool {a.cdaReceipt.name}{a.cdaReceipt.resolvedVersion ? `@${a.cdaReceipt.resolvedVersion}` : ''} · request {a.cdaReceipt.requestId}
        </span>
      )}
    </div>
  );
}
