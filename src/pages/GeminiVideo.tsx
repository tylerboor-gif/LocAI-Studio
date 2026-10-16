import {creativeMeta,type CreativeSpendCallback} from '../utils/creativeSpend';
import {geminiVeoModelTier} from '../utils/exactPricing';
import { validateVeo, veoAllowedDurations, VEO_DURATIONS } from '../utils/generativeCapabilities';
import { ResultAction } from '../components/ResultAction';
import { useState, useEffect, useRef } from 'react';
import type { HistoryEntry } from '../types';
import { veoGenerate, veoPricePerSecond, translateGeminiError, FALLBACK_VIDEO, type GeminiModel } from '../utils/gemini';
import { CloudStudio, cloudPill } from '../components/CloudStudio';
import { captureVideoFrame } from '../utils/videoFrame';
import { GptTips } from '../components/GptTips';
import { SourcePanel } from '../components/SourcePanel';
import { ReferencePicker } from '../components/ReferencePicker';

interface Props {
  apiKey: string;
  models?: GeminiModel[];
  onGenerated: (entry: HistoryEntry) => void;
  onSpend: CreativeSpendCallback;
  injectedPrompt?: string;
  onPromptConsumed?: () => void;
  onSavePrompt?: (text: string) => void;
  onSaveNegativePrompt?: (text:string)=>void;
  injectedNegativePrompt?:string;
  onNegativePromptConsumed?:()=>void;
}

const ASPECTS = [
  { value: '16:9', label: '16:9 · landscape' },
  { value: '9:16', label: '9:16 · portrait' },
];


// ── v3.9.4 ───────────────────────────────────────────────────────────────────
// Slot was defined INSIDE the page component, so React saw a brand-new component
// type on every render and remounted all six panes each keystroke. Hoisted.
//
// The panes are a uniform WIDTH with an aspect-reactive height: a portrait
// reference stops sitting letterboxed in a square box, and keeping the width
// fixed means a mixed-aspect row reads as intentional rather than broken.
function Slot({ label, meta, value, onChange }: {
  label: string; meta: string; value: string; onChange: (uri: string) => void;
}) {
  const [ratio, setRatio] = useState(1);
  useEffect(() => {
    if (!value) { setRatio(1); return; }
    const img = new Image();
    img.onload = () => { if (img.naturalHeight) setRatio(img.naturalWidth / img.naturalHeight); };
    img.src = value;
  }, [value]);

  return (
    <div style={{ width: SLOT_W }}>
      {/* The collection picker sits ABOVE the drop zone everywhere as of v3.9.4:
          pulling from the archive is the faster path and should come first. */}
      <div style={{ marginBottom: 5 }}>
        <ReferencePicker compact label="From collection" onPick={onChange} />
      </div>
      <SourcePanel
        label={label}
        meta={meta}
        previewUrl={value || undefined}
        height={Math.round(SLOT_W / Math.max(0.5, Math.min(2, ratio)))}
        onFile={(file) => {
          const r = new FileReader();
          r.onload = () => onChange(String(r.result));
          r.readAsDataURL(file);
        }}
        onDataUri={onChange}
        onClear={() => onChange('')}
      />
    </div>
  );
}

/** Uniform slot width — see the note on Slot. */
const SLOT_W = 150;

/** A labelled group of slots. The border carries the meaning the tips panel
 *  would otherwise have to explain in prose: frames, subjects and style are
 *  three different jobs, not six interchangeable boxes. */
function SlotGroup({ title, hint, children }: {
  title: string; hint: string; children: React.ReactNode;
}) {
  return (
    <div style={{
      border: '0.5px solid var(--border)', borderRadius: 12,
      padding: '10px 12px 12px', background: 'var(--bg2)',
    }}>
      <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--accent-text)', marginBottom: 2 }}>
        {title}
      </div>
      <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', marginBottom: 9, lineHeight: 1.45 }}>
        {hint}
      </div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        {children}
      </div>
    </div>
  );
}

