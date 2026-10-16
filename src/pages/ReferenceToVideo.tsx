import {creativeMeta,type CreativeSpendCallback} from '../utils/creativeSpend';
import React, { useState, useRef } from 'react';
import type { GenerationMode, HistoryEntry } from '../types';
import type { VideoResolution } from '../utils/api';
import { estimateCost, getEstimatedWait, formatCost } from '../utils/costs';
import { referenceToVideo } from '../utils/api';
import { LoadingOverlay } from '../components/LoadingOverlay';
import { GenerationShell } from '../components/GenerationShell';
import { TipsPanel } from '../components/TipsPanel';
import { SourcePanel } from '../components/SourcePanel';
import { ResultPanel } from '../components/ResultPanel';
import { MediaLightbox } from '../components/MediaLightbox';
import { FloatingCommandBar } from '../components/FloatingCommandBar';
import { DurationControl } from '../components/DurationControl';
import { Chip, DropdownChip } from '../components/Chip';
import { captureVideoFrame } from '../utils/videoFrame';
import { ReferencePicker } from '../components/ReferencePicker';
import { type CollectionDef, loadCollections, saveCollection, isReference, referenceSummary } from '../utils/collections';
import {
  R2V_LIMITS, DEFAULT_R2V_MODEL, limitsFor, memberStatus,
  collectReferenceDataUris, referencePhrase, scaffoldPrompt, validateForGeneration,
  reconcileRemoteCache,
} from '../utils/referenceSpec';
import { idbGet } from '../utils/idb';

function proxiedVideoUrl(url: string): string {
  return url.startsWith('https://vidgen.x.ai') ? url.replace('https://vidgen.x.ai', '/xai-cdn') : url;
}

function dataUriToFile(dataUri: string, filename: string): File {
  const [h, b64] = dataUri.split(',');
  const mime = h.match(/:(.*?);/)?.[1] ?? 'image/jpeg';
  const bin = atob(b64); const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new File([bytes], filename, { type: mime });
}

interface Props {
  apiKey: string;
  onGenerated: (entry: HistoryEntry) => void;
  onSavePrompt: (text: string, mode: GenerationMode) => void;
  injectedPrompt: string;
  onPromptConsumed: () => void;
  injectedImageUri?: string;
  injectedImageSlot?: number | null;
  onImageConsumed?: () => void;
  /** Redo restores EVERY reference, not just the first */
  injectedImageUris?: string[];
  onImagesConsumed?: () => void;
  /** v4.10 8c — one-shot, mirrors injectedImageUri's pattern. Set by App's
   *  handleRedo alongside injectedImageUris (never instead of), so the ad-hoc
   *  images already act as a fallback if this collection is gone or unbuilt. */
  injectedReferenceCollectionId?: string;
  onReferenceCollectionConsumed?: () => void;
  onSpend?: CreativeSpendCallback;
  enqueueGeneration?: (job: { mode: string; label: string; run: () => Promise<void> }) => void;
  queueCounts?: Record<string, number>;
}

