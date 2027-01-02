// ── localBrain.ts (v6.8.7 decision 4, replaced by v6.8.7.3 D1) — TIA's local brain preference ──
// Automatic (v6.8.7.3 D1): Apple answers quick things, Qwen anything that needs explaining or reasoning and the
// specialist topics, decided by the typed route (router/router.ts) on every Mac; on macOS 27 it runs alongside Apple's
// answer or Qwen's head start (router/conversation.ts, hybridBrain.ts). Apple first and Qwen first are the
// owner's own choices and still win: Apple first sends every ordinary turn to Apple (she can still hand a question up),
// Qwen first sends every turn to Qwen. Qwen also answers a turn that carries an image, a packed request over Apple's
// window, or when Apple is unavailable or fails — always stated on the reply's route receipt.
// This is a routing preference only: it grants no tool, egress or execution authority.
import { seatedName } from './localModels';   // v6.8.8.9 s5 (0.3)
import { taiPrefGet, taiPrefSet } from './prefsStore';
/* v6.8.8.11 s5 (Gate B; Ty's ruling, 12-22): the three-way switch (Automatic, Apple first, Qwen first) is gone from her rail. Her
   deep brain goes first whenever it can use her tools (host.ts deepFirstReadyOf), so the switch only had ways to undo that. The
   preference is Automatic for everyone now; a choice saved before is left where it is and no longer read, so an old "Apple first"
   or "Qwen first" can never hold a turn. A policy still names a preference, for the rules below and their tests. */
export type LocalBrainPreference = 'automatic' | 'apple-first' | 'qwen-first';
export type AppleWindowBasis = 'runtime-reported' | 'fallback';
export interface LocalBrainPolicy { preference: LocalBrainPreference; windowBasis: AppleWindowBasis }

let revision = 0; const listeners = new Set<() => void>();
export const localBrainRevision = () => revision;
export const subscribeLocalBrain = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const loadLocalBrainPreference = (): LocalBrainPreference => 'automatic';

/** Apple answers by default: the owner chose Apple first, or Automatic on a build that reports Apple's window (macOS 27). */
export const appleFirstActive = (p: LocalBrainPolicy) => p.preference === 'apple-first' || (p.preference === 'automatic' && p.windowBasis === 'runtime-reported');

/** Automatic on a Mac that reports Apple's window (macOS 27): the typed decision runs with Apple's answer (D1). */
export const conversationRoutingActive = (p: LocalBrainPolicy) => p.preference === 'automatic' && p.windowBasis === 'runtime-reported';

/* v6.8.8 P1b (item 3): the routing-arrangement setting is removed. `prescreen` (the default since pickup-routing-cost on
   9ea94cd6) sent every turn a word-list pre-screen did not flag straight to Apple with no decision; the word lists are
   gone, and every unrecognised turn now takes the typed decision alongside the brain most likely to answer
   (brains/hybridBrain.ts). A saved 'locai:tai:routing-arrangement:v1' value is no longer read. */

/** v6.8.7.4 D1.1: after a turn Qwen answered, Qwen starts reading alongside the typed decision instead of after it
 *  (her words are held until it lands). On unless switched off; the switch exists for measurement (`onit-a`). */
const HEAD_START_KEY = 'locai:tai:qwen-head-start:v1';
export function loadQwenHeadStart(): boolean { try { return taiPrefGet(HEAD_START_KEY) !== 'off'; } catch { return true; } }
export function saveQwenHeadStart(on: boolean) { taiPrefSet(HEAD_START_KEY, on ? 'on' : 'off'); revision++; for (const fn of listeners) fn(); }


/** Who answers an ordinary turn by the owner's own setting (after LocAI's image, file and calendar rules).
 *  `null`: the typed route decides (Automatic, on every Mac since v6.8.7.3). */
export function localBrainChoice(p: LocalBrainPolicy, turn: { appleReady: boolean; ownerAskedQwen?: boolean }): { answer: 'apple' | 'qwen'; reason: string } | null {
  if (p.preference === 'qwen-first') return { answer: 'qwen', reason: `${seatedName()} first (your setting for TIA's local brain): ${seatedName()} answers.` };
  if (p.preference !== 'apple-first') return null;
  if (turn.ownerAskedQwen) return { answer: 'qwen', reason: `You asked for ${seatedName()} for this turn.` };
  if (!turn.appleReady) return { answer: 'qwen', reason: `Apple Intelligence is unavailable, so ${seatedName()} answered.` };
  return { answer: 'apple', reason: `Apple first (your setting): Apple Intelligence answers on this Mac; she hands a question up to ${seatedName()} when it needs more.` };
}

/** v6.9 s5 (Gate B2). Cause: this line still said that Mail and other private sources never go to Apple's private cloud, which his rule of
 *  11-24 changed (brains/cloudLane.ts SOURCE_CLOUD_PERMISSIONS: Apple's private cloud may read them; MacGPT may not). */
const PRIVATE_CLOUD_SEES = 'It may read your Mail and other private sources, as you decided for Apple only; MacGPT never sees them.';
/** v6.8.7.3 D1: the routing rule in force, in plain words (the Routing tab). */
export function routingRuleInWords(preference: LocalBrainPreference, cloud: { appleCloud: boolean; autoEscalate: boolean; zeroEgress?: boolean; unreadable?: string }): string {
  const cloudOn = cloud.appleCloud && !cloud.zeroEgress && !cloud.unreadable;
  const third = !cloudOn ? "Apple's private cloud is off, so nothing goes there."
    : cloud.autoEscalate ? `Apple's private cloud comes third: TIA reaches for it by herself when a question is too deep for this Mac or ${seatedName()}'s answer falls short, and whenever you say "think harder". ${PRIVATE_CLOUD_SEES}`
    : `Apple's private cloud is used only when you say "think harder". ${PRIVATE_CLOUD_SEES}`;
  const first = preference === 'qwen-first' ? `${seatedName()} answers every turn (your setting).`
    : preference === 'apple-first' ? `Apple Intelligence answers every ordinary turn (your setting) and hands a question up to ${seatedName()} when it needs more.`
    : `Apple Intelligence answers quick things: greetings, commands, quick facts, definitions, sums and short writing help. ${seatedName()} answers anything that needs explaining or reasoning, and music, technical, advice and planning questions. Your pins below still win.`;
  return `${first} ${third}`;
}
