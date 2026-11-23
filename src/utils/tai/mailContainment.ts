// ── mailContainment.ts (v6.8.6.4 close, Astra R64-04) — SUPERSEDED in v6.8.6.5 Gate 4c by sourcePolicy.ts ──
// The whole-conversation block was replaced by turn-level restrictions that follow the data into every off-device request
// (cloudSafeHistory). What remains here is detection only.
//
// When TIA quotes an excerpt of a mail, that excerpt becomes part of the conversation history, and a later cloud request
// (Apple Cloud, MacGPT, a recipe) would carry the history out of the Mac. So: any conversation that contains a turn marked
// `mailDerived` is local-only. Every cloud lane is blocked, Private Cloud Compute included, and the owner sees one line.
// The mark is set by the host when it quotes mail, never inferred from text. The full fix (taint tracking beyond whole
// conversations, local-only summaries) is v6.8.6.5 and .6.
import type { TaiTurnV1 } from './sessionProtocol';

export const MAIL_LOCAL_ONLY_NOTICE = 'This conversation includes mail, so I’m answering on this Mac only.';

/** True when any turn in the conversation carries Mail-derived content. */
export const conversationHasMail = (history: readonly TaiTurnV1[] | undefined): boolean => !!history?.some(t => t.mailDerived === true || (t.role === 'assistant' && t.route?.mailDerived === true));
