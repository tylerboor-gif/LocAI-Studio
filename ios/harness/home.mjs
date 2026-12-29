// A pretend Mac for the iPhone app's tests: node ios/harness/home.mjs <golden.json> [port]
// The link, the pairing and Remote access are LocAI's real ones (tests/support/pocket-app/rig.mjs says what is made up: her mind, her voice, the pictures, the prices are the real
// record's). A second port turns its switches, as someone at the Mac would. It listens on this machine alone and holds nothing of anyone's.
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(process.env.LOCAI_ROOT ?? join(import.meta.dirname, '../..')), from = (p) => import(pathToFileURL(join(root, p)).href);
const [{ startRig }, { openWindow }] = await Promise.all([from('tests/support/pocket-app/rig.mjs'), from('tests/support/pocket-app/window.mjs')]);
const { composer } = JSON.parse(readFileSync(process.argv[2], 'utf8')), control = Number(process.argv[3] ?? 8931);
const sha = (s) => createHash('sha256').update(s).digest('hex');
/* a Shelf of made-up files */
const files = realpathSync(mkdtempSync(join(tmpdir(), 'tia-shelf-'))); mkdirSync(join(files, 'Trips')); writeFileSync(join(files, 'Trips/Parking options.md'), '# Parking\n\n- Central lot, 3 days, **$84**\n- Economy 4, 3 days, $51\n'); writeFileSync(join(files, 'Design review.txt'), 'Two o\'clock. Bring the second drawing.\n'); writeFileSync(join(files, 'Reading list.md'), '# To read\n\n1. The one about tides\n');
for (const [f, days] of [['Trips/Parking options.md', 2], ['Design review.txt', 1], ['Reading list.md', 3]]) { const t = new Date(Date.now() - days * 86_400_000); utimesSync(join(files, f), t, t); }
const { createShelf } = await from('scripts/tai-store/shelf.mjs'), kept = createShelf({ dir: mkdtempSync(join(tmpdir(), 'tia-shelf-state-')), locationPolicy: () => null, volumeCheck: async () => ({ verdict: 'local', detail: 'An internal drive.' }) });
const pre = await kept.preview(files), added = await kept.add({ path: files, previewDigest: pre.body.digest }); if (added.code !== 200) throw new Error(JSON.stringify(added.body));
const shelf = { folders: () => kept.status().folders.filter((f) => f.state === 'active').map((f) => ({ id: f.id, name: f.label })), scan: (id) => kept.scan(id), read: (id, rel) => kept.read(id, rel) };
const html = '<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width"><style>body{font:20px -apple-system;margin:2rem;background:#10162c;color:#f4f6fc}input{font:inherit;width:6rem}</style><h1>Tip calculator</h1><p>Bill <input id=b value=48></p><p id=t></p><script>const f=()=>t.textContent="20% is $"+(b.value*.2).toFixed(2);b.oninput=f;f()</script>';
const review = { html, files: {}, cards: [
  { jobId: 'j1', artifactId: 'a1', revision: 2, contentHash: sha(html), kind: 'interactive-web', title: 'Tip calculator', line: 'A page that works out a tip. Finished, waits for your look.', checks: { passed: 5, of: 5, notes: [] }, workers: [{ role: 'Builder', provider: 'anthropic', model: 'Claude Opus 5.6' }], spentUsd: 0.42, actions: ['accept', 'revise', 'reject'], body: { kind: 'interactive-web', entry: 'index.html', files: ['index.html'] } },
  { jobId: 'j2', artifactId: 'task:t9', revision: 1, contentHash: sha('two'), kind: 'answer', title: 'Which lot is nearer', line: 'An answer. Accepted.', checks: { passed: 1, of: 1, notes: [] }, workers: [{ role: 'Researcher', provider: 'gemini', model: 'Gemini 4 Argon' }], spentUsd: 0.03, actions: [], settled: 'accepted', body: { kind: 'answer', text: 'The Central lot is a six minute walk. Economy 4 needs the shuttle.' } }] };

let rig, w;
/** A Mac that has never seen a phone. */
async function fresh() { const old = [w, rig]; rig = await startRig({ shelf, times: { pongWithin: 12_000 } /* the pretend window speaks every 8 s and does not answer a ping, so with 5 s it was cut after a minute and a half */ }); w = await openWindow(rig, { composer, review: { ...review, cards: structuredClone(review.cards) } }); old[0]?.close(); await old[1]?.close(); return { home: new URL(rig.url).origin }; }
await fresh();
// What a failed journey needs to know: when the LocAI window came and went, what it was asked, and how long this machine left us without a turn.
let was = '', told = 0, turn = Date.now(), holder = w, back = false; setInterval(async () => {
  const say = (...x) => console.log(new Date().toISOString().slice(11, 23), ...x), late = Date.now() - turn - 250; turn = Date.now(); if (late > 700) say('stood still for', late, 'ms');
  if (holder !== w) { holder = w; told = 0; say('a new Mac'); } while (told < w.asked.length) say('asked', w.asked[told++].kind);
  const l = (await rig.mac())?.link, is = `windows ${l?.windows}, awake ${l?.chrome?.awake}`; if (is !== was) say(was = is);
  // One answer 3 s late, and the link takes the window for asleep until it is shown again (scripts/remote/tia-link.mjs, askWindow). Here somebody then looks at it, and it is written down.
  if (l?.chrome?.awake === false && holder === w && !back) { back = true; say('the window counts as asleep; it is shown again'); try { await holder.reopen(); } catch (e) { say(String(e)); } back = false; }
}, 250).unref();
const switches = {
  fresh,
  code: async () => ({ code: await rig.code() }),
  /** the words, as the Mac shows them, and the yes that is said there */
  confirm: async () => { const p = (await rig.mac()).pairs.at(-1); if (!p) throw new Error('nobody waits'); await rig.confirm(p.id); return { words: p.words }; },
  state: () => rig.mac(), card: (q) => { rig.card(q.get('id') ?? `card-${Date.now()}`, q.get('kind') ?? 'plain'); return {}; },
  settled: () => ({ settled: rig.state.settled, controls: rig.state.controls, asked: w.asked.map((a) => a.kind), verdicts: w.verdicts.length }),
  zero: (q) => { rig.zero(q.get('on') === '1'); return {}; }, listening: (q) => { rig.macListening(q.get('on') === '1'); return {}; }, lock: (q) => { w.locked = q.get('on') === '1'; return {}; },
  revoke: async () => { const s = await rig.mac(); const d = s.devices?.find((x) => !x.revokedAt); return new Promise((r) => rig.remote.handleLocal(new URL('http://x/tai/remote/devices/revoke'), { method: 'POST' }, (code, b) => r(b), async () => ({ body: { id: d?.id } }))); },
};
createServer(async (q, s) => {
  const u = new URL(q.url, 'http://x'), f = switches[u.pathname.slice(1)];
  try { const b = f ? await f(u.searchParams) : { home: new URL(rig.url).origin }; s.writeHead(200, { 'content-type': 'application/json' }); s.end(JSON.stringify(b ?? {})); } catch (e) { s.writeHead(500); s.end(JSON.stringify({ error: String(e?.stack ?? e) })); }
}).listen(control, '127.0.0.1', () => console.log(JSON.stringify({ home: new URL(rig.url).origin, control: `http://127.0.0.1:${control}` })));
