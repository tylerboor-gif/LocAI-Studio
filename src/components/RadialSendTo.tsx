import React,{useCallback,useEffect,useRef,useState,type CSSProperties} from 'react';
import {providerSurfacesFor} from '../utils/providerSurfaces';
import {IMAGE_PROVIDERS} from '../utils/imageCapabilities';
import {VIDEO_MODELS} from '../types';
import {xaiVideoModeAllowed} from '../data/xaiVideoContracts';
import {normalSurfacePriceGate} from '../utils/normalSurfacePricing';
import {resolveRoster} from '../utils/rosters';
import type {ModelProfile} from '../utils/modelProfile';
import type {ProviderConnection} from '../utils/providerConnections';
import type {CloudProviderId} from '../globalNavigation';
import {idbGetAll} from '../utils/idb';
import {loadCollections,type CollectionDef} from '../utils/collections';
import {emitTestLabEvent} from '../utils/testLab/events';
import {xaiImageMaxSources} from '../utils/imageCapabilities';
import {idbGet} from '../utils/idb';
import {navFor} from '../nav';
import {resolveInteractCapabilities} from '../utils/interactCapabilities';
import {validateVeo} from '../utils/generativeCapabilities';
import {useGalleryLock} from '../utils/galleryLock';
import {LockedThumb} from './GalleryLock';
export interface RadialContext {catalogs:Partial<Record<CloudProviderId,Array<{id:string;label?:string}>>>;connections:ProviderConnection[]}
/** Only existing App source-prefill consumers. Membership/labels come from Generate;
 * eligibility is the existing roster's exact creative-service capability, never provider inference. */
const sourceConsumers:Record<string,NonNullable<ModelProfile['creative']>[number]>={
 'image-to-image':'image-to-image','multi-image-edit':'image-to-image','image-to-video':'image-to-video','reference-to-video':'reference-to-video',
 'gpt-edit':'image-to-image','gemini-edit':'image-to-image','alibaba-image-edit':'image-to-image','alibaba-video':'image-to-video','zai-video':'image-to-video',
 /* v6.8.2.1 — the Gallery's own real slot handlers (onSendToVideoComposer, onSendToVeo) */
 'video-composer':'image-to-video','gemini-video':'image-to-video',
};
/* ── SOURCE-SLOT THIRD LEVEL, read from the REAL destination handlers (App.tsx) ─────────────────────────────
   onSendToMulti(uri, slot?) → MultiImageEdit (slot < xaiImageMaxSources(model)); onSendToR2V(uri, slot?) → ReferenceToVideo
   (slots 0–2); onSendToVideoComposer(uri, 'start'|'end'); onSendToVeo(uri, 'first'|'last'|'subject') → GeminiVideo.
   No other destination takes a placement choice; none is invented. v6.8.3: Veo's asset-reference slot is offered only
   when an eligible Veo model accepts references (validateVeo — Lite does not). */
export interface SourceSlot { id: string; label: string; glyph: string }
const isVeoRefCapable = (id: string) => { try { validateVeo(id, '720p', false, 1); return true; } catch { return false; } };
export function sourceSlotsFor(page: string, eligibleModels?: string[]): SourceSlot[] {
  const indexed = (n: number, noun: string) => [{ id: 'next', label: `Next empty ${noun}`, glyph: '+' }, ...Array.from({ length: n }, (_, i) => ({ id: String(i), label: `${noun[0].toUpperCase()}${noun.slice(1)} ${i + 1}`, glyph: String(i + 1) }))];
  if (page === 'multi-image-edit') return indexed(xaiImageMaxSources('grok-imagine-image'), 'source');
  if (page === 'reference-to-video') return indexed(3, 'reference');
  if (page === 'video-composer') return [{ id: 'start', label: 'Start frame', glyph: '⇤' }, { id: 'end', label: 'End frame', glyph: '⇥' }];
  if (page === 'gemini-video') return [{ id: 'first', label: 'First frame', glyph: '⇤' }, { id: 'last', label: 'Last frame', glyph: '⇥' },
    ...(!eligibleModels || eligibleModels.some(isVeoRefCapable) ? [{ id: 'subject', label: 'Asset reference', glyph: '◎' }] : [])];
  return [];
}
/** The exact App handler call a choice would make on a real (non-rehearsal) send. Recorded in the receipt. */
export function destinationHandler(page: string, slot?: string): string {
  const s = slot === undefined || slot === 'next' ? undefined : slot;
  switch (page) {
    case 'multi-image-edit': return `onSendToMulti(image${s ? `, ${s}` : ''})`;
    case 'reference-to-video': return `onSendToR2V(image${s ? `, ${s}` : ''})`;
    case 'video-composer': return `onSendToVideoComposer(image, '${s ?? 'start'}')`;
    case 'gemini-video': return `onSendToVeo(image, '${s ?? 'first'}')`;
    default: return /^chat:/.test(page) ? `onAttachToChat(image, '${CHAT_ATTACH[page.slice(5)] ?? '?'}')` : 'injectedImageUri (single source, no position)';
  }
}
/** Route glyphs: one consistent symbol per task kind; the nav icon wins when the registry defines one. */
export function routeGlyph(page: string, navIcon?: string): string {
  if (navIcon && navIcon !== '◆') return navIcon;
  if (/composer/.test(page)) return '⧉';
  if (/reference-builder/.test(page)) return '⚒';
  if (/reference/.test(page)) return '❖';
  if (/continue/.test(page)) return '⏭';
  if (/edit|image-to-image|multi/.test(page)) return '✎';
  if (/video/.test(page)) return '▶';
  if (/omni/.test(page)) return '✺';
  if (/image/.test(page)) return '◐';
  return page.slice(0, 1).toUpperCase();
}
export interface RadialDestination { page: string; label: string; icon: string; /** usable now */ eligible: boolean; state: 'available' | 'unavailable' | 'retired'; prefill: boolean; slots: SourceSlot[]; reason: string; /** v6.8.3.3 — exact models that make the route eligible (chat: vision-input models). */ models?: string[] }
export interface RadialProvider { id: CloudProviderId; name: string; accent: string; items: RadialDestination[]; available: boolean }
const RETIRED: Record<string, { at: string; label: string }> = { 'gpt-video': { at: '2026-09-24', label: 'Sora 2 retired 24 September 2026' } };
/** v6.8.2.1 §full_generate_inventory — EVERY registered cloud Generate route of every provider (canonical nav registry),
 *  including unavailable/retired ones with an honest reason. A visible route is never presented as execution entitlement. */
