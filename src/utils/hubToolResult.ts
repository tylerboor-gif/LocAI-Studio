// ── hubToolResult.ts (v6.8.7.5 Gate 7 corrective 2) — every file-tool result has a size, a cap and a record ──
//
// Cause this answers (Ty's Mac, a ticket job on a staged copy of 4,831 files): the Lead's file tools returned whatever
// the launcher gave them. A listing with no folder came back as up to 4,000 "path (N B)" lines (about 193,000
// characters), and a read with no range came back as the whole file, up to 2,000,000 bytes. One planning round carried
// about 186,000 tokens of tool results, and every later call resent it. Nothing recorded which tool it was: tool calls
// were logged on a task, and a planning turn has no task.
//
// So, in ONE place for every role (hub.ts calls `shapeToolCall` before a tool runs and `finishToolResult` after):
//   · a result over TOOL_RESULT_CAP_CHARS is cut at a line end, says so, and says how to ask for a range;
//   · a listing of a large tree returns the folder level first, not every file;
//   · a planning turn reads ranges: a read with no range gets the first PLANNING_READ_LINES lines;
//   · every call is recorded with its name, an argument summary and the size of its result.
// No import of hub.ts at runtime.

/** The cap on any one file-tool result, in characters (about 6,000 tokens). */
export const TOOL_RESULT_CAP_CHARS = 24_000;
/** A listing with more files than this is shown as folders with counts. */
export const LISTING_FLAT_MAX = 200;
/** In a planning turn, a read with no range returns this many lines. */
export const PLANNING_READ_LINES = 200;
/** The most lines one read may return in any turn when a range is asked for. */
export const READ_RANGE_MAX_LINES = 400;
/** Characters per token used for every size shown to the owner. Deliberately low, so a size is not understated. */
export const CHARS_PER_TOKEN = 3.5;
export const tokensOf = (chars: number): number => Math.ceil(Math.max(0, chars) / CHARS_PER_TOKEN);

export interface ToolCallRecord { at: number; name: string; detail: string; ok: boolean; /** characters of the result as the tool returned it */ chars: number; /** about how many tokens the model received */ tokens: number; cut: boolean }

const READ_TOOLS = new Set(['workspace_read', 'read_file', 'repo_read']);
const hasRange = (args: Record<string, unknown>) => args.from != null || args.to != null;

/** Before the tool runs: a planning read with no range becomes a read of the first lines; any range is held to the maximum. */
export function shapeToolCall(name: string, args: Record<string, unknown>, planning: boolean): Record<string, unknown> {
  if (!READ_TOOLS.has(name)) return args;
  if (!hasRange(args)) return planning ? { ...args, from: 1, to: PLANNING_READ_LINES } : args;
  const from = Math.max(1, Math.floor(Number(args.from) || 1));
  const to = Number(args.to) > 0 ? Math.floor(Number(args.to)) : from + READ_RANGE_MAX_LINES - 1;
  return { ...args, from, to: Math.min(to, from + READ_RANGE_MAX_LINES - 1) };
}

/** After the tool ran: cut a result over the cap at a line end, say so, and say how to ask for the rest. */
export function capToolResult(name: string, text: string, cap = TOOL_RESULT_CAP_CHARS): { text: string; cut: boolean; chars: number } {
  const chars = text.length;
  if (chars <= cap) return { text, cut: false, chars };
  const head = text.slice(0, cap), at = head.lastIndexOf('\n');
  const kept = at > cap * 0.5 ? head.slice(0, at) : head;
  const how = READ_TOOLS.has(name) ? `Ask for a range: call ${name} again with "from" and "to" line numbers (at most ${READ_RANGE_MAX_LINES} lines at a time).`
    : /list/.test(name) ? `Ask for one folder: call ${name} again with "dir".`
      : /search/.test(name) ? 'Ask a narrower question, or a smaller "limit".'
        : 'Ask for a smaller part.';
  return { text: `${kept}\n\n[Cut by LocAI: this result was ${chars.toLocaleString('en-US')} characters and the first ${kept.length.toLocaleString('en-US')} are shown. ${how}]`, cut: true, chars };
}

/** The record of one call. `detail` is the argument summary (never a result). */
export function toolCallRecord(name: string, args: Record<string, unknown>, raw: string, sent: string, cut: boolean, at = Date.now()): ToolCallRecord {
  const detail = Object.entries(args).filter(([k]) => k !== 'content' && k !== 'new_text' && k !== 'old_text').map(([k, v]) => `${k}: ${String(v).slice(0, 60)}`).join(' · ').slice(0, 200);
  return { at, name, detail, ok: !/^(Refused|No file|Could not|repo_\w+ failed)/.test(raw), chars: raw.length, tokens: tokensOf(sent.length), cut };
}
export const largestToolResultTokens = (log: readonly Pick<ToolCallRecord, 'tokens'>[] | undefined): number => (log ?? []).reduce((n, r) => Math.max(n, r.tokens ?? 0), 0);

