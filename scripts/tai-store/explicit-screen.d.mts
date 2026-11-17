export const EXPLICIT_ONLY_CATEGORIES: readonly ['health', 'money', 'other-person', 'mail'];
export function explicitOnly(text: unknown): 'health' | 'money' | 'other-person' | 'mail' | null;
