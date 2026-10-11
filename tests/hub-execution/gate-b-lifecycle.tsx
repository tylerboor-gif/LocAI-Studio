// v6.8.3.1 Gate B — Hub lifecycle and research handoff (HU-15, HU-16, C-03, C-04, NM-04). $0: no provider call.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { readFileSync } from 'node:fs';
import { proves, provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';
import { ensureJobsLoaded, setJobs, getJobs, type HubJob } from '../../src/utils/hub';
import { putJobFile } from '../../src/utils/jobFiles';
import { ArtifactInspector, JobArtifactFilesPanel } from '../../src/components/HubMissionControlUI';
import { neutralVerificationTitle, validateHubPlan } from '../../src/utils/hubPlanContract';
import { attentionIfHalted } from '../../src/utils/hubRepair';
import { getAttention, clearAttention } from '../../src/utils/attention';
import { QualificationDraftPanel } from '../../src/components/QualificationDraftPanel';
import { learnAndIntegrate, openPacketDraft, __resetDiscoveriesForTests } from '../../src/utils/modelDiscovery';
import type { InteractiveArtifactRecord } from '../../src/utils/interactiveArtifact';

let network = 0;
globalThis.fetch = (async () => { network++; throw new Error('no network'); }) as typeof fetch;
const txt = (n: TestRenderer.ReactTestInstance | string): string => (typeof n === 'string' ? n : n.children.map(txt).join(''));
const settle = async (ms = 40) => { await act(async () => { await new Promise((r) => setTimeout(r, ms)); }); };
await ensureJobsLoaded(); setJobs([]);
const job = (over: Partial<HubJob> = {}): HubJob => ({ id: `job-${Math.random().toString(36).slice(2, 8)}`, name: 'Tesseract', goal: 'Build a tesseract', status: 'stopped', roles: [], tasks: [], createdAt: 1, updatedAt: 2, settings: {}, artifacts: [], ...over } as unknown as HubJob);

await provesAsync({ claim: ['v6831.hub.standalone_inspector_mounts', 'v6831.hub.job_files_real_bytes', 'v6831.hub.no_dead_artifact_actions'], id: 'v6831.b.standalone_inspector', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubWorkspace inspector mount (no project) → ArtifactInspector → JobArtifactFilesPanel → readJobOutputFile' }, async () => {
  const j = job(); setJobs([j]);
  await putJobFile(j.id, { name: 'index.html', text: '<!doctype html><canvas></canvas>' });
  const rec = { id: 'art-1', projectId: '', jobId: j.id, title: 'Tesseract', entry: 'index.html', files: ['index.html', 'missing.js'], revision: 3, createdAt: 1, type: 'website', verification: 'failed' } as unknown as InteractiveArtifactRecord;
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<JobArtifactFilesPanel job={j} record={rec} />); }); await settle(60);
  const rows = r.root.findAll((n) => n.props?.['data-file-state'] !== undefined);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].props['data-file-state'], 'present'); assert.match(txt(rows[0]), /index\.html · entry/); assert.match(txt(rows[0]), /\d+ B/);
  assert.equal(rows[1].props['data-file-state'], 'unreadable', 'a missing file says so, never a fabricated size');
  assert.match(txt(r.root), /Job workspace \(standalone job\)/);
  await act(async () => r.unmount());
  /* The inspector itself renders without a Project (the old `inspector && project` kept it unmounted). */
  let closed = false;
  await act(async () => { r = TestRenderer.create(<ArtifactInspector job={j} artifactId="not-retained" tab="files" onTab={() => {}} onClose={() => { closed = true; }} />); });
  assert.match(txt(r.root.findByProps({ 'data-inspector-empty': true })), /not in this job’s retained records/);
  await act(async () => r.root.findByProps({ 'aria-label': 'Close inspector' }).props.onClick()); assert.equal(closed, true);
  await act(async () => r.unmount());
  assert.equal(network, 0);
});

