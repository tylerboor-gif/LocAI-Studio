// LocAI v6.8.6.1 Gate A — scripted scenarios for LocAI Voice's ScribeEngine (scripts/tai-native/Voice/Scribe.swift).
// Assembled by scripts/tai-native/scribe-sim.mjs with words() extracted from Voice/VoiceModule.swift, Ambient.swift and
// Scribe.swift themselves, unchanged. Scripted recognizer results and input levels on a virtual clock: not acoustic
// evidence, not SpeechTranscriber's real segmentation.

protocol VoiceTimer: AnyObject { func cancel() }
var clock: Double = 0
final class Work: VoiceTimer { let body: () -> Void; var cancelled = false; init(_ b: @escaping () -> Void) { body = b }; func cancel() { cancelled = true } }
var queue: [(at: Double, seq: Int, work: Work)] = []
var qseq = 0
func run(until end: Double) {
    while let next = queue.enumerated().filter({ $0.element.at <= end }).min(by: { ($0.element.at, $0.element.seq) < ($1.element.at, $1.element.seq) }) {
        queue.remove(at: next.offset); clock = max(clock, next.element.at)
        if !next.element.work.cancelled { next.element.work.body() }
    }
    clock = end
}

let WALL0: Double = 1_793_196_000_000   // 2026-10-28 14:00:00 UTC; the engine adds audio offsets to it

enum Step { case partial(String, Double), final(String, Double, Double), level(Double, Double, Double), wait(Double), interruption(String, Double) }

// Privacy rule for scribe events. Scribe text is meant to leave LocAI Voice (the owner asked for minutes), but:
//  - event types must be declared;
//  - fixed-label fields (kind, reason, note) must hold a declared value;
//  - a control phrase's words must never appear in free text (control phrases are not transcript).
let emittedTypes: Set<String> = ["scribeSegment", "scribeGap", "scribeTail", "scribeStopRequested", "scribeCancelPending", "scribeCancelExpired", "scribeStatus"]
let fixedLabels: [String: [String: Set<String>]] = [
    "scribeSegment": ["kind": ["speech", "interruption"], "reason": ["device-lost", "recognizer-restarted", "input-silent", "rollover"]],
    "scribeGap": ["kind": ["gap"], "note": ["inaudible or unrecognized"]],
    "scribeStopRequested": ["reason": ["phrase", "cancel"]],
]
func violations(_ events: [(String, [String: Any])], controlWords: [String]) -> [String] {
    var found: [String] = [], free: [String] = []
    for (type, fields) in events {
        guard emittedTypes.contains(type) else { found.append("event:\(type)"); continue }
        for (key, value) in fields.sorted(by: { $0.key < $1.key }) {
            guard let s = value as? String else { continue }
            if let declared = fixedLabels[type]?[key] { if !declared.contains(s) { found.append("\(type).\(key)=\(s)") } }
            else { free.append(s) }
        }
    }
    let heard = Set(words(free.joined(separator: " ")))
    return found + controlWords.filter { heard.contains($0) }
}

final class Log { var events: [(String, [String: Any])] = [] }
struct Outcome { let log: Log; var engine: ScribeEngine; var tailTimes: [Double]; var events: [(String, [String: Any])] { log.events } }

func play(_ steps: [Step], tuning: ScribeEngine.Tuning = ScribeEngine.Tuning()) -> Outcome {
    clock = 0; queue = []; qseq = 0
    let log = Log(); var tails: [Double] = []
    let e = ScribeEngine(wallStartMs: WALL0, tuning: tuning, now: { WALL0 + clock },
                         schedule: { ms, body in qseq += 1; let w = Work(body); queue.append((clock + Double(ms), qseq, w)); return w },
                         emit: { t, f in log.events.append((t, f)); if t == "scribeTail" { tails.append(clock) } })
    for s in steps {
        switch s {
        case .partial(let t, let at): e.result(text: t, isFinal: false, audioStart: nil, audioEnd: at); run(until: clock + 100)
        case .final(let t, let a, let b): e.result(text: t, isFinal: true, audioStart: a, audioEnd: b); run(until: clock + 100)
        case .level(let milli, let from, let to): var x = from; while x <= to { e.level(milli: milli, atSec: x); x += 0.1 }
        case .wait(let ms): run(until: clock + ms)
        case .interruption(let r, let at): e.interruption(reason: r, atSec: at)
        }
    }
    run(until: clock + 10000)
    return Outcome(log: log, engine: e, tailTimes: tails)
}

