import { parseCsv, previewDocument } from '../utils/previewFormats';
import { PdfOriginalView } from './PdfOriginalView';
import { DocxOriginalView } from './DocxOriginalView';
/* ── PreviewPane (v5.5.1) ─────────────────────────────────────────────────────
   The reader for the file-card contract. Opens when anything calls
   openPreview(), pins itself, resizes by dragging its left edge, remembers its
   width, closes on × or Esc. Renderers are chosen by previewKindFor — a table,
   so a new kind (PDF, HTML sandbox, tables, 3D) is one row and one branch. */
import React, { useSyncExternalStore, useState, useEffect, useRef, useCallback } from 'react';
import {
  subscribePreview, getPreview, closePreview, previewKindFor,
  readPreviewWidth, savePreviewWidth, PREVIEW_MIN_W, type PreviewTarget,
} from '../utils/preview';
import { MessageContent } from './MessageContent';
import { SURFACE_LAYOUT_EVENT } from '../surface/useSurfaceVoid';
import { loadProjectSource, loadStructuredSource, type StructuredSource } from '../utils/documentSources';

function CodeLines({ text, diff = false }: { text: string; diff?: boolean }) {
  const lines = text.split('\n').slice(0, 3000);
  return (
    <pre className="preview-code">
      {text.split('\n').length > 3000 && <span>Preview shows first 3,000 lines; download retains the complete source.\n</span>}
      {lines.map((l, i) => {
        const cls = !diff ? 'ln'
          : l.startsWith('+') ? 'ln add'
          : l.startsWith('-') ? 'ln del'
          : l.startsWith('@@') ? 'ln hunk' : 'ln';
        return <span key={i} className={cls}>{l === '' ? ' ' : l}</span>;
      })}
    </pre>
  );
}

function Body({ target, revision }: { target: PreviewTarget; revision: number }) {
  if (target.kind === 'image') return <img className="preview-img" src={target.src} alt={target.title} />;
  if (target.kind === 'diff') return <CodeLines text={target.diff} diff />;
  const text = revision === 0 ? target.text : (target.revisions?.[revision - 1]?.text ?? target.text);
  const kind = previewKindFor(target.name);
  switch (kind) {
    case 'markdown': return <MessageContent text={text} />;
    case 'html':
    case 'svg': return <RenderedDocument text={text} title={target.title} />;
    case 'csv': {
      let parsed:ReturnType<typeof parseCsv>;
      try { parsed=parseCsv(text); } catch(error) { return <p>{String(error)}</p>; }
      const {rows,truncated}=parsed;
      return <><div className="preview-format-note">Table · first row used as headings{truncated ? ' · showing first 200 data rows; Raw retains the full file' : ''}</div>
        <div className="preview-table-wrap"><table><thead><tr>{rows[0]?.slice(0,50).map((value,index)=><th key={index}>{value}</th>)}</tr></thead>
        <tbody>{rows.slice(1).map((row,index)=><tr key={index}>{row.slice(0,50).map((value,column)=><td key={column}>{value}</td>)}</tr>)}</tbody></table></div>
        {rows.some(row=>row.length>50)&&<p>Showing first 50 columns. Open Raw for all columns.</p>}</>;
    }
    case 'json': {
      let value:unknown;
      try { value=JSON.parse(text); } catch { return <><p>Invalid JSON · source shown below</p><CodeLines text={text}/></>; }
      return <JsonTree value={value}/>;
    }
    case 'code':
    case 'text': return <CodeLines text={text} />;
    case 'docx':
    case 'pdf': return <CodeLines text={text} />;
    case 'image': return (
      <div className="preview-unsupported">
        This entry is an image but the project holds its extracted text, not its pixels.
        Open it from the Gallery to see the picture.
      </div>
    );
    default: return (
      <div className="preview-unsupported">
        Nothing renders <strong>{target.name}</strong> yet — this pane knows markdown, code,
        text, JSON and images. Download it from the Files pane instead.
      </div>
    );
  }
}

