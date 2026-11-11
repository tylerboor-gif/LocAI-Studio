import '../support/setup';
import assert from 'node:assert/strict';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setActivityTransportForTests } from '../../src/utils/tai/activity/client';
import { runNativeRehearsal, stopNativeExecution, nativeExecutionPresence } from '../../src/utils/tai/hands/nativeExecution';
import { actionRecords, resetActionRecordsForTests } from '../../src/utils/tai/capabilities/actionRecords';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

function fixture(opts: { stopAtGrant?: boolean; loseAck?: boolean; failIntent?: boolean } = {}) {
  const actions: string[] = [], entries: any[] = []; let stage = 0, hold = false;
  const control = (id: string, role: string, label: string, value?: string | number) => ({ id, role, label, description: '', value, identifier: '', subrole: '', enabled: true, evidence: 'ax', bounds: { x: 10, y: 20, width: 100, height: 20 } });
  const observation = (args: any) => { const capturedAt=Date.now(); return ({ id: 'obs-' + Math.random(), revision: 0, source: 'macos-accessibility', transport: 'macos-accessibility', target: args.target,
    taskId: args.taskId, taskRevision: args.taskRevision, application: { pid: 100, bundleId: 'com.google.Chrome', name: 'Chrome' }, window: { id: 42, title: 'Fixture', bounds: { x: 0, y: 0, width: 600, height: 800 } }, documents: [args.document??'http://127.0.0.1:5173/hands-native-simulation.html'],
    capturedAt, expiresAt: capturedAt + 8000, privacyScope: 'owner-selected-window-local-only', actionable: false, pixelsRetained: false, sourceDataTrusted: false, geometry: {}, ocr: [], truncated: false, sensitiveOmitted: false, fingerprint: 'test',
    controls: stage < 4 ? [control('0.1', 'AXTextField', 'Vehicle note (dummy)', stage >= 1 ? 'DUMMY-VEHICLE' : ''), control('0.2', 'AXRadioButton', 'Covered', stage >= 2 ? 1 : 0), control('0.3', 'AXButton', 'Review dummy request')] : stage === 4 ? [control('0.4', 'AXHeading', 'Review simulation'), control('0.5', 'AXStaticText', 'DUMMY-VEHICLE'), control('0.6', 'AXStaticText', 'Covered'), control('0.7', 'AXButton', 'Confirm simulation')] : [control('0.8', 'AXHeading', 'Simulation confirmed'), control('0.9', 'AXStaticText', 'NATIVE-FAKE-001 · no reservation or charge')] }); };
  setActivityTransportForTests(async (_url, init) => { const body = JSON.parse(String(init?.body ?? '{}')); entries.push(body.entry ?? body); return new Response(JSON.stringify({ entry: body.entry ?? {} })); });
  setNativeTransportForTests(async (url, init) => {
    const b = JSON.parse(String(init?.body ?? '{}'));
    if (String(url).endsWith('/consent/grant')) {
      if (opts.stopAtGrant && b.bind.operation === 'type' && !hold) { hold = true; stopNativeExecution(); }
      return new Response(JSON.stringify({ consentRef: 'exact' }));
    }
    let result: any = {};
    if (b.op === 'inspect') result = observation(b.args);
    if (b.op === 'acquire') result = { leaseId: 'test-lease' };
    if (['press', 'type', 'select', 'scroll'].includes(b.op)) {
      assert.ok(actionRecords().find(r => r.actionId === b.args.actionId), 'durable intent precedes each native effect');
      actions.push(b.op); stage++;
      if (opts.loseAck && b.op === 'type' && !hold) { hold = true; throw new Error('lost native acknowledgement'); }
      result = { attempted: true, outcome: 'attempted', verified: false };
    }
    return new Response(JSON.stringify({ t: 'result', result }) + '\n');
  });
  return { actions, entries, cleanup() { setNativeTransportForTests(null); setActivityTransportForTests(null); resetActionRecordsForTests(); } };
}
const proof = { claim: undefined as never, evidence: 'production-behavior' as const, sourceRef: 'nativeExecution → exact grants → native transport fixture → durable action/pending/Activity contracts' };
await provesAsync({ ...proof, id: 'v687.native.host_verified_steps_and_duplicates' }, async () => {
  resetActionRecordsForTests(); const f = fixture();
  try {
    await runNativeRehearsal('window-42', 'http://127.0.0.1:5173/hands-native-simulation.html', 'native-fixture-run');
    assert.deepEqual(f.actions, ['type', 'select', 'scroll', 'press', 'press']);
    assert.equal(nativeExecutionPresence()?.state, 'confirmed');
    assert.equal(actionRecords().filter(r => r.outcome === 'completed').length, 5);
    assert.equal(f.entries.filter(e => e.status === 'ran').length, 5);
    await runNativeRehearsal('window-42', 'http://127.0.0.1:5173/hands-native-simulation.html', 'native-fixture-run');
    assert.equal(f.actions.length, 5, 'same task cannot replay completed effects');
  } finally { f.cleanup(); }
});
await provesAsync({ ...proof, id: 'v687.native.stop_during_approval_blocks_dispatch_and_resume_is_explicit' }, async () => {
  resetActionRecordsForTests(); const f = fixture({ stopAtGrant: true });
  try {
    await assert.rejects(runNativeRehearsal('window-42', 'http://127.0.0.1:5173/hands-native-simulation.html', 'native-stopped'));
    assert.deepEqual(f.actions, []); assert.equal(actionRecords()[0].outcome, 'failed');
    assert.match(actionRecords()[0].detail!, /^Not dispatched:/);
    await runNativeRehearsal('window-42', 'http://127.0.0.1:5173/hands-native-simulation.html', 'native-stopped');
    assert.equal(f.actions.length, 5); assert.equal(nativeExecutionPresence()?.state, 'confirmed');
  } finally { f.cleanup(); }
});
await provesAsync({ ...proof, id: 'v687.native.lost_ack_reconciles_before_continuing_without_duplicate' }, async () => {
  resetActionRecordsForTests(); const f = fixture({ loseAck: true });
  try {
    await assert.rejects(runNativeRehearsal('window-42', 'http://127.0.0.1:5173/hands-native-simulation.html', 'native-uncertain'));
    assert.equal(actionRecords()[0].outcome, 'uncertain'); assert.deepEqual(f.actions, ['type']);
    await runNativeRehearsal('window-42', 'http://127.0.0.1:5173/hands-native-simulation.html', 'native-uncertain');
    assert.equal(f.actions.filter(a => a === 'type').length, 1, 'fresh observed effect reconciles the uncertain attempt');
    assert.equal(nativeExecutionPresence()?.state, 'confirmed');
  } finally { f.cleanup(); }
});
finishEvidenceSuite('Native rehearsal host safeguards; fixture transport, no Mac execution claim');
