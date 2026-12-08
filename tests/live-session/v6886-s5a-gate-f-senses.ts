// v6.8.8.6 session 5A, Gate F3 (senses), the parts that run in this process.
// Spotlight filters: senses/spotlight.ts spotlightFilterArgs (pure), spotlightSearch and the sense.spotlight.search executor
//   through the real dispatcher on a scripted transport (a filter may stand in for the name; a bad filter is dropped, never sent).
// Vision tables: senses/vision.ts tableText (pure) and readDroppedImageTables through the REAL launcher routes, consent ledger
//   and the fixture vision twin (a per-use grant, the dropped bytes deleted, the grant used up).
// Made-up data only; no test reads today's date. $0, loopback only. (Swift and Vision themselves run on a Mac.)
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { readdirSync, mkdtempSync, mkdirSync, writeFileSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSensesTwins } from '../../scripts/tai-native/fixture-senses.mjs';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { setNativeTransportForTests, nativeInvoke, nativeConsentGrant, NativeCallError } from '../../src/utils/tai/nativeClient';
import { spotlightFilterArgs, spotlightSearch } from '../../src/utils/tai/senses/spotlight';
import { readDroppedImageTables, readDroppedImageText, tableText } from '../../src/utils/tai/senses/vision';
import { dispatchCapability, setDispatchInputsForTests, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests } from '../../src/utils/tai/shortcutPrefs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };

/* ── spotlightFilterArgs ── */
proves({ ...C, id: 'v6886.s5a.f3_spotlightFilterArgs_keeps_only_well_formed_filters', sourceRef: 'senses/spotlight.ts spotlightFilterArgs' }, () => {
  const good = { modifiedAfter: '2026-09-01T00:00:00.000Z', modifiedBefore: '2026-12-01T00:00:00Z', types: ['public.pdf', 'public.image'], tags: ['Trips', 'Red'] };
  assert.deepEqual(spotlightFilterArgs(good), good, 'every well-formed filter is kept as given');
  assert.deepEqual(spotlightFilterArgs({}), {}, 'none given, none returned'); assert.deepEqual(spotlightFilterArgs({ query: 'chicago', limit: 20 }), {}, 'the name and the limit are not filters');
  assert.deepEqual(spotlightFilterArgs({ modifiedAfter: '2026-09-01' }), {}, 'a date without a time is not ISO here'); assert.deepEqual(spotlightFilterArgs({ modifiedAfter: 'last week' }), {}); assert.deepEqual(spotlightFilterArgs({ modifiedAfter: 12345 }), {});
  assert.deepEqual(spotlightFilterArgs({ modifiedAfter: '2026-13-45T99:99:99Z' }), {}, 'a date that does not parse is dropped');
  assert.deepEqual(spotlightFilterArgs({ modifiedAfter: '2026-12-01T00:00:00Z', modifiedBefore: '2026-09-01T00:00:00Z' }), { modifiedAfter: '2026-12-01T00:00:00Z' }, 'a before earlier than the after is dropped');
  assert.deepEqual(spotlightFilterArgs({ modifiedBefore: '2026-09-01T00:00:00Z' }), { modifiedBefore: '2026-09-01T00:00:00Z' }, 'a before alone stands');
  assert.deepEqual(spotlightFilterArgs({ modifiedAfter: '2026-09-01T00:00:00+02:00' }), { modifiedAfter: '2026-09-01T00:00:00+02:00' }, 'an offset is fine');
  assert.deepEqual(spotlightFilterArgs({ types: ['public.pdf', 'has space', 'x'.repeat(81), 'a/b', 7, ''] }), { types: ['public.pdf'] }, 'a type is letters, digits, dots and hyphens up to 80');
  assert.deepEqual(spotlightFilterArgs({ types: Array.from({ length: 12 }, (_, i) => `public.t${i}`) }).types!.length, 8, 'at most 8 types');
  assert.deepEqual(spotlightFilterArgs({ tags: ['ok', '', 'x'.repeat(61), 'bad\ntag', 3, 'Fine'] }), { tags: ['ok', 'Fine'] }, 'a tag is 1 to 60 characters without control characters');
  assert.equal(spotlightFilterArgs({ tags: Array.from({ length: 12 }, (_, i) => `t${i}`) }).tags!.length, 8, 'at most 8 tags');
  assert.deepEqual(spotlightFilterArgs({ types: 'public.pdf', tags: 'Trips' }), {}, 'a string is not a list'); assert.deepEqual(spotlightFilterArgs({ types: [], tags: [] }), {}, 'an empty list is no filter');
});

