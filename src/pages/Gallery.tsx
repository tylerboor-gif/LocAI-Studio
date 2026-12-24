import {RadialSendTo,radialDestinationsWithVisionChat,type RadialContext,type RadialDestination,type RehearsalReceipt} from '../components/RadialSendTo';
import React, { useState, useEffect, useCallback, useRef, Component } from 'react';
import { useArchiveThumb } from '../utils/archiveThumb';
import { createPortal } from 'react-dom';
import type { GenerationMode, HistoryEntry } from '../types';
import { idbGet, idbGetAll, idbKeys, idbAtomicUpdate, idbPut, subscribeArchive } from '../utils/idb'
import { removeGalleryItems, wipeGallery } from '../utils/galleryRecords';
import { toggleFavorite, setStarred, listStarredIds, FAVORITES_COLL_ID, favoriteMembership } from '../utils/stars';
import { MediaLightbox } from '../components/MediaLightbox';
import { GalleryLockGate } from '../components/GalleryLock';
import { GalleryMaintenance } from './MatchThumbnail';
import {
  galleryDisplayTimestamp, buildRowModel, buildFlatRowModel, visibleRange, dayAtOffset, spineModel, offsetForId, offsetForDay,
  facetCounts, dayLabel as dayLabelOf, monthLabel,
  type IndexRecord, type GalleryFilters,
} from '../utils/galleryIndex';
import {
  type CollectionDef, type ReferenceRole, ROLE_LABELS, loadCollections as loadCollectionDefs, sortCollections,
  saveCollection, deleteCollection as deleteCollectionDef,
  renameCollection as renameCollectionDef, reorderCollections as reorderCollectionDefs,
  isReference, referenceSummary, subscribeCollections,
} from '../utils/collections';
import { VideoRepair } from './VideoRepair';
import { downloadDataUri, downloadMarkdown, generationFilename } from '../utils/download';
import { captureVideoFrame } from '../utils/videoFrame';
import { ensureEmbeddings, semanticRank, getEmbedBackend, invalidateEmbedding } from '../utils/embeddings';
import { ArchiveBackup } from '../components/ArchiveBackup';
import { ensureCollectionNamed, COMPARE_IMAGE_COLLECTION, COMPARE_VIDEO_COLLECTION, loadDocument } from '../utils/chatArchive';
import { MessageContent } from '../components/MessageContent';
import { idbGet as idbGetRaw, idbPut as idbPutRaw } from '../utils/idb';
import { galleryView, subscribeGalleryView, galleryViewRevision, randomized, reshuffleGallery, setGalleryView } from '../utils/galleryShuffle';   // v6.8.8.10 s5 (Gate B)
import { useCardShootout } from '../components/GalleryShootout';   // v6.8.8.10 s5 (B5)
import { scopeLabel } from '../utils/promptScope';
import { Popover, Toggle, onShell } from '../components/ui';

// ── Gallery ───────────────────────────────────────────────────────────────────
// Browses the PERMANENT archive: every generation's prompt + settings + a small
// thumbnail, kept in IndexedDB forever (a few KB each — hundreds are cheap).
// Resource discipline:
//   • This page is mounted ONLY while open (unmounts on tab change → memory freed)
//   • v4.9: records are VIRTUALISED — only rows near the viewport exist in the
//     DOM, against a spacer of the full computed height (utils/galleryIndex.ts)
//   • Thumbnails are small (~240px JPEG) and cards use content-visibility
//   • Full-resolution images are fetched on demand per click, never in bulk

interface ArchiveRecord {
  id: string;
  mode: GenerationMode;
  prompt: string;
  model?: string;
  aspectRatio?: string;
  imageResolution?: string;
  count?: number;
  duration?: number;
  resolution?: string;
  timestamp: number;
  displayTimestamp?:number;
  estimatedCost?: number;
  inputCount?: number;
  provider?: string;
  collections?: string[];
  negativePrompt?: string;
  settings?: string;
  /** v3.9.1: seed lab grid membership */
  gridId?: string;
  gridCoordinate?: string;
  /** v3.11: Compare run membership */
  compareId?: string;
  compareRole?: string;
  /** v6.3: ordinary archive entries can participate in lightweight visual groups. */
  resultSetId?: string;
  resultSetIndex?: number;
  resultSetCount?: number;
  editSessionId?: string;
  editParentId?: string;
  editSequence?: number;
  editSessionTitle?: string;
  editReferenceCollectionId?: string;
  referenceCollectionId?: string;
  referenceGuidance?: string;
  originSurface?: string;
  providerRecipe?: HistoryEntry['providerRecipe'];
  referenceSets?: HistoryEntry['referenceSets'];
  imageQuality?: 'auto' | 'low' | 'medium';
  videoComposition?: 'text' | 'start' | 'end' | 'bridge' | 'reference' | 'mixed' | 'continue';
  videoInputRoles?: Array<'start' | 'reference' | 'end'>;
  generateAudio?: boolean;
  voiceIds?: string[];
  videoContinuationOf?: string;
  hasInputVideo?: boolean;
  hasInputAudio?: boolean;
  /** presentation only — never written to IndexedDB */
  _groupKey?: string;
  _groupKind?: 'result' | 'session';
  _groupCount?: number;
  thumb?: string; // loaded lazily per page
}


const MODE_LABEL: Record<string, string> = {
  'text-to-image': '✦ Text → Image', 'image-to-image': '◼ Image → Image',
  'multi-image-edit': '◼◼ Multi-Image', 'text-to-video': '▶ Text → Video',
  'image-to-video': '▶ Image → Video', 'video-edit': '✎ Video Edit',
  'video-extend': '↗ Continue', 'video-capture': '▶◼ Capture',
  'reference-to-video': '◼▶ Ref → Video',
  // v4.10 — added to MODE_LABEL rather than a separate facet UI: this mode
  // was already added to GenerationMode (utils/contactSheet.ts writes it),
  // so it automatically appears as a real, counted option in the EXISTING
  // Mode filter popover the moment it has a label. Satisfies Ty's Q1
  // ("filterable... treat it as a normal entry") without new UI machinery.
  'reference-sheet': '◈ Reference Sheet',
};

const PROVIDER_LABEL: Record<string, string> = {
  xai: 'xAI', openai: 'GPT', google: 'Gemini', moonshot: 'Kimi',
  gemini: 'Gemini', anthropic: 'Anthropic', kimi: 'Kimi', deepseek: 'DeepSeek',
  zai: 'Z.ai', alibaba: 'Alibaba', huggingface: 'Hugging Face',
  'stable-diffusion': 'Forge', comfy: 'unComfy', external: 'External (𝕏)',
  midjourney: 'Midjourney', unknown: 'Unknown',
  // v4.10 — contact sheets are provider:'local' (contactSheet.ts); without
  // this the Provider filter would show the raw string instead of a label.
  local: 'Local',
};
const PROVIDER_TINT: Record<string, string> = {
  xai: '#5E6AD2', openai: '#10a37f', google: '#4285f4', moonshot: '#ff6b5e',
  gemini: '#4285f4', anthropic: '#d97757', kimi: '#e11d48', deepseek: '#4f7cff',
  zai: '#7c6cff', alibaba: '#ff6a00', huggingface: '#f5a623',
  'stable-diffusion': '#f59e0b', comfy: '#a855f7', local: '#5E6AD2',
};
/** Stable per-collection hue — no colour is stored, so it is derived from the id. */
function collTint(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360;
  return `hsl(${h}, 62%, 58%)`;
}

