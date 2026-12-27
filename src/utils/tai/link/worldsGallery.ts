// ── link/worldsGallery.ts (v6.8.8.14 session 2, Gate B1) — LocAI's Gallery, read for his iPhone ──
//
// The Gallery is this browser's own store (idb.ts): `meta:` what it is, `thumb:` a small copy, `out:` the original. A phone gets the days with what is in them, then small
// copies as he scrolls, and one picture when he opens it. While the Gallery is locked on the Mac everything is answered `locked`; his PIN, typed on the phone and
// checked here, opens it for the phone and leaves the Mac's own wall as it is.
//
// v6.9 S2 (Gate A): Redo brings a clip back as it does a picture, with what either was made from (`in:` and its smaller copy `prev-in:`, as useStorage.ts files them). Those
// pictures stay here: the phone gets a small copy of each and its name, and `make` reads the original by that name (`source`). One thing is written from here: a picture of his own
// (`add`), filed as LocAI files any picture it is given.
import { idbGet, idbGetAll, makeThumbnail, subscribeArchive } from '../../idb';
import { dayKey, galleryDisplayTimestamp, type IndexRecord } from '../../galleryIndex';
import { checkGalleryPin, galleryLockState, loadGalleryLock, subscribeGalleryLock } from '../../galleryLock';
import { ensureEmbeddings, semanticRank } from '../../embeddings';
import { fitValues, ratioOf, type Values } from './composerMath';
import type { HistoryEntry, ProviderRecipe } from '../../../types';
import type { ComposerMaker } from './composerContract';
import type { MindAnswer } from './protocol';

