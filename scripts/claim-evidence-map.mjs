// v6.7.9.1 — release-evidence MAPPING report (development aid; grants nothing, promotes nothing).
//
//   LOCAI_EVIDENCE_FILE=/tmp/ev.jsonl npm test        # every permanent suite emits its packets
//   node scripts/claim-evidence-map.mjs --plan <primary.md> [--addendum <md>]... --evidence /tmp/ev.jsonl
//
// Uses the production plan parser and contract composer (the same code bench-run uses), then
// reports, per required claim: the evidence kinds the plan demands, the kinds PASSED assertions
// naming that claim actually emitted, what is missing, which suites emitted it, and whether
// SUITE_INTENT declares it. It never edits a claim, a test or an intent.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const arg = name => { const i = process.argv.indexOf(`--${name}`); return i === -1 ? undefined : process.argv[i + 1]; };
const addenda = process.argv.flatMap((a, i) => (a === '--addendum' && process.argv[i + 1] ? [process.argv[i + 1]] : []));
const esbuild = await import('esbuild');
const built = await esbuild.build({ entryPoints: ['src/utils/bench/index.ts'], bundle: true, format: 'esm', platform: 'node', write: false });
const bench = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);
const intentBuilt = await esbuild.build({ entryPoints: ['src/utils/bench/planIntent.ts'], bundle: true, format: 'esm', platform: 'node', write: false });
const { SUITE_INTENT } = await import(`data:text/javascript;base64,${Buffer.from(intentBuilt.outputFiles[0].text).toString('base64')}`);

const docs = [arg('plan'), ...addenda].map((path, order) => {
  const md = readFileSync(path, 'utf8');
  return { doc: { name: path, order, role: order ? 'addendum' : 'primary', sha256: createHash('sha256').update(md).digest('hex') }, manifest: bench.parseBuildPlanClaims(md) };
});
const contract = bench.composeBuildContract(docs);
const claims = contract.manifest.claims.filter(c => c.required && !c.deferredBy);
const { assertions, problems } = bench.decodeAssertions(readFileSync(arg('evidence'), 'utf8'));
const suiteOf = id => Object.entries(SUITE_INTENT).filter(([, ids]) => ids.includes(id)).map(([s]) => s);
let proven = 0;
const rows = claims.map(c => {
  const mine = assertions.filter(a => a.claimId === c.id && a.passed);
  const emitted = [...new Set(mine.map(a => a.evidenceKind))];
  const missing = c.evidence.filter(k => !emitted.includes(k));
  if (!missing.length && mine.length) proven++;
  return { id: c.id, line: c.line, required: c.evidence, emitted, missing, assertions: [...new Set(mine.map(a => a.id))], intent: suiteOf(c.id), resolution: c.resolution };
});
console.log(`claims ${claims.length} required · evidence packets ${assertions.length} · decode problems ${problems.length}`);
console.log(`evidence complete ${proven} · incomplete ${claims.length - proven} · undeclared in SUITE_INTENT ${rows.filter(r => !r.intent.length).length}`);
for (const r of rows) console.log(JSON.stringify(r));
