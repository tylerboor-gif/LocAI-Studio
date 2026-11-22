// LocAI v6.8.5 M9 — scripted scenarios for LocAI Voice's AmbientEngine (scripts/tai-native/Voice/Ambient.swift).
// Assembled by scripts/tai-native/ambient-sim.mjs with words() extracted from Voice/VoiceModule.swift and Ambient.swift
// itself, unchanged. Scripted recognizer results and sound-classifier windows on a virtual clock: not acoustic evidence.

protocol VoiceTimer: AnyObject { func cancel() }
var clock: Double = 0
final class Work: VoiceTimer { let body: () -> Void; var cancelled = false; init(_ b: @escaping () -> Void) { body = b }; func cancel() { cancelled = true } }
var queue: [(at: Double, seq: Int, work: Work)] = []
var seq = 0
func run(until end: Double) {
    while let next = queue.enumerated().filter({ $0.element.at <= end }).min(by: { ($0.element.at, $0.element.seq) < ($1.element.at, $1.element.seq) }) {
        queue.remove(at: next.offset); clock = max(clock, next.element.at)
        if !next.element.work.cancelled { next.element.work.body() }
    }
    clock = end
}

/* v6.8.6 F3 — the playback, reply, echo and reset steps used by E15/E16 (engagement after playback). The runner switch below handles each. */
enum Step { case partial(String), final(String), music(Double, Double), wait(Double), speaking(Bool), playbackStart, playbackEnd(Bool), replyEnd, echo(Bool), reset }
struct Expect { var finals: [String] = []; var wakes = 0; var discardedMusic = 0; var counters: [String: Int] = [:]; var stubs: [String]? = nil }

// Leak rule. Every string an engine event carries is one of three things:
//  - a fixed label: an enumerated code the engine emits, checked against the declared set below (never scanned as words);
//  - a turn id: ambient-u<number>;
//  - free text: anything else, including text, partial and transcript, scanned for words of unaddressed utterances.
// Event types outside emittedTypes are leaks. Labels were read from every emit(...) call in scripts/tai-native/Voice/Ambient.swift.
let emittedTypes: Set<String> = ["ambientEngagement", "ambientWake", "ambientDiscarded", "ambientEndRequested", "final", "ambientWakeTest"]
let fixedLabels: [String: [String: Set<String>]] = [
    "ambientEngagement": ["reason": ["wake", "maximum", "playback-cancelled", "playback-completed", "inactivity", "owner", "stopped", "recognition-timeout", "bare-wake-timeout"]],
    "ambientDiscarded": ["reason": ["music"]],
]
func isTurnId(_ s: String) -> Bool {
    let n = s.dropFirst("ambient-u".count)
    return s.hasPrefix("ambient-u") && !n.isEmpty && n.allSatisfy { $0.isASCII && $0.isNumber }
}
/// What leaked in one run. An undeclared event type, a fixed label outside its declared set, or a malformed turn id is a leak;
/// so is any word of an unaddressed utterance that appears in free text.
func leaks(_ events: [(String, [String: Any])], unaddressed: [String], addressed: Set<String>) -> [String] {
    var found: [String] = [], freeText: [String] = []
    for (type, fields) in events {
        guard emittedTypes.contains(type) else { found.append("event:\(type)"); continue }
        for (key, value) in fields.sorted(by: { $0.key < $1.key }) {
            guard let s = value as? String else { continue }
            if let declared = fixedLabels[type]?[key] { if !declared.contains(s) { found.append("\(type).\(key)=\(s)") } }
            else if key == "turnId" { if !isTurnId(s) { found.append("turnId=\(s)") } }
            else { freeText.append(s) }
        }
    }
    let heard = Set(words(freeText.joined(separator: " ")))
    return found + unaddressed.filter { !addressed.contains($0) && !AmbientEngine.taiSpellings.contains($0) && $0 != "hey" && heard.contains($0) }
}

