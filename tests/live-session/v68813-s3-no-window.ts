// v6.8.8.13 session 3, Gate A2: what her code does in a process with no window (TIA Home). Real here: launcherBase.ts over the real
// Zero-egress door, toolApproval.ts, the dispatcher (capabilities/dispatch.ts) with its declared abilities, and the Project writer's
// refusal (scribe/minutesDelivery.ts). Stand-ins: the network under launcherBase is a function that records what it was asked, the
// card and the ability's run are functions that count, and "no window" is the two switches TIA Home itself sets (the approval surface)
// and indexedDB taken away. Made-up addresses and words. No network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { installLauncherBase, launcherBaseUrl, launcherUrl, resolveLauncher } from '../../src/utils/launcherBase';
import { getPendingApprovals, requestToolApproval, settleApproval, setApprovalSurface, approvalsCanBeAsked, unaskedApprovals, NO_WINDOW_TO_ASK } from '../../src/utils/toolApproval';
import { dispatchCapability } from '../../src/utils/tai/capabilities/dispatch';
import { saveMarkdownToProject } from '../../src/utils/tai/scribe/minutesDelivery';
import { ZeroEgressBlocked } from '../../src/utils/egressDoor';
import { CLOUD_PREFS_KEY } from '../../scripts/zero-egress.mjs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };

const sent: Array<{ url: unknown; header: string | null; auth: string | null }> = [];
const target = { fetch: (async (url: unknown, init?: RequestInit) => { const h = new Headers(init?.headers); sent.push({ url, header: h.get('X-LocAI-Client'), auth: h.get('x-made-up') }); return new Response('{}'); }) as typeof fetch };

proves({ ...C, id: 'v68813.s3.a2.before_it_is_installed_a_window_asks_as_it_always_did', sourceRef: 'launcherBase.ts' }, () => {
  assert.equal(launcherBaseUrl(), '/launcher'); assert.equal(launcherUrl('tai/x'), '/launcher/tai/x'); assert.equal(resolveLauncher('/launcher/tai/x'), '/launcher/tai/x');
});
proves({ ...C, id: 'v68813.s3.a2.only_this_macs_own_launcher_can_be_named', sourceRef: 'launcherBase.installLauncherBase' }, () => {
  const before = target.fetch;
  for (const at of ['http://192.168.1.20:8890', 'http://made-up.example:8890', 'https://127.0.0.1:8890', 'http://localhost:8890', 'http://127.0.0.1.made-up.example', 'http://made-up.example@127.0.0.2']) assert.throws(() => installLauncherBase(at, target), /this Mac only/, at);
  assert.equal(target.fetch, before); assert.equal(launcherBaseUrl(), '/launcher');
});

await provesAsync({ ...C, id: 'v68813.s3.a2.launcher_calls_go_to_the_launcher_with_the_client_header_and_nothing_else_gets_it', sourceRef: 'launcherBase.ts' }, async () => {
  installLauncherBase('http://127.0.0.1:18111/some/path', target);
  assert.equal(launcherBaseUrl(), 'http://127.0.0.1:18111');
  assert.equal(resolveLauncher('/launcher'), 'http://127.0.0.1:18111/'); assert.equal(resolveLauncher('/launcherx/y'), '/launcherx/y'); assert.equal(resolveLauncher('/openai/v1'), '/openai/v1');
  sent.length = 0;
  await target.fetch('/launcher/tai/store/status');
  await target.fetch('/launcher/tai/x', { headers: { 'x-made-up': 'kept' } });
  await target.fetch('http://127.0.0.1:18111/tai/y');
  await target.fetch('http://127.0.0.1:7860/sdapi');
  await target.fetch('http://127.0.0.1:181110/tai/y'.replace('181110', '18112'));
  assert.deepEqual(sent.map(x => [x.url, x.header]), [['http://127.0.0.1:18111/tai/store/status', 'locai-app'], ['http://127.0.0.1:18111/tai/x', 'locai-app'], ['http://127.0.0.1:18111/tai/y', 'locai-app'], ['http://127.0.0.1:7860/sdapi', null], ['http://127.0.0.1:18112/tai/y', null]]);
  assert.equal(sent[1]!.auth, 'kept');
});

