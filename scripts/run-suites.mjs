// v6.6.6.6 Gate B — the ONE deterministic suite runner. $0: no provider, no network.
//
//   node scripts/run-suites.mjs                    every permanent suite
//   node scripts/run-suites.mjs --release 6.6.6.6  that release's blocking suites (+ manifest check)
//   node scripts/run-suites.mjs --suite pricing    one suite
//   node scripts/run-suites.mjs --suite pricing gemini   files in that suite matching "gemini"
//
// Suites and release manifests are data in src/utils/bench/suites.ts, the same
// module the Test Bench UI reads. This file only lists folders and runs files.
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { runBundledTest } from './run-bundled-test.mjs';

const argv = process.argv.slice(2);
const flag = (n) => { const i = argv.indexOf(`--${n}`); return i === -1 ? undefined : argv[i + 1]; };
const positional = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--')));

const { PERMANENT_SUITES, releaseManifest, releaseManifestProblems, isExecutableTestPath, UNQUALIFIED_EXIT } = await loadSuites();

export function suiteFiles(dir) {
  const root = `tests/${dir}`;
  if (!existsSync(root)) return [];
  return readdirSync(root).sort().map(f => `${root}/${f}`).filter(p => isExecutableTestPath(p) && statSync(p).isFile());
}
const allFiles = () => readdirSync('tests').filter(d => d !== 'support' && statSync(`tests/${d}`).isDirectory())
  .flatMap(d => readdirSync(`tests/${d}`).filter(f => /\.tsx?$/.test(f)).map(f => `tests/${d}/${f}`));

let suites = PERMANENT_SUITES;
let release = flag('release');
if (release === 'current') release = JSON.parse(readFileSync('package.json', 'utf8')).version;
if (release) {
  const m = releaseManifest(release);
  if (!m) { console.error(`No release manifest for ${release} in src/utils/bench/suites.ts`); process.exit(2); }
  const problems = releaseManifestProblems(m, allFiles());
  if (problems.length) { console.error(`Release manifest ${release} is invalid:\n  - ${problems.join('\n  - ')}`); process.exit(2); }
  suites = PERMANENT_SUITES.filter(s => m.releaseBlocking.includes(s.id));
  console.log(`Release ${release}: ${suites.length} release-blocking suites · ${m.newRegressions.length} new regressions`);
}
const only = flag('suite');
if (only) suites = suites.filter(s => s.id === only);
if (!suites.length) { console.error('No suites selected.'); process.exit(2); }

const failed = [];
const unqualified = [];
let ran = 0;
for (const s of suites) {
  const files = suiteFiles(s.dir).filter(f => !positional.length || positional.some(p => f.includes(p)));
  console.log(`\n══ suite ${s.id} — ${s.label} (${files.length} file${files.length === 1 ? '' : 's'}) ══`);
  if (!files.length && !positional.length) { console.error(`  UNQUALIFIED: suite ${s.id} is empty — it cannot pass until populated`); unqualified.push(s.id); continue; }
  for (const f of files) {
    console.log(`\n━━ ${f} ━━`);
    ran++;
    let code = 1;
    try { code = await runBundledTest(f, `${s.id}-${f.replace(/\W+/g, '-')}`); }
    catch (e) { console.error(`  could not build ${f}: ${e?.message ?? e}`); }
    if (code !== 0) failed.push(f);
  }
}
if (failed.length) console.log(`\nBench suites: FAILED ${failed.join(', ')}`);
if (unqualified.length) console.log(`\nBench suites: UNQUALIFIED (empty) ${unqualified.join(', ')}`);
if (!failed.length && !unqualified.length) console.log(`\nBench suites: all ${ran} files in ${suites.length} suites passed.`);
process.exit(failed.length ? 1 : unqualified.length ? UNQUALIFIED_EXIT : 0);

async function loadSuites() {
  const esbuild = await import('esbuild');
  const r = await esbuild.build({ entryPoints: ['src/utils/bench/suites.ts'], bundle: true, format: 'esm', platform: 'node', write: false });
  return import(`data:text/javascript;base64,${Buffer.from(r.outputFiles[0].text).toString('base64')}`);
}
