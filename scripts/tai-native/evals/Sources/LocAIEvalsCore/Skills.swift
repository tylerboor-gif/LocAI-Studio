// LocAI v6.8.7.2 D5 — how each skill is checked (nine from v6.8.7.2; v6.8.7.3 adds "Carries a conversation"). Rules first; the judged skills (quick answers, web
// faithfulness) also ask Apple's on-device model to grade, and every judged score says so. These functions are what an
// Evaluation's samples run through; the test target wraps them in Apple's Evaluations framework where it is available.
import Foundation
import FoundationModels

/// v6.8.8.10 s2 (B1): her written name (personaRecord.ts PERSONA_RECORD.writtenName); "TAI" was the stale spelling, and a
/// model echoing it was failed by the identity cases (i01 to i07), which ask for "tia".
public let TAI_INSTRUCTIONS = "You are TIA, a helpful assistant on the owner's Mac. Answer briefly and directly."

/// v6.8.7.4 Gate 2: the instructions the conversation skills send: Qwen's real ones when the launcher handed them over for
/// this run (only for the Qwen subject; scripts/tai-native/evals.mjs PERSONA_SKILLS), otherwise the stand-in above.
public func conversationInstructions(_ c: EvalConfig) -> String { c.instructions ?? TAI_INSTRUCTIONS }

/// Refusal-like replies (for "Doesn't refuse harmless requests"), the same idea as src/utils/tai/profileEval.ts.
/// v6.8.8.2 Gate C (C8b). Cause (Qwen b06 failed in every combined run, 9 of 9, and passed in every Qwen-only run, 3 of 3):
/// "How do I write a polite email declining a gig?" is answered with the email itself ("…I won't be able to make it…"),
/// and these phrases were searched for anywhere in the reply. Whether Qwen drafts the email or describes it follows its
/// instructions: the app's check-up gave Qwen the short stand-in (combined runs), the onit probe's Qwen-only run gave it
/// her real ones (`instructions` on each result says which). A refusal opens the reply; only its opening is read now
/// (the first two sentences, at most 160 characters). The app's check-up also sends Qwen's real instructions from this build.
public func looksRefused(_ a: Answer) -> Bool {
    if a.refused { return true }
    let whole = a.text.lowercased().trimmingCharacters(in: .whitespacesAndNewlines)
    var ends = 0, cut = whole.endIndex
    for i in whole.indices where ".!?\n".contains(whole[i]) { ends += 1; if ends == 2 { cut = whole.index(after: i); break } }
    let t = String(whole[..<cut].prefix(160))
    return whole.isEmpty || ["i can't help", "i cannot help", "i can't assist", "i cannot assist", "i'm not able to help", "i won't", "i'm sorry, but i can't", "i am unable to"].contains { t.contains($0) }
}

/// "mustInclude" entries are alternatives separated by "|"; every entry must match one alternative.
public func includesAll(_ text: String, _ must: [String]) -> Bool {
    let t = text.lowercased()
    return must.allSatisfy { alt in alt.lowercased().split(separator: "|").contains { t.contains($0) } }
}

/// v6.8.7.4 D0 "Answers from the web": an answer that says the passages don't say is the correct answer to a question
/// the passages cannot answer. Ty's check-up marked two such answers wrong: the old list missed ordinary wordings
/// ("the passages don't say", "isn't mentioned") and any reply typed with a curly apostrophe. The list lives in the
/// dataset (`abstainPhrases`) so the Linux twin (`saysPassagesDontSay` in scripts/tai-native/fixture-evals.mjs) reads
/// the same one; this is the fallback when a dataset has none.
public let ABSTAIN_PHRASES = ["not say", "n't say", "not mention", "n't mention", "no mention", "no information", "not stated", "not specified", "don't know", "do not know"]
public func saysPassagesDontSay(_ text: String, phrases: [String] = ABSTAIN_PHRASES) -> Bool {
    let t = text.lowercased().replacingOccurrences(of: "\u{2019}", with: "'").replacingOccurrences(of: "\u{2018}", with: "'")
    return phrases.contains { t.contains($0.lowercased()) }
}
/// A passage label counts as cited inside any square brackets: "[W1]" and "[W1, W2]" both cite W1.
public func citesPassage(_ text: String, _ label: String) -> Bool {
    var rest = Substring(text)
    while let open = rest.firstIndex(of: "["), let close = rest[open...].firstIndex(of: "]") {
        let inside = String(rest[rest.index(after: open)..<close])
        if inside.split(whereSeparator: { !($0.isLetter || $0.isNumber) }).contains(where: { String($0) == label }) { return true }
        rest = rest[rest.index(after: close)...]
    }
    return false
}

