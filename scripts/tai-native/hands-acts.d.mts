// Types for hands-acts.mjs (v6.8.8.8 session 9, Gates H1 and H2; session 9A, B5 and B7).
export type HandsAct = 'read' | 'open' | 'type' | 'send' | 'delete' | 'buy';
export declare const HANDS_ACT_CONSENT: Readonly<Record<HandsAct, 'when-asked' | 'pill' | 'not-offered'>>;
export declare const HANDS_TYPING_DEFAULT: 'ask';
export declare const HANDS_TYPE_STEP_MAX_CHARS: number;
export declare const HANDS_READ_MAX_CHARS: number;
export declare const HANDS_NEVER_TOUCH_SEEDS: ReadonlyArray<Readonly<{ bundleId: string; name: string }>>;
export declare const HANDS_SENSITIVE_NAMES: readonly string[];
export declare function handsActConsent(act: HandsAct, typing?: 'ask' | 'free'): 'done' | 'ask' | 'free' | 'not-offered';
export declare function handsNeverTouch(bundleId: string, added?: readonly string[], pausedSeeds?: readonly string[]): boolean;
export declare function handsReadBackFold(text: string): string;
export declare function handsReadBackHolds(before: string, after: string, text: string): boolean;
export declare function handsSensitiveIdentity(identity: string): boolean;
export declare function handsTypingRefusal(text: string): 'empty' | 'card-number' | 'one-time-code' | null;
export declare function handsTypeSteps(text: string, max?: number): string[];
