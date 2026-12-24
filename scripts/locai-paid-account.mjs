/** v6.8.8.9 session 2, Gate F — every brain's use kept in the launcher, beside the private cloud's.
 *
 *  Why (Ty, 12-14: "I'd like to use them more, but not without that visibility"): the paid brain's use lived in the
 *  browser's storage (src/utils/tai/brains/paidSpend.ts) and only two screens read it; the private cloud's lives here, in
 *  the launcher (scripts/locai-pcc-account.mjs over `.locai/tai/pcc/usage.jsonl`). Now, on the same pattern:
 *
 *  F1  The paid brain: one JSON line per paid call in `.locai/tai/paid/usage.jsonl`: when, the model, dollars (null: no
 *      price), what it was for (an answer, a query line, a lesson, a web errand), the conversation's id and the page's run stamp. The
 *      browser's rows are moved here once (`/tai/use/paid/move`, a marker file says it was done) and then read from here.
 *  F2  The model on this Mac: one line per reply in `.locai/tai/local/usage.jsonl`: when, the model, its prompt, cached
 *      and output tokens, and whether it was a turn or a probe's ask. $0.
 *
 *  Numbers only: rows hold no text, a conversation is named by its id. 60 days kept, as the private cloud's log. */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';

export const BRAIN_USE_KEEP_DAYS = 60;
export const PAID_WHAT = Object.freeze(['answer', 'query', 'lesson', 'errand']);   // v6.8.8.13 s3: a web errand was kept as an answer
export const LOCAL_WHAT = Object.freeze(['turn', 'probe']);
const DAY = 86_400_000;
const localDay = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const localMonth = (t) => localDay(t).slice(0, 7);
const id = (v, n) => (typeof v === 'string' && /^[\w.:@/-]{1,200}$/.test(v) ? v.slice(0, n) : null);
const count = (v) => (Number.isFinite(v) && v >= 0 ? Math.round(v) : 0);

/** A paid row as the log keeps it, or null. Pure. */
export function cleanPaidRow(row, now) {
  const model = id(row?.model, 80);
  if (!model) return null;
  const at = Number.isFinite(row?.at) && row.at <= now + 60_000 ? row.at : now;
  return { at, model, usd: Number.isFinite(row?.usd) && row.usd >= 0 ? row.usd : null, what: PAID_WHAT.includes(row?.what) ? row.what : 'answer',
    ...(id(row?.conversation, 120) ? { conversation: row.conversation } : {}), ...(id(row?.run, 16) ? { run: row.run } : {}) };
}
/** A local row as the log keeps it, or null. Pure. */
export function cleanLocalRow(row, now) {
  const model = id(row?.model, 80);
  if (!model) return null;
  return { at: Number.isFinite(row?.at) ? row.at : now, model, promptTokens: count(row?.promptTokens), cachedPromptTokens: count(row?.cachedPromptTokens), outputTokens: count(row?.outputTokens),
    what: LOCAL_WHAT.includes(row?.what) ? row.what : 'turn' };
}

const sumPaid = (rows) => rows.reduce((s, r) => ({ calls: s.calls + 1, usd: s.usd + (Number.isFinite(r.usd) ? r.usd : 0), unpriced: s.unpriced + (Number.isFinite(r.usd) ? 0 : 1) }), { calls: 0, usd: 0, unpriced: 0 });
/** The paid brain's use at `now`: today, this month (on this Mac's clock) and today by model. Pure. */
export function paidUseOf(rows, now) {
  const list = (Array.isArray(rows) ? rows : []).filter((r) => Number.isFinite(r?.at) && r.at <= now);
  const today = list.filter((r) => localDay(r.at) === localDay(now)), month = list.filter((r) => localMonth(r.at) === localMonth(now));
  const models = [...new Set(today.map((r) => r.model))];
  const round = (s) => ({ ...s, usd: Math.round(s.usd * 1e6) / 1e6 });
  return { today: round(sumPaid(today)), month: round(sumPaid(month)), todayByModel: models.map((m) => ({ model: m, ...round(sumPaid(today.filter((r) => r.model === m))) })) };
}
const sumLocal = (rows) => rows.reduce((s, r) => ({ turns: s.turns + 1, promptTokens: s.promptTokens + count(r.promptTokens), cachedPromptTokens: s.cachedPromptTokens + count(r.cachedPromptTokens), outputTokens: s.outputTokens + count(r.outputTokens) }),
  { turns: 0, promptTokens: 0, cachedPromptTokens: 0, outputTokens: 0 });
/** The model on this Mac's use at `now`: turns and tokens today and this month (a probe's asks apart). $0. Pure. */
export function localUseOf(rows, now) {
  const list = (Array.isArray(rows) ? rows : []).filter((r) => Number.isFinite(r?.at) && r.at <= now);
  const today = list.filter((r) => localDay(r.at) === localDay(now)), month = list.filter((r) => localMonth(r.at) === localMonth(now));
  /* v6.8.8.9 s6 (0b.6, session 5's 0.4): each local model's turns today apart (the row's `model`, its profile id). */
  const turnsToday = today.filter((r) => r.what !== 'probe'), models = [...new Set(turnsToday.map((r) => (typeof r.model === 'string' ? r.model.slice(0, 120) : 'local')))];
  return { today: { ...sumLocal(turnsToday), probes: today.filter((r) => r.what === 'probe').length }, month: sumLocal(month.filter((r) => r.what !== 'probe')), usd: 0,
    todayByModel: models.map((m) => ({ model: m, ...sumLocal(turnsToday.filter((r) => (typeof r.model === 'string' ? r.model.slice(0, 120) : 'local') === m)) })) };
}