/* ── spotlightSearch and the executor on a scripted transport ── */
type Seen = { module: string; op: string; args: Record<string, any> };
function transport(seen: Seen[], answer: (a: Record<string, any>) => unknown = () => ({ results: [{ path: '/Users/ty/Docs/Chicago plan.pdf', name: 'Chicago plan.pdf', modified: '2026-11-20T10:00:00.000Z', tags: ['Trips'] }], complete: true })) {
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    if (path.endsWith('/tai/native/invoke')) { const b = JSON.parse(String(init?.body)); seen.push({ module: b.module, op: b.op, args: b.args }); return new Response(JSON.stringify({ t: 'result', result: answer(b.args), receipt: { ms: 4 } }) + '\n', { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } }); }
    return json({}, 404);
  }) as typeof fetch;
}
await provesAsync({ ...C, id: 'v6886.s5a.f3_spotlightSearch_sends_only_the_filters_that_are_well_formed', sourceRef: 'senses/spotlight.ts spotlightSearch' }, async () => {
  const seen: Seen[] = []; setNativeTransportForTests(transport(seen));
  try {
    const r = await spotlightSearch('chicago', { limit: 10, modifiedAfter: '2026-09-01T00:00:00.000Z', types: ['public.pdf'], tags: ['Trips'], scopes: ['/Users/ty/Docs'] });
    assert.equal(r.results[0]!.name, 'Chicago plan.pdf'); assert.equal(r.ms, 4); assert.deepEqual(r.results[0]!.tags, ['Trips']);
    assert.deepEqual(seen[0], { module: 'spotlight', op: 'search', args: { query: 'chicago', limit: 10, modifiedAfter: '2026-09-01T00:00:00.000Z', types: ['public.pdf'], tags: ['Trips'], scopes: ['/Users/ty/Docs'] } }, 'the call carries the name, the limit, the filters and the scopes');
    await spotlightSearch('chicago', { modifiedAfter: 'last week', modifiedBefore: '2026-01-01', types: ['bad type'], tags: [''] });
    assert.deepEqual(seen[1]!.args, { query: 'chicago', limit: 25 }, 'badly formed filters never leave the page; the default limit stays 25');
    await spotlightSearch('', { types: ['public.image'] }); assert.deepEqual(seen[2]!.args, { query: '', limit: 25, types: ['public.image'] }, 'the search function itself passes an empty name with a filter');
  } finally { setNativeTransportForTests(null); }
});

const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '2', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
const inputs = (): ResolverInputs => ({ asOf: 1_700_000_000_000, native: { apps: { senses: { state: 'ready', modules: [mod('spotlight', { operations: ['search'] })] } } } as never,
  consent: { capabilities: [{ id: 'spotlight', kind: 'standing', armed: true, scopes: ['/Users/ty/Docs'] }] as never[] }, shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: {}, navigator: true });
