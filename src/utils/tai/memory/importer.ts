// ── memory/importer.ts (v6.8.5 M7) — the one-time copy of TAI-relevant memory out of the browser ──
// Reads (never writes) the browser's memory files that TAI's brains already shared: the owner's core and shared files
// and Qwen's own file (Qwen is TAI's local brain). Each entry becomes an "imported" memory in the launcher store,
// keyed by file and text, so running it again imports nothing twice and never brings back a deleted memory.
// The browser copy stays exactly as it was: the read-only rollback view.
import { CORE_MEMORY_FILE, PROVIDER_MEMORY_FILE, SHARED_MEMORY_FILE, listMemory, readMemory } from '../../memoryTool';
import { memoryImport } from './client';

export const IMPORT_SOURCES: readonly string[] = Object.freeze([CORE_MEMORY_FILE, SHARED_MEMORY_FILE, PROVIDER_MEMORY_FILE.Qwen]);

/** The browser files the import would read, with their sizes (the rollback view lists them). */
export async function browserMemorySources(): Promise<Array<{ path: string; chars: number }>> {
  const present = new Map((await listMemory(false)).map(f => [f.path, f.chars]));
  return IMPORT_SOURCES.filter(p => present.has(p)).map(p => ({ path: p, chars: present.get(p) ?? 0 }));
}

export async function importBrowserMemory(): Promise<{ imported: number; skipped: number; files: number }> {
  const sources = await browserMemorySources();
  const files = await Promise.all(sources.map(async s => ({ path: s.path, body: await readMemory(s.path) })));
  const r = await memoryImport(files.filter(f => f.body.trim()));
  return { ...r, files: files.length };
}