/** v6.8.8.12 Gate Z.0: the cap on a search's result, in characters (about 1,700 tokens). */
export const SEARCH_RESULT_CAP_CHARS = 6_000;
const SEARCH_LINES_PER_HIT = 3, SNIPPET_CHARS = 160;
export interface SearchHit { path: string; from: number; to: number; stale?: boolean; missing?: boolean; /** lines as "  120\ttext" */ excerpt?: string }
/**
 * A search result, compact: one `file:line: snippet` line per match, how many places matched, and how to narrow it.
 * Cause (job_my0piuiv_dl2p, Ty's Mac): each hit carried 17 whole lines of the file, and LocAI's own lines run to 2,000
 * characters, so one search came back as 28 to 43 KB, was cut at 24 KB and was sent again with every later call. A hit is
 * where to look: the file is read with workspace_read. Never over SEARCH_RESULT_CAP_CHARS. Pure.
 */
export function searchText(hits: readonly SearchHit[], query: string, total = hits.length): string {
  if (!hits.length) return 'No hits.';
  const phrase = query.toLowerCase().trim();
  const words = [...new Set(phrase.split(/[^a-z0-9_$]+/).filter(w => w.length > 2))];
  const snippet = (text: string) => {
    const t = text.replace(/\s+/g, ' ').trim();
    if (t.length <= SNIPPET_CHARS) return t;
    const l = t.toLowerCase(), found = [l.indexOf(phrase), ...words.map(w => l.indexOf(w))].filter(i => i >= 0);
    const from = Math.min(Math.max(0, (found[0] ?? 0) - 40), t.length - SNIPPET_CHARS);
    return `${from > 0 ? '…' : ''}${t.slice(from, from + SNIPPET_CHARS)}${from + SNIPPET_CHARS < t.length ? '…' : ''}`;
  };
  const blocks = hits.map(h => {
    const lines = (h.excerpt ?? '').split(/\r?\n/).map(l => /^\s*(\d+)\t(.*)$/.exec(l)).filter(m => !!m).map(m => ({ n: Number(m[1]), text: m[2], score: (phrase && m[2].toLowerCase().includes(phrase) ? words.length + 1 : 0) + words.filter(w => m[2].toLowerCase().includes(w)).length }));
    const matched = lines.filter(l => l.score > 0).sort((a, b) => b.score - a.score || a.n - b.n).slice(0, SEARCH_LINES_PER_HIT).sort((a, b) => a.n - b.n);
    const kept = matched.length ? matched : lines.filter(l => l.text.trim()).slice(0, 1);
    const flag = h.missing ? ' [no longer in the copy]' : h.stale ? ' [changed since indexing]' : '';
    return kept.length ? kept.map(l => `${h.path}:${l.n}:${flag} ${snippet(l.text)}`).join('\n') : `${h.path}:${h.from}:${flag}`;
  });
  const places = Math.max(total, hits.length);
  const head = (shown: number) => `${places.toLocaleString('en-US')} matching place${places === 1 ? '' : 's'}${shown < places ? `, the best ${shown} shown` : ''}. Where to look, not the file: open it with workspace_read ("from" and "to") before relying on it or changing it.`;
  const NARROW = 'To narrow it, search for a file name, a symbol or an exact phrase.';
  const room = SEARCH_RESULT_CAP_CHARS - head(places).length - NARROW.length - 40;
  const out: string[] = [];
  for (let used = 0, i = 0; i < blocks.length; i++) { if (used + blocks[i].length + 1 > room) break; used += blocks[i].length + 1; out.push(blocks[i]); }
  return [head(out.length), ...out, ...(out.length < places ? [NARROW] : [])].join('\n');
}

const bytesText = (n: number) => (n >= 1024 * 1024 ? `${(n / (1024 * 1024)).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} B`);
/**
 * A file listing. A small one is every file; a large one is the folder level first: each folder directly under `dir`
 * with its file count and size, then the files directly in `dir`. `truncated` is the launcher saying it held files back.
 */
export function listingText(files: ReadonlyArray<{ path: string; bytes: number }>, dir = '', truncated = false): string {
  if (!files.length) return '(empty)';
  if (files.length <= LISTING_FLAT_MAX) return files.map(f => `${f.path} (${f.bytes} B)`).join('\n');
  const base = dir.replace(/\/+$/, ''), prefix = base ? `${base}/` : '';
  const folders = new Map<string, { files: number; bytes: number }>(), direct: Array<{ path: string; bytes: number }> = [];
  for (const f of files) {
    const rest = f.path.startsWith(prefix) ? f.path.slice(prefix.length) : f.path, cut = rest.indexOf('/');
    if (cut < 0) { direct.push(f); continue; }
    const key = `${prefix}${rest.slice(0, cut)}/`, cur = folders.get(key) ?? { files: 0, bytes: 0 };
    folders.set(key, { files: cur.files + 1, bytes: cur.bytes + f.bytes });
  }
  return [
    `${files.length.toLocaleString('en-US')}${truncated ? '+' : ''} files under ${base || 'the copy'}. Folders are shown first, not every file. To open one, call workspace_list with "dir".`,
    ...[...folders.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => `${k} (${v.files.toLocaleString('en-US')} files, ${bytesText(v.bytes)})`),
    ...direct.slice(0, LISTING_FLAT_MAX).map(f => `${f.path} (${f.bytes} B)`),
    ...(direct.length > LISTING_FLAT_MAX ? [`… and ${direct.length - LISTING_FLAT_MAX} more files directly here.`] : []),
  ].join('\n');
}
