// v6.8.8.5 session 3, Gate C1 — TIA's fact gathering for gemini-4-neon, from the pages Google actually serves (recorded 2026-12-03).
// Cause (Ty, 12-02): ai.google.dev/gemini-api/docs/* now 301s to aistudio.google.com/docs/*, a page drawn by its scripts; the page
// reader read 0 characters. The same address answers `Accept: text/markdown` with the page's Markdoc source.
//
// The chain here is the production one, with only the machine's edges faked:
//   fake search engine + fake page reader (reads 0 characters on aistudio.google.com, as the real reader did)
//   → the REAL scripts/tai-native/browser-web.mjs (createBrowserWeb: search, fetchMany, the text-form request, injected textFetch
//     answering with the recorded markdown) → the REAL nativeClient + dispatcher (web.search / web.fetch) → the REAL
//     analyst/live.ts liveWeb (provider-site searches first, `first` price page, markdownToReaderText, requestedUrl, the thrown
//     reason) → the REAL packet.ts preparePacket + the REAL web passage ranker (words only here; the launcher's embedder is off)
//   → a fake local model that plays a careful reader (below) → the real packet records.
// The fake reader never sees anything the offered passages do not hold: it answers a field only from a passage that states it
// for gemini-4-neon, and says not_found otherwise.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createRoot } from 'react-dom/client';
import { act, createElement } from 'react';
import { createBrowserWeb } from '../../scripts/tai-native/browser-web.mjs';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { resetDispatcherForTests, setDispatchInputsForTests } from '../../src/utils/tai/capabilities/dispatch';
import { rankWebPassages, setWebEmbedderForTests } from '../../src/utils/tai/browser/webLookup';
import { markdownToReaderText } from '../../src/utils/tai/browser/textForm';
import { setActivityTransportForTests } from '../../src/utils/tai/activity/client';
import { liveWeb, preparePacketFor, providerPricePages } from '../../src/utils/tai/analyst/live';
import { PASSAGES_PER_FIELD, priceOf, providerPage, type PacketWeb, type RankedPassage, type WebPage } from '../../src/utils/tai/analyst/packet';
import { resetPacketRunsForTests } from '../../src/utils/tai/analyst/runs';
import { loadAnalyst, setAnalystBackingForTests } from '../../src/utils/tai/analyst/store';
import type { LocalAsk, TypedQuestion } from '../../src/utils/tai/analyst/verify';
import { NewModelsSpace } from '../../src/components/NewModelsSpace';
import { PACKET_FIELDS, __resetDiscoveriesForTests, directModelDocUrls, candidateProblem, packetFor, pendingDiscoveries, providerSites, recordRawCatalog, unconfirmedPrices, type PacketField, type PacketFact } from '../../src/utils/modelDiscovery';
import { __resetIntakeForTests } from '../../src/utils/modelIntake';
import { PACKET_FIELD_QUESTION, packetFieldWords } from '../../src/utils/researchFindings';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never };
const FETCHED_AT = Date.UTC(2026, 11, 3, 15);
const MODEL = 'gemini-4-neon';
const FIXTURES = 'tests/live-session/fixtures/gemini-4-neon/raw-markdown/';
/** the launcher's own page limit (browser-web.mjs WEB_LIMITS.fetchMaxChars): a text form is cut to this many characters */
const LAUNCHER_PAGE_CHARS = 60_000;

// The seven recorded pages: Google's address (what a search returns, and what is asked) → the file, and where it landed.
const PAGES = {
  'pricing': 'pricing', 'models': 'models', 'models/gemini-4-neon': 'model-gemini-4-neon', 'thinking': 'thinking',
  'function-calling': 'function-calling', 'structured-output': 'structured-output', 'whats-new-gemini-4-neon': 'whats-new-gemini-4-neon',
} as const;
type Seg = keyof typeof PAGES;
const markdown = (seg: Seg) => readFileSync(`${FIXTURES}${PAGES[seg]}.md`, 'utf8');
const asked = (seg: string) => `https://ai.google.dev/gemini-api/docs/${seg}`;
const landed = (seg: string) => `https://aistudio.google.com/docs/${seg}`;
const moved = (url: string) => url.replace('aistudio.google.com', 'moved.example.test');
const segOf = (url: string) => /\/docs\/(.+)$/.exec(url)?.[1] as Seg | undefined;
/** What the search engine answers for each lookup group (Google's own pages, at the addresses its docs are known by). */
const RESULTS: Array<{ words: RegExp; segs: Seg[] }> = [
  { words: /context window/, segs: ['models/gemini-4-neon', 'models'] },
  { words: /reasoning effort/, segs: ['thinking', 'whats-new-gemini-4-neon'] },
  { words: /function calling/, segs: ['models/gemini-4-neon', 'function-calling', 'structured-output'] },
  { words: /API pricing/, segs: ['pricing', 'models/gemini-4-neon'] },
  { words: /aliases/, segs: ['models', 'models/gemini-4-neon'] },
];

