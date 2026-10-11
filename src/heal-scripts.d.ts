/**
 * v6.6.6 — the heal scripts are plain ESM outside the app's tsconfig root, but
 * bench identity must use the EXISTING manifest/fingerprint authority rather
 * than a second implementation. Describing the module here keeps the reuse and
 * keeps the type checker honest about what it returns.
 */
declare module '*/scripts/heal/manifest.mjs' {
  /** v6.6.6.5 Gate K — canonical UTF-16 code-unit path order. */
  export function canonicalPathCompare(a: string, b: string): number;
  /** v6.6.6.5 Gate K — (path, hash) entries in canonical order. */
  export function manifestFingerprintEntries(files: Record<string, { hash: string }>, keep?: (rel: string) => boolean): Array<[string, string]>;
  /** v6.6.6.9 reissue L1 — the ONE candidate-source filter shared by Test Bench and the packager. */
  export function isCandidateSource(rel: string): boolean;
  export function isQualificationOutputPath(rel: string): boolean;
  export interface WorkspaceManifest {
    files: Record<string, { hash: string; size: number }>;
    count: number;
  }
  export function buildManifest(root: string): WorkspaceManifest;
}
