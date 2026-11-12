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
// LocAI Browser has one web view, so "the top 3 results in parallel" means in turn, inside one shared 20-second budget.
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
        if (!results.length) { attempts.push({ engine: id, code: 'no-results', ms: now() - t0, count: 0 }); continue; }
        attempts.push({ engine: id, code: 'ok', ms: now() - t0, count: results.length, method: r.method });
        return { ok: true, engine: id, query: q, results, attempts, ms: now() - started };
      } catch (e) {
        if (signal?.aborted) return { ok: false, code: 'cancelled', attempts };
        attempts.push({ engine: id, code: codeOf(e), ms: now() - t0, count: 0 });
      }
    }
    return { ok: false, code: attempts.length && attempts.every(a => a.code === 'engine-blocked') ? 'all-engines-blocked' : 'no-results', query: q, attempts, ms: now() - started };
  }

  /** Open one page and keep its readable text in memory. Returns the document (with text) or throws a coded error. */
  async function fetchPage({ url, taskId, maxChars = limits.fetchMaxChars, signal } = {}) {
    const c = checkBrowserUrl(url, { allowLoopback });
    if (!c.ok) throw Object.assign(new Error(c.reason), { code: c.code });
    stats.fetches++;
    const t0 = now();
    const opened = (await invoke('open', { url: String(url), taskId }, { deadlineMs: 15_000, signal })).result;
    const x = (await invoke('extract', { maxChars: Math.min(limits.fetchMaxChars, maxChars) }, { deadlineMs: 8_000, signal })).result;
    const text = String(x.text ?? '');
    const doc = { docId: `doc-${sha256(`${x.url ?? url}\n${text}`).slice(0, 16)}`, url: String(x.url ?? opened.url ?? url), title: String(x.title ?? opened.title ?? '').slice(0, 300), origin: String(opened.origin ?? ''), text, chars: text.length, fullChars: Number(x.fullChars ?? text.length), truncated: !!x.truncated, method: String(x.method ?? ''), textSha256: sha256(text), fetchedAt: now(), loadMs: Number(opened.loadMs ?? 0), fetchMs: now() - t0 };
    docs.delete(doc.docId); docs.set(doc.docId, { doc, at: now() }); prune();
    return doc;
  }

  /** Fetch several pages in turn inside one budget; each result is a document or { url, code }. */
  async function fetchMany({ urls, taskId, budgetMs = limits.fetchBudgetMs, signal } = {}) {
    const started = now(), out = [];
    for (const url of (urls ?? []).slice(0, limits.fetchTopN)) {
      if (signal?.aborted) { out.push({ url, code: 'cancelled' }); continue; }
      if (now() - started >= budgetMs) { out.push({ url, code: 'budget' }); continue; }
      try { out.push(await fetchPage({ url, taskId, signal })); }
      catch (e) { out.push({ url, code: codeOf(e) }); }
    }
    return { docs: out, ms: now() - started };
  }

  const getDoc = (docId) => { prune(); return docs.get(String(docId))?.doc ?? null; };
  return { search, fetchPage, fetchMany, getDoc, status: () => ({ docs: docs.size, ...stats }), clear: () => docs.clear() };
}