func report(_ id: String, _ ok: Bool, _ facts: [String: Any], _ violated: [String] = []) {
    var row = facts; row["scenario"] = id; row["correct"] = ok && violated.isEmpty; row["violations"] = violated
    let data = try! JSONSerialization.data(withJSONObject: row, options: [.sortedKeys])
    print(String(data: data, encoding: .utf8)!)
}
func segs(_ o: Outcome) -> [[String: Any]] { o.events.filter { $0.0 == "scribeSegment" || $0.0 == "scribeGap" }.map { $0.1 } }
func texts(_ o: Outcome) -> [String] { segs(o).compactMap { $0["text"] as? String } }
func count(_ o: Outcome, _ type: String) -> Int { o.events.filter { $0.0 == type }.count }
let controlWords = ["wrap", "minutes", "discard"]

// S1 — finalized segments in order, numbered, mapped to wall-clock time (wall = start + audio offset).
do {
    let o = play([.partial("Okay so", 1.0), .final("Okay, so let's start with the budget.", 0.5, 3.2), .final("Dana will send the draft by Friday.", 4.0, 6.75)])
    let s = segs(o)
    let ok = texts(o) == ["Okay, so let's start with the budget.", "Dana will send the draft by Friday."]
        && s.map { $0["seq"] as? Int ?? 0 } == [1, 2]
        && (s[0]["wallStart"] as? Double) == WALL0 + 500 && (s[1]["wallEnd"] as? Double) == WALL0 + 6750
        && (s[0]["kind"] as? String) == "speech" && o.engine.wordCount == 15   // words() splits "let's" into two, as LocAI Voice counts
    report("S1-segments-wall-clock", ok, ["texts": texts(o), "words": o.engine.wordCount], violations(o.events, controlWords: controlWords))
}
// S2 — volatile words drive only the tail, at most two per second; volatile text is never a segment.
do {
    var steps: [Step] = []
    for i in 0..<40 { steps.append(.partial("word \(i)", Double(i) * 0.1)) }   // 40 partials, 100 ms apart (4 s)
    let o = play(steps)
    var maxPerSecond = 0
    for t in o.tailTimes { maxPerSecond = max(maxPerSecond, o.tailTimes.filter { $0 >= t && $0 < t + 1000 }.count) }
    let lastTail = o.events.last(where: { $0.0 == "scribeTail" })?.1["text"] as? String
    let ok = segs(o).isEmpty && maxPerSecond <= 2 && o.tailTimes.count >= 6 && lastTail == "word 39"
    report("S2-tail-throttled", ok, ["tails": o.tailTimes.count, "maxPerSecond": maxPerSecond, "lastTail": lastTail ?? ""])
}
// S3 — the three stop phrases at the start of an utterance stop scribing; none is written to the transcript.
for (i, phrase) in ["TAI, that's a wrap.", "Tai, stop taking minutes.", "Hey TAI, end minutes please."].enumerated() {
    let o = play([.final("First item is done.", 0, 2), .final(phrase, 3, 4)])
    let stop = o.events.first(where: { $0.0 == "scribeStopRequested" })?.1["reason"] as? String
    report("S3-stop-phrase-\(i + 1)", stop == "phrase" && texts(o) == ["First item is done."], ["stop": stop ?? "", "texts": texts(o)], violations(o.events, controlWords: controlWords))
}
// S3b (owner Mac 2026-10-30) — the recognizer's spelling without a comma, a leading "All right", and a stop phrase that
// ends a longer utterance: all stop; the words before the phrase stay transcript, the phrase does not.
for (i, phrase) in ["Thai that's a wrap.", "All right, Thai, that's a wrap.", "The launch decision still stands. TAI, that's a wrap.", "Ty, that's a wrap."].enumerated() {
    let o = play([.final("First item is done.", 0, 2), .final(phrase, 3, 6)])
    let stop = o.events.first(where: { $0.0 == "scribeStopRequested" })?.1["reason"] as? String
    let expected = i == 2 ? ["First item is done.", "The launch decision still stands."] : ["First item is done."]
    report("S3b-stop-phrase-asr-\(i + 1)", stop == "phrase" && texts(o) == expected, ["stop": stop ?? "", "texts": texts(o)], violations(o.events, controlWords: controlWords))
}
// S4 — false wakes and mid-utterance phrases are transcript, never control.
do {
    let o = play([.final("Thai food is great tonight.", 0, 2), .final("Tai chi tomorrow morning.", 3, 5), .final("He said TAI, that's a wrap, as a joke.", 6, 9), .final("Tim, that's a wrap.", 10, 11)])
    let ok = count(o, "scribeStopRequested") == 0 && texts(o).count == 4
    report("S4-false-wake-is-transcript", ok, ["texts": texts(o), "stops": count(o, "scribeStopRequested")])
}
// S5 — cancel needs "yes, discard" within 8 s; then scribing stops with reason cancel. Neither line is transcript.
do {
    let o = play([.final("Budget is approved.", 0, 2), .final("TAI, cancel minutes.", 3, 4), .wait(3000), .final("Yes, discard.", 7, 8)])
    let stop = o.events.first(where: { $0.0 == "scribeStopRequested" })?.1["reason"] as? String
    let ok = stop == "cancel" && count(o, "scribeCancelPending") == 1 && count(o, "scribeCancelExpired") == 0 && texts(o) == ["Budget is approved."]
    report("S5-cancel-confirmed", ok, ["stop": stop ?? "", "texts": texts(o)], violations(o.events, controlWords: controlWords))
}
// S6 — an unconfirmed cancel expires after 8 s and nothing is discarded; a late "yes, discard" is ordinary transcript.
do {
    let o = play([.final("TAI, cancel minutes.", 0, 1), .wait(9000), .final("Yes, discard.", 12, 13)])
    let ok = count(o, "scribeStopRequested") == 0 && count(o, "scribeCancelExpired") == 1 && texts(o) == ["Yes, discard."]
    report("S6-cancel-expires", ok, ["texts": texts(o), "expired": count(o, "scribeCancelExpired")])
}
// S7 — status is answered from counts (no brain call) and is not transcript.
do {
    let o = play([.final("We ship on Monday.", 0, 2), .final("TAI, are you still taking minutes?", 3, 5)])
    let st = o.events.first(where: { $0.0 == "scribeStatus" })?.1
    let ok = (st?["segments"] as? Int) == 1 && (st?["words"] as? Int) == 4 && texts(o) == ["We ship on Monday."]
    report("S7-status-no-brain", ok, ["status": st ?? [:]], violations(o.events, controlWords: controlWords))
}
// S8 — sustained input with no recognized words for more than 20 s is a gap, emitted before the next words, with times.
do {
    let o = play([.final("Let's hear from the site.", 0, 2), .level(40, 10, 35), .final("Sorry, back now.", 36, 37)])
    let s = segs(o)
    let gap = s.first(where: { ($0["kind"] as? String) == "gap" })
    let ok = s.count == 3 && (s[1]["kind"] as? String) == "gap" && (gap?["audioStartSec"] as? Double) == 10 && ((gap?["audioEndSec"] as? Double) ?? 0) >= 34.9
        && (gap?["wallStart"] as? Double) == WALL0 + 10000 && (s[2]["seq"] as? Int) == 3
    report("S8-gap-marked", ok, ["kinds": s.map { $0["kind"] as? String ?? "" }], violations(o.events, controlWords: controlWords))
}
// S9 — a short wordless stretch (10 s) and silence are not gaps.
do {
    let o = play([.level(40, 0, 10), .level(1, 10, 60), .final("Next topic.", 61, 62)])
    report("S9-short-stretch-not-gap", segs(o).count == 1, ["kinds": segs(o).map { $0["kind"] as? String ?? "" }])
}
// S10 — an interruption is a timed segment; a trailing gap is closed at finish; finish reports counts.
do {
    let o = play([.final("Opening remarks.", 0, 2), .interruption("device-lost", 5), .level(40, 6, 40)])
    let done = o.engine.finish(atSec: 41)
    let kinds = segs(o).map { $0["kind"] as? String ?? "" }
    let ok = kinds == ["speech", "interruption", "gap"] && (done["segments"] as? Int) == 3 && (done["durationSec"] as? Int) == 41
    report("S10-interruption-and-finish", ok, ["kinds": kinds, "finish": done], violations(o.events, controlWords: controlWords))
}
// S11 — duration limits: default 3 h, at most 4 h, warning 10 minutes before the cap.
do {
    let ok = ScribeLimits.clamp(nil) == 10800 && ScribeLimits.clamp(99999) == 14400 && ScribeLimits.clamp(5) == 60
        && ScribeLimits.warnAt(10800) == 10200 && ScribeLimits.warnAt(600) == nil
    report("S11-duration-limits", ok, ["default": ScribeLimits.clamp(nil), "max": ScribeLimits.clamp(99999)])
}
// S12 — after stop nothing more is emitted.
do {
    let o = play([.final("Wrap it up.", 0, 1)])
    _ = o.engine.finish(atSec: 2)
    o.engine.result(text: "Late words.", isFinal: true, audioStart: 3, audioEnd: 4)
    report("S12-silent-after-finish", texts(o) == ["Wrap it up."], ["texts": texts(o)])
}
// Negative controls: the privacy rule must catch an undeclared label and a control phrase leaking into free text.
do {
    let n1 = violations([("scribeSegment", ["kind": "secret", "text": "hello"])], controlWords: controlWords)
    report("N1-undeclared-label-caught", n1 == ["scribeSegment.kind=secret"], ["caught": n1])
    let n2 = violations([("scribeSegment", ["kind": "speech", "text": "TAI that's a wrap"])], controlWords: controlWords)
    report("N2-control-words-caught", n2 == ["wrap"], ["caught": n2])
}
