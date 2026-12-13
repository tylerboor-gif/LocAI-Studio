// Types for music-library.mjs (v6.8.8.8 session 9, Y3; session 9A, C1 to C3).
export declare function musicLibraryKey(raw: string): string;
export declare const nameFold: (raw: string) => string;
export declare const NAME_FOLD_CASES: ReadonlyArray<readonly [string, string]>;
export declare const MUSIC_LIBRARY_KEY_CASES: ReadonlyArray<readonly [string, string]>;
export declare const libraryHasName: (names: readonly string[], name: string) => boolean;
export declare function libraryCanonical(names: readonly string[], name: string): string | null;
export declare const LIBRARY_ANY_OF_MAX: number;
export declare function libraryMatch(names: readonly string[], candidates: readonly string[]): { index: number; canonical: string } | null;
export declare const nearAllowance: (len: number) => number;
export declare function editDistance(a: string, b: string, cap?: number): number;
export declare function libraryNear(names: readonly string[], name: string): string | null;
