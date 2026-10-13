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
import { loadNotes, entryScope } from '../utils/notes';
import type { HistoryEntry } from '../types';
import { loadCollections } from '../utils/collections';

interface PreviewEntry { metadata?: Partial<HistoryEntry> & {inputCount?:number}; note?: string; source: RadialSource; prompt: string; mode: string; model?: string; aspect?: string; dims?: string; collections: string[]; when?: number; fixture: boolean }

/* A representative FIXTURE when this browser has no Gallery image (e.g. a cloud test container). Labelled everywhere. */
const FIXTURE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="768" viewBox="0 0 1024 768"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1f3a5f"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs><rect width="1024" height="768" fill="url(#g)"/><circle cx="700" cy="300" r="150" fill="#f59e0b" opacity=".85"/><path d="M0 600 L300 380 L520 560 L760 420 L1024 620 L1024 768 L0 768Z" fill="#0f172a" opacity=".8"/><text x="40" y="720" font-family="sans-serif" font-size="40" fill="#fff" opacity=".85">FIXTURE · not an owner image</text></svg>`;
const FIXTURE: PreviewEntry = {
  source: { uri: `data:image/svg+xml;utf8,${encodeURIComponent(FIXTURE_SVG)}`, name: 'FIXTURE — evening ridge study', origin: 'gallery', galleryId: 'fixture', bytes: FIXTURE_SVG.length, type: 'image/svg+xml' },
  prompt: 'FIXTURE — an evening ridge study for evaluating the radial; this is not an owner Gallery entry.', mode: 'image', model: 'fixture', aspect: '4:3', dims: '1024 × 768', collections: ['Fixture collection'], fixture: true, metadata: {imageQuality:'medium',settings:'FIXTURE · 1024 × 768 · local preview only',negativePrompt:'FIXTURE · no blur'}, note:'FIXTURE note: inspect the full artwork before choosing a destination.',
};

export async function latestGalleryImage(): Promise<{entry: PreviewEntry | null; status: 'gallery'|'empty'|'unreadable'|'unavailable'}> {
  const rows = await idbGetAll('meta:');
  let unreadable = false;
  const metas = rows.flatMap(({ key, value }) => { try { const m = JSON.parse(String(value)); return /video|audio|chat|document|music|speech|note/i.test(m.mode ?? '') ? [] : [{ ...m, id: m.id ?? key.slice(5) }]; } catch { unreadable=true; return []; } })
    .sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0));
  const defs = await loadCollections().catch(() => []);
  for (const m of metas) {
    const full = await idbGet(`out:${m.id}`);
    if (typeof full !== 'string' || !/^data:image\//.test(full)) { unreadable=true; continue; }
    const dims = await new Promise<string | undefined>(res => { const img = new Image(); img.onload = () => res(`${img.naturalWidth} × ${img.naturalHeight}`); img.onerror = () => res(undefined); img.src = full; });
    if (!dims) { unreadable=true; continue; }
    return {status:'gallery',entry:{
      source: { uri: full, name: String(m.prompt ?? 'Untitled image').slice(0, 80), origin: 'gallery', galleryId: m.id, bytes: Math.round(full.length * 0.75), type: full.slice(5, full.indexOf(';')) },
      metadata:m, note:loadNotes()[entryScope(m.id)]?.text ?? '',
      prompt: m.prompt ?? '', mode: m.mode ?? 'image', model: m.model, aspect: m.aspectRatio, dims, when: m.timestamp, fixture: false,
      collections: (m.collections ?? []).map((id: string) => defs.find(d => d.id === id)?.name ?? id),
    }};
  }
  return {entry:null,status:unreadable?'unreadable':rows.length?'unavailable':'empty'};
}

