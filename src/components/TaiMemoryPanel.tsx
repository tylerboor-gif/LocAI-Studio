// ── TaiMemoryPanel.tsx (v6.8.5 M7; v6.8.7.3 D2 "Seeing it") — TAI Activity → TAI memory ──
// TIA's one memory, kept by the LocAI launcher on this Mac (it survives clearing Chrome's site data). The owner sees
// what TIA remembers and how sure TIA is of each thing (its tier), what she learned and why, when a noticed memory fades,
// and the past conversations TIA keeps. He corrects or deletes any of it (a delete is a delete), forgets everything
// TIA picked up by herself with one button (after a confirm that counts them; v6.8.8 Gate M), adds a memory, imports the browser's copy once (that copy stays as a
// read-only rollback view), chooses how memories are matched, and exports everything. Nothing here asks him to approve
// a memory. Built from the shared blocks. Reads once when opened, on Refresh and when the log filter changes; no polling.
import { useCallback, useEffect, useState } from 'react';
import type { TaiMemory } from '../utils/tai/contracts';
import { handoverGet, learnedLog, memoryExport, memoryForgetNoticed, memoryPickedUpCounts, type PickedUpCounts, memoryList, memoryPut, memoryRemove, memorySearch, memorySetBackend, memorySetProbeAging, memoryStatus, memoryUpdate, type LearnedEntry, type MemoryStatus } from '../utils/tai/memory/client';
import { Button, ButtonRow, Disclosure, Field, Select, SettingRow, Surface, SurfaceHead, TextArea, Toggle, Verdict } from './ui';
import { browserMemorySources, importBrowserMemory } from '../utils/tai/memory/importer';
import { TaiHandoverNote } from './TaiHandoverNote';   // v6.8.7.4 D3

const ACTION: Record<LearnedEntry['action'], string> = { learned: 'Learned', noticed: 'Noticed', reinforced: 'Came up again', promoted: 'Now known', corrected: 'Corrected', superseded: 'Replaced', expired: 'Faded', deleted: 'Deleted', skipped: 'Skipped', consolidated: 'Tidied while asleep', demoted: 'Now fades', restored: 'Put back' };
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** v6.8.8 Gate M (item 2): what the forget button removes, counted before Ty presses it. */
export function forgetLine(c: PickedUpCounts): string {
  return `This deletes everything TIA picked up by herself: ${c.noticed} noticed, ${c.known} now counted as known, and ${plural(c.episodes, 'conversation summary', 'conversation summaries')}. What you told her to remember, what you added, what was imported and verified records stay. It can't be undone.`;
}
type Tier = 'core' | 'known' | 'noticed';
type TierFilter = 'all' | Tier;
const FILTERS: ReadonlyArray<{ value: TierFilter; label: string }> = [
  { value: 'all', label: 'Everything' }, { value: 'core', label: 'You told TIA' }, { value: 'known', label: 'Known' }, { value: 'noticed', label: 'Noticed' },
];

/** The day a noticed memory fades, in plain words ("14 Dec 2026"). */
export const fadeDate = (at: number) => new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
/** How sure TIA is of a memory, in Ty's words: "You told TIA", "Known", or "Noticed · fades ⟨date⟩". */
export function tierLabel(tier: Tier | null | undefined, expiresAt?: number | null): string | null {
  if (tier === 'core') return 'You told TIA';
  if (tier === 'known') return 'Known';
  if (tier === 'noticed') return expiresAt ? `Noticed · fades ${fadeDate(expiresAt)}` : 'Noticed';
  return null;
}
const sourceWords = (m: TaiMemory) => m.source === 'tai-learned' ? 'TIA learned it' : m.source === 'imported' ? 'imported' : m.source === 'tai-noticed' ? 'TIA picked it up' : m.source === 'owner' ? 'you added it' : null;

