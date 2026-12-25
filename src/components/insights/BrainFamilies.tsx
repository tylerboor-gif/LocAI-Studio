// ── BrainFamilies.tsx (v6.8.8.11 session 5, Gate C4; Ty 12-22, locked) — every family of brains side by side ──
// Six rows, always all six (Ty: Apple and Qwen alone had numbers here): Apple on this Mac, each local model, Apple's private cloud with
// Cloud Pro, the paid brains, the realtime voices. For each: how many turns it answered in the period, how soon its first words
// came (the middle of its turns), and what it cost or has left. Counts and times from the turn records; dollars from the paid
// brain's own ledger and the realtime meters; what is left from the launcher's account. Reading it sends nothing.
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Surface, SurfaceHead } from '../ui';
import { APPLE_ID, CLOUD_PRO_ID, GEMINI_LIVE_ID, GROK_ID, OPENAI_LIVE_ID, PCC_ID, brainOfRecord, localBrainId, type BrainTint } from '../../utils/tai/brains/brainList';
import { LOCAL_MODEL_PROFILES } from '../../utils/tai/localModels';
import { readPccAccount, type PccAccount } from '../../utils/tai/brains/pccAccount';
import { paidSpendRows, paidSpendRevision, refreshPaidSpend, spendOf, subscribePaidSpend, usdWords } from '../../utils/tai/brains/paidSpend';
import { PAID_REALTIME_MODES, realtimeToday } from '../../utils/tai/brains/realtimeSpend';
import { firstWordsSeconds } from './turnsView';

type Rec = Parameters<typeof brainOfRecord>[0] & { at?: number; stages?: Parameters<typeof firstWordsSeconds>[0]['stages'] };
export interface FamilyRow { id: string; name: string; tint: BrainTint; turns: number; /** seconds, the middle turn; null: none measured */ first: number | null; cost: string }
const middle = (xs: number[]): number | null => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.floor((s.length - 1) / 2)]!; };

/** The families, from the period's records and the readings of cost. A reading that is not there says so, never zero. Pure. */
export function familyRows(records: readonly Rec[], o: { since?: number; account: PccAccount | null; paid: ReturnType<typeof spendOf>; realtimeTodayUsd: number }): FamilyRow[] {
  const mine = (has: (id: string) => boolean) => records.filter(r => (o.since == null || r.at == null || r.at >= o.since) && has(brainOfRecord(r) ?? ''));
  const row = (id: string, name: string, tint: BrainTint, cost: string, has: (id: string) => boolean): FamilyRow => {
    const rs = mine(has); return { id, name, tint, turns: rs.length, first: middle(rs.map(r => firstWordsSeconds({ stages: r.stages ?? {} } as never)).filter((x): x is number => x != null)), cost };
  };
  const left = (route: 'pcc' | 'cloud-pro') => { const r = o.account?.routes?.[route]; return r ? `${r.left} of about ${r.limit.value} left` : null; };
  const pcc = left('pcc'), pro = left('cloud-pro');
  return [
    row('apple', 'Apple on this Mac', 'apple', '$0 · on this Mac', id => id === APPLE_ID),
    ...LOCAL_MODEL_PROFILES.map(p => row(localBrainId(p.key), p.label, p.tint === 'gemma' ? 'gemma' : 'qwen', '$0 · on this Mac', id => id === localBrainId(p.key))),
    row('apple-cloud', 'Private cloud and Cloud Pro', 'apple', pcc || pro ? `$0 · ${[pcc && `private cloud ${pcc}`, pro && `Cloud Pro ${pro}`].filter(Boolean).join(' · ')}` : '$0 · what is left was not read', id => id === PCC_ID || id === CLOUD_PRO_ID),
    row('paid', 'Paid cloud', 'claude', `${usdWords(o.paid.usd)} in this period${o.paid.unpriced ? ` · ${o.paid.unpriced} without a price` : ''}`, id => id === 'paid' || id.startsWith('paid:')),
    row('realtime', 'Realtime voices', 'xai', `about ${usdWords(o.realtimeTodayUsd)} today`, id => id === GROK_ID || id === GEMINI_LIVE_ID || id === OPENAI_LIVE_ID),
  ];
}

export function BrainFamilies({ records, since, readAccount = readPccAccount }: { records: readonly Rec[]; since?: number; readAccount?: () => Promise<PccAccount | null> }) {
  const [account, setAccount] = useState<PccAccount | null>(null);
  useEffect(() => { let live = true; void readAccount().then(a => { if (live) setAccount(a); }, () => undefined); refreshPaidSpend(); return () => { live = false; }; }, [readAccount]);
  const paidRev = useSyncExternalStore(subscribePaidSpend, paidSpendRevision, paidSpendRevision);
  const rows = useMemo(() => familyRows(records, { since, account, paid: spendOf(paidSpendRows().filter(r => since == null || r.at >= since)), realtimeTodayUsd: PAID_REALTIME_MODES.reduce((sum, m) => sum + realtimeToday(m), 0) }), [records, since, account, paidRev]);
  const most = Math.max(1, ...rows.map(r => r.turns)), slowest = Math.max(0.1, ...rows.map(r => r.first ?? 0));
  return <Surface data-ins-families>
    <SurfaceHead title="Every brain, side by side" help="Turns answered in this period, how soon the first words came (the middle turn), and what it cost or has left" />
    <div className="ins-families" role="table" aria-label="Every brain, side by side">
      <div className="ins-family is-head" role="row"><span role="columnheader">Brain</span><span role="columnheader">Turns</span><span role="columnheader">First words</span><span role="columnheader">Cost and what is left</span></div>
      {rows.map(r => <div key={r.id} className="ins-family" role="row" data-ins-family={r.id} data-family-numbers={r.turns ? 'yes' : 'no'}>
        <span role="cell" className="ins-family-name"><span className="ui-dot" data-hue={`tint-${r.tint}`} aria-hidden="true" />{r.name}</span>
        <span role="cell" data-label="Turns"><span className="ins-bar" aria-hidden><span className="ins-bar-fill" data-hue={`tint-${r.tint}`} style={{ width: `${Math.round((r.turns / most) * 100)}%` }} /></span><b>{r.turns}</b></span>
        <span role="cell" data-label="First words"><span className="ins-bar" aria-hidden><span className="ins-bar-fill" data-hue={`tint-${r.tint}`} style={{ width: `${r.first == null ? 0 : Math.max(4, Math.round((r.first / slowest) * 100))}%` }} /></span><b>{r.first == null ? '—' : `${r.first.toFixed(1)} s`}</b></span>
        <span role="cell" data-label="Cost" className="ins-family-cost">{r.cost}</span>
      </div>)}
    </div>
  </Surface>;
}
