// v6.8.8.4 Gate A5, the web lookup's cause (Ty's probe run 11-30, apple-r5 to apple-r7; 11-29: after a web answer about flowers,
// "I am planning a short trip to the coast." was answered by looking up the flowers again). Cause: F1 (v6.8.8.2) asked his
// earlier question for every turn that was not a request by itself, whoever called for the lookup, so a statement, her own
// words heard back or a one-letter turn re-ran the previous lookup. Now his earlier question is asked only for a turn that
// answers her (his yes to her offer, or a hand-up); any other turn is looked up by its own words when they are a request, and
// otherwise not at all (report 'no-query', the turn is answered as said). Real withWebLookup over the fixture web twin; the
// brain and the typed decision are stand-ins. $0, no network beyond loopback. Neutral sentences.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { withWebLookup, forgetWebDocsForTests, setWebEmbedderForTests } from '../../src/utils/tai/browser/webLookup';
import { setNativeTransportForTests, nativeConsentArm } from '../../src/utils/tai/nativeClient';
import { ttsLauncher } from '../support/v6861-tts-launcher';
import { startFixtureServer } from '../../scripts/tai-native/browser-fixtures.mjs';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnRoute, TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6884.gate_a5' as never, evidence: 'production-behavior' as const };
setWebEmbedderForTests(null);

const FLOWERS = 'search the web for lumen bridge flowers';
const OFFER = 'I can look up the lumen bridge opening hours if you want.';
const earlier = { id: 'u0', role: 'user', text: 'How long is the lumen bridge?', status: 'final' } as unknown as TaiTurnV1;
const offerReply = { id: 'a0', role: 'assistant', generatedText: OFFER, heardText: OFFER, delivery: 'heard', route: { answeredBy: 'qwen', intent: 'web' } } as unknown as TaiTurnV1;

await provesAsync({ ...C, id: 'v6884.a5.after_a_web_answer_only_a_turn_that_answers_her_asks_his_earlier_question', sourceRef: 'webLookup.ts withWebLookup freshLookup: answersHer, no-query, route.lookup {query, source}' }, async () => {
  const fixtures = await startFixtureServer();
  const L = await ttsLauncher('all-downloaded', { LOCAI_BROWSER_FIXTURES: '1', LOCAI_WEB_FIXTURE_ENGINES: fixtures.engineBase });
  setNativeTransportForTests(L.fetcher); forgetWebDocsForTests();
  const seen: TaiResponderContext[] = [];
  const brain = { source: 'qwen-local', label: 'q', respond: async (_t: string, c: TaiResponderContext) => { seen.push(c); return 'model'; } } as unknown as TaiResponder;
  const web = withWebLookup(brain);
  const baseCtx = (history: TaiTurnV1[], routes: TaiTurnRoute[]) => ({ turnIndex: 1, sessionId: 'a5', history, currentTurnId: 'u9', onText: () => {}, onRoute: (r: TaiTurnRoute) => routes.push(r) }) as TaiResponderContext;
  /** One turn after a web answer: the brain's decision calls for fresh information (plus whatever else the case adds). */
  const turn = async (text: string, decision: Record<string, unknown>, history: TaiTurnV1[]) => {
    const routes: TaiTurnRoute[] = [], reports: string[] = [];
    await web.respond(text, baseCtx(history, routes));
    const out = await seen.at(-1)!.freshLookup!({ needsFreshInformation: true, ...decision } as never, (o: string) => reports.push(o));
    return { out, reports, lookup: routes.find(r => r.lookup)?.lookup, hits: fixtures.hits.length };
  };
  try {
    await nativeConsentArm('browser-read', { standing: true });
    await web.respond(FLOWERS, baseCtx([], []));   // the web answer about flowers: its pages are held
    const webReply = { id: 'a1', role: 'assistant', generatedText: 'From the pages.', route: { answeredBy: 'qwen', intent: 'web' } } as unknown as TaiTurnV1;
    const history = [earlier, webReply];

    // A statement that is not a request: not looked up as the flowers, not looked up at all
    let before = fixtures.hits.length;
    const statement = await turn('I am planning a short trip to the coast.', {}, history);
    assert.equal(statement.out, null, 'the turn is answered as said'); assert.deepEqual(statement.reports, ['no-query']); assert.equal(statement.lookup, undefined, 'no lookup is recorded on the route');
    assert.equal(statement.hits, before, 'no search was run');

    // A one-letter turn
    before = fixtures.hits.length;
    const letter = await turn('M', {}, history);
    assert.equal(letter.out, null); assert.deepEqual(letter.reports, ['no-query']); assert.equal(letter.lookup, undefined); assert.equal(letter.hits, before);

    // Her own words heard back (a statement, not his request)
    before = fixtures.hits.length;
    const heardBack = await turn('The pages say the bridge was built in the spring.', {}, history);
    assert.equal(heardBack.out, null); assert.deepEqual(heardBack.reports, ['no-query']); assert.equal(heardBack.lookup, undefined); assert.equal(heardBack.hits, before);

    // A complete question is looked up by its own words, never his earlier question
    before = fixtures.hits.length;
    const own = await turn('How long is the lumen bridge?', {}, [earlier, webReply, { id: 'u2', role: 'user', text: 'Something else entirely about the garden path', status: 'final' } as unknown as TaiTurnV1]);
    assert.equal(own.lookup?.source, 'turn'); assert.match(own.lookup!.query, /^How long is the lumen bridge$/); assert.ok(own.hits > before, 'a search was run');
    assert.ok(!own.reports.includes('no-query'));

    // His yes to her offer: the offered subject, not his yes
    before = fixtures.hits.length;
    const yes = await turn('Sure.', { offered: { subject: 'lumen bridge opening hours', seat: 'deep' } }, [earlier, offerReply]);
    assert.equal(yes.lookup?.source, 'offer'); assert.match(yes.lookup!.query, /lumen bridge opening hours/); assert.ok(yes.hits > before);

    // A hand-up on a turn that is not a request: his earlier question (it answers her), the one place the earlier turn is asked
    const handUp = await turn('Go ahead.', { handUp: 'qwen' }, [earlier, offerReply]);
    assert.equal(handUp.lookup?.source, 'earlier-turn'); assert.match(handUp.lookup!.query, /How long is the lumen bridge/);
    // and a hand-up on a turn that is already a complete request asks its own words
    const handUpOwn = await turn('How wide is the lumen bridge?', { handUp: 'qwen' }, [earlier, offerReply]);
    assert.equal(handUpOwn.lookup?.source, 'turn'); assert.match(handUpOwn.lookup!.query, /How wide is the lumen bridge/);

    // The decision not calling for fresh information is still no lookup at all, and no report
    const none = await turn('How long is the lumen bridge?', { needsFreshInformation: false }, history);
    assert.equal(none.out, null); assert.deepEqual(none.reports, []); assert.equal(none.lookup, undefined);
  } finally { setNativeTransportForTests(null); await L.close(); await fixtures.close(); }
});

finishEvidenceSuite('v6.8.8.4 Gate A5: a turn that is not a request and answers nothing she said is not looked up as his earlier question; a yes, a hand-up and a complete question are');
