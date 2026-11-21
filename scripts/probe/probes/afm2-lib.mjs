// v6.8.8 Block P, P0 — stage afm-2: Apple's Dynamic Profiles measured on Ty's Mac (house rule 15, probe first).
// Each case is its own small standalone Swift program, compiled and run here, as hands-sdk-api does: one wrong spelling
// fails that one case and never LocAI Senses. Synthetic prompts only: no speech, no camera, no memory, no private history.
// A program prints ONE line, `AFM2-RESULT {json}`, of numbers, true/false and error codes (never the model's words; a few
// fixed facts are checked inside the program and reported as true/false). When a program does not compile, the result
// carries the compiler's first error: its line in the generated program, its line in the case body, a code for its kind
// and the scrubbed message, so the planner can correct the spelling. Compiler output and programs stay in
// .locai/probe/logs/afm-2/ on the Mac.
//
// The Swift spellings used beyond what already compiles in LocAI (LanguageModelSession(profile:), Profile { Instructions },
// DynamicProfile with `var body`, Prompt { text; Attachment<ImageAttachmentContent>(image) }, respond(to:options:)) are the
// documented ones from Apple's "Composing dynamic sessions with instructions and profiles": a Tool instance inside a
// Profile, `.temperature(_:)`, `.reasoningLevel(.light/.deep)`, `.model(_:)`, `.onToolCall { }`, `.historyTransform { }`,
// PrivateCloudComputeLanguageModel(). `session.transcript.count` (Transcript as a collection) is used for the history count.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const RESULT_TAG = 'AFM2-RESULT ';
export const COMPILE_TIMEOUT_MS = 180_000;

export const PRELUDE = `import Foundation
import FoundationModels
import CoreGraphics

func afm2Emit(_ d: [String: Any]) {
    if let data = try? JSONSerialization.data(withJSONObject: d), let s = String(data: data, encoding: .utf8) { print("${RESULT_TAG}" + s) }
    fflush(stdout)
}
func afm2Now() -> Double { Date().timeIntervalSince1970 * 1000 }
func afm2ErrorParts(_ error: Error) -> [String: Any] {
    let keep = { (s: String) in String(s.filter { $0.isLetter || $0.isNumber || $0 == "." || $0 == "_" }.prefix(80)) }
    let described = String(describing: error)
    let kase = described.split(separator: "(", maxSplits: 1).first.map { String($0) } ?? described
    let ns = error as NSError
    return ["type": keep(String(reflecting: type(of: error))), "case": keep(kase), "domain": keep(ns.domain), "code": ns.code]
}
final class AFM2Mode: @unchecked Sendable {
    private let lock = NSLock()
    private var value: String
    init(_ v: String) { value = v }
    var current: String { lock.lock(); defer { lock.unlock() }; return value }
    func set(_ v: String) { lock.lock(); value = v; lock.unlock() }
}
final class AFM2Counter: @unchecked Sendable {
    private let lock = NSLock()
    private var n = 0
    private var last = 0
    var count: Int { lock.lock(); defer { lock.unlock() }; return n }
    var lastValue: Int { lock.lock(); defer { lock.unlock() }; return last }
    func bump(_ v: Int = 0) { lock.lock(); n += 1; last = v; lock.unlock() }
}
func afm2Ready() -> Bool {
    if case .available = SystemLanguageModel.default.availability { return true }
    return false
}
func afm2Options(_ maxTokens: Int = 48) -> GenerationOptions { GenerationOptions(temperature: 0, maximumResponseTokens: maxTokens) }
func afm2Has(_ text: String, _ word: String) -> Bool { text.uppercased().contains(word.uppercased()) }
`;

const MAIN = `
@main struct AFM2Case {
    static func main() async {
        guard #available(macOS 27.0, *) else { afm2Emit(["outcome": "os-too-old"]); return }
        await afm2Run()
    }
}
`;

