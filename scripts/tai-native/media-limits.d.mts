// Types for media-limits.mjs (v6.8.8.8 session 8, Gate X1).
export declare const MEDIA_SCRIPT_LIMITS: Readonly<{ appleEventTimeoutSeconds: number; deadlineMs: number; killGraceMs: number }>;
export declare const MEDIA_PLAY_PAGE_DEADLINE_MS: number;
// s10Z (F4): the bound on starting a media app that was not running at the call.
export declare const MEDIA_LAUNCH_LIMITS: Readonly<{ appleEventTimeoutSeconds: number; deadlineMs: number }>;
export const MEDIA_PLAYING_WAIT: Readonly<{ usualSeconds: number; afterLaunchSeconds: number; everySeconds: number }>;
// v6.8.8.13 s1 (A3): the budget while macOS may be asking him, and the page's deadlines over it.
export declare const MEDIA_FIRST_GRANT_LIMITS: Readonly<{ appleEventTimeoutSeconds: number; deadlineMs: number }>;
export declare const MEDIA_APP_BUNDLES: Readonly<{ music: string; tv: string; spotify: string }>;
export declare function mediaBudget(app: 'music' | 'tv' | 'spotify', confirmed: Iterable<string>, launch?: boolean): { first: boolean; eventSeconds: number; deadlineMs: number };
export declare function mediaPendingLine(name: string): string;
export declare const MEDIA_CONTROL_PAGE_DEADLINE_MS: number;
export declare const MEDIA_STATE_PAGE_DEADLINE_MS: number;
