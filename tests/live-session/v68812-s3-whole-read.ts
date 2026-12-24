// v6.8.8.12 session 3 (A1): a new model's own page and its provider's price page are opened at their known addresses; a frontier
// reader gets them whole and is asked once, and every fact is held against the page's own words; the free path reads the same pages
// first and searches only for what they did not say. The pages are the providers' real ones (tests/support/modelPages.ts). The
// reader, the web and the free brain are stubs. No network, no Mac, no model, no dates that depend on today. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { checkWhole, fitPages, readWhole, wholeQuestion, WHOLE_CHARS } from '../../src/utils/tai/analyst/wholeRead';
import { factKey, preparePacket, PACKET_LOOKUPS, type PacketDeps, type PacketModel, type PacketWeb, type RankedPassage, type WebPage } from '../../src/utils/tai/analyst/packet';
import { directModelDocUrls, providerSites, PACKET_FIELDS, type PacketFact, type PacketField } from '../../src/utils/modelDiscovery';
import type { LocalAsk, TypedQuestion } from '../../src/utils/tai/analyst/verify';
import { OPUS_PAGE, CLAUDE_PRICES, GROK_PAGE, type PageText } from '../support/modelPages';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const at = Date.UTC(2026, 11, 23, 15), page = (p: PageText): WebPage => ({ ...p, fetchedAt: at });
const M: PacketModel = { key: 'anthropic:claude-opus-5-6', provider: 'anthropic', model: 'claude-opus-5-6', displayName: 'Claude Opus 5.6', providerSites: providerSites('anthropic'), directPages: directModelDocUrls('anthropic', 'claude-opus-5-6') };
const G: PacketModel = { key: 'xai:grok-4.7', provider: 'xai', model: 'grok-4.7', providerSites: providerSites('xai'), directPages: directModelDocUrls('xai', 'grok-4.7') };
const own = page(OPUS_PAGE), prices = page(CLAUDE_PRICES);

/* [field, value as the reader gave it, the words it quotes, the page it quotes, the refusal (null: kept)] */
const T: Array<[PacketField, string, string, WebPage, string | null]> = [
  ['pricing.input', '$4 / MTok', 'Input $4 / MTok', own, null], ['pricing.output', '$20 / MTok', 'Output $20 / MTok', own, null],
  ['pricing.output', '$20 / MTok', 'Input $4 / MTok Output $20 / MTok 5m cache write $5 / MTok', own, null],
  ['pricing.input', '$5 / MTok', '5m cache write $5 / MTok', own, 'other-price'], ['pricing.cachedInput', '$0.20 / MTok', 'Cache read $0.20 / MTok', own, null],
  ['pricing.cachedInput', '$8 / MTok', '1h cache write $8 / MTok', own, 'other-price'],
  ['pricing.input', '$8', 'Model Claude Fable 5.2: column 2 1M; column 3 128K; column 4 $8 / $40', own, 'wrong-row'], ['pricing.input', '$8', 'column 4 $8 / $40', own, 'wrong-row'],
  ['pricing.input', '$4 / MTok', 'Claude Opus 5.6 For long-running agentic coding and knowledge work: input $4 / MTok; output $20 / MTok', prices, null],
  ['pricing.input', '$2 / MTok', 'Claude Opus 5.6 For long-running agentic coding and knowledge work: input $2 / MTok; output $10 / MTok', prices, 'other-price'],
  ['pricing.output', '$40 USD / MTok', 'Model Claude Opus 5.6: input $8 USD / MTok; output $40 USD / MTok.', prices, 'other-price'],
  ['pricing.input', '$2 / MTok', 'Name Claude Sonnet 5.5: input $2 / MTok; output $10 / MTok', prices, 'wrong-row'],
  ['limits.context', '1M tokens', 'Context window 1M tokens', own, null], ['limits.maxOutput', '128K tokens', 'Max output 128K tokens', own, null],
  ['modalities.input', 'Text and images → text', 'Input → output Text and images → text', own, null], ['modalities.output', 'Input → output Text and images → text', 'Input → output Text and images → text', own, null],
  ['thinking', 'Adaptive (always on)', 'Thinking Adaptive (always on)', own, null], ['reasoning.defaultEffort', 'medium', 'Default effort medium', own, null],
  ['lifecycle.deprecation', 'Not sooner than December 21, 2027', 'Retirement Not sooner than December 21, 2027', own, null],
  ['tools.hosted', 'Which built-in tools the provider runs for it', 'Tools', own, 'not-its-type'], ['limits.context', '2M tokens', 'Context window 2M tokens', own, 'quote-not-on-page'],
];

