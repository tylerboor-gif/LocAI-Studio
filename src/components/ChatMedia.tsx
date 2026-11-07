import { useState, type ReactNode } from 'react';
import { loadCloudPrefs } from '../utils/tai/cloudPrefs';

// ── Chat media (v3.9.6) ──────────────────────────────────────────────────────
// Grok 4.5 with "Imagine in chat" enabled does NOT return an image part or a
// tool-call block — it returns ordinary markdown in the text stream:
//
//     ![A dog](https://imagine-public.x.ai/images/a-friendly-golden-retriever.jpg)
//
// So nothing needed wiring on the request side at all. What was missing was
// purely rendering: the chat bubble printed the markdown source because the
// inline renderer had no image rule. Same for any model that answers with an
// image or video URL.
//
// Deliberately narrow: this matches markdown media and bare media URLs, and
// nothing else. It is not a markdown parser and should not grow into one — the
// existing renderInlineMarkdown already owns bold, code, headings and lists.

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|avif|bmp|svg)(\?[^\s)]*)?$/i;
const VIDEO_EXT = /\.(mp4|webm|mov|m4v)(\?[^\s)]*)?$/i;

// A data: URI carries its type in the header and has no extension to match.
// This is the shape OUR OWN emitter produces for xAI's hosted image tool, so
// omitting it meant the one case we generate was the one case we skipped.
const isImageUrl = (u: string) => u.startsWith('data:image/') || IMAGE_EXT.test(u);
const isVideoUrl = (u: string) => u.startsWith('data:video/') || VIDEO_EXT.test(u);

export type MediaSegment =
  | { type: 'text'; content: string }
  | { type: 'image'; url: string; alt: string }
  | { type: 'video'; url: string; alt: string };

/** Splits a message into text runs and media, preserving order. */
export function splitMedia(text: string): MediaSegment[] {
  const out: MediaSegment[] = [];
  // ![alt](url)  |  bare http(s) URL that ends in a media extension
  // Data URIs are long and contain no whitespace or ')', so the same capture
  // works — but they must be matched as a bare token too, not just inside
  // markdown, in case a model emits one unwrapped.
  const re = /!\[([^\]]*)\]\(([^)\s]+)\)|((?:https?:\/\/|data:(?:image|video)\/)[^\s<>"')]+)/g;
  let last = 0;
  let m: RegExpExecArray | null;

  while ((m = re.exec(text)) !== null) {
    const url = m[2] ?? m[3] ?? '';
    const isImage = isImageUrl(url);
    const isVideo = isVideoUrl(url);
    // A bare link to a web page is left as text — only media is lifted out.
    if (!m[2] && !isImage && !isVideo) continue;
    if (m[2] && !isImage && !isVideo) continue;

    if (m.index > last) out.push({ type: 'text', content: text.slice(last, m.index) });
    out.push({ type: isVideo ? 'video' : 'image', url, alt: m[1] ?? '' });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ type: 'text', content: text.slice(last) });
  return out.length ? out : [{ type: 'text', content: text }];
}

export function hasMedia(text: string): boolean {
  return splitMedia(text).some(s => s.type !== 'text');
}

/** v6.8.6.4 Gate 4 (UI02): the zero-egress boundary for message media and previews. Showing a remote image or clip
 *  is a network request (it tells that host this Mac's address and whatever the URL carries), so with Zero-egress on,
 *  only media already on this Mac renders: data: and blob: URLs and this app's own origin. A remote one is shown as
 *  a plain, unloaded placeholder with its address as text, never fetched, never a live link. */
export function mediaLoadAllowed(url: string, zeroEgress: boolean = loadCloudPrefs().zeroEgress, origin: string = typeof location !== 'undefined' ? location.origin : ''): boolean {
  if (url.startsWith('data:image/') || url.startsWith('data:video/') || url.startsWith('blob:')) return true;
  if (!zeroEgress) return true;
  try { const u = new URL(url, origin || undefined); return !!origin && u.origin === origin; } catch { return false; }
}

/** One rendered image or clip, with the two things you always want next. */
/* v5.5.1 — `onRemove` lets a generated image be dropped from a turn. Note for
   the record: generated images already live in `generatedImages`, not in
   `content`, so they are never replayed to the wire — removing one saves
   memory and screen, not tokens. Vision INPUT is untouched by any of this. */