function StructuredBody({ source }: { source: StructuredSource }) {
  if (!source.blocks.length) return <div className="preview-unsupported">No extractable text was found. The original is still available.</div>;
  return <article className="preview-structured">
    {source.blocks.map(block => {
      if (block.kind === 'heading') {
        const level = Math.min(6, Math.max(1, block.level ?? 2));
        return React.createElement(`h${level}`, { key: block.id, id: block.id }, block.text);
      }
      if (block.kind === 'table' && block.rows) return <div className="preview-table-wrap" key={block.id}><table><tbody>{block.rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}</tbody></table></div>;
      if (block.kind === 'list-item') return <div className="preview-list-item" key={block.id}>• {block.text}</div>;
      return <section key={block.id} id={block.id} data-page={block.page}><div className="preview-block-locator">{block.page ? `Page ${block.page}` : block.kind !== 'paragraph' ? block.kind : ''}</div><p>{block.text}</p></section>;
    })}
  </article>;
}

function RenderedDocument({ text, title }: { text: string; title: string }) {
  const doc = React.useMemo(() => previewDocument(text), [text]);
  return <><div className="preview-format-note">Rendered locally · scripts and external resources disabled</div>
    <iframe title={title} className="preview-frame" sandbox="" referrerPolicy="no-referrer" srcDoc={doc} /></>;
}
function JsonTree({ value, label = 'JSON', depth = 0 }: { value: unknown; label?: string; depth?: number }) {
  const [expanded, setExpanded] = useState(depth === 0);
  if (value === null || typeof value !== 'object') return <div className="preview-json-leaf"><strong>{label}</strong>: {JSON.stringify(value)}</div>;
  const entries = Object.entries(value);
  return <details className="preview-json" open={expanded} onToggle={e => setExpanded(e.currentTarget.open)}><summary>{label} · {entries.length} {Array.isArray(value) ? 'items' : 'fields'}</summary>
    {expanded && (depth < 8 ? entries.slice(0, 100).map(([k, v]) => <JsonTree key={k} label={k} value={v} depth={depth + 1} />) : <span>Open Raw for deeper values.</span>)}
    {entries.length > 100 && <p>First 100 entries shown. Raw retains the complete data.</p>}</details>;
}

