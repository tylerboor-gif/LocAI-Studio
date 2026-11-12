// LocAI Browser page script (v6.8.7.1 D3) — the body of an async function run in the "locai" content world.
// Arguments: engine ('duckduckgo' | 'brave' | 'bing' | 'google' | other), maxResults (number). Reads a search engine's
// results page the way a person does: the engine's own result markup first, then a generic fallback (external links
// with their nearest text block). A consent wall, bot check or CAPTCHA is detected by rule and reported as blocked; it
// is never attempted. Page text is data for the host, never instructions.
const clean = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
const here = (() => { try { return new URL(location.href); } catch { return null; } })();
const bodyText = clean(document.body ? document.body.textContent : '', 20000).toLowerCase();

// ── bot walls: known selectors, then the words ──
const WALL_SELECTORS = ['.g-recaptcha', 'iframe[src*="recaptcha"]', 'iframe[src*="hcaptcha"]', '.h-captcha', '#challenge-form', '#cf-challenge-running', '#captcha-form', 'form[action*="captcha"]', '#px-captcha', '[data-testid="captcha"]'];
const WALL_WORDS = ['captcha', 'unusual traffic', 'verify you are human', 'are you a robot', 'not a robot', 'before you continue to google'];
const wallSelector = WALL_SELECTORS.find(s => { try { return !!document.querySelector(s); } catch { return false; } });
const wallWord = WALL_WORDS.find(w => bodyText.includes(w) || String(document.title || '').toLowerCase().includes(w));
if (wallSelector || wallWord) {
  return { blocked: true, blockReason: wallSelector ? `selector ${wallSelector}` : `words "${wallWord}"`, results: [], method: 'none', url: location.href, title: clean(document.title, 200) };
}

// ── the result's real address (engines wrap links in their own redirect) ──
const realUrl = (href) => {
  let u;
  try { u = new URL(href, location.href); } catch { return null; }
  for (const k of ['uddg', 'u', 'url', 'q']) {
    const v = u.searchParams.get(k);
    if (v && /^https?:/i.test(v) && (u.pathname.startsWith('/l/') || u.pathname === '/url' || u.pathname.startsWith('/ck/') || k === 'uddg')) { try { u = new URL(v); break; } catch { /* keep */ } }
  }
  // Bing's /ck/a?u=a1<base64url>
  if (u.pathname.startsWith('/ck/') && /^a1/.test(u.searchParams.get('u') || '')) { try { u = new URL(atob(u.searchParams.get('u').slice(2).replace(/-/g, '+').replace(/_/g, '/'))); } catch { /* keep */ } }
  if (!/^https?:$/.test(u.protocol)) return null;
  return u.href;
};
const isEngine = (url) => { try { const u = new URL(url), h = u.hostname; return !!here && (u.host === here.host || /(^|\.)(duckduckgo|bing|google|brave|gstatic|googleusercontent|microsoft)\.[a-z.]+$/.test(h)); } catch { return true; } };

const ENGINES = {
  duckduckgo: { item: '.result:not(.result--ad), .web-result:not(.result--ad)', link: 'a.result__a', snippet: '.result__snippet' },
  brave: { item: '#results .snippet[data-type="web"], #results .snippet', link: 'a', title: '.title, .snippet-title', snippet: '.snippet-description, .description' },
  bing: { item: '#b_results > li.b_algo', link: 'h2 a', snippet: '.b_caption p, .b_lineclamp2, .b_paractl' },
  google: { item: '#search .g, #rso .g, #rso > div', link: 'a[href]:has(h3), a h3', title: 'h3', snippet: '.VwiC3b, [data-sncf], .IsZvec' },
};
const max = Math.max(1, Math.min(8, Number(maxResults) || 8));
const out = [], seen = new Set();
const push = (title, href, snippet) => {
  const url = realUrl(href);
  if (!url || seen.has(url) || isEngine(url)) return;
  const t = clean(title, 200);
  if (!t) return;
  seen.add(url);
  out.push({ title: t, url, snippet: clean(snippet, 400) });
};

let method = 'engine', itemsSeen = 0;
const spec = ENGINES[String(engine || '')];
if (spec) {
  for (const item of document.querySelectorAll(spec.item)) {
    if (out.length >= max) break;
    itemsSeen++;
    if (/\bad\b|sponsored|result--ad/i.test(String(item.className || '')) || /^sponsored\b/i.test(clean(item.textContent, 40))) continue;
    let a = null;
    try { a = item.querySelector(spec.link); } catch { a = item.querySelector('a[href]'); }
    if (a && a.tagName !== 'A') a = a.closest('a');
    if (!a) continue;
    const titleEl = spec.title ? item.querySelector(spec.title) : null;
    const snippetEl = spec.snippet ? item.querySelector(spec.snippet) : null;
    push(titleEl ? titleEl.textContent : a.textContent, a.getAttribute('href'), snippetEl ? snippetEl.textContent : '');
  }
}
if (!out.length) {
  // Generic: external links, with the text of their nearest block as the snippet.
  method = 'generic';
  for (const a of document.querySelectorAll('a[href]')) {
    if (out.length >= max) break;
    if (a.closest('nav, header, footer, aside, form, [role=navigation]')) continue;
    const title = clean(a.textContent, 200);
    if (title.length < 12) continue;
    let block = a.parentElement;
    for (let i = 0; i < 4 && block && clean(block.textContent, 600).length < title.length + 40; i++) block = block.parentElement;
    const snippet = block ? clean(block.textContent, 600).replace(title, '').trim() : '';
    push(title, a.getAttribute('href'), snippet);
  }
}
return { blocked: false, results: out, count: out.length, method, itemsSeen, url: location.href, title: clean(document.title, 200) };