await provesAsync({ ...C, id: 'v6886.s5a.f3_the_executor_takes_a_filter_in_place_of_a_name_and_refuses_neither', sourceRef: 'senses/spotlight.ts registerCapabilityExecutor sense.spotlight.search (hasFilter)' }, async () => {
  const seen: Seen[] = []; setNativeTransportForTests(transport(seen)); resetDispatcherForTests(); resetShortcutPrefsForTests(); setDispatchInputsForTests(inputs);
  const call = (args: Record<string, unknown>) => dispatchCapability<{ results: unknown[] }>({ id: 'sense.spotlight.search', args, requestedBy: 'owner-intent', why: 'test' });
  try {
    const named = await call({ query: 'Chicago plan' }); assert.equal(named.status, 'ran'); assert.deepEqual(seen.at(-1)!.args, { query: 'Chicago plan', limit: 20 }, 'a name alone: as before');
    const withDate = await call({ query: 'chicago', modifiedAfter: '2026-09-01T00:00:00.000Z' }); assert.equal(withDate.status, 'ran'); assert.deepEqual(seen.at(-1)!.args, { query: 'chicago', limit: 20, modifiedAfter: '2026-09-01T00:00:00.000Z' });
    const before = seen.length;
    const filterOnly = await call({ modifiedAfter: '2026-09-01T00:00:00.000Z', types: ['public.pdf'] });
    assert.equal(filterOnly.status, 'ran', 'a date and a type stand in for the name'); assert.deepEqual(seen.at(-1)!.args, { query: '', limit: 20, modifiedAfter: '2026-09-01T00:00:00.000Z', types: ['public.pdf'] }, 'the name is sent empty'); assert.equal(seen.length, before + 1);
    assert.equal((await call({ tags: ['Trips'] })).status, 'ran', 'a tag alone is enough'); assert.deepEqual(seen.at(-1)!.args, { query: '', limit: 20, tags: ['Trips'] });
    const n = seen.length;
    for (const args of [{}, { query: '' }, { query: 'a' }, { query: 'a', modifiedAfter: 'yesterday' }, { query: '', types: ['bad type'] }, { modifiedBefore: '2026-09-01' }]) {
      const r = await call(args);
      assert.notEqual(r.status, 'ran', `${JSON.stringify(args)}: no name and no usable filter is not searched`); assert.equal(seen.length, n, `${JSON.stringify(args)}: nothing was sent to Senses`);
    }
    const refusal = await call({}); assert.match(String(refusal.reason ?? ''), /at least two letters of a name, or a date, type or tag/, 'the message names what is needed');
    assert.equal((await call({ query: 'a', types: ['public.pdf'] })).status, 'ran', 'a one-letter name with a filter is a filter-only search'); assert.equal(seen.at(-1)!.args.query, '', 'the one letter is not sent as a name');
  } finally { setDispatchInputsForTests(null); resetDispatcherForTests(); setNativeTransportForTests(null); }
});

/* ── tableText ── */
proves({ ...C, id: 'v6886.s5a.f3_tableText_a_row_a_line_cells_joined_and_bounded', sourceRef: 'senses/vision.ts tableText' }, () => {
  assert.equal(tableText({ rows: [['Item', 'Qty'], ['Apples', '3'], ['Pears', '12']] }), 'Item | Qty\nApples | 3\nPears | 12');
  assert.equal(tableText({ rows: [['  spaced \n out  ', 'x\t\ty']] }), 'spaced out | x y', 'whitespace inside a cell is one space, the ends are trimmed');
  assert.equal(tableText({ rows: [] }), ''); assert.equal(tableText({ rows: [[]] }), '', 'an empty row is an empty line');
  const big = { rows: Array.from({ length: 80 }, (_, i) => [`r${i}`]) };
  assert.equal(tableText(big).split('\n').length, 50, 'at most 50 rows by default'); assert.equal(tableText(big, 3), 'r0\nr1\nr2');
});