/** The code-word tool (the shape LocAI's AppleDynamicTool already compiles with: GenerationSchema + GeneratedContent). */
const TOOL = `
struct AFM2CodeTool: Tool {
    let name = "lookupCode"
    let description = "Returns the secret code word for a colour."
    let parameters: GenerationSchema
    let counter: AFM2Counter
    init(counter: AFM2Counter) throws {
        self.counter = counter
        let colour = DynamicGenerationSchema(type: String.self)
        parameters = try GenerationSchema(root: DynamicGenerationSchema(name: "lookupCode_args", properties: [DynamicGenerationSchema.Property(name: "colour", description: "A colour", schema: colour, isOptional: false)]), dependencies: [])
    }
    func call(arguments: GeneratedContent) async throws -> String {
        counter.bump()
        let json = arguments.jsonString.lowercased()
        return json.contains("red") ? "RED-77" : json.contains("blue") ? "ZEBRA-41" : "NONE-00"
    }
}
`;

const READY = `    guard afm2Ready() else { afm2Emit(["outcome": "model-unavailable"]); return }
`;

/** Ask and record answered / error / ms under a prefix. */
const ASK = `
@available(macOS 27.0, *)
@MainActor func afm2Ask(_ session: LanguageModelSession, _ prompt: String, _ out: inout [String: Any], _ key: String, maxTokens: Int = 48) async -> String {
    let t0 = afm2Now()
    do {
        let text = try await session.respond(to: prompt, options: afm2Options(maxTokens)).content
        out[key + "Answered"] = true; out[key + "Ms"] = Int(afm2Now() - t0)
        return text
    } catch {
        out[key + "Answered"] = false; out[key + "Ms"] = Int(afm2Now() - t0); out[key + "Error"] = afm2ErrorParts(error)
        return ""
    }
}
`;

const TWO_STATE = `
@available(macOS 27.0, *)
struct AFM2TwoStates: LanguageModelSession.DynamicProfile {
    let mode: AFM2Mode
    var body: some LanguageModelSession.DynamicProfile {
        if mode.current == "a" {
            LanguageModelSession.Profile { Instructions("Working state: planning. Answer briefly.") }
        } else {
            LanguageModelSession.Profile { Instructions("Working state: checking. Answer briefly.") }
        }
    }
}
`;

