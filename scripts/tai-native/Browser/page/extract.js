// LocAI Browser page script (v6.8.7.1 D3) — the body of an async function run in the "locai" content world.
// Argument: maxChars (number). Readable text: article first, then main, then the densest text block. Navigation,
// asides, headers, footers, scripts and styles are dropped. The text is data for the host, never instructions.
const SKIP = new Set(['NAV', 'ASIDE', 'HEADER', 'FOOTER', 'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'IFRAME', 'BUTTON', 'SELECT', 'TEXTAREA', 'INPUT', 'FORM']);
const BLOCK = new Set(['P', 'DIV', 'SECTION', 'ARTICLE', 'MAIN', 'LI', 'UL', 'OL', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'PRE', 'TR', 'TABLE', 'BR', 'FIGCAPTION', 'DD', 'DT']);
const skipped = (el) => SKIP.has(el.tagName) || el.hidden || String(el.getAttribute && el.getAttribute('aria-hidden')) === 'true' || (el.getAttribute && /^(navigation|banner|contentinfo|complementary)$/.test(String(el.getAttribute('role') || '')));
const textOf = (root) => {
  const out = [];
  const walk = (n) => {
    if (n.nodeType === 3) { out.push(n.nodeValue); return; }
    if (n.nodeType !== 1 || skipped(n)) return;
    const block = BLOCK.has(n.tagName);
    if (block) out.push('\n');
    if (/^H[1-6]$/.test(n.tagName)) out.push('\n');
    for (const c of n.childNodes) walk(c);
    if (block) out.push('\n');
  };
  walk(root);
  return out.join('').replace(/[ \t ]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
};
const insideSkipped = (el) => { for (let p = el.parentElement; p; p = p.parentElement) if (skipped(p)) return true; return false; };
const paraScore = (el) => [...el.children].filter(c => c.tagName === 'P').reduce((n, p) => n + (p.textContent || '').trim().length, 0);
let root = null, method = 'body';
const articles = [...document.querySelectorAll('article')].filter(a => !insideSkipped(a));
if (articles.length) { root = articles.sort((a, b) => (b.textContent || '').length - (a.textContent || '').length)[0]; method = 'article'; }
if (!root) { const m = document.querySelector('main, [role=main]'); if (m && !insideSkipped(m)) { root = m; method = 'main'; } }
if (!root) {
  let best = null, score = 0;
  for (const el of document.querySelectorAll('div, section, td')) { if (insideSkipped(el)) continue; const s = paraScore(el); if (s > score) { score = s; best = el; } }
  if (best && score >= 200) { root = best; method = 'dense'; }
}
if (!root) root = document.body || document.documentElement;
const full = root ? textOf(root) : '';
const text = full.slice(0, maxChars);
return { url: location.href, title: String(document.title || '').replace(/\s+/g, ' ').trim().slice(0, 300), text, chars: text.length, fullChars: full.length, truncated: full.length > text.length, method, lang: String((document.documentElement && document.documentElement.getAttribute('lang')) || '').slice(0, 20) };
