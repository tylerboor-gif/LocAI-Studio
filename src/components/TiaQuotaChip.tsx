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
import { deepTrialApplies, subscribeDeepTrial, deepTrialRevision } from '../utils/tai/router/intents';
import { commandTrialApplies } from '../utils/tai/router/commandRead';

export function TiaQuotaChip() {
  const revision = useSyncExternalStore(subscribePccAccount, pccAccountRevision, pccAccountRevision);
  const [account, setAccount] = useState<PccAccount | null | 'reading'>('reading');
  useEffect(() => {
    let live = true;
    const read = () => void readPccAccount().then(a => { if (live) setAccount(a); });
    read();
    // The limit's wait ends on its own clock: read again each minute so "at its limit" does not outlive it.
    const t = setInterval(read, 60_000);
    return () => { live = false; clearInterval(t); };
  }, [revision]);
  const a = account === 'reading' ? null : account;
  // v6.8.8.7 s3 (L1.4): while a paid model is chosen, the session's spend sits beside the private-cloud count.
  useSyncExternalStore(subscribePaidChoice, paidChoiceRevision, paidChoiceRevision);
  useSyncExternalStore(subscribePaidSpend, paidSpendRevision, paidSpendRevision);
  // v6.8.8.7 s4 (M5): while his trial of "deep brain first, with tools" is on, the chip says so.
  useSyncExternalStore(subscribeDeepTrial, deepTrialRevision, deepTrialRevision);
  const trial = deepTrialApplies();   // L4: only where it changes something (the private cloud's seat)
  const commandTrial = commandTrialApplies();   // v6.8.8.8 s3 (R4): what is left for it to try: her Mac commands read on this Mac
  /* v6.8.8.7 s5 (U1): the selected model's own dollars beside its own provider's mark (not the run's total); when another
     paid model also answered this run, the hover line lists each with its own figure. */
  const c = paidChoice(), paid = c ? { name: paidName() ?? 'Paid brain', spend: paidSpendOfModel(c.model), glyph: PROVIDER_GLYPH[paidModelOf(c.model)?.provider === 'anthropic' ? 'anthropic' : 'gemini'] } : null;
  const byModel = paid ? paidSpendByModel() : [];
  const eachLine = byModel.some(x => x.model !== c?.model) ? ` This run: ${byModel.map(x => `${paidModelOf(x.model)?.label ?? x.model} ${usdWords(x.spend.usd)}`).join('; ')}.` : '';
  // v6.8.8.7 s3 (F4): the chip's detail leads to Check-up › Health › Private cloud use (nothing else on her main stage).
  return <button type="button" className="tia-quota-chip" onClick={() => requestLabView({ lens: 'tai', tab: 'health' })}
    data-tia-quota-chip={account === 'reading' ? 'reading' : !a ? 'unknown' : a.down ? 'down' : a.routes.pcc.limited ? 'limited' : 'counted'} style={{ whiteSpace: 'nowrap', font: 'inherit', color: 'inherit', background: 'none', border: 0, padding: 0, cursor: 'pointer' }}
    title={`${account === 'reading' ? "Apple's private cloud: reading LocAI's account of its calls" : accountLine(a)} Every call, day by day: Check-up › Health › Private cloud use.${paid ? ` ${paid.name}: ${paidSpendWords(paid.spend)}, on your own key.${eachLine}` : ''}`}>
    {/* v6.8.8.7 s4 (P3): the top bar's own marks: Apple's beside the private cloud's count, the paid model's provider's beside its spend. */}
    <span data-tia-pcc-count><span aria-label="Apple's private cloud">{PROVIDER_GLYPH.apple}</span> <strong>{account === 'reading' ? 'checking…' : accountChipWords(a)}</strong></span>
    {/* P2: while "Apple + Paid Cloud" is selected the paid part wears its provider's tint (the shell's --card-accent). */}
    {paid && <span data-tia-paid-spend style={{ color: 'var(--card-accent)' }}> · <span aria-label={paid.name}>{paid.glyph}</span> <strong>{usdWords(paid.spend.usd)}</strong></span>}
    {trial ? <span data-tia-deep-trial> · trying deep brain first</span> : commandTrial && <span data-tia-deep-trial> · trying commands read on this Mac</span>}</button>;
}
