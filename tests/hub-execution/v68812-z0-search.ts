// v6.8.8.12 Gate Z.0.2 (1) — a workspace search is compact. Cause (job_my0piuiv_dl2p): each hit carried 17 whole lines of the
// file, LocAI's own lines run to 2,000 characters, so one search came back as 28 to 43 KB and was sent again with every later
// call. Now: one "file:line: snippet" line per match, how many places matched, how to narrow it, never over 6,000 characters.
// End to end on a real temporary repository with the real index (scripts/heal/repoIndex.mjs); only the launcher's tool route is
// faked at fetch. $0: no provider, no network, no dates.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { refreshIndex, searchIndex } from '../../scripts/heal/repoIndex.mjs';
import { searchText, type SearchHit } from '../../src/utils/hubToolResult';
import { runWorkspaceToolForTask } from '../../src/utils/hubCodeJob';
import { runCodingTool } from '../../src/utils/interactCodingTools';
import { createConversation, ensureConversationsLoaded } from '../../src/utils/conversationStore';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const claim = 'v68812.z0.search_compact' as never;
const ID = (s: string) => `v68812.z0.search.${s}`;
const NARROW = 'To narrow it, search for a file name, a symbol or an exact phrase.';

/* A line of exactly 2,000 characters with the word 1,500 characters in: the first 160 would not show it. */
const long = (word: string) => `${'a '.repeat(750)}${word} ${'b'.repeat(2000 - 1500 - word.length - 1)}`;
/* 20 hits of 17 such lines each, as the launcher hands them over ("  120\ttext"). */
const hits: SearchHit[] = Array.from({ length: 20 }, (_, h) => ({
  path: `src/utils/file${String(h).padStart(2, '0')}.ts`, from: 101, to: 117,
  excerpt: Array.from({ length: 17 }, (_, k) => `${String(101 + k).padStart(5)}\t${long('needle')}`).join('\n'),
}));
const BODY = /^(src\/utils\/file\d\d\.ts):(\d+): (.*)$/;

proves({ claim, id: ID('s1.twenty_hits_of_long_lines_stay_under_the_cap_and_say_what_was_shown'), evidence: 'production-behavior', sourceRef: 'hubToolResult.searchText' }, () => {
  assert.equal(long('needle').length, 2000);
  const out = searchText(hits, 'needle', 57);
  assert.ok(out.length <= 6000, `${out.length} characters`);
  const lines = out.split('\n');
  assert.equal(lines.at(-1), NARROW);
  const body = lines.slice(1, -1);
  assert.ok(body.length > 0);
  for (const line of body) {
    const m = BODY.exec(line);
    assert.ok(m, `not a path:line: snippet line: ${line.slice(0, 80)}`);
    assert.ok(m![3].includes('needle'), `the matching word is not in the snippet: ${m![3].slice(0, 80)}`);
    assert.ok(m![3].length <= 162, `snippet of ${m![3].length}`);
  }
  const shown = new Set(body.map(l => BODY.exec(l)![1])).size;
  assert.ok(shown < 20);
  assert.ok(lines[0].startsWith(`57 matching places, the best ${shown} shown.`), lines[0]);
});

proves({ claim, id: ID('s2.stale_and_missing_hits_say_so_a_small_result_shows_all_and_none_says_no_hits'), evidence: 'production-behavior', sourceRef: 'hubToolResult.searchText' }, () => {
  const small: SearchHit[] = [
    { path: 'a.ts', from: 1, to: 3, stale: true, excerpt: '    1\tplain\n    2\tconst needle = 1;\n    3\tplain' },
    { path: 'b.ts', from: 61, to: 120, stale: true, missing: true, excerpt: '' },
  ];
  const out = searchText(small, 'needle');
  const lines = out.split('\n');
  assert.ok(lines[0].startsWith('2 matching places. '), lines[0]);
  assert.ok(!lines[0].includes('shown'), lines[0]);
  assert.deepEqual(lines.slice(1), ['a.ts:2: [changed since indexing] const needle = 1;', 'b.ts:61: [no longer in the copy]']);
  assert.equal(searchText([], 'needle', 0), 'No hits.');
});

proves({ claim, id: ID('s3.a_file_with_windows_line_ends_keeps_its_line_and_its_words'), evidence: 'production-behavior', sourceRef: 'hubToolResult.searchText' }, () => {
  const out = searchText([{ path: 'w.ts', from: 1, to: 3, excerpt: '    1\tplain\r\n    2\tconst needle = 1;\r\n    3\tplain\r' }], 'needle');
  assert.equal(out.split('\n')[1], 'w.ts:2: const needle = 1;');
});

/* ── End to end: a real repository, the real index. 6 files of 200 lines (4 chunks of 60 each: 24 places), every chunk says
   "reserve" on its long lines. In target.ts, line 5 says "reserve" only and line 30 says all three words of the question. */
