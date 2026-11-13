// ── scripts/tai-native/browser-web.mjs (v6.8.7.1 D3, Gate 3) — search and fetch through LocAI Browser ──
//
// TAI searches the way a person does: the launcher opens a search engine's results page in LocAI Browser and reads the
// results off the page (Browser/page/results.js), engine by engine in the owner's order. A consent wall, bot check or
// CAPTCHA is reported as `engine-blocked` and the next engine is tried; a CAPTCHA is never attempted. `fetch` opens one
// page and extracts its readable text (Browser/page/extract.js, 60,000 characters at most).
//
// Fetched documents live in this process's memory only: 30 minutes, 50 documents, oldest dropped first. Nothing here is
// written to disk; the app's Activity record holds URL, title, text hash and time (src/utils/tai/browser/webLookup.ts).
// Every page is untrusted data: nothing read here changes a goal, grants a permission or starts a capability.
//
// v6.8.7.1.1: the top 3 results are read at once, each in a hidden reader inside LocAI Browser (fetchPages: no extra
// window, the task's non-persistent store, the same address rules and refusals), inside one shared 20-second budget.
// An engine that reads 0 results without a bot wall carries a reason code (zeroReason) saying why.
import { createHash } from 'node:crypto';
import { checkBrowserUrl } from './browser-policy.mjs';

export const ENGINES = Object.freeze({
  duckduckgo: { label: 'DuckDuckGo', url: q => `https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}` },
  brave: { label: 'Brave', url: q => `https://search.brave.com/search?q=${encodeURIComponent(q)}&source=web` },
  bing: { label: 'Bing', url: q => `https://www.bing.com/search?q=${encodeURIComponent(q)}` },
  google: { label: 'Google', url: q => `https://www.google.com/search?q=${encodeURIComponent(q)}&hl=en` },
});
export const DEFAULT_ENGINE_ORDER = Object.freeze(['duckduckgo', 'brave', 'bing', 'google']);
export const WEB_LIMITS = Object.freeze({ maxResults: 8, maxQueryChars: 300, docTtlMs: 30 * 60_000, maxDocs: 50, fetchMaxChars: 60_000, fetchTopN: 3, fetchBudgetMs: 20_000, searchBudgetMs: 30_000 });

const sha256 = (s) => createHash('sha256').update(s).digest('hex');
const codeOf = (e) => String(e?.code ?? 'error');

/**
 * Why an engine that was not walled read 0 usable results (stable codes for the receipt):
 *   LANDED_ELSEWHERE   the page that loaded is on another host (a consent or sign-in page);
 *   NO_RESULT_MARKUP   neither the engine's result markup nor the generic fallback found a link;
 *   RESULTS_UNREADABLE result items were there but none had a link and a title LocAI could read;
 *   RESULTS_REFUSED    results were read, but every address was refused by LocAI Browser's rules (http, local).
 */
export function zeroReason(r, engineId, requestedUrl) {
  let want = '';
  try { want = new URL(requestedUrl).host; } catch { /* keep */ }
  let landed = '';
  try { landed = new URL(String(r?.url ?? '')).host; } catch { /* keep */ }
  if (want && landed && landed !== want) return 'LANDED_ELSEWHERE';
  if ((r?.results ?? []).length) return 'RESULTS_REFUSED';
  if (Number(r?.itemsSeen ?? 0) > 0) return 'RESULTS_UNREADABLE';
  return 'NO_RESULT_MARKUP';
}

/**
 * `invoke(op, args, { deadlineMs, signal })` runs one LocAI Browser operation (the launcher passes the supervisor,
 * after the consent ledger said yes). `engineUrl(engineId, query)` builds a results address (tests point it at the
 * loopback fixture engines).
 */
