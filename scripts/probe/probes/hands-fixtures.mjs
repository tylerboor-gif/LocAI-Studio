// Production safeguards exercised with dummy data only. No live/native/model acceptance.
import { runFixtures, DESK_GESTURE_FIXTURES } from './desk-gesture-fixtures.mjs';
export const HANDS_FIXTURES = Object.freeze([
  ...DESK_GESTURE_FIXTURES,
  'tests/live-session/v687-hands-pilot.ts',
  'tests/mounted-ui/v687-hands-activity.tsx',
  'tests/live-session/v6866-action-records.ts',
  'tests/live-session/v6862-dispatch.ts',
  'tests/live-session/v6853-direct-look.ts',
  'tests/live-session/v6853-look-choice-recovery.ts',
  'tests/mounted-ui/tai-vision-evidence.tsx',
  'tests/mounted-ui/tai-vision-turn-evidence.tsx',
]);
export async function run(ctx, options = {}) { return runFixtures(HANDS_FIXTURES, options); }
