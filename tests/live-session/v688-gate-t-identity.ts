// v6.8.8 Gate T, items 4 to 8: she is TIA and Ty is Ty in what the models are told; no "checked" in either persona;
// memory frames say Ty, stored ones are rewritten once, and the frame is still found by shape; the names recall never
// counts are set from the record; more acknowledgment lines; a job started from a settings button is never spoken; every
// matcher that hears her name takes it from the record (TIA as well as TAI). $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createServer } from 'node:http';
import { personaFor, TAI_PERSONA, HANDOVER_HEADER, QWEN_TURN_NOTE_HEADER } from '../../src/utils/tai/persona';
import { TAI_REQUIRED_BOUNDARIES } from '../../src/utils/tai/behaviorContract';
import { BRAIN_MANIFESTS } from '../../src/utils/tai/brains/manifests';
import { fullCapabilityFacts, compactCapabilityFacts } from '../../src/utils/tai/capabilities/personaFacts';
import { resolveTaiCapabilities, type ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests } from '../../src/utils/tai/shortcutPrefs';
import { resetInstructionOverridesForTests } from '../../src/utils/instructions/store';
import { PERSONA_RECORD, personaSelfNames } from '../../src/utils/tai/personaRecord';
import { ADDRESS_NAMES, addressedToTai, recognitionLed } from '../../scripts/tai-native/interruption-words.mjs';
import { learnFromOwnerText } from '../../src/utils/tai/memory/learner';
import { OWNER_FRAME } from '../../src/utils/tai/memory/packer';
import { memorySearch, setMemoryTransportForTests } from '../../src/utils/tai/memory/client';
import { QWEN_OWNER_LABEL } from '../../src/utils/tai/qwenResponder';
import { ACK_LINES, ALL_ACK_LINES, chooseAckLine } from '../../src/utils/tai/floor/acknowledgment';
import { BRIDGE_LINES } from '../../src/utils/tai/brains/cloudPrompt';
import { createJobQueue, type Job } from '../../src/utils/tai/jobs/queue';
import { deliverJob } from '../../src/utils/tai/jobs/conversation';
import { speaksUpAboutJob } from '../../src/utils/tai/standing/live';
import { scheduleHandoverNote } from '../../src/utils/tai/memory/handoverNote';
import { shortcutRequest } from '../../src/utils/tai/shortcutIntents';
import { navigationRequest } from '../../src/utils/tai/navIntent';
import { quitRequest } from '../../src/utils/tai/standing/macTurn';
import { scribeStartRequest } from '../../src/utils/tai/scribe/scribeIntent';
import { smallTalk } from '../../src/utils/tai/router/router';
import { createMemoryStore, memoryParts, wordSimilarity } from '../../scripts/tai-store/memory.mjs';
import { NOTICE_INSTRUCTIONS } from '../../scripts/tai-store/noticer.mjs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
resetShortcutPrefsForTests(); resetInstructionOverridesForTests();
const inputs = (): ResolverInputs => ({ asOf: 1, native: { apps: { senses: { state: 'ready', modules: [mod('calendar', { operations: ['upcoming', 'create', 'deleteCreated'], permission: { calendar: 'granted' } }), mod('spotlight', { operations: ['search'] }), mod('shortcuts', { operations: ['list', 'run'] }), mod('imageSource', { operations: ['look'] }), mod('language', { operations: ['entities'] })] } } },
  consent: { capabilities: [{ id: 'calendar-read', kind: 'standing', armed: true }, { id: 'spotlight', kind: 'standing', armed: true, scopes: ['/Users/o'] }] as never[] }, shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS },
  reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': true, 'TAI ChatGPT': true }, navigator: true });
const snap = resolveTaiCapabilities(inputs());
const personas = Object.values(BRAIN_MANIFESTS).map(brain => ({ brain, p: personaFor(brain, undefined, brain.persona === 'compact' ? compactCapabilityFacts(snap) : fullCapabilityFacts(snap), 'Likes short answers.') }));

proves({ claim: ['v688.t.she_is_tia_and_ty_is_the_boss'], id: 'v688.t.identity_and_boss_in_every_persona', evidence: ['production-behavior'], sourceRef: 'persona.ts TAI_PERSONA.identity + renderPersona, capabilities/personaFacts.ts, behaviorContract.ts, qwenResponder.ts QWEN_OWNER_LABEL' }, () => {
  // The identity sentence names her and Ty as the record does, and says how often "boss" is for.
  // v6.8.8 close (F1): her name has the first sentence to itself; Ty first appears in the second (the two shared one
  // sentence before, and Apple answered "who are you" with "I'm Ty."). Was "…voice of LocAI, Ty's private workspace." and
  // "You talk with Ty, and call him boss now and then."
  assert.ok(TAI_PERSONA.identity.startsWith(`You are ${PERSONA_RECORD.writtenName}, LocAI's assistant, there for everything on this Mac, in its accounts and through the day. You talk with ${PERSONA_RECORD.boss.name},`));   // v6.8.8.2 B10
  assert.doesNotMatch(TAI_PERSONA.identity.split('. ')[0]!, new RegExp(`\\b${PERSONA_RECORD.boss.name}\\b`), 'his name is not in her sentence');
  assert.match(TAI_PERSONA.identity, new RegExp(`You talk with ${PERSONA_RECORD.boss.name}, whose private workspace it is, and call him ${PERSONA_RECORD.boss.address} now and then\\.`));
  for (const { brain, p } of personas) {
    assert.ok(p.text.startsWith(TAI_PERSONA.identity), `${brain.id}: opens with the identity`);
    assert.doesNotMatch(p.text, /\bowner\b/i, `${brain.id}: never "the owner"`);
    // Gate T corrective (item 1): "boss" is how she addresses him, never a title. In what she is told he is Ty.
    assert.doesNotMatch(p.text, /\bthe boss\b|\bBoss(?:’|')s\b|\bBoss:/i, `${brain.id}: never "the boss"`);
    assert.match(p.text, /\bTy\b/, `${brain.id}: says Ty`);
    assert.equal((p.text.match(/\bboss\b/gi) ?? []).length, 1, `${brain.id}: the word appears once, in the identity sentence`);
    assert.doesNotMatch(p.text, /You are TAI\b/);
    // The shortcut names keep TAI. Ty's 11-22 ruling (v6.8.8 decision 6): the settings she is told about are TIA's settings.
    assert.doesNotMatch(p.text, /TIA Cloud|TIA Save to Notes/);
    assert.doesNotMatch(p.text, /TAI’s settings/, `${brain.id}: her settings read TIA`);
  }
  assert.match(TAI_REQUIRED_BOUNDARIES, /Ty’s style never authorizes/);
  assert.match(HANDOVER_HEADER, /^Your notes about Ty/); assert.ok(!/TIA|Tia/.test(HANDOVER_HEADER), 'v6.8.8.1 B4: her name is not in the line beside his'); assert.match(QWEN_TURN_NOTE_HEADER, /not Ty's words/);
  assert.equal(QWEN_OWNER_LABEL, 'Ty asks: ');
  assert.match(NOTICE_INSTRUCTIONS, /one thing Ty said to TIA/); assert.doesNotMatch(NOTICE_INSTRUCTIONS, /owner|TAI/);
});

proves({ claim: ['v688.t.no_checked_in_the_persona'], id: 'v688.t.neither_persona_says_checked', evidence: ['production-behavior'], sourceRef: 'persona.ts truthfulness + capabilities/personaFacts.ts lc.truth, rendered full and compact' }, () => {
  // Cause E again (Ty's tai-mwqvf338-iqttmd: "thanks" → "Checked: preheating a cast iron pan."): the word a rule restricts is
  // the word a small model repeats. Neither rendering carries it, in any brain.
  for (const { brain, p } of personas) assert.doesNotMatch(p.text, /checked/i, `${brain.id} (${brain.persona})`);
  assert.ok(personas.some(x => x.brain.persona === 'compact') && personas.some(x => x.brain.persona === 'full'));
  // The rule itself is still there, said without the word.
  const compact = compactCapabilityFacts(snap).find(f => f.id === 'lc.truth')!.sentence;
  assert.match(compact, /Only say LocAI looked at or did something when it did\./);
  assert.match(TAI_PERSONA.truthfulness, /Say an action ran only if LocAI reports it; else say so\./);
});

await provesAsync({ claim: ['v688.t.memory_frames_say_the_boss'], id: 'v688.t.frames_new_and_stored_and_found_by_shape', evidence: ['production-behavior'], sourceRef: 'memory/learner.ts, memory/packer.ts OWNER_FRAME, tai-store/memory.mjs migration + correct + memoryParts + STOP, memory/client.ts memorySearch{selfNames} → tai-store noteSelfNames' }, async () => {
  assert.equal(learnFromOwnerText('Remember that my snare is a Ludwig Black Beauty.')!.text, 'Ty said: "my snare is a Ludwig Black Beauty"');
  assert.equal(OWNER_FRAME, 'Ty told you: ');
  // M2b's frame-by-shape check finds the new frame and the old one.
  for (const frame of ['Ty said', 'The owner said', 'Ty corrected TIA', 'The owner corrected TAI'])
    assert.deepEqual(memoryParts({ source: 'tai-learned', text: `${frame}: "my snare is a Ludwig"` }), { own: 'my snare is a Ludwig', frame });
  // The frame's words never make two memories alike (the keyword and near-duplicate paths, which do not use the tagger).
  assert.equal(wordSimilarity('Ty said: "my snare is a Ludwig"', 'Ty said: "Genelec monitors in the studio"'), 0);

  // Stored memories framed the old way are rewritten once, when the store opens after this build.
  const dir = mkdtempSync(join(tmpdir(), 'locai-gate-t-memory-'));
  let store = createMemoryStore({ dir });
  const mk = (text: string, source = 'tai-learned') => store.put({ text, kind: 'fact', source, sourceRefs: [] }, { by: source === 'owner' ? 'owner' : 'tai' }).memory.id as string;
  const ids = { said: mk('The owner said: "my snare is a Ludwig Black Beauty"'), name: mk("The owner's name is Ty."), prefers: mk('The owner prefers short answers.'), corrected: mk('The owner corrected TAI: dinner is at seven'),
    // Gate T corrective (item 1): the frames Gate T wrote ("The boss …"), as Ty's store holds them today.
    bossSaid: mk('The boss said: "the hi-hat is a 14 inch"'), bossName: mk("The boss's name is Ty."), bossFixed: mk('The boss corrected TIA: lunch is at noon'), bossa: mk('The bossa nova record is on the shelf.'),
    mine: mk('The owner of the studio next door is Sam.', 'owner'), plain: mk('The ownership papers are in the blue folder.') };
  const path = store.path as string; store.close();
  // Put the store back to the version before the rewrite, as Ty's is today, and open it again.
  const db = new DatabaseSync(path), v = Number((db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version);
  db.exec(`PRAGMA user_version = ${v - 1}`); db.close();
  store = createMemoryStore({ dir });
  const text = (id: string) => store.get(id).text as string;
  assert.equal(text(ids.said), 'Ty said: "my snare is a Ludwig Black Beauty"');
  assert.equal(text(ids.name), "Ty's name is Ty."); assert.equal(text(ids.prefers), 'Ty prefers short answers.');
  assert.equal(text(ids.corrected), 'Ty corrected TIA: dinner is at seven');
  assert.equal(text(ids.bossSaid), 'Ty said: "the hi-hat is a 14 inch"'); assert.equal(text(ids.bossName), "Ty's name is Ty.");
  assert.equal(text(ids.bossFixed), 'Ty corrected TIA: lunch is at noon'); assert.equal(text(ids.bossa), 'The bossa nova record is on the shelf.', 'a word that only starts the same is untouched');
  assert.equal(text(ids.mine), 'The owner of the studio next door is Sam.', 'Ty’s own memory is his words: untouched');
  assert.equal(text(ids.plain), 'The ownership papers are in the blue folder.', 'only the frame is rewritten');
  // Opening again changes nothing more.
  store.close(); store = createMemoryStore({ dir }); assert.equal(text(ids.said), 'Ty said: "my snare is a Ludwig Black Beauty"');

  // selfNames is set from the record: each recall carries the names, and the store keeps them.
  const server = createServer((req, res) => { void store.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, (code: number, body: unknown) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)); }); });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`, realFetch = globalThis.fetch;
  setMemoryTransportForTests(((input: RequestInfo | URL, init?: RequestInit) => realFetch(String(input).replace(/^\/launcher/, base), init)) as typeof fetch);
  const names = async () => (await (await realFetch(`${base}/tai/memory/self-names`, { headers: { 'X-LocAI-Client': 'locai-app' } })).json() as { names: string[] }).names;
  assert.deepEqual(await names(), [], 'nothing set it before');
  await memorySearch({ text: 'what snare do I use', limit: 3 });
  assert.deepEqual(await names(), ['TIA', 'TAI', 'Ty', 'boss']); assert.deepEqual(await names(), personaSelfNames());
  setMemoryTransportForTests(null);
  await new Promise<void>(r => server.close(() => r())); store.close();
});

proves({ claim: ['v688.t.more_ways_to_say_one_moment'], id: 'v688.t.ack_and_bridge_lines_added_rotation_unchanged', evidence: ['production-behavior'], sourceRef: 'floor/acknowledgment.ts ACK_LINES.thinking, chooseAckLine; brains/cloudPrompt.ts BRIDGE_LINES' }, () => {
  for (const l of ['Give me a second.', 'Hmm, let me think.', 'Okay, one sec.', 'Let me work that out.']) { assert.ok(ACK_LINES.thinking.includes(l), l); assert.ok(ALL_ACK_LINES.includes(l), 'voiced ahead with the rest'); }
  for (const l of ['Hang on, let me dig into that.', 'Let me think that one through properly.']) assert.ok(BRIDGE_LINES['apple-cloud'].includes(l), l);
  assert.equal(ACK_LINES.thinking.length, 7); assert.equal(BRIDGE_LINES['apple-cloud'].length, 5);
  // Rotation: seven turns say seven different lines, and never the same line twice running.
  const said: string[] = []; let last: string | null = null;
  for (let i = 0; i < 14; i++) { const c = chooseAckLine('thinking', last); assert.notEqual(c.text, last); last = c.text; said.push(c.text); }
  assert.equal(new Set(said.slice(0, 7)).size, 7);
});

// Gate T corrective (item 3; Ty, 11-22): the line after "Rewrite now" is wanted. Gate T's silence for it is undone.
await provesAsync({ claim: ['v688.t.rewrite_now_is_spoken'], id: 'v688.t.rewrite_now_is_said_like_any_job_ty_asked_for', evidence: ['production-behavior'], sourceRef: 'memory/handoverNote.ts scheduleHandoverNote({ asked }); standing/live.ts speaksUpAboutJob; jobs/conversation.ts deliverJob' }, async () => {
  const q2 = createJobQueue({});
  await scheduleHandoverNote({ jobs: q2, asked: true, idle: async () => undefined });
  const job = q2.jobs()[0] as Job;
  assert.equal(job.origin, 'conversation', 'Ty’s job: not held back as idle work'); assert.equal('fromSettings' in job, false);
  assert.equal(job.state, 'done');
  // With no conversation open the speak-up path says it; in a live conversation it is said there.
  assert.equal(speaksUpAboutJob({ ...job, result: 'Note written (template).' }, false), true);
  let said = 0;
  const how = await deliverJob({ ...job, result: 'Note written (template).' }, { queue: q2, say: async () => { said++; return true; }, conversation: () => ({ live: true, replyActive: false, ownerSpeaking: false, sessionId: null }) } as never);
  assert.equal(how, 'spoken'); assert.equal(said, 1);
  // TIA's own idle pass is still not Ty's job, and is not spoken.
  const q3 = createJobQueue({});
  await scheduleHandoverNote({ jobs: q3, idle: async () => false });
  assert.equal(q3.jobs()[0]?.origin, 'heartbeat');
  if (q3.jobs()[0]) assert.equal(speaksUpAboutJob(q3.jobs()[0], false), false);
});

proves({ claim: ['v688.t.she_hears_tia_and_tai'], id: 'v688.t.every_name_matcher_reads_the_record', evidence: ['production-behavior'], sourceRef: 'shortcutIntents.ts LEAD, navIntent.ts, standing/macTurn.ts, scribe/scribeIntent.ts NAME, router/router.ts SMALL_TALK; Voice/Ambient.swift tiaSpellings, taiSpellings; fixture-broker.mjs' }, () => {
  for (const her of ['TIA', 'Tia', 'TAI', 'tai']) {
    assert.deepEqual(shortcutRequest(`Hey ${her}, run my Morning Brief shortcut`), { kind: 'run', query: 'Morning Brief', input: null, explicit: true }, her);
    assert.equal((navigationRequest(`${her}, take me to Projects`) as { destination?: string }).destination, 'projects', her);
    assert.equal(quitRequest(`Hey ${her}, quit Safari`), 'Safari', her);
    assert.equal(quitRequest(`${her}, can you quit Safari please`), 'Safari', her);
    assert.ok(scribeStartRequest(`${her}, take minutes`), her);
    assert.ok(smallTalk(`thanks ${her}`) && smallTalk(`hey ${her}`) && smallTalk(`how's ${her}`) && smallTalk(`okay ${her}, good morning`), her);
    assert.equal(smallTalk(`${her} what monitors do I use`), false, 'a question is not small talk');
  }
  // Ty's own name still tells Ty from her where the matcher always had it (scribe), and nowhere else.
  assert.ok(scribeStartRequest('Ty, take minutes')); assert.ok(scribeStartRequest('All right, Todd, take minutes'));
  assert.equal(quitRequest('Ty, quit Safari'), null); assert.equal(smallTalk('thanks ty'), false);
});