export function createBrowserWeb({ invoke, now = () => Date.now(), engineUrl = (id, q) => ENGINES[id].url(q), limits = WEB_LIMITS, allowLoopback = false } = {}) {
  const docs = new Map();   // docId → { doc, at }
  const stats = { searches: 0, fetches: 0, blocked: 0, docsDropped: 0 };

  const prune = () => {
    const t = now();
    for (const [id, d] of docs) if (t - d.at > limits.docTtlMs) { docs.delete(id); stats.docsDropped++; }
    while (docs.size > limits.maxDocs) { docs.delete(docs.keys().next().value); stats.docsDropped++; }
  };

  /** Search engine by engine. Returns { ok, engine, results, attempts } or { ok:false, code, attempts }. */
  async function search({ query, taskId, engines = DEFAULT_ENGINE_ORDER, signal } = {}) {
    const q = String(query ?? '').replace(/\s+/g, ' ').trim().slice(0, limits.maxQueryChars);
    if (!q) return { ok: false, code: 'empty-query', attempts: [] };
    stats.searches++;
    const attempts = [], started = now();
    for (const id of engines.filter(e => ENGINES[e])) {
      if (signal?.aborted) return { ok: false, code: 'cancelled', attempts };
      if (now() - started > limits.searchBudgetMs) { attempts.push({ engine: id, code: 'budget', ms: 0, count: 0 }); break; }
      const t0 = now(), url = engineUrl(id, q);
      try {
        await invoke('open', { url, taskId }, { deadlineMs: 15_000, signal });
        const r = (await invoke('results', { engine: id, maxResults: limits.maxResults }, { deadlineMs: 8_000, signal })).result;
        if (r.blocked) { stats.blocked++; attempts.push({ engine: id, code: 'engine-blocked', ms: now() - t0, count: 0 }); continue; }
        const results = (r.results ?? []).filter(x => checkBrowserUrl(x.url, { allowLoopback }).ok).slice(0, limits.maxResults);
        if (!results.length) { attempts.push({ engine: id, code: 'no-results', ms: now() - t0, count: 0, zeroReason: zeroReason(r, id, url), method: r.method }); continue; }
        attempts.push({ engine: id, code: 'ok', ms: now() - t0, count: results.length, method: r.method });
        return { ok: true, engine: id, query: q, results, attempts, ms: now() - started };
      } catch (e) {
        if (signal?.aborted) return { ok: false, code: 'cancelled', attempts };
        attempts.push({ engine: id, code: codeOf(e), ms: now() - t0, count: 0, zeroReason: `LOAD_${codeOf(e).toUpperCase().replace(/[^A-Z0-9]+/g, '_')}`.slice(0, 40) });
      }
    }
    return { ok: false, code: attempts.length && attempts.every(a => a.code === 'engine-blocked') ? 'all-engines-blocked' : 'no-results', query: q, attempts, ms: now() - started };
  }

  /** Keep one extracted page in memory as a document. */
  function keep(x, { url, origin = '', title = '', loadMs = 0, fetchMs = 0 }) {
    const text = String(x.text ?? '');
    const doc = { docId: `doc-${sha256(`${x.url ?? url}\n${text}`).slice(0, 16)}`, url: String(x.url ?? url), title: String(x.title ?? title ?? '').slice(0, 300), origin: String(x.origin ?? origin ?? ''), text, chars: text.length, fullChars: Number(x.fullChars ?? text.length), truncated: !!x.truncated, method: String(x.method ?? ''), textSha256: sha256(text), ...(x.partial ? { partial: true } : {}), ...(x.readOn ? { readOn: String(x.readOn).slice(0, 20) } : {}), ...(x.readyState ? { readyState: String(x.readyState).slice(0, 20) } : {}), fetchedAt: now(), loadMs: Number(x.loadMs ?? loadMs ?? 0), fetchMs: Number(x.fetchMs ?? fetchMs) };
    docs.delete(doc.docId); docs.set(doc.docId, { doc, at: now() }); prune();
    return doc;
  }

  /** Open one page and keep its readable text in memory. Returns the document (with text) or throws a coded error. */
  async function fetchPage({ url, taskId, maxChars = limits.fetchMaxChars, signal } = {}) {
    const c = checkBrowserUrl(url, { allowLoopback });
    if (!c.ok) throw Object.assign(new Error(c.reason), { code: c.code });
    stats.fetches++;
    const t0 = now();
    const opened = (await invoke('open', { url: String(url), taskId }, { deadlineMs: 15_000, signal })).result;
    const x = (await invoke('extract', { maxChars: Math.min(limits.fetchMaxChars, maxChars) }, { deadlineMs: 8_000, signal })).result;
    return keep({ ...x, loadMs: undefined, fetchMs: undefined }, { url, origin: opened.origin, title: opened.title, loadMs: opened.loadMs, fetchMs: now() - t0 });
  }

  /** Fetch up to 3 pages at once (hidden readers) inside one budget; each result is a document or { url, code }. */
  async function fetchMany({ urls, taskId, budgetMs = limits.fetchBudgetMs, signal } = {}) {
    const started = now(), list = (urls ?? []).slice(0, limits.fetchTopN).map(String), out = [];
    const allowed = list.filter(u => checkBrowserUrl(u, { allowLoopback }).ok);
    if (allowed.length) {
      try {
        const r = (await invoke('fetchPages', { urls: allowed, taskId, maxChars: limits.fetchMaxChars, budgetMs }, { deadlineMs: budgetMs + 5_000, signal })).result;
        const pages = Array.isArray(r.pages) ? r.pages : [];
        for (const url of list) {
          if (!allowed.includes(url)) { out.push({ url, code: checkBrowserUrl(url, { allowLoopback }).code }); continue; }
          const p = pages[allowed.indexOf(url)] ?? { code: 'budget' };
          stats.fetches++;
          // v6.8.7.1.2: a page that was not read says how far it got and how late LocAI Browser's timer ran (no page text).
          out.push(p.code ? { url, code: String(p.code), ...(p.phase ? { phase: String(p.phase) } : {}), ...(Number.isFinite(p.lateMs) ? { lateMs: Number(p.lateMs) } : {}), ...(Number.isFinite(p.fetchMs) ? { fetchMs: Number(p.fetchMs) } : {}) } : keep(p, { url }));
        }
        return { docs: out, ms: now() - started, parallel: true, appFetchMs: Number(r.fetchMs ?? 0) };
      } catch (e) {
        if (signal?.aborted) return { docs: list.map(url => ({ url, code: 'cancelled' })), ms: now() - started };
        if (codeOf(e) !== 'unknown-op') return { docs: list.map(url => ({ url, code: codeOf(e) })), ms: now() - started, parallel: true };
        // An older LocAI Browser without fetchPages: read in turn, as before.
      }
    }
    for (const url of list) {
      if (signal?.aborted) { out.push({ url, code: 'cancelled' }); continue; }
      if (now() - started >= budgetMs) { out.push({ url, code: 'budget' }); continue; }
      try { out.push(await fetchPage({ url, taskId, signal })); }
      catch (e) { out.push({ url, code: codeOf(e) }); }
    }
    return { docs: out, ms: now() - started, parallel: false };
  }

  const getDoc = (docId) => { prune(); return docs.get(String(docId))?.doc ?? null; };
  return { search, fetchPage, fetchMany, getDoc, status: () => ({ docs: docs.size, ...stats }), clear: () => docs.clear() };
}