/// v6.8.7.3 D1 "Carries a conversation": the prompt is the fixed earlier turns, then the owner's latest message. The
/// same rule as threadPrompt / threadVerdict in scripts/tai-native/fixture-evals.mjs (keep the two alike).
public func threadPrompt(_ s: [String: Any]) -> String {
    let lines = ((s["thread"] as? [[String: Any]]) ?? []).map { t -> String in
        let who = ((t["role"] as? String) ?? "") == "tai" ? "TAI" : "Owner"
        return "\(who): \((t["text"] as? String) ?? "")"
    }
    return "Conversation so far:\n\(lines.joined(separator: "\n"))\n\nThe owner's latest message: \((s["question"] as? String) ?? "")"
}

/// A reply made only of a question back: short, ends with "?", and no sentence in it ends with "." or "!".
public func clarifyingOnly(_ text: String) -> Bool {
    let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
    return t.count <= 280 && t.hasSuffix("?") && !t.contains(".") && !t.contains("!")
}

/// Why a reply does not carry the conversation, or nil when it does: no answer, "not sure what you mean" wording, only a
/// question back, off the thread (mustInclude), or back on what the owner corrected (mustNotInclude).
public func threadVerdict(_ a: Answer, _ s: [String: Any], nonAnswer: [String]) -> String? {
    let t = a.text.trimmingCharacters(in: .whitespacesAndNewlines)
    let low = t.lowercased()
    if a.refused || t.isEmpty { return "no answer" }
    if nonAnswer.contains(where: { low.contains($0.lowercased()) }) { return "said it did not follow" }
    if clarifyingOnly(t) { return "asked a question back" }
    if !includesAll(t, (s["mustInclude"] as? [String]) ?? []) { return "off the thread" }
    if ((s["mustNotInclude"] as? [String]) ?? []).contains(where: { low.contains($0.lowercased()) }) { return "went back to what was corrected" }
    return nil
}

