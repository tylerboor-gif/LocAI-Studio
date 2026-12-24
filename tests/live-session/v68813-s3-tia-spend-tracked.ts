// v6.8.8.13 session 3, Gate 0.2: what Mac TIA spends is counted, once, also when a paid call ends early. Real here: brains/paidBrain.ts
// (paidGenerate, endedEarly), browser/computerUse.ts runWebErrand with its driver, anthropic.ts sendClaudeMessage, the real
// inferenceBroker and request trace, brains/paidSpend.ts, brains/paidLedger.ts, utils/ledger.ts over fake-indexeddb, and the launcher's
// own row cleaner and log (scripts/locai-paid-account.mjs, a temporary folder). Stand-ins: global `fetch` (scripted replies; a
// streamed body that breaks the way a real one does), BrowserOps (one made-up page), and the launcher's two rows routes as an injected
// fetch over that log. Made-up keys and site; no network, no model. $0.
// Proves: a paid turn stopped mid-reply leaves exactly one row (unknown, or the known figure, never $0); one that breaks off likewise;
// an HTTP 401 or 529 leaves none; a finished one leaves one and one Global Ledger row; an errand that breaks off, is stopped or is
// refused after a round is one 'errand' row, never $0; 'errand' survives the launcher round trip; paidLedgerRow and writePaidLedger
// write one Global Ledger row a call, and the same rows again change nothing.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runWebErrand, type WebErrandRun } from '../../src/utils/tai/browser/computerUse';
import { type BrowserOps } from '../../src/utils/tai/browser/computerUseDriver';
import { resetBetweenToolsLock } from '../../src/utils/anthropic';
import { paidGenerate, draftFor, setPaidChoice, setPaidKeysForTests, resetPaidBrainForTests, paidSpendRows, noteSpend, syncPaidSpend, resetPaidSpendForTests, type PaidSpendRow } from '../../src/utils/tai/brains/paidBrain';
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
import { setBrowserUse } from '../../src/utils/tai/browser/browserUsePrefs';
import { saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { paidLedgerRow, paidLedgerId, writePaidLedger, resetPaidLedgerForTests } from '../../src/utils/tai/brains/paidLedger';
import { getLedger, flushLedgerProjections } from '../../src/utils/ledger';
import { idbKeys } from '../../src/utils/idb';
import { cleanPaidRow, createBrainUseLog } from '../../scripts/locai-paid-account.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const SITE = 'https://example-harbor.test';
const enc = new TextEncoder();
const frame = (e: unknown) => `data: ${JSON.stringify(e)}\n\n`;
const headers = { 'content-type': 'text/event-stream' };
const whole = (events: unknown[]) => new Response(events.map(frame).join(''), { headers });
/** A reply that delivers `events` and then, once the reader has taken them all, calls `then` (Stop) or drops the line. */
function cut(events: unknown[], signal: AbortSignal, then: 'drop' | (() => void)): Response {
  let i = 0;
  return new Response(new ReadableStream<Uint8Array>({
    start(c) { signal.addEventListener('abort', () => c.error(new DOMException('This operation was aborted', 'AbortError'))); },
    pull(c) { if (i < events.length) c.enqueue(enc.encode(frame(events[i++]))); else if (then === 'drop') c.error(new TypeError('terminated')); else setTimeout(then, 0); },
  }, { highWaterMark: 0 }), { headers });
}
const started = { type: 'message_start', message: { usage: { input_tokens: 100_000, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, output_tokens: 1 } } };   // as the API sends it: the cache counts are always there
const words = [{ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Half an answer' } }];
const counted = [{ type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 1000 } }];
const done = [started, ...words, ...counted, { type: 'message_stop' }];
const reads = [started, { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'tu_1', name: 'read_page', input: {}, toolset_name: 'browser' } },
  { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '{}' } }, { type: 'content_block_stop', index: 0 },
  { type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 500 } }, { type: 'message_stop' }];
const httpError = (status: number) => new Response(JSON.stringify({ type: 'error', error: { type: 'api_error', message: 'stand-in' } }), { status, headers: { 'content-type': 'application/json' } });

