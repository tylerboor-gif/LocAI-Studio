// v6.8.8.5 session 4, Gate D (D2): a new-model notice is marked said only once it was delivered.
//   spoken / board  -> said (a spoken line, or the board line with its notification, is a delivery)
//   dropped (Stop)  -> NOT said; the model is offered again at the next look
//   in flight       -> two looks while a speak is still waiting offer the model once (the in-flight set)
//   the line names the provider's company from the one table (DeepSeek, Z.ai, Alibaba no longer read raw).
// Real startStanding / speakUp / modelDiscovery; the speech host is a stand-in. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { startStanding, runStartBrief, newModelLine, modelSaid, type StandingHost } from '../../src/utils/tai/standing/live';
import { recordRawCatalog, freshDiscoveries, __resetDiscoveriesForTests } from '../../src/utils/modelDiscovery';
import { __resetIntakeForTests } from '../../src/utils/modelIntake';
import { providerCompanyName, PROVIDER_COMPANY } from '../../src/utils/providerNames';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';


/* v6.8.8.7 s4 (D1): at LocAI's start the new-model line folds into the start brief (once per start, tested in v6887-s4-her-day.ts). These proofs are
   about the per-model look that follows it, so the start's brief is spent first (nothing was missed, no model is fresh yet). */
await runStartBrief({ say: async () => 'spoken', sayInConversation: async () => true, conversation: () => ({ live: false, replyActive: false, ownerSpeaking: false }), lastStopAt: () => null, openToday: () => {} }, { freshDiscoveries: () => [] });
const claim = undefined as never;
const ID = (s: string) => `v6885.s4.gated.${s}`;
console.warn = () => {};
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const SAID = 'locai.tai.newModelsSaid.v1';
const fresh = () => { __resetDiscoveriesForTests(); __resetIntakeForTests(); localStorage.removeItem(SAID); };
/** A baseline read (a known id), then the read that brings `model`: so `model` is fresh news. */
const seen = (model: string) => { recordRawCatalog('gemini', ['gemini-flash-latest'], { now: 1 }); recordRawCatalog('gemini', ['gemini-flash-latest', model], { now: 2 }); assert.ok(freshDiscoveries().some(d => d.model === model)); };
type Outcome = 'spoken' | 'unavailable';
function hostOf(o: { say?: (text: string) => Promise<Outcome>; stopAt?: () => number | null } = {}) {
  const lines: string[] = [];
  const host: StandingHost = {
    say: async text => { lines.push(text); return o.say ? o.say(text) : 'spoken'; },
    sayInConversation: async text => { lines.push(text); return true; },
    conversation: () => ({ live: false, replyActive: false, ownerSpeaking: false }),
    lastStopAt: () => (o.stopAt ? o.stopAt() : null), openToday: () => {},
  };
  return { host, lines };
}

proves({ claim, id: ID('f.the_line_names_every_provider_by_its_company'), evidence: 'production-behavior', sourceRef: 'live.newModelLine ← providerNames.providerCompanyName' }, () => {
  assert.equal(newModelLine('deepseek-v9', 'deepseek').startsWith('DeepSeek listed a new model, deepseek-v9.'), true);
  assert.equal(newModelLine('glm-9', 'zai').startsWith('Z.ai listed a new model, glm-9.'), true);
  assert.equal(newModelLine('qwen-9', 'alibaba').startsWith('Alibaba listed a new model, qwen-9.'), true);
  for (const [p, c] of [['gemini', 'Google'], ['openai', 'OpenAI'], ['anthropic', 'Anthropic'], ['xai', 'xAI'], ['kimi', 'Moonshot']]) assert.equal(newModelLine('m', p).startsWith(`${c} listed a new model, m.`), true, p);
  assert.equal(providerCompanyName('unknown-provider'), 'unknown-provider'); assert.equal(PROVIDER_COMPANY.gpt, 'OpenAI');
});

