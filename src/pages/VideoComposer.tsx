import React from 'react';
import { composeReferenceSets } from '../utils/referenceComposition';
import { ResultAction } from '../components/ResultAction';
import { TipsPanel } from '../components/TipsPanel';
import type { GenerationMode, HistoryEntry } from '../types';
import type { VideoResolution } from '../utils/api';
import { generateVideoComposition } from '../utils/api';
import { estimateCost, formatCost, getEstimatedWait } from '../utils/costs';
import { GenerationShell } from '../components/GenerationShell';
import { SourcePanel } from '../components/SourcePanel';
import { ResultPanel } from '../components/ResultPanel';
import { FloatingCommandBar } from '../components/FloatingCommandBar';
import { LoadingOverlay } from '../components/LoadingOverlay';
import { DropdownChip, Chip, aspectGraphic } from '../components/Chip';
import { DurationControl } from '../components/DurationControl';
import { ReferencePicker } from '../components/ReferencePicker';
import { ReferenceSetPicker } from '../components/ReferenceSetPicker';
import { VoiceSlot } from '../components/VoiceSlot';
import { captureVideoFrame } from '../utils/videoFrame';
import { collectReferenceDataUris, scaffoldPrompt } from '../utils/referenceSpec';
import { loadCollections, type CollectionDef } from '../utils/collections';
import { videoCompositionKind } from '../utils/xaiImagine';