export function radialDestinations(context: RadialContext, now = Date.now()): RadialProvider[] {
  return providerSurfacesFor('generate', {}).filter(p => p.hasPages).map(p => {
    const roster = resolveRoster(p.id, context.catalogs[p.id] ?? [], context.connections.find(c => c.id === p.id), { surface: 'generate' });
    const usable = roster.some(m => m.eligible);
    const icons = new Map(navFor(p.id === 'openai' ? 'gpt' : p.id as never).flatMap(g => g.items).map(i => [i.page, (i as { icon?: string }).icon ?? '◆']));
    const items: RadialDestination[] = p.items.map(item => {
      const base = { page: item.page, label: item.label, icon: routeGlyph(item.page, icons.get(item.page)), slots: sourceSlotsFor(item.page) };
      const retired = RETIRED[item.page];
      if (retired && now >= Date.parse(retired.at)) return { ...base, eligible: false, state: 'retired', prefill: false, slots: [], reason: retired.label };
      if (!usable) return { ...base, eligible: false, state: 'unavailable', prefill: false, slots: [], reason: roster.map(m => m.detail).filter(Boolean)[0] ?? `${p.name} is not connected, or has no eligible Generate model.` };
      const need = sourceConsumers[item.page];
      if (!need) return { ...base, eligible: true, state: 'available', prefill: false, slots: [], reason: 'Opens this Generate workflow. The source image will not be carried.' };
      const models = resolveRoster(p.id, context.catalogs[p.id] ?? [], context.connections.find(c => c.id === p.id), { surface: 'generate' });
      const key = p.id === 'openai' ? 'gpt' : p.id;
      for (const model of models) {
        const recorded = model.profile?.creative?.includes(need) === true;
        const existingImageAdapter = need === 'image-to-image' && IMAGE_PROVIDERS.find(x => x.id === key)?.models.some(m => m.id === model.id) === true;
        const existingXaiVideoAdapter = p.id === 'xai' && ['image-to-video', 'reference-to-video'].includes(need) && VIDEO_MODELS.some(m => m.id === model.id);
        /* v6.8.3 — Gemini Veo frames are a real, model-validated source path (validateVeo + GeminiVideo's frame slots). */
        const existingVeoAdapter = p.id === 'gemini' && item.page === 'gemini-video' && /^veo-/.test(model.id) && (() => { try { validateVeo(model.id, '720p', false, 0); return true; } catch { return false; } })();
        if (!recorded && !existingImageAdapter && !existingXaiVideoAdapter && !existingVeoAdapter) { model.eligible = false; model.detail = 'No verified image-source capability for this exact model.'; }
        const priced = normalSurfacePriceGate(p.id, model.id, need === 'image-to-image' ? 'image' : 'video', p.id === 'alibaba' ? model.profile?.deployment?.region : undefined);
        if (!priced.ok) { model.eligible = false; model.detail = priced.detail; }
        if (p.id === 'xai' && !xaiVideoModeAllowed(model.id, item.page === 'video-composer' ? 'advanced-composition' : need)) { model.eligible = false; model.detail = 'Imagine Video 1.5 Lite is qualified only for basic Text-to-Video / Image-to-Video.'; }
      }
      const prefill = models.some(m => m.eligible);
      const slots = prefill ? sourceSlotsFor(item.page, models.filter(m => m.eligible).map(m => m.id)) : [];
      return { ...base, eligible: true, state: 'available', prefill, slots, reason: prefill ? 'Source image would be prefilled; you generate explicitly after arrival.' : `Opens without the source image: ${models.map(m => m.detail).filter(Boolean)[0] ?? 'no verified image-source model'}.` };
    });
    return { id: p.id, name: p.name, accent: p.accent, items, available: items.some(i => i.eligible) };
  });
}

/* ── v6.8.3.3 #19 PREVIEW — Interact vision chat as a ROUTE inside an existing provider sector ────────────────────────
   Source of the handler: Gallery's existing `onAttachToChat(uri, 'xai'|'gpt'|'gemini'|'kimi')` (App attachToChat). Source of
   the capability: Interact's one capability truth — `resolveInteractCapabilities(provider, model).inputImage.uiExposes`
   (the transport must actually send images for that exact model) — over the provider's ELIGIBLE Interact roster.
   Only registered providers and existing handlers: a provider without an attachment consumer stays unsupported. */
export const CHAT_ATTACH: Partial<Record<CloudProviderId | string, 'xai' | 'gpt' | 'gemini' | 'kimi' | 'anthropic'>> = { xai: 'xai', openai: 'gpt', gemini: 'gemini', kimi: 'kimi', anthropic:'anthropic' };
export function visionChatRoute(provider: { id: CloudProviderId; name: string }, context: RadialContext): RadialDestination {
  const base = { page: `chat:${provider.id}`, label: 'Chat · image input', icon: '💬', slots: [] as SourceSlot[], prefill: false };
  if (!CHAT_ATTACH[provider.id]) return { ...base, eligible: false, state: 'unavailable', reason: `No Gallery → ${provider.name} Chat handler exists in LocAI; shown as unsupported, not implied.` };
  const roster = resolveRoster(provider.id, context.catalogs[provider.id] ?? [], context.connections.find(c => c.id === provider.id), { surface: 'interact' });
  const eligible = roster.filter(m => m.eligible);
  if (!eligible.length) return { ...base, eligible: false, state: 'unavailable', reason: roster.map(m => m.detail).filter(Boolean)[0] ?? `${provider.name} is not connected, or has no eligible Interact model.` };
  const vision = eligible.filter(m => resolveInteractCapabilities(provider.id, m.id).inputImage.uiExposes).map(m => m.id);
  if (!vision.length) return { ...base, eligible: false, state: 'unavailable', reason: `No eligible ${provider.name} Interact model accepts image input in LocAI's transport.` };
  return { ...base, eligible: true, state: 'available', prefill: true, models: vision, reason: `Attaches the image to ${provider.name} Chat as a draft; you send explicitly. Image-input models here: ${vision.join(', ')}.` };
}
/** Existing Generate inventory plus registered, capability-checked Gallery vision-chat routes. Preview only. */
export function radialDestinationsWithVisionChat(context: RadialContext, now = Date.now()): RadialProvider[] {
  const providers = radialDestinations(context, now).map(p => { const chat = visionChatRoute(p, context); const items = [...p.items, chat]; return { ...p, items, available: items.some(i => i.eligible) }; });
  // Kimi already has a Gallery attachment handler and Interact vision models, but no Generate sector.
  // Include an existing registry provider only when its real image-chat route is eligible.
  for (const p of providerSurfacesFor('interact', {})) {
    if (providers.some(existing=>existing.id===p.id) || !CHAT_ATTACH[p.id]) continue;
    const chat=visionChatRoute(p,context);
    if (chat.eligible) providers.push({id:p.id,name:p.name,accent:p.accent,items:[chat],available:true});
  }
  return providers;
}

