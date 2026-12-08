// v6.8.8.4 Gate A5, the web lookup's cause (Ty's probe run 11-30, apple-r5 to apple-r7; 11-29: after a web answer about flowers,
// "I am planning a short trip to the coast." was answered by looking up the flowers again). Cause: F1 (v6.8.8.2) asked his
// earlier question for every turn that was not a request by itself, whoever called for the lookup, so a statement, her own
// words heard back or a one-letter turn re-ran the previous lookup. Now his earlier question is asked only for a turn that
// answers her (his yes to her offer, or a hand-up); any other turn is looked up by its own words when they are a request, and
// otherwise not at all (report 'no-query', the turn is answered as said). Session 5B (R4) moved the choice into the query writer
// (browser/queryWriter.ts): it reads his turn and the exchange before it and writes the search or says none is asked; the
// writer here is the scripted call (a host list of words no longer decides). Session 6B (C1): the private cloud writes (live) and
// says which kind of ask it read; outside a fresh-marked turn only a yes after her offer (herAsked) or a retry after a search starts
// one (queryWriter.ts startsSearch), and the lead-word rule is gone, so "search for X" is a fresh-marked turn here. Real
// withWebLookup over the fixture web twin; the brain and the typed decision are stand-ins. $0, no network beyond loopback.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { withWebLookup, COULD_NOT_LOOK_LINE, forgetWebDocsForTests, setWebEmbedderForTests } from '../../src/utils/tai/browser/webLookup';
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
/** The native transport with the query writer's typed call answered by `script` (its prompt in, the values out, or 'fail'); everything else goes to the launcher. */
const withWriter = (inner: typeof fetch, script: (prompt: string) => Record<string, unknown> | 'fail', log: string[]): typeof fetch => (async (input: RequestInfo | URL, init?: RequestInit) => {
  if (String(input).endsWith('/tai/pcc/chat')) {   // 6B C1: the private cloud writes, one line back
    const b = JSON.parse(String(init?.body)), prompt = String(b.messages.at(-1).content);
    log.push(prompt); const v = script(prompt);
    if (v === 'fail') return new Response(JSON.stringify({ code: 'unavailable' }), { status: 503, headers: { 'Content-Type': 'application/json' } });
    const line = v.search === false ? 'NO SEARCH' : `${({ yes: 'YES', again: 'AGAIN' } as Record<string, string>)[String(v.asks ?? '')] ?? 'SEARCH'}: ${v.query}`;
    return new Response(`${JSON.stringify({ type: 'text', text: line })}\n${JSON.stringify({ type: 'done' })}\n`, { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
  }
  if (String(input).endsWith('/tai/native/invoke')) {
    const b = JSON.parse(String(init?.body));
    if (b.module === 'appleModel' && b.op === 'decide' && b.args?.schema?.name === 'TaiSearchQuery') {
      log.push(String(b.args.prompt)); const v = script(String(b.args.prompt));
      if (v === 'fail') return new Response(JSON.stringify({ code: 'model-unavailable' }), { status: 503, headers: { 'Content-Type': 'application/json' } });
      return new Response(JSON.stringify({ t: 'result', result: { values: v }, receipt: {} }) + '\n', { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
    }
  }
  return inner(input, init);
}) as typeof fetch;
const NO = { search: false, query: '' }, SEARCH = (query: string) => ({ search: true, query }), YES = (query: string) => ({ search: true, asks: 'yes', query });
const earlier = { id: 'u0', role: 'user', text: 'How long is the lumen bridge?', status: 'final' } as unknown as TaiTurnV1;
const offerReply = { id: 'a0', role: 'assistant', generatedText: OFFER, heardText: OFFER, delivery: 'heard', route: { answeredBy: 'qwen', intent: 'web' } } as unknown as TaiTurnV1;

await provesAsync({ ...C, id: 'v6884.a5.after_a_web_answer_only_a_turn_that_answers_her_asks_his_earlier_question', sourceRef: 'webLookup.ts withWebLookup freshLookup: answersHer, no-query, route.lookup {query, source}' }, async () => {
  const fixtures = await startFixtureServer();
  const L = await ttsLauncher('all-downloaded', { LOCAI_BROWSER_FIXTURES: '1', LOCAI_WEB_FIXTURE_ENGINES: fixtures.engineBase });
  const asked: string[] = [];
  /* The writer, scripted by what it is shown: a message that says nothing to look up gets no search; his yes after her offer gets what she offered;
     "Go ahead." after the offer reply gets the earlier question's subject; a complete question is written as it was said. */
  const writerSays = (prompt: string): Record<string, unknown> | 'fail' => {
    const now = prompt.slice(prompt.lastIndexOf("Ty's message now: ") + "Ty's message now: ".length);
    if (now === FLOWERS) return SEARCH('lumen bridge flowers');
    if (now === 'Sure.') return YES('lumen bridge opening hours');
    if (now === 'Go ahead.') return YES('how long is the lumen bridge');
    if (/^How (long|wide) is the lumen bridge\?$/.test(now)) return SEARCH(now.replace(/\?$/, ''));
    return NO;
  };
  const realFetch = globalThis.fetch, wrapped = (script: (p: string) => Record<string, unknown> | 'fail') => { const f = withWriter(L.fetcher, script, asked); setNativeTransportForTests(f); globalThis.fetch = f; };
  wrapped(writerSays); forgetWebDocsForTests();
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
    await turn(FLOWERS, {}, []);   // 6B C1: "search for X" is a fresh-marked turn (no lead-word rule): the web answer about flowers; its pages are held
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
    assert.equal(own.lookup?.source, 'written'); assert.match(own.lookup!.query, /^How long is the lumen bridge$/); assert.ok(own.hits > before, 'a search was run');
    assert.ok(!own.reports.includes('no-query'));

    // His yes to her offer (the exchange turn): the writer reads her offer and writes the offered subject, not his yes
    before = fixtures.hits.length;
    const yes = await turn('Sure.', { fromExchange: true, herAsked: true, needsFreshInformation: false }, [earlier, offerReply]);
    assert.equal(yes.lookup?.source, 'written'); assert.match(yes.lookup!.query, /lumen bridge opening hours/); assert.ok(yes.hits > before);
    assert.ok(asked.at(-1)!.includes(OFFER) && asked.at(-1)!.includes('How long is the lumen bridge?'), 'the writer was shown her offer and his question before it');

    // 6B C1: a yes the writer read after a reply of hers that offered nothing (herAsked false) starts nothing; a seat's hand-up starts nothing either
    before = fixtures.hits.length;
    const yesNoOffer = await turn('Go ahead.', { fromExchange: true, needsFreshInformation: false }, [earlier, offerReply]);
    assert.equal(yesNoOffer.out, null); assert.deepEqual(yesNoOffer.reports, ['no-query']); assert.equal(yesNoOffer.lookup, undefined); assert.equal(yesNoOffer.hits, before, 'a yes with no question of hers asked: no search');
    // a complete question asked on a fresh turn is written as it was said
    const handUpOwn = await turn('How wide is the lumen bridge?', {}, [earlier, offerReply]);
    assert.equal(handUpOwn.lookup?.source, 'written'); assert.match(handUpOwn.lookup!.query, /How wide is the lumen bridge/);

    // The writer unavailable (v6.8.8.7 s3 F6): his words as heard are never searched, on a fresh turn or not; a fresh turn is answered by LocAI's own line, an exchange turn (nobody asked for a search) searches nothing
    wrapped(() => 'fail');
    before = fixtures.hits.length;
    const asHeard = await turn('How tall is the lumen bridge?', {}, history);
    assert.equal(asHeard.lookup, undefined, 'no writer: nothing searched'); assert.equal(asHeard.hits, before); assert.equal(asHeard.out, COULD_NOT_LOOK_LINE); assert.deepEqual(asHeard.reports, ['no-query']);
    before = fixtures.hits.length;
    const noWriterYes = await turn('Sure.', { fromExchange: true, needsFreshInformation: false }, [earlier, offerReply]);
    assert.equal(noWriterYes.out, null); assert.deepEqual(noWriterYes.reports, ['no-query']); assert.equal(noWriterYes.lookup, undefined); assert.equal(noWriterYes.hits, before, 'no writer, no search on a yes: never "sure"');
    wrapped(writerSays);

    // The decision not calling for fresh information is still no lookup at all, and no report
    const none = await turn('How long is the lumen bridge?', { needsFreshInformation: false }, history);   // no writer call either: asked only on a fresh or exchange turn
    assert.equal(none.out, null); assert.deepEqual(none.reports, []); assert.equal(none.lookup, undefined);
  } finally { setNativeTransportForTests(null); globalThis.fetch = realFetch; await L.close(); await fixtures.close(); }
});

finishEvidenceSuite('v6.8.8.4 Gate A5 (through the 5B query writer): a turn the writer says no search for is not looked up as his earlier question; a yes after her offer and a complete question are (6B C1: a hand-up starts none)');