/* what the stub reader says when it has read the own page: every kept row of the table that quotes it */
const SAID: Partial<Record<PacketField, [string, string]>> = Object.fromEntries(T.filter(t => t[4] === null && t[3] === own).map(t => [t[0], [t[1], t[2]]]));
const answerOf = (said: Partial<Record<PacketField, [string, string]>>, label: string) => Object.fromEntries(Object.entries(said).flatMap(([f, v]) => { const k = factKey(f as PacketField); return [[k, v![0]], [`${k}_quote`, v![1]], [`${k}_page`, label]]; }));

interface Seen { opened: string[][]; reads: string[]; asks: Array<{ q: TypedQuestion; search: boolean }> }
/** A world of pages: `open` gives back the ones asked for that exist (a 404 is simply absent), `read` the search's. */
function world(o: { pages?: WebPage[]; found?: WebPage[]; model?: PacketModel; facts?: Partial<Record<PacketField, PacketFact>>; web?: boolean } = {}) {
  const seen: Seen = { opened: [], reads: [], asks: [] }, facts = o.facts ?? {}, exists = o.pages ?? [own, prices];
  const web: PacketWeb = {
    pagesOn: async () => o.web ?? true,
    open: async urls => { seen.opened.push([...urls]); return exists.filter(p => urls.includes(p.url)); },
    read: async query => { seen.reads.push(query); return o.found ?? []; },
    rank: async (_q, pages) => pages.map((p, i): RankedPassage => ({ label: `W${i + 1}`, text: p.text, page: p })),
  };
  const d: PacketDeps = { model: o.model ?? M, web, ask: async () => ({ value: '', source: 'not_found' }), now: () => at, facts: () => facts, writeFact: (f, x) => { facts[f] = x; }, writeFinding: async () => true };
  return { d, seen, facts };
}
const whole = (w: ReturnType<typeof world>, reply: (q: TypedQuestion, search: boolean) => Record<string, unknown>): PacketDeps => ({ ...w.d, whole: { label: 'Claude', ask: async (q, { search }) => { w.seen.asks.push({ q, search }); return reply(q, search); } } });
const kept = (facts: Partial<Record<PacketField, PacketFact>>) => Object.entries(facts).filter(([, f]) => f!.status === 'known' || f!.candidate).map(([k]) => k);

proves({ ...C, id: 'v68812.s3.whole.each_fact_is_held_against_the_page', sourceRef: 'analyst/wholeRead.checkWhole' }, () => {
  for (const [f, value, quote, pg, code] of T) { const r = checkWhole(f, { value, quote, page: pg }, M); assert.equal(r.ok ? null : r.code, code, `${f} "${value}" from "${quote}": ${r.ok ? r.value : r.why}`); }
  assert.equal(checkWhole('pricing.input', { value: '$4', quote: 'Input $4 / MTok', page: undefined }, M).ok, false, 'a fact on no page LocAI opened is refused');
  const arrow = checkWhole('modalities.input', { value: 'Text and images → text', quote: 'Input → output Text and images → text', page: own }, M);
  assert.equal(arrow.ok && arrow.value, 'Text and images', 'what it takes is the left of the arrow');
});

proves({ ...C, id: 'v68812.s3.whole.another_providers_real_page_reads', sourceRef: 'analyst/wholeRead.checkWhole' }, () => {
  for (const [field, value, quote] of [['pricing.input', '$2.00 / 1M tokens', 'Input $2.00 / 1M tokens'], ['pricing.cachedInput', '$0.50 / 1M tokens', 'Column 1 is Cached input tokens; column 2 is $0.50 / 1M tokens.'], ['limits.context', '500,000 tokens', 'Context window 500,000 tokens'], ['modalities.input', 'Text, Image → Text', 'Text, Image → Text'], ['reasoning.effortLevels', 'low, medium, high, xhigh', 'Reasoning efforts; column 2 is low, medium, high, xhigh · default high']] as const) {
    const r = checkWhole(field, { value, quote, page: page(GROK_PAGE) }, G); assert.ok(r.ok, `${field}: ${r.ok ? '' : r.why}`);
  }
});

