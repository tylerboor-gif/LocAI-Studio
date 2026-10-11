const downloaded = new Set<string>();
/** Claim an output identity, never a prompt or a shared PNG header. */
export function claimAutoDownload(id: string): boolean {
  if (!id || downloaded.has(id)) return false;
  const key = `locai-result-auto:${id}`;
  try { if (sessionStorage.getItem(key)) { downloaded.add(id); return false; } sessionStorage.setItem(key, '1'); } catch { /* memory fallback */ }
  downloaded.add(id); return true;
}
