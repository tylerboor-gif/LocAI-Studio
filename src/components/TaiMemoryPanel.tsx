// ── TaiMemoryPanel.tsx (v6.8.5 M7; v6.8.7.3 D2 "Seeing it") — TAI Activity → TAI memory ──
// TIA's one memory, kept by the LocAI launcher on this Mac (it survives clearing Chrome's site data). The owner sees
// what TIA remembers and how sure TIA is of each thing (its tier), what she learned and why, when a noticed memory fades,
// and the past conversations TIA keeps. He corrects or deletes any of it (a delete is a delete), forgets everything
// TIA picked up by herself with one button (after a confirm that counts them; v6.8.8 Gate M), adds a memory, imports the browser's copy once (that copy stays as a
// read-only rollback view), chooses how memories are matched, and exports everything. Nothing here asks him to approve
// a memory. Built from the shared blocks. Reads once when opened, on Refresh and when the log filter changes; no polling.
import { useCallback, useEffect, useState } from 'react';
import type { TaiMemory } from '../utils/tai/contracts';
import { handoverGet, learnedLog, memoryExport, memoryForgetNoticed, memoryPickedUpCounts, type PickedUpCounts, memoryTestEraCounts, memoryPruneTestEra, type TestEraCounts, memoryList, memoryPut, memoryRemove, memorySearch, memorySetBackend, memorySetProbeAging, memoryStatus, memoryUpdate, type LearnedEntry, type MemoryStatus } from '../utils/tai/memory/client';
import { Button, ButtonRow, Card, CardGrid, ChipFilter, Field, Segmented, Stat, StatStrip, Surface, SurfaceHead, Tabs, TextArea, Toggle, Verdict } from './ui';
import { sleepHabits, sleepHabitDelete, sleepUndo, type WorkingHabit } from '../utils/tai/sleep/client';
import { TaiHandoverNote } from './TaiHandoverNote';   // v6.8.7.4 D3

const ACTION: Record<LearnedEntry['action'], string> = { learned: 'Learned', noticed: 'Noticed', reinforced: 'Came up again', promoted: 'Now known', corrected: 'Corrected', superseded: 'Replaced', expired: 'Faded', deleted: 'Deleted', skipped: 'Skipped', consolidated: 'Tidied while asleep', demoted: 'Now fades', restored: 'Put back', labelled: 'Labels changed', unclear: 'Not sure which' };
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** v6.8.8 Gate M (item 2): what the forget button removes, counted before Ty presses it. */
/** v6.8.8.10 s2 (B2): what "Prune test-era memories" would remove, by why, in words. Pure. */
export function testEraLine(c: TestEraCounts | null): string {
  if (!c) return 'Counting the memories test runs left behind…';
  if (!c.count) return 'No memories from test runs: nothing to remove.';
  const parts = [c.by.testRun ? `${plural(c.by.testRun, 'learned in a test run', 'learned in test runs')}` : '', c.by.probe ? `${plural(c.by.probe, 'kept by the memory probe', 'kept by the memory probe')}` : '', c.by.replayKeep ? `${plural(c.by.replayKeep, 'kept by a conversation replay', 'kept by conversation replays')}` : ''].filter(Boolean);
  return `${plural(c.count, 'memory', 'memories')} came from test runs, not from you (${parts.join('; ')}). Your own and imported memories are not touched.`;
}
export function forgetLine(c: PickedUpCounts): string {
  return `This deletes everything TIA picked up by herself: ${c.noticed} noticed, ${c.known} now counted as known, and ${plural(c.episodes, 'conversation summary', 'conversation summaries')}. What you told her to remember, what you added, what was imported and verified records stay. It can't be undone.`;
}
type Tier = 'core' | 'known' | 'noticed';
type TierFilter = 'all' | Tier;
const FILTERS: ReadonlyArray<{ id: TierFilter; label: string }> = [
  { id: 'all', label: 'Everything' }, { id: 'core', label: 'You told TIA' }, { id: 'known', label: 'Known' }, { id: 'noticed', label: 'Noticed' },
];
/* v6.8.8.3 corrective G2: Memory, to the reference's practices: a KPI strip, then group tabs, no caret folds. The browser
   copy's one-build rollback period (macStore.ts) is long over, so its import view is retired here. */
export type MemoryTab = 'about' | 'learned' | 'habits' | 'episodes' | 'storage';
const TABS: ReadonlyArray<{ id: MemoryTab; label: string }> = [{ id: 'about', label: 'About Ty' }, { id: 'learned', label: 'What she learned' }, { id: 'habits', label: 'Working habits' }, { id: 'episodes', label: 'Past conversations' }, { id: 'storage', label: 'Storage' }];
const WEEK_MS = 7 * 86_400_000;
const RETIRED = new Set(['expired', 'deleted', 'superseded', 'consolidated']);
export const HABITS_EMPTY = 'No habits yet. She forms one when you steer her the same way in two conversations.';