const root = mkdtempSync(join(tmpdir(), 'z0-search-'));
mkdirSync(join(root, 'src'));
const file = (special: Record<number, string> = {}) => Array.from({ length: 200 }, (_, i) => special[i + 1] ?? (i % 60 === 9 ? long('reserve') : `const filler${i} = ${i};`)).join('\n');
for (const n of ['one', 'two', 'three', 'four', 'five']) writeFileSync(join(root, 'src', `${n}.ts`), file());
writeFileSync(join(root, 'src', 'target.ts'), file({ 5: '// reserve something here', 30: `// ${'z '.repeat(400)}the reserve ceiling bound is computed here` }));
const { index } = refreshIndex(root);
const QUERY = 'reserve ceiling bound';

proves({ claim, id: ID('e1.total_counts_every_matching_place_past_the_limit_and_the_excerpt_is_at_the_best_line'), evidence: 'production-behavior', sourceRef: 'repoIndex.refreshIndex + searchIndex' }, () => {
  const r = searchIndex(index, QUERY, { limit: 3 });
  assert.equal(r.hits.length, 3);
  assert.equal(r.total, 24, 'six files of four chunks each, all matching');
  const top = r.hits[0];
  assert.equal(top.path, 'src/target.ts');
  assert.equal(top.from, 26, 'four lines above line 30, not above line 5 (the first with any one word)');
  assert.equal(top.to, 42);
  assert.match(top.excerpt, /^ {3}30\t\/\/ z z /m);
});

/* The launcher's tool route, answered at fetch with what the real index returns (session.mjs spreads searchIndex's result). */
const asked: Array<{ url: string; body: any }> = [];
const original = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const body = JSON.parse(String(init?.body ?? '{}'));
  asked.push({ url: String(input), body });
  return new Response(JSON.stringify({ ok: true, ...searchIndex(index, String(body.args.query), { limit: Math.min(20, Number(body.args.limit) || 8) }) }), { headers: { 'content-type': 'application/json' } });
}) as typeof fetch;

const compact = (out: string) => {
  assert.ok(out.length <= 6000, `${out.length} characters`);
  const lines = out.split('\n');
  assert.ok(lines[0].startsWith('24 matching places, the best 8 shown.'), lines[0]);
  assert.equal(lines.at(-1), NARROW);
  assert.ok(lines.some(l => /^src\/target\.ts:30: .*the reserve ceiling bound is computed here/.test(l)), 'the best line, with its words visible');
  for (const l of lines.slice(1, -1)) assert.match(l, /^src\/\w+\.ts:\d+: .*reserve/, l.slice(0, 80));
  assert.ok(!out.includes('filler'), 'unmatched lines of the file are not sent');
};

await provesAsync({ claim, id: ID('e2.a_hub_seat_is_handed_the_compact_text'), evidence: 'production-callsite', sourceRef: 'hubCodeJob.runWorkspaceToolForTask → healClient fetch → searchText' }, async () => {
  const before = asked.length;
  const r = await runWorkspaceToolForTask({ id: 'job_z0', codeJob: { mode: 'audit' } } as never, { canWrite: false, name: 'Auditor' } as never, { id: 't1' } as never, 'workspace_search', { query: QUERY });
  assert.equal(r.ok, true);
  assert.equal(asked.length, before + 1);
  assert.equal(asked.at(-1)!.url, '/launcher/heal/tool');
  assert.equal(asked.at(-1)!.body.name, 'workspace_search');
  compact(r.text);
});

await provesAsync({ claim, id: ID('e3.interact_coding_is_handed_the_same'), evidence: 'production-callsite', sourceRef: 'interactCodingTools.runCodingTool → healClient fetch → searchText' }, async () => {
  await ensureConversationsLoaded();
  const c = createConversation('gpt-chat', 'gpt' as never, { mode: 'coding' });
  c.coding = { rootId: 'fixture', canWrite: false } as never;
  compact(await runCodingTool(c.id, 'workspace_search', { query: QUERY })!);
});

/* A file changed after indexing still says so in the compact line. */
appendFileSync(join(root, 'src', 'target.ts'), '\n// later edit');
proves({ claim, id: ID('e4.a_changed_file_says_so'), evidence: 'production-behavior', sourceRef: 'repoIndex.searchIndex + searchText' }, () => {
  const r = searchIndex(index, QUERY, { limit: 1 });
  assert.match(searchText(r.hits, QUERY, r.total), /^src\/target\.ts:30: \[changed since indexing\] /m);
});

globalThis.fetch = original;
rmSync(root, { recursive: true, force: true });
finishEvidenceSuite('v6.8.8.12 Z.0 — compact workspace search');