/** One brain's log: a JSON line per row, kept BRAIN_USE_KEEP_DAYS days; this process is its only writer. */
export function createBrainUseLog({ dir, clean, now = () => Date.now() }) {
  const file = join(dir, 'usage.jsonl');
  let cache = null, pruneDay = null;
  const read = () => {
    if (!existsSync(file)) return [];
    const out = [];
    for (const line of readFileSync(file, 'utf8').split('\n')) { if (!line.trim()) continue; try { const r = JSON.parse(line); if (Number.isFinite(r?.at)) out.push(r); } catch { /* a damaged line is skipped */ } }
    return out;
  };
  const rows = () => { cache ??= read(); return cache.slice(); };
  const prune = () => {
    const day = localDay(now());
    if (pruneDay === day) return;
    pruneDay = day;
    const all = read(), keep = all.filter((r) => r.at >= now() - BRAIN_USE_KEEP_DAYS * DAY);
    if (keep.length === all.length) return;
    writeFileSync(`${file}.tmp`, keep.map((r) => JSON.stringify(r)).join('\n') + (keep.length ? '\n' : ''), { mode: 0o600 });
    renameSync(`${file}.tmp`, file);
    cache = keep;
  };
  return {
    file,
    rows,
    append(row) {
      const c = clean(row, now());
      if (!c) return null;
      mkdirSync(dir, { recursive: true });
      appendFileSync(file, JSON.stringify(c) + '\n', { mode: 0o600 });
      if (cache) cache.push(c);
      try { prune(); } catch { /* best effort */ }
      return c;
    },
  };
}

/** The launcher's routes for every brain's use (`/tai/use/…`). */
export function createBrainUseService({ dir, now = () => Date.now(), guardRequest, readBoundedJson }) {
  const paid = createBrainUseLog({ dir: join(dir, 'paid'), clean: cleanPaidRow, now });
  const local = createBrainUseLog({ dir: join(dir, 'local'), clean: cleanLocalRow, now });
  const movedFile = join(dir, 'paid', 'moved-from-browser');
  /** F1: the browser's rows, moved once. A second move is refused (the marker is there), so rows are never counted twice. */
  const move = (rows) => {
    if (existsSync(movedFile)) return { code: 409, body: { moved: 0, already: true } };
    const list = (Array.isArray(rows) ? rows : []).slice(-4000).map((r) => cleanPaidRow(r, now())).filter(Boolean).sort((a, b) => a.at - b.at);
    const have = new Set(paid.rows().map((r) => `${r.at}|${r.model}|${r.usd}`));
    let n = 0;
    for (const r of list) if (!have.has(`${r.at}|${r.model}|${r.usd}`)) { paid.append(r); n++; }
    mkdirSync(join(dir, 'paid'), { recursive: true });
    writeFileSync(movedFile, JSON.stringify({ at: now(), rows: n }) + '\n', { mode: 0o600 });
    return { code: 200, body: { moved: n } };
  };
  return {
    paid, local,
    use() { const t = now(); return { at: t, paid: paidUseOf(paid.rows(), t), local: localUseOf(local.rows(), t), moved: existsSync(movedFile) }; },
    async handle(url, req, json) {
      if (!url.pathname.startsWith('/tai/use/')) return false;
      const get = req.method === 'GET';
      const g = guardRequest(req, { mutating: !get });
      if (!g.ok) { json(g.code, { error: g.error }); return true; }
      if (get && url.pathname === '/tai/use/brains') { json(200, this.use()); return true; }
      // The page's copy of the paid rows (the chip's session spend and a conversation's spend read it).
      if (get && url.pathname === '/tai/use/paid/rows') { json(200, { rows: paid.rows(), moved: existsSync(movedFile) }); return true; }
      if (get) { json(404, { error: 'Unknown use route.' }); return true; }
      const { body, error } = await readBoundedJson(req, url.pathname === '/tai/use/paid/move' ? 2 * 1024 * 1024 : undefined);
      if (error) { json(error === 'too-large' ? 413 : 400, { error: 'Invalid or oversized use row.' }); return true; }
      if (url.pathname === '/tai/use/paid') { const r = paid.append(body?.row); json(r ? 200 : 422, r ? { row: r } : { error: 'A paid row names its model.' }); return true; }
      if (url.pathname === '/tai/use/local') { const r = local.append(body?.row); json(r ? 200 : 422, r ? { row: r } : { error: 'A local row names its model.' }); return true; }
      if (url.pathname === '/tai/use/paid/move') { const r = move(body?.rows); json(r.code, r.body); return true; }
      json(404, { error: 'Unknown use route.' }); return true;
    },
  };
}
