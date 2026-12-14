// ── components/TaiDocumentCard.tsx (v6.8.8.9 session 3, Gate D4.2; rendered by the host: components/tai holds no launcher call) — what her document tool made, on its turn ─────────────────────
// In the conversation's existing card style (the draft recipe's: .tai-recipe), no new layout: the file's name, what LocAI
// did in one line (from its own result, route.document), "Preview" (a Word file through docx-preview; the others as their
// numbered parts) and "Reveal in Finder". Nothing is shown for a turn whose document tool did not write anything.
import { useState } from 'react';
import { DocxOriginalView } from './DocxOriginalView';
import { docCall, partLine, type DocumentPart } from '../utils/tai/documents/inPlay';
import type { TaiTurnRoute } from '../utils/tai/sessionProtocol';

type Doc = NonNullable<TaiTurnRoute['document']>;
type Shown = { kind: 'docx'; blob: Blob } | { kind: 'parts'; lines: string[]; more: boolean } | { kind: 'failed'; why: string };
export function TaiDocumentCard({ doc, turnId, fetchImpl = (...a: Parameters<typeof fetch>) => fetch(...a) }: { doc: Doc; turnId: string; fetchImpl?: typeof fetch }) {
  const [shown, setShown] = useState<Shown | null>(null), [busy, setBusy] = useState(false), [revealed, setRevealed] = useState<string | null>(null);
  if (!doc.ok || !doc.path || doc.op === 'read') return null;
  const path = doc.path;
  const preview = async () => {
    if (shown) { setShown(null); return; }
    setBusy(true);
    try {
      if (/\.docx$/i.test(path)) {
        const r = await fetchImpl(`/launcher/tai/docs/file?path=${encodeURIComponent(path)}`, { headers: { 'X-LocAI-Client': 'locai-app' } });
        setShown(r.ok ? { kind: 'docx', blob: await r.blob() } : { kind: 'failed', why: 'LocAI could not open the copy.' });
      } else if (/\.pdf$/i.test(path)) setShown({ kind: 'failed', why: 'Open the PDF with Reveal in Finder.' });
      else {
        const r = await docCall<{ parts: DocumentPart[]; next: number | null }>('read', { path });
        setShown(r.ok ? { kind: 'parts', lines: r.parts.map(partLine), more: r.next != null } : { kind: 'failed', why: r.error });
      }
    } finally { setBusy(false); }
  };
  const reveal = async () => { const r = await docCall('reveal', { path }); setRevealed(r.ok ? null : r.code === 'NOT_MAC' ? 'Reveal in Finder works on the Mac.' : r.error); };
  return <div className="tai-recipe" data-tai-document={turnId} data-tai-document-op={doc.op}>
    <div className="tai-recipe-head"><strong>{doc.name}</strong>
      <button type="button" className="locai-pill tai-pill-tertiary" data-tai-document-preview disabled={busy} aria-expanded={!!shown} onClick={() => void preview()}>{shown ? 'Hide preview' : 'Preview'}</button>
      <button type="button" className="locai-pill tai-pill-tertiary" data-tai-document-reveal onClick={() => void reveal()}>Reveal in Finder</button></div>
    <p className="tai-fine">{doc.line ?? `${doc.partsChanged ?? 0} part${doc.partsChanged === 1 ? '' : 's'} changed.`}</p>
    {revealed && <p className="tai-fine" role="status">{revealed}</p>}
    {shown?.kind === 'docx' && <DocxOriginalView blob={shown.blob} title={doc.name ?? 'Document'} />}
    {shown?.kind === 'parts' && <pre className="tai-fine" data-tai-document-parts>{shown.lines.join('\n')}{shown.more ? '\n…' : ''}</pre>}
    {shown?.kind === 'failed' && <p className="tai-fine" role="status">{shown.why}</p>}
  </div>;
}