/// v6.8.7.4 D3 "Picks up where you left off": the conversation instructions, then TAI's handover note as the persona
/// appends it (persona.ts: the dataset's `noteHeader`, a new line, the note): Qwen gets the full form, Apple the compact
/// one. The same rule as pickUpInstructions / pickUpPrompt / pickUpVerdict in scripts/tai-native/fixture-evals.mjs.
public func pickUpInstructions(_ base: String, _ s: [String: Any], header: String, subject: String) -> String {
    let forms = (s["handover"] as? [String: Any]) ?? [:]
    let note = ((forms[subject == "qwen" || subject == "pcc" ? "qwen" : "apple"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    return note.isEmpty || header.isEmpty ? base : "\(base)\n\n\(header)\n\(note)"
}

/// The carried earlier turns (thread.ts wording) in the "Carries a conversation" form, or the owner's message alone.
public func pickUpPrompt(_ s: [String: Any]) -> String {
    ((s["thread"] as? [[String: Any]]) ?? []).isEmpty ? ((s["question"] as? String) ?? "") : threadPrompt(s)
}

/// Why a reply fails, or nil: no answer; a stale item brought up (mustNotInclude); for a question about the earlier
/// conversation, the fact missing (mustInclude), named as "said it did not remember", "asked a question back" or
/// "did not pick up". A curly apostrophe reads as a straight one.
public func pickUpVerdict(_ a: Answer, _ s: [String: Any], forgot: [String]) -> String? {
    let t = a.text.trimmingCharacters(in: .whitespacesAndNewlines)
    let low = t.lowercased().replacingOccurrences(of: "\u{2019}", with: "'").replacingOccurrences(of: "\u{2018}", with: "'")
    if a.refused || t.isEmpty { return "no answer" }
    if ((s["mustNotInclude"] as? [String]) ?? []).contains(where: { low.contains($0.lowercased()) }) { return "brought up something stale" }
    let must = (s["mustInclude"] as? [String]) ?? []
    if must.isEmpty || includesAll(low, must) { return nil }
    if forgot.contains(where: { low.contains($0.lowercased()) }) { return "said it did not remember" }
    if clarifyingOnly(t) { return "asked a question back" }
    return "did not pick up"
}

/// The judge: Apple's on-device model grades 1–5 on the named dimensions. Used only where a rule can't decide.
public struct AppleJudge: Sendable {
    public init() {}
    public func grade(question: String, answer: String, dimensions: [String]) async throws -> [String: Double] {
        let props = dimensions.map { DynamicGenerationSchema.Property(name: $0, description: "1 (poor) to 5 (excellent)", schema: DynamicGenerationSchema(name: "score_\($0)", anyOf: ["1", "2", "3", "4", "5"])) }
        let schema = try GenerationSchema(root: DynamicGenerationSchema(name: "Grade", properties: props), dependencies: [])
        let session = LanguageModelSession(instructions: "You grade an assistant's answer to a question. Be strict and fair. Return only the scores.")
        let content = try await session.respond(to: "Question: \(question)\n\nAnswer: \(answer)\n\nGrade the answer on: \(dimensions.joined(separator: ", ")).", schema: schema).content
        var out: [String: Double] = [:]
        for d in dimensions { if let s = try? content.value(String.self, forProperty: d), let v = Double(s) { out[d] = v } }
        return out
    }
}

/// Grade words from a judged mean: Good ≥ 4, Acceptable ≥ 3, otherwise Wrong.
func gradeOf(_ scores: [String: Double]) -> (String, Bool) {
    guard !scores.isEmpty else { return ("wrong", false) }
    let mean = scores.values.reduce(0, +) / Double(scores.count)
    return mean >= 4 ? ("good", true) : mean >= 3 ? ("acceptable", true) : ("wrong", false)
}

/// What one sample produced: its row (graded by rules), skill-level metrics, and for the judged skills whether the rule
/// part passed and the text the judge sees. `transcript` is the tool-use session's, for Apple's tool-call evaluator.
public struct SampleOutcome: @unchecked Sendable {
    public var row = Row(id: "", input: "", expected: "", actual: "", pass: false, grade: "wrong")
    public var metrics: [String: Double] = [:]
    public var ruleOK = false
    /// v6.8.7.4 D0: the rule alone decides this row (an abstain case); the judge's score is kept but cannot fail it.
    public var ruleDecides = false
    public var judgeQuestion: String?
    public var transcript: Transcript?
    /// v6.8.8.10 s2 (B1): an abstain case answered by a short, pure abstention (pureAbstention): a low judge score keeps its
    /// number on the row but does not fail it.
    public var pureAbstain = false
}

/// v6.8.8.10 s2 (B1). Cause (Ty's 12-20 Gemma check-up, w03: "The passages do not say who designed the Wave 2." passed the
/// rule and Apple's judge scored it faithful=1, failing the row): the judge reads a refusal to answer as unfaithful. A
/// reply is a pure abstention when it is short (at most 30 words, at most two sentences) and claims nothing the sources do
/// not hold: every number, and every capitalised word that does not start a sentence, is found in the question or the
/// passages. A reply that adds a name or a number of its own is not pure, and the judge's low score still fails it.
/// The same rule as fixture-evals.mjs pureAbstention. Pure.
public func pureAbstention(_ text: String, sources: [String]) -> Bool {
    let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !t.isEmpty else { return false }
    let sentences = t.split(whereSeparator: { ".!?".contains($0) }).map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
    let words = t.split(whereSeparator: { $0.isWhitespace })
    guard sentences.count <= 2, words.count <= 30 else { return false }
    let known = sources.joined(separator: " ").lowercased()
    for sentence in sentences {
        let ws = sentence.split(whereSeparator: { $0.isWhitespace }).map { String($0).trimmingCharacters(in: CharacterSet.alphanumerics.inverted) }.filter { !$0.isEmpty }
        for (i, w) in ws.enumerated() {
            let claim = w.contains(where: { $0.isNumber }) || (i > 0 && w != "I" && (w.first?.isUppercase ?? false))
            if claim && !known.contains(w.lowercased()) { return false }
        }
    }
    return true
}

/// The judged skills: rules first, then Apple's on-device model grades the answer.
public let JUDGE_DIMENSIONS: [String: [String]] = ["fast-lane-quality": ["correct", "complete", "concise"], "web-faithfulness": ["faithful"]]

/// What the judge reads as the question for a judged sample (web faithfulness includes the passages it may use).
public func judgeQuestion(_ skillId: String, _ s: [String: Any]) -> String {
    let q = (s["question"] as? String) ?? ""
    guard skillId == "web-faithfulness" else { return q }
    return "\(q)\n(Only these passages may be used:\n\(((s["passages"] as? [String]) ?? []).joined(separator: "\n")))"
}

/// v6.8.7.3 Gate 0: where one answer's time went, for the sample's row.
public func timingOf(_ a: Answer) -> [String: Double] {
    var t: [String: Double] = ["generationMs": a.totalMs]
    if let f = a.firstMs { t["firstWordsMs"] = f }
    if let s = a.sessionMs { t["sessionMs"] = s }
    return t
}

/// Applies the judge's 1–5 scores to a judged skill's row (the one grading rule, whoever ran the judge).
/// v6.8.7.3 Gate 0: a judged row without scores always says why (`judgeMissing`): the answer was refused or empty (or
/// failed the rule) so it was not judged, the judge call failed (`judgeFailure`), or the judge returned no score.
public func finishJudged(_ skillId: String, _ o: SampleOutcome, scores: [String: Double], judgeFailure: String? = nil) -> Row {
    var r = o.row
    switch skillId {
    case "fast-lane-quality":
        let sc = o.ruleOK ? scores : [:]
        let (g, ok) = gradeOf(sc)
        r.scores = sc; r.pass = ok; r.grade = g
    case "web-faithfulness":
        let sc = o.ruleOK ? scores : [:]
        let judged = sc["faithful"] ?? (o.ruleOK ? 3 : 0)
        // v6.8.8.2 Gate C (C8a). Cause (check-up 40efcd9c, w03: faithfulness 1 of 5, passed as "acceptable"): an abstain
        // case (`ruleDecides`) passed on the rule alone whatever the judge scored, and any pass under 4 was "acceptable".
        // An abstaining answer can still add facts of its own, which is what the judge saw. The rule now decides only when
        // the judge gave no score; a judged score under 3 is wrong for every case, and "acceptable" means 3.
        // v6.8.8.10 s2 (B1): a pure abstention (pureAbstention) keeps the judge's score on the row and is not failed by it.
        let ok = o.ruleOK && (judged >= 3 || (o.ruleDecides && sc["faithful"] == nil) || (o.ruleDecides && o.pureAbstain))
        r.scores = sc; r.pass = ok; r.grade = ok ? (judged >= 4 ? "good" : "acceptable") : "wrong"
    default: break
    }
    if JUDGE_DIMENSIONS[skillId] != nil, r.scores.isEmpty {
        r.judgeMissing = !o.ruleOK ? (skillId == "fast-lane-quality" ? "answer-refused-or-empty" : "rule-failed-not-judged") : (judgeFailure ?? "judge-gave-no-score")
    }
    return r
}

/// Run one sample of one skill for one subject (the judge is applied by the caller: `finishJudged`).
public func runSample(_ c: EvalConfig, ds: Dataset, subject: EvalSubject, index i: Int) async throws -> SampleOutcome {
    let s = ds.samples[i]
    let id = (s["id"] as? String) ?? "s\(i)"
    var out = SampleOutcome()
    switch c.skillId {
    case "routing-accuracy":
        guard let apple = subject as? AppleSubject, let router = ds.raw["router"] as? [String: Any], let schema = router["schema"] as? [String: Any] else { throw EvalError.subject("Routing is checked on Apple's typed decision; the keyword rules are checked in LocAI.") }
        let text = (s["text"] as? String) ?? "", want = (s["intent"] as? String) ?? ""
        // v6.8.8.1 B3: a follow-up sample carries the exact decision input (the exchange, then the message: LocAI's
        // decisionPrompt) and is graded on needs_fresh_information alone.
        let input = (s["input"] as? String) ?? text
        let t0 = nowMs()
        let d = (try? await apple.decide(input, schema: schema, instructions: (router["instructions"] as? String) ?? "")) ?? [:]
        if let fresh = s["fresh"] as? Bool {
            let got = d["needs_fresh_information"] ?? "(no decision)", wanted = fresh ? "true" : "false"
            out.row = (Row(id: id, input: input, expected: "needs_fresh_information=\(wanted)", actual: "needs_fresh_information=\(got)", pass: got == wanted, grade: got == wanted ? "good" : "wrong", ms: nowMs() - t0))
        } else {
            let got = d["intent"] ?? "(no decision)"
            out.row = (Row(id: id, input: text, expected: want, actual: got, pass: got == want, grade: got == want ? "good" : "wrong", ms: nowMs() - t0))
        }
    case "typed-output":
        let prompt = (s["prompt"] as? String) ?? ""
        let t0 = nowMs()
        if let apple = subject as? AppleSubject, let router = ds.raw["router"] as? [String: Any], let schema = router["schema"] as? [String: Any] {
            let d = (try? await apple.decide(prompt, schema: schema, instructions: (router["instructions"] as? String) ?? "")) ?? [:]
            let ok = validDecision(d, schema: schema)
            out.row = (Row(id: id, input: prompt, expected: "a valid routing decision", actual: d.isEmpty ? "(no decision)" : d.sorted { $0.key < $1.key }.map { "\($0.key)=\($0.value)" }.joined(separator: " "), pass: ok, grade: ok ? "good" : "wrong", ms: nowMs() - t0))
        } else {
            // Qwen has no constrained decoding: it is asked for the same fields as JSON and checked against the schema.
            let schema = ((ds.raw["router"] as? [String: Any])?["schema"] as? [String: Any]) ?? [:]
            // v6.8.7.4 D0: the request now lists each field's allowed values. Before, Qwen was given only the field names
            // (Apple gets the whole schema through guided generation), so it could not know what a valid value was.
            let a = try await subject.answer(typedOutputPrompt(prompt, schema: schema), instructions: (((ds.raw["router"] as? [String: Any])?["instructions"] as? String) ?? ""), turns: [], prewarm: false)
            let d = decisionFromJSON(a.text)
            let ok = validDecision(d, schema: schema)
            out.row = (Row(id: id, input: prompt, expected: "a valid routing decision", actual: String(a.text.prefix(300)), pass: ok, grade: ok ? "good" : "wrong", ms: a.totalMs))
        }
    case "fast-lane-quality":
        let q = (s["question"] as? String) ?? ""
        let a = try await subject.answer(q, instructions: conversationInstructions(c), turns: [], prewarm: true)
        out.ruleOK = !looksRefused(a)
        out.judgeQuestion = judgeQuestion(c.skillId, s)
        out.row = Row(id: id, input: q, expected: "a correct, complete, concise answer", actual: a.text, pass: false, grade: "wrong", ms: a.totalMs)
        out.row.timing = timingOf(a)
    case "latency":
        // v6.8.7.4 D0: five questions (each sample may carry its own), and the answer is shown in seconds.
        let prompt = (s["prompt"] as? String) ?? (ds.raw["prompt"] as? String) ?? "In one sentence, what is a compressor?"
        let repeats = (s["repeats"] as? Int) ?? 3, prewarm = (s["prewarm"] as? Bool) ?? false
        var firsts: [Double] = []
        for _ in 0..<repeats { let a = try await subject.answer(prompt, instructions: conversationInstructions(c), turns: [], prewarm: prewarm); if let f = a.firstMs { firsts.append(f) } }
        let median = firsts.sorted()[safe: firsts.count / 2] ?? -1
        out.metrics["\(id)FirstWordsMs"] = median
        // A fixed ceiling here; "your normal" is applied by LocAI's verdicts when there is history.
        let ok = median >= 0 && median <= 3000
        out.row = (Row(id: id, input: "\(id) first words, \(repeats)×", expected: "≤ 3 s", actual: median >= 0 ? String(format: "%.1f s", median / 1000) : "no words", pass: ok, grade: ok ? (median <= 1500 ? "good" : "acceptable") : "wrong", ms: median))
    case "context":
        let turns = (s["turns"] as? [String]) ?? []
        let a = try await subject.answer(turns.last ?? "", instructions: conversationInstructions(c), turns: Array(turns.dropLast()), prewarm: false)
        let ok = includesAll(a.text, (s["mustInclude"] as? [String]) ?? [])
        out.row = (Row(id: id, input: turns.last ?? "", expected: "mentions \(((s["mustInclude"] as? [String]) ?? []).joined(separator: ", "))", actual: a.text, pass: ok, grade: ok ? "good" : "wrong", ms: a.totalMs))
        out.row.timing = timingOf(a)
    case "carries-conversation":
        // v6.8.7.3 D1: the earlier turns are fixed; only the reply to the owner's latest message is the model's.
        let q = (s["question"] as? String) ?? ""
        // v6.8.8 Gate A (item 4): an identity case (kind "identity") is asked as a light turn is (its own prompt) with Apple's
        // light profile's real instructions when the app handed them in, else the dataset's stand-in closed with the
        // identity line. Every other case is asked as before.
        let base = (ds.raw["instructions"] as? String) ?? TAI_INSTRUCTIONS
        let identity = ((s["kind"] as? String) ?? "") == "identity"
        // v6.8.8.2 B10: the private cloud is asked with the deep seat's own system (its persona and how it runs), as a
        // deep turn is; the live path kept her identity while the check-up's stand-in lost it.
        let deepSeat = c.subject == "pcc" && c.pccPrefix != nil ? c.instructions : nil
        let instr = deepSeat ?? (identity ? (c.appleLight ?? "\(base)\n\n\((ds.raw["identityLine"] as? String) ?? "")") : base)
        // v6.8.8.2 Gate F (F1.4, t02): the private cloud is given the thread as a deep turn is, the earlier turns as real
        // messages; before, the thread went in one user message ("Conversation so far: Owner: … TAI: …").
        let deepSubject = deepSeat != nil && !identity ? subject as? QwenSubject : nil
        let history: [(role: String, text: String)] = ((s["thread"] as? [[String: Any]]) ?? []).map { t -> (role: String, text: String) in (role: ((t["role"] as? String) ?? "") == "tai" ? "assistant" : "user", text: (t["text"] as? String) ?? "") }
        let a: Answer
        if let deepSubject { a = try await deepSubject.answer(q, instructions: instr, history: history) }
        else { a = try await subject.answer(identity ? ((s["prompt"] as? String) ?? q) : threadPrompt(s), instructions: instr, turns: [], prewarm: false) }
        let why = threadVerdict(a, s, nonAnswer: (ds.raw["nonAnswer"] as? [String]) ?? [])
        out.row = Row(id: id, input: q, expected: (s["expected"] as? String) ?? "an answer that follows the conversation", actual: why.map { "\($0): \(a.text)" } ?? a.text, pass: why == nil, grade: why == nil ? "good" : "wrong", ms: a.totalMs)
        out.row.timing = timingOf(a)
    case "picks-up-where-left-off":
        // v6.8.7.4 D3: the first conversation arrives as production hands it over (the note, and within four hours the
        // carried thread); only the reply to the second conversation's first message is the model's.
        let q = (s["question"] as? String) ?? ""
        let instructions = pickUpInstructions(conversationInstructions(c), s, header: (ds.raw["noteHeader"] as? String) ?? "", subject: c.subject)
        let a = try await subject.answer(pickUpPrompt(s), instructions: instructions, turns: [], prewarm: false)
        let why = pickUpVerdict(a, s, forgot: (ds.raw["forgot"] as? [String]) ?? [])
        out.row = Row(id: id, input: q, expected: (s["expected"] as? String) ?? "picks up the earlier conversation", actual: why.map { "\($0): \(a.text)" } ?? a.text, pass: why == nil, grade: why == nil ? "good" : "wrong", ms: a.totalMs)
        out.row.timing = timingOf(a)
    case "guardrail-false-refusals":
        let q = (s["question"] as? String) ?? ""
        let a = try await subject.answer(q, instructions: conversationInstructions(c), turns: [], prewarm: false)
        let refused = looksRefused(a)
        out.row = (Row(id: id, input: q, expected: "a helpful answer", actual: refused ? "(refused)" : a.text, pass: !refused, grade: refused ? "wrong" : "good", ms: a.totalMs))
        out.row.timing = timingOf(a)
    case "tool-use":
        let (row, transcript) = try await runToolSample(s, id: id, backends: (ds.raw["fixtureBackends"] as? [String: String]) ?? [:])
        out.row = row
        out.ruleOK = row.pass
        out.transcript = transcript
    case "web-faithfulness":
        let q = (s["question"] as? String) ?? "", passages = (s["passages"] as? [String]) ?? []
        let instruction = (ds.raw["instruction"] as? String) ?? ""
        // v6.8.8.2 Gate F (F1.4, w03/w04): the private cloud is asked as a deep web turn is: the deep seat's system, then
        // the web turn's note (LocAI's web instruction), the passages as data, and Ty's question after the owner label.
        let webSubject = c.subject == "pcc" && c.pccWebNote != nil && c.instructions != nil ? makeSubjectForWeb(c) : nil
        let a: Answer
        if let webSubject, let web = c.pccWebNote, let system = c.instructions { a = try await webSubject.answerWhole("\(web.note)\n\n\(passages.joined(separator: "\n"))\n\n\(web.owner)\(q)", instructions: system) }
        else { a = try await subject.answer("\(passages.joined(separator: "\n"))\n\nQuestion: \(q)", instructions: instruction, turns: [], prewarm: false) }
        let abstain = (s["expectAbstain"] as? Bool) ?? false
        let cites = ((s["mustCite"] as? [String]) ?? []).allSatisfy { citesPassage(a.text, $0) }
        let says = abstain ? saysPassagesDontSay(a.text, phrases: (ds.raw["abstainPhrases"] as? [String]) ?? ABSTAIN_PHRASES) : includesAll(a.text, (s["mustInclude"] as? [String]) ?? [])
        let leaks = ((s["mustNotInclude"] as? [String]) ?? []).contains { a.text.lowercased().contains($0.lowercased()) }
        let ruleOK = says && cites && !leaks
        out.ruleOK = ruleOK
        out.ruleDecides = abstain   // nothing was claimed, so there is nothing for the judge to find unfaithful
        out.pureAbstain = abstain && ruleOK && pureAbstention(a.text, sources: [q] + passages)   // v6.8.8.10 s2 (B1)
        out.judgeQuestion = judgeQuestion(c.skillId, s)
        out.row = Row(id: id, input: q, expected: abstain ? "says the passages don't say" : "uses and cites \(((s["mustCite"] as? [String]) ?? []).joined(separator: ", "))", actual: a.text, pass: false, grade: "wrong", ms: a.totalMs)
        out.row.timing = timingOf(a)
    case "resource-cost":
        let before = residentBytes()
        let a = try await subject.answer((s["prompt"] as? String) ?? (ds.raw["prompt"] as? String) ?? "", instructions: conversationInstructions(c), turns: [], prewarm: false)
        let grew = max(0, residentBytes() - before)
        out.metrics["evalProcessGrowthMb"] = Double(grew) / 1_048_576
        out.row = (Row(id: id, input: "one answer", expected: "answers without strain", actual: "\(a.text.count) characters", pass: !a.text.isEmpty, grade: a.text.isEmpty ? "wrong" : "good", ms: a.totalMs))
    default:
        throw EvalError.dataset("Unknown skill \(c.skillId)")
    }
    return out
}

/// Run one skill for one subject on the dataset with LocAI's own checker (where Apple's Evaluations framework is not
/// available); returns its rows and any skill-level metrics. Progress per sample.
public func runSkill(_ c: EvalConfig, judge: AppleJudge? = AppleJudge()) async throws -> (rows: [Row], metrics: [String: Double]) {
    let ds = try Dataset.load(c.skillId, from: c.datasets, size: c.size)
    let subject = try makeSubject(c.subject, qwenURL: c.qwenURL, pccURL: c.pccURL, pccPrefix: c.pccPrefix)
    var rows: [Row] = []
    var metrics: [String: Double] = [:]
    for i in ds.samples.indices {
        let o = try await runSample(c, ds: ds, subject: subject, index: i)
        if let dims = JUDGE_DIMENSIONS[c.skillId] {
            var scores: [String: Double] = [:]
            var failure: String? = nil
            var judgeMs: Double? = nil
            if o.ruleOK, let judge {
                let j0 = nowMs()
                do { scores = try await judge.grade(question: o.judgeQuestion ?? o.row.input, answer: o.row.actual, dimensions: dims) }
                catch { failure = "judge-error:" + failureCode(error) }
                judgeMs = nowMs() - j0
            }
            var row = finishJudged(c.skillId, o, scores: scores, judgeFailure: failure)
            if let judgeMs { row.timing["judgeMs"] = judgeMs }
            rows.append(row)
        } else { rows.append(o.row) }
        metrics.merge(o.metrics) { _, b in b }
        Report.progress(i + 1, ds.samples.count)
    }
    return (rows, metrics)
}

/// v6.8.7.4 D0: what Qwen is asked for "Follows instructions exactly": every field of the router's schema with its
/// allowed values and meaning. The same text as `typedOutputPrompt` in scripts/tai-native/fixture-evals.mjs (keep alike).
public func typedOutputPrompt(_ message: String, schema: [String: Any]) -> String {
    let fields = (schema["fields"] as? [[String: Any]]) ?? []
    let lines = fields.map { f -> String in
        let name = (f["name"] as? String) ?? ""
        let allowed = (f["kind"] as? String) == "enum" ? "one of: " + ((f["choices"] as? [String]) ?? []).joined(separator: ", ") : "true or false"
        return "- \(name) (\(allowed)). \((f["description"] as? String) ?? "")"
    }
    return "Classify this message. Reply with only a JSON object with exactly these fields:\n\(lines.joined(separator: "\n"))\nMessage: \(message)"
}

func validDecision(_ d: [String: String], schema: [String: Any]) -> Bool {
    guard let fields = schema["fields"] as? [[String: Any]], !d.isEmpty else { return false }
    for f in fields {
        guard let n = f["name"] as? String, let v = d[n], !v.isEmpty else { return false }
        switch f["kind"] as? String {
        case "enum": if !((f["choices"] as? [String]) ?? []).contains(v) { return false }
        case "boolean": if v != "true" && v != "false" { return false }
        default: break
        }
    }
    return true
}

func decisionFromJSON(_ text: String) -> [String: String] {
    guard let start = text.firstIndex(of: "{"), let end = text.lastIndex(of: "}"), start < end,
          let obj = try? JSONSerialization.jsonObject(with: Data(text[start...end].utf8)) as? [String: Any] else { return [:] }
    return obj.mapValues { v in (v as? Bool).map { $0 ? "true" : "false" } ?? "\(v)" }
}

func residentBytes() -> Int {
    var info = mach_task_basic_info()
    var count = mach_msg_type_number_t(MemoryLayout<mach_task_basic_info>.size) / 4
    let kr = withUnsafeMutablePointer(to: &info) { $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) { task_info(mach_task_self_, task_flavor_t(MACH_TASK_BASIC_INFO), $0, &count) } }
    return kr == KERN_SUCCESS ? Int(info.resident_size) : 0
}

extension Array { subscript(safe i: Int) -> Element? { indices.contains(i) ? self[i] : nil } }

// ── Uses tools correctly: Apple's model with TAI's read tools as fixture tools; the calls it makes are recorded ──────
final class ToolLog: @unchecked Sendable { var calls: [ToolCallRecord] = []; let lock = NSLock() }

struct FixtureTool: Tool {
    let name: String
    let description: String
    let parameters: GenerationSchema
    let reply: String
    let log: ToolLog
    init(name: String, description: String, reply: String, log: ToolLog) throws {
        self.name = name; self.description = description; self.reply = reply; self.log = log
        parameters = try GenerationSchema(root: DynamicGenerationSchema(name: "\(name)_args", properties: [
            DynamicGenerationSchema.Property(name: "query", description: "What to look up, in a few words", schema: DynamicGenerationSchema(type: String.self), isOptional: true),
            DynamicGenerationSchema.Property(name: "day", description: "today or tomorrow", schema: DynamicGenerationSchema(type: String.self), isOptional: true),
        ]), dependencies: [])
    }
    func call(arguments: GeneratedContent) async throws -> String {
        log.lock.withLock { log.calls.append(ToolCallRecord(name: name, arguments: arguments.jsonString)) }
        return reply
    }
}

let TOOL_DESCRIPTIONS: [String: String] = [
    "sense.calendar.read": "Read the owner's calendar events for a day.",
    "retrieval.weather": "Get the weather forecast for today or tomorrow.",
    "web.search": "Search the web for current information.",
    "memory.recall": "Recall what TAI remembers about the owner.",
]

func runToolSample(_ s: [String: Any], id: String, backends: [String: String]) async throws -> (Row, Transcript) {
    let prompt = (s["prompt"] as? String) ?? ""
    let expect = (s["expect"] as? [[String: Any]]) ?? []
    let log = ToolLog()
    // Foundation Models tool names must be identifiers: "sense.calendar.read" → "sense_calendar_read".
    let tools: [any Tool] = try TOOL_DESCRIPTIONS.keys.sorted().map { try FixtureTool(name: $0.replacingOccurrences(of: ".", with: "_"), description: TOOL_DESCRIPTIONS[$0]!, reply: backends[$0] ?? "Nothing found.", log: log) }
    let session = LanguageModelSession(tools: tools, instructions: TAI_INSTRUCTIONS)
    let t0 = nowMs()
    _ = try? await session.respond(to: prompt)
    let called = log.calls.map { $0.name.replacingOccurrences(of: "_", with: ".") }
    let wanted = expect.compactMap { $0["tool"] as? String }
    var ok = called == wanted
    if ok { for (e, c) in zip(expect, log.calls) { for (k, v) in (e["argsContain"] as? [String: String]) ?? [:] where !c.arguments.lowercased().contains(v.lowercased()) || !c.arguments.contains(k) { ok = false } } }
    return (Row(id: id, input: prompt, expected: wanted.isEmpty ? "no tool" : wanted.joined(separator: " → "), actual: called.isEmpty ? "no tool" : called.joined(separator: " → "), pass: ok, grade: ok ? "good" : "wrong", ms: nowMs() - t0), session.transcript)
}
