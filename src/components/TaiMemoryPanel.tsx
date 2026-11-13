// ── TaiMemoryPanel.tsx (v6.8.5 M7) — Test Lab → TAI memory ──
// TAI's one memory, kept by the LocAI launcher on this Mac (it survives clearing Chrome's site data). The owner sees
// what TAI remembers and what he learned, corrects or deletes any of it, adds a memory, imports the browser's copy
// once (that copy stays as a read-only rollback view), chooses how memories are matched, and exports everything.
// Reads once when opened and on Refresh; no polling.
import { useCallback, useEffect, useState } from 'react';
import type { TaiMemory } from '../utils/tai/contracts';
import { learnedLog, memoryExport, memoryList, memoryPut, memoryRemove, memorySearch, memorySetBackend, memoryStatus, memoryUpdate, type LearnedEntry, type MemoryStatus } from '../utils/tai/memory/client';
import { Select } from './ui';
import { browserMemorySources, importBrowserMemory } from '../utils/tai/memory/importer';

const ACTION: Record<LearnedEntry['action'], string> = { learned: 'Learned', noticed: 'Noticed', reinforced: 'Came up again', promoted: 'Now known', corrected: 'Corrected', superseded: 'Replaced', expired: 'Faded', deleted: 'Deleted' };

export function TaiMemoryPanel() {
  const [status, setStatus] = useState<MemoryStatus | null>(null);
  const [memories, setMemories] = useState<TaiMemory[]>([]);
  const [log, setLog] = useState<LearnedEntry[]>([]);
  const [browser, setBrowser] = useState<Array<{ path: string; chars: number }> | null>(null);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [query, setQuery] = useState(''), [found, setFound] = useState<{ basis: string; ids: string[] } | null>(null);
  const [draft, setDraft] = useState(''), [note, setNote] = useState(''), [error, setError] = useState('');
  const refresh = useCallback(async () => {
    try {
      const [s, m, l] = await Promise.all([memoryStatus(), memoryList({ limit: 200 }), learnedLog(30)]);
      if (!s?.manifest) throw new Error('LocAI answered without a memory status');
      setStatus(s); setMemories(Array.isArray(m) ? m : []); setLog(Array.isArray(l) ? l : []); setError('');   // an unexpected reply never breaks TAI Activity
      setBrowser(await browserMemorySources().catch(() => []));
    } catch (e) { setError(`TAI memory is not reachable: ${(e as Error).message}. Restart LocAI (npm run dev).`); }
  }, []);
  useEffect(() => { const t = setTimeout(() => void refresh(), 0); return () => clearTimeout(t); }, [refresh]);
  const act = async (fn: () => Promise<unknown>, done?: string) => { try { await fn(); if (done !== undefined) setNote(done); setError(''); } catch (e) { setError((e as Error).message); } await refresh(); };
  const search = async () => { try { const r = await memorySearch({ text: query, limit: 8 }); setFound({ basis: r.basis, ids: r.hits.map(h => h.memory.id) }); } catch (e) { setError((e as Error).message); } };
  const download = async () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(await memoryExport(), null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = `locai-tai-memory-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  if (error && !status) return <p className="tai-fine" role="status">{error}</p>;
  if (!status) return <p className="tai-fine">Reading TAI memory…</p>;
  const shown = found ? memories.filter(m => found.ids.includes(m.id)).sort((a, b) => found.ids.indexOf(a.id) - found.ids.indexOf(b.id)) : memories.slice(0, 20);
  const model = status.manifest.embedding?.model;
  return (
    <div className="tn-panel" data-tai-memory>
      <p className="tn-stat">{status.memories} memor{status.memories === 1 ? 'y' : 'ies'} · kept by LocAI on this Mac, not in the browser</p>
      <p className="tai-fine">Matching: {status.manifest.embedding?.backend === 'apple-nl' ? `Apple NaturalLanguage${model ? ` (${model})` : ''}` : status.manifest.embedding?.backend === 'keyword' ? 'keywords only' : 'browser embeddings'}{status.pending ? ` · ${status.pending} waiting to be indexed` : ''}. Every local TAI option recalls from this one memory.</p>
      <Select label="Match memories by" value={(status.manifest.embedding?.backend === 'apple-nl' ? 'apple-nl' : 'keyword') as 'apple-nl' | 'keyword'} width="lg"
        options={[{ value: 'apple-nl', label: 'Apple NaturalLanguage (on this Mac)' }, { value: 'keyword', label: 'Keywords only' }]}
        onChange={v => void act(() => memorySetBackend(v), 'Changed; memories are re-indexed.')} />
      {error && <p className="tn-error" role="alert">{error}</p>}
      {note && <p className="tai-fine" role="status">{note}</p>}
      <div className="tn-row"><input aria-label="Search TAI memory" value={query} onChange={e => { setQuery(e.target.value); if (!e.target.value) setFound(null); }} placeholder="Search what TAI remembers" />
        <button type="button" className="btn btn-ghost" disabled={!query.trim()} onClick={() => void search()}>Search</button></div>
      {found && <p className="tai-fine">{found.ids.length} found by {found.basis === 'embedding' ? 'meaning' : 'keywords'}.</p>}
      <ol className="tn-list" data-memory-list>
        {shown.map(m => <li key={m.id} data-memory={m.id}>
          {editing?.id === m.id
            ? <><textarea aria-label="Correct this memory" value={editing.text} onChange={e => setEditing({ id: m.id, text: e.target.value })} rows={2} />
                <button type="button" className="tai-pill" onClick={() => void act(async () => { await memoryUpdate(m.id, { text: editing.text }); setEditing(null); }, 'Corrected.')}>Save</button>
                <button type="button" className="tai-pill" onClick={() => setEditing(null)}>Cancel</button></>
            : <><span>{m.text}</span> {m.source === 'tai-verified' ? <span className="tai-chip" data-state="ready" data-tai-memory-verified title="Written by LocAI after it checked the action really happened">Verified</span> : <span className="tai-fine">{m.source === 'tai-learned' ? 'TAI learned' : m.source === 'imported' ? 'imported' : 'you added'}</span>}
                {m.source !== 'tai-verified' && <button type="button" className="tai-pill" onClick={() => setEditing({ id: m.id, text: m.text })}>Correct</button>}
                <button type="button" className="tai-pill" onClick={() => void act(() => memoryRemove(m.id), m.source === 'tai-verified' ? 'Deleted from TAI memory. The action stays in TAI Activity (the audit trail is kept).' : 'Deleted. The text is gone from TAI memory.')}>Delete</button></>}
        </li>)}
        {!shown.length && <li><span>{found ? 'Nothing matched.' : 'TAI remembers nothing yet. Say "remember that…" in a session, or add one here.'}</span></li>}
      </ol>
      <div className="tn-row"><input aria-label="Add a memory" value={draft} onChange={e => setDraft(e.target.value)} placeholder="Something TAI should remember" />
        <button type="button" className="btn btn-ghost" disabled={!draft.trim()} onClick={() => void act(async () => { await memoryPut({ text: draft, kind: 'fact', source: 'owner', sourceRefs: [] }); setDraft(''); }, 'Added.')}>Add</button></div>
      <details data-tai-learned><summary>TAI learned ({log.filter(l => l.action === 'learned').length} recent)</summary>
        <ol className="tn-list">{log.map(l => <li key={l.id}><strong>{ACTION[l.action]}</strong>{l.by === 'verifier' && <span className="tai-chip" data-state="ready" data-tai-learned-verified>Verified</span>} <span>{l.action === 'corrected' ? `${l.before ?? ''} → ${l.after ?? ''}` : l.after ?? (l.action === 'deleted' ? '(text removed)' : '')}</span> <time>{new Date(l.at).toLocaleString()}</time></li>)}
          {!log.length && <li><span>Nothing learned yet.</span></li>}</ol>
      </details>
      <details data-memory-import><summary>Browser copy (read-only rollback view)</summary>
        <p className="tai-fine">{status.import ? `Imported ${status.import.imported} memor${status.import.imported === 1 ? 'y' : 'ies'} on ${new Date(status.import.at).toLocaleString()}.` : 'Not imported yet.'} The browser's copy is never changed by this; importing again adds only what is new and never brings back something you deleted.</p>
        <ul className="tn-list">{(browser ?? []).map(f => <li key={f.path}><span>{f.path}</span> <span className="tai-fine">{f.chars} characters</span></li>)}{browser && !browser.length && <li><span>No browser memory files to import.</span></li>}</ul>
        <button type="button" className="btn btn-ghost" disabled={!browser?.length} onClick={() => void act(async () => { const r = await importBrowserMemory(); setNote(`Imported ${r.imported} new, ${r.skipped} already present, from ${r.files} file(s).`); }, undefined)}>Import into TAI memory</button>
      </details>
      <div className="tn-row"><button type="button" className="btn btn-ghost" onClick={() => void download()}>Export TAI memory</button><button type="button" className="btn btn-ghost" onClick={() => void refresh()}>Refresh</button></div>
      <p className="tai-fine">Stored at {status.path}.</p>
    </div>
  );
}
