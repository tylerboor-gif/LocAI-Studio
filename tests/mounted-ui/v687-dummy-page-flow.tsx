// v6.8.7 owner usability (hands-b receipt 6787124138): the native rehearsal's dummy page is step one, opens in its own
// window and is selected automatically; the rehearsal says why it cannot run yet. Fake native transport; $0, no Mac.
import '../support/setup';
import { strict as assert } from 'node:assert';
import TestRenderer, { act } from 'react-test-renderer';
import { HandsWindowInspection, DUMMY_PAGE_PATH, DUMMY_PAGE_TITLE } from '../../src/components/HandsWindowInspection';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const text = (n: TestRenderer.ReactTestInstance | string): string => typeof n === 'string' ? n : n.children.map(text).join('');
const settle = (ms = 20) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const until = async (f: () => boolean, label: string) => { for (let i = 0; i < 200 && !f(); i++) await settle(); assert.ok(f(), label); };
let windows: Array<Record<string, unknown>> = [];
const ops: string[] = [];
setNativeTransportForTests((async (_url: string, init?: RequestInit) => {
  const b = JSON.parse(String(init?.body ?? '{}')); ops.push(`${b.module}.${b.op}`);
  const result = b.module === 'imageSource' ? { targets: windows } : { imageProfile: true, appleModelAvailable: true };
  return new Response(JSON.stringify({ t: 'result', result, receipt: { resultClass: 'ok', ms: 1 } }) + '\n');
}) as typeof fetch);
const opened: unknown[][] = [];
(globalThis as { open?: unknown }).open = (...args: unknown[]) => { opened.push(args); windows = [...windows, { id: 'window-9', kind: 'window', label: 'Google Chrome — ' + DUMMY_PAGE_TITLE, title: DUMMY_PAGE_TITLE, applicationBundleId: 'com.google.Chrome' }]; return null; };

await provesAsync({ claim: undefined as never, id: 'v687.usability.dummy_page_is_step_one_and_auto_selected', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HandsWindowInspection.chooseDummyPage → imageSource.targets → Window select; NativeHandsRehearsal guidance' }, async () => {
  windows = [{ id: 'window-1', kind: 'window', label: 'Google Chrome — LocAI Studio', title: 'LocAI Studio', applicationBundleId: 'com.google.Chrome' }];
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<HandsWindowInspection />); });
  const button = (attr: string) => r.root.find(n => typeof n.type === 'string' && n.props[attr] !== undefined);
  const approve = () => r.root.find(n => n.type === 'button' && /Approve five dummy steps/.test(text(n)));
  assert.equal(approve().props.disabled, true);
  assert.match(text(r.root.find(n => n.props['data-hands-native-rehearsal'] !== undefined && typeof n.type === 'string')), /Press Open dummy page above first/, 'a disabled Approve says why');
  // Select with nothing open: a plain instruction, nothing guessed.
  await act(async () => { button('data-hands-select-dummy').props.onClick(); }); await settle();
  assert.match(text(r.root), /No dummy page window found\. Press Open dummy page first\./);
  // Open: its own popup window at the local fixture path, then the unique Chrome window is selected.
  await act(async () => { button('data-hands-open-dummy').props.onClick(); });
  await until(() => approve().props.disabled === false, 'the dummy page window is selected and Approve is offered');
  assert.equal(opened.length, 1); assert.equal(opened[0][0], DUMMY_PAGE_PATH); assert.match(String(opened[0][2]), /popup/);
  assert.match(text(r.root), /The dummy page is selected\./);
  // A second dummy window is ambiguous: nothing is selected.
  windows = [...windows, { ...windows.at(-1)!, id: 'window-10' }];
  await act(async () => { button('data-hands-select-dummy').props.onClick(); }); await settle();
  assert.match(text(r.root), /More than one dummy page window is open/); assert.equal(approve().props.disabled, true);
  assert.ok(!ops.some(o => /handsExecutor|interpret|inspect$/.test(o)), 'choosing the page reads the window list only');
  await act(async () => { r.unmount(); });
});
finishEvidenceSuite('v6.8.7 native rehearsal dummy page: step one, own window, auto-selected, disabled states explained');
