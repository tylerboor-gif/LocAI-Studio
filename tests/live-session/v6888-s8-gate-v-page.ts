// v6.8.8.8 session 8, Gate V (Track 2), the page's side: V5 (the words the recognizer should expect go with the capture start:
// vocabularyNow, the launcher's bounded pass-through) and V6.3 (a final LocAI Voice says began after her sound keeps its words
// whole; the echo judge's trim of her words at its front applies only to a turn that began in her sound, or one LocAI Voice
// did not say anything about). The adapter runs against a scripted LocAI Voice helper; no microphone, recognizer or Mac is claimed.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createAppleSpeechAdapter, vocabularyNow, CONTINUATION_MS, type HelperEvent, type SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { recordShortcutListing, resetShortcutPrefsForTests, setShortcutApproval } from '../../src/utils/tai/shortcutPrefs';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import type { TaiResponder } from '../../src/utils/tai/responder';
import type { TaiAssistantTurnV1, TaiUserTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

/* ── V5: vocabularyNow (s9, rule 19: its shape grew: playlists, artists, albums from his Music library's top names, and loaded) ── */
/** s9A (E4, rule 19): the vocabulary now carries `leftOut` (the filters' counts, whole numbers, no names); its own proof is in v6888-s9a-gate-e.ts. */
const sansLeftOut = (v: object) => { const { leftOut, ...rest } = v as { leftOut?: Record<string, unknown> }; assert.ok(leftOut && Object.values(leftOut).every(Number.isInteger), 'leftOut: whole numbers only'); return rest; };
const noMusic = () => ({ playlists: [] as string[], artists: [] as string[], albums: [] as string[] });
proves({ claim: undefined as never, id: 'v6888.s8.v5.vocabulary_now_names_kept_blanks_dropped_at_most_30_and_no_music_names_when_none_were_read', evidence: ['production-behavior'], sourceRef: 'appleSpeechAdapter.ts vocabularyNow' }, () => {
  assert.deepEqual(sansLeftOut(vocabularyNow(() => [{ name: 'Morning brief' }, { name: '   ' }, { name: '' }, { name: 'Lights out' }], noMusic, () => true)), { shortcuts: ['Morning brief', 'Lights out'], playlists: [], artists: [], albums: [], loaded: true });
  const many = Array.from({ length: 45 }, (_, i) => ({ name: `Shortcut ${i}` }));
  const v = vocabularyNow(() => many, noMusic, () => false);
  assert.equal(v.shortcuts.length, 30); assert.equal(v.shortcuts[29], 'Shortcut 29'); assert.deepEqual([v.playlists, v.artists, v.albums, v.loaded], [[], [], [], false]);
  assert.deepEqual(sansLeftOut(vocabularyNow(() => [], noMusic, () => true)), { shortcuts: [], playlists: [], artists: [], albums: [], loaded: true });
  assert.deepEqual(vocabularyNow(() => { throw new Error('prefs unreadable'); }, noMusic, () => true).shortcuts, [], 'a throwing reader gives no shortcuts');
  assert.deepEqual(vocabularyNow(() => [], () => { throw new Error('library unreadable'); }, () => true).artists, [], 'a throwing music reader gives no names');
});

/* ── V5: the launcher's bound. VERBS is not exported, so the clause is read as text. ── */
proves({ claim: undefined as never, id: 'v6888.s8.v5.launcher_start_bounds_the_vocabulary', evidence: ['production-callsite'], sourceRef: 'scripts/locai-tai-services.mjs VERBS.start vocabulary clause (text read: VERBS is not exported)' }, () => {
  const src = readFileSync('scripts/locai-tai-services.mjs', 'utf8');
  const line = src.split('\n').find(l => l.includes('c.vocabulary') && l.includes('Object.fromEntries'));
  assert.ok(line, 'the start verb has a vocabulary clause');
  assert.ok(line!.includes("typeof c.vocabulary === 'object'"), 'only an object');
  assert.ok(line!.includes("typeof s === 'string' && s.trim()"), 'strings only, non-blank');
  assert.ok(line!.includes("[['shortcuts', 30], ['playlists', 20], ['artists', 40], ['albums', 20]]"), 'at most 30 shortcuts, 20 playlists, 40 artists, 20 albums');
  assert.ok(line!.includes('s.slice(0, 60)'), 'each at most 60 characters');
  assert.ok(line!.includes("typeof c.vocabulary.loaded === 'boolean'"), 'loaded only when a boolean');
});

/* ── the adapter against a scripted LocAI Voice ── */
const REPLY_WORDS = "Exactly! It's a fascinating adaptation for their aquatic lifestyle.";
const ASK = "It's a fascinating adaptation for their aquatic lifestyle.  Why is the sky blue?  Keep it short.";
const HIS = 'Why is the sky blue? Keep it short.';
let push: (e: HelperEvent) => void = () => {};
const commands: Array<Record<string, unknown>> = [];
let micAt = 1_763_837_520_000, startAt = 0, endAt = 0, skew = 0;
const playing = new Set<string>();
const bridge: SpeechBridge = {
  get: async () => ({ ok: true, status: 200, body: { running: true, ready: true } }),
  post: async (path, body) => {
    const b = (body ?? {}) as Record<string, unknown>;
    if (path === '/tai/speech/command') {
      commands.push(b);
      if (b.cmd === 'hello') setTimeout(() => push({ type: 'ready', transcriberAvailable: true, fixture: true }), 1);
      if (b.cmd === 'start') setTimeout(() => push({ type: 'micStarted', at: micAt }), 1);
      if (b.cmd === 'speak') {
        const id = String(b.utteranceId); playing.add(id);
        setTimeout(() => { push({ type: 'ttsStarted', utteranceId: id, at: micAt + startAt }); skew += CONTINUATION_MS + 100; }, 1);
        setTimeout(() => { if (playing.delete(id)) push({ type: 'ttsEnded', utteranceId: id, completed: true, heardText: String(b.text), heardMs: 5, at: micAt + endAt }); }, 3);
      }
    }
    return { ok: true, status: 200, body: { ok: true, running: true } };
  },
  events: async (onEvent, signal) => { push = onEvent; await new Promise<void>(r => signal.addEventListener('abort', () => r(), { once: true })); },
};
const asked: string[] = []; const answers: string[] = [];
const responder: TaiResponder = { source: 'fixture', label: 'scripted', async respond(text) { asked.push(text); return answers.length ? answers.shift()! : 'Okay.'; } };
const records: Array<Record<string, unknown>> = [];
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const until = async (f: () => boolean, label: string, ms = 3000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await sleep(5); } };
const timing = { closedOn: 'final' as const, partialTurnDelayMs: 1600, finalTurnDelayMs: 900, appliedRevision: 1, pending: false };
const users = (c: TaiSessionController) => c.getSnapshot().turns.filter(t => t.role === 'user') as TaiUserTurnV1[];
const replies = (c: TaiSessionController) => c.getSnapshot().turns.filter(t => t.role === 'assistant') as TaiAssistantTurnV1[];
async function session() {
  commands.length = 0; asked.length = 0; records.length = 0; playing.clear(); skew = 0; answers.length = 0;
  const c = new TaiSessionController({ adapters: { 'apple-local': () => createAppleSpeechAdapter({ bridge, responder, now: () => Date.now() + skew, recordDecision: d => records.push(d), speechTimeoutMs: 3000 }) } });
  await c.start('apple-local'); await sleep(10);
  return c;
}
/** She says REPLY_WORDS (her sound 32,000 to 36,000 on LocAI Voice's clock), then his final begins with her words. */
async function runCase(inHer: boolean | undefined, audio: [number, number]) {
  const c = await session();
  startAt = 32_000; endAt = 36_000; answers.push(REPLY_WORDS);
  push({ type: 'final', turnId: 'apple-u8', text: 'Is that unusual?', provisional: false, timing, audioMs: [31_000, 31_700] });
  await until(() => replies(c).length === 1 && replies(c)[0]!.delivery === 'heard', 'she answered');
  skew += 800; answers.push('Sunlight scatters.');
  push({ type: 'final', turnId: 'apple-u9', text: ASK, provisional: false, timing, audioMs: audio, ...(inHer === undefined ? {} : { startInHerSound: inHer }) });
  await until(() => asked.length === 2, 'u9 answered');
  const out = { asked: asked[1], shown: users(c).find(u => u.id === 'apple-u9')?.text, records: [...records], commands: [...commands] };
  await c.stop();
  return out;
}