proves({ ...C, id: 'v68812.s3.whole.the_pages_are_given_whole_within_the_budget', sourceRef: 'analyst/wholeRead.fitPages / wholeQuestion' }, () => {
  const shown = fitPages([own, prices], M);
  assert.deepEqual(shown.map(s => s.text), [own.text.trim(), prices.text.trim()], 'two ordinary pages go whole');
  const tight = fitPages([own, prices], M, 6000);
  assert.ok(tight.reduce((n, s) => n + s.text.length, 0) <= 6000);
  assert.equal(tight[0]!.text, own.text.trim(), 'the model\'s own page comes first');
  assert.ok(tight[1]!.text.includes('input $4 / MTok'), 'the price page keeps the row naming the model');
  /* two long pages, the rows naming the model far down each: within 32,000 characters and the rows are still there */
  const filler = (tag: string) => Array.from({ length: 600 }, (_, i) => `${tag} paragraph ${i} about something else entirely, at some length, to fill the page up.`).join('\n');
  const long = [own, prices].map((p, i) => ({ ...p, text: `${filler(`a${i}`)}\nClaude Opus 5.6 row ${i}: input $4 / MTok\n${filler(`b${i}`)}` }));
  const cut = fitPages(long, M);
  assert.equal(WHOLE_CHARS, 32_000);
  assert.ok(cut.reduce((n, s) => n + s.text.length, 0) <= WHOLE_CHARS, `${cut.map(s => s.text.length)}`);
  assert.ok(cut[0]!.text.includes('Claude Opus 5.6 row 0') && cut[0]!.text.includes('[…]'), 'the cut is marked');
  const q = wholeQuestion(M, ['pricing.input'], shown);
  assert.ok(q.prompt.includes('Input $4 / MTok') && q.prompt.includes('[P2]') && q.prompt.includes(prices.url));
  assert.equal(q.instructions.includes('web search'), false);
  assert.ok(wholeQuestion(M, ['pricing.input'], shown, true).instructions.includes('web search'));
});

await provesAsync({ ...C, id: 'v68812.s3.whole.one_question_for_every_missing_fact', sourceRef: 'analyst/wholeRead.readWhole' }, async () => {
  const w = world();
  const r = await readWhole(whole(w, () => answerOf(SAID, 'P1')));
  assert.deepEqual(w.seen.opened, [M.directPages], 'its own page and the price page, at their known addresses');
  assert.equal(w.seen.reads.length, 0, 'nothing is searched when its own page opened');
  assert.equal(w.seen.asks.length, 1); assert.equal(w.seen.asks[0]!.search, false); assert.equal(r.asked, 1);
  const asked = w.seen.asks[0]!.q.schema.fields.map(f => f.name);
  for (const f of PACKET_FIELDS) assert.ok(asked.includes(factKey(f)), `${f} is asked in the one question`);
  assert.equal(w.facts['limits.context']!.value, 1_000_000);
  assert.equal(w.facts['limits.context']!.status, 'known'); assert.equal(w.facts['thinking']!.sourceUrl, own.url);
  assert.equal(w.facts['pricing.input']!.status, 'unknown', 'a price waits for him');
  assert.ok(w.facts['pricing.input']!.candidate?.passage?.includes('Output $20'), 'the passage kept is the page\'s own text around the quote');
  assert.equal(w.facts['tools.hosted']!.status, 'unknown');
  /* a fact he already typed is not asked again */
  const mine = world({ facts: { thinking: { value: 'mine', status: 'known', by: 'ty', source: 'Ty' } as PacketFact } });
  await readWhole(whole(mine, () => ({})));
  assert.equal(mine.seen.asks[0]!.q.schema.fields.some(f => f.name === 'thinking'), false);
  assert.equal(mine.facts.thinking!.value, 'mine');
});

