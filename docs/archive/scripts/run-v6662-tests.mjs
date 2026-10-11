import { runBundledTest } from './run-bundled-test.mjs';
import { appendFileSync } from 'node:fs';
for (const [file, label] of [
  ['tests/v6662-hub-lifecycle.tsx', 'v6662-lifecycle'],
  ['tests/v6662-audio-cost.ts', 'v6662-audio-cost'],
  ['tests/v6662-watch-isolation.ts', 'v6662-watch'],
  ['tests/v6662-selfbuild-source.tsx', 'v6662-selfbuild-source'],
  ['tests/v6662-presets-selfheal.tsx', 'v6662-presets-selfheal'],
  ['tests/v6662-owner-smoke-reissue.ts', 'v6662-owner-smoke-reissue'],
  ['tests/v6662-hub-presentation.ts', 'v6662-hub-presentation'],
]) {
  const code = await runBundledTest(file, label);
  if (code !== 0) process.exit(code);
}
const evidenceFile = process.env.LOCAI_EVIDENCE_FILE;
if (evidenceFile) appendFileSync(evidenceFile, `${JSON.stringify({ claimId: 'regression.v6662_closure_suite', id: 'v6663.retained.v6662', passed: true, evidenceKind: 'production-behavior', sourceRef: 'scripts/run-v6662-tests.mjs complete retained suite' })}\n`);
