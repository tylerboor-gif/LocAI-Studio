import {creativeMeta,type CreativeSpendCallback} from '../utils/creativeSpend';
import { useState, useEffect, useRef } from 'react';
import type { HistoryEntry } from '../types';
import { SourcePanel } from '../components/SourcePanel';
import { GptTips } from '../components/GptTips';
import { CloudStudio, cloudPill } from '../components/CloudStudio';
import { ReferencePicker } from '../components/ReferencePicker';
import { inferenceFetch, settleInferenceResponse } from '../utils/inferenceBroker';
import { newActionId, type UsageReceipt } from '../utils/requestTrace';

// ── Sora video (v2.9.5, plan item F1) ────────────────────────────────────────
// Verified shape from OpenAI's video-generation guide (Jul 2026):
//   POST /v1/videos                  → job { id, status }
//   GET  /v1/videos/{id}             → status: queued | in_progress | completed | failed
//   GET  /v1/videos/{id}/content     → the finished MP4 bytes
// Drop a source image and it becomes image-to-video via the input_reference
// file part (multipart), otherwise plain text-to-video (JSON).
//
// HONEST NOTE, surfaced in the UI: OpenAI has marked the Sora 2 models and the
// Videos API as deprecated with a shutdown date of Sep 24, 2026. Per-second
// pricing is reconciled to OpenAI's current per-second model page in v6.2.

interface Props {
  apiKey: string;
  onGenerated: (entry: HistoryEntry) => void;
  onSpend: CreativeSpendCallback;
  enqueueGeneration?: (job: { mode: string; label: string; run: () => Promise<void> }) => void;
  queueCounts?: Record<string, number>;
  injectedPrompt?: string;
  onPromptConsumed?: () => void;
  injectedImageUri?: string;
  onImageConsumed?: () => void;
  onSavePrompt?: (text: string) => void;
}

// $/second — sora-2 confirmed at ~$0.10/s in practice (Jul 26 2026); Pro is
// still an estimate. Spend is now RECORDED rather than zeroed.
const MODELS = [
  /* ⚠️ v5.4.1.1 — SORA RETIRES 24 SEP 2026, WHICH IS THIS MONTH. */
  { id: 'sora-2', label: 'Sora 2 · retires 24 Sep 2026' },
  { id: 'sora-2-pro', label: 'Sora 2 Pro · retires 24 Sep 2026' },
];
function soraPerSecond(model: string, size: string): number {
  if (model !== 'sora-2-pro') return 0.10;
  if (size === '1024x1792' || size === '1792x1024') return 0.50;
  if (size === '1080x1920' || size === '1920x1080') return 0.70;
  return 0.30;
}
const SIZES = [
  { value: '1280x720', label: '1280×720 · landscape' },
  { value: '720x1280', label: '720×1280 · portrait' },
  { value: '1024x1792', label: '1024×1792 · tall (pro)' },
  { value: '1792x1024', label: '1792×1024 · wide (pro)' },
];
// OpenAI create accepts only 4/8/12 seconds. 16/20 belong to the separate extension endpoint.
const DURATIONS = [4, 8, 12];