/** A filter pill whose options live in a popover, with counts. */
function GalPop({ label, value, options, onPick, openId, setOpenId, popId }: {
  label: string;
  value: string | null;
  options: Array<{ id: string; label: string; n: number; tint?: string }>;
  onPick: (id: string) => void;
  /** v4.9.2 — which popover is open is owned by the BAR, not by each pill.
   *  With per-pill state, opening a second menu could not close the first: the
   *  wrapper called stopPropagation, so the window listener that was supposed to
   *  close the others never saw the click. Two menus stacked on top of each
   *  other, and a long one disappeared behind the wall. */
  openId: string | null;
  setOpenId: (id: string | null) => void;
  popId: string;
}) {
  const open = openId === popId;
  const btnRef = React.useRef<HTMLButtonElement | null>(null);
  const [pos, setPos] = React.useState<{ left: number; top: number; maxH: number } | null>(null);

  // Anchor on open and on any scroll/resize while open. The menu is PORTALED to
  // document.body: inside the filter bar it was subject to the wall's stacking
  // and clipping, which is what cut the Date list off mid-list.
  React.useLayoutEffect(() => {
    if (!open) { setPos(null); return; }
    const place = () => {
      const r = btnRef.current?.getBoundingClientRect();
      if (!r) return;
      const below = window.innerHeight - r.bottom - 16;
      setPos({
        left: Math.min(r.left, window.innerWidth - 240),
        top: r.bottom + 6,
        maxH: Math.max(140, below),
      });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  return (
    <span className="gal-pillwrap">
      <button ref={btnRef} className={`gal-pill ${value ? 'on' : ''} ${open ? 'menu' : ''}`}
        aria-expanded={open}
        onClick={e => { e.stopPropagation(); setOpenId(open ? null : popId); }}>
        {value ?? label} <span className="gal-pill-n">{value ? '' : 'all'}</span>
        <span className="gal-pill-caret" aria-hidden="true">⌄</span>
      </button>
      {open && pos && createPortal(
        <div className="gal-pop open" style={{ left: pos.left, top: pos.top, maxHeight: pos.maxH }}
          onClick={e => e.stopPropagation()}>
          {options.map(o => (
            <button key={o.id} className="gal-popitem" onClick={() => { onPick(o.id); setOpenId(null); }}>
              {o.tint && <span className="gal-chip-sw" style={{ background: o.tint }} />}
              <span className="gal-popitem-l">{o.label}</span>
              <span className="gal-popitem-n">{o.n.toLocaleString()}</span>
            </button>
          ))}
        </div>, document.body)}
    </span>
  );
}

const VIDEO_MODES = ['image-to-video', 'text-to-video', 'video-edit', 'video-extend', 'reference-to-video'];

function fmtDate(ts: number): string {
  return new Date(ts).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}


/** What a saved text is called, on its card and over its reader. */
const noteKind = (rec: ArchiveRecord): string => (rec.settings ?? '').includes('Roundtable') ? 'Saved roundtable'
  : (rec.settings ?? '').includes('Project') ? 'Saved conversation' : 'Saved response';

/** A saved text, as its entry and its reader show it. `stored` is '' when only the excerpt on the record exists (saved
 *  before v5.2.3, or the full text's own write failed). */
function NoteText({ rec, stored }: { rec: ArchiveRecord; stored: string }) {
  return (
    <div className="gal-doc">
      <MessageContent text={stored || rec.prompt} />
      {stored === '' && rec.prompt.length >= 700 && (
        <p className="gal-doc-legacy">
          Only the start of this text was stored. The rest was never kept.
        </p>
      )}
    </div>
  );
}

// Card image that upgrades itself: renders the small archive thumbnail instantly,
// then swaps in the 640px preview (prev:<id>) the first time it scrolls into
// view. Off-screen cards never load the heavier tier, keeping the wall light
// even at hundreds of records. Legacy entries without a preview keep their thumb.
function GalleryThumb({ rec }: { rec: ArchiveRecord }) {
  const ref = React.useRef<HTMLImageElement>(null);
  // v3.9.4 B3: Veo entries written before this build stored the whole MP4 as
  // their thumbnail. An <img> cannot render it, and the existing self-heal path
  // never fired because rec.thumb was truthy. Treat a video-typed thumb as
  // ABSENT so those records repair themselves on first scroll into view.
  const usable = (t?: string) => (t && !t.startsWith('data:video') ? t : '');
  const [src, setSrc] = useState(usable(rec.thumb));
  const upgradedRef = React.useRef(false);

  /* ⚠️ v5.3.2 — RESET ON IDENTITY, NOT ON A THUMB VALUE THAT IS USUALLY EMPTY.
     Two faults combined here and made the whole wall blank whenever a new
     generation was added:
       1. `upgradedRef` was never re-armed. The wall is WINDOWED, so React
          recycles a card component for a DIFFERENT record as the list changes;
          the new record inherited `true` from the old one and the observer below
          refused to load it.
       2. This effect keyed on `rec.thumb`, which is empty for most records —
          the image lives in IndexedDB under `prev:`/`thumb:`. So the moment a
          new generation shifted every card's record, the healed `src` was
          cleared back to ''.
     Together: add one generation, the wall goes blank, and it only comes back on
     a scroll big enough to genuinely unmount and remount the cards. Keying on
     `rec.id` re-arms the guard with the record it belongs to. */
  useEffect(() => {
    upgradedRef.current = false;
    setSrc(usable(rec.thumb));
  }, [rec.id, rec.thumb]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(entries => {
      for (const e of entries) {
        if (e.isIntersecting && !upgradedRef.current) {
          upgradedRef.current = true;
          void (async () => {
            // Prefer the 640px preview; if the card is BLANK (a hydration miss —
            // the archive may hold a thumbnail the page failed to attach), fall
            // back to reading thumb: directly so visible cards self-heal.
            const prev = await idbGet(`prev:${rec.id}`);
            if (typeof prev === 'string' && prev) { setSrc(prev); return; }
            const t = await idbGet(`thumb:${rec.id}`);
            if (typeof t === 'string' && t) { setSrc(t); return; }
            // v3.3.4 B1/B2: some entries have NO thumbnail tier at all — a video
            // whose frame capture failed at generation, or a Flux image whose
            // thumbnail never got written. Heal from the full output: use an
            // image directly, or grab a frame from a video. This is why the clip
            // plays when lightboxed but the card was blank — the media existed,
            // just no still.
            const out = await idbGet(`out:${rec.id}`);
            if (!out) return;
            if (VIDEO_MODES.includes(rec.mode)) {
              try {
                const url = typeof out === 'string' ? out : URL.createObjectURL(out as Blob);
                const frame = await captureVideoFrame(url);
                if (frame) { setSrc(frame); void idbPut(`thumb:${rec.id}`, frame); }
                if (typeof out !== 'string') URL.revokeObjectURL(url);
              } catch { /* leave the ▶ placeholder */ }
            } else if (typeof out === 'string' && out) {
              setSrc(out);
            }
          })();
        } else if (!e.isIntersecting && upgradedRef.current && usable(rec.thumb)) {
          // Release the heavier 640px tier once the card is well off-screen, so a
          // long scroll through 500+ records doesn't accumulate tens of MB of
          // upgraded images. It re-upgrades on the way back. (Skipped when there's
          // no small thumb to fall back to — never downgrade to a blank card.)
          upgradedRef.current = false;
          setSrc(usable(rec.thumb));
        }
      }
    }, { rootMargin: '400px' });
    io.observe(el);
    return () => io.disconnect();
  }, [rec.id]);

  // v4.8 — a saved response has no image and never will, so it renders its own
  // text rather than falling through to the placeholder glyph. Handled before
  // the src check: waiting for a thumbnail that cannot exist would leave these
  // cards blank forever.
  if (rec.mode === 'note') {
    return (
      <div
        ref={ref as unknown as React.RefObject<HTMLDivElement>}
        style={{
          width: '100%', height: '100%', padding: '10px 11px', overflow: 'hidden',
          display: 'flex', flexDirection: 'column', gap: 5, textAlign: 'left',
          background: 'linear-gradient(160deg, var(--bg3), var(--bg2))',
        }}
      >
        <span style={{
          fontFamily: 'var(--font-mono)', fontSize: 8.5, letterSpacing: '.12em',
          textTransform: 'uppercase', color: 'var(--text-dimmer)', flex: 'none',
        }}>{noteKind(rec)}</span>
        <span style={{
          fontSize: 10.5, lineHeight: 1.45, color: 'var(--text-dim)',
          display: '-webkit-box', WebkitLineClamp: 8, WebkitBoxOrient: 'vertical', overflow: 'hidden',
        }}>{rec.prompt}</span>
      </div>
    );
  }

  return src ? (
    <img ref={ref} src={src} alt="" loading="lazy" decoding="async"
      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
  ) : (
    <span ref={ref as unknown as React.RefObject<HTMLSpanElement>} style={{ fontSize: 22, opacity: 0.35 }}>
      {VIDEO_MODES.includes(rec.mode) ? '▶' : '✦'}
    </span>
  );
}

interface Props {
  // Navigate to a mode's tab with the prompt pre-filled
  onUsePrompt: (entry: Pick<HistoryEntry, 'mode' | 'prompt' | 'provider' | 'originSurface'>) => void;
  // Resolve a full-resolution image / persisted video for a record (IDB-backed)
  loadFull: (entry: HistoryEntry, kind: 'output' | 'input', opts?: { mediaOnly?: boolean }) => Promise<string>;
  // Opens the history-JSON import picker (imported entries are archived too)
  onImport?: () => void;
  // Bumps when history changes (e.g. after an import) so the archive reloads
  refreshKey?: number;
  // Sidebar-equivalent send-to handlers (all receive a resolved data/blob URI)
  onSendToI2I?: (dataUri: string) => void;
  onSendToI2V?: (dataUri: string) => void;
  onSendToMulti?: (dataUri: string, slot?: number) => void;
  onSendToR2V?: (dataUri: string, slot?: number) => void;
  onSendToVideoComposer?: (dataUri: string, slot: 'start' | 'end') => void;
  onStartEditSession?: (dataUri: string) => void;
  onOpenEditSession?: (sessionId: string) => void;
  projects?: Array<{ id: string; name: string; pinnedGenerations: string[] }>;
  /** OpenAI key enables ✦ semantic search (embeddings cached forever at emb:<id>) */
  openaiKey?: string;
  onToggleProjectPin?: (projId: string, recId: string) => void;
  onSendToCapture?: (videoUrl: string) => void;
  onSendToContinue?: (videoUrl: string, sourceEntryId: string) => void;
  // Redo: restores prompt + source image(s) to the origin tab
  onRedo?: (entry: HistoryEntry) => void;
  /** ↻ Redo this prompt over in the GPT space */
  onRedoGpt?: (entry: HistoryEntry) => void;
  /** v3.3 E2: send a finished image to unComfy for a local edit / inpaint */
  onSendToComfyI2I?: (dataUri: string) => void;
  /** v4.6 — attach this image to a provider's Chat composer and go there.
   *  Videos are excluded: no chat tab in the app accepts one as an attachment,
   *  and offering a button that silently does nothing is worse than its absence. */
  onAttachToChat?: (dataUri: string, provider: 'xai' | 'gpt' | 'gemini' | 'kimi' | 'anthropic', draft?: {model:string;prompt:string;sourceId:string;settings?:string}) => void;
  onSendToGenerate?: (uri:string,route:'alibaba-image-edit'|'alibaba-video'|'zai-video')=>void;
  radialContext?:RadialContext;
  onPrepareRadialDraft?:(entry:Pick<HistoryEntry,'id'|'prompt'|'settings'|'model'|'timestamp'>)=>void;
  onSendToComfyInpaint?: (dataUri: string) => void;
  /** v3.6: in-memory sidebar history, carried inside an archive backup's state.json */
  history?: HistoryEntry[];
  /** v3.6: restores prompts/projects from a backup's state.json */
  onRestoreState?: (state: unknown) => void;
  /** v3.6: opens the backup panel on arrival (topbar staleness chip navigates here) */
  initialShowBackup?: boolean;
  /** v4.3.1: open straight to one entry, from the rail's recap. */
  focusId?: string;
  /** v4.8.3.2: clear sticky deep-link after first apply */
  onFocusConsumed?: () => void;
  /** v4.9 — portal target in StudioRail; the Gallery's first rail. */
  settingsRailEl?: HTMLElement | null;
  /** v4.9 — only the visible page may write to the shared rail host (C3). */
  active?: boolean;
  /** v4.10 Phase 10 — a built reference chip's "Open in Builder" action.
   *  Optional so the Gallery does not break if it is ever mounted somewhere
   *  the Reference Builder route does not exist. */
  onOpenInBuilder?: (collectionId: string) => void;
  /** v3.9.1: reopen an archived record's settings in the tab that made it */
  onOpenSettings?: (rec: { provider?: string; settings?: string; prompt: string; negativePrompt?: string }) => void;
  /** v4.3 notes: read a generation's note, write it, and the read-only tab
   *  summary for the side rail. All three come from one store in App. */
  entryNote?: (generationId: string) => string;
  onEntryNote?: (generationId: string, text: string) => void;
  noteSummary?: React.ReactNode;
  /** v3.9.4 B2: cross-provider send-to */
  onSendToGptEdit?: (dataUri: string) => void;
  onSendToGeminiEdit?: (dataUri: string) => void;
  onSendToVeo?: (dataUri: string, slot: 'first' | 'last' | 'subject' | 'style') => void;
}

class GalleryBoundary extends Component<{ onReset: () => void; children: React.ReactNode }, { error: Error | null }> {
  // Type shims only (`declare` emits no JS): this build container lacks react
  // type definitions, so the base class members are invisible to tsc here.
  // Runtime uses the real React.Component; user machines type-check normally.
  declare props: { onReset: () => void; children: React.ReactNode };
  declare state: { error: Error | null };
  declare setState: (s: { error: Error | null }) => void;

  constructor(props: { onReset: () => void; children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error('[gallery] crashed:', error); }
  render() {
    if (this.state.error) {
      return (
        <div className="card" style={{ maxWidth: 560 }}>
          <div className="card-title">Gallery hit an error</div>
          <div style={{ fontSize: 12, color: 'var(--text-dim)', margin: '10px 0 6px' }}>
            Instead of crashing the app, here's what happened — please pass this along:
          </div>
          <pre style={{ fontSize: 11, color: 'var(--red, #dc2626)', background: 'var(--bg3)', borderRadius: 10, padding: '10px 12px', whiteSpace: 'pre-wrap', wordBreak: 'break-word', userSelect: 'text' }}>
            {String(this.state.error?.message ?? this.state.error)}
          </pre>
          <button className="btn btn-primary" style={{ marginTop: 10 }}
            onClick={() => { this.setState({ error: null }); this.props.onReset(); }}>
            ↺ Reset Gallery
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export function GalleryPage(props: Props) {
  const [resetKey, setResetKey] = React.useState(0);
  // v6.8.7.1 D6: the Gallery PIN gate. While locked, nothing of the Gallery is mounted.
  return (
    <GalleryLockGate active={props.active ?? true}>
      <GalleryBoundary key={resetKey} onReset={() => setResetKey(k => k + 1)}>
        <GalleryPageInner {...props} />
      </GalleryBoundary>
    </GalleryLockGate>
  );
}

function GalleryPageInner({ onUsePrompt, loadFull, onImport, refreshKey, onSendToI2I, onSendToI2V, onSendToMulti, onSendToR2V, onSendToVideoComposer, onStartEditSession, onOpenEditSession, onSendToCapture, onSendToContinue, onRedo, onRedoGpt, onAttachToChat, onSendToGenerate, radialContext={catalogs:{},connections:[]}, projects = [], onToggleProjectPin, openaiKey, history = [], onRestoreState, initialShowBackup, onOpenSettings,
  onSendToGptEdit, onSendToGeminiEdit, onSendToVeo, onPrepareRadialDraft,
  entryNote, onEntryNote, noteSummary, focusId, onFocusConsumed,
  settingsRailEl, active = true, onOpenInBuilder }: Props) {
  const [records, setRecords] = useState<ArchiveRecord[]>([]);
  const [showBackup, setShowBackup] = useState(!!initialShowBackup);
  // v3.9.1: when set, the Gallery shows one seed lab grid as a set instead of
  // the whole archive. Grids are the only group in the archive whose members
  // are meaningless apart — a cell's value IS its comparison to its neighbours.
  const [gridFilter, setGridFilter] = useState<string | null>(null);
  // v6.3 — grouping is presentation only. The archive still stores every image
  // independently; this Set merely expands a Result Set/Edit Session on the wall.
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [sorting, setSorting] = useState('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modeFilter, setModeFilter] = useState<string>('all');
  const [sortDir, setSortDir] = useState<'newest' | 'oldest'>('newest');
  const [dateFilter, setDateFilter] = useState<string>('all');
  const [collectionFilter, setCollectionFilter] = useState<string>('all');
  const [providerFilter, setProviderFilter] = useState<string>('all');
  // C5: user-defined collections (defs live at coll:<id>; membership lives on
  // each archive record's `collections` array — many-to-many, no duplication)
  /** v4.7 — `order` added for drag-reordering. Optional: every collection saved
   *  before this version has none, and the sort falls back to createdAt, which
   *  is the order they were already displayed in. No migration, no reshuffle on
   *  first load. */
  const COLL_DRAG_TYPE = 'application/x-locai-collection';

  // v4.10 — CollectionDef, its loader and its sort now live in
  // utils/collections.ts, shared with CollectionPicker and ReferencePicker.
  // This used to be a THIRD independent copy, which is why dragging a chip
  // here never propagated to the other two — see collections.ts's header.
  const [collections, setCollections] = useState<CollectionDef[]>([]);
  const [referenceAddOpen, setReferenceAddOpen] = useState(false);
  const [referenceAddCollectionId, setReferenceAddCollectionId] = useState('');
  const [referenceAddRole, setReferenceAddRole] = useState<ReferenceRole>('subject');
  const [starredIds, setStarredIds] = useState<Set<string>>(new Set());
  // v4.9 — starred is a facet now, not just a badge. Stars live in their own
  // store, so they are projected onto the index rather than duplicated into it.
  const [starredOnly, setStarredOnly] = useState(false);
  /** v4.10 Phase 10 / D18 — "References" shows entries that are MEMBERS of a
   *  built reference (i.e. used AS a reference image somewhere), not entries
   *  that ARE reference sheets — that distinction is Ty's own answer to my
   *  question in the plan. Sheets are separately reachable via the Mode
   *  filter's "Reference Sheet" option (MODE_LABEL, above), since a sheet's
   *  own mode already makes it a normal, countable facet. */
  const [referencedOnly, setReferencedOnly] = useState(false);
  const referencedEntryIds = React.useMemo(() => {
    const s = new Set<string>();
    for (const c of collections) for (const m of c.reference?.members ?? []) s.add(m.entryId);
    return s;
  }, [collections]);
  const [chipOver, setChipOver] = useState<string | null>(null);
  /** v4.9.2 — one open menu at a time, owned here. */
  const [popOpen, setPopOpen] = useState<string | null>(null);
  useEffect(() => {
    if (!popOpen) return;
    const away = () => setPopOpen(null);
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setPopOpen(null); };
    window.addEventListener('click', away);
    window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('click', away); window.removeEventListener('keydown', esc); };
  }, [popOpen]);
  const [pendingFocus, setPendingFocus] = useState<string | null>(null);
  /* ⚠️ v6.0 — THUMBNAILS DO NOT LIVE ON THE RECORDS ARRAY.
     Every hydration did `setRecords(prev => prev.map(...))`: an O(n) clone of the
     whole index and a re-render of every row, per window move, and the data
     URIs it attached were never released. At 5,000+ entries that is the
     collection-select flicker, the stutter on a timeline jump, and the memory
     growth Ty reported after the Chrome move. Thumbs now live in a Map held in
     a ref; a small version counter re-renders only the rows in the window; and
     entries far from the window are dropped so memory stays bounded. */
  const thumbsRef = useRef<Map<string, string>>(new Map());
  /** v6.0 — index health: records with no thumbnail tier, counted from the key
   *  space in one cursor per tier. Shown beside the count; a broken import
   *  should be visible without opening a console. */
  const [health, setHealth] = useState<{ noThumb: number; noOut: number } | null>(null);
  const [thumbVersion, setThumbVersion] = useState(0);
  const THUMB_KEEP = 900;   // entries kept around the window before release
  /** Index window to hydrate thumbnails for; set by the virtualiser below. */
  const [hydrateFrom, setHydrateFrom] = useState(0);
  const [hydrateTo, setHydrateTo] = useState(120);
  const [flashId, setFlashId] = useState<string | null>(null);
  useEffect(() => { void listStarredIds().then(setStarredIds); }, [records.length]);

  const [newCollName, setNewCollName] = useState('');
  // v4.9.1.1 — collDeleteId / dragOverColl / draggingColl belonged to the rail's
  // Collections card, which the chips replaced. The chips carry their own
  // hover state (chipOver) and confirm inline.
  const [collDeleteId, setCollDeleteId] = useState<string | null>(null);

  /**
   * v4.7 — reorder collections by dragging one card onto another.
   * v4.10 — the splice/renumber/persist logic moved to
   * utils/collections.reorderCollections (lifted verbatim); this wrapper keeps
   * the Gallery's own state as the source the drag reads from. See that
   * module for why order lives on each CollectionDef rather than a separate list.
   */
  // v4.10.1 — the Gallery is keep-alive, so without this it kept whatever
  // collection list it read on first load: build a reference in the Builder
  // and its chip would not gain the badge until a reload. `mutatingRef` skips
  // the notification this page itself just caused — its own writes are already
  // reflected optimistically, and re-reading them would fight the drag.
  const mutatingRef = React.useRef(false);
  React.useEffect(() => subscribeCollections(() => {
    if (mutatingRef.current) return;
    void loadCollectionDefs().then(setCollections);
  }), []);

  const reorderCollections = useCallback(async (movedId: string, ontoId: string) => {
    mutatingRef.current = true;
    try {
      const next = await reorderCollectionDefs(collections, movedId, ontoId);
      if (next !== collections) setCollections(next);
    } finally {
      mutatingRef.current = false;
    }
  }, [collections]);
  // v3.3.1 E4: bulk selection. Checkbox multiple cards, then drag any one of
  // them onto a collection to file the whole set at once. Dragging an unselected
  // card still works on its own.
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const toggleSelected = (id: string) => setSelectedIds(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const clearSelection = () => setSelectedIds(new Set());
  // ✦ Semantic search (v2.8): rank by MEANING via cached embeddings.
  const [semanticMode, setSemanticMode] = useState(false);
  const [semanticStatus, setSemanticStatus] = useState('');
  const [semanticOrder, setSemanticOrder] = useState<Map<string, number> | null>(null);
  /** The query the current result set belongs to — shown on the exit chip, so a
   *  filtered wall always says WHY it is filtered. */
  const [semanticQuery, setSemanticQuery] = useState('');

  /* ⚠️ v5.2.2 — THERE ARE TWO SEARCH BOXES, AND ONLY ONE OF THEM WORKED.
     The v4.9 pill bar introduced `.gal-search` as the primary filter input and
     bound it to the same `search` state — but with a bare
     `onChange={e => setSearch(e.target.value)}`. So the box people actually
     type in had no Enter handler (semantic search never ran from it) and no
     reset (clearing it left `semanticOrder` set, which in `filtered` REPLACES
     text matching — an empty query still showing eighty cards, with no way back
     except the older box above it).
     One pair of handlers, used by both. Duplicating a control is a decision;
     duplicating it with different behaviour is a bug with a UI. */
  const onSearchChange = (v: string) => {
    setSearch(v);
    if (!v) exitSemantic();
  };
  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && semanticMode) void runSemanticSearch();
  };

  /* ⚠️ v5.2.3 — THE RESULT SET THAT OUTLIVED ITS QUERY.
     Reported as "the Gallery is only showing chat and local generations": the
     search box was EMPTY, the status still read "Top 80 matches by meaning",
     and the wall was showing a semantic result set for a query that no longer
     existed. `semanticOrder` REPLACES text matching in `filtered`, so eighty
     surviving ids look exactly like an archive that has lost everything else.

     The race: indexing and ranking a large archive takes seconds. Clear the box
     during that window and `onSearchChange` correctly resets — and then the
     in-flight promise resolves and sets it all straight back. Nothing was
     cancelled because nothing could be: the run held no identity.

     A monotonic token gives it one. A result is applied only if it is the
     newest run AND the query it was computed for is still in the box. */
  const semanticRun = React.useRef(0);
  /* v6.8.6.5 Gate 3 (E03): the running search's cancel handle. A newer search or leaving semantic mode stops it from
     starting new indexing batches and from embedding its (now obsolete) query; finished vectors are kept. */
  const semanticAbort = React.useRef<AbortController | null>(null);

  function exitSemantic() {
    semanticRun.current += 1;   // orphans anything in flight
    semanticAbort.current?.abort(); semanticAbort.current = null;
    setSemanticOrder(null);
    setSemanticStatus('');
  }

  async function runSemanticSearch() {
    const query = search.trim();
    const token = ++semanticRun.current;
    /** True while this run is still the one the user is waiting for. */
    const live = () => semanticRun.current === token;
    // v3.9.5: the local backend needs no key, so the gate is now "cloud backend
    // without a key" rather than "no key".
    const backend = getEmbedBackend();
    if (!query || (backend === 'openai' && !openaiKey)) return;
    const status = (m: string) => { if (live()) setSemanticStatus(m); };
    semanticAbort.current?.abort();
    const ac = new AbortController(); semanticAbort.current = ac;
    try {
      status('Checking index…');
      await ensureEmbeddings(
        records, openaiKey ?? '',
        (d, t) => status(backend === 'local'
          ? `Indexing ${d}/${t} prompts on this machine…`
          : `Indexing ${d}/${t} new prompts… (~half a cent for a full archive)`),
        status,
        ac.signal,
      );
      if (!live()) return;   // E03: a superseded search never goes on to embed its query
      status('Searching by meaning…');
      const candidates = records.filter(r => (r.prompt ?? '').trim().length > 2).map(r => ({ id: r.id, prompt: r.prompt }));
      const ranked = await semanticRank(query, openaiKey ?? '', candidates, status, ac.signal);
      if (!live()) return;
      setSemanticOrder(new Map(ranked.slice(0, 80).map(r => [r.id, r.score])));
      setSemanticQuery(query);
      setSemanticStatus(`Top ${Math.min(80, ranked.length)} of ${ranked.length.toLocaleString()} by meaning`);
    } catch (e) {
      if (!live()) return;
      setSemanticStatus(e instanceof Error ? e.message : 'Semantic search failed');
      setSemanticOrder(null);
    }
  }

  // Day-granularity date filter: one option per calendar day that has at least
  // one archive entry. Timestamps below 1e12 (not milliseconds) are ignored so a
  // malformed import can't spawn a bogus 1970 option.
  const dayKey = (ts: number) => {
    if (!ts || ts < 1e12) return '';
    const d = new Date(ts);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  // v4.9 — day labelling and the day list now come from the row model
  // (utils/galleryIndex), so the spine, the headers and the date jump agree by
  // construction instead of by three separate implementations.

  // The filtered+sorted view — memoized so the hydration effect below can key on
  // exactly what's rendered.
  const timelineList = React.useMemo(() => {
    const base = records
      .filter(r =>
        // A grid view overrides every other filter — you asked for THAT set.
        (gridFilter ? r.gridId === gridFilter : true) &&
        (modeFilter === 'all' || r.mode === modeFilter) &&
        (dateFilter === 'all' || dayKey(galleryDisplayTimestamp(r)) === dateFilter) &&
        (collectionFilter === 'all' || (r.collections ?? []).includes(collectionFilter)) &&
        (providerFilter === 'all' || (r.provider ?? 'xai') === providerFilter) &&
        (!starredOnly || starredIds.has(r.id)) &&
        (!referencedOnly || referencedEntryIds.has(r.id)) &&
        (semanticOrder
          ? semanticOrder.has(r.id)
          : (!search || (r.prompt ?? '').toLowerCase().includes(search.toLowerCase())))
      )
      .sort((a, b) => gridFilter
        ? (a.timestamp ?? 0) - (b.timestamp ?? 0)
        : semanticOrder
          ? (semanticOrder.get(b.id) ?? 0) - (semanticOrder.get(a.id) ?? 0)
          : sortDir === 'newest'
            ? (galleryDisplayTimestamp(b) ?? 0) - (galleryDisplayTimestamp(a) ?? 0)
            : (galleryDisplayTimestamp(a) ?? 0) - (galleryDisplayTimestamp(b) ?? 0));

    // Group only in the default browse view. Search/facets remain literal so a
    // user filtering "favorited" never has an un-favorited sibling smuggled in
    // merely because it shares a batch/session id.
    const canGroup = !gridFilter && !semanticOrder && !search && modeFilter === 'all'
      && collectionFilter === 'all' && providerFilter === 'all' && !starredOnly && !referencedOnly;
    if (!canGroup) return base;

    const buckets = new Map<string, ArchiveRecord[]>();
    for (const rec of base) {
      const key = rec.editSessionId ? `session:${rec.editSessionId}` : rec.resultSetId ? `result:${rec.resultSetId}` : '';
      if (!key) continue;
      const list = buckets.get(key) ?? [];
      list.push(rec); buckets.set(key, list);
    }
    const emitted = new Set<string>();
    const out: ArchiveRecord[] = [];
    for (const rec of base) {
      const key = rec.editSessionId ? `session:${rec.editSessionId}` : rec.resultSetId ? `result:${rec.resultSetId}` : '';
      if (!key) { out.push(rec); continue; }
      const members = buckets.get(key) ?? [rec];
      if (members.length <= 1 || expandedGroups.has(key)) {
        out.push({ ...rec, _groupKey: key, _groupKind: rec.editSessionId ? 'session' : 'result', _groupCount: members.length });
        continue;
      }
      if (emitted.has(key)) continue;
      emitted.add(key);
      // `base` is already in the user's requested order, so the first member is
      // the correct representative for newest/oldest modes.
      out.push({ ...rec, _groupKey: key, _groupKind: rec.editSessionId ? 'session' : 'result', _groupCount: members.length });
    }
    return out;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [records, gridFilter, modeFilter, dateFilter, collectionFilter, providerFilter, starredOnly, starredIds, referencedOnly, referencedEntryIds, search, sortDir, semanticOrder, expandedGroups]);
  /* v6.8.8.10 s5 (Gate B, Ty 12-21 locked): Timeline is the day-grouped wall above; Randomize lays the same entries out in his
     shuffle's order, the entries new since that shuffle pinned first (utils/galleryShuffle.ts). A grid view and a search by
     meaning keep their own order. The view and the order are kept across pages and restarts. */
  React.useSyncExternalStore(subscribeGalleryView, galleryViewRevision, galleryViewRevision);
  const gv = galleryView();
  const randomOn = gv.view === 'randomize' && !gridFilter && !semanticOrder;
  const shuffled = React.useMemo(() => (randomOn ? randomized(timelineList, gv.order) : null), [randomOn, timelineList, gv.order]);
  const filtered = shuffled ? shuffled.list : timelineList;
  /* B2: the shuffle's flight. Before the order changes, the cards on screen note where they are; after it lays out, each that
     is still on screen glides from there to its new slot (a FLIP transform, Web Animations), and one that arrives fades in.
     Nothing moves under reduced motion. */
  const flipFrom = useRef<Map<string, DOMRect> | null>(null);
  const noteFlip = () => {
    if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { flipFrom.current = null; return; }
    const m = new Map<string, DOMRect>();
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('.gal-wall .gallery-card[id^="gal-"]'))) m.set(el.id, el.getBoundingClientRect());
    flipFrom.current = m;
  };
  const allIds = () => records.map(r => r.id);
  const pressRandomize = () => { noteFlip(); reshuffleGallery(allIds()); };
  const flipView = (on: boolean) => { noteFlip(); setGalleryView(on ? 'randomize' : 'timeline', allIds()); };
  React.useLayoutEffect(() => {
    const from = flipFrom.current; flipFrom.current = null;
    if (!from) return;
    const raf = requestAnimationFrame(() => {
      for (const el of Array.from(document.querySelectorAll<HTMLElement>('.gal-wall .gallery-card[id^="gal-"]'))) {
        if (typeof el.animate !== 'function') return;
        const was = from.get(el.id), now = el.getBoundingClientRect();
        if (was) { const dx = was.left - now.left, dy = was.top - now.top; if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
          el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 560, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
        else el.animate([{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'ease-out' });
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [gv.seed, randomOn]);

  /** Every grid in the archive, newest first — drives the Grids strip. */
  const grids = React.useMemo(() => {
    const map = new Map<string, { id: string; cells: number; when: number; label: string }>();
    for (const r of records) {
      if (!r.gridId) continue;
      const cur = map.get(r.gridId);
      if (cur) {
        cur.cells++;
        cur.when = Math.max(cur.when, galleryDisplayTimestamp(r) ?? 0);
      } else {
        map.set(r.gridId, {
          id: r.gridId,
          cells: 1,
          when: galleryDisplayTimestamp(r) ?? 0,
          label: (r.prompt ?? '').slice(0, 40) || 'Untitled grid',
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.when - a.when);
  }, [records]);

  // Hydrate thumbnails for the slice that is ACTUALLY RENDERED.
  //
  // v4.9 — "rendered" used to mean `filtered.slice(0, shown)`, which the
  // virtualiser made wrong rather than merely wasteful: with `shown` frozen at
  // 60 and no Load more to raise it, everything past the first few rows would
  // have shown a permanent placeholder. It now follows the visible window, with
  // a generous margin either side so a fast scroll finds them already loaded.
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    void (async () => {
      const cache = thumbsRef.current;
      const need = filtered.slice(hydrateFrom, hydrateTo).filter(r => r.thumb === undefined && !cache.has(r.id));
      // Release: anything more than THUMB_KEEP rows outside the window goes.
      if (cache.size > THUMB_KEEP * 2) {
        const keep = new Set(filtered.slice(Math.max(0, hydrateFrom - THUMB_KEEP), hydrateTo + THUMB_KEEP).map(r => r.id));
        for (const id of [...cache.keys()]) if (!keep.has(id)) cache.delete(id);
      }
      if (need.length === 0) return;
      const loaded = await Promise.all(need.map(r => idbGet(`thumb:${r.id}`)));
      if (cancelled) return;
      need.forEach((r, i) => { const v = loaded[i]; cache.set(r.id, typeof v === 'string' ? v : ''); });
      setThumbVersion(v => v + 1);
    })();
    return () => { cancelled = true; };
  }, [active, filtered, hydrateFrom, hydrateTo]);

  const [detail, setDetail] = useState<ArchiveRecord | null>(null);
  /* v6.8.8.10 s5 (B5): Welcome's hover shootout on each card (components/GalleryShootout.tsx). Open opens the entry's detail;
     Redo sends it back to where it was made, as the detail's Redo does. It closes on scroll, a click, a drag, and when the
     detail or the lightbox opens. */
  const shoot = useCardShootout({
    onOpen: id => { const r = records.find(x => x.id === id); if (r) setDetail(r); },
    onRedo: id => { const r = records.find(x => x.id === id); if (r) onRedo?.(stubFromRecord(r)); },
  });
  const shootCloseRef = useRef(shoot.close); shootCloseRef.current = shoot.close;
  useEffect(() => { if (detail) shoot.close(); }, [detail]);   // eslint-disable-line react-hooks/exhaustive-deps
  /* ⚠️ v5.1.7.3 — THE DETAIL OVERLAY NEEDS THE ARCHIVE, NOT THE RECORD.
   *
   * It rendered `detail.thumb` directly. That field is only populated by the
   * grid's hydration pass for cards near the viewport, so an entry opened from
   * the WELCOME SCREEN — which sets focus and opens the overlay before the grid
   * has hydrated anything — arrived with no `thumb`, and the block below is
   * gated on it. No image, and because the image IS the click target, no way to
   * reach the lightbox either. One missing field, both halves of the symptom.
   *
   * This is the trap ARCHITECTURE states in bold: archive media is NOT on the
   * entry. The pixels live in IndexedDB under `thumb:` / `prev:` / `out:`, and
   * anything rendering an archive image must walk that chain via
   * `useArchiveThumb`. Rendering the field works only for media generated this
   * session, which is exactly why this looked intermittent rather than broken.
   *
   * Called unconditionally with a possibly-empty id — hooks may not be
   * conditional, and the hook already treats an empty id as "nothing to load".
   */
  const [detailImage,setDetailImage]=useState('');
  const [detailMedia,setDetailMedia]=useState('');
  useEffect(()=>{let cancelled=false;setDetailMedia('');if(detail&&VIDEO_MODES.includes(detail.mode))void loadFull(stubFromRecord(detail),'output',{mediaOnly:true}).then(uri=>{if(!cancelled)setDetailMedia(uri);}).catch(()=>{});return()=>{cancelled=true;};},[detail?.id,loadFull]);
  useEffect(()=>{let cancelled=false;setDetailImage('');if(detail&&!VIDEO_MODES.includes(detail.mode)&&! /chat|document|audio|speech|music|note/.test(detail.mode))void loadFull(stubFromRecord(detail),'output').then(uri=>{if(!cancelled)setDetailImage(uri);}).catch(()=>{});return()=>{cancelled=true;};},[detail?.id,loadFull]);
  const detailThumb = useArchiveThumb(detail?.id ?? '', detail?.mode, detail?.thumb);
  /* v5.2.3 — the full document for the open note. Loaded on demand: it is the
     one thing in the archive that is large, text, and only ever needed one
     record at a time. Empty string means "loaded, and there was none". */
  const [docText, setDocText] = useState('');
  useEffect(() => {
    if (!detail || detail.mode !== 'note') { setDocText(''); return; }
    let cancelled = false;
    void loadDocument(detail.id).then(t => { if (!cancelled) setDocText(t); });
    return () => { cancelled = true; };
  }, [detail]);
  /** Full size: a picture or clip, or a saved text (which has neither). */
  const [fullView, setFullView] = useState<{ src: string; isVideo: boolean } | { text: string } | null>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);
  /** Why the last button did nothing: on the open entry (its id), or on the Gallery itself. Gone with the next action. */
  const [notice, setNotice] = useState<{ on: string; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [editingPrompt, setEditingPrompt] = useState(false);
  const [promptDraft, setPromptDraft] = useState('');
  const [dateDraft, setDateDraft] = useState('');

  // Load ALL metadata once (text-only, tiny), then hydrate thumbnails per page.
  const loadArchive = useCallback(async () => {
    setLoading(true);
    try {
      const entries = await idbGetAll('meta:');
      const metas: ArchiveRecord[] = [];
      for (const { value } of entries) {
        if (typeof value !== 'string' || !value) continue;
        try { metas.push(JSON.parse(value) as ArchiveRecord); } catch { /* corrupt entry */ }
      }
      // Dedupe by id (re-imported JSON files can't create duplicates — records
      // are id-keyed in IDB — but belt-and-braces against corrupt double-reads).
      const seen = new Set<string>();
      const unique = metas.filter(m => m.id && !seen.has(m.id) && seen.add(m.id) !== undefined);
      // Always stored newest-first; render-time sort control can flip it.
      unique.sort((a, b) => (galleryDisplayTimestamp(b) ?? 0) - (galleryDisplayTimestamp(a) ?? 0));
      setRecords(unique);
      // Health: which records lack a thumb / an output tier. Two key scans.
      void (async () => {
        try {
          const [thumbKeys, outKeys] = await Promise.all([idbKeys('thumb:'), idbKeys('out:')]);
          const t = new Set(thumbKeys.map(k => k.slice(6))), o = new Set(outKeys.map(k => k.slice(4)));
          setHealth({ noThumb: unique.filter(r => !t.has(r.id)).length, noOut: unique.filter(r => !o.has(r.id)).length });
        } catch { setHealth(null); }
      })();
      // Collection definitions (tiny). v4.10 — one transaction via
      // loadCollectionDefs (utils/collections.ts) instead of a per-record
      // idbKeys+idbGet loop, and the shared sort so this list agrees with
      // every other surface that shows collections.
      setCollections(await loadCollectionDefs());
    } finally {
      setLoading(false);
    }
  }, []);

  // Any filter change resets pagination — prevents a 500-card render surviving a
  // narrower filter, which was the main memory spike at large archive sizes.
  // Arriving from the topbar staleness chip opens the panel without a second click.
  useEffect(() => { if (initialShowBackup) setShowBackup(true); }, [initialShowBackup]);

  // v4.3.1 deep link. Records load asynchronously, so this waits for them. If the
  // target sits beyond the current page it pages forward far enough to include
  // it — landing silently at the top of the archive would be worse than slow.
  useEffect(() => {
    if (!focusId || !records.length) return;
    const idx = records.findIndex(r => r.id === focusId);
    if (idx < 0) {
      onFocusConsumed?.();
      return;
    }
    // v4.9 — virtualised, so the card may not exist in the DOM to scroll to.
    // We know its position in the row model instead, which also makes this work
    // for an entry ten thousand rows down. If an active filter is hiding it, we
    // clear the filters rather than scrolling to nothing.
    const rec = records[idx];
    setDetail(rec);
    setPendingFocus(focusId);
    // Clear sticky focus so returning to Gallery does not re-open this entry.
    onFocusConsumed?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusId, records]);

  // Reload when history changes underneath us (imports land while we're open)
  const seenRefresh = useRef<{ value: number | undefined } | null>(null);
  useEffect(() => {
    if (!active || seenRefresh.current?.value === refreshKey && seenRefresh.current !== null) return;
    seenRefresh.current = { value: refreshKey };
    void loadArchive();
  }, [active, loadArchive, refreshKey]);

  /* ── v5.2.2 · THE ARCHIVE ANNOUNCES ITSELF ────────────────────────────────
     `refreshKey` is derived from `history.length`, which is pinned at the
     50-entry session cap for any real user, so it stopped changing and this
     keep-alive page stopped re-reading. New generations wrote their `meta:`
     records perfectly and were invisible until a full page reload.

     `subscribeArchive` fires on the actual write (utils/idb.ts). A hidden tab
     records that it is stale rather than re-reading 4,200 records nobody is
     looking at; the read happens when the Gallery is next on screen. Both
     halves matter — reloading while hidden is the waste, not reloading at all
     is the bug. */
  const [stale, setStale] = useState(false);
  useEffect(() => subscribeArchive(() => setStale(true)), []);
  useEffect(() => {
    if (!stale || !active) return;
    setStale(false);
    void loadArchive();
  }, [stale, active, loadArchive]);


  async function persistCollections(recId: string, colls: string[]) {
    await setStarred(recId, colls.includes(FAVORITES_COLL_ID), colls);
  }

  function toggleCollection(recId: string, collId: string) {
    setRecords(prev => prev.map(r => {
      if (r.id !== recId) return r;
      const cur = r.collections ?? [];
      const next = cur.includes(collId) ? cur.filter(x => x !== collId) : [...cur, collId];
      void persistCollections(recId, next);
      return { ...r, collections: next };
    }));
    setDetail(d => {
      if (!d || d.id !== recId) return d;
      const cur = d.collections ?? [];
      return { ...d, collections: cur.includes(collId) ? cur.filter(x => x !== collId) : [...cur, collId] };
    });
  }

  function addToCollection(recId: string, collId: string) {
    setRecords(prev => prev.map(r => {
      if (r.id !== recId || (r.collections ?? []).includes(collId)) return r;
      const next = [...(r.collections ?? []), collId];
      void persistCollections(recId, next);
      return { ...r, collections: next };
    }));
  }

  async function createCollection(explicit?: string) {
    const name = (explicit ?? newCollName).trim();
    if (!name) return;
    const def: CollectionDef = { id: crypto.randomUUID(), name, createdAt: Date.now() };
    await saveCollection(def);
    setCollections(prev => sortCollections([...prev, def]));
    setNewCollName('');
  }

  /** v4.9.1.1 — renaming lives with the collection now, on its chip.
   *  v4.10 — the read-modify-write moved to utils/collections.renameCollection. */
  async function renameCollection(id: string, name: string) {
    if (id === FAVORITES_COLL_ID || collections.find(c => c.id === id)?.system) return;
    const next = await renameCollectionDef(collections, id, name);
    if (next) setCollections(prev => prev.map(c => (c.id === id ? next : c)));
  }

  async function deleteCollection(id: string) {
    if (id === FAVORITES_COLL_ID || collections.find(c => c.id === id)?.system) return;
    await deleteCollectionDef(id);
    setCollections(prev => prev.filter(cl => cl.id !== id));
    if (collectionFilter === id) setCollectionFilter('all');
    // Strip the id from member records (state + persisted metas)
    setRecords(prev => prev.map(r => {
      if (!(r.collections ?? []).includes(id)) return r;
      const next = (r.collections ?? []).filter(x => x !== id);
      void persistCollections(r.id, next);
      return { ...r, collections: next };
    }));
    setCollDeleteId(null);
  }

  async function addToReferenceSet(rec: ArchiveRecord, collectionId: string, role: ReferenceRole) {
    const def = collections.find(c => c.id === collectionId);
    if (!def) return;
    const prior = def.reference;
    const members = [...(prior?.members ?? []).filter(m => m.entryId !== rec.id), { entryId: rec.id, role }];
    const nextDef: CollectionDef = {
      ...def,
      reference: prior
        ? { ...prior, members, builtAt: Date.now(), revision: (prior.revision ?? 0) + 1 }
        : { members, voiceIds: [], remoteCache: false, builtAt: Date.now(), revision: 1 },
    };
    await saveCollection(nextDef);
    setCollections(prev => sortCollections(prev.map(c => c.id === nextDef.id ? nextDef : c)));
    if (!(rec.collections ?? []).includes(collectionId)) {
      const nextCollections = [...(rec.collections ?? []), collectionId];
      await persistCollections(rec.id, nextCollections);
      setRecords(prev => prev.map(r => r.id === rec.id ? { ...r, collections: nextCollections } : r));
      setDetail(d => d?.id === rec.id ? { ...d, collections: nextCollections } : d);
    }
    setReferenceAddOpen(false);
  }

  async function handleDelete(rec: ArchiveRecord) {
    setNotice(null);
    try { await removeGalleryItems([rec.id]); }
    catch (e) {
      console.warn('[gallery] delete failed:', e);
      setNotice({ on: rec.id, text: 'This could not be deleted, because the browser would not open the Gallery\'s storage. It is still here. Reload LocAI and try again.' });
      return;
    }
    setRecords(prev => prev.filter(r => r.id !== rec.id));
    setDetail(null);
  }

  async function handleWipe() {
    /* ⚠️ v5.5.0.2 — WIPE MEANS WIPE: every tier the archive owns goes (the list is in utils/galleryRecords.ts), or a wipe
       then a restore leaves files behind that nothing can reach. Memory, projects and settings are deliberately NOT
       touched: this is the gallery's button, not a factory reset. */
    setNotice(null);
    try { await wipeGallery(); }
    catch (e) {
      console.warn('[gallery] wipe failed:', e);
      setConfirmWipe(false);
      setNotice({ on: '', text: 'Nothing was wiped, because the browser would not open the Gallery\'s storage. Reload LocAI and try again.' });
      return;
    }
    setRecords([]);
    setConfirmWipe(false);
  }

  const [fullViewNote, setFullViewNote] = useState('');
  // v2.7: entry-to-entry navigation — arrow keys, on-screen carets, and swipe.
  const touchXRef = React.useRef<number | null>(null);
  async function goTo(delta: number) {
    if (!detail) return;
    const idx = filtered.findIndex(r => r.id === detail.id);
    if (idx === -1) return;
    const next = filtered[idx + delta];
    if (!next) return;
    setEditingPrompt(false);
    if (next.thumb === undefined) {
      // hydrate the card art before it opens
      const t = await idbGet(`thumb:${next.id}`);
      const tv = typeof t === 'string' ? t : '';
      thumbsRef.current.set(next.id, tv);
      setThumbVersion(v => v + 1);
      setDetail({ ...next, thumb: tv });
    } else {
      setDetail(next);
    }
    if (fullView) void handleViewFull(next);
  }
  useEffect(() => {
    if (!detail) return;
    const onKey = (e: KeyboardEvent) => {
      if(e.defaultPrevented)return; // The shared radial owns its arrow/escape interaction.
      const t = e.target as HTMLElement | null;
      if (editingPrompt || (t && ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); void goTo(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); void goTo(-1); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  async function handleViewFull(rec: ArchiveRecord) {
    setNotice(null);
    if (rec.mode === 'note') {
      setFullViewNote('');
      setFullView({ text: await loadDocument(rec.id) });
      return;
    }
    const isVideo = VIDEO_MODES.includes(rec.mode);
    const stub = { id: rec.id, mode: rec.mode, outputUrl: '', inputImageUrl: '' } as HistoryEntry;

    if (isVideo) {
      // Ask for the CLIP specifically. If it's gone we say so plainly and show the
      // still — rather than silently rendering a frame that looks like dead video.
      const clip = await loadFull(stub, 'output', { mediaOnly: true });
      if (clip) {
        setFullViewNote('');
        setFullView({ src: clip, isVideo: true });
        return;
      }
      const still = await loadFull(stub, 'output');
      if (still) {
        setFullViewNote('clip not stored locally — showing the archived frame. Gallery → Repair videos can re-attach it.');
        setFullView({ src: still, isVideo: false });
      } else nothingToShow(rec);
      return;
    }

    // loadFull walks the tier chain: full-res → 640px preview → thumbnail.
    const full = await loadFull(stub, 'output');
    if (full) {
      // Data-URI previews under ~150KB are the archived tiers, not true full-res.
      const isPreviewTier = full.startsWith('data:') && full.length < 150_000;
      setFullViewNote(isPreviewTier ? 'archived preview — full resolution no longer stored' : '');
      setFullView({ src: full, isVideo: false });
    } else if (rec.thumb) {
      setFullViewNote('archived preview — full resolution no longer stored');
      setFullView({ src: rec.thumb, isVideo: false });
    } else nothingToShow(rec);
  }
  /** Back to the entry with a word on why: never the previous entry's picture under this one's name. */
  function nothingToShow(rec: ArchiveRecord) {
    setFullView(null);
    setNotice({ on: rec.id, text: 'No copy of this one is stored on this Mac any more, only its details.' });
  }

  // Reconstruct a HistoryEntry stub from an archive record. inputImageUrls is
  // sized from the archived inputCount so loadFullInputs knows how many
  // in:<id>:<i> keys to read for multi-image redos.
  function stubFromRecord(rec: ArchiveRecord): HistoryEntry {
    return {
      id: rec.id, mode: rec.mode, prompt: rec.prompt,
      inputImageUrl: '', outputUrl: '', thumbnailUrl: rec.thumb || '',
      // v2.9.9: r2v was excluded here, so its stub carried undefined and the
      // indexed per-source restore never even ran — THE redo bug, one line.
      inputImageUrls: rec.inputCount && rec.inputCount > 1
        ? Array.from({ length: rec.inputCount }, () => '') : undefined,
      inputVideoUrl: rec.hasInputVideo ? '' : undefined,
      inputAudioUrl: rec.hasInputAudio ? '' : undefined,
      timestamp: rec.timestamp, estimatedCost: rec.estimatedCost ?? 0,
      // v3.2.5: these were dropped, so a redo could only ever restore the prompt.
      // For a local generation the parameters ARE the generation — same seed,
      // same sampler, same steps or it is a different picture.
      provider: rec.provider, model: rec.model,
      imageResolution: rec.imageResolution, imageQuality: rec.imageQuality,
      resultSetId: rec.resultSetId, resultSetIndex: rec.resultSetIndex, resultSetCount: rec.resultSetCount,
      editSessionId: rec.editSessionId, editParentId: rec.editParentId, editSequence: rec.editSequence,
      editSessionTitle: rec.editSessionTitle, editReferenceCollectionId: rec.editReferenceCollectionId,
      originSurface: rec.originSurface, providerRecipe: rec.providerRecipe, referenceSets: rec.referenceSets, referenceCollectionId: rec.referenceCollectionId, referenceGuidance: rec.referenceGuidance, videoComposition: rec.videoComposition, videoInputRoles: rec.videoInputRoles,
      generateAudio: rec.generateAudio, voiceIds: rec.voiceIds,
      videoContinuationOf: rec.videoContinuationOf,
      negativePrompt: rec.negativePrompt, settings: rec.settings,
    } as HistoryEntry;
  }

  // Resolve the best surviving output copy and hand it to a send-to handler.
  async function sendOutput(rec: ArchiveRecord, fn?: (uri: string) => void, mediaOnly = false) {
    if (!fn) return;
    const src = await loadFull(stubFromRecord(rec), 'output', mediaOnly ? { mediaOnly: true } : undefined);
    if (src) { fn(src); setDetail(null); }
  }

  const galleryHandler=(route:string):boolean=>/^chat:(xai|openai|gemini|kimi|anthropic)$/.test(route)?!!onAttachToChat:
    !!({'image-to-image':onSendToI2I,'image-to-video':onSendToI2V,'multi-image-edit':onSendToMulti,'reference-to-video':onSendToR2V,'video-composer':onSendToVideoComposer,'gpt-edit':onSendToGptEdit,'gemini-edit':onSendToGeminiEdit,'gemini-video':onSendToVeo,'alibaba-image-edit':onSendToGenerate,'alibaba-video':onSendToGenerate,'zai-video':onSendToGenerate} as Record<string,unknown>)[route];
  const galleryRoutes=(context:RadialContext,now?:number)=>radialDestinationsWithVisionChat(context,now).map(p=>{
    const isClip=!!detail&&VIDEO_MODES.includes(detail.mode);
    const items=p.items.map(d=>!isClip&&galleryHandler(d.page)&&d.prefill?d:{...d,eligible:false,state:'unavailable' as const,slots:[],reason:galleryHandler(d.page)?d.reason:'No existing Gallery source consumer for this destination.'});
    const add=(page:string,label:string,icon:string,enabled:boolean)=>{if(enabled)items.push({page,label,icon,eligible:true,state:'available',prefill:true,slots:[],reason:'Opens the existing local draft or Gallery control; no provider request.'} as RadialDestination);};
    if(isClip){
      if(p.id==='xai'){
        add('gallery:capture','Capture Frame','▶',!!onSendToCapture);
        add('gallery:continue','Continue clip','↗',!!onSendToContinue);
      }
      if(p.id==='gemini')add('gallery:continue-veo','Continue in Veo · last-frame draft','↗',!!onSendToVeo);
    }else if(p.id==='xai'){
      add('gallery:edit-session',detail?.editSessionId?'Open Edit Session':'Edit Session','↳',!!(detail?.editSessionId?onOpenEditSession:onStartEditSession));
      add('gallery:reference-set','Reference Set · local collection','◈',collections.length>0);
    }
    const origin=detail?.provider==='external'||!detail?.provider?'xai':detail.provider;
    if(p.id===origin&&origin!=='openai')add('gallery:redo','Redo original workflow','↻',!!onRedo);
    if(p.id==='openai')add('gallery:redo-gpt','Redo GPT','↻',!!onRedoGpt);
    return {...p,items,available:items.some(d=>d.eligible)};
  });
  const openGalleryDraft=async(receipt:RehearsalReceipt)=>{
    if(!detail||receipt.source.galleryId!==detail.id||!(detailImage||detailMedia))throw new Error('Gallery source changed; select the route again.');
    const route=galleryRoutes(radialContext).flatMap(p=>p.items).find(d=>d.page===receipt.route);
    if(!route?.eligible)throw new Error('Destination is no longer eligible.');
    if(receipt.route==='gallery:capture'){await sendOutput(detail,onSendToCapture,true);return;}
    if(receipt.route==='gallery:continue'){await sendOutput(detail,uri=>onSendToContinue?.(uri,detail.id),true);return;}
    if(receipt.route==='gallery:continue-veo'){
      const src=await loadFull(stubFromRecord(detail),'output');if(!src)throw new Error('Archived clip unavailable.');
      const frame=await captureVideoFrame(src,1024,.9);if(!frame)throw new Error('Unable to capture the last frame.');onSendToVeo?.(frame,'first');setDetail(null);return;
    }
    if(receipt.route==='gallery:reference-set'){
      setReferenceAddCollectionId(detail.collections?.[0]??collections.find(c=>c.reference)?.id??collections[0]?.id??'');setReferenceAddOpen(true);return;
    }
    if(receipt.route==='gallery:edit-session'){
      if(detail.editSessionId)onOpenEditSession?.(detail.editSessionId);else onStartEditSession?.(detailImage);setDetail(null);return;
    }
    if(receipt.route==='gallery:redo'){onRedo?.(stubFromRecord(detail));setDetail(null);return;}
    if(receipt.route==='gallery:redo-gpt'){onRedoGpt?.(stubFromRecord(detail));setDetail(null);return;}
    const uri=detailImage,slot=receipt.slotId==='next'||receipt.slotId===undefined?undefined:Number(receipt.slotId);
    if(receipt.route.startsWith('chat:')){
      const model=receipt.attachmentDraft?.model;if(!model||!route.models?.includes(model))throw new Error('Select an eligible image-input model.');
      const provider=receipt.route.slice(5)==='openai'?'gpt':receipt.route.slice(5);
      onAttachToChat?.(uri,provider as 'xai'|'gpt'|'gemini'|'kimi'|'anthropic',{model,prompt:detail.prompt,sourceId:detail.id,settings:detail.settings});
    }else{
      onPrepareRadialDraft?.(detail);
      switch(receipt.route){
        case 'image-to-image':onSendToI2I?.(uri);break;
        case 'image-to-video':onSendToI2V?.(uri);break;
        case 'multi-image-edit':onSendToMulti?.(uri,slot);break;
        case 'reference-to-video':onSendToR2V?.(uri,slot);break;
        case 'video-composer':onSendToVideoComposer?.(uri,receipt.slotId==='end'?'end':'start');break;
        case 'gpt-edit':onSendToGptEdit?.(uri);break;
        case 'gemini-edit':onSendToGeminiEdit?.(uri);break;
        case 'alibaba-image-edit':case 'alibaba-video':case 'zai-video':onSendToGenerate?.(uri,receipt.route);break;
        case 'gemini-video':onSendToVeo?.(uri,receipt.slotId==='last'?'last':receipt.slotId==='subject'?'subject':'first');break;
        default:throw new Error('No Gallery source handler.');
      }
    }
    setDetail(null);
  };

  async function copyPrompt(text: string) {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1400); }
    catch { /* clipboard unavailable */ }
  }

  // ── v4.9.2 life layer ─────────────────────────────────────────────────────
  // Two gestures, both pure transform/gradient work on the compositor.
  //
  // trackSheen writes the cursor's position into two CSS custom properties on
  // the hovered card. A radial highlight follows the pointer across the image —
  // the card feels lit rather than merely raised. Coalesced to one write per
  // frame, and it touches no React state, so nothing re-renders on mouse move
  // (the standing rule: reveal-on-hover is CSS, never state).
  const sheenRaf = React.useRef(0);
  const trackSheen = React.useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const x = e.clientX, y = e.clientY;
    if (sheenRaf.current) return;
    sheenRaf.current = requestAnimationFrame(() => {
      sheenRaf.current = 0;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--px', `${((x - r.left) / r.width) * 100}%`);
      el.style.setProperty('--py', `${((y - r.top) / r.height) * 100}%`);
    });
  }, []);

  // v4.10.2 — the wall-level sheen and its `--wx`/`--wy` tracker were retired.
  // The app backdrop (components/AppBackdrop.tsx) now lights the whole window
  // from ONE fixed layer, reading the pointer variables App.tsx already writes
  // for the honeycomb — so the light is continuous across the topbar, sidebar,
  // rail and the gaps between cards instead of stopping at this pane's edge,
  // and there is one pointer listener in the app rather than two. The per-CARD
  // sheen above stays: that is a close-range effect on an element, not the
  // backdrop.

  // ripple: the neighbours answer a click, delayed by their actual distance
  // from it. Bounded to what is on screen and to a 420px radius, so the work is
  // a few dozen class toggles rather than a sweep of the archive.
  const ripple = React.useCallback((src: HTMLElement) => {
    const r0 = src.getBoundingClientRect();
    const cx = r0.left + r0.width / 2, cy = r0.top + r0.height / 2;
    const cards = wallRef.current?.querySelectorAll<HTMLElement>('.gallery-card');
    cards?.forEach(c => {
      if (c === src) return;
      const r = c.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) return;
      const d = Math.hypot(r.left + r.width / 2 - cx, r.top + r.height / 2 - cy);
      if (d > 420) return;
      window.setTimeout(() => {
        c.classList.add('gal-ripple');
        window.setTimeout(() => c.classList.remove('gal-ripple'), 620);
      }, d * 0.8);
    });
  }, []);

  // v4.9 — the card body is unchanged; it was lifted out of the grid map so
  // the virtualiser can render it row by row. Same markup, same handlers.
  const renderCard = (rec0: ArchiveRecord) => {
    // v6.0 — the thumb comes from the cache; the record itself never changes.
    const cached = thumbsRef.current.get(rec0.id);
    const rec = cached !== undefined && rec0.thumb === undefined ? { ...rec0, thumb: cached } : rec0;
    void thumbVersion;   // read so the window rows re-render when the cache fills
              const isSelected = selectedIds.has(rec.id);
              return (
              <div key={rec.id} id={`gal-${rec.id}`}
                className={`gallery-card${flashId === rec.id ? ' gal-flash' : ''}${isSelected ? ' is-selected' : ''}`}
                onPointerMove={trackSheen}
                {...shoot.bind({ id: rec.id, prompt: rec.prompt, model: rec.model, mode: String(rec.mode), space: rec.provider ?? 'xai', created: galleryDisplayTimestamp(rec) })}
                tabIndex={0}
                onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); shoot.close(); setDetail(rec); setEditingPrompt(false); } }}
                onClick={e => {
                  shoot.close();   // s5 (B5)
                  // Cmd/Ctrl-click toggles selection instead of opening detail.
                  ripple(e.currentTarget);
                  if (e.metaKey || e.ctrlKey) { toggleSelected(rec.id); return; }
                  setDetail(rec); setEditingPrompt(false);
                }}
                draggable
                onDragStart={e => {
                  shoot.close();   // s5 (B5): never in the way of a drag to a collection
                  // If this card is part of a selection, drag the whole set;
                  // otherwise just this one.
                  const ids = isSelected && selectedIds.size > 0 ? [...selectedIds] : [rec.id];
                  e.dataTransfer.setData('text/plain', ids.join(','));
                  e.dataTransfer.effectAllowed = 'copy';

                  // v3.4 B5: canvas-based drag ghost. HTML element ghosts are
                  // unreliable (browser falls back to a smushed thumbnail if the
                  // node is removed too early or the image hasn't painted). A
                  // pre-drawn canvas is already a bitmap the drag system trusts.
                  try {
                    const W = 96, H = 120;
                    const canvas = document.createElement('canvas');
                    canvas.width = W; canvas.height = H;
                    const ctx = canvas.getContext('2d');
                    if (ctx) {
                      const rr = (x: number, y: number, w: number, h: number, r: number) => {
                        ctx.beginPath();
                        ctx.moveTo(x + r, y);
                        ctx.arcTo(x + w, y, x + w, y + h, r);
                        ctx.arcTo(x + w, y + h, x, y + h, r);
                        ctx.arcTo(x, y + h, x, y, r);
                        ctx.arcTo(x, y, x + w, y, r);
                        ctx.closePath();
                      };
                      ctx.fillStyle = '#1a1a1a';
                      rr(0, 0, W, H, 12); ctx.fill();
                      const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#888';
                      ctx.strokeStyle = accent;
                      ctx.lineWidth = 2.5;
                      rr(1.25, 1.25, W - 2.5, H - 2.5, 11); ctx.stroke();
                      const cardImg = (e.currentTarget as HTMLElement).querySelector('img') as HTMLImageElement | null;
                      if (cardImg && cardImg.complete && cardImg.naturalWidth) {
                        try {
                          ctx.save();
                          rr(4, 4, W - 8, H - 8, 9); ctx.clip();
                          const iw = cardImg.naturalWidth, ih = cardImg.naturalHeight;
                          const scale = Math.max((W - 8) / iw, (H - 8) / ih);
                          const dw = iw * scale, dh = ih * scale;
                          ctx.drawImage(cardImg, 4 + ((W - 8) - dw) / 2, 4 + ((H - 8) - dh) / 2, dw, dh);
                          ctx.restore();
                        } catch { /* cross-origin */ }
                      }
                      if (ids.length > 1) {
                        const label = String(ids.length);
                        ctx.font = '700 13px system-ui,sans-serif';
                        const tw = ctx.measureText(label).width;
                        const bw = Math.max(24, tw + 12), bh = 22;
                        const bx = W - bw - 6, by = 6;
                        ctx.fillStyle = accent;
                        rr(bx, by, bw, bh, 11); ctx.fill();
                        ctx.fillStyle = '#fff';
                        ctx.textAlign = 'center';
                        ctx.textBaseline = 'middle';
                        ctx.fillText(label, bx + bw / 2, by + bh / 2 + 0.5);
                      }
                      e.dataTransfer.setDragImage(canvas, W / 2, H / 2);
                    }
                  } catch { /* fall back to browser default */ }
                }}
                style={{
                  background: 'var(--bg2)', borderRadius: 14, overflow: 'hidden', cursor: 'pointer',
                  boxShadow: isSelected ? '0 0 0 2.5px var(--accent)' : '0 1px 3px rgba(0,0,0,0.04), 0 4px 20px rgba(0,0,0,0.05)',
                  contentVisibility: 'auto', containIntrinsicSize: 'auto 210px',
                } as React.CSSProperties}>
                <div style={{ height: 130, background: 'var(--bg3)', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
                  {/* E4: selection checkbox — appears on hover or when selected. */}
                  <button
                    onClick={e => { e.stopPropagation(); toggleSelected(rec.id); }}
                    title={isSelected ? 'Deselect' : 'Select for bulk actions'}
                    style={{
                      position: 'absolute', top: 6, left: 6, zIndex: 2,
                      width: 22, height: 22, borderRadius: 6, cursor: 'pointer',
                      border: isSelected ? 'none' : '1.5px solid rgba(255,255,255,0.7)',
                      background: isSelected ? 'var(--accent)' : 'rgba(0,0,0,0.35)',
                      color: '#fff', fontSize: 13, lineHeight: 1,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      opacity: isSelected ? 1 : 0.85,
                    }}>{isSelected ? '✓' : ''}</button>
                  <GalleryThumb rec={rec} />
                  {/* v4.9.2 — cursor-tracked highlight. Painted above the image,
                      below every control (z-index 1 vs the buttons' 2). */}
                  <span className="gal-sheen" aria-hidden="true" />
                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation();
                      const preferred = collectionFilter !== 'all' ? collectionFilter : (rec.collections?.[0] ?? null);
                      void toggleFavorite(rec.id, preferred).then(({ starred }) => {
                        setStarredIds(prev => {
                          const n = new Set(prev);
                          if (starred) n.add(rec.id); else n.delete(rec.id);
                          return n;
                        });
                      });
                    }}
                    title={starredIds.has(rec.id) ? 'Unfavorite' : 'Favorite'}
                    style={{
                      position: 'absolute', bottom: 6, left: 6, zIndex: 2,
                      width: 26, height: 26, borderRadius: 8, border: 'none', cursor: 'pointer',
                      background: starredIds.has(rec.id) ? 'rgba(245,158,11,0.95)' : 'rgba(0,0,0,0.45)',
                      color: '#fff', fontSize: 14, lineHeight: 1,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}
                  >{starredIds.has(rec.id) ? '★' : '☆'}</button>
                  {(() => {
                    const PROVIDER_BADGE: Record<string, string> = {
                      external: '𝕏', 'stable-diffusion': 'SD', comfyui: 'SD',
                      midjourney: 'MJ', openai: 'GPT', gemini: 'G', google: 'G', unknown: '?',
                      // Both local backends were absent, so every Forge and
                      // unComfy card rendered with no origin marker at all.
                      // v3.6: these were previously declared TWICE in this literal
                      // (as 'F'/'U' above). JS keeps the last, so the badges were
                      // right — but the dead pair was live TS1117 noise, which is
                      // exactly the class of warning the build gate was muting.
                      forge: 'FRG', comfy: 'FLX',
                    };
                    // v3.9.4 B1: Gemini's stamp is G, but a Veo clip is a
                    // different thing from a Nano Banana still and deserves to be
                    // readable as one at a glance.
                    const b = (rec.provider === 'gemini' && VIDEO_MODES.includes(rec.mode))
                      ? 'V'
                      : PROVIDER_BADGE[rec.provider ?? ''] ?? (rec.model === 'external' ? '𝕏' : '');
                    return b ? (
                      <span
                        title={`Source: ${rec.provider ?? 'external'}`}
                        style={{
                          position: 'absolute', top: 6, right: 6,
                          minWidth: 18, height: 18, borderRadius: 5, padding: '0 4px',
                          background: 'rgba(0,0,0,0.72)', color: '#fff',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: 9.5, fontWeight: 700, fontFamily: 'var(--font-mono)',
                          lineHeight: 1, pointerEvents: 'none',
                        }}
                      >{b}</span>
                    ) : null;
                  })()}
                  {false && (
                    <span
                      title="External generation (grok.com / Grok app)"
                      style={{
                        position: 'absolute', top: 6, right: 6,
                        width: 18, height: 18, borderRadius: 5,
                        background: 'rgba(0,0,0,0.72)', color: '#fff',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: 10.5, fontWeight: 700, fontFamily: 'var(--font-mono)',
                        letterSpacing: 0, lineHeight: 1, pointerEvents: 'none',
                      }}
                    >𝕏</span>
                  )}
                  {rec._groupKey && (rec._groupCount ?? 0) > 1 && (
                    <button type="button"
                      onClick={e => {
                        e.stopPropagation();
                        const key = rec._groupKey!;
                        setExpandedGroups(prev => { const n = new Set(prev); if (n.has(key)) n.delete(key); else n.add(key); return n; });
                      }}
                      title={expandedGroups.has(rec._groupKey) ? 'Collapse this Gallery group' : 'Expand this Gallery group'}
                      style={{ position: 'absolute', right: 6, bottom: 6, zIndex: 3, border: 'none', borderRadius: 999, padding: '5px 8px', cursor: 'pointer', background: 'rgba(0,0,0,0.70)', color: '#fff', fontSize: 9.5, fontWeight: 700 }}>
                      {rec._groupKind === 'session' ? '↳ Session' : '▦ Result Set'} · {rec._groupCount} {expandedGroups.has(rec._groupKey) ? '▴' : '▾'}
                    </button>
                  )}
                </div>
                <div style={{ padding: '8px 10px' }}>
                  <div style={{ fontSize: 10, color: 'var(--text-dimmer)', display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                    <span>{rec._groupKind === 'session' ? (rec.editSessionTitle || 'Edit Session') : rec._groupKind === 'result' ? `Result Set · ${rec._groupCount ?? rec.resultSetCount ?? 0} images` : (MODE_LABEL[rec.mode] ?? rec.mode)}</span>
                    <span>{fmtDate(galleryDisplayTimestamp(rec))}</span>
                  </div>
                  <div style={{
                    fontSize: 11, color: 'var(--text-dim)', marginTop: 4, lineHeight: 1.4,
                    display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
                  } as React.CSSProperties}>
                    {rec.prompt || '(no prompt)'}
                  </div>
                </div>
              </div>
            );
  };

  // ── v4.9 facet counts ─────────────────────────────────────────────────────
  // Each facet is counted with its OWN filter lifted, so "Kimi 12" means "12 if
  // you switched to Kimi", not "12 of the ones already showing". A count that
  // reads 0 for every option you have not selected is worse than no count.
  const indexRecords = React.useMemo(
    () => (records as unknown as IndexRecord[]).map(r => (starredIds.has(r.id) ? { ...r, starred: true } : r)),
    [records, starredIds]);

  const facets = React.useMemo(() => facetCounts(indexRecords, {
    mode: modeFilter, provider: providerFilter, collection: collectionFilter,
    starredOnly, search, gridId: gridFilter, semanticOrder, sortDir,
  } as GalleryFilters), [indexRecords, modeFilter, providerFilter, collectionFilter, starredOnly, search, gridFilter, semanticOrder, sortDir]);

  // ── v4.9 virtualiser ──────────────────────────────────────────────────────
  // `Load more` is gone. The wall now renders only the rows near the viewport
  // against a spacer of the full computed height, so a 4,000-entry archive
  // costs the same DOM as a 40-entry one. The row model is pure and lives in
  // utils/galleryIndex.ts; this component only owns measurement and scroll.
  const wallRef = React.useRef<HTMLDivElement | null>(null);
  const [wallW, setWallW] = React.useState(0);
  const [viewH, setViewH] = React.useState(800);
  const [scrollTop, setScrollTop] = React.useState(0);
  // Scroll fires far faster than we can usefully re-render. Coalesce to one
  // update per frame; without this a flick queues dozens of renders of a
  // sixty-card subtree and the queue is what you feel as lag.
  const scrollRaf = React.useRef(0);
  const onWallScroll = React.useCallback((e: React.UIEvent<HTMLDivElement>) => {
    shootCloseRef.current();   // s5 (B5): the shootout goes with any scroll
    const top = (e.target as HTMLDivElement).scrollTop;
    if (scrollRaf.current) return;
    scrollRaf.current = requestAnimationFrame(() => {
      scrollRaf.current = 0;
      setScrollTop(top);
    });
  }, []);
  // Density persists per-user; it is a browsing preference, not app state.
  const [cellSize, setCellSize] = React.useState<number>(() => {
    const v = Number(localStorage.getItem('locai-gallery-cell'));
    return v >= 96 && v <= 320 ? v : 168;
  });
  React.useEffect(() => { localStorage.setItem('locai-gallery-cell', String(cellSize)); }, [cellSize]);

  // v4.9.1 B1 — measurement is a CALLBACK REF, not a mount effect.
  //
  // v4.9 measured `wallRef.current` from a `useEffect(…, [])`. The wall only
  // renders inside the `filtered.length > 0` branch, so on first paint — while
  // the archive was still loading from IndexedDB — the node did not exist, the
  // ref was null, the effect bailed, and with an empty dependency array it
  // never ran again. `wallW` stayed 0 for the life of the page and the observer
  // was never attached.
  //
  // Everything the user saw followed from that one null: width 0 fell back to
  // 240px, 240px gave one column, one column gave full-width cards whose height
  // was computed from the fake 240px — a ~1000x251 letterbox showing a sliver
  // of a square image — and a handful of those rows was shorter than the
  // viewport, so there was nothing to scroll and multi-select was unreachable.
  //
  // A callback ref fires the moment the node mounts and again on every remount,
  // which is exactly the lifecycle a conditionally rendered node has.
  const roRef = React.useRef<ResizeObserver | null>(null);
  const measure = React.useCallback((el: HTMLDivElement | null) => {
    wallRef.current = el;
    roRef.current?.disconnect();
    roRef.current = null;
    if (!el) return;
    // clientWidth INCLUDES padding, and the grid lives inside it. Feeding the
    // padded figure to the row model overstates the usable width by the
    // scrollbar gutter, which is enough to make the last column overflow at
    // some densities. Read the real padding rather than hardcoding it.
    const read = () => {
      const cs = getComputedStyle(el);
      const pad = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
      setWallW(Math.max(0, el.clientWidth - pad));
      // v4.9.1.1 — CLAMP. `viewH` is what the virtualiser calls "one screen". If
      // the wall is ever unbounded (a CSS regression like the one this build
      // fixes), clientHeight becomes the FULL content height and the window
      // swallows every row — 4,200 cards, and every hover costs a third of a
      // second. The window can never legitimately exceed the browser viewport,
      // so cap it there and let the layout bug show up as a short wall rather
      // than as mysterious lag.
      const h = el.clientHeight || 800;
      setViewH(Math.min(h, window.innerHeight || h));
    };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    roRef.current = ro;
  }, []);
  React.useEffect(() => () => { roRef.current?.disconnect(); }, []);
  // KeepAlive activation changes the measurable viewport without a scroll.
  React.useLayoutEffect(() => {
    if (!active) return;
    const frame = requestAnimationFrame(() => {
      const el = wallRef.current;
      if (el) { measure(el); setScrollTop(el.scrollTop); }
    });
    return () => cancelAnimationFrame(frame);
  }, [active, measure, loading]);

  // Have we actually measured? A width we invented is not a width. The old
  // `Math.max(240, wallW)` turned "not measured yet" into a confident wrong
  // layout — a silent fallback, which is the thing this project has a standing
  // rule against. Below the threshold we render nothing and wait one frame.
  const measured = wallW >= 200;

  const rowModel = React.useMemo(
    () => shuffled ? buildFlatRowModel(filtered as unknown as IndexRecord[], { width: Math.max(240, wallW), cell: cellSize }, shuffled.pinned)
      : buildRowModel(filtered as unknown as IndexRecord[], { width: Math.max(240, wallW), cell: cellSize }),
    [filtered, shuffled, wallW, cellSize]);

  const range = visibleRange(rowModel, scrollTop, viewH);

  /** The day the spine should light up — derived, never stored. */
  const activeDay = dayAtOffset(rowModel, scrollTop);
  const spine = React.useMemo(() => spineModel(rowModel), [rowModel]);
  /* v5.3.2 — the spine scrolls itself now (see 08-gallery.css), so it also has to
     FOLLOW the wall. Without this the two scroll independently and the lit tick
     wanders off screen, which is worse than the old cut-off: the ruler would be
     reachable and wrong. */
  const spineRef = React.useRef<HTMLDivElement | null>(null);
  React.useEffect(() => {
    const host = spineRef.current;
    if (!host || !activeDay) return;
    const tick = host.querySelector('.gal-tick.on') as HTMLElement | null;
    if (!tick) return;
    const top = tick.offsetTop - host.clientHeight / 2;
    host.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }, [activeDay]);

  const scrollWallTo = React.useCallback((top: number) => {
    wallRef.current?.scrollTo({ top, behavior: 'smooth' });
  }, []);

  // Resolve a pending focus once the row model reflects the current filters.
  React.useEffect(() => {
    if (!pendingFocus || !rowModel.rows.length) return;
    const top = offsetForId(rowModel, pendingFocus, viewH);
    if (top === null) {
      // In the archive but filtered out — clear the filters and try next pass.
      if (modeFilter !== 'all' || providerFilter !== 'all' || collectionFilter !== 'all'
          || dateFilter !== 'all' || starredOnly || referencedOnly || search || gridFilter) {
        setModeFilter('all'); setProviderFilter('all'); setCollectionFilter('all');
        setDateFilter('all'); setStarredOnly(false); setReferencedOnly(false); setSearch(''); setGridFilter(null);
        return;
      }
      setPendingFocus(null);
      return;
    }
    wallRef.current?.scrollTo({ top, behavior: 'auto' });
    setFlashId(pendingFocus);
    setPendingFocus(null);
    const t = window.setTimeout(() => setFlashId(null), 1600);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingFocus, rowModel, viewH]);

  // ── v4.9 P7: the rail panel ───────────────────────────────────────────────
  // Every maintenance tool that existed still exists — Add entry (with its
  // optional prompt field), Add pre-populated entry, thumbnail matching, video
  // maintenance, backup/restore, collections. Nothing was dropped in the move;
  // the panel simply stopped taking 392px away from the wall.
  const railPanel = (
    <div className="gal-rail">
        {/* v4.9.1.1 — the rail's Collections card is gone. It duplicated the
            chips under the filter bar, which already filter, reorder and
            receive drops; two controls for one job is how they drift apart.
            Rename and delete moved ONTO the chips, where the collection is. */}
        <GalleryMaintenance metas={records} onChanged={() => { void loadArchive(); }} />
        <VideoRepair records={records} onChanged={() => { void loadArchive(); }} />
    </div>
  );

  // Widen the window by ~2 screens either side, then push it to state only when
  // it actually moves — otherwise every scroll frame would re-run the effect.
  React.useEffect(() => {
    const rows = rowModel.rows;
    if (!rows.length) return;
    const first = rows[Math.min(range.start, rows.length - 1)];
    const last = rows[Math.max(0, Math.min(range.end, rows.length) - 1)];
    const lo = first && first.type === 'cells' ? first.from : 0;
    const hi = last && last.type === 'cells' ? last.to : lo + rowModel.columns * 8;
    const pad = rowModel.columns * 12;
    const nf = Math.max(0, lo - pad);
    const nt = Math.min(filtered.length, hi + pad);
    setHydrateFrom(f => (Math.abs(f - nf) > rowModel.columns ? nf : f));
    setHydrateTo(t => (Math.abs(t - nt) > rowModel.columns ? nt : t));
  }, [range.start, range.end, rowModel, filtered.length]);

  const rowsToRender = !measured ? [] : rowModel.rows.slice(range.start, range.end).map((row, i) => {
    const key = `${row.type}-${range.start + i}`;
    if (row.type === 'header') {
      return (
        <div key={key} className="gal-dayhdr" style={{ position: 'absolute', top: row.y, left: 0, right: 0, height: row.h }}>
          <span className="gal-dayhdr-d">{row.label}</span>
          <span className="gal-dayhdr-c">{row.count}</span>
          <span className="gal-dayhdr-line" />
        </div>
      );
    }
    return (
      <div key={key} style={{
        position: 'absolute', top: row.y, left: 0, right: 0, height: row.h,
        display: 'grid', gap: 11,
        gridTemplateColumns: `repeat(${rowModel.columns}, minmax(0, 1fr))`,
      }}>
        {filtered.slice(row.from, row.to).map(rec => renderCard(rec as ArchiveRecord))}
      </div>
    );
  });

  const modesPresent: string[] = Array.from(new Set(records.map(r => String(r.mode))));
  const providersPresent: string[] = Array.from(new Set(records.map(r => String(r.provider ?? 'xai'))));
  const monthsPresent: string[] = Array.from(new Set(rowModel.days.map(d => d.key.slice(0, 7))));

  return (
    <div className="gallery-root" style={{ display: 'flex', gap: 20, alignItems: 'flex-start' }}>
      {/* v4.9 — ambient drift. Gradient position only; see index.css for why
          this is not a blur. */}
      <div className="gal-aurora" aria-hidden="true"><i /><i /></div>
    <div className="gallery-col-main" style={{ flex: 1, minWidth: 0 }}>{/* v2.7: uncapped — the wall claims every column the window allows */}
      {notice?.on === '' && <p className="gal-notice" role="alert">{notice.text}</p>}
      {fullView && 'text' in fullView && detail && onShell(
        <Popover className="gal-reader" label={noteKind(detail)} title={noteKind(detail)} meta={fmtDate(galleryDisplayTimestamp(detail))}
          onClose={() => setFullView(null)} data-gallery-reader>
          <NoteText rec={detail} stored={fullView.text} />
        </Popover>
      )}
      {fullView && 'src' in fullView && (
        <MediaLightbox src={fullView.src} isVideo={fullView.isVideo}
          caption={fullViewNote ? `${detail?.prompt ?? ''} · ${fullViewNote}` : detail?.prompt}
          onClose={() => setFullView(null)} />
      )}

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 4, flexWrap: 'wrap' }}>
        <div style={{ fontSize: 20, fontWeight: 600 }}>Gallery</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {/* v3.11: Compare runs only started tagging themselves in this build,
              so everything made before it is untagged. This reads the archive's
              OWN metadata — settings text and compareId — rather than guessing
              from prompts, and skips anything already in the collection. */}
          <button className="btn btn-ghost gal-actbtn" disabled={!!sorting}
            title="Find older Compare generations by their stored settings and file them into the Compare collections"
            onClick={async () => {
              setSorting('Reading the archive…');
              try {
                const imgId = await ensureCollectionNamed(COMPARE_IMAGE_COLLECTION);
                const vidId = await ensureCollectionNamed(COMPARE_VIDEO_COLLECTION);
                let filed = 0, scanned = 0;
                for (const rec of records) {
                  scanned++;
                  if (scanned % 50 === 0) setSorting(`Checked ${scanned} of ${records.length}…`);
                  const s = (rec.settings ?? '');
                  const looksCompare = !!rec.compareId || /^Compare · /.test(s) || /^cmp-/.test(rec.id);
                  if (!looksCompare) continue;
                  const target = VIDEO_MODES.includes(rec.mode) ? vidId : imgId;
                  if (!target) continue;
                  const key = `meta:${rec.id}`;
                  const raw = await idbGetRaw(key);
                  if (typeof raw !== 'string' || !raw) continue;
                  const meta = JSON.parse(raw) as { collections?: string[] };
                  const have = meta.collections ?? [];
                  if (have.includes(target)) continue;
                  meta.collections = [...have, target];
                  await idbPutRaw(key, JSON.stringify(meta));
                  filed++;
                }
                setSorting(filed ? `Filed ${filed} older generation${filed === 1 ? '' : 's'}.` : 'Nothing left to file.');
                void loadArchive();
              } catch (e) {
                setSorting(e instanceof Error ? e.message : 'Sorting failed');
              }
              setTimeout(() => setSorting(''), 6000);
            }}>
            {sorting || '⇄ Sort Compare runs'}
          </button>
          <button
            type="button"
            className="btn btn-ghost gal-actbtn"
            style={{
              opacity: selectedIds.size > 1 ? 1 : 0.45,
              cursor: selectedIds.size > 1 ? 'pointer' : 'not-allowed',
            }}
            disabled={selectedIds.size <= 1}
            title={selectedIds.size > 1
              ? `Favorite ${selectedIds.size} selected — uses active collection filter when set`
              : 'Select 2+ cards to bulk-favorite'}
            onClick={() => {
              if (selectedIds.size <= 1) return;
              const preferred = collectionFilter !== 'all' ? collectionFilter : null;
              void (async () => {
                const next = new Set(starredIds);
                for (const id of selectedIds) {
                  const { starred } = await toggleFavorite(id, preferred);
                  if (starred) next.add(id); else next.delete(id);
                }
                setStarredIds(next);
              })();
            }}
          >★ Favorite selected{selectedIds.size > 1 ? ` (${selectedIds.size})` : ''}</button>
          <button className={`btn ${showBackup ? 'btn-primary' : 'btn-ghost'} gal-actbtn`}
            onClick={() => setShowBackup(v => !v)}
            title="Back up or restore the whole archive — records, media, collections and prompts">
            ⛨ Backup
          </button>
          {onImport && (
            <button className="btn btn-ghost gal-actbtn" onClick={onImport}
              title="Import a history JSON backup — entries are archived here too">⬆ Import</button>
          )}
          {/* v5.2.3 — the second search box is GONE. It sat in the actions row
              with its own ✦ while the v4.9 pill bar carried the one people
              actually type in; two inputs on one state is a control that
              disagrees with itself. Search and ✦ now live together, once,
              below. */}
          {confirmWipe ? (
            <>
              <button className="btn btn-icon" style={{ background: 'var(--red, #dc2626)', color: '#fff', fontSize: 11 }} onClick={handleWipe}>Confirm wipe</button>
              <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => setConfirmWipe(false)}>Cancel</button>
            </>
          ) : (
            <button className="btn btn-ghost gal-actbtn gal-actbtn-danger"
              onClick={() => setConfirmWipe(true)} title="Delete the entire archive (prompts + thumbnails)">Wipe archive</button>
          )}
          {/* v6.8.8.10 s5 (B1, Ty 12-21 locked): Randomize: the button reshuffles on every press (and turns Randomize on); the
              switch beside it goes between the day-by-day Timeline and the Randomize wall. */}
          <span className="gal-random" role="group" aria-label="Gallery view" data-gal-view={gv.view}>
            <button type="button" className="btn btn-ghost gal-actbtn gal-random-btn" data-gal-randomize onClick={pressRandomize}
              title={randomOn ? 'Shuffle again (new entries join the shuffle)' : 'Shuffle the wall and switch to Randomize'}><span aria-hidden>⤨</span> Randomize</button>
            <Toggle className="gal-random-toggle" label="Randomize view" checked={gv.view === 'randomize'} onChange={flipView} showLabel={false} showState={false} data-gal-randomize-toggle />
            <span className="gal-random-word" aria-hidden>{gv.view === 'randomize' ? 'Randomize' : 'Timeline'}</span>
          </span>
        </div>
      </div>

      {/* ── v4.9 filter bar: pills with live counts ───────────────────────
          Selects became pills because a select hides its options until you
          commit to opening it, and at 4,000 entries the useful information is
          exactly what is behind the menu: how many of each there are. Long
          lists open a popover; short ones stay inline. */}
      <div className="gal-pillbar">
        <input
          className="gal-search"
          value={search}
          onChange={e => onSearchChange(e.target.value)}
          onKeyDown={onSearchKey}
          placeholder={semanticMode
            ? 'Describe it — ⏎ searches by meaning'
            : 'Search prompts, models, notes…'} />
        {(openaiKey || getEmbedBackend() === 'local') && (
          <button
            className={`gal-sem${semanticMode ? ' on' : ''}`}
            aria-pressed={semanticMode}
            onClick={() => { setSemanticMode(m => !m); exitSemantic(); }}
            title={semanticMode
              ? 'Semantic search is ON — press ⏎ to rank by meaning'
              : 'Search by meaning instead of by keyword'}
          >✦</button>
        )}
        {semanticOrder && (
          <button className="gal-semexit" onClick={exitSemantic}
            title="Show the whole archive again">
            ✦ {semanticQuery ? `“${semanticQuery.slice(0, 28)}”` : 'meaning'} ✕
          </button>
        )}
        <span className="gal-pillsep" />

        <GalPop popId="mode" openId={popOpen} setOpenId={setPopOpen} label="Mode" value={modeFilter === 'all' ? null : (MODE_LABEL[modeFilter] ?? modeFilter)}
          options={[{ id: 'all', label: 'All modes', n: facets.total },
            // Sorted by volume: at 4,000 entries the useful order is what you
            // actually make, not the order the enum happens to be declared in.
            ...modesPresent.map(m => ({ id: m, label: MODE_LABEL[m] ?? m, n: facets.mode[m] ?? 0 }))
              .sort((a, b) => b.n - a.n)]}
          onPick={setModeFilter} />

        <GalPop popId="prov" openId={popOpen} setOpenId={setPopOpen} label="Provider" value={providerFilter === 'all' ? null : (PROVIDER_LABEL[providerFilter] ?? providerFilter)}
          options={[{ id: 'all', label: 'All providers', n: facets.total },
            ...providersPresent.map(pv => ({ id: pv, label: PROVIDER_LABEL[pv] ?? pv, n: facets.provider[pv] ?? 0, tint: PROVIDER_TINT[pv] }))
              .sort((a, b) => b.n - a.n)]}
          onPick={setProviderFilter} />

        <GalPop popId="date" openId={popOpen} setOpenId={setPopOpen} label="Date" value={dateFilter === 'all' ? null : dayLabelOf(dateFilter)}
          options={[{ id: 'all', label: 'All dates', n: facets.total },
            ...monthsPresent.map(mk => ({ id: `m:${mk}`, label: monthLabel(mk), n: facets.month[mk] ?? 0 }))]}
          onPick={id => {
            // Date is NAVIGATION, not a filter: jumping to March must not throw
            // away the mode or collection you are browsing. Picking a month
            // scrolls to it; only "All dates" clears an old day filter.
            if (id === 'all') { setDateFilter('all'); return; }
            const mk = id.slice(2);
            const first = rowModel.days.find(d => d.key.startsWith(mk));
            if (first) { setDateFilter('all'); scrollWallTo(first.y); }
          }} />

        <button className={`gal-pill ${starredOnly ? 'on' : ''}`} onClick={() => setStarredOnly(v => !v)}>
          ★ Starred <span className="gal-pill-n">{facets.starred}</span>
        </button>
        {/* v4.10 D18 — a plain boolean toggle, same shape as Starred, counted
            inline rather than threaded through galleryIndex.ts's facetCounts:
            that module's per-option-lifted counting exists for Mode/Provider/
            Collection, where each option needs its own count; a single
            on/off toggle does not need that machinery, and galleryIndex.ts is
            a separately-verified module from an earlier build, out of this
            feature's scope to extend. */}
        {referencedEntryIds.size > 0 && (
          <button className={`gal-pill ${referencedOnly ? 'on' : ''}`} onClick={() => setReferencedOnly(v => !v)}
            title="Entries used as a reference image in a built reference">
            ◈ References <span className="gal-pill-n">{records.filter(r => referencedEntryIds.has(r.id)).length}</span>
          </button>
        )}
        <button className="gal-pill" onClick={() => setSortDir(d => d === 'newest' ? 'oldest' : 'newest')}
          title="Sort by generation date">
          {sortDir === 'newest' ? 'Newest ↓' : 'Oldest ↑'}
        </button>
        <button className="gal-pill" onClick={() => void loadArchive()} title="Reload the archive">↺</button>

        <span className="gal-pillsep" />
        <label className="gal-density" title="Entry size">
          DENSITY
          <input type="range" min={96} max={300} step={4} value={cellSize}
            onChange={e => setCellSize(Number(e.target.value))} />
        </label>
      </div>

      {/* ── v4.9 collection chips ───────────────────────────────────────────
          Pinned under the filters so they are always browsable and always
          re-orderable — not summoned only by a drag, which made them
          unmanageable. When entries are selected they GROW into drop targets,
          so the same control filters, receives and reorders. */}
      <div className={`gal-chips ${selectedIds.size > 0 ? 'arming' : ''}`}>
        {selectedIds.size > 0 && (
          <span className="gal-chips-cue">
            Drop {selectedIds.size} {selectedIds.size === 1 ? 'entry' : 'entries'} into →
          </span>
        )}
        <button className={`gal-chip ${collectionFilter === 'all' ? 'on' : ''}`}
          onClick={() => setCollectionFilter('all')}>
          All <span className="gal-chip-n">{facets.total}</span>
        </button>
        {collections.map(cl => (
          <button key={cl.id}
            className={`gal-chip ${collectionFilter === cl.id ? 'on' : ''} ${chipOver === cl.id ? 'over' : ''}`}
            draggable
            onDragStart={e => { e.dataTransfer.setData(COLL_DRAG_TYPE, cl.id); e.dataTransfer.effectAllowed = 'copyMove'; }}
            onDragOver={e => {
              e.preventDefault();
              // A collection being dragged means "reorder"; anything else means
              // "file into". Same target, two verbs, told apart by payload type.
              setChipOver(cl.id);
            }}
            onDragLeave={() => setChipOver(c => (c === cl.id ? null : c))}
            onDrop={e => {
              e.preventDefault(); setChipOver(null);
              const moved = e.dataTransfer.getData(COLL_DRAG_TYPE);
              if (moved && moved !== cl.id) { void reorderCollections(moved, cl.id); return; }
              const ids = (e.dataTransfer.getData('text/plain') || '').split(',').filter(Boolean);
              ids.forEach(rid => addToCollection(rid, cl.id));
              if (ids.length) clearSelection();
            }}
            onClick={() => setCollectionFilter(c => (c === cl.id ? 'all' : cl.id))}
            title={
              selectedIds.size ? `Drop ${selectedIds.size} here · drag to reorder`
              : isReference(cl) ? `${referenceSummary(cl)} · Filter · drag to reorder`
              : 'Filter · drag to reorder'
            }>
            <span className="gal-chip-sw" style={{ background: collTint(cl.id) }} />
            <span className="gal-chip-name">
              {/* v4.10 Phase 10 — a built reference's badge. The swatch itself
                  stays a colour dot rather than embedding the contact sheet:
                  at 11px an image conveys nothing, and the sheet is already a
                  normal, fully visible Gallery card one click away. The badge
                  is the meaningful signal at chip scale. */}
              {isReference(cl) && <span style={{ opacity: 0.85 }}>◈ </span>}
              {cl.name}
            </span>
            <span className="gal-chip-n">
              {selectedIds.size > 0 ? `+${selectedIds.size}` : (facets.collection[cl.id] ?? 0)}
            </span>
            {/* Management lives on the collection itself now, revealed on hover
                so it never competes with the name. */}
            <span className="gal-chip-acts">
              {isReference(cl) && onOpenInBuilder && (
                <span role="button" tabIndex={-1} title="Open in Reference Builder"
                  onClick={e => { e.stopPropagation(); onOpenInBuilder(cl.id); }}>◈</span>
              )}
              {!cl.system && cl.id !== FAVORITES_COLL_ID && <><span role="button" tabIndex={-1} title="Rename"
                onClick={e => {
                  e.stopPropagation();
                  const name = window.prompt('Rename collection', cl.name);
                  if (name) void renameCollection(cl.id, name);
                }}>✎</span>
              <span role="button" tabIndex={-1}
                title={collDeleteId === cl.id ? 'Click again to confirm' : 'Delete (entries stay in the Gallery)'}
                className={collDeleteId === cl.id ? 'armed' : ''}
                onClick={e => {
                  e.stopPropagation();
                  if (collDeleteId === cl.id) { void deleteCollection(cl.id); return; }
                  setCollDeleteId(cl.id);
                  window.setTimeout(() => setCollDeleteId(c => (c === cl.id ? null : c)), 3000);
                }}>{collDeleteId === cl.id ? '✓' : '✕'}</span></>}
            </span>
          </button>
        ))}
        <button className="gal-chip new"
          onClick={() => {
            const name = window.prompt('New collection');
            if (name) void createCollection(name);
          }}>+ New</button>
      </div>

      {noteSummary}

      {showBackup && (
        /* v4.2.1: the maintenance panel scrolls on its own. It and the entry
           grid shared one scroll context, so reaching the backup controls meant
           scrolling past every generation in the archive. */
        <div className="gallery-maintenance" style={{ marginTop: 12 }}>
          <ArchiveBackup
            history={history}
            onRestoreState={onRestoreState}
            onImported={() => { void loadArchive(); }}
          />
        </div>
      )}

      {gridFilter ? (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap',
          margin: '10px 0 4px', padding: '9px 12px', borderRadius: 10,
          background: 'var(--accent-bg)', color: 'var(--accent-text)', fontSize: 12,
        }}>
          <span>▩ Seed lab grid — {filtered.length} cell{filtered.length === 1 ? '' : 's'}, in the order they were run</span>
          <span style={{ flex: 1 }} />
          <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => setGridFilter(null)}>
            ✕ Back to the whole archive
          </button>
        </div>
      ) : grids.length > 0 && (
        <div style={{ margin: '10px 0 4px' }}>
          <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-dimmer)', marginBottom: 6 }}>
            Seed lab grids
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {grids.slice(0, 8).map(g => (
              <button key={g.id} onClick={() => setGridFilter(g.id)}
                title={`${g.cells} cells · ${new Date(g.when).toLocaleString()}`}
                style={{
                  fontSize: 11, padding: '5px 11px', borderRadius: 999, border: 'none',
                  cursor: 'pointer', background: 'var(--bg3)', color: 'var(--text-dim)',
                  maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                }}>
                ▩ {g.label} <span style={{ color: 'var(--text-dimmer)' }}>· {g.cells}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {semanticStatus && (
        <div style={{ fontSize: 11.5, color: 'var(--accent-text)', margin: '2px 0 8px' }}>
          ✦ {semanticStatus}
          {semanticOrder && (
            <>
              {' · '}
              <button className="gal-semlink" onClick={exitSemantic}>show everything</button>
            </>
          )}
        </div>
      )}
      <div style={{ fontSize: 12, color: 'var(--text-dimmer)', marginBottom: 16 }}>
        Every generation's prompt, settings, and preview — kept permanently on this machine, even after it leaves the sidebar.
        {records.length > 0 && ` · ${filtered.length.toLocaleString()} shown${filtered.length !== records.length ? ` of ${records.length.toLocaleString()}` : ''}`}
        {health && (health.noThumb > 0 || health.noOut > 0) && (
          <span title={`${health.noThumb} record${health.noThumb === 1 ? '' : 's'} have no thumbnail tier and ${health.noOut} have no output tier. Usually an import that stopped early — re-import that part; media restores even if a bucket in it fails.`}
            style={{ color: 'var(--red, #dc2626)', marginLeft: 6, cursor: 'help' }}>
            · {health.noThumb} without thumbnails
          </span>
        )}
      </div>

      {/* v6.8.8.10 s5 (Gate B follow-up, CI run 50878456321). Cause: every archive read set `loading`, and `loading` replaced
          the whole wall with "Loading archive…". The read also runs on its own after any new entry is written
          (subscribeArchive, 250 ms after the write), so each entry that arrived while the Gallery was open blanked the wall,
          lost its scroll place and, in Randomize, dropped the cards under his click. Only the first read, before any record
          is known, shows the line; a later read refreshes the wall in place. */}
      {loading && records.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '56px 0', color: 'var(--text-dimmer)', fontSize: 13 }}>Loading archive…</div>
      ) : filtered.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '64px 0' }}>
          <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-dim)', marginBottom: 6 }}>
            {records.length === 0 ? 'Nothing archived yet' : 'No matches'}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-dimmer)' }}>
            {records.length === 0
              ? 'Generations from this build onward are archived automatically as you create them.'
              : 'Try a different search or mode filter.'}
          </div>
        </div>
      ) : (
        <>
          {selectedIds.size > 0 && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12,
              padding: '8px 12px', borderRadius: 10, background: 'var(--accent-bg)',
              color: 'var(--accent-text)', fontSize: 12,
            }}>
              <span style={{ fontWeight: 600 }}>{selectedIds.size} selected</span>
              <span style={{ color: 'var(--text-dim)' }}>Drag any selected card onto a collection to file them all.</span>
              <span style={{ flex: 1 }} />
              <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={clearSelection}>Clear</button>
            </div>
          )}
          {/* ── v4.9 spine ──────────────────────────────────────────────
              A ruler on the canvas, not a second sidebar: no panel background
              and no border, so it never competes with the nav rail beside it.
              It sits on the LEFT deliberately — anything within reach of the
              right edge fights the settings rail's hover-reveal. */}
          <div className={`gal-spinewrap${randomOn ? ' is-random' : ''}`} data-gal-spine={randomOn ? 'receded' : 'shown'}>
          <div className="gal-spine" ref={spineRef} aria-hidden="true">
            {spine.map(mo => (
              <div key={mo.month} className="gal-spine-mo">
                <div className="gal-spine-lbl">{mo.label.replace(' 20', " '")}</div>
                {mo.days.map(d => (
                  <button key={d.key}
                    className={`gal-tick ${activeDay === d.key ? 'on' : ''}`}
                    title={`${dayLabelOf(d.key)} · ${d.count} ${d.count === 1 ? 'entry' : 'entries'}`}
                    onClick={() => { const t = offsetForDay(rowModel, d.key, 8); if (t !== null) scrollWallTo(t); }}>
                    <span className="gal-tick-bar" style={{ width: `${18 + d.weight * 26}px` }} />
                  </button>
                ))}
              </div>
            ))}
          </div>
          <div className={`gallery-scroll gal-wall${selectedIds.size > 0 ? ' has-selection' : ''}`} ref={measure}
            onScroll={onWallScroll}>
          <div className="gallery-entries" style={{ position: 'relative', height: measured ? rowModel.height : 0 }}>
            {rowsToRender}
          </div>
          {!measured && (
            <div style={{ padding: '40px 0', textAlign: 'center', fontSize: 12, color: 'var(--text-dimmer)' }}>
              Measuring the wall…
            </div>
          )}

          </div>
          </div>
        </>
      )}

      {shoot.node /* v6.8.8.10 s5 (B5): the hover shootout, placed on document.body */}
      {/* Detail overlay — the prompt-retrieval workflow */}
      {detail && !fullView && (
        <div onClick={() => setDetail(null)}
          style={{
            position: 'fixed', inset: 0, zIndex: 250, background: 'rgba(0,0,0,0.6)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24,
            backdropFilter: 'blur(3px)',
          }}>
          {(() => {
            const i = filtered.findIndex(r => r.id === detail.id);
            const caret = (side: 'left' | 'right'): React.CSSProperties => ({
              position: 'absolute', top: '50%', transform: 'translateY(-50%)',
              [side]: 16, width: 40, height: 56, borderRadius: 12,
              background: 'rgba(0,0,0,0.42)', color: '#fff', border: 'none',
              fontSize: 26, cursor: 'pointer', lineHeight: 1, zIndex: 1,
            });
            return (
              <>
                {i > 0 && (
                  <button onClick={e => { e.stopPropagation(); void goTo(-1); }} title="Previous entry (←)" style={caret('left')}>‹</button>
                )}
                {i >= 0 && i < filtered.length - 1 && (
                  <button onClick={e => { e.stopPropagation(); void goTo(1); }} title="Next entry (→)" style={caret('right')}>›</button>
                )}
              </>
            );
          })()}
          <div data-gallery-entry-card onClick={e => e.stopPropagation()}
            onTouchStart={e => { touchXRef.current = e.touches[0]?.clientX ?? null; }}
            onTouchEnd={e => {
              const x0 = touchXRef.current; touchXRef.current = null;
              const x1 = e.changedTouches[0]?.clientX;
              if (x0 == null || x1 == null) return;
              const dx = x1 - x0;
              if (Math.abs(dx) > 60) void goTo(dx < 0 ? 1 : -1);
            }}
            style={{
              background: 'var(--bg2)', borderRadius: 18, maxWidth: 560, width: '100%',
              maxHeight: '85vh', overflowY: 'auto', boxShadow: '0 12px 48px rgba(0,0,0,0.3)',
            }}>
            {(detailImage || detail.thumb || detailThumb) && (
              <img src={detailImage || detail.thumb || detailThumb} alt="" onClick={() => handleViewFull(detail)}
                title="Click to view full resolution"
                style={{ width: '100%', maxHeight: 420, objectFit: 'contain', background: 'var(--bg3)', display: 'block', cursor: 'zoom-in' }} />
            )}
            <div style={{ padding: 18 }}>
              <div data-gallery-metadata>
              <div style={{ fontSize: 11, color: 'var(--text-dimmer)', marginBottom: 8 }}>
                {MODE_LABEL[detail.mode] ?? detail.mode} · {fmtDate(galleryDisplayTimestamp(detail))}{detail.displayTimestamp && <span> · Original: {fmtDate(detail.timestamp)}</span>}
              </div>
              {editingPrompt ? (
                <div style={{ marginBottom: 14 }}>
                  <textarea
                    value={promptDraft}
                    onChange={e => setPromptDraft(e.target.value)}
                    rows={4}
                    placeholder="Describe this generation…"
                    style={{ width: '100%', fontSize: 13, lineHeight: 1.55, resize: 'vertical', marginBottom: 8 }}
                  />
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                    <span style={{ fontSize: 10.5, color: 'var(--text-dimmer)' }}>Date</span>
                    <input type="datetime-local" value={dateDraft} onChange={e => setDateDraft(e.target.value)}
                      title="Changes the display date and Gallery organization; original generation timestamp stays unchanged"
                      style={{ fontSize: 12, padding: '5px 9px' }} />
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="btn btn-primary" style={{ fontSize: 11 }}
                      onClick={async () => {
                        // Persist to the archive record so the prompt survives forever
                        const parsedTs = dateDraft ? new Date(dateDraft).getTime() : galleryDisplayTimestamp(detail);
                        const newTs = Number.isFinite(parsedTs) && parsedTs > 1e12 ? parsedTs : detail.timestamp;
                        const updated = { ...detail, prompt: promptDraft.trim(), displayTimestamp: newTs };
                        // Only onto a record that is still there: saving a prompt must not bring back an entry deleted in another tab.
                        const key = `meta:${detail.id}`;
                        setNotice(null);
                        try {
                          await idbAtomicUpdate([key], (values): Record<string, string> => {
                            const raw = values[key];
                            if (typeof raw !== 'string' || !raw) return {};
                            let metaObj: Record<string, unknown> = {};
                            try { metaObj = JSON.parse(raw); } catch { /* rebuild */ }
                            return { [key]: JSON.stringify({ ...metaObj, ...updated, thumb: undefined }) };
                          });
                        } catch (e) {
                          console.warn('[gallery] prompt not saved:', e);
                          setNotice({ on: detail.id, text: 'Your change was not saved, because the browser would not open the Gallery\'s storage. Copy it, reload LocAI and try again.' });
                          return;
                        }
                        // v6.8.6.5 E02: a changed prompt's vectors describe the old text; a date-only edit keeps them.
                        if ((detail.prompt ?? '').trim() !== promptDraft.trim()) await invalidateEmbedding(detail.id);
                        setRecords(prev => prev
                          .map(r => r.id === detail.id ? { ...r, prompt: promptDraft.trim(), displayTimestamp: newTs } : r)
                          .sort((a, b) => (galleryDisplayTimestamp(b) ?? 0) - (galleryDisplayTimestamp(a) ?? 0)));
                        setDetail(updated);
                        setEditingPrompt(false);
                      }}>✓ Save prompt</button>
                    <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => setEditingPrompt(false)}>Cancel</button>
                  </div>
                </div>
              ) : detail.mode === 'note' ? (
                /* ── v5.2.3 · A SAVED CONVERSATION IS A DOCUMENT ─────────────
                   It was rendered as a prompt: plain text, pre-wrap, in a box
                   that grew to whatever it contained and could not be scrolled
                   — so a roundtable was a truncated wall with no headings and
                   no way to reach the end of it. The markdown renderer the chat
                   surfaces already use does the formatting; the box bounds
                   itself and scrolls. The text comes from `doc:<id>`, falling
                   back to the entry's excerpt for records written before that
                   key existed. */
                <NoteText rec={detail} stored={docText} />
              ) : (
                <div style={{
                  fontSize: 13, color: 'var(--text)', lineHeight: 1.55, marginBottom: 14,
                  whiteSpace: 'pre-wrap', wordBreak: 'break-word',
                  background: 'var(--bg3)', borderRadius: 10, padding: '10px 12px',
                  userSelect: 'text', position: 'relative',
                }}>
                  {detail.prompt || <span style={{ color: 'var(--text-dimmer)' }}>(no prompt — click ✎ to add one)</span>}
                  <button
                    onClick={() => {
                      setPromptDraft(detail.prompt || '');
                      // datetime-local wants local "YYYY-MM-DDTHH:MM"
                      const d = new Date(galleryDisplayTimestamp(detail) || Date.now());
                      const pad = (x: number) => String(x).padStart(2, '0');
                      setDateDraft(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`);
                      setEditingPrompt(true);
                    }}
                    title="Edit this entry's prompt & date"
                    style={{ position: 'absolute', top: 6, right: 6, background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-dimmer)', fontSize: 12, padding: 2, lineHeight: 1 }}
                  >✎</button>
                </div>
              )}
              <div style={{ fontSize: 11, color: 'var(--text-dimmer)', lineHeight: 1.8, marginBottom: 16 }}>
                {detail.model && <>Model: <strong style={{ color: 'var(--text-dim)' }}>{detail.model}</strong><br /></>}
                {detail.imageQuality && <>Quality: <strong style={{ color: 'var(--text-dim)' }}>{detail.imageQuality}</strong> · </>}
                {detail.aspectRatio && <>Aspect: <strong style={{ color: 'var(--text-dim)' }}>{detail.aspectRatio}</strong> · </>}
                {detail.imageResolution && <>Resolution: <strong style={{ color: 'var(--text-dim)' }}>{detail.imageResolution.toUpperCase()}</strong> · </>}
                {detail.resultSetId && <>Result Set: <strong style={{ color: 'var(--text-dim)' }}>{(detail.resultSetIndex ?? 0) + 1}/{detail.resultSetCount ?? '?'}</strong> · </>}
                {detail.editSessionId && <>Edit Session: <strong style={{ color: 'var(--text-dim)' }}>{detail.editSessionTitle || 'Session'} · edit {detail.editSequence ?? '?'}</strong><br /></>}
                {detail.videoComposition && <>Composition: <strong style={{ color: 'var(--text-dim)' }}>{detail.videoComposition}</strong> · </>}
                {detail.videoContinuationOf && <>Continues: <strong style={{ color: 'var(--text-dim)' }}>{detail.videoContinuationOf.slice(0, 8)}</strong> · </>}
                {detail.generateAudio != null && <>Audio: <strong style={{ color: 'var(--text-dim)' }}>{detail.generateAudio ? 'on' : 'off'}</strong> · </>}
                {detail.resolution && <>Resolution: <strong style={{ color: 'var(--text-dim)' }}>{detail.resolution}</strong> · </>}
                {detail.duration != null && <>Duration: <strong style={{ color: 'var(--text-dim)' }}>{detail.duration}s</strong> · </>}
                {detail.count != null && detail.count > 1 && <>Count: <strong style={{ color: 'var(--text-dim)' }}>{detail.count}</strong> · </>}
                {detail.inputCount != null && detail.inputCount > 0 && <>Sources: <strong style={{ color: 'var(--text-dim)' }}>{detail.inputCount}</strong> · </>}
                {/* v5.2.2.1 — `!= null` is not "is a number". Records written
                    before the fix above hold an object here, and they are still
                    in the archive: coerce and drop the line when it is not a
                    finite number, exactly as `formatCost` does for the rail
                    (the v5.1.7.3 precedent). An unknown cost shows nothing
                    rather than a confident wrong number. */}
                {Number.isFinite(Number(detail.estimatedCost)) && (
                  <>Est. cost: <strong style={{ color: 'var(--text-dim)' }}>${Number(detail.estimatedCost).toFixed(3)}</strong></>
                )}
              </div>
              {detail.negativePrompt && (
                <div style={{ marginBottom: 10 }}>
                  <div style={{ fontSize: 10, color: 'var(--text-dimmer)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 3 }}>Negative prompt</div>
                  <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.5, whiteSpace: 'pre-wrap', wordBreak: 'break-word', background: 'var(--bg3)', borderRadius: 8, padding: '8px 10px', userSelect: 'text' }}>
                    {detail.negativePrompt}
                  </div>
                </div>
              )}
              {(detail.originSurface || detail.providerRecipe || detail.referenceSets || detail.referenceGuidance) && <div style={{fontSize:12,whiteSpace:'pre-wrap',padding:10}}>
                Surface: {detail.originSurface ? scopeLabel(detail.originSurface) : 'Legacy record'}<br />
                {detail.providerRecipe && <>Recipe: {JSON.stringify(detail.providerRecipe)}<br /></>}
                {detail.referenceSets?.map(set=><div key={set.id}>Reference Set: {set.name} ({set.id}) · {set.members.map(m=>m.role).join(', ')}</div>)}
                Provider helper guidance: {detail.referenceGuidance ?? 'none'}
              </div>}
              {detail.settings && (
                <div style={{ marginBottom: 10 }}>
                  <div style={{ fontSize: 10, color: 'var(--text-dimmer)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 3 }}>Generation settings</div>
                  <div style={{ fontSize: 10.5, fontFamily: 'var(--font-mono)', color: 'var(--text-dimmer)', lineHeight: 1.5, whiteSpace: 'pre-wrap', wordBreak: 'break-word', background: 'var(--bg3)', borderRadius: 8, padding: '8px 10px', userSelect: 'text', maxHeight: 96, overflowY: 'auto' }}>
                    {detail.settings}
                  </div>
                </div>
              )}
              {(detail.gridId || (detail.settings && onOpenSettings && (detail.provider === 'forge' || detail.provider === 'comfy'))) && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                  {detail.gridId && (
                    <button className="btn btn-ghost" style={{ fontSize: 11 }}
                      title="Show every cell from the grid this came from"
                      onClick={() => { setGridFilter(detail.gridId!); setDetail(null); }}>
                      ▩ View the whole grid
                    </button>
                  )}
                  {/* Only the local backends archive a parseable infotext; a
                      cloud entry's settings string is prose, not parameters. */}
                  {detail.settings && onOpenSettings
                    && (detail.provider === 'forge' || detail.provider === 'comfy') && (
                    <button className="btn btn-ghost" style={{ fontSize: 11 }}
                      title="Load these settings back into the tab that produced them"
                      onClick={() => onOpenSettings({
                        provider: detail.provider,
                        settings: detail.settings,
                        prompt: detail.prompt,
                        negativePrompt: detail.negativePrompt,
                      })}>
                      ↩ Reopen these settings
                    </button>
                  )}
                </div>
              )}
              {detail.gridCoordinate && (
                <div style={{ marginBottom: 10 }}>
                  <div style={{ fontSize: 10, color: 'var(--text-dimmer)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 3 }}>Grid position</div>
                  <div style={{ fontSize: 11.5, fontFamily: 'var(--font-mono)', color: 'var(--accent-text)' }}>
                    {detail.gridCoordinate}
                  </div>
                </div>
              )}
              {/* v4.3: note for THIS generation, above the send-to row — the
                  natural place to record "waste of credits" is next to the
                  thing that cost them. Same store as the tab stickies, scoped
                  to the generation id instead of the tab. */}
              {onEntryNote && (
                <div className="entry-note">
                  <label className="entry-note-label" htmlFor={`note-${detail.id}`}>Note</label>
                  <textarea
                    id={`note-${detail.id}`}
                    className="entry-note-body"
                    defaultValue={entryNote?.(detail.id) ?? ''}
                    placeholder="What was worth remembering about this one?"
                    onBlur={e => onEntryNote(detail.id, e.target.value)}
                  />
                </div>
              )}

              </div>
              <div data-gallery-management>
              {projects.length > 0 && onToggleProjectPin && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                  <span style={{ fontSize: 10.5, color: 'var(--text-dimmer)' }}>▣ Projects:</span>
                  {projects.map(pr => {
                    const pinned = pr.pinnedGenerations.includes(detail.id);
                    return (
                      <button key={pr.id}
                        onClick={() => onToggleProjectPin(pr.id, detail.id)}
                        title={pinned ? `Unpin from "${pr.name}"` : `Pin to "${pr.name}"`}
                        style={{
                          fontSize: 10.5, padding: '3px 10px', borderRadius: 999, border: 'none', cursor: 'pointer',
                          background: pinned ? 'var(--accent-bg)' : 'var(--bg3)',
                          color: pinned ? 'var(--accent-text)' : 'var(--text-dimmer)',
                          fontWeight: pinned ? 600 : 400,
                        }}>{pinned ? '✓ ' : ''}{pr.name || 'Untitled'}</button>
                    );
                  })}
                </div>
              )}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
                <button
                  className="btn btn-ghost"
                  style={{
                    fontSize: 12, padding: '4px 12px', borderRadius: 999,
                    background: starredIds.has(detail.id) ? 'var(--accent-bg)' : 'var(--bg3)',
                    color: starredIds.has(detail.id) ? 'var(--accent-text)' : 'var(--text-dim)',
                    fontWeight: starredIds.has(detail.id) ? 650 : 400,
                  }}
                  title={starredIds.has(detail.id) ? 'Unfavorite' : 'Favorite — shows in reference pickers'}
                  onClick={() => {
                    const preferred = collectionFilter !== 'all' ? collectionFilter : (detail.collections?.[0] ?? null);
                    void toggleFavorite(detail.id, preferred).then(({ starred }) => {
                      setStarredIds(prev => {
                        const n = new Set(prev);
                        if (starred) n.add(detail.id); else n.delete(detail.id);
                        return n;
                      });
                      setRecords(prev=>prev.map(r=>r.id===detail.id?{...r,collections:favoriteMembership(r.collections??[],starred)}:r));
                      setDetail(d=>d&&d.id===detail.id?{...d,collections:favoriteMembership(d.collections??[],starred)}:d);
                    });
                  }}
                >{starredIds.has(detail.id) ? '★ Favorited' : '☆ Favorite'}</button>
              </div>
              {collections.some(cl=>cl.id!==FAVORITES_COLL_ID) && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                  <span style={{ fontSize: 10.5, color: 'var(--text-dimmer)' }}>Collections:</span>
                  {collections.filter(cl=>cl.id!==FAVORITES_COLL_ID).map(cl => {
                    const member = (detail.collections ?? []).includes(cl.id);
                    return (
                      <button key={cl.id}
                        onClick={() => toggleCollection(detail.id, cl.id)}
                        title={member ? `Remove from "${cl.name}"` : `Add to "${cl.name}"`}
                        style={{
                          fontSize: 10.5, padding: '3px 10px', borderRadius: 999, border: 'none', cursor: 'pointer',
                          background: member ? 'var(--accent-bg)' : 'var(--bg3)',
                          color: member ? 'var(--accent-text)' : 'var(--text-dimmer)',
                          fontWeight: member ? 600 : 400,
                        }}>{member ? '✓ ' : ''}{cl.name}</button>
                    );
                  })}
                </div>
              )}
              </div>
              {((detailImage && /^data:image\/|^blob:/.test(detailImage))||detailMedia) && (
                <div data-gallery-inline-radial>
                  <RadialSendTo key={detail.id} context={radialContext} destinations={galleryRoutes}
                    host={{source:{uri:detailMedia||detailImage,name:detail.prompt.slice(0,80)||'Gallery image',origin:'gallery',galleryId:detail.id,bytes:Math.round((detailMedia||detailImage).length*.75),type:detailMedia?'video':detailImage.startsWith('data:')?detailImage.slice(5,detailImage.indexOf(';')):'image',metadata:{prompt:detail.prompt,settings:detail.settings,model:detail.model,timestamp:detail.timestamp}},
                      center:<span role="img" aria-label="Routing hub" className="grp-routing-glyph">◎</span>,
                      boundary:'Prepare a destination draft from this saved source. Nothing sends, uploads or generates until you explicitly act in the destination.',
                      onOpenDraft:openGalleryDraft,
                      card:({open,toggle,triggerRef,children})=><section className="gallery-radial-host"><button ref={triggerRef} type="button" className="locai-pill" onClick={toggle} aria-expanded={open}>Send To</button>{children}</section>}}/>
                </div>
              )}
              {/* Reference Set remains local Gallery management, never a provider operation. */}
                    {referenceAddOpen && (
                      <div style={{ margin: '-2px 0 9px', padding: '9px 10px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg3)', display: 'flex', gap: 7, alignItems: 'center', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 10, color: 'var(--text-dimmer)', fontWeight: 700 }}>Add to Reference Set</span>
                        <select value={referenceAddCollectionId} onChange={e => setReferenceAddCollectionId(e.target.value)} style={{ fontSize: 11, padding: '5px 7px', borderRadius: 7, background: 'var(--bg2)', color: 'var(--text)', border: '1px solid var(--border)' }}>
                          {collections.map(c => <option key={c.id} value={c.id}>{c.name}{c.reference ? ` · ${c.reference.members.length} refs` : ' · build new set'}</option>)}
                        </select>
                        <select value={referenceAddRole} onChange={e => setReferenceAddRole(e.target.value as ReferenceRole)} style={{ fontSize: 11, padding: '5px 7px', borderRadius: 7, background: 'var(--bg2)', color: 'var(--text)', border: '1px solid var(--border)' }}>
                          {(Object.keys(ROLE_LABELS) as ReferenceRole[]).map(r => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                        </select>
                        <button className="btn btn-primary" style={{ fontSize: 11 }} disabled={!referenceAddCollectionId} onClick={() => void addToReferenceSet(detail, referenceAddCollectionId, referenceAddRole)}>Add</button>
                        <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => setReferenceAddOpen(false)}>Cancel</button>
                        <span style={{ fontSize: 9.5, color: 'var(--text-dimmer)' }}>Local Gallery recipe. No xAI upload is triggered.</span>
                      </div>
                    )}
              {notice?.on === detail.id && <p className="gal-notice" role="alert">{notice.text}</p>}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="btn btn-primary" style={{ fontSize: 12 }}
                  onClick={() => onUsePrompt(detail)}>↩ Use prompt</button>
                <button className="btn btn-ghost" style={{ fontSize: 12 }}
                  onClick={() => copyPrompt(docText || detail.prompt)}>{copied ? '✓ Copied' : '⎘ Copy prompt'}</button>
                <button className="btn btn-ghost" style={{ fontSize: 12 }}
                  onClick={() => handleViewFull(detail)}>⛶ View full</button>
                <button className="btn btn-ghost" style={{ fontSize: 12 }}
                  title="Download the best surviving copy (full-res if still stored)"
                  onClick={async () => {
                    setNotice(null);
                    if (detail.mode === 'note') {
                      downloadMarkdown(await loadDocument(detail.id, detail.prompt), generationFilename('locai-note', { at: detail.timestamp }));
                      return;
                    }
                    const src = await loadFull(stubFromRecord(detail), 'output');
                    if (!src) { nothingToShow(detail); return; }
                    const isVid = VIDEO_MODES.includes(detail.mode) && !src.startsWith('data:image');
                    try {
                      if (src.startsWith('data:')) {
                        // C1: stamp the archived record into the file on the way out
                        downloadDataUri(src, generationFilename('locai', { prompt: String(detail.prompt ?? ''), at: detail.timestamp }), {
                          tool: 'grok-studio', version: '2.5',
                          provider: (detail as { provider?: string }).provider ?? 'xai',
                          mode: detail.mode, prompt: detail.prompt, model: detail.model,
                          aspectRatio: detail.aspectRatio, imageResolution: detail.imageResolution,
                          quality: detail.imageQuality,
                          count: detail.count, inputCount: detail.inputCount,
                          resultSetId: detail.resultSetId, resultSetIndex: detail.resultSetIndex, resultSetCount: detail.resultSetCount,
                          editSessionId: detail.editSessionId, editParentId: detail.editParentId, editSequence: detail.editSequence,
                          editSessionTitle: detail.editSessionTitle, referenceCollectionId: detail.referenceCollectionId, referenceGuidance: detail.referenceGuidance,
                          videoComposition: detail.videoComposition, videoInputRoles: detail.videoInputRoles, generateAudio: detail.generateAudio, voiceIds: detail.voiceIds,
                          timestamp: detail.timestamp,
                        });
                        return;
                      }
                      const href = URL.createObjectURL(await fetch(src).then(r => r.blob()));
                      const a = document.createElement('a');
                      a.href = href;
                      a.download = `grok-${detail.id.slice(0, 8)}.${isVid ? 'mp4' : 'png'}`;
                      document.body.appendChild(a); a.click(); document.body.removeChild(a);
                      setTimeout(() => URL.revokeObjectURL(href), 2000);
                    } catch { /* expired and no local copy */ }
                  }}>↓ Download</button>
                <button className="btn btn-ghost" style={{ fontSize: 12, color: 'var(--red, #dc2626)', marginLeft: 'auto' }}
                  onClick={() => handleDelete(detail)}>🗑 Delete</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
      {/* v4.9 P7 — the 392px maintenance column moved into the Studio rail.
          The wall gets the horizontal space it was competing for, and the
          Gallery finally has a rail like every other space. Rendered by
          portal so it stays part of this component's state (C3).*/}
      {active && settingsRailEl && createPortal(railPanel, settingsRailEl)}
    </div>
  );
}