const no = (code: MindAnswer['code'], reason: string, result?: Record<string, unknown>): MindAnswer => ({ ok: false, code, reason, ...(result ? { result } : {}) });
/** The most a phone lays out at once; the rest is said, not hidden. */
export const WALL_MAX = 5000;
const VIDEO = /video/, FIND_MS = 25_000, PIN_TRIES = 5, PIN_REST_MS = 5 * 60_000, OPEN_FOR_MS = 10 * 60_000, CLIP_MAX = 8 * 1024 * 1024, SOURCES_MAX = 16;
type Rec = IndexRecord & { aspectRatio?: string; resolution?: string; imageResolution?: string; imageQuality?: string; duration?: number; negativePrompt?: string; inputCount?: number; generateAudio?: boolean; settings?: string; providerRecipe?: ProviderRecipe };
const isClip = (r: Rec) => VIDEO.test(String(r.mode));
/** Width over height, from what was asked for; 1 where the model decided. */
export const ratioOfRecord = (r: Rec): number => { const x = ratioOf(r.aspectRatio) ?? ratioOf(r.imageResolution) ?? ratioOf(r.resolution) ?? 1; return Math.round(Math.min(4, Math.max(0.25, x)) * 1000) / 1000; };
/** One picture an entry was made from. The original stays on the Mac under this name; `thumb` is only to look at. */
export interface RedoSource { gallerySource?: { id: string; index: number }; /** the entry itself */ gallery?: string; thumb: string; ratio: number }
/** He gave it to the Gallery himself: nobody made it, so there is no maker and no recipe (the Reference Builder files the same way). */
const isOwn = (r: Rec) => r.provider === 'local' && !r.model && r.mode === 'image-to-image';
const UNNAMED = 'Added from your iPhone';
/** Made from another clip, or from pictures that are no first frame: only LocAI's own pages carry those. */
const ON_THE_MAC = /^(?:video-edit|video-extend|video-capture|reference-to-video)$/;
/** What made it, by the names the composer's controls have. What a maker does not take goes in `fitValues`. */
function recipeOf(r: Rec): Values {
  const x = (r.providerRecipe ?? {}) as { size?: string; aspectRatio?: string; quality?: string; negativePrompt?: string; audio?: boolean; fps?: number; promptExtend?: boolean; watermark?: boolean; duration?: number | 'smart'; kind?: string };
  const long = Number(r.duration ?? x.duration), aspect = /Aspect: (\d+:\d+)/.exec(r.settings ?? '')?.[1];
  return { shape: r.aspectRatio ?? x.size ?? x.aspectRatio ?? aspect ?? r.imageResolution ?? r.resolution ?? null, resolution: r.imageResolution ?? r.resolution ?? null, quality: r.imageQuality ?? (x.kind === 'cogvideo' ? null : x.quality ?? null), negative: r.negativePrompt ?? x.negativePrompt ?? '',
    ...(long > 0 ? { duration: Math.round(long) } : {}), ...(x.kind === 'cogvideo' && x.quality ? { mode: x.quality } : {}), ...(x.fps ? { fps: x.fps } : {}), ...(typeof (r.generateAudio ?? x.audio) === 'boolean' ? { audio: (r.generateAudio ?? x.audio)! } : {}),
    ...(typeof x.promptExtend === 'boolean' ? { promptExtend: x.promptExtend } : {}), ...(typeof x.watermark === 'boolean' ? { watermark: x.watermark } : {}) };
}
/** What Redo puts in the composer: the maker, the values and the pictures that made it, as today's record allows them. `lost`: how many of those pictures are not kept any more. Pure. */
export function redoOf(r: Rec, makers: readonly ComposerMaker[], sources: readonly RedoSource[] = [], lost = 0): MindAnswer {
  const clip = isClip(r), ratio = ratioOfRecord(r), prompt = r.prompt ?? '', kept = { prompt, ratio, ...(clip ? { video: true } : {}), ...(sources.length ? { sources: [...sources] } : {}) };
  if (isOwn(r)) return no('retired', 'This one is your own picture. Say what to do with it, and who does it.', { ...kept, prompt: prompt === UNNAMED ? '' : prompt });
  if (ON_THE_MAC.test(String(r.mode))) return no('retired', 'It was made from another clip or from reference pictures, which LocAI does on your Mac. Your words are kept: pick who makes it now.', { prompt, ratio, video: true });
  const was = String(r.provider ?? 'xai'), provider = ({ gpt: 'openai', google: 'gemini' } as Record<string, string>)[was] ?? was, m = makers.find(x => x.provider === provider && x.model === r.model && x.controls && x.kinds.includes('video') === clip);
  if (!m) return no('retired', `${makers.find(x => x.model === r.model)?.label ?? r.model ?? 'What made it'} cannot be used from here any more. Your words are kept: pick who makes it now.`, kept);
  const most = m.sources?.max ?? 0, given = sources.slice(0, most), left = sources.length - given.length, n = (k: number) => (k === 1 ? 'One of its pictures' : `${k} of its pictures`);
  const note = lost ? `${n(lost)} ${lost === 1 ? 'is' : 'are'} not kept any more.` : left ? `${n(left)} ${left === 1 ? 'was' : 'were'} left out: ${m.label} takes ${most ? `at most ${most}` : 'none'}.` : '';
  return { ok: true, result: { provider, model: m.model, label: m.label, prompt, values: fitValues({ controls: m.controls! }, recipeOf(r), given.length), ratio, ...(given.length ? { sources: given } : {}), ...(note ? { note } : {}) } };
}
/** Width over height, as the page itself reads it; null: it cannot. */
export const shapeOfPicture = (uri: string): Promise<number | null> => new Promise(ok => { const i = new Image(); i.onload = () => ok(i.naturalWidth && i.naturalHeight ? i.naturalWidth / i.naturalHeight : null); i.onerror = () => ok(null); i.src = uri; });

