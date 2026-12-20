// ── components/TaiDocumentCard.tsx (v6.8.8.9 session 3, Gate D4.2; rendered by the host: components/tai holds no launcher call) — what her document tool made, on its turn ─────────────────────
// In the conversation's existing card style (the draft recipe's: .tai-recipe), no new layout: the file's name, what LocAI
// did in one line (from its own result, route.document), "Preview" and "Reveal in Finder". Nothing is shown for a turn whose
// document tool did not write anything.
// v6.8.8.9 s9 (0.5). Cause (Ty's 12-19 record: "Preview" rendered inside the transcript and was cut off): Preview opens the
// slide-out the Roundtable's file preview uses, `PreviewPane` (src/components/PreviewPane.tsx, through utils/preview.ts
// openPreview): a Word file or a PDF as its original, the others as their numbered parts. Nothing renders in the transcript.
import { useState } from 'react';
import { docCall, partLine, type DocumentPart } from '../utils/tai/documents/inPlay';
import { openPreview } from '../utils/preview';
import type { TaiTurnRoute } from '../utils/tai/sessionProtocol';

type Doc = NonNullable<TaiTurnRoute['document']>;
export function TaiDocumentCard({ doc, turnId, fetchImpl = (...a: Parameters<typeof fetch>) => fetch(...a), open = openPreview }: { doc: Doc; turnId: string; fetchImpl?: typeof fetch; /** tests */ open?: typeof openPreview }) {
  const [failed, setFailed] = useState<string | null>(null), [busy, setBusy] = useState(false), [revealed, setRevealed] = useState<string | null>(null);
  if (!doc.ok || !doc.path || doc.op === 'read') return null;
  const path = doc.path, name = doc.name ?? path.split('/').pop() ?? 'Document';
  const preview = async () => {
    setBusy(true); setFailed(null);
    try {
      if (/\.(docx|pdf)$/i.test(path)) {
        const r = await fetchImpl(`/launcher/tai/docs/file?path=${encodeURIComponent(path)}`, { headers: { 'X-LocAI-Client': 'locai-app' } });
        if (!r.ok) { setFailed('LocAI could not open the copy.'); return; }
        open({ kind: 'file', title: name, name, text: '', original: await r.blob(), source: 'TIA' });
      } else {
        const r = await docCall<{ parts: DocumentPart[]; next: number | null }>('read', { path });
        if (!r.ok) { setFailed(r.error); return; }
        open({ kind: 'file', title: name, name: `${name}.txt`, text: `${r.parts.map(partLine).join('\n')}${r.next != null ? '\n…' : ''}`, source: 'TIA' });
      }
    } catch { setFailed('LocAI could not open the copy.'); }
    finally { setBusy(false); }
  };
  const reveal = async () => { const r = await docCall('reveal', { path }); setRevealed(r.ok ? null : r.code === 'NOT_MAC' ? 'Reveal in Finder works on the Mac.' : r.error); };
  return <div className="tai-recipe" data-tai-document={turnId} data-tai-document-op={doc.op}>
    <div className="tai-recipe-head"><strong>{doc.name}</strong>
      <button type="button" className="locai-pill tai-pill-tertiary" data-tai-document-preview disabled={busy} onClick={() => void preview()}>Preview</button>
      <button type="button" className="locai-pill tai-pill-tertiary" data-tai-document-reveal onClick={() => void reveal()}>Reveal in Finder</button></div>
    <p className="tai-fine">{doc.line ?? `${doc.partsChanged ?? 0} part${doc.partsChanged === 1 ? '' : 's'} changed.`}</p>
    {revealed && <p className="tai-fine" role="status">{revealed}</p>}
    {failed && <p className="tai-fine" role="status">{failed}</p>}
  </div>;
}
