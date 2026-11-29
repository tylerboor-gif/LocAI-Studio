// ── SleepHistory (v6.8.8.3 Gate E4) — Check-up › Health › Sleep: what each pass looked at, found and changed ──
// The last 7 days, grouped by day, newest first. Each pass is one compact row that opens in place (no scrolling list):
// when it ran and for how long, whether it was quiet, what it looked at, what it found and the bar each candidate
// missed, what it changed (with its replay or evidence, who proposed and who judged it, its watch progress and Undo),
// and the private-cloud calls it used.
import { useCallback, useEffect, useState } from 'react';
import { Button, Disclosure } from './ui';
import { sleepHistory, sleepUndo, type SleepPass } from '../utils/tai/sleep/client';

const dayOf = (ms: number) => new Date(ms).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
const timeOf = (ms: number) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
export const durationWords = (ms: number | null) => (ms == null ? 'not finished' : ms < 1000 ? 'under a second' : ms < 90_000 ? `${Math.round(ms / 1000)} s` : `${Math.round(ms / 60_000)} min`);
const KIND: Record<string, string> = { 'memory-retire': 'Memory retired', 'memory-demote': 'Memory demoted', 'memory-rewrite': 'Memories merged', 'routing-pin': 'Routing pin', 'decision-lesson': 'Routing lesson', 'note-rewrite': 'Her note rewritten', 'working-habit': 'Working habit', playbook: 'Playbook change' };
const BRAIN: Record<string, string> = { rules: 'LocAI’s rules', afm: 'Apple on device', pcc: 'the private cloud' };
/** The one-line summary of a pass (the row's title). Pure. */
export function passLine(p: SleepPass): string {
  const kept = p.changes.filter(c => !c.undoneAt).length, parts = [timeOf(p.startedAt), durationWords(p.durationMs)];
  parts.push(p.quiet ? 'quiet (nothing new since the last pass)' : `${p.found.candidates} candidate${p.found.candidates === 1 ? '' : 's'}`);
  parts.push(p.changes.length ? `${kept} change${kept === 1 ? '' : 's'}${kept !== p.changes.length ? `, ${p.changes.length - kept} undone` : ''}` : 'no change');
  if (p.privateCloud.calls) parts.push(`${p.privateCloud.calls} private-cloud call${p.privateCloud.calls === 1 ? '' : 's'}`);
  if (p.practice.length) parts.push(`practice ${p.practice.filter(x => x.passed).length} of ${p.practice.length}`);
  return parts.join(' · ');
}
/** How a change was shown to be worth keeping, in a line. Pure. */
export function proofLine(c: SleepPass['changes'][number]): string {
  const r = c.replay;
  if (r) return `Replay on Apple: ${r.sources.after} of ${r.sources.n} source turn${r.sources.n === 1 ? '' : 's'} right (was ${r.sources.before}); routing set ${r.set.after ?? '?'} of ${r.set.n}${r.set.lost.length ? `, lost ${r.set.lost.length}` : ', lost none'}.`;
  const e = c.evidence as { light?: { n?: number; rate?: number }; deep?: { n?: number; rate?: number }; conversations?: number; withWins?: number; pairs?: number } | null;
  if (e?.pairs != null) return `Dream test: the answer with the habit won ${e.withWins ?? 0} of ${e.pairs}; seen in ${e.conversations ?? '?'} conversations.`;
  if (e?.light) return `Evidence: trouble on ${Math.round((e.light.rate ?? 0) * 100)}% of ${e.light.n ?? 0} light turns, ${Math.round((e.deep?.rate ?? 0) * 100)}% of ${e.deep?.n ?? 0} deep turns.`;
  return c.reason;
}

