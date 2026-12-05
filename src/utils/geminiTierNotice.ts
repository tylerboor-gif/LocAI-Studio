// ── geminiTierNotice.ts (v6.8.7.2 D11) — Gemini 4 Hydrogen's free tier, said once per key ──
//
// Hydrogen has a free API tier, and on it Google may use submitted content to improve its products (the paid tier says
// it does not; the same terms LocAI shows for Gemini Live). LocAI cannot tell which tier an ordinary Gemini key is on,
// so before the first Hydrogen request with a key that is not known to be paid, the owner is told plainly and asked;
// the answer is remembered for that key (by a fingerprint, never the key itself). A request is never shown as private
// when it may be on the free tier. The default key is not changed.
import { geminiLiveTerms } from './exactPricing';
import { geminiExact } from '../data/geminiArgonContract';
import { sha256Hex } from './sourceCapture';

export const HYDROGEN_ID = 'gemini-4-hydrogen';
const STORE = 'locai:gemini:tier-notice:v1';
/** v6.8.8.5 session 4 (Gate M): the notice is said for every Gemini model whose record has a free tier (was Hydrogen's id). */
export const tierNoticeText = (label: string) => `${label} has a free API tier. LocAI can't tell whether this Gemini key is on the free or the paid tier. On the free tier, ${geminiLiveTerms('free').privacy.charAt(0).toLowerCase()}${geminiLiveTerms('free').privacy.slice(1)} ${geminiLiveTerms('paid').privacy}`;
export const TIER_NOTICE_TEXT = `Gemini 4 Hydrogen has a free API tier. LocAI can't tell whether this Gemini key is on the free or the paid tier. On the free tier, ${geminiLiveTerms('free').privacy.charAt(0).toLowerCase()}${geminiLiveTerms('free').privacy.slice(1)} ${geminiLiveTerms('paid').privacy}`;

type Confirmer = (text: string) => Promise<boolean>;
let confirmer: Confirmer | null = null;
/** The app mounts one confirmer (a dialog). Returns an unregister function. */
export function registerTierConfirmer(fn: Confirmer): () => void { confirmer = fn; return () => { if (confirmer === fn) confirmer = null; }; }

const read = (): Record<string, { answer: 'send'; at: string }> => { try { return JSON.parse(localStorage.getItem(STORE) ?? '{}') ?? {}; } catch { return {}; } };
const fingerprint = async (key: string) => (await sha256Hex(`gemini-key:${key.trim()}`)).slice(0, 16);

/** v6.8.7.2 (Ty, 2026-11-13): the notice says which key this send uses. Every Gemini chat (Interact, Projects, Roundtable,
 *  the Hub, Squad) sends with the Gemini API key in Accounts › Gemini; the Gemini Live Free key is only for Live voice. */
export function chatKeyLine(key: string): string {
  const k = key.trim();
  return `This message uses your Gemini API key ending ${k.length >= 8 ? `…${k.slice(-4)}` : '(short key)'}, the one saved under Accounts › Gemini. Gemini chats never use your Gemini Live Free key.`;
}

/** Whether the owner has already been told for this key. */
export async function tierNoticeSeen(key: string): Promise<boolean> { return !!read()[await fingerprint(key)]; }

/**
 * Before a Hydrogen request: resolves when it may be sent, throws when the owner said no or nobody could be asked.
 * A key known to be paid needs no notice.
 */
export async function ensureTierNotice(model: string, key: string, tier: 'free' | 'paid' | 'unknown' | undefined): Promise<void> {
  const record = geminiExact(model);
  if (record?.tier !== 'free-and-paid' || tier === 'paid' || !key?.trim()) return;
  const fp = await fingerprint(key);
  if (read()[fp]) return;
  const text = tierNoticeText(record.label);
  if (!confirmer) throw new Error(`${text} Open Interact and send ${record.label} one message to answer this once; nothing was sent.`);
  const ok = await confirmer(`${chatKeyLine(key)} ${text}`);
  if (!ok) throw new Error(`Not sent: you chose not to use ${record.label} with this key.`);
  try { localStorage.setItem(STORE, JSON.stringify({ ...read(), [fp]: { answer: 'send', at: new Date().toISOString() } })); } catch { /* asked again next time */ }
}
