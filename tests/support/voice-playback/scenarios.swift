// LocAI v6.8.6.1 Gate F — scripted scenarios for generated-speech bookkeeping (scripts/tai-native/Voice/GeneratedPlayback.swift,
// unchanged). Assembled by scripts/tai-native/playback-sim.mjs. Sample counts, not audio: not acoustic evidence.

func report(_ id: String, _ ok: Bool, _ facts: [String: Any]) {
    var row = facts; row["scenario"] = id; row["correct"] = ok
    print(String(data: try! JSONSerialization.data(withJSONObject: row, options: [.sortedKeys]), encoding: .utf8)!)
}
let text = "Dana will send the revised draft by Friday."

// P1 — in-order chunks accumulate; complete only after "last" AND everything received has played.
do {
    var s = GeneratedSentence(id: "u1", text: text, replyId: "r1", final: false, sampleRate: 24000)
    let a = s.accept(seq: 1, samples: 9600, last: false), b = s.accept(seq: 2, samples: 9600, last: false)
    s.playedSamples = 19200
    let notYet = s.complete
    let c = s.accept(seq: 3, samples: 4800, last: true)
    let stillNot = s.complete
    s.playedSamples = 24000
    report("P1-complete-needs-last-and-played", a && b && c && !notYet && !stillNot && s.complete && s.heardChars() == text.count, ["receivedSec": s.receivedSec])
}
// P2 — out-of-order or duplicate chunks are refused.
do {
    var s = GeneratedSentence(id: "u2", text: text, replyId: nil, final: true, sampleRate: 24000)
    let dup = s.accept(seq: 1, samples: 100, last: false) && !s.accept(seq: 1, samples: 100, last: false)
    let gap = !s.accept(seq: 3, samples: 100, last: false)
    report("P2-order-enforced", dup && gap && s.receivedSamples == 100, [:])
}
// P3 — heard text is proportional, whole words only, and never the whole sentence before it completes.
do {
    var s = GeneratedSentence(id: "u3", text: text, replyId: nil, final: false, sampleRate: 24000)
    _ = s.accept(seq: 1, samples: 24000, last: false)
    s.playedSamples = 12000
    let half = String(text.prefix(s.heardChars()))
    s.playedSamples = 24000
    let allButNotLast = s.heardChars()
    _ = s.accept(seq: 2, samples: 0, last: true)
    let full = s.heardChars()
    let ok = !half.isEmpty && text.hasPrefix(half) && (half.last.map { !$0.isWhitespace } ?? true) && text.dropFirst(half.count).first.map { $0.isWhitespace } == true
        && allButNotLast < text.count && full == text.count
    report("P3-proportional-whole-words", ok, ["half": half, "beforeComplete": allButNotLast, "full": full])
}
// P4 — nothing played → nothing heard; a stop mid-way reports the estimate at that moment.
do {
    var s = GeneratedSentence(id: "u4", text: text, replyId: nil, final: false, sampleRate: 24000)
    let none = s.heardChars()
    _ = s.accept(seq: 1, samples: 48000, last: true)
    s.playedSamples = 6000
    let quarter = String(text.prefix(s.heardChars()))
    report("P4-stop-estimate", none == 0 && quarter.split(separator: " ").count >= 1 && quarter.count < text.count / 2, ["quarter": quarter])
}
// P5 — the cut is at a word boundary for any fraction; 0 and 1 are exact.
do {
    var ok = proportionalHeardChars(text, fraction: 0) == 0 && proportionalHeardChars(text, fraction: 1) == text.count
    for f in stride(from: 0.05, to: 1.0, by: 0.05) { let n = proportionalHeardChars(text, fraction: f); if n > 0 && n < text.count && !Array(text)[n].isWhitespace { ok = false } }
    report("P5-word-boundary", ok, [:])
}
// P6 — ended sentences drop late chunks; the list is bounded.
do {
    var e = EndedSentences()
    for i in 0..<100 { e.add("x\(i)") }
    report("P6-ended-bounded", e.contains("x99") && !e.contains("x0"), [:])
}
// P7 — the player's position is progress only: it moves what was heard, never the end. A sentence is complete only when
// every buffer has completed (playedSamples), however far the position has run.
do {
    var s = GeneratedSentence(id: "u7", text: text, replyId: nil, final: false, sampleRate: 24000)
    _ = s.accept(seq: 1, samples: 24000, last: true)
    s.positionSamples = 24000; s.playedSamples = 12000
    let notDone = !s.complete, heardAtPosition = s.heardChars()
    s.playedSamples = 24000
    report("P-position-is-progress-only", notDone && heardAtPosition == text.count && s.complete && s.heardChars() == text.count, ["heardAtPosition": heardAtPosition])
}
