import test from 'node:test';
import assert from 'node:assert/strict';
import { createConsentLedger, capabilityFor } from './consent.mjs';
const request = { operation: 'inspect', target: 'window-42', taskId: 'task-one', taskRevision: 3, includeOCR: false };
const ledger = () => createConsentLedger({ selfRoot: '/tmp/locai-hands-policy', write: false, persist: false });
test('read approval cannot authorize a different window, revision, pixels or operation', () => {
  const l = ledger(), grant = l.grant('hands-inspect', { bind: request }); assert.equal(grant.ok, true);
  for (const change of [{ target: 'window-43' }, { taskId: 'another' }, { taskRevision: 4 }, { includeOCR: true }, { operation: 'verify', observationId: 'old' }]) {
    const a = { ...request, ...change }; assert.equal(l.authorize('hands', a.operation, a, grant.consentRef).ok, false);
  }
  const allowed = l.authorize('hands', 'inspect', request, grant.consentRef); assert.equal(allowed.ok, true);
  allowed.consume(); assert.equal(l.authorize('hands', 'inspect', request, grant.consentRef).ok, false);
});
test('no action, display, malformed or standing read authority is admitted', () => {
  const l = ledger();
  for (const operation of ['press', 'type', 'select', 'scroll', 'unknown']) assert.ok(capabilityFor('hands', operation, request).refuse);
  // v6.8.7: the supervision diagnostic reports input-monitor counts only, like availability; it needs and grants nothing.
  assert.equal(capabilityFor('hands', 'supervision', {}), null);
  for (const change of [{ target: 'display-42' }, { taskRevision: -1 }, { taskRevision: NaN }, { taskId: '' }, { includeOCR: undefined }]) assert.ok(l.grant('hands-inspect', { bind: { ...request, ...change } }).error);
  assert.ok(l.grant('hands-inspect').error); assert.ok(l.arm('hands-inspect').error);
});
test('revocation and expiry prevent delayed dispatch', () => {
  let time = 0;
  const l = createConsentLedger({ selfRoot: '/tmp/locai-hands-policy', now: () => time, write: false, persist: false });
  const first = l.grant('hands-inspect', { bind: request }); time = first.expiresAt + 1;
  assert.equal(l.authorize('hands', 'inspect', request, first.consentRef).ok, false);
  const second = l.grant('hands-inspect', { bind: request }); l.disarmAll();
  assert.equal(l.authorize('hands', 'inspect', request, second.consentRef).ok, false);
});
test('image interpretation approval binds the exact question and cannot enable tools or execution', () => {
  const l = ledger(), bind = { ...request, operation: 'interpret', includeOCR: true, question: 'What is in this window?' };
  assert.ok(l.grant('hands-inspect', { bind: { ...bind, includeOCR: false } }).error);
  const g = l.grant('hands-inspect', { bind });
  assert.equal(l.authorize('hands', 'interpret', { ...bind, question: 'Read a different thing' }, g.consentRef).ok, false);
  assert.equal(l.authorize('hands', 'press', bind, g.consentRef).ok, false);
  assert.equal(l.authorize('hands', 'interpret', bind, g.consentRef).ok, true);
});
test('native acquisition is local-fixture-only and cannot reuse read consent', () => {
  const l = ledger(), bind = { ...request, operation: 'acquire', document: 'http://127.0.0.1:5173/hands-native-simulation.html' };
  for (const document of ['https://example.com/hands-native-simulation.html', 'http://127.0.0.1:5173/other', 'http://127.0.0.1:5173/hands-native-simulation.html?next=outside', 'http://localhost:80/hands-native-simulation.html', 'http://user@localhost:5173/hands-native-simulation.html']) {
    assert.ok(l.grant('hands-native-action', { purpose: 'native-rehearsal', bind: { ...bind, document } }).error);
  }
  assert.ok(l.grant('hands-native-action', { bind }).error, 'purpose cannot be inferred');
  const read = l.grant('hands-inspect', { bind: request }); assert.equal(l.authorize('handsExecutor', 'acquire', bind, read.consentRef).ok, false);
  const g = l.grant('hands-native-action', { purpose: 'native-rehearsal', bind });
  const allowed = l.authorize('handsExecutor', 'acquire', { ...bind, purpose: 'anything-else' }, g.consentRef);
  assert.equal(allowed.ok, true); assert.equal(allowed.args.purpose, 'native-rehearsal', 'purpose comes from grant, never caller');
});
test('native step binding rejects changed lease, observation, target, value, task, action and replay', () => {
  const l = ledger(), bind = { ...request, operation: 'type', leaseId: 'lease-one', observationId: 'observation-one', controlId: '0.1.3', actionId: 'action-one', intentRef: 'action-one', value: 'DUMMY' };
  const g = l.grant('hands-native-action', { purpose: 'native-rehearsal', bind });
  assert.equal(g.ok, true);
  for (const change of [{ leaseId: 'other' }, { observationId: 'other' }, { controlId: '0.2' }, { operation: 'press' }, { taskId: 'other' }, { taskRevision: 4 }, { value: 'DIFFERENT' }, { target: 'window-100' }, { actionId: 'action-two', intentRef: 'action-two' }]) {
    const a = { ...bind, ...change }; assert.equal(l.authorize('handsExecutor', a.operation, a, g.consentRef).ok, false);
  }
  const a = l.authorize('handsExecutor', 'type', bind, g.consentRef); assert.equal(a.ok, true); a.consume();
  assert.equal(l.authorize('handsExecutor', 'type', bind, g.consentRef).ok, false);
  assert.ok(l.grant('hands-native-action', { purpose: 'native-rehearsal', bind: { ...bind, intentRef: '' } }).error);
  assert.ok(capabilityFor('handsExecutor', 'navigate', bind).refuse);
});