export interface GalleryDeps { makers: () => readonly ComposerMaker[]; openaiKey: () => string; /** files a new entry as every page does (App.tsx addEntryFiled) */ file?: (e: HistoryEntry) => void; /** is it in the Gallery's own store? */ filed?: (ids: string[]) => Promise<boolean>; now?: () => number }
export function createWorldsGallery(d: GalleryDeps) {
  const now = d.now ?? (() => Date.now());
  let list: Rec[] | null = null, judging = false; const phones = new Map<string, { tries: number; restUntil: number; openUntil: number }>();
  /** Each phone by itself: a PIN typed on one opens the Gallery there only. */
  const phone = (id: unknown) => { const k = String(id ?? 'one'); let p = phones.get(k); if (!p) phones.set(k, p = { tries: 0, restUntil: 0, openUntil: 0 }); return p; };
 
  const offs = [subscribeArchive(() => { list = null; }), subscribeGalleryLock(() => { if (galleryLockState().locked) for (const p of phones.values()) p.openUntil = 0; })];   // locked again at the Mac: here too
  async function records(): Promise<Rec[]> {
    if (list) return list;
    const seen = new Set<string>(), out: Rec[] = [];
    for (const { value } of await idbGetAll('meta:')) { if (typeof value !== 'string' || !value) continue; try { const r = JSON.parse(value) as Rec; if (r.id && !seen.has(r.id)) { seen.add(r.id); out.push(r); } } catch { /* not a record */ } }
    return list = out.sort((a, b) => galleryDisplayTimestamp(b) - galleryDisplayTimestamp(a));
  }
  async function locked(id: unknown): Promise<MindAnswer | null> {
    let s = galleryLockState(); if (!s.loaded) s = await loadGalleryLock().catch(() => s);
    if (!s.locked || now() < phone(id).openUntil) return null;
    return s.configured ? no('locked', 'Your Gallery is locked on your Mac.', { pin: true }) : no('locked', 'Your Mac hides its Gallery while its screen is being captured.', { pin: false });
  }
  const line = (r: Rec) => ({ id: r.id, at: galleryDisplayTimestamp(r), prompt: (r.prompt ?? '').slice(0, 1200), label: isOwn(r) ? 'Added by you' : d.makers().find(m => m.model === r.model)?.label ?? r.model ?? '', provider: r.provider ?? 'xai', ratio: ratioOfRecord(r), ...(isClip(r) ? { seconds: Number(r.duration) || 0 } : {}) });
  async function unlock(pin: string, id: unknown): Promise<MindAnswer> {
    const p = phone(id); if (now() < p.restUntil) return no('locked', `Too many tries. Wait ${Math.ceil((p.restUntil - now()) / 60_000)} min, or unlock it on your Mac.`, { pin: false });
    if (judging) return no('locked', 'One at a time.', { pin: true });
    judging = true; p.tries++;   // counted before it is looked at: a hundred sent at once are a hundred tries
    try { if (await checkGalleryPin(pin)) { p.tries = 0; p.openUntil = now() + OPEN_FOR_MS; return { ok: true }; } } finally { judging = false; }
    if (p.tries >= PIN_TRIES) { p.tries = 0; p.restUntil = now() + PIN_REST_MS; return no('locked', 'Too many tries. It stays shut here for five minutes.', { pin: false }); }
    return no('locked', 'That is not the PIN.', { pin: true });
  }
  async function find(query: string): Promise<MindAnswer> {
    const all = (await records()).filter(r => (r.prompt ?? '').trim().length > 2), stop = new AbortController(), timer = setTimeout(() => stop.abort(), FIND_MS); let said = '';
    const words = query.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2), plainly = all.filter(r => words.length && words.every(w => (r.prompt ?? '').toLowerCase().includes(w))).map(r => r.id);
    try {
      await ensureEmbeddings(all as never, d.openaiKey(), (n, t) => { said = `${n} of ${t}`; }, undefined, stop.signal);
      const ranked = stop.signal.aborted ? [] : await semanticRank(query, d.openaiKey(), all.map(r => ({ id: r.id, prompt: r.prompt })), undefined, stop.signal);
      if (stop.signal.aborted) return plainly.length ? { ok: true, result: { ids: plainly, by: 'words' } } : no('busy', `LocAI is still reading what your pictures were made with${said ? ` (${said})` : ''}. Ask again in a moment.`);
      // By meaning: what stands clearly nearer than the rest, and whatever has his very words.
      const best = ranked[0]?.score ?? 0, near = ranked.filter(x => x.score >= Math.max(0.3, best * 0.72)).slice(0, 80).map(x => x.id);
      return { ok: true, result: { ids: [...new Set([...plainly, ...near])].slice(0, 120), by: 'meaning' } };
    } catch (e) { return plainly.length ? { ok: true, result: { ids: plainly, by: 'words' } } : no('failed', `Your pictures could not be searched by meaning: ${String((e as Error)?.message ?? e).slice(0, 200)}`); }
    finally { clearTimeout(timer); }
  }
  async function open(id: string, full: boolean): Promise<MindAnswer> {
    const r = (await records()).find(x => x.id === id); if (!r) return no('not-found', 'That picture is not in your Gallery any more.');
    const out = await idbGet(`out:${id}`), whole = typeof out === 'string' ? (out.startsWith('data:') ? out : '') : out;
    const uri = (b: Blob) => new Promise<string>((ok, bad) => { const f = new FileReader(); f.onload = () => ok(String(f.result)); f.onerror = () => bad(new Error('It could not be read.')); f.readAsDataURL(b); });
    if (isClip(r)) {
      if (!whole) return no('not-found', 'Only its first frame is kept now.');
      if ((typeof whole === 'string' ? whole.length * 0.75 : whole.size) > CLIP_MAX) return no('refused', 'That clip is too large for the line. Watch it on your Mac.');
      const u = typeof whole === 'string' ? whole : await uri(whole); return { ok: true, result: { ...line(r), dataUri: u.replace(/^data:(?!video\/)[^;,]*/, 'data:video/mp4'), name: `${id}.mp4`, whole: true } };
    }
    const original = typeof whole === 'string' ? whole : await uri(whole), kept = original || String(await idbGet(`prev:${id}`) || await idbGet(`thumb:${id}`) || '');
    if (!kept) return no('not-found', 'Only its record is kept now, not the picture.');
    // One message to the launcher holds about 9 MB of picture. A larger original goes as a smaller copy, and is said to be one.
    const most = CLIP_MAX * 4 / 3, large = kept.length > most, shown = full && !large ? kept : await makeThumbnail(kept, full ? 3072 : 1600, full ? 0.92 : 0.86) || kept; if (shown.length > most) return no('refused', 'That picture is too large for the line. Open it on your Mac.');
    const type = /^data:image\/([a-z0-9]+)/.exec(shown)?.[1] ?? 'jpeg';
    return { ok: true, result: { ...line(r), dataUri: shown, name: `${id}.${type === 'jpeg' ? 'jpg' : type}`, whole: full && !!original && !large } };
  }
  /** One picture an entry was made from: the original while it is kept, else the smaller copy that always is. */
  async function inputOf(id: string, index: number): Promise<string> {
    for (const k of [`in:${id}:${index}`, `prev-in:${id}:${index}`, ...(index === 0 ? [`in:${id}`, `prev-in:${id}`] : [])]) { const v = await idbGet(k); if (typeof v === 'string' && v.startsWith('data:image/')) return v; }
    return '';
  }
  /** All of them, in their order. An older record does not say how many there were: then until one is missing. */
  async function sourcesOf(r: Rec): Promise<{ sources: RedoSource[]; lost: number }> {
    if (isOwn(r)) { const t = await idbGet(`thumb:${r.id}`); return { sources: [{ gallery: r.id, thumb: typeof t === 'string' ? t : '', ratio: ratioOfRecord(r) }], lost: 0 }; }
    if (/^text-to-/.test(String(r.mode)) || ON_THE_MAC.test(String(r.mode))) return { sources: [], lost: 0 };
    const said = typeof r.inputCount === 'number' ? Math.min(SOURCES_MAX, r.inputCount) : null, sources: RedoSource[] = []; let lost = 0;
    for (let i = 0; i < (said ?? SOURCES_MAX); i++) {
      const uri = await inputOf(r.id, i); if (!uri) { if (said === null) break; lost++; continue; }
      const thumb = await makeThumbnail(uri, 240, 0.72); sources.push({ gallerySource: { id: r.id, index: i }, thumb: thumb.length < 200_000 ? thumb : '', ratio: Math.min(4, Math.max(0.25, await shapeOfPicture(uri) ?? 1)) });
    }
    return { sources, lost };
  }
  /** The original of one of them, for a make that names it (worldsDesk.ts). Locked, like everything here. */
  async function source(ref: unknown, device: unknown): Promise<MindAnswer> {
    const shut = await locked(device); if (shut) return shut;
    const { id, index } = (ref && typeof ref === 'object' ? ref : {}) as { id?: unknown; index?: unknown };
    const r = typeof id === 'string' && Number.isInteger(index) && Number(index) >= 0 && Number(index) < SOURCES_MAX ? (await records()).find(x => x.id === id) : undefined, uri = r ? await inputOf(r.id, Number(index)) : '';
    return uri ? { ok: true, result: { dataUri: uri } } : no('not-found', 'A picture it was made from is not kept any more. Take it out, or add another.');
  }
  /** A picture of his own, filed as LocAI files one it is given (mode, provider and price as in ReferenceBuilder.tsx). Said to be there once its record is. */
  async function add(b: Record<string, unknown>): Promise<MindAnswer> {
    const uri = String(b.dataUri ?? ''), w = Number(b.width), h = Number(b.height), at = now(); if (!d.file || !d.filed) return no('not-in-this-build', 'Your Mac’s LocAI cannot do that yet.');
    if (!/^data:image\/(?:jpeg|png);base64,/.test(uri)) return no('invalid', 'That is not a picture LocAI can keep.');
    const e: HistoryEntry = { id: globalThis.crypto.randomUUID(), mode: 'image-to-image', provider: 'local', prompt: String(b.prompt ?? '').trim().slice(0, 4000) || UNNAMED, inputImageUrl: '', outputUrl: uri, thumbnailUrl: uri, timestamp: at, estimatedCost: 0, originSurface: 'iphone', ...(w > 0 && h > 0 ? { resolution: `${w}x${h}` } : {}) };
    d.file(e);
    if (!await d.filed([e.id])) return no('failed', 'Your Mac took it, but its Gallery has not said that it is there. Look there before you add it again.');
    list = null; return { ok: true, result: { id: e.id, ratio: ratioOfRecord(e as never), day: dayKey(at) } };
  }
  async function gallery(kind: string, b: Record<string, unknown>): Promise<MindAnswer> {
    if (kind === 'unlock') return unlock(String(b.pin ?? ''), b.device);
    const shut = await locked(b.device); if (shut) return shut;
    switch (kind) {
      case 'days': {
        const all = await records(), days: Array<{ day: string; items: Array<[string, number, number?]> }> = [];
        for (const r of all.slice(0, WALL_MAX)) { const day = dayKey(galleryDisplayTimestamp(r)) || 'undated'; if (days.at(-1)?.day !== day) days.push({ day, items: [] }); days.at(-1)!.items.push(isClip(r) ? [r.id, ratioOfRecord(r), Number(r.duration) || 0] : [r.id, ratioOfRecord(r)]); }
        return { ok: true, result: { days, total: all.length, shown: Math.min(all.length, WALL_MAX) } };
      }
      case 'thumbs': {
        const ids = (Array.isArray(b.ids) ? b.ids.map(String) : []).slice(0, 40), by = new Map((await records()).map(r => [r.id, r]));
        return { ok: true, result: { items: (await Promise.all(ids.map(async id => { const r = by.get(id); if (!r) return null; const t = await idbGet(`thumb:${id}`); return { ...line(r), thumb: typeof t === 'string' && t.startsWith('data:image/') ? await makeThumbnail(t, 300, 0.72) || t : '' }; }))).filter(Boolean) } };
      }
      case 'open': return open(String(b.id ?? ''), b.full === true);
      case 'may': return { ok: true };
      case 'add': return add(b);
      case 'redo': { const r = (await records()).find(x => x.id === b.id); if (r) { const x = await sourcesOf(r); return redoOf(r, d.makers(), x.sources, x.lost); } return no('not-found', 'That picture is not in your Gallery any more.'); }
      case 'find': return find(String(b.query ?? '').trim());
      default: return no('not-in-this-build', 'Your Mac’s LocAI cannot do that yet.');
    }
  }
  return { gallery, source, stop: () => { for (const f of offs) f(); } };
}
