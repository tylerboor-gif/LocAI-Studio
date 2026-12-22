// ── TaiMemoryPanel.tsx (v6.8.5 M7; rebuilt in v6.8.8.11 session 5, Gate C3; Ty 12-22, locked) — TIA › Memory, three views ──
// TIA's one memory, kept by the LocAI launcher on this Mac (it survives clearing Chrome's site data).
//   · What TIA knows: every live memory in one list (search, tiers, #topics), an inspector (its words, its topics, what it is linked
//     to and why she kept it, each his to change) and the Briefing Card, side by side on a wide window (98-v68811-tia-pages.css). The
//     first memory is open from the start. What LocAI verified she did (`tai-verified`) is a receipt: it has its own chip, and it
//     is in neither the list nor the topics otherwise (v6.8.8.11 Gate Z.0; Ty 12-22: receipts drowned out what she knows of him).
//   · Past conversations: the summaries she can recall, each with its topics and its Export; beside them the log of what she
//     learned and her working habits.
//   · Manage & export: his copy as a file, the test runs' leftovers, and forgetting what she picked up by herself.
// A delete is a delete. Nothing here asks him to approve a memory. How memories are matched and the probe's ageing are a tuner's:
// Check-up › Lab. Built from the shared blocks. Reads when opened, after each change and on Refresh; no polling.
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { TaiMemory } from '../utils/tai/contracts';
import { briefingGet, handoverGet, learnedLog, memoryExport, memoryForgetNoticed, memoryPickedUpCounts, type PickedUpCounts, memoryTestEraCounts, memoryPruneTestEra, type TestEraCounts, memoryList, memoryPut, memoryRemove, memorySearch, memorySetLabels, memorySetPinned, memoryStatus, memoryUpdate, memoryUpdateLink, type LearnedEntry, type MemoryStatus } from '../utils/tai/memory/client';
import type { BriefingCard } from '../utils/tai/memory/briefingCard';
import type { HandoverNote } from '../utils/tai/memory/handoverNote';
import { loadTaiTranscript } from '../utils/tai/transcriptStore';
import { downloadTaiTranscript } from '../utils/tai/transcriptExport';
import { Button, ButtonRow, Card, CardGrid, ChipFilter, Field, Stat, StatStrip, Surface, SurfaceHead, Tabs, TextArea, Toggle, Verdict } from './ui';
import { sleepHabits, sleepHabitDelete, sleepUndo, type WorkingHabit } from '../utils/tai/sleep/client';
import { TaiBriefingCard } from './TaiBriefingCard';