/* ── readDroppedImageTables through the real launcher and the fixture twin ── */
async function launcher() {
  const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_TAI_NATIVE_FIXTURE: '1' } as Record<string, string>)[k], platform: 'linux' });
  const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
  server.keepAliveTimeout = 0;
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as { port: number }).port;
  setNativeTransportForTests(((input: string, init?: RequestInit) => fetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch);
  return { tai, close: async () => { setNativeTransportForTests(null); await tai.native.shutdown(); await new Promise<void>(r => server.close(() => r())); } };
}
const refusal = async (p: Promise<unknown>): Promise<NativeCallError> => { try { await p; } catch (e) { if (e instanceof NativeCallError) return e; throw e; } throw new Error('expected a refusal'); };
const pngWithText = (t: string) => `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.from(`LOCAI-TEXT:${t}`)]).toString('base64')}`;
const L = await launcher();
try {
  await provesAsync({ ...C, id: 'v6886.s5a.f3_a_dropped_image_is_read_as_tables_with_a_per_use_grant_and_the_bytes_deleted', sourceRef: 'senses/vision.ts readDroppedImageTables → /tai/native/exchange → consent vision-text → vision.recognizeTable (fixture twin) → file deleted' }, async () => {
    const t = await readDroppedImageTables(pngWithText('Item  Qty  Price (made up)'));   // the twin's marker holds one printable line, so one row
    assert.deepEqual(t.tables, [{ rows: [['Item', 'Qty', 'Price (made up)']] }], 'the twin reads the line as one row, a cell per run of two or more spaces'); assert.equal(t.source, 'drop'); assert.equal(t.kept, false);
    assert.equal(tableText(t.tables[0]!), 'Item | Qty | Price (made up)');
    assert.deepEqual(readdirSync(await L.tai.native.supervisor.exchangeDir()), [], 'the dropped bytes were deleted when read');
    await assert.rejects(readDroppedImageTables('data:text/plain;base64,aGk='), /PNG, JPEG or WebP/, 'only an image');
    const text = await readDroppedImageText(pngWithText('Session at 7pm')); assert.equal(text.text, 'Session at 7pm', 'reading text is as it was');
    // without a grant the op is refused (the same go-ahead as reading text), and a grant serves one read only
    assert.match((await refusal(nativeInvoke('senses', 'vision', 'recognizeTable', { source: 'drop', path: '/tmp/x.png' }))).message, /go-ahead each time/, 'no grant: refused');
    assert.match((await refusal(nativeInvoke('senses', 'vision', 'recognizeTable', { source: 'screen', target: 'display-1' }))).message, /go-ahead each time/, 'a screen table needs its own grant');
    assert.match((await refusal(nativeInvoke('senses', 'vision', 'recognizeTable', { source: 'elsewhere' }))).message, /Unknown image source/);
    assert.match((await refusal(nativeInvoke('senses', 'vision', 'recognizeTables', { source: 'drop' }))).message, /no governed operation/);
    const g = await nativeConsentGrant('vision-text');
    const fx = await nativeInvoke<{ tables: Array<{ rows: string[][] }> }>('senses', 'vision', 'recognizeTable', { source: 'fixture' }, { consentRef: g.consentRef });
    assert.deepEqual(fx.result.tables, [{ rows: [['LOCAI VISION SMOKE']] }], 'the fixture image needs no grant and leaves the one it was given');
    assert.match((await refusal(nativeInvoke('senses', 'vision', 'recognizeTable', { source: 'drop', path: '/tmp/x.png' }, { consentRef: g.consentRef }))).message, /exchange directory/, 'a path outside the exchange directory is refused by the source itself');
    const modules = await nativeInvoke<{ modules: Array<{ id: string; operations: string[]; version: string }> }>('senses', 'availability', 'list', {}).catch(() => null);
    if (modules) assert.ok(modules.result.modules.find(m => m.id === 'vision')!.operations.includes('recognizeTable'), 'the manifest lists it');
  });
} finally { await L.close(); }