await provesAsync({ claim, id: ID('f.spoken_and_board_mark_it_said'), evidence: ['production-behavior', 'production-callsite'], sourceRef: 'standing/live.ts startStanding look → speakUp outcome "spoken" | "board" → markModelSaid' }, async () => {
  // spoken
  fresh(); seen('gemini-4-spokenone');
  let h = hostOf(); let stop = startStanding(h.host, { startDelayMs: 3_600_000, briefDelayMs: 0 }); await sleep(120); stop();
  assert.equal(h.lines.filter(t => t.includes('gemini-4-spokenone')).length, 1); assert.equal(modelSaid('gemini', 'gemini-4-spokenone'), true, 'spoken: said');
  // board: the line could not be spoken (the host says it is unavailable), it went to the board with its notification
  fresh(); seen('gemini-4-boardone');
  h = hostOf({ say: async () => 'unavailable' }); stop = startStanding(h.host, { startDelayMs: 3_600_000, briefDelayMs: 0 }); await sleep(120); stop();
  assert.equal(h.lines.filter(t => t.includes('gemini-4-boardone')).length, 1);
  assert.equal(modelSaid('gemini', 'gemini-4-boardone'), true, 'board: said (put on the board with a notification)');
  assert.ok(JSON.parse(localStorage.getItem(SAID)!).includes('gemini:gemini-4-boardone'));
});

await provesAsync({ claim, id: ID('f.dropped_leaves_it_unsaid_and_it_is_offered_again_at_the_next_look'), evidence: ['production-behavior', 'production-callsite'], sourceRef: 'standing/live.ts startStanding look → speakUp "dropped" (lastStopAt after the ask) → not marked said → next look offers it' }, async () => {
  fresh(); seen('gemini-4-droppedone');
  let stopAt: number | null = Date.now() + 3_600_000;   // Ty pressed Stop after the line was asked: speakUp drops it
  const h = hostOf({ stopAt: () => stopAt });
  const stop = startStanding(h.host, { startDelayMs: 3_600_000, briefDelayMs: 0 }); await sleep(120);
  assert.deepEqual(h.lines, [], 'dropped: nothing was said');
  assert.equal(modelSaid('gemini', 'gemini-4-droppedone'), false, 'a dropped line leaves the model unsaid');
  assert.equal(localStorage.getItem(SAID), null);
  // the next look (a new read of the same list) offers it again; Stop is no longer after the ask, so it is spoken and marked
  stopAt = null;
  recordRawCatalog('gemini', ['gemini-flash-latest', 'gemini-4-droppedone'], { now: 3 }); await sleep(120);
  assert.equal(h.lines.filter(t => t.includes('gemini-4-droppedone')).length, 1, 'offered again at the next look');
  assert.equal(modelSaid('gemini', 'gemini-4-droppedone'), true);
  recordRawCatalog('gemini', ['gemini-flash-latest', 'gemini-4-droppedone'], { now: 4 }); await sleep(80);
  assert.equal(h.lines.filter(t => t.includes('gemini-4-droppedone')).length, 1, 'and once delivered, not again');
  stop();
});

await provesAsync({ claim, id: ID('f.two_looks_while_a_speak_is_in_flight_offer_it_once'), evidence: ['production-behavior', 'production-callsite'], sourceRef: 'standing/live.ts startStanding offering set (in-flight) around speakUp' }, async () => {
  fresh(); seen('gemini-4-flightone');
  let release!: (o: Outcome) => void; const gate = new Promise<Outcome>(r => { release = r; });
  const h = hostOf({ say: () => gate });
  const stop = startStanding(h.host, { startDelayMs: 3_600_000, briefDelayMs: 0 }); await sleep(80);
  assert.equal(h.lines.length, 1, 'the first look offered it and its speak is waiting');
  // two more looks while it is in flight (the list is read again; nothing about the model changed)
  recordRawCatalog('gemini', ['gemini-flash-latest', 'gemini-4-flightone'], { now: 5 }); await sleep(40);
  recordRawCatalog('gemini', ['gemini-flash-latest', 'gemini-4-flightone'], { now: 6 }); await sleep(40);
  assert.equal(h.lines.length, 1, 'still offered once while the first speak is in flight');
  assert.equal(modelSaid('gemini', 'gemini-4-flightone'), false, 'and not said until it is delivered');
  release('spoken'); await sleep(80);
  assert.equal(modelSaid('gemini', 'gemini-4-flightone'), true, 'delivered: said');
  recordRawCatalog('gemini', ['gemini-flash-latest', 'gemini-4-flightone'], { now: 7 }); await sleep(60);
  assert.equal(h.lines.filter(t => t.includes('gemini-4-flightone')).length, 1, 'once');
  stop();
});

finishEvidenceSuite('v6.8.8.5 session 4 Gate D — a new-model notice is said only once delivered');