const clean = () => { localStorage.clear(); saveCloudPrefs({ zeroEgress: false }); resetPaidBrainForTests(); resetPaidLedgerForTests(); resetBetweenToolsLock(); setPaidBrainAllowed(true); setPaidKeysForTests(() => 'made-up-key'); setPaidChoice(draftFor('anthropic')); };
const tick = () => new Promise(r => setImmediate(r));
const ledgerRowsOf = (row: PaidSpendRow) => getLedger().filter(r => r.id === `economic-${paidLedgerId(row)}`);
/** The Ledger is written behind the turn: wait for the row itself. */
async function ledgered(row: PaidSpendRow) { for (let i = 0; i < 2000 && !ledgerRowsOf(row).length; i++) await tick(); await flushLedgerProjections(); return ledgerRowsOf(row); }

async function withFetch<T>(reply: (n: number, signal: AbortSignal) => Response, run: () => Promise<T>): Promise<{ sent: number; out: T }> {
  const original = globalThis.fetch; let sent = 0;
  globalThis.fetch = (async (url: unknown, init?: RequestInit) => (/\/messages/.test(String(url)) ? reply(sent++, init!.signal!) : new Response('{}', { status: 404 }))) as typeof fetch;
  try { const out = await run(); return { sent, out }; } finally { globalThis.fetch = original; }
}

/* ── a paid turn ── */
let n = 0;
async function turn(reply: (signal: AbortSignal, stop: () => void) => Response) {
  clean();
  const ac = new AbortController();
  const { sent, out } = await withFetch((_n, signal) => reply(signal, () => ac.abort()), async () => {
    const res = await paidGenerate({ requestId: `req-${++n}`, conversation: `conv-${n}`, messages: [{ role: 'user', content: `Question ${n}?` }] }, ac.signal);
    return (await res.text()).split('\n').filter(Boolean).map(l => JSON.parse(l) as { type: string });
  });
  return { sent, last: out.at(-1)!.type, rows: paidSpendRows() };
}
const oneAnswer = (rows: PaidSpendRow[], what: string) => { assert.equal(rows.length, 1, `${what}: ${JSON.stringify(rows)}`); assert.equal(rows[0]!.what, 'answer'); assert.equal(rows[0]!.model, 'claude-sonnet-5-6'); assert.notEqual(rows[0]!.usd, 0, `${what}: tokens were billed, so never $0`); };

await provesAsync({ ...C, id: 'v68813.s3.spend.a_paid_turn_stopped_mid_reply_is_one_row_and_never_zero', sourceRef: 'brains/paidBrain.ts paidGenerate book, endedEarly' }, async () => {
  const unknown = await turn((signal, stop) => cut([started, ...words], signal, stop));
  assert.equal(unknown.last, 'cancelled'); oneAnswer(unknown.rows, 'stopped before the output was counted'); assert.equal(unknown.rows[0]!.usd, null);
  const known = await turn((signal, stop) => cut([started, ...words, ...counted], signal, stop));
  assert.equal(known.last, 'cancelled'); oneAnswer(known.rows, 'stopped after Claude counted it');
  assert.ok(Math.abs(known.rows[0]!.usd! - (100_000 * 2 + 1000 * 10) / 1e6) < 1e-9, `${known.rows[0]!.usd}`);
});

await provesAsync({ ...C, id: 'v68813.s3.spend.a_paid_turn_that_breaks_off_is_one_row_and_never_zero', sourceRef: 'brains/paidBrain.ts paidGenerate catch' }, async () => {
  const r = await turn(signal => cut([started, ...words], signal, 'drop'));
  assert.equal(r.sent, 1); assert.equal(r.last, 'error'); oneAnswer(r.rows, 'broke off'); assert.equal(r.rows[0]!.usd, null);
  assert.equal((await ledgered(r.rows[0]!)).length, 1, 'and in the Global Ledger');
  assert.equal(ledgerRowsOf(r.rows[0]!)[0]!.spendClassification, 'unknown');
});

await provesAsync({ ...C, id: 'v68813.s3.spend.a_refusal_by_http_is_no_row', sourceRef: 'brains/paidBrain.ts endedEarly (HTTP)' }, async () => {
  for (const status of [401, 529]) {
    const r = await turn(() => httpError(status));
    assert.equal(r.sent, 1, `${status}: it left once`); assert.equal(r.last, 'error'); assert.deepEqual(r.rows, [], `${status}`);
  }
});

