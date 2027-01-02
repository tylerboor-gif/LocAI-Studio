export interface ObservedControl {
  ref: string; role: string; name: string; tag: string; enabled: boolean; excluded: boolean;
  /** v6.9 s6: what he sees on it and what it is labeled for screen readers, where the two differ; `name` then says both. */ visibleName?: string; ariaLabel?: string;
  inputType?: string; autocomplete?: string; submit?: boolean; targetOrigin?: string | null;
  form?: { method: string; sensitive: boolean; onlyTextInputs: boolean; actionOrigin: string | null } | null;
  /** v6.8.8.6 session 6: the row or card a button sits in (its heading or first words), the field's placeholder, a select's options. */
  context?: string; placeholder?: string; options?: string[]; value?: string;
}
export type ActKind = 'press' | 'type' | 'select' | 'scroll';
export type Tier = 'read' | 'interact' | 'commit';
export interface TierDecision { tier: Tier; rules: string[] }
export const COMMIT_REFUSAL: string;
export const COMMIT_WORDS: readonly string[];
export function isExcludedField(c: Pick<ObservedControl, 'tag' | 'inputType' | 'autocomplete' | 'excluded'>): boolean;
export function classifyStep(c: ObservedControl, kind: ActKind): TierDecision;
/** v6.9 s5: a button whose name was cut off at 80 characters: his to press. */
export function nameCut(c: Partial<ObservedControl> | null | undefined): boolean;
export function takesPayment(c: Partial<ObservedControl> | null | undefined): boolean;
export const PAYMENT_WORDS: readonly string[];
export function nativeRefusal(c: ObservedControl, kind: ActKind, hostTier: string): { error: string; rules: string[] } | null;
