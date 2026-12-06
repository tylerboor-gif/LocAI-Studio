export interface ObservedControl {
  ref: string; role: string; name: string; tag: string; enabled: boolean; excluded: boolean;
  inputType?: string; autocomplete?: string; submit?: boolean; targetOrigin?: string | null;
  form?: { method: string; sensitive: boolean; onlyTextInputs: boolean; actionOrigin: string | null } | null;
}
export type ActKind = 'press' | 'type' | 'select' | 'scroll';
export type Tier = 'read' | 'interact' | 'commit';
export interface TierDecision { tier: Tier; rules: string[] }
export const COMMIT_REFUSAL: string;
export const COMMIT_WORDS: readonly string[];
export function isExcludedField(c: Pick<ObservedControl, 'tag' | 'inputType' | 'autocomplete' | 'excluded'>): boolean;
export function classifyStep(c: ObservedControl, kind: ActKind): TierDecision;
export function takesPayment(c: Partial<ObservedControl> | null | undefined): boolean;
