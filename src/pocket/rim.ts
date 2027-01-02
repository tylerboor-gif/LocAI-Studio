// ── pocket/rim.ts (v6.8.8.14 session 2, Gate A1) — how one small composer holds a whole table ──
//
// Ty's approved prototype (design/tia-ios-companion, rim.js; D57 to D60). Whoever has settings of their own is a bead on the composer's edge. Touch one and its controls grow, the
// others shrink to a letter and a number that still say who they are; touch the next and the same open setting moves across to it, so one setting can be walked round the table.
// A bead with a tick stands away from where its model starts. The receipt says what every seat would run before anything is sent.
//
// Who can sit, what each can be set to and what it costs is the Mac's record (offer.ts). The table itself is held in LocAI's open window (tai/link/worldsTable.ts), and kept in Roundtable
// there. A way to behave that needs a Producer or files is not offered here.
import type { ComposerContract } from '../utils/tai/link/composerContract';
import type { Values } from '../utils/tai/link/composerMath';
import type { Goo, RGB } from './goo';
import type { Bud, ComposerState } from './composer';
import { about, cash, dot, exact, h, icon } from './dom';
import { bare, changed, chatControls, fitAsk, hueOf, monogram, newTable, PURPLE, reach, seatModel, tableCost, tableSeats, TEAL, waysFor, type Ctl, type Table } from './offer';

interface Kit {
  goo: Goo; state: () => ComposerState; contract: () => ComposerContract | null; layout: (o?: { delay?: number }) => void; drip: (v: number, ms?: number) => void; open: (id: string, from?: string) => void;
  rides: (id: string, cls: string, make: () => HTMLElement) => HTMLElement; put: (tag: 'button', cls: string, ...kids: Array<Node | string>) => HTMLButtonElement; chars: () => number; choose: () => void; sit: (provider: string) => void; pinned: () => HTMLElement; hardStop: () => number | null; changed: () => void;
}
type Pick = (st: string, on: boolean, name: string, line?: string, lead?: Node | null) => HTMLElement;
const and = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
const ORDER: string[] = [];

