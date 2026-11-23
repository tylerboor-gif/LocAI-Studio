// v6.8.7.2 (Ty, 2026-11-13): Apple's model answered "why does a minor chord progression sound sad?" three times by offering
// to check the calendar and reminders. The turn's own lines now say: answer what was asked; no unasked offers to read the
// owner's data; recalled memories are past notes, never a task. Pure, no model.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { scopeLine, NO_TOOLS_LINE } from '../../src/utils/tai/brains/appleBrain';
import { workingGuidance, workingProfileFrom } from '../../src/utils/tai/workingMode';
import { proves, finishEvidenceSuite } from '../support/evidence';

proves({ claim: 'v6872.tai.answers_the_question', id: 'v6872.apple.no_unasked_data_offers_and_no_standing_task', evidence: 'production-behavior', sourceRef: 'brains/appleBrain.scopeLine + workingMode.workingGuidance' }, () => {
  const q = 'Why does a minor chord progression in a song make people sad?';
  // Tools offered (calendar etc.) but none relevant to the question: the line forbids tools and unasked offers.
  const line = scopeLine(undefined, true, false);
  assert.equal(line, `${NO_TOOLS_LINE}\n\n`);
  assert.match(line, /do not offer to read Ty's calendar, reminders or other data unless Ty asks/);
  const g = workingGuidance(workingProfileFrom({}, 'auto'));   // v6.8.8 P1a: a plain turn (no look, passages, planning decision or task)
  assert.match(g, /Answer what Ty just asked/);
  assert.doesNotMatch(g, /current task/, 'no standing task for the model to carry forward');
  // A calendar question still reads the calendar.
  assert.equal(scopeLine('calendar', true, true), 'Read Ty\'s calendar now to answer this; what earlier turns said about it may be out of date.\n\n');   // Gate T corrective (item 5): the tool's name is not quoted to the model
  assert.doesNotMatch(scopeLine('calendar', true, true) + line, /calendar_read|\bcheck/i);
});

finishEvidenceSuite('v6.8.7.2 — Apple answers the question it was asked');
