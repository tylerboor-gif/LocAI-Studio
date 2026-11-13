// v6.8.7.3 D5 — TAI never speaks a web address. The words sent to LocAI Voice are cleaned deterministically; the transcript
// keeps what the model wrote, and "what you heard" maps the spoken words back onto the written ones. Production code: the
// cleaner (speakable.ts), the real Apple speech adapter with a recording LocAI Voice stand-in, the real session controller
// and reducer. Nothing here is evidence about audio on the owner's Mac.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { speakable, speechText, heardAsWritten } from '../../src/utils/tai/speakable';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { createAppleSpeechAdapter, type SpeechBridge, type HelperEvent } from '../../src/utils/tai/appleSpeechAdapter';
import { saveVoicePrefs } from '../../src/utils/tai/voicePrefs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6873.d5_no_spoken_addresses' } as const;

await provesAsync({ ...C, id: 'v6873.d5.addresses_stripped_from_speech', evidence: 'production-behavior', sourceRef: 'speakable.ts speakable / speechText' }, async () => {
  const cases: Array<[string, string]> = [
    ['More at https://example.com/a?b=1.', 'More.'],
    ['It opened on Tuesday [W1].', 'It opened on Tuesday.'],
    ['See [the report](https://news.example.com/x) for details.', 'See the report for details.'],
    ['Read it at www.bbc.co.uk/news, then rest.', 'Read it, then rest.'],
    ['The page (https://a.io/x) says hi.', 'The page says hi.'],
    ['Link: <https://x.org/y>.', 'Link.'],
    ['https://en.wikipedia.org/wiki/Foo_(bar) is long.', 'is long.'],
    ['Details are available at example.com.', 'Details are available.'],
    ['Try example.com/path/to?x=1 later.', 'Try later.'],
    ['Both http://a.com and ftp://files.b.org/x work.', 'Both and work.'],
    ['Check docs.python.org', 'Check'],
    ['Ask (see example.org) first!', 'Ask first!'],
  ];
  for (const [written, said] of cases) assert.equal(speechText(written), said, `"${written}" is said as "${said}"`);
  // not addresses: abbreviations, numbers, names, file-like words with no web ending, e-mail addresses, capitalised endings
  for (const keep of ['Use node.js and Next.js, e.g. version 3.5, says Dr. Smith.', 'i.e. at 9 a.m. on St. Patrick’s day', 'Mail ty@example.com please.', 'ASP.NET is fine.', 'The community.', 'Open README.md and main.py.', 'Vue.js 3.4.1 ships today.', 'U.S. law', 'It costs $3.50.']) {
    assert.equal(speechText(keep), keep, `"${keep}" is unchanged`);
    assert.equal(speakable(keep).changed, false);
  }
});

await provesAsync({ ...C, id: 'v6873.d5.heard_ranges_map_to_written_text', evidence: 'production-behavior', sourceRef: 'speakable.ts heardAsWritten' }, async () => {
  const written = 'It opened on Tuesday [W1]. More at https://example.com/a. Then the end.';
  const s = speakable(written);
  assert.equal(s.text, 'It opened on Tuesday. More. Then the end.');
  assert.equal(heardAsWritten(s, s.text), written, 'all heard: the sentence as written');
  assert.equal(heardAsWritten(s, 'It opened on Tuesday.'), 'It opened on Tuesday [W1].', 'heard up to the first full stop: the marker is inside it');
  assert.equal(heardAsWritten(s, 'It opened'), 'It opened');
  assert.equal(heardAsWritten(s, ''), '');
  const plain = speakable('Nothing to clean here.');
  assert.equal(heardAsWritten(plain, 'Nothing to'), 'Nothing to', 'nothing cleaned: what LocAI Voice reported, unchanged');
});

await provesAsync({ ...C, id: 'v6873.d5.adapter_speaks_clean_words_transcript_keeps_written', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'appleSpeechAdapter speakSegment → /tai/speech/command speak; ttsEnded heardText → heardAsWritten → reducer heardText' }, async () => {
  let receive: (e: HelperEvent) => void = () => {};
  const spoken: string[] = [];
  let cutAfter: number | null = null;
  const bridge: SpeechBridge = {
    async get() { return { ok: true, status: 200, body: {} }; },
    async events(cb, signal) { receive = e => { if (!signal.aborted) cb(e); }; },
    async post(_path, body: any) {
      if (body?.cmd === 'hello') receive({ type: 'ready', transcriberAvailable: true });
      if (body?.cmd === 'voices') receive({ type: 'voices', voices: [{ id: 'installed-a', label: 'A' }] });
      if (body?.cmd === 'speak') {
        spoken.push(body.text);
        const heard = cutAfter == null ? body.text : body.text.slice(0, cutAfter);
        receive({ type: 'ttsStarted', utteranceId: body.utteranceId, voiceId: body.voiceId });
        receive({ type: 'ttsEnded', utteranceId: body.utteranceId, heardText: heard, heardMs: 20, completed: cutAfter == null });
      }
      return { ok: true, status: 200, body: {} };
    },
  };
  const reply = 'The bridge opened on Tuesday [W1]. Details are at https://example.com/bridge.';
  const responder = { source: 'qwen-local' as const, streaming: true, async respond(_t: string, o: any) { o.onText(reply); return reply; } };
  saveVoicePrefs({ 'qwen-local': 'installed-a' });
  const c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', bridge, responder, speechTimeoutMs: 500 }) } });
  try {
    await c.start('qwen-local', { voiceId: 'installed-a' });
    assert.ok(!c.getSnapshot().error, String(c.getSnapshot().error?.reason));
    await c.say('When did the bridge open?');
    for (let i = 0; i < 100 && !c.getSnapshot().turns.some(t => t.role === 'assistant' && t.delivery === 'heard'); i++) await new Promise(r => setTimeout(r, 5));
    assert.ok(spoken.length >= 1);
    for (const s of spoken) { assert.doesNotMatch(s, /https?:|example\.com|\[W1\]/, `LocAI Voice was never asked to say an address: ${s}`); }
    assert.equal(spoken.join(''), 'The bridge opened on Tuesday. Details are.');
    const t = c.getSnapshot().turns.find(t => t.role === 'assistant')!;
    assert.ok(t.role === 'assistant');
    assert.equal(t.generatedText, reply, 'the transcript keeps what the model wrote');
    assert.equal(t.heardText, reply, 'everything was heard, so "what you heard" is the reply as written');
    // part of a sentence heard: the matching part of the written sentence, never an address that was not reached
    await c.stop(); spoken.length = 0; cutAfter = 12;
    await c.start('qwen-local', { voiceId: 'installed-a' });
    await c.say('Again?');
    for (let i = 0; i < 100 && !c.getSnapshot().turns.some(t => t.role === 'assistant' && t.heardText); i++) await new Promise(r => setTimeout(r, 5));
    const t2 = c.getSnapshot().turns.find(t => t.role === 'assistant')!;
    assert.ok(t2.role === 'assistant');
    assert.equal(t2.heardText.startsWith('The bridge o'), true);
    assert.doesNotMatch(t2.heardText, /example\.com/);
  } finally { await c.stop(); }
});

finishEvidenceSuite('v6873 speech never says a web address (deterministic; audio on the Mac not claimed)');
