// ── TaiHandoverNote.tsx (v6.8.7.4 D3) — TAI memory → TAI's note to himself ──
// The handover note TAI starts every conversation with: when it was written and by what (Apple's on-device model, LocAI's
// plain template, or Ty), and its three parts. Ty edits a line or pins it; pinned and edited lines stay word for word when
// TAI rewrites the note after a conversation. Clearing a line's text removes it. Built from the shared blocks. Reads once
// when shown and after each change; no polling.
import { useCallback, useEffect, useState } from 'react';
import { handoverGet } from '../utils/tai/memory/client';
import { HANDOVER_SECTIONS, SECTION_TITLE, saveOwnerEdit, scheduleHandoverNote, type HandoverBy, type HandoverNote, type HandoverSection } from '../utils/tai/memory/handoverNote';
import { Button, ButtonRow, Surface, SurfaceHead, TextArea } from './ui';

export const BY_LABEL: Readonly<Record<HandoverBy, string>> = { 'apple-model': "Apple's on-device model", template: 'a plain template (no model was available)', 'owner-edit': 'you', 'private-cloud': "Apple's private cloud, while TIA slept" };
export const writtenLine = (n: Pick<HandoverNote, 'writtenAt' | 'by'>) => `Written ${new Date(n.writtenAt).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} by ${BY_LABEL[n.by]}`;

/** `note` given: TAI memory read it with everything else (one read when opened), and `reload` reads again after a change. */
export function TaiHandoverNote({ deps = {}, note: given, reload }: { note?: HandoverNote | null; reload?: () => Promise<void>; deps?: { get?: typeof handoverGet; save?: (n: HandoverNote) => Promise<HandoverNote>; rewrite?: () => Promise<HandoverNote | null> } }) {
  const [own, setNote] = useState<HandoverNote | null | undefined>(undefined);
  const controlled = given !== undefined, note = controlled ? given : own;
  const [editing, setEditing] = useState<{ k: HandoverSection; i: number; text: string } | null>(null);
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const get = deps.get ?? handoverGet;
  const refresh = useCallback(async () => {
    if (controlled) { await reload?.(); return; }
    try { setNote(await get()); setError(''); } catch (e) { setNote(null); setError((e as Error).message); }
  }, [get, controlled, reload]);
  useEffect(() => { if (controlled) return; const t = setTimeout(() => void refresh(), 0); return () => clearTimeout(t); }, [refresh, controlled]);
  const save = async (next: HandoverNote) => {
    try { const saved = await (deps.save ?? (n => saveOwnerEdit(n)))(next); setError(''); if (controlled) await reload?.(); else setNote(saved); } catch (e) { setError((e as Error).message); }
  };
  const change = (k: HandoverSection, i: number, f: (l: HandoverNote['sections'][HandoverSection][number]) => HandoverNote['sections'][HandoverSection][number] | null) => {
    if (!note) return;
    const lines = note.sections[k].flatMap((l, j) => { if (j !== i) return [l]; const n = f(l); return n ? [n] : []; });
    void save({ ...note, sections: { ...note.sections, [k]: lines } });
  };
  const rewrite = async () => { setBusy(true); try { await (deps.rewrite ?? (() => scheduleHandoverNote({ idle: async () => undefined, asked: true })))(); } finally { setBusy(false); await refresh(); } };
  return (
    <Surface data-tai-handover>
      <SurfaceHead title="TIA's note to herself" help="What TIA starts each conversation with: a few things about you, what's in progress and your last few conversations. Kept on this Mac."
        actions={<Button variant="quiet" size="sm" disabled={busy} onClick={() => void rewrite()} data-tai-handover-rewrite>{busy ? 'Rewriting…' : 'Rewrite now'}</Button>} />
      {error && <p className="tn-error" role="alert">{error}</p>}
      {note === undefined && <p className="tai-fine">Reading the note…</p>}
      {note === null && !error && <p className="tai-fine" data-tai-handover-empty>No note yet. TIA writes one after your next conversation ends.</p>}
      {note && <>
        <p className="tai-fine" data-tai-handover-written>{writtenLine(note)}. Pinned lines stay as they are when TIA rewrites it.</p>
        {HANDOVER_SECTIONS.map(k => (
          <section key={k} data-tai-handover-section={k}>
            <h4 className="tmem-subhead">{SECTION_TITLE[k]}</h4>
            <ol className="tmem-list">
              {note.sections[k].map((l, i) => <li key={`${k}-${i}`} data-tai-handover-line={`${k}-${i}`} data-pinned={l.pinned ? 'yes' : 'no'}>
                {editing?.k === k && editing.i === i
                  ? <div className="tmem-edit"><TextArea aria-label="Edit this line" value={editing.text} rows={2} onChange={e => setEditing({ k, i, text: e.target.value })} />
                      <ButtonRow><Button variant="primary" size="sm" data-tai-handover-save onClick={() => { const text = editing.text.trim(); setEditing(null); change(k, i, x => text ? { ...x, text, edited: true, pinned: true } : null); }}>Save</Button>
                        <Button variant="quiet" size="sm" onClick={() => setEditing(null)}>Cancel</Button></ButtonRow></div>
                  : <>
                      <div className="tmem-item"><span className="tmem-text">{l.text}</span>
                        <span className="tmem-meta">{l.pinned && <span className="tmem-tier" data-tai-handover-pinned>Pinned</span>}{l.edited && <span className="tai-fine"> · edited by you</span>}</span></div>
                      <ButtonRow>
                        <Button variant="quiet" size="sm" data-tai-handover-pin onClick={() => change(k, i, x => (x.pinned ? (({ pinned: _p, edited: _e, ...rest }) => rest)(x) : { ...x, pinned: true }))}>{l.pinned ? 'Unpin' : 'Pin'}</Button>
                        <Button variant="quiet" size="sm" data-tai-handover-edit onClick={() => setEditing({ k, i, text: l.text })}>Edit</Button>
                      </ButtonRow>
                    </>}
              </li>)}
              {!note.sections[k].length && <li><span className="tai-fine">Nothing here yet.</span></li>}
            </ol>
          </section>
        ))}
      </>}
    </Surface>
  );
}
