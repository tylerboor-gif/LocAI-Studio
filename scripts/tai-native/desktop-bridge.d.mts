// Types for desktop-bridge.mjs (v6.8.8.10 session 2, Gate A).
export declare const DESKTOP_BRIDGE_OPS: readonly ['finderSelection', 'browserTab', 'clipboard'];
export declare const DESKTOP_CONSENT_OF: Readonly<{ finderSelection: 'desktop-finder'; browserTab: 'desktop-browser'; clipboard: 'desktop-clipboard' }>;
export declare const DESKTOP_FINDER_MAX_ITEMS: number;
export declare const DESKTOP_CLIPBOARD_MAX_CHARS: number;
export declare const DESKTOP_SCRIPT_DEADLINE_MS: number;
export declare const DESKTOP_PAGE_DEADLINE_MS: number;
export declare const DESKTOP_EVENT_TIMEOUT_S: number;
export declare const DESKTOP_FIRST_GRANT_EVENT_TIMEOUT_S: number;
export declare const DESKTOP_FIRST_GRANT_SCRIPT_DEADLINE_MS: number;
export declare const DESKTOP_FIRST_GRANT_PAGE_DEADLINE_MS: number;
export declare const DESKTOP_FINDER_ID: string;
export declare function desktopReadBudget(app: string, confirmed: Iterable<string>, firstGrant?: boolean): { first: boolean; eventSeconds: number; deadlineMs: number };
export declare function desktopConfirmedAfter(confirmed: Iterable<string>, app: string, o?: { answered?: boolean; errorNumber?: number | null }): string[];
export declare const DESKTOP_NAME_MAX_CHARS: number;
export declare const DESKTOP_BROWSERS: Readonly<Record<string, string>>;
export declare const DESKTOP_SECRET_PATTERNS: readonly RegExp[];
export declare function desktopClipboardRefusal(text: unknown): 'card-number' | 'one-time-code' | 'secret' | null;
export declare function desktopWebUrl(url: unknown): string | null;
export declare function desktopLine(s: unknown): string;
// v6.8.8.13 s1 (A2): LocAI's own page is never the tab he means.
export declare const DESKTOP_WINDOWS_MAX: number;
export declare const DESKTOP_OWN_TAB_REASON: 'locai-tab';
export declare function desktopIsOwnTab(url: unknown, port?: string): boolean;
// v6.9 S1 (A2): the page behind it, or beside it.
export declare const DESKTOP_TABS_EACH_SIDE: number;
export type DesktopFound = 'next-window' | 'other-tab' | 'minimized-window';
export declare const DESKTOP_FOUND: readonly DesktopFound[];
export declare function desktopFindPage(lines: unknown, port?: string): { url: string; title: string; reason: DesktopFound; others: number } | null;
