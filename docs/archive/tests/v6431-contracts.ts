// v6.4.3.1 light corrective contracts. Pure/source-level, $0, no provider calls.
import { readFileSync } from 'node:fs';
import { createAlibabaResultAuthorizer } from '../scripts/alibaba-mediation.mjs';
import { progressiveSourceCount } from '../src/utils/progressiveSources';
import { verificationOutcome } from '../src/utils/hub';

let passed = 0;
const test = (name: string, fn: () => void) => {
  try { fn(); passed += 1; console.log(`PASS ${name}`); }
  catch (error) { console.error(`FAIL ${name}\n  ${error instanceof Error ? error.message : String(error)}`); process.exitCode = 1; }
};
const assert = (value: unknown, message: string) => { if (!value) throw new Error(message); };
const equal = (actual: unknown, expected: unknown, message: string) => {
  assert(JSON.stringify(actual) === JSON.stringify(expected), `${message}: got ${JSON.stringify(actual)}`);
};

test('worker completion enters the declared-check production seam', () => {
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  const completion = hub.slice(hub.indexOf('const gate = role.kind'), hub.indexOf('logJob(jobId', hub.indexOf('const gate = role.kind')));
  assert(completion.includes('if (task.checks?.length)'), 'completion tests the declared checks, not the role kind');
  assert(completion.includes('await verifyAndSettleTask(jobId, task.id'), 'the production runner invokes verification');
  assert(completion.includes('emitOutcome: !gate'), 'a non-gated worker emits at completion and a gated worker defers to acceptance');
  assert(completion.indexOf('if (task.checks?.length)') < completion.indexOf("else if (role.kind === 'lead')"),
    'verification is evaluated before the Lead-only plain-completion branch');
});

test('verification outcomes remain event-derived and operational exits are inconclusive', () => {
  equal(verificationOutcome([{ kind: 'script', passed: true, detail: 'ok' }]),
    { status: 'succeeded', verifier: 'passed' }, 'passing declared check');
  equal(verificationOutcome([{ kind: 'script', passed: false, detail: 'exit 1' }]),
    { status: 'failed', verifier: 'failed', failureClass: 'verification' }, 'failing declared check');
  equal(verificationOutcome([{ kind: 'script', passed: false, detail: 'timed out', inconclusive: 'timeout' }]),
    { status: 'abandoned', verifier: 'skipped', failureClass: 'verification-timeout' }, 'timeout is not a quality failure');
  equal(verificationOutcome([{ kind: 'script', passed: false, detail: 'cancelled', inconclusive: 'cancelled' }]),
    { status: 'abandoned', verifier: 'skipped', failureClass: 'verification-cancelled' }, 'cancellation is not a quality failure');
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  assert(hub.includes("if (!task?.checks?.length) return false"), 'no declaration produces no synthetic verifier');
});

test('Alibaba result authority is exact, HTTPS, short-lived, and one-use', () => {
  let now = 100;
  const authority = createAlibabaResultAuthorizer({ ttlMs: 50, now: () => now });
  const exact = 'https://tokyo-bucket.oss-ap-northeast-1.aliyuncs.com/result/a.png?sig=one';
  equal(authority.observe({ output: { results: [{ url: exact }, { url: 'http://bad.test/x' }] } }), [exact], 'only HTTPS result URLs are observed');
  assert(!authority.consume('https://tokyo-bucket.oss-ap-northeast-1.aliyuncs.com/result/b.png?sig=two').ok,
    'same host with an unobserved path is denied');
  assert(authority.consume(exact).ok, 'the exact observed URL is accepted once');
  assert(!authority.consume(exact).ok, 'reuse is denied');
  const video = 'https://another-tokyo-host.example/video.mp4?token=x';
  authority.observe({ output: { video_url: video } });
  now += 51;
  assert(!authority.consume(video).ok, 'expired authority is denied');
  equal(authority.observe({ output: { video_url: 'not a url' } }), [], 'malformed URLs are denied');
});

test('Alibaba creative production pages archive canonical bytes through observed-result mediation', () => {
  const image = readFileSync('src/pages/ProviderImage.tsx', 'utf8');
  const video = readFileSync('src/pages/ProviderVideo.tsx', 'utf8');
  const remote = readFileSync('src/utils/remoteAsset.ts', 'utf8');
  const mediation = readFileSync('scripts/alibaba-mediation.mjs', 'utf8');
  assert(image.includes('archiveAlibabaResultAsset(u'), 'Qwen uses observed-result archival');
  assert(video.includes('archiveAlibabaResultAsset(url'), 'Wan uses observed-result archival');
  assert(remote.includes("fetch('/provider-asset'"), 'browser fetch is same-origin through the provider-neutral authority');
  assert(mediation.includes('resultAuthority.observe') && mediation.includes('resultAuthority.consume'), 'authenticated response creates the one-use grant');
  assert(image.includes('outputUrl: uri') && video.includes('outputUrl: archived'), 'Gallery receives archived data in the canonical field, never the expiring URL');
});

test('new-provider source wells reveal one-at-a-time to capacity', () => {
  equal(progressiveSourceCount([], 3), 1, 'one empty well initially');
  equal(progressiveSourceCount(['a'], 3), 2, 'second after first is populated');
  equal(progressiveSourceCount(['a', 'b'], 3), 3, 'third after second is populated');
  equal(progressiveSourceCount(['a', 'b', 'c'], 3), 3, 'capacity is enforced');
  const css = readFileSync('src/styles/20-v643.css', 'utf8');
  assert(/\.provider-source-wells\s*\{[^}]*grid-template-columns:/s.test(css), 'wells use responsive inline grid layout');
  for (const page of ['src/pages/ProviderImage.tsx', 'src/pages/ProviderVideo.tsx']) {
    assert(readFileSync(page, 'utf8').includes('className="provider-source-wells"'), `${page} opts into the layout`);
  }
});

test('verified workspace artifacts enter the existing Project registry once', () => {
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  const verify = hub.slice(hub.indexOf('export async function verifyAndSettleTask'), hub.indexOf('/**\n * Record a verified task settlement'));
  assert(verify.includes("result.kind !== 'artifact' && result.kind !== 'project-file'") && verify.includes('!result.passed'), 'only passed declared artifact or Project-file checks qualify');
  assert(verify.includes('registerJobArtifact({'), 'verification calls the production registry helper');
  assert(hub.includes('a.ref === ref && a.lineage?.jobId === job.id && a.lineage?.taskId === input.taskId && a.lineage?.attempt === task?.attempts'), 'registration is idempotent within the canonical reference, job, task and attempt');
});

console.log(`v6.4.3.1 contracts: ${passed}/${passed + (process.exitCode ? 1 : 0)} reported ($0).`);
