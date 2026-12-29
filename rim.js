/* The rim: how one small composer holds a lot of settings without showing them all.
 *
 * Whoever has settings of their own is a bead on the composer's edge: the people at a Roundtable, the room itself, or the
 * two halves of a brain. Touch a bead and its controls grow; every other bead shrinks to a dot. Touch another and the same
 * open setting moves across to it, so one setting can be walked round the whole table.
 *
 *   ring()   choosing who's at the table: eight people round one drop, and the ones he picks melt into it
 *   room     the settings that belong to everybody (roundtable.ts RoundtableConfig), and seats (SeatParams)
 *   brains   her own settings (modelConfig.ts controlsFor, paidChoice.ts), with LocAI's names, ranges and defaults
 */
window.createRim = function (K) {
'use strict';
const { A, goo, L, make, place, ctlLobes, accent, glow, CLUSTER, val, modelOf, models, chatCtls, pick, slide, flip, bloop, ic, wait, lanes, money } = K, { $ } = A, L2 = window.LOCAI2, SM = window.SAMPLES;
const S = () => K.S, T = () => K.world === 'interact' ? K.S.table : null, css = c => `rgb(${c.map(v => Math.round(v * 255)).join(' ')})`, dot = c => `<i class="dt" style="--d:${css(c)}"></i>`, PURPLE = CLUSTER.table[1], PRE = L2.presets, NAME = L.name;
const fold = s => s.toLowerCase(), and = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l.at(-1);
const table = seats => ({ seats, model: {}, vals: {}, room: {}, focus: null, now: null, log: [], spent: 0, round: 0 });
const bare = m => m.replace(/^(Claude|Gemini|Grok|Kimi|DeepSeek|GPT|GLM|Qwen)[ -]?/, '');
let said = null;

/* ── who's at the table ── */
function ring(W, foot) {
  const t = T(), n = t.seats.length, { H } = goo.size(), ph = 64, pw = Math.min(W - 20, 340), top0 = ($('.world .bar')?.offsetTop || 62) + 50, room = foot - ph - 14 - top0, d = Math.min(94, W * .212, room * .235), ro = Math.min(W / 2 - 9 - d / 2, (room - d) / 2), cy = foot - ph - 14 - ro - d / 2, core = Math.min(126, ro * .74), ri = core / 2 + d * .45 - 3;
  let e = goo.get('body')?.el; if (!e?.classList.contains('sit')) e = make('sit', '', 'button'); e.dataset.st = 'sit'; e.innerHTML = n < 2 ? '<span>Tap everyone you want in</span>' : `<b>Sit down</b><small>${and(t.seats.map(p => NAME[p]))}</small>`; e.style.pointerEvents = n < 2 ? 'none' : '';
  goo.set('body', { x: W / 2, y: foot - ph / 2, w: pw, h: ph, r: 29, el: e, a: n < 2 ? .1 : .8, tint: PURPLE, from: goo.has('body') ? null : { x: W / 2, y: foot + 90 }, stiff: 150, damp: 17 });
  for (const id of goo.ids()) if (/^l:|^r:|^act|^panel|^q:/.test(id)) goo.drop(id, 'body');
  L.order ??= K.EXAMPLE && ['anthropic', 'openai', 'gemini', 'xai', 'deepseek', 'kimi', 'zai', 'alibaba'];
  const put = (id, x, y, s, a, tint, html, i, cls) => { const had = goo.has(id), el = had ? goo.get(id).el : make('drop', '', 'button'); el.dataset.st = id; el.innerHTML = html; el.classList.toggle('in', cls === 'in'); el.classList.toggle('out', cls === 'out'); el.style.fontSize = Math.min(17, s * (id === 'p:table' ? .16 : .185)).toFixed(1) + 'px'; el.setAttribute('aria-pressed', cls === 'in'); goo.set(id, { x, y, w: s, h: s, r: s / 2, el, from: had ? null : 'body', after: had ? 0 : .05 + i * .045, a, tint, stiff: 120, damp: 11.5 }); if (!had) setTimeout(() => S()?.phase === 'ring' && bloop(.15 + i * .07), 60 + i * 45); };
  put('p:table', W / 2, cy, core, n ? .95 : .5, PURPLE, n ? `<b class="big">${n}</b><small>at the table</small>` : '<b>Roundtable</b><small>nobody yet</small>', 0);
  L.order.forEach((p, i) => { const on = t.seats.includes(p), an = -Math.PI / 2 + i * Math.PI / 4, r = on ? ri : ro; put('p:' + p, W / 2 + Math.cos(an) * r, cy + Math.sin(an) * r, on ? d * .9 : d * .86, on ? 1 : .4, accent(p), `<b>${NAME[p]}</b>`, i + 1, on ? 'in' : 'out'); });
  return cy - ro - d / 2;
}
function open(seats) { const s = S(); s.table = s.table || table(seats || []); s.phase = 'ring'; s.open = null; s.kind = null; const b = goo.get('body'); if (b?.el && !b.el.classList.contains('sit')) { b.el.remove(); b.el = null; } bloop(.55); goo.accent(PURPLE); A.tia?.world(3, PURPLE); A.tia?.ripple(); lanes({ phone: 'Seats whoever you tap', home: 'Knows who has a key, and what each one costs' }); K.layout(); }
function toggle(p) { const t = T(), i = t.seats.indexOf(p), g = goo.get('p:' + p); if (i < 0) t.seats.push(p); else t.seats.splice(i, 1); t.seats.sort((a, b) => L.order.indexOf(a) - L.order.indexOf(b)); bloop(i < 0 ? .35 + t.seats.length * .08 : .2, i < 0 ? 'out' : 'in'); if (g) goo.poke(g.x, g.y, .8); K.layout(); }
function sit() {
  const s = S(), t = T(); if (t.seats.length < 2) { const one = t.seats[0]; s.table = null; if (one) { s.phase = 'choose'; return K.seat(one); } s.phase = 'choose'; return K.drawChoose(); }
  s.phase = 'seat'; s.prov = t.seats[0]; t.focus = null; bloop(.7); const c = goo.get('p:table'); if (c) goo.poke(c.x, c.y, 1.2); for (const id of goo.ids()) if (/^[pq]:/.test(id)) goo.drop(id, 'body', Math.random() * .1); const old = goo.get('body'); if (old?.el && !old.el.classList.contains('cz')) { old.el.remove(); old.el = null; }
  goo.accent(PURPLE); A.tia?.world(3, PURPLE); A.tia?.ripple(); lanes({ phone: 'Shows a bead for each seat. Touch one to set it', home: `Checked ${t.seats.length} seats against LocAI’s own tables` }); K.drawChat(); K.layout({ delay: .3 });
}
const nowTable = () => { const t = T(), c = o => JSON.parse(JSON.stringify(o)); return { t: [...t.seats], model: c(t.model), vals: c(t.vals), room: c(t.room) }; };
function recall(q) { const s = S(), t = table([...q.t]); t.model = { ...q.model }; t.vals = JSON.parse(JSON.stringify(q.vals)); t.room = { ...q.room }; s.table = t; sit(); lanes({ phone: `Brought back the whole table: ${and(q.t.map(p => NAME[p]))}`, home: 'Checked every seat and setting is still allowed, and priced it' }); }

/* ── what can be set ── */
const HISTORY = { Continuation: 'Only what’s been said since your last message', 'Recent history': 'The last 36 messages', 'Entire transcript': 'Everything, every turn. Costs climb fastest' };
const preset = () => PRE.find(p => p.name === (T().room.preset || 'Panel of experts'));
const searches = p => modelOf(p).tools.some(x => /^(Web|Google) search$/i.test(x));
const needs = () => { const t = T(), q = preset().needs, out = []; if (q.producer && !t.seats.some(p => NAME[p] === t.room.producer)) out.push(['producer', 'Needs a Producer']); if (q.web && !t.seats.some(searches)) out.push(['add', 'Needs someone who can search']); return out; };
function roomCtls() {
  const t = T(), n = t.seats.map(p => NAME[p]), mode = t.room.mode || 'Advisory', unpriced = t.seats.filter(p => !modelOf(p).rate);
  const c = [
    { id: 'preset', name: 'How they should behave', type: 'pick', opts: PRE.map(p => p.name), rows: Object.fromEntries(PRE.map(p => [p.name, p.blurb])), def: 'Panel of experts', lobe: v => `<b>${v}</b>`, stay: 1 },
    pick('turns', 'Turns each', [1, 2, 3], 1, { note: v => v === 1 ? 'Each of them answers once, then it’s your turn.' : `Each takes ${v} turns before it’s yours. ${v === 3 ? 'Long enough to really argue.' : 'Enough to answer each other.'}` }),
    { ...slide('target', 'Spend target', .25, 5, 1), step: .25, ends: ['$0.25', '$5.00'], show: v => '$' + v.toFixed(2), top: `<div class="duo" role="group" aria-label="Spending posture">${['Advisory', 'Hard Stop'].map(m => `<button data-st="mode:${m}" aria-pressed="${m === mode}">${m}</button>`).join('')}</div>`, note: v => mode === 'Advisory' ? `You get a warning at $${v.toFixed(2)}, and they keep going.` : `Nothing runs that could take it past $${v.toFixed(2)}.` },
    { id: 'producer', name: 'Producer', type: 'pick', opts: ['Nobody', ...n], def: 'Nobody', stay: 1, hot: needs().some(x => x[0] === 'producer'), note: 'The one seat that may write files for this table. The rest read and argue.' },
    { id: 'history', name: 'History', type: 'pick', opts: Object.keys(HISTORY), rows: HISTORY, def: 'Recent history', stay: 1 },
    { id: 'files', name: 'Files', full: 'Project file context', type: 'pick', opts: ['Index + read on demand', 'Full files to every seat'], rows: { 'Index + read on demand': 'They see the list and open what they need', 'Full files to every seat': 'The same files go to every seat, every turn' }, def: 'Index + read on demand', show: v => v[0] === 'I' ? 'On demand' : 'In full', stay: 1 },
  ];
  if (unpriced.length) c.push({ ...flip('unpriced', 'Allow Unknown Price Seats', false), hot: !t.room.unpriced });
  c.push({ id: 'deep', name: 'Deeper', type: 'flip', def: false, lobe: v => `<b>${v ? 'Back' : 'Deeper'}</b>` });
  if (t.room.deep) return [c.at(-1), { id: 'brief', name: 'Table brief', type: 'words', def: '', hold: 'What should this table resolve or produce?', show: v => v ? 'Set' : '' }, { ...slide('cont', 'Tool continuations', 1, 12, 6), full: 'Tool continuations per seat', note: 'How many times a seat may go back to its tools in one turn. Each is billed.' }, pick('source', 'LocAI Source', ['Off', 'Auto', 'Armed'], 'Auto', { note: 'Whether they may look things up in LocAI’s own code. Read only.' }), flip('edits', 'Propose edits', false)];
  return c;
}
function seatCtls(p) { const c = chatCtls(p, modelOf(p)).filter(x => x.id !== 'more').map(x => x.id === 'temp' ? { ...x, def: L2.temps[p], step: .05, stay: 1 } : x.id === 'effort' ? { ...x, stay: 1, note: 'Thinking is billed as output, and every seat thinks on every turn.' } : { ...x, stay: 1 }); c.push(flip('mem', 'Core memories', false)); return c; }
const tableCost = () => { const t = T(), turns = +(t.room.turns || 1), h = t.room.history || 'Recent history', len = S().text.length / 4 || 40; let sum = 0, any = false, heard = 0; for (let r = 0; r < turns; r++) for (const p of t.seats) { const q = modelOf(p).rate; if (!q) continue; any = true; sum += ((900 + len + heard + (h === 'Continuation' ? 0 : t.log.length * 120)) * q[0] + 500 * q[1]) / 1e6; heard += 500; } return any ? sum : null; };
const moneyLine = c => { const t = T(), cap = '$' + (t.room.target || 1).toFixed(2), of = goo.size().W < 390 ? '' : ` of ${cap}`; return S().busy || (t.spent && S().kind === 'said' && !S().text) ? `${money(t.spent)}${of}` : c == null ? '' : `≈ ${money(c)}${of}`; };

/* ── the beads ── */
function items() {
  if (K.world === 'brain') { const l = secs(); return l.length > 1 ? l.map(([id, name]) => ({ id: 'r:' + id, html: `${dot(secTint(id))}<b>${name}</b>`, st: 'rim:' + id, a: id === S().sec ? .85 : 0, on: id === S().sec, tint: secTint(id), label: name, dim: id !== S().sec })) : null; }
  const t = T(), s = S(); if (!t || s.phase !== 'seat') return null; const f = t.now || t.focus, tight = !!f, pen = p => NAME[p] === t.room.producer ? ic('pen', 'pen') : '';
  const out = [{ id: 'r:room', html: f === 'room' ? `${ic('table', 'tb')}<b>The room</b>` : ic('table', 'tb') + (needs().length ? '<i class="am"></i>' : ''), st: 'rim:room', dot: f !== 'room', a: f === 'room' ? .85 : 0, tint: PURPLE, label: 'Settings for the whole table' }];
  for (const p of t.seats) { const on = f === p; out.push({ id: 'r:' + p, html: tight && !on ? dot(glow(p)) : `${dot(glow(p))}<b>${NAME[p]}</b>${pen(p)}`, dot: tight && !on, st: 'rim:' + p, a: on ? 1 : 0, on, tint: accent(p), label: NAME[p] }); }
  if (!tight && !s.busy && t.seats.length < 8) out.push({ id: 'r:add', html: ic('plus', 'ico sm'), st: 'addone', dot: true, label: 'Add or remove someone' }); return out;
}
function lobes() {
  if (K.world === 'brain') return [...ctlLobes(), { id: 'l:hers', html: '<span>Her tools</span>', st: 'abil' }];
  const t = T(), s = S(); if (!t || s.busy) return null; const need = needs().map(([k, w]) => ({ id: 'l:need' + k, html: `<b>${w}</b>`, st: 'need:' + k, a: 1, tint: [1, .72, .12] }));
  if (t.focus === 'room') return [...need.filter(x => x.st !== 'need:producer'), ...ctlLobes()]; if (t.focus) return [{ id: 'l:model', html: `<span>Model</span><b>${bare(modelOf(t.focus).label)}</b>`, st: 'mod', a: .4 }, ...ctlLobes()];
  if (s.kind === 'said' && !s.text) return [{ id: 'act:sum', html: '<b>Sum it up</b>', st: 'sum', a: .6 }, { id: 'act:more', html: '<b>Another turn</b>', st: 'round' }, { id: 'act:hub', html: '<b>Send to Hub</b>', st: 'tohub', a: t.ready ? 1 : 0, tint: t.ready ? [1, .72, .12] : null }]; return need;
}
const key = () => K.world === 'brain' ? S().sec + ':' : T() ? (T().focus || '-') + ':' : '';
const who = () => { if (K.world === 'brain') { const x = secs().find(q => q[0] === S().sec); return secs().length > 1 && x ? `<small>${dot(secTint(x[0]))}${x[1]}</small>` : ''; } const t = T(); return !t || !t.focus || /^(table|brief|plus)$/.test(S().open) ? '' : t.focus === 'room' ? '<small>Everybody</small>' : `<small>${dot(glow(t.focus))}${NAME[t.focus]}</small>`; };
/* Who else could take the setting that's open, who can't, and why. The copy button only exists when pressing it would change something. */
function reach(id) {
  const t = T(), mine = seatCtls(t.focus).find(c => c.id === id); if (!mine) return null; const v = val(mine), can = [], lacks = [], wont = [];
  for (const p of t.seats) { if (p === t.focus) continue; const c = seatCtls(p).find(x => x.id === id); if (!c) { lacks.push(p); continue; } let w = v; if (c.type === 'many') { w = [...new Set(v.map(x => /search$/i.test(x) ? c.opts.find(o => /^(Web|Google) search$/i.test(o)) : c.opts.find(o => o === x)).filter(Boolean))]; if (v.length && !w.length) w = undefined; } else if (c.type === 'pick' && !c.opts.includes(v)) w = undefined; if (w === undefined) { wont.push(p); continue; } can.push({ p, w, same: JSON.stringify(val(c, t.vals[p] || {})) === JSON.stringify(w) }); }
  return { v, can, lacks, wont, others: t.seats.length - 1 };
}
const seatOpen = id => { const t = T(); return t && t.focus && t.focus !== 'room' && !/^(seat|plus|table|brief)$/.test(id); };
const everyone = id => { if (!seatOpen(id)) return ''; if (said?.key === key() + id) return `<span class="ev ok">${ic('check', '')}Copied</span>`; const r = reach(id); if (!r || !r.can.some(x => !x.same)) return ''; const n = r.can.length === r.others ? 'all' : r.can.length; return `<button class="ev" data-st="every:${id}" aria-label="Copy this setting to ${n === 'all' ? 'everyone' : n + ' other seats'}">Copy to ${n}</button>`; };
const alone = id => { if (!seatOpen(id)) return ''; const r = reach(id); return r && r.others && r.lacks.length === r.others ? `Only ${NAME[T().focus]} has this one.` : ''; };
function every(id) {
  const t = T(), r = reach(id); if (!r) return; const names = l => and(l.map(p => NAME[p])), do1 = l => l.length > 1 ? 'don’t' : 'doesn’t';
  r.can.forEach(({ p, w }, k) => { (t.vals[p] ??= {})[id] = w; const g = goo.get('r:' + p); setTimeout(() => { if (g) goo.poke(g.x, g.y, .5); bloop(.25 + k * .1); }, k * 70); });
  const same = t.seats.filter(p => p === t.focus || r.can.some(x => x.p === p)), what = Array.isArray(r.v) ? 'any of those' : r.v; said = { key: key() + id, text: `Now the same for ${names(same)}.${r.wont.length ? ` ${names(r.wont)} ${do1(r.wont)} offer ${what}.` : ''}${r.lacks.length ? ` ${names(r.lacks)} ${do1(r.lacks)} have this setting.` : ''}` };
  lanes({ phone: said.text, home: 'Checked it against each model' }); K.layout();
}
function focus(x) { const s = S(), t = T(); said = null; if (K.world === 'brain') { s.sec = x; if (s.open && !K.ctls().some(c => c.id === s.open)) s.open = null; bloop(.5); return K.layout(); } if (s.busy) return; const g = goo.get('r:' + x); if (g) goo.poke(g.x, g.y, .7); if (t.focus === x) { t.focus = null; s.open = null; bloop(.2, 'in'); } else { t.focus = x; if (x !== 'room') s.prov = x; if (s.open && (x === 'room' || !(s.open === 'seat' || seatCtls(x).some(c => c.id === s.open)))) s.open = null; bloop(.55); lanes(x === 'room' ? { phone: 'Shows what belongs to everybody', home: 'Names, limits and defaults from LocAI' } : { phone: `Shows what ${modelOf(x).label} really has, and nothing else`, home: 'Knows what each model accepts' }); } goo.accent(t.focus && t.focus !== 'room' ? accent(t.focus) : PURPLE); K.layout(); }

/* ── panels that belong to the table ── */
function panel(id, head) {
  const t = T(); if (id === 'table') return head('At the table') + `<div class="mods">${t.seats.map(p => { const c = seatCtls(p), o = t.vals[p] || {}, bits = c.filter(x => o[x.id] !== undefined).map(x => { const v = val(x, o); return x.type === 'many' ? v.join(', ') : x.type === 'flip' ? (v ? x.name : '') : x.id === 'temp' ? `Temperature ${v.toFixed(2)}` : `${v} effort`; }).filter(Boolean); return `<button class="mrow" data-st="rim:${p}"><b>${dot(glow(p))}${NAME[p]}</b><small>${[modelOf(p).label, ...bits].join(', ')}</small>${ic('go', 'ico sm go')}</button>`; }).join('')}</div><div class="swaprow"><button class="swap" data-st="addone">Change who’s here</button>${K.pinBtn()}</div>`;
  if (id === 'brief') { const b = SM.brief; return head('Send to Hub') + `<div class="mods bf"><h4>What you want</h4><p>${b.ask}</p><h4>How you’ll know it’s right</h4><p>${b.right.join('<br>')}</p><h4>Still open</h4><p>${b.open}</p></div><button class="swap wide" data-st="starthub">Start in the Hub</button><p class="pn">The Lead plans first, for a few cents. Nothing else runs until you press Go.</p>`; } return '';
}

/* ── the talk ── */
const turnHTML = (x, i) => x.me ? `<div class="me">${x.html}</div>` : x.sum ? `<div class="her sumup"><p>${x.sum}</p></div>` : `<button class="turn ${x.open ? 'open' : ''}" data-turn="${i}" aria-expanded="${!!x.open}" style="--d:${css(accent(x.p))}"><span class="th"><i></i><b>${NAME[x.p]}</b><small>${bare(x.model)}</small></span><span class="tt">${x.text}</span>${x.verdict ? `<span class="vd">${x.verdict}</span>` : ''}</button>`;
function drawTable(c) { const t = T(); c.innerHTML = t.log.length ? t.log.map(turnHTML).join('') : `<p class="none">${t.carried ? `Your chat with ${NAME[t.carried]} so far comes along as the brief.` : 'They answer in turn, and each one hears the others. Ask them something.'}</p>`; c.scrollTop = 1e6; }
const WORDS = { READY_FOR_HUB: 'Ready for the Hub', REVISE: 'Revise', SHIP_WITH_FIXES: 'Ship with fixes' };
async function discuss(id, again) {
  const s = S(), t = T(), q = again ? 'Another turn, please.' : s.text, own = !again && q !== SM.ask && (!t.mine || true), turns = again ? 1 : +(t.room.turns || 1), chat = $('.world .chat'), pr = preset(); if (!t.log.length) chat.innerHTML = '';
  if (!again) { t.mine = own; t.round = 0; t.spent = 0; } s.text = ''; t.focus = null; s.open = null; s.kind = null; t.ready = false; s.busy = 'Sitting down'; K.layout();
  const me = { me: 1, html: q.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])) }; t.log.push(me); chat.insertAdjacentHTML('beforeend', turnHTML(me)); const b = chat.lastElementChild; b.classList.add('wait'); chat.scrollTop = 1e6; const g = goo.size(), y = chat.offsetTop + Math.min(chat.clientHeight - 20, b.offsetTop - chat.scrollTop + b.offsetHeight / 2); A.tia?.state('deliberating'); await K.fly(id, g.W - 60, y); goo.drop('seed', { x: g.W - 60, y }); b.classList.remove('wait');
  for (let r = 0; r < turns; r++, t.round++) for (const [k, p] of t.seats.entries()) {
    const m = modelOf(p), last = r === turns - 1 && k === t.seats.length - 1; t.now = p; s.busy = `${NAME[p]} is thinking`; goo.accent(accent(p)); A.tia?.world(3, accent(p)); lanes({ phone: 'Shows whoever has the floor', home: `Holds the keys. Sends ${NAME[p]} what the others said`, paid: `${m.label} has the floor` }); K.layout(); await wait(760, id);
    for (const x of t.log) x.open = false; for (const e of chat.querySelectorAll('.turn.open')) { e.classList.remove('open'); e.setAttribute('aria-expanded', false); }
    const pool = SM.table[p], x = { p, model: m.label, text: '', open: true }; t.log.push(x); chat.insertAdjacentHTML('beforeend', turnHTML(x, t.log.length - 1)); const el = chat.lastElementChild, tt = el.querySelector('.tt'); s.busy = `${NAME[p]} has the floor`; K.layout(); const gr = goo.get('r:' + p); if (gr) goo.poke(gr.x, gr.y, .5); bloop(.3 + k * .08); A.tia?.state('speaking'); A.tia?.ripple();
    const text = t.mine ? `This is where ${NAME[p]} would answer${r || k ? ', having heard the others' : ''}. The prototype doesn’t call anyone.` : pool[Math.min(t.round, 2)]; for (const w of text.split(/(?<= )/)) { x.text += w; tt.append(w); chat.scrollTop = 1e6; await wait(30, id); }
    if (pr.verdict && (pr.verdict.policy === 'per-seat-final' ? r === turns - 1 : last)) { const v = pr.verdict.values; x.verdict = 'Verdict: ' + (v ? WORDS[v.find(z => WORDS[z])] || v[0] : 'get permission first, high confidence'); if (v?.includes('READY_FOR_HUB')) t.ready = true; el.insertAdjacentHTML('beforeend', `<span class="vd">${x.verdict}</span>`); chat.scrollTop = 1e6; }
    const rt = m.rate; if (rt) t.spent += ((900 + t.log.length * 160) * rt[0] + 500 * rt[1]) / 1e6; A.tia?.state('deliberating'); await wait(280, id);
  }
  t.now = null; s.busy = null; s.kind = 'said'; goo.accent(PURPLE); A.tia?.world(3, PURPLE); A.tia?.state('rest'); lanes({ phone: 'The floor is yours', home: `Saved to the same Roundtable your Mac has, with a receipt: ${money(t.spent)}` }); K.layout();
}
async function sumUp() { const s = S(), t = T(), id = A.begin(), chat = $('.world .chat'); s.busy = 'She’s reading it back'; K.layout(); A.tia?.state('processing'); lanes({ home: 'She reads the whole table and says it once', phone: 'Could say it out loud instead' }); try { await wait(900, id); for (const e of chat.querySelectorAll('.turn.open')) e.classList.remove('open'); const x = { sum: '' }; t.log.push(x); chat.insertAdjacentHTML('beforeend', '<div class="her sumup"><p></p></div>'); const q = chat.lastElementChild.firstElementChild; A.tia?.state('speaking'); A.talkLevel(1); const text = t.mine ? 'I’d boil it down to a sentence or two for you here, boss.' : SM.sum; for (const w of text.split(/(?<= )/)) { x.sum += w; q.append(w); chat.scrollTop = 1e6; await wait(70, id); } A.talkLevel(0); A.tia?.state('rest'); s.busy = null; K.layout(); } catch (e) { A.talkLevel(0); if (e !== 'cut') console.error(e); } }
A.views.addEventListener('click', e => { const b = e.target.closest('[data-turn]'); if (!b) return; const x = T()?.log[+b.dataset.turn], on = b.classList.toggle('open'); if (x) x.open = on; b.setAttribute('aria-expanded', on); });

