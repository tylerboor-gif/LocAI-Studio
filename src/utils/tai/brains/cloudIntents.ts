// ── brains/cloudIntents.ts (v6.8.6 Gate B) — the ONE phrase list for TAI's explicit cloud-lane requests ──
// Deterministic, in the style of navigation and look intents: an owner phrase picks a lane for that one turn. Model
// output never picks a lane. MacGPT is never chosen except by these phrases or by the owner selecting it.
export type CloudLane = 'apple-cloud' | 'macgpt';

/** Phrases that send this one turn to Apple's Private Cloud Compute. */
export const APPLE_CLOUD_PHRASES: readonly string[] = Object.freeze([
  'think harder', 'think deeper', 'think it through', 'think this through', 'think about it harder', 'think more deeply',
  // v6.8.7.3 Checkpoint A: "Think hard about it." went to Qwen; the plain forms of the same request count too.
  'think hard', 'think really hard', 'think very hard', 'think long and hard', 'think deeply', 'think carefully', 'think more carefully',
  'think about it more', 'think more about it', 'give it more thought', 'give it some real thought',
  'use the cloud', "use apple's cloud", 'use apple cloud', "ask apple's cloud", 'ask apple cloud', 'ask the cloud',
  'private cloud compute', 'deep think',
]);
/** Phrases that send this one turn to MacGPT (ChatGPT via Apple Intelligence). */
export const MACGPT_PHRASES: readonly string[] = Object.freeze([
  'ask macgpt', 'ask mac gpt', 'use macgpt', 'use mac gpt', 'ask chatgpt', 'ask chat gpt', 'use chatgpt', 'use chat gpt',
  "get chatgpt's take", 'get chatgpts take', "chatgpt's take", 'second opinion from chatgpt', 'second opinion from macgpt',
  "what would chatgpt say", "what does chatgpt think",
]);

/** The owner's words, lower-cased, with curly quotes straightened and spacing collapsed. */
export const normalizePhrase = (text: string) => text.toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
const has = (t: string, phrases: readonly string[]) => phrases.some(p => new RegExp(`(^| )${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( |$)`).test(t));

/** Which lane the owner explicitly asked for in this turn, if any. MacGPT wins when both are named ("ask ChatGPT to
 *  think harder" asks ChatGPT). A negated request ("don't use the cloud") names no lane. */
export function explicitCloudLane(text: string): CloudLane | null {
  const t = normalizePhrase(text);
  if (/\b(don't|do not|dont|never|no need to|without)\b( \w+){0,2} (use|ask|using|asking|think|thinking)\b/.test(t)) return null;
  if (has(t, MACGPT_PHRASES)) return 'macgpt';
  if (has(t, APPLE_CLOUD_PHRASES)) return 'apple-cloud';
  return null;
}
