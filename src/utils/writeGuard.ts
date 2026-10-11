// ── writeGuard.ts (v5.5.1) ───────────────────────────────────────────────────
// The exclusion list. An agent that can edit the thing that asks your permission
// is a different product, so these paths are READABLE and NEVER WRITABLE, and
// the check lives where the write happens (applyFileWrite), not in a prompt.
// Ten lines, written before any repo access exists, because it cannot be
// retrofitted once a crew is running.

const PROTECTED_BASENAMES = new Set([
  'toolApproval.ts', 'toolBridge.ts', 'writeGuard.ts', 'vite.config.ts',
]);
const PROTECTED_DIRS = ['server/', 'hub/', 'server\\', 'hub\\'];

/** Null when the write may proceed; otherwise the refusal the model should read. */
export function writeRefusal(path: string): string | null {
  const p = String(path ?? '').trim();
  const base = p.split(/[\\/]/).pop() ?? p;
  if (PROTECTED_BASENAMES.has(base)) {
    return `Refused: "${base}" is on the write exclusion list (approval and security code). It can be read, never written.`;
  }
  if (PROTECTED_DIRS.some(d => p.includes(d) || p.startsWith(d.replace(/[\\/]$/, '')))) {
    return `Refused: "${p}" is under a protected directory (server/ or hub/). Readable, never writable.`;
  }
  return null;
}
