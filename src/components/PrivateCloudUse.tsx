// ── PrivateCloudUse (v6.8.8.7 session 3, Gate F4) — TIA › Check-up › System & Spend › "Private cloud use" ──
// Ty (12-08): every private-cloud and Cloud Pro call is tracked, logged and kept, and he can see how many ran on any day and
// in any conversation, somewhere that is not her main stage. This is that place: the last 30 days as bars (answered and
// refused, a day is a button), today's numbers first, then a row per day and a row per conversation today in popovers,
// each by route (private cloud, Cloud Pro) and by what the calls were for (conversation, sleep, check-ups and probes, run
// anyway, proving its window), and an export (counts only; Ty's own download). Read once when shown; reading sends nothing.
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Button, ButtonRow, DetailPill, HueLegend, StackedBars, Stat, StatStrip, Surface, SurfaceHead } from './ui';
import { readPccUse, useCsv, USE_KINDS, type AccountRoute, type PccUse, type UseRow } from '../utils/tai/brains/pccAccount';
import { paidSpendRows, paidDayOf, paidUseWords, spendOf, usdWords, refreshPaidSpend, subscribePaidSpend, paidSpendRevision, type PaidSpendRow } from '../utils/tai/brains/paidSpend';
import { paidModelOf, paidName, paidChoice as paidChoiceNow } from '../utils/tai/brains/paidChoice';
import { readPccAccount, type PccAccount } from '../utils/tai/brains/pccAccount';
import { readBrainUse, brainUseRows, brainUseLine, type BrainUse } from '../utils/tai/brains/brainUse';   // v6.8.8.9 s2 (F3)
import { seatedLocalModel, localLabelOf, LOCAL_MODEL_PROFILES } from '../utils/tai/localModels';
import { telemetryTurns } from '../utils/tai/telemetry/client';
import { brainOfRecord, paidBrainId, CLOUD_PRO_ID, PCC_ID, type BrainEntry } from '../utils/tai/brains/brainList';
import { BrainChips, BrainRows, brainHue, brainsOfRecords, pickHas, ALL_BRAINS } from './insights/BrainRows';

const ROUTES: ReadonlyArray<{ route: AccountRoute; label: string }> = [{ route: 'pcc', label: 'Private cloud' }, { route: 'cloud-pro', label: 'Cloud Pro' }];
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
/* v6.8.8.9 s9 (Gates B1, B2): picked by the pane's brain chips (one row of chips, as on every Check-up tab); and under the
   account's rows, every other brain of the one list (Apple on this Mac, a local model not used today, a realtime voice)
   with its turns in the period, or its name alone. */
const keyOfModel = (id: string): string | null => LOCAL_MODEL_PROFILES.find(p => p.id === id || p.key === id)?.key ?? null;
export function BrainUseList({ readAccount = readPccAccount, readUse = readBrainUse, brains = [], pick = ALL_BRAINS }: { readAccount?: () => Promise<PccAccount | null>; readUse?: () => Promise<BrainUse | null>; /** s9 */ brains?: readonly BrainEntry[]; pick?: string }) {
  const [read, setRead] = useState<{ account: PccAccount | null; use: BrainUse | null } | null>(null);
  useEffect(() => { let live = true; void Promise.all([readAccount().catch(() => null), readUse().catch(() => null)]).then(([account, use]) => { if (live) setRead({ account, use }); }); return () => { live = false; }; }, [readAccount, readUse]);
  if (!read) return <p className="ins-fine" role="status" data-brain-use="reading">Every brain's use: reading…</p>;
  const rows = brainUseRows(read.account, read.use, { local: seatedLocalModel().label, paid: paidName(), localId: seatedLocalModel().id, labelOf: localLabelOf, paidId: paidModelOf(paidChoiceModel())?.id ?? null, keyOf: keyOfModel })
    .filter(r => pick === ALL_BRAINS || (r.id ? r.id === pick : r.brain === 'paid' ? pick.startsWith('paid:') : false));
  const covered = new Set(rows.map(r => r.id).filter(Boolean));
  const rest = brains.filter(b => !covered.has(b.id) && !(b.kind === 'paid' && rows.some(r => r.brain === 'paid')));
  return <>
    <ul className="ins-fine" data-brain-use="read" aria-label="Every brain's use">{rows.map((r, i) => <li key={`${r.brain}:${r.id ?? i}`} data-brain-use-row={r.brain} data-brain-use-id={r.id}>{brainUseLine(r)}</li>)}</ul>
    {rest.length > 0 && <BrainRows brains={rest} pick={pick} label="The other brains in the last 30 days" empty="Nothing in the last 30 days." />}
  </>;
}
const paidChoiceModel = (): string | null => { try { return paidChoiceNow()?.model ?? null; } catch { return null; } };

