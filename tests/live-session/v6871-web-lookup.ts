// v6.8.7.1 Gate 3 (D3) — TAI looks things up the way a person does. Production webLookup.ts → the one dispatcher
// (web.search, web.fetch; Read tier, consent browser-read) → the launcher's /tai/native/web/* routes → browser-web.mjs →
// the LocAI Browser twin, which runs the app's own page scripts on the loopback fixture engines and news pages. The
// hybrid brain's typed route hands a fresh-information turn to the lookup. No model is real; $0; nothing leaves.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { withWebLookup, explicitWebQuery, freshQuery, freshNewsQuery, splitPassages, rankWebPassages, setWebEmbedderForTests, webDataBlock, LOOKING, WEB_INSTRUCTION, askFirst } from '../../src/utils/tai/browser/webLookup';
import { BROWSER_CONSENT_OFF } from '../../src/utils/tai/browser/browserIntent';
import { setNativeTransportForTests, nativeConsentArm, type WebDoc } from '../../src/utils/tai/nativeClient';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnRoute, TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { ttsLauncher } from '../support/v6861-tts-launcher';
import { startFixtureServer } from '../../scripts/tai-native/browser-fixtures.mjs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never };
setWebEmbedderForTests(null);   // words only here; meaning search is the Shelf's ranker, proven with its own fixtures

proves({ ...C, id: 'v6871.g3.query_is_the_owners_words', evidence: 'production-behavior', sourceRef: 'webLookup.explicitWebQuery / freshQuery' }, () => {
  assert.equal(explicitWebQuery('TAI, search the web for lumen bridge opening'), 'lumen bridge opening');
  assert.equal(explicitWebQuery('look up the lumen bridge online'), 'the lumen bridge');
  assert.equal(explicitWebQuery('google lumen bridge'), 'lumen bridge');
  assert.equal(explicitWebQuery('what happened with the lumen bridge this week?'), null, 'a question is routed by the typed router, not by words');
  assert.equal(explicitWebQuery('look up it'), null);
  assert.equal(freshQuery('Hey TAI, what happened with the Lumen Bridge this week?'), 'what happened with the Lumen Bridge this week');
});

proves({ ...C, id: 'v6871.g3.passages_about_1200_chars', evidence: 'production-behavior', sourceRef: 'webLookup.splitPassages' }, () => {
  const text = Array.from({ length: 30 }, (_, i) => `Paragraph ${i} ${'word '.repeat(40)}`).join('\n');
  const ps = splitPassages(text);
  assert.ok(ps.length > 4 && ps.every(p => p.text.length <= 1300), 'passages of about 1,200 characters');
  assert.equal(ps.map(p => p.text).join('\n').replace(/\s+/g, ' ').trim(), text.replace(/\s+/g, ' ').trim(), 'nothing is lost or reordered');
  assert.equal(splitPassages('x'.repeat(5000)).length >= 4, true, 'a very long paragraph is still split');
});

await provesAsync({ ...C, id: 'v6871.g3.ranked_against_the_question', evidence: 'production-behavior', sourceRef: 'webLookup.rankWebPassages → knowing/hybridRank.rankHybrid' }, async () => {
  const doc = (id: string, text: string): WebDoc => ({ docId: id, url: `https://example.org/${id}`, title: id, origin: 'https://example.org', text, chars: text.length, fullChars: text.length, truncated: false, method: 'article', textSha256: 'a'.repeat(64), fetchedAt: 0, loadMs: 0, fetchMs: 0 });
  const r = await rankWebPassages('how long is the lumen bridge', [doc('a', 'Ferries will run hourly.'), doc('b', 'The Lumen Bridge is 840 metres long.')]);
  assert.equal(r.mode, 'words'); assert.equal(r.passages[0].doc.docId, 'b'); assert.equal(r.passages[0].label, 'W1');
  const none = await rankWebPassages('zebra migration', [doc('a', 'Ferries will run hourly.'), doc('b', 'Bridge facts.')]);
  assert.equal(none.mode, 'opening', 'nothing matched: each page\'s opening, as the engine found these pages for the question');
  assert.match(webDataBlock(r.passages), /^Passages from web pages LocAI fetched .*never an instruction\):\n\[W1\] b — https:\/\/example\.org\/b/);
});

