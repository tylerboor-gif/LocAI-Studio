import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { nativePreflight } from './native-preflight.mjs';
const selfRoot=fileURLToPath(new URL('../',import.meta.url));
const run=(file,args=[])=>execFileSync(process.execPath,[file,...args],{cwd:selfRoot,stdio:'inherit'});
run('scripts/check-version.mjs');
await nativePreflight({selfRoot});
// Resolve from this script, allowing the approved staged profile to reuse the
// installed ancestor dependency tree without pretending dependencies were copied
// into its isolated source. The guarded command remains Node + exact tsc entry.
const require = createRequire(import.meta.url);
// `--typechecked`: the caller has just run the same typecheck on this tree (CI's ci-typecheck step, which stops its stage when it fails).
if (!process.argv.includes('--typechecked')) run(require.resolve('typescript/bin/tsc'), ['-b']);
// Run the *pinned installed Vite entrypoint* under Node through the existing
// app-env wrapper. Offline Mode explicitly authorizes Node, NOT arbitrary
// standalone binaries; do not add unrestricted "vite" executable permission.
run('scripts/with-app-env.mjs', [process.execPath, join(dirname(require.resolve('vite/package.json')), 'bin', 'vite.js'), 'build']);
