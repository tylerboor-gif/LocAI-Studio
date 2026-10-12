// v6.8.3.3 #19 — GALLERY ENTRY-CARD RADIAL PREVIEW · PREVIEW / NOT PROMOTED.
//
// An isolated owner-acceptance surface (Test Lab → Radial Send To → "Gallery entry preview"). It looks like the real
// Gallery entry detail (Gallery.tsx: image · mode/date · prompt · model facts · Send-to · actions) with the long Send-To
// button array replaced by ONE radial control — the SAME RadialSendTo engine (state machine, geometry, list fallback,
// source slots, receipt), not a second radial. Production Gallery is untouched: its button array still ships.
// Read-only: the entry is read from Gallery IndexedDB when one exists, else a clearly labelled FIXTURE. Nothing is
// written to Gallery or a conversation, nothing navigates, nothing is uploaded, generated or sent.
import { useEffect, useState } from 'react';
import { RadialSendTo, radialDestinationsWithVisionChat, type RadialContext, type RadialSource } from './RadialSendTo';
import { idbGetAll, idbGet } from '../utils/idb';
import { loadCollections } from '../utils/collections';

interface PreviewEntry { source: RadialSource; prompt: string; mode: string; model?: string; aspect?: string; dims?: string; collections: string[]; when?: number; fixture: boolean }

/* A representative FIXTURE when this browser has no Gallery image (e.g. a cloud test container). Labelled everywhere. */
const FIXTURE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="768" viewBox="0 0 1024 768"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1f3a5f"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs><rect width="1024" height="768" fill="url(#g)"/><circle cx="700" cy="300" r="150" fill="#f59e0b" opacity=".85"/><path d="M0 600 L300 380 L520 560 L760 420 L1024 620 L1024 768 L0 768Z" fill="#0f172a" opacity=".8"/><text x="40" y="720" font-family="sans-serif" font-size="40" fill="#fff" opacity=".85">FIXTURE · not an owner image</text></svg>`;
const FIXTURE: PreviewEntry = {
  source: { uri: `data:image/svg+xml;utf8,${encodeURIComponent(FIXTURE_SVG)}`, name: 'FIXTURE — evening ridge study', origin: 'gallery', galleryId: 'fixture', bytes: FIXTURE_SVG.length, type: 'image/svg+xml' },
  prompt: 'FIXTURE — an evening ridge study with a low amber sun (no owner Gallery entry exists in this browser).', mode: 'image', model: 'fixture', aspect: '4:3', dims: '1024 × 768', collections: ['Fixture collection'], fixture: true,
};

async function latestGalleryImage(): Promise<PreviewEntry | null> {
  const rows = await idbGetAll('meta:');
  const metas = rows.flatMap(({ key, value }) => { try { const m = JSON.parse(String(value)); return /video|audio|chat|document|music|speech|note/i.test(m.mode ?? '') ? [] : [{ ...m, id: m.id ?? key.slice(5) }]; } catch { return []; } })
    .sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0));
  const defs = await loadCollections().catch(() => []);
  for (const m of metas.slice(0, 24)) {
    const full = await idbGet(`out:${m.id}`);
    if (typeof full !== 'string' || !/^data:image\//.test(full)) continue;
    const dims = await new Promise<string | undefined>(res => { const img = new Image(); img.onload = () => res(`${img.naturalWidth} × ${img.naturalHeight}`); img.onerror = () => res(undefined); img.src = full; });
    return {
      source: { uri: full, name: String(m.prompt ?? 'Untitled image').slice(0, 80), origin: 'gallery', galleryId: m.id, bytes: Math.round(full.length * 0.75), type: full.slice(5, full.indexOf(';')) },
      prompt: m.prompt ?? '', mode: m.mode ?? 'image', model: m.model, aspect: m.aspectRatio, dims, when: m.timestamp, fixture: false,
      collections: (m.collections ?? []).map((id: string) => defs.find(d => d.id === id)?.name ?? id),
    };
  }
  return null;
}

