import { ResultAction } from './ResultAction';
import { useEffect, useState } from 'react';
import { claimAutoDownload } from '../utils/autoDownload';
import { generationFilename } from '../utils/download';
import { MediaLightbox } from './MediaLightbox';
import { downloadDataUri, downloadDataUrisAsZip, downloadDataUrisToFolder } from '../utils/download';
import type { EmbeddedMeta } from '../utils/metadata';

export interface ResultStageAction {
  label: string;
  title?: string;
  onClick: (url: string, index: number) => void;
  primary?: boolean;
}

interface Props {
  /** v6.4 (A1) — the immutable identity of this generation, minted ONCE when it
   *  completed. The auto-download claim keys on this and nothing else. */
  resultId: string;
  urls: string[];
  prompt: string;
  baseName: string;
  metadata: EmbeddedMeta;
  actions?: ResultStageAction[];
  /** Single-result pages may keep their proven auto-download behavior. Batches
   * deliberately do not: the Gallery is already the durable local archive. */
  autoDownloadSingle?: boolean;
}

/**
 * v6.3 Result Stage
 *
 * The old result grid tried to make every output equally large at once. That is
 * exactly what breaks when one result is 9:16 and another is 21:9, and it made
 * every image carry its own copy of the action-button aircraft panel.
 *
 * One selected truth-sized result + a filmstrip gives the art the space; Compare
 * is an explicit judgement mode where equal cells are actually useful.
 */