export function ReferenceToVideoPage({
  apiKey, onGenerated, onSavePrompt,
  injectedPrompt, onPromptConsumed,
  injectedImageUri, injectedImageSlot, onImageConsumed,
  injectedImageUris, onImagesConsumed,
  injectedReferenceCollectionId, onReferenceCollectionConsumed,
  onSpend, enqueueGeneration, queueCounts,
}: Props) {
  const [prompt, setPrompt] = useState('');
  const [files, setFiles] = useState<(File | null)[]>([null, null, null]);
  const [previews, setPreviews] = useState<string[]>(['', '', '']);
  const [duration, setDuration] = useState(6);
  const [resolution, setResolution] = useState<VideoResolution>('480p');
  // v4.10 — model now drives real limits (utils/referenceSpec.R2V_LIMITS)
  // instead of the hardcoded 'grok-imagine-video' this page used to send
  // unconditionally, per Ty's P0.1 probe: both r2v models work, with
  // different limits (see the corrected comment on api.ts's referenceToVideo).
  const [model, setModel] = useState(DEFAULT_R2V_MODEL);
  const limits = limitsFor(model);
  // v4.10 Ty Q3 — this page never had an aspect selector; without one there
  // was no way to know what aspect a reference was actually generated at, so
  // ReferenceSpec.lastAspect (which the contact sheet renders to) had nothing
  // to be set FROM. Matches TextToVideo.tsx's own default of '16:9'.
  const [aspectRatio, setAspectRatio] = useState('16:9');
  const [result, setResult] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingMsg, setLoadingMsg] = useState('');
  const [loadingPct, setLoadingPct] = useState(-1);
  const [msgKey, setMsgKey] = useState(0);
  const [error, setError] = useState('');
  const [lightboxUrl, setLightboxUrl] = useState<string>('');
  const abortRef = useRef<AbortController | null>(null);
  const consumedImageRef = useRef('');
  const consumedImagesRef = useRef('');
  const mode: GenerationMode = 'reference-to-video';
  const activeFiles = files.filter((f): f is File => f !== null);

  // ── Built-reference picker (v4.10 Phase 8) ──────────────────────────────
  // "Ad-hoc files" (selectedRefId === null) is the DEFAULT and preserves the
  // pre-v4.10 page exactly — the SourcePanel grid below only renders when no
  // built reference is selected, so that path is untouched code, not merely
  // untouched behaviour.
  const [collections, setCollections] = useState<CollectionDef[]>([]);
  const [selectedRefId, setSelectedRefId] = useState<string | null>(null);
  const [refEntryMeta, setRefEntryMeta] = useState<Record<string, { mode?: string }>>({});
  const referenceCollections = collections.filter(isReference);
  const selectedRef = referenceCollections.find(c => c.id === selectedRefId) ?? null;
  const refSpec = selectedRef?.reference;

  const [collectionsLoaded, setCollectionsLoaded] = useState(false);
  React.useEffect(() => {
    void loadCollections().then(defs => { setCollections(defs); setCollectionsLoaded(true); });
  }, []);

  // v4.10 8c — resolve a redo's referenceCollectionId once collections have
  // actually loaded (gated on collectionsLoaded, not merely on the id being
  // present) so an early id doesn't race the load and read as "not found"
  // before the real list has arrived. The ad-hoc images restored alongside
  // this (App.tsx handleRedo) are the fallback either way — found or not.
  React.useEffect(() => {
    if (!injectedReferenceCollectionId || !collectionsLoaded) return;
    const found = collections.find(c => c.id === injectedReferenceCollectionId);
    if (found && isReference(found)) {
      setSelectedRefId(found.id);
    } else {
      setError('That reference is no longer available — restored as separate files instead.');
    }
    onReferenceCollectionConsumed?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [injectedReferenceCollectionId, collectionsLoaded, collections]);

  // Small N (≤7 members) — one idbGet each, same scale reasoning as the
  // Reference Builder page (not the Gallery's idbGetAll case).
  // v4.10.3 — selecting a reference adopts the model it was built for. The two
  // values are independent by design (you may deliberately generate a 1.5
  // reference on 1.0 by dropping its voices), but they should START in
  // agreement rather than silently disagreeing until the API complains.
  React.useEffect(() => {
    if (selectedRef?.reference?.model) setModel(selectedRef.reference.model);
  }, [selectedRef?.id, selectedRef?.reference?.model]);

  React.useEffect(() => {
    if (!refSpec) { setRefEntryMeta({}); return; }
    let cancelled = false;
    void (async () => {
      const next: Record<string, { mode?: string }> = {};
      for (const m of refSpec.members) {
        try {
          const raw = await idbGet(`meta:${m.entryId}`);
          if (typeof raw === 'string' && raw) next[m.entryId] = JSON.parse(raw) as { mode?: string };
        } catch { /* memberStatus treats a missing entry as missing-entry */ }
      }
      if (!cancelled) setRefEntryMeta(next);
    })();
    return () => { cancelled = true; };
  }, [refSpec?.members.map(m => m.entryId).join(',')]);

  const refEntryMap = React.useMemo(() => new Map(Object.entries(refEntryMeta)), [refEntryMeta]);
  // v4.10.3 — validate against `model` (this page's dropdown, what actually
  // goes on the wire), not the reference's stored preference. See
  // validateForGeneration's own comment for the 400 this caused.
  const refValidation = selectedRef ? validateForGeneration(selectedRef, refEntryMap, null, model) : null;

  const cost = estimateCost(mode as 'image-to-video', duration, resolution, 1, model, undefined, undefined, 1);

  React.useEffect(() => {
    if (injectedPrompt) { setPrompt(injectedPrompt); onPromptConsumed(); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [injectedPrompt]);

  React.useEffect(() => {
    // Redo hands us the FULL set — fill slot 1, 2, 3 in order.
    if (injectedImageUris && injectedImageUris.length) {
      const key = injectedImageUris.join('|').slice(0, 120) + injectedImageUris.length;
      if (consumedImagesRef.current !== key) {
        consumedImagesRef.current = key;
        setPreviews([injectedImageUris[0] ?? '', injectedImageUris[1] ?? '', injectedImageUris[2] ?? '']);
        setFiles([null, null, null]);
        onImagesConsumed?.();
      }
      return;
    }
    if (!injectedImageUri) { consumedImageRef.current = ''; return; } // reset so the SAME image can be re-injected later (gallery redo, repeat send-to)
    if (consumedImageRef.current === injectedImageUri) return;
    consumedImageRef.current = injectedImageUri;
    // A targeted slot (◼▶¹ / ◼▶² buttons) wins; otherwise first empty.
    if (injectedImageSlot != null && injectedImageSlot >= 0 && injectedImageSlot <= 2) {
      setSlot(injectedImageSlot, injectedImageUri);
    } else {
      const idx = files.findIndex(f => f === null);
      setSlot(idx === -1 ? 2 : idx, injectedImageUri);
    }
    setTimeout(() => onImageConsumed?.(), 0);
  // v3.0: injectedImageUris was MISSING from these deps, so when Gallery redo
  // handed over the full set (leaving the singular empty) this effect never
  // re-ran and no source ever reached a pane. A derived key keeps it stable.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [injectedImageUri, (injectedImageUris ?? []).join('|').slice(0, 200)]);

  function setSlot(idx: number, dataUri: string) {
    setPreviews(p => { const n = [...p]; n[idx] = dataUri; return n; });
    try { setFiles(prev => { const n = [...prev]; n[idx] = dataUriToFile(dataUri, `ref-${idx + 1}.jpg`); return n; }); }
    catch { /* malformed */ }
  }
  function handleFileAtSlot(idx: number, file: File) {
    setFiles(prev => { const n = [...prev]; n[idx] = file; return n; });
    const reader = new FileReader();
    reader.onload = e => setPreviews(prev => { const n = [...prev]; n[idx] = e.target?.result as string; return n; });
    reader.readAsDataURL(file);
  }
  function clearSlot(idx: number) {
    setFiles(prev => { const n = [...prev]; n[idx] = null; return n; });
    setPreviews(prev => { const n = [...prev]; n[idx] = ''; return n; });
  }

  // v2.0: submissions enter the global generation queue (FIFO, one at a time).
  // The page's loading/result UI activates when this job reaches the front.
  function handleSubmit() {
    const label = (prompt || '').trim().slice(0, 60) || 'reference-to-video';
    if (enqueueGeneration) enqueueGeneration({ mode: 'reference-to-video', label, run: runGeneration });
    else void runGeneration();
  }

  // v4.10 — the ad-hoc path (no reference selected) is BYTE-FOR-BYTE what this
  // page sent before v4.10: same referenceFiles argument, same fields on
  // onGenerated. Only the branch for a selected built reference is new.
  async function runGeneration() {
    const usingRef = !!selectedRef;
    if (usingRef) {
      if (!refValidation || !refValidation.ok) return;
    } else if (activeFiles.length === 0) {
      return;
    }
    if (!prompt.trim()) return;

    setError(''); setLoading(true);
    setLoadingMsg('Starting...'); setLoadingPct(-1);
    abortRef.current = new AbortController();
    try {
      let activeRef = selectedRef;
      let refSpecNow = activeRef?.reference;
      let referenceDataUris: string[] | undefined;
      let referenceFileIds: string[] | undefined;
      if (usingRef && activeRef && refSpecNow) {
        if (refSpecNow.remoteCache) {
          try {
            const reconciled = await reconcileRemoteCache(apiKey, activeRef);
            activeRef = reconciled.def;
            refSpecNow = activeRef.reference;
            if (reconciled.changed) {
              await saveCollection(activeRef);
              setCollections(prev => prev.map(c => (c.id === activeRef!.id ? activeRef! : c)));
            }
            const ids = refSpecNow?.members.map(member => member.fileId).filter((id): id is string => !!id) ?? [];
            if (ids.length === (refSpecNow?.members.length ?? 0)) {
              referenceFileIds = ids;
              setLoadingMsg('Using verified xAI cache copies…');
            } else if (refSpecNow) {
              setLoadingMsg('An optional cache copy expired — using local Gallery images…');
              referenceDataUris = await collectReferenceDataUris(refSpecNow);
            }
          } catch {
            setLoadingMsg('Could not verify optional cache copies — using local Gallery images…');
            if (refSpecNow) referenceDataUris = await collectReferenceDataUris(refSpecNow);
          }
        } else {
          referenceDataUris = await collectReferenceDataUris(refSpecNow);
        }
      }
      // v4.10.3 — last line of defence: a model with no voice support must
      // never be sent `reference_audios`, whatever the reference stores. The
      // validator above should already have blocked this; if the two ever
      // disagree again, drop the voices rather than fail the whole generation.
      const modelVoices = limitsFor(model).maxVoices;
      const voiceIds = usingRef && modelVoices > 0 ? refSpecNow?.voiceIds : undefined;
      if (usingRef && modelVoices === 0 && (refSpecNow?.voiceIds.length ?? 0) > 0) {
        setLoadingMsg(`${model} has no voices — generating without them.`);
      }

      const url = await referenceToVideo({
        apiKey, prompt, model, aspectRatio,
        referenceFiles: usingRef ? undefined : activeFiles,
        referenceDataUris, referenceFileIds, voiceIds,
        duration, resolution,
        onStatusUpdate: (msg, pct) => { setLoadingMsg(msg); if (pct !== undefined) setLoadingPct(pct); setMsgKey(k => k + 1); },
        signal: abortRef.current.signal,
        onReceipt:receipt=>onSpend?.(receipt.usd??receipt.estimatedUsd??0,creativeMeta(model,'reference-to-video',receipt,'video')),
      });
      setResult(url);
      // The raw CDN URL is cross-origin: the <video> may load but toDataURL()
      // throws on the tainted canvas, so capture silently returned ''. The
      // proxied same-origin path captures cleanly.
      const capturedThumb = await captureVideoFrame(url, 480, 0.8).catch(() => '');
      if (!capturedThumb) console.warn('[r2v] frame capture failed — gallery card will heal from the sidebar');
      onGenerated({
        id: crypto.randomUUID(), mode, prompt,
        // v2.7: thumbnailUrl starts EMPTY so the sidebar's frame capture engages
        // and stamps the GENERATION's image into the archive (thumb:). With the
        // source preview pre-filled here, capture skipped — which is why Gallery
        // cards kept showing source 1. (inputImageUrl still keeps the source.)
        inputImageUrl: usingRef ? '' : previews[0],
        // Every reference is persisted (in:<id>:<i> + permanent prev-in:<id>:<i>),
        // so redo can restore all three instead of just the first — ad-hoc path
        // only; a built reference's members live in the collection, not here.
        inputImageUrls: usingRef ? undefined : previews.filter(Boolean),
        outputUrl: url, thumbnailUrl: capturedThumb,
        duration, resolution, model, aspectRatio,
        timestamp: Date.now(), estimatedCost: cost.low,
        referenceCollectionId: usingRef ? activeRef?.id : undefined,
        voiceIds: usingRef ? refSpecNow?.voiceIds : undefined,
      });
      // v4.10 Ty Q3 — record the aspect this reference just generated at, so
      // its NEXT contact sheet (built from the Reference Builder) matches
      // what actually came out, not a guess. Additive, best-effort: if the
      // save fails the generation itself already succeeded and is not undone.
      if (usingRef && activeRef && refSpecNow) {
        const updated: CollectionDef = {
          ...activeRef,
          reference: { ...refSpecNow, lastAspect: aspectRatio },
        };
        setCollections(prev => prev.map(c => (c.id === activeRef!.id ? updated : c)));
        void saveCollection(updated);
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') setError('Cancelled.');
      else setError(e instanceof Error ? e.message : 'Something went wrong');
      if (!(e instanceof DOMException && e.name === 'AbortError')) throw e; // let the queue chip flash red
    } finally { setLoading(false); abortRef.current = null; }
  }

  // Sources: show loaded refs + one empty slot
  const visibleSlots = (() => {
    const slots: number[] = [];
    for (let i = 0; i < 3; i++) {
      if (previews[i] || i === files.findIndex(f => f === null)) slots.push(i);
    }
    if (slots.length === 0) slots.push(0);
    return slots;
  })();

  // Reactive layout (same treatment Multi-Image got in v2.1): panes side-by-side
  // in a responsive grid, each pane's height following its image's aspect ratio.
  // v3.3.6 E2 / v3.4 B2: same fill-next + Replace labeling as Multi-Image Edit.
  const previewsRef = React.useRef(previews);
  previewsRef.current = previews;
  function pickIntoNextEmpty(uri: string) {
    const cur = previewsRef.current;
    const empty = cur.findIndex(p => !p);
    setSlot(empty === -1 ? Math.min(2, Math.max(0, cur.filter(Boolean).length - 1)) : empty, uri);
  }
  const hasEmptySlot = previews.some(p => !p) || previews.filter(Boolean).length < 3;

  // v4.10 Phase 8 — the built-reference selector always sits above the
  // sources area, "Ad-hoc files" is the default (selectedRefId === null) and
  // is exactly the pre-v4.10 behaviour below, untouched.
  const referenceSelector = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
      <span style={{ fontSize: 10.5, color: 'var(--text-dimmer)', flexShrink: 0 }}>Reference</span>
      <select value={selectedRefId ?? ''} onChange={e => setSelectedRefId(e.target.value || null)}
        title="Use a built Reference Builder reference instead of dropping files below"
        style={{ fontSize: 11.5, padding: '5px 9px', borderRadius: 999, border: '1px solid var(--border)', background: 'var(--bg3)', color: 'var(--text-dim)' }}>
        <option value="">Ad-hoc files</option>
        {referenceCollections.map(c => (
          <option key={c.id} value={c.id}>◈ {c.name} — {referenceSummary(c)}</option>
        ))}
      </select>
      {referenceCollections.length === 0 && (
        <span style={{ fontSize: 10.5, color: 'var(--text-dimmer)' }}>
          No built references yet — the Reference Builder is in the xAI sidebar.
        </span>
      )}
    </div>
  );

  const sources = selectedRef && refSpec ? (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {referenceSelector}
      {refValidation && !refValidation.ok && (
        <div style={{ fontSize: 11.5, color: 'var(--red, #e5484d)', padding: '8px 10px', borderRadius: 8, background: 'rgba(229,72,77,0.1)' }}>
          {refValidation.reason}
        </div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 8 }}>
        {refSpec.members.map((m, i) => {
          const status = memberStatus(m, refEntryMap.get(m.entryId), refSpec.remoteCache, null);
          return (
            <button key={m.entryId} type="button"
              title={`Insert "${referencePhrase(refSpec, i)}" into the prompt`}
              onClick={() => setPrompt(p => (p.trim() ? p.trim() + ' ' : '') + referencePhrase(refSpec, i))}
              style={{
                textAlign: 'left', padding: '8px 9px', borderRadius: 8, cursor: 'pointer',
                border: `1px solid ${status === 'ready' ? 'var(--border)' : 'var(--red, #e5484d)'}`,
                background: 'var(--bg3)', color: 'var(--text-dim)', fontSize: 11,
              }}>
              <div style={{ fontWeight: 600 }}>{i + 1}. {m.role}</div>
              {m.note && <div style={{ fontSize: 10, color: 'var(--text-dimmer)' }}>{m.note}</div>}
            </button>
          );
        })}
      </div>
      {/* v4.10.1 — say where voices come from either way. Silence read as
          "this reference has no voice option", when in fact voices are set in
          the Reference Builder, on another page. */}
      <div style={{ fontSize: 11, color: 'var(--text-dimmer)' }}
        title="A reference's voices are chosen in the Reference Builder, on the canvas beside its images.">
        {refSpec.voiceIds.length === 0
          ? 'No voice on this reference. Add one in the Reference Builder to have its subject speak.'
          : limitsFor(model).maxVoices === 0
            /* v4.10.3 — say it here rather than let the request fail. */
            ? `${refSpec.voiceIds.length} voice${refSpec.voiceIds.length === 1 ? '' : 's'} attached, but ${model} has no voice support — they will be left out. Switch to Imagine Video 1.5 to use them.`
            : `${refSpec.voiceIds.length} voice${refSpec.voiceIds.length === 1 ? '' : 's'} attached from this reference — change them in the Reference Builder.`}
      </div>
      <button type="button" className="btn btn-ghost" style={{ fontSize: 10.5, alignSelf: 'flex-start' }}
        onClick={() => setPrompt(scaffoldPrompt(refSpec))}
        title="Replace the prompt with a starting sentence built from this reference's roles">
        Start from my references
      </button>
    </div>
  ) : (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {referenceSelector}
      {hasEmptySlot && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <ReferencePicker label="Add next from collection" onPick={(uri) => pickIntoNextEmpty(uri)} />
          <span style={{ fontSize: 11, color: 'var(--text-dimmer)' }}>
            fills the next empty reference pane
          </span>
        </div>
      )}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
        gap: 12,
        alignItems: 'start',
      }}>
        {visibleSlots.map(idx => (
          <SourcePanel
            key={idx}
            label={`Reference ${idx + 1}`}
            meta={files[idx]?.name ?? (idx === 0 ? 'Required' : 'Optional')}
            previewUrl={previews[idx]}
            onFile={f => handleFileAtSlot(idx, f)}
            onDataUri={uri => setSlot(idx, uri)}
            onClear={() => clearSlot(idx)}
            height={248}
            autoHeight
            placeholder={`Drop reference ${idx + 1}${idx === 0 ? ' (required)' : ' (optional)'}`}
            headerExtras={
              <ReferencePicker
                compact
                label={previews[idx] ? 'Replace' : 'From collection'}
                onPick={(uri) => setSlot(idx, uri)}
              />
            }
          />
        ))}
      </div>
    </div>
  );

  const resultPanel = (
    <ResultPanel
    /* v5.0.6 — content-shaped, extrapolated from the v5.0.4 pilot on
       Image -> Image and Multi-Image Edit. An empty result pane is a container
       for absence: it should say what to do and get out of the way. The filled
       state is untouched and still governed by `minHeight`. */
    emptyHeight={132}
      loading={loading} loadingMsg={loadingMsg} loadingPct={loadingPct}
      hasResults={!!result}
      label={result ? `Result · ${duration}s ${resolution} · Reference-guided` : 'Result'}
      emptyIcon="◼▶"
      emptyTitle="Your reference-guided video will appear here"
      emptyHint={activeFiles.length > 0 ? 'Add a motion prompt below and generate' : 'Add at least one reference image'}
      actions={result ? <><button onClick={() => setLightboxUrl(proxiedVideoUrl(result))} title="View fullscreen" style={actionBtnStyle}>⛶</button><a href={result} download={`grok-r2v-${Date.now()}.mp4`} style={actionBtnStyle}>↓</a>{lightboxUrl && <MediaLightbox src={lightboxUrl} isVideo caption={prompt} onClose={() => setLightboxUrl('')} />}</> : null}
      minHeight={260}
    >
      {result && (
        <video src={proxiedVideoUrl(result)} controls autoPlay
          style={{ display: 'block', width: '100%', maxHeight: '65vh', background: '#000' }}
          onEnded={e => { e.currentTarget.pause(); }} />
      )}
    </ResultPanel>
  );

  const chips = (
    <>
      <DurationControl value={duration} onChange={setDuration} min={1} max={15} />
      <DropdownChip label={resolution} title="Output resolution. Higher looks sharper but costs more per second."
        value={resolution} onChange={v => setResolution(v as VideoResolution)}
        options={[{ value: '480p', label: '480p' }, { value: '720p', label: '720p' }]} />
      <DropdownChip label={model === DEFAULT_R2V_MODEL ? '1.5' : '1.0'}
        title={`Reference-to-video model. Limits: up to ${limits.maxImages} images, ${limits.maxVoices} voices, ${limits.maxDuration}s, ${limits.resolution}.`}
        value={model} onChange={v => setModel(v)}
        options={Object.keys(R2V_LIMITS).map(m => ({ value: m, label: m === DEFAULT_R2V_MODEL ? 'Imagine Video 1.5' : 'Imagine Video 1.0' }))} />
      <DropdownChip label={aspectRatio} title="Aspect ratio of the output video."
        value={aspectRatio} onChange={setAspectRatio}
        options={[{ value: '16:9', label: '16:9' }, { value: '9:16', label: '9:16' }, { value: '1:1', label: '1:1' }]} />
      <Chip small title="Reference images guide style and subject — they are not used as the literal first frame.">
        {selectedRef ? `${refSpec?.members.length ?? 0} ref${(refSpec?.members.length ?? 0) === 1 ? '' : 's'}` : `${activeFiles.length} ref${activeFiles.length === 1 ? '' : 's'}`}
      </Chip>
    </>
  );

  return (
    <GenerationShell
      loading={loading && (
        <LoadingOverlay key={msgKey} message={loadingMsg} progress={loadingPct}
          estimatedWait={getEstimatedWait('image-to-video', duration, resolution)}
          mode="image-to-video" onCancel={() => abortRef.current?.abort()} />
      )}
        header={{ icon: '◼▶', label: 'Reference → Video' }}
        tips={<TipsPanel mode="reference-to-video" />}
        sources={sources}
        result={resultPanel}
        commandBar={
          <FloatingCommandBar
            prompt={prompt}
            onPromptChange={setPrompt}
            onSubmit={handleSubmit}
            errorText={error}
            queuedCount={queueCounts?.['reference-to-video'] ?? 0}
            submitDisabled={
              (selectedRef ? !refValidation?.ok : activeFiles.length === 0)
              || !prompt.trim() || loading
            }
            submitLoading={loading}
            submitLabel={loading ? 'Generating' : 'Generate'}
            placeholder="Describe the motion — e.g. 'slow pan across misty mountains, in the style of the references'"
            chips={chips}
            costHint={`≈ ${formatCost(cost.low)} · references guide style, not first frame`}
            onSavePrompt={() => onSavePrompt(prompt, mode)}
          />
        }
      />
  );
}

const actionBtnStyle: React.CSSProperties = {
  background: 'var(--bg3)', border: 'none', cursor: 'pointer',
  color: 'var(--text-dim)', fontSize: 11, fontWeight: 500,
  padding: '4px 10px', borderRadius: 999, whiteSpace: 'nowrap',
  fontFamily: 'var(--font-sans)', textDecoration: 'none',
  display: 'inline-flex', alignItems: 'center',
};