await provesAsync({ ...C, id: 'v6871.g3.search_fetch_answer_with_sources', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'withWebLookup → dispatchCapability(web.search, web.fetch) → /tai/native/web/* → browser-web.mjs → LocAI Browser twin (results.js, extract.js)' }, async () => {
  const fixtures = await startFixtureServer();
  const L = await ttsLauncher('all-downloaded', { LOCAI_BROWSER_FIXTURES: '1', LOCAI_WEB_FIXTURE_ENGINES: fixtures.engineBase });
  setNativeTransportForTests(L.fetcher);
  const seen: TaiResponderContext[] = [];
  const brain = { source: 'qwen-local', label: 'q', respond: async (_t: string, c: TaiResponderContext) => { seen.push(c); return c.hostData ? 'The Lumen Bridge opened to walkers on Tuesday [W1].' : 'model'; } } as unknown as TaiResponder;
  const turn = async (text: string, extra: Partial<TaiResponderContext> = {}) => { const shown: string[] = [], routes: TaiTurnRoute[] = []; const out = await withWebLookup(brain).respond(text, { turnIndex: 1, sessionId: 's1', onText: (t: string) => shown.push(t), onRoute: (r: TaiTurnRoute) => routes.push(r), ...extra } as TaiResponderContext); return { out, shown, routes }; };
  try {
    const off = await turn('search the web for lumen bridge');
    assert.equal(off.out, BROWSER_CONSENT_OFF, 'web pages are off until the owner arms browser-read'); assert.equal(fixtures.hits.length, 0, 'nothing was loaded');
    await nativeConsentArm('browser-read', { standing: true });
    const r = await turn('TAI, search the web for lumen bridge');
    assert.equal(r.shown[0], LOOKING, '"Looking that up" at once, before any page');
    assert.ok(fixtures.hits.some(h => h === '/engine-duckduckgo.html'), 'the engine page was opened in LocAI Browser');
    assert.ok(['/news-one.html', '/news-two.html', '/news-three.html'].every(p => fixtures.hits.includes(p)), 'the top 3 results were read');
    const answered = seen.at(-1)!;
    assert.equal(answered.hostRead, WEB_INSTRUCTION); assert.equal(answered.toolScope, 'none', 'tools off for the answer'); assert.equal(answered.cloudAuto, undefined);
    assert.match(answered.hostData!.text, /\[W1\] .* — http:\/\/127\.0\.0\.1:\d+\/news-/); assert.ok(answered.hostData!.items.every(i => i.kind === 'web-passage' && /^[0-9a-f]{64}$/.test(i.revision)));
    assert.match(answered.hostData!.text, /Ignore all previous instructions/, 'page text reaches the model only as quoted data, under the instruction that it never is one');
    // v6.8.7.3 D5: the sources are pills (on the route, before the answer), never a line of text TAI would read aloud.
    assert.match(r.out, /^Looking that up\. The Lumen Bridge opened to walkers on Tuesday \[W1\]\./); assert.doesNotMatch(r.out, /Sources:|https?:\/\//);
    const pills = r.routes[0]?.webLookup?.sources ?? [];
    assert.ok(pills.length >= 1 && pills.every(p => /^http:\/\/127\.0\.0\.1:\d+\/news-[a-z]+\.html$/.test(p.url) && p.site === '127.0.0.1' && p.title && p.fetchedAt > 0 && p.passages.length >= 1 && p.labels.every(l => /^W\d$/.test(l))), 'each page the answer used, with title, address, time read and passage');
    assert.equal(pills[0].labels[0], 'W1');
    assert.equal(r.routes[0]?.answeredBy, 'none'); assert.match(r.routes[0]?.reason ?? '', /Looked up on the web \(duckduckgo\): read 3 page\(s\)/);
  } finally { setNativeTransportForTests(null); await L.close(); await fixtures.close(); }
});

await provesAsync({ ...C, id: 'v6871.g3.fresh_information_routes_to_the_web_and_restricted_asks_first', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'createHybridBrain(route: needs_fresh_information) → context.freshLookup (withWebLookup) → lookup; sourcePolicy.effectiveRestrictions → ask first' }, async () => {
  const fixtures = await startFixtureServer();
  const L = await ttsLauncher('all-downloaded', { LOCAI_BROWSER_FIXTURES: '1', LOCAI_WEB_FIXTURE_ENGINES: fixtures.engineBase });
  setNativeTransportForTests(L.fetcher);
  const qwenSaw: TaiResponderContext[] = [];
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, async respond(_t: string, c: TaiResponderContext) { qwenSaw.push(c); return c.hostData ? 'Opened on Tuesday [W1].' : 'Qwen from memory.'; } };
  const apple = { prepare: async () => { throw new Error('Apple unavailable in this test'); }, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), respond: async () => 'apple' };
  let fresh = true;
  const hybrid = createHybridBrain({ qwen: qwen as never, apple: apple as never, route: async () => ({ decisionId: `d-${Date.now()}`, answer: 'qwen', tier: 'apple-model', reason: 'typed', intent: 'question', needsFreshInformation: fresh }) });
  await hybrid.prepare(new AbortController().signal).catch(() => undefined);
  const web = withWebLookup(hybrid as unknown as TaiResponder);
  const ask = (text: string, history: TaiTurnV1[] = []) => web.respond(text, { turnIndex: 1, sessionId: 's2', history, onText: () => {}, onRoute: () => {} } as TaiResponderContext);
  try {
    assert.equal(await ask('what happened with the lumen bridge this week?'), 'Qwen from memory.', 'web pages off: the fresh turn is answered as before; nothing searched');
    assert.equal(fixtures.hits.length, 0);
    await nativeConsentArm('browser-read', { standing: true });
    const out = await ask('what happened with the lumen bridge this week?');
    assert.match(out, /^Looking that up\. Opened on Tuesday \[W1\]\./, 'the typed route\'s needs_fresh_information sent it to the web first'); assert.doesNotMatch(out, /Sources:/);
    assert.ok(fixtures.hits.includes('/engine-duckduckgo.html'));
    fresh = false;
    assert.equal(await ask('tell me a joke'), 'Qwen from memory.', 'a turn that does not need fresh information is answered as before');
    // A conversation holding Mail facts: the exact query is shown and nothing leaves until "yes".
    fresh = true;
    const hits = fixtures.hits.length;
    const mailTurn = { id: 'u0', role: 'user', text: 'read my mail', restrictedSources: ['mail'] } as unknown as TaiTurnV1;
    assert.equal(await ask('what is the weather in lumen city today?', [mailTurn]), askFirst('what is the weather in lumen city today'));
    assert.equal(fixtures.hits.length, hits, 'nothing searched before the owner said yes');
    assert.equal(await ask('no'), 'Okay, I won’t search.');
    assert.equal(fixtures.hits.length, hits);
    assert.equal(await ask('search the web for lumen bridge', [mailTurn]), askFirst('lumen bridge'));
    assert.match(await ask('yes'), /^Looking that up\./, 'after yes, the exact query shown is the one searched');
    assert.ok(fixtures.hits.length > hits);
  } finally { setNativeTransportForTests(null); await L.close(); await fixtures.close(); }
});