export function ResultStage({ resultId, urls, prompt, baseName, metadata, actions = [], autoDownloadSingle = true }: Props) {
  const [selected, setSelected] = useState(0);
  const [compare, setCompare] = useState(false);
  const [lightbox, setLightbox] = useState('');
  const [saveNote, setSaveNote] = useState('');
  const [savingAll, setSavingAll] = useState(false);

  useEffect(() => { setSelected(0); setCompare(false); setSaveNote(''); }, [urls[0], urls.length]);
  const current = urls[Math.min(selected, Math.max(0, urls.length - 1))] ?? '';
  const multi = urls.length > 1;
  const metaFor = (i: number): EmbeddedMeta => ({ ...metadata, resultSetIndex: i, resultSetCount: urls.length });

  // Preserve the old no-friction single output export. Batch results are already
  // archived individually; auto-ZIP was a browser workaround that became the UX.
  /* ⚠️ v6.4 (A1) — ONE GENERATED ASSET, AT MOST ONE AUTOMATIC DOWNLOAD.
     The old key was `resultSetId ?? timestamp ?? url`. Single xAI images have no
     result-set id, and three pages built `timestamp: Date.now()` at RENDER time,
     so any rerender (typing, KeepAlive reactivation, opening the lightbox) made
     an old result look new and downloaded it again. The key is now the id the
     page minted at completion, claimed through the same global mechanism Edit
     Session uses — a rerender or remount can only lose the claim. */
  useEffect(() => {
    if (!autoDownloadSingle || urls.length !== 1 || !current || !resultId) return;
    if (!claimAutoDownload(`result:${resultId}`)) return;
    // §9 — the CLAIM keys on resultId; the FILENAME is for a human.
    downloadDataUri(current, generationFilename(baseName, { prompt, at: Number(metadata.timestamp) || undefined }), metaFor(0));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resultId, autoDownloadSingle, current, urls.length]);

  if (!urls.length) return null;

  const saveAll = async () => {
    if (savingAll) return;
    setSavingAll(true);
    setSaveNote('');
    try {
      const ok = await downloadDataUrisToFolder(urls, baseName, metadata);
      if (ok) { setSaveNote(`Saved ${urls.length} individual files`); return; }
      downloadDataUrisAsZip(urls, baseName, metadata);
      setSaveNote('Folder access unavailable or cancelled — saved ZIP fallback');
    } finally {
      setSavingAll(false);
    }
  };

  const selectOffset = (offset: number) => {
    if (!urls.length) return;
    setSelected(currentIndex => (currentIndex + offset + urls.length) % urls.length);
  };

  const actionBar = (url: string, idx: number) => (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, flexWrap: 'wrap' }}>
      {actions.map(a => (
        <ResultAction key={a.label} className={a.primary ? 'btn btn-primary' : ''}
          style={{ fontSize: 11 }} title={a.title} onClick={() => a.onClick(url, idx)}>{a.label}</ResultAction>
      ))}
      <ResultAction style={{ fontSize: 11 }}
        onClick={() => { downloadDataUri(url, generationFilename(baseName, { prompt, at: Number(metadata.timestamp) || undefined, index: idx, total: urls.length }), metaFor(idx)); setSaveNote(`Saved result ${idx + 1}`); }}>↓ Save selected</ResultAction>
    </div>
  );

  return (
    <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
      {lightbox && <MediaLightbox src={lightbox} caption={prompt} onClose={() => setLightbox('')} />}

      {multi && (
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" aria-pressed={!compare} className={`btn ${!compare ? 'btn-primary' : 'btn-ghost'}`} style={{ fontSize: 11 }} onClick={() => setCompare(false)}>Stage</button>
            <button type="button" aria-pressed={compare} className={`btn ${compare ? 'btn-primary' : 'btn-ghost'}`} style={{ fontSize: 11 }} onClick={() => setCompare(true)}>Compare</button>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <span style={{ fontSize: 10, color: 'var(--text-dimmer)' }}>{selected + 1} of {urls.length}</span>
            <button className="btn btn-ghost" style={{ fontSize: 11 }} disabled={savingAll} onClick={() => void saveAll()}>{savingAll ? 'Saving…' : '↓ Save all…'}</button>
            <button className="btn btn-ghost" style={{ fontSize: 11 }} title="Save a ZIP when folder access is unavailable"
              onClick={() => { downloadDataUrisAsZip(urls, baseName, metadata); setSaveNote('Saved ZIP fallback'); }}>ZIP fallback</button>
          </div>
        </div>
      )}

      {!compare ? (
        <>
          <div className="result-stage-main" role="group" aria-label={`Selected result ${selected + 1} of ${urls.length}`} tabIndex={multi ? 0 : -1}
            onKeyDown={event => {
              if (event.key === 'ArrowLeft') { event.preventDefault(); selectOffset(-1); }
              if (event.key === 'ArrowRight') { event.preventDefault(); selectOffset(1); }
              if (event.key === 'Home') { event.preventDefault(); setSelected(0); }
              if (event.key === 'End') { event.preventDefault(); setSelected(urls.length - 1); }
            }}
            /* v6.4.7 (§3) — the media wrapper CLIPS nothing. `overflow: hidden`
               here cut a tall result off at the wrapper's edge, which is the
               other half of "scrolled the image and only saw its bottom". The
               stage grows with its content and the central canvas scrolls. */
            style={{ minHeight: 'min(280px, 40dvh)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'visible', outline: 'none' }}>
            <img className="result-stage-image" src={current} alt={`selected result ${selected + 1}`} draggable
              onDragStart={e => { e.dataTransfer.setData('text/plain', current); e.dataTransfer.effectAllowed = 'copy'; }}
              onClick={() => setLightbox(current)} title="Click to view fullscreen"
              style={{ display: 'block', width: 'auto', height: 'auto', maxWidth: '100%', maxHeight: 'min(58vh, 640px)', objectFit: 'contain', borderRadius: 12, cursor: 'zoom-in' }} />
          </div>
          {actionBar(current, selected)}
          {multi && (
            <div role="list" aria-label="Generated results" style={{ display: 'flex', gap: 8, overflowX: 'auto', padding: '4px 2px 2px' }}>
              {urls.map((url, i) => (
                <button key={`${i}-${url.slice(-20)}`} type="button" aria-pressed={i === selected}
                  onClick={() => setSelected(i)} title={`Select result ${i + 1}`}
                  style={{ flex: '0 0 auto', width: 92, height: 68, padding: 2, borderRadius: 9, cursor: 'pointer', overflow: 'hidden',
                    position: 'relative', border: i === selected ? '2px solid var(--accent)' : '1px solid var(--border)', background: 'var(--bg3)' }}>
                  <img src={url} alt="" style={{ width: '100%', height: '100%', display: 'block', objectFit: 'cover', borderRadius: 6 }} />
                  <span aria-hidden="true" style={{ position: 'absolute', right: 5, bottom: 4, minWidth: 18, height: 18, borderRadius: 9,
                    display: 'grid', placeItems: 'center', padding: '0 4px', background: 'rgba(0,0,0,.68)', color: '#fff', fontSize: 9, fontWeight: 700 }}>{i + 1}</span>
                </button>
              ))}
            </div>
          )}
        </>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))', gap: 10 }}>
          {urls.map((url, i) => (
            <button key={i} type="button" onClick={() => { setSelected(i); setCompare(false); }} aria-label={`Open result ${i + 1} on Stage`}
              style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 6, background: 'var(--bg3)', cursor: 'pointer', minHeight: 220, minWidth: 0 }}>
              <img src={url} alt={`result ${i + 1}`} style={{ width: '100%', height: 'clamp(220px, 34vh, 420px)', objectFit: 'contain', display: 'block' }} />
              <div style={{ marginTop: 5, fontSize: 10, color: 'var(--text-dimmer)' }}>Result {i + 1}</div>
            </button>
          ))}
        </div>
      )}
      {saveNote && <div style={{ fontSize: 10, color: 'var(--text-dimmer)', textAlign: 'right' }}>{saveNote}</div>}
    </div>
  );
}