export function GalleryRadialPreview({ context }: { context?: RadialContext }) {
  const [entry, setEntry] = useState<PreviewEntry | null>(null);
  const [sourceStatus,setSourceStatus] = useState('loading');
  useEffect(() => { let live = true; void latestGalleryImage().then(({entry,status}) => { if (live) {setEntry(entry ?? FIXTURE);setSourceStatus(status);} }).catch(() => { if (live) {setEntry(FIXTURE);setSourceStatus('unreadable');} }); return () => { live = false; }; }, []);
  if (!entry) return <p role="status">Loading a read-only Gallery entry…</p>;
  return (
    <section className="gallery-radial-preview" aria-label="Gallery entry radial preview" data-preview-status="not-promoted" data-preview-source={entry.fixture ? 'fixture' : 'gallery'}>
      <p className="grp-banner" role="note"><strong>PREVIEW · NOT PROMOTED</strong> — how a Gallery entry would look with the Send-To button array replaced by the approved radial. The production Gallery is unchanged. {entry.fixture ? `FIXTURE image: ${sourceStatus==='empty'?'Gallery is empty':sourceStatus==='unreadable'?'Gallery image data could not be read or decoded':'no supported image source is available'}.` : 'Real Gallery entry, read-only.'}</p>
      <RadialSendTo context={context} destinations={radialDestinationsWithVisionChat} host={{
        source: entry.source,
        center: <span role="img" aria-label="Send image to a destination" className="grp-routing-glyph">➚</span>,
        boundary: 'Preview only — nothing is written to your Gallery or a conversation, nothing opens, nothing is uploaded, generated or sent.',
        card: ({ children }) => (
          <article className="grp-entry" data-gallery-entry-preview>
            <img className="grp-image" src={entry.source.uri} alt={entry.prompt.slice(0, 80) || entry.source.name} />
            <div className="grp-body">
              <div className="grp-meta">{entry.mode === 'image' ? 'Image' : entry.mode}{entry.when ? ` · ${new Date(entry.when).toLocaleString()}` : ''}{entry.fixture ? ' · FIXTURE' : ''}</div>
              <div className="grp-prompt">{entry.prompt || <span className="hub-fine">(no prompt)</span>}</div>
              <div className="grp-facts" data-gallery-metadata>
                {entry.model && <>Model: <strong>{entry.model}</strong><br /></>}
                {entry.metadata?.imageQuality && <>Quality: <strong>{entry.metadata.imageQuality}</strong> · </>}
                {entry.metadata?.imageResolution && <>Resolution: <strong>{entry.metadata.imageResolution.toUpperCase()}</strong> · </>}
                {entry.metadata?.resultSetId && <>Result Set: <strong>{(entry.metadata.resultSetIndex ?? 0)+1}/{entry.metadata.resultSetCount ?? '?'}</strong> · </>}
                {entry.metadata?.editSessionId && <>Edit Session: <strong>{entry.metadata.editSessionTitle || 'Session'} · edit {entry.metadata.editSequence ?? '?'}</strong><br /></>}
                {entry.metadata?.inputCount != null && <>Sources: <strong>{entry.metadata.inputCount}</strong> · </>}
                {Number.isFinite(Number(entry.metadata?.estimatedCost)) && <>Est. cost: <strong>${Number(entry.metadata?.estimatedCost).toFixed(3)}</strong> · </>}
                {entry.aspect && <>Aspect: <strong>{entry.aspect}</strong> · </>}{entry.dims && <>Size: <strong>{entry.dims}</strong> · </>}{(entry.source.bytes / 1024).toFixed(0)} KB
                {entry.collections.length > 0 && <div className="grp-collections">{entry.collections.map(c => <span key={c} className="locai-pill">{c}</span>)}</div>}
              </div>
              {entry.metadata?.negativePrompt && <div className="grp-detail"><strong>Negative prompt</strong><p>{entry.metadata.negativePrompt}</p></div>}
              {entry.metadata?.settings && <div className="grp-detail"><strong>Generation settings</strong><pre>{entry.metadata.settings}</pre></div>}
              <label className="entry-note grp-entry-note">Note<textarea className="entry-note-body" readOnly value={entry.note ?? ''} placeholder="No note saved for this entry" /></label>
              <section className="grp-inline-radial" data-gallery-inline-radial data-radial-host-stage aria-label="Send To destinations">{children}</section>
              <div className="grp-actions" aria-label="Entry actions (preview — not functional here)">
                {['↩ Use prompt', '⎘ Copy prompt', '⛶ View full', '↓ Download', '☆ Favorite', 'Collections', '▣ Projects', '✎ Edit prompt & date', '🗑 Delete'].map(a => <button key={a} type="button" className="btn btn-ghost" disabled title="Preview: entry actions are not wired here">{a}</button>)}
              </div>
            </div>
          </article>
        ),
      }} />
      <details className="grp-notes"><summary>Preview notes · what is and is not shown</summary>
        <ul>
          <li>Routes come from the existing Generate registry plus, one Interact <em>Chat · image input</em> route checked against Interact's image-input capability for eligible models. Unsupported or unverified routes stay disabled with their reason.</li>
          <li>Kimi appears when its existing Gallery → Chat handler has an eligible image-capable Interact model. Providers without an existing attachment consumer remain unavailable; no production handler is invented.</li>
          <li>Choosing a destination produces a draft-only receipt. Real promotion (Gallery production, TAI image drop #33) is a separate owner-approved step.</li>
        </ul>
      </details>
    </section>
  );
}