export function PreviewPane() {
  const { target, openedAt } = useSyncExternalStore(subscribePreview, getPreview, getPreview);
  const [width, setWidth] = useState(readPreviewWidth);
  const [revision, setRevision] = useState(0);
  const [viewMode, setViewMode] = useState<'rendered' | 'text' | 'original'>('rendered');
  const [structured, setStructured] = useState<StructuredSource | null>(null);
  const [original, setOriginal] = useState<{ blob: Blob; url: string } | null>(null);
  const [search, setSearch] = useState('');
  const [dragging, setDragging] = useState(false);
  const startRef = useRef<{ x: number; w: number } | null>(null);
  /** §6.2 — the Preview body is its own scroll surface; Jump To scrolls THIS. */
  const bodyRef = useRef<HTMLDivElement | null>(null);

  // A new target opens on the current version, rendered.
  useEffect(() => {
    setRevision(0); setViewMode('rendered'); setSearch(''); setStructured(null); setOriginal(null);
    // v6.8.8.9 s9 (0.5): bytes handed over (TIA's document card): shown as the original, no project store asked.
    if (target?.kind === 'file' && target.original) {
      const typed = target.name.toLowerCase().endsWith('.pdf') && target.original.type !== 'application/pdf' ? target.original.slice(0, target.original.size, 'application/pdf') : target.original;
      const url = URL.createObjectURL(typed);
      setOriginal({ blob: typed, url }); setViewMode('original');
      return () => { URL.revokeObjectURL(url); };
    }
    if (target?.kind !== 'file' || !target.fileId) return;
    let live = true;
    let objectUrl: string | undefined;
    void Promise.all([loadStructuredSource(target.fileId), loadProjectSource(target.fileId)]).then(([nextStructured, blob]) => {
      if (!live) return;
      setStructured(nextStructured);
      if (blob) {
        const typedBlob = target.name.toLowerCase().endsWith('.pdf') && blob.type !== 'application/pdf'
          ? blob.slice(0, blob.size, 'application/pdf') : blob;
        objectUrl = URL.createObjectURL(typedBlob);
        setOriginal({ blob: typedBlob, url: objectUrl });
      }
    });
    return () => { live = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [openedAt, target]);

  // Esc closes. Listener only while open, so a closed pane costs nothing.
  useEffect(() => {
    if (!target) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closePreview(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target]);

  // The width is a CSS variable on the shell so the main column can reserve it.
  useEffect(() => {
    const shell = document.querySelector('.app-shell') as HTMLElement | null;
    if (!shell) return;
    shell.style.setProperty('--preview-w', `${width}px`);
    shell.setAttribute('data-preview', target ? 'on' : 'off');
    /* v6.8.8.10 s1 (0.5). Cause (Ty 12-20): the pane resizes the shell by CSS alone, so the void lattice kept its old measure and stayed behind the composer after the pane closed. Tell it now and once the layout has settled. */
    const relayout = () => window.dispatchEvent(new Event(SURFACE_LAYOUT_EVENT));
    relayout();
    const frame = requestAnimationFrame(relayout);
    return () => { cancelAnimationFrame(frame); shell.setAttribute('data-preview', 'off'); relayout(); requestAnimationFrame(relayout); };
  }, [width, target]);

  const onGripDown = useCallback((e: React.PointerEvent) => {
    startRef.current = { x: e.clientX, w: width };
    setDragging(true);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }, [width]);
  const onGripMove = useCallback((e: React.PointerEvent) => {
    if (!startRef.current) return;
    const max = Math.floor(window.innerWidth * 0.6);
    const next = Math.min(max, Math.max(PREVIEW_MIN_W, startRef.current.w + (startRef.current.x - e.clientX)));
    setWidth(next);
  }, []);
  const onGripUp = useCallback(() => {
    if (!startRef.current) return;
    startRef.current = null; setDragging(false); savePreviewWidth(width);
    window.dispatchEvent(new Event(SURFACE_LAYOUT_EVENT)); requestAnimationFrame(() => window.dispatchEvent(new Event(SURFACE_LAYOUT_EVENT)));   // v6.8.8.10 s1 (0.5): the drag is done, so the lattice measures again
  }, [width]);

  if (!target) return null;
  const revisions = target.kind === 'file' ? (target.revisions ?? []) : [];
  const canModes = target.kind === 'file';
  const currentText = target.kind === 'file' ? (revision === 0 ? target.text : (target.revisions?.[revision - 1]?.text ?? target.text)) : '';

  return (
    <aside className="preview-zone" aria-label="Preview">
      <div className={`preview-grip${dragging ? ' active' : ''}`} title="Drag to resize"
        onPointerDown={onGripDown} onPointerMove={onGripMove} onPointerUp={onGripUp} onPointerCancel={onGripUp} />
      <div className="preview-head">
        <span className="preview-kicker">Preview</span>
        {/* §6.3 — Close sits at the LEFT, beside the title, mac-style. It used
            to be the last item in a wrapping action row, which is exactly the
            control that slid under an adjacent rail at narrow widths — the one
            affordance that must never become unreachable. */}
        <button type="button" className="btn btn-ghost btn-icon preview-close" onClick={closePreview}
          title="Close (Esc)" aria-label="Close preview">×</button>
        <span className="preview-title" title={target.title}>{target.title}</span>
        {target.source && <span className="preview-meta">{target.source}</span>}
        <div className="preview-tools">
          {target.kind === 'file' && <label className="preview-search"><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Find in text…" aria-label="Find in extracted text" />{search && <span>{currentText.toLowerCase().split(search.toLowerCase()).length - 1}</span>}</label>}
          {structured && structured.blocks.some(b => b.kind === 'heading' || b.page) && <select className="btn btn-ghost" defaultValue="" onChange={e => {
            const id = e.target.value;
            if (!id) return;
            /* ⚠️ §6.2 — SCOPED TO THIS PREVIEW, NOT THE DOCUMENT.
               `document.getElementById(id).scrollIntoView()` searched the whole
               page and scrolled whichever scrollport happened to contain the
               match — usually the app, not the Preview body, which is its own
               scroll surface. Jump To therefore did nothing visible. Query
               inside the preview body and scroll THAT element. */
            const body = bodyRef.current;
            const el = body?.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
            if (!body || !el) return;
            body.scrollTo({ top: el.offsetTop - body.offsetTop - 8, behavior: 'smooth' });
          }}><option value="">Jump to…</option>{structured.blocks.filter(b => b.kind === 'heading' || b.page).map(b => <option key={b.id} value={b.id}>{b.page ? `Page ${b.page}` : b.text.slice(0, 60)}</option>)}</select>}
          {revisions.length > 0 && (
            <select className="btn btn-ghost" value={revision} onChange={e => setRevision(Number(e.target.value))}
              title="Previous versions are kept when a model writes a file">
              <option value={0}>current</option>
              {revisions.map((r, i) => (
                <option key={i} value={i + 1}>v-{i + 1} · {new Date(r.at).toLocaleString()}{r.by ? ` · ${r.by}` : ''}</option>
              ))}
            </select>
          )}
          {target.kind === 'file' && <button className="btn btn-ghost" onClick={() => { const url = URL.createObjectURL(new Blob([currentText], { type: 'text/plain;charset=utf-8' })); const a = document.createElement('a'); a.href = url; a.download = `${target.name}.extracted.txt`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }}>Download extracted text</button>}
          {target.kind === 'file' && original && <button className="btn btn-ghost" onClick={() => { const a = document.createElement('a'); a.href = original.url; a.download = target.name; a.click(); }}>Download original</button>}
          {canModes && <div className="preview-mode-tabs">
            <button type="button" className={`btn btn-ghost ${viewMode === 'rendered' ? 'active' : ''}`} onClick={() => setViewMode('rendered')}>Rendered</button>
            <button type="button" className={`btn btn-ghost ${viewMode === 'text' ? 'active' : ''}`} onClick={() => setViewMode('text')}>Text</button>
            <button type="button" className={`btn btn-ghost ${viewMode === 'original' ? 'active' : ''}`} disabled={!original} onClick={() => setViewMode('original')}>Original</button>
          </div>}

        </div>
      </div>
      <div className="preview-body scrollbar-thin" ref={bodyRef}>
        {target.kind === 'file' && target.processingWarning && <div className="preview-format-note">{target.processingWarning}</div>}
        {/* v6.8.6.5 Gate 3 (DOC04): every mode either shows the selected revision or says why it does not. The imported
            original never follows text revisions; the structured view describes the import, so a historical revision is
            shown as its own text instead. */}
        {target.kind === 'file' && viewMode === 'original' && original && <div className="preview-format-note" data-preview-provenance="original">Imported original, preserved byte for byte. It does not change with text revisions{revision ? `; the selected v-${revision} is under Text` : ''}.</div>}
        {target.kind === 'file' && viewMode === 'rendered' && structured && revision > 0 && <div className="preview-format-note" data-preview-provenance="revision-text">Showing the text of v-{revision}. The formatted view describes the imported file, not this revision.</div>}
        {target.kind === 'file' && viewMode === 'text'
          ? <CodeLines text={currentText} />
          : target.kind === 'file' && viewMode === 'original'
            ? original && target.name.toLowerCase().endsWith('.pdf')
              ? <PdfOriginalView blob={original.blob} title={target.title} />
              /* Preserve the existing DOCX Original renderer independently of PDF. */
              : original && target.name.toLowerCase().endsWith('.docx')
                ? <DocxOriginalView blob={original.blob} title={target.title} />
                : <div className="preview-unsupported">This original is preserved byte-for-byte. Use Original download to open it in its native application.</div>
            : target.kind === 'file' && structured && revision === 0
              ? <StructuredBody source={structured} />
              : <Body target={target} revision={revision} />}
      </div>
    </aside>
  );
}
