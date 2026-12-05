// ── browser/textForm.ts (v6.8.8.5 session 3, Gate C1) — a page's text form (markdown) as the page reader would give it ──
//
// Cause (Ty, 12-02: TIA's facts for gemini-4-neon): Google's model docs now redirect to a page its scripts draw after the
// document is "complete", so LocAI Browser's reader read 0 characters. The same address answers a request for markdown
// with the page's source (scripts/tai-native/browser-web.mjs asks for it when the reader's text is thin). That source is
// Markdoc: tables are `{% table %}` blocks of `* cell` items with `---` between rows, or pipe tables; tags such as
// `{% badge type="supported" /%}` carry words the page shows. This turns it into the reader's shape, so every later step
// (ranking, the number check, "this model's row", the provider-page rule) reads it as it reads any page:
//   · each table row is one sentence naming its cells by header (webTables.tableToSentences), led by the section heading
//     and the tab it sits in ("Gemini 4 Neon, Standard, feature Input price: … paid Tier, per 1M tokens in USD $3.00.");
//   · a tag that shows a word keeps the word (badge label or type, tab and card titles); every other tag goes;
//   · a capability card (a section holding a title and its badge) is one line: "Structured outputs: supported";
//   · links keep their words; emphasis and code marks go; headings are lines of their own.
// Pure: no page, no network.
import { tableToSentences } from './webTables';

const TAG = /\{%\s*([\s\S]*?)\s*%\}/g;
/** A tag's attribute: quoted, or (as Google's pages write a badge's label) unquoted up to the next attribute or the tag's end. */
const attr = (tag: string, name: string) => { const m = new RegExp(`\\b${name}=(?:"([^"]*)"|([^"\\s][^]*?)(?=\\s+[\\w-]+=|\\s*\\/?\\s*$))`).exec(tag); return m ? (m[1] ?? m[2]).trim() : undefined; };
/** Inline marks: a tag's shown word, link words, no emphasis or code marks. */
export function inlineText(s: string): string {
  return s
    .replace(TAG, (_, body: string) => { const b = String(body); if (/^badge\b/.test(b)) return ` ${attr(b, 'label') ?? attr(b, 'text') ?? attr(b, 'type') ?? ''} `; if (/^(?:tab|card)\b/.test(b)) return attr(b, 'title') ?? attr(b, 'label') ?? ''; return ' '; })
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__)(.*?)\1/g, '$2').replace(/(^|[\s(])[*_]([^*_\s][^*_]*?)[*_](?=[\s).,;:]|$)/g, '$1$2')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/[ \t]+/g, ' ').trim();
}

const isRowBreak = (l: string) => /^\s*---+\s*$/.test(l);
/** A Markdoc `{% table %}` body: rows split by `---`, cells are `* ` items (a cell may run on to further lines). */
function markdocTable(lines: readonly string[]): { headers: string[]; rows: string[][] } {
  const rows: string[][] = [];
  let row: string[] = [];
  for (const l of lines) {
    if (isRowBreak(l)) { if (row.length) rows.push(row); row = []; continue; }
    const item = /^\s*\*\s+(.*)$/.exec(l);
    if (item) row.push(item[1]);
    else if (row.length && l.trim()) row[row.length - 1] += ` ${l.trim()}`;
  }
  if (row.length) rows.push(row);
  const cells = rows.map(r => r.map(inlineText));
  return { headers: cells[0] ?? [], rows: cells.slice(1) };
}
const pipeCells = (l: string) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => inlineText(c));

/** A page's markdown as the page reader's text: headings and paragraphs as lines, tables one sentence per row. */
export function markdownToReaderText(md: string): string {
  const lines = String(md ?? '').replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  let heading = '', tab = '';
  const caption = () => [heading, tab].filter(Boolean).join(', ');
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const open = /^\s*\{%\s*table\b[^%]*%\}\s*$/.exec(l);
    if (open) {
      const body: string[] = [];
      for (i++; i < lines.length && !/^\s*\{%\s*\/table\s*%\}/.test(lines[i]); i++) body.push(lines[i]);
      const t = markdocTable(body);
      out.push(...tableToSentences({ caption: caption(), headers: t.headers, rows: t.rows }));
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(l) && i + 1 < lines.length && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1])) {
      const headers = pipeCells(l), rows: string[][] = [];
      for (i += 2; i < lines.length && /^\s*\|/.test(lines[i]); i++) rows.push(pipeCells(lines[i]));
      i--;
      out.push(...tableToSentences({ caption: caption(), headers, rows }));
      continue;
    }
    /* A capability card: a section holding a title and its badge ("Structured outputs" / supported) is one line, as the
       page shows it, so the title and its answer reach a reader in the same passage ("Structured outputs: supported"). */
    if (/^\s*\{%\s*section\b[^%]*%\}\s*$/.test(l)) {
      let j = i + 1; const body: string[] = [];
      for (; j < lines.length && !/^\s*\{%\s*\/?section\b/.test(lines[j]) && body.length <= 2; j++) if (lines[j].trim()) body.push(lines[j]);
      if (j < lines.length && /^\s*\{%\s*\/section\s*%\}/.test(lines[j]) && body.length === 2 && /^\s*\{%\s*badge\b/.test(body[1])) {
        const title = inlineText(body[0].replace(/^\s*(?:[*+-]|\d+\.)\s+/, '')), badge = inlineText(body[1]);
        if (title) out.push(`${title}: ${badge}`);
        i = j;
        continue;
      }
    }
    const tabTag = /^\s*\{%\s*tab\b([^%]*)%\}\s*$/.exec(l);
    if (tabTag) { tab = attr(tabTag[1], 'title') ?? attr(tabTag[1], 'label') ?? ''; if (tab) out.push(`${tab}:`); continue; }
    if (/^\s*\{%\s*\/tabs?\s*%\}\s*$/.test(l)) { if (/\/tabs/.test(l)) tab = ''; continue; }
    const h = /^\s*(?:>\s*)?(#{1,6})\s+(.*)$/.exec(l);
    if (h) { const text = inlineText(h[2]); if (text) { heading = text; tab = ''; out.push(text); } continue; }
    const text = inlineText(l.replace(/^\s*(?:>\s*)?(?:[*+-]|\d+\.)\s+/, ''));
    if (text) out.push(text);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n');
}
