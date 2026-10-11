// ── diffText.ts (v6.1.1) — SEE THE CHANGE BEFORE YOU APPLY IT ───────────────
// A crew proposes the complete new contents of a file; v6.1 showed you that
// file whole and asked you to press Apply. That is a leap of faith on a
// repository write, so this turns "before" and "after" into a unified diff the
// preview pane already knows how to render (kind: 'diff', CodeLines).
//
// Hand-rolled rather than a dependency: a line-level LCS over two files is
// forty lines, and the alternative is another package in a bundle this project
// is already trying to split.

/** Longest common subsequence over lines, as index pairs. */
function lcs(a: string[], b: string[]): Array<[number, number]> {
  const n = a.length; const m = b.length;
  // Guard: the table is O(n·m). Beyond this, fall back to "whole file changed",
  // which is honest and instant rather than a frozen tab.
  if (n * m > 4_000_000) return [];
  const table: Uint32Array = new Uint32Array((n + 1) * (m + 1));
  const at = (i: number, j: number) => i * (m + 1) + j;
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      table[at(i, j)] = a[i] === b[j]
        ? table[at(i + 1, j + 1)] + 1
        : Math.max(table[at(i + 1, j)], table[at(i, j + 1)]);
    }
  }
  const out: Array<[number, number]> = [];
  let i = 0; let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { out.push([i, j]); i++; j++; }
    else if (table[at(i + 1, j)] >= table[at(i, j + 1)]) i++;
    else j++;
  }
  return out;
}

export interface DiffStat { added: number; removed: number; hunks: number }

/**
 * Unified diff with `context` unchanged lines around each change.
 * Returns the text and a stat line the caller can put on a button.
 */
export function unifiedDiff(before: string, after: string, path = 'file', context = 3): { text: string; stat: DiffStat } {
  const a = before.split('\n');
  const b = after.split('\n');
  const common = lcs(a, b);

  // Walk both files, emitting -/+/space rows.
  type Row = { sign: ' ' | '-' | '+'; text: string; ai: number; bi: number };
  const rows: Row[] = [];
  let i = 0; let j = 0;
  const pushGap = (toI: number, toJ: number) => {
    while (i < toI) { rows.push({ sign: '-', text: a[i], ai: i, bi: j }); i++; }
    while (j < toJ) { rows.push({ sign: '+', text: b[j], ai: i, bi: j }); j++; }
  };
  for (const [ci, cj] of common) {
    pushGap(ci, cj);
    rows.push({ sign: ' ', text: a[ci], ai: ci, bi: cj });
    i = ci + 1; j = cj + 1;
  }
  pushGap(a.length, b.length);

  const stat: DiffStat = {
    added: rows.filter(r => r.sign === '+').length,
    removed: rows.filter(r => r.sign === '-').length,
    hunks: 0,
  };
  if (!stat.added && !stat.removed) {
    return { text: `--- ${path}\n+++ ${path}\n(no change — the proposed contents are identical to the file on disk)`, stat };
  }

  // Keep only `context` unchanged rows on either side of a run of changes.
  const keep = new Set<number>();
  rows.forEach((r, idx) => {
    if (r.sign === ' ') return;
    for (let k = Math.max(0, idx - context); k <= Math.min(rows.length - 1, idx + context); k++) keep.add(k);
  });

  const out: string[] = [`--- ${path} (on disk)`, `+++ ${path} (proposed)`];
  let lastKept = -1;
  for (let idx = 0; idx < rows.length; idx++) {
    if (!keep.has(idx)) continue;
    if (lastKept >= 0 && idx > lastKept + 1) {
      out.push(`@@ line ${rows[idx].ai + 1} @@`);
      stat.hunks++;
    } else if (lastKept < 0) {
      out.push(`@@ line ${rows[idx].ai + 1} @@`);
      stat.hunks++;
    }
    out.push(`${rows[idx].sign}${rows[idx].text}`);
    lastKept = idx;
  }
  return { text: out.join('\n'), stat };
}

export const fmtStat = (s: DiffStat) => `+${s.added} −${s.removed}`;