await provesAsync({ ...C, id: 'v68813.s3.a2.zero_egress_stops_at_that_door_and_the_launcher_stays_reachable', sourceRef: 'launcherBase.ts → egressDoor.refuseEgress' }, async () => {
  sent.length = 0;
  localStorage.setItem(CLOUD_PREFS_KEY, JSON.stringify({ zeroEgress: true }));
  await assert.rejects(target.fetch('https://api.made-up.example/v1'), ZeroEgressBlocked);
  await assert.rejects(target.fetch(new URL('https://api.made-up.example/v1')), ZeroEgressBlocked);
  assert.equal(sent.length, 0);
  await target.fetch('/launcher/tai/status'); assert.equal(sent.length, 1);
  localStorage.setItem(CLOUD_PREFS_KEY, JSON.stringify({ zeroEgress: false }));
  await target.fetch('https://api.made-up.example/v1'); assert.equal(sent.length, 2); assert.equal(sent[1]!.header, null);
  localStorage.removeItem(CLOUD_PREFS_KEY);
});

await provesAsync({ ...C, id: 'v68813.s3.a2.with_no_surface_an_ask_is_answered_at_once_and_counted', sourceRef: 'toolApproval.setApprovalSurface / requestToolApproval' }, async () => {
  const ask = () => requestToolApproval({ name: 'made-up tool', args: { a: 1 }, providerLabel: 'made-up' });
  assert.equal(approvalsCanBeAsked(), true);
  const card = ask(); assert.equal(getPendingApprovals().length, 1); settleApproval(getPendingApprovals()[0]!.id, { approved: true, args: { a: 1 } }); assert.equal((await card).approved, true);
  setApprovalSurface(false);
  const before = unaskedApprovals();
  const a = await Promise.race([ask(), new Promise<never>((_, no) => setTimeout(() => no(new Error('left waiting')), 1000).unref?.())]);
  assert.deepEqual(a, { approved: false, args: { a: 1 } }); assert.equal(unaskedApprovals(), before + 1); assert.equal(getPendingApprovals().length, 0);
  setApprovalSurface(true);
});

await provesAsync({ ...C, id: 'v68813.s3.a2.an_action_that_needs_his_yes_says_a_window_is_needed_never_that_he_declined', sourceRef: 'capabilities/dispatch.ts (approvalsCanBeAsked)' }, async () => {
  let asked = 0, ran = 0;
  const go = (n: number) => dispatchCapability({ id: 'minutes.project-save', args: { project: 'Made-up', title: `t${n}`, text: `made-up ${n}` }, requestedBy: 'owner-intent', why: 'made up', callerAlwaysAsks: true,
    approve: async () => { asked++; return { approved: false, by: 'owner' }; }, exec: async () => { ran++; return { value: {}, evidence: {} }; } });
  const withCard = await go(1); assert.equal(asked, 1, `${withCard.status} ${withCard.reason}`); assert.equal(withCard.status, 'declined'); assert.match(withCard.reason, /^You declined /);
  setApprovalSurface(false);
  const none = await go(2);
  assert.equal(none.status, 'refused'); assert.equal(asked, 1, 'no card was called for'); assert.equal(ran, 0);
  assert.ok(none.reason.endsWith(`needs your yes, and ${NO_WINDOW_TO_ASK}`), none.reason); assert.doesNotMatch(none.reason, /declined/i);
  setApprovalSurface(true);
});

await provesAsync({ ...C, id: 'v68813.s3.a2.with_no_indexeddb_a_project_save_refuses_instead_of_saying_it_saved', sourceRef: 'scribe/minutesDelivery.saveMarkdownToProject' }, async () => {
  const g = globalThis as { indexedDB?: unknown }, was = g.indexedDB; delete g.indexedDB;
  try { await assert.rejects(saveMarkdownToProject('Made-up', 'note.md', 'made-up words'), /Your Projects open with LocAI’s window/); }
  finally { g.indexedDB = was; }
  assert.ok((await saveMarkdownToProject('Made-up', 'note.md', 'made-up words')).fileId, 'the control: with it, it saves');
});

finishEvidenceSuite('v6.8.8.13 s3 Gate A2 — with no window');
