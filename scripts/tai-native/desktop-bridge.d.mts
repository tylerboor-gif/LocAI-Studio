// Types for desktop-bridge.mjs (v6.8.8.10 session 2, Gate A).
export declare const DESKTOP_BRIDGE_OPS: readonly ['finderSelection', 'browserTab', 'clipboard'];
export declare const DESKTOP_CONSENT_OF: Readonly<{ finderSelection: 'desktop-finder'; browserTab: 'desktop-browser'; clipboard: 'desktop-clipboard' }>;
export declare const DESKTOP_FINDER_MAX_ITEMS: number;
export declare const DESKTOP_CLIPBOARD_MAX_CHARS: number;
export declare const DESKTOP_SCRIPT_DEADLINE_MS: number;
export declare const DESKTOP_PAGE_DEADLINE_MS: number;
export declare const DESKTOP_NAME_MAX_CHARS: number;
export declare const DESKTOP_BROWSERS: Readonly<Record<string, string>>;
export declare const DESKTOP_SECRET_PATTERNS: readonly RegExp[];
export declare function desktopClipboardRefusal(text: unknown): 'card-number' | 'one-time-code' | 'secret' | null;
export declare function desktopWebUrl(url: unknown): string | null;
export declare function desktopLine(s: unknown): string;
