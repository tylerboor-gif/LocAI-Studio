// ── insights/targets.ts (v6.8.7.4) — what "fast" is measured against ──
// Set by Ty and the planner at Checkpoint 0 (2026-11-16) from the `onit-0` numbers. The figures live in one file,
// scripts/probe/onit-targets.json, which the `onit-a` probes and the telemetry store read too, so Health and the receipt
// judge against the same numbers. Each time is compared as a median.
import file from '../../../../scripts/probe/onit-targets.json';

export const SPEED_TARGETS = Object.freeze({
  /** A light turn (LocAI's own rule sent it straight to Apple): end of speech to the first sound. */
  lightFirstSoundMs: file.targets.lightFirstSoundMs,
  /** A thinking turn: the acknowledgment (or the answer, if it came first) by this… */
  thinkingAckMs: file.targets.thinkingAckMs,
  /** …and the answer's first sound by this. */
  thinkingAnswerMs: file.targets.thinkingAnswerMs,
  /** A follow-up: end of speech to the first sound. */
  followUpFirstSoundMs: file.targets.followUpFirstSoundMs,
  /** Light turns that waited on the routing decision: none. */
  lightRoutingWaits: file.targets.lightRoutingWaits,
  /** Qwen reading its prompt. */
  qwenPromptReadMs: file.targets.qwenPromptReadMs,
  /** Being sure Ty had finished, when what he said was a complete request: under this. */
  finishCompleteMs: file.targets.finishCompleteMs,
  /** A desk look: acknowledgment by this, answer by `deskAnswerMs`. */
  deskAckMs: file.targets.deskAckMs,
  deskAnswerMs: file.targets.deskAnswerMs,
  /** The share of replies that are never heard: under this. */
  unheardShare: file.targets.unheardShare,
});

/** The plain names of the reasons a reply was not heard (telemetry/types.ts UnheardReason, and Gate 1's two). */
export const UNHEARD_WORDS: Record<string, string> = {
  'owner-stop': 'you pressed Stop', 'talked-over': 'you talked over her', replaced: 'a newer turn replaced it', 'desk-event': 'the Desk Lab handed her something',
  error: 'something failed', 'conversation-ended': 'the conversation ended', unknown: 'stopped, cause not known', 'not-recorded': 'recorded before reasons were kept',
  'replaced-before-sound': 'a newer turn replaced it before she said anything', 'new-look': 'a new look replaced it', 'late-revision': 'your last words changed after she had started',
};
/** The plain names of the waits a turn records (telemetry/turnTimings.ts). An unlisted name is shown as it is. */
export const WAIT_WORDS: Record<string, string> = {
  'end-of-speech-delay': 'Being sure you had finished', 'provisional-settle': 'Waiting for your last words to settle', 'wake-acknowledgment': 'Saying “What’s up?” first',
  'previous-reply-settle': 'Stopping the previous reply', 'memory-recall': 'Recalling memories', 'automation-notices': 'Checking automation notices', 'kept-objects': 'Checking kept objects',
  'calendar-check': 'Checking calendar access', 'calendar-read': 'Reading the calendar', 'desk-decision': 'Deciding whether to look at the desk', 'desk-look': 'Looking at the desk (whole look)',
  'desk-picture': 'Taking the desk picture', 'desk-picture-read': 'Reading the picture', 'vision-readiness': 'Checking she can see', 'look-hold': 'Handing the picture to the model',
  'look-confirm': 'Arming the look', 'look-activity': 'Writing the look to Activity', 'look-capture': 'Capturing a look', 'routing-decision': 'Deciding who answers',
  'web-lookup': 'Looking it up on the web', 'web-follow-up': 'Answering from pages already read', 'private-cloud': 'Asking Apple’s private cloud', senses: 'Reading senses for Qwen',
  'hands-context': 'Reading the current task', 'previous-request-settle': 'Waiting for Qwen’s previous request to close', 'apple-session-open': 'Opening Apple’s model',
};

/** One line of the card per target: its plain name, which measure it reads, and how its target is said. */
export interface TargetRow { key: keyof import('../telemetry/client').FeelsFastMeasures | 'unheard'; label: string; target: string }
const s = (ms: number) => `${(ms / 1000).toFixed(ms % 1000 ? 1 : 0)} s`;
export const TARGET_ROWS: readonly TargetRow[] = [
  { key: 'lightFirstSound', label: 'Quick question, first sound', target: `within ${s(SPEED_TARGETS.lightFirstSoundMs)}` },
  { key: 'thinkingAck', label: 'Harder question, first sound', target: `within ${s(SPEED_TARGETS.thinkingAckMs)}` },
  { key: 'thinkingAnswer', label: 'Harder question, the answer', target: `within ${s(SPEED_TARGETS.thinkingAnswerMs)}` },
  { key: 'followUpFirstSound', label: 'Follow-up, first sound', target: `within ${s(SPEED_TARGETS.followUpFirstSoundMs)}` },
  { key: 'lightRoutingWaits', label: 'Quick questions held up deciding who answers', target: 'none' },
  { key: 'qwenPromptRead', label: 'Qwen reading the conversation', target: `within ${s(SPEED_TARGETS.qwenPromptReadMs)}` },
  { key: 'finishComplete', label: 'Knowing you had finished a full sentence', target: `under ${s(SPEED_TARGETS.finishCompleteMs)}` },
  { key: 'deskAck', label: 'Desk look, first sound', target: `within ${s(SPEED_TARGETS.deskAckMs)}` },
  { key: 'deskAnswer', label: 'Desk look, the answer', target: `within ${s(SPEED_TARGETS.deskAnswerMs)}` },
  { key: 'unheard', label: 'Replies never heard', target: `under ${Math.round(SPEED_TARGETS.unheardShare * 100)}%` },
];