test('inspection approval cannot drift to another application or document', () => {
  const l=ledger(),bind={...request,applicationBundleId:'com.google.Chrome',expectedWindowTitle:'Dummy',document:'http://127.0.0.1:5173/hands-native-simulation.html'};
  const g=l.grant('hands-inspect',{bind});assert.equal(g.ok,true);
  for(const change of [{applicationBundleId:'com.apple.Safari'},{expectedWindowTitle:'Other'},{document:'https://example.com'}])assert.equal(l.authorize('hands','inspect',{...bind,...change},g.consentRef).ok,false);
});

// v6.8.8.8 session 9 (Gates H1, H2): reading the front window needs nothing; typing in an app is a per-use grant bound to the exact text.
const acquireArgs = { purpose: 'app-typing', target: '', taskId: 't', taskRevision: 0, app: 'TextEdit' };
const insertBind = { purpose: 'app-typing', operation: 'insert', target: 'app-100', taskId: 't', taskRevision: 0, leaseId: 'lease-one', actionId: 'action-one', intentRef: 'action-one', value: 'Made-up sentence for the stand-in.' };
test('H1 reading the front window needs nothing from the ledger', () => {
  assert.equal(capabilityFor('hands', 'readFront', {}), null);
  assert.equal(capabilityFor('hands', 'readFront', { app: 'TextEdit' }), null);
});
test('H2 acquiring a typing lease and an exact insert need hands-app-type; a bad insert is refused', () => {
  assert.equal(capabilityFor('handsExecutor', 'acquire', acquireArgs), 'hands-app-type');
  assert.equal(capabilityFor('handsExecutor', 'insert', insertBind), 'hands-app-type');
  assert.ok(capabilityFor('handsExecutor', 'insert', { ...insertBind, value: 'x'.repeat(2001) }).refuse, 'over 2000 chars');
  assert.equal(capabilityFor('handsExecutor', 'insert', { ...insertBind, value: 'x'.repeat(2000) }), 'hands-app-type', 'exactly 2000 chars');
  assert.ok(capabilityFor('handsExecutor', 'insert', { ...insertBind, intentRef: 'another-action' }).refuse, 'intentRef must be the actionId');
  assert.ok(capabilityFor('handsExecutor', 'insert', { ...insertBind, value: '' }).refuse, 'empty text');
  assert.ok(capabilityFor('handsExecutor', 'insert', { ...insertBind, purpose: undefined }).refuse, 'no purpose, no app-typing');
  assert.ok(capabilityFor('handsExecutor', 'type', insertBind).refuse, 'typing in an app is the insert step, not type');
});
test('H2 a typing grant covers only its exact text, lease, action and app; once only', () => {
  const l = ledger(), g = l.grant('hands-app-type', { purpose: 'app-typing', bind: insertBind });
  assert.equal(g.ok, true);
  for (const change of [{ value: 'A different sentence.' }, { leaseId: 'lease-two' }, { actionId: 'action-two', intentRef: 'action-two' }, { target: 'app-101' }, { taskId: 'other' }, { taskRevision: 1 }]) {
    const a = { ...insertBind, ...change }; assert.equal(l.authorize('handsExecutor', 'insert', a, g.consentRef).ok, false, JSON.stringify(change));
  }
  assert.equal(l.authorize('handsExecutor', 'acquire', acquireArgs, g.consentRef).ok, false, 'an insert grant does not open a lease');
  const ok = l.authorize('handsExecutor', 'insert', insertBind, g.consentRef); assert.equal(ok.ok, true); ok.consume();
  assert.equal(l.authorize('handsExecutor', 'insert', insertBind, g.consentRef).ok, false, 'consumed');
});
test('H2 a lease grant is bound to the app he named and cannot be made without exact binding', () => {
  const l = ledger(), g = l.grant('hands-app-type', { purpose: 'app-typing', bind: { ...acquireArgs, operation: 'acquire' } });
  assert.equal(g.ok, true);
  assert.equal(l.authorize('handsExecutor', 'acquire', { ...acquireArgs, app: 'Notes' }, g.consentRef).ok, false);
  assert.equal(l.authorize('handsExecutor', 'acquire', acquireArgs, g.consentRef).ok, true);
  assert.ok(l.grant('hands-app-type', { purpose: 'app-typing', bind: { ...insertBind, value: 'x'.repeat(2001) } }).error);
  assert.ok(l.grant('hands-app-type', { purpose: 'native-rehearsal', bind: insertBind }).error, 'wrong purpose');
  assert.ok(l.grant('hands-app-type').error);
});
test('H2 the practice scope keeps its own bindings: a practice step is hands-native-action, and an app-typing grant does not authorize it', () => {
  const practice = { ...request, operation: 'type', leaseId: 'lease-one', observationId: 'observation-one', controlId: '0.1.3', actionId: 'action-one', intentRef: 'action-one', value: 'DUMMY', target: 'window-42' };
  assert.equal(capabilityFor('handsExecutor', 'type', practice), 'hands-native-action');
  assert.equal(capabilityFor('handsExecutor', 'acquire', { ...request, operation: 'acquire', document: 'http://127.0.0.1:5173/hands-native-simulation.html' }), 'hands-native-action');
  const l = ledger(), g = l.grant('hands-app-type', { purpose: 'app-typing', bind: insertBind });
  assert.equal(l.authorize('handsExecutor', 'type', practice, g.consentRef).ok, false);
  const n = l.grant('hands-native-action', { purpose: 'native-rehearsal', bind: practice });
  assert.equal(l.authorize('handsExecutor', 'insert', insertBind, n.consentRef).ok, false, 'a practice grant does not type in an app');
});

