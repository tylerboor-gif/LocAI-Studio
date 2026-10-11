import { FloatingCommandBar } from './FloatingCommandBar';
import { GenerationShell } from './GenerationShell';
import { LoadingOverlay } from './LoadingOverlay';
import { TipsPanel } from './TipsPanel';
import { downloadDataUri, generationFilename } from '../utils/download';
import { claimAutoDownload } from '../utils/autoDownload';
import React from 'react';
import type { HistoryEntry } from '../types';
import { IMAGE_MODELS } from '../types';
import { generateImage, generateMultiImageEdit } from '../utils/api';
import { estimateCost, formatCost } from '../utils/costs';
import { xaiImageMaxSources, xaiImageRatiosFor } from '../utils/imageCapabilities';
import { collectReferenceDataUris, scaffoldPrompt } from '../utils/referenceSpec';
import type { CollectionDef } from '../utils/collections';
import { loadCollections } from '../utils/collections';
import { loadEditSession, type EditSessionNode } from '../utils/editSessions';
import { ReferenceSetPicker } from './ReferenceSetPicker';
import { DropdownChip, aspectGraphic } from './Chip';
import { MediaLightbox } from './MediaLightbox';
import { ReferencePicker } from './ReferencePicker';

function dataUriToFile(dataUri: string, filename: string): File {
  const [header, b64] = dataUri.split(',');
  const mime = header.match(/:(.*?);/)?.[1] ?? 'image/jpeg';
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new File([bytes], filename, { type: mime });
}

interface Props {
  apiKey: string;
  onSavePrompt?: (text: string) => void;
  injectedPrompt?: string;
  onPromptConsumed?: () => void;
  seedUri?: string;
  openSessionId?: string;
  onSeedConsumed?: () => void;
  onOpenConsumed?: () => void;
  onGenerated: (entry: HistoryEntry) => void;
  onSpend?: (amount: number) => void;
  enqueueGeneration?: (job: { mode: string; label: string; run: () => Promise<void> }) => void;
  queueCounts?: Record<string, number>;
  onQuickEdit?: (dataUri: string) => void;
  onAnimate?: (dataUri: string) => void;
}

/**
 * A persistent, LOCAL lineage over ordinary Gallery entries. No provider-side
 * conversation owns this session. Every child edit is archived normally and
 * only carries parent/session ids; reload reconstruction reads those crumbs.
 */
