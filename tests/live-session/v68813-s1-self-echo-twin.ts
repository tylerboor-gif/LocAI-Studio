// v6.8.8.13 session 1 (A4), the fixture twin of the same rule (no Swift needed): the owner's interruption setting →
// createAppleSpeechAdapter → the launcher's /tai/speech routes → the LocAI Voice twin → TaiSessionController. Under both
// settings, words with a silent microphone and her own words quietly leave the reply playing to its end; his quiet words still
// stop it. `silent` is sent to the twin through the supervisor (the launcher's fixture route does not carry that field).
// $0, loopback only, no audio, no model. The Swift rule is v68813-s1-self-echo.ts.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { recentlyHers, recognitionLed } from '../../scripts/tai-native/interruption-words.mjs';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { createAppleSpeechAdapter, launcherSpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { saveInterruptionPolicy, type LocalInterruptionPolicy } from '../../src/utils/tai/interruptionPolicy';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import type { TaiAssistantTurnV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiResponder } from '../../src/utils/tai/responder';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const realFetch = globalThis.fetch;
const services = createLocalServices({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_TAI_VOICE_PATH: 'broker' } as Record<string, string>)[k] });
const server = createServer(async (req, res) => {
  const json = (code: number, body: unknown) => { if (!res.headersSent) { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); } res.end(JSON.stringify(body)); };
  if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {});
});
await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
const port = (server.address() as { port: number }).port;
const localFetch = ((input: RequestInfo | URL, init?: RequestInit) => realFetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch;
setNativeTransportForTests(localFetch);
const bridge = launcherSpeechBridge(localFetch);

const until = async (f: () => boolean, label: string, ms = 8000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await new Promise(r => setTimeout(r, 10)); } };
const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const sentence = (n: number) => `Sentence ${n} of the long answer goes on for a little while longer.`;
const LONG = [1, 2, 3].map(sentence).join(' ');
const responder: TaiResponder = { source: 'qwen-local', label: 'Qwen (test)', streaming: true, model: { requested: 'qwen', resolved: 'qwen' },
  async respond(text, ctx) { const out = /tell me something long/i.test(text) ? LONG : 'Here is that answer.'; ctx.onText?.(out); return out; } };

/** Her own words, cut and misheard: one that opens as a command, one that is ordinary speech. */
const HERS = ['no long answr goes litle whle', 'answr goes litle whle longr'];
/** His words over a microphone that measured nothing: the same two shapes. */
const SILENT = ['wait what about drums', 'what time is lunch today'];

async function session(policy: LocalInterruptionPolicy) {
  saveInterruptionPolicy(policy);
  const c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge, responder, speechTimeoutMs: 8000 }) } });
  await c.start('qwen-local');
  await until(() => c.getSnapshot().interruptionPolicy === policy, `LocAI Voice confirmed ${policy}`);
  const said = c.say('Tell me something long.');
  const reply = () => c.getSnapshot().turns.find(t => t.role === 'assistant') as TaiAssistantTurnV1;
  await until(() => reply()?.delivery === 'playing' && words(reply().heardText).length >= 3, 'TAI is speaking, a few words in');
  return { c, said, reply };
}
const userTurns = (c: TaiSessionController) => c.getSnapshot().turns.filter(t => t.role === 'user').map(t => (t as { text: string }).text);
const counters = async () => ((await services.tai!.native.supervisor.invoke('voice', 'voice', 'bargeInStats', {}, { deadlineMs: 2000 })).result as { counters: Record<string, number> }).counters;

for (const policy of ['conversational', 'immediate'] as const) {
  for (const [name, texts, extra, why] of [
    ['her_own_words_quietly', HERS, { quiet: true }, 'her-recent-words'],
    ['words_over_a_silent_microphone', SILENT, { silent: true }, 'silent-microphone'],
  ] as const) {
    await provesAsync({ claim: undefined as never, id: `v68813.s1.twin.${policy}.${name}_leave_her_playing`, evidence: ['production-callsite', 'production-behavior'], sourceRef: `interruptionPolicy=${policy} → Voice twin simulate ${JSON.stringify(extra)} → interruption-words.mjs ${why}` }, async () => {
      for (const t of texts) {
        assert.ok(recognitionLed(t, sentence(1)), `the older rule alone would carry "${t}"`);
        if (why === 'her-recent-words') assert.ok(recentlyHers(t, words(sentence(1))), t);
      }
      const s = await session(policy);
      const before = (await counters())[`recognitionLed.refused.${why}`] ?? 0;
      for (const text of texts) {
        if ('silent' in extra) await services.tai!.native.supervisor.invoke('voice', 'voice', 'simulate', { text, ...extra }, { deadlineMs: 2000 });
        else assert.equal((await bridge.post('/tai/speech/command', { cmd: 'simulate', text, ...extra })).ok, true);
      }
      assert.equal((await counters())[`recognitionLed.refused.${why}`], before + texts.length, 'each was refused for this reason');
      await s.said;
      await until(() => s.reply().delivery === 'heard', 'the whole reply was heard', 15000);
      assert.equal(s.reply().endedBy, undefined, 'never stopped');
      assert.deepEqual((s.reply().interruptions ?? []).map(m => m.kind), [], 'never paused');
      assert.deepEqual(words(s.reply().heardText), words(LONG));
      assert.deepEqual(userTurns(s.c), ['Tell me something long.'], 'nothing became something Ty said');
      await s.c.stop();
    });
  }
  await provesAsync({ claim: undefined as never, id: `v68813.s1.twin.${policy}.his_quiet_words_still_stop_her`, evidence: ['production-callsite', 'production-behavior'], sourceRef: `interruptionPolicy=${policy} → Voice twin simulate quiet, words that are not hers → bargeIn` }, async () => {
    const s = await session(policy);
    assert.equal((await bridge.post('/tai/speech/command', { cmd: 'simulate', text: 'wait what about drums', quiet: true })).ok, true);
    await until(() => s.reply().endedBy === 'barge-in', 'TAI stopped');
    await s.said.catch(() => undefined);
    await until(() => userTurns(s.c).includes('wait what about drums'), 'what Ty said became his turn');
    await s.c.stop();
  });
}

setNativeTransportForTests(null);
await services.tai?.native.shutdown(); services.shutdown(); await new Promise<void>(r => server.close(() => r()));
saveInterruptionPolicy('immediate');
finishEvidenceSuite('v6.8.8.13 session 1 A4 (fixture twin): a silent microphone and her own quiet words leave the reply playing under both settings; his quiet words stop it');
