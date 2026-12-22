// v6.8.8.8 session 10, Track 2, Gate S (S1): what the paid brain may see is off by default on a new install, and every switch he saved is
// read as he saved it. Real: brains/paidSight.ts (loadPaidSight, paidMaySee, setPaidMaySee), the real switches components/TaiPaidSight.tsx
// CloudMaySee mounted (v6.8.8.11 s5: each source's switch on its own row, the card gone), turn/sessionSettings.ts settingsAtStart, prefsStore.ts (the launcher's store attached as the Mac's, made-up
// contents). Made-up data, no model, no network, no date. $0.
// Proves: (a) a new install reads {} and every source off, every switch is off, 0 of 12 on; (b) his five saved switches
// are read as saved and shown, and settingsAtStart lists the same five; (c) an odd stored value or unreadable JSON reads {}; (d) turning
// one off deletes its entry and leaves the other four.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { CloudMaySee } from '../../src/components/TaiPaidSight';
import { loadPaidSight, paidMaySee, setPaidMaySee, PAID_SIGHT_KEY } from '../../src/utils/tai/brains/paidSight';
import { PAID_SEEABLE } from '../../src/utils/tai/sourcePolicy';
import { masterCount } from '../../src/utils/tai/capabilities/controls';
import { attachMacPrefs, detachMacPrefsForTests, taiPrefGet } from '../../src/utils/tai/prefsStore';
import { settingsAtStart } from '../../src/utils/tai/turn/sessionSettings';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const settle = async (ms = 40) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const mountCard = async () => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(React.createElement(React.Fragment, null, ...PAID_SEEABLE.map(x => React.createElement(CloudMaySee, { key: x.source, source: x.source }))))); await settle();
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const switchOf = (el: Element | null) => (el?.getAttribute('role') === 'switch' ? el : el?.querySelector('[role="switch"]') ?? el) as HTMLElement;
const FIVE = ['hands', 'memory', 'reminders', 'spotlight', 'shelf'];
const savedRow = () => { attachMacPrefs({ [PAID_SIGHT_KEY]: JSON.stringify(Object.fromEntries(FIVE.map(k => [k, true]))) }, () => {}); };
const wholeStore = (value: string) => attachMacPrefs({ [PAID_SIGHT_KEY]: value }, () => {});

await provesAsync({ ...C, id: 'v6888.s10.s1.a_new_install_has_every_paid_source_off_and_the_card_says_so', sourceRef: 'paidSight.ts loadPaidSight, paidMaySee; TaiPaidSight.tsx CloudMaySee; capabilities/controls.ts cloud-see' }, async () => {
  localStorage.clear(); detachMacPrefsForTests();
  assert.deepEqual(loadPaidSight(), {});
  for (const x of PAID_SEEABLE) assert.equal(paidMaySee(x.source), false, `${x.source} is off`);
  const m = await mountCard();
  try {
    assert.deepEqual(masterCount('cloud-see'), { on: 0, of: PAID_SEEABLE.length }, `0 of ${PAID_SEEABLE.length} on`);
    const rows = [...m.host.querySelectorAll('[data-tai-cloud-may-see]')]; assert.equal(rows.length, PAID_SEEABLE.length, 'one switch for each source');
    for (const r of rows) assert.equal(switchOf(r).getAttribute('aria-checked'), 'false');
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6888.s10.s1.his_saved_row_is_read_as_he_saved_it_in_the_reader_the_card_and_the_session_export', sourceRef: 'paidSight.ts loadPaidSight; CloudMaySee; turn/sessionSettings.ts settingsAtStart' }, async () => {
  localStorage.clear(); savedRow();
  try {
    assert.deepEqual(loadPaidSight(), Object.fromEntries(FIVE.map(k => [k, true]))); assert.equal(paidMaySee('calendar' as never), false);
    const m = await mountCard();
    try {
      assert.deepEqual(masterCount('cloud-see'), { on: 5, of: PAID_SEEABLE.length });
      const on = [...m.host.querySelectorAll('[data-tai-cloud-may-see]')].filter(e => switchOf(e).getAttribute('aria-checked') === 'true').map(e => e.getAttribute('data-tai-cloud-may-see')).sort();
      assert.deepEqual(on, [...FIVE].sort());
    } finally { await m.unmount(); }
    assert.deepEqual(settingsAtStart().paidMaySee, Object.fromEntries(FIVE.map(k => [k, true])));
  } finally { detachMacPrefsForTests(); }
});

await provesAsync({ ...C, id: 'v6888.s10.s1.odd_or_unreadable_stored_values_read_as_off', sourceRef: 'paidSight.ts loadPaidSight (only exact true, only known sources)' }, async () => {
  localStorage.clear();
  try {
    wholeStore(JSON.stringify({ mail: 'yes', notes: 1, made_up: true })); assert.deepEqual(loadPaidSight(), {});
    wholeStore('not json'); assert.deepEqual(loadPaidSight(), {});
  } finally { detachMacPrefsForTests(); }
});

await provesAsync({ ...C, id: 'v6888.s10.s1.turning_a_source_off_deletes_its_entry_and_leaves_the_others', sourceRef: 'paidSight.ts setPaidMaySee' }, async () => {
  localStorage.clear(); savedRow();
  try {
    setPaidMaySee('memory', false);
    const stored = JSON.parse(taiPrefGet(PAID_SIGHT_KEY) ?? '{}') as Record<string, unknown>;
    assert.ok(!('memory' in stored), 'no memory key is stored'); assert.deepEqual(Object.keys(stored).sort(), ['hands', 'reminders', 'shelf', 'spotlight']); assert.ok(Object.values(stored).every(v => v === true));
  } finally { detachMacPrefsForTests(); localStorage.clear(); }
});

finishEvidenceSuite('v6.8.8.8 s10 Gate S: what the paid brain may see is off by default and read as he saved it');