await provesAsync({ ...C, id: 'v68813.s3.spend.a_finished_turn_is_one_row_and_one_ledger_row', sourceRef: 'brains/paidBrain.ts paidGenerate book; paidSpend.ts toLedger' }, async () => {
  const before = getLedger().length;
  const r = await turn(() => whole(done));
  assert.equal(r.last, 'completed'); oneAnswer(r.rows, 'finished'); assert.ok(r.rows[0]!.usd! > 0);
  const [row] = await ledgered(r.rows[0]!);
  assert.equal(getLedger().length, before + 1, 'one Ledger row, and nothing else wrote a second');
  assert.deepEqual([row!.space, row!.provider, row!.model, row!.usd, row!.spendClassification], ['tia', 'anthropic', 'claude-sonnet-5-6', r.rows[0]!.usd, 'derived']);
});

/* ── a web errand ── */
const ops: BrowserOps = {
  open: async url => ({ url, title: 'Harbor' }), navigate: async url => ({ url, title: 'Harbor' }), back: async () => ({ url: SITE, title: 'Harbor' }),
  observe: async () => ({ observationId: 'obs-1', url: `${SITE}/`, title: 'Harbor', elements: [] }), extract: async () => ({ text: '' }), act: async () => undefined,
  snapshot: async () => ({ mimeType: 'image/png', data: 'AAAA', width: 640, height: 445 }), show: async () => undefined, wait: async () => undefined,
};
async function errand(second: (signal: AbortSignal, stop: () => void) => Response, first: (signal: AbortSignal) => Response = () => whole(reads)) {
  clean(); setBrowserUse(true);
  const ac = new AbortController(); let run: WebErrandRun | undefined, thrown: Error | undefined;
  const { sent } = await withFetch((i, signal) => (i === 0 ? first(signal) : second(signal, () => ac.abort())), async () => {
    try { run = await runWebErrand({ goal: 'opening hours', url: SITE }, { signal: ac.signal, conversation: 'conv-errand' }, { ops: () => ops, activeTab: async () => null }); }
    catch (e) { thrown = e as Error; }
  });
  return { sent, run, thrown, rows: paidSpendRows() };
}
const oneErrand = (rows: PaidSpendRow[], what: string) => { assert.equal(rows.length, 1, `${what}: ${JSON.stringify(rows)}`); assert.deepEqual([rows[0]!.what, rows[0]!.conversation], ['errand', 'conv-errand'], what); assert.notEqual(rows[0]!.usd, 0, what); };

await provesAsync({ ...C, id: 'v68813.s3.spend.an_errand_that_ends_early_is_one_errand_row_and_never_zero', sourceRef: 'browser/computerUse.ts runWebErrand catch; brains/paidBrain.ts endedEarly' }, async () => {
  const broke = await errand(signal => cut([started, ...words], signal, 'drop'));
  assert.equal(broke.sent, 2); assert.equal(broke.run!.state, 'failed'); oneErrand(broke.rows, 'broke off after a round');
  assert.equal(broke.rows[0]!.usd, null); assert.equal(broke.run!.usd, null, 'the run says it is not known, not $0');
  const stopped = await errand((signal, stop) => cut([started, ...words], signal, stop));
  assert.equal(stopped.thrown?.name, 'AbortError', String(stopped.thrown ?? stopped.run?.said)); oneErrand(stopped.rows, 'stopped'); assert.equal(stopped.rows[0]!.usd, null);
  const refused = await errand(() => httpError(401));
  assert.equal(refused.run!.state, 'failed'); oneErrand(refused.rows, 'refused on the second request: the first was billed');
  assert.ok(refused.rows[0]!.usd! > 0); assert.equal(refused.run!.usd, refused.rows[0]!.usd);
  const never = await errand(() => whole(done), () => httpError(401));
  assert.equal(never.run!.state, 'failed'); assert.deepEqual(never.rows, [], 'refused before anything was billed');
  const finished = await errand(() => whole(done));
  assert.equal(finished.run!.state, 'done'); oneErrand(finished.rows, 'finished'); assert.ok(finished.rows[0]!.usd! > 0);
});

