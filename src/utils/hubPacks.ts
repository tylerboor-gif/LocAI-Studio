// ── hubPacks.ts (v6.8.7.5 Gate 6b) — a pack: the task-sized part of a code job's staged copy that leaves the Mac ──
//
// The launcher builds packs from the code map (scripts/heal/codeMap.mjs) and serves them on its heal/pack route.
// ONE format: `entries` are the files a Hub worker or a remote gate receives; `passagesOf` cuts the same entries into
// passages for a small model later. Nothing here sends anything anywhere; it reads the local launcher only.

export interface PackEntry { path: string; bytes: number; hash: string; purpose: string | null }
export interface PackFolder { path: string; entries: number; bytes: number; total: number; ticked: boolean; partial: boolean }
export interface Pack {
  schema: 1;
  kind: 'default' | 'task' | 'whole';
  touches: string[];
  tests: string[];
  entries: PackEntry[];
  files: number;
  /** files + LocAI's own check tools: what counts against the cap */
  count: number;
  bytes: number;
  cap: { maxEntries: number; maxTotalBytes: number };
  overCap: boolean;
  whole: { entries: number; bytes: number };
  folders: PackFolder[];
  excluded: string[];
}
export interface PackChoice { touches?: string[]; omit?: string[]; add?: string[] }
export interface PackView { ok: boolean; pack?: Pack; choice?: (PackChoice & { savedAt: number }) | null; error?: string; code?: string }

const nf = new Intl.NumberFormat('en-US');
export function formatPackBytes(n: number): string {
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} bytes`;
}
/** "1,852 of 2,000 entries · 21.6 MB" — the count against the cap and the size. */
export const packCountLine = (p: Pack) => `${nf.format(p.count)} of ${nf.format(p.cap.maxEntries)} entries · ${formatPackBytes(p.bytes)}`;
export const folderLabel = (f: PackFolder) => f.path || 'Top-level files';
export const packKindLine = (p: Pack) => p.kind === 'task' ? `Chosen for this task: ${p.touches.join(', ')}`
  : p.kind === 'default' ? 'The whole copy is over the limit, so the probe kit and TAI native folders stay on this Mac unless the task needs them.'
  : 'The whole copy fits, so all of it is sent.';

/** The files a Hub worker gets: the pack's paths. */
export const workerFilesOf = (p: Pack) => p.entries.map(e => e.path);

/** The same pack as passages for a small model: each file cut into line ranges, labelled with its path and purpose. */
export interface PackPassage { path: string; purpose: string | null; from: number; to: number; text: string }
export function passagesOf(p: Pack, read: (path: string) => string | null, lines = 60): PackPassage[] {
  const out: PackPassage[] = [];
  for (const e of p.entries) {
    const text = read(e.path);
    if (text == null) continue;
    const all = text.split('\n');
    for (let s = 0; s < all.length; s += lines) out.push({ path: e.path, purpose: e.purpose, from: s + 1, to: Math.min(all.length, s + lines), text: all.slice(s, s + lines).join('\n') });
  }
  return out;
}

/** Ty's tick on a folder row becomes the choice the launcher saves (it only narrows what is sent). */
export function toggleFolder(choice: PackChoice | null | undefined, folder: string, on: boolean): PackChoice {
  const omit = new Set(choice?.omit ?? []), add = new Set(choice?.add ?? []);
  if (on) { omit.delete(folder); add.add(folder); } else { add.delete(folder); omit.add(folder); }
  return { touches: choice?.touches ?? [], omit: [...omit].sort(), add: [...add].sort() };
}

const URL = '/launcher/heal/pack';
async function call(init: RequestInit | undefined, jobId: string): Promise<PackView> {
  try {
    const res = await fetch(init ? URL : `${URL}?jobId=${encodeURIComponent(jobId)}`, init);
    const body = await res.json().catch(() => ({})) as PackView;
    return res.ok ? body : { ...body, ok: false, error: String(body.error ?? `HTTP ${res.status}`) };
  } catch (e) {
    return { ok: false, error: `The local launcher is not reachable. ${e instanceof Error ? e.message : ''}`.trim() };
  }
}
export const loadPack = (jobId: string) => call(undefined, jobId);
export const savePackChoice = (jobId: string, choice: PackChoice) =>
  call({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jobId, ...choice }) }, jobId);
