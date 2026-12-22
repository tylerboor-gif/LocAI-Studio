// ── TiaQuotaChip (v6.8.8.3 Gate B; v6.8.8.7 session 2, Gate A3) — the top-bar chip on TIA's tab ──
// TIA costs nothing in money, so her tab shows her allowance on Apple's private cloud where the other tabs show session
// spend. Since v6.8.8.7 it says what LocAI knows from its own account of its calls (brains/pccAccount.ts): how many of
// about how many in the last 24 hours, and whose figure that is; when the private cloud is at its limit, since when, when
// it is tried again and who answers meanwhile. Apple's own gauge does not count this route, so it is not the chip's.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { readPccAccount, accountChipWords, accountLine, subscribePccAccount, pccAccountRevision, type PccAccount } from '../utils/tai/brains/pccAccount';
import { requestLabView } from '../utils/tai/insights/labNav';
import { paidChoice, paidName, paidModelOf, paidSpendOfModel, paidSpendByModel, paidSpendWords, usdWords, subscribePaidChoice, paidChoiceRevision, subscribePaidSpend, paidSpendRevision } from '../utils/tai/brains/paidBrain';
import { PROVIDER_GLYPH } from '../providerTints';
import { cloudProOnChip, cloudProChipWords } from '../utils/tai/brains/cloudPro';
import { loadDeepBrainChoice, subscribeDeepBrain, deepBrainRevision } from '../utils/tai/brains/deepSeat';
import { readBrainUse, brainUseRows, brainUseLine, type BrainUse } from '../utils/tai/brains/brainUse';   // v6.8.8.9 s2 (F3)
import { refreshPaidSpend } from '../utils/tai/brains/paidSpend';   // F1: the launcher's paid rows, read where use is shown
import { seatedLocalModel, localLabelOf } from '../utils/tai/localModels';
import { liveSpendNow, subscribeLiveSpend, liveSpendRevision, realtimeChipOf, realtimeSelected, realtimeToday } from '../utils/tai/brains/realtimeSpend';   // v6.8.8.9 s9 (0.8); s5 (0.6)

export function TiaQuotaChip() {
  const revision = useSyncExternalStore(subscribePccAccount, pccAccountRevision, pccAccountRevision);
  const [account, setAccount] = useState<PccAccount | null | 'reading'>('reading');
  const [use, setUse] = useState<BrainUse | null>(null);   // F3: every brain's line in the chip's hover
  useEffect(() => {
    let live = true;
    const read = () => { void readPccAccount().then(a => { if (live) setAccount(a); }); void readBrainUse().then(u => { if (live) setUse(u); }); refreshPaidSpend(); };
    read();
    // The limit's wait ends on its own clock: read again each minute so "at its limit" does not outlive it.
    const t = setInterval(read, 60_000);
    return () => { live = false; clearInterval(t); };
  }, [revision]);
  const a = account === 'reading' ? null : account;
  // v6.8.8.7 s3 (L1.4): while a paid model is chosen, the session's spend sits beside the private-cloud count.
  useSyncExternalStore(subscribePaidChoice, paidChoiceRevision, paidChoiceRevision);
  useSyncExternalStore(subscribePaidSpend, paidSpendRevision, paidSpendRevision);
  // v6.8.8.8 s7B (Gate L, L1b): the chip's trial note is gone with the trial: the read is live behind his switch.
  /* v6.8.8.7 s5 (U1): the selected model's own dollars beside its own provider's mark (not the run's total); when another
     paid model also answered this run, the hover line lists each with its own figure. */
  const c = paidChoice(), paid = c ? { name: paidName() ?? 'Paid brain', spend: paidSpendOfModel(c.model), glyph: PROVIDER_GLYPH[paidModelOf(c.model)?.provider === 'anthropic' ? 'anthropic' : 'gemini'] } : null;
  const byModel = paid ? paidSpendByModel() : [];
  /* v6.8.8.8 s9 (P3): Cloud Pro's answered calls beside the private cloud's, with Apple's mark, while it is his Deep brain
     choice or was asked in the last 24 hours (the launcher's account: its own route). */
  useSyncExternalStore(subscribeDeepBrain, deepBrainRevision, deepBrainRevision);
  const pro = cloudProOnChip(a, loadDeepBrainChoice() === 'cloud-pro');
  /* v6.8.8.9 s9 (0.8): while a Grok Realtime or Gemini Live conversation runs, its running estimate beside the private-cloud
     count, marked "est." (Grok: rate × time connected; Gemini Live: the provider's usage, estimated). */
  useSyncExternalStore(subscribeLiveSpend, liveSpendRevision, liveSpendRevision);
  const rt = realtimeChipOf(liveSpendNow(), realtimeSelected(), m => realtimeToday(m));   // s5 (0.6): also while a paid realtime card is selected
  const eachLine = byModel.some(x => x.model !== c?.model) ? ` This run: ${byModel.map(x => `${paidModelOf(x.model)?.label ?? x.model} ${usdWords(x.spend.usd)}`).join('; ')}.` : '';
  // v6.8.8.7 s3 (F4): the chip's detail leads to Check-up › System & Spend › Every brain's use (nothing else on her main stage).
  return <button type="button" className="tia-quota-chip" onClick={() => requestLabView({ lens: 'tai', tab: 'health' })}
    data-tia-quota-chip={account === 'reading' ? 'reading' : !a ? 'unknown' : a.down ? 'down' : a.routes.pcc.limited ? 'limited' : 'counted'} style={{ whiteSpace: 'nowrap', font: 'inherit', color: 'inherit', background: 'none', border: 0, padding: 0, cursor: 'pointer' }}
    title={`${account === 'reading' ? "Apple's private cloud: reading LocAI's account of its calls" : accountLine(a)}${pro ? ` ${accountLine(a, Date.now(), 'cloud-pro')}` : ''} Every call, day by day: Check-up › System & Spend › Every brain's use.${paid ? ` ${paid.name}: ${paidSpendWords(paid.spend)}, on your own key.${eachLine}` : ''}${use ? ` Every brain: ${brainUseRows(a, use, { local: seatedLocalModel().label, paid: paidName(), localId: seatedLocalModel().id, labelOf: localLabelOf }).map(brainUseLine).join('. ')}.` : ''}`}>
    {/* v6.8.8.7 s4 (P3): the top bar's own marks: Apple's beside the private cloud's count, the paid model's provider's beside its spend. */}
    <span data-tia-pcc-count><span aria-label="Apple's private cloud">{PROVIDER_GLYPH.apple}</span> <strong>{account === 'reading' ? 'checking…' : accountChipWords(a)}</strong></span>
    {pro && <span data-tia-cloud-pro-count> · <span aria-label="Cloud Pro">{PROVIDER_GLYPH.apple}</span> Cloud Pro <strong>{cloudProChipWords(a)}</strong></span>}
    {/* P2: while "Apple + Paid Cloud" is selected the paid part wears its provider's tint (the shell's --card-accent). */}
    {rt && <span data-tia-realtime-spend={rt.provider} data-tia-realtime-live={rt.live ? 'live' : 'today'} title={rt.live ? 'An estimate while it runs; the receipt is written to the ledger when the conversation ends.' : "Today's estimated total for this card, from each conversation's receipt (Accounts › Ledger)."}> · <span aria-label={rt.label}>{PROVIDER_GLYPH[rt.provider]}</span> <strong>{rt.words}</strong></span>}
    {paid && <span data-tia-paid-spend style={{ color: 'var(--card-accent)' }}> · <span aria-label={paid.name}>{paid.glyph}</span> <strong>{usdWords(paid.spend.usd)}</strong></span>}</button>;
}
