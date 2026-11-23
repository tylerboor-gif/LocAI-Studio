// v6.8.8 Gate A (item 2, item 8 web part) — a page's tables reach the model as one sentence per row, and a web answer
// gets fewer, tighter passages. Production code: webTables.ts, the LocAI Browser page reader (Browser/page/extract.js,
// run on a linkedom DOM exactly as the Linux twin runs it), webLookup.ts rankWebPassages / webDataBlock and the repo's
// token estimator (context/budget.ts countTokens). What only Ty's Mac can show (Qwen's prompt time on the shorter
// packet; whether the right row is answered) is not claimed here. $0, no model, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { parseHTML } from 'linkedom';
import { rowSentence, tableToSentences, numbersIn, everyNumberIn, type WebTable } from '../../src/utils/tai/browser/webTables';
import { rankWebPassages, webDataBlock, setWebEmbedderForTests, WEB_INSTRUCTION, MAX_PASSAGES, PASSAGE_CHARS, ANSWER_PASSAGES, ANSWER_PASSAGES_CHARS } from '../../src/utils/tai/browser/webLookup';
import { webSourcesOf } from '../../src/utils/tai/browser/webSources';
import { countTokens } from '../../src/utils/tai/context/budget';
import type { WebDoc } from '../../src/utils/tai/nativeClient';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never };
setWebEmbedderForTests(null);   // words only: the same ranker the lookup falls back to

const EXTRACT = readFileSync('scripts/tai-native/Browser/page/extract.js', 'utf8');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (...a: string[]) => (...v: unknown[]) => Promise<{ text: string }>;
/** The page reader, run the way the Linux twin runs it (fixture-browser.mjs run('extract')). */
async function readPage(html: string): Promise<string> {
  const { window, document } = parseHTML(html);
  return (await new AsyncFunction('window', 'document', 'location', 'maxChars', EXTRACT)(window, document, new URL('https://example.test/p'), 60_000)).text;
}
const cells = (cs: readonly string[], tag = 'td') => `<tr>${cs.map(c => `<${tag}>${c}</${tag}>`).join('')}</tr>`;
const tableHtml = (t: WebTable, o: { thead?: boolean } = {}) => `<table>${t.caption ? `<caption>${t.caption}</caption>` : ''}${t.headers.length ? (o.thead === false ? cells(t.headers, 'th') : `<thead>${cells(t.headers, 'th')}</thead>`) : ''}<tbody>${t.rows.map(r => cells(r)).join('')}</tbody></table>`;

// A team's schedule (the page Ty's question was answered from) and the league's games of the day, several teams a row.
const STEELERS: WebTable = { caption: 'Pittsburgh Steelers 2026 schedule', headers: ['Week', 'Opponent', 'Date', 'Time', 'TV'], rows: [
  ['10', 'vs. Cincinnati Bengals', 'Sunday, November 8', '1:00 PM ET', 'CBS'],
  ['11', 'at Cleveland Browns', 'Sunday, November 15', '4:25 PM ET', 'CBS'],
  ['12', 'at Philadelphia Eagles', 'Sunday, November 22', '1:00 PM ET', 'FOX'],
  ['13', 'vs. Baltimore Ravens', 'Sunday, November 29', '8:20 PM ET', 'NBC'],
] };
const LEAGUE: WebTable = { caption: 'NFL games, Sunday, November 22', headers: ['Away', 'Home', 'Kickoff'], rows: [
  ['Baltimore Ravens', 'Carolina Panthers', '1:00 PM ET'],
  ['Pittsburgh Steelers', 'Philadelphia Eagles', '1:00 PM ET'],
  ['Denver Broncos', 'Las Vegas Raiders', '4:05 PM ET'],
] };
const PRICES: WebTable = { headers: ['Model', 'Input price per 1M tokens', 'Output price per 1M tokens'], rows: [
  ['Model Large', '$15.00', '$75.00'], ['Model Medium', '$3.00', '$15.00'], ['Model Small', '$0.80', '$4.00'],
] };

