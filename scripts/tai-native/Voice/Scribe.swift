// LocAI v6.8.6.1 Gate A — LocAI Voice scribe mode: listen-only meeting capture.
// Foundation only (plus VoiceTimer from BargeIn.swift, words() from VoiceModule.swift and AmbientEngine's wake parsing
// from Ambient.swift). Compiled and run on Linux by scripts/tai-native/scribe-sim.mjs; swiftc on the Mac builds it with
// the rest of LocAI Voice.
//
// Scribe mode is the third capture mode of Listener (live, ambient, scribe). It never converses: recognizer results
// become timestamped transcript SEGMENTS, never TAI turns. Only three deterministic control phrases at the START of an
// utterance are acted on, and none of them is written into the transcript:
//   stop    "TAI, stop taking minutes" · "TAI, that's a wrap" · "TAI, end minutes"
//   cancel  "TAI, cancel minutes", then "yes, discard" within 8 s (otherwise nothing is discarded)
//   status  "TAI, are you still taking minutes?"
// A finalized segment is emitted once (`scribeSegment`); volatile words drive only the live strip (`scribeTail`, at most
// two per second). A stretch of sustained input with no recognized words longer than 20 s becomes a `gap` segment, so
// the minutes can say "inaudible or unrecognized" honestly. Raw audio is never kept here: only text and scalars.

final class ScribeEngine {
    struct Tuning {
        var tailMinIntervalMs: Double = 500      // ≤ 2 scribeTail events per second
        var gapAfterSec: Double = 20             // sustained input with no words for longer than this is a gap
        var voicedLevelMilli: Double = 8         // a buffer at or above this level counts as input (not silence)
        var voicedBridgeSec: Double = 1.5        // short dips inside a voiced stretch do not end it
        var cancelConfirmMs: Double = 8000
        var wakePhrases: [[String]] = [["hey", "tai"], ["tai"]]
    }
    static let stopPhrases: Set<String> = ["stop taking minutes", "that s a wrap", "thats a wrap", "that is a wrap", "end minutes", "end the minutes"]
    static let cancelPhrases: Set<String> = ["cancel minutes", "cancel the minutes"]
    static let statusPhrases: Set<String> = ["are you still taking minutes", "still taking minutes", "are you taking minutes"]
    static let confirmPhrases: Set<String> = ["yes discard", "yes discard them", "yes discard it"]
    private static let fillers: Set<String> = ["please", "thanks", "now", "tai"]

    let tuning: Tuning
    let wallStartMs: Double
    private let now: () -> Double
    private let schedule: (Int, @escaping () -> Void) -> VoiceTimer
    private let emit: (String, [String: Any]) -> Void
    private let wake: AmbientEngine

    private(set) var seq = 0
    private(set) var wordCount = 0
    private(set) var stopped = false
    private(set) var counters: [String: Int] = [:]
    private var lastEndSec: Double = 0
    private var volatileText = ""
    private var lastTailAt: Double = -1e12
    private var tailTimer: VoiceTimer?
    private var cancelPendingUntil: Double?
    private var cancelTimer: VoiceTimer?
    // Gap tracking, on the audio clock (seconds from the capture's start).
    private var lastWordsSec: Double = 0
    private var voicedStart: Double?
    private var lastVoicedSec: Double?
    private var voicedTotal: Double = 0

    init(wallStartMs: Double, tuning: Tuning = Tuning(), now: @escaping () -> Double,
         schedule: @escaping (Int, @escaping () -> Void) -> VoiceTimer, emit: @escaping (String, [String: Any]) -> Void) {
        self.tuning = tuning; self.wallStartMs = wallStartMs; self.now = now; self.schedule = schedule; self.emit = emit
        var w = AmbientEngine.Tuning(); w.wakePhrases = tuning.wakePhrases
        // Wake parsing only (TAI spellings, standalone-word rule): this engine never arms, schedules or emits anything.
        wake = AmbientEngine(tuning: w, now: now, schedule: { _, _ in ScribeNullTimer() }, emit: { _, _ in })
    }

    private func bump(_ k: String) { counters[k, default: 0] += 1 }
    private func wall(_ sec: Double) -> Double { (wallStartMs + sec * 1000).rounded() }
    private func round2(_ x: Double) -> Double { (x * 100).rounded() / 100 }

