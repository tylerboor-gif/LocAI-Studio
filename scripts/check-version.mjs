// v5.3.1 — package.json and src/types.ts both state the app version, and in
// v5.3.0 they disagreed for an entire release. This runs before build and
// refuses rather than reminding.
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
const src = readFileSync(new URL('../src/types.ts', import.meta.url), 'utf8');
const m = src.match(/export const APP_VERSION = '([^']+)'/);

if (!m) {
  console.error('check-version: APP_VERSION not found in src/types.ts');
  process.exit(1);
}
if (m[1] !== pkg) {
  console.error(
    `check-version: package.json says ${pkg}, src/types.ts says ${m[1]}.\n`
    + 'The UI would ship reporting the wrong version. Update both.',
  );
  process.exit(1);
}
console.log(`check-version: ${pkg} ✓`);