/* ── her brains ── */
const N1 = { maxTokens: 'Max tokens', guardrails: 'Guardrails', thinkingLevel: 'Thinking', startSensitivity: 'Speech start', endSensitivity: 'Speech end', silenceMs: 'Silence', prefixPaddingMs: 'Padding' };
const conv = (c, def) => { const when = c.binding === 'turn' ? 'Used from her next reply.' : 'Used from her next session.', note = (c.hint ? c.hint + ' ' : '') + when; if (c.kind === 'number') return { id: c.key, name: N1[c.key] || c.label, full: c.label, type: 'slide', min: c.min, max: c.max, step: c.step, def: def?.[c.key] !== undefined ? def[c.key] : c.defaultValue, nul: c.nullLabel || null, start: c.key === 'maxTokens' ? 512 : c.key === 'topK' ? 64 : undefined, unit: c.unit ? ' ' + c.unit : '', note, show: c.offAtStart ? v => v === null ? 'Off' : String(v) : undefined }; return { id: c.key, name: N1[c.key] || c.label, full: c.label, type: 'pick', opts: c.options.map(o => o.label), def: c.options.find(o => o.value === c.defaultValue).label, note, stay: 1, only: c.onlyWhen }; };
const LOCAL = { Qwen: ['Qwen 3.5 4B', [1, .42, 0], null], Gemma: ['Gemma 4 E4B', [.23, .51, .96], { temperature: .6, topK: 64 }] };
const secs = () => { const b = A.brainNow(); const loc = Object.keys(LOCAL).find(k => b.startsWith(k)); if (loc) return [[loc, LOCAL[loc][0]], ['apple', 'Apple on-device']]; if (/Paid Cloud/.test(b)) return [['paid', paid().label], ['apple', 'Apple on-device']]; if (/^Apple/.test(b)) return [['apple', 'Apple on-device']]; if (/^Gemini Live/.test(b)) return [[/Free/.test(b) ? 'gemFree' : 'gemPaid', 'Gemini Live']]; return []; };
const B = () => K.mem('brain').vals, OUT = { '1K': 1024, '2K': 2048, '4K': 4096, '8K': 8192, '16K': 16384 };
const paid = () => { const v = B().paid || {}, p = v.provider === 'Claude' ? 'anthropic' : 'gemini', l = L2.paid.filter(m => m.p === p); return l.find(m => m.label === v.model) || l.find(m => m.id === (p === 'gemini' ? 'gemini-4-hydrogen' : 'claude-sonnet-5-5')); };
const secTint = id => LOCAL[id]?.[1] || (id === 'paid' ? glow(paid().p) : /^gem/.test(id) ? glow('gemini') : [.74, .82, 1]);
const brainVals = () => (S().vals[S().sec || 'none'] ??= {});
function brainCtls() {
  const id = S().sec; if (!id) return []; if (LOCAL[id]) return L2.sections.local.map(c => conv(c, LOCAL[id][2])); if (id === 'apple') return L2.sections.apple.map(c => conv(c)); if (/^gem/.test(id)) { const v = B()[id] || {}; return L2.sections.gemini.map(c => conv(c)).filter(c => !c.only || v.model === 'Live 1'); }
  const m = paid(), list = L2.paid.filter(x => x.p === m.p); return [pick('provider', 'Provider', ['Claude', 'Gemini'], 'Gemini', { stay: 1 }), { id: 'model', name: 'Model', type: 'pick', opts: list.map(x => x.label), def: m.label, rows: Object.fromEntries(list.map(x => [x.label, `${x.name} up to ${fold(x.levels.at(-1))}${x.fast ? ', has Fast mode' : ''}`])), show: v => v.replace(/^(Claude|Gemini) /, ''), stay: 1 }, pick('level', m.name, m.levels, m.spoken, { note: `Starts at ${fold(m.spoken)}, the quickest for a spoken answer. ${m.def} is its own default.` }), pick('out', 'Output', Object.keys(OUT), '4K', { note: 'The most she may write in one answer, in tokens.' }), { id: 'tools', name: 'Its own tools', type: 'many', opts: m.tools, def: [], stay: 1, note: 'On top of her own tools. Each use is billed.' }, ...(m.fast ? [flip('fast', 'Fast mode', false)] : [])];
}
const brainTint = () => { const b = A.brainNow(); return S().sec ? secTint(S().sec) : /Grok/.test(b) ? glow('xai') : [.74, .82, 1]; };
function brainBody() { let e = goo.get('body')?.el; if (!e?.classList.contains('bz')) e = make('bz', '<i class="dt"></i><div><b></b><small></small></div><button data-st="defaults">Defaults</button>'); return e; }
function dressBrain(e) { const b = A.brainNow(), v = brainVals(), chg = brainCtls().some(c => JSON.stringify(val(c)) !== JSON.stringify(c.def)); e.querySelector('.dt').style.setProperty('--d', css(brainTint())); e.querySelector('b').textContent = b; e.querySelector('small').textContent = !S().sec ? /Grok/.test(b) ? 'Nothing to set. xAI decides the rest' : 'Nothing to set here' : chg ? 'Yours, saved on your Mac' : /Private Cloud/.test(b) ? 'Apple sets its cloud’s own' : 'As it comes'; e.querySelector('button').hidden = !chg; void v; return 62; }
function brainPicked() { const s = K.mem('brain'), l = secs(), b = A.brainNow(); if (s.card !== b || !l.some(x => x[0] === s.sec)) { s.card = b; s.sec = l[0]?.[0] || null; s.open = null; } }

