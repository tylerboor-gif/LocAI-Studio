// v6.8.8.1 re-check (Ty, 11-24), mounted: (1) the 3D copy's boundary (ShapeBoundary): a copy that cannot be drawn renders
// nothing, nothing outside it is touched, and the reason handed up is the package line when a package is missing and the
// plain one otherwise; a copy that draws is left alone. (2) The Desk Lab's "Pin the controls" switch is under Work area and
// writes (and removes) its one stored setting; the scan and copy help say what they should.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { DeskLab, REPLICA_HELP, SCAN_HELP } from '../../src/components/DeskLab';
import { ShapeBoundary } from '../../src/components/desklab/ShapeSlot';
import { SHAPE_DRAW_FAILED, SHAPE_PACKAGE_MISSING } from '../../src/components/desklab/shapeReadout';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6881.recheck' as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = async (ms = 30) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const PACKAGE_MESSAGE = 'The package @sparkjsdev/spark is not installed. Quit LocAI, run npm install in the LocAI folder, and start it again.';

/** React logs a render error it was told to catch, and the boundary warns: expected here, and silenced. */
async function quietly<T>(fn: () => Promise<T>): Promise<T> {
  const error = console.error, warn = console.warn;
  console.error = () => undefined; console.warn = () => undefined;
  try { return await fn(); } finally { console.error = error; console.warn = warn; }
}
const Throws = ({ message }: { message: string }): never => { throw new Error(message); };

async function boundary(child: 'boom' | 'package' | 'fine') {
  const failed: string[] = [], host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(<div>
    <p data-outside>still here</p>
    <div data-inside><ShapeBoundary onFailed={why => failed.push(why)}>{child === 'boom' ? <Throws message="boom" /> : child === 'package' ? <Throws message={PACKAGE_MESSAGE} /> : <span data-drawn>drawn</span>}</ShapeBoundary></div>
  </div>));
  await settle();
  const out = { failed, inside: host.querySelector('[data-inside]')!.innerHTML, outside: host.querySelector('[data-outside]')?.textContent ?? null, drawn: !!host.querySelector('[data-drawn]') };
  await act(async () => root.unmount()); host.remove();
  return out;
}

await provesAsync({ ...C, id: 'v6881.recheck.a_3d_copy_that_cannot_be_drawn_renders_nothing_touches_nothing_else_and_says_why_once', sourceRef: 'ShapeSlot.ShapeBoundary: getDerivedStateFromError → null, componentDidCatch → onFailed(shapeFailedLine(error))' }, async () => {
  await quietly(async () => {
    const boom = await boundary('boom');
    assert.equal(boom.inside, '', 'a copy that throws renders nothing inside the boundary'); assert.equal(boom.outside, 'still here', 'a sibling outside it still renders');
    assert.deepEqual(boom.failed, [SHAPE_DRAW_FAILED], 'one report, the plain line');
    const missing = await boundary('package');
    assert.equal(missing.inside, ''); assert.equal(missing.outside, 'still here');
    assert.deepEqual(missing.failed, [SHAPE_PACKAGE_MISSING], 'a package that is not installed says what to do');
  });
  const fine = await boundary('fine');
  assert.equal(fine.drawn, true, 'a copy that draws is rendered'); assert.equal(fine.outside, 'still here'); assert.deepEqual(fine.failed, [], 'and nothing is reported');
});

await provesAsync({ ...C, id: 'v6881.recheck.the_desk_lab_pin_the_controls_switch_is_under_work_area_and_keeps_its_setting', sourceRef: 'DeskLab: Toggle data-desk-pin-controls inside the Work area SettingRow → setDeskPinControls (localStorage locai.deskLab.pinControls)' }, async () => {
  const KEY = 'locai.deskLab.pinControls', read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  try { localStorage.removeItem(KEY); } catch { /* none */ }
  setNativeTransportForTests((async () => Response.json({})) as typeof fetch);
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try {
    await act(async () => root.render(<DeskLab />)); await settle(100);
    const toggle = () => host.querySelector('[data-desk-pin-controls]') as HTMLButtonElement | null;
    assert.ok(toggle(), 'the switch is on the page');
    const row = [...host.querySelectorAll('.ui-setting-row')].find(r => r.querySelector(':scope > .ui-setting-text > .ui-setting-label')?.textContent === 'Work area');
    assert.ok(row, 'the Work area row'); assert.ok(row.contains(toggle()), 'the switch is inside the Work area row');
    assert.equal(toggle()!.getAttribute('aria-checked'), 'false'); assert.equal(read(), null, 'off to begin with');
    await act(async () => { toggle()!.click(); }); await settle(5);
    assert.equal(toggle()!.getAttribute('aria-checked'), 'true'); assert.equal(read(), 'on', 'on is written');
    await act(async () => { toggle()!.click(); }); await settle(5);
    assert.equal(toggle()!.getAttribute('aria-checked'), 'false'); assert.equal(read(), null, 'off removes it');
  } finally { await act(async () => root.unmount()); host.remove(); setNativeTransportForTests(null); try { localStorage.removeItem(KEY); } catch { /* none */ } }
});

await provesAsync({ ...C, evidence: ['production-behavior'] as Array<'production-behavior'>, id: 'v6881.recheck.the_scan_help_says_how_to_hold_it_and_the_copy_help_no_longer_mentions_capturing', sourceRef: 'DeskLab SCAN_HELP, REPLICA_HELP' }, async () => {
  assert.ok(SCAN_HELP.includes('Scans work best with the object lying down, face up, or held up.'));
  assert.doesNotMatch(SCAN_HELP, /tall things/i);
  assert.doesNotMatch(REPLICA_HELP, /Capture what I’m holding|the C key/);
});

finishEvidenceSuite('v6.8.8.1 re-check: the 3D copy boundary and the Pin the controls switch');