export function TaiMemoryPanel() {
  const [status, setStatus] = useState<MemoryStatus | null>(null);
  const [memories, setMemories] = useState<TaiMemory[]>([]);
  const [log, setLog] = useState<LearnedEntry[]>([]);
  const [filter, setFilter] = useState<TierFilter>('all');
  const [browser, setBrowser] = useState<Array<{ path: string; chars: number }> | null>(null);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [query, setQuery] = useState(''), [found, setFound] = useState<{ basis: string; ids: string[] } | null>(null);
  const [draft, setDraft] = useState(''), [note, setNote] = useState(''), [error, setError] = useState('');
  const [confirmForget, setConfirmForget] = useState(false);
  const [pickedUp, setPickedUp] = useState<PickedUpCounts | null>(null);
  const [handover, setHandover] = useState<import('../utils/tai/memory/handoverNote').HandoverNote | null | undefined>(undefined);
  const refresh = useCallback(async () => {
    try {
      const [s, m, l, h, c] = await Promise.all([memoryStatus(), memoryList({ limit: 500 }), learnedLog(30, filter === 'all' ? undefined : filter), handoverGet().catch(() => null), memoryPickedUpCounts().catch(() => null)]);
      setPickedUp(c && Number.isFinite(c.noticed) && Number.isFinite(c.known) && Number.isFinite(c.episodes) ? c : null);
      setHandover(h);   // v6.8.7.4 D3: TIA's note, read with everything else
      if (!s?.manifest) throw new Error('LocAI answered without a memory status');
      setStatus(s); setMemories(Array.isArray(m) ? m : []); setLog(Array.isArray(l) ? l : []); setError('');   // an unexpected reply never breaks TAI Activity
      setBrowser(await browserMemorySources().catch(() => []));
    } catch (e) { setError(`TIA memory is not reachable: ${(e as Error).message}. Restart LocAI (npm run dev).`); }
  }, [filter]);
  useEffect(() => { const t = setTimeout(() => void refresh(), 0); return () => clearTimeout(t); }, [refresh]);
  const act = async (fn: () => Promise<unknown>, done?: string) => { try { await fn(); if (done !== undefined) setNote(done); setError(''); } catch (e) { setError((e as Error).message); } await refresh(); };
  const search = async () => { try { const r = await memorySearch({ text: query, limit: 8 }); setFound({ basis: r.basis, ids: r.hits.map(h => h.memory.id) }); } catch (e) { setError((e as Error).message); } };
  const download = async () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(await memoryExport(), null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = `locai-tai-memory-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  if (error && !status) return <p className="tai-fine" role="status">{error}</p>;
  if (!status) return <p className="tai-fine">Reading TIA memory…</p>;
  const remembered = memories.filter(m => m.kind !== 'episode');
  const episodes = memories.filter(m => m.kind === 'episode').sort((a, b) => b.createdAt - a.createdAt);
  const shown = found ? remembered.filter(m => found.ids.includes(m.id)).sort((a, b) => found.ids.indexOf(a.id) - found.ids.indexOf(b.id)) : remembered.slice(0, 20);
  // Gate M: everything TIA picked up by herself (source 'tai-noticed', any tier but one Ty asked to remember), as the store counts it.
  const own = memories.filter(m => m.source === 'tai-noticed' && m.tier !== 'core');
  const counts: PickedUpCounts = pickedUp ?? { noticed: own.filter(m => m.kind !== 'episode' && m.tier === 'noticed').length, known: own.filter(m => m.kind !== 'episode' && m.tier !== 'noticed').length, episodes: own.filter(m => m.kind === 'episode').length };
  const pickedUpTotal = counts.noticed + counts.known + counts.episodes;
  const model = status.manifest.embedding?.model;
  const count = remembered.length;
  return (
    <div className="tmem" data-tai-memory>
      {/* v6.8.8.3 Gate B: Memory is its own page, with her note to herself at the top. */}
      <TaiHandoverNote note={handover ?? null} reload={refresh} />
      <Surface data-tai-memory-main>
        <SurfaceHead title="What TIA remembers" help={`${count} thing${count === 1 ? '' : 's'} remembered · kept by LocAI on this Mac, not in the browser`} actions={<Button variant="quiet" size="sm" onClick={() => void refresh()}>Refresh</Button>} />
        {error && <p className="tn-error" role="alert">{error}</p>}
        {note && <p className="tai-fine" role="status">{note}</p>}
        <div className="tmem-row"><Field width="lg" aria-label="Search TIA memory" value={query} onChange={e => { setQuery(e.target.value); if (!e.target.value) setFound(null); }} placeholder="Search what TIA remembers" />
          <Button disabled={!query.trim()} onClick={() => void search()}>Search</Button></div>
        {found && <p className="tai-fine">{found.ids.length} found by {found.basis === 'embedding' ? 'meaning' : 'keywords'}.</p>}
        <ol className="tmem-list" data-memory-list>
          {shown.map(m => <li key={m.id} data-memory={m.id} data-memory-tier={m.tier ?? 'known'}>
            {editing?.id === m.id
              ? <div className="tmem-edit"><TextArea aria-label="Correct this memory" value={editing.text} onChange={e => setEditing({ id: m.id, text: e.target.value })} rows={2} />
                  <ButtonRow><Button variant="primary" size="sm" onClick={() => void act(async () => { await memoryUpdate(m.id, { text: editing.text }); setEditing(null); }, 'Corrected.')}>Save</Button>
                    <Button variant="quiet" size="sm" onClick={() => setEditing(null)}>Cancel</Button></ButtonRow></div>
              : <>
                  <div className="tmem-item">
                    <span className="tmem-text">{m.text}</span>
                    <span className="tmem-meta">
                      {m.source === 'tai-verified'
                        ? <Verdict verdict="good" label="Verified" data-tai-memory-verified title="Written by LocAI after it checked the action really happened" />
                        : <span className="tmem-tier" data-memory-tier-label>{tierLabel(m.tier ?? 'known', m.expiresAt)}</span>}
                      {m.source !== 'tai-verified' && sourceWords(m) && <span className="tai-fine"> · {sourceWords(m)}</span>}
                    </span>
                  </div>
                  <ButtonRow>
                    {m.source !== 'tai-verified' && <Button variant="quiet" size="sm" onClick={() => setEditing({ id: m.id, text: m.text })}>Correct</Button>}
                    <Button variant="danger" size="sm" onClick={() => void act(() => memoryRemove(m.id), m.source === 'tai-verified' ? 'Deleted from TIA memory. The action stays in TIA Activity (the audit trail is kept).' : 'Deleted. The text is gone from TIA memory.')}>Delete</Button>
                  </ButtonRow>
                </>}
          </li>)}
          {!shown.length && <li><span>{found ? 'Nothing matched.' : 'TIA remembers nothing yet. Talk with her, say "remember that…", or add something here.'}</span></li>}
        </ol>
        <div className="tmem-row"><Field width="lg" aria-label="Add a memory" value={draft} onChange={e => setDraft(e.target.value)} placeholder="Something TIA should remember" />
          <Button variant="primary" disabled={!draft.trim()} onClick={() => void act(async () => { await memoryPut({ text: draft, kind: 'fact', source: 'owner', sourceRefs: [] }); setDraft(''); }, 'Added. TIA keeps it until you delete it.')}>Add</Button></div>
      </Surface>

      <Disclosure title="Past conversations" hint={`${episodes.length} kept`} data-tai-episodes>
        <p className="tai-fine">A short summary of each finished conversation, so TIA can answer "what did we decide last week?". Deleting one removes its summary for good; the conversation itself stays where it is.</p>
        <ol className="tmem-list">
          {episodes.map(e => <li key={e.id} data-tai-episode={e.id}>
            <div className="tmem-item"><time className="tmem-date" dateTime={new Date(e.createdAt).toISOString()}>{new Date(e.createdAt).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</time><span className="tmem-text">{e.text}</span></div>
            <ButtonRow><Button variant="danger" size="sm" onClick={() => void act(() => memoryRemove(e.id), 'Deleted. That summary is gone from TIA memory.')}>Delete</Button></ButtonRow>
          </li>)}
          {!episodes.length && <li><span>No past conversations kept yet.</span></li>}
        </ol>
      </Disclosure>

      <Disclosure title="TIA learned" hint={`${log.length} recent`} data-tai-learned>
        <p className="tai-fine">What TIA picked up, why she kept it, and when it fades. Things she noticed fade after 30 days unless they come up again; things you told her to remember never fade.</p>
        <SettingRow label="Show" help="Filter by how sure TIA is." control={<Select label="Show" value={filter} options={FILTERS} onChange={v => setFilter(v)} data-tai-learned-filter />} />
        <ol className="tmem-list">{log.map(l => {
          const tier = tierLabel(l.tier, l.expiresAt);
          return <li key={l.id} data-tai-learned-entry={l.id} data-tier={l.tier ?? 'gone'}>
            <div className="tmem-item">
              <span className="tmem-text">{l.action === 'skipped' ? <strong data-tai-learned-skipped>{l.after ?? ACTION.skipped}</strong> : <><strong>{ACTION[l.action]}</strong>{l.by === 'verifier' && <> <Verdict verdict="good" label="Verified" data-tai-learned-verified /></>} {l.action === 'corrected' ? `${l.before ?? ''} → ${l.after ?? ''}` : l.after ?? (l.action === 'deleted' || l.action === 'expired' ? '(text removed)' : '')}</>}</span>
              <span className="tmem-meta">{tier && <span className="tmem-tier" data-tai-learned-tier>{tier}</span>}{l.why && <span className="tai-fine" data-tai-learned-why> · Why: {l.why}</span>} <time className="tmem-date">{new Date(l.at).toLocaleString()}</time></span>
            </div>
          </li>;
        })}
          {!log.length && <li><span>{filter === 'all' ? 'Nothing learned yet.' : 'Nothing here for this filter.'}</span></li>}</ol>
        <ButtonRow><Button variant="danger" disabled={!pickedUpTotal || confirmForget} onClick={() => { setConfirmForget(true); void memoryPickedUpCounts().then(c => setPickedUp(c), () => undefined); }} data-tai-forget-noticed>Forget everything TIA picked up by herself</Button></ButtonRow>
        {confirmForget && (
          <Surface level={2} role="alertdialog" aria-label="Confirm forgetting" data-tai-forget-confirm>
            <p data-tai-forget-counts>{forgetLine(counts)}</p>
            <ButtonRow>
              <Button variant="danger" onClick={() => { setConfirmForget(false); void act(async () => { const r = await memoryForgetNoticed(); setNote(`Forgot ${plural(r.removed, 'thing', 'things')} TIA had picked up by herself.`); }); }} data-tai-forget-go>Forget them</Button>
              <Button variant="quiet" onClick={() => setConfirmForget(false)} data-tai-forget-cancel>Keep them</Button>
            </ButtonRow>
          </Surface>
        )}
      </Disclosure>

      <Disclosure title="Matching and storage" hint="How TIA finds what fits">
        <SettingRow label="Match memories by" help={`${status.manifest.embedding?.backend === 'apple-nl' ? `Apple NaturalLanguage${model ? ` (${model})` : ''}` : status.manifest.embedding?.backend === 'keyword' ? 'Keywords only' : 'Browser embeddings'}${status.pending ? ` · ${status.pending} waiting to be indexed` : ''}. Every local TIA option recalls from this one memory.`}
          control={<Select label="Match memories by" value={(status.manifest.embedding?.backend === 'apple-nl' ? 'apple-nl' : 'keyword') as 'apple-nl' | 'keyword'} width="lg"
            options={[{ value: 'apple-nl', label: 'Apple NaturalLanguage (on this Mac)' }, { value: 'keyword', label: 'Keywords only' }]}
            onChange={v => void act(() => memorySetBackend(v), 'Changed; memories are re-indexed.')} />} />
        <SettingRow label="Let the memory probe age its own test memory" help="The probe makes one memory of its own fade early to prove fading works; it can never touch yours. Off: LocAI refuses, and that step is reported as not run."
          control={<Toggle label="Let the memory probe age its own test memory" checked={status.probeAging !== false} data-tai-probe-aging
            onChange={on => void act(() => memorySetProbeAging(on), on ? 'The memory probe may age its own test memory.' : 'LocAI now refuses to age a memory for the probe.')} />} />
        <ButtonRow><Button onClick={() => void download()}>Export TIA memory</Button></ButtonRow>
        <p className="tai-fine">Stored at {status.path}.</p>
      </Disclosure>

      <Disclosure title="Browser copy" hint="Read-only rollback view" data-memory-import>
        <p className="tai-fine">{status.import ? `Imported ${status.import.imported} memor${status.import.imported === 1 ? 'y' : 'ies'} on ${new Date(status.import.at).toLocaleString()}.` : 'Not imported yet.'} The browser's copy is never changed by this; importing again adds only what is new and never brings back something you deleted.</p>
        <ul className="tmem-list">{(browser ?? []).map(f => <li key={f.path}><div className="tmem-item"><span className="tmem-text">{f.path}</span><span className="tai-fine">{f.chars} characters</span></div></li>)}{browser && !browser.length && <li><span>No browser memory files to import.</span></li>}</ul>
        <ButtonRow><Button disabled={!browser?.length} onClick={() => void act(async () => { const r = await importBrowserMemory(); setNote(`Imported ${r.imported} new, ${r.skipped} already present, from ${r.files} file(s).`); }, undefined)}>Import into TIA memory</Button></ButtonRow>
      </Disclosure>
    </div>
  );
}
