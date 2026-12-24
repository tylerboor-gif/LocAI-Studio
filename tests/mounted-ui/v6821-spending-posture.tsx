// v6.8.2.1 Lane C — the Spending posture as the owner sees it: one control, two-step arm, the hard-vs-advisory
// distinction stated in words, the exact uncapped disclosure, and no file/network/credential/tool controls inside it.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { SpendingPosture } from '../../src/components/SpendingPosture';
import { FULL_SEND_UNCAPPED_DISCLOSURE } from '../../src/utils/fullSendAuthority';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const txt = (n: TestRenderer.ReactTestInstance | string): string => typeof n === 'string' ? n : n.children.map(txt).join('');
/* v6.8.8.12 s1: the two confirmations are the shared switch, not raw checkboxes. */
const switches = (r: TestRenderer.ReactTestRenderer) => r.root.findAll(n => n.type === 'button' && n.props.role === 'switch');
await provesAsync({ claim: 'v6821.hub.full_send_single_authority_ui', id: 'v6821.l1.spending_posture_disclosure', evidence: 'production-mount', sourceRef: 'mounted SpendingPosture (Draft + job settings)' }, async () => {
  const armed: Array<{ uncapped: boolean; uncappedConfirmed: boolean }> = [];
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<SpendingPosture state="inactive" ceilingUsd={2} onArm={o => armed.push(o)} onDisarm={() => {}} />); });
  assert.match(txt(r.root), /Hard Stop \$2\.00/); assert.match(txt(r.root), /Prevent new requests/);
  assert.equal(r.root.findAll(n => n.type === 'input' && n.props.type === 'checkbox').length + switches(r).length, 0, 'Standard shows no Unknown switches');
  await act(async () => r.root.findByProps({ 'data-full-send-start': true }).props.onClick());
  assert.match(txt(r.root), /never as \$0 and never as capped/); assert.match(txt(r.root), /files, network, credentials, tools, scope and Stop Job are unchanged/);
  assert.match(txt(r.root), /Hard Stop is kept for future requests/, 'hard ceiling kept unless removed');
  await act(async () => switches(r).find(n => n.props['data-full-send-uncapped'] !== undefined)!.props.onClick());
  assert.ok(txt(r.root).includes(FULL_SEND_UNCAPPED_DISCLOSURE), 'the exact uncapped disclosure is shown');
  assert.equal(r.root.findByProps({ 'data-full-send-arm': true }).props.disabled, true, 'uncapped cannot be armed without acknowledging');
  await act(async () => r.root.findByProps({ 'aria-label': 'I understand Full Send removes the hard spending stop' }).props.onClick());
  await act(async () => r.root.findByProps({ 'data-full-send-arm': true }).props.onClick());
  assert.deepEqual(armed, [{ uncapped: true, uncappedConfirmed: true }]);
  await act(async () => r.update(<SpendingPosture state="active" ceilingUsd={2} fullSend={{ armedAt: 1, uncapped: true, uncappedConfirmedAt: 1 }} onArm={() => {}} onDisarm={() => {}} />));
  assert.match(txt(r.root), /Advisory target\./); assert.match(txt(r.root), /\$2\.00 is an alert target only/); assert.match(txt(r.root), /Provider invoices are not capped by LocAI/);
  assert.doesNotMatch(txt(r.root), /\$2\.00 cap/i, 'never described as a cap');
  assert.match(txt(r.root), /Spending only — never files, network, credentials or tools/);
  assert.ok(r.root.findByProps({ 'data-full-send-disarm': true }), 'one-click disarm');
  await act(async () => r.unmount());
});
finishEvidenceSuite('v6.8.2.1 · Spending posture disclosure · $0');
