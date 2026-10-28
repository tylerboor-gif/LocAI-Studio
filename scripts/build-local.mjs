import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { nativePreflight } from './native-preflight.mjs';
const selfRoot=fileURLToPath(new URL('../',import.meta.url));
const run=(file,args=[])=>execFileSync(process.execPath,[file,...args],{cwd:selfRoot,stdio:'inherit'});
run('scripts/check-version.mjs');
await nativePreflight({selfRoot});
run('node_modules/typescript/bin/tsc',['-b']);
run('scripts/with-app-env.mjs',['vite','build']);
