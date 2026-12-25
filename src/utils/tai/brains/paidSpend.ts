// ── brains/paidSpend.ts (v6.8.8.7 session 4, Gate P9) — what the paid brain cost, one record kept on this Mac ──
// Split from brains/paidBrain.ts (which re-exports it) so the transcript, the use page and the chip read it without the engines.
/* ── the spend (L1.4; v6.8.8.7 s4, P9): one record of every paid call, kept on this Mac ──
   Each paid call (an answer, a query line) is one row: when, the conversation, the model and what it cost (null: no
   price). The chip's session spend, a conversation's spend in its transcript and the use page's day and conversation rows
   are all read from these rows; nothing else keeps a paid figure. Counts and dollars only, never words. */
export const PAID_SPEND_KEY = 'locai:tai:paid-spend:v1';
/** Rows older than this are dropped; at most PAID_SPEND_ROWS are kept. */
export const PAID_SPEND_DAYS = 30, PAID_SPEND_ROWS = 4000;
export interface PaidSpendRow { at: number; run: string; conversation: string | null; model: string; usd: number | null; /** v6.8.8.13 s5 (Gate 0): the turn it was for, in this run of LocAI only (the launcher's log keeps none) */ turn?: string; what: 'answer' | 'query' | /** v6.8.8.8 s8 (N3): a "Teach her" lesson */ 'lesson' | /** v6.8.8.10 s4 (B1): a web errand in LocAI Browser */ 'errand' }
export interface PaidSpend { usd: number; turns: number; unpriced: number }
export const RUN_STAMP = Date.now().toString(36);
const spendListeners = new Set<() => void>(); let spendRevision = 0;
let memoryRows: PaidSpendRow[] | null = null;   // where storage is refused, this run's rows are kept here
/* ── v6.8.8.9 s2 (Gate F1): the rows live in the launcher, beside the private cloud's (scripts/locai-paid-account.mjs,
   `.locai/tai/paid/usage.jsonl`). The browser's rows are moved there once (`/tai/use/paid/move`; the launcher keeps a
   marker, so a second move counts nothing twice) and then read from there; each new paid call is written there. Until the
   launcher has answered once, or while it cannot be reached, the browser's own rows stand in, as before. ── */
export const PAID_SPEND_MOVED_KEY = 'locai:tai:paid-spend:moved:v1';
const HEADERS = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
let launcherRows: PaidSpendRow[] | null = null, syncing: Promise<boolean> | null = null, syncFetch: typeof fetch | null = null, lastTry = 0;
/** Rows noted this run that the launcher has not taken yet (shown with the rest; sent again at the next sync). */
const pending: PaidSpendRow[] = [];
export const PAID_SYNC_RETRY_MS = 30_000;
const storageRows = (): PaidSpendRow[] => {
  try { const v = JSON.parse(globalThis.localStorage?.getItem(PAID_SPEND_KEY) ?? '[]'); return Array.isArray(v) ? v.filter(r => r && typeof r.at === 'number' && typeof r.model === 'string') : []; } catch { return []; }
};
const movedHere = (): boolean => { try { return globalThis.localStorage?.getItem(PAID_SPEND_MOVED_KEY) === '1'; } catch { return false; } };
/* v6.8.8.9 s2 (CI run 49383959701, tai-composer.tsx: a rehearsal session made a fetch): reading the rows sends nothing. The
   launcher is read where use is shown (PrivateCloudUse, the chip: `syncPaidSpend`) and when a paid row is written. */
function readRows(): PaidSpendRow[] {
  if (launcherRows) return [...launcherRows, ...pending];
  return [...(memoryRows ?? storageRows()), ...pending];
}
/** Read the launcher's rows unless it was read in the last PAID_SYNC_RETRY_MS (where use is shown). */
export function refreshPaidSpend(): void { if (!syncing && Date.now() - lastTry > PAID_SYNC_RETRY_MS) void syncPaidSpend(); }
const fromLauncher = (r: Record<string, unknown>): PaidSpendRow => ({ at: Number(r.at), run: typeof r.run === 'string' ? r.run : '', conversation: typeof r.conversation === 'string' ? r.conversation : null, model: String(r.model),
  usd: typeof r.usd === 'number' && Number.isFinite(r.usd) ? r.usd : null, what: r.what === 'query' || r.what === 'lesson' || r.what === 'errand' ? r.what : 'answer' });
