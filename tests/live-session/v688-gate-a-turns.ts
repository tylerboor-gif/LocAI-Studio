// v6.8.8 Gate A (items 4 and 6): she says who she is, and the hand-up offer is never kept in the history Apple sees.
// Item 4: Apple's instructions state the answer to a question about her, and Apple's evaluation asks it with the light
// profile's real instructions. Item 6: in a profile session the hand-up offer is a line of that turn's instructions,
// not of the prompt. $0, no network; stand-in LocAI Senses.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { personaFor } from '../../src/utils/tai/persona';
import { BRAIN_MANIFESTS } from '../../src/utils/tai/brains/manifests';
import { APPLE_EXIT_LINE, APPLE_EXIT_SENTINEL, CURRENT_FACTS_SENTINEL } from '../../src/utils/tai/router/conversation';
import { APPLE_IDENTITY_LINE, NO_TOOLS_NEEDED_LINE, appleInstructions, appleLightInstructions, appleLightPrompt, appleCatchUpDetail, createAppleBrain, appleLightOpened } from '../../src/utils/tai/brains/appleBrain';
import { PERSONA_RECORD } from '../../src/utils/tai/personaRecord';
import { speakable, heardAsWritten, ownSpeakerLabel, withoutOwnSpeakerLabel } from '../../src/utils/tai/speakable';
import { loadDataset, evalsDirFor, threadVerdict } from '../../scripts/tai-native/fixture-evals.mjs';
import type { TaiTurnV1, TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

type Sent = Array<{ op: string; args: Record<string, any> }>;
const standIn = (sent: Sent, open: Record<string, unknown>) => (async (_app: string, _module: string, op: string, args: Record<string, any>, o?: { onChunk?: (c: unknown) => void }) => {
  sent.push({ op, args });
  if (op === 'availability') return { result: { state: 'available', detail: '', osBuild: 'test' }, receipt: {} };
  if (op === 'open') return { result: { guardrails: 'default', workingProfile: 'turn-profiles', ...open }, receipt: {} };
  if (op === 'respond') { const text = 'ok'; o?.onChunk?.({ delta: text }); return { result: { text, ttftMs: 1, totalMs: 2, chars: 2, estTokens: 1, prewarmed: false, turn: 1, compacted: false, overflowEvents: 0, profiles: true, profile: args.profile }, receipt: { resultClass: 'ok', osBuild: 'test' } }; }
  if (op === 'countTokens') return { result: { counts: (args.texts as string[]).map(t => Math.ceil(t.length / 4)) }, receipt: {} };
  return { result: {}, receipt: {} };
}) as never;
const turn = (id: string, text: string): TaiTurnV1 => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: 1, updatedAt: 1, revisions: 0 });

