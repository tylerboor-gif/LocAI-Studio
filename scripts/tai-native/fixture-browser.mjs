// ── scripts/tai-native/fixture-browser.mjs (v6.8.7.1 D2) — the Linux twin of LocAI Browser.app's `browser` module ──
//
// Same operations, same answers, same refusals as Browser/BrowserModule.swift, so Linux tests run without a Mac. It loads
// pages with fetch and builds the DOM with linkedom, then runs THE SAME page scripts the app runs in WebKit
// (Browser/page/setup.js, observe.js, extract.js). Honest limits, reported as `twin: true`: no layout (every element
// counts as visible, bounds are zero), no rendering (snapshots are fixed tiny images), and page scripts run only on
// LocAI's own fixture pages (those that carry <meta name="locai-fixture" content="run-scripts">), never on other pages.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { parseHTML } from 'linkedom';
import { checkBrowserUrl, originOf, BROWSER_LIMITS } from './browser-policy.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const PAGE = Object.fromEntries(['setup', 'observe', 'extract', 'highlight', 'results', 'act'].map(n => [n, readFileSync(join(here, 'Browser', 'page', `${n}.js`), 'utf8')]));
// v6.8.8.6 session 6 (H2): act.js runs after the one commit rule set, as BrowserModule.swift composes it.
PAGE.act = `${`\n${readFileSync(join(here, 'commit-rules.mjs'), 'utf8')}`.replace(/\nexport /g, '\n')}\n${PAGE.act}`;
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
// A 1×1 JPEG and a 1×1 PNG: the twin has no renderer, so frames are fixed and say so.
const TINY_JPEG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=', 'base64');
const TINY_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

