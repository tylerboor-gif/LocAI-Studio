// ── Reference Builder (v4.10) ────────────────────────────────────────────────
//
// A Reference is a Collection with a reference block attached (build plan
// §0.1(1)) — not a parallel object with its own store. This page is where that
// block gets edited: pick up to 7 images from a collection, say what each one
// is for, pick up to 3 voices, Build. Building does two things, both local by
// default:
//   1. Renders a contact sheet on canvas (utils/contactSheet.ts) — no network
//      call — which becomes a real Gallery entry and the collection's chip
//      thumbnail.
//   2. Prepares the reference's data for generation. Nothing is uploaded to
//      xAI unless this specific reference's "keep uploaded copies" toggle is
//      on (default OFF — build plan D4). With it off, images are re-sent as
//      base64 with every generation, exactly like the pre-v4.10 ad-hoc path.
//
// "Re-build an existing reference" is simply opening any collection here —
// there is no separate creation flow, because there is no separate object.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  type CollectionDef, type ReferenceRole, type ReferenceSpec,
  loadCollections, subscribeCollections, saveCollection, isReference, referenceSummary,
  ROLE_LABELS,
} from '../utils/collections';
import {

  memberStatus, statusExplanation, type MemberStatus,
  syncRemoteCache, verifyRemoteCache, clearRemoteCache,
  collectReferenceDataUris, referencePhrase, scaffoldPrompt,
} from '../utils/referenceSpec';
import { renderContactSheet, saveSheetToArchive, type SheetInput } from '../utils/contactSheet';
import { listVoices, type XaiVoice } from '../utils/xaiVoices';
import { playVoicePreview } from '../components/VoiceSlot';
import { useArchiveThumb } from '../utils/archiveThumb';
import { idbGet } from '../utils/idb';
import type { HistoryEntry } from '../types';
import { RailIntro } from '../components/RailSettings';

interface Props {
  apiKey: string;
  settingsRailEl?: HTMLElement | null;
  /** v4.10 — keep-alive page; only the visible instance may write to the
   *  shared rail host (C3). Gallery and Compare gate the same way. */
  active?: boolean;
  focusCollectionId?: string;
  onFocusConsumed?: () => void;
  onAddEntry: (entry: HistoryEntry) => unknown;
  onUseInVideo?: () => void;
  /** v4.10.1 — voice previews are billed TTS calls; report them like any
   *  other spend so nothing this app charges goes uncounted. */
  onSpend?: (usd: number) => void;
}

/** Minimal shape read from `meta:<id>` for a member — just enough for
 *  memberStatus() and the card's own display. Not the full ArchiveRecord;
 *  this page does not need the rest. */
interface MemberMeta {
  mode?: string;
  prompt?: string;
}

const EMPTY_SPEC: ReferenceSpec = {
  members: [], voiceIds: [], remoteCache: false, builtAt: 0, revision: 0,
};

const ROLE_OPTIONS: ReferenceRole[] = ['subject', 'outfit', 'object', 'location', 'style', 'other'];