export function GeminiVideoPage({
  apiKey, models, onGenerated, onSpend,
  injectedPrompt, onPromptConsumed, onSavePrompt, onSaveNegativePrompt,injectedNegativePrompt,onNegativePromptConsumed,
  injectedSlot, onSlotConsumed,
}: Props & {
  injectedSlot?: { uri: string; slot: string; at: number } | null;
  onSlotConsumed?: () => void;
}) {
  const videoModels = (models && models.length) ? models : FALLBACK_VIDEO;
  const [prompt, setPrompt] = useState('');
  const [model, setModel] = useState(videoModels[0]?.id || 'veo-3.1-generate-preview');
  const [aspect, setAspect] = useState('16:9');
  const [resolution, setResolution] = useState('720p');
  const [negative, setNegative] = useState('');
  useEffect(()=>{if(injectedNegativePrompt){setNegative(injectedNegativePrompt);onNegativePromptConsumed?.();}},[injectedNegativePrompt,onNegativePromptConsumed]);
  const [duration, setDuration] = useState<number>(8);
  // Veo's current documented image inputs: first frame, optional last frame,
  // and up to three asset references. Google does not document a separate
  // `style` reference type for the Gemini REST endpoint.
  const [firstFrame, setFirstFrame] = useState('');
  const [lastFrame, setLastFrame] = useState('');
  const [subjectRefs, setSubjectRefs] = useState<string[]>([]);
  const [result, setResult] = useState('');
  const [extensionSource,setExtensionSource]=useState('');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const consumedRef = useRef('');
  const abortRef = useRef<AbortController | null>(null);

  const selected = videoModels.find(m => m.id === model);
  // Only the durations Google will accept for THIS combination are offered; a choice that forces 8s snaps back to it (plan §12.3).
  const allowedDurations = veoAllowedDurations({ resolution, extension: !!extensionSource, refs: subjectRefs.length });
  useEffect(() => { if (!allowedDurations.includes(duration as never)) setDuration(8); }, [allowedDurations.join(','), duration]);
  const capabilityError = (() => { try { validateVeo(model,resolution,!!extensionSource,subjectRefs.length,duration); if(lastFrame&&!firstFrame)return 'Add a first frame before an end frame.';if(extensionSource&&(firstFrame||lastFrame||subjectRefs.length))return 'Remove frame/reference inputs while extending a Veo result.';return ''; } catch(e) { return e instanceof Error?e.message:String(e); } })();

  useEffect(() => {
    if (!videoModels.find(m => m.id === model) && videoModels[0]) setModel(videoModels[0].id);
  }, [videoModels, model]);

  useEffect(() => {
    if (!injectedPrompt) { consumedRef.current = ''; return; }
    if (consumedRef.current === injectedPrompt) return;
    consumedRef.current = injectedPrompt;
    setPrompt(injectedPrompt);
    onPromptConsumed?.();
  }, [injectedPrompt, onPromptConsumed]);

  // v3.9.4: an image sent from the Gallery lands in the slot it was sent to.
  // Keyed on `at` so sending the same image twice still fires.
  const slotAtRef = useRef(0);
  useEffect(() => {
    if (!injectedSlot || slotAtRef.current === injectedSlot.at) return;
    slotAtRef.current = injectedSlot.at;
    const { uri, slot } = injectedSlot;
    if (slot === 'first') setFirstFrame(uri);
    else if (slot === 'last') setLastFrame(uri);
    else setSubjectRefs(prev => (prev.length < 3 ? [...prev, uri] : [uri, ...prev.slice(1)]));
    onSlotConsumed?.();
  }, [injectedSlot, onSlotConsumed]);

  async function generate() {
    if (!apiKey) { setError('Add your Gemini key in Account'); return; }
    if (!prompt.trim()) { setError('Enter a prompt'); return; }
    setLoading(true);
    setError('');
    setResult('');
    setStatus('Submitting…');
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    try {
      validateVeo(model,resolution,!!extensionSource,subjectRefs.length);
      const out = await veoGenerate({
        videoDataUri:extensionSource||undefined,
        key: apiKey,
        model,
        prompt: prompt.trim(),
        aspectRatio: aspect,
        resolution,
        negativePrompt: negative,
        imageDataUri: firstFrame || undefined,
        lastFrameDataUri: lastFrame || undefined,
        subjectRefs: subjectRefs.length ? subjectRefs : undefined,
        durationSeconds: duration,
        signal: ac.signal,
        onStatus: setStatus,
        onReceipt:receipt=>onSpend(receipt.usd??receipt.estimatedUsd??0,creativeMeta(model,'gemini-video',receipt,'video')),
      });
      // data:video so useStorage persists the clip (same path as Sora data URIs)
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = () => reject(new Error('Could not read video bytes'));
        r.readAsDataURL(out.blob);
      });
      setResult(dataUrl);
      // v6.2 — Veo 3.1 is billed per generated second, not a flat per-video fee.
      const perSecond = veoPricePerSecond(model, resolution);
      const cost = perSecond == null ? undefined : perSecond * (extensionSource ? 7 : 8);
      // Receipt callback above owns the one financial projection; Gallery estimate below stays separate.
      onGenerated({
        id: `veo-${Date.now()}`,
        provider: 'gemini',
        // v3.6: was `'text-to-video' as never`, which silenced TS2345 — but the
        // real complaint was the MISSING required inputImageUrl, not the mode.
        // The mode reflects what was actually sent, so the Gallery filters and
        // the archive record agree with the request.
        mode: extensionSource ? 'video-extend' : firstFrame ? 'image-to-video' : 'text-to-video',
        inputVideoUrl:extensionSource||undefined, resolution, duration:extensionSource?7:8,
        prompt: prompt.trim(),
        negativePrompt: geminiVeoModelTier(model)?negative||undefined:undefined,
        inputImageUrl: firstFrame || '',
        settings: [
          `Veo: ${model}`, `Aspect: ${aspect}`, `Resolution: ${resolution}`,
          firstFrame ? 'First frame: yes' : '',
          lastFrame ? 'Last frame: yes' : '',
          subjectRefs.length ? `Subject refs: ${subjectRefs.length}` : '',
        ].filter(Boolean).join(' · '),
        outputUrl: dataUrl,
        // v3.9.4 B3: this was `thumbnailUrl: dataUrl` — the ENTIRE MP4, base64,
        // written into the thumb: tier and then handed to an <img> that can
        // never display it. That is what was chewing resources on the Gallery
        // wall: every Veo card holding several MB of video in an img src.
        // TextToVideo.tsx has done this correctly since v2.x, fifty lines away
        // in another file. Read the working implementation first.
        thumbnailUrl: await captureVideoFrame(dataUrl, 480, 0.8).catch(() => ''),
        model,
        timestamp: Date.now(),
        estimatedCost: cost,
        aspectRatio: aspect,
      });
    } catch (e: any) {
      if (e?.name === 'AbortError') return;
      setError(translateGeminiError(e));
    } finally {
      setLoading(false);
      setStatus('');
    }
  }

  return (
    <CloudStudio
      headerIcon="▶"
      headerLabel="Gemini · Veo Video"
      loading={loading}
      loadingMessage={status || 'Veo is rendering…'}
      estimatedWait="~1–3 min"
      onCancel={() => abortRef.current?.abort()}
      prompt={prompt}
      onPromptChange={setPrompt}
      promptPlaceholder="Describe the video — subject, motion, camera, mood…"
      onSavePrompt={onSavePrompt}
      secondaryPrompt={geminiVeoModelTier(model)?negative:undefined}
      onSecondaryPromptChange={geminiVeoModelTier(model)?setNegative:undefined}
      secondaryPromptPlaceholder="Negative prompt — what should not appear (optional)"
      onSaveSecondaryPrompt={geminiVeoModelTier(model)&&onSaveNegativePrompt?()=>onSaveNegativePrompt(negative.trim()):undefined}
      generateLabel={loading ? 'Rendering…' : '▶ Generate video'}
      onGenerate={generate}
      generateDisabled={loading || !prompt.trim() || !!capabilityError}
      error={capabilityError || error}
      hasResult={!!result}
      resultLabel="Video"
      tips={
        <GptTips
          title="How Veo video works"
          items={[
            <>Text alone gives you a scene Veo invents. Add a <strong>first frame</strong> and it animates your image instead — that is the difference between describing a shot and continuing one.</>,
            <>Give it a <strong>first and last frame</strong> and you are specifying an interpolation: Veo works out the motion between two images you chose. Both can come straight from your Gallery.</>,
            <><strong>Asset references</strong> (up to three) guide a person, character, product, or other visible subject. Veo's Gemini REST contract does not define a separate style-reference type.</>,
            <>Clips are ~8s with native audio. Rendering is long-running, so keep this tab open; cost is an estimate only.</>,
          ]}
        />
      }
      sources={
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <SlotGroup title="Frames" hint="Where the shot starts — and optionally where it ends">
            <Slot label="First frame" meta="Makes this image → video" value={firstFrame} onChange={setFirstFrame} />
            <Slot label="Last frame" meta={firstFrame ? 'Interpolate to here' : 'Needs a first frame'}
              value={lastFrame} onChange={setLastFrame} />
          </SlotGroup>

          <SlotGroup title="Asset references" hint="Up to three — guides a person, character, product, or visible object">
            {[0, 1, 2].map(i => (
              <Slot key={i} label={`Reference ${i + 1}`} meta={i === 0 ? 'Who or what' : 'Optional'}
                value={subjectRefs[i] ?? ''}
                onChange={(uri) => setSubjectRefs(prev => {
                  const next = [...prev];
                  if (uri) next[i] = uri; else next.splice(i, 1);
                  return next.filter(Boolean);
                })} />
            ))}
          </SlotGroup>

        </div>
      }
      options={
        <>
          <select value={model} onChange={e => setModel(e.target.value)} style={cloudPill} title={selected?.id}>
            {videoModels.map(m => (
              <option key={m.id} value={m.id}>{m.label}{m.badge ? ` · ${m.badge}` : ''}</option>
            ))}
          </select>
          <select value={aspect} onChange={e => setAspect(e.target.value)} style={cloudPill}>
            {ASPECTS.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
          </select>
          <select value={resolution} onChange={e => setResolution(e.target.value)} style={cloudPill}
            title="Higher resolutions cost more and render slower">
            <option value="720p">720p</option>
            <option value="1080p" disabled={!!extensionSource}>1080p</option>
            <option value="4k" disabled={!!extensionSource||/lite/.test(model)}>4K</option>
          </select>
          <select aria-label="Duration" value={allowedDurations.includes(duration as never) ? duration : 8} onChange={e => setDuration(Number(e.target.value))} style={cloudPill}
            title={allowedDurations.length === 1 ? 'Reference images, 1080p, 4K and extension require the 8-second setting.' : 'Veo 3.1 supports 4, 6 or 8 seconds.'}>
            {VEO_DURATIONS.map(d => <option key={d} value={d} disabled={!allowedDurations.includes(d)}>{d} seconds</option>)}
          </select>

        </>
      }
      caption={[
        selected ? selected.id : '',
        firstFrame && lastFrame ? 'first → last frame interpolation'
          : firstFrame ? 'image → video'
          : 'text → video',
        subjectRefs.length ? `${subjectRefs.length} asset ref${subjectRefs.length === 1 ? '' : 's'}` : '',
        `${extensionSource ? '+7s continuation (provider request 8s · 720p)' : `${duration}s`} with native audio · cost is an estimate`,
      ].filter(Boolean).join(' · ')}
    >
      {extensionSource&&<ResultAction onClick={()=>setExtensionSource('')}>Exit extension mode · 720p · +7s</ResultAction>}
      {result&&!/lite/.test(model)&&<ResultAction onClick={()=>{setExtensionSource(result);setResolution('720p');setFirstFrame('');setLastFrame('');setSubjectRefs([]);}}>Extend this Veo result</ResultAction>}
      {result && (
        <div>
          <video src={result} controls style={{ maxWidth: '100%', borderRadius: 12, display: 'block' }} />
          <a className="btn btn-ghost" style={{ marginTop: 8, fontSize: 12, display: 'inline-block' }}
            href={result} download={`locai-veo-${Date.now()}.mp4`}>⬇ Save</a>
        </div>
      )}
    </CloudStudio>
  );
}