/* ── the fixture Spotlight twin: version 2, filters as SpotlightModule.swift checks them ── */
await provesAsync({ ...C, id: 'v6886.s5a.f3_the_spotlight_twin_filters_by_date_type_and_tag_and_allows_a_filter_only_search', sourceRef: 'fixture-senses.mjs spotlight (version 2, filters)' }, async () => {
  const { spotlight } = createSensesTwins({ behave: new Set(), now: () => 1_700_000_000_000 });
  const dir = mkdtempSync(join(tmpdir(), 'locai-spot-twin-')); mkdirSync(join(dir, 'Trips'));
  const at = (iso: string) => new Date(iso);
  for (const [name, iso] of [['chicago-old.txt', '2026-01-10T12:00:00Z'], ['chicago-new.txt', '2026-11-20T12:00:00Z'], ['notes.txt', '2026-11-25T12:00:00Z']] as const) { writeFileSync(join(dir, name), 'x'); utimesSync(join(dir, name), at(iso), at(iso)); }
  utimesSync(join(dir, 'Trips'), at('2026-06-01T12:00:00Z'), at('2026-06-01T12:00:00Z'));
  const run = (args: Record<string, unknown>) => new Promise<{ ok: boolean; value?: { results: Array<{ name: string }> }; code?: string; message?: string }>(resolve => spotlight.invoke({ op: 'search', args: { scopes: [dir], ...args }, finish: (v: never) => resolve({ ok: true, value: v }), fail: (code: string, message: string) => resolve({ ok: false, code, message }) } as never));
  const names = async (args: Record<string, unknown>) => { const r = await run(args); assert.equal(r.ok, true, JSON.stringify(r)); return r.value!.results.map(x => x.name).sort(); };
  const m = spotlight.manifest(); assert.equal(m.version, '2'); assert.deepEqual(m.filters, ['modifiedAfter', 'modifiedBefore', 'types', 'tags']);
  assert.deepEqual(await names({ query: 'chicago' }), ['chicago-new.txt', 'chicago-old.txt'], 'a name alone: as before');
  assert.deepEqual(await names({ query: 'chicago', modifiedAfter: '2026-09-01T00:00:00Z' }), ['chicago-new.txt'], 'the name and a date after');
  assert.deepEqual(await names({ query: 'chicago', modifiedBefore: '2026-09-01T00:00:00Z' }), ['chicago-old.txt'], 'a date before');
  assert.deepEqual(await names({ modifiedAfter: '2026-11-01T00:00:00Z' }), ['chicago-new.txt', 'notes.txt'], 'a filter-only search: no name needed');
  assert.deepEqual(await names({ modifiedAfter: '2026-05-01T00:00:00Z', modifiedBefore: '2026-07-01T00:00:00Z' }), ['Trips'], 'a window');
  assert.deepEqual(await names({ types: ['public.folder'] }), ['Trips'], 'a content type'); assert.deepEqual(await names({ types: ['public.data'], query: 'notes' }), ['notes.txt']);
  assert.equal((await names({ types: ['public.item'] })).length, 4, 'public.item takes every kind');
  assert.deepEqual(await names({ types: ['public.pdf'] }), [], 'a type nothing has');
  assert.deepEqual(await names({ tags: ['Trips'] }), [], 'the twin\'s files carry no tags: any tag filter finds nothing'); assert.deepEqual(await names({ query: 'chicago', tags: ['Red'] }), []);
  for (const bad of [{ modifiedAfter: 'last week' }, { modifiedBefore: 5 }, { modifiedAfter: '2026-12-01T00:00:00Z', modifiedBefore: '2026-09-01T00:00:00Z' }, { types: ['bad type'] }, { types: Array.from({ length: 9 }, (_, i) => `public.t${i}`) }, { tags: [''] }, { tags: 'Trips' }]) {
    const r = await run({ query: 'chicago', ...bad }); assert.equal(r.ok, false, JSON.stringify(bad)); assert.equal(r.code, 'invalid', JSON.stringify(bad));
  }
  const none = await run({}); assert.equal(none.ok, false); assert.match(none.message!, /name to look for, or a filter/, 'no name and no filter is refused');
  assert.equal((await run({ query: 'chicago', scopes: [] })).code, 'scopes', 'scopes are still required');
});

finishEvidenceSuite('v6.8.8.6 session 5A Gate F3: Spotlight filters (a filter stands in for the name; a bad one is never sent) and Vision tables (per-use grant, bytes deleted, tableText): all production assertions passed');
