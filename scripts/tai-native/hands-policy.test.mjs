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
