// ── pocket/reader.tsx (v6.8.8.14 session 3, Gate A) — one file, to look at before anything else ──
//
// A file of his Shelf, or one of a Hub result's, opens here: words and Markdown to read, a picture, a PDF page by page. Its bytes come once, from the two-minute address the Mac gives
// this phone, and stay in memory until it closes; nothing is put on the phone unless he shares or saves it himself, and that he did is said only when iOS says so: it does not say whether he saved it or sent it on, so neither does this.
import { useEffect, useRef, useState } from 'react';
import { usePocket } from './app';
import { shareFile } from './composer';
import { Hers, Icon } from './parts';
import { Markdown } from './words';
import type { TiaPdf } from './pdf';
import type { Ack } from '../utils/tai/link/client';

export type FileKind = 'text' | 'markdown' | 'image' | 'pdf' | 'word' | 'other';
/** The most of a text that is drawn: more would stop the phone. */
const SHOWN = 300_000;
export const sizeWords = (n: number): string => (n < 1000 ? `${n} bytes` : n < 1e6 ? `${Math.round(n / 1000)} KB` : `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MB`);
type Seen = { at: 'getting' } | { at: 'failed'; why: string } | { at: 'here'; file: File; kind: FileKind; text?: string; cut?: boolean; url?: string };

let reader: Promise<TiaPdf> | null = null;
/** The PDF reader, fetched once, when the first PDF is opened. */
const pdfReader = (): Promise<TiaPdf> => (reader ??= new Promise<TiaPdf>((ok, no) => { const s = document.createElement('script'); s.src = '/remote/pdf.js'; s.onload = () => { const t = (globalThis as { tiaPdf?: TiaPdf }).tiaPdf; if (t) ok(t); else no(new Error('The PDF reader did not start.')); }; s.onerror = () => { s.remove(); no(new Error('The PDF reader did not come over.')); }; document.head.append(s); }).catch(e => { reader = null; throw e; }));
function PdfPage({ doc, n }: { doc: Awaited<ReturnType<TiaPdf['open']>>; n: number }) {
  const c = useRef<HTMLCanvasElement>(null), [ratio, setRatio] = useState(1.294), [why, setWhy] = useState(false);
  // A page is drawn as he comes near it, and let go when he is far from it: iOS allows a page only so much canvas.
  useEffect(() => {
    const e = c.current!; type Job = { gone: boolean; stop?: () => void }; let job: Job | null = null, last: Promise<unknown> = Promise.resolve();   // one drawing at a time on one canvas
    const come = () => { const j: Job = { gone: false }; job = j; last = last.then(async () => { if (j.gone) return; try { const d = doc.draw(n, e, e.clientWidth); j.stop = d.stop; setRatio(await d.done); setWhy(false); } catch { if (!j.gone) setWhy(true); } }); };
    const leave = () => { if (!job) return; job.gone = true; job.stop?.(); job = null; last = last.then(() => { if (!job) e.width = e.height = 0; }); };
    const o = new IntersectionObserver(([x]) => { if (x!.isIntersecting && !job) come(); else if (!x!.isIntersecting) leave(); }, { root: e.closest('.scroll'), rootMargin: '150% 0px' }); o.observe(e); return () => { o.disconnect(); leave(); };
  }, [doc, n]);
  return <figure className="page"><canvas ref={c} style={{ aspectRatio: String(1 / ratio) }} role="img" aria-label={`Page ${n} of ${doc.pages}`} />{why ? <figcaption className="fine">Page {n} could not be drawn.</figcaption> : null}</figure>;
}
function Pdf({ file }: { file: File }) {
  const [doc, setDoc] = useState<Awaited<ReturnType<TiaPdf['open']>> | null>(null), [why, setWhy] = useState<string | null>(null);
  useEffect(() => { let on = true, mine: Awaited<ReturnType<TiaPdf['open']>> | null = null; void (async () => { try { mine = await (await pdfReader()).open(await file.arrayBuffer()); if (on) setDoc(mine); else mine.close(); } catch (e) { if (on) setWhy(/password/i.test(String((e as Error)?.name)) ? 'This PDF has a password. Share it to an app that asks for it.' : 'This PDF could not be shown here. Share it to open it in another app.'); } })(); return () => { on = false; mine?.close(); }; }, [file]);
  return why ? <p className="why" role="alert">{why}</p> : !doc ? <p className="none" role="status">Opening the PDF…</p> : <>{Array.from({ length: doc.pages }, (_, i) => <PdfPage key={i} doc={doc} n={i + 1} />)}</>;
}

