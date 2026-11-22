// ── webSources.ts (v6.8.7.3 D5) — the pages a web answer used, as data for the source pills ───────────────────────────
// A web answer no longer carries a "Sources: … address …" line in its text (TIA would read it aloud). LocAI puts the
// sources on the turn's route instead (`route.webLookup.sources`), as soon as it knows them, before the answer streams.
// One entry per page: the site's name for the pill, and, when expanded, the page title, its address, when LocAI read it
// and the passages the answer was given. Web page text only; nothing here is the owner's.
// The shape lives in sessionProtocol.ts (TaiWebSource) so the route type stays a closed, pure dependency.
import type { TaiWebSource } from '../sessionProtocol';
export type { TaiWebSource };
export const PASSAGE_SHOWN = 600;
export const MAX_SOURCES = 6;

/** "https://www.bbc.co.uk/news/x" → "bbc.co.uk". An address LocAI cannot read stays as written (shortened). */
export function siteName(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./i, '') || url.slice(0, 60); } catch { return String(url).slice(0, 60); }
}

interface PassageLike { label: string; doc: { url: string; title: string; fetchedAt: number }; text: string }
/** One source per page, in the order the answer was given them. */
export function webSourcesOf(passages: readonly PassageLike[]): TaiWebSource[] {
  const out: TaiWebSource[] = [];
  for (const p of passages) {
    const shown = p.text.length > PASSAGE_SHOWN ? `${p.text.slice(0, PASSAGE_SHOWN - 1).trimEnd()}…` : p.text;
    const had = out.find(s => s.url === p.doc.url);
    if (had) { had.labels.push(p.label); had.passages.push(shown); continue; }
    if (out.length >= MAX_SOURCES) continue;
    out.push({ labels: [p.label], site: siteName(p.doc.url), title: p.doc.title || siteName(p.doc.url), url: p.doc.url, fetchedAt: p.doc.fetchedAt, passages: [shown] });
  }
  return out;
}