const ACTION: Record<LearnedEntry['action'], string> = { learned: 'Learned', noticed: 'Noticed', reinforced: 'Came up again', promoted: 'Now known', corrected: 'Corrected', superseded: 'Replaced', expired: 'Faded', deleted: 'Deleted', skipped: 'Skipped', consolidated: 'Tidied while asleep', demoted: 'Now fades', restored: 'Put back', labelled: 'Labels changed', unclear: 'Not sure which' };
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** v6.8.8.10 s2 (B2): what "Prune test-era memories" would remove, by why, in words. Pure. */
export function testEraLine(c: TestEraCounts | null): string {
  if (!c) return 'Counting the memories test runs left behind…';
  if (!c.count) return 'No memories from test runs: nothing to remove.';
  const parts = [c.by.testRun ? `${plural(c.by.testRun, 'learned in a test run', 'learned in test runs')}` : '', c.by.probe ? `${plural(c.by.probe, 'kept by the memory probe', 'kept by the memory probe')}` : '', c.by.replayKeep ? `${plural(c.by.replayKeep, 'kept by a conversation replay', 'kept by conversation replays')}` : ''].filter(Boolean);
  return `${plural(c.count, 'memory', 'memories')} came from test runs, not from you (${parts.join('; ')}). Your own and imported memories are not touched.`;
}
/** v6.8.8 Gate M (item 2): what the forget button removes, counted before Ty presses it. Pure. */
export function forgetLine(c: PickedUpCounts): string {
  return `This deletes everything TIA picked up by herself: ${c.noticed} noticed, ${c.known} now counted as known, and ${plural(c.episodes, 'conversation summary', 'conversation summaries')}. What you told her to remember, what you added, what was imported and verified records stay. It can't be undone.`;
}
type Tier = 'core' | 'known' | 'noticed';
export type KnownFilter = 'all' | 'pinned' | Tier | 'receipts';
/** A record LocAI wrote after it checked that an action really happened: a receipt, not something she knows about him. Pure. */
export const isReceipt = (m: Pick<TaiMemory, 'source'>): boolean => m.source === 'tai-verified';
export type MemoryView = 'knows' | 'conversations' | 'manage';
export const MEMORY_VIEWS: ReadonlyArray<{ id: MemoryView; label: string }> = [{ id: 'knows', label: 'What TIA knows' }, { id: 'conversations', label: 'Past conversations' }, { id: 'manage', label: 'Manage & export' }];
export const HABITS_EMPTY = 'No habits yet. She forms one when you steer her the same way in two conversations.';
export const EXPORT_LINE = 'Downloads a readable JSON file to your Downloads folder. It never touches GitHub, and nothing is sent anywhere.';
const WEEK_MS = 7 * 86_400_000;
const RETIRED = new Set(['expired', 'deleted', 'superseded', 'consolidated']);
/** The day a noticed memory fades, in plain words ("14 Dec 2026"). */
export const fadeDate = (at: number) => new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
/** How sure TIA is of a memory, in Ty's words: "You told TIA", "Known", or "Noticed · fades ⟨date⟩". */
export function tierLabel(tier: Tier | null | undefined, expiresAt?: number | null): string | null {
  if (tier === 'core') return 'You told TIA';
  if (tier === 'known') return 'Known';
  if (tier === 'noticed') return expiresAt ? `Noticed · fades ${fadeDate(expiresAt)}` : 'Noticed';
  return null;
}
const sourceWords = (m: TaiMemory) => m.source === 'tai-learned' ? 'TIA learned it' : m.source === 'imported' ? 'Imported' : m.source === 'tai-noticed' ? 'TIA picked it up' : m.source === 'owner' ? 'You added it' : 'Written by LocAI after it checked the action really happened';
/** The topics live memories carry, the most used first. Pure. */
export function topicsOf(list: readonly TaiMemory[], max = 8): Array<{ label: string; count: number }> {
  const n = new Map<string, number>(); for (const m of list) for (const l of m.labels ?? []) n.set(l, (n.get(l) ?? 0) + 1);
  return [...n].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)).slice(0, max);
}
/** The list as it is filtered: the receipts, or his memories by tier or the pinned ones; a topic; and what a search found (in the order it found it). Pure. */
export function shownMemories(list: readonly TaiMemory[], f: { filter: KnownFilter; topic: string | null; found: readonly string[] | null }): TaiMemory[] {
  const kept = list.filter(m => isReceipt(m) === (f.filter === 'receipts') && (f.filter === 'all' || f.filter === 'receipts' || (f.filter === 'pinned' ? m.pinnedToBriefing === true : (m.tier ?? 'known') === f.filter)) && (!f.topic || (m.labels ?? []).includes(f.topic)));
  return f.found ? kept.filter(m => f.found!.includes(m.id)).sort((a, b) => f.found!.indexOf(a.id) - f.found!.indexOf(b.id)) : [...kept].sort((a, b) => Number(b.pinnedToBriefing === true) - Number(a.pinnedToBriefing === true) || b.updatedAt - a.updatedAt);
}
/** A log line whose words are gone (a delete, a fade): hidden until he asks for them. Pure. */
export const isGhost = (l: Pick<LearnedEntry, 'action' | 'before' | 'after'>): boolean => (l.action === 'deleted' || l.action === 'expired') && !l.after;