export function GptVideoPage({
  apiKey, onGenerated, onSpend,
  enqueueGeneration, queueCounts,
  injectedPrompt, onPromptConsumed,
  injectedImageUri, onImageConsumed, onSavePrompt,
}: Props) {
  const [prompt, setPrompt] = useState('');
  const [model, setModel] = useState('sora-2');
  const [size, setSize] = useState('1280x720');
  const [seconds, setSeconds] = useState(4); // cheapest rung by default
  // v3.9.3: Remix reworks an existing Sora generation instead of starting over.
  // lastVideoId is captured from the previous successful job so the common case
  // — "that, but slower" — is one click rather than copying an id by hand.
  const [remixId, setRemixId] = useState('');
  const [lastVideoId, setLastVideoId] = useState('');
  const [sourceUri, setSourceUri] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [result, setResult] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [progress, setProgress] = useState(-1);
  const [polls, setPolls] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState('');
  const consumedRef = useRef('');
  const consumedImgRef = useRef('');
  const abortRef = useRef<AbortController | null>(null);
  const cancelledRef = useRef(false);

  useEffect(() => {
    if (!injectedPrompt) { consumedRef.current = ''; return; }
    if (consumedRef.current === injectedPrompt) return;
    consumedRef.current = injectedPrompt;
    setPrompt(injectedPrompt);
    onPromptConsumed?.();
  }, [injectedPrompt, onPromptConsumed]);

  useEffect(() => {
    if (!injectedImageUri) { consumedImgRef.current = ''; return; }
    if (consumedImgRef.current === injectedImageUri) return;
    consumedImgRef.current = injectedImageUri;
    setSourceUri(injectedImageUri);
    setSourceName('from-history.png');
    onImageConsumed?.();
  }, [injectedImageUri, onImageConsumed]);

  const isI2V = !!sourceUri;
  const queued = queueCounts?.['gpt-video'] ?? 0;
  const perSec = soraPerSecond(model, size);
  // The tall/wide 1024x1792 pair is Pro-only; sending it to sora-2 errors out.
  const sizeInvalid = model === 'sora-2' && (size === '1024x1792' || size === '1792x1024');
  const estCost = perSec * seconds;

  function setSourceFromFile(f: File) {
    const r = new FileReader();
    r.onload = () => { setSourceUri(String(r.result)); setSourceName(f.name); };
    r.readAsDataURL(f);
  }

  async function describeError(res: Response): Promise<string> {
    const t = await res.text();
    try {
      const j = JSON.parse(t) as { error?: { message?: string } };
      const msg = j.error?.message ?? `OpenAI rejected the request (${res.status})`;
      return res.status === 403 && /verif/i.test(msg)
        ? `${msg} — Sora may require API Organization Verification at platform.openai.com`
        : msg;
    } catch { return `OpenAI rejected the request (${res.status}): ${t.slice(0, 200)}`; }
  }

  /** Sora renders run long; OpenAI 500s under load. One retry per call. */
  /** Retries once on a 5xx AND on a thrown network error — a dropped socket
   *  rejects the fetch outright, so status-only retries never caught it. */
  async function fetchWithRetry(url: string, init: RequestInit): Promise<Response> {
    try {
      const res = await fetch(url, init);
      if (res.status >= 500 && res.status < 600) {
        await new Promise(r => setTimeout(r, 2500));
        return await fetch(url, init);
      }
      return res;
    } catch (e) {
      // AbortError is the user cancelling — never retry that.
      if (e instanceof DOMException && e.name === 'AbortError') throw e;
      await new Promise(r => setTimeout(r, 2500));
      return await fetch(url, init);
    }
  }

  async function paidCreateWithRetry(url: string, init: RequestInit, actionId: string, estimatedUsd: number | null): Promise<Response> {
    const send = (attempt: number, kind: 'video' | 'retry') => inferenceFetch({
      actionId, surface: 'GPT · Sora Video', provider: 'openai', model, endpoint: url, kind, attempt, estimatedCostUsd: estimatedUsd,
      context: [{ source: 'Prompt', chars: prompt.trim().length }, ...(isI2V ? [{ source: 'Input images', items: 1 }] : [])],
      note: remixId.trim() ? 'remix · inherited duration/size' : `${seconds}s · ${size}`,
    }, url, init);
    try {
      const first = await send(1, 'video');
      if (first.status >= 500 && first.status < 600) {
        await new Promise(r => setTimeout(r, 2500));
        return send(2, 'retry');
      }
      return first;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') throw e;
      await new Promise(r => setTimeout(r, 2500));
      return send(2, 'retry');
    }
  }

  async function runGeneration() {
    setError('');
    setLoading(true);
    setProgress(-1);
    setStatusMsg('Submitting to Sora…');
    cancelledRef.current = false;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    let billingRes: Response | undefined;
    try {
      // ── 1. create the job ──
      let res: Response;
      const actionId = newActionId('sora-video');
      const requestEstimate = remixId.trim() ? null : estCost;
      if (remixId.trim()) {
        // Remix takes the parent id and a prompt; size/duration/model come from
        // the parent, so sending them would be ignored at best.
        res = await paidCreateWithRetry(`/openai/v1/videos/${encodeURIComponent(remixId.trim())}/remix`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({ prompt }),
          signal: ctrl.signal,
        }, actionId, requestEstimate);
      } else if (isI2V) {
        const blob = await fetch(sourceUri).then(r => r.blob());
        const form = new FormData();
        form.append('model', model);
        form.append('prompt', prompt);
        form.append('seconds', String(seconds));
        form.append('size', size);
        form.append('input_reference', blob, sourceName || 'reference.png');
        res = await paidCreateWithRetry('/openai/v1/videos', {
          method: 'POST', headers: { Authorization: `Bearer ${apiKey}` },
          body: form, signal: ctrl.signal,
        }, actionId, requestEstimate);
      } else {
        res = await paidCreateWithRetry('/openai/v1/videos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({ model, prompt, seconds: String(seconds), size }),
          signal: ctrl.signal,
        }, actionId, requestEstimate);
      }
      billingRes = res;
      console.log('[sora] create:', res.status, isI2V ? 'i2v (multipart)' : 't2v', { model, size, seconds });
      if (!res.ok) throw new Error(await describeError(res));
      const job = await res.json() as { id?: string; status?: string; model?: string; size?: string; seconds?: string | number };
      console.log('[sora] job created:', job.id, 'status:', job.status);
      if (!job.id) throw new Error('Sora returned no job id');
      // Remix responses carry the inherited model / resolution / duration. Use
      // those returned dimensions for the postflight receipt instead of leaving
      // a successful paid remix permanently unpriced.
      const billedModel = job.model || model;
      const billedSize = job.size || size;
      const billedSeconds = Math.max(0, Number(job.seconds ?? seconds) || 0);
      const billedCost = soraPerSecond(billedModel, billedSize) * billedSeconds;
      setLastVideoId(job.id);

      // ── 2. poll ──
      let status = job.status ?? 'queued';
      let guard = 0;
      const startedAt = Date.now();
      while (status !== 'completed' && status !== 'failed' && guard < 300) {
        if (cancelledRef.current) throw new DOMException('cancelled', 'AbortError');
        await new Promise(r => setTimeout(r, 8000));
        guard++;
        const s = await fetchWithRetry(`/openai/v1/videos/${job.id}`, { headers: { Authorization: `Bearer ${apiKey}` } });
        if (!s.ok) throw new Error(await describeError(s));
        const sj = await s.json() as { status?: string; progress?: number; error?: { message?: string } };
        // Full status object logged every poll — a failure now leaves evidence.
        console.log(`[sora] poll ${guard} (${Math.round((Date.now() - startedAt) / 1000)}s):`, sj);
        status = sj.status ?? status;
        setPolls(guard);
        setElapsed(Math.round((Date.now() - startedAt) / 1000));
        if (typeof sj.progress === 'number') setProgress(sj.progress);
        // OpenAI documents progress as "if available" — when it's absent, report
        // elapsed time and poll count instead of an animation with nothing behind it.
        setStatusMsg(
          status === 'queued'
            ? `Queued at OpenAI · ${Math.round((Date.now() - startedAt) / 1000)}s elapsed`
            : typeof sj.progress === 'number'
              ? `Rendering · ${Math.round(sj.progress)}%`
              : `Rendering · ${Math.round((Date.now() - startedAt) / 1000)}s elapsed · poll ${guard}`
        );
        if (status === 'failed') throw new Error(sj.error?.message ?? 'Sora reported the render failed');
      }
      if (status !== 'completed') throw new Error('Sora job did not complete in time');

      // ── 3. fetch the MP4 ──
      setStatusMsg('Downloading the finished video…');
      const c = await fetchWithRetry(`/openai/v1/videos/${job.id}/content`, { headers: { Authorization: `Bearer ${apiKey}` } });
      if (!c.ok) throw new Error(await describeError(c));
      console.log('[sora] content:', c.status, c.headers.get('content-type'));
      const blob = await c.blob();
      const dataUri = await new Promise<string>((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result));
        fr.onerror = () => reject(new Error('Could not read the video'));
        fr.readAsDataURL(blob);
      });

      setResult(dataUri);
      const receipt: UsageReceipt = {
        usd: billedCost, confidence: 'derived', source: 'OpenAI Sora returned model/resolution/duration × per-second list price',
        pricingAsOf: '2026-09-08', estimatedUsd: remixId.trim() ? undefined : estCost,
        serviceUnits: { video_seconds: billedSeconds },
      };
      settleInferenceResponse(res,receipt);
      const entry: HistoryEntry = {
        id: crypto.randomUUID(),
        provider: 'openai',
        mode: isI2V ? 'image-to-video' : 'text-to-video',
        prompt,
        model: billedModel,
        imageResolution: billedSize,
        duration: billedSeconds,
        outputUrl: dataUri,
        inputImageUrl: isI2V ? sourceUri : '',
        thumbnailUrl: '',
        timestamp: Date.now(),
        estimatedCost: billedCost,
        count: 1,
      } as HistoryEntry;
      onGenerated(entry);
      onSpend(billedCost,creativeMeta(billedModel,'gpt-video',receipt,'video'));

      // Auto-download, matching the xAI video tabs (CDN-free: this is local bytes)
      const a = document.createElement('a');
      a.href = dataUri;
      a.download = `sora-${Date.now()}.mp4`;
      document.body.appendChild(a); a.click(); a.remove();
    } catch (e) {
      const aborted = e instanceof DOMException && e.name === 'AbortError';
      if (billingRes) {const receipt:UsageReceipt={ estimatedUsd: remixId.trim() ? undefined : estCost, confidence: 'unknown', source: aborted ? 'Sora polling cancelled; remote job billing outcome unknown' : 'Sora job failed before a final billing receipt was available', pricingAsOf: '2026-09-08' };settleInferenceResponse(billingRes,receipt,{ status: aborted ? 'aborted' : 'unknown', note: aborted ? 'Client stopped polling' : 'Job did not complete successfully' });onSpend(0,creativeMeta(model,'gpt-video',receipt,'video'));}
      if (!aborted) console.error('[sora] failed:', e);
      setError(aborted ? 'Cancelled — the render was abandoned client-side.' : (e instanceof Error ? e.message : 'Video generation failed'));
      if (!aborted) throw e;
    } finally {
      abortRef.current = null;
      setLoading(false);
      setStatusMsg('');
      setProgress(-1);
      setPolls(0);
      setElapsed(0);
    }
  }

  function handleSubmit() {
    if (!prompt.trim() || loading) return;
    const job = { mode: 'gpt-video', label: prompt.slice(0, 40), run: runGeneration };
    if (enqueueGeneration) enqueueGeneration(job); else void runGeneration();
  }

  function handleCancel() {
    cancelledRef.current = true;
    abortRef.current?.abort();
  }

  return (
    <CloudStudio
      headerIcon="▶"
      headerLabel="GPT · Sora Video"
      loading={loading}
      loadingMessage={statusMsg || 'Sora is rendering…'}
      loadingProgress={progress}
      estimatedWait="1–4 min"
      onCancel={handleCancel}
      prompt={prompt}
      onPromptChange={setPrompt}
      promptPlaceholder="Describe the shot — subject, camera move, lighting, motion…"
      onSavePrompt={onSavePrompt}
      queuedCount={queued}
      generateLabel={loading ? '⧗ Rendering…' : remixId.trim() ? '↺ Remix' : isI2V ? '▶ Animate' : '▶ Generate video'}
      onGenerate={handleSubmit}
      generateDisabled={!prompt.trim() || loading || sizeInvalid}
      error={sizeInvalid ? 'That size is Sora 2 Pro only — pick a 720p option or switch model.' : error}
      hasResult={!!result}
      resultLabel="Video"
      tips={
        <GptTips
          title="How Sora Video works"
          items={[
            <>Describe the shot and Sora invents it. Drop a <strong>reference image</strong> and it animates yours instead — same field, different job.</>,
            <><strong>Remix</strong> reworks a finished generation rather than starting over: paste its id (or reuse your last) and describe only what should change. Size, duration and model come from the parent.</>,
            <>Start at <strong>4s (~$0.40)</strong> to test an idea before committing to longer, pricier renders. Moderation is strict — violence-adjacent wording and brand mascots get blocked.</>,
            <>Renders take minutes; the status line shows elapsed time and polls, and finished clips auto-download and join the Gallery.</>,
          ]}
        />
      }
      sources={
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <div style={{ flex: 1, minWidth: 260 }}>
            <SourcePanel
              label="Reference image (optional)"
              meta={isI2V ? sourceName : 'With one, Sora animates it instead of inventing a scene'}
              previewUrl={sourceUri}
              onFile={setSourceFromFile}
              onDataUri={uri => { setSourceUri(uri); setSourceName('injected.png'); }}
              onClear={() => { setSourceUri(''); setSourceName(''); }}
              height={190}
              autoHeight
              placeholder="Drop a reference image (optional) — turns this into image → video"
            />
            <div style={{ marginTop: 6 }}>
              <ReferencePicker label="Reference from collection"
                onPick={(uri) => { setSourceUri(uri); setSourceName('from-collection.png'); }} />
            </div>
          </div>
          <div className="card" style={{ width: 268, margin: 0 }}>
            <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-dimmer)', marginBottom: 6 }}>
              Remix an earlier render
            </div>
            <input value={remixId} onChange={e => setRemixId(e.target.value)}
              placeholder="video id (optional)" spellCheck={false}
              style={{ width: '100%', fontSize: 11.5, fontFamily: 'var(--font-mono)', padding: '6px 9px' }} />
            <div style={{ display: 'flex', gap: 6, marginTop: 7, flexWrap: 'wrap' }}>
              {lastVideoId && (
                <button className="btn btn-ghost" style={{ fontSize: 11 }}
                  onClick={() => setRemixId(lastVideoId)}
                  title={`Reuse ${lastVideoId}`}>Use last render</button>
              )}
              {remixId && (
                <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => setRemixId('')}>Clear</button>
              )}
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', marginTop: 8, lineHeight: 1.5 }}>
              With an id set, your prompt describes the CHANGE. Size, duration and
              model are inherited from the parent and the controls below are ignored.
            </div>
          </div>
        </div>
      }
      options={
        <>
          <select value={model} onChange={e => setModel(e.target.value)} style={cloudPill}>
            {MODELS.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
          <select value={size} onChange={e => setSize(e.target.value)} style={cloudPill}>
            {SIZES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
          <span style={{ position: 'relative', width: 170, display: 'inline-block', paddingBottom: 11 }}>
            <input
              type="range" min={0} max={DURATIONS.length - 1} step={1}
              value={DURATIONS.indexOf(seconds) === -1 ? 0 : DURATIONS.indexOf(seconds)}
              onChange={e => setSeconds(DURATIONS[Number(e.target.value)])}
              title={`${seconds}s ≈ $${(perSec * seconds).toFixed(2)}`}
              style={{ width: '100%', accentColor: 'var(--accent)', cursor: 'pointer', display: 'block' }} />
            {DURATIONS.map((d, i) => (
              <span key={d} style={{
                position: 'absolute', bottom: -1, left: `${(i / (DURATIONS.length - 1)) * 100}%`,
                transform: 'translateX(-50%)', fontSize: 8.5, lineHeight: 1,
                color: d === seconds ? 'var(--accent-text)' : 'var(--text-dimmer)',
                fontWeight: d === seconds ? 700 : 400,
              }}>{d}s</span>
            ))}
          </span>
        </>
      }
      caption={
        (remixId.trim()
          ? `Remixing ${remixId.trim().slice(0, 18)}… — prompt describes the change`
          : `≈ $${estCost.toFixed(2)} for ${seconds}s at $${perSec.toFixed(2)}/s (${model}) — recorded in your ledger`)
        + (loading && polls > 0 ? ` · ${elapsed}s elapsed, ${polls} polls` : '')
      }
      notice="Heads up: OpenAI has deprecated the Sora 2 models and Videos API, with shutdown announced for Sep 24, 2026."

    >
      {result && (
        <video src={result} controls loop style={{ width: '100%', borderRadius: 12, display: 'block' }} />
      )}
    </CloudStudio>
  );
}