export function createRim(k: Kit) {
  const { goo } = k, C = k.contract, S = k.state, T = () => S().table!; let said: { key: string; text: string } | null = null;
  const seats = () => { const l = tableSeats(C()); ORDER.splice(0, ORDER.length, ...l.map(o => o.provider)); return l; };
  const name = (p: string) => tableSeats(C()).find(o => o.provider === p)?.name ?? p, model = (p: string) => seatModel(C(), T(), p), of = (p: string): Ctl[] => { const m = model(p); return m ? chatControls(m, C()?.words.effort as never) : []; };
  const vals = (p: string): Values => { const m = model(p); return m ? fitAsk(m as never, T().values[p]) : {}; }, away = (p: string) => changed(of(p), vals(p)).length > 0 || !!(T().model[p] && T().model[p] !== seatModel(C(), { ...T(), model: {} }, p)?.model);
  const room = () => S().focus === 'room', preset = () => C()?.roundtable.presets.find(p => p.id === T().room.preset), key = () => S().focus ?? '-', cost = () => tableCost(C(), T(), k.chars());
  function roomControls(): Ctl[] {
    const r = C()?.roundtable; if (!r) return []; const L = r.room.rounds, l = C()!.limits.hardStopUsd ?? { start: 1, min: .05, max: 5, step: .05 };
    return [{ id: 'preset', label: 'How they should behave', kind: 'pick', options: waysFor(C()).map(p => ({ value: p.id, label: p.name })), start: r.startPreset, note: preset()?.blurb },
      { id: 'rounds', label: 'Turns each', kind: 'pick', options: Array.from({ length: L.max - L.min + 1 }, (_, i) => ({ value: L.min + i })), start: L.min, note: T().room.rounds === 1 ? 'Each of them answers once, then it’s your turn.' : `Each takes ${T().room.rounds} turns before it’s yours.` },
      { id: 'target', label: 'Spend target', kind: 'range', options: [], start: r.room.spendCeilingUsd, min: l.min, max: l.max, step: l.step, ends: [cash(l.min), cash(l.max)], note: T().room.hard ? `Nothing runs that could take it past ${cash(T().room.target)}.` : `You get a warning at ${cash(T().room.target)}, and they keep going.` },
      { id: 'hard', label: 'Hard Stop', kind: 'switch', options: [], start: true }];
  }
  const roomValues = (): Values => ({ ...T().room }), controls = () => (room() ? roomControls() : S().focus ? of(S().focus!) : []), values = (): Values => (room() ? roomValues() : S().focus ? vals(S().focus!) : {});
  function put(id: string, v: Values[string]) { const t = T(); said = null; if (room()) Object.assign(t.room, { [id]: v }); else if (S().focus) (t.values[S().focus!] ??= {})[id] = v; k.changed(); }

  /* ── who is at the table: everyone round one drop, and those he picks melt into it ── */
  function ring(W: number, foot: number, bar: number): number {
    const t = T(), n = t.seats.length, all = seats(), ph = 64, pw = Math.min(W - 20, 340), space = foot - ph - 14 - bar - 50, d = Math.min(94, W * .212, space * .235), ro = Math.min(W / 2 - 9 - d / 2, (space - d) / 2), cy = foot - ph - 14 - ro - d / 2, core = Math.min(126, ro * .74), ri = core / 2 + d * .45 - 3;
    const e = k.rides('body', 'sit', () => k.put('button', 'sit')); e.dataset.st = 'sit'; e.replaceChildren(...(n < 2 ? [h('span', { text: 'Tap everyone you want in' })] : [h('b', { text: 'Sit down' }), h('small', { text: and(n > 4 ? [...t.seats.slice(0, 3).map(name), `${n - 3} more`] : t.seats.map(name)) })])); (e as HTMLButtonElement).disabled = n < 2;
    goo.set('body', { x: W / 2, y: foot - ph / 2, w: pw, h: ph, r: 29, el: e, a: n < 2 ? .1 : .8, tint: PURPLE, from: goo.has('body') ? null : { x: W / 2, y: foot + 90, w: 6, h: 6 }, stiff: 150, damp: 17 });
    for (const id of goo.ids()) if (/^(?:l:|r:|panel|q:|c\d|time|a:)/.test(id) || (id.startsWith('p:') && id !== 'p:table' && !all.some(o => `p:${o.provider}` === id))) goo.drop(id, 'body');
    const drop = (id: string, x: number, y: number, s: number, a: number, tint: RGB, kids: Node[], i: number, cls: '' | 'in' | 'out') => { const born = !goo.has(id), el = k.rides(id, 'drop', () => k.put('button', 'drop')); el.dataset.st = id; el.replaceChildren(...kids); el.className = `g drop ${cls}`; el.style.fontSize = `${Math.max(11, Math.min(17, s * (id === 'p:table' ? .16 : .185), id === 'p:table' ? 99 : s * .84 / ((kids[0]!.textContent ?? '').length * .6))).toFixed(1)}px`; if (cls) el.setAttribute('aria-pressed', String(cls === 'in')); else el.removeAttribute('aria-pressed'); goo.set(id, { x, y, w: s, h: s, r: s / 2, el, from: born ? 'body' : null, after: born ? .05 + i * .045 : 0, a, tint, stiff: 120, damp: 11.5 }); if (born) k.drip(.15 + i * .07, 60 + i * 45); };
    drop('p:table', W / 2, cy, core, n ? .95 : .5, PURPLE, n ? [h('b', { class: 'big', text: String(n) }), h('small', { text: 'at the table' })] : [h('b', { text: 'Roundtable' }), h('small', { text: 'nobody yet' })], 0, '');
    all.forEach((o, i) => { const on = t.seats.includes(o.provider), an = -Math.PI / 2 + i * 2 * Math.PI / all.length, r = on ? ri : ro; drop(`p:${o.provider}`, W / 2 + Math.cos(an) * r, cy + Math.sin(an) * r, d * (on ? .9 : .86), on ? 1 : .4, hueOf(o.provider), [h('b', { text: o.name })], i + 1, on ? 'in' : 'out'); });
    return cy - ro - d / 2;
  }
  function open(first?: string) {
    const s = S(); if (!s.table) { s.table = newTable(C(), first && seats().some(o => o.provider === first) ? [first] : []); if (first && s.seat && s.table.seats.length) { s.table.model[first] = s.seat.model; s.table.values[first] = { ...s.values[`${s.seat.provider}:${s.seat.model}`] }; } }
    s.phase = 'ring'; s.open = null; s.focus = null; s.why = null; k.drip(.55); goo.accent(PURPLE); k.layout();
  }
  function toggle(p: string) { const t = T(), i = t.seats.indexOf(p), g = goo.get(`p:${p}`); if (i < 0) t.seats.push(p); else t.seats.splice(i, 1); t.seats.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)); k.drip(i < 0 ? .35 + t.seats.length * .08 : .2); if (g) goo.poke(g.x, g.y, .8); k.layout(); }
  function sit() {
    const s = S(), t = T(); if (t.seats.length < 2) { const one = t.seats[0]; s.table = null; s.phase = 'choose'; return one ? k.sit(one) : k.choose(); }
    s.phase = 'seat'; s.seat = null; s.focus = null; s.open = null; k.drip(.7); const c = goo.get('p:table'); if (c) goo.poke(c.x, c.y, 1.2); goo.ids().filter(id => /^[pq]:/.test(id)).forEach((id, i) => goo.drop(id, 'body', i * .012)); goo.accent(PURPLE); k.layout({ delay: .3 });
  }
  const recall = (t: Table) => { S().table = JSON.parse(JSON.stringify(t)) as Table; sit(); };
  /** What can be used changed on the Mac: who is gone leaves, and what is left fits. */
  function refit() { const s = S(), t = s.table; if (!t) return; t.seats = t.seats.filter(p => seatModel(C(), t, p)); for (const p of t.seats) { const m = seatModel(C(), t, p)!; if (t.model[p]) t.model[p] = m.model; t.values[p] = fitAsk(m as never, t.values[p]); } if (!waysFor(C()).some(p => p.id === t.room.preset)) t.room.preset = C()!.roundtable.startPreset; if (s.focus && s.focus !== 'room' && !t.seats.includes(s.focus)) { s.focus = null; s.open = null; } if (t.seats.length < 2 && s.phase === 'seat') { s.phase = 'ring'; s.open = null; } }

  /* ── the beads ── */
  function beads(): Bud[] | null {
    const t = T(), s = S(), f = s.focus; const out: Bud[] = [{ id: 'r:room', words: room() ? [icon('table'), h('b', { text: 'The room' })] : [icon('table')], st: 'rim:room', small: !room(), on: room(), lit: room() ? .85 : 0, tint: PURPLE, label: 'Settings for the whole table' }];
    for (const p of t.seats) { const on = f === p, m = model(p), tick = away(p) ? h('i', { class: 'tick', 'aria-hidden': 'true' }) : null; out.push({ id: `r:${p}`, words: [...(f && !on ? [h('b', { class: 'mono', text: monogram(m?.label ?? name(p)) })] : [dot(hueOf(p)), h('b', { text: name(p) })]), ...(tick ? [tick] : [])], small: !!f && !on, st: `rim:${p}`, on, lit: on ? 1 : f ? .3 : 0, tint: hueOf(p), label: `${name(p)}, ${m?.label ?? ''}${tick ? ', set by you' : ''}` }); }
    if (!f && t.seats.length < seats().length) out.push({ id: 'r:add', words: [icon('add', 'sm')], st: 'ring', small: true, label: 'Add or remove someone' }); return out;
  }
  function buds(): Bud[] {
    const s = S(), lobes = (l: Ctl[], v: Values): Bud[] => l.map(c => ({ id: `l:${c.id}`, words: [h('span', { text: c.label }), h('b', { text: words(c, v) })], st: c.kind === 'switch' ? `flip:${c.id}` : `rset:${c.id}`, on: c.kind === 'switch' ? v[c.id] === true : undefined, lit: c.kind === 'switch' ? (v[c.id] ? .8 : 0) : c.kind === 'many' && (v[c.id] as string[]).length ? .8 : 0 }));
    const need = needs().map(w => ({ id: 'l:need', words: [h('b', { text: w })], st: 'ring', lit: 1, tint: [1, .72, .12] as RGB })); if (!s.focus) return need; if (room()) return [...need, ...lobes(roomControls(), roomValues())];
    return [{ id: 'l:model', words: [h('span', { text: 'Model' }), h('b', { text: bare(model(s.focus)?.label ?? '') })], st: 'rset:model', lit: .4 }, ...lobes(controls(), values())];
  }
  const words = (c: Ctl, v: Values) => { const x = v[c.id] ?? c.start; if (c.kind === 'switch') return x ? 'On' : 'Off'; if (c.kind === 'many') return (x as string[]).length ? String((x as string[]).length) : 'None'; if (c.id === 'target') return cash(Number(x)); if (x === null) return c.none ?? ''; return c.kind === 'range' ? Number(x).toFixed(2).replace(/0$/, '') : c.options.find(o => o.value === x)?.label ?? String(x); };
  /** What the way he picked needs, and nobody here has. */
  function needs(): string[] { const q = preset()?.needs; return q?.webSearchFor && !T().seats.some(p => model(p)?.tools.some(x => /search/i.test(x.id))) ? ['Needs someone who can search'] : []; }

  /* ── copying a setting: the button is there only while pressing it would change something ── */
  const r = (id: string) => (S().focus && !room() && !/^(?:model|table)$/.test(id) ? reach(C(), T(), S().focus!, id) : null);
  function copy(id: string): HTMLElement | null { if (!S().table) return null; const x = r(id); if (!x) return null; if (said?.key === `${key()}:${id}`) return h('span', { class: 'ev ok', role: 'status' }, icon('check'), 'Copied'); if (!x.can.some(c => !c.same)) return null; const all = x.can.length === x.others; return h('button', { class: 'ev', 'data-st': `every:${id}`, 'aria-label': all ? 'Copy this setting to everyone' : `Copy this setting to ${x.can.length} other seats` }, `Copy to ${all ? 'all' : x.can.length}`); }
  const alone = (id: string): string => { const x = r(id); return !x ? '' : said?.key === `${key()}:${id}` ? said.text : x.others && x.cannot.length === x.others ? `Only ${name(S().focus!)} can take this one.` : ''; };
  function every(id: string) { const x = r(id); if (!x) return; x.can.forEach((c, i) => { (T().values[c.provider] ??= {})[id] = c.value; const g = goo.get(`r:${c.provider}`); if (g) goo.poke(g.x, g.y, .4); k.drip(.25 + i * .1, i * 70); }); said = { key: `${key()}:${id}`, text: `Now the same for ${and(T().seats.filter(p => p === S().focus || x.can.some(c => c.provider === p)).map(name))}.${x.cannot.length ? ` ${and(x.cannot.map(name))} ${x.cannot.length > 1 ? 'don’t' : 'doesn’t'} offer it.` : ''}` }; k.layout(); }
  /** To a bead. An open setting comes along where the next one has it too. */
  function focus(x: string) {
    const s = S(); said = null; const g = goo.get(`r:${x}`); if (g) goo.poke(g.x, g.y, .7); if (s.focus === x) { s.focus = null; s.open = null; k.drip(.2); } else { const had = s.open; s.focus = x; if (had && had !== 'model' && !controls().some(c => c.id === had && c.kind !== 'switch')) s.open = null; if (had === 'model' && x === 'room') s.open = null; if (had === 'table') s.open = null; k.drip(.55); }
    goo.accent(tint()); k.layout();
  }
  const tint = (): RGB => { const f = S().focus; return f && f !== 'room' ? hueOf(f) : S().table ? PURPLE : TEAL; };

  /* ── the panels that are the table's own ── */
  function panel(id: string, head: (t: string, out?: string) => HTMLElement, pick: Pick, note: (t?: string | null) => HTMLElement | null): Array<Node | null> | null {
    const t = T();
    if (id === 'model' && S().focus && !room()) { const o = tableSeats(C()).find(x => x.provider === S().focus), now = model(S().focus!); return [head('Model'), h('div', { class: 'mods' }, ...(o?.models ?? []).map(m => pick(`rmodel:${m.id}`, m.id === now?.model, m.label, m.line)))]; }
    if (id === 'table') {
      const c = cost(), line = (p: string) => { const m = model(p), v = vals(p), l = of(p), tools = (v.tools as string[] | undefined)?.length ?? 0, effort = l.find(x => x.id === 'effort'); return h('button', { class: 'rrow', 'data-st': `rim:${p}`, 'aria-label': `${name(p)}: ${m?.label}` }, dot(hueOf(p)), h('b', { text: m?.label ?? name(p) }), h('small', { text: [effort ? `${words(effort, v)} effort` : 'no effort to set', tools ? `${tools} tool${tools > 1 ? 's' : ''}` : 'no tools', v.fast ? 'fast' : ''].filter(Boolean).join(' · ') }), h('span', { text: c.per[p] === undefined ? 'no price' : exact(c.per[p]!) })); };
      return [head('Before you send', c.unpriced.length === t.seats.length ? 'no price' : about(c.usd)), h('div', { class: 'mods receipt', role: 'list', 'aria-label': 'Every seat' }, ...t.seats.map(line)), note(`${preset()?.name ?? 'The table'}, ${t.room.rounds === 1 ? 'one turn each' : `${t.room.rounds} turns each`}. ${t.room.hard ? 'Hard Stop' : 'Warning'} at ${cash(t.room.target)}.${c.unpriced.length && c.unpriced.length < t.seats.length ? ` ${and(c.unpriced.map(name))} not counted.` : ''}`), h('div', { class: 'swaprow' }, h('button', { class: 'swap', 'data-st': 'ring', text: 'Change who’s here' }), k.pinned())];
    } return null;
  }
  const costWords = () => { const c = cost(); return c.unpriced.length === T().seats.length ? 'no price listed' : `${about(c.usd)}${goo.size().W < 390 ? '' : ` of ${cash(T().room.target)}`}`; };
  function click(st: string, a: string): boolean {
    const s = S(), t = s.table; if (st === 'p' && s.phase === 'ring') { if (a === 'table') sit(); else toggle(a); return true; } if (!t) return false;
    switch (st) {
      case 'sit': sit(); return true; case 'ring': open(); return true; case 'rim': focus(a); return true; case 'rset': k.open(a, `l:${a}`); return true; case 'every': every(a); return true;
      case 'seat': case 'cost': if (st === 'cost' && s.open === 'why') { s.focus = 'room'; k.open('target'); return true; } s.focus = null; goo.accent(PURPLE); k.open('table', 'body'); return true;
      case 'rmodel': { const p = s.focus!; t.model[p] = a; t.values[p] = fitAsk(model(p) as never, t.values[p]); k.changed(); k.drip(.5); k.layout(); return true; }
    } return false;
  }
  return {
    PURPLE, ring, open, sit, recall, refit, beads, buds, controls, values, put, copy, alone, panel, click, cost, costWords, tint, key, who: (): HTMLElement | null => { const f = S().table ? S().focus : null; return !f || S().open === 'table' ? null : h('small', {}, f === 'room' ? 'Everybody' : dot(hueOf(f)), f === 'room' ? '' : name(f)); },
    caption: () => (S().phase === 'ring' ? 'Roundtable' : `${T().seats.length} at the table`), empty: () => 'They answer in turn, and each one hears the others. What you ask is kept in Roundtable on your Mac.',
    /** a warning is not a stop: then only what his phone allows for one send holds */ hardStop: (): number | null => (T().room.hard ? T().room.target : k.hardStop()),
    request: (): Record<string, unknown> => ({ preset: T().room.preset, rounds: T().room.rounds, hard: T().room.hard, target: T().room.target, seats: T().seats.map(p => ({ provider: p, model: model(p)!.model, values: vals(p) })) }),
  };
}
export type Rim = ReturnType<typeof createRim>;
