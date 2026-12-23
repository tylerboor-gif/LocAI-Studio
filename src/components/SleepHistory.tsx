// ── SleepHistory (v6.8.8.3 Gate E4) — Check-up › System & Spend › Sleep: what each pass looked at, found and changed ──
// The last 7 days, grouped by day, newest first. Each pass is one compact row that opens in place (no scrolling list):
// when it ran and for how long, whether it was quiet, what it looked at, what it found and the bar each candidate
// missed, what it changed (with its replay or evidence, who proposed and who judged it, its watch progress and Undo),
// and the private-cloud calls it used.
import { Component, useCallback, useEffect, useState, type ReactNode } from 'react';
import { Button, Disclosure } from './ui';
import { sleepHistory, sleepUndo, starterWords, teachingLine, type SleepPass } from '../utils/tai/sleep/client';
import { proofLine as proofFor } from '../utils/tai/sleep/proof';

const dayOf = (ms: number) => new Date(ms).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
const timeOf = (ms: number) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
export const durationWords = (ms: number | null) => (ms == null ? 'not finished' : ms < 1000 ? 'under a second' : ms < 90_000 ? `${Math.round(ms / 1000)} s` : `${Math.round(ms / 60_000)} min`);
const KIND: Record<string, string> = { 'memory-retire': 'Memory retired', 'memory-demote': 'Memory demoted', 'memory-rewrite': 'Memories merged', 'routing-pin': 'Routing pin', 'decision-lesson': 'Routing lesson', 'note-rewrite': 'Her note rewritten', 'working-habit': 'Working habit', playbook: 'Playbook change' };
const BRAIN: Record<string, string> = { rules: 'LocAI’s rules', afm: 'Apple on device', pcc: 'the private cloud' };
/** The one-line summary of a pass (the row's title). Pure. */
export function passLine(p: SleepPass): string {
  const all = (Array.isArray(p.changes) ? p.changes : []).filter(c => c && typeof c === 'object');   // 2B: an unreadable change is not counted
  // v6.8.8.9 s9 (0.6): a pass he resumed is shown at the time he started it, and every row says who started it.
  const mine = [...(p.resumed ?? [])].reverse().find(x => x.by === 'you' || x.by === 'you-heavy');
  const kept = all.filter(c => !c.undoneAt).length, parts = [mine ? `${timeOf(mine.at)} (resumed from ${timeOf(p.startedAt)})` : timeOf(p.startedAt), mine ? starterWords(mine.by) : starterWords(p.by), durationWords(p.durationMs)];
  parts.push(p.quiet ? 'quiet (nothing new since the last pass)' : `${p.found.candidates} candidate${p.found.candidates === 1 ? '' : 's'}`);
  parts.push(all.length ? `${kept} change${kept === 1 ? '' : 's'}${kept !== all.length ? `, ${all.length - kept} undone` : ''}` : 'no change');
  if (p.privateCloud.calls) parts.push(`${p.privateCloud.calls} private-cloud call${p.privateCloud.calls === 1 ? '' : 's'}`);
  if (p.practice.length) parts.push(`practice ${p.practice.filter(x => x.passed).length} of ${p.practice.length}`);
  return parts.join(' · ');
}
const HEAVY_STOP: Record<string, string> = { kept: 'kept a change', 'nothing-to-try': 'nothing to work on', 'no-draft': 'no candidate was drafted', unsupported: 'no edit was supported by the runs', 'composed-failed': 'the composed change failed its re-run', 'set-lost': 'the change cost the routing set a case', 'check-unavailable': 'a check could not run, so it waits for the next night', cap: 'the night’s drafts were used up', conversation: 'stopped for a conversation' };
/** v6.8.8.6 session 4 (Gate E): what the heavier overnight step did in this pass, in words. Null when the pass had none. Pure. */
export function heavyWords(h: SleepPass['heavy']): string | null {
  if (!h || typeof h !== 'object') return null;
  const why = h.asked ? 'asked for' : 'overnight';
  const stop = h.stop ? HEAVY_STOP[h.stop] ?? h.stop : 'not finished';
  const runs = h.cases ? `; ${h.candidates ?? 0} candidate${h.candidates === 1 ? '' : 's'} run on ${h.cases} case${h.cases === 1 ? '' : 's'} (${h.decisions ?? 0} decisions), ${h.supported ?? 0} supported edit${h.supported === 1 ? '' : 's'}` : '';
  const lib = h.libraryLookedUp || h.hubLessonsRead ? `; read ${h.libraryLookedUp ?? 0} library lesson${h.libraryLookedUp === 1 ? '' : 's'} and ${h.hubLessonsRead ?? 0} Hub job lesson${h.hubLessonsRead === 1 ? '' : 's'}` : '';
  return `Heavier step (${why})${h.label ? ` on ${h.label}` : ''}: ${stop}${runs}${lib}.`;
}
/** How a change was shown to be worth keeping, in a line, for its own kind (sleep/proof.ts; v6.8.8.6 session 2B H2 item 1:
 *  the practice step's playbook replay took Check-up down here). Pure; never throws. */
