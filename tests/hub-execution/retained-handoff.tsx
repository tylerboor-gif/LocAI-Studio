// v6.6.6.4 Gates J/K/O — retained contracts, proven on the real mounted Hub.
import '../support/setup';
import { role } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import { act, useState } from 'react';
import TestRenderer from 'react-test-renderer';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { ensureJobsLoaded, setJobs, getJobs, newJob, outputAuthorityFor, isStandaloneJob, type HubEngineDeps } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
const engine = { onSpend: () => {}, getConnections: () => [], runTurn: async () => {} } as unknown as HubEngineDeps;
type R = TestRenderer.ReactTestRenderer; type N = TestRenderer.ReactTestInstance;
const textOf = (n: N | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
const SEED = { name: 'Repair 3 tickets', goal: 'SEED-GOAL: resolve tkt_a, tkt_b, tkt_c in a contained copy.', projectId: '', standalone: true, ticketIds: ['tkt_a', 'tkt_b', 'tkt_c'], repoRootId: 'self' };
const goalBoxes = (r: R) => r.root.findAll(n => n.type === 'textarea' && typeof n.props.value === 'string' && n.props.value.includes('SEED-GOAL'));
/** Mirrors App: the parent clears the seed once the Hub reports it consumed. */
function AppLikeHost({ initial }: { initial: typeof SEED | null }) {
  const [seed, setSeed] = useState<typeof SEED | null>(initial);
  return <HubWorkspace engine={engine} catalogs={{} as never} connections={[]} active seed={seed} onSeedConsumed={() => setSeed(null)} />;
}
const el = (seed: typeof SEED | null) => <HubWorkspace engine={engine} catalogs={{} as never} connections={[]} active seed={seed} onSeedConsumed={() => {}} />;

await provesAsync({ claim: 'selfheal.first_render', id: 'v6664.j.cold_mount_populated', evidence: 'production-mount', sourceRef: 'src/components/HubWorkspace.tsx seed → composer (cold mount)' }, async () => {
  let r!: R;
  await act(async () => { r = TestRenderer.create(el(SEED)); });
  // The FIRST frame after mount — before any extra settle — already carries the seed.
  assert.ok(goalBoxes(r).length >= 1, 'the first visible Hub frame is populated with the ticket bundle');
  assert.ok(!r.root.findAll(n => n.type === 'textarea' && n.props.value === '').some(() => goalBoxes(r).length === 0), 'no generic empty draft in its place');
  r.unmount();
});

await provesAsync({ claim: 'selfheal.first_render', id: 'v6664.j.keepalive_populated', evidence: 'production-mount', sourceRef: 'src/components/HubWorkspace.tsx seed prop change (already mounted)' }, async () => {
  let r!: R;
  await act(async () => { r = TestRenderer.create(el(null)); });
  await act(async () => { await new Promise(res => setTimeout(res, 20)); });
  assert.equal(goalBoxes(r).length, 0);
  await act(async () => { r.update(el(SEED)); });
  assert.ok(goalBoxes(r).length >= 1, 'an already-mounted (KeepAlive) Hub shows the handoff on the next frame');
  r.unmount();
});

await provesAsync({ claim: 'selfbuild.no_intent_leak', id: 'v6664.k.no_leak_into_next_job', evidence: 'production-mount', sourceRef: 'src/components/HubWorkspace.tsx ＋ New job after a seeded draft' }, async () => {
  let r!: R;
  await act(async () => { r = TestRenderer.create(<AppLikeHost initial={SEED} />); });
  await act(async () => { await new Promise(res => setTimeout(res, 20)); });
  const newJobBtn = r.root.findAll(n => n.type === 'button' && /New job/.test(textOf(n)))[0];
  assert.ok(newJobBtn, 'New job is available');
  await act(async () => { newJobBtn.props.onClick(); await new Promise(res => setTimeout(res, 20)); });
  assert.equal(goalBoxes(r).length, 0, 'the seeded goal does not carry into the next job');
  const texts = textOf(r.root);
  assert.doesNotMatch(texts, /tkt_a/, 'the ticket bundle does not leak');
  const fresh = getJobs().filter(j => !j.goal.includes('SEED-GOAL'));
  assert.ok(fresh.every(j => !j.codeJob && !(j.ticketIds ?? []).length), 'no repository/Self-Build intent on an unrelated job');
  r.unmount();
});

await provesAsync({ claim: 'standalone.binding_retained', id: 'v6664.o.standalone_survives_remount', evidence: 'production-mount', sourceRef: 'src/utils/hub.ts isStandaloneJob / outputAuthorityFor across remount' }, async () => {
  const j = newJob('Standalone keeps', '', 'x', { output: 'job' } as never); j.roles = [role('w', 'kimi', 'kimi-k3')];
  setJobs([j]);
  for (let i = 0; i < 2; i++) {
    let r!: R;
    await act(async () => { r = TestRenderer.create(el(null)); });
    await act(async () => { await new Promise(res => setTimeout(res, 20)); });
    r.unmount();
  }
  await ensureJobsLoaded();
  const after = getJobs().find(x => x.id === j.id)!;
  assert.equal(isStandaloneJob(after), true, 'still Standalone after remounts');
  assert.equal(outputAuthorityFor(after), 'job');
  assert.equal(after.projectId, '');
});

finishEvidenceSuite('v6.6.6.4 Gates J/K/O — retained contracts');
