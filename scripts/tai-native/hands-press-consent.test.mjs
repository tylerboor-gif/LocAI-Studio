// v6.8.8.8 session 10 (Gate H, H2/H4): pressing in an app is a per-use grant bound to the exact control, its own card and what follows.
// The ledger is the real one (consent.mjs); made-up data only; no clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createConsentLedger, capabilityFor, handsPressBinding, CONSENT_CAPABILITIES } from './consent.mjs';
import { NATIVE_OPERATIONS } from './native-operations.mjs';

const ledger = () => createConsentLedger({ selfRoot: '/tmp/locai-hands-press-consent', write: false, persist: false });
const acquireArgs = { purpose: 'app-press', target: '', taskId: 't', taskRevision: 0, app: 'TextEdit' };
const pressBind = { purpose: 'app-press', operation: 'press', target: 'app-100', taskId: 't', taskRevision: 0, leaseId: 'lease-one', actionId: 'action-one', intentRef: 'action-one', control: 'Send' };

test('the press capability is per-use and the executor lists press', () => {
  assert.equal(CONSENT_CAPABILITIES['hands-app-press'].kind, 'per-use');
  assert.ok(NATIVE_OPERATIONS.handsExecutor.includes('press'));
});
test('capabilityFor: an app-press acquire and an exact press need hands-app-press; a loose one is refused', () => {
  assert.equal(capabilityFor('handsExecutor', 'acquire', acquireArgs), 'hands-app-press');
  assert.equal(capabilityFor('handsExecutor', 'press', pressBind), 'hands-app-press');
  assert.ok(capabilityFor('handsExecutor', 'press', { ...pressBind, control: '' }).refuse, 'no control');
  assert.ok(capabilityFor('handsExecutor', 'press', { ...pressBind, control: '   ' }).refuse, 'a blank control');
  assert.ok(capabilityFor('handsExecutor', 'press', { ...pressBind, control: 'x'.repeat(201) }).refuse, 'over 200 characters');
  assert.equal(capabilityFor('handsExecutor', 'press', { ...pressBind, control: 'x'.repeat(200) }), 'hands-app-press');
  assert.ok(capabilityFor('handsExecutor', 'press', { ...pressBind, intentRef: 'another' }).refuse, 'intentRef must be the actionId');
  assert.ok(capabilityFor('handsExecutor', 'press', { ...pressBind, target: '' }).refuse, 'a press needs its lease target');
});
test('handsPressBinding: card must be a boolean; then is only "type"; a missing card binds as false', () => {
  assert.ok(handsPressBinding(pressBind));
  assert.equal(handsPressBinding(pressBind), handsPressBinding({ ...pressBind, card: false }), 'no card is card false');
  assert.notEqual(handsPressBinding({ ...pressBind, card: true }), handsPressBinding(pressBind));
  for (const card of ['yes', 1, null]) assert.equal(handsPressBinding({ ...pressBind, card }), null, String(card));
  assert.ok(handsPressBinding({ ...pressBind, then: 'type' }));
  assert.notEqual(handsPressBinding({ ...pressBind, then: 'type' }), handsPressBinding(pressBind));
  for (const then of ['press', 'send', '', true]) assert.equal(handsPressBinding({ ...pressBind, then }), null, String(then));
  assert.equal(handsPressBinding({ ...pressBind, purpose: 'app-typing' }), null, 'wrong purpose');
});
test('a press grant covers only its exact control, card and then, lease, action and app; once only', () => {
  const l = ledger(), g = l.grant('hands-app-press', { purpose: 'app-press', bind: pressBind });
  assert.equal(g.ok, true);
  for (const change of [{ control: 'Pay Now' }, { card: true }, { then: 'type' }, { leaseId: 'lease-two' }, { actionId: 'action-two', intentRef: 'action-two' }, { target: 'app-101' }, { taskId: 'other' }, { taskRevision: 1 }]) {
    const r = l.authorize('handsExecutor', 'press', { ...pressBind, ...change }, g.consentRef);
    assert.equal(r.ok, false, JSON.stringify(change));
  }
  const refused = l.authorize('handsExecutor', 'press', { ...pressBind, control: 'Pay Now' }, g.consentRef);
  assert.match(refused.error, /differs from what you approved/);
  assert.equal(l.authorize('handsExecutor', 'acquire', acquireArgs, g.consentRef).ok, false, 'a press grant does not open a lease');
  const ok = l.authorize('handsExecutor', 'press', pressBind, g.consentRef); assert.equal(ok.ok, true); ok.consume();
  assert.equal(l.authorize('handsExecutor', 'press', pressBind, g.consentRef).ok, false, 'consumed');
});
test('a lease grant is bound to the app he named; a typing grant does not authorize a press, nor the reverse', () => {
  const l = ledger(), g = l.grant('hands-app-press', { purpose: 'app-press', bind: { ...acquireArgs, operation: 'acquire' } });
  assert.equal(g.ok, true);
  assert.equal(l.authorize('handsExecutor', 'acquire', { ...acquireArgs, app: 'Notes' }, g.consentRef).ok, false);
  assert.equal(l.authorize('handsExecutor', 'acquire', acquireArgs, g.consentRef).ok, true);
  const typing = l.grant('hands-app-type', { purpose: 'app-typing', bind: { purpose: 'app-typing', operation: 'insert', target: 'app-100', taskId: 't', taskRevision: 0, leaseId: 'lease-one', actionId: 'action-one', intentRef: 'action-one', value: 'Made-up line.' } });
  assert.equal(l.authorize('handsExecutor', 'press', pressBind, typing.consentRef).ok, false, 'a typing grant does not press');
  const press = l.grant('hands-app-press', { purpose: 'app-press', bind: pressBind });
  assert.equal(l.authorize('handsExecutor', 'insert', { purpose: 'app-typing', target: 'app-100', taskId: 't', taskRevision: 0, leaseId: 'lease-one', actionId: 'action-one', intentRef: 'action-one', value: 'Made-up line.' }, press.consentRef).ok, false, 'a press grant does not type');
});
test('a grant needs an exact binding: wrong purpose, no bind, a bad card or then are refused', () => {
  const l = ledger();
  assert.ok(l.grant('hands-app-press', { purpose: 'app-typing', bind: pressBind }).error, 'wrong purpose');
  assert.ok(l.grant('hands-app-press').error, 'no bind');
  assert.ok(l.grant('hands-app-press', { purpose: 'app-press', bind: { ...pressBind, card: 'yes' } }).error);
  assert.ok(l.grant('hands-app-press', { purpose: 'app-press', bind: { ...pressBind, then: 'press' } }).error);
  assert.equal(l.grant('hands-app-press', { purpose: 'app-press', bind: { ...pressBind, card: true, then: 'type' } }).ok, true);
});