func scenario(_ id: String, _ steps: [Step], _ expect: Expect, phrases: [[String]]? = nil, wakeTest: Bool = false) {
    clock = 0; queue = []; seq = 0
    var events: [(String, [String: Any])] = []
    var speaking = false, echo = false
    var tuning = AmbientEngine.Tuning(); if let p = phrases { tuning.wakePhrases = p }
    tuning.wakeTest = wakeTest
    let a = AmbientEngine(tuning: tuning, now: { clock }, schedule: { ms, body in seq += 1; let w = Work(body); queue.append((clock + Double(ms), seq, w)); return w }, emit: { t, f in events.append((t, f)) })
    a.speaking = { speaking }
    a.echo = { _ in echo }
    for s in steps {
        switch s {
        case .partial(let t): a.result(text: t, isFinal: false); run(until: clock + 200)
        case .final(let t): a.result(text: t, isFinal: true); run(until: clock + 100)
        case .music(let m, let sp): a.sound(music: m, speech: sp)
        case .wait(let ms): run(until: clock + ms)
        case .speaking(let on): speaking = on
        case .playbackStart:
            if let turn = events.last(where: { $0.0 == "final" })?.1["turnId"] as? String { a.playbackStarted(turnId: turn) }
        case .playbackEnd(let completed):
            if let turn = events.last(where: { $0.0 == "final" })?.1["turnId"] as? String { a.playbackFinished(turnId: turn, completed: completed) }
        case .replyEnd:
            if let turn = events.last(where: { $0.0 == "final" })?.1["turnId"] as? String { a.replyEnded(turnId: turn) }
        case .reset: a.reset()
        case .echo(let on): echo = on
        }
    }
    run(until: clock + 5000)
    let finals = events.filter { $0.0 == "final" }.map { $0.1["text"] as? String ?? "" }
    let wakes = events.filter { $0.0 == "ambientWake" }.count
    let discarded = events.filter { $0.0 == "ambientDiscarded" }.count
    // Nothing that was not addressed may appear in any emitted field (see leaks()).
    let addressedWords = Set(expect.finals.flatMap { words($0) })
    let unaddressed = steps.compactMap { s -> String? in if case .final(let t) = s { return t }; if case .partial(let t) = s { return t }; return nil }
        .flatMap { words($0) }
    let leaked = leaks(events, unaddressed: unaddressed, addressed: addressedWords)
    var ok = finals == expect.finals && wakes == expect.wakes && discarded == expect.discardedMusic && leaked.isEmpty
    for (k, v) in expect.counters where (a.counters[k] ?? 0) != v { ok = false }
    // v6.8.8 Gate T (item 3): the wake test's misses carry letter stubs only (the leak rule above also scans them as free text).
    if let want = expect.stubs {
        let got = events.filter { $0.0 == "ambientWakeTest" }.compactMap { $0.1["stub"] as? String }
        if got != want { ok = false }
    }
    let row: [String: Any] = ["scenario": id, "correct": ok, "finals": finals, "wakes": wakes, "musicDiscarded": discarded, "counters": a.counters, "leaked": leaked]
    let data = try! JSONSerialization.data(withJSONObject: row, options: [.sortedKeys])
    print(String(data: data, encoding: .utf8)!)
}

