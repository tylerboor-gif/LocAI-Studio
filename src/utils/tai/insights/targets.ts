// ── insights/targets.ts (v6.8.7.4 D0) — what "fast" is measured against ──
// PROVISIONAL: these are the build plan's starting figures. Ty and the planner set the real ones at Checkpoint 0 from the
// `onit-0` numbers; until then the Health card says "provisional" beside each.
export const SPEED_TARGETS = Object.freeze({
  provisional: true,
  /** End of speech to TAI's first sound, median, for an ordinary turn. */
  firstSoundMedianMs: 2500,
  /** The share of replies that are never heard. */
  unheardShare: 0.10,
  /** What a turn waits for before LocAI decides who answers: the worst tenth. */
  beforeRoutingWorstTenthMs: 500,
  /** Qwen reading its prompt, from the second turn of a conversation. */
  qwenPromptReadMs: 1500,
});
/** The plain names of the reasons a reply was not heard (telemetry/types.ts UnheardReason). */
export const UNHEARD_WORDS: Record<string, string> = {
  'owner-stop': 'you pressed Stop', 'talked-over': 'you talked over him', replaced: 'a newer turn replaced it', 'desk-event': 'the Desk Lab handed him something',
  error: 'something failed', 'conversation-ended': 'the conversation ended', unknown: 'stopped, cause not known', 'not-recorded': 'recorded before reasons were kept',
};
/** The plain names of the waits a turn records (telemetry/turnTimings.ts). An unlisted name is shown as it is. */
export const WAIT_WORDS: Record<string, string> = {
  'end-of-speech-delay': 'Being sure you had finished', 'provisional-settle': 'Waiting for your last words to settle', 'wake-acknowledgment': 'Saying “What’s up?” first',
  'previous-reply-settle': 'Stopping the previous reply', 'memory-recall': 'Recalling memories', 'automation-notices': 'Checking automation notices', 'kept-objects': 'Checking kept objects',
  'calendar-check': 'Checking calendar access', 'calendar-read': 'Reading the calendar', 'desk-decision': 'Deciding whether to look at the desk', 'desk-look': 'Looking at the desk (whole look)',
  'desk-picture': 'Taking the desk picture', 'desk-picture-read': 'Reading the picture', 'vision-readiness': 'Checking he can see', 'look-hold': 'Handing the picture to the model',
  'look-confirm': 'Arming the look', 'look-activity': 'Writing the look to Activity', 'look-capture': 'Capturing a look', 'routing-decision': 'Deciding who answers',
  'web-lookup': 'Looking it up on the web', 'web-follow-up': 'Answering from pages already read', 'private-cloud': 'Asking Apple’s private cloud', senses: 'Reading senses for Qwen',
  'hands-context': 'Reading the current task', 'previous-request-settle': 'Waiting for Qwen’s previous request to close', 'apple-session-open': 'Opening Apple’s model',
};