export function ReferenceBuilderPage({
  apiKey, settingsRailEl, active = true, focusCollectionId, onFocusConsumed,
  onAddEntry, onUseInVideo, onSpend,
}: Props) {
  const [collections, setCollections] = useState<CollectionDef[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [memberMetas, setMemberMetas] = useState<Record<string, MemberMeta>>({});
  const [liveFileIds, setLiveFileIds] = useState<Set<string> | null>(null); // null = unverified this session
  const [busy, setBusy] = useState<string | null>(null); // status line during Build
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [voices, setVoices] = useState<XaiVoice[] | null>(null);
  const [voicesError, setVoicesError] = useState('');
  const [previewDialogue, setPreviewDialogue] = useState('Hello! This is a preview of my voice for your next scene.');
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const previewAbort = useRef<AbortController | null>(null);
  const previewAudioEl = useRef<HTMLAudioElement | null>(null);
  const previewUrl = useRef<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setCollections(await loadCollections());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void reload(); return subscribeCollections(() => { void reload(); }); }, [reload]);
  useEffect(() => { if (selectedId && !collections.some(c => c.id === selectedId)) setSelectedId(null); }, [collections, selectedId]);

  // Deep link from a Gallery chip's "Open in Builder" action (Phase 10).
  useEffect(() => {
    if (!focusCollectionId || loading) return;
    if (collections.some(c => c.id === focusCollectionId)) setSelectedId(focusCollectionId);
    onFocusConsumed?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusCollectionId, loading, collections]);

  useEffect(() => {
    if (!selectedId && collections.length) setSelectedId(collections[0].id);
  }, [collections, selectedId]);

  const selected = collections.find(c => c.id === selectedId) ?? null;
  const spec = selected?.reference ?? EMPTY_SPEC;

  // Reset per-session verification state on collection switch — a fileId
  // verified live for one reference says nothing about another.
  useEffect(() => { setLiveFileIds(null); setError(''); }, [selectedId]);

  // Load meta for this reference's members whenever the member LIST changes
  // (not on every keystroke elsewhere) — small N (≤7), one idbGet each is fine
  // at this scale (unlike the Gallery's 4,200-entry case, which is why THAT
  // uses idbGetAll instead).
  const memberIdsKey = spec.members.map(m => m.entryId).join(',');
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const ids = memberIdsKey ? memberIdsKey.split(',') : [];
      const next: Record<string, MemberMeta> = {};
      for (const id of ids) {
        try {
          const raw = await idbGet(`meta:${id}`);
          if (typeof raw === 'string' && raw) next[id] = JSON.parse(raw) as MemberMeta;
        } catch { /* treated as missing-entry by memberStatus */ }
      }
      if (!cancelled) setMemberMetas(next);
    })();
    return () => { cancelled = true; };
  }, [memberIdsKey]);

  const entryMap = useMemo(() => {
    const m = new Map<string, { mode?: string }>();
    for (const [id, meta] of Object.entries(memberMetas)) m.set(id, { mode: meta.mode });
    return m;
  }, [memberMetas]);

  const limits = { maxImages: 7, maxVoices: 3 };

  function patchSpec(patch: Partial<ReferenceSpec>) {
    if (!selected) return;
    const next: CollectionDef = {
      ...selected,
      reference: { ...spec, ...patch, revision: (spec.revision ?? 0) + 1 },
    };
    setCollections(prev => prev.map(c => (c.id === selected.id ? next : c)));
    void saveCollection(next);
  }

  // ── Voices (rail) ───────────────────────────────────────────────────────
  useEffect(() => {
    if (!apiKey) return;
    let cancelled = false;
    setVoicesError('');
    void listVoices(apiKey).then(
      v => { if (!cancelled) setVoices(v); },
      e => { if (!cancelled) setVoicesError(e instanceof Error ? e.message : 'Failed to load voices.'); }
    );
    return () => { cancelled = true; };
  }, [apiKey]);

  const stopPreview = useCallback(() => {
    previewAbort.current?.abort();
    previewAbort.current = null;
    previewAudioEl.current?.pause();
    if (previewUrl.current) { URL.revokeObjectURL(previewUrl.current); previewUrl.current = null; }
    setPreviewingId(null);
  }, []);

  useEffect(() => () => stopPreview(), [stopPreview]);

  async function handlePreview(v: XaiVoice) {
    stopPreview();
    setPreviewingId(v.voiceId);
    const ctrl = new AbortController();
    previewAbort.current = ctrl;
    try {
      const blob = await playVoicePreview(apiKey, v, ctrl.signal, onSpend, previewDialogue);
      if (ctrl.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      previewUrl.current = url;
      // One reused <audio> element — no AudioContext, which Safari suspends
      // when created outside a click handler. This IS the click handler.
      if (!previewAudioEl.current) previewAudioEl.current = new Audio();
      previewAudioEl.current.src = url;
      await previewAudioEl.current.play();
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) {
        setError(e instanceof Error ? e.message : 'Preview failed.');
      }
    } finally {
      if (previewAbort.current === ctrl) setPreviewingId(null);
    }
  }

  function toggleVoice(id: string) {
    const has = spec.voiceIds.includes(id);
    if (!has && spec.voiceIds.length >= limits.maxVoices) return;
    patchSpec({ voiceIds: has ? spec.voiceIds.filter(v => v !== id) : [...spec.voiceIds, id] });
  }

  async function handleToggleRemoteCache(next: boolean) {
    if (!selected) return;
    if (!next && spec.members.some(m => m.fileId)) {
      if (!window.confirm(
        'Turn off uploads for this reference? Its images will be deleted from xAI and sent fresh with each generation instead.'
      )) return;
      setBusy('Removing uploaded copies…');
      try {
        const updated = await clearRemoteCache(apiKey, selected);
        setCollections(prev => prev.map(c => (c.id === selected.id ? updated : c)));
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to clear uploads.');
      } finally {
        setBusy(null);
      }
      return;
    }
    patchSpec({ remoteCache: next });
  }

  // ── Member editing ──────────────────────────────────────────────────────

  const [uploading, setUploading] = useState(false);

  /**
   * v4.10.1 — upload a file straight into a reference.
   *
   * The file is filed into the ARCHIVE first and only then designated a
   * member, because a reference member is an archive entry id: anything else
   * would be a second, invisible library sitting outside the spine. It also
   * joins this collection, so it is findable in the Gallery afterwards rather
   * than existing only inside a reference.
   */
  async function handleUpload(files: FileList | null) {
    if (!files?.length || !selected) return;
    setUploading(true);
    setError('');
    try {
      const room = limits.maxImages - spec.members.length;
      if (files.length > room) throw new Error(`Only ${room} image slots remain. Select fewer files; none were added.`);
      const chosen = Array.from(files);
      if (!chosen.length) {
        setError(`This reference already has its maximum of ${limits.maxImages} images.`);
        return;
      }
      const addedIds: string[] = [];
      for (const file of chosen) {
        if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) {
          setError(`${file.name} is not a PNG, JPEG or WebP image.`);
          continue;
        }
        const dataUri = await new Promise<string>((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(r.result as string);
          r.onerror = () => reject(new Error('read failed'));
          r.readAsDataURL(file);
        });
        const id = crypto.randomUUID();
        onAddEntry({
          id,
          mode: 'image-to-image',
          provider: 'local',
          prompt: `Uploaded reference — ${file.name}`,
          inputImageUrl: '',
          outputUrl: dataUri,
          thumbnailUrl: dataUri,
          timestamp: Date.now(),
          estimatedCost: 0,
          collections: [selected.id],
        } as HistoryEntry);
        addedIds.push(id);
      }
      if (addedIds.length) {
        patchSpec({
          members: [...spec.members, ...addedIds.map(entryId => ({ entryId, role: 'subject' as ReferenceRole }))],
        });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  }

  function addMember(entryId: string) {
    if (!selected || spec.members.some(m => m.entryId === entryId)) return;
    if (spec.members.length >= limits.maxImages) {
      setError(`A Reference Set takes at most ${limits.maxImages} reference images.`);
      return;
    }
    patchSpec({ members: [...spec.members, { entryId, role: 'subject' }] });
  }

  function removeMember(entryId: string) {
    patchSpec({ members: spec.members.filter(m => m.entryId !== entryId) });
  }

  function setRole(entryId: string, role: ReferenceRole) {
    patchSpec({ members: spec.members.map(m => (m.entryId === entryId ? { ...m, role } : m)) });
  }

  function setNote(entryId: string, note: string) {
    patchSpec({ members: spec.members.map(m => (m.entryId === entryId ? { ...m, note } : m)) });
  }

  function reorder(from: number, to: number) {
    if (from === to) return;
    const next = [...spec.members];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    patchSpec({ members: next });
  }

  // ── Build ───────────────────────────────────────────────────────────────

  async function handleBuild() {
    if (!selected) return;
    setError(''); setBusy('Preparing…');
    try {
      let def = selected;

      if (spec.remoteCache) {
        try {
          def = await syncRemoteCache(apiKey, def, (msg) => setBusy(msg));
        } catch (e) {
          const partial = (e as { partialResult?: CollectionDef }).partialResult;
          if (partial) {
            def = partial;
            setCollections(prev => prev.map(c => (c.id === def.id ? def : c)));
            void saveCollection(def);
          }
          throw e;
        }
      }

      setBusy('Rendering contact sheet…');
      const activeSpec = def.reference ?? spec;
      const dataUris = await collectReferenceDataUris(activeSpec, (done, total) =>
        setBusy(`Reading reference ${done} of ${total}…`));
      const voiceNames = activeSpec.voiceIds
        .map(id => voices?.find(v => v.voiceId === id)?.name ?? id);
      const sheetInput: SheetInput = {
        name: def.name,
        members: activeSpec.members.map((m, i) => ({ dataUri: dataUris[i], role: m.role, note: m.note })),
        voiceNames,
        aspect: activeSpec.lastAspect as SheetInput['aspect'],
      };
      const sheet = await renderContactSheet(sheetInput);
      const sheetEntryId = await saveSheetToArchive(sheet, def, onAddEntry, activeSpec.sheetEntryId);

      const finalDef: CollectionDef = {
        ...def,
        reference: { ...activeSpec, sheetEntryId, builtAt: Date.now(), revision: (activeSpec.revision ?? 0) + 1 },
      };
      await saveCollection(finalDef);
      setCollections(prev => prev.map(c => (c.id === finalDef.id ? finalDef : c)));
      setToast('Reference built.');
      window.setTimeout(() => setToast(''), 2600);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Build failed.');
    } finally {
      setBusy(null);
    }
  }

  function handleUnbuildReference() {
    if (!selected) return;
    if (!window.confirm('Unbuild this reference? Its images stay in the collection and the contact sheet stays in the Gallery — only the reference recipe (roles, voices, upload state) is cleared.')) return;
    const next: CollectionDef = { ...selected };
    delete next.reference;
    setCollections(prev => prev.map(c => (c.id === selected.id ? next : c)));
    void saveCollection(next);
  }

  async function handleVerify() {
    if (!selected || !apiKey) return;
    setBusy('Checking uploaded files…');
    try {
      const { def, live, missing, expired, changed } = await verifyRemoteCache(apiKey, selected);
      setLiveFileIds(live);
      if (changed) {
        await saveCollection(def);
        setCollections(prev => prev.map(c => (c.id === def.id ? def : c)));
      }
      const cleared = missing.length + expired.length;
      setToast(cleared
        ? `${cleared} stale uploaded cop${cleared === 1 ? 'y' : 'ies'} cleared; local Gallery images are intact.`
        : 'Uploaded copies are current.');
      window.setTimeout(() => setToast(''), 2600);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not verify uploads.');
    } finally {
      setBusy(null);
    }
  }

  const memberCount = spec.members.length;
  const scaffold = memberCount ? scaffoldPrompt(spec) : '';

  // ── Rail content ─────────────────────────────────────────────────────────
  const railContent = (
    <div style={{ fontSize: 12, display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* v4.10.1 — the voice picker moved OUT of the rail and onto the
          canvas (VoicePicker, below). It is a composition decision, not a
          setting, and it was crammed into a 320px scroll box while the main
          area sat empty. What stays here is storage and the danger zone —
          the two things that genuinely are settings. */}
      <RailIntro>
        Voices are picked on the canvas, beside the reference images.
      </RailIntro>

      <div style={{ height: 1, background: 'var(--border)' }} />

      <div>
        <div className="field-label" style={{ marginBottom: 6 }}>Storage</div>
        <label title="Off (default): images stay on this machine and are sent fresh with every generation, exactly like before v4.10. On: images upload once and are reused, which costs remote storage on your xAI account."
          style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5, cursor: 'pointer' }}>
          <input type="checkbox" checked={spec.remoteCache} disabled={!apiKey || !selected}
            onChange={e => void handleToggleRemoteCache(e.target.checked)} />
          Keep uploaded copies on xAI
        </label>
        {spec.remoteCache && (
          <button className="btn btn-ghost" style={{ fontSize: 10.5, marginTop: 6 }}
            onClick={() => void handleVerify()} disabled={!apiKey}>
            Check upload status
          </button>
        )}
      </div>

      {selected && isReference(selected) && (
        <>
          <div style={{ height: 1, background: 'var(--border)' }} />
          <button className="btn btn-ghost" style={{ fontSize: 11, color: 'var(--red, #e5484d)' }}
            onClick={handleUnbuildReference}>
            Unbuild Reference
          </button>
          <div style={{ fontSize: 10, color: 'var(--text-dimmer)', lineHeight: 1.5 }}>
            Keeps the collection, its images and the contact sheet. Only clears the recipe.
          </div>
        </>
      )}

    </div>
  );

  return (
    <div className="rb-workspace" style={{ display: 'flex', gap: 0, height: '100%', minHeight: 0 }}>
      {/* ── Left: your references ─────────────────────────────────────── */}
      <div style={{
        width: 220, flexShrink: 0, borderRight: '1px solid var(--border)',
        overflowY: 'auto', overscrollBehavior: 'contain', minHeight: 0, padding: '4px 10px 20px 0',
      }}>
        <div className="field-label" style={{ margin: '6px 0 8px' }}>Your Reference Sets</div>
        {loading && <div style={{ fontSize: 11, color: 'var(--text-dimmer)' }}>Loading…</div>}
        {!loading && !collections.length && (
          <div style={{ fontSize: 11, color: 'var(--text-dimmer)', lineHeight: 1.5 }}>
            No collections yet. Star or file images into a collection from the Gallery, then come back here to build one into a reference.
          </div>
        )}
        {collections.filter(c => isReference(c)).map(c => (
          <button key={c.id} onClick={() => setSelectedId(c.id)}
            style={{
              display: 'block', width: '100%', textAlign: 'left', padding: '8px 9px', marginBottom: 4,
              borderRadius: 8, border: '1px solid var(--border)',
              background: c.id === selectedId ? 'var(--accent-bg)' : 'var(--bg3)', cursor: 'pointer',
            }}>
            <div style={{ fontSize: 12, fontWeight: 600 }}>◈ {c.name}</div>
            <div style={{ fontSize: 10, color: 'var(--text-dimmer)' }}>{referenceSummary(c)}</div>
          </button>
        ))}
        {collections.some(c => !isReference(c)) && (
          <>
            <div className="field-label" style={{ margin: '14px 0 8px' }}>Not yet built</div>
            {collections.filter(c => !isReference(c)).map(c => (
              <button key={c.id} onClick={() => setSelectedId(c.id)}
                style={{
                  display: 'block', width: '100%', textAlign: 'left', padding: '8px 9px', marginBottom: 4,
                  borderRadius: 8, border: '1px dashed var(--border)',
                  background: c.id === selectedId ? 'var(--accent-bg)' : 'transparent', cursor: 'pointer',
                }}>
                <div style={{ fontSize: 12 }}>{c.name}</div>
                <div style={{ fontSize: 10, color: 'var(--text-dimmer)' }}>Build this into a Reference Set</div>
              </button>
            ))}
          </>
        )}
      </div>

      {/* ── Centre: the selected reference ────────────────────────────── */}
      <div style={{ flex: 1, minWidth: 0, minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain', padding: '4px 8px 40px 18px' }}>
        {!selected ? (
          <div style={{ fontSize: 12, color: 'var(--text-dimmer)', marginTop: 40 }}>
            Select a collection on the left, or create one from the Gallery first.
          </div>
        ) : (
          <>
            {/* v6.4 (A5) — a bounded two-column header: the name truncates, the
                Build action never wraps under it. */}
            <div className="rb-head">
              <div className="rb-head-title">
                <h2 title={selected.name}>{selected.name}</h2>
                <span>{memberCount} of {limits.maxImages} used</span>
              </div>
              <button className="btn btn-primary" disabled={!!busy || (memberCount === 0 && spec.voiceIds.length === 0)}
                onClick={() => void handleBuild()} title="Prepare this reference and generate its contact sheet">
                {busy ?? 'Build Reference Set'}
              </button>
            </div>

            <div style={{ fontSize: 11.5, color: 'var(--text-dim)', lineHeight: 1.55, maxWidth: 640, marginBottom: 14 }}>
              A Reference Set turns this Collection into reusable local ingredients — people, wardrobe, objects, places and styles.
              Pick up to {limits.maxImages} images, say what each one is for, then Build.
              Building makes a reference sheet you can see in the Gallery and saves the recipe for image edits and video composition.
              Your images stay on this machine unless you turn on the upload option in the rail.
            </div>

            <div style={{ fontSize: 11, color: 'var(--text-dim)', marginBottom: 16 }}>Up to 7 images · 3 voices · destination enforces its own limits</div>

            {error && (
              <div style={{ fontSize: 11.5, color: 'var(--red, #e5484d)', marginBottom: 12, padding: '8px 10px', borderRadius: 8, background: 'rgba(229,72,77,0.1)' }}>
                {error}
              </div>
            )}
            {toast && (
              <div style={{ fontSize: 11.5, color: 'var(--green, #30a46c)', marginBottom: 12 }}>
                ✓ {toast}
              </div>
            )}

            {/* Member grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 10, marginBottom: 20 }}>
              {spec.members.map((m, i) => (
                <MemberCard key={m.entryId} index={i} member={m}
                  status={memberStatus(m, entryMap.get(m.entryId), spec.remoteCache, liveFileIds)}
                  onRoleChange={role => setRole(m.entryId, role)}
                  onNoteChange={note => setNote(m.entryId, note)}
                  onRemove={() => removeMember(m.entryId)}
                  onMoveLeft={i > 0 ? () => reorder(i, i - 1) : undefined}
                  onMoveRight={i < spec.members.length - 1 ? () => reorder(i, i + 1) : undefined}
                />
              ))}
              {memberCount < limits.maxImages && (
                <AddMemberTile
                  collectionId={selected.id}
                  existingIds={spec.members.map(m => m.entryId)}
                  onPick={addMember}
                  onUpload={files => void handleUpload(files)}
                  uploading={uploading}
                />
              )}
            </div>

            {/* v4.10.1 — voices live here now, always visible, beside the
                images they belong with. Ty: "Empty space is potential." */}
            <div style={{ marginBottom: 20 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 8 }}>
                <div className="field-label">Voice</div>
                <span style={{ fontSize: 10.5, color: 'var(--text-dimmer)' }}>
                  {limits.maxVoices === 0
                    ? 'No voice slots available.'
                    : `Optional. Up to ${limits.maxVoices}. Gives this reference's subject a speaking voice; leave empty for silent video.`}
                </span>
                <div style={{ flex: 1 }} />
                {spec.voiceIds.length > 0 && (
                  <span style={{ fontSize: 10.5, color: 'var(--accent-text)', fontWeight: 600 }}>
                    {spec.voiceIds.length} selected
                  </span>
                )}
              </div>

              <label style={{ display: 'block', fontSize: 12, marginBottom: 12 }}>Preview dialogue (audition only; not a generation instruction)
                <textarea value={previewDialogue} onChange={e => setPreviewDialogue(e.target.value)} rows={2} style={{ width: '100%' }} />
                <small>Same voice + exact text replays from cache at $0. New text uses billed voice synthesis.</small>
              </label>
              {!apiKey && (
                <div style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>
                  Add your xAI API key on the Account tab to load voices.
                </div>
              )}
              {apiKey && voicesError && (
                <div style={{ fontSize: 11.5, color: 'var(--red, #e5484d)' }}>{voicesError}</div>
              )}
              {apiKey && !voicesError && voices === null && (
                <div style={{ fontSize: 11.5, color: 'var(--text-dimmer)' }}>Loading voices…</div>
              )}
              {apiKey && voices && limits.maxVoices > 0 && (
                <div style={{
                  display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 8,
                }}>
                  {voices.map(v => {
                    const on = spec.voiceIds.includes(v.voiceId);
                    const disabled = !on && spec.voiceIds.length >= limits.maxVoices;
                    return (
                      <label key={v.voiceId}
                        title={disabled
                          ? `${limits.maxVoices} voices is the API maximum — deselect one first`
                          : `${v.name}${v.blurb ? ' — ' + v.blurb : ''}. Press ▶ to hear it.`}
                        style={{
                          display: 'flex', alignItems: 'center', gap: 9, padding: '9px 11px',
                          borderRadius: 10, border: `1px solid ${on ? 'var(--accent)' : 'var(--border)'}`,
                          background: on ? 'var(--accent-bg)' : 'var(--bg3)',
                          opacity: disabled ? 0.45 : 1, cursor: disabled ? 'not-allowed' : 'pointer',
                          transition: 'border-color .15s, background .15s',
                        }}>
                        <input type="checkbox" checked={on} disabled={disabled}
                          onChange={() => toggleVoice(v.voiceId)} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 600, fontSize: 12 }}>
                            {v.name}
                            {v.custom && <span style={{ color: 'var(--text-dimmer)', fontWeight: 400 }}> · yours</span>}
                          </div>
                          {v.blurb && (
                            <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', lineHeight: 1.35 }}>{v.blurb}</div>
                          )}
                        </div>
                        <button type="button" title={`Hear ${v.name}`}
                          onClick={e => { e.preventDefault(); void handlePreview(v); }}
                          style={{
                            fontSize: 11, width: 26, height: 26, borderRadius: 999,
                            border: '1px solid var(--border)', flexShrink: 0, cursor: 'pointer',
                            background: previewingId === v.voiceId ? 'var(--accent)' : 'var(--bg2)',
                            color: previewingId === v.voiceId ? 'var(--accent-contrast)' : 'var(--text-dim)',
                          }}>
                          {previewingId === v.voiceId ? '■' : '▶'}
                        </button>
                      </label>
                    );
                  })}
                </div>
              )}
              {apiKey && voices && limits.maxVoices > 0 && (
                <div style={{ fontSize: 10, color: 'var(--text-dimmer)', marginTop: 8, lineHeight: 1.5 }}>
                  Previews are generated by xAI and cost a fraction of a cent each; the first play of a
                  voice is counted in this session's spend and replays are free.
                  Sending your own recorded voice is available to trusted xAI partners only.
                </div>
              )}
            </div>

            {scaffold && (
              <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg3)', border: '1px solid var(--border)', maxWidth: 640 }}>
                <div className="field-label" style={{ marginBottom: 6 }}>Prompt starter</div>
                <div style={{ fontSize: 12, color: 'var(--text-dim)', marginBottom: 8 }}>{scaffold}</div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn btn-ghost" style={{ fontSize: 10.5 }}
                    onClick={() => void navigator.clipboard.writeText(scaffold)}>Copy</button>
                  {onUseInVideo && (
                    <button className="btn btn-ghost" style={{ fontSize: 10.5 }} onClick={onUseInVideo}>
                      Use in Video Composer
                    </button>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {active && settingsRailEl && createPortal(railContent, settingsRailEl)}
    </div>
  );
}

// ── Member card ──────────────────────────────────────────────────────────────

function MemberCard({ index, member, status, onRoleChange, onNoteChange, onRemove, onMoveLeft, onMoveRight }: {
  index: number;
  member: { entryId: string; role: ReferenceRole; note?: string };
  status: MemberStatus;
  onRoleChange: (role: ReferenceRole) => void;
  onNoteChange: (note: string) => void;
  onRemove: () => void;
  onMoveLeft?: () => void;
  onMoveRight?: () => void;
}) {
  const thumb = useArchiveThumb(member.entryId, undefined);
  const badgeColor = status === 'ready' ? '#30a46c'
    : status === 'not-uploaded' ? '#f5a623'
    : '#e5484d';

  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden', background: 'var(--bg3)' }}>
      <div style={{ position: 'relative', aspectRatio: '1', background: 'var(--bg2)' }}>
        {thumb
          ? <img src={thumb} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', opacity: status === 'not-an-image' ? 0.4 : 1 }} />
          : <div style={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center', fontSize: 10, color: 'var(--text-dimmer)' }}>—</div>}
        <span style={{
          position: 'absolute', top: 6, left: 6, fontSize: 10, fontWeight: 700, padding: '2px 7px',
          borderRadius: 999, background: 'rgba(0,0,0,0.6)', color: '#fff',
        }}>{index + 1}</span>
        <span title={statusExplanation(status)} style={{
          position: 'absolute', top: 6, right: 6, width: 9, height: 9, borderRadius: 999, background: badgeColor,
          boxShadow: '0 0 0 2px rgba(0,0,0,0.4)',
        }} />
        <div style={{ position: 'absolute', bottom: 4, left: 4, right: 4, display: 'flex', gap: 3 }}>
          {onMoveLeft && <button title="Move earlier" onClick={onMoveLeft} style={miniBtn}>‹</button>}
          <div style={{ flex: 1 }} />
          {onMoveRight && <button title="Move later" onClick={onMoveRight} style={miniBtn}>›</button>}
        </div>
      </div>
      <div style={{ padding: 7 }}>
        <select value={member.role} onChange={e => onRoleChange(e.target.value as ReferenceRole)}
          style={{ width: '100%', fontSize: 10.5, padding: '4px 5px', marginBottom: 4, borderRadius: 5, border: '1px solid var(--border)', background: 'var(--bg2)' }}>
          {ROLE_OPTIONS.map(r => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
        </select>
        <input value={member.note ?? ''} onChange={e => onNoteChange(e.target.value)}
          placeholder="Note (optional)"
          style={{ width: '100%', fontSize: 10.5, padding: '4px 5px', marginBottom: 4, borderRadius: 5, border: '1px solid var(--border)', background: 'var(--bg2)' }} />
        {status !== 'ready' && (
          <div style={{ fontSize: 9.5, color: 'var(--text-dimmer)', lineHeight: 1.35, marginBottom: 4 }}>
            {statusExplanation(status)}
          </div>
        )}
        <button className="btn btn-ghost" style={{ fontSize: 10, width: '100%' }} onClick={onRemove}>Remove</button>
      </div>
    </div>
  );
}

const miniBtn: React.CSSProperties = {
  fontSize: 12, width: 22, height: 22, borderRadius: 999, border: 'none',
  background: 'rgba(0,0,0,0.6)', color: '#fff', cursor: 'pointer',
};

// ── Add-member tile ──────────────────────────────────────────────────────────

/**
 * The add-reference drawer.
 *
 * v4.10.1 — two faults fixed here, one of which was hiding the other.
 *
 * 1. STALE CACHE. The loader guarded with `if (!open || candidates) return;`,
 *    so once a list had been fetched it was never fetched again — and the
 *    component was not keyed by collection. Switching from one reference to
 *    another kept the first one's candidates, which read as "the drawer is
 *    showing the wrong images" AND as "images are missing", because they were
 *    simply a different collection's set. `candidates` is now keyed to the
 *    collection it was loaded for, and a mismatch re-fetches.
 *
 * 2. ONLY ONE WAY IN. The drawer could offer nothing but images already filed
 *    into this collection, so building a reference required going to the
 *    Gallery first and filing everything by hand. It now has three sources:
 *    this collection, the whole archive, and a direct file upload — the last
 *    of which files into the archive first (a reference member is an archive
 *    entry id; there is no second library).
 */

type AddSource = 'collection' | 'archive' | 'upload';

export function AddMemberTile({ collectionId, existingIds, onPick, onUpload, uploading }: {
  collectionId: string;
  existingIds: string[];
  onPick: (entryId: string) => void;
  onUpload: (files: FileList | null) => void;
  uploading: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState<AddSource>('collection');
  const [candidates, setCandidates] = useState<Array<{ id: string; mode?: string }> | null>(null);
  /** Which (collection, source) pair `candidates` belongs to. A cache that
   *  cannot say what it is a cache OF is the bug this replaced. */
  const [loadedFor, setLoadedFor] = useState<string>('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const wantKey = `${collectionId}:${source}`;

  useEffect(() => {
    if (!open || source === 'upload' || loadedFor === wantKey) return;
    let cancelled = false;
    setCandidates(null);
    void (async () => {
      const { idbGetAll } = await import('../utils/idb');
      const rows = await idbGetAll('meta:');
      const out: Array<{ id: string; mode?: string; timestamp?: number }> = [];
      for (const row of rows) {
        if (typeof row.value !== 'string' || !row.value) continue;
        try {
          const rec = JSON.parse(row.value) as {
            id?: string; mode?: string; collections?: string[]; timestamp?: number;
          };
          if (!rec.id) continue;
          // Only stills can be reference images, and a reference sheet cannot
          // be a reference (referenceSpec.isImageMode draws the same line).
          if (rec.mode !== 'text-to-image' && rec.mode !== 'image-to-image' && rec.mode !== 'multi-image-edit') continue;
          if (existingIds.includes(rec.id)) continue;
          if (source === 'collection' && !rec.collections?.includes(collectionId)) continue;
          out.push({ id: rec.id, mode: rec.mode, timestamp: rec.timestamp });
        } catch { /* skip corrupt */ }
      }
      // Newest first — the image you just made is the one you are most likely
      // reaching for, and across a whole archive the order is otherwise
      // whatever IndexedDB hands back.
      out.sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0));
      if (cancelled) return;
      setCandidates(out.slice(0, 300));
      setLoadedFor(wantKey);
    })();
    return () => { cancelled = true; };
  }, [open, wantKey, loadedFor, collectionId, source, existingIds]);

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} title="Add a reference image from this collection, from the Gallery, or from a file"
        style={{
          aspectRatio: '1', borderRadius: 10, border: '1px dashed var(--border-light)',
          background: 'transparent', color: 'var(--text-dim)', cursor: 'pointer', fontSize: 11,
        }}>
        + Add reference
      </button>
    );
  }

  const tabStyle = (on: boolean): React.CSSProperties => ({
    fontSize: 10.5, padding: '4px 10px', borderRadius: 999, cursor: 'pointer',
    border: `1px solid ${on ? 'var(--accent)' : 'var(--border)'}`,
    background: on ? 'var(--accent-bg)' : 'transparent',
    color: on ? 'var(--text)' : 'var(--text-dim)',
  });

  return (
    <div style={{ gridColumn: '1 / -1', border: '1px solid var(--border-light)', borderRadius: 10, padding: 10, background: 'var(--bg3)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
        <button type="button" style={tabStyle(source === 'collection')}
          title="Images already filed into this collection"
          onClick={() => setSource('collection')}>This collection</button>
        <button type="button" style={tabStyle(source === 'archive')}
          title="Any image in your Gallery"
          onClick={() => setSource('archive')}>All images</button>
        <button type="button" style={tabStyle(source === 'upload')}
          title="Upload image files. They are filed into the Gallery first, then added as references."
          onClick={() => setSource('upload')}>
          {uploading ? 'Uploading…' : 'Upload'}
        </button>
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" multiple
          style={{ display: 'none' }}
          onChange={e => { onUpload(e.target.files); e.target.value = ''; }} />
        <div style={{ flex: 1 }} />
        <button className="btn btn-ghost" style={{ fontSize: 10 }} onClick={() => setOpen(false)}>Close</button>
      </div>

      {/* v6.4 (A5) — three real source modes. The drop tray belongs to Upload
          only; it used to sit permanently above the picker and crush it. */}
      {source === 'upload' ? (
        <div className="rb-drop-tray" onDragOver={e => e.preventDefault()}
          onDrop={e => { e.preventDefault(); if (!uploading) onUpload(e.dataTransfer.files); }}>
          <div style={{ fontSize: 12, color: 'var(--text-dim)' }}>Drop images here</div>
          <button type="button" className="btn btn-ghost" style={{ fontSize: 11, borderRadius: 999, marginTop: 8 }}
            disabled={uploading} onClick={() => fileRef.current?.click()}>
            {uploading ? 'Uploading…' : 'Browse files…'}
          </button>
          <div style={{ fontSize: 10, color: 'var(--text-dimmer)', marginTop: 6 }}>PNG, JPEG or WebP · filed into the Gallery first, then added here</div>
        </div>
      ) : (
        <>
          {candidates === null && <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)' }}>Loading…</div>}
          {candidates?.length === 0 && (
            <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', lineHeight: 1.5 }}>
              {source === 'collection'
                ? 'No unused images in this collection. Try "All images", or Upload.'
                : 'No images in the Gallery yet — generate or upload one first.'}
            </div>
          )}
          <div className="rb-candidates">
            {candidates?.map(c => <CandidateThumb key={c.id} id={c.id} mode={c.mode} onPick={() => { onPick(c.id); setOpen(false); }} />)}
          </div>
          {candidates && candidates.length >= 300 && (
            <div style={{ fontSize: 9.5, color: 'var(--text-dimmer)', marginTop: 6 }}>
              Showing the 300 most recent. File older images into this collection from the Gallery to reach them here.
            </div>
          )}
        </>
      )}
    </div>
  );
}


function CandidateThumb({ id, mode, onPick }: { id: string; mode?: string; onPick: () => void }) {
  const thumb = useArchiveThumb(id, mode);
  return (
    <button onClick={onPick} title="Add as a reference"
      style={{ aspectRatio: '1', borderRadius: 6, overflow: 'hidden', border: '1px solid var(--border)', padding: 0, cursor: 'pointer', background: 'var(--bg2)' }}>
      {thumb && <img src={thumb} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
    </button>
  );
}

// referencePhrase is re-exported here purely so the composer helper in
// ReferenceToVideo.tsx (Phase 8) has one place to import prompt-insertion
// logic from alongside this page, without a second import from referenceSpec.
export { referencePhrase };
