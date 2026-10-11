// v6.6.6.9 final recovery (owner request) — a PACKAGED Build From Plan job
// exposes "Download candidate ZIP" through the EXISTING candidate download route,
// for the exact recorded `candidatePackage.zip.name` whose SHA/qualification are on the job.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import {createRoot} from 'react-dom/client';
import { BuildFromPlanBoundary } from '../../src/components/HubWorkspace';
import { healDownloadUrl } from '../../src/utils/healClient';
import { newJob, type HubJob } from '../../src/utils/hub';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const pkg = { id: 'pkg1', createdAt: 1, version: '6.6.6.9', docs: {}, buildInputReceipt: {} as never, claimManifest: { sha256: 'c', release: '6.6.6.9', parserVersion: 'p', claims: 3 },
  zip: { name: 'LocAI-studio_v6.6.6.9-candidate-r3.zip', path: '/x/LocAI-studio_v6.6.6.9-candidate-r3.zip', sha256: 'a'.repeat(64), bytes: 10, entries: 5, includesDist: true },
  qualification: { runId: 'run_final', level: 'release' as const, gate: 'PASS' as const, accounted: 3, total: 3, unaccounted: 0 } };
function job(stage: HubJob['buildFromPlanStage'], withPkg = true): HubJob {
  const j = newJob('Self-Build', '', 'Build LocAI', { output: 'job' } as never);
  j.buildFromPlanStage = stage; if (withPkg) j.candidatePackage = pkg as never;
  j.settings.buildPlan = { label: 'plan.md', sha256: 'p', release: '6.6.6.9', claims: [] } as never;
  j.qualificationRun = { runId: 'run_final', level: 'release', gate: 'PASS', accounted: 3, total: 3, unaccounted: 0 } as never;
  return j;
}
const links = (r: TestRenderer.ReactTestRenderer) => r.root.findAll(n => n.type === 'a' && n.props['data-bfp-download'] !== undefined);

await provesAsync({ claim: ['selfbuild.download'], id: 'recovery.p2.download_exact_candidate', evidence: 'production-mount', sourceRef: 'HubWorkspace.BuildFromPlanBoundary → healClient.healDownloadUrl' }, async () => {
  let r!: TestRenderer.ReactTestRenderer;
  const j = job('packaged');
  await act(async () => { r = TestRenderer.create(<BuildFromPlanBoundary job={j} />); });
  const [a] = links(r);
  assert.ok(a, 'packaged → Download candidate ZIP');
  assert.equal(a.props.href, healDownloadUrl(j.id, 'LocAI-studio_v6.6.6.9-candidate-r3.zip'), 'the EXISTING candidate download route, for the exact recorded zip name');
  assert.equal(a.props.download, 'LocAI-studio_v6.6.6.9-candidate-r3.zip');
  assert.match(String(a.props.title), new RegExp(`SHA ${'a'.repeat(64)} · qualification run_final \\(PASS, release\\)`), 'its recorded SHA + qualification travel with it');
  r.unmount();
  for (const stage of ['implemented', 'qualifying', 'qualified-green', 'qualified-red'] as const) {
    await act(async () => { r = TestRenderer.create(<BuildFromPlanBoundary job={job(stage)} />); });
    assert.equal(links(r).length, 0, `${stage}: no download before packaging`);
    r.unmount();
  }
  await act(async () => { r = TestRenderer.create(<BuildFromPlanBoundary job={job('packaged', false)} />); });
  assert.equal(links(r).length, 0, 'no recorded package → nothing to download (never a guessed name)');
  r.unmount();
});

await provesAsync({claim:'hub.action_reachability.semantic',id:'hub679.native_exact_candidate_download',evidence:['production-mount','production-behavior'],sourceRef:'Actual BuildFromPlanBoundary native anchor click → canonical exact recorded candidate download route'},async()=>{
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);const j=job('packaged');await act(async()=>root.render(<BuildFromPlanBoundary job={j}/>));const a=host.querySelector('[data-bfp-download]') as HTMLAnchorElement;assert.ok(a);assert.equal(a.tagName,'A');const downloads=(globalThis as any).__v64downloads as string[];const before=downloads.length;a.click();assert.equal(downloads.length,before+1);assert.equal(downloads.at(-1),j.candidatePackage!.zip.name);await act(async()=>root.render(<BuildFromPlanBoundary job={job('implemented')}/>));assert.equal(host.querySelector('[data-bfp-download]'),null);await act(async()=>root.unmount());host.remove();
});

finishEvidenceSuite('v6.6.6.9 final recovery — Build From Plan candidate download');
