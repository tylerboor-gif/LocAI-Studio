import React from 'react';
import { splitMedia, MediaBlock } from './ChatMedia';
import katex from 'katex';
import 'katex/dist/katex.min.css';

// ── Shared chat markdown (v4.3.3.6) ───────────────────────────────────────────
// Extracted from pages/Chat.tsx so ProjectWorkspace (and anything else that
// shows assistant prose) can render the same lightweight rich text instead of
// raw **asterisks** and unparsed headings. Deliberately small: bold, italic,
// inline code, headings, bullets, fenced code blocks, plus the existing media
// splitter. Not a full markdown engine.

function parseSegments(text: string): Array<{ type: 'text'; content: string } | { type: 'code'; lang: string; content: string }> {
  const segments: Array<{ type: 'text'; content: string } | { type: 'code'; lang: string; content: string }> = [];
  const codeBlockRe = /```(\w*)\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match;
  while ((match = codeBlockRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', content: text.slice(lastIndex, match.index) });
    }
    segments.push({ type: 'code', lang: match[1] || 'txt', content: match[2].trimEnd() });
    lastIndex = codeBlockRe.lastIndex;
  }
  if (lastIndex < text.length) {
    segments.push({ type: 'text', content: text.slice(lastIndex) });
  }
  return segments;
}

/* ── Tables (v5.1.6) ─────────────────────────────────────────────────────────
 *
 * Every provider emits pipe tables and none of them rendered: this file's own
 * header lists what it supports and tables were never on it, so the rows fell
 * through to plain text and arrived as literal `|---|---|`. Ty saw it as a
 * provider failure; it was ours, and it affected all five equally because chat,
 * Projects and the Roundtable share this one renderer.
 *
 * ⚠️ EXTRACTED TO PLACEHOLDERS FIRST, exactly like code spans and for the same
 * reason (v4.7). If a table were converted in place, every later pass would run
 * over the HTML it produced — `**bold**` inside a cell is fine, but the bullet
 * rule would also match a row starting with `-`, and the `\n` -> `<br>` pass at
 * the end would shred the markup. Order was the bug then and would be the bug
 * again. Cell contents ARE run through the inline pass deliberately, before the
 * table is stored, so bold and code inside a cell still work.
 *
 * A table is a header row, a separator row of dashes, then body rows. Anything
 * that does not match that shape is left completely alone — a stray pipe in
 * prose must not become a table.
 */
const TABLE_RE = /^[ \t]*\|(.+)\|[ \t]*\n[ \t]*\|([ \t]*:?-{1,}:?[ \t]*\|)+[ \t]*\n((?:[ \t]*\|.*\|[ \t]*(?:\n|$))*)/gm;

function splitRow(row: string): string[] {
  return row.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map(c => c.trim());
}

export function renderInlineMarkdown(text: string): string {
  // v4.7 — code spans are EXTRACTED to placeholders before anything else runs.
  //
  // They used to be converted to <code> in place, which left their contents in
  // the string for every later pass. So `**not bold**` inside backticks came out
  // as literal <strong> markup rendered inside the code span — precisely wrong
  // in a Code tab, where writing about markdown is the normal case. Escaping was
  // never the issue; ORDER was. Placeholders use a character sequence no user
  // input can contain, and are restored last. Found by Kimi.
  /* Tables come out first — before code spans, before anything. Their cells are
     rendered with the inline pass as they are extracted, so the finished markup
     can be parked in a placeholder and restored untouched at the very end. */
  const tables: string[] = [];
  const T_SENTINEL = '\u0000TBL';
  const withTables = text.replace(TABLE_RE, (match, headRow: string, _sep: string, bodyRows: string) => {
    const head = splitRow(headRow);
    const rows = (bodyRows || '').split('\n').filter(r => r.trim().startsWith('|')).map(splitRow);
    // A single-column "table" is almost always prose containing a pipe.
    if (head.length < 2) return match;
    const cell = (c: string) => renderInlineMarkdown(c);
    const th = head.map(h => `<th style="text-align:left;padding:5px 9px;border-bottom:1px solid var(--border);font-weight:600;white-space:nowrap">${cell(h)}</th>`).join('');
    const tb = rows.map(r => {
      const tds = head.map((_, i) => `<td style="padding:5px 9px;border-bottom:1px solid var(--border);vertical-align:top">${cell(r[i] ?? '')}</td>`).join('');
      return `<tr>${tds}</tr>`;
    }).join('');
    tables.push(
      `<div style="overflow-x:auto;margin:10px 0"><table style="border-collapse:collapse;font-size:12.5px;min-width:100%">`
      + `<thead><tr>${th}</tr></thead><tbody>${tb}</tbody></table></div>`,
    );
    return `\n${T_SENTINEL}${tables.length - 1}\u0000\n`;
  });

  const spans: string[] = [];
  /* ── v5.2.7 · MATH, LIFTED OUT BEFORE ESCAPING ────────────────────────────
     Ty's smoke test: `$$\int_{-\infty}^{\infty} e^{-x^2} dx = \sqrt{\pi}$$`
     arrived as literal dollar signs and backslashes. It has to come out of the
     text BEFORE the HTML escape, for the same reason code spans do: KaTeX emits
     markup, and escaping would turn it into visible tags.
     Display math (`$$…$$`) first — otherwise the inline rule eats the opening
     `$$` as an empty inline expression. `throwOnError: false` is deliberate:
     a model writing not-quite-LaTeX should show its source in red, not blank
     the message. */
  const mathSpans: string[] = [];
  const M_SENTINEL = '\u0000MATH';
  const liftMath = (src: string): string => src
    /* ⚠️ v5.2.7.3 — `\[ … \]` AND `\( … \)` TOO.
       5.2.7 handled `$$…$$` and `$…$`, which is what Gemini emits — so KaTeX
       looked like it had landed. Kimi writes the OTHER standard LaTeX
       delimiters and its integral arrived as literal brackets and backslashes.
       Both are correct LaTeX; supporting one and calling the feature done is
       how a renderer looks fixed to whoever tested it with the right model.
       Display forms first, for the same reason `$$` precedes `$`. */
    .replace(/\\\[([\s\S]+?)\\\]/g, (_m, tex: string) => {
      mathSpans.push(katexRender(String(tex), true));
      return `${M_SENTINEL}${mathSpans.length - 1}\u0000`;
    })
    .replace(/\\\(([\s\S]+?)\\\)/g, (_m, tex: string) => {
      mathSpans.push(katexRender(String(tex), false));
      return `${M_SENTINEL}${mathSpans.length - 1}\u0000`;
    })
    .replace(/\$\$([\s\S]+?)\$\$/g, (_m, tex: string) => {
      mathSpans.push(katexRender(String(tex), true));
      return `${M_SENTINEL}${mathSpans.length - 1}\u0000`;
    })
    .replace(/(^|[^\\$])\$(?!\s)([^$\n]*?\S)\$(?!\d)/g, (_m, pre: string, tex: string) => {
      mathSpans.push(katexRender(String(tex), false));
      return `${pre}${M_SENTINEL}${mathSpans.length - 1}\u0000`;
    });

  const SENTINEL = '\u0000CODE';
  const withCode = withTables.replace(/`([^`\n]+)`/g, (_m, code: string) => {
    const escaped = String(code).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    spans.push(`<code style="background:var(--bg3);padding:1px 5px;border-radius:3px;font-size:12px;font-family:var(--font-mono)">${escaped}</code>`);
    return `${SENTINEL}${spans.length - 1}\u0000`;
  });

  // Code spans are literal. Currency ($0 ... $0) must not become prose-eating math.
  const withPlaceholders = liftMath(withCode);
  return withPlaceholders
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
    .replace(/^### (.+)$/gm, '<div style="font-size:14px;font-weight:700;margin:12px 0 4px">$1</div>')
    .replace(/^## (.+)$/gm, '<div style="font-size:15px;font-weight:700;margin:14px 0 4px">$1</div>')
    .replace(/^# (.+)$/gm, '<div style="font-size:16px;font-weight:700;margin:14px 0 4px">$1</div>')
    /* ── v5.2.6 · THE REST OF THE BLOCK GRAMMAR ──────────────────────────────
       Claude, mid-smoke: "the UI doesn't have markdown list support". Half
       right, which is worse than wrong — bullets rendered and NOTHING else did.
       An ordered list arrived as `1.` `2.` `3.` at the left margin, nested
       items lost their nesting entirely, block quotes lost their mark, and a
       `---` rule came through as three hyphens.
       Order matters here and is not arbitrary: rules before bullets (`---`
       would otherwise be eaten as a `-` bullet), and indentation measured
       BEFORE the line is consumed, since the marker is what carries it. */
    // Horizontal rule — must precede the bullet rule for the reason above.
    .replace(/^\s*(?:---|\*\*\*|___)\s*$/gm,
      '<div style="height:1px;background:var(--border);margin:12px 0"></div>')
    // Block quote, one level. Nested quotes are rare enough in model output
    // that supporting them would cost more than it returns.
    .replace(/^&gt; ?(.*)$/gm,
      '<div style="border-left:2px solid var(--border);padding:2px 0 2px 10px;'
      + 'margin:4px 0;color:var(--text-dim)">$1</div>')
    // Ordered list. The number is KEPT rather than regenerated: a model writing
    // `3.` in a continued list means three, and renumbering from one would be
    // the renderer quietly disagreeing with the text.
    .replace(/^(\s*)(\d+)\. (.+)$/gm, (_m: string, pad: string, n: string, rest: string) =>
      `<div style="padding-left:${16 + Math.floor(pad.length / 2) * 16}px;margin:3px 0">`
      + `<span style="color:var(--text-dimmer)">${n}.</span> ${rest}</div>`)
    // Bullets, now indentation-aware. Two spaces per level is the common
    // convention and the one every provider in this app emits.
    .replace(/^(\s*)[-*] (.+)$/gm, (_m: string, pad: string, rest: string) =>
      `<div style="padding-left:${16 + Math.floor(pad.length / 2) * 16}px;margin:3px 0">`
      + `<span style="color:var(--text-dimmer)">·</span> ${rest}</div>`)
    /* ── LINKS, and the MCP problem they create ──────────────────────────────
       Until now a URL rendered as grey text you had to select and copy. Making
       them clickable is the easy half; the hard half is that MCP servers cite
       pages RELATIVELY — DeepWiki answers with `/wiki/anthropics/...`, no host —
       so linkifying alone would turn every citation into a live link pointing at
       localhost:5173. Claude flagged exactly this during the smoke test, and it
       is why the two shipped together rather than one and then the other.
       Markdown links first, then bare URLs; `noopener` on both, always. */
    /* v6.8.6.4 Gate 4 (UI01): an href is attribute text. Quotes are escaped (a `"` in a shared link could otherwise end the
       attribute and add an event handler), and only http(s), mailto and absolutised relative links become links; any
       other scheme (javascript:, data:, file:) stays visible as plain text. */
    .replace(/\[([^\]]+)\]\((\/?[^)\s]+)\)/g, (m: string, label: string, href: string) => {
      const safe = safeLinkHref(absolutiseLink(href));
      return safe ? `<a href="${safe}" target="_blank" rel="noopener noreferrer" `
        + `style="color:var(--accent-text);text-decoration:underline">${label}</a>` : m.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    })
    .replace(/(^|[\s(])(https?:\/\/[^\s<)"']+)/g, (_m: string, pre: string, url: string) =>
      `${pre}<a href="${safeLinkHref(url)}" target="_blank" rel="noopener noreferrer" `
      + `style="color:var(--accent-text);text-decoration:underline">${url}</a>`)
    .replace(/\n\n/g, '<br><br>').replace(/\n/g, '<br>')
    /* ── v5.2.7 · THE HTML MODELS ACTUALLY WRITE ──────────────────────────
       Everything is escaped above, which is correct and must stay that way —
       this renderer takes untrusted model output and an unescaped `<` is an
       injection. But models emit a small, predictable set of tags in prose, and
       Ty's smoke test showed every one of them arriving as visible source:
       `<kbd>Ctrl</kbd>`, `H<sub>2</sub>O`, `E = mc<sup>2</sup>`, and a
       `<details><summary>` accordion.
       So a NAMED SET is restored from its escaped form — never a general
       unescape. Anything not on this list stays visible as text, which is the
       safe direction: a stray `<script>` renders as characters. */
    .replace(/&lt;(\/?)(kbd|sub|sup|details|summary|mark)&gt;/g, '<$1$2>')
    /* HTML entities models write deliberately (`&amp;`, `&copy;`) arrived
       double-escaped as literal `&amp;copy;`. Restored from the escaped form for
       a fixed list, for the same reason and with the same limits. */
    .replace(/&amp;(amp|lt|gt|quot|copy|reg|trade|nbsp|mdash|ndash|hellip|deg|times|rarr|larr);/g, '&$1;')
    /* Backslash escapes: `\*not italic\*` must show its asterisks. Handled
       AFTER the emphasis rules, so the escaped pair was never treated as
       emphasis, and the backslash itself is dropped here. */
    .replace(/\\([*_`~[\]()#+\-.!>$])/g, '$1')
    // Restored last, so nothing above could reach inside them.
    .replace(new RegExp(`${M_SENTINEL}(\\d+)\u0000`, 'g'), (_m, i: string) => mathSpans[Number(i)] ?? '')
    .replace(new RegExp(`${SENTINEL}(\\d+)\u0000`, 'g'), (_m, i: string) => spans[Number(i)] ?? '')
    // Tables last of all, and their surrounding <br> stripped: the block already
    // carries its own margins, and a <br> either side would double the gap.
    .replace(new RegExp(`(<br>)?${T_SENTINEL}(\\d+)\u0000(<br>)?`, 'g'), (_m, _a, i: string) => tables[Number(i)] ?? '');
}

const EXT_MAP: Record<string, string> = {
  js: 'js', javascript: 'js', ts: 'ts', typescript: 'ts',
  tsx: 'tsx', jsx: 'jsx', py: 'py', python: 'py',
  rs: 'rs', rust: 'rs', go: 'go', java: 'java',
  cpp: 'cpp', c: 'c', cs: 'cs', rb: 'rb',
  php: 'php', swift: 'swift', kt: 'kt',
  html: 'html', css: 'css', scss: 'scss',
  json: 'json', yaml: 'yaml', yml: 'yml',
  toml: 'toml', sh: 'sh', bash: 'sh', zsh: 'sh',
  sql: 'sql', md: 'md', markdown: 'md',
};

function downloadCode(code: string, lang: string) {
  const ext = EXT_MAP[lang.toLowerCase()] ?? 'txt';
  const blob = new Blob([code], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `grok-code.${ext}`;
  a.click();
  URL.revokeObjectURL(url);
}

// ── Live preview (v4.3.9) ────────────────────────────────────────────────────
// Ty asked whether he could get an inline interactive preview the way this chat
// does it. He can — but NOT via the code interpreter, which is a Python sandbox
// on the provider's machine and can only ever hand back stdout. Rendering a
// page is a CLIENT job: the model writes markup, and we run it here.
//
// SECURITY, and this is the part that must not be softened. The iframe carries
// `sandbox="allow-scripts"` and deliberately NOT `allow-same-origin`. Granting
// both together is equivalent to no sandbox at all — the frame could reach back
// into this origin and read the archive, the API keys in cookies, and
// localStorage. Without same-origin the frame is an opaque origin: scripts run,
// but there is no path to anything of yours. Do not add `allow-same-origin`,
// and do not swap srcdoc for a blob: URL, which would inherit this origin.
const PREVIEWABLE = new Set(['html', 'svg', 'xml']);

/** Wraps a bare fragment so a snippet renders on a sane page. */
function previewDoc(lang: string, code: string): string {
  if (lang === 'svg') {
    return `<!doctype html><meta charset="utf-8">`
      + `<style>html,body{margin:0;height:100%;display:grid;place-items:center;background:#0b0b0e}`
      + `svg{max-width:100%;max-height:100%}</style>${code}`;
  }
  if (/<html[\s>]/i.test(code)) return code;
  return `<!doctype html><meta charset="utf-8">`
    + `<style>html,body{margin:0;font:14px/1.5 system-ui,sans-serif;color:#e8e8ea;background:#0b0b0e}`
    + `*{box-sizing:border-box}</style>${code}`;
}

function CodeBlock({ lang, content }: { lang: string; content: string }) {
  const [copied, setCopied] = React.useState(false);
  const [preview, setPreview] = React.useState(false);
  const canPreview = PREVIEWABLE.has((lang || '').toLowerCase());
  function copyCode() {
    navigator.clipboard.writeText(content).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }
  return (
    <div style={{
      background: 'var(--bg3)', border: '1px solid var(--border)',
      borderRadius: 8, margin: '10px 0', overflow: 'hidden',
    }}>
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '5px 10px', background: 'var(--bg2)',
        borderBottom: '1px solid var(--border)',
      }}>
        <span style={{ fontSize: 10, color: 'var(--text-dimmer)', fontFamily: 'var(--font-mono)' }}>
          {lang || 'code'}
        </span>
        <div style={{ display: 'flex', gap: 6 }}>
          {canPreview && (
            <button
              onClick={() => setPreview(p => !p)}
              title={preview
                ? 'Back to the source'
                : 'Render this in an isolated frame. It cannot reach your archive, keys or settings.'}
              style={{
                background: preview ? 'var(--accent-bg)' : 'none', border: 'none', cursor: 'pointer',
                fontSize: 10, color: preview ? 'var(--accent-text)' : 'var(--text-dim)',
                padding: '2px 6px', borderRadius: 4, fontFamily: 'var(--font-sans)',
                fontWeight: preview ? 650 : 400,
              }}
            >{preview ? '◧ Code' : '▶ Preview'}</button>
          )}
          <button
            onClick={copyCode}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              fontSize: 10, color: 'var(--text-dim)', padding: '2px 6px',
              borderRadius: 4, fontFamily: 'var(--font-sans)',
            }}
          >{copied ? '✓ Copied' : '⎘ Copy'}</button>
          <button
            onClick={() => downloadCode(content, lang)}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              fontSize: 10, color: 'var(--text-dim)', padding: '2px 6px',
              borderRadius: 4, fontFamily: 'var(--font-sans)',
            }}
          >↓ Download</button>
        </div>
      </div>
      {canPreview && preview ? (
        <div style={{ background: '#0b0b0e' }}>
          <iframe
            title="Preview"
            srcDoc={previewDoc((lang || '').toLowerCase(), content)}
            sandbox="allow-scripts"
            referrerPolicy="no-referrer"
            style={{ width: '100%', height: 360, border: 'none', display: 'block', background: '#0b0b0e' }}
          />
          <div style={{
            fontSize: 10, color: 'var(--text-dimmer)', padding: '5px 10px',
            borderTop: '1px solid var(--border)', fontFamily: 'var(--font-mono)',
          }}>
            isolated frame · no access to your archive, keys or settings
          </div>
        </div>
      ) : (
      <pre style={{
        margin: 0, padding: '10px 12px',
        overflowX: 'auto', fontSize: 12,
        lineHeight: 1.5, fontFamily: 'var(--font-mono)',
        whiteSpace: 'pre',
      }}><code>{content}</code></pre>
      )}
    </div>
  );
}

/** Lightweight rich-text renderer for assistant (and user) message bodies. */
/**
 * v5.2.6 — relative links from an MCP server, given a host.
 *
 * An MCP server has no idea what origin its text will be rendered in, so
 * DeepWiki cites `/wiki/anthropics/anthropic-sdk-python#6` and means its own
 * domain. Now that the transcript linkifies, an unmapped path would be a live
 * link to localhost:5173 — a 404 that looks like our bug, on a citation that
 * was correct.
 *
 * Mapped by first segment, from an explicit list. A catch-all would silently
 * rehost any path a model happened to write, which is how a link ends up
 * pointing somewhere it should not; anything unrecognised is left exactly as
 * written and renders as text.
 */
const RELATIVE_LINK_HOSTS: Array<[RegExp, string]> = [
  [/^\/wiki\//, 'https://deepwiki.com'],
  [/^\/search\//, 'https://deepwiki.com'],
];

/**
 * v5.2.7 — KaTeX, per Ty's call to take the dependency now rather than ship a
 * placeholder and rework it later.
 *
 * `throwOnError: false` renders malformed LaTeX as its own source in red. That
 * is the right failure for this app: the text came from a model, models write
 * not-quite-LaTeX regularly, and a thrown error would blank an entire reply
 * over one bad subscript.
 * `trust: false` and the default `strict` keep `\href`, `\url` and friends
 * disabled — this is untrusted input rendered into our origin.
 */
function katexRender(tex: string, display: boolean): string {
  try {
    return katex.renderToString(tex, {
      displayMode: display,
      throwOnError: false,
      trust: false,
      output: 'html',
    });
  } catch {
    // Belt and braces: renderToString should not throw with throwOnError off,
    // but a broken build of KaTeX must not take the transcript with it.
    return display ? `<pre>${tex}</pre>` : `<code>${tex}</code>`;
  }
}

/** v6.8.6.4 Gate 4 (UI01): the value for an href attribute, or null when the link must not be clickable. The input has
 *  already had `& < >` escaped by the renderer; quotes are escaped here. */
export function safeLinkHref(href: string): string | null {
  const h = href.trim();
  if (!/^(?:https?:\/\/|mailto:)/i.test(h)) return null;
  return h.replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/`/g, '&#96;');
}

export function absolutiseLink(href: string): string {
  if (!href.startsWith('/')) return href;
  for (const [pattern, host] of RELATIVE_LINK_HOSTS) {
    if (pattern.test(href)) return host + href;
  }
  return href;
}

export function MessageContent({ text }: { text: string }) {
  const segments = parseSegments(text);
  return (
    <div>
      {segments.map((seg, i) =>
        seg.type === 'code' ? (
          <CodeBlock key={i} lang={seg.lang} content={seg.content} />
        ) : (
          <div key={i}>
            {splitMedia(seg.content).map((ms, j) => ms.type === 'text'
              /* v5.2.7 — `msg-rich` gives the restored HTML subset (kbd, sub,
                 sup, details, mark) and KaTeX's display blocks somewhere to
                 hang their styles, without those rules leaking into the rest of
                 the app. */
              ? <div key={j} className="msg-rich" dangerouslySetInnerHTML={{ __html: renderInlineMarkdown(ms.content) }} />
              : <MediaBlock key={j} seg={ms} />)}
          </div>
        )
      )}
    </div>
  );
}
