// ── pocket/composer.ts (v6.8.8.14 session 2, Gate A1) — Generate and Interact: one universal composer ──
//
// Ty's approved prototype (design/tia-ios-companion, studio.js; D36 to D40, D47, D48, D57 to D60) on the real contract. First there is one question: who? Everything else grows out of that
// answer, from what the Mac says that model really has (offer.ts). `layout()` is the only place that puts anything anywhere: change the state, call it, and the liquid finds
// its way. What is not the composer's: the liquid is goo.ts, a table of several is rim.ts, the line is link.ts.
//
// Four rules it keeps (the prototype's audit):
//   · before anything leaves the phone its estimate is held against his Hard Stop and this phone's day (`withinLimits`); the Mac holds it again
//   · "Kept" and "in your Gallery" are said when the Mac or iOS has said so, never before
//   · every make and ask names the contract it was made from; one that is no longer the Mac's grows the controls anew and sends nothing by itself
//   · nothing is sent by coming back to something: a quick seat, a Redo and a changed model only fill the composer
//
// v6.9 S2 (Gate A): what Generate would do now stands in the composer itself (`Text → Image`, `Image → Video` …) and is a button: it lists all five, and one tap goes there. Beside it,
// "Add image" wherever the model takes one. The question who can be asked of pictures or of video alone, or with a picture of his in hand. A Redo brings back what a thing was made
// from, and leaves both ways open: its settings, or the picture itself as the start of the next one.
//
// The composer does not climb [Ty, 27 December]: however many settings a model has, they stand in one row (`line`). What does not fit in full words is said in fewer; what does not
// fit then slides sideways under his thumb, and the ones out of sight wait as droplets on the composer's shoulder. What can be done with a picture hangs from the picture, and the
// pictures he brought stand in the line that says what it would make.
import type { PocketLink, PocketView } from './link';
import type { TiaBody } from './tiaBody';
import type { SeatSay, Work } from './state';
import type { LinkPicture } from '../utils/tai/link/protocol';
import type { Values } from '../utils/tai/link/composerMath';
import { MODE_NAME, makeMode, ratioOf, withinLimits } from '../utils/tai/link/composerMath';
import { newIntentId } from '../utils/tai/link/client';
import { bloop, createGoo, unlockBloops, type Goo, type RGB } from './goo';
import { about, cash, css, dot, h, icon, scale } from './dom';
import { letGo, readyFile, type Ready } from './camera';
import { createRim, type Rim } from './rim';
import { askable, changed, chatControls, chatModel, doer, fitAsk, fitQuick, fitValues, hueOf, isVideo, loadSeats, maker, makerControls, makers, MODES, PINK, quickSeats, quoteAsk, quoteMake, sameSeat, saveSeats, seatWords, TEAL, valueWords, type Ctl, type Kind, type Offer, type Quick, type Seat, type Table, type World } from './offer';

export interface Source { key: string; ready?: Ready; /** a picture of the Gallery */ gallery?: string; /** one that an entry of the Gallery was made from */ gallerySource?: { id: string; index: number }; url: string; ratio: number }
interface Turn { me?: string; work?: string; text?: string; meta?: string; /** a table's answer: each seat's own */ says?: SeatSay[] }
/** Under which name a table's conversation stands, beside those of single seats. */
const TABLE = 'table';
export interface ComposerState {
  phase: 'choose' | 'ring' | 'seat'; seat: Seat | null; model: Record<string, string>; values: Record<string, Values>; open: string | null; sources: Source[]; text: string; negative: boolean; /** the question who, asked of these makers alone */ only: Kind | null; /** … and of those who can start from a picture */ takes: boolean;
  /** what is under way or was made last, by its id */ work: string | null; /** a picture that is on the stage and was not made just now (Redo) */ given: LinkPicture[] | null; /** its controls are out, not what can be done with it */ tweak: boolean; sending: string | null; /** what is on its way: its id, whether Home was asked yet, and whether he pressed Stop */ out: { id: string; asked: boolean; halt: boolean } | null; /** his words, while nobody has said whether they arrived */ held: string | null; sel: number; /** why it was not sent */ why: { line: string; by?: string } | null; unknownOk: boolean;
  /** 'getting': the Mac is sending it; 'ready': here, and iOS wants one more tap; 'kept': iOS took it */ keep: 'getting' | 'ready' | 'kept' | null; /** of which picture that is said */ keepOf: string | null; table: Table | null; focus: string | null; chat: Record<string, { conversation?: string; turns: Turn[] }>; note: string | null;
}
export const freshState = (): ComposerState => ({ phase: 'choose', seat: null, model: {}, values: {}, open: null, sources: [], text: '', negative: false, only: null, takes: false, work: null, given: null, tweak: false, sending: null, out: null, held: null, sel: -1, why: null, unknownOk: false, keep: null, keepOf: null, table: null, focus: null, chat: {}, note: null });
let sourceKey = 0;
/** Each world is as he left it for as long as the app is open. */
const memory: Record<World, ComposerState> = { generate: freshState(), interact: freshState() };
export const resetComposers = (): void => { for (const w of ['generate', 'interact'] as const) { for (const s of memory[w].sources) letGo(s.ready); memory[w] = freshState(); } };
/** What the Gallery's Redo brings: its words, its maker, its settings, the pictures it was made from, and itself to look at. */
export interface Redone { provider?: string; model?: string; prompt: string; values?: Values; ratio: number; note?: string; picture?: LinkPicture; sources?: Array<Pick<Source, 'gallery' | 'gallerySource'> & { thumb?: string; ratio?: number }>; /** it was a clip */ video?: boolean }
/** It lands in Generate as if it had just been made there. Nothing is sent. Without a maker (it is gone): the words, the pictures and the question who. */
export function landRedo(r: Redone): void {
  for (const s of memory.generate.sources) letGo(s.ready); const s = memory.generate = { ...freshState(), text: r.prompt, sources: (r.sources ?? []).map(x => ({ key: `s${++sourceKey}`, ...(x.gallerySource ? { gallerySource: x.gallerySource } : { gallery: x.gallery }), url: x.thumb ?? '', ratio: x.ratio ?? 1 })) };
  if (r.provider && r.model) Object.assign(s, { phase: 'seat', seat: { provider: r.provider, model: r.model }, model: { [r.provider]: r.model }, values: { [`${r.provider}:${r.model}`]: r.values ?? {} }, given: r.picture ? [r.picture] : null, tweak: true }); else Object.assign(s, { note: r.note ?? null, only: r.video ? 'video' : null, takes: s.sources.length > 0 });
}
export interface Bud { id: string; words?: Array<Node | string>; st: string; label?: string; on?: boolean; lit?: number; tint?: RGB | null; small?: boolean; dim?: boolean; /** the same in fewer words, for a row that is too long */ brief?: Array<Node | string> }
export interface ComposerDeps {
  world: World; host: HTMLElement; link: PocketLink; view: () => PocketView; body: () => TiaBody | null; say: (line: string) => void; calm: () => boolean; day: () => boolean;
  hardStop: () => number | null | undefined; setHardStop: (usd: number | null) => void; /** to the Gallery, with this picture open */ gallery: (id: string) => void; /** the line under the world's name */ caption: (line: string) => void; /** LocAI is not awake on the Mac: its own banner says so */ asleep: (line: string) => void; share?: (f: File) => Promise<void>;
}
const LOST: Work = { id: '', text: '', done: true, ok: false, lost: true, line: 'This phone no longer knows how that ended. Look in LocAI on your Mac.' };
/** The most pictures any maker takes: before he has said who. */
const MOST = 16;
const ASK = { generate: 'Who’s making it, boss?', interact: 'Who are we asking, boss?', ring: 'Who’s at the table, boss?' };

