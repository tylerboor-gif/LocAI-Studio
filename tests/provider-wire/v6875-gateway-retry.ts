// v6.8.7.5 Gate 0 (F3) — the gateway retry sends at most twice per call. A 502 followed by a network error on the retry
// used to fall into the first send's catch and send a third time. Real `fetchWithGatewayRetry`, scripted sends. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { fetchWithGatewayRetry } from '../../src/utils/retryGateway';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

type Step = number | Error;
function scripted(steps: Step[]) {
  let sends = 0;
  const send = async (): Promise<Response> => {
    const step = steps[sends++];
    if (step instanceof Error) throw step;
    return new Response('{}', { status: step });
  };
  return { send, sends: () => sends };
}

await provesAsync({ claim: 'v6875.gateway.two_sends_at_most', id: 'v6875.gate0.retry_502_then_network_error', evidence: 'production-behavior', sourceRef: 'src/utils/retryGateway.ts fetchWithGatewayRetry' }, async () => {
  const s = scripted([502, new TypeError('Failed to fetch'), 200]);
  const retries: unknown[] = [];
  await assert.rejects(() => fetchWithGatewayRetry(s.send, { onRetry: i => retries.push(i) }), /Failed to fetch/);
  assert.equal(s.sends(), 2, 'a 502 then a network error on the retry is two sends, never a third');
  assert.equal(retries.length, 1);
});

await provesAsync({ claim: 'v6875.gateway.two_sends_at_most', id: 'v6875.gate0.retry_network_error_then_502', evidence: 'production-behavior', sourceRef: 'src/utils/retryGateway.ts fetchWithGatewayRetry' }, async () => {
  const s = scripted([new TypeError('Failed to fetch'), 502, 200]);
  const res = await fetchWithGatewayRetry(s.send);
  assert.equal(res.status, 502, 'the retry answer is surfaced as it came');
  assert.equal(s.sends(), 2);
});

await provesAsync({ claim: 'v6875.gateway.two_sends_at_most', id: 'v6875.gate0.retry_still_recovers', evidence: 'production-behavior', sourceRef: 'src/utils/retryGateway.ts fetchWithGatewayRetry' }, async () => {
  const a = scripted([502, 200]);
  assert.equal((await fetchWithGatewayRetry(a.send)).status, 200);
  assert.equal(a.sends(), 2);
  const b = scripted([new TypeError('Failed to fetch'), 200]);
  assert.equal((await fetchWithGatewayRetry(b.send)).status, 200);
  assert.equal(b.sends(), 2);
  const c = scripted([401, 200]);
  assert.equal((await fetchWithGatewayRetry(c.send)).status, 401, 'an answer is never retried');
  assert.equal(c.sends(), 1);
});

finishEvidenceSuite('v6.8.7.5 Gate 0 · gateway retry sends at most twice · $0');
