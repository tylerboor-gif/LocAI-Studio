// ── PrivateCloudUse (v6.8.8.7 session 3, Gate F4) — TIA › Check-up › Health › "Private cloud use" ──
// Ty (12-08): every private-cloud and Cloud Pro call is tracked, logged and kept, and he can see how many ran on any day and
// in any conversation, somewhere that is not her main stage. This is that place: the last 30 days as bars (answered and
// refused, a day is a button), today's numbers first, then a row per day and a row per conversation today in popovers,
// each by route (private cloud, Cloud Pro) and by what the calls were for (conversation, sleep, check-ups and probes, run
// anyway, proving its window), and an export (counts only; Ty's own download). Read once when shown; reading sends nothing.
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Button, ButtonRow, DetailPill, HueLegend, StackedBars, Stat, StatStrip, Surface, SurfaceHead } from './ui';
import { readPccUse, useCsv, USE_KINDS, type AccountRoute, type PccUse, type UseCounts, type UseRow } from '../utils/tai/brains/pccAccount';
import { paidSpendRows, paidDayOf, paidUseWords, spendOf, usdWords, refreshPaidSpend, subscribePaidSpend, paidSpendRevision, type PaidSpendRow } from '../utils/tai/brains/paidSpend';
import { paidModelOf, paidName } from '../utils/tai/brains/paidChoice';
import { readPccAccount, type PccAccount } from '../utils/tai/brains/pccAccount';
import { readBrainUse, brainUseRows, brainUseLine, type BrainUse } from '../utils/tai/brains/brainUse';   // v6.8.8.9 s2 (F3)
import { seatedLocalModel, localLabelOf } from '../utils/tai/localModels';

const ROUTES: ReadonlyArray<{ route: AccountRoute; label: string }> = [{ route: 'pcc', label: 'Private cloud' }, { route: 'cloud-pro', label: 'Cloud Pro' }];
const sum = (row: UseRow, f: (c: UseCounts) => number) => ROUTES.reduce((n, r) => n + f(row.routes[r.route]), 0);
const shortDay = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' });
const longDay = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
const clock = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

/** One row's words: per route, answered and refused, then what they were for. Pure. */
export function useRowWords(row: UseRow): string[] {
  return ROUTES.flatMap(({ route, label }) => {
    const c = row.routes[route];
    if (!c.answered && !c.refused && !c.notReached) return [];
    const kinds = USE_KINDS.map(k => ({ k, v: c.byKind[k.kind] })).filter(x => x.v.answered || x.v.refused)
      .map(x => `${x.k.label.toLowerCase()} ${x.v.answered}${x.v.refused ? ` (${x.v.refused} refused)` : ''}`);
    return [`${label}: ${c.answered} answered${c.refused ? `, ${c.refused} refused` : ''}${c.notReached ? `, ${c.notReached} never reached Apple` : ''}${kinds.length ? ` · ${kinds.join(', ')}` : ''}`];
  });
}

