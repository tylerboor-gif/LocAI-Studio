// ── TaiBriefingCard.tsx (v6.8.8.11 session 5, Gate C3; Ty 12-22, locked) — TIA › Memory: the Briefing Card, seen and edited ──
// The table of contents every deep brain starts with (scripts/tai-store/briefing.mjs, memory/briefingCard.ts): what is always true
// about Ty, the topics she has notes on, the last conversations. LocAI makes it from the memories each time it is read; a line he
// edits or pins is kept word for word. How full it is, is measured on the text a deep brain is really given (renderBriefing).
// Her note to herself, which she rewrites after a conversation, is one line under it with Rewrite now; its own lines open from a pill
// (v6.8.8.11 Gate Z.0; Ty 12-22: the two lists stood one under the other and said the same things twice).
import { useState } from 'react';
import { Button, ButtonRow, DetailPill, TextArea } from './ui';
import { briefingPut } from '../utils/tai/memory/client';
import { scheduleHandoverNote, type HandoverNote } from '../utils/tai/memory/handoverNote';
import { TaiHandoverNote, writtenLine } from './TaiHandoverNote';
import { BRIEFING_MAX_CHARS, renderBriefing, type BriefingCard, type BriefingLine, type BriefingSection } from '../utils/tai/memory/briefingCard';

const SECTIONS: ReadonlyArray<{ id: BriefingSection; title: string; empty: string }> = [
  { id: 'core', title: 'About you', empty: 'Nothing yet. Pin a memory to the briefing and it stands here.' },
  { id: 'topics', title: 'Active topics & #label tips', empty: 'No topic has notes yet.' },
  { id: 'threads', title: 'Recent conversations', empty: 'No conversation is summarised yet.' },
];
const dayOf = (at: number) => new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
/** "About 180 of 250 tokens": four characters a token, measured on the card as a deep brain reads it. Pure. */
export function briefingBudget(card: BriefingCard | null): { chars: number; share: number; words: string } {
  const chars = renderBriefing(card).length;
  return { chars, share: Math.min(1, chars / BRIEFING_MAX_CHARS), words: `About ${Math.round(chars / 4)} of ${BRIEFING_MAX_CHARS / 4} tokens, the same on every turn of a conversation` };
}

/** `onCard`: the card as it is after a change. `handover`: her note to herself, or null when there is none yet. */
export function TaiBriefingCard({ card, onCard, onReload, save = briefingPut, rewrite = () => scheduleHandoverNote({ idle: async () => undefined, asked: true }), handover }: { card: BriefingCard | null; onCard: (c: BriefingCard) => void; onReload: () => Promise<void>; save?: typeof briefingPut; rewrite?: () => Promise<HandoverNote | null>; handover?: HandoverNote | null }) {
  const [editing, setEditing] = useState<{ k: BriefingSection; key: string; text: string } | null>(null), [said, setSaid] = useState(''), [busy, setBusy] = useState(false);
  const change = async (k: BriefingSection, key: string, f: (l: BriefingLine) => BriefingLine | null, done: string) => {
    if (!card) return;
    setBusy(true);
    try { onCard(await save({ sections: { ...card.sections, [k]: card.sections[k].flatMap(l => { if (l.key !== key) return [l]; const n = f(l); return n ? [n] : []; }) } })); setSaid(done); }
    catch (e) { setSaid(`That was not saved: ${(e as Error).message}`); }
    setBusy(false);
  };
  const budget = briefingBudget(card);
  return <div className="tmem-briefing" data-tai-briefing>
    <div className="tmem-pane-head"><h3>Briefing Card</h3><Button variant="quiet" size="sm" disabled={busy} onClick={() => void onReload()} data-tai-briefing-reload>Read again</Button></div>
    <p className="ui-note">What every deep brain starts a conversation with. LocAI makes it from her memories each time it is read; the lines you pin or edit stay as you wrote them.</p>
    <div data-tai-briefing-budget={budget.chars}><span className="ins-bar" aria-hidden><span className="ins-bar-fill" style={{ width: `${Math.round(budget.share * 100)}%` }} /></span><p className="ui-note">{budget.words}</p></div>
    {card === null && <p className="ui-note" role="status">The Briefing Card could not be read.</p>}
    {card && SECTIONS.map(s => <section key={s.id} data-tai-briefing-section={s.id}>
      <h4 className="tmem-subhead">{s.title}</h4>
      <ol className="tmem-list">{card.sections[s.id].map(l => <li key={l.key} data-tai-briefing-line={l.key} data-pinned={l.pinned || l.edited ? 'yes' : 'no'}>
        {editing?.k === s.id && editing.key === l.key
          ? <div className="tmem-edit"><TextArea width="full" rows={2} aria-label="Edit this line" value={editing.text} onChange={e => setEditing({ ...editing, text: e.target.value })} />
            <ButtonRow><Button variant="primary" size="sm" disabled={busy || !editing.text.trim()} data-tai-briefing-save onClick={() => { const text = editing.text.trim(); setEditing(null); void change(s.id, l.key, x => ({ ...x, text, edited: true, pinned: true }), 'Saved. This line stays as you wrote it.'); }}>Save</Button>
              <Button variant="quiet" size="sm" onClick={() => setEditing(null)}>Cancel</Button></ButtonRow></div>
          : <><div className="tmem-item"><span className="tmem-text">{l.at != null && <time className="tmem-date">{dayOf(l.at)} · </time>}{l.text}</span>
              <span className="tmem-meta">{l.pinnedMemory && <span className="tmem-tier">★ Pinned memory</span>}{(l.pinned || l.edited) && <span className="tmem-tier">{l.edited ? 'Your words' : 'Kept as it is'}</span>}{l.labels?.length ? <span className="ui-note"> {l.labels.map(x => `#${x}`).join(' ')}</span> : null}</span></div>
            <ButtonRow>
              <Button variant="quiet" size="sm" disabled={busy} data-tai-briefing-pin onClick={() => void change(s.id, l.key, x => (x.pinned || x.edited ? (({ pinned: _p, edited: _e, ...rest }) => rest)(x) : { ...x, pinned: true }), l.pinned || l.edited ? 'LocAI makes this line again from her memories.' : 'Kept as it is.')}>{l.pinned || l.edited ? 'Let LocAI write it' : 'Keep as it is'}</Button>
              <Button variant="quiet" size="sm" disabled={busy} data-tai-briefing-edit onClick={() => setEditing({ k: s.id, key: l.key, text: l.text })}>Edit</Button>
            </ButtonRow></>}
      </li>)}
        {!card.sections[s.id].length && <li><span className="ui-note">{s.empty}</span></li>}</ol>
    </section>)}
    {said && <p className="ui-note" role="status" data-tai-briefing-said>{said}</p>}
    {handover !== undefined && <div className="tmem-handover" data-tai-briefing-handover>
      {handover ? <DetailPill title="Her note to herself" hint={writtenLine(handover)} data-tai-handover-open><TaiHandoverNote note={handover} reload={onReload} /></DetailPill>
        : <p className="ui-note">No note to herself yet. She writes one after a conversation.</p>}
      <Button variant="quiet" size="sm" disabled={busy} onClick={async () => { setBusy(true); try { await rewrite(); setSaid('Rewritten.'); } catch (e) { setSaid(`That did not work: ${(e as Error).message}`); } setBusy(false); await onReload(); }} data-tai-briefing-rewrite>Rewrite now</Button>
    </div>}
  </div>;
}