export function MediaBlock({ seg, onRemove }: { seg: MediaSegment; onRemove?: () => void }): ReactNode {
  const [broken, setBroken] = useState(false);
  if (seg.type === 'text') return null;
  if (!mediaLoadAllowed(seg.url)) {
    return (
      <div data-media-egress="blocked" style={{ margin: '8px 0', padding: '9px 12px', borderRadius: 10, background: 'var(--bg3)', fontSize: 11.5, color: 'var(--text-dim)', lineHeight: 1.5 }}>
        <div>Remote {seg.type} not loaded: Zero-egress is on, so nothing leaves this Mac{seg.alt ? ` (“${seg.alt}”)` : ''}.</div>
        <div style={{ color: 'var(--text-dimmer)', marginTop: 3, wordBreak: 'break-all' }}>{seg.url}</div>
      </div>
    );
  }

  // A model without the image tool enabled will still answer with a
  // plausible-looking URL it invented. That 404s, and a broken-image glyph with
  // no explanation is the worst possible way to say so.
  if (broken) {
    return (
      <div style={{
        margin: '8px 0', padding: '9px 12px', borderRadius: 10,
        background: 'var(--bg3)', fontSize: 11.5, color: 'var(--text-dim)', lineHeight: 1.5,
      }}>
        <div>This {seg.type} link did not load{seg.alt ? ` — "${seg.alt}"` : ''}.</div>
        <div style={{ color: 'var(--text-dimmer)', marginTop: 3 }}>
          Models invent image URLs when they have no image tool. Turn on
          <strong> Image generation</strong> in the sidebar to have one actually made.
        </div>
        <a href={seg.url} target="_blank" rel="noopener noreferrer"
          style={{ fontSize: 10.5, color: 'var(--text-dimmer)' }}>Try the link ↗</a>
      </div>
    );
  }

  return (
    <div style={{ margin: '8px 0' }}>
      {seg.type === 'image' ? (
        <img src={seg.url} alt={seg.alt || 'generated image'} loading="lazy"
          onError={() => setBroken(true)}
          style={{ maxWidth: '100%', borderRadius: 12, display: 'block' }} />
      ) : (
        <video src={seg.url} controls preload="metadata"
          onError={() => setBroken(true)}
          style={{ maxWidth: '100%', borderRadius: 12, display: 'block' }} />
      )}
      <div style={{ display: 'flex', gap: 8, marginTop: 5, alignItems: 'center', flexWrap: 'wrap' }}>
        {seg.alt && <span style={{ fontSize: 10.5, color: 'var(--text-dimmer)' }}>{seg.alt}</span>}
        <span style={{ flex: 1 }} />
        {/* These are REMOTE urls on the provider's CDN, not archive entries.
            Opening in a tab always works; a cross-origin fetch may not, so we
            link rather than pretending to save. */}
        <a href={seg.url} target="_blank" rel="noopener noreferrer"
          style={{ fontSize: 10.5, color: 'var(--text-dimmer)' }}>Open ↗</a>
        <a href={seg.url} download
          style={{ fontSize: 10.5, color: 'var(--text-dimmer)' }}>Download ↓</a>
        {onRemove && (
          <button type="button" onClick={onRemove} title="Remove this image from the conversation (the reply text stays)"
            style={{ fontSize: 10.5, color: 'var(--text-dimmer)', background: 'transparent', border: 0, padding: 0, cursor: 'pointer' }}>
            Remove ×
          </button>
        )}
      </div>
    </div>
  );
}

// ── Clipboard ────────────────────────────────────────────────────────────────

/**
 * Pulls an image off a paste event and returns it as a data URI.
 * Returns null when the clipboard holds no image, so callers can let a normal
 * text paste proceed untouched.
 */
export async function imageFromClipboard(e: React.ClipboardEvent): Promise<string | null> {
  const items = Array.from(e.clipboardData?.items ?? []);
  const item = items.find(i => i.kind === 'file' && i.type.startsWith('image/'));
  if (!item) return null;
  const file = item.getAsFile();
  if (!file) return null;
  return new Promise<string | null>((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => resolve(null);
    r.readAsDataURL(file);
  });
}
