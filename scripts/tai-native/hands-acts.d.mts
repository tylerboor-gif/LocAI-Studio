// Types for hands-acts.mjs (v6.8.8.8 session 9, Gates H1 and H2; session 9A, B5 and B7; session 10, H2 to H4).
export type HandsAct = 'read' | 'open' | 'type' | 'press' | 'send' | 'delete' | 'buy';
export declare const HANDS_ACT_CONSENT: Readonly<Record<HandsAct, 'when-asked' | 'pill' | 'card' | 'not-offered'>>;
export declare const HANDS_TYPING_DEFAULT: 'ask';
export declare const HANDS_PRESSING_DEFAULT: 'ask';
export type HandsControlKind = 'pay' | 'send' | 'delete';
export declare const HANDS_CONTROL_SAFETY: Readonly<Record<HandsControlKind, readonly string[]>>;
export declare const HANDS_CONTROL_KINDS: readonly HandsControlKind[];
export declare const HANDS_PRESS_NAMES_MAX: number;
export declare const HANDS_READ_CONTROLS_MAX: number;
export declare const HANDS_PATH_SEPARATOR: RegExp;
export declare function handsControlWords(name: string): string[];
export declare function handsControlCategory(name: string): HandsControlKind | null;
/** v6.8.8.10 s1 (Gate B): the kinds his own pill may free. */
export declare const HANDS_RELAXABLE: readonly ['send', 'delete'];
export declare function handsRelaxedKinds(relaxed: readonly string[] | { send?: 'ask' | 'free'; delete?: 'ask' | 'free' } | null | undefined): Array<'send' | 'delete'>;
export declare function handsPressConsent(category: HandsControlKind | null, pressing?: 'ask' | 'free', windowSensitive?: boolean, relaxed?: readonly string[] | { send?: 'ask' | 'free'; delete?: 'ask' | 'free' }): 'refused' | 'not-offered' | 'card' | 'ask' | 'free';
export declare const HANDS_TYPE_STEP_MAX_CHARS: number;
export declare const HANDS_READ_MAX_CHARS: number;
export declare const HANDS_NEVER_TOUCH_SEEDS: ReadonlyArray<Readonly<{ bundleId: string; name: string }>>;
export declare const HANDS_SENSITIVE_NAMES: readonly string[];
export declare function handsActConsent(act: HandsAct, pill?: 'ask' | 'free'): 'done' | 'ask' | 'free' | 'card' | 'not-offered';
export declare function handsNeverTouch(bundleId: string, added?: readonly string[], pausedSeeds?: readonly string[]): boolean;
export declare function handsReadBackFold(text: string): string;
export declare function handsReadBackHolds(before: string, after: string, text: string): boolean;
export declare function handsSensitiveIdentity(identity: string): boolean;
export declare function handsTypingRefusal(text: string): 'empty' | 'card-number' | 'one-time-code' | null;
export declare function handsTypeSteps(text: string, max?: number): string[];
// s10Z (F2): a place she may put the cursor herself, and her line when there is more than one.
export declare const HANDS_TYPING_PLACE_ROLES: readonly string[];
export declare const HANDS_TYPING_PLACE_SUBROLES_LEFT_OUT: readonly string[];
export declare function handsTypingPlace(field?: { role?: string; subrole?: string; identity?: string; enabled?: boolean; insertable?: boolean }): boolean;
export declare const HANDS_TYPING_PLACES_MAX: number;
export declare function handsPlacesLine(count: number, app: string): string;
/** v6.8.8.9 s5 (H1) */
export const HANDS_READY_CODES: readonly string[];
export function handsNotReadyLine(why: string, name: string): string;
/** v6.8.8.9 s6 (H2): the readiness codes handed back to the brain for one more round. */
export const HANDS_CURABLE_CODES: readonly string[];
export function handsCureClause(code: string, app: string | null | undefined): string;