type TurnRow = Parameters<typeof brainOfRecord>[0] & { at: number };
const dayOf = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** v6.8.8.9 s9 (B2): one day's bar, coloured by who answered, each brain in its own tint: the private cloud's and Cloud Pro's
 *  answered calls from the launcher's account, each paid model's calls from its spend rows, every other brain's turns from the
 *  turn records; refused calls in red. A brain the pick leaves out is not in it. Pure. */
export function dayBrainSegments(day: string, row: UseRow | null, paid: readonly PaidSpendRow[], records: readonly TurnRow[], brains: readonly BrainEntry[], pick = ALL_BRAINS) {
  const out = brains.filter(b => pickHas(pick, b.id)).map(b => {
    const value = b.id === PCC_ID ? row?.routes.pcc.answered ?? 0 : b.id === CLOUD_PRO_ID ? row?.routes['cloud-pro'].answered ?? 0
      : b.kind === 'paid' ? paid.filter(r => paidDayOf(r.at) === day && paidBrainId(r.model) === b.id).length
      : records.filter(r => dayOf(r.at) === day && brainOfRecord(r) === b.id).length;
    return { id: b.id, value, hue: brainHue(b), label: b.name };
  });
  const refused = (pickHas(pick, PCC_ID) ? row?.routes.pcc.refused ?? 0 : 0) + (pickHas(pick, CLOUD_PRO_ID) ? row?.routes['cloud-pro'].refused ?? 0 : 0);
  return [...out, { id: 'refused', value: refused, hue: 'bad', label: 'Refused' }];
}