proves({ ...C, id: 'v688.gate_a.a_table_row_is_one_sentence_with_its_header_names', evidence: 'production-behavior', sourceRef: 'webTables.ts rowSentence / tableToSentences' }, () => {
  assert.equal(rowSentence(['Week', 'Opponent', 'Date', 'Time'], ['12', 'Philadelphia Eagles', 'Sunday, November 22', '1:00 PM ET']),
    'Week 12: opponent Philadelphia Eagles; date Sunday, November 22; time 1:00 PM ET.');
  const steelers = tableToSentences(STEELERS);
  assert.equal(steelers.length, 4);
  assert.equal(steelers[2], 'Pittsburgh Steelers 2026 schedule, week 12: opponent at Philadelphia Eagles; date Sunday, November 22; time 1:00 PM ET; TV FOX.', 'the caption leads each row (its header then mid-sentence); an acronym header stays as written');
  // Several teams' rows: each sentence carries its own teams and its own time, so no two rows can be read as one.
  const league = tableToSentences(LEAGUE);
  assert.deepEqual(league, [
    'NFL games, Sunday, November 22, away Baltimore Ravens: home Carolina Panthers; kickoff 1:00 PM ET.',
    'NFL games, Sunday, November 22, away Pittsburgh Steelers: home Philadelphia Eagles; kickoff 1:00 PM ET.',
    'NFL games, Sunday, November 22, away Denver Broncos: home Las Vegas Raiders; kickoff 4:05 PM ET.',
  ]);
  const steelersRow = league.filter(s => /Steelers/.test(s));
  assert.equal(steelersRow.length, 1); assert.ok(!/Ravens|Panthers/.test(steelersRow[0]), 'the Steelers’ row names no other game’s team');
  // Prices: each number stays with its model and its column.
  assert.deepEqual(tableToSentences(PRICES), [
    'Model Model Large: input price per 1M tokens $15.00; output price per 1M tokens $75.00.',
    'Model Model Medium: input price per 1M tokens $3.00; output price per 1M tokens $15.00.',
    'Model Model Small: input price per 1M tokens $0.80; output price per 1M tokens $4.00.',
  ]);
  // No headers: positional wording, never an invented header name. Empty cells are left out; an empty row says nothing.
  assert.equal(rowSentence([], ['Ravens', 'Panthers', '1:00 PM']), 'Column 1 is Ravens; column 2 is Panthers; column 3 is 1:00 PM.');
  assert.equal(rowSentence(['Away', '', 'Kickoff'], ['Ravens', 'Panthers', '']), 'Away Ravens: column 2 Panthers.');
  assert.equal(rowSentence(['A', 'B'], ['', ' ']), '');
  assert.equal(rowSentence(['Note', 'Value'], ['Closed', 'Holiday.']), 'Note Closed: value Holiday.', 'no doubled full stop');
});

proves({ ...C, id: 'v688.gate_a.numbers_are_compared_under_one_normalisation', evidence: 'production-behavior', sourceRef: 'webTables.ts numbersIn / everyNumberIn' }, () => {
  assert.deepEqual(numbersIn('$1,250.00'), ['1250']);
  assert.deepEqual(numbersIn('2.50 and .5 and 10.00'), ['2.5', '0.5', '10']);
  assert.deepEqual(numbersIn('128K context, 1.5M tokens, a 3B model'), ['128000', '1500000', '3000000000']);
  assert.deepEqual(numbersIn('Kickoff 01:00 PM, then 13:05'), ['1:00', '13:05']);
  assert.deepEqual(numbersIn('Sunday, November 22, 2026; 11/22; 15%; 22nd'), ['22', '2026', '11', '22', '15', '22']);
  assert.deepEqual(numbersIn('[W1] and W12, Q3, H2O, 5km'), ['5'], 'digits written against a letter before them are a name');
  assert.deepEqual(numbersIn('no numbers here'), []);
  const row = tableToSentences(STEELERS)[2];
  assert.equal(everyNumberIn('1:00 PM ET', row), true);
  assert.equal(everyNumberIn('Kickoff is at 1:00 PM ET [W1].', row), true, 'a source marker is not a number');
  assert.equal(everyNumberIn('4:25 PM ET', row), false, 'another row’s time is not in this row');
  assert.equal(everyNumberIn('$15', tableToSentences(PRICES)[0]), true, '"$15" and "$15.00" are the same amount');
  assert.equal(everyNumberIn('$1,250', 'It costs $1250.00.'), true);
  assert.equal(everyNumberIn('no number', ''), true);
});