/* ── the launcher ── */
await provesAsync({ ...C, id: 'v68813.s3.spend.an_errand_row_stays_an_errand_through_the_launcher_and_back', sourceRef: 'scripts/locai-paid-account.mjs PAID_WHAT, cleanPaidRow; brains/paidSpend.ts fromLauncher, syncPaidSpend' }, async () => {
  clean(); resetPaidSpendForTests();
  const at = 1_900_000_000_000;
  assert.equal(cleanPaidRow({ at, model: 'claude-sonnet-5-6', usd: 0.5, what: 'errand' }, at)!.what, 'errand');
  const dir = mkdtempSync(join(tmpdir(), 'locai-s3-spend-'));
  try {
    const log = createBrainUseLog({ dir, clean: cleanPaidRow, now: () => Date.now() });
    let posted = 0;
    const launcher = (async (url: unknown, init?: RequestInit) => {
      if (init?.method === 'POST') { const row = log.append(JSON.parse(String(init.body)).row); posted++; return new Response(JSON.stringify({ row }), { status: row ? 200 : 422 }); }
      assert.match(String(url), /\/tai\/use\/paid\/rows$/);
      return new Response(JSON.stringify({ rows: log.rows(), moved: true }));
    }) as typeof fetch;
    assert.equal(await syncPaidSpend(launcher), true);
    noteSpend(0.25, { conversation: 'conv-errand', model: 'claude-sonnet-5-6', what: 'errand' });
    const noted = paidSpendRows()[0]!;
    for (let i = 0; i < 200 && !posted; i++) await tick();
    assert.equal(posted, 1); assert.equal(log.rows()[0]!.what, 'errand', 'the launcher keeps it as an errand');
    resetPaidSpendForTests(); assert.equal(await syncPaidSpend(launcher), true);
    assert.deepEqual(paidSpendRows(), [noted], 'and it is read back as one');
    // the same call read back writes the same Ledger row: its identity survives the round trip
    assert.equal((await ledgered(noted)).length, 1); assert.equal(ledgerRowsOf(noted)[0]!.receiptRevision, undefined);
  } finally { rmSync(dir, { recursive: true, force: true }); resetPaidSpendForTests(); }
});

/* ── the Global Ledger ── */
await provesAsync({ ...C, id: 'v68813.s3.spend.the_global_ledger_holds_one_row_a_call_and_the_same_rows_again_change_nothing', sourceRef: 'brains/paidLedger.ts paidLedgerRow, writePaidLedger' }, async () => {
  const rows: PaidSpendRow[] = [
    { at: 1_900_000_100_000, run: 'runa', conversation: 'c', model: 'claude-sonnet-5-6', usd: 0.02, what: 'errand' },
    { at: 1_900_000_100_001, run: 'runa', conversation: null, model: 'gemini-4-hydrogen', usd: null, what: 'query' },
  ];
  const a = paidLedgerRow(rows[0]!), b = paidLedgerRow(rows[1]!);
  assert.deepEqual([a.space, a.provider, a.operation, a.usd, a.spendClassification, a.at], ['tia', 'anthropic', 'tia-errand', 0.02, 'derived', rows[0]!.at]);
  assert.match(a.note!, /a web errand/); assert.deepEqual([b.provider, b.operation, b.spendClassification], ['gemini', 'tia-query', 'unknown']); assert.match(b.note!, /not known/);
  const before = getLedger().length, keys = async () => (await idbKeys()).map(String).filter(k => k.startsWith('ledger')).sort();
  resetPaidLedgerForTests();
  await writePaidLedger(rows); await flushLedgerProjections();
  assert.equal(getLedger().length, before + 2);
  const kept = await keys(), seen = JSON.stringify(getLedger());
  await writePaidLedger(rows); resetPaidLedgerForTests(); await writePaidLedger(rows); await flushLedgerProjections();   // again, and as another window would
  assert.equal(getLedger().length, before + 2); assert.equal(JSON.stringify(getLedger()), seen); assert.deepEqual(await keys(), kept, 'no new key, no revision');
});

finishEvidenceSuite('v6.8.8.13 s3 Gate 0.2: every paid call is counted, once');
