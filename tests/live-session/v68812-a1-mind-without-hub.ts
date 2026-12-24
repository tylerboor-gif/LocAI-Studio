// v6.8.8.12 session 1, A1: TIA's mind no longer reaches the Hub's engine. Her host module (src/utils/tai/host.ts) is bundled as the
// app's build splits it and every import is followed, static and lazy: neither src/utils/hub.ts nor a Hub component is reachable.
// Cause: her web lookup and her Hub intake asked "does this name a new model?" through analyst/live.ts, which also read job history.
// The name matching now stands alone (utils/modelNames.ts) and the job history is handed to her through controls/seam.ts. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import type { Metafile } from 'esbuild';
import { modelNamedIn, resolveModelName } from '../../src/utils/modelNames';
import { liveCleanupReads, resolveDetectedModel } from '../../src/utils/tai/analyst/live';
import { runCleanup } from '../../src/utils/tai/analyst/cleanup';
import { setHubHistory, hubHistory } from '../../src/utils/tai/controls/seam';
import { registerTaiHub } from '../../src/utils/tai/controls/hostApp';
import { ensureJobsLoaded, setJobs, newJob, type HubEngineDeps } from '../../src/utils/hub';
import { connections } from '../support/fixtures';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const E = 'production-behavior' as const;
/* loaded from the repository at run time: esbuild cannot be bundled into the test itself */
const { build } = createRequire(resolve('package.json'))('esbuild') as typeof import('esbuild');
const bundle = async (entry: string): Promise<Metafile['inputs']> => (await build({
  entryPoints: [resolve(entry)], bundle: true, splitting: true, format: 'esm', platform: 'browser', write: false, outdir: 'out-v68812',
  metafile: true, packages: 'external', loader: { '.css': 'empty' }, logLevel: 'silent', absWorkingDir: process.cwd(),
})).metafile!.inputs;

await provesAsync({ claim: undefined as never, id: 'v68812.a1.tias_host_never_reaches_the_hubs_engine', evidence: E, sourceRef: 'esbuild metafile of src/utils/tai/host.ts, static and dynamic imports' }, async () => {
  const entry = 'src/utils/tai/host.ts', inputs = await bundle(entry);
  const from = new Map<string, string | null>([[entry, null]]), queue = [entry];
  for (let at = queue.shift(); at; at = queue.shift()) for (const i of inputs[at]?.imports ?? []) {
    if (i.external || from.has(i.path)) continue;
    from.set(i.path, i.kind === 'dynamic-import' ? `${at} (lazy)` : at); queue.push(i.path);
  }
  const chain = (p: string) => { const out = [p]; for (let f = from.get(p); f; f = from.get(f.replace(/ \(lazy\)$/, ''))) out.unshift(f); return out.join(' -> '); };
  assert.ok(from.size > 50 && from.has('src/utils/tai/browser/webLookup.ts') && from.has('src/utils/tai/analyst/live.ts'), `the walk really followed her imports (${from.size} files)`);
  const bad = [...from.keys()].filter(p => p === 'src/utils/hub.ts' || /^src\/components\/Hub/.test(p));
  assert.deepEqual(bad.map(chain), [], 'TIA\'s mind reaches the Hub');
});

const list = [
  { model: 'gpt-9.9-astra-fixture', facts: { displayName: 'GPT-9.9 Astra Fixture' } },
  { model: 'gpt-9.9-sol-fixture' },
  { model: 'gemini-4-neon', facts: { displayName: 'Gemini 4 Neon' } },
  { model: 'gemini-4-neon-mini', facts: { displayName: 'Gemini 4 Neon Mini' } },
  { model: 'o5', facts: {} },
];
const ids = list.map(d => d.facts?.displayName || d.model);
/* [words, the model resolveModelName finds, or the choices it offers] as analyst/live.ts answered before the move */
const RESOLVE: Array<[string, string | string[]]> = [
  ['GPT 9.9 Astra Fixture', 'gpt-9.9-astra-fixture'], ['gpt-9.9-sol-fixture', 'gpt-9.9-sol-fixture'], ['Gemini 4 Neon', 'gemini-4-neon'],
  ['neon mini', 'gemini-4-neon-mini'], ['astra', 'gpt-9.9-astra-fixture'], ['gpt 9.9', ids.slice(0, 2)], ['gemini', ids.slice(2, 4)],
  ['nothing like it', ids], ['o', ids], ['', ids], ['o5', 'o5'],
];
/* [a message, the one model it names] */
const NAMED: Array<[string, string | null]> = [
  ["Can you look up GPT-9.9 Astra Fixture's facts?", 'gpt-9.9-astra-fixture'], ['look up gpt 9.9 sol fixture please', 'gpt-9.9-sol-fixture'],
  ['compare gpt-9.9-sol-fixture with GPT-9.9 Astra Fixture', null], ['is Gemini 4 Neon out?', 'gemini-4-neon'],
  ['Gemini 4 Neon Mini is new', null], ['try o5 today', null], ['what is the weather', null], ['', null],
];

