/** Exact root-relative resolution shared by verification and viewer. */
export function canonicalizeLocalRef(raw: string): { ok: true; name: string } | { ok: false; reason: string } {
  const value = (raw || '').trim().split(/[?#]/)[0].replace(/\\/g, '/');
  if (!value || (value.includes('%') || [...value].some(char => char.codePointAt(0)! < 32)) || /^[a-z][a-z\d+.-]*:/i.test(value) || value.startsWith('/')) return { ok: false, reason: 'not-local' };
  const parts = value.split('/').filter(p => p && p !== '.');
  if (parts.includes('..')) return { ok: false, reason: 'traversal' };
  return parts.length ? { ok: true, name: parts.join('/') } : { ok: false, reason: 'empty' };
}
export function resolveLocalRef(raw: string, entry = ''): string | undefined {
  const ref = canonicalizeLocalRef(raw); if (!ref.ok) return;
  const parent = entry.split('/').slice(0, -1).join('/');
  return parent ? `${parent}/${ref.name}` : ref.name;
}
export function findLocalFile<T extends { name: string }>(files: T[], raw: string, entry = ''): T | undefined {
  const name = resolveLocalRef(raw, entry);
  return name ? files.find(f => { const c = canonicalizeLocalRef(f.name); return c.ok && c.name === name; }) : undefined;
}
export function localRefAliases(name: string): string[] { const c = canonicalizeLocalRef(name); return c.ok ? [c.name, `./${c.name}`] : []; }
export function sameLocalFile(a: string, b: string): boolean { const x = canonicalizeLocalRef(a), y = canonicalizeLocalRef(b); return x.ok && y.ok && x.name === y.name; }
