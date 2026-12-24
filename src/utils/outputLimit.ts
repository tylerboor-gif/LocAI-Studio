// ── outputLimit.ts (v6.8.8.13 s2, C3) — what is said when a reply stopped at the request's output cap ──
/** Said wherever a person reads the reply, never left as a sentence cut in half. It names only what he can do there: chats have had no
 *  output-limit control since v5.5.0.2; the limit follows Effort. */
export function outputLimitNotice(maxTokens: number): string {
  return `_[Stopped at the ${maxTokens.toLocaleString('en-US')}-token output limit (thinking included). Lower Effort, or say “Continue”.]_`;
}
/** The notice is LocAI's, not the model's: it is taken out of what a model is sent, so "Continue" goes on from the cut sentence. */
export const withoutOutputLimitNotice = (text: string): string => text.replace(/\s*_\[Stopped at the [\d,]+-token output limit \(thinking included\)\.[^\]]*\]_/g, '');