export function SleepHistory() {
  const [passes, setPasses] = useState<SleepPass[] | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState<string | null>(null);
  const read = useCallback(async () => { try { setPasses((await sleepHistory(7)).passes); setErr(''); } catch (e) { setErr((e as Error).message); } }, []);
  useEffect(() => { const t = setTimeout(() => void read(), 0); return () => clearTimeout(t); }, [read]);
  const undo = async (id: string) => { setBusy(id); try { await sleepUndo(id); await read(); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); } };
  if (err) return <p className="ins-fine" role="alert" data-sleep-history-error>{err}</p>;
  if (!passes) return <p className="ins-fine" role="status">Reading the sleep history…</p>;
  if (!passes.length) return <p className="ins-fine" data-sleep-history="empty">No sleep pass in the last 7 days.</p>;
  const days = new Map<string, SleepPass[]>();
  for (const p of passes) days.set(dayOf(p.startedAt), [...(days.get(dayOf(p.startedAt)) ?? []), p]);
  return <div className="sleep-history" data-sleep-history={passes.length}>
    {[...days.entries()].map(([day, list]) => <section key={day} className="sleep-history-day" data-sleep-day={day}>
      <h4 className="ins-sub">{day}</h4>
      {list.map(p => <Disclosure key={p.passId} lazy title={passLine(p)} className="sleep-pass" data-sleep-pass={p.passId} data-sleep-quiet={p.quiet || undefined}>
        <dl className="sleep-pass-facts">
          <div><dt>Looked at</dt><dd>{p.looked.turns ?? '?'} turns, {p.looked.memories ?? '?'} memories</dd></div>
          <div><dt>Found</dt><dd>{p.quiet ? 'Nothing new, so nothing was mined.' : `${p.found.candidates} candidate${p.found.candidates === 1 ? '' : 's'}, ${p.found.drafts} to draft${p.found.unjudgeable ? `, ${p.found.unjudgeable} it could not judge` : ''}`}
            {p.verdicts.filter(v => !v.kept).length > 0 && <ul className="sleep-pass-missed">{p.verdicts.filter(v => !v.kept).map((v, i) => <li key={i} data-sleep-missed={v.why ?? ''}>{v.kind}: not kept ({v.why})</li>)}</ul>}</dd></div>
          <div><dt>Private cloud</dt><dd>{p.privateCloud.calls} call{p.privateCloud.calls === 1 ? '' : 's'}{p.privateCloud.available ? '' : ` · not used (${p.privateCloud.why ?? 'unavailable'})`}</dd></div>
          {p.practice.length > 0 && <div><dt>Practice</dt><dd data-sleep-practice>{p.practice.filter(x => x.passed).length} of {p.practice.length} passed<ul className="sleep-pass-missed">{p.practice.map((x, i) => <li key={i}>{x.scenario ?? 'scenario'}: {x.passed ? 'passed' : `failed (${x.why ?? 'unknown'})`}{x.steps != null ? ` · ${x.steps} steps` : ''}{x.retries ? ` · ${x.retries} retries` : ''}</li>)}</ul></dd></div>}
          {p.yields > 0 && <div><dt>Stopped for you</dt><dd>{p.yields} time{p.yields === 1 ? '' : 's'}</dd></div>}
        </dl>
        {p.changes.length === 0 ? <p className="ins-fine">It changed nothing.</p> : <ul className="sleep-pass-changes">{p.changes.map(c => <li key={c.id} data-sleep-change={c.id} data-sleep-change-kind={c.kind} data-undone={c.undoneAt ? 'true' : undefined}>
          <p className="ins-line-label">{KIND[c.kind] ?? c.kind}{c.intent ? ` · ${c.intent}` : ''}{c.undoneAt ? ` · undone${c.undoneBy === 'watchdog' ? ' by the watch' : ''}` : c.proven ? ' · proven' : ''}</p>
          {(c.habit?.text ?? c.lesson?.text ?? c.text) && <p className="ins-fine">{c.habit?.text ?? c.lesson?.text ?? c.text}</p>}
          <p className="ins-fine" data-sleep-proof>{proofLine(c)}</p>
          <p className="ins-fine">{c.brains ? `Proposed by ${BRAIN[c.brains.proposed] ?? c.brains.proposed}, judged by ${BRAIN[c.brains.judged] ?? c.brains.judged}.` : 'Proposed and judged by LocAI’s rules.'}{c.watch ? ` Watch: ${c.watch.seen} of ${c.watch.of} turns seen${c.watch.verdict === 'proven' ? ', proven' : ''}.` : ''}{c.undoneWhy ? ` ${c.undoneWhy}` : ''}</p>
          {!c.undoneAt && <Button size="sm" variant="quiet" disabled={busy === c.id} onClick={() => void undo(c.id)} data-sleep-undo={c.id}>{busy === c.id ? 'Undoing…' : 'Undo'}</Button>}
        </li>)}</ul>}
      </Disclosure>)}
    </section>)}
  </div>;
}