/** One program per case (or several variants of one case). `body` holds the case's own declarations and afm2Run. */
export const CASES = Object.freeze({
  'tools-per-profile': [{ id: 'main', body: TOOL + ASK + `
@available(macOS 27.0, *)
struct AFM2ToolsProfile: LanguageModelSession.DynamicProfile {
    let mode: AFM2Mode
    let tool: AFM2CodeTool
    var body: some LanguageModelSession.DynamicProfile {
        if mode.current == "a" {
            LanguageModelSession.Profile {
                Instructions("You can look up code words with the lookupCode tool. Always use it when asked for a code word.")
                tool
            }
        } else {
            LanguageModelSession.Profile {
                Instructions("You have no tools. If asked for a code word, say you cannot look it up.")
            }
        }
    }
}
@available(macOS 27.0, *)
@MainActor func afm2Run() async {
${READY}    let counter = AFM2Counter(), mode = AFM2Mode("a")
    let tool: AFM2CodeTool
    do { tool = try AFM2CodeTool(counter: counter) } catch { afm2Emit(["outcome": "schema-failed", "error": afm2ErrorParts(error)]); return }
    let session = LanguageModelSession(profile: AFM2ToolsProfile(mode: mode, tool: tool))
    var out: [String: Any] = ["outcome": "ran"]
    let a = await afm2Ask(session, "Use the lookupCode tool to find the code word for blue. Reply with the code word only.", &out, "a")
    out["callsA"] = counter.count; out["codeInA"] = afm2Has(a, "ZEBRA-41")
    mode.set("b")
    let before = counter.count
    let b = await afm2Ask(session, "Use the lookupCode tool to find the code word for red. Reply with the code word only.", &out, "b")
    out["callsB"] = counter.count - before; out["codeInB"] = afm2Has(b, "RED-77")
    afm2Emit(out)
}
` }],

  modifiers: ['temperature', 'reasoningLight', 'reasoningDeep', 'model'].map(id => ({ id, body: ASK + `
@available(macOS 27.0, *)
@MainActor func afm2Run() async {
${READY}    let profile = LanguageModelSession.Profile { Instructions("Answer briefly.") }${{ temperature: '.temperature(0.2)', reasoningLight: '.reasoningLevel(.light)', reasoningDeep: '.reasoningLevel(.deep)', model: '.model(SystemLanguageModel.default)' }[id]}
    let session = LanguageModelSession(profile: profile)
    var out: [String: Any] = ["outcome": "ran"]
    let t0 = afm2Now()
    do {
        let text = try await session.respond(to: "What is 2 plus 3? Reply with only the number.", options: GenerationOptions(maximumResponseTokens: 64)).content
        out["answered"] = true; out["correct"] = text.contains("5")
    } catch { out["answered"] = false; out["error"] = afm2ErrorParts(error) }
    out["ms"] = Int(afm2Now() - t0)
    afm2Emit(out)
}
` })),

  'tool-call-hook': [{ id: 'main', body: TOOL + `
struct AFM2HookRefusal: Error {}
@available(macOS 27.0, *)
@MainActor func afm2Run() async {
${READY}    let counter = AFM2Counter(), hooks = AFM2Counter()
    let tool: AFM2CodeTool
    do { tool = try AFM2CodeTool(counter: counter) } catch { afm2Emit(["outcome": "schema-failed", "error": afm2ErrorParts(error)]); return }
    let profile = LanguageModelSession.Profile {
        Instructions("Always use the lookupCode tool when asked for a code word.")
        tool
    }
    .onToolCall { _ in
        hooks.bump()
        throw AFM2HookRefusal()
    }
    let session = LanguageModelSession(profile: profile)
    var out: [String: Any] = ["outcome": "ran"]
    let t0 = afm2Now()
    do {
        let text = try await session.respond(to: "Use the lookupCode tool to find the code word for blue. Reply with the code word only.", options: afm2Options()).content
        out["threw"] = false; out["codeInAnswer"] = afm2Has(text, "ZEBRA-41")
    } catch {
        out["threw"] = true
        out["errorIsHookRefusal"] = error is AFM2HookRefusal
        out["errorNamesHookRefusal"] = String(reflecting: error).contains("AFM2HookRefusal")
        out["error"] = afm2ErrorParts(error)
    }
    out["ms"] = Int(afm2Now() - t0); out["hookCalls"] = hooks.count; out["toolBodyRuns"] = counter.count
    afm2Emit(out)
}
` }],

  'history-transform': [
    { id: 'array', transform: 'Array(history.suffix(2))' },
    { id: 'transcript', transform: 'Transcript(entries: history.suffix(2))' },
  ].map(({ id, transform }) => ({ id, body: ASK + `
@available(macOS 27.0, *)
struct AFM2Trimmed: LanguageModelSession.DynamicProfile {
    let mode: AFM2Mode
    let seen: AFM2Counter
    var body: some LanguageModelSession.DynamicProfile {
        if mode.current == "short" {
            LanguageModelSession.Profile { Instructions("Answer briefly.") }
                .historyTransform { history in
                    seen.bump(history.count)
                    return ${transform}
                }
        } else {
            LanguageModelSession.Profile { Instructions("Answer briefly.") }
        }
    }
}
@available(macOS 27.0, *)
@MainActor func afm2Run() async {
${READY}    let mode = AFM2Mode("full"), seen = AFM2Counter()
    let session = LanguageModelSession(profile: AFM2Trimmed(mode: mode, seen: seen))
    var out: [String: Any] = ["outcome": "ran", "keepLast": 2]
    _ = await afm2Ask(session, "Remember this: the code word is MANGO. Reply OK.", &out, "t1")
    _ = await afm2Ask(session, "What is 2 plus 2? Reply with only the number.", &out, "t2")
    out["countBefore"] = session.transcript.count
    mode.set("short")
    let short = await afm2Ask(session, "What is the code word I told you? Reply with the code word only, or unknown.", &out, "short")
    out["recalledUnderShort"] = afm2Has(short, "MANGO")
    out["countAfterShort"] = session.transcript.count
    out["transformCalls"] = seen.count; out["transformSawEntries"] = seen.lastValue
    mode.set("full")
    let full = await afm2Ask(session, "What is the code word I told you? Reply with the code word only, or unknown.", &out, "full")
    out["recalledAfter"] = afm2Has(full, "MANGO")
    out["countAfterFull"] = session.transcript.count
    afm2Emit(out)
}
` })),

  continuity: [{ id: 'main', body: ASK + TWO_STATE + `
@available(macOS 27.0, *)
@MainActor func afm2Run() async {
${READY}    let mode = AFM2Mode("a")
    let session = LanguageModelSession(profile: AFM2TwoStates(mode: mode))
    var out: [String: Any] = ["outcome": "ran"]
    _ = await afm2Ask(session, "Please remember: my locker number is 4721. Reply OK.", &out, "t1")
    _ = await afm2Ask(session, "What is 3 plus 4? Reply with only the number.", &out, "t2")
    out["countBefore"] = session.transcript.count
    mode.set("b")
    let recall = await afm2Ask(session, "What is my locker number? Reply with only the number.", &out, "t3")
    out["recalled"] = recall.contains("4721")
    out["countAfter"] = session.transcript.count
    afm2Emit(out)
}
` }],

  'switch-cost': [{ id: 'main', body: TWO_STATE + `
@available(macOS 27.0, *)
@MainActor func afm2FirstWords(_ session: LanguageModelSession, _ prompt: String) async -> Double {
    let t0 = afm2Now()
    var first = -1.0
    do {
        for try await snapshot in session.streamResponse(to: prompt, options: afm2Options(32)) {
            if first < 0 && !snapshot.content.isEmpty { first = afm2Now() - t0 }
        }
        return first
    } catch { return -1 }
}
@available(macOS 27.0, *)
@MainActor func afm2Run() async {
${READY}    let prompts = ["Name a colour of the clear sky. One word.", "What is 5 plus 5? Reply with only the number.", "Name a yellow fruit. One word.",
                   "What day comes after Monday? One word.", "Name an animal that barks. One word."]
    var out: [String: Any] = ["outcome": "ran"]
    let stayMode = AFM2Mode("a"), stay = LanguageModelSession(profile: AFM2TwoStates(mode: stayMode))
    _ = await afm2FirstWords(stay, "Say hello in one word.")
    var stayMs: [Int] = []
    for p in prompts { let ms = await afm2FirstWords(stay, p); stayMs.append(Int(ms)) }
    let switchMode = AFM2Mode("a"), switching = LanguageModelSession(profile: AFM2TwoStates(mode: switchMode))
    _ = await afm2FirstWords(switching, "Say hello in one word.")
    var switchMs: [Int] = []
    for p in prompts {
        switchMode.set(switchMode.current == "a" ? "b" : "a")
        let ms = await afm2FirstWords(switching, p); switchMs.append(Int(ms))
    }
    out["stayMs"] = stayMs; out["switchMs"] = switchMs
    afm2Emit(out)
}
` }],

  'picture-in-session': [{ id: 'main', body: ASK + `
func afm2RedSquare() -> CGImage? {
    let w = 256, h = 256
    guard let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return nil }
    ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1)); ctx.fill(CGRect(x: 0, y: 0, width: w, height: h))
    ctx.setFillColor(CGColor(red: 0.9, green: 0.1, blue: 0.1, alpha: 1)); ctx.fill(CGRect(x: 64, y: 64, width: 128, height: 128))
    return ctx.makeImage()
}
@available(macOS 27.0, *)
struct AFM2OneState: LanguageModelSession.DynamicProfile {
    var body: some LanguageModelSession.DynamicProfile {
        LanguageModelSession.Profile { Instructions("Answer briefly.") }
    }
}
@available(macOS 27.0, *)
@MainActor func afm2Run() async {
${READY}    guard let image = afm2RedSquare() else { afm2Emit(["outcome": "no-picture"]); return }
    let session = LanguageModelSession(profile: AFM2OneState())
    var out: [String: Any] = ["outcome": "ran"]
    _ = await afm2Ask(session, "Please remember: my favourite colour is green. Reply OK.", &out, "t1")
    _ = await afm2Ask(session, "What is 1 plus 1? Reply with only the number.", &out, "t2")
    out["countBefore"] = session.transcript.count
    let t0 = afm2Now()
    do {
        let prompt = Prompt { "What colour is the square in this picture? One word."; Attachment<ImageAttachmentContent>(image) }
        let text = try await session.respond(to: prompt, options: afm2Options(32)).content
        out["pictureAnswered"] = true; out["saidRed"] = afm2Has(text, "RED")
    } catch { out["pictureAnswered"] = false; out["pictureError"] = afm2ErrorParts(error) }
    out["pictureMs"] = Int(afm2Now() - t0)
    out["countAfterPicture"] = session.transcript.count
    let after = await afm2Ask(session, "What is my favourite colour? One word.", &out, "t4")
    out["recalledAfterPicture"] = afm2Has(after, "GREEN")
    afm2Emit(out)
}
` }],

  'pcc-as-model': [{ id: 'main', body: `
@available(macOS 27.0, *)
@MainActor func afm2Run() async {
    let profile = LanguageModelSession.Profile { Instructions("Reply with one word.") }.model(PrivateCloudComputeLanguageModel())
    let session = LanguageModelSession(profile: profile)
    var out: [String: Any] = ["outcome": "ran"]
    let t0 = afm2Now()
    do {
        let text = try await session.respond(to: "Reply with the single word ready.", options: afm2Options(16)).content
        out["answered"] = !text.isEmpty; out["saidReady"] = afm2Has(text, "READY")
    } catch { out["answered"] = false; out["error"] = afm2ErrorParts(error) }
    out["ms"] = Int(afm2Now() - t0)
    afm2Emit(out)
}
` }],
});

