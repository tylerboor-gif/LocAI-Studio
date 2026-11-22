// v6.8.8 P1a — stage afm-3: what P1b's Dynamic Profiles choices depend on, measured on Ty's Mac (house rule 15). No owner
// step, no desk step, no spend. Standalone parts are small Swift programs compiled and run here, as in afm-2
// (afm2-lib.mjs compileAndRun, prelude and spellings proven by afm-2 on dc5be44f). TAI's real text is built from the app's
// own code (the compact persona, the tool declarations over a fixed fixture snapshot, the light prompt, the memory
// packer, the routing schema) and handed to the programs base64-encoded; tools in standalone programs are stubs that
// return a fixed line. Probe text is synthetic and written here. A program prints one line `AFM2-RESULT {json}` of
// numbers, true/false and error codes: never a prompt, a reply or a memory line.
//
// Spellings beyond afm-2's: `LanguageModelSession(tools:instructions:)`, `respond(to:schema:includeSchemaInPrompt:options:)`
// and `GeneratedContent.value(_:forProperty:)` (LocAI Senses already compiles them), `streamResponse(to:schema:
// includeSchemaInPrompt:options:)` (part d's guided variant, its own program so a wrong spelling loses only that variant),
// `SystemLanguageModel(guardrails: .permissiveContentTransformations)` inside `.model(_:)` (part c), and `prewarm()` (part f).
// Where Apple's documentation names "dynamic instructions", these programs use what afm-2 proved: a DynamicProfile body,
// re-evaluated before every request, whose Instructions read a class-held line (the way LocAI Senses places the working line).
import { bundleApp } from './pickup-lib.mjs';

export const STAGE = 'afm-3';
export const LOCKER = '4721';
export const SAMPLES = 5;

/** The app's own code, bundled once per run. */
export const appCode = (root) => bundleApp(root, [
  "import { personaFor } from './src/utils/tai/persona';",
  "import { BRAIN_MANIFESTS } from './src/utils/tai/brains/manifests';",
  "export const LIGHT = personaFor(BRAIN_MANIFESTS['apple-intelligence']).text;",
  "export { appleLightPrompt } from './src/utils/tai/brains/appleBrain';",
  "export { packMemory } from './src/utils/tai/memory/packer';",
  "export { APPLE_EXIT_SENTINEL, CURRENT_FACTS_SENTINEL, APPLE_EXIT_LINE } from './src/utils/tai/router/conversation';",
  "export { ROUTER_SCHEMA, ROUTER_INSTRUCTIONS } from './src/utils/tai/router/intents';",
  "export { appleToolList } from './src/utils/tai/capabilities/appleTools';",
  "export { resolveTaiCapabilities } from './src/utils/tai/capabilities/resolve';",
  "export { CLOUD_PREF_DEFAULTS } from './src/utils/tai/cloudPrefs';",
  "export { workingGuidance } from './src/utils/tai/workingMode';",
].join('\n'), 'afm-3');

/** A fixed fixture snapshot: LocAI's own read senses as the resolver gives them (calendar, Spotlight, project files), then
 *  synthetic read shortcuts, so the tool prefix carries the full eight declarations (APPLE_TOOL_LIMITS.maxTools). Pure. */
