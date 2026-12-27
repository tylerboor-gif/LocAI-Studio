// v6.8.8.14 session 2 — a pretend LocAI window on the pretend Mac's real TIA Link (./rig.mjs): it holds the composer contract it is given (the test builds the real one), says what a
// make or an ask costs, makes pictures of plain colour, answers in words, and keeps a Gallery of `days`. What the real window does instead is src/utils/tai/link/worldsDesk.ts.
import { createServer } from 'node:http';
import { deflateSync } from 'node:zlib';
import { crc32 } from 'node:zlib';
import { helloBody, openLine } from '../linkClient.mjs';
import { LINK } from '../../../scripts/remote/tia-link-protocol.mjs';

/** A small PNG of one colour running into another. */
export function picture(hue, w = 48, h = 48) {
  const raw = Buffer.alloc((w * 3 + 1) * h), c = (k, x, y) => Math.round(128 + 110 * Math.sin(hue + k * 2.1 + (x / w) * 1.6 + (y / h) * 2.2));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) raw[y * (w * 3 + 1) + 1 + x * 3 + k] = c(k, x, y);
  const chunk = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length); b.write(t, 4); d.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + d.length)) >>> 0, 8 + d.length); return b; }, head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  return `data:image/png;base64,${Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]).toString('base64')}`;
}
const pause = ms => new Promise(r => setTimeout(r, ms)), dayOf = back => { const d = new Date(); d.setDate(d.getDate() - back); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const SUBJECTS = ['a small red boat on black water', 'fog over the hills at first light', 'a lighthouse in rain', 'three paper cranes on a window sill', 'the kitchen at night, one lamp on', 'an orange tree in snow', 'an empty tennis court'], SHAPES = [1, 1.5, 0.667, 1.778, 0.75, 1, 1.333];
/** `per`: how many pictures on each of the days, counted back from today. */
export function wallOf(per = [[0, 5], [1, 9], [4, 3], [12, 14], [33, 21], [70, 8], [130, 17]]) {
  let n = 0; const all = [];
  for (const [back, count] of per) for (let i = 0; i < count; i++, n++) { const ratio = SHAPES[n % 7], prompt = SUBJECTS[n % 7]; all.push({ id: `pic-${String(n).padStart(3, '0')}`, day: dayOf(back), at: Date.now() - back * 86_400_000 - i * 60_000, ratio, prompt, label: 'Grok Imagine Image 2.0', provider: 'xai', hue: n * .7, ...(n % 11 === 7 ? { seconds: 6 } : {}) }); }
  return all;
}

/** `rig.link` and what the window should be. Returns its switches: `asleep`, `locked`, `quote`, `slow`, and what it was asked. */
export async function openWindow(rig, { composer, wall = wallOf(), capabilities = ['generate', 'interact', 'roundtable', 'gallery'], mind = true, /** v6.8.8.14 s3: { cards, html, files: { name: Buffer } }: the Hub's results, told and judged as hubReviewCard.ts's desk does */ review = null, /** what the real window says to a whole table (worldsDesk.ts TABLE_LATER) */ tableLater = 'Not in this build.' }) {
  const { link } = rig, server = createServer((q, s) => { s.writeHead(404); s.end(); }), socks = new Set(); server.on('connection', s => { socks.add(s); s.on('close', () => socks.delete(s)); }); server.on('upgrade', (q, s, head) => link.handleLocalUpgrade(q, s, head));
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const port = server.address().port;
  let ticket; link.handleLocal(new URL('http://127.0.0.1/tai/link/ticket'), { method: 'POST', headers: { origin: 'http://localhost:5173', 'x-locai-client': 'locai-app' } }, (code, b) => { ticket = b.ticket; });
  const W = { asked: [], /** by kind: answered only once this resolves */ wait: {}, /** by kind: done, and the answer to the request itself never given (what comes of it is still said) */ mute: new Set(), locked: false, pin: '2468', quote: null, slow: 60, refuse: null, wall, stopped: new Set(), /** v6.9 S2: his own pictures, as they came */ added: [] }; let line, seen = 0, made = 0;
  const small = p => p.thumb ??= picture(p.hue, Math.round(36 * Math.sqrt(p.ratio)), Math.round(36 / Math.sqrt(p.ratio))), said = p => ({ id: p.id, at: p.at, prompt: p.prompt, label: p.label, provider: p.provider, ratio: p.ratio, ...(p.seconds ? { seconds: p.seconds } : {}) });
  const publish = (type, body) => line.send('tab.publish', { type, body });
  async function make({ id, request: r }) {
    const n = Number(r.values?.count) || 1, ratio = ((m) => (m ? m[1] / m[2] : 1))(/^(\d+)[:x*](\d+)$/.exec(String(r.values?.shape ?? '')));
    for (const [line2, percent] of [['Asking the model', 10], ['Making it', 55]]) { publish('make.progress', { makeId: id, line: line2, percent }); await pause(W.slow * 6); if (W.stopped.has(id)) return publish('make.done', { makeId: id, ok: false, stopped: true, line: 'Stopped.', spentUsd: 0 }); }
    while (W.holdMake && !W.stopped.has(id)) await pause(30);   // a test looks at it while it is being made
    if (W.stopped.has(id)) return publish('make.done', { makeId: id, ok: false, stopped: true, line: 'Stopped.', spentUsd: 0 });
    const pictures = Array.from({ length: n }, () => { const p = { id: `made-${++made}`, day: dayOf(0), at: Date.now(), ratio: Math.round(ratio * 1000) / 1000, prompt: r.prompt, label: r.model, provider: r.provider, hue: 40 + made }; W.wall = [p, ...W.wall]; return { id: p.id, thumb: small(p), ratio: p.ratio }; });
    publish('make.done', { makeId: id, ok: true, line: n > 1 ? `${n} pictures` : 'Made', spentUsd: 0.02 * n, pictures });
  }
  async function answer({ id, request: r }) {
    while (W.holdAsk) await pause(30);
    const label = W.composer.interact.models.find(m => m.provider === r.provider && m.model === r.model)?.label ?? r.model;
    const words = `You asked: ${r.text}\n\nHere is a plain answer, in two short paragraphs, from ${r.model}.`.split(/(?<= )/); let text = '';
    for (const w of words) { text += w; publish('ask.delta', { askId: id, text: w }); await pause(W.slow / 3); if (W.stopped.has(id)) return publish('ask.done', { askId: id, ok: true, stopped: true, text, label, spentUsd: 0.001, conversation: 'conv-1' }); }
    publish('ask.done', { askId: id, ok: true, text, label, spentUsd: 0.0123, conversation: 'conv-1' });
  }
  const locked = () => (W.locked ? { ok: false, code: 'locked', reason: 'Your Gallery is locked on your Mac.', result: { pin: true } } : null), byId = id => W.wall.find(p => p.id === id);
  const answers = {
    'work.quote': () => W.refuse ?? { ok: true, result: { usd: W.quote ?? 0.02 } }, make: b => { void make(b); return { ok: true, result: { makeId: b.id } }; }, ask: b => { if (b.surface === 'roundtable') return { ok: false, code: 'not-in-this-build', reason: tableLater }; void answer(b); return { ok: true, result: { askId: b.id, conversation: 'conv-1' } }; }, 'work.stop': b => { W.stopped.add(b.id); return { ok: true }; },
    'gallery.days': () => locked() ?? { ok: true, result: { days: [...new Set(W.wall.map(p => p.day))].map(day => ({ day, items: W.wall.filter(p => p.day === day).map(p => (p.seconds ? [p.id, p.ratio, p.seconds] : [p.id, p.ratio])) })), total: W.wall.length, shown: W.wall.length } },
    'gallery.thumbs': b => locked() ?? { ok: true, result: { items: b.ids.map(byId).filter(Boolean).map(p => ({ ...said(p), thumb: small(p) })) } }, 'gallery.open': b => { const p = byId(b.id); return locked() ?? (p ? { ok: true, result: { ...said(p), dataUri: picture(p.hue, 120, Math.round(120 / p.ratio)), name: `${p.id}.png`, whole: b.full === true } } : { ok: false, code: 'not-found', reason: 'That picture is not in your Gallery any more.' }); },
    // v6.9 S2: as worldsGallery.ts redoOf answers: a clip with its own maker, and `made from` (wall item `from`: hues) as names with small copies, never the originals.
    'gallery.redo': b => { const p = byId(b.id); if (locked() || !p) return locked() ?? { ok: false, code: 'not-found', reason: 'That picture is not in your Gallery any more.' }; const sources = (p.from ?? []).map((hue, index) => ({ gallerySource: { id: p.id, index }, thumb: picture(hue, 45, 30), ratio: 1.5 })), more = sources.length ? { sources } : {}, clip = !!p.seconds;
      const m = W.composer.generate.models.find(x => x.provider === 'xai' && x.controls && x.kinds.includes('video') === clip && (x.sources?.max ?? 0) >= sources.length && (clip || x.model === 'grok-imagine-image-2.0')); if (p.retired || !m) return { ok: false, code: 'retired', reason: 'What made it cannot be used from here any more. Your words are kept: pick who makes it now.', result: { prompt: p.prompt, ratio: p.ratio, ...(clip ? { video: true } : {}), ...more } };
      return { ok: true, result: { provider: 'xai', model: m.model, label: m.label, prompt: p.prompt, values: clip ? { duration: p.seconds, resolution: '720p' } : { shape: p.ratio > 1.2 ? '16:9' : p.ratio < .9 ? '9:16' : '1:1' }, ratio: p.ratio, ...more } }; },
    'gallery.may': () => locked() ?? { ok: true }, 'gallery.add': b => { if (locked()) return locked(); const ratio = Math.round(b.width / b.height * 1000) / 1000, p = { id: `own-${++made}`, day: dayOf(0), at: Date.now(), ratio, prompt: b.prompt || 'Added from your iPhone', label: 'Added by you', provider: 'local', hue: 60 + made }; W.added.push({ ...b, dataUri: b.dataUri.slice(0, 40), bytes: Buffer.from(b.dataUri.split(',')[1], 'base64').length }); W.wall = [p, ...W.wall]; return { ok: true, result: { id: p.id, ratio, day: p.day } }; },
    'gallery.find': b => locked() ?? { ok: true, result: { ids: W.wall.filter(p => b.query.toLowerCase().split(/\W+/).some(w => w.length > 3 && p.prompt.includes(w))).map(p => p.id), by: 'meaning' } }, 'gallery.unlock': b => (b.pin === W.pin ? (W.locked = false, { ok: true }) : { ok: false, code: 'locked', reason: 'That is not the PIN.', result: { pin: true } }),
  };
  if (review) Object.assign(answers, {
    // The window's own gate: it never takes a rejection or an accept of code from a phone, and never an answer about content that has moved on.
    verdict: b => { const c = W.cards.find(x => x.jobId === b.jobId && x.artifactId === b.artifactId); if (b.remote && (b.action === 'reject' || (b.action === 'accept' && c?.kind === 'code'))) return { ok: false, code: 'mac-only', reason: 'That is answered on your Mac.' }; if (!c || c.revision !== b.revision || c.contentHash !== b.contentHash) return { ok: false, code: 'stale', reason: 'That result has changed since you looked at it.' }; if (W.fail) return { ok: false, code: W.fail, reason: 'The Hub did not say how that ended.' }; W.verdicts.push(b); return { ok: true }; },
    run: b => (b.file ? { ok: true, result: { base64: review.files[b.file].toString('base64'), name: b.file } } : { ok: true, result: { html: review.html, title: W.cards.find(c => c.jobId === b.jobId)?.title ?? 'Result' } }),
  });
  const look = () => { while (seen < line.got.length) { const m = line.got[seen++]; if (m.type !== 'tab.request') continue; const { requestId, kind, body } = m.body; W.asked.push({ kind, body }); if (W.asleep) continue; line.send('tab.ack', { requestId }); void Promise.resolve(W.wait[kind]).then(() => answers[kind]?.(body) ?? rig.mind.ask(kind, body)).then(r => { if (!W.mute.has(kind)) line.send('tab.result', { requestId, ...r }); }); } };
  async function open() { seen = 0; link.handleLocal(new URL('http://127.0.0.1/tai/link/ticket'), { method: 'POST', headers: { origin: 'http://localhost:5173', 'x-locai-client': 'locai-app' } }, (code, b) => { ticket = b.ticket; }); line = await openLine({ port, path: LINK.path.local, protocols: [LINK.subprotocol, `${LINK.ticketPrefix}${ticket}`], headers: { Host: `127.0.0.1:${port}`, Origin: 'http://localhost:5173' } }); line.socket.on('data', () => queueMicrotask(look)); line.send('hello', helloBody({ window: { id: 'window-0001', mind, visible: true, capabilities: review ? [...capabilities, 'hub-review'] : capabilities } })); await line.until(m => m.type === 'welcome', 'welcome'); W.composer = composer; rig.state.say = publish; if (composer) publish('composer', composer); if (review) publish('review', { cards: W.cards }); }
  W.verdicts = []; W.cards = review?.cards ?? [];
  await open(); const beat = setInterval(() => { try { line.send('ping'); } catch { /* shut */ } }, 8000); beat.unref();   // as every LocAI page says it is still there
  return Object.assign(W, { publish, /** the Hub's results changed */ tellCards: cards => { W.cards = cards; publish('review', { cards }); }, /** Chrome is closed, and opened again */ shut: () => { rig.state.say = null; line.cut(); }, reopen: open, renew: c => { W.composer = c; publish('composer', c); }, close: () => { clearInterval(beat); line.cut(); for (const s of socks) s.destroy(); server.close(); } });
}