export function PrivateCloudUse({ read = readPccUse, paidRows = paidSpendRows, readAccount, readUse, readTurns = telemetryTurns }: { read?: typeof readPccUse; paidRows?: () => PaidSpendRow[]; /** F3 */ readAccount?: () => Promise<PccAccount | null>; readUse?: () => Promise<BrainUse | null>; /** s9 (B2): the turn records */ readTurns?: (limit?: number) => Promise<{ turns: TurnRow[] }> }) {
  const [records, setRecords] = useState<TurnRow[]>([]);
  useEffect(() => { let live = true; readTurns(1000).then(r => { if (live) setRecords(r.turns ?? []); }, () => undefined); return () => { live = false; }; }, [readTurns]);
  const [pick, setPick] = useState<string>(ALL_BRAINS);
  // F1: the paid rows are the launcher's; read them when this is shown, and again when they change.
  const paidRev = useSyncExternalStore(subscribePaidSpend, paidSpendRevision, paidSpendRevision);
  useEffect(() => { refreshPaidSpend(); }, []);
  const paid = useMemo(() => paidRows(), [paidRows, paidRev]);
  const paidOnDay = (day: string) => paid.filter(r => paidDayOf(r.at) === day);
  const [use, setUse] = useState<PccUse | null | 'reading'>('reading');
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => { let live = true; void read().then(u => { if (live) setUse(u); }); return () => { live = false; }; }, [read]);
  const u = use === 'reading' ? null : use;
  // the period the account covers: its last `days` days, counted back from its own today (never the clock here)
  const since = u ? new Date(`${u.today}T00:00:00`).getTime() - (u.days - 1) * 86_400_000 : undefined;
  const brains = useMemo(() => {
    const base = brainsOfRecords(records, { since });
    // the account's and the spend rows' numbers count too: a brain with calls in the period has numbers
    const calls = (b: BrainEntry) => (u ? u.dayRows.reduce((n, d) => n + (b.id === PCC_ID ? d.routes.pcc.answered : b.id === CLOUD_PRO_ID ? d.routes['cloud-pro'].answered : 0), 0) : 0) + (b.kind === 'paid' ? paid.filter(r => paidBrainId(r.model) === b.id).length : 0);
    const withPaid = [...base, ...[...new Set(paid.map(r => paidBrainId(r.model)))].filter(id => !base.some(b => b.id === id)).map((id): BrainEntry => ({ id, name: paidModelOf(id.slice(5))?.label ?? id.slice(5), tint: paidModelOf(id.slice(5))?.provider === 'anthropic' ? 'claude' : 'gemini', kind: 'paid', key: id.slice(5), turns: 0, hasNumbers: false }))];
    return withPaid.map(b => { const n = b.turns + calls(b); return { ...b, turns: n, hasNumbers: n > 0 }; });
  }, [records, since, u, paid]);
  const days = useMemo(() => (u ? [...u.dayRows].reverse().map(d => ({ id: d.day, short: shortDay(d.day), name: longDay(d.day),
    segments: dayBrainSegments(d.day, d, paid, records, brains.filter(b => b.hasNumbers), pick) })) : []), [u, paid, records, brains, pick]);
  const legend = brains.filter(b => b.hasNumbers && pickHas(pick, b.id)).map(b => ({ hue: brainHue(b), label: b.name }));
  const today = u?.dayRows.find(d => d.day === u.today) ?? null;
  const shown = u?.dayRows.find(d => d.day === (picked ?? u?.today)) ?? null;
  return (
    <Surface data-private-cloud-use={use === 'reading' ? 'reading' : !u ? 'unknown' : 'read'}>
      <SurfaceHead title="Every brain's use" help="Every brain's turns and calls, kept on this Mac: the bars by who answered, then the private cloud's and Cloud Pro's calls day by day" />
      <BrainChips brains={brains} value={pick} onChange={setPick} label="Whose use" />
      <BrainUseList {...(readAccount ? { readAccount } : {})} {...(readUse ? { readUse } : {})} brains={brains} pick={pick} />
      {use === 'reading' ? <p className="ins-fine" role="status">Reading LocAI's record of its calls…</p>
        : !u ? <p className="ins-fine" role="status">LocAI's record of its calls cannot be read right now (the launcher did not answer).</p>
        : <>
          <StatStrip>
            <Stat label="Private cloud today" value={today?.routes.pcc.answered ?? 0} hint={`answered · ${today?.routes.pcc.refused ?? 0} refused`} tone={(today?.routes.pcc.refused ?? 0) > 0 ? 'warn' : 'neutral'} data-use-today-pcc />
            <Stat label="Cloud Pro today" value={today?.routes['cloud-pro'].answered ?? 0} hint={`answered · ${today?.routes['cloud-pro'].refused ?? 0} refused`} tone={(today?.routes['cloud-pro'].refused ?? 0) > 0 ? 'warn' : 'neutral'} data-use-today-pro />
            {paidOnDay(u.today).length > 0 && <Stat label="Paid brain today" value={usdWords(spendOf(paidOnDay(u.today)).usd)} hint={`${spendOf(paidOnDay(u.today)).turns} calls on your own key`} data-use-today-paid />}
          </StatStrip>
          {days.length > 0 && <>
            <StackedBars days={days} selected={picked ?? u.today} onPick={setPicked} label="Turns and calls per day by who answered, the last 30 days" />
            <HueLegend label="What the bars show" items={[...legend, { hue: 'bad', label: 'Refused' }]} />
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