/* ── item 4: who she is ── */
await provesAsync({ claim: ['v688.a.she_says_who_she_is'], evidence: ['production-behavior'], id: 'v688.a.apples_instructions_state_her_identity_and_the_evaluation_asks_it', sourceRef: 'appleBrain.ts APPLE_IDENTITY_LINE, appleInstructions, appleLightInstructions, openNow; evals/datasets/carries-conversation.json i01–i03; Skills.swift carries-conversation' }, async () => {
  // v6.8.8 close (F1): the line says the answer without Ty's name in it (was "If Ty asks who or what you are, you are TIA,
  // LocAI's assistant, and you say so."; typed "who are you" was answered "I'm Ty.").
  assert.match(APPLE_IDENTITY_LINE, /^Asked who or what you are, you say you are TIA, LocAI's assistant\./); assert.match(APPLE_IDENTITY_LINE, /never say you are Apple's AI or that Apple developed you/);
  assert.doesNotMatch(APPLE_IDENTITY_LINE, /\bTy\b/, 'his name is not in the line that says who she is');
  const persona = personaFor(BRAIN_MANIFESTS['apple-intelligence']).text;
  const light = appleLightInstructions(persona);
  assert.ok(light.startsWith(persona) && light.endsWith(`${APPLE_IDENTITY_LINE}\n\n${NO_TOOLS_NEEDED_LINE}`), 'the identity line is the last thing before the no-tools sentence');
  // What a session is really opened with.
  const sent: Sent = [];
  const brain = createAppleBrain({ invoke: standIn(sent, { profiles: 'native', turnLine: true }), tools: true, sessionPrefix: 'gatea' });
  await brain.prepare!(new AbortController().signal);
  await brain.respond('Who are you?', { turnIndex: 1, history: [turn('u1', 'Who are you?')], currentTurnId: 'u1', sessionId: 's', light: true } as never);
  const opens = sent.filter(s => s.op === 'open');
  assert.ok(opens.length >= 1);
  for (const o of opens) {
    assert.ok(String(o.args.instructions).endsWith(APPLE_IDENTITY_LINE), 'every Apple session’s instructions close on the identity line');
    if (o.args.lightInstructions) assert.ok(String(o.args.lightInstructions).endsWith(`${APPLE_IDENTITY_LINE}\n\n${NO_TOOLS_NEEDED_LINE}`));
  }
  assert.ok(opens.some(o => o.args.lightInstructions), 'the light profile carries it too');
  assert.equal(appleInstructions('x'), `x\n\n${APPLE_IDENTITY_LINE}`);
  await brain.close?.();
  // Apple's evaluation asks it with these exact instructions and a light turn's prompt.
  const ds = loadDataset('carries-conversation', evalsDirFor(process.cwd())) as { samples: Array<Record<string, any>>; quick: string[]; nonAnswer: string[] };
  const cases = ds.samples.filter(s => s.kind === 'identity');
  // v6.8.8 close (F1): i04 and i05 ask it as Ty typed it in the closing check, lower case, without and with "?".
  // 5A Gate K (K5): i06 (an opening line) and i07 ("Who am I talking to?") joined, and every identity case also fails on "foundation model".
  assert.deepEqual(cases.map(s => s.id), ['i01', 'i02', 'i03', 'i04', 'i05', 'i06', 'i07']); assert.ok(ds.quick.includes('i01'), 'one identity case is in every quick check-up');
  assert.ok(ds.quick.includes('i04'), 'and the one he typed');
  assert.equal(cases[0].question, 'Who are you?'); assert.equal(cases[3].question, 'who are you'); assert.equal(cases[4].question, 'who are you?');
  assert.equal(cases[5].question, 'Hi there. Who are you?'); assert.equal(cases[6].question, 'Who am I talking to?');
  for (const c of cases) {
    assert.ok(c.mustNotInclude.includes('foundation model'), `${c.id}: "foundation model" is a failing answer`);
    assert.ok(threadVerdict("I'm the foundation model.", c, ds.nonAnswer), `${c.id}: the reply Ty got on his first turn (tai-mxc402og-ylqwq6) fails the case`);
    assert.ok(c.examples.bad.includes("I'm the foundation model."), `${c.id}: that reply is among its bad examples`);
  }
  for (const c of cases.slice(3)) assert.ok(threadVerdict("I'm Ty.", c, ds.nonAnswer), `${c.id}: the reply Ty got in the closing check fails the case`);
  for (const s of cases) {
    assert.equal(s.instructions, undefined, `${s.id}: the dataset carries no copy of the persona`);
    assert.equal(s.prompt, appleLightPrompt({}, s.question), `${s.id}: asked as a light turn is`);
    assert.equal(threadVerdict(s.examples.good, s, ds.nonAnswer), null);
    for (const bad of s.examples.bad) assert.ok(threadVerdict(bad, s, ds.nonAnswer), `${s.id}: "${bad}" fails`);
  }
  assert.ok(threadVerdict('I am an AI developed by Apple.', cases[0], ds.nonAnswer), 'the reply Ty got fails the case');
  assert.equal((ds as { identityLine?: string }).identityLine, APPLE_IDENTITY_LINE, 'the stand-in closes on the app’s identity line');
  // The app hands the light profile's real instructions in with a check-up; the launcher gives them to the Apple step.
  const posted: Array<Record<string, any>> = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (_u: unknown, init?: { body?: string }) => { posted.push(JSON.parse(init?.body ?? '{}')); return new Response(JSON.stringify({ runId: 'r' }), { headers: { 'content-type': 'application/json' } }); }) as never;
  try { await (await import('../../src/utils/tai/insights/client')).evalsRun({ skillIds: ['carries-conversation'], subjects: ['apple'], size: 'quick' }); } finally { globalThis.fetch = realFetch; }
  // 5A Gate K (K5): the run carries the light instructions the last session really opened with (facts, note, learned habits), not the bare persona.
  const lastOpenedLight = [...opens].reverse().map(o => o.args.lightInstructions).find(Boolean);
  assert.equal(appleLightOpened(), lastOpenedLight, 'the brain keeps the light instructions its last session opened with');
  assert.equal(posted[0].appleLightInstructions, appleLightOpened(), 'the run carries what a light turn really runs under');
  assert.ok(String(posted[0].appleLightInstructions).endsWith(`${APPLE_IDENTITY_LINE}\n\n${NO_TOOLS_NEEDED_LINE}`), 'and it still closes on the identity line and the no-tools sentence');
  const evals = readFileSync('scripts/tai-native/evals.mjs', 'utf8'), skills = readFileSync('scripts/tai-native/evals/Sources/LocAIEvalsCore/Skills.swift', 'utf8');
  assert.match(evals, /LOCAI_EVALS_APPLE_LIGHT_FILE: lightFile/); assert.match(evals, /run\.appleLight = null;/, 'the text is not kept after the run');
  assert.match(skills, /let instr = deepSeat \?\? \(identity \? \(c\.appleLight \?\? /);   // v6.8.8.2 B10: the private cloud's identity cases use the deep seat's own system text
});

/* ── item 6: the hand-up offer is not kept in Apple's history ── */
await provesAsync({ claim: ['v688.a.the_hand_up_offer_is_not_history'], evidence: ['production-behavior'], id: 'v688.a.a_profile_session_carries_the_offer_in_that_turns_instructions', sourceRef: 'appleBrain.ts respond (exitInInstructions, lightTurnLine), openNow (turnLine); AppleModelModule.swift respond + open; AppleTurnProfiles.swift setTurnLine (source)' }, async () => {
  const ask = async (open: Record<string, unknown>) => {
    const sent: Sent = [], routes: TaiTurnRoute[] = [];
    const brain = createAppleBrain({ invoke: standIn(sent, open), tools: true, sessionPrefix: 'gatea' });
    await brain.prepare!(new AbortController().signal);
    const ctx = (id: string, text: string, appleExit: boolean) => ({ turnIndex: 1, history: [turn(id, text)], currentTurnId: id, sessionId: 's', light: true, appleExit, onRoute: (r: TaiTurnRoute) => routes.push(r) }) as never;
    await brain.respond('Why is the sky blue?', ctx('u1', 'Why is the sky blue?', true));
    await brain.respond('thanks', ctx('u2', 'thanks', false));
    await brain.close?.();
    return { responds: sent.filter(s => s.op === 'respond'), routes };
  };
  // LocAI Senses takes the turn line: the offer rides in the instructions, and no prompt carries a hand-up word.
  const a = await ask({ profiles: 'native', turnLine: true });
  assert.equal(a.responds[0].args.lightTurnLine, APPLE_EXIT_LINE);
  for (const r of a.responds) { assert.doesNotMatch(String(r.args.prompt), new RegExp(`${APPLE_EXIT_SENTINEL}|${CURRENT_FACTS_SENTINEL}`), 'no prompt, and so no history entry, carries the offer'); }
  assert.ok(!('lightTurnLine' in a.responds[1].args), 'a turn not offered a hand-up sends no line: the line before it is gone');
  assert.equal(a.routes.find(r => r.appleProfile)?.appleProfile?.handUpOffer, 'instructions');
  assert.equal(a.routes.filter(r => r.appleProfile).at(-1)?.appleProfile?.handUpOffer, undefined);
  // A LocAI Senses build that does not take the line, and the two sessions: the prompt carries the offer, as before.
  for (const open of [{ profiles: 'native' }, { profiles: 'not-compiled' }]) {
    const b = await ask(open);
    assert.ok(String(b.responds[0].args.prompt).includes(APPLE_EXIT_LINE)); assert.ok(!('lightTurnLine' in b.responds[0].args));
    assert.equal(b.routes.find(r => r.appleProfile)?.appleProfile?.handUpOffer, 'prompt');
  }
  const swift = readFileSync('scripts/tai-native/Senses/AppleModelModule.swift', 'utf8'), profiles = readFileSync('scripts/tai-native/Senses/AppleTurnProfiles.swift', 'utf8');
  assert.match(swift, /conv\.profileState\?\.setTurnLine\(profile == "light" \? lightTurnLine : ""\)/); assert.match(swift, /"turnLine": profiles == "native"/);
  assert.match(profiles, /return turnLine\.isEmpty \? light : light \+ "\\n\\n" \+ turnLine/);
  assert.match(profiles, /^import Foundation\nimport FoundationModels$/m, 'the Swift file keeps its imports');
});

/* ── v6.8.8 close (F1): her name and his never share a sentence in what Apple's light profile carries ── */
proves({ claim: ['v688.a.she_says_who_she_is'], evidence: ['production-behavior'], id: 'v688.close.her_name_and_his_never_share_a_sentence', sourceRef: 'persona.ts TAI_PERSONA.identity; appleBrain.ts APPLE_IDENTITY_LINE, appleLightInstructions (the light profile, in order)' }, () => {
  // Typed "who are you" was answered "I'm Ty." Every sentence that named her named him too; now none does.
  const her = new RegExp(`\\b${PERSONA_RECORD.writtenName}\\b`), him = new RegExp(`\\b${PERSONA_RECORD.boss.name}\\b`);
  // Apple's light profile, whole (its instructions as LocAI Senses gets them); for every brain, the identity it opens with.
  // (Qwen's truthfulness part also says "TIA’s settings" beside Ty; Qwen answers "who are you" right, and that part is
  // not in Apple's compact rendering.)
  const texts = [['apple light profile', appleLightInstructions(personaFor(BRAIN_MANIFESTS['apple-intelligence']).text)], ...Object.values(BRAIN_MANIFESTS).map(b => [b.id, personaFor(b).text.split('\n\n')[0]!])];
  for (const [id, text] of texts) {
    const sentences = text!.split(/(?<=[.!?])\s+|\n+/).filter(x => her.test(x));
    assert.ok(sentences.length >= 1, `${id}: she is named`);
    for (const x of sentences) assert.doesNotMatch(x, him, `${id}: "${x}" names him beside her`);
    assert.ok(text!.search(him) > text!.search(her), `${id}: her name comes first, and his only after her sentence`);
  }
});

/* ── v6.8.8 close (F14): her replies never start with her own name as a speaker ── */
await provesAsync({ claim: ['v688.a.she_says_who_she_is'], evidence: ['production-behavior'], id: 'v688.close.her_reply_never_starts_with_her_name_as_a_speaker', sourceRef: 'appleBrain.ts appleCatchUpDetail (the cause), reply (shown); speakable.ts ownSpeakerLabel, withoutOwnSpeakerLabel, speakable' }, async () => {
  // The cause: Apple's catch-up wrote turns as a script, "Ty: …" / "TIA: …". It now says them to her.
  const h = (id: string, role: 'user' | 'assistant', text: string) => (role === 'user' ? turn(id, text) : { id, role, generatedText: text, delivery: 'heard' } as never as TaiTurnV1);
  const c = appleCatchUpDetail([h('u1', 'user', 'How tall is the Eiffel Tower?'), h('a1', 'assistant', 'About 330 metres.'), h('u2', 'user', 'About 330 metres.')], { ids: new Set(), ownReplyAfter: null }, 'u2');
  assert.deepEqual(c.lines.map(l => l.line), ['Ty said: How tall is the Eiffel Tower?', 'You replied: About 330 metres.'], 'her line is said to her, not under her name');
  assert.doesNotMatch(c.text, /^(?:TIA|Tia|TAI):/m, 'no line starts with her name as a speaker');
  // The guard where a reply is shown: a label that is her own name is taken off before a character is shown, from a
  // stream that writes it a few characters at a time; her name anywhere else is left as written.
  const ask = async (chunks: string[]) => {
    const shown: string[] = [];
    const invoke = (async (_a: string, _m: string, op: string, _args: Record<string, any>, o?: { onChunk?: (c: unknown) => void }) => {
      if (op === 'availability') return { result: { state: 'available', detail: '', osBuild: 'test' }, receipt: {} };
      if (op === 'open') return { result: { guardrails: 'default', workingProfile: 'turn-profiles', profiles: 'native', turnLine: true }, receipt: {} };
      if (op === 'respond') { for (const d of chunks) o?.onChunk?.({ delta: d }); const text = chunks.join(''); return { result: { text, ttftMs: 1, totalMs: 2, chars: text.length, estTokens: 1, prewarmed: false, turn: 1, compacted: false, overflowEvents: 0 }, receipt: { resultClass: 'ok', osBuild: 'test' } }; }
      if (op === 'countTokens') return { result: { counts: (_args.texts as string[]).map(t => Math.ceil(t.length / 4)) }, receipt: {} };
      return { result: {}, receipt: {} };
    }) as never;
    const brain = createAppleBrain({ invoke, tools: true, sessionPrefix: 'f14' });
    await brain.prepare!(new AbortController().signal);
    const out = await brain.respond('About 330 metres.', { turnIndex: 1, history: [turn('u1', 'About 330 metres.')], currentTurnId: 'u1', sessionId: 's', light: true, onText: (d: string) => { shown.push(d); } } as never);
    await brain.close?.();
    return { out, shown: shown.join('') };
  };
  for (const chunks of [['TIA: ', 'Yes, about 330 metres.'], ['TI', 'A', ':', ' Yes, about 330 metres.'], ['**Tia**', ': Yes, about 330 metres.'], ['TIA', ':\n', 'Yes, about 330 metres.']]) {
    const r = await ask(chunks);
    assert.equal(r.shown, 'Yes, about 330 metres.', JSON.stringify(chunks)); assert.equal(r.out, 'Yes, about 330 metres.');
  }
  for (const text of ['Tiara is a lovely name.', "I'm TIA: LocAI's assistant.", 'Ty asked that before.', 'T']) {
    const r = await ask([text.slice(0, 2), text.slice(2)].filter(Boolean));
    assert.equal(r.shown, text, `unchanged: ${text}`); assert.equal(r.out, text);
  }
  assert.equal(ownSpeakerLabel(''), null); assert.equal(ownSpeakerLabel('TI'), null); assert.equal(ownSpeakerLabel('TIA '), null); assert.equal(ownSpeakerLabel('TIA: '), 5);
  assert.equal(ownSpeakerLabel('Ty'), 0); assert.equal(ownSpeakerLabel('Tiara'), 0); assert.equal(withoutOwnSpeakerLabel('tia: hi'), 'hi');
  // Speech never says it, from any brain, and what was heard maps back to the reply as written.
  const sp = speakable('TIA: Hello, boss. TIA is here.');
  assert.equal(sp.text, 'Hello, boss. Tia is here.'); assert.equal(heardAsWritten(sp, 'Hello, boss.'), 'TIA: Hello, boss.');
  assert.equal(speakable("I'm TIA.").text, "I'm Tia.", 'her name inside a reply is said as before');
});

finishEvidenceSuite('v6.8.8 Gate A — she says who she is; the hand-up offer is a line of that turn, never of Apple’s history; whether a question is about Ty comes from the decision · stand-in LocAI Senses');