/** F1: read the launcher's rows (moving the browser's there first, once). True when the launcher answered. */
export function syncPaidSpend(fetchImpl: typeof fetch = syncFetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a))): Promise<boolean> {
  syncFetch = fetchImpl; lastTry = Date.now();
  syncing ??= (async () => {
    try {
      const read = async () => { const r = await fetchImpl('/launcher/tai/use/paid/rows', { headers: HEADERS }); return r.ok ? await r.json() as { rows?: Array<Record<string, unknown>>; moved?: boolean } : null; };
      let got = await read();
      if (!got) return false;
      const local = storageRows();
      if (!movedHere() && local.length) {
        const m = await fetchImpl('/launcher/tai/use/paid/move', { method: 'POST', headers: HEADERS, body: JSON.stringify({ rows: local }) });
        if (m.ok || m.status === 409) { try { globalThis.localStorage?.setItem(PAID_SPEND_MOVED_KEY, '1'); globalThis.localStorage?.removeItem(PAID_SPEND_KEY); } catch { /* storage refused */ } got = await read() ?? got; }
      } else if (!movedHere()) { try { globalThis.localStorage?.setItem(PAID_SPEND_MOVED_KEY, '1'); } catch { /* storage refused */ } }
      // v6.8.8.13 s5 (Gate 0): the launcher keeps no turn, so this run's rows keep the one they were for (a phone's message is charged by it)
      const nameOf = (r: PaidSpendRow) => `${r.at}|${r.run}|${r.model}|${r.usd}|${r.what}`, turnOf = new Map(readRows().flatMap(r => (r.turn ? [[nameOf(r), r.turn] as const] : [])));
      launcherRows = (got.rows ?? []).filter(r => r && typeof r.at === 'number' && typeof r.model === 'string').map(fromLauncher).map(r => { const turn = turnOf.get(nameOf(r)); return turn ? { ...r, turn } : r; });
      for (const row of pending.splice(0)) void postRow(row);   // rows noted before the launcher answered, or not taken
      spendRevision++; for (const f of [...spendListeners]) { try { f(); } catch { /* never breaks a turn */ } }
      toLedger(launcherRows);
      return true;
    } catch { return false; } finally { syncing = null; }
  })();
  return syncing;
}
/** v6.8.8.13 s3 (Gate 0.2): the same rows in Hub › Global Ledger (paidLedger.ts), where this process has the Ledger's store: a window
 *  does; TIA Home does not, and the next window writes what she spent there from the launcher's rows. Never holds up a turn. */