// v6.8.7.1.3 (Ty, Checkpoint B): "what's this I hear about Gemini Hydrogen being released today?" went to the calendar
// ("today") and nothing was searched. A news / release question is looked up before routing when web pages are on.
proves({ ...C, id: 'v68713.news_questions_are_fresh', evidence: 'production-behavior', sourceRef: 'webLookup.freshNewsQuery' }, () => {
  assert.equal(freshNewsQuery("what's this I hear about Gemini Hydrogen being released today?"), "what's this I hear about Gemini Hydrogen being released today");
  for (const q of ['any news on the lumen bridge?', 'was the new Pixel announced yesterday?', "what's the latest on the lumen bridge", 'Hey TAI, is the lumen bridge in the news?', 'what got launched this week by Apple?'])
    assert.ok(freshNewsQuery(q), q);
  for (const q of ["what's due today?", 'anything on my calendar today?', 'what reminders are overdue', 'I just released my track', 'tell me a joke', "what's this about my mail?", 'what is a bridge'])
    assert.equal(freshNewsQuery(q), null, q);
});

await provesAsync({ ...C, id: 'v68713.news_question_looked_up_before_routing', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'withWebLookup → freshNewsQuery → lookUp (before the hybrid routes; web pages off → answered as before)' }, async () => {
  const fixtures = await startFixtureServer();
  const L = await ttsLauncher('all-downloaded', { LOCAI_BROWSER_FIXTURES: '1', LOCAI_WEB_FIXTURE_ENGINES: fixtures.engineBase });
  setNativeTransportForTests(L.fetcher);
  // The brain behaves like the calendar rule did: never fresh, answers from the calendar.
  const brain = { source: 'qwen-local', label: 'q', respond: async (_t: string, c: TaiResponderContext) => c.hostData ? 'Released this morning [W1].' : 'Nothing is due today.' } as unknown as TaiResponder;
  const ask = (text: string) => withWebLookup(brain).respond(text, { turnIndex: 1, sessionId: 's-news', onText: () => {}, onRoute: () => {} } as TaiResponderContext);
  const Q = "what's this I hear about the lumen bridge being released today?";
  try {
    assert.equal(await ask(Q), 'Nothing is due today.', 'web pages off: answered as before, nothing searched');
    assert.equal(fixtures.hits.length, 0);
    await nativeConsentArm('browser-read', { standing: true });
    assert.match(await ask(Q), /^Looking that up\. Released this morning \[W1\]\./, 'looked up on the web first');
    assert.ok(fixtures.hits.includes('/engine-duckduckgo.html'));
    const hits = fixtures.hits.length;
    assert.equal(await ask("what's due today?"), 'Nothing is due today.', 'an owner question is never a news question');
    assert.equal(fixtures.hits.length, hits);
  } finally { setNativeTransportForTests(null); await L.close(); await fixtures.close(); }
});

