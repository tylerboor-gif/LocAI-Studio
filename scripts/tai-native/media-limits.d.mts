// Types for media-limits.mjs (v6.8.8.8 session 8, Gate X1).
export declare const MEDIA_SCRIPT_LIMITS: Readonly<{ appleEventTimeoutSeconds: number; deadlineMs: number; killGraceMs: number }>;
export declare const MEDIA_PLAY_PAGE_DEADLINE_MS: number;
// s10Z (F4): the bound on starting a media app that was not running at the call.
export declare const MEDIA_LAUNCH_LIMITS: Readonly<{ appleEventTimeoutSeconds: number; deadlineMs: number }>;
export const MEDIA_PLAYING_WAIT: Readonly<{ usualSeconds: number; afterLaunchSeconds: number; everySeconds: number }>;