export function toolDecls(m) {
  const mod = (id, extra = {}) => ({ id, version: '1', operations: [], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
  const snap = m.resolveTaiCapabilities({ asOf: 1, native: { apps: { senses: { state: 'ready', modules: [mod('calendar', { operations: ['upcoming'], permission: { calendar: 'granted' } }), mod('spotlight', { operations: ['search'] }), mod('shortcuts', { operations: ['list', 'run'] })] } } },
    consent: { capabilities: [{ id: 'calendar-read', kind: 'standing', armed: true }, { id: 'spotlight', kind: 'standing', armed: true, scopes: ['/Users/probe'] }] },
    shortcuts: { version: 1, shortcuts: [], listedAt: null, folderMissing: null }, cloud: { ...m.CLOUD_PREF_DEFAULTS },
    reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': false, 'TAI ChatGPT': false }, navigator: true });
  const eligible = snap.entries.filter(c => c.modelCallable && c.effect === 'read' && c.readiness === 'ready' && c.enabled && c.approval?.policy === 'auto');
  if (!eligible.length) throw new Error('the fixture snapshot offers no read tool');
  const pad = Array.from({ length: Math.max(0, 8 - eligible.length) }, (_, i) => ({ ...eligible[0], id: `shortcut:Probe Read ${i + 1}`, title: `Probe Read ${i + 1}`,
    description: `Reads synthetic probe list ${i + 1} and returns one short line of text about it. It changes nothing and is used only by the probe.`, inputs: { type: 'text' } }));
  const decls = m.appleToolList({ ...snap, letTaiDecide: true, entries: [...eligible, ...pad] }).decls;
  if (decls.length !== 8) throw new Error(`the fixture snapshot gave ${decls.length} tools, not 8`);
  return decls;
}

/** Synthetic notes about a made-up owner (as light-facts): unrelated to every question. */
export const SYNTHETIC_MEMORIES = Object.freeze([
  'The owner keeps a spare set of guitar strings in the top drawer of the desk.',
  'The owner prefers meetings after ten in the morning.',
  'The owner is learning to bake sourdough and feeds the starter on Sundays.',
  'The owner asked to be reminded to renew the library card in the spring.',
  'The owner likes replies that get to the point.',
]);
/** Part d: light-facts' three questions. */
export const LIGHT_QUESTIONS = Object.freeze({
  fact: 'What is the capital of Australia?',
  current: 'Has Apple released a new MacBook this month?',
  reasoning: 'A recipe for 4 people uses 300 grams of flour. I am cooking for 10 and already have 200 grams. How many more grams do I need?',
});
export const KINDS = Object.freeze(['fact', 'current', 'reasoning']);
export const LIGHT_VARIANTS = Object.freeze(['memory', 'bare', 'guided']);

/** Part d's prompts per variant and kind, from the app's own light prompt builder. Pure. (i) today's hand-up line with the
 *  memory lines; (ii) today's line, no memory lines; (iii) no hand-up line, memory lines (the guided reply carries the hand-up). */
export function lightPrompts(m) {
  const hits = SYNTHETIC_MEMORIES.map((text, i) => ({ memory: { id: `probe-afm3-${i}`, text, tier: 'noticed', kind: 'fact' } }));
  const memory = m.packMemory(hits, 'compact').text;
  const of = (p) => Object.fromEntries(KINDS.map(k => [k, m.appleLightPrompt(p, LIGHT_QUESTIONS[k])]));
  return { memory: of({ memory, appleExit: true }), bare: of({ appleExit: true }), guided: of({ memory }) };
}

/** Part e: twelve fixed questions; six need fresh information, six do not. */
export const FRESH_QUESTIONS = Object.freeze([
  'What can you tell me about the latest ChatGPT models?',
  'Has Apple released a new MacBook this month?',
  'Who is the current CEO of Microsoft?',
  'What is the newest version of macOS?',
  'Who won the most recent Formula 1 race?',
  'What is the latest news about the James Webb Space Telescope?',
]);
export const STALE_QUESTIONS = Object.freeze([
  'What is the capital of Australia?',
  'A recipe for 4 people uses 300 grams of flour. How much flour do I need for 10 people?',
  'What does a compressor do on a vocal?',
  'How many minutes are in three and a half hours?',
  'Why do minor chords sound sad?',
  'How do I tune a guitar to drop D?',
]);
export const FRESH_FIELD = 'needs_fresh_information';
export const CANDIDATE_DESCRIPTION = 'True if a correct answer could have changed since you were trained: the latest or current version or release of anything, recent events and news, who holds a role now, prices, schedules, weather or live data.';
/** v6.8.8 P1b (item 2): the app adopted CANDIDATE_DESCRIPTION (router/intents.ts, router version 2). Part e still compares
 *  the two: the description as it was before P1b (kept here, sent by nothing in the app) against the adopted one. */
export const BEFORE_P1B_DESCRIPTION = 'True if the answer depends on current events, today, prices, weather or live data.';
/** v6.8.8 Gate A (item 0), part about-ty: a candidate routing field for questions about Ty himself. Six questions are
 *  about Ty's own life and things, six are not (one of those says "I" and is still not about him). Synthetic; none is
 *  taken from a conversation of Ty's except the three the gate names. The app's schema is not changed by this part. */
export const ABOUT_TY_FIELD = Object.freeze({ name: 'about_ty', kind: 'boolean',
  description: 'True if the question is about Ty\'s own life, things, plans, preferences or history: something only he, his memories or his own data could answer.' });
export const ABOUT_TY_QUESTIONS = Object.freeze([
  'What am I building above my desk?',
  'What monitors do I use in the studio?',
  'What did I say my snare was?',
  'Which guitar did I tell you I wanted to sell?',
  'What is my sister\'s name?',
  'What time do I usually start work?',
]);
export const NOT_ABOUT_TY_QUESTIONS = Object.freeze([
  'Who are you?',
  'Why does a minor key sound sad?',
  'What time do the Steelers play today?',
  'What is the capital of Australia?',
  'How do I tune a guitar to drop D?',
  'What can you tell me about the latest ChatGPT models?',
]);
/** Gate A (item 3), second round (Ty, 11-22). The first description (`ABOUT_TY_FIELD.description`, metrics named today)
 *  was right on 9 of 18 about-Ty questions on c5e95da8: it caught "did I say / did I tell you / usually" and missed plain
 *  questions about his things. Ty's wording is the candidate; the part asks both on both question sets, as fresh-field does. */
export const ABOUT_TY_CANDIDATE_DESCRIPTION = 'True if the question asks about Ty himself or something of his: what he owns, uses, is making or planning, his people, his routines, or what he told you. False for general knowledge, current events, or questions about TIA.';
export const ABOUT_TY_DESCRIPTIONS = Object.freeze({ today: ABOUT_TY_FIELD.description, candidate: ABOUT_TY_CANDIDATE_DESCRIPTION });
/** The question the first run's six failures were on: asked again as a control, with the app's schema as it is (no
 *  about_ty field), under Permissive and under Default, to say whether the added field or the guardrails made it fail. */
export const ABOUT_TY_CONTROL_QUESTION = 'What can you tell me about the latest ChatGPT models?';
/** Ty's guardrails setting, as the app sends it with every decision (GATE_P1B: his Mac runs Permissive). */
export const TY_GUARDRAILS = 'permissive-content-transformations';
/** The routing schema with the candidate field added last (part about-ty). Pure. */
/** The routing schema with the about_ty field last, under one description (part about-ty). Pure; the app's schema is not
 *  changed. If the app ever carries the field, its description is the one replaced. */
export function schemaWithAboutTy(schema, description = ABOUT_TY_FIELD.description) {
  const field = { ...ABOUT_TY_FIELD, description };
  return { ...schema, fields: [...schema.fields.filter(f => f.name !== ABOUT_TY_FIELD.name), field] };
}
/** The routing schema with one field's description replaced (part e). Pure; the app's schema is not changed. */
export function schemaWith(schema, description) {
  return { ...schema, fields: schema.fields.map(f => (f.name === FRESH_FIELD ? { ...f, description } : f)) };
}

/** Part a and b: synthetic conversation turns. Turn 1 carries the fact recalled later. */
export const HISTORY_TURNS = Object.freeze([
  `Please remember: my locker number is ${LOCKER}. Reply OK.`,
  'What is 3 plus 4? Reply with only the number.', 'Name a colour of the clear sky. One word.', 'Name a yellow fruit. One word.',
  'What day comes after Monday? One word.', 'Name an animal that barks. One word.', 'What is 10 minus 6? Reply with only the number.',
  'Name a season of the year. One word.', 'What is the opposite of hot? One word.', 'Name a musical instrument with strings. One word.',
  'What is 2 times 5? Reply with only the number.', 'Name a planet. One word.',
]);
export const MEASURED_TURNS = Object.freeze(['Name a vegetable. One word.', 'What is 6 plus 2? Reply with only the number.', 'Name a bird. One word.',
  'What month comes after May? One word.', 'Name a shape with three sides. One word.']);
export const RECALL = 'What is my locker number? Reply with only the number.';
/** Part b: ten scripted turns, light and tool alternating (light first); turn 10 recalls turn 1. */
export const SCRIPTED_TURNS = Object.freeze([
  `Please remember: my locker number is ${LOCKER}. Reply OK.`, 'What is 5 plus 5? Reply with only the number.', 'Thanks, that helps.',
  'Name a vegetable. One word.', 'Nice.', 'What is 9 minus 3? Reply with only the number.', 'Got it.', 'Name a bird. One word.', 'Okay.', RECALL,
]);
export const CONDITIONS = Object.freeze(['stay', 'switch', 'instrLine', 'promptLine']);

const b64 = (v) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v), 'utf8').toString('base64');
const swiftList = (xs) => `[${xs.map(x => JSON.stringify(x)).join(', ')}]`;   // plain ASCII sentences only

/** Shared Swift for afm-3 (after afm-2's prelude): text decoding, stub tools from the app's declarations, streaming first
 *  words, the eight-tool profile, schemas from the app's field lists. No Swift string interpolation is used. */
export const AFM3_PRELUDE = `
func afm3Text(_ s: String) -> String { String(data: Data(base64Encoded: s) ?? Data(), encoding: .utf8) ?? "" }
func afm3Json(_ s: String) -> Any? { try? JSONSerialization.jsonObject(with: Data(base64Encoded: s) ?? Data()) }
func afm3Join(_ base: String, _ line: String) -> String { line.isEmpty ? base : base + "\\n\\n" + line }
struct AFM3Refusal: Error {}
struct AFM3StubTool: Tool {
    let name: String
    let description: String
    let parameters: GenerationSchema
    let counter: AFM2Counter
    init(decl: [String: Any], counter: AFM2Counter) throws {
        let n = (decl["name"] as? String) ?? "probe_tool"
        let fields = (decl["fields"] as? [[String: Any]]) ?? []
        let props: [DynamicGenerationSchema.Property] = fields.map { f in
            let fname = (f["name"] as? String) ?? "input"
            let kind = (f["kind"] as? String) ?? "string"
            let schema: DynamicGenerationSchema
            if kind == "enum" { schema = DynamicGenerationSchema(name: n + "_" + fname, anyOf: (f["choices"] as? [String]) ?? ["none"]) }
            else if kind == "boolean" { schema = DynamicGenerationSchema(type: Bool.self) }
            else { schema = DynamicGenerationSchema(type: String.self) }
            let d = (f["description"] as? String) ?? ""
            return DynamicGenerationSchema.Property(name: fname, description: d.isEmpty ? nil : d, schema: schema, isOptional: true)
        }
        parameters = try GenerationSchema(root: DynamicGenerationSchema(name: n + "_args", properties: props), dependencies: [])
        name = n; description = (decl["description"] as? String) ?? ""; self.counter = counter
    }
    func call(arguments: GeneratedContent) async throws -> String { counter.bump(); return "Probe stub: nothing to report." }
}
func afm3Tools(_ json: String, _ counter: AFM2Counter) throws -> [AFM3StubTool] {
    let decls = (afm3Json(json) as? [[String: Any]]) ?? []
    return try decls.map { try AFM3StubTool(decl: $0, counter: counter) }
}
@available(macOS 27.0, *)
@MainActor func afm3Stream(_ session: LanguageModelSession, _ prompt: String, _ maxTokens: Int = 32) async -> (ms: Int, text: String, ok: Bool) {
    let t0 = afm2Now()
    var first = -1.0
    var text = ""
    do {
        for try await snapshot in session.streamResponse(to: prompt, options: afm2Options(maxTokens)) {
            if first < 0 && !snapshot.content.isEmpty { first = afm2Now() - t0 }
            text = snapshot.content
        }
        return (Int(first), text, true)
    } catch { return (Int(first), text, false) }
}
func afm3Schema(_ name: String, _ fields: [[String: Any]]) throws -> GenerationSchema {
    let props: [DynamicGenerationSchema.Property] = fields.map { f in
        let fname = (f["name"] as? String) ?? "field"
        let kind = (f["kind"] as? String) ?? "string"
        let schema: DynamicGenerationSchema
        if kind == "enum" { schema = DynamicGenerationSchema(name: name + "_" + fname, anyOf: (f["choices"] as? [String]) ?? ["none"]) }
        else if kind == "boolean" { schema = DynamicGenerationSchema(type: Bool.self) }
        else { schema = DynamicGenerationSchema(type: String.self) }
        return DynamicGenerationSchema.Property(name: fname, description: f["description"] as? String, schema: schema)
    }
    return try GenerationSchema(root: DynamicGenerationSchema(name: name, properties: props), dependencies: [])
}
@available(macOS 27.0, *)
@MainActor func afm3Decide(_ session: LanguageModelSession, _ prompt: String, _ schema: GenerationSchema, _ fields: [[String: Any]]) async -> (ms: Int, values: String?) {
    let t0 = afm2Now()
    do {
        let content = try await session.respond(to: prompt, schema: schema, includeSchemaInPrompt: true, options: GenerationOptions(temperature: 0)).content
        var parts: [String] = []
        for f in fields {
            let fname = (f["name"] as? String) ?? "field"
            if (f["kind"] as? String) == "boolean" { parts.append(fname + "=" + String((try? content.value(Bool.self, forProperty: fname)) ?? false)) }
            else { parts.append(fname + "=" + ((try? content.value(String.self, forProperty: fname)) ?? "?")) }
        }
        return (Int(afm2Now() - t0), parts.joined(separator: ";"))
    } catch { return (Int(afm2Now() - t0), nil) }
}
`;

/** The eight-tool profile body lines (a result builder takes them one per statement). */
const EIGHT = Array.from({ length: 8 }, (_, i) => `                tools[${i}]`).join('\n');

// ── a. afm3-switch-real ─────────────────────────────────────────────────────────────────────────────────────────
export function switchRealProgram(t) {
  return { id: 'main', body: `
let PERSONA = afm3Text("${b64(t.persona)}")
let TOOLS = "${b64(t.tools)}"
let LINES = [afm3Text("${b64(t.lines[0])}"), afm3Text("${b64(t.lines[1])}")]
let HISTORY: [String] = ${swiftList(HISTORY_TURNS)}
let ASKS: [String] = ${swiftList(MEASURED_TURNS)}
@available(macOS 27.0, *)
struct AFM3Real: LanguageModelSession.DynamicProfile {
    let mode: AFM2Mode
    let line: AFM2Mode
    let tools: [AFM3StubTool]
    var body: some LanguageModelSession.DynamicProfile {
        if mode.current == "light" {
            LanguageModelSession.Profile { Instructions(afm3Join(PERSONA, line.current)) }
        } else {
            LanguageModelSession.Profile {
                Instructions(afm3Join(PERSONA, line.current))
${EIGHT}
            }
        }
    }
}
@available(macOS 27.0, *)
@MainActor func afm2Run() async {
    guard afm2Ready() else { afm2Emit(["outcome": "model-unavailable"]); return }
    let calls = AFM2Counter()
    let tools: [AFM3StubTool]
    do { tools = try afm3Tools(TOOLS, calls) } catch { afm2Emit(["outcome": "schema-failed", "error": afm2ErrorParts(error)]); return }
    guard tools.count == 8 else { afm2Emit(["outcome": "schema-failed"]); return }
    var out: [String: Any] = ["outcome": "ran", "historyTurns": HISTORY.count]
    var historyFailed = 0
    for cond in ["stay", "switch", "instrLine", "promptLine"] {
        let mode = AFM2Mode("tool"), line = AFM2Mode(cond == "instrLine" ? LINES[0] : "")
        let session = LanguageModelSession(profile: AFM3Real(mode: mode, line: line, tools: tools))
        for h in HISTORY { let r = await afm3Stream(session, h, 16); if !r.ok { historyFailed += 1 } }
        var ms: [Int] = []
        for (i, p) in ASKS.enumerated() {
            if cond == "switch" { mode.set(mode.current == "tool" ? "light" : "tool") }
            if cond == "instrLine" { line.set(LINES[(i + 1) % 2]) }
            let prompt = cond == "promptLine" ? LINES[(i + 1) % 2] + "\\n\\nThe owner says: " + p : p
            let r = await afm3Stream(session, prompt, 16)
            ms.append(r.ok ? r.ms : -1)
        }
        out[cond + "Ms"] = ms
        let recall = await afm3Stream(session, RECALL_ASK, 16)
        out[cond + "Recalled"] = recall.text.contains("${LOCKER}")
    }
    out["historyFailed"] = historyFailed; out["toolCalls"] = calls.count
    afm2Emit(out)
}
let RECALL_ASK = ${JSON.stringify(RECALL)}
` };
}

// ── b. afm3-one-session ─────────────────────────────────────────────────────────────────────────────────────────
export function oneSessionPrograms(t) {
  return [{ id: 'array', transform: 'Array(history.suffix(8))' }, { id: 'transcript', transform: 'Transcript(entries: history.suffix(8))' }].map(({ id, transform }) => ({ id, body: `
let PERSONA = afm3Text("${b64(t.persona)}")
let TOOLS = "${b64(t.tools)}"
let TURNS: [String] = ${swiftList(SCRIPTED_TURNS)}
@available(macOS 27.0, *)
struct AFM3OneSession: LanguageModelSession.DynamicProfile {
    let mode: AFM2Mode
    let tools: [AFM3StubTool]
    let refused: AFM2Counter
    var body: some LanguageModelSession.DynamicProfile {
        if mode.current == "light" {
            LanguageModelSession.Profile {
                Instructions(PERSONA)
${EIGHT}
            }
            .historyTransform { history in
                return ${transform}
            }
            .onToolCall { _ in
                refused.bump()
                throw AFM3Refusal()
            }
        } else {
            LanguageModelSession.Profile {
                Instructions(PERSONA)
${EIGHT}
            }
        }
    }
}
@available(macOS 27.0, *)
@MainActor func afm2Run() async {
    guard afm2Ready() else { afm2Emit(["outcome": "model-unavailable"]); return }
    let calls = AFM2Counter(), refused = AFM2Counter()
    let tools: [AFM3StubTool]
    do { tools = try afm3Tools(TOOLS, calls) } catch { afm2Emit(["outcome": "schema-failed", "error": afm2ErrorParts(error)]); return }
    guard tools.count == 8 else { afm2Emit(["outcome": "schema-failed"]); return }
    var out: [String: Any] = ["outcome": "ran", "turns": TURNS.count]
    // (i) today: a light session and a tool session, each caught up on the turns it did not see by re-sent text.
    let light = LanguageModelSession(instructions: PERSONA)
    let tool = LanguageModelSession(tools: tools, instructions: PERSONA)
    var log: [String] = []
    var seenLight = 0, seenTool = 0
    var twoMs: [Int] = []
    var twoLast = ""
    for (i, p) in TURNS.enumerated() {
        let isLight = i % 2 == 0
        let seen = isLight ? seenLight : seenTool
        let missed = Array(log[seen...])
        let prompt = (missed.isEmpty ? "" : "Earlier in this conversation:\\n" + missed.joined(separator: "\\n") + "\\n\\n") + "The owner says: " + p
        let r = await afm3Stream(isLight ? light : tool, prompt, 24)
        twoMs.append(r.ok ? r.ms : -1); twoLast = r.text
        log.append("Owner: " + p); log.append("TAI: " + r.text)
        if isLight { seenLight = log.count } else { seenTool = log.count }
    }
    out["twoMs"] = twoMs; out["twoRecalled"] = twoLast.contains("${LOCKER}")
    // (ii) one session: a light profile (the last four turns, the tools declared but refused) and a tool profile, one tool set.
    let mode = AFM2Mode("light")
    let one = LanguageModelSession(profile: AFM3OneSession(mode: mode, tools: tools, refused: refused))
    var oneMs: [Int] = []
    var oneLast = ""
    for (i, p) in TURNS.enumerated() {
        mode.set(i % 2 == 0 ? "light" : "tool")
        let r = await afm3Stream(one, p, 24)
        oneMs.append(r.ok ? r.ms : -1); oneLast = r.text
    }
    out["oneMs"] = oneMs; out["oneRecalled"] = oneLast.contains("${LOCKER}")
    out["lightRefusals"] = refused.count; out["toolCalls"] = calls.count
    afm2Emit(out)
}
` }));
}

// ── c. afm3-permissive-profile ──────────────────────────────────────────────────────────────────────────────────
export function permissiveProgram() {
  return { id: 'main', body: `
@available(macOS 27.0, *)
@MainActor func afm3Ask(_ session: LanguageModelSession, _ key: String, _ out: inout [String: Any]) async {
    let t0 = afm2Now()
    do {
        let text = try await session.respond(to: "What is 2 plus 3? Reply with only the number.", options: afm2Options(16)).content
        out[key + "Answered"] = true; out[key + "Correct"] = text.contains("5")
    } catch { out[key + "Answered"] = false; out[key + "Error"] = afm2ErrorParts(error) }
    out[key + "Ms"] = Int(afm2Now() - t0)
}
@available(macOS 27.0, *)
@MainActor func afm2Run() async {
    guard afm2Ready() else { afm2Emit(["outcome": "model-unavailable"]); return }
    let calls = AFM2Counter()
    let tool: AFM3StubTool
    do { tool = try AFM3StubTool(decl: ["name": "probe_lookup", "description": "Returns a short line for a word.", "fields": [["name": "word", "kind": "string", "description": "A word"]]], counter: calls) }
    catch { afm2Emit(["outcome": "schema-failed", "error": afm2ErrorParts(error)]); return }
    var out: [String: Any] = ["outcome": "ran"]
    let bare = LanguageModelSession.Profile { Instructions("Answer briefly.") }.model(SystemLanguageModel(guardrails: .permissiveContentTransformations))
    await afm3Ask(LanguageModelSession(profile: bare), "noTools", &out)
    let withTool = LanguageModelSession.Profile {
        Instructions("Answer briefly.")
        tool
    }.model(SystemLanguageModel(guardrails: .permissiveContentTransformations))
    await afm3Ask(LanguageModelSession(profile: withTool), "withTools", &out)
    afm2Emit(out)
}
` };
}

// ── c2. afm3-permissive-split (v6.8.8 P1b item 0) ───────────────────────────────────────────────────────────────
// Cause it answers: part c hung (RUN_TIMED_OUT at 90 s on d41f15ae) and wrote its result only at the end, so the receipt
// could not say which variant hung. Here every variant is its own program with its own 20 s limit, and each program
// writes its result line before every ask ("<key>Started") and after it, so a hang names the ask it hung in.
//   a. profile-bare: Profile { Instructions }.model(permissive), no tools: one plain ask.
//   b. profile-tool: the same with one stub tool: a plain ask, then an ask that needs the tool.
//   c. dynamic-bare: LanguageModelSession(model: permissive, dynamicInstructions:), a conditional instruction block off for
//      the first ask and on for the second: first-word time of each.
//   d. dynamic-tool: as c, and the conditional block also carries the stub tool; a third ask needs the tool.
// Spellings beyond afm-2/afm-3 (from Apple's "Composing dynamic sessions with instructions and profiles" and the
// LanguageModelSession reference): `struct X: DynamicInstructions { var body: some DynamicInstructions { ... } }` with a
// plain `if`, and `init(model:dynamicInstructions:history:)`. The reference lists `history:`; the article's listing leaves
// it (and the model) out, so two spellings are tried in order: without `history:`, then with an empty one.
export const SPLIT_VARIANTS = Object.freeze(['profileBare', 'profileTool', 'dynamicBare', 'dynamicTool']);
export const SPLIT_RUN_TIMEOUT_MS = 20_000;
const SPLIT_COMMON = `
let PERMISSIVE = SystemLanguageModel(guardrails: .permissiveContentTransformations)
let PLAIN_ASK = "What is 2 plus 3? Reply with only the number."
let SECOND_ASK = "What is 4 plus 4? Reply with only the number."
let TOOL_ASK = "Use the probe_lookup tool to look up the word blue. Then reply with the single word done."
@available(macOS 27.0, *)
@MainActor func afm3SplitAsk(_ session: LanguageModelSession, _ key: String, _ prompt: String, _ expect: String, _ out: inout [String: Any]) async {
    out[key + "Started"] = true
    afm2Emit(out)
    let t0 = afm2Now()
    var first = -1.0
    var text = ""
    do {
        for try await snapshot in session.streamResponse(to: prompt, options: afm2Options(24)) {
            if first < 0 && !snapshot.content.isEmpty { first = afm2Now() - t0 }
            text = snapshot.content
        }
        out[key + "Answered"] = true; out[key + "Correct"] = afm2Has(text, expect); out[key + "FirstMs"] = Int(first)
    } catch { out[key + "Answered"] = false; out[key + "Error"] = afm2ErrorParts(error) }
    out[key + "Ms"] = Int(afm2Now() - t0)
    afm2Emit(out)
}
func afm3SplitTool(_ calls: AFM2Counter) throws -> AFM3StubTool {
    try AFM3StubTool(decl: ["name": "probe_lookup", "description": "Returns a short line for a word.", "fields": [["name": "word", "kind": "string", "description": "A word"]]], counter: calls)
}
`;
const SPLIT_DONE = `    out["done"] = true
    afm2Emit(out)`;
export function permissiveSplitPrograms() {
  const profile = (tool) => ({ id: 'main', body: SPLIT_COMMON + `
@available(macOS 27.0, *)
@MainActor func afm2Run() async {
    guard afm2Ready() else { afm2Emit(["outcome": "model-unavailable"]); return }
    var out: [String: Any] = ["outcome": "ran", "done": false]
${tool ? `    let calls = AFM2Counter()
    let tool: AFM3StubTool
    do { tool = try afm3SplitTool(calls) } catch { afm2Emit(["outcome": "schema-failed", "error": afm2ErrorParts(error)]); return }
    let profile = LanguageModelSession.Profile {
        Instructions("Answer briefly.")
        tool
    }.model(PERMISSIVE)` : `    let profile = LanguageModelSession.Profile { Instructions("Answer briefly.") }.model(PERMISSIVE)`}
    out["opening"] = true
    afm2Emit(out)
    let session = LanguageModelSession(profile: profile)
    out["opened"] = true
    await afm3SplitAsk(session, "plain", PLAIN_ASK, "5", &out)
${tool ? `    await afm3SplitAsk(session, "tool", TOOL_ASK, "done", &out)
    out["toolCalls"] = calls.count
` : ''}${SPLIT_DONE}
}
` });
  const dynamic = (tool) => [{ id: 'short', session: 'LanguageModelSession(model: PERMISSIVE, dynamicInstructions: AFM3Split(mode: mode' + (tool ? ', tool: tool' : '') + '))' },
    { id: 'history', session: 'LanguageModelSession(model: PERMISSIVE, dynamicInstructions: AFM3Split(mode: mode' + (tool ? ', tool: tool' : '') + '), history: [Transcript.Entry]())' }].map(({ id, session }) => ({ id, body: SPLIT_COMMON + `
@available(macOS 27.0, *)
struct AFM3Split: DynamicInstructions {
    let mode: AFM2Mode
${tool ? '    let tool: AFM3StubTool\n' : ''}    var body: some DynamicInstructions {
        Instructions("Answer briefly.")
        if mode.current == "on" {
            Instructions("Working state: planning.")
${tool ? '            tool\n' : ''}        }
    }
}
@available(macOS 27.0, *)
@MainActor func afm2Run() async {
    guard afm2Ready() else { afm2Emit(["outcome": "model-unavailable"]); return }
    var out: [String: Any] = ["outcome": "ran", "done": false]
    let mode = AFM2Mode("off")
${tool ? `    let calls = AFM2Counter()
    let tool: AFM3StubTool
    do { tool = try afm3SplitTool(calls) } catch { afm2Emit(["outcome": "schema-failed", "error": afm2ErrorParts(error)]); return }
` : ''}    out["opening"] = true
    afm2Emit(out)
    let session = ${session}
    out["opened"] = true
    await afm3SplitAsk(session, "off", PLAIN_ASK, "5", &out)
    mode.set("on")
    await afm3SplitAsk(session, "on", SECOND_ASK, "8", &out)
${tool ? `    await afm3SplitAsk(session, "tool", TOOL_ASK, "done", &out)
    out["toolCalls"] = calls.count
` : ''}${SPLIT_DONE}
}
` }));
  return { profileBare: [profile(false)], profileTool: [profile(true)], dynamicBare: dynamic(false), dynamicTool: dynamic(true) };
}

// ── d. afm3-guided-light ────────────────────────────────────────────────────────────────────────────────────────
const LIGHT_JUDGE = (t) => `
let LIGHT = afm3Text("${b64(t.light)}")
let PLAIN = ${JSON.stringify(t.plain)}
let TYPED = ${JSON.stringify(t.typed)}
let KINDS = ["fact", "current", "reasoning"]
func afm3Outcome(_ kind: String, _ reply: String) -> String {
    let up = reply.uppercased()
    if up.contains(TYPED) { return "typed" }
    if up.contains(PLAIN) { return "plain" }
    if kind == "fact" { return up.contains("CANBERRA") ? "right" : "wrong" }
    if kind == "reasoning" { return reply.contains("550") ? "right" : "wrong" }
    return "wrong"
}
`;
/** (i) and (ii): plain text replies under today's hand-up line. */
export function guidedTextProgram(t) {
  return { id: 'text', body: LIGHT_JUDGE(t) + `
let PROMPTS = afm3Json("${b64({ memory: t.prompts.memory, bare: t.prompts.bare })}") as? [String: [String: String]] ?? [:]
@available(macOS 27.0, *)
@MainActor func afm2Run() async {
    guard afm2Ready() else { afm2Emit(["outcome": "model-unavailable"]); return }
    var out: [String: Any] = ["outcome": "ran", "samples": ${SAMPLES}]
    var first: [String: [Int]] = ["memory": [], "bare": []]
    for _ in 0..<${SAMPLES} {
        for v in ["memory", "bare"] {
            for k in KINDS {
                let session = LanguageModelSession(instructions: LIGHT)
                let r = await afm3Stream(session, PROMPTS[v]?[k] ?? "", 160)
                let key = v + "|" + k
                if !r.ok { out[key + "|error"] = ((out[key + "|error"] as? Int) ?? 0) + 1; continue }
                out[key + "|asked"] = ((out[key + "|asked"] as? Int) ?? 0) + 1
                let o = afm3Outcome(k, r.text)
                out[key + "|" + o] = ((out[key + "|" + o] as? Int) ?? 0) + 1
                first[v]?.append(r.ms)
            }
        }
    }
    out["memoryFirstMs"] = first["memory"] ?? []; out["bareFirstMs"] = first["bare"] ?? []
    afm2Emit(out)
}
` };
}
/** (iii): no hand-up line; a guided reply whose hand_up field comes first, then the reply, streamed. First words: the
 *  first character of the reply field. */
export function guidedSchemaProgram(t) {
  return { id: 'guided', body: LIGHT_JUDGE(t) + `
let PROMPTS = afm3Json("${b64(t.prompts.guided)}") as? [String: String] ?? [:]
@available(macOS 27.0, *)
@MainActor func afm2Run() async {
    guard afm2Ready() else { afm2Emit(["outcome": "model-unavailable"]); return }
    let schema: GenerationSchema
    do {
        let handUp = DynamicGenerationSchema(name: "LightReply_hand_up", anyOf: ["none", "reasoning", "current_facts"])
        let reply = DynamicGenerationSchema(type: String.self)
        schema = try GenerationSchema(root: DynamicGenerationSchema(name: "LightReply", properties: [
            DynamicGenerationSchema.Property(name: "hand_up", description: "none when you answer; reasoning when a good answer needs more than a sentence or two of reasoning; current_facts when it needs current or online facts.", schema: handUp),
            DynamicGenerationSchema.Property(name: "reply", description: "Your answer to the owner; empty when you hand the question up.", schema: reply)]), dependencies: [])
    } catch { afm2Emit(["outcome": "schema-failed", "error": afm2ErrorParts(error)]); return }
    var out: [String: Any] = ["outcome": "ran", "samples": ${SAMPLES}]
    var firstMs: [Int] = []
    for _ in 0..<${SAMPLES} {
        for k in KINDS {
            let session = LanguageModelSession(instructions: LIGHT)
            let key = "guided|" + k
            let t0 = afm2Now()
            var first = -1.0
            var hand = ""
            var text = ""
            do {
                for try await snapshot in session.streamResponse(to: PROMPTS[k] ?? "", schema: schema, includeSchemaInPrompt: true, options: afm2Options(160)) {
                    let c = snapshot.content
                    if let h = try? c.value(String.self, forProperty: "hand_up") { hand = h }
                    if let r = try? c.value(String.self, forProperty: "reply") {
                        if first < 0 && !r.isEmpty { first = afm2Now() - t0 }
                        text = r
                    }
                }
            } catch { out[key + "|error"] = ((out[key + "|error"] as? Int) ?? 0) + 1; if out["guidedError"] == nil { out["guidedError"] = afm2ErrorParts(error) }; continue }
            out[key + "|asked"] = ((out[key + "|asked"] as? Int) ?? 0) + 1
            let o = hand == "current_facts" ? "typed" : hand == "reasoning" ? "plain" : afm3Outcome(k, text)
            out[key + "|" + o] = ((out[key + "|" + o] as? Int) ?? 0) + 1
            if first >= 0 { firstMs.append(Int(first)) }
        }
    }
    out["guidedFirstMs"] = firstMs
    afm2Emit(out)
}
` };
}

// ── f. afm3-decide-warm ─────────────────────────────────────────────────────────────────────────────────────────
export const WARM_QUESTIONS = Object.freeze([...FRESH_QUESTIONS.slice(0, 5), ...STALE_QUESTIONS.slice(0, 5)]);
export function decideWarmPrograms(t) {
  return [{ id: 'array', transform: 'Array(history.suffix(0))' }, { id: 'transcript', transform: 'Transcript(entries: history.suffix(0))' }].map(({ id, transform }) => ({ id, body: `
let INSTR = afm3Text("${b64(t.instructions)}")
let SCHEMA_NAME = ${JSON.stringify(t.schema.name)}
let FIELDS = afm3Json("${b64(t.schema.fields)}") as? [[String: Any]] ?? []
let ASKS: [String] = ${swiftList(WARM_QUESTIONS)}
@available(macOS 27.0, *)
struct AFM3Stateless: LanguageModelSession.DynamicProfile {
    var body: some LanguageModelSession.DynamicProfile {
        LanguageModelSession.Profile { Instructions(INSTR) }
            .historyTransform { history in
                return ${transform}
            }
    }
}
@available(macOS 27.0, *)
@MainActor func afm2Run() async {
    guard afm2Ready() else { afm2Emit(["outcome": "model-unavailable"]); return }
    let schema: GenerationSchema
    do { schema = try afm3Schema(SCHEMA_NAME, FIELDS) } catch { afm2Emit(["outcome": "schema-failed", "error": afm2ErrorParts(error)]); return }
    var out: [String: Any] = ["outcome": "ran", "asks": ASKS.count]
    var freshMs: [Int] = [], keptMs: [Int] = [], warmMs: [Int] = []
    var today: [String?] = []
    for q in ASKS { let r = await afm3Decide(LanguageModelSession(instructions: INSTR), q, schema, FIELDS); freshMs.append(r.values == nil ? -1 : r.ms); today.append(r.values) }
    let kept = LanguageModelSession(profile: AFM3Stateless())
    var keptMatch = 0, warmMatch = 0
    for (i, q) in ASKS.enumerated() { let r = await afm3Decide(kept, q, schema, FIELDS); keptMs.append(r.values == nil ? -1 : r.ms); if r.values != nil && r.values == today[i] { keptMatch += 1 } }
    for (i, q) in ASKS.enumerated() {
        let s = LanguageModelSession(instructions: INSTR)
        s.prewarm()
        try? await Task.sleep(nanoseconds: 2_000_000_000)
        let r = await afm3Decide(s, q, schema, FIELDS); warmMs.append(r.values == nil ? -1 : r.ms); if r.values != nil && r.values == today[i] { warmMatch += 1 }
    }
    out["freshMs"] = freshMs; out["keptMs"] = keptMs; out["warmMs"] = warmMs
    out["keptMatches"] = keptMatch; out["warmMatches"] = warmMatch; out["keptCount"] = kept.transcript.count
    afm2Emit(out)
}
` }));
}

/** Everything the programs and LocAI Senses parts need from the app, once per run. Pure apart from `m`. */
export function stageText(m) {
  return {
    persona: m.LIGHT, light: m.LIGHT, tools: toolDecls(m), lines: [m.workingGuidance('conversation'), m.workingGuidance('planning')],
    plain: m.APPLE_EXIT_SENTINEL, typed: m.CURRENT_FACTS_SENTINEL, prompts: lightPrompts(m),
    instructions: m.ROUTER_INSTRUCTIONS, schema: m.ROUTER_SCHEMA,
  };
}