function toLedger(rows: readonly PaidSpendRow[]): void {
  if (!rows.length || typeof indexedDB === 'undefined') return;
  const mine = [...rows];
  void import('./paidLedger').then(m => m.writePaidLedger(mine)).catch(() => undefined);
}
/** Sends one row; shown at once (launcherRows when the launcher took it, `pending` until it does). */
const postRow = async (row: PaidSpendRow): Promise<void> => {
  pending.push(row);
  try {
    const r = await (syncFetch ?? fetch)('/launcher/tai/use/paid', { method: 'POST', headers: HEADERS, body: JSON.stringify({ row }) });
    if (r.ok && launcherRows) { const i = pending.indexOf(row); if (i >= 0) pending.splice(i, 1); launcherRows.push(row); }
  } catch { /* kept in `pending`, sent at the next sync */ }
};
/** Every paid row kept (oldest first). */
export const paidSpendRows = (): PaidSpendRow[] => readRows();
/** A sum of rows: dollars, how many, and how many had no price. Pure. */
export const spendOf = (rows: readonly PaidSpendRow[]): PaidSpend => rows.reduce((s, r) => ({ usd: s.usd + (typeof r.usd === 'number' && Number.isFinite(r.usd) ? r.usd : 0), turns: s.turns + 1, unpriced: s.unpriced + (typeof r.usd === 'number' && Number.isFinite(r.usd) ? 0 : 1) }), { usd: 0, turns: 0, unpriced: 0 } as PaidSpend);
/** This run of LocAI's spend (the chip). */
export const paidSpend = (): PaidSpend => spendOf(readRows().filter(r => r.run === RUN_STAMP));
/** v6.8.8.7 s5 (U1): this run's spend for one model (the chip shows the selected model's own dollars beside its own mark). */
export const paidSpendOfModel = (model: string): PaidSpend => spendOf(readRows().filter(r => r.run === RUN_STAMP && r.model === model));
/** U1: this run's spend by model, in the order each first answered (the chip's hover line when more than one answered). */
export function paidSpendByModel(): Array<{ model: string; spend: PaidSpend }> {
  const rows = readRows().filter(r => r.run === RUN_STAMP);
  return [...new Set(rows.map(r => r.model))].map(model => ({ model, spend: spendOf(rows.filter(r => r.model === model)) }));
}
/** One conversation's spend (its transcript and its row on the use page), or null when no paid model answered in it. */
export function paidSpendOfConversation(conversation: string): (PaidSpend & { models: string[] }) | null {
  const rows = readRows().filter(r => r.conversation === conversation);
  return rows.length ? { ...spendOf(rows), models: [...new Set(rows.map(r => r.model))] } : null;
}
export const subscribePaidSpend = (f: () => void) => { spendListeners.add(f); return () => { spendListeners.delete(f); }; };
export const paidSpendRevision = () => spendRevision;
export function noteSpend(usd: number | null | undefined, o: { conversation?: string | null; model: string; what: PaidSpendRow['what']; at?: number; turn?: string }): void {
  const at = o.at ?? Date.now();
  const row: PaidSpendRow = { at, run: RUN_STAMP, conversation: o.conversation ?? null, model: o.model, usd: typeof usd === 'number' && Number.isFinite(usd) ? usd : null, what: o.what, ...(o.turn ? { turn: o.turn } : {}) };
  if (launcherRows) void postRow(row);   // F1: kept in the launcher
  else if (movedHere()) { pending.push(row); void syncPaidSpend(); }   // sent when the launcher answers
  else {
    const rows = [...storageRows().filter(r => at - r.at < PAID_SPEND_DAYS * 86_400_000), row].slice(-PAID_SPEND_ROWS);
    try { globalThis.localStorage?.setItem(PAID_SPEND_KEY, JSON.stringify(rows)); memoryRows = null; } catch { memoryRows = rows; }
  }
  spendRevision++; for (const f of [...spendListeners]) { try { f(); } catch { /* never breaks a turn */ } }
  toLedger([row]);
}
/** The chip's words: "$0.04 this session" (and how many turns had no price). Pure. */
export const paidSpendWords = (s: PaidSpend): string => `${usdWords(s.usd)} this session${s.unpriced ? ` · ${s.unpriced} turn${s.unpriced === 1 ? '' : 's'} without a price` : ''}`;
/** Dollars as she shows them: four places under a cent, else two. Pure. */
export const usdWords = (usd: number): string => `$${usd < 0.01 && usd > 0 ? usd.toFixed(4) : usd.toFixed(2)}`;
export function resetPaidSpendForTests(): void { memoryRows = null; launcherRows = null; syncing = null; syncFetch = null; pending.length = 0; try { globalThis.localStorage?.removeItem(PAID_SPEND_KEY); globalThis.localStorage?.removeItem(PAID_SPEND_MOVED_KEY); } catch { /* none */ } spendRevision = 0; }

/** P9: a conversation's spend block as its transcript keeps it. A conversation in which a paid model answered carries its
 *  spend (never "$0" or "local"); any other keeps the block it had. Pure over the rows. */
export function conversationSpendBlock<T extends { kind: string; estimateUsd: number | null; confidence: string; source: string }>(conversation: string, spend: T, rows: readonly PaidSpendRow[] = readRows()): T {
  const mine = rows.filter(r => r.conversation === conversation);
  if (!mine.length) return spend;
  const s = spendOf(mine), models = [...new Set(mine.map(r => r.model))];
  return { ...spend, kind: 'paid-turns', estimateUsd: Math.round(s.usd * 1e6) / 1e6, confidence: s.unpriced ? 'unknown' : 'derived',
    source: `Paid deep brain on your own key (${models.join(', ')}): ${s.turns} paid call${s.turns === 1 ? '' : 's'}, ${usdWords(s.usd)} from each call's reported usage${s.unpriced ? `; ${s.unpriced} without a price, so the total may be more` : ''}. Apple on this Mac and its private cloud cost nothing.` } as T;
}

/** P9: the day a row belongs to on this Mac's clock, as the use page names days ("2026-12-08"). Pure. */
export const paidDayOf = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** P9: the use page's words for some paid rows: "Paid brain: $0.03 (Gemini 4 Hydrogen, 5 calls)", or null. Pure. */
export function paidUseWords(rows: readonly PaidSpendRow[], labelOf: (model: string) => string = m => m): string | null {
  if (!rows.length) return null;
  const s = spendOf(rows), models = [...new Set(rows.map(r => labelOf(r.model)))];
  return `Paid brain: ${usdWords(s.usd)} (${models.join(', ')}, ${s.turns} call${s.turns === 1 ? '' : 's'}${s.unpriced ? `, ${s.unpriced} without a price` : ''})`;
}