scenario("A1-unaddressed-dropped", [.partial("I need to"), .partial("I need to finish this mix"), .final("I need to finish this mix.")], Expect(counters: ["unaddressedDiscarded": 1]))
scenario("A2-thai-food-does-not-wake", [.partial("Thai food"), .final("Thai food is great tonight.")], Expect(counters: ["unaddressedDiscarded": 1, "wakes": 0]))
scenario("A3-tai-chi-does-not-wake", [.final("Tai chi tomorrow morning.")], Expect(counters: ["unaddressedDiscarded": 1]))
scenario("A4-ty-is-the-owner-not-tai", [.final("Ty, can you pass the cable?")], Expect(counters: ["unaddressedDiscarded": 1]))
scenario("A5-hey-tai-question", [.partial("Hey"), .partial("Hey Tai"), .partial("Hey Tai what time"), .final("Hey Tai, what time is it?")], Expect(finals: ["what time is it?"], wakes: 1, counters: ["addressedTurns": 1]))
scenario("A6-tie-comma-spelling-wakes", [.final("Tie, are you there?")], Expect(finals: ["are you there?"], wakes: 1))
scenario("A7-bare-wake-addresses-next", [.final("Tai."), .wait(1500), .final("Remind me about the mix.")], Expect(finals: ["Remind me about the mix."], wakes: 1, counters: ["bareWakes": 1, "addressedTurns": 1]))
scenario("A8-bare-wake-window-expires", [.final("Tai."), .wait(9000), .final("Remind me about the mix.")], Expect(wakes: 1, counters: ["bareWakes": 1, "unaddressedDiscarded": 1]))
scenario("A9-music-gates-wake", [.music(0.9, 0.1), .final("Hey Tai, turn it up.")], Expect(wakes: 1, discardedMusic: 1, counters: ["musicGated": 1]))
scenario("A10-music-long-before-does-not-gate", [.music(0.9, 0.1), .wait(4000), .final("Hey Tai, turn it up.")], Expect(finals: ["turn it up."], wakes: 1))
scenario("A11-speech-over-music-not-music", [.music(0.7, 0.6), .final("Hey Tai, what key is this?")], Expect(finals: ["what key is this?"], wakes: 1))
scenario("A12-ignored-while-speaking", [.speaking(true), .partial("Hey Tai is"), .final("Hey Tai is what you call me."), .speaking(false)], Expect(counters: ["ignoredWhileSpeaking": 1, "wakes": 0]))
scenario("A13-unaddressed-then-addressed", [.final("my bank pin is four four seven one."), .wait(1500), .final("Hey Tai, add milk to the list.")], Expect(finals: ["add milk to the list."], wakes: 1, counters: ["unaddressedDiscarded": 1, "addressedTurns": 1]))
// Gate C: why an utterance did not wake TAI (categories of the wake vocabulary only; never its words).
scenario("C1-hey-ty-is-rejected-and-says-so", [.final("Hey Ty, what time is it?")], Expect(counters: ["unaddressedDiscarded": 1, "reject.greeting-then-ty": 1, "utteranceWords.4-10": 1]))
scenario("C2-ty-first", [.final("Ty what time is it")], Expect(counters: ["reject.ty-first": 1]))
scenario("C3-tai-without-punctuation", [.final("Tai what time is it")], Expect(counters: ["reject.tai-not-standalone": 1]))
scenario("C4-wake-later-in-utterance", [.final("Okay so then hey Tai what time is it")], Expect(counters: ["reject.tai-or-ty-later": 1]))
scenario("C5-spelled-letters", [.final("T A I, what time is it?")], Expect(counters: ["reject.spelled-letters": 1]))
scenario("C6-plain-speech", [.final("I need to finish this mix.")], Expect(counters: ["reject.no-wake-word": 1]))
scenario("C7-hey-thai-wakes", [.final("Hey Thai, what time is it?")], Expect(finals: ["what time is it?"], wakes: 1))

// Totals outlive one arm, and turn ids never repeat across arms.
do {
    let totals = AmbientTotals()
    var ids: [String] = []
    for _ in 0..<2 {
        clock = 0; queue = []
        let a = AmbientEngine(totals: totals, now: { clock }, schedule: { ms, body in seq += 1; let w = Work(body); queue.append((clock + Double(ms), seq, w)); return w }, emit: { t, f in if t == "final", let id = f["turnId"] as? String { ids.append(id) } })
        a.result(text: "Hey Tai, what time is it?", isFinal: true); run(until: 5000)
        a.result(text: "Thai food is great.", isFinal: true); run(until: 10000)
    }
    let ok = totals.counts["wakes"] == 2 && totals.counts["unaddressedDiscarded"] == 2 && Set(ids).count == 2
    let data = try! JSONSerialization.data(withJSONObject: ["scenario": "C8-totals-across-arms", "correct": ok, "finals": ids, "wakes": totals.counts["wakes"] ?? 0, "musicDiscarded": 0, "counters": totals.counts, "leaked": [String]()], options: [.sortedKeys])
    print(String(data: data, encoding: .utf8)!)
}

