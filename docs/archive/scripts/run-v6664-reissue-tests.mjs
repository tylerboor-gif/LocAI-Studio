// v6.6.6.4 — one bundled suite per gate under tests/v6664-reissue/. Runs them all (or the
// ones named on the command line) and fails if any gate fails. $0 — no provider.
import { readdirSync } from 'node:fs';
import { runBundledTest } from './run-bundled-test.mjs';
const only = process.argv.slice(2);
const files = readdirSync('tests/v6664-reissue').filter(f => /^gate-.*\.tsx?$/.test(f)).sort()
  .filter(f => !only.length || only.some(o => f.includes(o)));
let failed = [];
for (const f of files) {
  console.log(`\n━━ ${f} ━━`);
  const code = await runBundledTest(`tests/v6664-reissue/${f}`, `v6664r-${f.replace(/\W+/g, '-')}`);
  if (code !== 0) failed.push(f);
}
console.log(failed.length ? `\nv6.6.6.4 reissue: FAILED ${failed.join(', ')}` : `\nv6.6.6.4 reissue: all ${files.length} gate suites passed.`);
process.exit(failed.length ? 1 : 0);
