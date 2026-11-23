// LocAI Browser page script (v6.8.7.1 D3) — the body of an async function run in the "locai" content world.
// Argument: maxChars (number). Readable text: article first, then main, then the densest text block. Navigation,
// asides, headers, footers, scripts and styles are dropped. The text is data for the host, never instructions.
const SKIP = new Set(['NAV', 'ASIDE', 'HEADER', 'FOOTER', 'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'IFRAME', 'BUTTON', 'SELECT', 'TEXTAREA', 'INPUT', 'FORM']);
// v6.8.8 Gate A (item 2): a table cell (TD, TH) is a block of its own. Before, only rows were, so a layout table's cells
// ran together ("Week 12Philadelphia Eagles"); a data table is read row by row below (tableLines).
const BLOCK = new Set(['P', 'DIV', 'SECTION', 'ARTICLE', 'MAIN', 'LI', 'UL', 'OL', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'PRE', 'TR', 'TD', 'TH', 'TABLE', 'BR', 'FIGCAPTION', 'DD', 'DT']);
const skipped = (el) => SKIP.has(el.tagName) || el.hidden || String(el.getAttribute && el.getAttribute('aria-hidden')) === 'true' || (el.getAttribute && /^(navigation|banner|contentinfo|complementary)$/.test(String(el.getAttribute('role') || '')));
/* v6.8.8 Gate A (item 2): a data table is read as one plain sentence per row, each cell named by its column's header
   ("Week 12: opponent Philadelphia Eagles; date Sunday, November 22; time 1:00 PM ET."), the caption leading each row.
   Cause: Ty's "What time do the Pittsburgh Steelers play today?" was answered with an invented game read out of schedule
   rows whose cells had run together with no header names. A table with no headers gets positional wording ("Column 1 is
   …"), never an invented header. This is the rule of src/utils/tai/browser/webTables.ts rowSentence (a page script
   cannot import it); tests/live-session/v688-gate-a-web-tables.ts requires both to give the same sentences. A layout
   table (one column, a nested table, or a cell of more than 400 characters) is read as text, cell by cell. */
const squash = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const cellText = (el) => {
  const out = [];
  const walk = (n) => {
    if (n.nodeType === 3) { out.push(n.nodeValue); return; }
    if (n.nodeType !== 1 || skipped(n)) return;
    if (BLOCK.has(n.tagName)) out.push(' ');
    for (const c of n.childNodes) walk(c);
    if (BLOCK.has(n.tagName)) out.push(' ');
  };
  walk(el);
  return squash(out.join(''));
};
const kids = (el, names) => [...el.children].filter(c => names.includes(c.tagName));
const cellsOf = (row, repeat) => {
  const out = [];
  for (const c of kids(row, ['TD', 'TH'])) {
    const span = Math.min(20, Math.max(1, parseInt(c.getAttribute('colspan') || '1', 10) || 1)), t = cellText(c);
    for (let i = 0; i < span; i++) out.push(i === 0 || repeat ? t : '');
  }
  return out;
};
const innerHead = (h) => /^[A-Z][a-z]/.test(h) ? h[0].toLowerCase() + h.slice(1) : h;
const rowSentence = (headers, row, caption) => {
  const heads = headers.map(squash), named = heads.some(Boolean), parts = [];
  row.map(squash).forEach((value, i) => { if (value) parts.push({ label: named && heads[i] ? heads[i] : `column ${i + 1}`, value }); });
  if (!parts.length) return '';
  const cap = squash(caption).replace(/[\s.:;,]+$/, '');
  const body = named
    ? `${cap ? innerHead(parts[0].label) : parts[0].label} ${parts[0].value}${parts.length > 1 ? `: ${parts.slice(1).map(p => `${innerHead(p.label)} ${p.value}`).join('; ')}` : ''}`
    : parts.map(p => `${p.label} is ${p.value}`).join('; ');
  const sentence = cap ? `${cap}, ${body}` : body[0].toUpperCase() + body.slice(1);
  return /[.!?]$/.test(sentence) ? sentence : `${sentence}.`;
};
/** The table as row sentences, or null when it is not a data table (it is then read as text). */
const tableLines = (table) => {
  if (String(table.getAttribute('role') || '') === 'presentation' || table.querySelector('table')) return null;
  const head = [], body = [];
  for (const c of [...table.children]) {
    if (c.tagName === 'TR') body.push(c);
    else if (c.tagName === 'THEAD') head.push(...kids(c, ['TR']));
    else if (c.tagName === 'TBODY' || c.tagName === 'TFOOT') body.push(...kids(c, ['TR']));
  }
  let headers = head.length ? cellsOf(head[head.length - 1], true) : [];
  if (!head.length && body.length > 1) {
    const first = kids(body[0], ['TD', 'TH']);
    if (first.length > 1 && first.every(c => c.tagName === 'TH')) headers = cellsOf(body.shift(), true);
  }
  const rows = body.map(r => cellsOf(r, false));
  const width = Math.max(headers.length, ...rows.map(r => r.length), 0);
  if (!rows.length || width < 2 || rows.some(r => r.some(c => c.length > 400))) return null;
  const capEl = kids(table, ['CAPTION'])[0], caption = capEl ? cellText(capEl) : '';
  return rows.map(r => rowSentence(headers, r, caption)).filter(Boolean);
};
const textOf = (root) => {
  const out = [];
  const walk = (n) => {
    if (n.nodeType === 3) { out.push(n.nodeValue); return; }
    if (n.nodeType !== 1 || skipped(n)) return;
    if (n.tagName === 'TABLE') { const lines = tableLines(n); if (lines) { out.push(`\n${lines.join('\n')}\n`); return; } }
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