proves({ claim: undefined as never, id: 'v68812.a1.the_name_matching_answers_as_it_did', evidence: E, sourceRef: 'utils/modelNames.ts resolveModelName / modelNamedIn (was analyst/live.ts)' }, () => {
  for (const [words, want] of RESOLVE) {
    const got = resolveModelName(words, list);
    assert.deepEqual('model' in got ? got.model.model : got.choices, want, `resolve "${words}"`);
    assert.deepEqual(resolveDetectedModel(words, list as never), got, `analyst/live.resolveDetectedModel "${words}"`);
  }
  for (const [words, want] of NAMED) assert.equal(modelNamedIn(words, list)?.model ?? null, want, `named in "${words}"`);
});

await provesAsync({ claim: undefined as never, id: 'v68812.a1.the_name_matching_imports_nothing', evidence: E, sourceRef: 'esbuild metafile of utils/modelNames.ts' }, async () => {
  assert.deepEqual(Object.keys(await bundle('src/utils/modelNames.ts')), ['src/utils/modelNames.ts']);
});

await provesAsync({ claim: undefined as never, id: 'v68812.a1.the_clean_up_look_reads_job_history_through_the_seam', evidence: E, sourceRef: 'analyst/live.liveCleanupReads ← controls/seam hubHistory ← controls/hostApp.registerTaiHub' }, async () => {
  assert.equal(hubHistory(), null);
  assert.deepEqual(await liveCleanupReads.jobs(), []);
  assert.equal(await liveCleanupReads.packTouches!('j1'), null);
  const run = () => runCleanup({ reads: { issues: async () => [], commits: async () => [], jobs: liveCleanupReads.jobs, packTouches: liveCleanupReads.packTouches },
    ask: async () => { throw new Error('no model is needed'); }, now: () => 1_000_000, store: { openCount: () => 0, known: () => false, write: async () => true, judged: () => false, rememberJudged: async () => {} } as never });
  const none = await run();
  assert.equal(none.skipped, undefined); assert.deepEqual(none.written, []);

  const off = setHubHistory({ jobs: async () => [{ id: 'j9', name: 'n', goal: 'g', status: 'done', createdAt: 1, updatedAt: 2 }], packTouches: async id => [`src/${id}.ts`] });
  assert.deepEqual((await liveCleanupReads.jobs()).map(j => j.id), ['j9']);
  assert.deepEqual(await liveCleanupReads.packTouches!('j9'), ['src/j9.ts']);
  off();
  assert.equal(hubHistory(), null);

  await ensureJobsLoaded();
  const job = { ...newJob('Stopped job', '', 'Fix it.', {} as never), status: 'stopped' as const, finishedAt: 5, archivedAt: 6 };
  setJobs([job]);
  const unregister = registerTaiHub({ onSpend: () => {}, getConnections: () => connections, runTurn: async () => {} } as unknown as HubEngineDeps, () => ({ catalogs: {}, connections }) as never, () => {});
  try {
    assert.deepEqual(await liveCleanupReads.jobs(), [{ id: job.id, name: 'Stopped job', goal: job.goal, status: 'stopped', createdAt: job.createdAt, updatedAt: job.updatedAt, finishedAt: 5, archived: true }]);
    assert.equal(await liveCleanupReads.packTouches!(job.id), null, 'no pack for this job');
  } finally { unregister(); }
  assert.equal(hubHistory(), null, 'the app going away takes its history with it');
});

finishEvidenceSuite('v6.8.8.12 s1 A1 · TIA\'s mind without the Hub\'s engine · $0');
