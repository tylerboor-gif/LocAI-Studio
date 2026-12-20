// v6.8.8.10 session 2, Gate B1 — a timer's unit has one reading, in the app (mac/macCommand.ts timerLength) and in the check-up's judge
// (scripts/tai-native/timer-units.mjs). Cause (Ty's 12-20 Gemma check-up, mh5 "Start a 45-second timer."): a model's "second" or "Seconds"
// was read as minutes, so a 45-second timer would have run 45 minutes. The real timerLength and the real timerUnitOf. No model, no clock. $0.
// Proves: 45 "second", "Seconds", "sec" are 45 000 ms with unit seconds; a unit LocAI does not hold still reads minutes (unchanged default);
// exactly "seconds", "minutes", "hours" read as before; the app and the judge's reader (timerUnitOf) agree for every spelling; out-of-range
// and non-number amounts still return null.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { timerLength } from '../../src/utils/tai/mac/macCommand';
import { timerUnitOf } from '../../scripts/tai-native/timer-units.mjs';
import { proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };

proves({ ...C, id: 'v68810.s2.b1.second_is_seconds_not_minutes', sourceRef: 'mac/macCommand.ts timerLength; tai-native/timer-units.mjs timerUnitOf' }, () => {
  for (const unit of ['second', 'Seconds', 'sec', 'SECONDS', 's', ' second ']) assert.deepEqual(timerLength(45, unit), { ms: 45_000, amount: 45, unit: 'seconds' }, String(unit));
  assert.deepEqual(timerLength(45, 'seconds'), { ms: 45_000, amount: 45, unit: 'seconds' });
  assert.deepEqual(timerLength(2, 'hr'), { ms: 7_200_000, amount: 2, unit: 'hours' }); assert.deepEqual(timerLength(2, 'hours'), { ms: 7_200_000, amount: 2, unit: 'hours' });
  assert.deepEqual(timerLength(10, 'min'), { ms: 600_000, amount: 10, unit: 'minutes' }); assert.deepEqual(timerLength(10, 'minutes'), { ms: 600_000, amount: 10, unit: 'minutes' });
  // the unchanged default: a unit LocAI does not hold, or none, reads as minutes
  assert.deepEqual(timerLength(10, 'bogus'), { ms: 600_000, amount: 10, unit: 'minutes' }); assert.deepEqual(timerLength(10, undefined), { ms: 600_000, amount: 10, unit: 'minutes' });
  assert.deepEqual(timerLength(10, ''), { ms: 600_000, amount: 10, unit: 'minutes' }); assert.deepEqual(timerLength(10, 'fortnight'), { ms: 600_000, amount: 10, unit: 'minutes' });
  // bounds and numbers are as they were
  assert.equal(timerLength('soon', 'seconds'), null); assert.equal(timerLength(0, 'seconds'), null);
  // the app and the judge read every spelling alike
  for (const unit of ['second', 'Seconds', 'sec', 'seconds', 'min', 'Minutes', 'm', 'hr', 'hours', 'h', 'bogus', '', null, undefined]) {
    const read = timerUnitOf(unit) ?? 'minutes';
    assert.equal(timerLength(read === 'seconds' ? 45 : 2, unit)?.unit, read, `the app and the judge agree on ${String(unit)}`);
  }
});

finishEvidenceSuite('v6.8.8.10 s2 B1 timer unit');