/* The model's own page did not open: one free search, and the reader may search for itself. */
const blog: WebPage = { url: 'https://example.test/opus', title: 'A blog', text: 'Claude Opus 5.6 is out.', fetchedAt: at };
await provesAsync({ ...C, id: 'v68812.s3.whole.no_own_page_one_search_and_the_readers_address_is_opened_first', sourceRef: 'analyst/wholeRead.readWhole (search, named addresses)' }, async () => {
  const elsewhere = { ...own, url: 'https://platform.claude.com/docs/en/models/opus-5-6/found-by-the-reader' };
  const w = world({ pages: [elsewhere], found: [blog] });
  const r = await readWhole(whole(w, () => answerOf({ 'limits.context': SAID['limits.context']! }, elsewhere.url)));
  assert.equal(w.seen.reads.length, 1, 'one free search'); assert.match(w.seen.reads[0]!, /Claude Opus 5\.6/);
  assert.equal(w.seen.asks.length, 1); assert.equal(w.seen.asks[0]!.search, true, 'the reader may use its provider\'s web search');
  assert.deepEqual(w.seen.opened[1], [elsewhere.url], 'the address it named is opened by LocAI before its words count');
  assert.equal(w.facts['limits.context']!.status, 'known'); assert.equal(w.facts['limits.context']!.sourceUrl, elsewhere.url);
  assert.equal(r.fields.find(f => f.field === 'limits.context')!.state, 'found');
});

await provesAsync({ ...C, id: 'v68812.s3.whole.a_foreign_address_is_refused', sourceRef: 'analyst/wholeRead.readWhole (onSites)' }, async () => {
  const foreign = { ...own, url: 'https://example.test/claude-opus-5-6' };
  const w = world({ pages: [foreign], found: [] });
  const r = await readWhole(whole(w, () => answerOf({ 'limits.context': SAID['limits.context']! }, foreign.url)));
  assert.equal(w.seen.opened.length, 1, 'only the direct pages were opened; the foreign address never is');
  assert.equal(w.facts['limits.context']!.status, 'unknown');
  assert.equal(r.fields.find(f => f.field === 'limits.context')!.dropped, 'unknown-label');
  assert.equal(r.dropped['unknown-label'], 1);
});

await provesAsync({ ...C, id: 'v68812.s3.whole.a_search_that_finds_its_page_needs_no_reader_search', sourceRef: 'analyst/wholeRead.readWhole' }, async () => {
  const w = world({ pages: [], found: [blog, own] });
  await readWhole(whole(w, () => answerOf(SAID, 'P1')));
  assert.equal(w.seen.asks[0]!.search, false);
  assert.ok(w.seen.asks[0]!.q.prompt.includes('[P1] Claude Opus 5.6 - Claude Platform Docs'), 'the provider\'s page of the model is P1');
  assert.equal(w.seen.asks[0]!.q.prompt.includes('example.test'), false, 'another site\'s page is not given to the reader');
});

await provesAsync({ ...C, id: 'v68812.s3.whole.a_reader_that_did_not_answer_changes_nothing', sourceRef: 'analyst/wholeRead.readWhole (reader throws)' }, async () => {
  const before: Partial<Record<PacketField, PacketFact>> = { thinking: { value: 'Adaptive', status: 'known', by: 'tia', source: 'a page' } as PacketFact, 'limits.context': { value: null, status: 'unknown', by: 'tia', source: 'looked' } as PacketFact };
  const w = world({ facts: structuredClone(before) });
  await assert.rejects(readWhole(whole(w, () => { throw new Error('529 overloaded'); })), /Claude did not answer \(529 overloaded\)\. Nothing on the card changed/);
  assert.deepEqual(w.facts, before);
});

await provesAsync({ ...C, id: 'v68812.s3.whole.web_pages_off_reads_and_asks_nothing', sourceRef: 'analyst/wholeRead.readWhole / packet.preparePacket (pagesOn)' }, async () => {
  for (const paid of [true, false]) {
    const w = world({ web: false });
    const r = paid ? await readWhole(whole(w, () => ({}))) : await preparePacket(w.d);
    assert.equal(r.webOff, true);
    assert.equal(w.seen.opened.length + w.seen.reads.length + w.seen.asks.length, 0);
    assert.deepEqual(w.facts, {});
  }
});

