// ── pocket/gallery.ts (v6.8.8.14 session 2, Gate A2) — his pictures, on the phone ──
//
// Ty's approved prototype (design/tia-ios-companion, gallery.js) on the Mac's own Gallery. Days, newest first, with a time spine down the edge; Randomize shuffles afresh on every
// press and what was made since waits at the top. One picture opens over the wall, a swipe goes to the next, and there is one button: Redo, which only fills the composer
// (v6.9 S2: a clip's too, and with the pictures it was made from).
//
// The wall is laid out from the days alone (ids and shapes); small copies come for what is near the screen, a few at a time, and live in memory: nothing of his is kept on the
// phone. While the Gallery is locked on the Mac, nothing is shown and what was in memory is let go.
import type { PocketLink } from './link';
import type { Redone } from './composer';
import { bloop, createGoo, unlockBloops, type GooSpec } from './goo';
import { h, icon, scale } from './dom';
import { hueOf, PINK } from './offer';

interface Item { id: string; ratio: number; seconds?: number; day: string; thumb?: string; prompt?: string; label?: string; provider?: string }
interface Tile { el: HTMLButtonElement; img: HTMLImageElement; r: Row }
interface Row { g: Item; x: number; y: number; w: number; h: number }
export interface WallState { at: 'loading' | 'ok' | 'locked' | 'asleep' | 'failed'; line: string; /** his PIN may be typed here */ pin: boolean; when: string; open: boolean; found: number | null; view: 'timeline' | 'random'; count: number; more: number }
export interface GalleryKit { host: HTMLElement; link: Pick<PocketLink, 'send'>; calm: () => boolean; day: () => boolean; say: (line: string) => void; redo: (r: Redone) => void; onState: (s: WallState) => void; ripple?: () => void; /* tests */ now?: () => Date; random?: () => number }

/* What was fetched stays for this visit of the app, and goes with a lock. */
const items = new Map<string, Item>(); let list: Item[] = [], order: string[] = [], view: WallState['view'] = 'timeline', beyond = 0;
export function forgetWall(): void { items.clear(); list = []; order = []; view = 'timeline'; beyond = 0; }

/* ── pure: days, order, where each picture stands ── */
export const dateOf = (day: string): Date | null => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(day); return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null; };
export function dayName(day: string, now = new Date(), short = false): string {
  const d = dateOf(day); if (!d) return 'No date'; const ago = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - d.getTime()) / 86_400_000); if (ago === 0) return 'Today'; if (ago === 1) return 'Yesterday';
  const year = d.getFullYear() !== now.getFullYear(); return d.toLocaleDateString('en-US', short ? { month: 'short', day: 'numeric', ...(year ? { year: 'numeric' } : { weekday: 'short' }) } : { weekday: 'long', month: 'long', day: 'numeric', ...(year ? { year: 'numeric' } : {}) });
}
export function shuffled(ids: readonly string[], random = Math.random): string[] { const a = [...ids]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!]; } return a; }
/** What was made since the last shuffle first, newest at the top; then the shuffle. */
export function inOrder<T extends { id: string }>(all: readonly T[], ids: readonly string[]): T[] { const at = new Map(ids.map((id, i) => [id, i])); return [...all.filter(g => !at.has(g.id)), ...all.filter(g => at.has(g.id)).sort((a, b) => at.get(a.id)! - at.get(b.id)!)]; }
/** Rows as wide as the wall, each picture in its own shape. Gives where the next thing starts. */
export function justify<T extends { ratio: number }>(l: readonly T[], x0: number, w: number, y: number, target: number, out: Array<{ g: T; x: number; y: number; w: number; h: number }>, big = false): number {
  const G = 5; let row: T[] = [], a = 0, k = 0;
  const flush = (last: boolean) => { if (!row.length) return; let high = (w - G * (row.length - 1)) / a; if (last && high > target * 1.35) high = target * 1.12; high = Math.min(high, w * 1.3); let x = x0; for (const g of row) { const tw = Math.min(w, high * g.ratio); out.push({ g, x, y, w: tw, h: high }); x += tw + G; } y += high + G; row = []; a = 0; k++; };
  for (const g of l) { row.push(g); a += g.ratio; if ((w - G * (row.length - 1)) / a <= (big && k % 4 === 2 ? target * 1.75 : target)) flush(false); } flush(true); return y;
}

