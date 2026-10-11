import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { CodeWorkspacePanel } from '../../src/components/HubCodeJobUI';
import { ensureJobsLoaded, getJobs, newJob, setJobs } from '../../src/utils/hub';
import { setHealTransport } from '../../src/utils/healClient';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const textOf = (n: TestRenderer.ReactTestInstance | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 25)); });
const oldFetch = globalThis.fetch;
await ensureJobsLoaded();
const job = newJob('Contained repo', '', 'Qualify exact source', { output: 'job' });
job.codeJob = { mode: 'fix', source: { kind: 'root', rootId: 'other' }, staged: { at: 1, baseFingerprint: 'hash', files: 3, label: 'other' } } as never;
setJobs([job]);
globalThis.fetch = (async () => new Response(JSON.stringify({ root: '/repo', roots: [{ id: 'self', label: 'LocAI', self: true }, { id: 'other', label: 'Other', self: false }] }), { status: 200 })) as typeof fetch;
setHealTransport(async () => ({ ok: true, body: {
  ok: true, staged: true, source: { kind: 'root', rootId: 'other', label: 'Other', stagedAt: 1, baseFingerprint: 'hash', files: 3 },
  dependencies: { status: 'ready', detail: 'ready' },
  scripts: { scripts: [{ name: 'typecheck', command: 'tsc -b', status: 'available', kind: 'check' }, { name: 'build', command: 'vite build', status: 'available', kind: 'check' }], proposal: { required: ['typecheck'], advisory: ['build'] } },
} }));

try {
  await provesAsync({ claim: 'repository.owner_setup', id: 'v6667.reissue.source_selector_resumes', evidence: 'production-mount', sourceRef: 'HubCodeJobUI.CodeWorkspacePanel → hub.patchJob codeJob.source' }, async () => {
    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(<CodeWorkspacePanel job={getJobs()[0]} readOnly={false} />); }); await settle();
    const select = r.root.findAll(n => n.type === 'select' && n.props['data-repo-source-selector'])[0];
    assert.equal(select.props.value, 'other');
    await act(async () => { select.props.onChange({ target: { value: 'self' } }); });
    assert.equal(getJobs()[0].codeJob?.source?.kind === 'root' && getJobs()[0].codeJob?.source?.rootId, 'self');
    await act(async () => { r.unmount(); r = TestRenderer.create(<CodeWorkspacePanel job={getJobs()[0]} readOnly={false} />); }); await settle();
    assert.equal(r.root.findAll(n => n.type === 'select' && n.props['data-repo-source-selector'])[0].props.value, 'self', 'selected root resumes from canonical job state');
    await act(async () => { r.unmount(); });
  });

  await provesAsync({ claim: 'repository.owner_setup', id: 'v6667.reissue.summary_matches_advanced', evidence: 'production-mount', sourceRef: 'HubCodeJobUI.CodeWorkspacePanel required/advisory shared state' }, async () => {
    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(<CodeWorkspacePanel job={getJobs()[0]} readOnly={false} />); }); await settle();
    const summary = () => r.root.findAll(n => n.props['data-qualification-summary'])[0];
    assert.match(textOf(summary()), /Required: typecheck · Advisory: build/);
    const advanced = r.root.findAll(n => n.props['data-advanced-scripts'])[0];
    const checkboxes = advanced.findAll(n => n.type === 'input' && n.props.type === 'checkbox');
    assert.equal(checkboxes[0].props.checked, true);
    await act(async () => { checkboxes[0].props.onChange({ target: { checked: false } }); });
    assert.match(textOf(summary()), /Required: none selected · Advisory: build/, 'summary follows Advanced selection immediately');
    await act(async () => { r.unmount(); });
  });
} finally { setHealTransport(null); globalThis.fetch = oldFetch; }

finishEvidenceSuite('v6.6.6.7 contained repository setup');