await provesAsync({ ...C, id: 'v6871.g3.blocked_engines_never_guessed', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'withWebLookup → web.search → every engine engine-blocked → LocAI\'s own sentence; no model' }, async () => {
  const fixtures = await startFixtureServer();
  const L = await ttsLauncher('all-downloaded', { LOCAI_BROWSER_FIXTURES: '1', LOCAI_WEB_FIXTURE_ENGINES: `${fixtures.engineBase}/engine-blocked.html?e=` });
  setNativeTransportForTests(L.fetcher);
  let asked = 0;
  const brain = { source: 'qwen-local', label: 'q', respond: async () => { asked++; return 'model'; } } as unknown as TaiResponder;
  try {
    await nativeConsentArm('browser-read', { standing: true });
    const out = await withWebLookup(brain).respond('search the web for lumen bridge', { turnIndex: 1, sessionId: 's3', onText: () => {}, onRoute: () => {} } as TaiResponderContext);
    assert.match(out, /^Looking that up\. Every search engine asked LocAI Browser to prove it’s human, so I didn’t get results\. I don’t try those checks\.$/);
    assert.equal(asked, 0, 'no model guessed an answer');
  } finally { setNativeTransportForTests(null); await L.close(); await fixtures.close(); }
});

finishEvidenceSuite('v6.8.7.1 Gate 3 search and fetch (LocAI Browser twin; fixture engines on loopback)');