await provesAsync({ ...C, id: 'v688.gate_a.the_page_reader_reads_a_table_row_by_row_with_the_same_sentences', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'Browser/page/extract.js tableLines (the app’s page script; the twin runs it the same way) ≡ webTables.ts tableToSentences' }, async () => {
  const page = `<html><head><title>Week 12</title></head><body><nav>Menu</nav><main><h1>Week 12</h1><p>Here is the schedule.</p>
    ${tableHtml(STEELERS)}${tableHtml(LEAGUE, { thead: false })}${tableHtml(PRICES)}${tableHtml({ headers: [], rows: LEAGUE.rows })}
    <table role="presentation"><tr><td>Left column</td><td>Right column</td></tr></table><p>The end.</p></main></body></html>`;
  const lines = (await readPage(page)).split('\n').filter(Boolean);
  for (const t of [STEELERS, LEAGUE, PRICES, { headers: [], rows: LEAGUE.rows }]) {
    const want = tableToSentences(t);
    const at = lines.indexOf(want[0]);
    assert.ok(at >= 0, `the page reader wrote "${want[0]}"; it wrote:\n${lines.join('\n')}`);
    assert.deepEqual(lines.slice(at, at + want.length), want, 'the page reader and webTables.ts say the same sentences, in row order');
  }
  assert.ok(lines.includes('Left column') && lines.includes('Right column'), 'a layout table is read as text, a cell a line (cells no longer run together)');
  assert.ok(!lines.includes('Menu'), 'navigation is still skipped');
  // A spanned cell lines up under its header; a body cell's span leaves the columns after it empty (not repeated).
  const spanned = await readPage('<main><table><thead><tr><th colspan="2">Teams</th><th>Time</th></tr></thead><tbody><tr><td>Ravens</td><td>Panthers</td><td>1:00 PM</td></tr><tr><td colspan="3">Bye week</td></tr></tbody></table></main>');
  assert.deepEqual(spanned.split('\n').filter(Boolean), ['Teams Ravens: teams Panthers; time 1:00 PM.', 'Teams Bye week.']);
});

/* ── item 8 (web): fewer, tighter passages. The same three pages, ranked by the same ranker, before and after. ── */
// Pages about the team mention it all the way down (as Ty's pages did), so many passages match the question's words.
const para = (topic: string, n: number) => Array.from({ length: n }, (_, i) => `${topic} ${i + 1}: the Pittsburgh Steelers coaches talked about injuries, the weather and practice reports, and about how the Steelers want to play this time; fans in Pittsburgh discussed playoff chances at length.`).join('\n');
const doc = (id: string, title: string, text: string): WebDoc => ({ docId: id, url: `https://example.test/${id}`, title, origin: 'https://example.test', text, chars: text.length, fullChars: text.length, truncated: false, method: 'article', textSha256: 'a'.repeat(64), fetchedAt: Date.UTC(2026, 10, 22, 14), loadMs: 0, fetchMs: 0 });
const QUESTION = 'What time do the Pittsburgh Steelers play today?';
const DOCS = [
  doc('schedule', 'Pittsburgh Steelers 2026 Schedule', `Pittsburgh Steelers 2026 schedule and results.\n${tableToSentences({ ...STEELERS, rows: Array.from({ length: 17 }, (_, i) => STEELERS.rows[i % 4].map((c, j) => j === 0 ? String(i + 1) : c)) }).join('\n')}\n${para('Schedule notes', 8)}`),
  doc('preview', 'Steelers at Eagles: preview', `The Pittsburgh Steelers play the Philadelphia Eagles on Sunday at 1:00 PM ET at Lincoln Financial Field.\n${para('Preview', 20)}`),
  doc('league', 'NFL Week 12 schedule', `Every game of Week 12.\n${tableToSentences(LEAGUE).join('\n')}\n${para('League', 14)}`),
];
const packet = (passages: Parameters<typeof webDataBlock>[0]) => `${WEB_INSTRUCTION}\n\n${webDataBlock(passages)}\n\n${QUESTION}`;