provesStatic({ claim: ['v6831.hub.inspector_condition_removed', 'v6831.hub.task_inspector_viewport'], id: 'v6831.b.source_contracts', sourceRef: 'HubWorkspace.tsx + 57-v6831.css' }, () => {
  const hub = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
  assert.doesNotMatch(hub, /\{inspector && project && \(/, 'standalone jobs are no longer excluded from the inspector');
  assert.match(hub, /data-task-inspector-placement="viewport"/); assert.match(hub, /taskOpener/, 'focus returns to the opener');
  const css = readFileSync('src/styles/57-v6831.css', 'utf8');
  assert.match(css, /\.hub-task-inspector\[data-task-inspector-placement="viewport"\] \{\s*position: fixed;/, 'the drawer is viewport-contained, not board-bottom anchored');
});

proves({ claim: ['v6831.hub.neutral_verification_titles', 'v6831.hub.selfheal_titles_kept'], id: 'v6831.b.neutral_titles', evidence: 'production-behavior', sourceRef: 'hubPlanContract.neutralVerificationTitle via validateHubPlan' }, () => {
  assert.equal(neutralVerificationTitle('Verify and repair the tesseract build'), 'Verify the tesseract build');
  assert.equal(neutralVerificationTitle('Validate & fix outputs'), 'Validate outputs');
  assert.equal(neutralVerificationTitle('Repair renderer'), 'Repair renderer', 'a real repair title is untouched');
  const plan = { goal: 'g', tasks: [{ title: 'Build the page', detail: 'd', role: 'lead' }, { title: 'Verify and repair the page', detail: 'd', role: 'lead', dependsOn: [] }] };
  const v = validateHubPlan(plan, { roleIds: ['lead'], leadRoleId: 'lead' });
  assert.ok(v.ok, JSON.stringify(v.problems));
  assert.deepEqual(v.tasks!.map((t) => t.title), ['Build the page', 'Verify the page']);
  assert.ok(v.warnings.some((w) => /presumed a defect before any check ran/.test(w)), 'the rename is recorded');
  const heal = validateHubPlan({ goal: 'g', tasks: [{ title: 'Verify and repair ticket T-1', detail: 'd', role: 'lead', ticketIds: ['T-1'] }] }, { roleIds: ['lead'], leadRoleId: 'lead', allowedTicketIds: ['T-1'] });
  assert.equal(heal.tasks?.[0].title, 'Verify and repair ticket T-1', 'Self-Heal repairs target observed tickets and keep their names');
});

proves({ claim: ['v6831.hub.attention_only_when_halted'], id: 'v6831.b.attention', evidence: 'production-behavior', sourceRef: 'hubRepair.attentionIfHalted ← jobAttentionActive' }, () => {
  clearAttention('hub');
  const running = job({ status: 'running' as never }), stopped = job({ status: 'stopped' }), ownerStopped = job({ status: 'stopped', ownerStoppedAt: 5 } as never);
  setJobs([running, stopped, ownerStopped]);
  attentionIfHalted(running.id, 'blocked', 'Repair was not queued');
  assert.equal(getAttention().filter((a) => a.space === 'hub').length, 0, 'autonomous work continues: no bounce');
  attentionIfHalted(ownerStopped.id, 'blocked', 'x');
  assert.equal(getAttention().filter((a) => a.space === 'hub').length, 0, 'an owner-stopped job is not re-announced');
  attentionIfHalted(stopped.id, 'blocked', 'Upstream evidence missing: Listen');
  assert.equal(getAttention().filter((a) => a.space === 'hub').length, 1, 'execution stopped and the owner is needed: attention');
  clearAttention('hub'); setJobs([]); void getJobs;
});

await provesAsync({ claim: ['v6831.nm.compact_receipt_after_insertion', 'v6831.nm.send_to_hub_explicit', 'v6831.nm.fallback_full_editor'], id: 'v6831.b.research_receipt', evidence: ['production-mount'], sourceRef: 'QualificationDraftPanel inserted → receipt; not inserted → full editor' }, async () => {
  __resetDiscoveriesForTests();
  const target = learnAndIntegrate({ provider: 'anthropic', model: 'claude-haiku-5-5', firstSeenAt: 1791540000000 });
  openPacketDraft(target.id, 'interact');
  let r!: TestRenderer.ReactTestRenderer, sent: string | null = null;
  const used: string[] = [];
  const panel = (inserted: { packetId: string; surface: 'interact' } | null) => <QualificationDraftPanel surface="interact" inserted={inserted} onUse={async (p) => { used.push(p.id); }} onSendToHub={(p) => { sent = `${p.provider}/${p.model}`; }} />;
  await act(async () => { r = TestRenderer.create(panel(null)); });
  assert.ok(r.root.findAll((n) => n.type === 'textarea').length === 1, 'before insertion the editable draft is offered');
  await act(async () => r.update(panel({ packetId: target.id, surface: 'interact' })));
  assert.ok(r.root.findByProps({ 'data-qualification-receipt': true }));
  assert.equal(r.root.findAll((n) => n.type === 'textarea').length, 0, 'no duplicate editor once the prompt is in the composer');
  assert.match(txt(r.root), /anthropic \/ claude-haiku-5-5/); assert.match(txt(r.root), /unqualified/); assert.match(txt(r.root), /Nothing was sent or charged/);
  await act(async () => r.root.findByProps({ 'data-qualification-send-hub': true }).props.onClick());
  assert.equal(sent, 'anthropic/claude-haiku-5-5', 'Send to Hub carries the exact identity'); assert.deepEqual(used, [], 'nothing ran automatically');
  await act(async () => r.root.findAll((n) => n.type === 'button' && txt(n) === 'Edit research prompt here')[0].props.onClick());
  assert.equal(r.root.findAll((n) => n.type === 'textarea').length, 1, 'the full editor is one click away');
  await act(async () => r.unmount());
  assert.equal(network, 0);
});

finishEvidenceSuite('v6.8.3.1 Gate B — Hub lifecycle & research handoff (O-04/O-06/O-07 owner checks pending)');