    /// TAI's name as the recognizer writes it in front of a control phrase ("Thai that's a wrap"; owner Mac 2026-10-30:
    /// "Ty, that's a wrap." was transcribed instead of stopping). A whole control phrase must follow, so the name needs no
    /// comma here (unlike ambient wake, where one word can wake TAI).
    static let scribeNames: Set<String> = AmbientEngine.nameSpellings.union(["ty"])   // v6.8.8 Gate T (item 8): TIA's spellings too
    private static let leadFillers: Set<String> = ["all", "right", "alright", "okay", "ok", "so", "um", "uh", "well", "hey"]

    /// The control phrase an utterance starts with: "stop", "cancel", "status", "confirm" (only while a cancel waits) or nil.
    func control(_ text: String) -> String? {
        var w = words(text)
        while let f = w.first, ScribeEngine.leadFillers.contains(f) { w.removeFirst() }
        var n = wake.wakeLength(text)
        if n == 0, let f = w.first, ScribeEngine.scribeNames.contains(f) { n = 1 }
        else if n > 0 { w = words(text) }
        if n == 0 {
            if cancelPendingUntil != nil && ScribeEngine.confirmPhrases.contains(rest(w, from: 0)) { return "confirm" }
            return nil
        }
        let r = rest(w, from: n)
        if ScribeEngine.stopPhrases.contains(r) { return "stop" }
        if ScribeEngine.cancelPhrases.contains(r) { return "cancel" }
        if ScribeEngine.statusPhrases.contains(r) { return "status" }
        if cancelPendingUntil != nil && ScribeEngine.confirmPhrases.contains(r) { return "confirm" }
        return nil
    }
    private func rest(_ w: [String], from n: Int) -> String {
        var r = Array(w.dropFirst(n))
        while let last = r.last, ScribeEngine.fillers.contains(last) { r.removeLast() }
        if r.count >= 2, r[r.count - 2] == "thank", r.last == "you" { r.removeLast(2) }
        return r.joined(separator: " ")
    }

    /// One recognizer result. Audio offsets are seconds from the capture's start (the Listener adds any rollover offset).
    func result(text: String, isFinal: Bool, audioStart: Double? = nil, audioEnd: Double? = nil) {
        guard !stopped else { return }
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if !isFinal {
            volatileText = trimmed
            if !trimmed.isEmpty { noteWords(at: audioEnd ?? audioStart) }
            tail()
            return
        }
        volatileText = ""
        guard !trimmed.isEmpty else { return }
        let start = max(audioStart ?? lastEndSec, 0), end = max(audioEnd ?? start, start)
        if let c = control(trimmed) { handle(c, start: start, end: end); lastEndSec = max(lastEndSec, end); noteWords(at: end); return }
        // A control phrase can end a longer utterance ("…the launch decision stands. TAI, that's a wrap."): the words
        // before it are kept as a segment, the phrase itself is not.
        if let cut = trimmed.range(of: "[.!?]\\s+[^.!?]+[.!?]*$", options: .regularExpression),
           let c = control(String(trimmed[cut].dropFirst())) {
            segment(String(trimmed[..<cut.lowerBound]) + String(trimmed[cut].prefix(1)), start: start, end: end)
            handle(c, start: start, end: end); return
        }
        segment(trimmed, start: start, end: end)
    }

    private func segment(_ trimmed: String, start: Double, end: Double) {
        flushGap(before: start)
        seq += 1
        let n = words(trimmed).count
        wordCount += n
        lastEndSec = max(lastEndSec, end)
        noteWords(at: end)
        bump("segments")
        emit("scribeSegment", ["seq": seq, "kind": "speech", "text": trimmed, "audioStartSec": round2(start), "audioEndSec": round2(end),
                               "wallStart": wall(start), "wallEnd": wall(end), "words": n])
        tail()
    }

    private func handle(_ c: String, start: Double, end: Double) {
        bump("control.\(c)")
        switch c {
        case "stop":
            emit("scribeStopRequested", ["reason": "phrase"])
        case "cancel":
            cancelPendingUntil = now() + tuning.cancelConfirmMs
            cancelTimer?.cancel()
            cancelTimer = schedule(Int(tuning.cancelConfirmMs)) { [weak self] in
                guard let self, self.cancelPendingUntil != nil else { return }
                self.cancelPendingUntil = nil; self.bump("cancelExpired")
                self.emit("scribeCancelExpired", [:])
            }
            emit("scribeCancelPending", ["confirmMs": Int(tuning.cancelConfirmMs)])
        case "confirm":
            guard let until = cancelPendingUntil, now() <= until else { return }
            cancelPendingUntil = nil; cancelTimer?.cancel()
            emit("scribeStopRequested", ["reason": "cancel"])
        default:   // status: answered by TAI with a short spoken line, no brain call
            emit("scribeStatus", status())
        }
    }