// Gate D: the owner opted in to "Hey Ty" (Apple's recognizer writes TAI as their name). Two words only: "Ty" alone,
// and "Ty" at the start without "Hey", still never wake TAI.
let optedIn: [[String]] = [["hey", "tai"], ["tai"], ["hey", "ty"]]
scenario("D1-hey-ty-opted-in-wakes", [.final("Hey Ty, what time is it?")], Expect(finals: ["what time is it?"], wakes: 1, counters: ["wake.hey-ty": 1, "addressedTurns": 1]), phrases: optedIn)
scenario("D2-ty-alone-never-wakes", [.final("Ty, can you pass the cable?")], Expect(counters: ["unaddressedDiscarded": 1, "reject.ty-first": 1]), phrases: optedIn)
scenario("D3-hey-ty-not-opted-in", [.final("Hey Ty, what time is it?")], Expect(counters: ["reject.greeting-then-ty": 1]))
scenario("D4-hey-tai-still-wakes-when-opted-in", [.final("Hey Tai, what time is it?")], Expect(finals: ["what time is it?"], wakes: 1, counters: ["wake.hey-tai": 1]), phrases: optedIn)
scenario("D5-hey-ty-music-still-gated", [.music(0.9, 0.1), .final("Hey Ty, turn it up.")], Expect(wakes: 1, discardedMusic: 1, counters: ["musicGated": 1]), phrases: optedIn)

// v6.8.5.4 — actual engine, virtual recognition/playback clock. No acoustic acceptance implied.
scenario("E1-wake-answer-followups", [.final("Hey Tai, first question"), .wait(1200), .playbackStart, .speaking(true), .wait(25000), .speaking(false), .playbackEnd(true), .replyEnd, .wait(18000), .final("second question"), .wait(1200), .playbackStart, .playbackEnd(true), .replyEnd, .wait(18000), .final("third question")], Expect(finals: ["first question", "second question", "third question"], wakes: 1, counters: ["engagedFollowUpTurns": 2, "wakeQualifiedTurns": 1]))
scenario("E2-generation-is-not-playback", [.final("Hey Tai, first question"), .wait(1200), .replyEnd, .final("unrelated words")], Expect(finals: ["first question"], wakes: 1, counters: ["unaddressedDiscarded": 1]))
scenario("E3-expired-followup-discarded", [.final("Hey Tai, first question"), .wait(1200), .playbackStart, .playbackEnd(true), .replyEnd, .wait(21000), .final("unrelated words")], Expect(finals: ["first question"], wakes: 1, counters: ["unaddressedDiscarded": 1]))
scenario("E4-five-minute-cap", [.final("Hey Tai, first question"), .wait(1200), .playbackStart, .speaking(true), .wait(301000), .speaking(false), .playbackEnd(true), .replyEnd, .final("unrelated words")], Expect(finals: ["first question"], wakes: 1, counters: ["unaddressedDiscarded": 1]))
scenario("E5-reset-revokes-late-completion", [.final("Hey Tai, first question"), .wait(1200), .playbackStart, .reset, .playbackEnd(true), .replyEnd, .final("unrelated words")], Expect(finals: ["first question"], wakes: 1))
scenario("E6-playback-cancel-fails-closed", [.final("Hey Tai, first question"), .wait(1200), .playbackStart, .playbackEnd(false), .replyEnd, .final("unrelated words")], Expect(finals: ["first question"], wakes: 1, counters: ["unaddressedDiscarded": 1]))
scenario("E7-own-voice-in-engagement", [.final("Hey Tai, first question"), .wait(1200), .playbackStart, .speaking(true), .final("private echo"), .wait(1200), .speaking(false), .playbackEnd(true), .replyEnd], Expect(finals: ["first question"], wakes: 1, counters: ["ignoredWhileSpeaking": 1]))
scenario("E8-music-in-engagement", [.final("Hey Tai, first question"), .wait(1200), .playbackStart, .playbackEnd(true), .replyEnd, .music(0.9, 0.1), .final("private music")], Expect(finals: ["first question"], wakes: 1, discardedMusic: 1, counters: ["musicGated": 1]))
scenario("E9-thats-all-returns-ambient", [.final("Hey Tai, first question"), .wait(1200), .playbackStart, .playbackEnd(true), .replyEnd, .final("That's all"), .wait(1200), .final("unrelated words")], Expect(finals: ["first question"], wakes: 1, counters: ["unaddressedDiscarded": 1]))
scenario("E10-stop-listening-ends", [.final("Hey Tai, first question"), .wait(1200), .playbackStart, .playbackEnd(true), .replyEnd, .final("Stop listening"), .wait(1200), .final("unrelated words")], Expect(finals: ["first question"], wakes: 1, counters: ["unaddressedDiscarded": 1]))
scenario("E11-expired-rewake", [.final("Hey Tai, first question"), .wait(1200), .playbackStart, .playbackEnd(true), .replyEnd, .wait(21000), .final("Hey Tai, renewed question")], Expect(finals: ["first question", "renewed question"], wakes: 2))
scenario("E12-revised-wake-rejected", [.partial("Hey Tai private"), .partial("Hey time private words"), .final("Hey time private words")], Expect(wakes: 1, counters: ["unaddressedDiscarded": 1]))