function dataUriToFile(dataUri: string, filename: string): File {
  const [header, b64] = dataUri.split(',');
  const mime = header.match(/:(.*?);/)?.[1] ?? 'image/jpeg';
  const binary = atob(b64 ?? '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new File([bytes], filename, { type: mime });
}

function fileToPreview(file: File, cb: (uri: string) => void) {
  const r = new FileReader();
  r.onload = e => cb(String(e.target?.result ?? ''));
  r.readAsDataURL(file);
}

interface Props {
  apiKey: string;
  onGenerated: (entry: HistoryEntry) => void;
  onSavePrompt: (text: string, mode: string) => void;
  injectedPrompt?: string;
  onPromptConsumed?: () => void;
  onSpend?: (amount: number) => void;
  enqueueGeneration?: (job: { mode: string; label: string; run: () => Promise<void> }) => void;
  queueCounts?: Record<string, number>;
  injectedStartUri?: string;
  injectedEndUri?: string;
  onInjectedStartConsumed?: () => void;
  onInjectedEndConsumed?: () => void;
  onSendToCapture?: (videoUrl: string) => void;
  onContinueVideo?: (videoUrl: string) => void;
}

type Resolution = '480p' | '720p' | '1080p';

const ASPECTS = ['auto', '16:9', '9:16', '1:1', '4:3', '3:4', '21:9'];

export function VideoComposerPage({
  apiKey, onGenerated, onSavePrompt, onSpend, enqueueGeneration, queueCounts,
  injectedStartUri = '', injectedEndUri = '', onInjectedStartConsumed, onInjectedEndConsumed,
  onSendToCapture, onContinueVideo, injectedPrompt = '', onPromptConsumed,
}: Props) {
  const [prompt, setPrompt] = React.useState('');
  const [model, setModel] = React.useState('grok-imagine-video-1.5');
  const [duration, setDuration] = React.useState(6);
  const [resolution, setResolution] = React.useState<Resolution>('720p');
  const [aspectRatio, setAspectRatio] = React.useState('16:9');
  const [generateAudio, setGenerateAudio] = React.useState(true);
  const [manualVoiceIds, setManualVoiceIds] = React.useState<string[]>([]);
  const [referenceDefs, setReferenceDefs] = React.useState<CollectionDef[]>([]);
  const [roleGuidance, setRoleGuidance] = React.useState(true);
  const [firstFile, setFirstFile] = React.useState<File | null>(null);
  const [firstPreview, setFirstPreview] = React.useState('');
  const [lastFile, setLastFile] = React.useState<File | null>(null);
  const [lastPreview, setLastPreview] = React.useState('');
  const [result, setResult] = React.useState('');
  const [error, setError] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [loadingMessage, setLoadingMessage] = React.useState('Starting…');
  const [loadingProgress, setLoadingProgress] = React.useState(-1);
  const abortRef = React.useRef<AbortController | null>(null);
  const consumedStart = React.useRef('');
  const consumedEnd = React.useRef('');

  const is15 = model === 'grok-imagine-video-1.5';
  const composition = composeReferenceSets(referenceDefs, manualVoiceIds);
  const refSpec = referenceDefs.length ? composition.spec : undefined;
  const refCount = composition.spec.members.length;
  const combinedVoiceIds = composition.voiceIds;
  React.useEffect(() => {
    if (injectedPrompt) { setPrompt(injectedPrompt); onPromptConsumed?.(); }
  }, [injectedPrompt, onPromptConsumed]);
  const kind = videoCompositionKind({ firstFrame: firstPreview, lastFrame: lastPreview, referenceCount: refCount });
  const hasGuidance = refCount > 0 || combinedVoiceIds.length > 0;
  const effectiveResolution: Resolution = hasGuidance && resolution === '1080p' ? '720p' : resolution;
  const estimated = estimateCost('reference-to-video', duration, effectiveResolution, 1, model, undefined, undefined,
    refCount + (firstPreview ? 1 : 0) + (lastPreview ? 1 : 0));

  React.useEffect(() => {
    if (!is15) {
      if (lastPreview) { setLastFile(null); setLastPreview(''); }
      if (manualVoiceIds.length) setManualVoiceIds([]);
      if (resolution === '1080p') setResolution('720p');
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model]);

  React.useEffect(() => {
    if (hasGuidance && resolution === '1080p') setResolution('720p');
  }, [hasGuidance, resolution]);

  React.useEffect(() => {
    if (!injectedStartUri || consumedStart.current === injectedStartUri) return;
    consumedStart.current = injectedStartUri;
    setFirstPreview(injectedStartUri);
    try { setFirstFile(dataUriToFile(injectedStartUri, 'video-start.png')); } catch { /* bad injection stays visible for diagnosis */ }
    setTimeout(() => onInjectedStartConsumed?.(), 0);
  }, [injectedStartUri, onInjectedStartConsumed]);

  React.useEffect(() => {
    if (!injectedEndUri || consumedEnd.current === injectedEndUri) return;
    consumedEnd.current = injectedEndUri;
    setLastPreview(injectedEndUri);
    try { setLastFile(dataUriToFile(injectedEndUri, 'video-end.png')); } catch { /* bad injection stays visible for diagnosis */ }
    setTimeout(() => onInjectedEndConsumed?.(), 0);
  }, [injectedEndUri, onInjectedEndConsumed]);

  function setFirst(file: File) { setFirstFile(file); fileToPreview(file, setFirstPreview); }
  function setLast(file: File) { setLastFile(file); fileToPreview(file, setLastPreview); }
  function setFirstUri(uri: string) { setFirstPreview(uri); try { setFirstFile(dataUriToFile(uri, 'video-start.png')); } catch { setFirstFile(null); } }
  function setLastUri(uri: string) { setLastPreview(uri); try { setLastFile(dataUriToFile(uri, 'video-end.png')); } catch { setLastFile(null); } }
  function cancel() { abortRef.current?.abort(); }

  async function currentReferences(): Promise<CollectionDef[]> {
    const defs = await loadCollections();
    return referenceDefs.map(selected => {
      const live = defs.find(d => d.id === selected.id && d.reference);
      if (!live) throw new Error(selected.name + ' was deleted or is no longer a Reference Set. Remove it before generating.');
      return live;
    });
  }

  function handleSubmit() {
    const label = prompt.trim().slice(0, 60) || `${kind} video`;
    const mode = kind === 'text' ? 'text-to-video' : kind === 'start' ? 'image-to-video' : 'reference-to-video';
    if (enqueueGeneration) enqueueGeneration({ mode, label, run: runGeneration });
    else void runGeneration();
  }

  async function runGeneration() {
    setError('');
    setLoading(true);
    setLoadingProgress(-1);
    setLoadingMessage('Preparing local sources…');
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const liveDefs = await currentReferences();
      const aggregate = composeReferenceSets(liveDefs, manualVoiceIds);
      if (aggregate.capacityError) throw new Error(aggregate.capacityError);
      const spec = aggregate.spec;
      const referenceUris = spec ? await collectReferenceDataUris(spec, (done, total) => setLoadingMessage(`Preparing Reference Set ${done}/${total}…`)) : [];
      const voices = [...new Set([...(spec?.voiceIds ?? []), ...manualVoiceIds])];
      if (voices.length > 3) throw new Error('This composition contains more than 3 preset voices. Remove a voice before generating.');
      if (!is15 && (voices.length || lastFile)) throw new Error('Preset voices and pinned end frames require Imagine Video 1.5.');
      if (!is15 && firstFile && referenceUris.length) throw new Error('Classic Imagine Video cannot combine a pinned start frame with a Reference Set.');
      if (referenceUris.length > (is15 ? 7 : 3)) throw new Error(`${model} accepts at most ${is15 ? 7 : 3} reference images.`);

      const scaffold = roleGuidance && spec ? scaffoldPrompt(spec) : '';
      const wirePrompt = [scaffold, prompt.trim()].filter(Boolean).join(' ');
      if (!wirePrompt && !firstFile && !lastFile && !referenceUris.length && !voices.length) {
        throw new Error('Add a prompt, frame, Reference Set, or voice before generating.');
      }

      let billedCost = (estimated.low + estimated.high) / 2;
      const url = await generateVideoComposition({
        apiKey, model, prompt: wirePrompt, duration, resolution: effectiveResolution as VideoResolution,
        aspectRatio, firstFrameFile: firstFile ?? undefined, lastFrameFile: lastFile ?? undefined,
        referenceDataUris: referenceUris, voiceIds: voices, generateAudio: is15 ? generateAudio : undefined,
        onStatusUpdate: (message, progress) => { setLoadingMessage(message); if (progress != null) setLoadingProgress(progress); },
        signal: ctrl.signal,
        onReceipt: receipt => {
          const usd = receipt.usd ?? (receipt.confidence === 'estimated' ? receipt.estimatedUsd : undefined);
          if (usd != null && Number.isFinite(usd)) { billedCost = usd; onSpend?.(usd); }
        },
      });
      setResult(url);
      const composition = videoCompositionKind({ firstFrame: firstPreview, lastFrame: lastPreview, referenceCount: referenceUris.length });
      const sourceUris: string[] = [];
      const sourceRoles: Array<'start' | 'reference' | 'end'> = [];
      if (firstPreview) { sourceUris.push(firstPreview); sourceRoles.push('start'); }
      for (const uri of referenceUris) { sourceUris.push(uri); sourceRoles.push('reference'); }
      if (lastPreview) { sourceUris.push(lastPreview); sourceRoles.push('end'); }
      const archiveMode: GenerationMode = composition === 'text' ? 'text-to-video'
        : composition === 'start' ? 'image-to-video'
        : 'reference-to-video';
      onGenerated({
        id: crypto.randomUUID(), provider: 'xai', mode: archiveMode,
        prompt: prompt.trim(), inputImageUrl: '', inputImageUrls: sourceUris.length ? sourceUris : undefined,
        outputUrl: url, thumbnailUrl: await captureVideoFrame(url, 480, 0.8).catch(() => ''),
        duration, resolution: effectiveResolution, aspectRatio, model, timestamp: Date.now(), estimatedCost: billedCost,
        referenceCollectionId: liveDefs[0]?.id, referenceSets: aggregate.provenance, referenceGuidance: scaffold || undefined, voiceIds: voices.length ? voices : undefined,
        videoComposition: composition, videoInputRoles: sourceRoles.length ? sourceRoles : undefined,
        generateAudio: is15 ? generateAudio : undefined,
      });
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') setError('Generation cancelled.');
      else setError(e instanceof Error ? e.message : 'Video composition failed.');
      if (!(e instanceof DOMException && e.name === 'AbortError')) throw e;
    } finally {
      setLoading(false);
      if (abortRef.current === ctrl) abortRef.current = null;
    }
  }

  const refsLabel = `${refCount} / 7 reference images · ${combinedVoiceIds.length} / 3 voices`;
  const sourceGrid = (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 10 }}>
        <SourcePanel label="Start frame · exact" previewUrl={firstPreview} onFile={setFirst} onDataUri={setFirstUri}
          onClear={() => { setFirstFile(null); setFirstPreview(''); }} height={250} emptyHeight={118}
          placeholder="Optional · pin the exact first frame"
          headerExtras={<ReferencePicker label="From collection" compact onPick={setFirstUri} />} />
        <SourcePanel label="End frame · exact" previewUrl={lastPreview} onFile={setLast} onDataUri={setLastUri}
          onClear={() => { setLastFile(null); setLastPreview(''); }} height={250} emptyHeight={118}
          placeholder={is15 ? 'Optional · pin the exact ending frame' : 'Imagine Video 1.5 only'}
          headerExtras={is15 ? <ReferencePicker label="From collection" compact onPick={setLastUri} /> : undefined} />
      </div>
      <div className="pane-glass" style={{ borderRadius: 14, padding: '10px 12px', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <ReferenceSetPicker value="" onChange={(_id, def) => {
          if (!def || referenceDefs.some(d => d.id === def.id)) return;
          const next = [...referenceDefs, def];
          const check = composeReferenceSets(next, manualVoiceIds);
          if (check.capacityError) { setError(check.capacityError); return; }
          setReferenceDefs(next); setError('');
        }} maxMembers={is15 ? 7 : 3} />
        {referenceDefs.map(def => <ResultAction key={def.id} onClick={() => setReferenceDefs(v => v.filter(d => d.id !== def.id))}>{def.name} ×</ResultAction>)}
        <span style={{ fontSize: 10.5, color: 'var(--text-dimmer)' }}>{refsLabel}</span>
        {refSpec && <Chip active={roleGuidance} onClick={() => setRoleGuidance(v => !v)} title="Keep Reference Set roles meaningful by adding local plain-language guidance to the provider prompt.">{roleGuidance ? 'Roles guide prompt ✓' : 'Roles guide prompt off'}</Chip>}
        {refSpec?.voiceIds?.length ? <span style={{ fontSize: 10.5, color: 'var(--text-dimmer)' }}>{refSpec.voiceIds.length} voice{refSpec.voiceIds.length === 1 ? '' : 's'} from set</span> : null}
      </div>
      <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', padding: '0 4px' }}>
        <b style={{ color: 'var(--text-dim)' }}>{kind === 'bridge' ? 'Bridge' : kind === 'start' ? 'Start frame' : kind === 'end' ? 'End frame' : kind === 'reference' ? 'Reference guided' : kind === 'mixed' ? 'Mixed composition' : 'Text'}</b>
        {' · '}Start/end frames are pinned. Reference Set images guide identity, wardrobe, objects, setting or style without becoming the first frame.
        {kind === 'mixed' ? ' xAI’s newest generation guide documents mixed frame/reference requests; its older reference page still conflicts, so this remains a surgical smoke-test case.' : ''}
      </div>
    </>
  );

  const chips = (
    <>
      <DropdownChip label={is15 ? 'Imagine Video 1.5' : 'Imagine Video · Classic'} value={model} onChange={setModel}
        options={[
          { value: 'grok-imagine-video-1.5', label: 'Imagine Video 1.5', sublabel: 'Default · audio · exact end frame · up to 1080p' },
          { value: 'grok-imagine-video', label: 'Imagine Video · Classic', sublabel: 'Still active · cheaper · preserve working legacy path' },
        ]} />
<DurationControl value={duration} onChange={setDuration} min={1} max={15} />
      <DropdownChip label={effectiveResolution} value={effectiveResolution} onChange={v => setResolution(v as Resolution)}
        options={(is15 && !hasGuidance ? ['480p', '720p', '1080p'] : ['480p', '720p']).map(v => ({ value: v, label: v }))} />
      <DropdownChip label={aspectRatio} value={aspectRatio} onChange={setAspectRatio}
        options={ASPECTS.map(v => ({ value: v, label: v, graphic: aspectGraphic(v) }))} />
      {is15 && <VoiceSlot apiKey={apiKey} selectedIds={combinedVoiceIds} inheritedIds={composition.inherited} onChange={ids => setManualVoiceIds(ids.filter(id => !composition.inherited.includes(id)))} maxVoices={3} onSpend={onSpend} />}
      {is15 && <Chip active={generateAudio} onClick={() => setGenerateAudio(v => !v)} title="Imagine Video 1.5 generates audio by default. Turn this off to request silent output.">{generateAudio ? '🔊 Audio on' : '🔇 Silent'}</Chip>}
    </>
  );

  return (
    <GenerationShell
      header={{ icon: '◆▶', label: 'Video Composer' }}
      tips={<TipsPanel mode="video-composer" />}
      sources={sourceGrid}
      result={
        <ResultPanel hasResults={!!result} loading={loading} label={result ? `Result · ${kind} · ${duration}s ${effectiveResolution}` : 'Result'} minHeight={340}>
          {result ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center' }}>
              <video src={result} controls playsInline style={{ width: '100%', maxHeight: '68vh', objectFit: 'contain', borderRadius: 14 }} />
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {onContinueVideo && <ResultAction onClick={() => onContinueVideo(result)}>↗ Continue</ResultAction>}
                {onSendToCapture && <ResultAction onClick={() => onSendToCapture(result)}>▶◼ Capture frame</ResultAction>}
              </div>
            </div>
          ) : <div style={{ textAlign: 'center', color: 'var(--text-dimmer)', padding: 80 }}>Compose a shot from text, pinned frames, or a local Reference Set.</div>}
        </ResultPanel>
      }
      loading={loading ? <LoadingOverlay message={loadingMessage} progress={loadingProgress} estimatedWait={getEstimatedWait('reference-to-video', duration, effectiveResolution)} mode="reference-to-video" onCancel={cancel} /> : null}
      commandBar={
        <FloatingCommandBar
          prompt={prompt} onPromptChange={setPrompt} onSubmit={handleSubmit} submitLoading={loading}
          submitDisabled={loading || (!prompt.trim() && !firstFile && !lastFile && !refCount && !combinedVoiceIds.length)}
          submitLabel={kind === 'bridge' ? 'Bridge' : 'Generate video'}
          placeholder={kind === 'bridge' ? 'Optional direction for how to move from the start frame to the end frame…' : 'Describe what should happen… (optional when a frame or Reference Set is supplied)'}
          chips={chips} costHint={`≈ ${formatCost(estimated.low)} · ${getEstimatedWait('reference-to-video', duration, effectiveResolution)}`}
          onSavePrompt={prompt.trim() ? () => onSavePrompt(prompt, 'video-composer') : undefined}
          errorText={error} queuedCount={queueCounts?.[kind === 'text' ? 'text-to-video' : kind === 'start' ? 'image-to-video' : 'reference-to-video'] ?? 0}
          onCancel={cancel}
        />
      }
    />
  );
}