await provesAsync({ claim: undefined as never, id: 'v6888.s8.v5.the_start_command_carries_the_vocabulary', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.ts start → command({ cmd: start, vocabulary: vocabularyNow() })' }, async () => {
  resetShortcutPrefsForTests();
  recordShortcutListing(['Morning brief', 'Lights out'], false, 1);
  setShortcutApproval('Morning brief', 'ask', 2); setShortcutApproval('Lights out', 'ask', 2);
  const c = await session();
  const start = commands.find(x => x.cmd === 'start');
  assert.ok(start, 'a start command was sent');
  // s9 (rule 19): no Music library is read in this test, so the start carries his shortcuts and no music names; `loaded` is the page's
  // own flag (no Mac-side preferences are attached here).
  assert.deepEqual(sansLeftOut(start!.vocabulary as object), { shortcuts: ['Morning brief', 'Lights out'], playlists: [], artists: [], albums: [], loaded: false });
  await c.stop();
  resetShortcutPrefsForTests();
});

await provesAsync({ claim: undefined as never, id: 'v6888.s8.v6_3.a_final_that_began_after_her_sound_keeps_her_words_whole', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.ts onFinal (judged trim && e.startInHerSound !== false), respond (turn.startInHerSound !== false)' }, async () => {
  const r = await runCase(false, [35_100, 61_590]);
  assert.equal(r.shown, ASK, 'user.final text whole, her words at its front kept');
  assert.equal(r.asked, ASK, 'and answered whole');
  assert.ok(!r.records.some(x => x.kind === 'echo-trimmed'), `no echo-trimmed record: ${JSON.stringify(r.records)}`);
});

await provesAsync({ claim: undefined as never, id: 'v6888.s8.v6_3.the_same_final_in_her_sound_or_unsaid_is_trimmed_as_before', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.ts onFinal (startInHerSound true or absent) → noteTrim' }, async () => {
  for (const inHer of [true, undefined]) {
    const r = await runCase(inHer, [35_100, 61_590]);
    assert.equal(r.shown, HIS, `startInHerSound ${inHer}: his part only`);
    assert.equal(r.asked, HIS);
    const t = r.records.filter(x => x.kind === 'echo-trimmed');
    assert.equal(t.length, 1, `startInHerSound ${inHer}: one echo-trimmed record`);
    assert.deepEqual([t[0]!.removedWords, t[0]!.keptWords, t[0]!.closedOn], [8, 8, 'final']);
  }
});

finishEvidenceSuite('v6.8.8.8 session 8 Gate V (the page): the recognizer vocabulary on the capture start and its launcher bound (V5); a turn that began after her sound keeps her words at its front (V6.3)');
