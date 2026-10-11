// v6.6.6.9 final recovery B2/B3 — the OWNER-PATH canary (distinct from the
// Runtime-II API canary): real controls, real DOM submit event, the production
// document composition + sandbox policy, the real bridge, a deterministic stub.
//   load → From=e2 → To=e4 → Move (submit) → handler fires → board/state change
//   → model request reaches the host → stub answers → legal Black move applied
import '../support/setup';
import { strict as assert } from 'node:assert';
import { CHESS_ARTIFACT_FILES } from '../../src/data/chessArtifact';
import { ARTIFACT_SANDBOX, ARTIFACT_CSP } from '../../src/utils/interactiveArtifact';
import { openRuntimeSession, runtimeReceipts, __resetRuntimeHostForTests } from '../../src/utils/artifactRuntimeHost';
import { createStubRuntimeDeps } from '../../src/utils/runtimeDeps';
import { parseRuntimeManifest } from '../../src/utils/runtimeAuthority';
import { initialState, applyMove, isLegalMove, sq } from '../../src/utils/chessValidator';
import { mountArtifactDom } from '../support/runtimeSandbox';
import { until } from '../support/fixtures';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

let fetches = 0;
globalThis.fetch = (async () => { fetches++; throw new Error('no network'); }) as typeof fetch;

proves({ claim: 'artifact.owner_path', id: 'recovery.b.sandbox_policy', evidence: 'production-behavior', sourceRef: 'interactiveArtifact.ARTIFACT_SANDBOX / CSP (viewer + hidden verifier share them)' }, () => {
  const flags = ARTIFACT_SANDBOX.split(/\s+/).sort();
  assert.deepEqual(flags, ['allow-forms', 'allow-scripts'], 'local submit handlers can fire (the v6.6.6.9 smoke: Move did nothing without allow-forms)');
  for (const f of ['allow-same-origin', 'allow-top-navigation', 'allow-popups', 'allow-modals']) assert.ok(!flags.includes(f), `${f} is never granted`);
  assert.match(ARTIFACT_CSP, /form-action 'none'/, 'native/external form submission (egress) stays blocked');
  assert.match(ARTIFACT_CSP, /connect-src 'none'/, 'no uncontrolled network egress outside Runtime-II');
});

await provesAsync({ claim: 'artifact.owner_path', id: 'recovery.b.mounted_e2e4_move', evidence: 'production-mount', sourceRef: 'composeSrcdoc (production CSP) → real DOM submit → chess.js handler → window.locai → host bridge → stub' }, async () => {
  __resetRuntimeHostForTests(); fetches = 0;
  const { deps, log } = createStubRuntimeDeps({ modelReply: () => '{"from":"e7","to":"e5","promotion":null}' });
  const request = parseRuntimeManifest(CHESS_ARTIFACT_FILES.find(f => f.name === 'locai.runtime.json')!.text);
  const session = openRuntimeSession({ artifactId: 'art_owner', revision: 1, request, stateCapabilities: ['state.read', 'state.write'], title: 'Chess vs Grok' });
  const m = await mountArtifactDom({ files: [...CHESS_ARTIFACT_FILES], session, deps });
  assert.match(m.composed, /<meta http-equiv="Content-Security-Policy" content="[^"]*form-action 'none'/, 'the production composition carries the egress CSP');
  const game = m.win.chessGame as { snapshot(): { board: string[]; history: string[]; turn: string } };
  await until(() => !!game.snapshot(), 'artifact booted and restored state through the bridge', 3000);
  const form = m.doc.getElementById('move-form')!;
  (m.doc.getElementById('from') as unknown as { value: string }).value = 'e2';
  (m.doc.getElementById('to') as unknown as { value: string }).value = 'e4';
  const submit = new m.Event('submit', { cancelable: true, bubbles: true });
  form.dispatchEvent(submit);                           // the owner clicks Move
  assert.equal(submit.defaultPrevented, true, 'the handler fired and kept the submit local');
  await until(() => game.snapshot().history.length === 2, 'owner move + model move applied', 3000);
  const after = game.snapshot();
  assert.deepEqual(after.history, ['e2e4', 'e7e5']);
  assert.equal(log.modelCalls.length, 1, 'the model request path was reached through the host');
  const before = { ...initialState() }; const afterOwner = applyMove(before, { from: 'e2', to: 'e4' });
  assert.ok(isLegalMove({ ...afterOwner, ep: sq('e3') }, { from: 'e7', to: 'e5' }), 'the LocAI oracle confirms the reply was legal');
  const hist = () => (m.doc.getElementById('history') as unknown as { textContent: string }).textContent;
  await until(() => /e2e4 e7e5/.test(hist()), 'the DOM the owner sees re-rendered after the persisted move', 3000);
  assert.match((m.doc.getElementById('status') as unknown as { textContent: string }).textContent, /Grok played e7e5/);
  assert.ok(runtimeReceipts('art_owner', 1).some(r => r.capability === 'state.write' && r.states.at(-1)?.state === 'completed'), 'state persisted through the host');
  assert.equal(fetches, 0, '$0');
  m.close();
});

finishEvidenceSuite('v6.6.6.9 final recovery — Chess owner-path canary (real DOM, production sandbox policy)');
