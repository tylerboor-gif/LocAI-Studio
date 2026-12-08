// v6.8.8.6 session 6B Gate C (C5) — TIA > Voice "Stop listening after quiet": a row of five pills (Segmented, a radio group), 5 selected by
// default, a click saves the length and moves the selection; a saved length is shown selected on the next mount. Production TaiVoiceDelivery,
// mounted; the length is read when a session connects (proved in tests/live-session/v6886-s6b-gate-c-voice.ts). Made-up setting values only.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiVoiceDelivery } from '../../src/components/TaiVoiceDelivery';
import { loadTtsPrefs, resetTtsPrefsForTests, saveTtsPrefs } from '../../src/utils/tai/ttsPrefs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const host = document.createElement('div'); document.body.appendChild(host); const root = createRoot(host);
const group = () => host.querySelector('[role="radiogroup"][aria-label="Minutes of quiet before TIA stops listening"]') as HTMLElement | null;
const pills = () => [...(group()?.querySelectorAll('[role="radio"]') ?? [])] as HTMLElement[];
const selected = () => pills().filter(p => p.getAttribute('aria-checked') === 'true').map(p => p.textContent);

await provesAsync({ claim: undefined as never, id: 'v6886.s6b.c5_the_quiet_stretch_is_five_pills_with_five_selected_and_a_click_saves', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'TaiVoiceDelivery.tsx "Stop listening after quiet" (Segmented over QUIET_MINUTES), ttsPrefs quietMinutes' }, async () => {
  resetTtsPrefsForTests();
  await act(async () => root.render(<TaiVoiceDelivery />));
  assert.ok(group(), 'the row is a radio group named for its purpose'); assert.deepEqual(pills().map(p => p.textContent), ['1 min', '2 min', '5 min', '10 min', '30 min'], 'five pills');
  assert.deepEqual(selected(), ['5 min'], '5 is selected by default'); assert.equal(pills().find(p => p.textContent === '5 min')!.getAttribute('title'), '5 minutes (default)'); assert.equal(pills()[0].getAttribute('title'), '1 minute', 'one minute is singular');
  assert.match(group()!.closest('.ui-setting-row')?.textContent ?? '', /Stop listening after quiet/, 'in the row labelled "Stop listening after quiet"');
  assert.equal(host.querySelector('[data-tai-voice-quiet]')?.getAttribute('data-tai-voice-quiet'), '5'); assert.equal(group()!.closest('select'), null, 'no dropdown');
  // a click saves and moves the selection
  await act(async () => pills().find(p => p.textContent === '10 min')!.click());
  assert.equal(loadTtsPrefs().quietMinutes, 10, 'saved'); assert.deepEqual(selected(), ['10 min']); assert.equal(host.querySelector('[data-tai-voice-quiet]')?.getAttribute('data-tai-voice-quiet'), '10');
  await act(async () => pills().find(p => p.textContent === '1 min')!.click()); assert.equal(loadTtsPrefs().quietMinutes, 1); assert.deepEqual(selected(), ['1 min']);
  await act(async () => pills().find(p => p.textContent === '30 min')!.click()); assert.equal(loadTtsPrefs().quietMinutes, 30);
  // a change made elsewhere is shown (the row follows the saved setting), and a new mount shows the saved length
  await act(async () => { saveTtsPrefs({ quietMinutes: 2 }); }); assert.deepEqual(selected(), ['2 min']);
  await act(async () => root.unmount()); const again = createRoot(host); await act(async () => again.render(<TaiVoiceDelivery />)); assert.deepEqual(selected(), ['2 min'], 'the next mount shows the saved length'); assert.equal(pills().length, 5);
  await act(async () => again.unmount()); resetTtsPrefsForTests();
});
finishEvidenceSuite('v6886-s6b-quiet-pills');