/* ── ONE NESTED RADIAL STATE MACHINE: providers → destinations → (source slot) ── */
export type RadialState = { level: 'providers'; active: number } | { level: 'destinations'; active: number; child: number } | { level: 'slots'; active: number; child: number; slot: number };
export type RadialAction = { type: 'hover' | 'focus'; provider: number } | { type: 'open'; provider: number } | { type: 'next' | 'prev' } | { type: 'back' } | { type: 'child'; child: number } | { type: 'slots'; child: number } | { type: 'slot'; slot: number };
export function radialReducer(state: RadialState, action: RadialAction, sizes: { providers: number; children: (provider: number) => number; slots?: (provider: number, child: number) => number }): RadialState {
  const wrap = (i: number, n: number) => (n ? (i + n) % n : 0);
  switch (action.type) {
    case 'hover': case 'focus': return state.level === 'providers' || state.active !== action.provider ? { level: 'providers', active: action.provider } : state;
    case 'open': return sizes.children(action.provider) ? { level: 'destinations', active: action.provider, child: 0 } : { level: 'providers', active: action.provider };
    case 'child': return state.level === 'destinations' ? { ...state, child: action.child } : state.level === 'slots' ? { level: 'destinations', active: state.active, child: action.child } : state;
    case 'slots': return state.level !== 'providers' && (sizes.slots?.(state.active, action.child) ?? 0) > 0 ? { level: 'slots', active: state.active, child: action.child, slot: 0 } : state;
    case 'slot': return state.level === 'slots' ? { ...state, slot: action.slot } : state;
    case 'next': case 'prev': { const d = action.type === 'next' ? 1 : -1;
      if (state.level === 'providers') return { level: 'providers', active: wrap(state.active + d, sizes.providers) };
      if (state.level === 'destinations') return { ...state, child: wrap(state.child + d, sizes.children(state.active)) };
      return { ...state, slot: wrap(state.slot + d, sizes.slots?.(state.active, state.child) ?? 0) }; }
    case 'back': return state.level === 'slots' ? { level: 'destinations', active: state.active, child: state.child } : state.level === 'destinations' ? { level: 'providers', active: state.active } : { level: 'providers', active: -1 };
  }
}
/* ── v6.8.3 Gate D — RESPONSIVE RADIAL GEOMETRY (pure; degrees, 0 = up, clockwise) ────────────────────────────────
   One radius per SEMANTIC level: L1 provider donut · L2 one route ring · L3 source-slot sectors outside it.
   Capacity follows available space and the 44 px minimum target (+ 8 px gap): a dense provider paginates WITHIN its
   one route ring; radial distance never fakes an extra level. If all three levels cannot fit with full-size targets,
   the layout reports fits=false and the component uses the equivalent linear list. */
export const RADIAL_TARGET = 44, RADIAL_GAP = 8;
export interface RadialPoint { x: number; y: number }
export interface RadialLayout {
  fits: boolean; half: number; anchor: number;
  ring1: { inner: number; outer: number; span: number };
  routeRadius: number; routeStep: number; capacity: number; pages: number;
  slotRadius: number; slotBand: { inner: number; outer: number }; slotStep: number;
  providerAngle(i: number): number; providerPoint(i: number): RadialPoint;
  /** Angle of the j-th route on the current page (m routes on that page). */
  routeAngle(j: number, m: number): number; routePoint(j: number, m: number): RadialPoint;
  pagerAngles(m: number): { prev: number; next: number };
  slotAngle(k: number, n: number, around: number): number;
}
const rad = (d: number) => ((d - 90) * Math.PI) / 180;
export const polar = (deg: number, r: number): RadialPoint => ({ x: Math.cos(rad(deg)) * r, y: Math.sin(rad(deg)) * r });
export function radialLayout(o: { width: number; height: number; providers: number; active: number; routes: number }): RadialLayout {
  const T = RADIAL_TARGET, G = RADIAL_GAP, side = Math.max(0, Math.min(o.width, o.height));
  const half = side / 2 - G;
  const anchor = Math.round(Math.min(60, Math.max(36, side * 0.09)));
  const ringW = Math.round(Math.min(64, Math.max(T, side * 0.11)));
  const inner = anchor + 6, outer = inner + ringW, span = 360 / Math.max(1, o.providers);
  const routeRadius = outer + G + T / 2;
  const routeStep = ((T + G) / routeRadius) * (180 / Math.PI);
  const ringSlots = Math.floor(360 / routeStep);
  const single = Math.max(1, ringSlots - 1);                 // a whole ring less one gap so ends never touch
  const capacity = o.routes <= single ? single : Math.max(1, ringSlots - 3); // room for ‹ › pager targets
  const pages = Math.max(1, Math.ceil(o.routes / capacity));
  const slotRadius = routeRadius + T + G;
  const slotStep = Math.max(28, ((T + G) / slotRadius) * (180 / Math.PI));
  const providerOk = o.providers <= 1 || 2 * ((inner + outer) / 2) * Math.sin((span * Math.PI) / 360) >= T + G;
  const fits = slotRadius + T / 2 <= half && providerOk;
  const center = (Math.max(0, o.active) * span) % 360;
  return {
    fits, half, anchor, ring1: { inner, outer, span }, routeRadius, routeStep, capacity, pages, slotRadius,
    slotBand: { inner: routeRadius + T / 2 + G / 2, outer: slotRadius + T / 2 + 4 }, slotStep,
    providerAngle: (i) => i * span,
    providerPoint: (i) => polar(i * span, (inner + outer) / 2),
    routeAngle: (j, m) => center + (j - (m - 1) / 2) * routeStep,
    routePoint(j, m) { return polar(this.routeAngle(j, m), routeRadius); },
    pagerAngles: (m) => ({ prev: center - ((m - 1) / 2 + 1) * routeStep, next: center + ((m - 1) / 2 + 1) * routeStep }),
    slotAngle: (k, n, around) => around + (k - (n - 1) / 2) * slotStep,
  };
}
const posVars = (p: RadialPoint) => ({ '--rx': `${p.x.toFixed(1)}px`, '--ry': `${p.y.toFixed(1)}px` });