export function EditSessionWorkspace({
  onSavePrompt, injectedPrompt, onPromptConsumed,
  apiKey, seedUri = '', openSessionId = '', onSeedConsumed, onOpenConsumed,
  onGenerated, onSpend, enqueueGeneration, queueCounts, onQuickEdit, onAnimate,
}: Props) {
  const [sessionId, setSessionId] = React.useState('');
  const [title, setTitle] = React.useState('Edit session');
  const [rootUri, setRootUri] = React.useState('');
  const [nodes, setNodes] = React.useState<EditSessionNode[]>([]);
  const [selectedId, setSelectedId] = React.useState('');
  const [prompt, setPrompt] = React.useState('');
  React.useEffect(() => { if (injectedPrompt) { setPrompt(injectedPrompt); onPromptConsumed?.(); } }, [injectedPrompt, onPromptConsumed]);
  const [model, setModel] = React.useState('grok-imagine-image-2.0');
  const [quality, setQuality] = React.useState<'auto' | 'low' | 'medium'>('auto');
  const [aspectRatio, setAspectRatio] = React.useState('auto');
  const [imageResolution, setImageResolution] = React.useState<'1k' | '2k'>('2k');
  const [referenceCollectionId, setReferenceCollectionId] = React.useState('');
  const [referenceDef, setReferenceDef] = React.useState<CollectionDef | undefined>();
  const [roleGuidance, setRoleGuidance] = React.useState(true);
  const [loading, setLoading] = React.useState(false);
  const [restoring, setRestoring] = React.useState(false);
  const [error, setError] = React.useState('');
  const [lightbox, setLightbox] = React.useState('');
  const [compareParent, setCompareParent] = React.useState(false);
  const abortRef = React.useRef<AbortController | null>(null);
  const consumedSeed = React.useRef('');
  const consumedOpen = React.useRef('');

  const is20 = model === 'grok-imagine-image-2.0';
  const maxRefs = Math.max(0, xaiImageMaxSources(model) - 1);
  const selectedNode = nodes.find(n => n.id === selectedId);
  const sourceUri = selectedId.startsWith('root:') || !selectedId ? rootUri : (selectedNode?.outputUri || rootUri);
  const selectedParent = selectedNode?.parentId?.startsWith('root:')
    ? { outputUri: rootUri }
    : nodes.find(n => n.id === selectedNode?.parentId);
  const aspectOptions = xaiImageRatiosFor(model);
  const inputCount = 1 + (referenceDef?.reference?.members.length ?? 0);
  const cost = estimateCost('image-to-image', undefined, undefined, 1, model, imageResolution, quality, inputCount);

  const startFresh = React.useCallback((uri: string) => {
    const id = crypto.randomUUID();
    setSessionId(id);
    setTitle(`Edit session · ${new Date().toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`);
    setRootUri(uri);
    setNodes([]);
    setSelectedId(`root:${id}`);
    setPrompt('');
    setReferenceCollectionId('');
    setReferenceDef(undefined);
    setError('');
    setCompareParent(false);
  }, []);

  React.useEffect(() => {
    if (!seedUri || consumedSeed.current === seedUri) return;
    consumedSeed.current = seedUri;
    startFresh(seedUri);
    queueMicrotask(() => onSeedConsumed?.());
  }, [seedUri, onSeedConsumed, startFresh]);

  React.useEffect(() => {
    if (!openSessionId || consumedOpen.current === openSessionId) return;
    consumedOpen.current = openSessionId;
    setRestoring(true); setError('');
    void loadEditSession(openSessionId).then(snap => {
      if (!snap) { setError('That Edit Session could not be reconstructed from the Gallery archive.'); return; }
      setSessionId(snap.id); setTitle(snap.title); setRootUri(snap.rootUri); setNodes(snap.nodes);
      const last = snap.nodes[snap.nodes.length - 1];
      setSelectedId(last?.id || `root:${snap.id}`);
      if (last?.model) setModel(last.model);
      if (last?.aspectRatio) setAspectRatio(last.aspectRatio);
      if (last?.imageResolution === '1k' || last?.imageResolution === '2k') setImageResolution(last.imageResolution);
      if (last?.imageQuality) setQuality(last.imageQuality);
      if (last?.referenceCollectionId) {
        setReferenceCollectionId(last.referenceCollectionId);
        void loadCollections().then(defs => setReferenceDef(defs.find(d => d.id === last.referenceCollectionId)));
      }
    }).finally(() => { setRestoring(false); queueMicrotask(() => onOpenConsumed?.()); });
  }, [openSessionId, onOpenConsumed]);

  function chooseLocalSource(uri: string) { startFresh(uri); }
  function chooseFile(file: File) {
    const r = new FileReader();
    r.onload = () => { if (typeof r.result === 'string') startFresh(r.result); };
    r.readAsDataURL(file);
  }

  function submit() {
    if (!sourceUri || !prompt.trim() || loading) return;
    const run = async () => runEdit();
    if (enqueueGeneration) enqueueGeneration({ mode: 'image-to-image', label: `session · ${prompt.trim().slice(0, 48)}`, run });
    else void run();
  }

  async function runEdit() {
    if (!sourceUri || !prompt.trim()) return;
    const spec = referenceDef?.reference;
    if (spec && spec.members.length > maxRefs) {
      setError(`${referenceDef?.name ?? 'This Reference Set'} has ${spec.members.length} images. ${IMAGE_MODELS.find(m => m.id === model)?.label ?? model} can use the current edit plus at most ${maxRefs} supporting references. Nothing was sent.`);
      return;
    }
    setLoading(true); setError('');
    abortRef.current?.abort();
    const controller = new AbortController(); abortRef.current = controller;
    try {
      let effectivePrompt = prompt.trim();
      let referenceGuidance = '';
      let referenceUris: string[] = [];
      if (spec?.members.length) {
        referenceUris = await collectReferenceDataUris(spec);
        if (roleGuidance) {
          const guide = scaffoldPrompt(spec);
          if (guide) { referenceGuidance = guide; effectivePrompt = `${guide}\n\nEdit instruction: ${effectivePrompt}`; }
        }
      }
      let billed = cost.low;
      let outputUrls: string[];
      if (referenceUris.length) {
        const files = [dataUriToFile(sourceUri, 'edit-current.png'), ...referenceUris.map((u, i) => dataUriToFile(u, `reference-${i + 1}.jpg`))];
        outputUrls = await generateMultiImageEdit(apiKey, effectivePrompt, files, {
          signal: controller.signal, model, aspectRatio, imageResolution, n: 1,
          ...(is20 ? { quality } : {}),
          onReceipt: receipt => { const usd = receipt.usd ?? receipt.estimatedUsd; if (usd != null && Number.isFinite(usd)) { billed = usd; onSpend?.(usd); } },
        });
      } else {
        outputUrls = await generateImage(apiKey, effectivePrompt, dataUriToFile(sourceUri, 'edit-current.png'), {
          signal: controller.signal, model, aspectRatio, imageResolution, n: 1,
          ...(is20 ? { quality } : {}),
          onReceipt: receipt => { const usd = receipt.usd ?? receipt.estimatedUsd; if (usd != null && Number.isFinite(usd)) { billed = usd; onSpend?.(usd); } },
        });
      }
      const output = outputUrls[0];
      if (!output) throw new Error('xAI returned no edited image.');
      const id = crypto.randomUUID();
      const sequence = Math.max(0, ...nodes.map(n => n.sequence)) + 1;
      const parentId = selectedId || `root:${sessionId}`;
      const node: EditSessionNode = {
        id, parentId, sequence, timestamp: Date.now(), prompt: prompt.trim(), model, aspectRatio,
        imageResolution, imageQuality: is20 ? quality : undefined,
        referenceCollectionId: referenceCollectionId || undefined, referenceGuidance, outputUri: output,
      };
      if (claimAutoDownload(id)) downloadDataUri(output, generationFilename('locai-edit', { prompt: node.prompt, at: node.timestamp }), { prompt: node.prompt, model, timestamp: node.timestamp, editSessionId: sessionId, editParentId: parentId, editSequence: sequence, referenceGuidance, aspectRatio, imageResolution, imageQuality: is20 ? quality : undefined });
      setNodes(prev => [...prev, node]);
      setSelectedId(id); setPrompt(''); setCompareParent(false);
      onGenerated({
        id, provider: 'xai', mode: 'image-to-image', prompt: prompt.trim(),
        inputImageUrl: sourceUri,
        inputImageUrls: referenceUris.length ? [sourceUri, ...referenceUris] : undefined,
        outputUrl: output, thumbnailUrl: output,
        model, aspectRatio, imageResolution, imageQuality: is20 ? quality : undefined, count: 1,
        editSessionId: sessionId, editParentId: parentId, editSequence: sequence,
        editSessionTitle: title.trim() || 'Edit session', editReferenceCollectionId: referenceCollectionId || undefined,
        referenceCollectionId: referenceCollectionId || undefined, referenceGuidance: referenceGuidance || undefined,
        timestamp: Date.now(), estimatedCost: billed,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Edit failed');
      if (!(e instanceof DOMException && e.name === 'AbortError')) throw e;
    } finally { setLoading(false); }
  }

  const sessionReady = !!sessionId && !!rootUri;
  if (!sessionReady) {
    return (
      <div style={{ padding: 18, minHeight: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="card" style={{ width: 'min(760px, 100%)', padding: 22 }}>
          <div className="card-title">↳ Edit Session</div>
          <div style={{ margin: '7px 0 18px', color: 'var(--text-dim)', fontSize: 12, lineHeight: 1.55 }}>
            Branch and revisit edits without giving the provider ownership of the thread. Every generated child remains a normal Gallery entry; the session is reconstructed from relationship metadata.
          </div>
          {restoring ? <div style={{ fontSize: 12 }}>Restoring session from Gallery…</div> : (
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <label className="btn btn-primary" style={{ cursor: 'pointer' }}>Start from file<input type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; if (f) chooseFile(f); e.currentTarget.value = ''; }} /></label>
              <ReferencePicker label="Start from collection" onPick={uri => chooseLocalSource(uri)} />
              <span style={{ fontSize: 11, color: 'var(--text-dimmer)' }}>or use “Edit session” from any xAI result/Gallery image</span>
            </div>
          )}
          {error && <div style={{ marginTop: 12, fontSize: 11, color: 'var(--danger, #c33)' }}>{error}</div>}
        </div>
      </div>
    );
  }

  const renderNode = (id: string, uri: string, label: string, parent?: string) => {
    const selected = selectedId === id;
    return (
      <button key={id} onClick={() => { setSelectedId(id); setCompareParent(false); }} title={parent ? `Branch from ${parent}` : 'Original source'}
        style={{ flex: '0 0 126px', padding: 5, borderRadius: 11, border: selected ? '2px solid var(--accent)' : '1px solid var(--border)', background: selected ? 'color-mix(in srgb, var(--accent) 8%, var(--bg2))' : 'var(--bg2)', cursor: 'pointer', textAlign: 'left' }}>
        <img src={uri} alt="" style={{ width: '100%', height: 82, objectFit: 'cover', borderRadius: 7, display: 'block' }} />
        <div style={{ marginTop: 5, fontSize: 10, fontWeight: 700, color: 'var(--text)' }}>{label}</div>
        {parent && <div style={{ fontSize: 9, color: 'var(--text-dimmer)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{parent}</div>}
      </button>
    );
  };

  return <GenerationShell tips={<TipsPanel mode="image-to-image" />}
    result={
    <div style={{ minHeight: '100%', padding: '12px 14px 118px', display: 'flex', flexDirection: 'column', gap: 10 }}>
      {lightbox && <MediaLightbox src={lightbox} caption={(() => { const n = nodes.find(node => node.outputUri === lightbox); return n ? `${n.prompt}\n${new Date(n.timestamp).toLocaleString()} · ${n.model} · ${n.imageQuality ?? ''} · ${n.imageResolution ?? ''} · ${n.aspectRatio ?? ''}\nSession ${sessionId} · Edit ${n.sequence} · Parent ${n.parentId ?? 'Original'}\nReference Set: ${n.referenceCollectionId ?? 'none'}\nProvider helper guidance: ${n.referenceGuidance ?? 'none'}` : 'Original source'; })()} onClose={() => setLightbox('')} />}
      <div className="card" style={{ padding: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
          <span style={{ fontWeight: 750, fontSize: 13 }}>↳</span>
          <input value={title} onChange={e => setTitle(e.target.value)} aria-label="Edit session title"
            style={{ minWidth: 220, flex: '1 1 280px', fontSize: 13, fontWeight: 700, border: 'none', outline: 'none', background: 'transparent', color: 'var(--text)' }} />
          <span style={{ fontSize: 10, color: 'var(--text-dimmer)' }}>{nodes.length} edit{nodes.length === 1 ? '' : 's'} · local lineage</span>
        </div>
        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4, alignItems: 'center' }}>
          {renderNode(`root:${sessionId}`, rootUri, 'Original')}
          {nodes.map(n => renderNode(n.id, n.outputUri, `Edit ${n.sequence}`, n.parentId?.startsWith('root:') ? 'from Original' : `from Edit ${nodes.find(p => p.id === n.parentId)?.sequence ?? '?'}`))}
        </div>
      </div>

      <div className="card" style={{ padding: 12 }}>
        {compareParent && selectedNode && selectedParent ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
            <div><div style={{ fontSize: 10, color: 'var(--text-dimmer)', marginBottom: 5 }}>Parent</div><img src={selectedParent.outputUri} alt="parent" onClick={() => setLightbox(selectedParent.outputUri)} style={{ width: '100%', height: '58vh', objectFit: 'contain', borderRadius: 10, cursor: 'zoom-in' }} /></div>
            <div><div style={{ fontSize: 10, color: 'var(--text-dimmer)', marginBottom: 5 }}>Selected</div><img src={sourceUri} alt="selected" onClick={() => setLightbox(sourceUri)} style={{ width: '100%', height: '58vh', objectFit: 'contain', borderRadius: 10, cursor: 'zoom-in' }} /></div>
          </div>
        ) : (
          <div style={{ display: 'flex', justifyContent: 'center', minHeight: 330 }}><img src={sourceUri} alt="selected edit" onClick={() => setLightbox(sourceUri)} style={{ maxWidth: '100%', maxHeight: '63vh', objectFit: 'contain', borderRadius: 12, cursor: 'zoom-in' }} /></div>
        )}
        <div style={{ marginTop: 9, display: 'flex', justifyContent: 'center', gap: 6, flexWrap: 'wrap' }}>
          {selectedNode && <button className="btn btn-ghost" onClick={() => setCompareParent(v => !v)}>{compareParent ? 'Stage' : 'Compare parent'}</button>}
          {onQuickEdit && <button className="btn btn-ghost" onClick={() => onQuickEdit(sourceUri)}>Quick edit</button>}
          {onAnimate && <button className="btn btn-ghost" onClick={() => onAnimate(sourceUri)}>▶ Animate</button>}
          <button className="btn btn-ghost" onClick={() => { setRootUri(sourceUri); const id = crypto.randomUUID(); setSessionId(id); setNodes([]); setSelectedId(`root:${id}`); setTitle(`${title} · branch`); }}>Make new session</button>
        </div>
      </div>

      {selectedNode && <div className="pane-glass" style={{ padding: 12, whiteSpace: 'pre-wrap', fontSize: 12 }}>
        <strong>{selectedNode.prompt}</strong><br />
        {new Date(selectedNode.timestamp).toLocaleString()} · {selectedNode.model} · {selectedNode.imageQuality} · {selectedNode.imageResolution} · {selectedNode.aspectRatio}<br />
        Session {sessionId} · Edit {selectedNode.sequence} · Parent {selectedNode.parentId}<br />
        Reference Set: {selectedNode.referenceCollectionId ?? 'none'}<br />
        Provider helper guidance: {selectedNode.referenceGuidance ?? 'none'}
      </div>}
    </div>}
    loading={loading && <LoadingOverlay message="Editing selected branch…" progress={-1} estimatedWait="Waiting for xAI" mode="image-to-image" onCancel={() => abortRef.current?.abort()} />}
    commandBar={<FloatingCommandBar prompt={prompt} onPromptChange={setPrompt} onSubmit={submit}
      submitDisabled={!prompt.trim() || loading || (!!referenceDef?.reference && referenceDef.reference.members.length > maxRefs)} submitLoading={loading}
      submitLabel={selectedNode ? 'Branch from selected' : 'Generate next edit'}
      errorText={error} queuedCount={queueCounts?.['image-to-image'] ?? 0} onCancel={() => abortRef.current?.abort()}
      costHint={`Estimated ${formatCost(cost.low)}`} onSavePrompt={onSavePrompt ? () => onSavePrompt(prompt) : undefined}
      chips={      <>
        <ReferenceSetPicker value={referenceCollectionId} maxMembers={maxRefs} onChange={(id, def) => { setReferenceCollectionId(id); setReferenceDef(def); }} />
        {referenceDef?.reference?.members.length ? (
          <label style={{ fontSize: 10, color: 'var(--text-dim)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <input type="checkbox" checked={roleGuidance} onChange={e => setRoleGuidance(e.target.checked)} />
            Apply the Reference Set's role guidance to the actual xAI prompt
          </label>
        ) : null}
          <DropdownChip label={IMAGE_MODELS.find(m => m.id === model)?.label ?? model} icon="✦" value={model} onChange={v => { setModel(v); if (!xaiImageRatiosFor(v).some(r => r.value === aspectRatio)) setAspectRatio('auto'); }} options={IMAGE_MODELS.map(m => ({ value: m.id, label: m.label, sublabel: m.description }))} />
          {is20 && <DropdownChip label={`Quality: ${quality}`} icon="◑" value={quality} onChange={v => setQuality(v as 'auto' | 'low' | 'medium')} options={[{ value: 'auto', label: 'Auto' }, { value: 'medium', label: 'Medium' }, { value: 'low', label: 'Low' }]} />}
          <DropdownChip label={aspectOptions.find(a => a.value === aspectRatio)?.label ?? aspectRatio} icon={aspectGraphic(aspectRatio)} value={aspectRatio} onChange={setAspectRatio} options={aspectOptions.map(o => ({ ...o, graphic: aspectGraphic(o.value) }))} />
          <DropdownChip label={imageResolution.toUpperCase()} value={imageResolution} onChange={v => setImageResolution(v as '1k' | '2k')} options={[{ value: '1k', label: '1K' }, { value: '2k', label: '2K' }]} />
</>} />}
  />;
}