// v6.8.8.6 session 6B (E5): `acceptCommit` mirrors LocAI Browser's `--commit-presses` launch argument (the booking
// service's own browser only); without it a step called commit is checked as interact.
export function createBrowserTwin({ socketPath = '', allowLoopback = false, acceptCommit = false, emit = () => {}, now = () => Date.now(), fetchImpl = globalThis.fetch } = {}) {
  const exchangeDir = socketPath ? join(dirname(socketPath), 'x') : '';
  let page = null;               // { url, title, status, window, document }
  let history = [];
  let taskId = '';
  let navigationRevision = 0, ownerRevision = 0, ownerInputs = 0, shown = 0;
  const refusalCounts = {}, refusals = [];
  const observations = new Map();

  const record = (kind, url) => {
    refusalCounts[kind] = (refusalCounts[kind] ?? 0) + 1;
    const entry = { kind, origin: originOf(url) ?? '', at: now() };
    refusals.push(entry); if (refusals.length > 50) refusals.shift();
    emit({ type: 'refusal', ...entry });
  };
  const facts = () => ({ url: page?.url ?? '', origin: page ? originOf(page.url) ?? '' : '', title: page?.title ?? '', canGoBack: history.length > 1, statusCode: page?.status ?? 0, taskId, navigationRevision, ownerInputs, twin: true });
  // v6.8.7.1.1 takeover layers (see BrowserModule.swift): the twin's only owner input is the test seam, so all agree.
  const ownerLayers = () => ({ monitorInstalled: true, monitorEventsSeen: ownerInputs, monitorEventsOtherWindow: 0, ownerEventsSent: ownerInputs, appActive: false, windowVisible: !!page });

  async function load(url) {
    const r = await loadDoc(url);
    if (!r.ok) return r;
    navigationRevision++;
    observations.clear();
    page = r.pg;
    return { ok: true, loadMs: r.loadMs };
  }

  /** Load and parse one page without showing it (the visible page, or a hidden reader's page for fetchPages). */
  async function loadDoc(url) {
    const started = now();
    // Redirects are followed one hop at a time, each hop checked by the same policy (an https page that redirects to http
    // is refused, exactly as WebKit's navigation delegate refuses it).
    let res, finalUrl = url;
    const signal = AbortSignal.timeout(BROWSER_LIMITS.loadDeadlineMs);
    for (let hop = 0; ; hop++) {
      const check = checkBrowserUrl(finalUrl, { allowLoopback });
      if (!check.ok) { record(check.code, finalUrl); return { ok: false, code: check.code, message: check.reason }; }
      try { res = await fetchImpl(finalUrl, { redirect: 'manual', signal }); }
      catch (e) { return { ok: false, code: e?.name === 'TimeoutError' ? 'load-timeout' : 'load-failed', message: e?.name === 'TimeoutError' ? 'The page did not finish loading within 12 seconds.' : `The page did not load: ${String(e?.message ?? e).slice(0, 200)}` }; }
      const loc = res.headers.get('location');
      if (res.status >= 300 && res.status < 400 && loc && hop < 10) { finalUrl = new URL(loc, finalUrl).href; continue; }
      break;
    }
    const type = String(res.headers.get('content-type') ?? ''), disposition = String(res.headers.get('content-disposition') ?? '').toLowerCase();
    if (disposition.startsWith('attachment') || !/text\/html|application\/xhtml|text\/plain/.test(type)) {
      record('download-refused', finalUrl);
      return { ok: false, code: 'download-refused', message: 'That address is a download. LocAI Browser does not download files.' };
    }
    const html = await res.text();
    const { window, document } = parseHTML(html);
    try { Object.defineProperty(window, 'location', { value: new URL(finalUrl), configurable: true }); } catch { /* read-only in some builds */ }
    if (typeof window.setTimeout !== 'function') window.setTimeout = setTimeout;
    try { delete window.__locai; } catch { window.__locai = undefined; }   // linkedom may reuse one window object across documents
    new Function('window', 'document', 'MutationObserver', PAGE.setup)(window, document, window.MutationObserver);
    const pg = { url: finalUrl, title: String(document.title ?? '').trim(), status: res.status, window, document };
    // Page scripts run only on LocAI's own fixture pages (loopback, marked); never on any other page.
    if (allowLoopback && document.querySelector('meta[name="locai-fixture"][content="run-scripts"]')) {
      for (const s of document.querySelectorAll('script')) {
        try { new Function('window', 'document', 'setTimeout', 'alert', 'confirm', 'prompt', s.textContent)(window, document, window.setTimeout, () => record('alert-dismissed', finalUrl), () => { record('confirm-cancelled', finalUrl); return false; }, () => { record('prompt-cancelled', finalUrl); return null; }); }
        catch { /* a fixture's own error */ }
      }
      pg.title = String(document.title ?? '').trim();
    }
    return { ok: true, pg, loadMs: now() - started };
  }

  async function run(name, args, pg = page) {
    if (!pg) throw Object.assign(new Error('LocAI Browser has no page open.'), { code: 'not-open' });
    const { window, document } = pg;
    const location = window.location ?? new URL(pg.url);
    const fn = new AsyncFunction('window', 'document', 'location', ...Object.keys(args), PAGE[name]);
    return fn(window, document, location, ...Object.values(args));
  }

  const staleReason = (oid) => {
    const o = observations.get(oid);
    if (!o) return 'unknown-observation';
    if (now() > o.expires) return 'expired';
    if (o.nav !== navigationRevision) return 'navigated';
    if (o.owner !== ownerRevision) return 'owner-input';
    if ((page?.window.__locai?.domRevision ?? 0) !== o.dom) return 'dom-changed';
    return null;
  };

  /** Where a click on this element would navigate (a link, or the submit of a GET form), or null. */
  function navigationTarget(el, pg) {
    const base = pg.url;
    if (el.tagName === 'A' && el.getAttribute('href')) { try { return new URL(el.getAttribute('href'), base).href; } catch { return null; } }
    const submit = (el.tagName === 'BUTTON' && (!el.getAttribute('type') || el.getAttribute('type') === 'submit')) || (el.tagName === 'INPUT' && ['submit', 'image'].includes(String(el.getAttribute('type')).toLowerCase()));
    const form = submit ? el.closest('form') : null;
    if (!form || String(form.getAttribute('method') || 'get').toLowerCase() !== 'get') return null;
    try {
      const u = new URL(form.getAttribute('action') || base, base);
      for (const f of form.querySelectorAll('input[name],select[name],textarea[name]')) if (!['submit', 'button', 'image', 'file', 'password'].includes(String(f.getAttribute('type')).toLowerCase())) u.searchParams.set(f.getAttribute('name'), String(f.value ?? ''));
      return u.href;
    } catch { return null; }
  }

  /** v6.8.8.6 session 5B (G3): a POST form's submit, as WebKit does it: the form is sent in the background and the page
   *  the answer leads to (after its redirect) is loaded when it comes; `act` does not wait for it (BrowserModule.swift act
   *  returns when the click has run). Loopback pages only, as everything the twin loads. */
  function postTarget(el, pg) {
    const submit = (el.tagName === 'BUTTON' && (!el.getAttribute('type') || el.getAttribute('type') === 'submit')) || (el.tagName === 'INPUT' && ['submit', 'image'].includes(String(el.getAttribute('type')).toLowerCase()));
    const form = submit ? el.closest('form') : null;
    if (!form || String(form.getAttribute('method') || 'get').toLowerCase() !== 'post') return null;
    try {
      const body = new URLSearchParams();
      for (const f of form.querySelectorAll('input[name],select[name],textarea[name]')) if (!['submit', 'button', 'image', 'file'].includes(String(f.getAttribute('type')).toLowerCase())) body.set(f.getAttribute('name'), String(f.value ?? ''));
      return { url: new URL(form.getAttribute('action') || pg.url, pg.url).href, body: body.toString() };
    } catch { return null; }
  }
  function sendInBackground(post) {
    void fetch(post.url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: post.body, redirect: 'follow' })
      .then(async (r) => { if (r.ok && page) { const l = await load(r.url); if (l.ok) history.push(page.url); } }, () => undefined);
  }

  const module = {
    manifest: () => ({ id: 'browser', version: '1', operations: ['status', 'open', 'navigate', 'back', 'observe', 'stale', 'highlight', 'extract', 'results', 'act', 'snapshot', 'show', 'close', 'fetchPages'], readiness: 'ready', permission: 'not-required', osGating: { minimum: '26.0' }, app: 'browser', dataStore: 'non-persistent', httpsOnly: true, loopbackFixtures: allowLoopback, tiers: acceptCommit ? ['read', 'interact', 'commit'] : ['read', 'interact'], maxElements: BROWSER_LIMITS.maxElements, observationTtlMs: BROWSER_LIMITS.observationTtlMs, fixture: true, twin: true }),
    async invoke(call) {
      const a = call.args ?? {};
      const opened = async (url) => {
        const r = await load(url);
        if (!r.ok) return call.fail(r.code, r.message, r.code === 'load-timeout' ? 'deadline' : r.code.endsWith('-refused') ? 'refused' : 'error');
        history.push(page.url);
        call.finish({ ...facts(), loadMs: r.loadMs });
      };
      const checked = () => { const c = checkBrowserUrl(a.url, { allowLoopback }); if (!c.ok) { record(c.code, a.url); call.fail(c.code, c.reason, 'refused'); return null; } return c.url; };
      switch (call.op) {
        case 'status': return call.finish({ ...facts(), ...ownerLayers(), open: !!page, loading: false, refusals: { ...refusalCounts }, recentRefusals: refusals.slice(-10), windowFocused: false, windowTitle: page ? `TIA · ${page.title || originOf(page.url)}` : '', dataStore: 'non-persistent' });
        case 'open': {
          const url = checked(); if (!url) return;
          const task = String(a.taskId ?? '').slice(0, 100);
          if (task !== taskId) { page = null; history = []; observations.clear(); }   // a fresh, empty data store per task
          taskId = task;
          return opened(url);
        }
        case 'navigate': { if (!page) return call.fail('not-open', 'LocAI Browser has no page open.', 'refused'); const url = checked(); if (!url) return; return opened(url); }
        case 'back': {
          if (!page) return call.fail('not-open', 'LocAI Browser has no page open.', 'refused');
          if (history.length < 2) return call.fail('no-history', 'There is no earlier page to go back to.', 'refused');
          history.pop(); const prev = history.pop(); return opened(prev);
        }
        case 'observe': {
          const oid = `obs-${randomBytes(8).toString('hex')}`, started = now();
          try {
            const r = await run('observe', { observationId: oid, maxElements: BROWSER_LIMITS.maxElements });
            const captured = now();
            observations.set(oid, { nav: navigationRevision, owner: ownerRevision, dom: r.domRevision ?? 0, expires: captured + BROWSER_LIMITS.observationTtlMs });
            // v6.8.7.2 Gate 0: the app keeps three looks; the oldest is dropped (BrowserModule.observe). The twin does too.
            if (observations.size > 3) { let oldest = null; for (const [k, v] of observations) if (!oldest || v.expires < observations.get(oldest).expires) oldest = k; observations.delete(oldest); }
            return call.finish({ ...r, observationId: oid, capturedAt: captured, expiresAt: captured + BROWSER_LIMITS.observationTtlMs, navigationRevision, ownerRevision, source: 'locai-browser-dom', observeMs: captured - started, origin: originOf(page.url), twin: true });
          } catch (e) { return call.fail(e.code ?? 'script-failed', String(e.message ?? e), 'error'); }
        }
        case 'extract': {
          const started = now();
          try { const r = await run('extract', { maxChars: Math.min(BROWSER_LIMITS.extractMaxChars, Math.max(1000, Number.isInteger(a.maxChars) ? a.maxChars : BROWSER_LIMITS.extractMaxChars)) }); return call.finish({ ...r, extractMs: now() - started, origin: originOf(page.url), twin: true }); }
          catch (e) { return call.fail(e.code ?? 'script-failed', String(e.message ?? e), 'error'); }
        }
        case 'results': {
          const started = now();
          try { const r = await run('results', { engine: String(a.engine ?? '').slice(0, 20), maxResults: Math.min(8, Math.max(1, Number.isInteger(a.maxResults) ? a.maxResults : 8)) }); return call.finish({ ...r, resultsMs: now() - started, origin: originOf(page.url), twin: true }); }
          catch (e) { return call.fail(e.code ?? 'script-failed', String(e.message ?? e), 'error'); }
        }
        case 'snapshot': {
          if (!page) return call.fail('not-open', 'LocAI Browser has no page open.', 'refused');
          const purpose = a.purpose === 'evidence' ? 'evidence' : 'live';
          const base = { ...facts(), purpose, width: 1, height: 1, capturedAt: now(), snapshotMs: 0 };
          if (purpose === 'live') return call.finish({ ...base, format: 'jpeg', bytes: TINY_JPEG.length, data: TINY_JPEG.toString('base64') });
          const handle = `browser-${randomBytes(9).toString('hex')}.png`;
          writeFileSync(join(exchangeDir, handle), TINY_PNG, { mode: 0o600 });
          return call.finish({ ...base, format: 'png', bytes: TINY_PNG.length, handle });
        }
        case 'fetchPages': {
          // v6.8.7.1.1: up to 3 pages read at once in hidden readers (the visible page is untouched), one budget.
          const urls = (Array.isArray(a.urls) ? a.urls : []).slice(0, 3).map(String), started = now();
          const maxChars = Math.min(BROWSER_LIMITS.extractMaxChars, Math.max(1000, Number.isInteger(a.maxChars) ? a.maxChars : BROWSER_LIMITS.extractMaxChars));
          const budgetMs = Math.min(20_000, Math.max(1_000, Number.isInteger(a.budgetMs) ? a.budgetMs : 20_000));
          const readOne = async (url) => {
            const t0 = now(), r = await loadDoc(url);
            if (!r.ok) return { url, code: r.code, phase: 'requested', fetchMs: now() - t0 };
            try { const x = await run('extract', { maxChars }, r.pg); return { ...x, url: x.url ?? r.pg.url, title: x.title ?? r.pg.title, origin: originOf(r.pg.url) ?? '', loadMs: r.loadMs, fetchMs: now() - t0, requested: url, twin: true }; }
            catch { return { url, code: 'script-failed', fetchMs: now() - t0 }; }
          };
          let timer;
          const budget = new Promise(res => { timer = setTimeout(() => res(null), budgetMs); });
          const pages = await Promise.all(urls.map(u => Promise.race([readOne(u), budget.then(() => ({ url: u, code: 'budget', phase: 'requested', lateMs: 0 }))])));
          clearTimeout(timer);
          return call.finish({ pages, fetchMs: now() - started, parallel: urls.length, twin: true });
        }
        case 'close': page = null; history = []; observations.clear(); return call.finish({ closed: true });
        // Test seam only (the twin has no window): what a real mouse or key event in the window does.
        case 'fixture-owner-input': ownerInputs++; ownerRevision++; emit({ type: 'owner-input', kind: 'pointer', at: now(), count: ownerInputs }); return call.finish({ ownerInputs });
        case 'stale': return call.finish({ observationId: String(a.observationId ?? ''), stale: staleReason(String(a.observationId ?? '')) });
        case 'highlight': {
          const clear = a.clear === true, oid = String(a.observationId ?? '');
          if (!clear) { const why = staleReason(oid); if (why) return call.fail('stale-observation', `The page changed since TIA looked (${why}). Nothing was highlighted.`, 'refused'); }
          try { const r = await run('highlight', { observationId: oid, ref: String(a.ref ?? ''), clear }); return r.error ? call.fail(r.error, 'That element is not on the page any more.', 'refused') : call.finish(r); }
          catch (e) { return call.fail('script-failed', String(e.message ?? e), 'error'); }
        }
        case 'show': shown++; return call.finish({ shown: !!page });
        case 'act': {
          // Same order as BrowserModule.swift act(): task and origin, staleness, ring, telegraph delay (Stop cancels the
          // call during it), staleness again, then the shared act.js. A press that submits a GET form or follows a link
          // is completed by loading the target, as WebKit would (the twin has no event loop of its own for navigation).
          if (!page || originOf(page.url) !== String(a.expectedOrigin ?? '') || String(a.taskId ?? '') !== taskId) return call.fail('origin-changed', 'The page is no longer the site and task you approved. Nothing was done.', 'refused');
          const kind = String(a.kind ?? ''), oid = String(a.observationId ?? ''), ref = String(a.ref ?? '');
          if (!['press', 'type', 'select', 'scroll'].includes(kind)) return call.fail('invalid', 'Unknown step kind.', 'invalid');
          const telegraph = Math.min(2000, Math.max(0, Number.isInteger(a.telegraphMs) ? a.telegraphMs : 700));
          if (kind !== 'scroll') { const why = staleReason(oid); if (why) return call.fail('stale-observation', `The page changed since TIA looked (${why}). Nothing was done.`, 'refused'); await run('highlight', { observationId: oid, ref, clear: false }); }
          const ownerAtStart = ownerRevision;   // v6.8.7.2 Gate 0: owner input during the pause wins (as in the app)
          await new Promise(r => setTimeout(r, telegraph));
          if (call.done || call.finished) { try { await run('highlight', { observationId: oid, ref, clear: true }); } catch { /* page gone */ } return; }
          if (kind !== 'scroll') { const why = ownerRevision !== ownerAtStart ? 'owner-input' : staleReason(oid); if (why) return call.fail('stale-observation', `The page changed during the pause (${why}). Nothing was done.`, 'refused'); }
          const target = kind === 'press' ? page.window.__locai?.observations?.[oid]?.refs?.[ref] : null;
          const nav = target ? navigationTarget(target, page) : null, post = target && !nav ? postTarget(target, page) : null;
          let r;
          try { r = await run('act', { observationId: oid, ref, kind, value: String(a.value ?? ''), tier: a.tier === 'commit' && acceptCommit ? 'commit' : 'interact' }); }
          catch (e) { return call.fail('script-failed', String(e?.message ?? e), 'error'); }
          if (r.error) return call.fail(r.error, r.error === 'site-ignored-input' ? 'The site ignored the input.' : r.error === 'commit-tier' ? 'That step needs you. The page makes it a commit step, so LocAI Browser did not do it.' : r.error === 'payment-is-his' ? 'That step takes payment. It is yours, so LocAI Browser did not do it.' : `That step could not be done (${r.error}).`, 'refused');
          if (nav) { const l = await load(nav); if (l.ok) history.push(page.url); else return call.fail(l.code, l.message, 'error'); }
          if (post) sendInBackground(post);
          return call.finish({ ...r, ...facts(), telegraphMs: telegraph, twin: true });
        }
        default: return call.fail('unknown-op', `LocAI Browser has no operation ${call.op}.`, 'invalid');
      }
    },
    shutdown() { page = null; },
    staleReason,
  };
  return module;
}