/* ── the free path ── */
/** The free brain: each group question answered from [W1], only for the facts in `said`. */
const brain = (said: Partial<Record<PacketField, string>>, questions: TypedQuestion[]): LocalAsk => async q => {
  questions.push(q);
  return Object.fromEntries(Object.entries(said).flatMap(([f, v]) => { const k = factKey(f as PacketField); return q.schema.fields.some(x => x.name === k) ? [[k, v], [`${k}_source`, 'W1']] : []; }));
};
/** Every fact already his, but these: so a run is about these alone. */
const allBut = (...open: PacketField[]): Partial<Record<PacketField, PacketFact>> => Object.fromEntries(PACKET_FIELDS.filter(f => !open.includes(f)).map(f => [f, { value: 'x', status: 'known', by: 'ty', source: 'Ty' } as PacketFact]));
const groupOf = (f: PacketField) => PACKET_LOOKUPS.find(g => g.fields.includes(f))!;

await provesAsync({ ...C, id: 'v68812.s3.free.own_page_first_and_nothing_searched_when_it_answers', sourceRef: 'analyst/packet.preparePacket → openDirect' }, async () => {
  const w = world({ facts: allBut('limits.context', 'limits.maxOutput', 'reasoning.defaultEffort') }), q: TypedQuestion[] = [];
  const r = await preparePacket({ ...w.d, deep: brain({ 'limits.context': '1M tokens', 'limits.maxOutput': '128K tokens', 'reasoning.defaultEffort': 'medium' }, q) });
  assert.deepEqual(w.seen.opened, [M.directPages]);
  assert.deepEqual(w.seen.reads, [], 'nothing is searched');
  assert.equal(q.length, 2, 'one question for each group with a missing fact');
  assert.ok(q.every(x => x.prompt.includes('Context window 1M tokens') && !x.prompt.includes('Cloud platform pricing')), 'the own page is offered whole, not the price page');
  assert.deepEqual([w.facts['limits.context']!.value, w.facts['limits.maxOutput']!.value, w.facts['reasoning.defaultEffort']!.value], [1_000_000, 128_000, 'medium']);
  assert.equal(w.facts['limits.context']!.sourceUrl, own.url);
  assert.equal(r.fields.filter(f => f.state === 'found').length, 3);
});

await provesAsync({ ...C, id: 'v68812.s3.free.only_the_unanswered_groups_are_searched', sourceRef: 'analyst/packet.preparePacket (first pass, then search)' }, async () => {
  const w = world({ facts: allBut('limits.context', 'reasoning.effortLevels', 'lifecycle.aliases') });
  const r = await preparePacket({ ...w.d, deep: brain({ 'limits.context': '1M tokens' }, []) });
  const words = (f: PacketField) => groupOf(f).words;
  assert.ok(w.seen.reads.some(x => x.endsWith(words('reasoning.effortLevels'))) && w.seen.reads.some(x => x.endsWith(words('lifecycle.aliases'))));
  assert.equal(w.seen.reads.some(x => x.endsWith(words('limits.context'))), false, 'what its own page said is not searched for');
  assert.equal(w.facts['reasoning.effortLevels']!.status, 'unknown');
  assert.equal(r.fields.filter(f => f.field === 'reasoning.effortLevels').length, 1, 'a fact ends once, after the search');
});

await provesAsync({ ...C, id: 'v68812.s3.free.a_missing_or_unrelated_direct_page_is_ignored', sourceRef: 'analyst/packet.openDirect' }, async () => {
  /* the model's address is a 404 (absent), and the price address gives the documentation's front page, which does not name it */
  const home: WebPage = { url: M.directPages![1]!, title: 'Claude Developer Platform', text: 'Welcome to the documentation. Context window 9M tokens.', fetchedAt: at };
  const found: WebPage = { ...own, url: 'https://platform.claude.com/docs/en/searched' };
  const w = world({ pages: [home], found: [found], facts: allBut('limits.context') });
  const q: TypedQuestion[] = [];
  const r = await preparePacket({ ...w.d, deep: brain({ 'limits.context': '1M tokens' }, q) });
  assert.equal(w.seen.reads.length, 1, 'straight to the search');
  assert.equal(q.length, 1, 'the front page is offered to nobody'); assert.equal(q[0]!.prompt.includes('9M'), false);
  assert.equal(w.facts['limits.context']!.sourceUrl, found.url);
  assert.deepEqual(r.fields.find(f => f.field === 'limits.context')!.pagesRead, [found.url]);
});

finishEvidenceSuite('v6.8.8.12 s3 — a model\'s pages, read whole and held against their own words');
