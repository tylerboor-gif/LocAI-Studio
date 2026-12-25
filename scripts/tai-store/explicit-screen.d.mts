export const EXPLICIT_ONLY_CATEGORIES: readonly ['health', 'money', 'other-person', 'mail'];
export function explicitOnly(text: unknown): 'health' | 'money' | 'other-person' | 'mail' | null;
export function privateSourced(m: { sourceRefs?: readonly string[] | null } | null | undefined): boolean;
export const OWN_SOURCE_REF: 'paid-off:locaiCode';
export function ownSourced(m: { sourceRefs?: readonly string[] | null } | null | undefined): boolean;
export function noteEligible(m: { text: string; kind?: string; source?: string; category?: string | null; sourceRefs?: readonly string[]; deletedAt?: number; testRun?: boolean }): boolean;
