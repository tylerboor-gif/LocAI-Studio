// v6.8.3.1 D-03 artifact control consolidation + E-01 name-editor compactness. $0, no provider call.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { readFileSync } from 'node:fs';
import { provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';
import { ArtifactResultCard } from '../../src/components/ArtifactViewer';

type I = TestRenderer.ReactTestInstance;
const txt = (n: I | string): string => (typeof n === 'string' ? n : n.children.map(txt).join(''));
const buttons = (r: TestRenderer.ReactTestRenderer) => r.root.findAll((n) => n.type === 'button');
const primaries = (r: TestRenderer.ReactTestRenderer) => buttons(r).filter((b) => String(b.props.className).includes('btn-primary')).map((b) => txt(b));

await provesAsync({ claim: ['v6831.d03.single_primary', 'v6831.d03.handlers_preserved'], id: 'v6831.d.artifact_card', evidence: ['production-mount', 'production-behavior'], sourceRef: 'ArtifactViewer.ArtifactResultCard' }, async () => {
  const hit: string[] = [];
  const h = (k: string) => () => { hit.push(k); };
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<ArtifactResultCard title="Tesseract" revision={2} state="Ready for review" onOpen={h('open')} onAccept={h('accept')} onRevise={h('revise')} onInspect={h('inspect')} onVerify={h('verify')} onLineage={h('lineage')} />); });
  assert.deepEqual(primaries(r), ['Accept'], 'awaiting the owner: Accept is the one primary');
  for (const label of ['Accept', 'Open artifact', 'Request revision', 'Inspect files', 'Verification', 'Lineage']) await act(async () => buttons(r).find((b) => txt(b) === label)!.props.onClick());
  assert.deepEqual(hit, ['accept', 'open', 'revise', 'inspect', 'verify', 'lineage'], 'every action still reaches its handler');
  await act(async () => r.update(<ArtifactResultCard title="Tesseract" revision={2} state="Accepted" onOpen={h('open')} extra={<><button className="btn btn-ghost">Revise into r3</button><button className="btn btn-ghost">Chain a job</button></>} />));
  assert.deepEqual(primaries(r), ['Open artifact'], 'after acceptance: Open is the one primary; follow-ups are contextual');
  assert.ok(r.root.findAll((n) => n.props?.className === 'artifact-card-contextual').length === 1);
  await act(async () => r.unmount());
});

provesStatic({ claim: ['v6831.d03.followups_not_primary', 'v6831.e01.compact_name_editor', 'v6831.e01.touch_targets_kept'], id: 'v6831.d.static_contracts', sourceRef: 'HubWorkspace follow-up buttons + 57-v6831.css' }, () => {
  const hub = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
  assert.doesNotMatch(hub, /className="btn btn-primary" onClick=\{\(\) => setSheet\(\{ kind: 'follow-up'/, 'follow-up actions are no longer competing primaries');
  const css = readFileSync('src/styles/57-v6831.css', 'utf8');
  assert.match(css, /\.workspace-create \{ flex-wrap: nowrap;/);
  assert.match(css, /\.workspace-create \.btn \{[^}]*width: 28px; height: 28px;/);
  assert.match(css, /@media \(pointer: coarse\) \{ \.workspace-create \.btn \{ width: 44px; height: 44px;/, 'touch keeps 44 px targets');
});

finishEvidenceSuite('v6.8.3.1 D-03/E-01 controls (owner visual acceptance pending)');