/** A file for his Downloads folder. */
function saveJson(name: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
/** The conversation a summary was written from (`transcript:<id>` among its refs), or null. Pure. */
export const transcriptIdOf = (m: Pick<TaiMemory, 'sourceRefs'>): string | null => m.sourceRefs.find(r => r.startsWith('transcript:'))?.slice('transcript:'.length) || null;
/** Export JSON on a past conversation: the conversation itself while Activity keeps it, else its summary, and which one it was. */
export async function exportConversation(m: TaiMemory, deps: { load?: typeof loadTaiTranscript; save?: typeof downloadTaiTranscript; saveSummary?: typeof saveJson } = {}): Promise<'transcript' | 'summary'> {
  const id = transcriptIdOf(m), record = id ? await (deps.load ?? loadTaiTranscript)(id).catch(() => null) : null;
  if (record) { (deps.save ?? downloadTaiTranscript)(record, 'json'); return 'transcript'; }
  (deps.saveSummary ?? saveJson)(`tai-conversation-summary-${new Date(m.createdAt).toISOString().slice(0, 10)}.json`, { format: 'locai-tai-conversation-summary', version: 1, exportedAt: Date.now(), note: 'The conversation itself is no longer kept on this Mac. This is the summary TIA kept of it.',
    summary: { id: m.id, title: m.subject ?? null, text: m.text, labels: m.labels ?? [], at: m.createdAt, sourceRefs: m.sourceRefs } });
  return 'summary';
}

/** A memory's topics: his to add and take off; his own are never changed by her sleep. */
function Topics({ m, busy, onSet }: { m: TaiMemory; busy: boolean; onSet: (labels: string[]) => void }) {
  const [draft, setDraft] = useState(''), labels = m.labels ?? [];
  const add = () => { const l = draft.trim().replace(/^#+/, ''); if (l && labels.length < 5) { onSet([...labels, l]); setDraft(''); } };
  return <div className="tmem-topics" data-tai-topics={m.id}>
    <div className="ui-chipfilter" role="group" aria-label="Topics">{labels.map(l => <button key={l} type="button" className="ui-chip" disabled={busy} aria-label={`Remove topic ${l}`} data-tai-topic-remove={l} onClick={() => onSet(labels.filter(x => x !== l))}>#{l} <span aria-hidden="true">×</span></button>)}
      {m.labelsLocked && <span className="ui-note" title="Her sleep never changes topics you set" data-tai-topics-locked>Locked: yours</span>}</div>
    {labels.length < 5 ? <form className="tmem-row" onSubmit={e => { e.preventDefault(); add(); }}><Field width="sm" aria-label="Add a topic" placeholder="+ Add label" maxLength={32} value={draft} onChange={e => setDraft(e.target.value)} data-tai-topic-draft />
      <Button size="sm" type="submit" disabled={busy || !draft.trim()} data-tai-topic-add>Add</Button></form> : <p className="ui-note">Five topics is the most a memory carries.</p>}
  </div>;
}

export function TaiMemoryPanel() {
  const [status, setStatus] = useState<MemoryStatus | null>(null), [memories, setMemories] = useState<TaiMemory[]>([]);
  const [view, setView] = useState<MemoryView>('knows'), [note, setNote] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  // What TIA knows
  const [filter, setFilter] = useState<KnownFilter>('all'), [topic, setTopic] = useState<string | null>(null), [query, setQuery] = useState(''), [found, setFound] = useState<{ basis: string; ids: string[] } | null>(null);
  const [picked, setPicked] = useState<string | null>(null), [pane, setPane] = useState<'memory' | 'add'>('memory'), /** a narrower window has no third column: the card takes the inspector's place while this is on */ [briefingOpen, setBriefingOpen] = useState(false);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null), [draft, setDraft] = useState(''), [linking, setLinking] = useState<string | null>(null);
  const [briefing, setBriefing] = useState<BriefingCard | null>(null), [handover, setHandover] = useState<HandoverNote | null | undefined>(undefined);
  // Past conversations
  const [side, setSide] = useState<'log' | 'habits'>('log'), [episodeQuery, setEpisodeQuery] = useState(''), [episodePicked, setEpisodePicked] = useState<string | null>(null);
  const [log, setLog] = useState<LearnedEntry[]>([]), [showDeleted, setShowDeleted] = useState(false), [habits, setHabits] = useState<WorkingHabit[] | null>(null);
  // Manage
  const [pickedUp, setPickedUp] = useState<PickedUpCounts | null>(null), [confirmForget, setConfirmForget] = useState(false), [testEra, setTestEra] = useState<TestEraCounts | null>(null), [confirmPrune, setConfirmPrune] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const [s, m, l, h, c, hb, b] = await Promise.all([memoryStatus(), memoryList({ limit: 500 }), learnedLog(200).catch(() => []), handoverGet().catch(() => null), memoryPickedUpCounts().catch(() => null), sleepHabits().catch(() => null), briefingGet().catch(() => null)]);
      if (!s?.manifest) throw new Error('LocAI answered without a memory status');
      setStatus(s); setMemories(Array.isArray(m) ? m : []); setLog(Array.isArray(l) ? l : []); setHabits(hb); setHandover(h); setBriefing(b && b.sections ? b : null);
      setPickedUp(c && Number.isFinite(c.noticed) && Number.isFinite(c.known) && Number.isFinite(c.episodes) ? c : null); setError('');
    } catch (e) { setError(`TIA memory is not reachable: ${(e as Error).message}. Restart LocAI (npm run dev).`); }
  }, []);
  useEffect(() => { const t = setTimeout(() => void refresh(), 0); return () => clearTimeout(t); }, [refresh]);
  const act = async (fn: () => Promise<unknown>, done?: string) => { setBusy(true); try { await fn(); if (done !== undefined) setNote(done); setError(''); } catch (e) { setError((e as Error).message); } await refresh(); setBusy(false); };
  /** His words, or a topic by name ("#studio"). */
  const search = async () => {
    const q = query.trim(); if (!q) { setFound(null); return; }
    const tag = /^#([\w-]+)$/.exec(q); if (tag) { setTopic(tag[1]!.toLowerCase()); setFound(null); return; }
    try { const r = await memorySearch({ text: q, limit: 50 }); setFound({ basis: r.basis, ids: r.hits.map(h => h.memory.id) }); } catch (e) { setError((e as Error).message); }
  };
  const download = async () => saveJson(`locai-tai-memory-${new Date().toISOString().slice(0, 10)}.json`, await memoryExport());
  const known = useMemo(() => memories.filter(m => m.kind !== 'episode'), [memories]);
  const personal = useMemo(() => known.filter(m => !isReceipt(m)), [known]), receipts = known.length - personal.length;
  const episodes = useMemo(() => memories.filter(m => m.kind === 'episode').sort((a, b) => b.createdAt - a.createdAt), [memories]);
  const shown = useMemo(() => shownMemories(known, { filter, topic, found: found?.ids ?? null }), [known, filter, topic, found]);
  // Something is always open to read: the first of what is shown, until he picks one (and again when his pick leaves the list).
  useEffect(() => { if (!shown.some(m => m.id === picked)) setPicked(shown[0]?.id ?? null); }, [shown, picked]);
  if (error && !status) return <p className="ui-note" role="status">{error}</p>;
  if (!status) return <p className="ui-note" role="status">Reading TIA memory…</p>;

  const current = shown.find(m => m.id === picked) ?? shown[0] ?? null, byId = (id: string) => memories.find(m => m.id === id) ?? null;
  const foundReceipts = found ? known.filter(m => isReceipt(m) && found.ids.includes(m.id)).length : 0;
  const countOf = (f: KnownFilter) => shownMemories(known, { filter: f, topic: null, found: null }).length;
  const own = memories.filter(m => m.source === 'tai-noticed' && m.tier !== 'core');
  const counts: PickedUpCounts = pickedUp ?? { noticed: own.filter(m => m.kind !== 'episode' && m.tier === 'noticed').length, known: own.filter(m => m.kind !== 'episode' && m.tier !== 'noticed').length, episodes: own.filter(m => m.kind === 'episode').length };
  const since = Date.now() - WEEK_MS, noticedWeek = log.filter(l => l.at >= since && l.action === 'noticed').length, retiredWeek = log.filter(l => l.at >= since && RETIRED.has(l.action)).length;
  /** Opens one; a link may lead to one the list is not showing now, so the list shows it again. */
  const pick = (id: string) => {
    if (!shown.some(m => m.id === id)) { const to = byId(id); setFilter(to && isReceipt(to) ? 'receipts' : 'all'); setTopic(null); setFound(null); setQuery(''); }
    setPicked(id); setPane('memory'); setBriefingOpen(false); setEditing(null); setLinking(null);
  };
  /** The one to read next when this one goes. */
  const nextAfter = (id: string) => { const i = shown.findIndex(m => m.id === id); return (shown[i + 1] ?? shown[i - 1])?.id ?? null; };
  const habitAct = (f: () => Promise<{ ok: boolean; code?: string }>, done: string) => void act(async () => { const r = await f(); if (!r.ok) throw new Error(r.code === 'not-found' ? 'That habit is no longer there.' : `That did not work (${r.code ?? 'unknown'}).`); }, done);
  const setTopics = (m: TaiMemory, labels: string[]) => void act(() => memorySetLabels(m.id, labels), 'Topics saved. Her sleep leaves them as you set them.');

  const inspector = (m: TaiMemory) => {
    const linked = (m.relatedIds ?? []).map(byId).filter((x): x is TaiMemory => !!x), verified = isReceipt(m), confirmed = new Set(m.confirmedIds ?? []);
    const others = linking === null ? [] : personal.filter(x => x.id !== m.id && !(m.relatedIds ?? []).includes(x.id) && (!linking.trim() || `${x.text} ${(x.labels ?? []).join(' ')}`.toLowerCase().includes(linking.trim().toLowerCase()))).slice(0, 6);
    return <div className="tmem-inspect" data-tai-memory-inspector={m.id}>
      <div className="tmem-inspect-part">
      {editing?.id === m.id
        ? <div className="tmem-edit"><TextArea width="full" rows={4} aria-label="Edit this memory" value={editing.text} onChange={e => setEditing({ id: m.id, text: e.target.value })} />
          <ButtonRow><Button variant="primary" size="sm" disabled={busy || !editing.text.trim()} onClick={() => void act(async () => { await memoryUpdate(m.id, { text: editing.text }); setEditing(null); }, 'Saved.')} data-tai-memory-save>Save</Button><Button variant="quiet" size="sm" onClick={() => setEditing(null)}>Cancel</Button></ButtonRow></div>
        : <p className="tmem-full" data-tai-memory-full>{m.text}</p>}
      <ButtonRow>
        {(!verified || m.pinnedToBriefing) && <Button variant="secondary" size="sm" disabled={busy} onClick={() => void act(async () => { const r = await memorySetPinned(m.id, !m.pinnedToBriefing); setBriefing(r.briefing); }, m.pinnedToBriefing ? 'Off the Briefing Card.' : 'Pinned: it stands at the top of the Briefing Card and never fades.')} data-tai-memory-pin>{m.pinnedToBriefing ? 'Unpin' : 'Pin to Briefing'}</Button>}
        {!verified && <Button variant="quiet" size="sm" disabled={busy} onClick={() => setEditing({ id: m.id, text: m.text })} data-tai-memory-edit>Edit</Button>}
        <Button variant="danger" size="sm" disabled={busy} onClick={() => { setPicked(nextAfter(m.id)); void act(() => memoryRemove(m.id), verified ? 'Deleted from TIA memory. The action stays in TIA Activity (the audit trail is kept).' : 'Deleted. The text is gone from TIA memory.'); }} data-tai-memory-delete>Delete</Button>
      </ButtonRow>
      <h4 className="tmem-subhead">Topics</h4>
      <Topics key={m.id} m={m} busy={busy} onSet={labels => setTopics(m, labels)} />
      </div><div className="tmem-inspect-part">
      <h4 className="tmem-subhead">Connected memories</h4>
      <ul className="tmem-list" data-tai-links>{linked.map(x => <li key={x.id} data-tai-link={x.id}>
        <button type="button" className="tmem-link" onClick={() => (x.kind === 'episode' ? (setView('conversations'), setEpisodeQuery(''), setEpisodePicked(x.id)) : pick(x.id))}>{x.text}</button>
        <ButtonRow>{confirmed.has(x.id) ? <span className="tmem-tier" title="Yours: her sleep never takes it apart" data-tai-link-confirmed={x.id}>Confirmed</span>
          : <Button variant="quiet" size="sm" disabled={busy} onClick={() => void act(() => memoryUpdateLink('confirm', m.id, x.id), 'Confirmed: they stay linked.')} data-tai-link-confirm={x.id}>Confirm</Button>}
          <Button variant="quiet" size="sm" disabled={busy} onClick={() => void act(() => memoryUpdateLink('remove', m.id, x.id), 'Unlinked for good. She will not put them together again.')} data-tai-link-remove={x.id}>Unlink</Button></ButtonRow></li>)}
        {!linked.length && <li><span className="ui-note">Not linked to another memory yet.</span></li>}</ul>
      {linking === null ? <Button variant="quiet" size="sm" onClick={() => setLinking('')} data-tai-link-open>+ Link memory</Button>
        : <div className="tmem-edit" data-tai-link-picker><Field width="full" type="search" aria-label="Find a memory to link" placeholder="Find a memory to link…" value={linking} onChange={e => setLinking(e.target.value)} />
          <ul className="tmem-list">{others.map(x => <li key={x.id}><button type="button" className="tmem-link" disabled={busy} data-tai-link-add={x.id} onClick={() => { setLinking(null); void act(() => memoryUpdateLink('add', m.id, x.id), 'Linked.'); }}>{x.text}</button></li>)}{!others.length && <li><span className="ui-note">No other memory matches.</span></li>}</ul>
          <Button variant="quiet" size="sm" onClick={() => setLinking(null)}>Cancel</Button></div>}
      </div><div className="tmem-inspect-part">
      <h4 className="tmem-subhead">Where it came from</h4>
      <dl className="tmem-facts">
        <div><dt>How sure she is</dt><dd>{verified ? 'Verified' : tierLabel(m.tier ?? 'known', m.expiresAt)}</dd></div>
        <div><dt>Source</dt><dd>{sourceWords(m)}</dd></div>
        <div><dt>Kept since</dt><dd>{fadeDate(m.createdAt)}</dd></div>
        {m.why && <div><dt>Why she kept it</dt><dd data-tai-memory-why>{m.why}</dd></div>}
      </dl>
      </div>
    </div>;
  };
  const row = (m: TaiMemory) => <li key={m.id} data-memory={m.id} data-memory-tier={m.tier ?? 'known'}>
    <button type="button" className="tmem-pick" aria-current={pane === 'memory' && m.id === current?.id ? 'true' : undefined} onClick={() => pick(m.id)}>
      <span className="tmem-pick-text">{m.pinnedToBriefing && <span className="tmem-star" title="On the Briefing Card" aria-label="Pinned">★ </span>}{m.text}</span>
      <span className="tmem-pick-meta">{isReceipt(m) ? <Verdict verdict="good" label="Verified" data-tai-memory-verified /> : <span className="tmem-tier" data-memory-tier-label>{tierLabel(m.tier ?? 'known', m.expiresAt)}</span>}{(m.labels ?? []).map(l => <span key={l} className="tmem-tag">#{l}</span>)}</span>
    </button>
  </li>;
  const shownEpisodes = episodes.filter(e => { const q = episodeQuery.trim().toLowerCase().replace(/^#/, ''); return !q || `${e.subject ?? ''} ${e.text} ${(e.labels ?? []).join(' ')}`.toLowerCase().includes(q); });
  const episode = shownEpisodes.find(e => e.id === episodePicked) ?? shownEpisodes[0] ?? null;
  const day = (t: number) => new Date(t).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const shownLog = log.filter(l => showDeleted || !isGhost(l)), ghosts = log.filter(isGhost).length;

  return <div className="tmem" data-tai-memory>
    <StatStrip className="tmem-kpis" data-tai-memory-kpis>
      <Stat label="Remembered" value={personal.length} hint={`${countOf('pinned')} on the Briefing Card${receipts ? ` · ${plural(receipts, 'receipt', 'receipts')} kept apart` : ''}`} data-tai-memory-kpi="live" />
      <Stat label="Past conversations" value={episodes.length} hint="summaries she can recall" data-tai-memory-kpi="episodes" />
      <Stat label="Noticed this week" value={noticedWeek} tone={noticedWeek ? 'good' : 'neutral'} hint="picked up from what you said" data-tai-memory-kpi="noticed" />
      <Stat label="Retired this week" value={retiredWeek} hint="faded, replaced, tidied or deleted" data-tai-memory-kpi="retired" />
    </StatStrip>
    <Tabs label="Memory" tabs={MEMORY_VIEWS} value={view} onChange={setView} className="tmem-tabs" />
    {error && <p className="tn-error" role="alert">{error}</p>}
    {note && <p className="ui-note" role="status" data-tai-memory-note>{note}</p>}

    {view === 'knows' && <div className="tmem-split" data-tai-memory-view="knows" data-briefing-open={briefingOpen ? 'yes' : 'no'}>
      <Surface className="tmem-side" data-tai-memory-main>
        <form className="tmem-row" onSubmit={e => { e.preventDefault(); void search(); }}><Field width="full" type="search" aria-label="Search TIA memory" placeholder="Search memories or #labels…" value={query} onChange={e => { setQuery(e.target.value); if (!e.target.value) setFound(null); }} /><Button type="submit" size="sm" disabled={!query.trim()}>Search</Button></form>
        <ButtonRow><Button variant="secondary" size="sm" onClick={() => { setPane('add'); setBriefingOpen(false); }} data-tai-memory-add-open>+ Add memory</Button>
          <Button className="tmem-briefing-toggle" variant={briefingOpen ? 'primary' : 'secondary'} size="sm" aria-pressed={briefingOpen} onClick={() => setBriefingOpen(o => !o)} data-tai-briefing-toggle>Briefing Card</Button>
          <Button variant="quiet" size="sm" disabled={busy} onClick={() => void refresh()}>Refresh</Button></ButtonRow>
        <ChipFilter label="Which memories" value={filter} onChange={setFilter} chips={[{ id: 'all', label: 'All', count: personal.length }, { id: 'pinned', label: 'Pinned', count: countOf('pinned') }, { id: 'core', label: 'You told TIA', count: countOf('core') }, { id: 'known', label: 'Known', count: countOf('known') }, { id: 'noticed', label: 'Noticed', count: countOf('noticed') }, ...(receipts || filter === 'receipts' ? [{ id: 'receipts' as const, label: 'Receipts', count: receipts }] : [])]} />
        {filter === 'receipts' && <p className="ui-note" data-tai-memory-receipts>What LocAI checked that she really did. Kept apart, so they crowd neither your memories nor your topics. The full record is in Activity.</p>}
        {filter !== 'receipts' && topicsOf(personal).length > 0 && <div className="ui-chipfilter tmem-topicbar" role="group" aria-label="Topics" data-tai-topic-filter>{topicsOf(personal).map(t => <button key={t.label} type="button" className={`ui-chip${topic === t.label ? ' is-selected' : ''}`} aria-pressed={topic === t.label} data-tai-topic={t.label} onClick={() => setTopic(topic === t.label ? null : t.label)}>#{t.label}<span className="ui-chip-count">{t.count}</span></button>)}</div>}
        {(found || topic) && <p className="ui-note" role="status">{shown.length} of {filter === 'receipts' ? receipts : personal.length}{topic ? ` on #${topic}` : ''}{found ? ` found by ${found.basis === 'embedding' ? 'meaning' : found.basis === 'hybrid' ? 'meaning and words' : 'words'}` : ''}. <Button variant="quiet" size="sm" onClick={() => { setFound(null); setTopic(null); setQuery(''); }}>Show all</Button>{found && filter !== 'receipts' && foundReceipts > 0 && <> <Button variant="quiet" size="sm" onClick={() => { setTopic(null); setFilter('receipts'); }} data-tai-found-receipts>{plural(foundReceipts, 'receipt matches', 'receipts match')} too</Button></>}</p>}
        <ol className="tmem-picks" data-memory-list>{shown.map(row)}{!shown.length && <li><span className="ui-note">{known.length ? 'Nothing here matches.' : 'TIA remembers nothing yet. Talk with her, say "remember that…", or add something here.'}</span></li>}</ol>
      </Surface>
      <Surface className="tmem-pane" aria-label="Inspector" data-tai-memory-pane={pane}>
        {pane === 'add' ? <div data-tai-memory-add><div className="tmem-pane-head"><h3>Add a memory</h3></div>
              <TextArea width="full" rows={3} aria-label="Add a memory" value={draft} onChange={e => setDraft(e.target.value)} placeholder="Something TIA should remember" />
              <ButtonRow><Button variant="primary" disabled={busy || !draft.trim()} onClick={() => void act(async () => { const r = await memoryPut({ text: draft, kind: 'fact', source: 'owner', sourceRefs: [] }); setDraft(''); if (r?.memory) setPicked(r.memory.id); setPane('memory'); }, 'Added. TIA keeps it until you delete it.')} data-tai-memory-add-go>Add</Button><Button variant="quiet" onClick={() => setPane('memory')}>Cancel</Button></ButtonRow></div>
          : current ? inspector(current)
          : <p className="ui-note" data-tai-memory-none>{known.length ? 'Nothing here matches.' : 'What she remembers opens here: its words, its topics and what it is linked to.'}</p>}
      </Surface>
      <Surface className="tmem-brief" aria-label="Briefing Card"><TaiBriefingCard card={briefing} onCard={setBriefing} onReload={refresh} handover={handover ?? null} /></Surface>
    </div>}

    {view === 'conversations' && <div className="tmem-split" data-tai-memory-view="conversations">
        <Surface className="tmem-side" data-tai-episodes>
          <Field width="full" type="search" aria-label="Search past conversations" placeholder="Search summaries or #labels…" value={episodeQuery} onChange={e => setEpisodeQuery(e.target.value)} />
          <ol className="tmem-picks">{shownEpisodes.map(e => <li key={e.id} data-tai-episode={e.id}><button type="button" className="tmem-pick" aria-current={e.id === episode?.id ? 'true' : undefined} onClick={() => setEpisodePicked(e.id)}>
            <span className="tmem-pick-meta"><time className="tmem-date" dateTime={new Date(e.createdAt).toISOString()}>{day(e.createdAt)}</time></span><span className="tmem-pick-text">{e.subject?.trim() || e.text}</span>
            <span className="tmem-pick-meta">{(e.labels ?? []).map(l => <span key={l} className="tmem-tag">#{l}</span>)}</span></button></li>)}
            {!shownEpisodes.length && <li><span className="ui-note">{episodes.length ? 'No conversation matches.' : 'No past conversations kept yet.'}</span></li>}</ol>
        </Surface>
        <Surface className="tmem-pane" aria-label="Conversation summary">
          {episode ? <div data-tai-episode-open={episode.id}><div className="tmem-pane-head"><h3>{episode.subject?.trim() || 'A conversation'}</h3><time className="tmem-date">{day(episode.createdAt)}</time></div>
            <p className="tmem-full">{episode.text}</p>
            <ButtonRow><Button variant="secondary" size="sm" disabled={busy} onClick={() => void exportConversation(episode).then(w => setNote(w === 'transcript' ? 'Exported: the whole conversation, as it is kept in Activity.' : 'Exported its summary: the conversation itself is no longer kept on this Mac.'), e => setError(`Nothing was exported: ${(e as Error).message}`))} data-tai-episode-export>Export JSON</Button>
              <Button variant="danger" size="sm" disabled={busy} onClick={() => { setEpisodePicked(null); void act(() => memoryRemove(episode.id), 'Deleted. That summary is gone from TIA memory.'); }} data-tai-episode-delete>Delete</Button></ButtonRow>
            <h4 className="tmem-subhead">Topics</h4><Topics key={episode.id} m={episode} busy={busy} onSet={labels => setTopics(episode, labels)} />
            <p className="ui-note">Deleting it removes the summary for good; the conversation itself stays in Activity.</p></div>
            : <p className="ui-note">She answers “what did we decide last week?” from the summaries she keeps here.</p>}
        </Surface>
        <Surface className="tmem-aside" aria-label="What she learned">
          <ChipFilter label="Show" value={side} onChange={setSide} chips={[{ id: 'log', label: 'Activity log' }, { id: 'habits', label: 'Working habits', count: habits?.length ?? 0 }]} />
      {side === 'log' && <div data-tai-learned>
        <SurfaceHead title="Activity log" level={4} help="What TIA picked up, why she kept it, and when it fades. Things she noticed fade after 30 days unless they come up again; things you told her to remember never fade."
          actions={<Toggle label="Show deleted" showLabel checked={showDeleted} onChange={setShowDeleted} data-tai-log-deleted />} />
        {!showDeleted && ghosts > 0 && <p className="ui-note" data-tai-log-hidden>{plural(ghosts, 'line whose words are deleted is', 'lines whose words are deleted are')} hidden.</p>}
        <ol className="tmem-list">{shownLog.map(l => { const tier = tierLabel(l.tier, l.expiresAt);
          return <li key={l.id} data-tai-learned-entry={l.id} data-tier={l.tier ?? 'gone'}><div className="tmem-item">
            <span className="tmem-text">{l.action === 'skipped' ? <strong data-tai-learned-skipped>{l.after ?? ACTION.skipped}</strong> : <><strong>{ACTION[l.action]}</strong>{l.by === 'verifier' && <> <Verdict verdict="good" label="Verified" data-tai-learned-verified /></>} {l.action === 'corrected' ? `${l.before ?? ''} → ${l.after ?? ''}` : l.after ?? (isGhost(l) ? '(text removed)' : '')}</>}</span>
            <span className="tmem-meta">{tier && <span className="tmem-tier" data-tai-learned-tier>{tier}</span>}{l.why && <span className="ui-note" data-tai-learned-why> · Why: {l.why}</span>} <time className="tmem-date">{new Date(l.at).toLocaleString()}</time></span></div></li>; })}
          {!shownLog.length && <li><span className="ui-note">Nothing learned yet.</span></li>}</ol>
      </div>}
      {side === 'habits' && <div data-tai-habits>
        {!habits?.length ? <p className="ui-note" data-tai-habits-empty>{habits === null ? 'The sleep pass is not reachable, so her habits can’t be read right now.' : HABITS_EMPTY}</p>
          : <CardGrid>{habits.map(h => <Card key={h.id} data-tai-habit={h.id} title={h.text}
              status={<span className="tai-chip" data-state={h.proven ? 'ready' : 'unknown'}>{h.proven ? 'Proven' : 'Watching'}</span>}
              description={[h.reason, h.evidence?.conversations ? `From ${plural(h.evidence.conversations, 'conversation', 'conversations')}${h.evidence.turns ? `, ${plural(h.evidence.turns, 'turn', 'turns')}` : ''}` : null].filter(Boolean).join(' ')}
              foot={`${h.at ? `Formed ${new Date(h.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · ` : ''}${h.proven ? 'proven' : `watching: ${h.watch.seen} of ${h.watch.of} turns seen`}${h.seat ? ` · ${h.seat === 'deep' ? 'her deep answers' : 'her quick answers'}` : ''}`}>
              <ButtonRow>
                <Button size="sm" disabled={!h.changeId} onClick={() => habitAct(() => sleepUndo(h.changeId!), 'Undone. She won’t form that habit again.')} data-tai-habit-undo={h.id}>Undo</Button>
                <Button size="sm" variant="danger" disabled={!h.changeId} onClick={() => habitAct(() => sleepHabitDelete(h.changeId!), 'Deleted. She may form it again if you steer her the same way.')} data-tai-habit-delete={h.id}>Delete</Button>
              </ButtonRow></Card>)}</CardGrid>}
      </div>}
      </Surface>
    </div>}

    {view === 'manage' && <CardGrid data-tai-memory-view="manage" data-tai-memory-storage>
      <Card title="Export TIA memory" description={EXPORT_LINE} foot={`Everything she remembers, as one file. The memory itself is at ${status.path}.`}><ButtonRow><Button onClick={() => void download()} data-tai-memory-export>Export TIA memory (.json)</Button></ButtonRow></Card>
      <Card title="Prune test-era memories" description="What test runs left behind: a test run taught it, the memory probe made it, or a replay kept it. Counted first, removed only on your press.">
        {!confirmPrune ? <ButtonRow><Button variant="quiet" onClick={() => { setConfirmPrune(true); void memoryTestEraCounts().then(c => setTestEra(c), () => setTestEra(null)); }} data-tai-prune-test-era>Count them…</Button></ButtonRow>
          : <div role="alertdialog" aria-label="Confirm pruning test-era memories" data-tai-prune-confirm><p className="ui-note" data-tai-prune-counts>{testEraLine(testEra)}</p><ButtonRow>
            <Button variant="danger" size="sm" disabled={!testEra?.count} onClick={() => { setConfirmPrune(false); void act(async () => { const r = await memoryPruneTestEra(); setNote(`Removed ${plural(r.removed, 'memory', 'memories')} left by test runs.`); }); }} data-tai-prune-go>Remove them</Button>
            <Button variant="quiet" size="sm" onClick={() => setConfirmPrune(false)} data-tai-prune-cancel>Keep them</Button></ButtonRow></div>}
      </Card>
      <Card title="Forget everything TIA picked up by herself" description="What she noticed on her own, and her conversation summaries. What you told her, added or imported stays.">
        {!confirmForget ? <ButtonRow><Button variant="danger" disabled={!(counts.noticed + counts.known + counts.episodes)} onClick={() => { setConfirmForget(true); void memoryPickedUpCounts().then(c => setPickedUp(c), () => undefined); }} data-tai-forget-noticed>Forget them…</Button></ButtonRow>
          : <div role="alertdialog" aria-label="Confirm forgetting" data-tai-forget-confirm><p className="ui-note" data-tai-forget-counts>{forgetLine(counts)}</p><ButtonRow>
            <Button variant="danger" size="sm" onClick={() => { setConfirmForget(false); void act(async () => { const r = await memoryForgetNoticed(); setNote(`Forgot ${plural(r.removed, 'thing', 'things')} TIA had picked up by herself.`); }); }} data-tai-forget-go>Forget them</Button>
            <Button variant="quiet" size="sm" onClick={() => setConfirmForget(false)} data-tai-forget-cancel>Keep them</Button></ButtonRow></div>}
      </Card>
    </CardGrid>}
  </div>;
}
