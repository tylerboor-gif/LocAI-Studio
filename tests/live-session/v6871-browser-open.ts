// v6.8.7.1 Gate 1 — "open apple.com": the HOST opens the page in LocAI Browser through the one dispatcher (Read tier,
// consent browser-read, off until the owner arms it), and TAI speaks only after the page loaded, or says the truthful
// refusal. Production browserIntent.ts, the launcher's native routes and consent ledger, and the LocAI Browser twin
// against the loopback fixture pages. No model is asked. $0; nothing leaves the machine.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { browserOpenRequest, withBrowser, BROWSER_CONSENT_OFF, HTTP_REFUSAL } from '../../src/utils/tai/browser/browserIntent';
import { setNativeTransportForTests, nativeConsentArm, browserEvidenceImage } from '../../src/utils/tai/nativeClient';
import { createHash } from 'node:crypto';
import { currentExecution } from '../../src/utils/tai/hands/events';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import { ttsLauncher } from '../support/v6861-tts-launcher';
import { startFixtureServer } from '../../scripts/tai-native/browser-fixtures.mjs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never };

proves({ ...C, id: 'v6871.g1.open_requests_recognised', evidence: 'production-behavior', sourceRef: 'browserIntent.browserOpenRequest' }, () => {
  assert.deepEqual(browserOpenRequest('open apple.com'), { url: 'https://apple.com', said: 'apple.com' });
  assert.deepEqual(browserOpenRequest('TAI, go to bbc.co.uk/news please'), { url: 'https://bbc.co.uk/news', said: 'bbc.co.uk/news' });
  assert.equal(browserOpenRequest('pull up https://example.org/a')?.url, 'https://example.org/a');
  assert.equal(browserOpenRequest('open http://example.org')?.url, 'http://example.org', 'kept as said, so the refusal names the reason');
  assert.equal(browserOpenRequest('open the gallery'), null, 'LocAI destinations stay with navigation');
  assert.equal(browserOpenRequest('how do I open apple.com?'), null, 'a question is not a request');
  assert.equal(browserOpenRequest('"open apple.com" is what he said'), null, 'quoted text is not a request');
  assert.equal(browserOpenRequest('open version 3.5'), null);
});

await provesAsync({ ...C, id: 'v6871.g1.host_opens_after_consent_and_says_it_after_load', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'withBrowser → dispatchCapability(browser.open) → /tai/native/invoke (browser-read) → LocAI Browser twin' }, async () => {
  const L = await ttsLauncher('all-downloaded', { LOCAI_BROWSER_FIXTURES: '1' });
  const fixtures = await startFixtureServer();
  setNativeTransportForTests(L.fetcher);
  let asked = 0;
  const brain = { source: 'qwen-local', respond: async () => { asked++; return 'model'; } } as unknown as TaiResponder;
  const turn = (text: string, routes: TaiTurnRoute[] = []) => withBrowser(brain).respond(text, { turnIndex: 1, sessionId: 's', onRoute: (r: TaiTurnRoute) => routes.push(r) } as TaiResponderContext);
  try {
    assert.equal(await turn(`open ${fixtures.url('article-long')}`), BROWSER_CONSENT_OFF, 'off until the owner arms browser-read; nothing loaded');
    assert.equal(fixtures.hits.length, 0, 'no page was fetched while consent was off');
    await nativeConsentArm('browser-read', { standing: true });
    const routes: TaiTurnRoute[] = [];
    const said = await turn(`open ${fixtures.url('article-long')}`, routes);
    assert.equal(said, "Here's The long fixture article. It's open in LocAI Browser.");
    assert.ok(fixtures.hits.includes('/article-long.html'), 'the page really loaded');
    assert.equal(routes[0]?.answeredBy, 'none', 'the host answered; no model');
    const view = currentExecution();
    assert.equal(view?.environment, 'browser'); assert.equal(view?.state, 'done'); assert.equal(view?.title, 'The long fixture article');
    // D4: the claimed outcome is backed by a frame LocAI captured and hashed, not by TAI's sentence.
    assert.match(String(view?.frameId), /^frame-[0-9a-f]{16}$/);
    const img = await browserEvidenceImage(view!.taskId, view!.frameId!);
    assert.ok(img, 'the evidence frame is stored on this machine');
    assert.equal(createHash('sha256').update(Buffer.from(await img!.blob.arrayBuffer())).digest('hex'), img!.sha256);
    assert.match(routes[0]?.reason ?? '', /evidence frame frame-[0-9a-f]{16} captured by LocAI/);
    assert.equal(await turn('open http://fixture.example.invalid/'), HTTP_REFUSAL, 'http is refused with its reason');
    assert.equal(asked, 0, 'no model was asked for any browser turn');
    assert.equal(await turn('tell me a joke'), 'model', 'other turns pass through');
  } finally { setNativeTransportForTests(null); await fixtures.close(); await L.close(); }
});

finishEvidenceSuite('v6.8.7.1 Gate 1 LocAI Browser open (twin; fixture pages on loopback)');
