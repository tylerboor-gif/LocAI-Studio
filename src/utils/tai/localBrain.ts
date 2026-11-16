// ── localBrain.ts (v6.8.7 decision 4, replaced by v6.8.7.3 D1) — TAI's local brain preference ──
// Automatic (v6.8.7.3 D1): Apple answers quick things, Qwen anything that needs explaining or reasoning and the
// specialist topics, decided by the typed route (router/router.ts) on every Mac; on macOS 27 it runs alongside Apple's
// answer or after LocAI's pre-screen (router/conversation.ts, hybridBrain.ts). Apple first and Qwen first are the
// owner's own choices and still win: Apple first sends every ordinary turn to Apple (he can still hand a question up),
// Qwen first sends every turn to Qwen. Qwen also answers a turn that carries an image, a packed request over Apple's
// window, or when Apple is unavailable or fails — always stated on the reply's route receipt.
// This is a routing preference only: it grants no tool, egress or execution authority.
import { taiPrefGet, taiPrefSet } from './prefsStore';
export const LOCAL_BRAIN_OPTIONS = [
  { value: 'automatic', label: 'Automatic' }, { value: 'apple-first', label: 'Apple first' }, { value: 'qwen-first', label: 'Qwen first' },
] as const;
export type LocalBrainPreference = typeof LOCAL_BRAIN_OPTIONS[number]['value'];
export type AppleWindowBasis = 'runtime-reported' | 'fallback';
export interface LocalBrainPolicy { preference: LocalBrainPreference; windowBasis: AppleWindowBasis }

const KEY = 'locai:tai:local-brain:v1';
let revision = 0; const listeners = new Set<() => void>();
export const localBrainRevision = () => revision;
export const subscribeLocalBrain = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
const valid = (v: unknown): v is LocalBrainPreference => LOCAL_BRAIN_OPTIONS.some(o => o.value === v);
export function loadLocalBrainPreference(): LocalBrainPreference {
  try { const v = taiPrefGet(KEY); return valid(v) ? v : 'automatic'; } catch { return 'automatic'; }
}
export function saveLocalBrainPreference(value: LocalBrainPreference) {
  if (!valid(value)) throw new Error('Choose Automatic, Apple first or Qwen first.');
  taiPrefSet(KEY, value); revision++; for (const fn of listeners) fn();
}

/** Apple answers by default: the owner chose Apple first, or Automatic on a build that reports Apple's window (macOS 27). */
export const appleFirstActive = (p: LocalBrainPolicy) => p.preference === 'apple-first' || (p.preference === 'automatic' && p.windowBasis === 'runtime-reported');

/** Automatic on a Mac that reports Apple's window (macOS 27): the typed decision runs with Apple's answer (D1). */
export const conversationRoutingActive = (p: LocalBrainPolicy) => p.preference === 'automatic' && p.windowBasis === 'runtime-reported';

/** v6.8.7.3 D1: how the typed decision is taken on macOS 27 (router/conversation.ts). The plan's rule: parallel unless
 *  the owner's Mac measures it costing a light turn more than 150 ms. It did (pickup-routing-cost on 9ea94cd6: a light
 *  turn's first words went from 434 ms alone to 1,173 ms, +739 ms; the decision itself took 1,134 ms, so the 600 ms
 *  hold always ran out). Pre-screen ships as the default: only flagged turns are decided, light turns go straight to
 *  Apple. `parallel` stays selectable for measurement. */
const ARRANGEMENT_KEY = 'locai:tai:routing-arrangement:v1';
export function loadRoutingArrangement(): 'parallel' | 'prescreen' {
  try { return taiPrefGet(ARRANGEMENT_KEY) === 'parallel' ? 'parallel' : 'prescreen'; } catch { return 'prescreen'; }
}
export function saveRoutingArrangement(value: 'parallel' | 'prescreen') {
  if (value !== 'parallel' && value !== 'prescreen') throw new Error('Choose parallel or prescreen.');
  taiPrefSet(ARRANGEMENT_KEY, value); revision++; for (const fn of listeners) fn();
}

/** v6.8.7.4 D1.1: on a turn the pre-screen flags, Qwen starts reading alongside the typed decision instead of after it
 *  (his words are held until it lands). On unless switched off; the switch exists for measurement (`onit-a`). */
const HEAD_START_KEY = 'locai:tai:qwen-head-start:v1';
export function loadQwenHeadStart(): boolean { try { return taiPrefGet(HEAD_START_KEY) !== 'off'; } catch { return true; } }
export function saveQwenHeadStart(on: boolean) { taiPrefSet(HEAD_START_KEY, on ? 'on' : 'off'); revision++; for (const fn of listeners) fn(); }

/** v6.8.7.4 D1.1 (planner, 2026-11-16; measurement only): the next follow-up also takes the typed decision alongside
 *  Qwen, unused, so `onit-a` can report what it costs Qwen's first words and whether it would arrive before them.
 *  Armed by the speed check for one turn; routing never reads the result. */
let shadowArmed = false;
export function armFollowUpShadow(): void { shadowArmed = true; }
export function takeFollowUpShadow(): boolean { const on = shadowArmed; shadowArmed = false; return on; }

/** Who answers an ordinary turn by the owner's own setting (after LocAI's image, file and calendar rules).
 *  `null`: the typed route decides (Automatic, on every Mac since v6.8.7.3). */
export function localBrainChoice(p: LocalBrainPolicy, turn: { appleReady: boolean; ownerAskedQwen?: boolean }): { answer: 'apple' | 'qwen'; reason: string } | null {
  if (p.preference === 'qwen-first') return { answer: 'qwen', reason: "Qwen first (your setting for TAI's local brain): Qwen answers." };
  if (p.preference !== 'apple-first') return null;
  if (turn.ownerAskedQwen) return { answer: 'qwen', reason: 'You asked for Qwen for this turn.' };
  if (!turn.appleReady) return { answer: 'qwen', reason: 'Apple Intelligence is unavailable, so Qwen answered.' };
  return { answer: 'apple', reason: 'Apple first (your setting): Apple Intelligence answers on this Mac; he hands a question up to Qwen when it needs more.' };
}

/** v6.8.7.3 D1: the routing rule in force, in plain words (the Routing tab). */
export function routingRuleInWords(preference: LocalBrainPreference, cloud: { appleCloud: boolean; autoEscalate: boolean; zeroEgress?: boolean; unreadable?: string }): string {
  const cloudOn = cloud.appleCloud && !cloud.zeroEgress && !cloud.unreadable;
  const third = !cloudOn ? "Apple's private cloud is off, so nothing goes there."
    : cloud.autoEscalate ? "Apple's private cloud comes third: TAI reaches for it by himself when a question is too deep for this Mac or Qwen's answer falls short, and whenever you say \"think harder\". Mail and other private sources never go."
    : "Apple's private cloud is used only when you say \"think harder\".";
  const first = preference === 'qwen-first' ? 'Qwen answers every turn (your setting).'
    : preference === 'apple-first' ? 'Apple Intelligence answers every ordinary turn (your setting) and hands a question up to Qwen when it needs more.'
    : 'Apple Intelligence answers quick things: greetings, commands, quick facts, definitions, sums and short writing help. Qwen answers anything that needs explaining or reasoning, and music, technical, advice and planning questions. Your pins below still win.';
  return `${first} ${third}`;
}