// v6.8.8.8 session 9A (B6): hands.target needs no grant; a typing grant for acquire is bound to the pid the page bound.
const acquire = { operation: 'acquire', purpose: 'app-typing', target: '', taskId: 'task-one', taskRevision: 3, app: 'TextEdit', bundleId: 'com.apple.TextEdit' };
test('S9A hands.target goes through the ledger with no grant, like readFront', () => {
  const l = ledger();
  assert.equal(capabilityFor('hands', 'target', { own: {}, neverTouch: [], pausedSeeds: [] }), null);
  assert.equal(capabilityFor('hands', 'readFront', {}), null);
  assert.equal(l.authorize('hands', 'target', { app: 'Notes' }).ok, true);
  assert.equal(l.authorize('hands', 'readFront', {}).ok, true);
});
test('S9A handsTypingBinding: an acquire grant made for one pid does not authorize another, or none', () => {
  const l = ledger(), g = l.grant('hands-app-type', { purpose: 'app-typing', bind: { ...acquire, pid: 100 } });
  assert.equal(g.ok, true);
  for (const change of [{ pid: 101 }, { pid: undefined }]) { const a = { ...acquire, pid: 100, ...change }; assert.equal(l.authorize('handsExecutor', 'acquire', a, g.consentRef).ok, false, JSON.stringify(change)); }
  assert.equal(l.authorize('handsExecutor', 'acquire', { ...acquire, pid: 100 }, g.consentRef).ok, true);
});
test('S9A handsTypingBinding: a grant made with no pid does not authorize a call that names one', () => {
  const l = ledger(), g = l.grant('hands-app-type', { purpose: 'app-typing', bind: acquire });
  assert.equal(g.ok, true);
  assert.equal(l.authorize('handsExecutor', 'acquire', { ...acquire, pid: 100 }, g.consentRef).ok, false);
  assert.equal(l.authorize('handsExecutor', 'acquire', acquire, g.consentRef).ok, true);
});
test('S9A handsTypingBinding: a non-integer or non-positive pid has no binding, so nothing is granted or authorized', () => {
  const l = ledger();
  for (const pid of [0, -1, 1.5, '100', NaN, null]) {
    assert.ok(l.grant('hands-app-type', { purpose: 'app-typing', bind: { ...acquire, pid } }).error, `grant with ${String(pid)}`);
    assert.ok(capabilityFor('handsExecutor', 'acquire', { ...acquire, pid }).refuse, `capability with ${String(pid)}`);
  }
  assert.equal(capabilityFor('handsExecutor', 'acquire', { ...acquire, pid: 100 }), 'hands-app-type');
});