export function GalleryRadialPreview({ context }: { context?: RadialContext }) {
  const [entry, setEntry] = useState<PreviewEntry | null>(null);
  useEffect(() => { let live = true; void latestGalleryImage().then(e => { if (live) setEntry(e ?? FIXTURE); }).catch(() => { if (live) setEntry(FIXTURE); }); return () => { live = false; }; }, []);
  if (!entry) return <p role="status">Loading a read-only Gallery entry…</p>;
  return (
    <section className="gallery-radial-preview" aria-label="Gallery entry radial preview" data-preview-status="not-promoted" data-preview-source={entry.fixture ? 'fixture' : 'gallery'}>
      <p className="grp-banner" role="note"><strong>PREVIEW · NOT PROMOTED</strong> — how a Gallery entry would look with the Send-To button array replaced by the approved radial. The production Gallery is unchanged. {entry.fixture ? 'FIXTURE image: no Gallery image exists in this browser.' : 'Real Gallery entry, read-only.'}</p>
      <RadialSendTo context={context} destinations={radialDestinationsWithVisionChat} host={{
        source: entry.source,
        boundary: 'Preview only — nothing is written to your Gallery or a conversation, nothing opens, nothing is uploaded, generated or sent.',
        card: ({ open, toggle, triggerRef }) => (
          <article className="grp-entry" data-gallery-entry-preview>
            <img className="grp-image" src={entry.source.uri} alt={entry.prompt.slice(0, 80) || entry.source.name} />
            <div className="grp-body">
              <div className="grp-meta">{entry.mode === 'image' ? 'Image' : entry.mode}{entry.when ? ` · ${new Date(entry.when).toLocaleString()}` : ''}{entry.fixture ? ' · FIXTURE' : ''}</div>
              <div className="grp-prompt">{entry.prompt || <span className="hub-fine">(no prompt)</span>}</div>
              <div className="grp-facts">
                {entry.model && <>Model: <strong>{entry.model}</strong><br /></>}
                {entry.aspect && <>Aspect: <strong>{entry.aspect}</strong> · </>}{entry.dims && <>Size: <strong>{entry.dims}</strong> · </>}{(entry.source.bytes / 1024).toFixed(0)} KB
                {entry.collections.length > 0 && <div className="grp-collections">{entry.collections.map(c => <span key={c} className="locai-pill">{c}</span>)}</div>}
              </div>
              <div className="grp-sendto" data-radial-replaces="gallery-send-to-array">
                <button type="button" ref={triggerRef} className={`grp-dial${open ? ' on' : ''}`} data-radial-send-to aria-haspopup="menu" aria-expanded={open} onClick={toggle} title="Send To — one radial dial replaces the per-provider button groups">
                  <span aria-hidden>➚</span> Send To…
                </button>
                <span className="hub-fine">One control instead of the xAI / GPT / Gemini / Local button groups.</span>
              </div>
              <div className="grp-actions" aria-label="Entry actions (preview — not functional here)">
                {['↩ Use prompt', '⎘ Copy prompt', '⛶ View full'].map(a => <button key={a} type="button" className="btn btn-ghost" disabled title="Preview: entry actions are not wired here">{a}</button>)}
              </div>
            </div>
          </article>
        ),
      }} />
      <details className="grp-notes"><summary>Preview notes · what is and is not shown</summary>
        <ul>
          <li>Routes come from the existing Generate registry plus, inside existing provider sectors, one Interact <em>Chat · image input</em> route checked against Interact's image-input capability for eligible models. Unsupported or unverified routes stay disabled with their reason.</li>
          <li>Kimi has a Gallery → Chat handler but no Generate sector; Anthropic and DeepSeek have neither. They are not given new sectors here (owner decision at promotion).</li>
          <li>Choosing a destination produces a draft-only receipt. Real promotion (Gallery production, TAI image drop #33) is a separate owner-approved step.</li>
        </ul>
      </details>
    </section>
  );
}