export const PRELUDE_LINES = PRELUDE.split('\n').length - 1;
/** The whole program for one case variant: prelude, the case body, then @main. Line N of the body is line PRELUDE_LINES + N. */
export const programSource = (body) => PRELUDE + body + MAIN;

/** Kind of a Swift compiler error, as a code. */
export function errorKind(message) {
  const m = String(message ?? '');
  if (/cannot find '[^']+' in scope|cannot find type '[^']+' in scope/.test(m)) return 'CANNOT_FIND';
  if (/has no member '[^']+'/.test(m)) return 'NO_MEMBER';
  if (/(incorrect|extraneous|missing) argument label|argument labels/.test(m)) return 'ARGUMENT_LABEL';
  if (/contextual closure type|closure .*parameter|cannot infer .*closure/.test(m)) return 'CLOSURE_SHAPE';
  if (/does not conform|cannot convert|no exact matches|requires that|cannot assign|mismatch/.test(m)) return 'TYPE_MISMATCH';
  if (/result builder|cannot be used in a result builder|buildEither|buildBlock|buildOptional/.test(m)) return 'RESULT_BUILDER';
  if (/is only available in macOS|unavailable/.test(m)) return 'NOT_AVAILABLE';
  return 'COMPILE_ERROR';
}

/** First compiler error in swiftc output: { line, col, bodyLine, kind, message, errors } or null. */
export function firstCompileError(output, file = '') {
  const lines = String(output ?? '').split('\n');
  const errs = lines.filter(l => /:\d+:\d+: error: /.test(l));
  const first = errs.find(l => !file || l.includes(file)) ?? errs[0] ?? lines.find(l => /error:/.test(l));
  if (!first) return null;
  const m = /:(\d+):(\d+): error: (.*)$/.exec(first);
  const line = m ? Number(m[1]) : 0, col = m ? Number(m[2]) : 0, message = (m ? m[3] : first.replace(/^.*error:\s*/, '')).trim().slice(0, 220);
  return { line, col, bodyLine: line > PRELUDE_LINES ? line - PRELUDE_LINES : 0, kind: errorKind(message), message, errors: errs.length };
}