/* ── taps ── */
function click(k, a) {
  const s = S(), t = T(); if (k === 'p' && s.phase === 'ring') { a === 'table' ? sit() : toggle(a); return true; } if (k === 'p' && a === 'table') { open([]); return true; } if (k === 'addone') { if (s.busy) return true; if (!t) { const p = s.prov, log = s.chat[p]; s.table = table([p]); s.table.model[p] = s.model[p]; s.table.vals[p] = { ...(s.vals[p] || {}) }; if (log?.length) s.table.carried = p; } open(); return true; }
  if (k === 'sit') { sit(); return true; } if (k === 'rim') { if (s.open === 'table') s.open = null; if (t?.focus === a && s.open === null && k === 'rim') { focus(a); return true; } focus(a); return true; } if (k === 'mod') { K.open('seat', 'l:model'); return true; } if (k === 'seat' && t) { if (!s.busy) { t.focus = null; K.open('table'); } return true; }
  if (k === 'mode') { t.room.mode = a; bloop(.5); K.layout(); return true; } if (k === 'every') { every(a); return true; } if (k === 'need') { if (a === 'add') open(); else { t.focus = 'room'; K.open('producer', 'l:needproducer'); } return true; } if (k === 'sum') { sumUp(); return true; } if (k === 'round') { const id = A.begin(); discuss(id, true).catch(e => { if (e !== 'cut') console.error(e); }); return true; }
  if (k === 'tohub') { K.open('brief', 'act:hub'); return true; } if (k === 'starthub') { s.open = null; bloop(.7); const x = { sum: 'It’s with the Hub, boss. The Lead’s planning, and I’ll bring you the plan before anything runs.' }; t.log.push(x); $('.world .chat').insertAdjacentHTML('beforeend', turnHTML(x)); $('.world .chat').scrollTop = 1e6; t.ready = false; lanes({ phone: 'Sent your brief', home: 'The Lead plans it, and stops there until you press Go' }); K.layout(); return true; }
  if (k === 'defaults') { s.vals[s.sec] = {}; s.open = null; bloop(.3, 'in'); lanes({ phone: 'Put this one back as it comes', home: 'Saved' }); K.layout(); return true; } if (k === 'abil') { A.play('settings'); return true; }
  if (k === 'set' && K.world === 'brain' && s.open === 'provider') { B().paid = { ...(B().paid || {}), provider: a, model: undefined, level: undefined, tools: undefined }; bloop(.55); lanes({ home: `Holds your ${a} key`, phone: 'Swapped the controls for the ones it has' }); goo.accent(brainTint()); K.layout(); return true; }
  if (k === 'set' && K.world === 'brain' && s.open === 'model' && s.sec === 'paid') { B().paid = { ...(B().paid || {}), model: a, level: undefined, tools: undefined }; bloop(.55); K.layout(); return true; } return false;
}
return { note: k => said?.key === k ? said.text : '', alone, hush() { said = null; }, ring, open, toggle, sit, recall, nowTable, items, lobes, key, who, everyone, panel, focus, discuss, drawTable, tableCost, money: moneyLine, roomCtls, seatCtls, brainCtls, brainVals, brainTint, brainBody, dressBrain, brainPicked, click, needs, stop() { const t = T(); if (t) { t.now = null; if (t.log.some(x => x.p)) S().kind = 'said'; goo.accent(PURPLE); } }, table };
};
