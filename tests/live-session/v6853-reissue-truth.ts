// v6.8.5.3 Gate E reissue — truthful states around the owner-Mac findings: a look refused because the worker was still
// busy (after the bounded wait) is "failed" with an honest sentence, never answered and never a fake reply (2.2); a look
// that did not complete is not reported as a failed save or a full quota (2.3); recalled memories are identified by id on
// the turn so a look answer can be checked against what memory was in its prompt (2.4); a manual capture that returns
// after its look ended says so (2.5). Production modules; scripted launcher.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createQwenResponder, QWEN_BUSY_RETRY_TOTAL_MS } from '../../src/utils/tai/qwenResponder';
import { lookRefusalText, resetLookForTests } from '../../src/utils/tai/senses/look';
import { __resetDirectLookForTests, type DirectLookDeps } from '../../src/utils/tai/senses/lookDirect';
import { withMemory } from '../../src/utils/tai/memory/withMemory';
import type { TaiLocalGenerationReceipt, TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const still = readFileSync('scripts/tai-native/fixture-look/camera.jpg'), sha = createHash('sha256').update(still).digest('hex');
const identity = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', contextTokens: 16384, fixture: false, configSha256: 'a'.repeat(64) };
let generates = 0;
const busyLauncher = (async (input: RequestInfo | URL) => {
  const url = String(input);
  if (url.endsWith('/status')) return Response.json({ state: 'ready', configured: { pythonExists: true, modelExists: true }, health: { identity } });
  if (url.endsWith('/generate')) { generates++; return Response.json({ error: 'One Qwen request at a time; no unbounded queue.', code: 'busy', draining: true }, { status: 409 }); }
  return Response.json({ ok: true });
}) as typeof fetch;
const deps: DirectLookDeps = { cameras: async () => [], displays: async () => [{ id: 'display-1', label: 'Display 1' }], ready: async () => ({}), bind: async () => ({ ok: true, confirmed: true }),
  capture: async () => ({ imageRef: 'img-000000000000000001', expiresAt: Date.now() + 60000, sha256: sha, preview: `data:image/jpeg;base64,${still.toString('base64')}`, source: 'screen', width: 320, height: 240, bytes: still.length, captureMs: 3, meanLuminance: 100, luminanceSpread: 40, kept: false, fixture: true }) };

await provesAsync({ claim: undefined as never, id: 'v6853.et.busy_after_bounded_wait_is_failed_not_answered', evidence: ['production-behavior'], sourceRef: 'qwenResponder busy retry (bounded) → lookRefusalText(busy) → finishLook(failed)' }, async () => {
  resetLookForTests(); __resetDirectLookForTests();
  const q = createQwenResponder({ fetchImpl: busyLauncher, pollMs: 1, lookDeps: deps }); await q.prepare!(new AbortController().signal);
  let receipt: TaiLocalGenerationReceipt | undefined;
  const began = Date.now();
  const said = await q.respond('look at my screen', { turnIndex: 1, origin: 'typed', onReceipt: r => { receipt = r; } });
  const took = Date.now() - began;
  assert.match(said, /still finishing the previous request.*nothing was kept/);
  assert.equal(receipt?.image?.outcome, 'failed', 'never marked answered'); assert.equal(receipt?.image?.discarded, true);
  assert.ok(generates >= 2 && generates <= Math.ceil(QWEN_BUSY_RETRY_TOTAL_MS / 300) + 2, `bounded retries (${generates}), no unbounded queue`);
  assert.ok(took < QWEN_BUSY_RETRY_TOTAL_MS + 2000, 'gives up within the bound');
  assert.deepEqual(lookRefusalText('busy', ''), { outcome: 'failed', text: lookRefusalText('busy', 'x').text });
});

proves({ claim: undefined as never, id: 'v6853.et.incomplete_look_is_not_a_failed_save', evidence: 'source-static', sourceRef: 'TaiVisionInspect gone message; lookRetention KEEP' }, () => {
  const src = readFileSync('src/components/TaiVisionEvidence.tsx', 'utf8');
  assert.match(src, /incomplete \? `Original image not retained: this look \$\{r!\.outcome === 'cancelled' \? 'was cancelled' : 'did not complete'\}, and only completed looks are saved\. No storage limit was involved\.`/);
  assert.match(readFileSync('src/utils/tai/lookRetention.ts', 'utf8'), /const KEEP = new Set\(\['answered', 'blank-image', 'refused', 'expired'\]\)/, 'the retention contract itself is unchanged');
  assert.match(src, /if \(!showCapture\(c, \{ targetLabel: label, operationId: id \}\)\) setError\('The capture finished after this look had ended/, 'a late manual capture is reported, not silent');
});

await provesAsync({ claim: undefined as never, id: 'v6853.et.recalled_memory_ids_on_the_turn', evidence: ['production-behavior'], sourceRef: 'withMemory → route.memory.ids (ids only)' }, async () => {
  const routes: TaiTurnRoute[] = [];
  const inner = { source: 'qwen-local' as const, label: 'x', model: { requested: 'q', resolved: 'q' }, async respond(_t: string, c: { onRoute?: (r: TaiTurnRoute) => void; memory?: unknown }) { c.onRoute?.({ answeredBy: 'qwen' }); return c.memory ? 'ok' : 'none'; } };
  const r = withMemory(inner as never, { search: async () => ({ hits: [{ memory: { id: 'mem-canary-01', text: 'Remember the phrase canary.' }, score: 0.9 }], basis: 'keyword' }) as never });
  assert.equal(await r.respond('look at my screen', { turnIndex: 1, onRoute: x => routes.push(x) }), 'ok');
  assert.deepEqual(routes[0].memory?.ids, ['mem-canary-01']);
  assert.ok(!JSON.stringify(routes).includes('canary.'), 'ids only, never memory text');
});

finishEvidenceSuite('v6.8.5.3 Gate E reissue — truthful busy/incomplete/late-capture states and recalled-memory provenance (scripted launcher; no Mac claim)');
