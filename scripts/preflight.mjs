// Early metadata/readiness gate for the existing suite runner. No provider calls.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import ts from 'typescript';
const BASE = '9b9152cf9db157c0ece2f2b65c2d00f630976d09';
const read = p => readFileSync(p, 'utf8');
function original(path) {
  const r = spawnSync('git', ['show', BASE + ':' + path], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  if (r.status !== 0) throw new Error('PREFLIGHT_SOURCE_UNAVAILABLE: ' + path);
  return r.stdout;
}
export function claimsFromSource(path, text) {
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  if (source.parseDiagnostics.length) throw new Error('PREFLIGHT_PARSE: ' + path);
  const claims = [], dynamic = [];
  const unwrap = n => ts.isAsExpression(n) || ts.isParenthesizedExpression(n) || ts.isTypeAssertionExpression(n) ? unwrap(n.expression) : n;
  const values = n => {
    n = unwrap(n);
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return [n.text];
    if (ts.isArrayLiteralExpression(n)) return n.elements.flatMap(values);
    if (n.kind === ts.SyntaxKind.UndefinedKeyword || (ts.isIdentifier(n) && n.text === 'undefined')) return [];
    dynamic.push(n.getText(source)); return [];
  };
  const visit = n => {
    if (ts.isPropertyAssignment(n) && ((ts.isIdentifier(n.name) || ts.isStringLiteral(n.name)) && n.name.text === 'claim')) claims.push(...values(n.initializer));
    ts.forEachChild(n, visit);
  };
  visit(source);
  return { claims: [...new Set(claims)].sort(), dynamic: [...new Set(dynamic)].sort() };
}
export function claimProblems(path, current, baseline, declared) {
  return [
    ...current.claims.filter(c => !baseline.claims.includes(c) && !declared.includes(c)).map(c => path + ': undeclared claim ' + c),
    ...current.dynamic.filter(c => !baseline.dynamic.includes(c)).map(c => path + ': new unresolved dynamic claim ' + c),
    ...baseline.claims.filter(c => !current.claims.includes(c)).map(c => path + ': removed claim requires reviewed supersession ' + c),
  ];
}
export async function runPreflight({ native = false } = {}) {
  const started = Date.now(), pkg = JSON.parse(read('package.json')), lock = JSON.parse(read('package-lock.json'));
  if (lock.version !== pkg.version || lock.packages?.['']?.version !== pkg.version) throw new Error('PREFLIGHT_VERSION');
  const r = await build({ entryPoints: ['src/utils/bench/suites.ts', 'src/utils/bench/planIntent.ts'], bundle: true, format: 'esm', platform: 'node', outdir: '/unused', write: false });
  const mod = text => import('data:text/javascript;base64,' + Buffer.from(text).toString('base64'));
  const suites = await mod(r.outputFiles.find(f => f.path.endsWith('/suites.js')).text);
  const intent = await mod(r.outputFiles.find(f => f.path.endsWith('/planIntent.js')).text);
  const priorBuild = await build({ stdin: { contents: original('src/utils/bench/planIntent.ts'), resolveDir: resolve('src/utils/bench'), sourcefile: 'planIntent.ts', loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', write: false });
  const priorIntent = await mod(priorBuild.outputFiles[0].text);
  const files = readdirSync('tests', { withFileTypes: true }).filter(d => d.isDirectory() && d.name !== 'support').flatMap(d => readdirSync('tests/' + d.name).map(f => 'tests/' + d.name + '/' + f)).filter(suites.isExecutableTestPath);
  const manifest = suites.releaseManifest(pkg.version);
  if (!manifest) throw new Error('PREFLIGHT_MANIFEST_MISSING');
  const problems = suites.releaseManifestProblems(manifest, files);
  const baseline = JSON.parse(read('docs/engineering/modernization/BASELINE.json'));
  const expected = new Set(baseline.release_tests.map(f => f.path));
  for (const p of files) if (!expected.has(p)) problems.push('unregistered executable ' + p);
  for (const p of expected) if (!files.includes(p)) problems.push('missing protected executable ' + p);
  if (files.length !== expected.size) problems.push('protected inventory count changed');
  for (const [suite, claims] of Object.entries(priorIntent.SUITE_INTENT)) for (const claim of claims) if (!(intent.SUITE_INTENT[suite] ?? []).includes(claim)) problems.push('removed suite declaration requires reviewed supersession: ' + suite + ':' + claim);
  const inherited = [];
  let dynamic = 0;
  for (const path of files) {
    const suite = suites.PERMANENT_SUITES.find(s => path.startsWith('tests/' + s.dir + '/'));
    if (!suite) { problems.push('unregistered suite ' + path); continue; }
    const current = claimsFromSource(path, read(path)), prior = claimsFromSource(path, original(path));
    const declared = intent.SUITE_INTENT[suite.id] ?? [];
    problems.push(...claimProblems(path, current, prior, declared));
    dynamic += current.dynamic.length;
    for (const c of current.claims) if (!declared.includes(c)) inherited.push({ path, claim: c, status: 'INHERITED_UNRESOLVED_REGISTRY_BINDING', source: BASE });
  }
  for (const path of baseline.additional_script_tests.map(x => x.path)) if (!existsSync(path)) problems.push('missing script test ' + path);
  if (problems.length) throw new Error('PREFLIGHT_METADATA:\n' + problems.join('\n'));
  const nativeRows = [];
  if (native) {
    for (const sim of ['bargein', 'ambient', 'voice-input', 'shortcuts', 'screen-geometry']) {
      const child = spawnSync(process.execPath, ['scripts/tai-native/' + sim + '-sim.mjs'], { encoding: 'utf8', timeout: 180000, maxBuffer: 4 * 1024 * 1024 });
      if (child.status !== 0 || child.signal || child.error || /\bNOT RUN\b|\bWRONG\b/.test(child.stdout + child.stderr)) {
        throw new Error('PREFLIGHT_NATIVE_NOT_QUALIFIED: ' + sim + '\n' + child.stdout + child.stderr);
      }
      nativeRows.push({ simulation: sim, status: 'SCRIPTED_PASS', evidence: 'not owner-device or acoustic acceptance' });
    }
  }
  const receipt = { status: 'PREFLIGHT_METADATA_PASS', assessed_source: spawnSync('git', ['rev-parse','HEAD'], {encoding:'utf8'}).stdout.trim(), original_source: BASE, tests: files.length, inherited_unresolved_bindings: inherited.length, inherited_dynamic_expressions: dynamic, registry_reconciliation: inherited.length || dynamic ? 'PENDING_SEMANTIC_REVIEW; no new unknown or removed binding allowed' : 'COMPLETE', native: native ? nativeRows : 'NOT_RUN', product_grid: 'NOT_RUN', ms: Date.now() - started };
  console.log(JSON.stringify(receipt, null, 2));
  return receipt;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runPreflight({ native: process.argv.includes('--native') }).catch(e => { console.error(e.message); process.exitCode = 1; });
}
