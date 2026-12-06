export function memoryWords(s: unknown): string[];
export const USE_MIN_SHARED: number;
export const USE_MIN_SHARE: number;
export function replyUsed(reply: string | Set<string> | null | undefined, memoryText: string | null | undefined): boolean;
export function usedItems<T extends { text: string }>(reply: string | null | undefined, items: readonly T[]): T[];
export function correctionTarget<T extends { text: string }>(words: string, items: readonly T[]): T | null;