scenario("E13-provisional-pause-never-answers", [.partial("Hey Tai first"), .wait(5000), .partial("Hey Tai first question continued"), .wait(5000), .final("Hey Tai first question continued fully")], Expect(finals: ["first question continued fully"], wakes: 1, counters: ["addressedTurns": 1]))

scenario("E14-delayed-own-echo-rejected", [.final("Hey Tai first question"), .wait(1200), .playbackStart, .playbackEnd(true), .replyEnd, .echo(true), .final("private echo")], Expect(finals: ["first question"], wakes: 1, counters: ["echoGated": 1]))

scenario("E15-start-before-deadline-can-finish", [.final("Hey Tai first question"), .wait(1200), .playbackStart, .playbackEnd(true), .replyEnd, .wait(19000), .partial("second"), .wait(2000), .final("second question fully")], Expect(finals: ["first question", "second question fully"], wakes: 1, counters: ["engagedFollowUpTurns": 1]))
scenario("E16-stalled-provisional-returns-ambient", [.final("Hey Tai first question"), .wait(1200), .playbackStart, .playbackEnd(true), .replyEnd, .partial("unrelated"), .wait(9000), .final("private words")], Expect(finals: ["first question"], wakes: 1, counters: ["unaddressedDiscarded": 1]))

// v6.8.8 Gate T (item 3): the wake test. Nothing becomes a turn (not even after a bare wake phrase); a miss carries only the
// first letters of the word where the name was expected, never a whole word ("So" gives "s").
scenario("T1-wake-test-counts-and-stubs", [.final("Hey Tia."), .wait(1500), .final("Hey tea, what time is it?"), .wait(1500), .final("So anyway the mix is done."), .wait(1500), .final("Hey Tia, what time is it?")],
         Expect(wakes: 2, counters: ["wakeTest.wakes": 2, "wakeTest.misses": 2, "addressedTurns": 0, "bareWakes": 0], stubs: ["te", "s"]), phrases: [["hey", "tia"]], wakeTest: true)

// Negative controls for the leak rule itself. The engine never emits either shape, so the events are synthetic: a control
// is correct when the rule CATCHES it. A rule that let either through would be weaker than the privacy contract.
func control(_ id: String, _ events: [(String, [String: Any])], unaddressed: [String]) {
    let caught = leaks(events, unaddressed: unaddressed, addressed: [])
    let row: [String: Any] = ["scenario": id, "correct": !caught.isEmpty, "finals": [String](), "wakes": 0, "musicDiscarded": 0, "counters": [String: Int](), "leaked": [String](), "caught": caught]
    print(String(data: try! JSONSerialization.data(withJSONObject: row, options: [.sortedKeys]), encoding: .utf8)!)
}
control("N1-unaddressed-word-in-free-text-fails", [("final", ["turnId": "ambient-u1", "text": "private note"])], unaddressed: ["private", "note"])
control("N2-fixed-label-outside-set-fails", [("ambientDiscarded", ["reason": "private"])], unaddressed: ["private"])