export function createComposer(d: ComposerDeps) {
  const canvas = h('canvas', { class: 'goo', 'aria-hidden': 'true' }), skin = h('div', { class: 'skin' }), chat = h('div', { class: 'chat', role: 'log', 'aria-label': 'Conversation', tabIndex: 0 }), ask = h('p', { class: 'hers ask' }), ruler = h('div', { class: 'g lobe ruler', 'aria-hidden': 'true' }), kindBar = h('div', { class: 'kinds', role: 'group', 'aria-label': 'What to make' }), files = h('input', { type: 'file', accept: 'image/*', class: 'sr', tabIndex: -1, 'aria-hidden': 'true' }), shot = h('input', { type: 'file', accept: 'image/*', class: 'sr', tabIndex: -1, 'aria-hidden': 'true' });
  shot.setAttribute('capture', 'environment'); files.multiple = true;
  d.host.append(ask, chat, canvas, skin, files, shot); skin.append(ruler, kindBar);
  const goo: Goo = createGoo(canvas), W = d.world; let on = true, openFrom: { x: number; y: number } | null = null, pending = 0, shutTimer: ReturnType<typeof setTimeout> | undefined, seenContract = '', drawnWork = '', drawnChat = '';
  const S = () => memory[W], C = () => d.view().composer, T = () => (W === 'interact' ? S().table : null);
  const key = (s: Seat) => `${s.provider}:${s.model}`, offers = (): Offer[] => { if (W !== 'generate') return askable(C()); const s = S(); if (s.phase !== 'choose') return makers(C()); const l = makers(C(), { kind: s.only, takes: s.takes }); return l.length ? l : makers(C(), { kind: s.only }); };
  const M = () => (W === 'generate' && S().seat ? maker(C(), S().seat!) : null), Q = () => (W === 'interact' && S().seat ? chatModel(C(), S().seat!) : null);
  const values = (): Values => { const s = S(); return s.seat ? s.values[key(s.seat)] ??= {} : {}; };
  const facts = () => { const m = M(); return m ? { controls: m.controls!, quote: m.quote ?? null } : null; };
  const fitted = (): Values => { const f = facts(); return f ? fitValues(f, values(), S().sources.length) : Q() ? fitAsk(Q() as never, values()) : {}; };
  const controls = (): Ctl[] => (M() ? makerControls(M()!, fitted(), S().sources.length) : Q() ? chatControls(Q()!, C()?.words.effort as never) : []);
  /** Whose conversation is on the stage: the table's, or the seat's. */
  const talk = (): string | null => (S().table ? TABLE : S().seat?.provider ?? null), spoken = () => { const c = S().chat[talk() ?? '']; return (c?.turns ?? []).slice(-36).reduce((n, t) => n + (t.me ?? t.text ?? '').length + (t.says ?? []).reduce((k, x) => k + x.text.length, 0), 0); };
  const estimate = (): number | null => (T() ? (rim.cost().unpriced.length && !S().unknownOk ? null : rim.cost().usd) : facts() ? quoteMake(facts()!, fitted(), S().sources.length) : Q() ? quoteAsk(Q()!, fitted(), S().text.length + spoken()) : null);
  const limit = () => C()?.limits.hardStopUsd ?? { start: 1, min: .05, max: 5, step: .05 }, hardStop = (): number | null => { const v = d.hardStop(); return v === undefined ? limit().start : v; };
  const work = (): Work | null => { const id = S().work; return id ? d.view().works[id] ?? LOST : null; };
  let reading = 0;   // pictures of his that are being made ready
  const busy = () => !!S().sending || (!!S().work && !work()!.done), pics = (): LinkPicture[] => (W !== 'generate' || busy() ? [] : S().given ?? []), done = () => pics().length > 0;
  /** The stage as it is before anything is made. */
  const wipe = () => { const s = S(); if (!busy()) s.work = null; s.given = null; s.tweak = false; s.sel = -1; unkeep(); }, /** … after a setting changed. What Redo brought stays: it is there to be worked on. */ fresh = () => { if (!S().tweak) wipe(); }, unkeep = () => { const s = S(); s.keep = s.keepOf = null; keepFile = null; };
  let keepFile: File | null = null;
  const accent = (): RGB => (T() ? rim.tint() : S().seat && S().phase === 'seat' ? hueOf(S().seat!.provider) : W === 'generate' ? PINK : TEAL);
  const kinds = () => M()?.kinds ?? [], video = () => !!M() && isVideo(M()!);

  /* ── what rides on the liquid ── */
  const put = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, ...kids: Array<Node | string>): HTMLElementTagNameMap[K] => { const e = h(tag, { class: `g ${cls}` }, ...kids); skin.append(e); return e; };
  /** A shape's element: the one it has, or a new one. */
  function rides(id: string, cls: string, make: () => HTMLElement): HTMLElement { const old = goo.get(id); if (old?.el && !old.dying && old.el.dataset.c === cls) return old.el; const e = make(); e.dataset.c = cls; return e; }
  const wide = (kids: Array<Node | string>, bead: boolean) => { ruler.classList.toggle('bead', bead); ruler.replaceChildren(...kids.map(k => (typeof k === 'string' ? k : k.cloneNode(true)))); return Math.ceil(ruler.getBoundingClientRect().width); };
  const topOf = () => { const e = d.host.parentElement?.querySelector<HTMLElement>('[data-top]'); return e ? e.offsetTop + e.offsetHeight + 6 : 100; }; const area = () => { const { W: w, H } = goo.size(), kb = Number.parseFloat(document.documentElement.style.getPropertyValue('--kb')) || 0, limb = kb ? 8 : Math.max(60, Math.min(90, H * .092)); return { w, h: H, foot: H - kb - limb - 6, top: topOf() }; };

  function bodyEl(): HTMLElement {
    return rides('body', 'cz', () => {
      const t = h('textarea', { rows: 1, 'aria-label': W === 'generate' ? 'What to make' : 'Your message', enterKeyHint: 'send', maxLength: 4000, on: { input: () => { S().text = t.value; S().why = null; layout(); }, keydown: e => { const k = e as KeyboardEvent; if (k.key === 'Enter' && !k.shiftKey && !k.isComposing) { k.preventDefault(); void send(); } } } });
      const n = h('input', { class: 'neg', 'aria-label': 'Negative prompt', on: { input: () => { values().negative = n.value; } } });
      return put('div', 'cz', ...(W === 'generate' ? [h('div', { class: 'how' }, h('button', { class: 'mode', 'data-st': 'mode' }, h('b', {}), icon('down')), h('div', { class: 'atts' }), h('button', { class: 'addp', 'data-st': 'plus' }, icon('add'), h('span', {})))] : []), t, n, h('div', { class: 'crow' }, h('button', { class: 'seat', 'data-st': 'seat' }, h('i', {}), h('b', {}), icon('down')), h('button', { class: 'cost', 'data-st': 'cost' }), h('button', { class: 'rb send', 'data-st': 'send', 'aria-label': 'Send' }, icon('up'))));
    });
  }
  function holder(): string { if (T()) return 'Put a question to the room…'; if (W === 'interact') return 'Send a message…'; const n = S().sources.length; return video() ? (n ? 'Describe the motion…' : 'Describe the scene and motion…') : n ? 'Describe the edit…' : 'Describe an image…'; }
  function dress(e: HTMLElement): number {
    const s = S(), t = e.querySelector('textarea')!, n = e.querySelector<HTMLInputElement>('.neg')!, label = T() ? `${T()!.seats.length} seats` : M()?.label ?? Q()?.label ?? '', c = estimate(), send = e.querySelector<HTMLButtonElement>('.send')!, cost = e.querySelector<HTMLButtonElement>('.cost')!, seat = e.querySelector<HTMLButtonElement>('.seat')!;
    const how = e.querySelector<HTMLElement>('.how'); if (how) { const m = how.querySelector<HTMLElement>('.mode')!, a = how.querySelector<HTMLElement>('.addp')!, name = MODE_NAME[makeMode(kinds(), s.sources.length)], n = s.sources.length, max = M()?.sources?.max ?? 0; m.querySelector('b')!.textContent = name; m.setAttribute('aria-label', `${name}. Change what it does`); a.hidden = n >= max; a.classList.toggle('round', n > 0); a.querySelector('span')!.textContent = n ? '' : reading ? 'Reading it…' : 'Add image'; a.setAttribute('aria-label', n ? 'Add another picture' : 'Add a picture of yours'); }
    e.style.setProperty('--pv', css(accent())); seat.querySelector('b')!.textContent = label; seat.setAttribute('aria-label', T() ? `${label}. Who is at the table` : `${label}. Change the model or who makes it`);
    if (t.value !== s.text) t.value = s.text; t.placeholder = holder(); t.maxLength = M()?.promptMax ?? 4000;
    const words = T() ? rim.costWords() : c === null ? (W === 'interact' ? 'no price listed' : 'cost after') : about(c), over = !withinLimits(c, { hardStopUsd: hardStop(), unknownOk: s.unknownOk, day: d.view().spend }).ok; cost.textContent = words; cost.classList.toggle('over', over); cost.setAttribute('aria-label', T() ? `${words}. Every seat, before you send` : `${words}. Your limits`);
    const atts = e.querySelector<HTMLElement>('.atts'), want = s.sources.map(x => x.key).join(' '); if (atts && atts.dataset.k !== want) { atts.dataset.k = want; atts.replaceChildren(...s.sources.map((x, i) => h('button', { class: 'att', 'data-st': `un:${i}`, 'aria-label': `Remove picture ${i + 1}` }, x.url ? h('img', { src: x.url, alt: '' }) : icon('photo'), h('i', {}, icon('x'))))); }
    const neg = s.negative && controls().find(x => x.id === 'negative'); n.hidden = !neg; if (neg) { n.placeholder = neg.hold ?? 'What should not appear'; if (n.value !== String(values().negative ?? '')) n.value = String(values().negative ?? ''); }
    t.style.height = '0px'; const th = Math.min(112, Math.max(26, t.scrollHeight)); t.style.height = `${th}px`; e.classList.toggle('busy', busy()); send.disabled = busy() || reading > 0 || !s.text.trim() || d.view().line.state !== 'ready';
    return 14 + (how ? 48 : 0) + th + (neg ? 40 : 0) + 8 + 44 + 9;
  }

  /* ── the one place anything gets a position ── */
  function layout(o: { delay?: number } = {}) {
    if (!on) return; d.host.style.setProperty('--u', String(scale())); const s = S(), { w, foot, top: bar } = area(), cx = w / 2; let top: number; d.caption(T() && s.phase !== 'choose' ? rim.caption() : W === 'generate' && s.phase === 'seat' && M() ? MODE_NAME[makeMode(kinds(), s.sources.length)] : '');
    if (s.phase === 'choose' || !C()) top = choosing(w, foot); else if (s.phase === 'ring') top = rim.ring(w, foot, bar); else {
      const e = bodyEl(), bw = Math.min(w - 20, 470); e.style.width = `${bw}px`; const bh = dress(e), tint = accent(); goo.set('body', { x: cx, y: foot - bh / 2, w: bw, h: bh, r: 29, el: e, a: .25, tint, stiff: 170, damp: 17 }); top = foot - bh;
      const beads = T() ? rim.beads() : null; if (beads) top = row(beads, top, bw, cx, tint, o, /^r:/); else for (const id of goo.ids()) if (id.startsWith('r:')) goo.drop(id, { x: goo.get(id)!.x, y: top + 24 });
      if (s.open) {
        for (const id of goo.ids()) if (/^l:/.test(id)) goo.drop(id, { x: Math.min(cx + bw / 2 - 40, Math.max(cx - bw / 2 + 40, goo.get(id)!.x)), y: top + 22 });
        const p = panel(bw - 4, top - bar); if (p) { goo.set('panel', { x: cx, y: top - p.h / 2 + 9, w: bw - 4, h: p.h, r: 28, el: p.el, from: openFrom ? { ...openFrom, w: 6, h: 6 } : 'body', a: .15, tint, stiff: 210, damp: 18, xb: 34 }); top -= p.h - 9; } else s.open = null;
      }
      if (!s.open) { if (goo.has('panel')) goo.drop('panel', openFrom ? { x: openFrom.x, y: top + 10 } : 'body'); openFrom = null; top = line(buds(), top, bw, cx, tint, o); }
    }
    stage(bar, top - 14, w, o);
  }
  const lobe = (c: Ctl): Array<Node | string> => [h('span', { text: c.label }), ...(valueWords(c, fitted()) ? [h('b', { text: valueWords(c, fitted()) })] : [])];
  /** The same in fewer words, where the value says by itself what it is of. The name stays for who hears the page. */
  function brief(c: Ctl): Array<Node | string> {
    const x = fitted()[c.id] ?? c.start, v = valueWords(c, fitted()), name = h('span', { class: 'sr', text: c.label }), of = c.options.map(o => String(o.value));
    if (c.kind === 'shape') { const g = shapeOf(x); g.classList.add('tiny'); return [g, name, h('b', { text: v })]; } if (c.id === 'count') return [name, h('b', { text: `${v} ${Number(x) === 1 ? 'image' : 'images'}` })];
    if (c.id === 'effort') return [h('span', { text: 'Effort' }), h('b', { text: v })];
    if (c.kind === 'switch') return [h('span', { text: c.label }), h('b', { class: 'sr', text: v }), ...(x ? [icon('check', 'sm')] : [])];
    return c.unit || (c.id === 'resolution' && of.every(o => /\d/.test(o))) ? [name, h('b', { text: v })] : lobe(c);
  }
  function buds(): Bud[] {
    const s = S(), w = work(); if (busy()) return [{ id: 'l:busy', words: [h('i', { class: 'spin' }), h('span', { text: s.sending ?? w?.line ?? 'Thinking' }), h('b', { text: 'Stop' })], st: 'stop', lit: .7, label: 'Stop' }];
    if (T()) return rim.buds();
    if (done() && !s.tweak) { const n = pics().length; return [...(n > 1 && s.sel >= 0 ? [{ id: 'l:all', words: [h('span', { text: `All ${n}` })], st: 'all' }] : []), { id: 'l:keep', words: [h('b', { text: s.keep === 'kept' ? 'Kept' : s.keep === 'getting' ? 'Getting it…' : s.keep === 'ready' ? 'Save it now' : 'Keep' })], st: 'keep', label: s.keep === 'kept' ? 'Kept on this iPhone' : 'Keep it on this iPhone' }, { id: 'l:open', words: [h('b', { text: 'Gallery' })], st: 'open' }, { id: 'l:again', words: [h('b', { text: 'Again' })], st: 'again' }]; }
    const v = fitted(), list: Bud[] = [...controls().map((c): Bud => ({ id: `l:${c.id}`, words: lobe(c), brief: brief(c), st: `ctl:${c.id}`, on: c.kind === 'switch' && v[c.id] === true, lit: c.kind === 'switch' ? (v[c.id] ? .8 : 0) : c.kind === 'many' ? ((v[c.id] as string[]).length ? .8 : 0) : 0 }))];
    if (W === 'interact') list.unshift({ id: 'l:add', words: [icon('add'), h('b', { text: 'Someone' })], brief: [icon('add')], st: 'ring', /* first, so that it is never out of sight */ label: 'Add someone and make it a Roundtable' });
    return list;
  }
  /** Puts a row of buds on whatever is below. */
  function row(set: Bud[], top: number, bw: number, cx: number, tint: RGB, o: { delay?: number }, mine: RegExp): number {
    const here = new Set(set.map(x => x.id)), beads = mine.source === '^r:'; for (const id of goo.ids()) if (mine.test(id) && !here.has(id)) goo.drop(id, { x: goo.get(id)!.x, y: top + 24 }); if (!set.length) return top;
    const lh = 42, gap = 3, max = bw - 22, sized = set.map(x => ({ ...x, w: x.small ? 39 : Math.max(48, wide(x.words ?? [], beads)) })), rows: Array<typeof sized> = [[]]; let used = 0;
    for (const x of sized) { if (used && used + gap + x.w > max) { rows.push([]); used = 0; } rows.at(-1)!.push(x); used += (used ? gap : 0) + x.w; }
    if (rows.length === 2 && rows[1]!.length === 1 && rows[0]!.length > 2) rows[1]!.unshift(rows[0]!.pop()!); if (beads && rows.length === 2) while (rows[0]!.length > rows[1]!.length + 1) rows[1]!.unshift(rows[0]!.pop()!);
    const across = (r: typeof sized) => r.reduce((n, x) => n + x.w + gap, 0); if (!beads) rows.sort((a, b) => across(b) - across(a));   // the widest row sits on the body
    let k = 0; rows.forEach((r, i) => { let x0 = cx - (across(r) - gap) / 2; const y = top - lh / 2 + 8 - i * (lh - 6); for (const x of r) {
      const at = x0 + x.w / 2, born = !goo.has(x.id), el = rides(x.id, 'lobe', () => put('button', 'lobe')); el.replaceChildren(...(x.words ?? [])); el.dataset.st = x.st; el.className = `g lobe${x.on ? ' on' : ''}${x.small ? ' dotb' : ''}${beads ? ' bead' : ''}${x.dim ? ' dim' : ''}`; if (x.label) el.setAttribute('aria-label', x.label); else el.removeAttribute('aria-label'); if (x.on !== undefined) el.setAttribute('aria-pressed', String(x.on)); else el.removeAttribute('aria-pressed');
      goo.set(x.id, { x: at, y, w: x.w, h: lh, r: 21, el, from: born ? { x: at * .8 + cx * .2, y: top + 26, w: 6, h: 6 } : null, after: born ? (o.delay ?? 0) + k * .055 : 0, a: x.lit ?? 0, tint: x.tint ?? tint, stiff: 210, damp: 14.5, xb: 18 }); if (born) { const q = k++; drip(.25 + q * .11, ((o.delay ?? 0) + q * .055) * 1000 + 40); } x0 += x.w + gap;
    } }); return top - 34 - (rows.length - 1) * (lh - 6);
  }
  /** How far the row of settings stands slid, whose row it is, and where it may rest. */
  const slip = { x: 0, of: '', rests: [0] as number[], ids: [] as string[], left: [] as number[], max: 0 }, SHOULDER = 30;
  const rest = (x: number) => slip.rests.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a), 0);
  /** Brings one of them into view, by the shortest way. */
  function reveal(id: string) { const i = slip.ids.indexOf(id); if (i < 0) return; slip.x = Math.min(slip.max, Math.max(0, slip.left[i]! - SHOULDER)); slip.x = rest(slip.x); drip(.35); layout(); }
  /** One row of buds on the composer, however many: in full words, else in fewer, else sliding. */
  function line(set: Bud[], top: number, bw: number, cx: number, tint: RGB, o: { delay?: number }): number {
    const here = new Set(set.map(x => x.id)); for (const id of goo.ids()) if (/^l:/.test(id) && !here.has(id)) goo.drop(id, { x: Math.min(cx + bw / 2 - 40, Math.max(cx - bw / 2 + 40, goo.get(id)!.x)), y: top + 24 }); if (!set.length) return top;
    const lh = 42, gap = 3, room = bw - 22, least = (x: Bud, words?: Array<Node | string>, tight = false) => Math.max(tight ? 40 : 48, wide(words ?? x.words ?? [], false) - (tight ? 6 : 0)), sum = (l: number[]) => l.reduce((n, w) => n + w + gap, -gap);
    let said = set.map(x => x.words ?? []), ws = set.map(x => least(x)), tight = false; if (sum(ws) > room && set.some(x => x.brief)) { tight = true; said = set.map(x => x.brief ?? x.words ?? []); ws = set.map((x, i) => least(x, said[i], true)); }
    const total = sum(ws), slides = total > room + .5, L = cx - (slides ? room : total) / 2, whose = `${rim.key()}|${S().seat?.model ?? ''}|${S().phase}`; if (slip.of !== whose) { slip.of = whose; slip.x = 0; }
    slip.ids = set.map(x => x.id); slip.left = []; let at = 0; for (const w of ws) { slip.left.push(at); at += w + gap; } slip.max = slides ? total - room : 0; slip.rests = slides ? [0, ...slip.left.map(x => x - SHOULDER).filter(x => x > 0 && x < slip.max), slip.max] : [0]; if (!hand?.moved) slip.x = rest(Math.min(slip.max, slip.x));
    const from = L + (slip.x > .5 ? SHOULDER : 0), to = L + room - (slip.x < slip.max - .5 ? SHOULDER : 0), y = top - lh / 2 + 8, out = set.map((_, i) => { if (!slides) return 0; const l = L + slip.left[i]! - slip.x, spare = ws[i]! * .22; return l < from - spare ? -1 : l + ws[i]! > to + spare ? 1 : 0; });
    const lefts = out.filter(v => v < 0).length, firstRight = out.indexOf(1); let k = 0;
    set.forEach((x, i) => {
      const born = !goo.has(x.id), el = rides(x.id, 'lobe', () => put('button', 'lobe')), side = out[i]!, nth = side < 0 ? lefts - 1 - i : side > 0 ? i - firstRight : 0, d = Math.max(6, 18 - nth * 6); el.replaceChildren(...said[i]!); el.dataset.st = x.st; el.className = `g lobe${x.on ? ' on' : ''}${x.dim ? ' dim' : ''}${tight ? ' tight' : ''}${side ? ' tuck' : ''}`; el.toggleAttribute('data-pager', slides);
      if (x.label) el.setAttribute('aria-label', x.label); else el.removeAttribute('aria-label'); if (x.on !== undefined) el.setAttribute('aria-pressed', String(x.on)); else el.removeAttribute('aria-pressed');
      const mid = side ? (side < 0 ? L + SHOULDER - 13 - nth * 8 : L + room - SHOULDER + 13 + nth * 8) : L + slip.left[i]! - slip.x + ws[i]! / 2, drawn = hand?.moved ? { stiff: 620, damp: 36 } : { stiff: 210, damp: 14.5 };
      goo.set(x.id, { x: mid, y: side ? top - 6 + nth : y, w: side ? d : ws[i]!, h: side ? d : lh, r: side ? d / 2 : 21, el, from: born ? { x: mid * .8 + cx * .2, y: top + 26, w: 6, h: 6 } : null, after: born ? (o.delay ?? 0) + k * .055 : 0, a: side ? .5 : x.lit ?? 0, tint: x.tint ?? tint, ...drawn, xb: side ? 6 : 18 }); if (born) { const q = k++; drip(.25 + q * .11, ((o.delay ?? 0) + q * .055) * 1000 + 40); }
    });
    return top - 34;
  }
  /** His thumb on that row. It follows him, gives a little past its end, and comes to rest on whole ones; a movement presses nothing. */
  let hand: { id: number; x: number; from: number; at: number; last: number; v: number; moved: boolean } | null = null, onDroplet = false, slid = false;
  const press = (e: PointerEvent) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-pager]'); onDroplet = !!b?.classList.contains('tuck'); slid = false; hand = b && slip.max > 0 && e.isPrimary ? { id: e.pointerId, x: e.clientX, from: slip.x, at: e.timeStamp, last: e.clientX, v: 0, moved: false } : null; };
  const drag = (e: PointerEvent) => { if (!hand || e.pointerId !== hand.id) return; const dx = e.clientX - hand.x; if (!hand.moved && Math.abs(dx) < 7) return; if (!hand.moved) { hand.moved = true; drip(.2); } const dt = Math.max(1, e.timeStamp - hand.at); hand.v = hand.v * .4 + (e.clientX - hand.last) / dt * .6; hand.at = e.timeStamp; hand.last = e.clientX; const x = hand.from - dx; slip.x = x < 0 ? x * .3 : x > slip.max ? slip.max + (x - slip.max) * .3 : x; soon(); };
  const lift1 = (e: PointerEvent) => { const m = hand; if (!m || e.pointerId !== m.id) return; hand = null; if (!m.moved) return; slid = e.type === 'pointerup'; if (slid) setTimeout(() => { slid = false; }, 60); slip.x = rest(Math.min(slip.max, Math.max(0, slip.x - m.v * 170))); layout(); };
  const drip = (v: number, ms = 0) => { if (d.calm()) return; if (ms) setTimeout(() => { if (on) bloop(v); }, ms); else bloop(v); };
  function choosing(w: number, foot: number): number {
    const list = offers(), names = W === 'interact' && !S().only && list.length > 3 ? [...list.slice(0, 4).map(o => o.provider), 'table', ...list.slice(4).map(o => o.provider)] : list.map(o => o.provider), n = names.length, D = Math.min(108, (w - 34) / 3.55), rows = n > 6 ? [3, 3, n - 6] : n === 5 ? [3, 2] : n === 4 ? [2, 2] : n === 6 ? [3, 3] : [n], quick = S().only || S().takes ? [] : quickSeats(C(), W, loadSeats(W)), pw = quick.length ? Math.min(w - 20, 470) : 230, ph = quick.length ? 78 : 52;
    const pool = rides('body', 'pool', () => put('div', 'pool')); pool.textContent = quick.length ? '' : !C() ? (d.view().line.state === 'ready' ? 'Your Mac is saying what it has…' : 'Your Mac says what can be used') : S().takes ? 'Pick who works on it' : S().only === 'video' ? 'Pick who films it' : S().only ? 'Pick who makes it' : 'Pick one to start'; pool.style.pointerEvents = 'none';
    goo.set('body', { x: w / 2, y: foot - ph / 2, w: pw, h: ph, r: 29, el: pool, from: goo.has('body') ? null : { x: w / 2, y: foot + 90, w: 6, h: 6 }, a: .1, tint: W === 'generate' ? PINK : TEAL, stiff: 150, damp: 17 }); for (const id of goo.ids()) if (/^(?:l:|r:|panel)/.test(id) || (id.startsWith('p:') && !names.includes(id.slice(2)))) goo.drop(id, 'body');
    for (const k of [0, 1]) { const id = `q:${k}`, q = quick[k]; if (!q) { goo.drop(id, 'body'); continue; } const born = !goo.has(id), el = rides(id, 'qs', () => put('button', 'qs')), words = seatWords(C(), W, q.seat), tint = q.seat.table ? rim.PURPLE : hueOf(q.seat.provider!), qw = pw / quick.length; el.dataset.st = id; el.replaceChildren(h('small', { text: q.title }), h('b', {}, dot(tint), words.name), h('span', { text: words.line })); goo.set(id, { x: w / 2 + (k - (quick.length - 1) / 2) * qw, y: foot - ph / 2, w: qw, h: ph, r: 29, el, from: born ? 'body' : null, after: born ? .1 + k * .07 : 0, a: .9, tint, stiff: 150, damp: 17 }); }
    let i = 0, y = foot - ph - D * .43; for (const m of rows) { for (let c = 0; c < m; c++, i++) { const p = names[i]; if (!p) continue; const id = `p:${p}`, born = !goo.has(id), o = list.find(x => x.provider === p), el = rides(id, 'drop', () => put('button', 'drop')); el.dataset.st = id; el.className = 'g drop'; el.style.fontSize = `${Math.min(18, D * (p === 'table' ? .15 : .172)).toFixed(1)}px`; el.replaceChildren(h('b', { text: p === 'table' ? 'Roundtable' : o!.name }), ...(p === 'table' ? [h('small', { text: 'several at once' })] : W === 'generate' ? [h('small', { text: o!.models.some(x => x.video) ? (o!.models.some(x => !x.video) ? 'image, video' : 'video') : 'image' })] : []));
      goo.set(id, { x: w / 2 + (c - (m - 1) / 2) * (D + 6), y, w: D, h: D, r: D / 2, el, from: born ? 'body' : null, after: born ? .16 + i * .06 : 0, a: .95, tint: p === 'table' ? rim.PURPLE : hueOf(p), stiff: 120, damp: 10.5 }); if (born) drip(.1 + i * .08, 200 + i * 60); } y -= D * .93; }
    return n ? y + D * .45 : foot - ph;
  }

  /* ── the open panel ── */
  const head = (title: string, out?: string, extra?: Node | null) => h('header', {}, h('div', {}, rim.who(), h('b', { text: title })), out !== undefined ? h('output', { text: out }) : null, extra ?? null, h('button', { class: 'xb', 'data-st': 'close', 'aria-label': 'Close' }, icon('down')));
  const pick = (st: string, on2: boolean, name: string, line = '', lead: Node | null = null) => h('button', { class: 'mrow', 'data-st': st, 'aria-pressed': String(on2) }, h('b', {}, lead, name), line ? h('small', { text: line }) : null, h('i', { class: 'pick', 'aria-hidden': 'true' }));
  const note = (text?: string | null) => (text ? h('p', { class: 'pn', text }) : null);
  function shapeOf(v: unknown) { const r = ratioOf(v), s = 25; if (r === null) return h('i', { class: 'sh any', 'aria-hidden': 'true' }); const e = h('i', { class: 'sh', 'aria-hidden': 'true' }); e.style.width = `${r >= 1 ? s : Math.max(8, s * r)}px`; e.style.height = `${r >= 1 ? Math.max(8, s / r) : s}px`; return e; }
  /** One control, drawn from what the contract says of it. `st`: how its answers are named. */
  function control(c: Ctl, v: Values, w: number): Array<Node | null> {
    const x = v[c.id] ?? c.start, words = [note(c.note), note(T() ? rim.alone(c.id) : null)];
    if (c.kind === 'shape') return [head(c.label, undefined, rim.copy(c.id)), h('div', { class: `grid ${c.options.length > 9 ? 'four' : 'three'}` }, ...c.options.map(o => h('button', { class: 'opt', 'data-st': `set:${c.id}:${o.value}`, 'aria-pressed': String(o.value === x) }, shapeOf(o.value), h('b', { text: o.value === 'auto' || o.value === 'adaptive' ? 'Auto' : String(o.value) }), o.label && o.label !== String(o.value) ? h('small', { text: o.label }) : null))), ...words];
    if (c.kind === 'pick') { const name = (o: Ctl['options'][number]) => o.label ?? `${o.value}${c.unit === 's' ? ' s' : c.unit ?? ''}`, cw = (w - 36) / Math.max(1, c.options.length), long = c.options.some(o => name(o).length * 7.9 > cw), at = c.options.findIndex(o => o.value === x); const seg = h('div', { class: 'seg', vars: { '--n': c.options.length, '--i': Math.max(0, at) } }, h('i', { 'aria-hidden': 'true' }), ...c.options.map(o => h('button', { 'data-st': `set:${c.id}:${o.value}`, 'aria-pressed': String(o.value === x) }, name(o)))); seg.style.fontSize = `${Math.min(15, cw * .24).toFixed(1)}px`; return [head(c.label, undefined, rim.copy(c.id)), long ? h('div', { class: 'mods' }, ...c.options.map(o => pick(`set:${c.id}:${o.value}`, o.value === x, name(o)))) : seg, ...words]; }
    if (c.kind === 'many') return [head(c.label, undefined, rim.copy(c.id)), h('div', { class: 'mods' }, ...c.options.map(o => h('button', { class: 'mrow', role: 'switch', 'data-st': `many:${c.id}:${o.value}`, 'aria-checked': String((x as string[]).includes(String(o.value))) }, h('b', { text: o.label ?? String(o.value) }), h('small', { text: c.blurbs?.[String(o.value)] ?? '' }), h('span', { class: `sw ${(x as string[]).includes(String(o.value)) ? 'on' : ''}`, 'aria-hidden': 'true' })))), ...words];
    if (c.kind === 'switch') return [head(c.label, undefined, rim.copy(c.id)), h('button', { class: 'mrow', role: 'switch', 'data-st': `flip:${c.id}`, 'aria-checked': String(x === true) }, h('b', { text: x ? 'On' : 'Off' }), h('span', { class: `sw ${x ? 'on' : ''}`, 'aria-hidden': 'true' })), ...words];
    const mid = c.start ?? ((c.min! + c.max!) / 2), out = h('output', { text: x === null ? c.none! : valueWords(c, v) }), r = h('input', { type: 'range', class: `rng${x === null ? ' none0' : ''}`, 'aria-label': c.label }); r.min = String(c.min); r.max = String(c.max); r.step = String(c.step ?? 1); r.value = String(x ?? mid); const fill = () => r.style.setProperty('--f', String((Number(r.value) - c.min!) / (c.max! - c.min!))); fill();
    r.addEventListener('input', () => { put1(c.id, Number(r.value)); fill(); r.classList.remove('none0'); const cell = r.closest('.in')?.querySelector('output'); if (cell) cell.textContent = valueWords(c, { [c.id]: Number(r.value) }); soon(); }); r.addEventListener('change', () => { if (!T()) shut(900); });
    const top = head(c.label, '', rim.copy(c.id)); top.querySelector('output')!.replaceWith(out);
    return [top, r, h('div', { class: 'ends' }, ...(c.ends ?? [`${c.min}${c.unit ? ` ${c.unit}` : ''}`, `${c.max}${c.unit ? ` ${c.unit}` : ''}`]).map(t => h('span', { text: t }))), c.none ? h('button', { class: 'mrow nul', role: 'switch', 'data-st': `none:${c.id}`, 'aria-checked': String(x === null) }, h('b', { text: `Leave it to the model (${c.none.toLowerCase()})` }), h('span', { class: `sw ${x === null ? 'on' : ''}`, 'aria-hidden': 'true' })) : null, ...words];
  }
  let shownPanel = '';
  function panel(w: number, room: number): { el: HTMLElement; h: number } | null {
    const s = S(), id = s.open!, v = T() ? rim.values() : fitted(), c = (T() ? rim.controls() : controls()).find(x => x.id === id), mine = `${rim.key()}|${id}`; let kids: Array<Node | null> | null;
    if (id === 'seat' && !T()) { const o = offers().find(x => x.provider === s.seat!.provider), im = o?.models.filter(m => !m.video) ?? [], vi = o?.models.filter(m => m.video) ?? [], one = (m: Offer['models'][number]) => pick(`model:${m.id}`, m.id === s.seat!.model, m.label, m.line); kids = [head(o?.name ?? ''), h('div', { class: 'mods' }, ...(W === 'generate' && im.length && vi.length ? [h('h4', { text: 'Pictures' }), ...im.map(one), h('h4', { text: 'Video' }), ...vi.map(one)] : (o?.models ?? []).map(one))), h('div', { class: 'swaprow' }, h('button', { class: 'swap', 'data-st': 'swap', text: 'Someone else' }), pinned())]; }
    else if (id === 'mode' && W === 'generate' && s.seat) { const now = makeMode(kinds(), s.sources.length), who = offers().find(o => o.provider === s.seat!.provider)?.name ?? ''; kids = [head('What to make'), h('div', { class: 'mods' }, ...MODES.map(x => { const m = doer(C(), s.seat!, x); return pick(`mode:${x.mode}`, x.mode === now, MODE_NAME[x.mode], m ? `${x.line}. ${m.label}` : `${x.line}. Not ${who}: you pick who`); }))]; }
    else if (id === 'plus') { const m = M()?.sources?.max ?? 0; kids = [head('Bring a picture in'), h('div', { class: 'grid two' }, h('button', { class: 'opt', 'data-st': 'shoot' }, icon('cam'), h('b', { text: 'Take a picture' })), h('button', { class: 'opt', 'data-st': 'library' }, icon('photo'), h('b', { text: 'Photo library' }))), note(m ? `${M()!.label} takes ${m === 1 ? 'one' : `up to ${m}`}. Where it was taken is left out before it leaves this phone.` : `${M()?.label ?? 'This one'} takes no picture. Choose another model to use one.`)]; }
    else if (id === 'cost') kids = limits();
    else if (id === 'why') { const y = s.why; if (!y) return null; kids = [head(y.by === 'stopped' ? 'Stopped' : y.by === 'failed' ? 'Not finished' : 'Not sent'), h('p', { class: 'pn big', role: 'alert', text: y.line }), ...(y.by === 'no-price' ? [h('button', { class: 'swap wide', 'data-st': 'unknown', text: 'Allow it without a price' })] : y.by === 'hard-stop' ? [h('button', { class: 'swap wide', 'data-st': 'cost', text: 'Change my Hard Stop' })] : y.by === 'no-picture' ? [h('button', { class: 'swap wide', 'data-st': 'plus', text: 'Add image' })] : y.by === 'retired' || y.by === 'no-key' ? [h('button', { class: 'swap wide', 'data-st': 'swap', text: 'Someone else' })] : [])]; }
    else kids = c ? control(c, v, w) : T() ? rim.panel(id, head, pick, note) : null;
    if (!kids) return null;
    const e = rides('panel', 'panel', () => put('div', 'panel', h('div', { class: 'in' }))), inn = e.firstElementChild as HTMLElement; e.style.width = `${w}px`; e.setAttribute('role', 'group'); e.setAttribute('aria-label', kids[0] instanceof HTMLElement ? kids[0].querySelector('b')?.textContent ?? '' : '');
    // What he is moving with his finger is never rebuilt under it; everything else is drawn anew, and keeps its place and its focus.
    const held = shownPanel === mine && inn.querySelector('input[type=range]:active, textarea:focus'); if (!held) { const y = inn.querySelector('.mods')?.scrollTop ?? 0, f = shownPanel === mine ? (document.activeElement as HTMLElement | null)?.dataset?.st : null; inn.replaceChildren(...kids.filter((k): k is Node => !!k)); const m = inn.querySelector('.mods'); if (m && shownPanel === mine) m.scrollTop = y; if (f) inn.querySelector<HTMLElement>(`[data-st="${CSS.escape(f)}"]`)?.focus({ preventScroll: true }); } shownPanel = mine;
    inn.style.maxHeight = ''; const tall = Math.min(inn.scrollHeight, Math.max(170, Math.min(goo.size().H * (id === 'table' ? .68 : .56), room - 6))); inn.style.maxHeight = `${tall}px`; return { el: e, h: tall };
  }
  function limits(): Array<Node | null> {
    const L = limit(), v = hardStop(), day = d.view().spend, r = h('input', { type: 'range', class: `rng${v === null ? ' none0' : ''}`, 'aria-label': 'Hard Stop' }), out = h('output', { text: v === null ? 'Off' : cash(v) }), top = head('Hard Stop', ''); top.querySelector('output')!.replaceWith(out); r.min = String(L.min); r.max = String(L.max); r.step = String(L.step); r.value = String(v ?? L.start); const fill = () => r.style.setProperty('--f', String((Number(r.value) - L.min) / (L.max - L.min))); fill();
    r.addEventListener('input', () => { d.setHardStop(Number(r.value)); fill(); r.classList.remove('none0'); out.textContent = cash(Number(r.value)); S().why = null; soon(); });
    return [top, r, h('div', { class: 'ends' }, h('span', { text: cash(L.min) }), h('span', { text: cash(L.max) })), h('button', { class: 'mrow nul', role: 'switch', 'data-st': 'nostop', 'aria-checked': String(v === null) }, h('b', { text: 'No Hard Stop' }), h('span', { class: `sw ${v === null ? 'on' : ''}`, 'aria-hidden': 'true' })), note('Nothing that is estimated above this leaves the phone, and your Mac holds it to the same.'), note(day ? (day.capUsd ? `Today this iPhone has used ${cash(day.spentUsd)}${day.heldUsd ? `, with ${cash(day.heldUsd)} held,` : ''} of its ${cash(day.capUsd)}.` : `Today this iPhone has used ${cash(day.spentUsd)}. Your Mac sets it no daily limit.`) : null)];
  }
  const nowSeat = (): Quick => (T() ? { table: T()! } : { ...S().seat!, values: Object.fromEntries(Object.entries(fitted()).filter(([k]) => changed(controls(), fitted()).includes(k))) });
  const pinned = () => { const isPin = sameSeat(loadSeats(W).pin, nowSeat()); return h('button', { class: 'swap', 'data-st': 'pin', 'aria-pressed': String(isPin) }, icon('keep'), isPin ? 'Pinned' : 'Pin it'); };
  const remember = () => { const q = nowSeat(), s = loadSeats(W); saveSeats(W, { ...s, log: [q, ...s.log.filter(x => !sameSeat(x, q))].slice(0, 3) }); };

  /* ── the stage: a chat, or frames that divide like cells ── */
  function stage(top: number, bot: number, w: number, o: { delay?: number }) {
    const s = S(), choosingNow = s.phase === 'choose' || !C(); ask.classList.toggle('on', choosingNow || (s.phase === 'ring' && bot - top > 84)); ask.textContent = s.note && choosingNow ? s.note : ASK[s.phase === 'ring' ? 'ring' : W]; ask.style.top = `${Math.max(top + 6, Math.min(top + 40, bot - (W === 'generate' ? 150 : 90)))}px`; kindsBar(choosingNow && !!C());
    chat.classList.toggle('on', W === 'interact' && s.phase === 'seat'); if (W === 'interact') { chat.style.top = `${top}px`; chat.style.height = `${Math.max(40, bot - top + 8)}px`; drawChat(); }
    if (W !== 'generate' || s.phase !== 'seat' || !M()) { for (const id of goo.ids()) if (/^c\d|^time|^a:/.test(id)) goo.drop(id, 'body'); return; }
    const shots = pics(), v = fitted(), planned = video() ? 1 : Math.max(1, Number(v.count) || 1), all = shots.length || planned, n = s.sel >= 0 && shots.length ? 1 : all, clip = shots.length ? Number(shots[0]!.seconds) || 0 : video() ? Number(v.duration) || 0 : 0, takes = shots.length > 0 && shots[0]!.seconds === undefined && !s.open && bot - top > 170, foot = clip ? 40 : takes ? 54 : 0, r = shots.length ? shots[Math.max(0, s.sel)]!.ratio ?? 1 : video() && s.sources[0] ? s.sources[0].ratio : ratioOf(v.shape) ?? s.sources[0]?.ratio ?? 1, soft = !shots.length && ratioOf(v.shape) === null && !s.sources.length;
    const fw = w - 36, fh = Math.max(60, bot - top - 8 - foot); let best = { s: 0, c: 1, R: 1, cw: 1 }; for (let c = 1; c <= n; c++) { const R = Math.ceil(n / c), cw = Math.min((fw - 13 * (c - 1)) / c, (fh - 13 * (R - 1)) / R * r), a = cw * cw / r; if (a > best.s + 1) best = { s: a, c, R, cw }; }
    const ch = best.cw / r, y0 = top + 4 + (fh - (best.R * ch + 13 * (best.R - 1))) / 2, have = goo.ids().filter(x => /^c\d/.test(x)).length;
    for (let i = 0; i < Math.max(all, have); i++) {
      const id = `c${i}`, shown = s.sel >= 0 && shots.length ? i === s.sel : i < all; if (!shown) { goo.merge(id, `c${s.sel >= 0 ? s.sel : Math.floor(i / 2)}`); continue; }
      const k = s.sel >= 0 && shots.length ? 0 : i, rowN = Math.floor(k / best.c), inRow = Math.min(best.c, n - rowN * best.c), born = !goo.has(id), el = rides(id, 'cell', () => put('button', 'cell', h('img', { alt: '', decoding: 'async' }))), img = el.firstElementChild as HTMLImageElement, p = shots[i], src = p?.thumb ?? (!shots.length && s.sources.length && (video() || s.sources.length === 1) ? s.sources[0]!.url : ''); el.dataset.st = `cell:${i}`; el.setAttribute('aria-label', p ? `Picture ${i + 1} of ${shots.length}: ${s.text.slice(0, 80) || 'made now'}` : `Frame ${i + 1}, still empty`); el.tabIndex = p ? 0 : -1;
      if (src && img.getAttribute('src') !== src) img.src = src; else if (!src) img.removeAttribute('src'); el.classList.toggle('made', !!p); el.classList.toggle('before', !p && !!src); el.classList.toggle('grow', busy());
      goo.set(id, { g: 1, x: w / 2 + (k % best.c - (inRow - 1) / 2) * (best.cw + 13), y: y0 + ch / 2 + rowN * (ch + 13), w: best.cw, h: ch, r: soft ? Math.min(best.cw, ch) * .42 : Math.min(24, best.cw * .14), el, keep: true, split: born && i > 0, from: born ? (i > 0 && goo.has(`c${Math.floor(i / 2)}`) ? `c${Math.floor(i / 2)}` : { x: w / 2, y: bot + 30, w: 6, h: 6 }) : null, after: born && !i ? (o.delay ?? 0) + .1 : 0, stiff: 130, damp: 14 });
    }
    /* What stands here can be the start of the next one: made just now or brought by a Redo alike. It hangs from the picture it is about. A clip gives none: a maker takes a still. */
    if (takes) { const set = [['a:move', 'move', 'Make it move'], ['a:edit', 'edit', 'Change it']] as const, ws = set.map(x => wide([h('b', { text: x[2] })], false)), all2 = ws[0]! + ws[1]! + 6; let x0 = w / 2 - all2 / 2; const y = y0 + best.R * ch + 13 * (best.R - 1) + 30; set.forEach(([id, st, name], i) => { const el = rides(id, 'take', () => put('button', 'take', h('b', { text: name }))); el.dataset.st = st; goo.set(id, { g: 1, x: x0 + ws[i]! / 2, y, w: ws[i]!, h: 42, r: 21, el, from: goo.has(id) ? null : { x: x0 + ws[i]! / 2, y: y - 40, w: 6, h: 6 }, after: goo.has(id) ? 0 : .18 + i * .08, stiff: 190, damp: 14.5 }); x0 += ws[i]! + 6; }); } else for (const id of ['a:move', 'a:edit']) if (goo.has(id)) goo.drop(id, 'c0');
    if (clip) { const el = rides('time', 'time', () => put('div', 'time')); el.textContent = `${clip} s`; goo.set('time', { g: 1, x: w / 2, y: y0 + ch + 22, w: Math.max(74, Math.min(fw, best.cw) * Math.min(1, .3 + clip / 20)), h: 26, r: 13, el, from: goo.has('time') ? null : { x: w / 2, y: y0 + ch - 10, w: 6, h: 6 }, after: .15, stiff: 170, damp: 15 }); } else if (goo.has('time')) goo.drop('time', 'c0');
  }
  /** Of what he wants to make: pictures, video, or something that starts from a picture of his. */
  function kindsBar(on2: boolean) {
    const s = S(), show = on2 && W === 'generate'; kindBar.classList.toggle('on', show); kindBar.inert = !show; if (!show) return; const mark = `${s.only}|${s.takes}|${s.sources.map(x => x.key).join(' ')}`; kindBar.style.top = `${ask.offsetTop + ask.offsetHeight + 12}px`; if (kindBar.dataset.k === mark) return; kindBar.dataset.k = mark;
    const one = (st: string, on3: boolean, ...kids: Array<Node | string>) => h('button', { class: 'kind', 'data-st': st, 'aria-pressed': String(on3) }, ...kids), first = s.sources[0];
    kindBar.replaceChildren(one('kind:image', s.only === 'image', 'Pictures'), one('kind:video', s.only === 'video', 'Video'), first ? h('button', { class: 'kind', 'data-st': 'drop', 'aria-pressed': 'true', 'aria-label': 'Go on without your picture' }, first.url ? h('img', { src: first.url, alt: '' }) : icon('photo'), s.sources.length > 1 ? `${s.sources.length} pictures` : 'Your picture', icon('x')) : h('button', { class: 'kind', 'data-st': 'library' }, icon('photo'), 'From a photo'));
  }
  const endOf = (w: Work) => [w.label, w.stopped ? 'Stopped' : w.line ?? '', w.spentUsd === null ? 'cost not known' : w.spentUsd ? cash(w.spentUsd) : ''].filter(Boolean).join(' · ');
  /** What is over comes out of the works into the stage or the conversation, where it stays. */
  function settle() {
    const s = S(), works = d.view().works;
    if (W === 'interact') for (const c of Object.values(s.chat)) for (const t of c.turns) { const w = t.work ? works[t.work] : undefined; if (w?.done && t.text === undefined) { t.text = w.text; t.says = w.turns; t.meta = endOf(w); if (w.conversation) c.conversation ??= w.conversation; } }
    const w = work(); if (!s.work || !w?.done) return; s.work = null;
    if (W === 'interact') { if (s.held !== null && w.ok && s.text.trim() === s.held) s.text = ''; s.held = null; return; }
    if (w.ok && w.pictures?.length) { s.given = w.pictures; s.tweak = false; s.sel = -1; drip(.6); d.body()?.ripple(); } else refuse(w.line ?? 'It was not made.', w.stopped ? 'stopped' : 'failed');
  }
  /** One seat's turn: its colour, its name, its words, what it cost or why it said nothing. */
  function seatSay(x: SeatSay, para: (t: string) => HTMLElement[]): HTMLElement {
    const meta = [x.status === 'skipped' ? `Not asked${x.line ? `. ${x.line}` : ''}` : x.line ?? '', x.status && x.status !== 'skipped' ? (x.spentUsd === null || x.spentUsd === undefined ? 'cost not known' : x.spentUsd ? cash(x.spentUsd) : '') : ''].filter(Boolean).join(' · ');
    return h('section', { class: `say${x.status ? '' : ' now'}`, 'data-seat': x.speaker, 'aria-label': `${x.label ?? x.speaker}${x.status ? '' : ', still answering'}` }, h('header', {}, dot(hueOf(x.speaker)), h('b', { text: x.label ?? x.speaker }), x.model ? h('small', { text: x.model }) : null), ...(x.text.trim() ? para(x.text) : x.status ? [] : [h('p', { class: 'soft', text: '…' })]), meta ? h('span', { class: 'meta', text: meta }) : null);
  }
  function drawChat() {
    const s = S(), p = talk(), c = p ? s.chat[p] : null, view = d.view(), mark = JSON.stringify([p, T()?.seats, c?.turns.map(t => [t.me, t.text, t.meta, t.work && [view.works[t.work]?.text.length, view.works[t.work]?.done, view.works[t.work]?.unsure, view.works[t.work]?.note, view.works[t.work]?.turns?.map(x => [x.text.length, x.status])]])]); if (mark === drawnChat) return; drawnChat = mark;
    const stuck = chat.scrollHeight - chat.scrollTop - chat.clientHeight < 80, para = (t: string) => t.split(/\n{2,}/).map(x => h('p', { text: x }));
    chat.replaceChildren(...(c?.turns.length ? c.turns.map(t => { if (t.me !== undefined) return h('div', { class: 'me', text: t.me }); const w = t.work && t.text === undefined ? view.works[t.work] ?? LOST : undefined, text = w?.text || t.text || '', meta = t.meta ?? (w?.done ? endOf(w) : w?.unsure ? w.line : w?.note ?? ''); const says = w?.turns ?? t.says;
      if (says?.length) return h('div', { class: `them table${w && !w.done ? ' writing' : ''}` }, ...says.map(x => seatSay(x, para)), meta ? h('span', { class: 'meta', text: meta }) : null);
      return h('div', { class: `them${w && !w.done ? ' writing' : ''}` }, ...(text ? para(text) : [h('p', { class: 'soft', text: w?.done ? '' : '…' })]), meta ? h('span', { class: 'meta', text: meta }) : null); }) : [h('p', { class: 'none', text: T() ? rim.empty() : `Nothing asked here yet. What you ask is kept in Interact on your Mac.` })]));
    if (stuck) chat.scrollTop = chat.scrollHeight;
  }

  /* ── sending ── */
  async function send(): Promise<void> {
    const s = S(), text = s.text.trim(); if (busy() || reading || s.phase !== 'seat' || !text || d.view().line.state !== 'ready') return; unlockBloops(); clearTimeout(shutTimer); s.open = null; s.why = null; unkeep(); s.sel = -1;
    const contract = C()!, usd = estimate(), held = withinLimits(usd, { hardStopUsd: T() ? rim.hardStop() : hardStop(), unknownOk: s.unknownOk, day: d.view().spend }); if (!held.ok) return refuse(held.reason, held.by);
    if (M()?.sources?.needs && !s.sources.length) return refuse(`${M()!.label} starts from a picture. Add one first.`, 'no-picture');
    if (!d.view().chrome.awake) return refuse(d.view().chrome.why ?? 'LocAI tab isn’t awake on your Mac', 'tab-not-awake');
    const id = newIntentId(), base = { hardStopUsd: T() ? rim.hardStop() ?? undefined : hardStop() ?? undefined, ...(s.unknownOk ? { unknownOk: true } : {}) }, out: NonNullable<ComposerState['out']> = { id, asked: false, halt: false }; s.out = out; s.unknownOk = false;   // his yes to a thing without a price was for this one
    (document.activeElement as HTMLElement | null)?.blur?.(); s.sending = W === 'generate' ? (s.sources.some(x => x.ready) ? 'Sending your picture' : 'Asking your Mac') : 'Asking your Mac'; layout(); d.body()?.ripple();
    const b = goo.get('body'); if (b) goo.poke(b.x + b.w / 2 - 31, b.y + b.h / 2 - 31, .8); drip(.7);
    let a: { ok: boolean; code?: string; reason?: string; result?: Record<string, unknown> };
    if (W === 'interact') {
      const seat = s.seat!, c = s.chat[talk()!] ??= { turns: [] }, on3 = c.conversation ? { conversation: c.conversation } : {}; c.turns.push({ me: text }, { work: id });
      out.asked = true; a = await d.link.begin('ask', T() ? { surface: 'roundtable', contract: contract.contract, request: { text, ...rim.request(), ...on3, ...base } } : { surface: 'interact', contract: contract.contract, request: { ...seat, text, values: fitted() as never, ...on3, ...base } }, id);
      if (!a.ok && !unsure(a.code)) c.turns = c.turns.filter(t => t.work !== id).slice(0, -1); else if (typeof a.result?.conversation === 'string') c.conversation = a.result.conversation;
    } else {
      const sources: Array<Record<string, unknown>> = []; for (const x of [...s.sources]) { if (x.gallery) { sources.push({ gallery: x.gallery }); continue; } if (x.gallerySource) { sources.push({ gallerySource: x.gallerySource }); continue; } const g = await d.link.give(x.ready!, 'composer'); if (out.halt) return refuse('Nothing was sent.', 'stopped'); if (!g.ok) return refuse(g.reason, g.code); sources.push({ picture: g.picture! }); }
      out.asked = true; a = await d.link.begin('make', { contract: contract.contract, request: { ...s.seat!, prompt: text, values: fitted() as never, sources, ...base } }, id);
    }
    s.sending = null; s.out = null; if (S() !== s) return; if (!a.ok && !unsure(a.code)) return refuse(a.reason ?? 'Your Mac did not take it.', out.halt ? 'stopped' : a.code);
    // Nobody said whether it began: then it stands as under way until Home says what became of it, and nothing is sent a second time.
    if (a.ok) remember(); s.work = id; s.given = null; s.tweak = false; if (W === 'interact') { if (a.ok) s.text = ''; else s.held = text; } settle(); layout();
  }
  const unsure = (code?: string) => code === 'failed' || code === 'interrupted';
  /** Not sent: the words why, where he can do something about it. Nothing he wrote is lost. */
  function refuse(line: string, by?: string) { const s = S(); s.sending = null; s.out = null; if (by === 'tab-not-awake') { d.asleep(line); return layout(); } s.why = { line: by === 'stale' ? 'Your Mac’s models or prices changed, so the controls grew again from what it has now. Look, then press send.' : line, by }; openFrom = null; s.open = 'why'; drip(.2); layout(); }
  async function stop() {
    const s = S(), w = work(); if (s.out) { if (s.out.halt) return; s.out.halt = true; s.sending = 'Stopping'; layout(); if (s.out.asked) await d.link.halt(s.out.id); return; }   // on its way: `send` sees it before the next step, and Home before it begins
    if (!s.work || !w || w.done) return; const a = await d.link.halt(s.work); if (!a.ok) d.say(a.reason ?? 'That could not be stopped.');
  }
  /** The original, from the Mac to iOS. "Kept" only once iOS has said that it took it. */
  async function keep() {
    const s = S(), p = pics()[Math.max(0, s.sel)]; if (!p || (s.keepOf === p.id && (s.keep === 'getting' || s.keep === 'kept'))) return; const mine = p.id, still = () => S() === s && s.keepOf === mine;
    try {
      if (keepFile && still()) { await (d.share ?? shareFile)(keepFile); if (still()) { s.keep = 'kept'; keepFile = null; } return layout(); } keepFile = null; s.keepOf = mine; s.keep = 'getting'; layout();
      const a = await d.link.send('gallery.open', { id: p.id, full: true }); if (!a.ok || typeof a.result?.url !== 'string') throw new Error(a.reason ?? 'Your Mac did not give it.');
      if (!still()) return; const r = await fetch(a.result.url, { cache: 'no-store' }); if (!r.ok) throw new Error('The picture did not come over.'); const b = await r.blob(), f = new File([b], String(a.result.name ?? 'picture.png'), { type: b.type });
      if (!still()) return;   // he went on to another picture
      keepFile = f; await (d.share ?? shareFile)(f); if (!still()) return; s.keep = 'kept'; keepFile = null; if (a.result.whole === false) d.say('Kept, as a smaller copy.');
    } catch (e) {
      // iOS opens its sheet only right after a tap. It took longer than that: the picture is here, and one more tap opens it.
      if (!still()) return; if (keepFile && (e as Error)?.name === 'NotAllowedError') { s.keep = 'ready'; return layout(); } unkeep(); if ((e as Error)?.name !== 'AbortError') d.say(String((e as Error)?.message ?? e)); } layout();
  }

  /* ── choosing ── */
  const put1 = (id: string, v: Values[string]) => { if (T()) rim.put(id, v); else { values()[id] = v; if (done()) fresh(); } S().why = null; S().unknownOk = false; };
  const soon = () => { if (!pending) pending = requestAnimationFrame(() => { pending = 0; layout(); }); };
  const shut = (ms = 0) => { clearTimeout(shutTimer); shutTimer = setTimeout(() => { if (on && S().open) { S().open = null; drip(.2); layout(); } }, ms); };
  function open(id: string, from?: string) { clearTimeout(shutTimer); const s = S(); if (s.open === id) { s.open = null; return layout(); } const g = from ? goo.get(from) : undefined; openFrom = s.open && goo.has('panel') ? null : g ? { x: g.x, y: g.y } : null; s.open = id; drip(.45); if (openFrom) goo.poke(openFrom.x, openFrom.y, .6); layout(); }
  function sit(p: string) {
    const s = S(), o = offers().find(x => x.provider === p); if (!o) return; const g = goo.get(`p:${p}`), was = s.model[p], m = o.models.find(x => x.id === was) ?? o.models.find(x => x.id === o.start) ?? o.models[0], asked = s.takes; if (!m) return;   // `o` holds only what he asked for (`only`, `takes`)
    s.unknownOk = false; s.seat = { provider: p, model: m.id }; s.model[p] = m.id; s.phase = 'seat'; s.only = null; s.takes = false; s.note = null; s.table = null; s.open = asked && !s.sources.length ? 'plus' : null; openFrom = null; if (W === 'generate') trim(); if (g) goo.poke(g.x, g.y, 1.2); drip(.6); for (const id of goo.ids()) if (/^[pq]:/.test(id)) goo.drop(id, 'body', id === `p:${p}` ? .12 : .04); goo.accent(hueOf(p)); d.body()?.ripple(); layout({ delay: .34 });
  }
  function choose(only: Kind | null = null, takes = false) { const s = S(); s.phase = 'choose'; s.open = null; s.table = null; s.focus = null; s.only = only; s.takes = takes || (W === 'generate' && s.sources.length > 0); wipe(); for (const id of goo.ids()) if (/^c\d|^time|^a:/.test(id)) goo.drop(id, 'body'); drip(.3); goo.accent(W === 'generate' ? PINK : TEAL); layout(); }
  function quick(k: number) { const q = fitQuick(C(), W, quickSeats(C(), W, loadSeats(W))[k]?.seat ?? null); if (!q) return; if (q.table) return rim.recall(q.table); const s = S(); s.model[q.provider!] = q.model!; s.values[`${q.provider}:${q.model}`] = { ...q.values }; sit(q.provider!); }
  /** No more pictures than the model takes. */
  function trim() { const s = S(), max = M()?.sources?.max ?? 0; if (s.sources.length <= max) return; for (const x of s.sources.splice(max)) letGo(x.ready); d.say(max ? `It takes ${max === 1 ? 'one picture' : `${max} pictures`}, so the rest were left out.` : 'It takes no picture, so yours was left out.'); }
  /** To one of the five things Generate does: with a model of the same maker if it has one, else he says who. */
  function become(mode: string) {
    const s = S(), x = MODES.find(m => m.mode === mode); if (!x || !s.seat) return; if (!x.pictures && s.sources.length) { for (const p of s.sources.splice(0)) letGo(p.ready); d.say('Your picture was taken out.'); } else if (x.pictures === 1 && s.sources.length > 1) { for (const p of s.sources.splice(1)) letGo(p.ready); d.say('It starts from one picture, so the others were left out.'); }
    const m = doer(C(), s.seat, x); s.why = null; s.unknownOk = false; if (!m) { s.note = `Who does ${MODE_NAME[x.mode]}, boss?`; return choose(x.kind, x.pictures > 0); }
    s.seat = { provider: m.provider, model: m.model }; s.model[m.provider] = m.model; trim(); fresh(); drip(.5); openFrom = null; s.open = s.sources.length < x.pictures ? 'plus' : null; layout({ delay: .12 });
  }
  /** His pictures are read one after another, and he can go on meanwhile: each is held to what is chosen when it is ready. Nothing is sent before all of them are. */
  async function add(list: FileList | null) {
    const s = S(), now = [...(list ?? [])], max = () => (s.phase === 'choose' ? MOST : M()?.sources?.max ?? 0), full = () => { const n = max(); d.say(n ? `${s.phase === 'choose' ? 'LocAI' : M()!.label} takes at most ${n}.` : `${M()?.label ?? 'This one'} takes no picture.`); }; if (!now.length) return;
    s.open = null; s.why = null; s.unknownOk = false; reading++; layout();
    try { for (const f of now) { if (s.sources.length >= max()) { full(); break; } try { const r = await readyFile(f); if (S() !== s || !on) { letGo(r); return; } if (s.sources.length >= max()) { letGo(r); full(); break; } s.sources.push({ key: `s${++sourceKey}`, ready: r, url: r.url, ratio: r.width / r.height }); layout(); } catch (e) { d.say(String((e as Error)?.message ?? e)); } } } finally { reading--; }
    if (s.phase === 'choose') { s.takes = s.sources.length > 0; if (s.takes) s.note = `Who should work on ${s.sources.length > 1 ? 'them' : 'it'}, boss?`; } fresh(); drip(.6); layout();
  }
  function lift(kind: 'move' | 'edit') {
    const s = S(), p = pics()[Math.max(0, s.sel)]; if (!p) return; for (const x of s.sources) letGo(x.ready); s.sources = [{ key: `s${++sourceKey}`, gallery: p.id, url: p.thumb ?? '', ratio: p.ratio ?? 1 }]; if (!s.tweak) s.text = ''; /* what Redo brought, or he wrote over it, stays */ s.why = null; s.unknownOk = false; wipe(); drip(.65);
    const v = doer(C(), s.seat!, { kind: kind === 'move' ? 'video' : 'image', pictures: 1 }); if (!v) { s.note = `Who should ${kind === 'move' ? 'film' : 'change'} it, boss? The picture comes along.`; choose(kind === 'move' ? 'video' : 'image', true); return; }
    s.model[v.provider] = v.model; s.seat = { provider: v.provider, model: v.model }; layout({ delay: .1 });
  }

  async function click(st: string, el: HTMLElement) {
    const s = S(), [k, ...rest] = st.split(':'), a = rest.join(':'); unlockBloops(); if (rim.click(k!, a)) return;
    switch (k) {
      case 'p': return a === 'table' ? rim.open() : sit(a); case 'q': return quick(Number(a)); case 'ring': return rim.open(s.seat?.provider);
      case 'seat': return busy() ? undefined : open('seat', 'body'); case 'plus': return busy() ? undefined : open('plus', 'body');
      case 'mode': return busy() ? undefined : a ? become(a) : open('mode', 'body'); case 'kind': s.only = s.only === a ? null : a as Kind; s.note = null; drip(.4); return layout(); case 'drop': if (busy()) return; for (const x of s.sources.splice(0)) letGo(x.ready); s.takes = false; s.note = null; drip(.3); return layout(); case 'cost': return open('cost', 'body'); case 'close': return shut(); case 'send': return send(); case 'stop': return stop();
      case 'model': { s.seat = { provider: s.seat!.provider, model: a }; s.model[s.seat.provider] = a; s.open = null; fresh(); s.why = null; s.unknownOk = false; if (W === 'generate') trim(); drip(.5); return layout({ delay: .12 }); }
      case 'swap': return choose(); case 'pin': { const q = nowSeat(), x = loadSeats(W); saveSeats(W, { ...x, pin: sameSeat(x.pin, q) ? null : q }); drip(.5); return layout(); }
      case 'ctl': { const c = controls().find(x => x.id === a); if (!c) return; if (c.kind === 'switch') { put1(a, !(fitted()[a] as boolean)); drip(.55); return layout(); } if (c.kind === 'text') { s.negative = !s.negative; layout(); if (s.negative) bodyEl().querySelector<HTMLElement>('.neg')!.focus(); return; } return open(a, `l:${a}`); }
      case 'set': { const [id, ...v] = a.split(':'), raw = v.join(':'), c = (T() ? rim.controls() : controls()).find(x => x.id === id), o = c?.options.find(x => String(x.value) === raw); if (!o) return; put1(id!, o.value); drip(.55); layout(); if (!T()) shut(c!.kind === 'shape' ? 1100 : 500); return; }
      case 'many': { const [id, v] = a.split(':') as [string, string], now = ((T() ? rim.values() : fitted())[id] as string[]) ?? []; put1(id, now.includes(v) ? now.filter(x => x !== v) : [...now, v]); drip(.4); return layout(); }
      case 'flip': put1(a, !((T() ? rim.values() : fitted())[a] as boolean)); drip(.5); return layout();
      case 'none': { const c = (T() ? rim.controls() : controls()).find(x => x.id === a), v = (T() ? rim.values() : fitted())[a]; put1(a, v === null ? Math.round(((c!.min! + c!.max!) / 2) * 20) / 20 : null); return layout(); }
      case 'nostop': d.setHardStop(hardStop() === null ? limit().start : null); return layout(); case 'unknown': s.unknownOk = true; s.why = null; s.open = null; return layout();
      case 'shoot': shot.value = ''; return shot.click(); case 'library': files.value = ''; return files.click(); case 'un': { if (busy()) return; const [x] = s.sources.splice(Number(a), 1); letGo(x?.ready); s.why = null; s.unknownOk = false; drip(.3); return layout(); }
      case 'cell': if (!done()) return; if (s.tweak) { s.tweak = false; drip(.5); return layout(); } if (pics().length > 1) { s.sel = s.sel === Number(a) ? -1 : Number(a); unkeep(); drip(.5); return layout(); } return d.gallery(pics()[0]!.id);
      case 'all': s.sel = -1; unkeep(); return layout(); case 'move': case 'edit': return lift(k); case 'keep': return keep(); case 'open': return d.gallery(pics()[Math.max(0, s.sel)]!.id); case 'again': wipe(); return layout();
    } void el;
  }
  const onClick = (e: Event) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-st]'); if (slid) { slid = false; return e.stopPropagation(); } if (b && onDroplet && b.hasAttribute('data-pager')) { onDroplet = false; e.stopPropagation(); const id = goo.ids().find(k => goo.get(k)!.el === b); if (id) reveal(id); return; } if (b && skin.contains(b)) { e.stopPropagation(); void click(b.dataset.st!, b); } };
  const onFocus = (e: Event) => { const b = e.target as HTMLElement; if (hand || onDroplet || !b.classList.contains('tuck')) return; const id = goo.ids().find(k => goo.get(k)!.el === b); if (!id) return; reveal(id);
    // The liquid hides a drop while it grows, and what is hidden loses the focus: it is given back as soon as the drop stands, unless he has gone on.
    let left = 120; const back = () => { const now = document.activeElement; if (!on || !left-- || now === b || (now && now !== document.body)) return; b.focus({ preventScroll: true }); if (document.activeElement !== b) requestAnimationFrame(back); }; const watch = () => { if (!on || !left--) return; if (document.activeElement === b) { requestAnimationFrame(watch); return; } back(); }; requestAnimationFrame(watch); };
  skin.addEventListener('click', onClick); skin.addEventListener('focusin', onFocus); skin.addEventListener('pointerdown', press); addEventListener('pointermove', drag); addEventListener('pointerup', lift1); addEventListener('pointercancel', lift1); shot.addEventListener('change', () => void add(shot.files)); files.addEventListener('change', () => void add(files.files));
  const resized = () => { goo.resize(); layout(); }, ro = new ResizeObserver(resized); ro.observe(d.host); const vv = globalThis.visualViewport; vv?.addEventListener('resize', soon);

  const rim: Rim = createRim({ goo, state: S, contract: C, layout, drip, open, rides, put, chars: () => S().text.length + spoken(), choose, sit, pinned, hardStop, changed: () => { S().why = null; S().unknownOk = false; } });
  goo.calm(d.calm()); goo.day(d.day()); goo.accent(accent(), true); goo.start(); seenContract = C()?.contract ?? ''; layout({ delay: .1 });
  return {
    goo, layout, state: S, click: (st: string) => click(st, skin),
    /** The Mac said something: a work went on, or what can be used changed. */
    update() {
      settle(); const s = S(), c = C()?.contract ?? '', w = work(), mark = JSON.stringify([d.view().line.state, d.view().spend, w && [w.line, w.done], s.given?.length, d.view().chrome.awake]);
      if (c !== seenContract) { const first = !seenContract; seenContract = c; if (!first && s.phase === 'seat' && !T() && !M() && !Q()) { s.note = 'That one isn’t on your Mac any more. Who else, boss?'; choose(); return; } if (T()) rim.refit(); layout(); return; }
      if (mark !== drawnWork) { drawnWork = mark; layout(); } else if (W === 'interact') drawChat();
    },
    look() { goo.calm(d.calm()); goo.day(d.day()); layout(); },
    /** A new conversation with whoever is here. The old one stays in Interact on the Mac. */
    anew() { const s = S(), p = talk(); if (busy()) return; if (p) delete s.chat[p]; s.work = null; s.why = null; s.open = null; drip(.3); layout(); },
    destroy() { on = false; clearTimeout(shutTimer); if (pending) cancelAnimationFrame(pending); ro.disconnect(); vv?.removeEventListener('resize', soon); skin.removeEventListener('click', onClick); removeEventListener('pointermove', drag); removeEventListener('pointerup', lift1); removeEventListener('pointercancel', lift1); goo.destroy(); d.host.replaceChildren(); },
  };
}
export type Composer = ReturnType<typeof createComposer>;
/** iOS's own share sheet, where "Save Image" is. It answers when he is done with it. Without one, the file is handed to the browser, and nothing is claimed. */
export async function shareFile(f: File): Promise<void> {
  if (navigator.canShare?.({ files: [f] })) return navigator.share({ files: [f] });
  const url = URL.createObjectURL(f), a = h('a', { href: url, download: f.name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60_000);
  throw new Error('Handed to this browser to download. Look there whether it arrived.');
}
