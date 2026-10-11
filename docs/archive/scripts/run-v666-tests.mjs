import { runBundledTest } from './run-bundled-test.mjs';
const intake = await runBundledTest('tests/v666-intake.ts', 'v666-intake');
const projects = await runBundledTest('tests/v666-projects.ts', 'v666-projects');
const audio = await runBundledTest('tests/v666-audio.ts', 'v666-audio');
const audioWire = await runBundledTest('tests/v666-audio-wire.ts', 'v666-audio-wire');
const tele = await runBundledTest('tests/v666-telemetry.ts', 'v666-telemetry');
const corrective = await runBundledTest('tests/v666-corrective.ts', 'v666-corrective', ['all']);
process.exit(intake || projects || audio || audioWire || tele || corrective);
