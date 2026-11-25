// v6.8.8 Gate T corrective (Ty's Checkpoint P and M2+T check on 245a4f8c): "boss" is an address, never a title; her name
// is said as a word; a line spoken outside a conversation waits for her voice; source labels are not spoken; the tool's
// name is not quoted to Apple; what she says about Ty comes from what he told her; a reply LocAI did not use leaves the
// history Apple sees. (The hand-up gate on every Apple path is in v688-p1b-turns.ts, on the real hybrid brain.) $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { speakable, speechText, heardAsWritten } from '../../src/utils/tai/speakable';
import { SpeechSegments } from '../../src/utils/tai/speechSegments';
import { PERSONA_RECORD } from '../../src/utils/tai/personaRecord';
import { sayAloud, resetSayForTests } from '../../src/utils/tai/triggers/sayAloud';
import type { SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { TAI_PERSONA, personaFor } from '../../src/utils/tai/persona';
import { BRAIN_MANIFESTS } from '../../src/utils/tai/brains/manifests';
import { QWEN_OWNER_LABEL } from '../../src/utils/tai/qwenResponder';
import { WEB_INSTRUCTION } from '../../src/utils/tai/browser/webLookup';
import { OWNER_FRAME } from '../../src/utils/tai/memory/packer';
import { learnFromOwnerText } from '../../src/utils/tai/memory/learner';
import { ROUTER_INSTRUCTIONS } from '../../src/utils/tai/router/intents';
import { appleLightPrompt, scopeLine, NO_TOOLS_LINE, createAppleBrain, type AppleReplyRef } from '../../src/utils/tai/brains/appleBrain';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { resetTtsPrefsForTests } from '../../src/utils/tai/ttsPrefs';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

/* ── item 1: "boss" is how she addresses Ty, never a title ── */
proves({ claim: ['v688.t2.boss_is_an_address_not_a_title'], evidence: ['production-behavior'], id: 'v688.t2.instructions_labels_and_frames_name_ty', sourceRef: 'persona.ts identity; qwenResponder.ts QWEN_OWNER_LABEL; webLookup.ts WEB_INSTRUCTION; packer.ts OWNER_FRAME; learner.ts; router/intents.ts ROUTER_INSTRUCTIONS; appleBrain.ts appleLightPrompt; noticer.mjs, cloudPrompt.ts (source)' }, () => {
  // v6.8.8 close (F1): her name in a sentence of its own, Ty in the next (was "…voice of LocAI, Ty's private workspace. You
  // talk with Ty, and call him boss now and then."; Apple answered "who are you" with "I'm Ty.").
  assert.equal(TAI_PERSONA.identity, "You are TIA, LocAI's assistant, there for everything on this Mac, in its accounts and through the day. You talk with Ty, whose private workspace it is, and call him boss now and then.");   // v6.8.8.2 B10: his assistant across his Mac, accounts and day
  assert.equal(QWEN_OWNER_LABEL, 'Ty asks: '); assert.equal(OWNER_FRAME, 'Ty told you: ');
  assert.match(WEB_INSTRUCTION, /^Ty asked something/); assert.equal(learnFromOwnerText('Remember that my snare is a Ludwig.')!.text, 'Ty said: "my snare is a Ludwig"');
  // Gate A2 (A2-2, Ty 11-22): the routing decision names her "Tia" (her spoken name, a proper noun, from the persona record);
  // Ty stays Ty. Was "TIA", the abbreviation.
  assert.match(ROUTER_INSTRUCTIONS, /^You classify one message Ty said to Tia, LocAI's assistant\./);
  assert.ok(appleLightPrompt({}, 'Hi.').endsWith('Ty says: Hi.'));
  for (const text of [QWEN_OWNER_LABEL, OWNER_FRAME, WEB_INSTRUCTION, ROUTER_INSTRUCTIONS, NO_TOOLS_LINE, appleLightPrompt({}, 'Hi.')]) assert.doesNotMatch(text, /\bboss\b|\bowner\b/i);
  // The word reaches a model once: in the identity sentence, as an address.
  for (const brain of Object.values(BRAIN_MANIFESTS)) assert.equal((personaFor(brain, undefined, [], '').text.match(/\bboss\b/gi) ?? []).length, 1, brain.id);
  // Files whose lines are built at run time: no title left in their source strings.
  for (const f of ['scripts/tai-store/noticer.mjs', 'src/utils/tai/brains/cloudPrompt.ts', 'src/utils/tai/capabilities/capabilityList.ts', 'src/utils/tai/brains/appleBrain.ts', 'src/utils/tai/brains/hybridBrain.ts', 'src/utils/tai/memory/rollingSummary.ts'])
    assert.doesNotMatch(readFileSync(f, 'utf8'), /[Tt]he boss\b|\bBoss:|'Boss'|[Tt]he owner says|\bOwner: /, f);
});

/* ── item 2: her name is said as a word ── */
proves({ claim: ['v688.t2.her_name_is_said_as_a_word'], evidence: ['production-behavior'], id: 'v688.t2.speech_says_the_records_spoken_name', sourceRef: 'speakable.ts sayName ← personaRecord.ts spokenName; used by appleSpeechAdapter.ts speakSegment + prefetchNext, triggers/sayAloud.ts, scribe/scribeSession.ts say' }, () => {
  assert.equal(PERSONA_RECORD.spokenName, 'Tia');
  const s = speakable("I'm TIA. TIA's voice is on this Mac, in TAI Voice.");
  assert.equal(s.text, "I'm Tia. Tia's voice is on this Mac, in TAI Voice.", 'her name in its spoken form; the system’s name is a place and stays');
  assert.equal(s.original, "I'm TIA. TIA's voice is on this Mac, in TAI Voice.", 'the text keeps her name as written');
  assert.equal(s.changed, true); assert.equal(s.map.length, s.text.length + 1);
  assert.equal(heardAsWritten(s, "I'm Tia."), "I'm TIA.", 'what was heard is reported as written');
  assert.equal(speechText('TIAS, MARTIA and tia are other words.'), 'TIAS, MARTIA and tia are other words.', 'a whole word in her written form only');
  assert.equal(speechText('Ask TIA [W1] at example.com.'), 'Ask Tia.', 'together with the other cleaning');
  // Every spoken path hands the voice words that went through speakable.
  const adapter = readFileSync('src/utils/tai/appleSpeechAdapter.ts', 'utf8');
  assert.match(adapter, /cmd: 'ttsPrefetch'[^\n]*text: ahead,/, 'a sentence made ahead is made from the spoken words');
  assert.match(readFileSync('src/utils/tai/scribe/scribeSession.ts', 'utf8'), /cmd: 'speak'[^\n]*text: speechText\(text\)/);
});

/* ── item 7: source labels are kept in text and dropped from speech ── */
proves({ claim: ['v688.t2.source_labels_are_not_spoken'], evidence: ['production-behavior'], id: 'v688.t2.single_grouped_and_split_labels_leave_speech', sourceRef: 'speakable.ts MARKER, MARKER_HEAD, MARKER_TAIL; speechSegments.ts FIRST_BREAK' }, () => {
  assert.equal(speechText('GPT-5.5 came out in April [W6]. It is faster [W3][W1].'), 'GPT-5.5 came out in April. It is faster.');
  for (const group of ['[W6, W3]', '[W6,W3]', '[W1-W3]', '[W2 and W4]', '[W6; W3]', '[W12]'])
    assert.equal(speechText(`The newest is GPT-5.5 ${group}.`), 'The newest is GPT-5.5.', group);
  // A group cut in two by the reply's first natural break (after its comma): neither half is spoken.
  const pieces = new SpeechSegments(400, { firstBreakMinChars: 20 }).push('The newest model is GPT-5.5 [W6, W3] and it is faster. ');
  assert.equal(pieces.length >= 1 && pieces[0].endsWith('[W6,'), true, 'the first piece really ends inside the group');
  const said = [...pieces, ' W3] and it is faster.'].map(speechText);
  assert.equal(said[0], 'The newest model is GPT-5.5'); assert.doesNotMatch(said.join(' '), /W\d|\[|\]/);
  const s = speakable('It is faster [W6, W3].');
  assert.equal(s.original, 'It is faster [W6, W3].', 'the text keeps the labels'); assert.equal(heardAsWritten(s, s.text), s.original);
  assert.equal(speechText('Press W3 to walk, or see [Wiki].'), 'Press W3 to walk, or see [Wiki].', 'words that only look alike stay');
});

/* ── item 3: outside a conversation a line waits a bounded time for her voice; Apple only if it does not load ── */
type Posted = { path: string; body: Record<string, unknown> };
function voiceBridge(o: { warm: 'ok' | 'fails' | 'never' }): { bridge: SpeechBridge; posted: Posted[] } {
  const posted: Posted[] = []; let emit: (e: Record<string, unknown>) => void = () => {};
  const bridge: SpeechBridge = {
    get: async () => ({ ok: true, status: 200, body: { state: 'running', subscribed: false } }),
    post: async (path, body) => {
      posted.push({ path, body: (body ?? {}) as Record<string, unknown> });
      if (path === '/tai/pocket/warm') { if (o.warm === 'never') return new Promise(() => {}); return o.warm === 'ok' ? { ok: true, status: 200, body: { ok: true } } : { ok: false, status: 500, body: { reason: 'no model' } }; }
      if (path === '/tai/speech/command' && (body as { cmd?: string }).cmd?.startsWith('speak')) { const b = body as { utteranceId: string; text: string }; setTimeout(() => emit({ type: 'ttsEnded', utteranceId: b.utteranceId, completed: true, heardText: b.text }), 5); }
      return { ok: true, status: 200, body: {} };
    },
    events: (onEvent, signal) => new Promise<void>(resolve => { emit = onEvent as never; signal.addEventListener('abort', () => resolve(), { once: true }); }),
  };
  return { bridge, posted };
}
await provesAsync({ claim: ['v688.t2.a_line_outside_a_conversation_waits_for_her_voice'], evidence: ['production-behavior'], id: 'v688.t2.her_voice_is_loaded_first_and_apple_speaks_only_if_it_does_not', sourceRef: 'triggers/sayAloud.ts warmFirst + warmOrAppleMs; TaiAppHost.tsx sayInHerVoice (HER_VOICE_WAIT_MS, the Today note); standing/live.ts speaksUpAboutJob' }, async () => {
  resetTtsPrefsForTests();
  try {
    const voiceId = () => 'pocket:alba', speak = (p: Posted[]) => p.find(x => x.path === '/tai/speech/command' && String(x.body.cmd).startsWith('speak'))!;
    // Her voice loads: the line is asked for only after it has, in her voice.
    resetSayForTests(); const a = voiceBridge({ warm: 'ok' });
    const ra = await sayAloud('Note written.', { id: 'a', name: 'TIA' }, { bridge: a.bridge, voiceId, warmFirst: true, warmOrAppleMs: 200 });
    assert.equal(ra.outcome, 'spoken'); assert.equal(ra.fallback, undefined);
    assert.ok(a.posted.findIndex(x => x.path === '/tai/pocket/warm') < a.posted.indexOf(speak(a.posted)), 'her voice is loaded before the line is asked for');
    assert.equal(speak(a.posted).body.cmd, 'speakGenerated'); assert.equal(speak(a.posted).body.voiceId, 'pocket:alba');
    // It has not loaded within the wait: an Apple voice says it, and the result says why.
    resetSayForTests(); const b = voiceBridge({ warm: 'never' }), t0 = Date.now();
    const rb = await sayAloud('Note written.', { id: 'b', name: 'TIA' }, { bridge: b.bridge, voiceId, warmFirst: true, warmOrAppleMs: 60 });
    assert.equal(rb.outcome, 'spoken'); assert.equal(rb.fallback, 'voice-still-loading'); assert.ok(Date.now() - t0 >= 55 && Date.now() - t0 < 2000, 'the wait is bounded');
    assert.equal(speak(b.posted).body.cmd, 'speak'); assert.notEqual(speak(b.posted).body.voiceId, 'pocket:alba');
    // It cannot load: the same, with its own reason.
    resetSayForTests(); const c = voiceBridge({ warm: 'fails' });
    const rc = await sayAloud('Note written.', { id: 'c', name: 'TIA' }, { bridge: c.bridge, voiceId, warmFirst: true, warmOrAppleMs: 200 });
    assert.equal(rc.outcome, 'spoken'); assert.equal(rc.fallback, 'voice-did-not-load'); assert.equal(speak(c.posted).body.cmd, 'speak');
    // A voice audition is unchanged: no wait given, a voice that cannot load is not spoken by another.
    resetSayForTests(); const d = voiceBridge({ warm: 'fails' });
    const rd = await sayAloud('Hey.', { id: 'd', name: 'TIA' }, { bridge: d.bridge, voiceId, warmFirst: true });
    assert.equal(rd.outcome, 'unavailable'); assert.equal(rd.voiceFailed, true); assert.equal(speak(d.posted), undefined);
  } finally { resetTtsPrefsForTests(); resetSayForTests(); }
  // The host says every line outside a conversation this way, and Today's note names the reason.
  const host = readFileSync('src/components/TaiAppHost.tsx', 'utf8');
  assert.match(host, /sayAloud\(text, o, \{ voiceId, warmFirst: true, warmOrAppleMs: HER_VOICE_WAIT_MS \}\)/);
  assert.match(host, /'voice-still-loading': `TIA’s voice had not loaded after/);
});

/* ── item 5: the tool's name and "check" are not quoted to Apple ── */
proves({ claim: ['v688.t2.no_tool_name_is_quoted_to_apple'], evidence: ['production-behavior'], id: 'v688.t2.the_calendar_line_names_no_tool', sourceRef: 'appleBrain.ts scopeLine, NO_TOOLS_LINE' }, () => {
  assert.equal(scopeLine('calendar', true, true), "Read Ty's calendar now to answer this; what earlier turns said about it may be out of date.\n\n");
  assert.doesNotMatch(scopeLine('calendar', true, true) + scopeLine(undefined, true, false) + scopeLine('none', true, true), /calendar_read|_read\b|\bcheck/i);
  assert.match(NO_TOOLS_LINE, /do not offer to read Ty's calendar, reminders or other data unless Ty asks for it\./);
});

/* ── item 6a: what she says about Ty comes from what he told her ── */
proves({ claim: ['v688.t2.she_does_not_guess_about_ty'], evidence: ['production-behavior'], id: 'v688.t2.both_personas_say_where_facts_about_ty_come_from', sourceRef: 'persona.ts truthfulness (Qwen, cloud, realtime); capabilities/personaFacts.ts lc.truth (Apple)' }, () => {
  assert.match(TAI_PERSONA.truthfulness, /Say things about Ty only from what he told you: memory, this conversation, your note\. If those don't answer, say you don't know, or ask him\./);
  assert.match(readFileSync('src/utils/tai/capabilities/personaFacts.ts', 'utf8'), /Say things about Ty only from what he told you; if that does not answer, say you don’t know or ask him\./);
});

/* ── item 4 (the history half): a reply LocAI did not use is named to LocAI Senses and the turn is caught up as text ── */
await provesAsync({ claim: ['v688.t2.unused_replies_leave_apples_history'], evidence: ['production-behavior'], id: 'v688.t2.discard_names_the_reply_and_restores_the_catch_up', sourceRef: 'appleBrain.ts respond (replyKey), lastReplyRef, discardReply → appleModel.discard; AppleModelModule.swift discard + AppleTurnProfiles.swift appleUsedHistory (source); fixture-broker.mjs twin' }, async () => {
  const sent: Array<{ op: string; args: Record<string, any> }> = [];
  const invoke = (async (_app: string, _module: string, op: string, args: Record<string, any>, o?: { onChunk?: (c: unknown) => void }) => {
    sent.push({ op, args });
    if (op === 'availability') return { result: { state: 'available', detail: '', osBuild: 'test' }, receipt: {} };
    if (op === 'open') return { result: { guardrails: 'default', profiles: 'native', workingProfile: 'turn-profiles' }, receipt: {} };
    if (op === 'respond') { const text = `reply to ${String(args.prompt).split('Ty says: ').pop()}`; o?.onChunk?.({ delta: text }); return { result: { text, ttftMs: 1, totalMs: 2, chars: text.length, estTokens: 1, prewarmed: false, turn: sent.filter(s => s.op === 'respond').length, compacted: false, overflowEvents: 0, profiles: true, profile: args.profile }, receipt: { resultClass: 'ok', osBuild: 'test' } }; }
    if (op === 'countTokens') return { result: { counts: (args.texts as string[]).map(t => Math.ceil(t.length / 4)) }, receipt: {} };
    return { result: {}, receipt: {} };
  }) as never;
  const brain = createAppleBrain({ invoke, tools: false, sessionPrefix: 'tcorr' });
  await brain.prepare!(new AbortController().signal);
  const turn = (id: string, text: string): TaiTurnV1 => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: 1, updatedAt: 1, revisions: 0 });
  const said = (id: string, text: string) => ({ id, role: 'assistant', generatedText: text, heardText: text, delivery: 'heard' }) as never as TaiTurnV1;
  const history: TaiTurnV1[] = [];
  const ask = async (id: string, text: string) => { history.push(turn(id, text)); return brain.respond(text, { turnIndex: history.length, history: [...history], currentTurnId: id, sessionId: 's', light: true } as never); };
  await ask('u1', 'What is my snare?');
  const first = brain.lastReplyRef!() as AppleReplyRef;
  const respond1 = sent.filter(s => s.op === 'respond')[0];
  assert.ok(typeof respond1.args.replyKey === 'string' && respond1.args.replyKey.length > 0, 'each reply is named to LocAI Senses');
  assert.equal(first.key, respond1.args.replyKey); assert.equal(first.sessionId, respond1.args.sessionId);
  // LocAI did not use it (a hand-up word, say): Qwen answered that turn instead.
  brain.discardReply!(first); brain.discardReply!(first);
  await new Promise(r => setTimeout(r, 5));
  const discards = sent.filter(s => s.op === 'discard');
  assert.equal(discards.length, 1, 'once'); assert.deepEqual(discards[0].args, { sessionId: first.sessionId, replyKey: first.key });
  history.push(said('a1', 'Qwen says it is a Ludwig.'));
  await ask('u2', 'thanks');
  const p2 = String(sent.filter(s => s.op === 'respond')[1].args.prompt);
  // v6.8.8 close (F14): the catch-up says Ty's lines as "Ty said:" and hers as "You replied:" (was "Ty:" and "TIA:", a script
  // Apple went on with under her name: run c's reply began "TIA:").
  assert.match(p2, /Ty said: What is my snare\?\nYou replied: Qwen says it is a Ludwig\./, 'the turn is one Apple did not answer: it is caught up on it, with the answer Ty was given');
  assert.notEqual(sent.filter(s => s.op === 'respond')[1].args.replyKey, first.key);
  // A reply that is kept is not offered back as a turn it did not answer.
  history.push(said('a2', 'reply to thanks'));
  await ask('u3', 'and my kick?');
  assert.doesNotMatch(String(sent.filter(s => s.op === 'respond')[2].args.prompt), /You replied: reply to thanks/);
  await brain.close?.();
  // The native side and its Linux twin carry the same verb.
  const swift = readFileSync('scripts/tai-native/Senses/AppleModelModule.swift', 'utf8'), profiles = readFileSync('scripts/tai-native/Senses/AppleTurnProfiles.swift', 'utf8');
  assert.match(swift, /case "discard":/); assert.match(swift, /"toolResult", "discard", "countTokens"/); assert.match(swift, /if cls == "cancelled" \{ conv\.profileState\?\.leaveOut\(entriesAdded\(\)\) \}/);
  assert.match(profiles, /history\.filter \{ !state\.isLeftOut\(\$0\.id\) \}/); assert.equal((profiles.match(/\.historyTransform \{/g) ?? []).length, 2, 'both profiles leave unused replies out');
  assert.match(profiles, /^import Foundation\nimport FoundationModels$/m, 'the Swift file keeps its imports');
  assert.match(readFileSync('scripts/tai-native/fixture-broker.mjs', 'utf8'), /call\.op === 'discard'/);
});

finishEvidenceSuite('v6.8.8 Gate T corrective — Ty is named, her name is said as a word, her own voice outside a conversation, labels kept out of speech, nothing guessed about Ty, unused Apple replies left out · stand-in LocAI Voice and LocAI Senses');