export function proofLine(c: SleepPass['changes'][number]): string { return proofFor(c); }

/** One pass or change whose record this page cannot draw shows a line instead of taking Check-up down. */
class RowGuard extends Component<{ children: ReactNode; what: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <p className="ins-fine" data-sleep-unreadable>{`This ${this.props.what} could not be shown: its record is not in a shape this page knows.`}</p> : this.props.children; }
}

/** v6.8.8.9 s9 (C4) [Ty, 12-14: "the sleep pane stops growing a row per run"]: a pass he started (on the pane's buttons,
 *  or resumed by him). Pure. */
export const startedByHim = (p: SleepPass): boolean => p.by === 'you' || p.by === 'you-heavy' || (p.resumed ?? []).some(x => x.by === 'you' || x.by === 'you-heavy');
/** s9 (C4): an earlier day's one line: how many passes, what they kept and what they cost. Pure. */
export function dayFoldLine(list: readonly SleepPass[]): string {
  const n = list.length, quiet = list.filter(p => p.quiet).length;
  const kept = list.reduce((a, p) => a + (Array.isArray(p.changes) ? p.changes.filter(c => c && typeof c === 'object' && !c.undoneAt).length : 0), 0);
  const calls = list.reduce((a, p) => a + (Number(p.privateCloud?.calls) || 0), 0);
  return [`${n} pass${n === 1 ? '' : 'es'}${quiet ? ` (${quiet} quiet)` : ''}`, kept ? `${kept} change${kept === 1 ? '' : 's'} kept` : 'no change', calls ? `${calls} private-cloud call${calls === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ');
}

/** 0.6: `refresh` changes when a run the pane started ends (SleepHealth.tsx), so the pass he started is listed at once; it
 *  also re-reads every 60 s while shown, as the status line does.
 *  s9 (C4): today's passes are listed one row each; each earlier day folds into one line that opens in place, and a pass he
 *  started stays listed under its day's line (0.6). `now` is for tests. */
export function SleepHistory({ refresh = 0, now = Date.now }: { refresh?: number; now?: () => number } = {}) {
  const [passes, setPasses] = useState<SleepPass[] | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState<string | null>(null);
  const read = useCallback(async () => { try { setPasses((await sleepHistory(7)).passes); setErr(''); } catch (e) { setErr((e as Error).message); } }, []);
  useEffect(() => { const t = setTimeout(() => void read(), 0); const i = setInterval(() => void read(), 60_000); return () => { clearTimeout(t); clearInterval(i); }; }, [read, refresh]);
  const undo = async (id: string) => { setBusy(id); try { await sleepUndo(id); await read(); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); } };
  if (err) return <p className="ins-fine" role="alert" data-sleep-history-error>{err}</p>;
  if (!passes) return <p className="ins-fine" role="status">Reading the sleep history…</p>;
  if (!passes.length) return <p className="ins-fine" data-sleep-history="empty">No sleep pass in the last 7 days.</p>;
  // v6.8.8.6 2B (H2 item 1): each pass and each change renders in its own component, inside its guard, so a record this
  // page cannot draw shows one line instead of taking Check-up down (a guard catches only what renders beneath it).
  const days = new Map<string, SleepPass[]>();
  for (const p of passes.filter(x => x && typeof x === 'object')) { const at = Number.isFinite(p.lastAt) ? p.lastAt! : p.startedAt; const d = Number.isFinite(at) ? dayOf(at) : 'Unknown day'; days.set(d, [...(days.get(d) ?? []), p]); }
  const today = dayOf(now());
  const row = (p: SleepPass, i: number) => <RowGuard key={typeof p.passId === 'string' ? p.passId : `pass-${i}`} what="pass"><PassRow p={p} busy={busy} undo={id => void undo(id)} /></RowGuard>;
  return <div className="sleep-history" data-sleep-history={passes.length}>
    {[...days.entries()].map(([day, list]) => {
      if (day === today) return <section key={day} className="sleep-history-day" data-sleep-day={day} data-sleep-today>
        <h4 className="ins-sub">Today</h4>
        {list.map(row)}
      </section>;
      const his = list.filter(p => { try { return startedByHim(p); } catch { return false; } }), rest = list.filter(p => !his.includes(p));
      return <section key={day} className="sleep-history-day" data-sleep-day={day} data-sleep-folded>
        {rest.length > 0 ? <Disclosure lazy title={`${day} · ${dayFoldLine(list)}`} className="sleep-day-fold" data-sleep-day-line={day}>{rest.map(row)}</Disclosure>
          : <h4 className="ins-sub" data-sleep-day-line={day}>{`${day} · ${dayFoldLine(list)}`}</h4>}
        {his.map(row)}
      </section>;
    })}
  </div>;
}

function PassRow({ p, busy, undo }: { p: SleepPass; busy: string | null; undo: (id: string) => void }) {
  const changes = Array.isArray(p.changes) ? p.changes : [];
  return <Disclosure lazy title={passLine(p)} className="sleep-pass" data-sleep-pass={p.passId} data-sleep-quiet={p.quiet || undefined}>
    <dl className="sleep-pass-facts">
      <div><dt>Looked at</dt><dd>{p.looked.turns ?? '?'} turns, {p.looked.memories ?? '?'} memories</dd></div>
      <div><dt>Found</dt><dd>{p.quiet ? 'Nothing new, so nothing was mined.' : `${p.found.candidates} candidate${p.found.candidates === 1 ? '' : 's'}, ${p.found.drafts} to draft${p.found.unjudgeable ? `, ${p.found.unjudgeable} it could not judge` : ''}`}
        {p.verdicts.filter(v => !v.kept).length > 0 && <ul className="sleep-pass-missed">{p.verdicts.filter(v => !v.kept).map((v, i) => <li key={i} data-sleep-missed={v.why ?? ''}>{v.kind}: not kept ({v.why})</li>)}</ul>}</dd></div>
      <div><dt>Private cloud</dt><dd>{p.privateCloud.calls} call{p.privateCloud.calls === 1 ? '' : 's'}{p.privateCloud.available ? '' : ` · not used (${p.privateCloud.why ?? 'unavailable'})`}</dd></div>
      {p.practice.length > 0 && <div><dt>Practice</dt><dd data-sleep-practice>{p.practice.filter(x => x.passed).length} of {p.practice.length} passed<ul className="sleep-pass-missed">{p.practice.map((x, i) => <li key={i}>{x.scenario ?? 'scenario'}: {x.passed ? 'passed' : `failed (${x.why ?? 'unknown'})`}{x.steps != null ? ` · ${x.steps} steps` : ''}{x.retries ? ` · ${x.retries} retries` : ''}</li>)}</ul></dd></div>}
      {heavyWords(p.heavy) && <div><dt>Heavier step</dt><dd data-sleep-heavy={p.heavy?.stop ?? ''}>{heavyWords(p.heavy)}</dd></div>}
      {p.yields > 0 && <div><dt>Stopped for you</dt><dd>{p.yields} time{p.yields === 1 ? '' : 's'}</dd></div>}
      {(p.teachers ?? []).length > 0 && <div><dt>Teaching</dt><dd>{(p.teachers ?? []).map((t, i) => <p key={i} className="ins-fine" data-sleep-teaching={t.student}>{teachingLine(t)}</p>)}</dd></div>}
    </dl>
    {changes.length === 0 ? <p className="ins-fine">It changed nothing.</p> : <ul className="sleep-pass-changes">{changes.map((c, i) => <RowGuard key={c && typeof c.id === 'string' ? c.id : `change-${i}`} what="change"><ChangeRow c={c} busy={busy} undo={undo} /></RowGuard>)}</ul>}
  </Disclosure>;
}

function ChangeRow({ c, busy, undo }: { c: SleepPass['changes'][number]; busy: string | null; undo: (id: string) => void }) {
  return <li data-sleep-change={c.id} data-sleep-change-kind={c.kind} data-undone={c.undoneAt ? 'true' : undefined}>
    <p className="ins-line-label">{KIND[c.kind] ?? c.kind}{c.heavy ? ` · overnight step, ${c.lessons?.length ?? 1} lesson${(c.lessons?.length ?? 1) === 1 ? '' : 's'}` : ''}{c.intent ? ` · ${c.intent}` : ''}{c.undoneAt ? ` · undone${c.undoneBy === 'watchdog' ? ' by the watch' : ''}` : c.proven ? ' · proven' : ''}</p>
    {(c.habit?.text ?? c.lesson?.text ?? c.text) && <p className="ins-fine">{c.habit?.text ?? c.lesson?.text ?? c.text}</p>}
    <p className="ins-fine" data-sleep-proof>{proofLine(c)}</p>
    <p className="ins-fine">{c.brains ? `Proposed by ${BRAIN[c.brains.proposed] ?? c.brains.proposed}, judged by ${BRAIN[c.brains.judged] ?? c.brains.judged}.` : 'Proposed and judged by LocAI’s rules.'}{c.watch ? ` Watch: ${c.watch.seen} of ${c.watch.of} ${c.kind === 'playbook' ? 'practice runs' : 'turns'} seen${c.watch.verdict === 'proven' ? ', proven' : ''}.` : ''}{c.undoneWhy ? ` ${c.undoneWhy}` : ''}</p>
    {!c.undoneAt && <Button size="sm" variant="quiet" disabled={busy === c.id} onClick={() => undo(c.id)} data-sleep-undo={c.id}>{busy === c.id ? 'Undoing…' : 'Undo'}</Button>}
  </li>;
}
