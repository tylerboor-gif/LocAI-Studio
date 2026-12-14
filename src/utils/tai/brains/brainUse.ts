// ── brains/brainUse.ts (v6.8.8.9 session 2, Gate F3) — every brain's use, one row each ──────────────────────────────────
// Ty, 12-14: "I'd like to use them more, but not without that visibility." The private cloud's and Cloud Pro's account is
// the launcher's (brains/pccAccount.ts); the paid brain's and the model on this Mac's use are kept beside it now
// (scripts/locai-paid-account.mjs, `/tai/use/brains`). One table reads them together: a row per brain with its turns, its
// dollars today and this month, and what is left where there is a limit. Numbers only; reading it sends nothing.
import type { PccAccount } from './pccAccount';
import { usdWords } from './paidSpend';

export interface PaidUseSum { calls: number; usd: number; unpriced: number }
export interface LocalUseSum { turns: number; promptTokens: number; cachedPromptTokens: number; outputTokens: number }
export interface BrainUse { at: number; paid: { today: PaidUseSum; month: PaidUseSum; todayByModel: Array<PaidUseSum & { model: string }> }; local: { today: LocalUseSum & { probes: number }; month: LocalUseSum; usd: 0 }; moved: boolean }
const HEADERS = { 'X-LocAI-Client': 'locai-app' };
/** The launcher's use of the paid brain and the model on this Mac, or null when it cannot be read. */
export async function readBrainUse(fetchImpl: typeof fetch = (...a) => fetch(...a), signal?: AbortSignal): Promise<BrainUse | null> {
  try {
    const r = await fetchImpl('/launcher/tai/use/brains', { headers: HEADERS, signal });
    if (!r.ok) return null;
    const u = await r.json() as BrainUse;
    return u?.paid?.today && u?.local?.today ? u : null;
  } catch { return null; }
}

export type BrainUseId = 'pcc' | 'cloud-pro' | 'paid' | 'local';
export interface BrainUseRow { brain: BrainUseId; name: string; turns: number | null; turnsWhen: 'today' | 'last 24 hours'; usdToday: number | null; usdMonth: number | null; unpriced: number; left: { left: number; of: number; learned: boolean } | null; tokensToday?: number }
/** The four rows, in the order he chooses brains (the private cloud, Cloud Pro, the model on this Mac, the paid brain). A
 *  part that cannot be read reads as unknown (null), never as zero. Pure. */
export function brainUseRows(account: PccAccount | null, use: BrainUse | null, names: { local: string; paid?: string | null }): BrainUseRow[] {
  const route = (id: 'pcc' | 'cloud-pro', name: string): BrainUseRow => {
    const r = account?.routes?.[id];
    return { brain: id, name, turns: r ? r.answered : null, turnsWhen: 'last 24 hours', usdToday: 0, usdMonth: 0, unpriced: 0, left: r ? { left: r.left, of: r.limit.value, learned: r.limit.basis === 'learned' } : null };
  };
  return [route('pcc', 'Private cloud'), route('cloud-pro', 'Cloud Pro'),
    { brain: 'local', name: `On this Mac: ${names.local}`, turns: use ? use.local.today.turns : null, turnsWhen: 'today', usdToday: 0, usdMonth: 0, unpriced: 0, left: null,
      ...(use ? { tokensToday: use.local.today.promptTokens + use.local.today.outputTokens } : {}) },
    { brain: 'paid', name: names.paid ? `Paid brain (${names.paid})` : 'Paid brain', turns: use ? use.paid.today.calls : null, turnsWhen: 'today', usdToday: use ? use.paid.today.usd : null, usdMonth: use ? use.paid.month.usd : null,
      unpriced: use ? use.paid.today.unpriced : 0, left: null }];
}
/** One row in words: "Private cloud: 12 answered in the last 24 hours · $0 today · $0 this month · 128 of about 140 left". Pure. */
export function brainUseLine(r: BrainUseRow): string {
  const turns = r.turns == null ? 'not read' : `${r.turns} ${r.brain === 'paid' ? `call${r.turns === 1 ? '' : 's'}` : r.brain === 'local' ? `turn${r.turns === 1 ? '' : 's'}` : 'answered'} ${r.turnsWhen === 'today' ? 'today' : 'in the last 24 hours'}`;
  const usd = (v: number | null, when: string) => (v == null ? `dollars ${when} not read` : `${usdWords(v)} ${when}`);
  return [`${r.name}: ${turns}`, ...(r.tokensToday != null && r.turns ? [`${r.tokensToday.toLocaleString('en-US')} tokens`] : []), usd(r.usdToday, 'today'), usd(r.usdMonth, 'this month'),
    ...(r.unpriced ? [`${r.unpriced} without a price`] : []), ...(r.left ? [`${r.left.left} of about ${r.left.of} left${r.left.learned ? '' : ' (an outside estimate)'}`] : [])].join(' · ');
}
