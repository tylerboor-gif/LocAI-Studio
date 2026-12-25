// ── pocket/words.tsx (v6.8.8.14 session 3, Gate A) — Markdown as something to read ──
//
// Small on purpose: headings, lists, quotes, code, tables, bold, italics and links. It makes elements, never markup, so nothing in a file is ever run; a picture named in it is said by its
// words, and nothing is fetched for it.
import type { ReactNode } from 'react';

const INLINE = /(`+)([\s\S]+?)\1|\*\*([\s\S]+?)\*\*|__([\s\S]+?)__|\*([^\s*][^*]*?)\*|(?<![\w])_([^\s_][^_]*?)_(?!\w)|!\[([^\]]*)\]\([^)\s]*(?:\s+"[^"]*")?\)|\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
export function inline(s: string, depth = 0): ReactNode[] {
  const out: ReactNode[] = []; let at = 0, n = 0; if (depth > 4 || s.length > 20_000) return [s];
  for (const m of s.matchAll(INLINE)) {
    if (m.index > at) out.push(s.slice(at, m.index)); at = m.index + m[0].length; const k = n++, deep = (x: string) => inline(x, depth + 1);
    if (m[2] !== undefined) out.push(<code key={k}>{m[2].trim()}</code>); else if (m[3] !== undefined || m[4] !== undefined) out.push(<strong key={k}>{deep((m[3] ?? m[4])!)}</strong>); else if (m[5] !== undefined || m[6] !== undefined) out.push(<em key={k}>{deep((m[5] ?? m[6])!)}</em>);
    else if (m[7] !== undefined) out.push(m[7] ? `[${m[7]}]` : ''); else if (/^https?:\/\//i.test(m[9]!)) out.push(<a key={k} href={m[9]} target="_blank" rel="noreferrer noopener">{deep(m[8]!)}</a>); else out.push(...deep(m[8]!));
  }
  if (at < s.length) out.push(s.slice(at)); return out;
}
const cells = (l: string) => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim());
const ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/, STARTS = /^(?:#{1,6}\s|```|~~~|>|\s*(?:[-*+]|\d+[.)])\s|(?:\*\s*){3,}$|(?:-\s*){3,}$)/;
export function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n'), out: ReactNode[] = []; let i = 0;
  while (i < lines.length) {
    const l = lines[i]!, k = i, fence = /^(```|~~~)/.exec(l)?.[1], head = /^(#{1,6})\s+(.*?)\s*#*$/.exec(l);
    if (!l.trim()) { i++; continue; }
    if (fence) { const body: string[] = []; for (i++; i < lines.length && !lines[i]!.startsWith(fence); i++) body.push(lines[i]!); i++; out.push(<pre key={k} tabIndex={0}><code>{body.join('\n')}</code></pre>); continue; }
    if (head) { const H = (['h2', 'h3', 'h4'] as const)[Math.min(head[1]!.length, 3) - 1]!; out.push(<H key={k}>{inline(head[2]!)}</H>); i++; continue; }
    if (/^(?:(?:\*\s*){3,}|(?:-\s*){3,}|(?:_\s*){3,})$/.test(l.trim())) { out.push(<hr key={k} />); i++; continue; }
    if (l.startsWith('>')) { const body: string[] = []; for (; i < lines.length && lines[i]!.startsWith('>'); i++) body.push(lines[i]!.replace(/^>\s?/, '')); out.push(<blockquote key={k}><Markdown text={body.join('\n')} /></blockquote>); continue; }
    if (l.includes('|') && /^\s*\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lines[i + 1] ?? '')) {
      const top = cells(l), rows: string[][] = []; for (i += 2; i < lines.length && lines[i]!.includes('|'); i++) rows.push(cells(lines[i]!));
      out.push(<div key={k} className="tablebox" tabIndex={0}><table><thead><tr>{top.map((c, n) => <th key={n}>{inline(c)}</th>)}</tr></thead><tbody>{rows.map((r, n) => <tr key={n}>{top.map((_, m) => <td key={m}>{inline(r[m] ?? '')}</td>)}</tr>)}</tbody></table></div>); continue;
    }
    if (ITEM.test(l)) {
      const items: Array<{ deep: number; mark: string; text: string }> = [];
      for (; i < lines.length; i++) { const m = ITEM.exec(lines[i]!); if (m) items.push({ deep: Math.min(3, Math.floor(m[1]!.replace(/\t/g, '  ').length / 2)), mark: /\d/.test(m[2]!) ? m[2]! : '•', text: m[3]! }); else if (lines[i]!.trim() && /^\s/.test(lines[i]!) && items.length) items.at(-1)!.text += ` ${lines[i]!.trim()}`; else break; }
      out.push(<ul key={k}>{items.map((x, n) => { const box = /^\[([ xX])\]\s+/.exec(x.text); return <li key={n} data-deep={x.deep}><span aria-hidden={x.mark === '•' ? 'true' : undefined}>{box ? (box[1] === ' ' ? '☐' : '☑') : x.mark}</span><div>{box ? <span className="sr">{box[1] === ' ' ? 'Not done: ' : 'Done: '}</span> : null}{inline(box ? x.text.slice(box[0].length) : x.text)}</div></li>; })}</ul>); continue;
    }
    const body: string[] = [l]; for (i++; i < lines.length && lines[i]!.trim() && !STARTS.test(lines[i]!); i++) body.push(lines[i]!);
    out.push(<p key={k}>{inline(body.join('\n'))}</p>);
  }
  return <>{out}</>;
}