await provesAsync({ ...C, id: 'v688.gate_a.a_web_answer_gets_fewer_tighter_passages_and_keeps_every_label', evidence: 'production-behavior', sourceRef: 'webLookup.ts rankWebPassages (ANSWER_PASSAGES, ANSWER_PASSAGE_CHARS, ANSWER_PASSAGES_CHARS) → webDataBlock; context/budget.ts countTokens' }, async () => {
  const before = await rankWebPassages(QUESTION, DOCS, { limit: MAX_PASSAGES, size: PASSAGE_CHARS, budgetChars: Infinity });   // the shape before Gate A
  const after = await rankWebPassages(QUESTION, DOCS);
  const b = packet(before.passages), a = packet(after.passages);
  const bt = countTokens(b, 'qwen'), at = countTokens(a, 'qwen');
  console.log(`web-answer packet (instruction + passages + question), same three pages: before ${before.passages.length} passages, ${b.length} chars, ~${bt.tokens} tokens (${bt.exact ? 'exact' : 'estimate'}); after ${after.passages.length} passages, ${a.length} chars, ~${at.tokens} tokens`);
  assert.equal(before.passages.length, MAX_PASSAGES, 'the fixture fills the old six passages (Apple’s 8K window kept all six)');
  assert.ok(after.passages.length <= ANSWER_PASSAGES && after.passages.length >= 1);
  assert.ok(after.passages.reduce((n, p) => n + p.text.length, 0) <= ANSWER_PASSAGES_CHARS, 'the passages’ text stays in its budget');
  // The pinned bound: the packet is at most 4,600 characters and at most 60% of what it was.
  assert.ok(a.length <= 4600, `after: ${a.length} characters`); assert.ok(a.length <= 0.6 * b.length, `after ${a.length} vs before ${b.length}`);
  // Every passage keeps its label (W1… in rank order) and its page; the pills still name each page used.
  assert.deepEqual(after.passages.map(p => p.label), after.passages.map((_, i) => `W${i + 1}`));
  for (const p of after.passages) assert.ok(a.includes(`[${p.label}] ${p.doc.title} — ${p.doc.url}`), `${p.label} is quoted with its title and address`);
  const pills = webSourcesOf(after.passages);
  assert.deepEqual(pills.flatMap(s => s.labels).sort(), after.passages.map(p => p.label).sort());
  // The best passages are still the ones that answer: the preview's 1:00 PM ET sentence is among them.
  assert.ok(after.passages.some(p => p.text.includes('play the Philadelphia Eagles on Sunday at 1:00 PM ET')), 'the answer’s sentence is kept');
  // The best passage always goes, even when it alone is over the budget.
  const big = await rankWebPassages('lumen bridge length', [doc('x', 'x', `The Lumen Bridge length is 840 metres. ${'More about the lumen bridge. '.repeat(200)}`)], { size: 5000, budgetChars: 100 });
  assert.equal(big.passages.length, 1);
});

finishEvidenceSuite('v6.8.8 Gate A — page tables as row sentences, and fewer, tighter web passages');