/** A picture, or why there is none: a kind this phone's browser cannot draw is said, never left as a blank. */
function Shown({ src, name }: { src: string; name: string }) {
  const [cannot, setCannot] = useState(false);
  return cannot ? <p className="why" role="alert">This picture could not be shown here. Share it to open it in another app.</p> : <img className="picture" src={src} alt={name} onError={() => setCannot(true)} />;
}
/** `open`: asks the Mac for the file's address (`file.open`). It is asked once; "Try again" asks anew. */
export function Reader({ name, about, open, onClose, backTo }: { name: string; about?: string; open: () => Promise<Ack>; onClose: () => void; backTo: string }) {
  const p = usePocket(), [seen, setSeen] = useState<Seen>({ at: 'getting' }), [round, again] = useState(0), [kept, setKept] = useState<'no' | 'asking' | 'done'>('no'), h = useRef<HTMLHeadingElement>(null), ask = useRef(open); ask.current = open;
  useEffect(() => { h.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    let on = true, url: string | undefined; setSeen({ at: 'getting' });
    void (async () => {
      try {
        const a = await ask.current(); if (!a.ok || typeof a.result?.url !== 'string') throw new Error(a.reason ?? 'Your Mac did not give it.'); if (!on) return;
        const r = await fetch(a.result.url, { cache: 'no-store' }); if (!r.ok) throw new Error((await r.json().catch(() => null) as { error?: string } | null)?.error ?? 'The file did not come over.');
        const b = await r.blob(), kind = (a.result.as as FileKind | undefined) ?? 'other', file = new File([b], String(a.result.name ?? name), { type: b.type }); if (!on) return;
        const whole = kind === 'text' || kind === 'markdown' ? await b.text() : undefined; if (!on) return; if (kind === 'image') url = URL.createObjectURL(b);
        setSeen({ at: 'here', file, kind, ...(whole !== undefined ? { text: whole.slice(0, SHOWN), cut: whole.length > SHOWN } : {}), ...(url ? { url } : {}) });
      } catch (e) { if (on) setSeen({ at: 'failed', why: String((e as Error)?.message ?? e) }); }
    })();
    return () => { on = false; if (url) URL.revokeObjectURL(url); };
  }, [round, name]);
  const can = seen.at === 'here' && !!navigator.canShare?.({ files: [seen.file] });
  const share = async () => { if (seen.at !== 'here' || kept === 'asking') return; setKept('asking'); try { await shareFile(seen.file); setKept('done'); } catch (e) { setKept('no'); if ((e as Error)?.name !== 'AbortError') p.say(String((e as Error)?.message ?? e)); } };
  return <section className="view list reader" data-view="reader" data-kind={seen.at === 'here' ? seen.kind : seen.at}>
    <div className="bar"><button type="button" className="pill" onClick={onClose}><Icon name="back" />{backTo}</button>{can ? <button type="button" className="pill" onClick={() => void share()}><Icon name={kept === 'done' ? 'check' : 'share'} />{kept === 'done' ? 'Shared or saved' : 'Share or save'}</button> : null}</div>
    <h1 ref={h} tabIndex={-1} className="filename">{name}</h1>{about ? <p className="fine left">{about}</p> : null}
    <div className="scroll">
      {seen.at === 'getting' ? <p className="none" role="status">Getting it from your Mac…</p>
        : seen.at === 'failed' ? <><p className="why" role="alert">{seen.why}</p><button type="button" className="act alt" onClick={() => again(n => n + 1)}>Try again</button></>
          : seen.kind === 'markdown' ? <div className="read"><Markdown text={seen.text!} /></div> : seen.kind === 'text' ? <pre className="read plain" tabIndex={0}>{seen.text}</pre>
            : seen.kind === 'image' ? <Shown src={seen.url!} name={name} /> : seen.kind === 'pdf' ? <Pdf file={seen.file} />
              : <><Hers>{seen.kind === 'word' ? 'A Word document, boss.' : 'I can’t show this kind here, boss.'}</Hers><p className="none">{sizeWords(seen.file.size)}. {can ? 'Share it, and iOS opens it in the app you choose.' : 'Open it on your Mac.'}</p></>}
      {seen.at === 'here' && seen.cut ? <p className="none">The rest is not shown here: it is {sizeWords(seen.file.size)}. {can ? 'Share it to read all of it.' : 'Read it on your Mac.'}</p> : null}
    </div></section>;
}