proves({ claim: ['v688.t.she_hears_tia_and_tai'], id: 'v688.t.voice_spelling_lists_are_the_records', evidence: ['source-static'], sourceRef: 'Voice/Ambient.swift tiaSpellings, taiSpellings; fixture-broker.mjs TIA_SPELLINGS, TAI_SPELLINGS; personaRecord.ts' }, () => {
  // LocAI Voice's own lists (Swift cannot import the record) are the record's, and so are the Linux twin's.
  const set = (src: string, name: string) => [...new RegExp(`${name}[^=\\n]*=\\s*(?:new Set\\()?\\[([^\\]]*)\\]`).exec(src)![1].matchAll(/["']([a-z]+)["']/g)].map(m => m[1]).sort();
  const swift = readFileSync('scripts/tai-native/Voice/Ambient.swift', 'utf8'), twin = readFileSync('scripts/tai-native/fixture-broker.mjs', 'utf8');
  assert.deepEqual(set(swift, 'static let tiaSpellings'), [...PERSONA_RECORD.spellings].sort());
  assert.deepEqual(set(swift, 'static let taiSpellings'), [...PERSONA_RECORD.systemSpellings].sort());
  assert.deepEqual(set(twin, 'const TIA_SPELLINGS'), [...PERSONA_RECORD.spellings].sort());
  assert.deepEqual(set(twin, 'const TAI_SPELLINGS'), [...PERSONA_RECORD.systemSpellings].sort());
});

proves({ claim: ['v688.t.she_hears_tia_and_tai'], id: 'v688.a2.her_talk_over_names_are_the_records', evidence: ['source-static'], sourceRef: 'Voice/BargeIn.swift VoiceTurnEngine.addressNames = system spellings ∪ AmbientEngine.tiaSpellings; bargein-sim.mjs compiles Ambient.swift' }, () => {
  // v6.8.8 Gate A2 (item 9, Ty 11-22): saying her name interrupts her. LocAI Voice's talk-over names take her spellings
  // from Ambient.swift's tiaSpellings (kept the record's by the test above), never a list of their own.
  const bargeIn = readFileSync('scripts/tai-native/Voice/BargeIn.swift', 'utf8');
  const line = /static let addressNames[^\n]*/.exec(bargeIn)![0];
  assert.ok(line.includes('.union(AmbientEngine.tiaSpellings)'), line);
  assert.equal(/tia/i.test(line.replace('AmbientEngine.tiaSpellings', '')), false, 'no TIA spelling written into BargeIn.swift itself');
  const sim = readFileSync('scripts/tai-native/bargein-sim.mjs', 'utf8');
  assert.ok(/'Ambient\.swift':/.test(sim) && sim.includes("join(dir, 'Ambient.swift')"), 'the barge-in simulation compiles Ambient.swift with BargeIn.swift');
});

proves({ claim: ['v688.t.she_hears_tia_and_tai'], id: 'v688.a2.saying_tia_interrupts_her', evidence: ['production-behavior'], sourceRef: 'interruption-words.mjs ADDRESS_NAMES, addressedToTai, recognitionLed (the LocAI Voice twin)' }, () => {
  // The Linux twin: every one of her spellings addresses her, alone or in the first three words.
  for (const s of PERSONA_RECORD.spellings) {
    assert.ok(ADDRESS_NAMES.includes(s), s);
    assert.equal(addressedToTai(`${s} wait`), true, s); assert.equal(addressedToTai(`um so ${s} stop`), true, s);
    assert.equal(recognitionLed(s, 'Here are ten tips for recording vocals at home.'), 'command', s);
  }
  assert.equal(addressedToTai('Ty wait'), false, "Ty's own name is not hers");
});

finishEvidenceSuite();
