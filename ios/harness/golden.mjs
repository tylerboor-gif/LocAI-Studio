// What LocAI's own code answers, for the iPhone's Swift to be held to: node ios/harness/golden.mjs <out.json>
// It runs the web app's rules (src/pocket/state.ts, composerMath.ts, taiModel.ts, the link's contract) over made-up values and writes down what came out. TIAKitTests runs the
// Swift ones over the same values. Nothing here is a copy: a rule that changes in LocAI changes this file, and the Swift that has not followed fails.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(process.env.LOCAI_ROOT ?? join(import.meta.dirname, '../..')), out = process.argv[2];
if (!out) throw new Error('Say where to write it.');
const dir = mkdtempSync(join(tmpdir(), 'tia-golden-'));
/** Vite's own way to name a file (`?url`, `?raw`, `?worker`): nothing read here uses one. */
const vite = { name: 'vite', setup(b) { b.onResolve({ filter: /\?(url|raw|worker)/ }, (a) => ({ path: a.path, namespace: 'vite' })); b.onLoad({ filter: /.*/, namespace: 'vite' }, () => ({ contents: 'export default ""' })); } };
async function load(entry) {
  const file = join(dir, `${entry.replace(/\W/g, '_')}.mjs`);
  await build({ stdin: { contents: `export * from ${JSON.stringify(`./${entry}`)};`, resolveDir: root, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: file, logLevel: 'error', plugins: [vite], loader: { '.css': 'empty', '.svg': 'text', '.md': 'text' }, define: { 'import.meta.env': '{}' } });
  return import(pathToFileURL(file).href);
}
const [math, contract, state, graph, protocol, rules, identity] = await Promise.all(['src/utils/tai/link/composerMath.ts', 'src/utils/tai/link/composerContract.ts', 'src/pocket/state.ts', 'src/components/tai/taiModel.ts', 'scripts/remote/tia-link-protocol.mjs', 'scripts/remote/link-rules.mjs', 'scripts/remote/link-identity.mjs'].map(load));
let seed = 20261229; const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, one = (l) => l[Math.floor(rnd() * l.length)];

/* the texts a signature covers */
const odd = [0, 1, -1, 0.1, 1e21, 1.5e-7, 123456789012, 0.000001, 1e-7, 5e-324, 1.7976931348623157e308, 100, 0.30000000000000004, 1234.5678, 12e20, -0.05], strings = ['', 'plain', 'é e\u0301', 'a\nb', 'a\r\nb', 'tab\there', 'q"\\/', '\u0001\u001f\u007f', 'zero\u200bwidth \u202e turned', '😀 \u{1F9FF}', '\u2028x\u2029', '\ufeff'];
const canonical = [{ b: 1, a: [true, null, { z: 'é', A: '' }] }, { numbers: odd }, { strings }, { 'é': 1, z: 2, Z: 3, 'ａ': 4, '😀': 5, '\uffee': 6 }].map((v) => ({ value: v, text: protocol.canonicalJson(v) }));
const approvals = ['sense.calendar.create', 'mac.app.open', 'tai_reminder_create', 'someone.else\nx'].flatMap((capabilityId, i) => strings.map((s, k) => ({ requestId: `r-${i}-${k}`, capabilityId, arguments: { title: s, count: odd[k], list: [s, 1], empty: '', none: null, [`k${s}`]: true }, terms: k % 2 ? { price: odd[k + 1], where: s } : null, page: k % 3 ? null : { url: 'https://example.com', title: s }, control: null })))
  .map((a) => { const shown = rules.shownText(a), challenge = 'c'.repeat(43); return { approval: a, shown, challenge, digest: createHash('sha256').update(protocol.canonicalJson(protocol.approvalRecord(a, shown, challenge))).digest('hex') }; });
const pair = { code: 'AB12CD34', homeKey: 'home-key', deviceKey: 'device-key', homeNonce: 'n1', deviceNonce: 'n2' }, pairing = { ...pair, words: identity.pairingWords(pair), seal: identity.pairingSeal(pair.deviceKey, pair.deviceNonce) };

/* what things cost, over the real record of this LocAI */
const composer = await contract.composerContract({ date: '2026-12-29' }), makes = [], asks = [];
const junk = [undefined, null, 'nope', 7.3, true, []];
for (const m of composer.generate.models) {
  if (!m.controls) continue; const f = { controls: m.controls, quote: m.quote ?? null };
  for (let k = 0; k < 14; k++) {
    const sources = Math.min(k % 3, m.sources?.max ?? 0), values = Object.fromEntries(m.controls.map((c) => [c.id, k === 0 ? undefined : k % 5 === 4 ? one(junk) : c.options ? one(c.options).value : c.kind === 'range' ? Math.round((c.min + rnd() * (c.max - c.min) * 1.2) * 100) / 100 : c.kind === 'switch' ? rnd() < .5 : 'words'])), fit = math.fitValues(f, values, sources);
    makes.push({ provider: m.provider, model: m.model, sources, values, fit, usd: math.quoteMake(f, fit, sources) });
  }
}
for (const m of composer.interact.models) for (let k = 0; k < 5; k++) { const values = { effort: one([...m.effort.levels, 'nope']), thinking: one([true, false, undefined]), temperature: one([null, 0.333, 9, 'x']), fast: one([true, false]), tools: m.tools.filter(() => rnd() < .5).map((t) => t.id).concat('gone') }, fit = math.fitAsk(m, values), chars = Math.floor(rnd() * 9000); asks.push({ provider: m.provider, model: m.model, values, fit, chars, usd: math.quoteAsk(m, fit, chars) }); }
const amounts = [null, 0, 0.004, 0.005, 0.05, 0.1, 0.125, 0.994, 0.995, 1, 1.005, 2.5, 12.345], limits = [];
for (const usd of amounts) for (const hardStopUsd of [null, 0.05, 1, 2.5]) for (const day of [null, { capUsd: 0, spentUsd: 3, heldUsd: 0 }, { capUsd: 2, spentUsd: 1.2, heldUsd: 0.25 }]) for (const unknownOk of [false, true]) limits.push({ usd, hardStopUsd, day, unknownOk, answer: math.withinLimits(usd, { hardStopUsd, unknownOk, day }) });
/* a whole table, once this LocAI has one */
const tables = math.quoteTable ? [1, 2, 3].map((rounds) => { const seats = composer.roundtable.seats.filter((s) => s.models.length).map((s) => ({ id: s.provider, model: s.models[0], values: math.fitAsk(s.models[0], {}) })), q = math.quoteTable(seats, rounds, 321); return { rounds, chars: 321, seats: seats.map((s) => ({ provider: s.id, model: s.model.model })), usd: q.usd, unpriced: q.unpriced }; }) : [];

/* the picture of her, event by event */
const E = (epoch, seq, type, body, at = 1000 + seq) => ({ v: 1, seq, epoch, type, at, body }), W = (epoch, seq, resume, more = {}) => E(epoch, seq, 'welcome', { protocol: 1, home: { version: '6.9', epoch }, features: ['say', 'spend', 'table'], resume, device: 'iPhone', ...more });
const card = (id) => ({ requestId: id, capabilityId: 'timer.set', arguments: { minutes: 5 }, shown: 'Set a timer\nminutes: 5', tier: 'ordinary', macOnly: false, at: 1, expiresAt: 2 }), need = (id) => ({ id, kind: 'errand', urgency: 'now', line: `need ${id}`, at: 3, target: { space: 'a', view: 'b', id: 'c' } });
const snap = (epoch, seq, more = {}) => E(epoch, seq, 'snapshot', { turns: [], needs: [], approvals: [], notices: [], chrome: { awake: true, capabilities: ['generate'] }, floor: { holder: 'mac' }, composer: null, state: {}, ...more });
const scripts = {
  talk: [W('e1', 5, 'snapshot'), snap('e1', 5, { turns: [{ id: 't1', role: 'user', text: 'hi', at: 1, where: 'home' }], state: { visual: { state: 'rest' }, memory: { count: 4 }, today: { items: [{ id: 'a', kind: 'yours', line: 'Call', at: 9 }] } } }), E('e1', 6, 'turn.user', { turnId: 't2', text: ' what is up ', asked: 'rt-1', where: 'home', from: 'from iPhone' }), E('e1', 7, 'response.started', { responseId: 'r1', turnId: 't2', where: 'home' }), E('e1', 8, 'response.route', { responseId: 'r1', label: 'Apple' }), E('e1', 9, 'response.thought', { responseId: 'r1', text: 'hm' }), E('e1', 10, 'response.delta', { responseId: 'r1', text: 'Not ' }), E('e1', 11, 'response.delta', { responseId: 'r1', text: 'much' }), E('e1', 14, 'response.delta', { responseId: 'r1', text: 'Little', replace: true }), E('e1', 15, 'response.completed', { responseId: 'r1', text: 'Little, boss.', spentUsd: 0.01 }), E('e1', 16, 'response.started', { responseId: 'r2', where: 'home' }), E('e1', 17, 'response.cancelled', { responseId: 'r2', text: 'cut' }), E('e1', 18, 'response.completed', { responseId: 'r9', text: 'from nowhere' })],
  works: [W('e1', 1, 'snapshot'), snap('e1', 1), E('e1', 2, 'make.progress', { makeId: 'm1', line: 'Filming', percent: 20 }), E('e1', 3, 'make.progress', { makeId: 'm1', percent: 60 }), E('e1', 4, 'make.done', { makeId: 'm1', ok: true, line: 'In your Gallery', spentUsd: 0.2, pictures: [{ id: 'p1', ratio: 1.5 }] }), E('e1', 5, 'ask.delta', { askId: 'a1', text: 'one ' }), E('e1', 6, 'ask.delta', { askId: 'a1', text: 'two', ...(math.quoteTable ? { line: 'Past your target' } : {}) }), E('e1', 7, 'ask.done', { askId: 'a1', ok: true, text: 'one two', label: 'Opus', spentUsd: null, conversation: 'c1' }), E('e1', 8, 'make.progress', { makeId: 'm2', line: 'Making it' }), W('e2', 1, 'snapshot'), snap('e2', 1), E('e2', 2, 'make.progress', { makeId: 'm3', line: 'x' }), W('e2', 2, 'delta', { works: [{ id: 'm3', state: 'unknown' }, { id: 'zz', state: 'unknown' }] }), E('e2', 3, 'ask.delta', { askId: 'a2', text: 'p' }), W('e2', 3, 'delta', { works: [{ id: 'a2', state: 'ended', type: 'ask.done', body: { askId: 'a2', ok: false, text: 'p', stopped: true, line: 'Stopped', spentUsd: 0 } }] })],
  cards: [W('e1', 1, 'snapshot'), snap('e1', 1, { needs: [need('n1'), need('n2')], approvals: [card('q1')], notices: [{ id: 'x', text: 'Done', at: 4 }] }), E('e1', 2, 'needs.cleared', { ids: ['n1'] }), E('e1', 3, 'approval.asked', card('q2')), E('e1', 4, 'approval.asked', card('q1')), E('e1', 5, 'approval.settled', { requestId: 'q2', outcome: 'expired' }), E('e1', 6, 'notice', { id: 'x', text: 'again', at: 5 }), E('e1', 7, 'notice', { id: 'y', text: 'New', at: 5 }), E('e1', 8, 'chrome.status', { awake: false, capabilities: [], why: 'asleep' }), E('e1', 9, 'floor', { holder: 'phone', device: 'd' }), E('e1', 10, 'visual', { state: 'listening' }), E('e1', 11, 'sleep', { at: 7, changes: [{ id: 'c1', at: 1, kind: 'k', text: 'moved', reason: 'why', undoneAt: 2 }, { bad: 1 }] }), E('e1', 12, 'errand', { errands: [{ id: 'e', line: 'parking', state: 'open' }] }), E('e1', 13, 'controls', { zeroEgress: false, switches: [{ id: 'cap:x', label: 'X', on: true }] })],
};
if (rules.brainsFor && math.quoteTable) scripts.table = [W('e1', 1, 'snapshot'), snap('e1', 1), E('e1', 2, 'ask.delta', { askId: 'a', text: 'Yes', turnIndex: 0, speaker: 'gpt', label: 'GPT', model: 'g' }), E('e1', 3, 'ask.delta', { askId: 'a', text: '', turnIndex: 0, speaker: 'gpt', label: 'GPT', model: 'g', ended: { speaker: 'gpt', status: 'completed', spentUsd: 0.1 } }), E('e1', 4, 'ask.delta', { askId: 'a', text: 'No', turnIndex: 1, speaker: 'gemini', label: 'Gemini' })];
const tidy = (s) => ({ epoch: s.epoch, seq: s.seq, missed: s.missed, visual: s.visual, turns: s.turns.map((t) => ({ id: t.id, mine: t.role === 'user', text: t.text, at: t.at, done: !!t.done, cancelled: !!t.cancelled, label: t.label ?? null, thought: t.thought ?? null, asked: t.asked ?? null, spentUsd: t.spentUsd ?? null, home: t.where === 'home' })),
  works: Object.values(s.works).map((w) => ({ id: w.id, text: w.text, done: w.done, ok: !!w.ok, lost: !!w.lost, stopped: !!w.stopped, line: w.line ?? null, note: w.note ?? null, percent: w.percent ?? null, spentUsd: w.spentUsd ?? null, conversation: w.conversation ?? null, pictures: (w.pictures ?? []).map((p) => p.id), turns: (w.turns ?? []).map((t) => [t.speaker, t.text, t.status ?? null]) })).sort((a, b) => (a.id < b.id ? -1 : 1)),
  needs: s.needs.map((n) => n.id), approvals: s.approvals.map((a) => a.requestId), settled: Object.fromEntries(Object.entries(s.settled).map(([k, v]) => [k, v.outcome])), notices: s.notices.map((n) => n.id), awake: s.chrome.awake, phone: s.floor.holder === 'phone', today: s.today.map((t) => t.line), errands: s.errands.map((t) => t.line), memories: s.memory?.count ?? null, changes: (s.sleep?.changes ?? []).map((c) => [c.id, !!c.undoneAt]), switches: (s.controls?.switches ?? []).map((x) => [x.id, x.on]), look: [state.lookOf(s, 'ready', false), state.lookOf(s, 'ready', true), state.lookOf(s, 'none', false)] });
const reduced = Object.entries(scripts).map(([name, events]) => { let s = state.EMPTY; const after = events.map((e) => { s = state.reduce(s, e); return tidy(s); }); return { name, events, after }; });

/* what waits for him, counted as Today on the Mac counts it: once this LocAI has that rule (v6.9) */
const truth = existsSync(join(root, 'src/utils/tai/standing/todayTruth.ts')) ? await load('src/utils/tai/standing/todayTruth.ts') : null, waits = [];
if (truth) for (let k = 0; k < 40; k++) {
  const cards = Array.from({ length: k % 3 }, (_, i) => ({ id: `q${i}`, at: i })), needs = Array.from({ length: k % 8 }, (_, i) => { const kind = one(['approval', 'hub-decision', 'hub-finished', 'trigger', 'booking', 'errand']), job = one(['j1', 'j2']); return { id: kind === 'approval' ? `approval:q${i % 4}` : kind === 'hub-finished' ? `hub:${job}:${one(['finished', 'review'])}` : `${kind}:${i}`, kind, urgency: one(['now', 'soon']), line: `Line ${i}${one(['.', ''])}`, at: Math.floor(rnd() * 100), target: { space: 'hub', view: 'v', id: job }, ...(rnd() < .5 ? { says: one(['waits', 'stopped']) } : {}), ...(kind === 'errand' || kind === 'booking' ? { about: one(['errand:1', 'errand:2']) } : {}) }; });
  const r = truth.decisionsOf(needs, cards), say = (d) => ({ id: d.id, at: d.at, now: d.urgency === 'now', n: d.needs.length, line: d.cardId ? null : d.line }); waits.push({ needs, cards, decisions: r.decisions.map(say), finished: r.finished.map(say) });
}

const g = graph.buildTaiGraph(240, 130), body = { pos: [...g.pos].map((v) => Math.round(v * 100) / 100), edges: [...g.edges], cluster: [...g.cluster] };
writeFileSync(out, JSON.stringify({ version: 1, canonical, approvals, pairing, link: protocol.LINK, words: protocol.PAIR_WORDS, composer, makes, asks, limits, tables, reduced, waits, body }));
rmSync(dir, { recursive: true, force: true });
console.log(`${out}: ${makes.length} makes, ${asks.length} asks, ${limits.length} limits, ${tables.length} tables, ${reduced.map((r) => `${r.name} ${r.events.length}`).join(', ')}`);
process.exit(0);