// ── the fake machine edges: a search engine, the page reader, the text-form request, the launcher's HTTP ─────────────────
function machine(o: { textForm: boolean }) {
  const searches: string[] = [], readerAsks: string[][] = [], textAsks: string[] = [];
  let lastQuery = '';
  const invoke = async (op: string, args: Record<string, unknown> = {}) => {
    if (op === 'open') { lastQuery = decodeURIComponent(new URL(String(args.url)).searchParams.get('q') ?? ''); searches.push(lastQuery); return { result: { origin: '', title: '', loadMs: 1 } }; }
    if (op === 'results') {
      const hit = RESULTS.find(r => r.words.test(lastQuery));
      return { result: { method: 'engine', results: (hit?.segs ?? []).map(s => ({ title: `Google docs ${s}`, url: asked(s), snippet: '' })) } };
    }
    if (op === 'fetchPages') {
      const urls = args.urls as string[]; readerAsks.push(urls);
      // The real reader: the redirect lands on aistudio.google.com, a page whose scripts have not drawn anything: 0 characters.
      return { result: { fetchMs: 1, pages: urls.map(u => ({ url: landed(segOf(u) ?? ''), title: '', text: '', fullChars: 0, truncated: false, method: 'article', readyState: 'complete' })) } };
    }
    throw Object.assign(new Error('unknown-op'), { code: 'unknown-op' });
  };
  const textFetch = async (url: string) => {
    textAsks.push(url);
    const seg = segOf(url);
    if (!o.textForm || !seg || !(seg in PAGES) || !url.startsWith('https://ai.google.dev/')) return { ok: false, status: 404, url, headers: new Headers({ 'content-type': 'text/html' }), text: async () => '<html></html>' };
    return { ok: true, status: 200, url: landed(seg), headers: new Headers({ 'content-type': 'text/markdown; charset=utf-8' }), text: async () => markdown(seg) };
  };
  const web = createBrowserWeb({ invoke: invoke as never, now: () => FETCHED_AT, textFetch: textFetch as never });
  const json = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body }) as Response;
  const transport = (async (url: string, init?: { body?: string }) => {
    const body = init?.body ? JSON.parse(init.body) : {};
    if (url.endsWith('/tai/native/consent')) return json({ capabilities: [{ id: 'browser-read', armed: true }], log: [] });
    if (url.endsWith('/tai/native/web/search')) return json(await web.search({ query: body.query, taskId: body.taskId }));
    if (url.endsWith('/tai/native/web/fetch')) return json(await web.fetchMany({ urls: body.urls, taskId: body.taskId }));
    return json({}, 404);
  }) as typeof fetch;
  return { transport, searches, readerAsks, textAsks, web };
}
const dispatchInputs = () => ({ asOf: Date.now(), native: { apps: {} }, consent: { capabilities: [{ id: 'browser-read', kind: 'standing', armed: true }] },
  shortcuts: { version: 1, shortcuts: [], listedAt: null, folderMissing: null }, cloud: { appleCloud: false, autoEscalate: false, macgptShare: false },
  reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': false, 'TAI ChatGPT': false }, navigator: true }) as never;

setWebEmbedderForTests(null);   // words only: the launcher's sentence vectors are not here
globalThis.fetch = (async () => ({ ok: false, status: 404, json: async () => ({}) }) as Response) as typeof fetch;
setActivityTransportForTests((async () => ({ ok: true, status: 200, json: async () => ({ entry: { id: 'act-1' } }) }) as Response) as typeof fetch);
let mem: string | null = null;
const freshStore = async () => { mem = null; setAnalystBackingForTests({ load: async () => mem, save: async t => { mem = t; } }); await loadAnalyst(); };
const settle = (ms = 40) => new Promise(r => setTimeout(r, ms));

// ── the careful reader (the local model) ──────────────────────────────────────────────────────────────────────────────────
// For each field question: the value as an offered passage states it for THIS model, citing that passage, or not_found.
// The statements it knows how to read are written once here; each is matched against the passage text, never invented.
const NUM = String.raw`(\$\d[\d,]*(?:\.\d+)?)`;
const READS: Partial<Record<PacketField, (t: string) => string | null>> = {
  'pricing.input': t => new RegExp(`Standard, feature Input price:[^\\n]*?${NUM}`).exec(t)?.[1] ?? null,
  'pricing.output': t => new RegExp(`Standard, feature Output price[^\\n]*?${NUM}`).exec(t)?.[1] ?? null,
  'pricing.cachedInput': t => new RegExp(`Standard, feature Context caching price[^\\n]*?${NUM}`).exec(t)?.[1] ?? null,
  'reasoning.effortLevels': t => /model gemini-4-neon: default Thinking On \(\w+\); levels Supported ([a-z, ]+?)\./.exec(t)?.[1] ?? null,
  'reasoning.defaultEffort': t => /model gemini-4-neon: default Thinking On \((\w+)\);/.exec(t)?.[1] ?? /thinking level (\w+) \(default on gemini-4-neon/.exec(t)?.[1] ?? /Neon defaults to (\w+)/.exec(t)?.[1] ?? null,
  'temperature': t => /Remove sampling parameters:.*server ignores in-range custom values/.test(t) ? 'the server ignores in-range custom values' : null,
  'tools.functionCalling': t => /Function calling:? supported/i.test(t) ? 'yes' : null,
  'tools.structuredOutput': t => /Structured outputs:? supported/i.test(t) ? 'yes' : null,
  'limits.context': t => /Context window \(unified input and output token limit\) ([\d,]+)/.exec(t)?.[1] ?? null,
  'limits.maxOutput': t => /Max output ([\d,]+)/.exec(t)?.[1] ?? null,
  'modalities.input': t => /Inputs ([A-Za-z, ]+?) Output/.exec(t)?.[1] ?? null,
  'modalities.output': t => /Output (Text)\./.exec(t)?.[1] ?? null,
};
const fieldOf = (q: TypedQuestion) => (Object.keys(PACKET_FIELD_QUESTION) as PacketField[]).find(k => q.prompt.includes(`The fact: ${PACKET_FIELD_QUESTION[k]}.`))!;
const careful = () => {
  const reads: Array<{ field: PacketField; offered: string[]; answered: { value: string; source: string } }> = [];
  const ask: LocalAsk = async q => {
    const field = fieldOf(q);
    const passages = [...q.prompt.matchAll(/\[(W\d+)\]([^\n]*)\n<<<\n([\s\S]*?)\n>>>/g)].map(m => ({ label: m[1], head: m[2], text: m[3] }));
    let answered = { value: '', source: 'not_found' };
    for (const p of passages) {
      // For this model only: the passage, or the page it is from (its title and address are in the block), names gemini-4-neon.
      if (!/gemini-4-neon|Gemini 4 Neon/.test(`${p.head}\n${p.text}`)) continue;
      const v = READS[field]?.(p.text);
      if (v) { answered = { value: v, source: p.label }; break; }
    }
    reads.push({ field, offered: passages.map(p => p.head.trim()), answered });
    return field === 'tools.functionCalling' || field === 'tools.structuredOutput' ? { value: answered.value, source: answered.source } : answered;
  };
  return { ask, reads };
};

const neon = () => { __resetDiscoveriesForTests(); __resetIntakeForTests(); resetPacketRunsForTests(); recordRawCatalog('gemini', [{ id: MODEL, displayName: 'Gemini 4 Neon' }]); return { provider: 'gemini' as const, model: MODEL, firstSeenAt: FETCHED_AT, facts: { displayName: 'Gemini 4 Neon' } } as never; };
const factsOf = () => packetFor('gemini', MODEL)!.facts as Record<PacketField, PacketFact>;
const tiaFields = () => PACKET_FIELDS.filter(f => factsOf()[f].by === 'tia');

try {
  const SITES = providerSites('gemini', MODEL);
  console.log(`providerSites('gemini', '${MODEL}') = ${JSON.stringify(SITES)}; price pages = ${JSON.stringify(providerPricePages('gemini'))}`);

  // ── 1. the recorded pages → the packet ──────────────────────────────────────────────────────────────────────────────────
  let main: ReturnType<typeof machine>, mainReads: ReturnType<typeof careful>['reads'] = [];
  await provesAsync({ ...C, id: 'v6885.s3.c1.neon_facts_from_recorded_pages', evidence: 'production-behavior', sourceRef: 'browser-web.mjs text form → analyst/live.liveWeb (markdownToReaderText, requestedUrl, provider sites first, first price page) → packet.preparePacket → modelDiscovery' }, async () => {
    resetDispatcherForTests(); setDispatchInputsForTests(dispatchInputs); await freshStore();
    main = machine({ textForm: true }); setNativeTransportForTests(main.transport);
    const d = neon(), reader = careful(); mainReads = reader.reads;
    const run = await preparePacketFor(d, { ask: reader.ask });   // the real liveWeb, the real ranker
    assert.equal(run.state, 'done', run.text);

    // the reader (0 characters) was asked, the text form was asked at Google's own address, and the pages are the markdown
    /* v6.8.8.12 s3 (A1, rule 19): the model's own page and the price page at their known addresses are opened first (not served here,
       as recorded), then each group searches as before; the text form is asked at whatever address was asked. */
    const direct = directModelDocUrls('gemini', MODEL), searched = main.textAsks.filter(u => !direct.includes(u));
    assert.deepEqual(main.readerAsks[0], direct, 'its own page and the price page first');
    assert.ok(main.readerAsks.length >= 6, 'every group read its pages'); assert.ok(searched.length >= 5 && searched.every(u => u.startsWith('https://ai.google.dev/gemini-api/docs/')), `the text form is asked at the address asked: ${main.textAsks.join(' ')}`);
    // provider-site searches first, then (only if the sites gave fewer than three pages) the open web
    const groups = [/context window/, /reasoning effort/, /function calling/, /API pricing/, /aliases/];
    for (const g of groups) {
      const qs = main.searches.filter(q => g.test(q));
      assert.ok(qs.length >= 1 && /\bsite:\S+$/.test(qs[0]), `${g}: the first search is on a provider site (${qs[0]})`);
      assert.ok(qs.every((q, i) => i === 0 || /\bsite:/.test(q) || qs.slice(0, i).every(p => /\bsite:/.test(p))), 'open web only after the provider sites');
    }
    assert.ok(SITES.includes('google.dev') && SITES.includes('googleapis.com') && !SITES.includes('google.com'), `providerSites: ${SITES}`);
    // the price page LocAI knows (ai.google.dev) is read first for prices, whatever the search returns
    const pricingRead = main.readerAsks.find(u => u.includes(asked('pricing')))!;
    assert.equal(pricingRead[0], asked('pricing'), 'the known price page first'); assert.deepEqual(providerPricePages('gemini'), [asked('pricing')]);

    // prices. Gate N: Neon's input and output price ($3 / $15, Vercel, 2026-12-02) are now in LocAI's own table (its record), so they are KNOWN
    // when the model is discovered and are not read from a page. Cached input has no row in the table: it is read from the page, kept as a candidate and OFFERED.
    const p = packetFor('gemini', MODEL)!, f = factsOf();
    assert.deepEqual([f['pricing.input'].status, f['pricing.input'].value, f['pricing.input'].source], ['known', 3, 'LocAI pricing table (exact id)']);
    assert.deepEqual([f['pricing.output'].status, f['pricing.output'].value, f['pricing.output'].source], ['known', 15, 'LocAI pricing table (exact id)']);
    assert.equal(f['pricing.input'].candidate, undefined, 'a price LocAI already knows is not offered again');
    for (const [field, stated, amount] of [['pricing.cachedInput', '$0.15', 0.15]] as const) {
      const c = f[field].candidate!;
      assert.ok(c, `${field}: a candidate (${JSON.stringify(f[field])})`);
      assert.equal(c.stated, stated); assert.equal(c.amount, amount); assert.ok([landed('pricing'), landed('models/gemini-4-neon')].includes(c.sourceUrl), `the page it landed on: ${c.sourceUrl}`); assert.equal(c.requestedUrl, asked(segOf(c.sourceUrl)!), 'and the address Google answered for');
      assert.equal(candidateProblem(p, field), null, `${field}: nothing wrong with it`); assert.equal(f[field].status, 'unknown', 'not a known price until Ty confirms');
    }
    assert.deepEqual(unconfirmedPrices(p), ['pricing.cachedInput'], `offered for Ty to confirm: ${unconfirmedPrices(p)}`);
    // the text facts, each with its page
    const known = (field: PacketField, value: string | number) => { const x = f[field]; assert.equal(x.status, 'known', `${field}: ${JSON.stringify(x)}`); assert.equal(x.value, value, field); assert.ok(x.sourceUrl?.startsWith('https://aistudio.google.com/docs/'), `${field} page: ${x.sourceUrl}`); assert.equal(x.fetchedAt, FETCHED_AT); return x; };
    assert.equal(known('reasoning.effortLevels', 'low, medium, high, xhigh').sourceUrl, landed('thinking'));
    assert.equal(known('reasoning.defaultEffort', 'high').sourceUrl, landed('thinking'));
    assert.match(String(known('temperature', 'the server ignores in-range custom values').sourceUrl), /whats-new-gemini-4-neon$/);
    assert.equal(f['pricing.cachedInput'].candidate?.stated, '$0.15', 'cached input is offered again'); assert.equal(f['pricing.cachedInput'].candidate?.sourceUrl, landed('pricing')); assert.ok(unconfirmedPrices(p).includes('pricing.cachedInput'));
    assert.equal(known('tools.functionCalling', 'yes').sourceUrl, landed('models/gemini-4-neon'));
    // Structured output: the model page's capability card ("Structured outputs: supported") is offered and read as yes.
    assert.equal(known('tools.structuredOutput', 'yes').sourceUrl, landed('models/gemini-4-neon'));

    // every other field: found with its page, or unknown with a why (never a bare "unknown")
    const outcome: string[] = [];
    for (const field of tiaFields()) {
      const x = f[field];
      if (x.candidate) { outcome.push(`${field}=${x.candidate.stated} (${x.candidate.sourceUrl})`); continue; }
      if (x.status === 'known') { assert.ok(x.sourceUrl && x.fetchedAt, `${field} found with its page`); outcome.push(`${field}=${x.value} (${x.sourceUrl})`); continue; }
      assert.equal(x.status, 'unknown'); assert.ok(x.why && x.why.length > 5, `${field}: unknown with a why (${JSON.stringify(x)})`); assert.ok(x.source!.includes(x.why!), 'the stored source line carries it');
      assert.ok((x.pagesRead ?? []).length >= 1, `${field}: pages were read`); outcome.push(`${field}: UNKNOWN, why: ${x.why}`);
    }
    console.log(`neon outcomes (${outcome.length} fields TIA looked up):\n  ${outcome.join('\n  ')}`);
    // the reader only ever answered from a passage that said it
    for (const r of mainReads) if (r.answered.source !== 'not_found') assert.ok(r.offered.length >= 1);
  });

  // the working state: what she searches for and reads is said as it happens
  await provesAsync({ ...C, id: 'v6885.s3.c1.what_she_is_doing_is_said', evidence: 'production-behavior', sourceRef: 'analyst/live.liveWeb.read (seen) → runs.PacketRun searching/reading' }, async () => {
    resetDispatcherForTests(); setDispatchInputsForTests(dispatchInputs); await freshStore();
    const m = machine({ textForm: true }); setNativeTransportForTests(m.transport);
    const seen: Array<{ searching?: string; reading?: Array<{ url: string }> }> = [];
    const pages = await liveWeb('owner-intent', SITES).read('Gemini 4 Neon API pricing per million tokens', undefined, s => seen.push(s as never), [asked('pricing')]);
    assert.ok(seen[0].searching && /site:/.test(seen[0].searching), 'searching, on a provider site first');
    const reading = seen.find(s => s.reading)!.reading!;
    assert.equal(reading[0].url, asked('pricing'), 'the known price page is read first'); assert.ok(reading.length <= 3);
    const pricing = pages.find(p => p.url === landed('pricing'))!;
    assert.ok(pricing, `landed page: ${pages.map(p => p.url)}`); assert.equal(pricing.requestedUrl, asked('pricing'));
    assert.ok(/Gemini 4 Neon, Standard, feature Input price: .*\$3\.00/.test(pricing.text) && !/\{%/.test(pricing.text.slice(0, 20000)), 'markdown turned into the reader\'s text: a row is one sentence');
  });

  await provesAsync({ ...C, id: 'v6885.s3.c1.structured_output_is_read_when_the_model_page_line_is_the_one_offered', evidence: 'production-behavior', sourceRef: 'textForm.markdownToReaderText (badge words) → packet.preparePacket' }, async () => {
    resetDispatcherForTests(); setDispatchInputsForTests(dispatchInputs); await freshStore();
    const m = machine({ textForm: true }); setNativeTransportForTests(m.transport);
    const pages = await liveWeb('owner-intent', SITES).read('Gemini 4 Neon function calling structured outputs tools API', undefined, undefined, []);
    const model = pages.find(p => p.url === landed('models/gemini-4-neon'))!; assert.ok(model, 'the model page was read');
    const line = model.text.split('\n').find(l => /Structured outputs:? supported/i.test(l))!; assert.ok(line, 'the card became a line: "Structured outputs: supported"');
    await freshStore(); const d = neon();
    const offer: PacketWeb = { pagesOn: async () => true, read: async q => /function calling/.test(q) ? [model] : [], rank: async (_q, ps) => [{ label: 'W1', text: line, page: ps[0] }] };
    const run = await preparePacketFor(d, { ask: careful().ask, web: offer });
    const x = factsOf()['tools.structuredOutput'];
    assert.equal(run.state, 'done'); assert.equal(x.status, 'known'); assert.equal(x.value, 'yes'); assert.equal(x.sourceUrl, landed('models/gemini-4-neon'));
    assert.equal(factsOf()['tools.functionCalling'].value, 'yes');
  });

  // ── (a) the cause: the reader's 0 characters, no text form ──────────────────────────────────────────────────────────────
  await provesAsync({ ...C, id: 'v6885.s3.c1.a_thin_page_without_the_text_form_is_no_page_with_a_why', evidence: 'production-behavior', sourceRef: 'browser-web.mjs (no text form) → live.liveWeb.read throws → packet.preparePacket (why, read once more)' }, async () => {
    resetDispatcherForTests(); setDispatchInputsForTests(dispatchInputs); await freshStore();
    const m = machine({ textForm: false }); setNativeTransportForTests(m.transport);
    const d = neon(), reader = careful();
    const run = await preparePacketFor(d, { ask: reader.ask });
    assert.equal(run.state, 'done'); assert.ok(m.textAsks.length >= 5, 'the text form was asked, and answered with a page that is not markdown');
    const f = factsOf();
    for (const field of tiaFields()) {
      const x = f[field];
      assert.equal(x.status, 'unknown', `${field}: nothing was readable`); assert.deepEqual(x.pagesRead, [], `${field}: no page loaded`);
      assert.match(x.why!, /none of the [123] pages? loaded \(.*aistudio\.google\.com read empty/, `${field} says why`); assert.match(x.source!, /no page loaded; none of the/);
    }
    assert.equal(reader.reads.length, 0, 'the reader was never asked: there was nothing to read');
    assert.ok(m.readerAsks.length >= 10, `each group was read once more after the others (${m.readerAsks.length} reads for 5 groups)`);
    assert.equal(unconfirmedPrices(packetFor('gemini', MODEL)!).length, 0);
  });

  // ── PacketWeb fakes for the proofs below ────────────────────────────────────────────────────────────────────────────────
  const pageOf = (seg: Seg, requested: boolean): WebPage => ({ url: landed(seg), requestedUrl: requested ? asked(seg) : undefined, title: markdown(seg).match(/^# (.+)$/m)?.[1] ?? seg, fetchedAt: FETCHED_AT, text: markdownToReaderText(markdown(seg).slice(0, LAUNCHER_PAGE_CHARS)) }) as WebPage;
  const wordRank: PacketWeb['rank'] = (q, pages, limit) => liveWeb('owner-intent', SITES).rank(q, pages, limit);   // the real ranker (words only: no embedder here)
  const fakeWeb = (read: (q: string) => WebPage[] | Error): PacketWeb => ({ pagesOn: async () => true, rank: wordRank,
    read: async q => { const r = read(q); if (r instanceof Error) throw r; return r; } });
  const onlyPricing = (pages: WebPage[]) => fakeWeb(q => /API pricing/.test(q) ? pages : []);

  await provesAsync({ ...C, id: 'v6885.s3.c1.structured_output_pool_has_the_model_page_line', evidence: 'production-behavior', sourceRef: 'packet.preparePacket (ranks by the question and by the fact\u2019s name, merges) + live.liveWeb.rank (each page\u2019s best passage first) + researchFindings.packetFieldWords' }, async () => {
    const model = pageOf('models/gemini-4-neon', true), feature = pageOf('structured-output', true);
    const q = `Gemini 4 Neon ${PACKET_FIELD_QUESTION['tools.structuredOutput']}`, byName = `Gemini 4 Neon ${packetFieldWords('tools.structuredOutput')}`;
    assert.match(byName, /structured output/i);
    const holdsCard = (ps: Array<{ text: string; page: WebPage }>) => ps.some(r => r.page.url === model.url && /Structured outputs:? supported/i.test(r.text));
    // before: the question alone, both pages ranked together, the 4 offered: the feature page's code samples fill it
    const docs = [model, feature].map((p, i) => ({ docId: `p${i}`, url: p.url, title: p.title, origin: '', text: p.text, chars: p.text.length, fullChars: p.text.length, truncated: false, method: 'analyst', textSha256: '', fetchedAt: p.fetchedAt, loadMs: 0, fetchMs: 0 }) as never);
    const old = (await rankWebPassages(q, docs, { limit: PASSAGES_PER_FIELD * 3 })).passages.slice(0, PASSAGES_PER_FIELD);
    assert.ok(!old.some(x => /Structured outputs:? supported/i.test(x.text)), 'question only, pages together: the model page\u2019s capabilities line is not offered');
    // after: the real liveWeb ranker (each page\u2019s best first), by the question and by the name, merged
    const web = liveWeb('owner-intent', SITES);
    const byQuestion = await web.rank(q, [model, feature], PASSAGES_PER_FIELD * 3), named = await web.rank(byName, [model, feature], PASSAGES_PER_FIELD * 3);
    assert.ok(holdsCard(named), 'ranked by the fact\u2019s name: the model page\u2019s capabilities line is in the pool');
    assert.ok(holdsCard([...byQuestion, ...named]), 'the merged pool holds it');
    // The front of a pool is each page's own best passage (ranked alone), a page whose ranking fell back to its opening puts nothing
    // in front, then the together-ranking. By the question, the model page matches nothing (its alone-best is the opening) so the
    // feature page's samples are all there is; by the fact's name, the model page's capabilities line is its best and is in front.
    const aloneQ = await web.rank(q, [model], 1);
    assert.match(aloneQ[0].text, /^AI Agent Context/, 'by the question the model page falls back to its opening');
    assert.ok(byQuestion.every(r => r.page.url === feature.url), 'so the question\u2019s pool is the feature page only');
    const aloneN = await web.rank(byName, [model], 1);
    assert.match(aloneN[0].text, /Structured outputs:? supported/i, 'by the name the model page\u2019s best is its capabilities line');
    assert.ok(named.slice(0, 2).some(r => r.text === aloneN[0].text && r.page.url === model.url), 'and it is in front of the name\u2019s pool');
  });

  proves({ ...C, id: 'v6885.s3.c1.textForm_a_capability_card_is_one_line', evidence: 'production-behavior', sourceRef: 'textForm.markdownToReaderText (card section: title + badge)' }, () => {
    const md = '# Model\n\n{% section %}\n[**Structured outputs**](/docs/structured-output)\n\n{% badge type="supported" /%}\n\n{% /section %}\n\n{% section %}\n[**Live API**](/docs/live-api)\n\n{% badge type="not-supported" /%}\n\n{% /section %}\n\n{% section %}\n[**Thinking**](/docs/thinking)\n\n{% badge label=Supported (low, medium, high, xhigh) type="supported" /%}\n\n{% /section %}\n';
    const lines = markdownToReaderText(md).split('\n');
    assert.ok(lines.includes('Structured outputs: supported'), JSON.stringify(lines));
    assert.ok(lines.includes('Live API: not-supported') || lines.some(l => /^Live API:? not.supported/i.test(l)), JSON.stringify(lines));
    assert.ok(lines.some(l => /^Thinking:? Supported \(low, medium, high, xhigh\)/.test(l)), JSON.stringify(lines));
    assert.match(pageOf('models/gemini-4-neon', true).text, /Structured outputs:? supported/i, 'on the recorded page (inside the table cell)');
  });

  // ── (b) the provider's redirect ─────────────────────────────────────────────────────────────────────────────────────────
  await provesAsync({ ...C, id: 'v6885.s3.c1.b_a_price_on_aistudio_needs_the_address_that_led_there', evidence: 'production-behavior', sourceRef: 'packet.providerPage + preparePacket (not-provider-page) + modelDiscovery.candidateProblem' }, async () => {
    /* v6.8.8.12 s3 (A1, rule 19): aistudio.google.com is now held as Google's documentation host (modelDiscovery.directModelDocUrls), so
       the redirect rule is proved with a page that moved to a host LocAI does not hold; google.com as a whole is still not Google's own. */
    assert.equal(providerPage({ url: landed('pricing') }, SITES), true, 'its documentation host');
    assert.equal(providerPage({ url: 'https://www.google.com/x' }, SITES), false, 'google.com is not');
    assert.equal(providerPage({ url: moved(landed('pricing')) }, SITES), false, 'a host LocAI does not hold for Gemini');
    assert.equal(providerPage({ url: moved(landed('pricing')), requestedUrl: asked('pricing') }, SITES), true, 'reached from ai.google.dev: the provider said where its page is');
    assert.equal(providerPage({ url: 'https://example.test/x', requestedUrl: 'https://example.test/y' }, SITES), false, 'a redirect from anywhere else is no proof');
    const ask = careful();

    await freshStore(); const dOld = neon();
    const old = await preparePacketFor(dOld, { ask: ask.ask, web: onlyPricing([{ ...pageOf('pricing', false), url: moved(landed('pricing')) }]) });
    const fo = factsOf();
    assert.equal(fo['pricing.cachedInput'].candidate, undefined, 'without requestedUrl: dropped'); assert.equal(old.result!.dropped['not-provider-page'], 1, 'cached input only: input and output are in LocAI\'s table (Gate N) and are not read');
    assert.match(fo['pricing.cachedInput'].why!, /\$0\.15 was read on moved\.example\.test, which is not the provider’s own site/);
    assert.deepEqual(unconfirmedPrices(packetFor('gemini', MODEL)!), []);

    await freshStore(); const dNew = neon();
    const kept = await preparePacketFor(dNew, { ask: ask.ask, web: onlyPricing([{ ...pageOf('pricing', true), url: moved(landed('pricing')) }]) });
    const fk = factsOf();
    assert.equal(fk['pricing.cachedInput'].candidate?.stated, '$0.15');
    assert.equal(kept.result!.dropped['not-provider-page'], undefined);
    assert.deepEqual(unconfirmedPrices(packetFor('gemini', MODEL)!), ['pricing.cachedInput']);
    // a candidate kept without the address that led there is not offered, and says why (the card reads this)
    const p = packetFor('gemini', MODEL)!;
    const noAddress = { ...p, facts: { ...p.facts, 'pricing.cachedInput': { ...p.facts['pricing.cachedInput'], candidate: { ...p.facts['pricing.cachedInput'].candidate!, requestedUrl: undefined } } } };
    assert.match(candidateProblem(noAddress as never, 'pricing.cachedInput')!, /\$0\.15 on a page that is not gemini’s own/);
  });

  // ── (c) the price is checked by its amount; several amounts are told apart by the clause that names this price ────────────
  proves({ ...C, id: 'v6885.s3.c1.c_priceOf_amount_not_unit_and_the_clause_decides', evidence: 'production-behavior', sourceRef: 'packet.priceOf' }, () => {
    const row = 'Gemini 4 Neon, Standard: input price $3.00, output price $15.00.';
    assert.deepEqual(priceOf('pricing.input', '$3.00 / $15.00', row), { stated: '$3.00' }, 'the clause naming the input price');
    assert.deepEqual(priceOf('pricing.output', '$3.00 / $15.00', row), { stated: '$15.00' }, 'and the one naming the output price');
    assert.deepEqual(priceOf('pricing.input', '$3.00', row), { stated: '$3.00' }, 'one amount: as it is');
    const unsaid = priceOf('pricing.input', '$3.00 / $15.00', 'Gemini 4 Neon, Standard: $3.00 or $15.00 depending on the tier.');
    assert.ok('why' in unsaid && /2 prices were read \(\$3\.00, \$15\.00\) and the page does not say which one/.test(unsaid.why), JSON.stringify(unsaid));
    // The recorded pricing page lays a row out as "feature Input price: free Tier Not available; paid Tier, per 1M tokens in USD $3.00."
    const lines = pageOf('pricing', true).text.split('\n');
    const inRow = lines.find(l => /^Gemini 4 Neon, Standard, feature Input price/.test(l))!, outRow = lines.find(l => /^Gemini 4 Neon, Standard, feature Output price/.test(l))!;
    assert.ok(inRow && outRow);
    assert.deepEqual(priceOf('pricing.input', '$3.00 / $15.00', inRow), { stated: '$3.00' }, 'the recorded input row, whole');
    assert.deepEqual(priceOf('pricing.output', '$3.00 / $15.00', outRow), { stated: '$15.00' }, 'the recorded output row');
    // the thinking badge's unquoted label keeps its levels (the model page)
    assert.match(pageOf('models/gemini-4-neon', true).text, /Supported \(low, medium, high, xhigh\)/);
  });

  await provesAsync({ ...C, id: 'v6885.s3.c1.c_a_value_with_its_unit_passes_when_the_passage_lacks_the_unit', evidence: 'production-behavior', sourceRef: 'packet.preparePacket (checked amount) ← priceOf' }, async () => {
    // The passage has the price and no "1M": the unit stood in the table's header (as on the recorded page when a row is cut off).
    // Gate N: input and output are in LocAI's table and are not read; the same checks run on cached input, the one price still read from a page.
    const bare: WebPage = { url: landed('pricing'), requestedUrl: asked('pricing'), title: 'Gemini Developer API pricing', fetchedAt: FETCHED_AT, text: 'Gemini 4 Neon, Standard, feature Context caching price: free Tier Not available; paid Tier $0.15.' };
    assert.ok(!/1M/.test(bare.text));
    const F = 'pricing.cachedInput';
    const unit: LocalAsk = async q => fieldOf(q) === F ? { value: '$0.15 / 1M tokens', source: 'W1' } : { value: '', source: 'not_found' };
    await freshStore(); const d = neon();
    const run = await preparePacketFor(d, { ask: unit, web: onlyPricing([bare]) });
    const f = factsOf();
    assert.equal(f[F].candidate?.stated, '$0.15 / 1M tokens', 'kept as stated, checked by its amount: the unit is not looked for in the passage'); assert.equal(f[F].candidate?.amount, 0.15);
    assert.equal(run.result!.dropped['number-not-in-passage'], undefined, '"1M" (1,000,000) is not looked for in the passage');
    // and a wrong amount is still not kept
    const wrong: LocalAsk = async q => fieldOf(q) === F ? { value: '$7.00 / 1M tokens', source: 'W1' } : { value: '', source: 'not_found' };
    await freshStore(); const d2 = neon();
    const r2 = await preparePacketFor(d2, { ask: wrong, web: onlyPricing([bare]) });
    assert.equal(factsOf()[F].candidate, undefined); assert.equal(r2.result!.dropped['number-not-in-passage'], 1);
    assert.match(factsOf()[F].why!, /“\$7\.00 \/ 1M tokens” was read but its number is not in the passage it cited/);
    // "$4.00" is not a price on this page ("Gemini 4 Neon" holds a 4, not a price): dropped, and the why says so
    const four: LocalAsk = async q => fieldOf(q) === F ? { value: '$4.00', source: 'W1' } : { value: '', source: 'not_found' };
    await freshStore(); const d4 = neon();
    const r4 = await preparePacketFor(d4, { ask: four, web: onlyPricing([bare]) });
    assert.equal(factsOf()[F].candidate, undefined); assert.equal(r4.result!.dropped['number-not-in-passage'], 1);
    assert.match(factsOf()[F].why!, /“\$4\.00” was read but the passage it cited shows no such price/);
    // (several amounts told apart by the clause naming a price: proved on priceOf above, for input and output)
  });

  // ── (d) the card says why ───────────────────────────────────────────────────────────────────────────────────────────────
  await provesAsync({ ...C, id: 'v6885.s3.c1.d_the_card_shows_why_a_fact_is_unknown', evidence: 'production-mount', sourceRef: 'NewModelsSpace FactLine (li[data-fact] [data-fact-why]) ← modelIntake.factTable ← packet.preparePacket why + candidateProblem' }, async () => {
    __resetDiscoveriesForTests(); __resetIntakeForTests(); resetPacketRunsForTests(); await freshStore();
    recordRawCatalog('gemini', ['gemini-4-unwired-fixture']);   // a permanent unwired fixture id: the real Neon is a job's, not a card's
    const id = 'gemini-4-unwired-fixture';
    const target = pendingDiscoveries().find(x => x.model === id)!; assert.ok(target, 'detected');
    const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
    await act(async () => { root.render(createElement(NewModelsSpace)); await settle(60); });
    try {
      const card = () => host.querySelector(`[data-discovery="gemini:${id}"]`) as HTMLElement;
      assert.ok(card(), 'the card');
      // the group that could not be read says why; the group that was read but did not have it says that
      const priced: WebPage = { url: moved(landed('pricing')), title: 'Pricing', fetchedAt: FETCHED_AT, text: `${id}, Standard: input price $3.00.` };   // read on a host that is not Google's, no address that led there
      const web = fakeWeb(q => /context window/.test(q) ? new Error('none of the 3 pages loaded (aistudio.google.com read empty)') : /API pricing/.test(q) ? [priced] : []);
      const ask: LocalAsk = async q => fieldOf(q) === 'pricing.input' ? { value: '$3.00', source: 'W1' } : { value: '', source: 'not_found' };
      await act(async () => { await preparePacketFor(target, { web, ask }); await settle(60); });
      /* v6.8.8.12 s3 (A3, rule 19): one table; a fact somebody looked for and did not find is Missing, with why. */
      const line = (f: string) => card().querySelector(`[data-fact="${f}"]`) as HTMLElement;
      const why = (f: string) => line(f).querySelector('[data-fact-why]')?.textContent ?? '';
      assert.equal(line('limits.context').getAttribute('data-state'), 'missing');
      assert.match(line('limits.context').textContent!, /Context windownot known.*none of the 3 pages loaded \(aistudio\.google\.com read empty\).*Missing/);
      assert.match(why('limits.maxOutput'), /none of the 3 pages loaded/);
      // a price that was read and failed a check (here: a host that is not Google's) shows it was FOUND and why it is not offered
      assert.equal(line('pricing.input').getAttribute('data-state'), 'missing');
      assert.match(why('pricing.input'), /\$3\.00 was read on moved\.example\.test, which is not the provider’s own site/);
      assert.match(why('pricing.output'), /the pages read do not state it for this model/);
      // the stored fact holds the same words
      assert.match(packetFor('gemini', id)!.facts['limits.context'].why!, /none of the 3 pages loaded/);
    } finally { await act(async () => root.unmount()); host.remove(); }
  });
} finally { setAnalystBackingForTests(null); setNativeTransportForTests(null); setDispatchInputsForTests(null); resetDispatcherForTests(); }
finishEvidenceSuite('v6.8.8.5 session 3 Gate C1 — TIA\'s facts for gemini-4-neon from the recorded pages');