export function createGallery(d: GalleryKit) {
  const canvas = h('canvas', { class: 'goo', 'aria-hidden': 'true' }), skin = h('div', { class: 'skin' }), inner = h('div', { class: 'wl' }), wall = h('div', { class: 'wall', tabIndex: 0, role: 'region', 'aria-label': 'Your pictures' }, inner), spine = h('div', { class: 'spine', role: 'slider', 'aria-label': 'Move through time', 'aria-orientation': 'vertical', 'aria-valuemin': '0', 'aria-valuemax': '100', tabIndex: 0 }), shade = h('div', { class: 'gshade' }), big = h('div', { class: 'gbig' }), cap = h('div', { class: 'gcap', tabIndex: -1 });
  d.host.append(wall, spine, shade, big, cap, canvas, skin); const goo = createGoo(canvas), now = d.now ?? (() => new Date()), tiles = new Map<string, Tile>();
  let on = true, at: WallState['at'] = list.length ? 'ok' : 'loading', line = '', pin = false, found: string[] | null = null, open: Item | null = null, openUrl = '', held: string | null = null, rows: Row[] = [], heads: Array<{ day: string; y: number }> = [], marks: Array<{ day: string; y: number; weight: number }> = [], total = 0, drag = false, frame = 0, asking = false, look = 0, when = '', said = '', tick = '';
  const size = () => goo.size(), limb = () => Math.max(60, Math.min(90, size().H * .092)), foot = () => size().H - limb() - 6, top = () => { const b = d.host.parentElement?.querySelector<HTMLElement>('[data-top]'); return (b?.offsetTop ?? 50) + (b?.offsetHeight ?? 44); }, drip = (v: number) => { if (!d.calm()) bloop(v); };
  const timeline = () => view === 'timeline' && !found, listed = (): Item[] => (found ? found.map(id => items.get(id)).filter((x): x is Item => !!x) : view === 'timeline' ? list : inOrder(list, order));
  function tell() { const s: WallState = { at, line, pin, when, open: !!open, found: found ? rows.length : null, view, count: list.length, more: beyond }, m = JSON.stringify(s); if (m !== said) { said = m; d.onState(s); } }
  /** An answer that is not one: locked, nobody awake, or its own words. True: go on. */
  function fine(a: { ok: boolean; code?: string; reason?: string; result?: Record<string, unknown> }, quietly = false): boolean {
    if (a.ok) return true; line = a.reason ?? 'Your Mac did not answer.';
    if (a.code === 'locked') { pin = a.result?.pin !== false; at = 'locked'; forgetWall(); if (open) close(true); unhold(); found = null; clear(); } else if (a.code === 'tab-not-awake') at = list.length ? at : 'asleep'; else if (!quietly) at = list.length ? at : 'failed';
    if (at === 'ok' && !quietly) d.say(line); tell(); return false;
  }
  function clear() { for (const t of tiles.values()) t.el.remove(); tiles.clear(); inner.replaceChildren(); rows = []; for (const id of goo.ids()) goo.drop(id, { x: size().W / 2, y: size().H + 60 }); spine.classList.add('off'); }

  /* ── what there is ── */
  async function load(): Promise<void> {
    const a = await d.link.send('gallery.days', {}); if (!on || !fine(a)) return;
    const days = (a.result?.days ?? []) as Array<{ day: string; items: Array<[string, number, number?]> }>, next: Item[] = []; for (const x of days) for (const [id, ratio, seconds] of x.items) next.push({ ...items.get(id), id, ratio: Math.min(4, Math.max(.25, Number(ratio) || 1)), day: x.day, ...(seconds !== undefined ? { seconds } : {}) });
    items.clear(); for (const g of next) items.set(g.id, g); list = next; beyond = Math.max(0, Number(a.result?.total ?? 0) - next.length); at = 'ok'; line = ''; pin = false; place(); bar();
  }
  /** Small copies for what is near the screen. */
  async function fetchSmall() {
    if (asking || !on || at !== 'ok') return; const mid = wall.scrollTop + size().H / 2, want = [...tiles.values()].filter(t => t.r.g.thumb === undefined).sort((p, q) => Math.abs(p.r.y - mid) - Math.abs(q.r.y - mid)).slice(0, 24).map(t => t.r.g.id); if (!want.length) return;
    asking = true; const a = await d.link.send('gallery.thumbs', { ids: want }); asking = false; if (!on || !fine(a, true)) return;
    for (const x of (a.result?.items ?? []) as Array<Partial<Item> & { id: string }>) { const g = items.get(x.id); if (g) Object.assign(g, { thumb: x.thumb ?? '', prompt: x.prompt, label: x.label, provider: x.provider }); } for (const id of want) { const g = items.get(id); if (g && g.thumb === undefined) g.thumb = ''; const t = tiles.get(id); if (t) dress(t); } void fetchSmall();
  }
  const nameOf = (g: Item) => `${g.seconds !== undefined ? 'Clip' : 'Picture'}: ${g.prompt ? g.prompt.slice(0, 140) : dayName(g.day, now())}`;
  function dress(t: Tile) { const g = t.r.g; t.el.setAttribute('aria-label', nameOf(g)); if (g.thumb && t.img.getAttribute('src') !== g.thumb) t.img.src = g.thumb; t.el.classList.toggle('seen', !!g.thumb); t.el.classList.toggle('bare', g.thumb === ''); }

  /* ── where every picture sits ── */
  function place(move = false) {
    d.host.style.setProperty('--u', String(scale())); const { W } = size(), tl = timeline(), w = W - (tl ? 46 : 16), out: Row[] = [], T = Math.max(96, Math.min(172, W * .34)); let y = top() + 16 + (found ? 62 : 0); heads = []; marks = [];
    if (tl) { const by = new Map<string, Item[]>(); for (const g of list) { const l = by.get(g.day); if (l) l.push(g); else by.set(g.day, [g]); } const peak = Math.max(1, ...[...by.values()].map(l => l.length)); for (const [day, l] of by) { heads.push({ day, y }); marks.push({ day, y, weight: l.length / peak }); y = justify(l, 8, w, y + 40, T, out) + 20; } } else y = justify(listed(), 8, w, y, T, out, !found) + 10;
    rows = out; total = y + limb() + 90; inner.style.height = `${total}px`; if (!move) for (const t of tiles.values()) t.el.style.transition = 'none'; see(); drawSpine(); tell();
  }
  /** Only what is near the screen is on the page. */
  function see() {
    if (!on) return; const a = wall.scrollTop - size().H * .8, b = wall.scrollTop + size().H * 1.8, near = rows.filter(r => r.y + r.h > a && r.y < b), here = new Set(near.map(r => r.g.id)); let k = 0;
    for (const [id, t] of tiles) if (!here.has(id)) { t.el.remove(); tiles.delete(id); }
    for (const r of near) {
      let t = tiles.get(r.g.id); const born = !t; if (!t) { const img = h('img', { alt: '', decoding: 'async', draggable: false }), el = h('button', { class: 'tile', 'data-gal': `open:${r.g.id}` }, img, r.g.seconds !== undefined ? h('span', { class: 'len' }, icon('play'), r.g.seconds ? `${r.g.seconds} s` : 'Clip') : null); el.style.transition = 'none'; inner.append(el); t = { el, img, r }; tiles.set(r.g.id, t); }
      t.r = r; const s = t.el.style; s.transitionDelay = born ? '0s' : `${Math.min(.22, k++ * .008)}s`; s.width = `${r.w}px`; s.height = `${r.h}px`; s.transform = `translate(${r.x}px,${r.y}px)`; dress(t); if (s.transition.startsWith('none')) requestAnimationFrame(() => { s.transition = ''; });
    }
    for (const x of inner.querySelectorAll('.gday')) x.remove(); for (const x of heads) if (x.y > a && x.y < b) { const e = h('h2', { class: 'gday', text: dayName(x.day, now()) }); e.style.transform = `translateY(${x.y}px)`; inner.prepend(e); } void fetchSmall();
  }

  /* ── the time spine, and the bead that rides on it ── */
  const track = () => { const t = top() + 84; return { t, h: Math.max(110, foot() - 86 - t) }; }, room = () => Math.max(1, total - size().H);
  function drawSpine() {
    const show = timeline() && at === 'ok' && list.length > 0; spine.classList.toggle('off', !show); spine.setAttribute('aria-hidden', String(!show)); spine.tabIndex = show ? 0 : -1; if (!show) { if (goo.has('g:bead')) goo.drop('g:bead', { x: size().W + 40, y: goo.get('g:bead')!.y }); return bead(); }
    const { t, h: high } = track(); spine.style.top = `${t}px`; spine.style.height = `${high}px`; const kids: Node[] = [h('i', { class: 'ln' })]; let month = '', low = -99; for (const m of marks) { const f = Math.min(1, Math.max(0, (m.y - top() - 16) / room())), i = h('i', {}); i.style.top = `${f * high}px`; i.style.width = `${5 + 9 * m.weight}px`; kids.push(i); const mo = dateOf(m.day)?.toLocaleDateString('en-US', { month: 'short' }) ?? ''; if (mo && mo !== month && f * high - low > 34) { const b = h('b', { text: mo }); b.style.top = `${f * high}px`; kids.push(b); low = f * high; } month = mo; } spine.replaceChildren(...kids); bead();
  }
  const day = () => { const y = wall.scrollTop + top() + 130; let x = marks[0]?.day ?? ''; for (const m of marks) if (m.y <= y) x = m.day; return x; };
  function bead() {
    if (!on) return; const x = day(); when = open ? dayName(open.day, now(), true) : found ? `${rows.length} found` : at !== 'ok' ? '' : view === 'timeline' ? (x ? dayName(x, now(), true) : '') : `${rows.length}, shuffled`; if (timeline() && x) { spine.setAttribute('aria-valuenow', String(Math.round(100 * Math.min(1, wall.scrollTop / room())))); spine.setAttribute('aria-valuetext', dayName(x, now())); } tell();
    if (!timeline() || at !== 'ok' || !list.length || open) { if (goo.has('g:bead')) goo.drop('g:bead', { x: size().W + 40, y: goo.get('g:bead')!.y }); return; } if (drag && x !== tick) { tick = x; drip(.05); }
    const { t, h: high } = track(), f = Math.min(1, wall.scrollTop / room()), W = size().W, born = !goo.has('g:bead'), el = born ? make('div', 'gbead') : goo.get('g:bead')!.el!, bw = drag ? 148 : 15; el.textContent = drag && x ? dayName(x, now(), true) : ''; goo.set('g:bead', { x: drag ? W - 26 - bw / 2 : W - 15, y: t + f * high, w: bw, h: drag ? 44 : 34, r: drag ? 22 : 7.5, el, from: born ? { x: W + 20, y: t + f * high, w: 6, h: 6 } : null, a: drag ? .9 : .7, tint: PINK, stiff: drag ? 420 : 260, damp: drag ? 30 : 24 });
  }
  const make = (tag: 'div' | 'button', cls: string): HTMLElement => { const e = h(tag, { class: `g ${cls}` }); skin.append(e); return e; };
  function lobe(id: string, o: GooSpec, gal: string, ...kids: Node[]): HTMLElement { const old = goo.get(id), el = old && !old.dying && old.el ? old.el : make('button', 'lobe'); el.replaceChildren(...kids); el.dataset.gal = gal; goo.set(id, { ...o, el, from: goo.has(id) ? null : o.from }); return el; }
  /** The two halves of one drop, nearest his thumb. */
  function bar() {
    if (open || at !== 'ok') return; const { W } = size(), y = foot() - 26; if (!list.length) { for (const k of ['g:t', 'g:r', 'g:all']) goo.drop(k, { x: W / 2, y: y + 90 }); return; }
    if (found) { for (const k of ['g:t', 'g:r']) goo.drop(k, 'g:all'); lobe('g:all', { x: W / 2, y, w: 168, h: 52, r: 26, a: .7, tint: PINK, from: { x: W / 2, y: y + 70, w: 6, h: 6 }, stiff: 190, damp: 15 }, 'all', h('b', { text: 'All pictures' })); return; }
    if (goo.has('g:all')) goo.drop('g:all', { x: W / 2, y }); const t = view === 'timeline', a = 128, b = 158, x0 = W / 2 - (a + b) / 2, from = { x: W / 2, y: y + 90, w: 6, h: 6 }, one = lobe('g:t', { x: x0 + a / 2, y, w: a + (t ? 8 : 0), h: 52, r: 26, a: t ? .95 : .05, tint: PINK, from, stiff: 190, damp: 14 }, 'timeline', h('b', { text: 'Timeline' })), two = lobe('g:r', { x: x0 + a + b / 2, y, w: b + (t ? 0 : 8), h: 52, r: 26, a: t ? .05 : .95, tint: PINK, from, stiff: 190, damp: 14 }, 'random', icon('mix'), h('b', { text: 'Randomize' }));
    one.classList.toggle('dim', !t); two.classList.toggle('dim', t); one.setAttribute('aria-pressed', String(t)); two.setAttribute('aria-pressed', String(!t));
  }

  /* ── one picture, open ── */
  function fit(g: Item) { const { W } = size(), t = top() + 14, bot = foot() - (W < 350 ? 188 : 164), high = Math.max(80, Math.min(bot - t, (W - 24) / g.ratio)), w = high * g.ratio; return { x: (W - w) / 2, y: t + (bot - t - high) / 2, w, h: high }; }
  const letGoOpen = () => { if (openUrl) URL.revokeObjectURL(openUrl); openUrl = ''; };
  function show(id: string, from?: { x: number; y: number; w: number; h: number }) {
    const g = items.get(id); if (!g) return; const t = tiles.get(id), b = fit(g), a = from ?? (t ? { x: t.r.x, y: t.r.y - wall.scrollTop, w: t.r.w, h: t.r.h } : b), was = open; unhold(); if (was) tiles.get(was.id)?.el.classList.remove('gone'); open = g; t?.el.classList.add('gone'); letGoOpen(); const mine = ++look;
    const img = h('img', { alt: g.prompt ?? '', ...(g.thumb ? { src: g.thumb } : {}) }); big.replaceChildren(img); big.classList.toggle('soft', !g.thumb); const s = big.style; s.transition = 'none'; s.width = `${b.w}px`; s.height = `${b.h}px`; s.transform = `translate(${a.x}px,${a.y}px) scale(${a.w / b.w},${a.h / b.h})`; big.classList.add('on'); void big.offsetWidth; s.transition = ''; s.transform = `translate(${b.x}px,${b.y}px)`;
    shade.classList.add('on'); wall.inert = true; spine.inert = true; spine.classList.add('off'); drip(.5); caption(g, b); const { W } = size(), y = foot() - 27;
    lobe('g:redo', { x: W / 2, y, w: 146, h: 54, r: 27, a: 1, tint: hueOf(g.provider ?? ''), from: goo.has('g:r') ? 'g:r' : { x: W / 2, y: y + 60, w: 6, h: 6 }, stiff: 180, damp: 14 }, `redo:${id}`, icon('redo'), h('b', { text: 'Redo' })).classList.add('big'); for (const k of ['g:t', 'g:r', 'g:all']) goo.drop(k, 'g:redo'); bead(); cap.focus({ preventScroll: true });
    void full(g, mine);
  }
  function caption(g: Item, b = fit(g), extra = '') { cap.replaceChildren(...(g.prompt ? [h('p', { text: g.prompt })] : []), h('small', { text: [g.label, dayName(g.day, now(), true), g.seconds !== undefined ? (g.seconds ? `${g.seconds} seconds` : 'a clip') : '', extra].filter(Boolean).join(', ') }), h('button', { class: 'sr', 'data-gal': 'step:-1', text: 'Previous picture' }), h('button', { class: 'sr', 'data-gal': 'step:1', text: 'Next picture' }), h('button', { class: 'sr', 'data-gal': 'shut', text: 'Close the picture' })); cap.style.top = `${b.y + b.h + 16}px`; cap.classList.add('on'); }
  /** The one he looks at, as his phone's screen can show it. A clip plays, without sound. */
  async function full(g: Item, mine: number) {
    const a = await d.link.send('gallery.open', { id: g.id }); if (!on || mine !== look || open !== g) return; if (!a.ok) { if (a.code === 'locked') { fine(a); return; } return caption(g, undefined, a.reason ?? 'the larger one did not come'); }
    const x = a.result as Partial<Item> & { url?: string }; Object.assign(g, { prompt: x.prompt ?? g.prompt, label: x.label ?? g.label, provider: x.provider ?? g.provider });
    try {
      const r = await fetch(String(x.url), { cache: 'no-store' }); if (!r.ok) throw new Error(); const url = URL.createObjectURL(await r.blob()); if (!on || mine !== look || open !== g) return URL.revokeObjectURL(url); openUrl = url;
      if (g.seconds !== undefined) { const v = h('video', { muted: true, loop: true, playsInline: true, controls: true, src: url, 'aria-label': g.prompt ?? 'Clip' }); v.addEventListener('loadeddata', () => { if (open === g) { big.classList.remove('soft'); big.replaceChildren(v); if (!d.calm()) void v.play().catch(() => undefined); } }, { once: true }); v.load(); }
      else { const i = h('img', { alt: g.prompt ?? '' }); i.src = url; await i.decode().catch(() => undefined); if (open === g && mine === look) { big.classList.remove('soft'); big.replaceChildren(i); } } caption(g);
    } catch { if (open === g) caption(g, undefined, 'the larger one did not come over'); }
  }
  function close(now2 = false) {
    if (!open) return; const g = open, t = () => tiles.get(g.id), b = fit(g), r = rows.find(x => x.g === g || x.g.id === g.id); open = null; look++; wall.inert = false; spine.inert = false; if (r && (r.y + r.h < wall.scrollTop + top() || r.y > wall.scrollTop + size().H - 240)) { wall.scrollTop = Math.max(0, r.y - 220); see(); }
    if (r) big.style.transform = `translate(${r.x}px,${r.y - wall.scrollTop}px) scale(${r.w / b.w},${r.h / b.h})`; t()?.el.classList.add('gone'); const done = () => { if (open) return; big.classList.remove('on'); big.replaceChildren(); letGoOpen(); t()?.el.classList.remove('gone'); }; if (now2) done(); else setTimeout(done, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 400);
    shade.classList.remove('on'); cap.classList.remove('on'); cap.replaceChildren(); if (now2) return; t()?.el.focus({ preventScroll: true }); drip(.25); bar(); goo.drop('g:redo', 'g:r'); drawSpine(); see(); tell();
  }
  function step(by: number) { const l = rows.map(r => r.g), i = l.findIndex(x => x.id === open?.id) + by; if (!open || !l[i]) return; const b = fit(l[i]!); show(l[i]!.id, { ...b, x: b.x + by * size().W }); }
  /** Back to the composer with its words, its maker, its settings and what it was made from. The Mac says whether that maker can still be used. */
  async function redo(id: string) {
    const a = await d.link.send('gallery.redo', { id }); if (!on) return; const g = items.get(id), r = a.result as Partial<Redone> | undefined;
    if (!a.ok && !(a.code === 'retired' && typeof r?.prompt === 'string')) { if (a.code === 'locked' || a.code === 'tab-not-awake') fine(a); d.say(a.reason ?? 'That could not be redone.'); return; }
    const ratio = Number(r!.ratio) || g?.ratio || 1; drip(.6); d.ripple?.(); if (a.ok && r!.note) d.say(r!.note);
    d.redo({ prompt: String(r!.prompt), ratio, ...(Array.isArray(r!.sources) ? { sources: r!.sources } : {}), ...(a.ok ? { provider: r!.provider, model: r!.model, values: r!.values, picture: { id, thumb: g?.thumb, ratio, ...(g?.seconds !== undefined ? { seconds: g.seconds } : {}) } } : { note: a.reason, video: r!.video === true }) });
  }

  /* ── press and hold: Redo buds straight out of the picture ── */
  let timer: ReturnType<typeof setTimeout> | undefined, px = 0, py = 0, moved = false, eat = false;
  function unhold() { if (!held) return; tiles.get(held)?.el.classList.remove('held'); held = null; const g = goo.get('g:pop'); goo.drop('g:pop', { x: g?.x ?? 200, y: (g?.y ?? 300) + 26 }); }
  function hold(id: string) { const t = tiles.get(id), g = items.get(id); if (!t || !g || moved) return; unhold(); held = id; eat = true; t.el.classList.add('held'); const r = t.r, { W } = size(), y0 = r.y - wall.scrollTop, y = y0 - 20 < top() + 30 ? y0 + r.h + 16 : y0 - 16, x = Math.max(70, Math.min(W - 70, r.x + r.w / 2)); lobe('g:pop', { x, y, w: 118, h: 46, r: 23, a: 1, tint: hueOf(g.provider ?? ''), from: { x, y: y0 + r.h / 2, w: 6, h: 6 }, stiff: 230, damp: 14 }, `redo:${id}`, icon('redo'), h('b', { text: 'Redo' })); drip(.6); }
  const pull = (e: PointerEvent) => { const s = spine.getBoundingClientRect(); wall.scrollTop = Math.min(1, Math.max(0, (e.clientY - s.top) / s.height)) * room(); bead(); };
  const down = (e: PointerEvent) => { px = e.clientX; py = e.clientY; moved = false; unlockBloops(); if (spine.contains(e.target as Node)) { e.preventDefault(); try { spine.setPointerCapture(e.pointerId); } catch { /* a made-up finger */ } drag = true; pull(e); drip(.4); return; } const t = (e.target as HTMLElement).closest<HTMLElement>('.tile'); clearTimeout(timer); if (t && !open) { const id = t.dataset.gal!.slice(5); timer = setTimeout(() => hold(id), 380); } };
  const mv = (e: PointerEvent) => { if (drag) return pull(e); if (Math.hypot(e.clientX - px, e.clientY - py) > 9) { moved = true; clearTimeout(timer); } };
  const rest = () => setTimeout(() => { eat = false; }, 60);
  const up = (e: PointerEvent) => { clearTimeout(timer); if (drag) { drag = false; bead(); drip(.2); return; } if (eat) { rest(); return; } if (!open) return; const dx = e.clientX - px, dy = e.clientY - py; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) { eat = true; rest(); step(dx < 0 ? 1 : -1); } else if (dy > 70) { eat = true; rest(); close(); } };
  const cancel = () => { clearTimeout(timer); if (drag) { drag = false; bead(); } eat = false; };
  const keys = (e: KeyboardEvent) => { if (open) { if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1); return; } if (e.target === spine && /^Arrow(?:Up|Down)$/.test(e.key)) { e.preventDefault(); wall.scrollTop += e.key === 'ArrowDown' ? 300 : -300; } };
  function press(gal: string) {
    const [k, ...x] = gal.split(':'), a = x.join(':'); if (k === 'open') { if (held) return unhold(); return show(a); } if (k === 'redo') { unhold(); return void redo(a); } if (k === 'step') return step(Number(a)); if (k === 'shut') return close();
    if (k === 'all') { found = null; view = 'timeline'; drip(.3); wall.scrollTop = 0; place(true); return bar(); } if (k === 'timeline') { if (view === 'timeline') { wall.scrollTo({ top: 0, behavior: 'smooth' }); return; } view = 'timeline'; drip(.35); } else if (k === 'random') { order = shuffled(list.map(g => g.id), d.random); view = 'random'; drip(.6); const g = goo.get('g:r'); if (g) goo.poke(g.x, g.y, 1); } wall.scrollTop = 0; place(true); bar();
  }
  const onClick = (e: Event) => { if (eat) return; const b = (e.target as HTMLElement).closest<HTMLElement>('[data-gal]'); if (b) press(b.dataset.gal!); else if (open && (big.contains(e.target as Node) || shade.contains(e.target as Node)) && !(e.target as HTMLElement).closest('video')) close(); else unhold(); };
  const scrolled = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; see(); bead(); if (held) unhold(); }); };
  d.host.addEventListener('pointerdown', down); addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', cancel); d.host.addEventListener('keydown', keys); d.host.addEventListener('click', onClick); wall.addEventListener('scroll', scrolled, { passive: true }); d.host.addEventListener('contextmenu', e => { if ((e.target as HTMLElement).closest('.tile,.gbig')) e.preventDefault(); });
  const ro = new ResizeObserver(() => { goo.resize(); place(); bar(); if (open) { const b = fit(open); big.style.width = `${b.w}px`; big.style.height = `${b.h}px`; big.style.transform = `translate(${b.x}px,${b.y}px)`; cap.style.top = `${b.y + b.h + 16}px`; } }); ro.observe(d.host);
  goo.calm(d.calm()); goo.day(d.day()); goo.accent(PINK, true); goo.start(); if (list.length) { place(); bar(); } tell();
  return {
    goo, load, show, close, press, state: () => ({ at, view, found, open: open?.id ?? null, held, order: listed().map(g => g.id), rows: rows.length }),
    /** Asked in his own words. True: there is something to show. */
    async find(query: string): Promise<{ ok: boolean; n: number; line: string }> { const a = await d.link.send('gallery.find', { query }); if (!on) return { ok: false, n: 0, line: '' }; if (!fine(a, true)) return { ok: false, n: 0, line: a.reason ?? 'I could not look.' }; const ids = ((a.result?.ids ?? []) as string[]).filter(id => items.has(id)); if (!ids.length) return { ok: true, n: 0, line: 'I found none like that, boss.' }; found = ids; wall.scrollTop = 0; place(true); bar(); drip(.6); return { ok: true, n: ids.length, line: ids.length === 1 ? 'One, boss.' : `${ids.length} of them, boss.` }; },
    /** His PIN, looked at by the Mac. */
    async unlock(code: string): Promise<boolean> { const a = await d.link.send('gallery.unlock', { pin: code }); if (!on) return false; if (!a.ok) { line = a.reason ?? 'That did not open it.'; pin = a.result?.pin !== false; tell(); return false; } at = 'loading'; tell(); await load(); return true; },
    look() { goo.calm(d.calm()); goo.day(d.day()); },
    destroy() { on = false; clearTimeout(timer); if (frame) cancelAnimationFrame(frame); ro.disconnect(); removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel); d.host.removeEventListener('pointerdown', down); d.host.removeEventListener('keydown', keys); d.host.removeEventListener('click', onClick); letGoOpen(); goo.destroy(); d.host.replaceChildren(); },
  };
}
export type Wall = ReturnType<typeof createGallery>;
