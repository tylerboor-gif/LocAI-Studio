import { runFixtures } from './desk-gesture-fixtures.mjs';
export const NATIVE_FIXTURES = ['tests/live-session/v687-window-observation.ts', 'tests/live-session/v687-working-mode.ts', 'tests/live-session/v687-trip-preparation.ts', 'tests/live-session/v687-native-rehearsal.ts', 'tests/live-session/v687-hands-pilot.ts', 'tests/mounted-ui/v687-hands-activity.tsx', 'tests/mounted-ui/v6853-dock-placement.tsx', 'tests/mounted-ui/v687-dummy-page-flow.tsx', 'tests/live-session/v687-hands-rules.ts'];
export const run = (ctx, options = {}) => runFixtures(NATIVE_FIXTURES, options);
