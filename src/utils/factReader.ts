// ── factReader.ts (v6.8.8.12 session 3, A1; Ty 12-23) — who reads a new model's pages: his choice on Hub › Squad › New models ──
//
// Before, the pages were read by whichever brain answered TIA's deep turns, so clean facts meant changing her voice card first. The
// reader is its own choice now, one preference on this Mac, and says nothing about her Companion card:
//   · Claude or Gemini: that provider's reading model, on his own key, given the pages whole and asked once (tai/analyst/wholeRead.ts).
//     Offered while its key is in Accounts and Zero-egress is off. It is paid only when he presses the button, which names it.
//   · Local (free): TIA's own free brains, as her settings stand (tai/analyst/deepAsk.ts). The default: nothing is spent before he chose.
// It sends nothing and holds no key.
import { PAID_DEFAULT_OF, paidModelOf, type PaidModel, type PaidProvider } from './tai/brains/paidChoice';
import { cloudBlockedReason } from './tai/cloudPrefs';
import { storedAuxiliaryCredentials } from './providerConnections';
import { hubModelContract } from './hubModelContract';

export type FactReaderId = 'claude' | 'gemini' | 'local';
export const FACT_READERS: ReadonlyArray<{ id: FactReaderId; label: string; provider?: PaidProvider }> = [{ id: 'claude', label: 'Claude', provider: 'anthropic' }, { id: 'gemini', label: 'Gemini', provider: 'gemini' }, { id: 'local', label: 'Local (free)' }];
const KEY = 'locai:new-models:reader:v1', listeners = new Set<() => void>();
export const chosenFactReader = (): FactReaderId => { try { const v = localStorage.getItem(KEY); return v === 'claude' || v === 'gemini' ? v : 'local'; } catch { return 'local'; } };
export function chooseFactReader(id: FactReaderId): void { try { if (id === 'local') localStorage.removeItem(KEY); else localStorage.setItem(KEY, id); } catch { /* it stays as it was */ } for (const f of [...listeners]) f(); }
export const subscribeFactReader = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

const keyed = (p: PaidProvider): boolean => { try { return !!storedAuxiliaryCredentials()[p]?.trim(); } catch { return false; } };
/** What one reading costs, about: two pages at the most it is given, the questions, and an answer of about 3,000 tokens. */
const READ_TOKENS = { input: 12_000, output: 3_000 };
export function readingCost(m: PaidModel): number | null {
  const p = hubModelContract(m.provider, m.id).pricing;
  return p.inputPerM === undefined || p.outputPerM === undefined ? null : (READ_TOKENS.input * p.inputPerM + READ_TOKENS.output * p.outputPerM) / 1e6;
}
export type FactReaderNow =
  | { id: 'local'; ready: true; label: string }
  | { id: 'claude' | 'gemini'; ready: true; label: string; model: PaidModel; about: string }
  | { id: 'claude' | 'gemini'; ready: false; label: string; reason: string };
/** One reader as it stands now: may it read, on which model, and about what it costs; or why not. */
export function factReaderNow(id: FactReaderId = chosenFactReader()): FactReaderNow {
  const r = FACT_READERS.find(x => x.id === id)!, provider = r.provider;
  if (!provider || id === 'local') return { id: 'local', ready: true, label: 'Local (free)' };
  const m = paidModelOf(PAID_DEFAULT_OF[provider]), label = m?.label ?? r.label, blocked = cloudBlockedReason();
  if (blocked) return { id, ready: false, label, reason: blocked };
  if (!m) return { id, ready: false, label, reason: `LocAI holds no record of a ${r.label} model that can read.` };
  if (!keyed(provider)) return { id, ready: false, label, reason: `Connect a ${r.label} key in Accounts first.` };
  const usd = readingCost(m);
  return { id, ready: true, label, model: m, about: usd === null ? 'cost not known' : `about $${Math.max(0.01, usd).toFixed(2)}` };
}
