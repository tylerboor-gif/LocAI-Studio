// Deterministic Desk Lab checks only. Never described as live-camera acceptance.
import { run as runFixtures } from './knowing-fixtures.mjs';
export const DESK_GESTURE_FIXTURES = Object.freeze([
  'tests/mounted-ui/v6866-desk-lab.tsx',
  'tests/mounted-ui/v687-desk-gestures.tsx',
]);
export async function run(ctx, options = {}) {
  return runFixtures(ctx, { ...options, files: DESK_GESTURE_FIXTURES });
}
