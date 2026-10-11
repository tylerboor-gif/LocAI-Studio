import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.mjs?url';

/** Local preserved bytes only. One page at a time bounds canvas memory. */
export function PdfOriginalView({ blob, title }: { blob: Blob; title: string }) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let live = true;
    let task: ReturnType<typeof import('pdfjs-dist')['getDocument']> | undefined;
    setDoc(null); setPage(1); setError(''); setBusy(true);
    void (async () => {
      const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
      if (!live) return;
      pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
      const data = new Uint8Array(await blob.arrayBuffer());
      if (!live) return;
      task = pdfjs.getDocument({ data, isEvalSupported: false, useSystemFonts: true });
      const loaded = await task.promise;
      if (live) setDoc(loaded);
    })().catch(e => { if (live) { setError(String(e)); setBusy(false); } });
    return () => { live = false; void task?.destroy(); };
  }, [blob]);
  useEffect(() => {
    if (!doc) return;
    let live = true;
    let render: RenderTask | undefined;
    setBusy(true); setError('');
    void doc.getPage(page).then(async source => {
      if (!live || !canvas.current) return;
      const viewport = source.getViewport({ scale: 1.5 });
      const node = canvas.current;
      node.width = Math.ceil(viewport.width); node.height = Math.ceil(viewport.height);
      render = source.render({ canvas: node, viewport });
      await render.promise;
      if (live) setBusy(false);
      source.cleanup();
    }).catch(e => { if (live) { setError(String(e)); setBusy(false); } });
    return () => { live = false; render?.cancel(); };
  }, [doc, page]);
  return <section className="pdf-original" aria-label={`Original ${title}`}>
    <div className="pdf-original-controls">
      <button className="btn btn-ghost" disabled={!doc || page <= 1} onClick={() => setPage(p => p - 1)}>Previous</button>
      <label>Page <select aria-label="PDF page" value={page} disabled={!doc} onChange={e => setPage(Number(e.target.value))}>
        {Array.from({ length: doc?.numPages ?? 1 }, (_, i) => <option key={i + 1}>{i + 1}</option>)}
      </select> of {doc?.numPages ?? '…'}</label>
      <button className="btn btn-ghost" disabled={!doc || page >= doc.numPages} onClick={() => setPage(p => p + 1)}>Next</button>
    </div>
    {busy && <p role="status">Rendering page…</p>}
    {error && <p role="alert">Could not render this PDF: {error}. Download Original remains available.</p>}
    <canvas ref={canvas} aria-label={`${title}, page ${page}`} style={{ display: busy || error ? 'none' : 'block', width: '100%', height: 'auto', background: '#fff' }} />
  </section>;
}