/** v6.8.8.8 s2 (S3): the count over the list, in words: every one of them is listed below, and the conversation
 *  summaries, which the count leaves out, are named with where they show. Pure. */
export function rememberedLine(count: number, summaries: number): string {
  return `${count} thing${count === 1 ? '' : 's'} remembered, all listed below${summaries ? `; her ${summaries} conversation summar${summaries === 1 ? 'y is' : 'ies are'} under Past conversations` : ''} · kept by LocAI on this Mac, not in the browser`;
}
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
  const [tab, setTab] = useState<MemoryTab>('about'), [habits, setHabits] = useState<WorkingHabit[] | null>(null), [week, setWeek] = useState<LearnedEntry[]>([]);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [query, setQuery] = useState(''), [found, setFound] = useState<{ basis: string; ids: string[] } | null>(null);
  const [draft, setDraft] = useState(''), [note, setNote] = useState(''), [error, setError] = useState('');
  const [confirmForget, setConfirmForget] = useState(false);
  const [pickedUp, setPickedUp] = useState<PickedUpCounts | null>(null);
  const [testEra, setTestEra] = useState<TestEraCounts | null>(null), [confirmPrune, setConfirmPrune] = useState(false);   // v6.8.8.10 s2 (B2)
  const [handover, setHandover] = useState<import('../utils/tai/memory/handoverNote').HandoverNote | null | undefined>(undefined);
  const refresh = useCallback(async () => {
    try {
      const [s, m, l, h, c, wk, hb] = await Promise.all([memoryStatus(), memoryList({ limit: 500 }), learnedLog(30, filter === 'all' ? undefined : filter), handoverGet().catch(() => null), memoryPickedUpCounts().catch(() => null), learnedLog(200).catch(() => []), sleepHabits().catch(() => null)]);
      setWeek(Array.isArray(wk) ? wk : []); setHabits(hb);
      setPickedUp(c && Number.isFinite(c.noticed) && Number.isFinite(c.known) && Number.isFinite(c.episodes) ? c : null);
      setHandover(h);   // v6.8.7.4 D3: TIA's note, read with everything else
      if (!s?.manifest) throw new Error('LocAI answered without a memory status');
      setStatus(s); setMemories(Array.isArray(m) ? m : []); setLog(Array.isArray(l) ? l : []); setError('');   // an unexpected reply never breaks TAI Activity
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
  /* v6.8.8.8 s2 (S3). Ty's 12-09 screen: "15 things remembered" over a list of 7. The count was every memory but the
     conversation summaries, and the list was its first 20 inside a box of fixed height that scrolled on its own (on a
     Mac its scrollbar shows only while scrolling), so what was below the box read as not there. The list is now every
     memory the count includes, in the page itself; a search says how many of the count it found. */
  const shown = found ? remembered.filter(m => found.ids.includes(m.id)).sort((a, b) => found.ids.indexOf(a.id) - found.ids.indexOf(b.id)) : remembered;
  // Gate M: everything TIA picked up by herself (source 'tai-noticed', any tier but one Ty asked to remember), as the store counts it.
  const own = memories.filter(m => m.source === 'tai-noticed' && m.tier !== 'core');
  const counts: PickedUpCounts = pickedUp ?? { noticed: own.filter(m => m.kind !== 'episode' && m.tier === 'noticed').length, known: own.filter(m => m.kind !== 'episode' && m.tier !== 'noticed').length, episodes: own.filter(m => m.kind === 'episode').length };
  const pickedUpTotal = counts.noticed + counts.known + counts.episodes;
  const model = status.manifest.embedding?.model;
  const count = remembered.length;
  const since = Date.now() - WEEK_MS, kinds = { fact: 0, preference: 0, episode: 0, other: 0 } as Record<string, number>;
  for (const m of memories) kinds[m.kind in kinds ? m.kind : 'other']++;
  const noticedWeek = week.filter(l => l.at >= since && l.action === 'noticed').length, retiredWeek = week.filter(l => l.at >= since && RETIRED.has(l.action)).length;
  const habitAct = (f: () => Promise<{ ok: boolean; code?: string }>, done: string) => void act(async () => { const r = await f(); if (!r.ok) throw new Error(r.code === 'not-found' ? 'That habit is no longer there.' : `That did not work (${r.code ?? 'unknown'}).`); }, done);
  return (
    <div className="tmem" data-tai-memory>
      <StatStrip className="tmem-kpis" data-tai-memory-kpis>
        <Stat label="Remembered" value={count} hint={`${kinds.fact} facts · ${kinds.preference} preferences${kinds.other ? ` · ${kinds.other} other` : ''}`} data-tai-memory-kpi="live" />
        <Stat label="Past conversations" value={episodes.length} hint="summaries she can recall" data-tai-memory-kpi="episodes" />
        <Stat label="Noticed this week" value={noticedWeek} tone={noticedWeek ? 'good' : 'neutral'} hint="picked up from what you said" data-tai-memory-kpi="noticed" />
        <Stat label="Retired this week" value={retiredWeek} hint="faded, replaced, tidied or deleted" data-tai-memory-kpi="retired" />
        <Stat label="Working habits" value={habits?.length ?? 0} hint={habits?.length ? `${habits.filter(h => h.proven).length} proven` : 'none yet'} data-tai-memory-kpi="habits" />
      </StatStrip>
      <Tabs label="Memory" tabs={TABS} value={tab} onChange={setTab} className="tmem-tabs" />
      {error && <p className="tn-error" role="alert">{error}</p>}
      {note && <p className="tai-fine" role="status">{note}</p>}
      {tab === 'about' && <>
      {/* v6.8.8.3 Gate B: her note to herself at the top. */}
      <TaiHandoverNote note={handover ?? null} reload={refresh} />
      <Surface data-tai-memory-main>
        <SurfaceHead title="What TIA remembers" help={rememberedLine(count, episodes.length)} actions={<Button variant="quiet" size="sm" onClick={() => void refresh()}>Refresh</Button>} />
        <div className="tmem-row"><Field width="lg" aria-label="Search TIA memory" value={query} onChange={e => { setQuery(e.target.value); if (!e.target.value) setFound(null); }} placeholder="Search what TIA remembers" />
          <Button disabled={!query.trim()} onClick={() => void search()}>Search</Button></div>
        {found && <p className="tai-fine">{shown.length} of {count} found by {found.basis === 'embedding' ? 'meaning' : found.basis === 'hybrid' ? 'meaning and words' : 'keywords'}.</p>}
        <ol className="tmem-list is-whole" data-memory-list>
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
      </Surface></>}

      {tab === 'episodes' && <Surface data-tai-episodes>
        <SurfaceHead title="Past conversations" help={`${episodes.length} kept · a short summary of each finished conversation, so TIA can answer "what did we decide last week?". Deleting one removes its summary for good; the conversation itself stays.`} />
        <ol className="tmem-list">
          {episodes.map(e => <li key={e.id} data-tai-episode={e.id}>
            <div className="tmem-item"><time className="tmem-date" dateTime={new Date(e.createdAt).toISOString()}>{new Date(e.createdAt).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</time><span className="tmem-text">{e.text}</span></div>
            <ButtonRow><Button variant="danger" size="sm" onClick={() => void act(() => memoryRemove(e.id), 'Deleted. That summary is gone from TIA memory.')}>Delete</Button></ButtonRow>
          </li>)}
          {!episodes.length && <li><span>No past conversations kept yet.</span></li>}
        </ol>
      </Surface>}

      {tab === 'learned' && <Surface data-tai-learned>
        <SurfaceHead title="What she learned" help="What TIA picked up, why she kept it, and when it fades. Things she noticed fade after 30 days unless they come up again; things you told her to remember never fade." />
        <ChipFilter label="Show" chips={FILTERS} value={filter} onChange={v => setFilter(v)} className="tmem-filter" />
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
        {/* v6.8.8.10 s2 (B2): the memories test runs left behind (a test run taught them, the memory probe marked them, or a replay
            kept one that stayed), counted first, removed only on his press; his own and imported memories are never among them. */}
        <ButtonRow><Button variant="quiet" disabled={confirmPrune} onClick={() => { setConfirmPrune(true); void memoryTestEraCounts().then(c => setTestEra(c), () => setTestEra(null)); }} data-tai-prune-test-era>Prune test-era memories</Button></ButtonRow>
        {confirmPrune && (
          <div role="alertdialog" aria-label="Confirm pruning test-era memories" className="tai-activity-confirm" data-tai-prune-confirm>
            <p data-tai-prune-counts>{testEraLine(testEra)}</p>
            <ButtonRow>
              <Button variant="danger" disabled={!testEra?.count} onClick={() => { setConfirmPrune(false); void act(async () => { const r = await memoryPruneTestEra(); setNote(`Removed ${plural(r.removed, 'memory', 'memories')} left by test runs.`); }); }} data-tai-prune-go>Remove them</Button>
              <Button variant="quiet" onClick={() => setConfirmPrune(false)} data-tai-prune-cancel>Keep them</Button>
            </ButtonRow>
          </div>
        )}
        {confirmForget && (
          <div role="alertdialog" aria-label="Confirm forgetting" className="tai-activity-confirm" data-tai-forget-confirm>
            <p data-tai-forget-counts>{forgetLine(counts)}</p>
            <ButtonRow>
              <Button variant="danger" onClick={() => { setConfirmForget(false); void act(async () => { const r = await memoryForgetNoticed(); setNote(`Forgot ${plural(r.removed, 'thing', 'things')} TIA had picked up by herself.`); }); }} data-tai-forget-go>Forget them</Button>
              <Button variant="quiet" onClick={() => setConfirmForget(false)} data-tai-forget-cancel>Keep them</Button>
            </ButtonRow>
          </div>
        )}
      </Surface>}

      {tab === 'habits' && <div data-tai-habits>
        {!habits?.length ? <p className="tai-fine" data-tai-habits-empty>{habits === null ? 'The sleep pass is not reachable, so her habits can’t be read right now.' : HABITS_EMPTY}</p>
          : <CardGrid>{habits.map(h => <Card key={h.id} data-tai-habit={h.id} title={h.text}
              status={<span className="tai-chip" data-state={h.proven ? 'ready' : 'unknown'}>{h.proven ? 'Proven' : 'Watching'}</span>}
              description={[h.reason, h.evidence?.conversations ? `From ${plural(h.evidence.conversations, 'conversation', 'conversations')}${h.evidence.turns ? `, ${plural(h.evidence.turns, 'turn', 'turns')}` : ''}` : null].filter(Boolean).join(' ')}
              foot={`${h.at ? `Formed ${new Date(h.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · ` : ''}${h.proven ? 'proven' : `watching: ${h.watch.seen} of ${h.watch.of} turns seen`}${h.seat ? ` · ${h.seat === 'deep' ? 'her deep answers' : 'her quick answers'}` : ''}`}>
              <ButtonRow>
                <Button size="sm" disabled={!h.changeId} onClick={() => habitAct(() => sleepUndo(h.changeId!), 'Undone. She won’t form that habit again.')} data-tai-habit-undo={h.id}>Undo</Button>
                <Button size="sm" variant="danger" disabled={!h.changeId} onClick={() => habitAct(() => sleepHabitDelete(h.changeId!), 'Deleted. She may form it again if you steer her the same way.')} data-tai-habit-delete={h.id}>Delete</Button>
              </ButtonRow>
            </Card>)}</CardGrid>}
      </div>}

      {tab === 'storage' && <CardGrid data-tai-memory-storage>
        <Card title="Match memories by" description={`${status.manifest.embedding?.backend === 'apple-nl' ? `Apple NaturalLanguage${model ? ` (${model})` : ''}` : status.manifest.embedding?.backend === 'keyword' ? 'Keywords only' : 'Browser embeddings'}${status.pending ? ` · ${status.pending} waiting to be indexed` : ''}. Changing it re-indexes every memory on this Mac.`}>
          <Segmented label="Match memories by" tabs={[{ id: 'apple-nl', label: 'Apple NaturalLanguage' }, { id: 'keyword', label: 'Keywords only' }]} value={(status.manifest.embedding?.backend === 'apple-nl' ? 'apple-nl' : 'keyword') as 'apple-nl' | 'keyword'}
            onChange={v => void act(() => memorySetBackend(v), 'Changed; memories are re-indexed.')} />
        </Card>
        <Card title="Memory probe ageing" control={<Toggle label="Let the memory probe age its own test memory" checked={status.probeAging !== false} showState={false} data-tai-probe-aging
            onChange={on => void act(() => memorySetProbeAging(on), on ? 'The memory probe may age its own test memory.' : 'LocAI now refuses to age a memory for the probe.')} />}
          description="The probe makes one memory of its own fade early to prove fading works; it can never touch yours. Off: LocAI refuses, and that step is reported as not run." />
        <Card title="Export" description="Everything TIA remembers, as one JSON file." foot={`Stored at ${status.path}.`}><ButtonRow><Button onClick={() => void download()}>Export TIA memory</Button></ButtonRow></Card>
        <Card title="Browser copy" status={<span className="tai-chip is-passive">Retired</span>} data-memory-import
          description={status.import ? `Imported ${status.import.imported} memor${status.import.imported === 1 ? 'y' : 'ies'} on ${new Date(status.import.at).toLocaleDateString()}. Its one-build rollback period is over; LocAI's own store on this Mac is the only memory.` : 'Its one-build rollback period is over; LocAI’s own store on this Mac is the only memory.'} />
      </CardGrid>}
    </div>
  );
}
