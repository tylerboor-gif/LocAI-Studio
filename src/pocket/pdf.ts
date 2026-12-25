// ── pocket/pdf.ts (v6.8.8.14 session 3, Gate A1) — a PDF, page by page ──
//
// iOS shows only the first page of a PDF inside another page. So it is drawn here, by the reader LocAI already has (pdf.js), fetched from the Mac only when a PDF is opened:
// `/remote/pdf.js` and `/remote/pdf-worker.mjs`, apart from the app. Nothing in a PDF runs, and it reaches nothing outside itself.
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
export interface TiaPdf { open(data: ArrayBuffer): Promise<{ pages: number; /** Draws page `n` (from 1) to this width; gives how tall it is for its width. */ draw(n: number, canvas: HTMLCanvasElement, width: number): { done: Promise<number>; /** it is not wanted any more */ stop(): void }; close(): void }> }
pdfjs.GlobalWorkerOptions.workerSrc = '/remote/pdf-worker.mjs';
(globalThis as { tiaPdf?: TiaPdf }).tiaPdf = {
  async open(data) {
    const task = pdfjs.getDocument({ data: new Uint8Array(data), isEvalSupported: false, enableXfa: false, disableAutoFetch: true }), doc = await task.promise;
    return { pages: doc.numPages, close: () => { void task.destroy(); },
      draw(n, canvas, width) {
        let on = true, going: { cancel(): void } | null = null;
        const done = (async () => {
        const page = await doc.getPage(n), whole = page.getViewport({ scale: 1 }), sharp = Math.min(2, globalThis.devicePixelRatio || 1), viewport = page.getViewport({ scale: (width / whole.width) * sharp });
        if (!on) throw new Error('stopped'); canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
        const task = going = page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport }); await task.promise; page.cleanup(); return whole.height / whole.width; })();
        return { done, stop: () => { on = false; going?.cancel(); } };
      } };
  },
};