function download(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' })), a = document.createElement('a');
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* v6.8.8.7 s4 (P9): a conversation in which a paid model answered carries its spend here too, on its day and its row. */
const labelOf = (model: string) => paidModelOf(model)?.label ?? model;
const paidWordsOf = (rows: readonly PaidSpendRow[]) => paidUseWords(rows, labelOf);

/* v6.8.8.9 s2 (F3, Ty 12-14: "I'd like to use them more, but not without that visibility"): a row per brain above the private
   cloud's own detail: the private cloud, Cloud Pro, the model on this Mac and the paid brain, each with its turns, its
   dollars today and this month, and what is left where there is a limit (brains/brainUse.ts). No new screen: this
   component gains the rows. */
export function BrainUseList({ readAccount = readPccAccount, readUse = readBrainUse }: { readAccount?: () => Promise<PccAccount | null>; readUse?: () => Promise<BrainUse | null> }) {
  const [read, setRead] = useState<{ account: PccAccount | null; use: BrainUse | null } | null>(null);
  useEffect(() => { let live = true; void Promise.all([readAccount().catch(() => null), readUse().catch(() => null)]).then(([account, use]) => { if (live) setRead({ account, use }); }); return () => { live = false; }; }, [readAccount, readUse]);
  if (!read) return <p className="ins-fine" role="status" data-brain-use="reading">Every brain's use: reading…</p>;
  const rows = brainUseRows(read.account, read.use, { local: seatedLocalModel().label, paid: paidName(), localId: seatedLocalModel().id, labelOf: localLabelOf });
  return <ul className="ins-fine" data-brain-use="read" aria-label="Every brain's use">{rows.map(r => <li key={r.brain} data-brain-use-row={r.brain}>{brainUseLine(r)}</li>)}</ul>;
}

export function PrivateCloudUse({ read = readPccUse, paidRows = paidSpendRows, readAccount, readUse }: { read?: typeof readPccUse; paidRows?: () => PaidSpendRow[]; /** F3 */ readAccount?: () => Promise<PccAccount | null>; readUse?: () => Promise<BrainUse | null> }) {
  // F1: the paid rows are the launcher's; read them when this is shown, and again when they change.
  const paidRev = useSyncExternalStore(subscribePaidSpend, paidSpendRevision, paidSpendRevision);
  useEffect(() => { refreshPaidSpend(); }, []);
  const paid = useMemo(() => paidRows(), [paidRows, paidRev]);
  const paidOnDay = (day: string) => paid.filter(r => paidDayOf(r.at) === day);
  const [use, setUse] = useState<PccUse | null | 'reading'>('reading');
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => { let live = true; void read().then(u => { if (live) setUse(u); }); return () => { live = false; }; }, [read]);
  const u = use === 'reading' ? null : use;
  const days = useMemo(() => (u ? [...u.dayRows].reverse().map(d => ({ id: d.day, short: shortDay(d.day), name: longDay(d.day),
    segments: [{ id: 'answered', value: sum(d, c => c.answered), hue: 'good', label: 'Answered' }, { id: 'refused', value: sum(d, c => c.refused), hue: 'bad', label: 'Refused' }] })) : []), [u]);
  const today = u?.dayRows.find(d => d.day === u.today) ?? null;
  const shown = u?.dayRows.find(d => d.day === (picked ?? u?.today)) ?? null;
  return (
    <Surface data-private-cloud-use={use === 'reading' ? 'reading' : !u ? 'unknown' : 'read'}>
      <SurfaceHead title="Private cloud use" help="Every call to Apple's private cloud and to Cloud Pro, kept on this Mac; above it, every brain's use" />
      <BrainUseList {...(readAccount ? { readAccount } : {})} {...(readUse ? { readUse } : {})} />
      {use === 'reading' ? <p className="ins-fine" role="status">Reading LocAI's record of its calls…</p>
        : !u ? <p className="ins-fine" role="status">LocAI's record of its calls cannot be read right now (the launcher did not answer).</p>
        : <>
          <StatStrip>
            <Stat label="Private cloud today" value={today?.routes.pcc.answered ?? 0} hint={`answered · ${today?.routes.pcc.refused ?? 0} refused`} tone={(today?.routes.pcc.refused ?? 0) > 0 ? 'warn' : 'neutral'} data-use-today-pcc />
            <Stat label="Cloud Pro today" value={today?.routes['cloud-pro'].answered ?? 0} hint={`answered · ${today?.routes['cloud-pro'].refused ?? 0} refused`} tone={(today?.routes['cloud-pro'].refused ?? 0) > 0 ? 'warn' : 'neutral'} data-use-today-pro />
            {paidOnDay(u.today).length > 0 && <Stat label="Paid brain today" value={usdWords(spendOf(paidOnDay(u.today)).usd)} hint={`${spendOf(paidOnDay(u.today)).turns} calls on your own key`} data-use-today-paid />}
          </StatStrip>
          {days.length > 0 && <>
            <StackedBars days={days} selected={picked ?? u.today} onPick={setPicked} label="Calls per day, the last 30 days" />
            <HueLegend label="What the bars show" items={[{ hue: 'good', label: 'Answered' }, { hue: 'bad', label: 'Refused' }]} />
          </>}
          {shown ? <ul className="ins-fine" data-use-day={shown.day}>{[`${longDay(shown.day)}:`, ...useRowWords(shown), ...[paidWordsOf(paidOnDay(shown.day))].filter((x): x is string => !!x)].map((l, i) => <li key={i}>{l}</li>)}</ul>
            : <p className="ins-fine" role="status">No calls in the last {u.days} days.</p>}
          <ButtonRow>
            <DetailPill title="Day by day" hint={`The last ${u.days} days`} data-use-days>
              {u.dayRows.length ? <ul className="ins-fine">{u.dayRows.map(d => <li key={d.day} data-use-day-row={d.day}><strong>{longDay(d.day)}</strong>: {[...useRowWords(d), paidWordsOf(paidOnDay(d.day))].filter(Boolean).join(' · ') || 'no calls'}</li>)}</ul> : <p className="ins-fine">No calls in the last {u.days} days.</p>}
            </DetailPill>
            <DetailPill title="Today's conversations" hint="One row per conversation, and LocAI's own calls" data-use-conversations>
              {(() => {
                const todays = paidOnDay(u.today), only = [...new Set(todays.map(r => r.conversation).filter((x): x is string => !!x))].filter(id => !u.conversations.some(c => c.id === id));
                return u.conversations.length || only.length ? <ul className="ins-fine">
                  {u.conversations.map(c => <li key={c.id} data-use-conversation={c.id}><strong>{c.named ? `Conversation from ${clock(c.first)}` : c.id.replace(/[()]/g, '')}</strong>{c.named ? ` (until ${clock(c.last)})` : ''}: {[...useRowWords(c), paidWordsOf(todays.filter(r => r.conversation === c.id))].filter(Boolean).join(' · ')}</li>)}
                  {only.map(id => { const rows = todays.filter(r => r.conversation === id); return <li key={id} data-use-conversation={id}><strong>Conversation from {clock(rows[0]!.at)}</strong> (until {clock(rows.at(-1)!.at)}): {paidWordsOf(rows)}</li>; })}
                </ul> : <p className="ins-fine">No calls today.</p>;
              })()}
            </DetailPill>
            <Button variant="quiet" size="sm" onClick={() => download(useCsv(u), `locai-private-cloud-use-${u.today}.csv`)} data-use-export>Export</Button>
          </ButtonRow>
        </>}
    </Surface>
  );
}