/** The program's result line, or null. */
export function resultOf(stdout) {
  const line = String(stdout ?? '').split('\n').reverse().find(l => l.startsWith(RESULT_TAG));
  if (!line) return null;
  try { const v = JSON.parse(line.slice(RESULT_TAG.length)); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { return null; }
}

/** Compile and run one case variant on this Mac. Returns { compiled, compileMs, error?, ran?, runMs?, out?, runCode? }. */
export function compileAndRun(ctx, caseId, variant, { runTimeoutMs = 240_000, stage = 'afm-2', prelude = '' } = {}) {
  const dir = join(ctx.root, '.locai', 'probe', 'logs', stage);   // v6.8.8 P1a: afm-3 keeps its programs in its own folder
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const name = `${caseId}-${variant.id}`.replace(/[^a-z0-9-]/gi, '-');
  const file = join(dir, `${name}.swift`), bin = join(dir, name);
  writeFileSync(file, programSource(prelude + variant.body), { mode: 0o600 });
  const t0 = Date.now();
  const c = ctx.exec('xcrun', ['swiftc', '-parse-as-library', '-swift-version', '5', '-module-cache-path', join(dir, 'cache'), '-o', bin, file], { timeout: COMPILE_TIMEOUT_MS });
  const compileMs = Date.now() - t0;
  writeFileSync(join(dir, `${name}.compile.txt`), `${c.stderr ?? ''}\n${c.stdout ?? ''}`, { mode: 0o600 });
  if (c.status !== 0) return { compiled: false, compileMs, error: firstCompileError(`${c.stderr ?? ''}\n${c.stdout ?? ''}`, `${name}.swift`) ?? { line: 0, col: 0, bodyLine: 0, kind: c.error ? 'COMPILER_DID_NOT_RUN' : 'COMPILE_ERROR', message: String(c.error?.message ?? 'no error line').slice(0, 200), errors: 0 } };
  const t1 = Date.now();
  const r = ctx.exec(bin, [], { timeout: runTimeoutMs });
  const runMs = Date.now() - t1;
  writeFileSync(join(dir, `${name}.run.txt`), `${r.stderr ?? ''}`, { mode: 0o600 });
  const out = resultOf(r.stdout);
  // v6.8.8 P1b (item 0): `timedOut` and `exit` are reported even when a result line was written (a program that writes its
  // result as it goes and then hangs still has one).
  const timedOut = r.error?.code === 'ETIMEDOUT' || r.signal === 'SIGTERM';
  return { compiled: true, compileMs, ran: !!out, runMs, out, timedOut, exit: r.status ?? null, runCode: out ? null : timedOut ? 'RUN_TIMED_OUT' : `RUN_EXIT_${r.status ?? 'SIGNAL'}` };
}

/** Error parts {type, case, domain, code} → metrics (code) and detail (names), under a prefix. */
export function errorInto(prefix, e, metrics, detail) {
  if (!e || typeof e !== 'object') return;
  if (Number.isFinite(e.code)) metrics[`${prefix}ErrorNsCode`] = e.code;
  for (const [k, v] of [['Type', e.type], ['Case', e.case], ['Domain', e.domain]]) if (typeof v === 'string' && v) detail[`${prefix}Error${k}`] = v;
}

/** A compile failure as a result (detail carries the spelling evidence). */
export function compileFailure(c, prefix = '') {
  const e = c.error ?? {};
  const k = (s) => (prefix ? `${prefix}${s}` : `${s[0].toLowerCase()}${s.slice(1)}`);
  return {
    metrics: { [k('Compiled')]: false, [k('ErrorLine')]: e.line ?? 0, [k('ErrorBodyLine')]: e.bodyLine ?? 0, [k('ErrorCol')]: e.col ?? 0, [k('Errors')]: e.errors ?? 0 },
    detail: { [k('ErrorKind')]: e.kind ?? 'COMPILE_ERROR', [k('Error')]: e.message ?? '' },
  };
}

export const medianOf = (xs) => { const s = xs.filter(n => Number.isFinite(n) && n >= 0).sort((a, b) => a - b); if (!s.length) return -1; const m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };
export const worstOf = (xs) => { const s = xs.filter(n => Number.isFinite(n) && n >= 0); return s.length ? Math.max(...s) : -1; };

/** Gate shared by every standalone case: macOS with SDK 27. */
export function sdkGate(ctx) {
  if (ctx.platform !== 'darwin') return { status: 'not-run', code: 'PLATFORM' };
  const sdk = ctx.exec('xcrun', ['--show-sdk-version']);
  if (sdk.status !== 0 || Number.parseInt(String(sdk.stdout), 10) < 27) return { status: 'not-run', code: 'SDK_27_REQUIRED' };
  return null;
}

/** The common answer when a compiled program could not give its result, or reported the model unavailable. */
export function notRanResult(c, metrics) {
  if (!c.ran) return { status: 'fail', code: c.runCode ?? 'RUN_FAILED', metrics: { ...metrics, compiled: true, compileMs: c.compileMs, runMs: c.runMs ?? 0 } };
  if (c.out.outcome === 'model-unavailable') return { status: 'not-run', code: 'AFM_UNAVAILABLE', metrics: { ...metrics, compiled: true } };
  if (c.out.outcome === 'os-too-old') return { status: 'not-run', code: 'MACOS_27_REQUIRED', metrics: { ...metrics, compiled: true } };
  if (c.out.outcome === 'schema-failed') { const d = {}; errorInto('schema', c.out.error, metrics, d); return { status: 'fail', code: 'TOOL_SCHEMA_FAILED', metrics: { ...metrics, compiled: true }, detail: d }; }
  return null;
}
