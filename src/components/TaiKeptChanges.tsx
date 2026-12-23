// ── TaiKeptChanges.tsx (v6.8.8.8 session 2, S2) — "What she changed" (Check-up › System & Spend › Sleep since v6.8.8.9 s9 C4) ──
// v6.8.8.9 s9 (C4) [Ty, 12-11]: it moved off Today (Today shows today) to the sleep pane, beside the passes that made the
// changes (SleepHealth.tsx). Its rows, Undo and "Undo all learned from test runs" are unchanged.
// Every change the sleep pass kept that still stands, each with its Why and its own Undo, and what test runs already
// taught her (a habit, a lesson, a memory or a line of her note whose evidence is all from the replay or another scripted
// run: scripts/tai-store/testRun.mjs), listed first and marked "Learned from a test run". One control beside the
// per-change Undo undoes all of those; nothing is undone without his press. The stage's "N changes while you were away"
// count reads the same list, so it is reachable here as well as from its popover.
import { useCallback, useEffect, useState } from 'react';
import { Badge, Button, ButtonRow, DetailPill, Surface, SurfaceHead } from './ui';
import { changePitch, pillLabel } from './TaiDelivery';
import { sleepChanges, sleepKept, sleepUndo, sleepUndoTestRuns, type SleepKept } from '../utils/tai/sleep/client';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const TEST_RUN_WORDS = 'Learned from a test run';
export const UNDO_ALL_WORDS = 'Undo all learned from test runs';

/** How many things a test run taught, in words. Pure. */
export function testRunLine(k: Pick<SleepKept, 'changes' | 'memories' | 'noteLines'>): string | null {
  const parts = [k.changes.filter(c => c.testRun).length, k.memories.length, k.noteLines.length];
  const [c, m, l] = parts;
  if (!c && !m && !l) return null;
  return `${[c ? plural(c!, 'change', 'changes') : null, m ? plural(m!, 'memory', 'memories') : null, l ? plural(l!, 'line of her note', 'lines of her note') : null].filter(Boolean).join(', ')} came only from test runs (the conversation replay or another scripted check), not from you.`;
}

/** The changes he has not seen yet (the stage's "N changes while you were away"); one function, so a read runs once. */
const unseenChanges = () => sleepChanges({ unseen: true });
export function TaiKeptChanges({ load = sleepKept, unseen = unseenChanges }: { load?: typeof sleepKept; unseen?: () => Promise<Array<{ id: string; at: number }>> } = {}) {
  const [kept, setKept] = useState<SleepKept | null | undefined>(undefined), [awayCount, setAwayCount] = useState(0);
  const [note, setNote] = useState(''), [busy, setBusy] = useState<string | null>(null);
  const read = useCallback(async () => {
    try { setKept(await load()); } catch { setKept(null); }
    try { setAwayCount((await unseen()).length); } catch { setAwayCount(0); }
  }, [load, unseen]);
  useEffect(() => { void read(); }, [read]);
  const undoOne = async (id: string) => {
    setBusy(id);
    try { const r = await sleepUndo(id); setNote(r.ok ? 'Undone.' : r.code === 'changed-since' ? 'Not undone: it changed since.' : 'Not undone.'); } catch (e) { setNote(`Not undone: ${(e as Error).message}`); }
    setBusy(null); await read();
  };
  const undoAll = async () => {
    setBusy('all');
    try {
      const r = await sleepUndoTestRuns();
      const done = [r.changes ? plural(r.changes, 'change', 'changes') : null, r.memories ? plural(r.memories, 'memory', 'memories') : null, r.noteLines ? plural(r.noteLines, 'note line', 'note lines') : null].filter(Boolean).join(', ');
      setNote(r.ok ? `Undone: ${done || 'nothing was left to undo'}.` : `Undone: ${done || 'nothing'}. ${plural(r.failed.length, 'thing', 'things')} could not be undone (it changed since); each still has its own Undo.`);
    } catch (e) { setNote(`Nothing was undone: ${(e as Error).message}`); }
    setBusy(null); await read();
  };
  const help = awayCount ? `${pillLabel({ changes: awayCount, ideas: 0, jobs: 0, overnight: false }) ?? ''}. Every change she kept that still stands, with its Undo.` : 'Every change she kept that still stands, with its Undo.';
  if (kept === undefined) return null;
  const line = kept ? testRunLine(kept) : null;
  const marked = kept ? kept.changes.filter(c => c.testRun) : [], rest = kept ? kept.changes.filter(c => !c.testRun) : [];
  return <Surface aria-labelledby="tai-kept-h" data-tai-today-kept>
    <SurfaceHead id="tai-kept-h" title="What she changed" help={help}
      actions={line ? <Button size="sm" variant="danger" disabled={busy !== null} onClick={() => void undoAll()} data-tai-undo-test-runs>{UNDO_ALL_WORDS}</Button> : undefined} />
    {kept === null && <p className="ui-list-meta" data-tai-today-kept-unread>Her sleep pass is not reachable, so what she changed can’t be read right now.</p>}
    {line && <p className="ui-list-meta" data-tai-test-run-line>{line}</p>}
    {note && <p className="ui-list-meta" role="status">{note}</p>}
    {kept && <ul className="ui-list" data-tai-kept-list>
      {marked.map(c => <ChangeRow key={c.id} c={c} marked busy={busy} onUndo={undoOne} />)}
      {kept.memories.map(m => <li key={m.id} className="ui-list-row" data-tai-kept-memory={m.id} data-test-run="true">
        <div><div className="ui-list-title"><Badge tone="warn">{TEST_RUN_WORDS}</Badge> A memory: “{m.text.slice(0, 160)}”</div>
          <p className="ui-list-meta">Kept {new Date(m.createdAt).toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}, in a conversation of a test run.</p></div>
      </li>)}
      {kept.noteLines.map(l => <li key={l.text} className="ui-list-row" data-tai-kept-note-line data-test-run="true">
        <div><div className="ui-list-title"><Badge tone="warn">{TEST_RUN_WORDS}</Badge> A line of her note: “{l.text.slice(0, 160)}”</div>
          <p className="ui-list-meta">It stands only on memories from a test run.</p></div>
      </li>)}
      {rest.map(c => <ChangeRow key={c.id} c={c} marked={false} busy={busy} onUndo={undoOne} />)}
      {!marked.length && !kept.memories.length && !kept.noteLines.length && !rest.length && <li className="ui-list-row" data-tai-kept-empty><span className="ui-list-meta">No change of hers stands right now.</span></li>}
    </ul>}
  </Surface>;
}

function ChangeRow({ c, marked, busy, onUndo }: { c: SleepKept['changes'][number]; marked: boolean; busy: string | null; onUndo: (id: string) => void }) {
  const { pitch, why } = changePitch(c);
  return <li className="ui-list-row" data-tai-kept-change={c.id} data-test-run={marked ? 'true' : 'false'}>
    <div><div className="ui-list-title">{marked && <><Badge tone="warn">{TEST_RUN_WORDS}</Badge> </>}{pitch}</div>
      <p className="ui-list-meta">{new Date(c.at).toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}</p></div>
    <ButtonRow>
      <DetailPill title="Why" data-tai-kept-why><p className="ui-list-meta">{why}</p></DetailPill>
      <Button size="sm" disabled={busy !== null} onClick={() => onUndo(c.id)} data-tai-kept-undo={c.id}>Undo</Button>
    </ButtonRow>
  </li>;
}