    /// Volatile words for the live strip, at most one event per tailMinIntervalMs (a trailing update is never lost).
    private func tail() {
        let t = now()
        let wait = lastTailAt + tuning.tailMinIntervalMs - t
        if wait <= 0 {
            tailTimer?.cancel(); tailTimer = nil
            lastTailAt = t
            emit("scribeTail", ["text": String(volatileText.suffix(240)), "segments": seq, "words": wordCount])
        } else if tailTimer == nil {
            tailTimer = schedule(Int(wait.rounded(.up))) { [weak self] in self?.tailTimer = nil; self?.tail() }
        }
    }

    /// Input level of one buffer at an audio offset (scalars only). Sustained input with no words becomes a gap.
    func level(milli: Double, atSec: Double) {
        guard !stopped, milli >= tuning.voicedLevelMilli else { return }
        if voicedStart == nil { voicedStart = atSec; voicedTotal = 0 }
        else if let last = lastVoicedSec, atSec - last <= tuning.voicedBridgeSec { voicedTotal += atSec - last }   // a long dip adds nothing
        lastVoicedSec = atSec
    }
    private func noteWords(at sec: Double?) {
        if let s = sec { lastWordsSec = max(lastWordsSec, s) }
        voicedStart = nil; voicedTotal = 0; lastVoicedSec = nil
    }
    /// Close a wordless voiced stretch into a gap segment when it lasted longer than gapAfterSec.
    private func flushGap(before sec: Double?) {
        guard let s = voicedStart, let l = lastVoicedSec, voicedTotal >= tuning.gapAfterSec else { return }
        let end = min(l, sec ?? l)
        seq += 1; bump("gaps")
        emit("scribeGap", ["seq": seq, "kind": "gap", "audioStartSec": round2(s), "audioEndSec": round2(end), "wallStart": wall(s), "wallEnd": wall(end),
                           "note": "inaudible or unrecognized"])
        voicedStart = nil; voicedTotal = 0; lastVoicedSec = nil
    }

    /// A capture interruption (device lost, recognizer restarted). Recorded with its time; announced once by TAI.
    func interruption(reason: String, atSec: Double) {
        guard !stopped else { return }
        flushGap(before: atSec)
        seq += 1; bump("interruptions")
        emit("scribeSegment", ["seq": seq, "kind": "interruption", "reason": reason, "audioStartSec": round2(atSec), "audioEndSec": round2(atSec),
                               "wallStart": wall(atSec), "wallEnd": wall(atSec)])
    }

    func status() -> [String: Any] {
        ["segments": seq, "words": wordCount, "elapsedSec": Int(max(0, (now() - wallStartMs) / 1000)), "cancelPending": cancelPendingUntil != nil]
    }

    /// End of capture: a trailing gap is closed, timers stop. Returns the facts for scribeStopped.
    func finish(atSec: Double) -> [String: Any] {
        if !stopped { flushGap(before: atSec) }
        stopped = true
        tailTimer?.cancel(); cancelTimer?.cancel(); cancelPendingUntil = nil
        return ["segments": seq, "words": wordCount, "durationSec": Int(max(0, atSec).rounded())]
    }
}

/// Wake parsing borrows AmbientEngine, which wants a scheduler; scribe never lets it schedule anything.
final class ScribeNullTimer: VoiceTimer { func cancel() {} }

/// Pure duration rules for scribe capture (owner-configurable cap; default 3 h, at most 4 h; warning 10 min before).
enum ScribeLimits {
    static let defaultSeconds = 3 * 3600
    static let maxSeconds = 4 * 3600
    static let minSeconds = 60
    static let warnBeforeSeconds = 600
    static func clamp(_ requested: Int?) -> Int { max(minSeconds, min(maxSeconds, requested ?? defaultSeconds)) }
    /// When to warn, in seconds from the start (nil when the cap is too short for a 10-minute warning).
    static func warnAt(_ cap: Int) -> Int? { cap > warnBeforeSeconds * 2 ? cap - warnBeforeSeconds : nil }
}