export interface RehearsalReceipt { attachmentDraft?: {uri:string;model:string}; models?: string[]; provider: string; route: string; routeLabel: string; source: { name: string; origin: 'local-file' | 'gallery'; galleryId?: string; bytes: number; type: string }; slot?: string; slotId?: string; handler: string; prefill: boolean; reason: string; at: number }
type Source = { uri: string; name: string; origin: 'local-file' | 'gallery'; galleryId?: string; bytes: number; type: string; metadata?:{prompt:string;settings?:string;model?:string;timestamp:number} };

/* v6.8.2.1 §gallery_rehearsal_source — a TEMPORARY Gallery-style card in Test Lab. Nothing is written to the real Gallery or
   Collections, nothing navigates to live Generate, nothing is sent: the outcome is a rehearsal receipt + truthful TAI events. */
export type RadialSource = Source;
/** v6.8.3.3 #19 — optional host integration for the Gallery entry PREVIEW: a bound read-only source, the host's own card
 *  (which renders the single Send To control), a destination builder and the boundary line. Defaults = Test Lab rehearsal. */
export interface RadialHost { /** Optional host constraint; Gallery keeps its existing sizing. */ availableHeight?: number; center?: React.ReactNode; source: Source; card: (a: { open: boolean; toggle: () => void; triggerRef: (el: HTMLButtonElement | null) => void; children: React.ReactNode }) => React.ReactNode; boundary: string; /** Production host opens an unsent draft on explicit destination selection. */ onOpenDraft?: (receipt:RehearsalReceipt)=>void|Promise<void> }
export function RadialSendTo({ context = { catalogs: {}, connections: [] }, now, destinations = radialDestinations, host }: { context?: RadialContext; now?: number; destinations?: (context: RadialContext, now?: number) => RadialProvider[]; host?: RadialHost }) {
  const [source, setSource] = useState<Source | null>(host?.source ?? null), [error, setError] = useState(''), [drag, setDrag] = useState(false), [busy, setBusy] = useState(false);
  const [layout, setLayout] = useState<'auto' | 'list' | 'radial'>('auto'), [reduced, setReduced] = useState(false), [menuOpen, setMenuOpen] = useState(!!host);
  /* Measured on the section root so the decision radial ↔ list never depends on the list's own size. */
  const [stageWidth, setStageWidth] = useState(720), rootRef = useRef<HTMLElement>(null);
  const galleryLock = useGalleryLock();   // v6.8.7.1 D6: Gallery thumbnails stay hidden while the Gallery is locked
  const [gallery, setGallery] = useState<Array<{ id: string; prompt: string; collections: string[]; thumb: string; broken?: boolean }> | null>(null), [collections, setCollections] = useState<CollectionDef[]>([]), [collection, setCollection] = useState(''), [galleryState, setGalleryState] = useState<'idle' | 'loading' | 'ready'>('idle');
  const [receipt, setReceipt] = useState<RehearsalReceipt | null>(null);
  const providers = destinations(context, now);
  const [state, setState] = useState<RadialState>({ level: 'providers', active: -1 });
  const sizes = { providers: providers.length, children: (i: number) => providers[i]?.items.length ?? 0, slots: (i: number, j: number) => providers[i]?.items[j]?.slots.length ?? 0 };
  const stateRef = useRef(state); stateRef.current = state;
  const dispatch = (a: RadialAction) => { const s=stateRef.current; const next = radialReducer(s, a, sizes);
    if (next.level === 'providers' && next.active >= 0 && (s.level !== 'providers' || s.active !== next.active)) emitTestLabEvent({ type: 'radial.provider-highlighted', provider: providers[next.active].id });
    if (next.level === 'destinations' && (s.level !== 'destinations' || s.child !== next.child)) { const d = providers[next.active]?.items[next.child]; if (d) emitTestLabEvent({ type: 'radial.route-considered', provider: providers[next.active].id, route: d.page, available: d.eligible }); }
    stateRef.current=next; setState(next); };
  const reopen=useRef<HTMLButtonElement>(null);
  const setReopen=useCallback((el:HTMLButtonElement|null)=>{reopen.current=el;},[]);
  const stage = useRef<HTMLDivElement>(null), hoverTimer = useRef<number | null>(null), leaveTimer = useRef<number | null>(null);
  useEffect(()=>{if(menuOpen)stage.current?.focus({preventScroll:true});else if(source)reopen.current?.focus({preventScroll:true});},[menuOpen]);
  /* The bound Gallery card keeps its radial inline; no detached-launch scroll. */
  useEffect(()=>()=>{if(hoverTimer.current)window.clearTimeout(hoverTimer.current);if(leaveTimer.current)window.clearTimeout(leaveTimer.current);},[]);
  useEffect(() => { const media = window.matchMedia?.('(prefers-reduced-motion: reduce)'); if (!media) return; const change = () => setReduced(media.matches); change(); media.addEventListener?.('change', change); return () => media.removeEventListener?.('change', change); }, []);
  useEffect(() => { const root = rootRef.current; const node = host ? root?.querySelector('[data-radial-host-stage]') ?? root : root; if (!node || typeof ResizeObserver === 'undefined') return; const o = new ResizeObserver(e => { const w = e[0]?.contentRect.width; if (w > 0) setStageWidth(w); }); o.observe(node); return () => o.disconnect(); }, []);
  useEffect(() => { const sel = state.level === 'slots' ? `[data-radial-slot="${state.slot}"]` : state.level === 'destinations' ? `[data-radial-child="${state.child}"]` : state.active >= 0 ? `[data-radial-provider="${state.active}"]` : null; if (sel) stage.current?.querySelector<HTMLButtonElement>(sel)?.focus({ preventScroll: true }); }, [state]);
  const take = (s: Source) => { setSource(s); setMenuOpen(true); setError(''); setReceipt(null); setState({ level: 'providers', active: -1 }); emitTestLabEvent({ type: 'radial.source-selected', origin: s.origin }); };
  const file = (f?: File) => { if (host || !f) return; if (!/^image\/(png|jpeg|webp|gif)$/.test(f.type)) { setError(`“${f.name}” is ${f.type || 'not an image'}. Drop a PNG, JPEG, WebP or GIF.`); emitTestLabEvent({ type: 'radial.error', reason: 'unsupported file type' }); return; } if (f.size > 32 * 1024 * 1024) { setError(`“${f.name}” is larger than 32 MB.`); emitTestLabEvent({ type: 'radial.error', reason: 'file too large' }); return; }
    const r = new FileReader(); r.onload = () => take({ uri: String(r.result), name: f.name, origin: 'local-file', bytes: f.size, type: f.type }); r.onerror = () => setError('The image could not be read.'); r.readAsDataURL(f); };
  /* §gallery_thumbnail_picker — the canonical Gallery index (meta:*), image entries only, with real thumbnails (thumb:/prev:). Read-only. */
  const browse = async () => { setError(''); setGalleryState('loading'); try { const [rows, defs] = await Promise.all([idbGetAll('meta:'), loadCollections()]);
      const images = rows.flatMap(({ key, value }) => { try { const m = JSON.parse(String(value)); return /video|audio|chat|document|music|speech/i.test(m.mode ?? '') ? [] : [{ id: m.id ?? key.slice(5), prompt: m.prompt ?? 'Untitled image', collections: m.collections ?? [] }]; } catch { return []; } }).reverse().slice(0, 48);
      const withThumbs = await Promise.all(images.map(async g => { const t = (await idbGet(`thumb:${g.id}`)) || (await idbGet(`prev:${g.id}`)); return { ...g, thumb: typeof t === 'string' ? t : '', broken: !t }; }));
      setGallery(withThumbs); setCollections(defs); setGalleryState('ready'); } catch (e) { setError(String(e)); setGalleryState('idle'); } };
  const pickGallery = async (g: { id: string; prompt: string }) => { setBusy(true); try { const full = await idbGet(`out:${g.id}`); if (typeof full !== 'string' || !/^data:image\//.test(full)) { setError('That Gallery image’s bytes are missing or not an image.'); return; } take({ uri: full, name: g.prompt.slice(0, 80), origin: 'gallery', galleryId: g.id, bytes: Math.round(full.length * 0.75), type: full.slice(5, full.indexOf(';')) }); setGallery(null); } finally { setBusy(false); } };
  const choose = (pi: number, ci: number, slot?: SourceSlot) => { const p = providers[pi], d = p?.items[ci]; if (!p || !d || !source || busy) return;
    if (!d.eligible) { setError(`${p.name} · ${d.label}: ${d.reason}`); emitTestLabEvent({ type: 'radial.selection-blocked', provider: p.id, route: d.page, reason: d.reason }); return; }
    if (d.slots.length && !slot) { dispatch({ type: 'slots', child: ci }); return; }
    if (slot) emitTestLabEvent({ type: 'radial.slot-chosen', route: d.page, slot: slot.id });
    const r: RehearsalReceipt = { provider: p.name, route: d.page, routeLabel: d.label, source: { name: source.name, origin: source.origin, galleryId: source.galleryId, bytes: source.bytes, type: source.type }, slot: slot?.label, slotId: slot?.id, handler: destinationHandler(d.page, slot?.id), prefill: d.prefill, reason: d.reason, models: d.models, attachmentDraft: /^chat:/.test(d.page) && d.models?.length ? {uri:source.uri,model:d.models[0]} : undefined, at: Date.now() };
    setReceipt(r); setError(''); if(host?.onOpenDraft){setBusy(true);Promise.resolve().then(()=>host.onOpenDraft!(r)).catch(e=>setError(e instanceof Error?e.message:String(e))).finally(()=>setBusy(false));} emitTestLabEvent({ type: 'radial.simulated-transfer', provider: p.id, route: d.page, slot: slot?.id, prefill: d.prefill }); };
  const onKey = (e: React.KeyboardEvent) => { const k = e.key;
    if (k === 'Escape' || k === 'Backspace') { e.preventDefault(); if (state.level === 'providers' && state.active < 0) setMenuOpen(false); dispatch({ type: 'back' }); return; }
    if (['ArrowRight', 'ArrowDown'].includes(k)) { e.preventDefault(); dispatch({ type: 'next' }); return; }
    if (['ArrowLeft', 'ArrowUp'].includes(k)) { e.preventDefault(); dispatch({ type: 'prev' }); return; }
    if (k === 'Enter' || k === ' ') { e.preventDefault();
      if (state.level === 'providers' && state.active >= 0) dispatch({ type: 'open', provider: state.active });
      else if (state.level === 'destinations') choose(state.active, state.child);
      else if (state.level === 'slots') choose(state.active, state.child, providers[state.active].items[state.child].slots[state.slot]); } };
  /* §hover_nested_icons — desktop hover/focus opens a provider's destinations WITHOUT a click after a short dwell; a pointer
     corridor (the fan and its sector) keeps it open while travelling to a child. Hover never selects or sends. */
  const hoverProvider = (i: number) => { if (leaveTimer.current) window.clearTimeout(leaveTimer.current); dispatch({ type: 'hover', provider: i }); if (hoverTimer.current) window.clearTimeout(hoverTimer.current); hoverTimer.current = window.setTimeout(() => dispatch({ type: 'open', provider: i }), 140); };
  const leaveProvider = () => { if (hoverTimer.current) window.clearTimeout(hoverTimer.current); };
  const keepFan = () => { if (leaveTimer.current) window.clearTimeout(leaveTimer.current); };
  const leaveFan = () => { leaveTimer.current = window.setTimeout(() => setState(s => s.level === 'destinations' ? { level: 'providers', active: s.active } : s), 420); };
  const active = state.active >= 0 ? providers[state.active] : undefined;
  const stageHeight = host ? Math.min(host.availableHeight ?? Infinity, 560, Math.max(420, stageWidth)) : Math.min(640, Math.max(420, (typeof window !== 'undefined' && window.innerHeight ? window.innerHeight : 860) * 0.7));
  const geo = radialLayout({ width: stageWidth, height: stageHeight, providers: providers.length, active: Math.max(0, state.active), routes: active?.items.length ?? 0 });
  /* Responsive: the radial wheel is used only when every level fits with 44 px targets; otherwise the equivalent list. */
  const useList = layout === 'list' || !geo.fits || (layout === 'auto' && reduced);
  const childIndex = 'child' in state ? state.child : 0;
  const page = Math.floor(childIndex / geo.capacity);
  const pageItems = active ? active.items.slice(page * geo.capacity, (page + 1) * geo.capacity) : [];
  const childButton = (d: RadialDestination, j: number, radial: boolean) => (
    <button key={d.page} type="button" role="menuitem" aria-haspopup={d.slots.length ? 'menu' : undefined} aria-disabled={!d.eligible || undefined} aria-label={`${d.label} — ${d.reason}`} aria-expanded={d.slots.length ? state.level==='slots'&&state.child===j : undefined} title={`${d.label} — ${d.reason}`}
      className={`radial-child${'child' in state && state.child === j ? ' on' : ''}${d.eligible ? '' : ' is-unavailable'}`} data-radial-child={j} data-route={d.page} data-route-state={d.state} data-prefill={d.prefill}
      style={radial ? { ...posVars(geo.routePoint(j - page * geo.capacity, pageItems.length)), '--provider-accent': active?.accent, '--i': j - page * geo.capacity } as CSSProperties : { '--provider-accent': active?.accent } as CSSProperties}
      onFocus={() => dispatch({ type: 'child', child: j })} onMouseEnter={() => { keepFan(); dispatch({ type: 'child', child: j }); if(hoverTimer.current)window.clearTimeout(hoverTimer.current);if(d.eligible&&d.slots.length)hoverTimer.current=window.setTimeout(()=>dispatch({type:'slots',child:j}),180); }} onMouseLeave={leaveProvider} onClick={() => choose(state.active, j)}>
      <span className="radial-icon" aria-hidden>{d.icon}</span><span className="radial-child-label" role="tooltip">{d.label}</span>
      {!radial && <small>{d.state==='retired'?'Retired':!d.eligible?'Unavailable':d.slots.length?'Choose slot ▸':d.prefill?'Prefills source':'Source not carried'}</small>}
    </button>);
  const slotButtons = (d: RadialDestination) => <div className="radial-slots" role="menu" aria-label={`${d.label} source placement`}>{d.slots.map((sl, k) =>
    <button key={sl.id} type="button" role="menuitem" data-slot-id={sl.id} aria-label={sl.label} className={`locai-pill${state.level === 'slots' && state.slot === k ? ' on' : ''}`} data-radial-slot={k} onFocus={() => dispatch({ type: 'slot', slot: k })} onClick={() => { if ('child' in state) choose(state.active, state.child, sl); }}>{sl.label}</button>)}
    <button type="button" className="locai-pill" onClick={() => dispatch({ type: 'back' })}>Back</button></div>;
  const interaction = <>
      {source && menuOpen && (useList ? (
        <div className="radial-list" ref={stage} tabIndex={0} role="menu" aria-label="Send to" onKeyDown={onKey}>
          {providers.map((p, i) => <div key={p.id} className={`radial-list-provider${state.active === i ? ' on' : ''}`} style={{ '--provider-accent': p.accent } as CSSProperties}>
            <button type="button" role="menuitem" aria-haspopup="menu" aria-expanded={state.level !== 'providers' && state.active === i} data-radial-provider={i} className="radial-provider" onFocus={() => dispatch({ type: 'focus', provider: i })} onClick={() => dispatch({ type: 'open', provider: i })}>{p.name}{p.available ? '' : ' · unavailable'}</button>
            {state.level !== 'providers' && state.active === i && <div role="menu" aria-label={`${p.name} Generate destinations`} className="radial-list-children">
              {p.items.map((d, j) => <div key={d.page} className="radial-list-route">{childButton(d, j, false)}{state.level === 'slots' && state.child === j && slotButtons(d)}</div>)}
              <button type="button" className="locai-pill" onClick={() => dispatch({ type: 'back' })}>Back</button></div>}
          </div>)}
        </div>
      ) : (
        <div className="radial-stage radial-wheel" ref={stage} tabIndex={0} role="menu" aria-label="Send to" data-level={state.level} onKeyDown={onKey}
          style={{ height: `${Math.round(stageHeight)}px` } as CSSProperties}>
          <svg className="radial-rings" viewBox={`${-stageWidth / 2} ${-stageHeight / 2} ${stageWidth} ${stageHeight}`} preserveAspectRatio="xMidYMid meet" aria-hidden>
            {providers.map((p, i) => <path key={p.id} className={`radial-ring-sector${state.active === i ? ' on' : ''}${state.level !== 'providers' && state.active !== i ? ' dim' : ''}${p.available ? '' : ' is-unavailable'}`}
              style={{ '--provider-accent': p.accent } as CSSProperties} d={sectorPath(geo.providerAngle(i) - geo.ring1.span / 2 + 0.8, geo.providerAngle(i) + geo.ring1.span / 2 - 0.8, geo.ring1.inner, geo.ring1.outer)}
              onClick={() => dispatch({ type: 'open', provider: i })} onMouseEnter={() => hoverProvider(i)} onMouseLeave={leaveProvider} />)}
            {state.level === 'destinations' && active && pageItems.length > 0 && <path className="radial-route-band" style={{ '--provider-accent': active.accent } as CSSProperties}
              d={sectorPath(geo.routeAngle(0, pageItems.length) - geo.routeStep / 2, geo.routeAngle(pageItems.length - 1, pageItems.length) + geo.routeStep / 2, geo.routeRadius - RADIAL_TARGET / 2 - 3, geo.routeRadius + RADIAL_TARGET / 2 + 3)} />}
            {state.level === 'slots' && active && (() => { const d = active.items[state.child], around = geo.routeAngle(state.child - page * geo.capacity, pageItems.length);
              return d.slots.map((sl, k) => <path key={sl.id} className={`radial-slot-sector${state.slot === k ? ' on' : ''}`} style={{ '--provider-accent': active.accent } as CSSProperties}
                d={sectorPath(geo.slotAngle(k, d.slots.length, around) - geo.slotStep / 2 + 1, geo.slotAngle(k, d.slots.length, around) + geo.slotStep / 2 - 1, geo.slotBand.inner, geo.slotBand.outer)}
                onClick={() => choose(state.active, state.child, sl)} />); })()}
          </svg>
          <div className="radial-anchor" style={{ width: geo.anchor * 2, height: geo.anchor * 2 } as CSSProperties}>{host?.center ?? <img src={source.uri} alt="" />}</div>
          {providers.map((p, i) => { const on = state.active === i; return <button key={p.id} type="button" role="menuitem" aria-haspopup="menu" aria-expanded={state.level !== 'providers' && on} data-radial-provider={i}
            className={`radial-provider${on ? ' on' : ''}${state.level !== 'providers' && !on ? ' dim' : ''}${p.available ? '' : ' is-unavailable'}`} style={{ ...posVars(geo.providerPoint(i)), '--provider-accent': p.accent } as CSSProperties}
            aria-label={`${p.name}${p.available ? '' : ' — unavailable'}`}
            onMouseEnter={() => hoverProvider(i)} onMouseLeave={leaveProvider} onFocus={() => dispatch({ type: 'focus', provider: i })} onClick={() => dispatch({ type: 'open', provider: i })}>{p.name}</button>; })}
          {state.level === 'destinations' && active && <div className="radial-fan" role="menu" aria-label={`${active.name} Generate destinations`} style={{ '--provider-accent': active.accent } as CSSProperties} onMouseEnter={keepFan} onMouseLeave={leaveFan}>
            {pageItems.map((d, k) => childButton(d, page * geo.capacity + k, true))}
            {geo.pages > 1 && (() => { const a = geo.pagerAngles(pageItems.length); return <>
              <button type="button" className="radial-pager" data-radial-pager="prev" aria-label={`Previous ${active.name} routes`} disabled={page === 0} style={posVars(polar(a.prev, geo.routeRadius)) as CSSProperties} onClick={() => dispatch({ type: 'child', child: Math.max(0, (page - 1) * geo.capacity) })}>‹</button>
              <button type="button" className="radial-pager" data-radial-pager="next" aria-label={`Next ${active.name} routes`} disabled={page >= geo.pages - 1} style={posVars(polar(a.next, geo.routeRadius)) as CSSProperties} onClick={() => dispatch({ type: 'child', child: Math.min(active.items.length - 1, (page + 1) * geo.capacity) })}>›</button>
              <span className="radial-page" data-radial-page role="status">{active.name} routes · page {page + 1} of {geo.pages}</span></>; })()}
            <p className="radial-current-label" role="status">{active.name} → {active.items[state.child]?.label}<span>{active.items[state.child]?.reason}</span></p>
            <button type="button" className="locai-pill radial-back" onClick={() => dispatch({ type: 'back' })}>Back</button>
          </div>}
          {state.level === 'slots' && active && (() => { const d = active.items[state.child], around = geo.routeAngle(state.child - page * geo.capacity, pageItems.length);
            return <div className="radial-fan radial-slot-level" role="menu" aria-label={`${d.label} source placement`} data-visible-slot-level style={{ '--provider-accent': active.accent } as CSSProperties}>
              <span className="radial-route-anchor" aria-hidden style={posVars(polar(around, geo.routeRadius)) as CSSProperties}>{d.icon}</span>
              {d.slots.map((sl, k) => <button key={sl.id} type="button" role="menuitem" data-slot-id={sl.id} data-radial-slot={k} aria-label={`${d.label} · ${sl.label}`}
                className={`radial-slot${state.slot === k ? ' on' : ''}`} style={posVars(polar(geo.slotAngle(k, d.slots.length, around), geo.slotRadius)) as CSSProperties}
                onFocus={() => dispatch({ type: 'slot', slot: k })} onClick={() => choose(state.active, state.child, sl)}>
                <span aria-hidden>{sl.glyph}</span><span className="radial-child-label" role="tooltip">{sl.label}</span></button>)}
              <p className="radial-current-label" role="status">{active.name} → {d.label} → {d.slots[state.slot]?.label}<span>{destinationHandler(d.page, d.slots[state.slot]?.id)} · rehearsal only</span></p>
              <button type="button" className="locai-pill radial-back" onClick={() => dispatch({ type: 'back' })}>Back</button>
            </div>; })()}
        </div>
      ))}
      {source && menuOpen && <p className="hub-fine">{state.level === 'slots' ? 'Choose where the image goes · Escape goes back.' : state.level === 'destinations' ? 'Arrow keys move · Enter chooses · Escape goes back.' : 'Hover or arrow to a provider to see its Generate destinations.'} Hover never selects or sends.</p>}
      {receipt && (
        <section className="radial-receipt" role="status" aria-label="Rehearsal receipt" data-rehearsal-receipt>
          <strong>{host?.onOpenDraft ? 'Unsent routing draft · nothing sent' : 'Rehearsal receipt · nothing sent'}</strong>
          {source?.metadata && <details><summary>Original source context</summary><p>{source.metadata.prompt}</p><p>{source.metadata.model} · {new Date(source.metadata.timestamp).toLocaleString()}</p><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{source.metadata.settings}</pre></details>}
          {receipt.attachmentDraft && <figure data-attachment-draft><img src={receipt.attachmentDraft.uri} alt={receipt.source.name} style={{maxWidth:120,maxHeight:100}}/><figcaption>Image attachment draft · not saved or sent</figcaption><label>Image-capable model<select value={receipt.attachmentDraft.model} onChange={e=>{if(receipt.models?.includes(e.target.value))setReceipt({...receipt,attachmentDraft:{...receipt.attachmentDraft!,model:e.target.value}});}}>{receipt.models?.map(m=><option key={m}>{m}</option>)}</select></label></figure>}

          <dl><dt>Provider</dt><dd>{receipt.provider}</dd><dt>Route</dt><dd>{receipt.routeLabel} ({receipt.route})</dd><dt>Source</dt><dd>{receipt.source.name} · {receipt.source.origin}{receipt.source.galleryId ? ` ${receipt.source.galleryId}` : ''}</dd>
            {receipt.slot && <><dt>Placement</dt><dd>{receipt.slot}</dd></>}<dt>Destination surface</dt><dd>{/^chat:/.test(receipt.route) ? 'Interact chat · image input (draft only)' : 'Generate'}</dd>{receipt.models?.length ? <><dt>Eligible models</dt><dd>{receipt.models.join(', ')}</dd></> : null}<dt>Real handler</dt><dd><code>{receipt.handler}</code></dd><dt>Prefill</dt><dd>{receipt.prefill ? 'Possible' : 'Not possible'} — {receipt.reason}</dd><dt>Egress · charge</dt><dd data-receipt-egress>None · $0 — nothing was sent, uploaded, generated or written</dd></dl>
        </section>
      )}
  </>;
  return (
    <section ref={rootRef} className="radial-send-to" aria-label="Radial Send To" data-layout={useList ? 'list' : 'radial'} data-drag-active={drag || undefined} data-reduced-motion={reduced || undefined}
      onDragEnter={e => { e.preventDefault(); setDrag(true); }} onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={e => { if (e.currentTarget === e.target) setDrag(false); }} onDrop={e => { e.preventDefault(); setDrag(false); file(e.dataTransfer.files[0]); }}>
      <p className="radial-boundary">{host?.boundary ?? 'Rehearsal only — nothing is written to your Gallery, nothing opens Generate, nothing is sent.'}</p>
      {error && <p role="alert" className="radial-error">{error}</p>}
      {host && source ? <host.card open={menuOpen} toggle={() => { setMenuOpen(o => !o); setReceipt(null); setState({ level: 'providers', active: -1 }); }} triggerRef={setReopen}>{interaction}</host.card> : !source ? (
        <div className="radial-dropzone" data-radial-dropzone>
          <strong>{drag ? 'Drop the image to rehearse with it' : 'Drop an image anywhere here'}</strong>
          <span className="hub-fine">PNG, JPEG, WebP or GIF · stays on this device</span>
          <div className="locai-pill-group">
            <label className="locai-pill">Choose image<input className="gp-hidden-input" aria-label="Radial source image" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={e => file(e.target.files?.[0])} /></label>
            <button type="button" className="locai-pill" onClick={() => void browse()}>Gallery / Collections</button>
          </div>
        </div>
      ) : (
        <article className="radial-gallery-card" data-rehearsal-card>
          {source.origin === 'gallery' && galleryLock.locked ? <LockedThumb /> : <img src={source.uri} alt={source.name} />}
          <div className="radial-card-meta"><strong>{source.name}</strong><span className="hub-fine">{source.origin === 'gallery' ? `Gallery item ${source.galleryId} (read-only copy)` : 'Local file'} · {source.type} · {(source.bytes / 1024).toFixed(0)} KB</span>
            <div className="locai-pill-group radial-card-actions">
              <button type="button" className={`locai-pill${menuOpen ? ' on' : ''}`} ref={reopen} data-radial-send-to aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => { setMenuOpen(o => !o); setState({ level: 'providers', active: -1 }); }}>➚ Send To…</button>
              <button type="button" className={`locai-pill${useList ? ' on' : ''}`} aria-pressed={layout === 'list'} aria-label="Use linear destination list" onClick={() => setLayout(l => (l === 'list' ? 'radial' : 'list'))}>{useList ? 'List view ✓' : 'List view'}</button>
              <button type="button" className="locai-pill" onClick={() => { setSource(null); setReceipt(null); setMenuOpen(false); emitTestLabEvent({ type: 'radial.cleared' }); }}>Clear / replace</button>
            </div>
          </div>
        </article>
      )}
      {gallery && (
        <section className="radial-gallery" aria-label="Choose a Gallery image (read-only)">
          <label>Collection<select aria-label="Radial collection" value={collection} onChange={e => setCollection(e.target.value)}><option value="">All Gallery images</option>{collections.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          {galleryState === 'loading' ? <p role="status">Loading Gallery…</p> : gallery.filter(x => !collection || x.collections.includes(collection)).length === 0 ? <p>No images{collection ? ' in this collection' : ' in your Gallery yet'}.</p> :
            <div className="radial-thumbs">{gallery.filter(x => !collection || x.collections.includes(collection)).map(x =>
              <button key={x.id} type="button" className="radial-thumb" data-gallery-thumb={x.id} disabled={busy || x.broken || galleryLock.locked} title={x.broken ? 'Thumbnail missing' : x.prompt} onClick={() => void pickGallery(x)}>
                {galleryLock.locked ? <LockedThumb /> : x.thumb ? <img src={x.thumb} alt={x.prompt.slice(0, 60)} /> : <span>Missing</span>}</button>)}</div>}
          <button type="button" className="locai-pill" onClick={() => setGallery(null)}>Close</button>
        </section>
      )}
      {!host && interaction}
    </section>
  );
}
function sectorPath(a0: number, a1: number, r0: number, r1: number) { const p = (d: number, r: number) => { const t = (d - 90) * Math.PI / 180; return `${(Math.cos(t) * r).toFixed(1)} ${(Math.sin(t) * r).toFixed(1)}`; }; const large = a1 - a0 > 180 ? 1 : 0; return `M ${p(a0, r0)} L ${p(a0, r1)} A ${r1} ${r1} 0 ${large} 1 ${p(a1, r1)} L ${p(a1, r0)} A ${r0} ${r0} 0 ${large} 0 ${p(a0, r0)} Z`; }
