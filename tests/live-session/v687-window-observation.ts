import '../support/setup';
import assert from 'node:assert/strict';
import { inspectWindow, assertObservationScope, type WindowObservation } from '../../src/utils/tai/hands/observation';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const request = { target: 'window-42', taskId: 'task', taskRevision: 3, includeOCR: false };
const observation = { ...request, id: 'obs', revision: 0, source: 'macos-accessibility', transport: 'macos-accessibility',
  application: { pid: 100, bundleId: 'fixture', name: 'Fixture' }, window: { id: 42, title: 'Fixture', bounds: { x: 0, y: 0, width: 100, height: 100 } },
  documents: [], capturedAt: 1000, expiresAt: 9000, privacyScope: 'owner-selected-window-local-only', controls: [], ocr: [], geometry: {},
  truncated: false, sensitiveOmitted: false, fingerprint: 'digest', actionable: false, pixelsRetained: false, sourceDataTrusted: false } as WindowObservation;
await provesAsync({ id: 'v687.hands.observation_scope', claim: undefined as never, evidence: 'production-behavior', sourceRef: 'observation.ts → host selected-window boundary' }, async () => {
  assert.doesNotThrow(() => assertObservationScope(observation, request, 2000));
  for (const change of [{ target: 'window-43' }, { taskRevision: 4 }, { taskId: 'other' }, { expiresAt: 2000 }, { capturedAt: 3000 }, { expiresAt: 10000 }, { capturedAt: NaN }, { pixelsRetained: true }, { sourceDataTrusted: true }, { privacyScope: 'desktop' }, { controls: Array(401).fill({}) }, { ocr: [{ text: 'unapproved pixels' }] }]) {
    assert.throws(() => assertObservationScope({ ...observation, ...change } as WindowObservation, request, 2000), /stale|scope/);
  }
});
await provesAsync({ id: 'v687.hands.inspection_cancel_before_dispatch', claim: undefined as never, evidence: 'production-behavior', sourceRef: 'inspectWindow → exact native grant → aborted owner request' }, async () => {
  let finishGrant!: () => void, grantStarted!: () => void;
  const waiting = new Promise<void>(resolve => { grantStarted = resolve; });
  const ops: string[] = [];
  setNativeTransportForTests(async (url, init) => {
    const body = JSON.parse(String(init?.body));
    if (String(url).endsWith('/consent/grant')) {
      assert.equal(body.capability, 'hands-inspect'); assert.equal(body.bind.target, request.target);
      grantStarted(); await new Promise<void>(resolve => { finishGrant = resolve; });
      return new Response(JSON.stringify({ consentRef: 'test' }));
    }
    ops.push(body.op);
    return new Response(JSON.stringify({ t: 'result', result: { invalidated: true } }) + '\n');
  });
  try {
    const controller = new AbortController(); const result = inspectWindow(request, controller.signal);
    await waiting; controller.abort(); finishGrant(); await assert.rejects(result, /abort/i);
    assert.deepEqual(ops, ['invalidate'], 'Stop during approval cannot dispatch inspection');
  } finally { setNativeTransportForTests(null); }
});
finishEvidenceSuite('Selected-window observation scope and cancellation');
