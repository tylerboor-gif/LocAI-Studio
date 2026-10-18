// LocAI v6.8.5 M9 — LocAI Voice ambient listening: wake phrase, addressed turns, speech-versus-music gating.
// Foundation only (plus VoiceTimer from BargeIn.swift and words() from VoiceModule.swift). Not compiled in the Linux build
// session (no Swift toolchain there); swiftc on the Mac builds it with the rest of LocAI Voice.
//
// Ambient listening transcribes continuously on this Mac, but only words ADDRESSED to TAI leave LocAI Voice: an
// utterance that starts with a wake phrase ("Hey TAI…", "TAI, …"), or the next utterance within a few seconds of a
// bare wake phrase. Everything else is discarded the moment its utterance ends: no event, no partial, no text, only a
// count. Recognition is ignored while TAI is speaking, and an utterance that overlaps music (the built-in sound
// classifier, SoundGate in VoiceModule.swift) is discarded even if it contains the wake phrase. Never changes the audio
// device's configuration.

/// Counts kept for as long as LocAI Voice runs, across arms, so a check run after disarming still sees them.
final class AmbientTotals {
    var counts: [String: Int] = [:]
    var turnSeq = 0
}

final class AmbientEngine {
    struct Tuning {
        var wakePhrases: [[String]] = [["hey", "tai"], ["tai"]]
        var addressedWindowMs: Double = 8000     // after a bare "Hey TAI", the next utterance is addressed
        var partialCloseMs = 1600
        var finalCloseMs = 900
        var musicThreshold = 0.6                // music confidence that marks a window as music…
        var speechFloor = 0.4                   // …unless speech is at least this confident
        var musicMemoryMs: Double = 2000        // a music window covers this long
    }
    /// How the recognizer often writes "TAI". "Ty" is deliberately absent: it is the owner's name.
    static let taiSpellings: Set<String> = ["tai", "tie", "thai", "tye", "tay"]

    let tuning: Tuning
    private let totals: AmbientTotals
    private let now: () -> Double
    private let schedule: (Int, @escaping () -> Void) -> VoiceTimer
    private let emit: (String, [String: Any]) -> Void
    /// True while TAI is speaking: ambient recognition is ignored then.
    var speaking: () -> Bool = { false }

    init(tuning: Tuning = Tuning(), totals: AmbientTotals = AmbientTotals(), now: @escaping () -> Double, schedule: @escaping (Int, @escaping () -> Void) -> VoiceTimer, emit: @escaping (String, [String: Any]) -> Void) {
        var t = tuning
        // Configured phrases are compared in the same normalized form as what is heard ("Hey Thai" means "hey tai").
        t.wakePhrases = tuning.wakePhrases.map { $0.map { AmbientEngine.taiSpellings.contains($0) ? "tai" : $0 } }
        self.tuning = t; self.totals = totals; self.now = now; self.schedule = schedule; self.emit = emit
        // Gate D: whether the owner opted in to "Hey Ty" for this arm (how Apple's recognizer writes TAI in their voice).
        if t.wakePhrases.contains(["hey", "ty"]) { totals.counts["armedWithHeyTy", default: 0] += 1 }
    }

    private var finalized = "", volatile = ""
    private var addressed = false, wakeWords = 0
    private var turnId = ""
    private var turnStartedAt: Double = 0
    private var addressedUntil: Double?
    private var turnTimer: VoiceTimer?
    private var lastMusicAt: Double?
    private var duringSpeech = false
    private(set) var counters: [String: Int] = [:]
    private func bump(_ k: String) { counters[k, default: 0] += 1; totals.counts[k, default: 0] += 1 }

    private func normalized(_ s: String) -> [String] { words(s).map { AmbientEngine.taiSpellings.contains($0) ? "tai" : $0 } }
    /// Which configured phrase matched, as a label (known phrases only; anything else is "custom").
    private func phraseLabel(_ n: Int, _ text: String) -> String {
        let w = normalized(text).prefix(n).joined(separator: "-")
        return ["hey-tai", "tai", "hey-ty"].contains(w) ? w : "custom"
    }
    /// Number of leading words that form a wake phrase, or 0. A one-word phrase must stand alone ("TAI, …" or just
    /// "TAI"), so "Thai food is great" or "Tai chi tomorrow" never wake TAI.
    func wakeLength(_ text: String) -> Int {
        let w = normalized(text)
        for p in tuning.wakePhrases.sorted(by: { $0.count > $1.count }) where w.count >= p.count && Array(w.prefix(p.count)) == p {
            if p.count > 1 || w.count == 1 { return p.count }
            let afterFirst = text.drop(while: { $0.isWhitespace }).drop(while: { $0.isLetter })
            if let c = afterFirst.first, ",.!?:;".contains(c) { return p.count }
        }
        return 0
    }

    /// One classifier window: music and speech confidence (0…1).
    func sound(music: Double, speech: Double) {
        if music >= tuning.musicThreshold && speech < tuning.speechFloor { lastMusicAt = now() }
    }
    private func musicDuringTurn() -> Bool {
        guard let m = lastMusicAt else { return false }
        return m >= turnStartedAt - tuning.musicMemoryMs && m <= now()
    }

    func result(text: String, isFinal: Bool) {
        let t = now()
        if finalized.isEmpty && volatile.isEmpty { totals.turnSeq += 1; turnId = "ambient-u\(totals.turnSeq)"; turnStartedAt = t; addressed = false; wakeWords = 0; duringSpeech = false }
        if speaking() { duringSpeech = true }
        if isFinal { finalized = [finalized, text].filter { !$0.isEmpty }.joined(separator: " "); volatile = "" } else { volatile = text }
        let heard = [finalized, volatile].filter { !$0.isEmpty }.joined(separator: " ")
        if !addressed && !duringSpeech {
            let n = wakeLength(heard)
            if n > 0 { addressed = true; wakeWords = n; bump("wakes"); bump("wake.\(phraseLabel(n, heard))"); emit("ambientWake", ["turnId": turnId]) }
            else if let until = addressedUntil, t <= until { addressed = true; wakeWords = 0 }
        }
        if addressed && !duringSpeech && !musicDuringTurn() {
            let rest = Array(heard.split(separator: " ").dropFirst(wakeWords)).joined(separator: " ")
            if !rest.isEmpty { emit("partial", ["turnId": turnId, "text": rest, "cumulative": true, "ambient": true]) }
        }
        turnTimer?.cancel()
        turnTimer = schedule(isFinal ? tuning.finalCloseMs : tuning.partialCloseMs) { [weak self] in self?.closeTurn() }
    }

    /// The utterance ended. Addressed words become a turn; everything else is dropped here and now.
    func closeTurn() {
        let heard = [finalized, volatile].filter { !$0.isEmpty }.joined(separator: " ")
        finalized = ""; volatile = ""
        guard !heard.isEmpty else { return }
        let rest = Array(heard.split(separator: " ").dropFirst(wakeWords)).joined(separator: " ").trimmingCharacters(in: .whitespaces)
        defer { addressed = false; wakeWords = 0 }
        if duringSpeech { bump("ignoredWhileSpeaking"); return }
        if musicDuringTurn() { bump("musicGated"); if addressed { emit("ambientDiscarded", ["reason": "music"]) }; return }
        guard addressed else {   // never emitted, never stored: only a count and why it did not wake
            bump("unaddressedDiscarded"); bump("reject.\(rejectionReason(heard))")
            bump("utteranceWords.\(bucket(words(heard).count))")
            return
        }
        addressedUntil = nil
        if rest.isEmpty { addressedUntil = now() + tuning.addressedWindowMs; bump("bareWakes"); return }
        bump("addressedTurns")
        emit("final", ["turnId": turnId, "text": rest, "ambient": true])
    }

    /// Why an utterance did not wake TAI, as one category of the wake vocabulary only (never its words). Says, for
    /// example, whether the recognizer wrote the owner's name "Ty" where a wake phrase was expected.
    func rejectionReason(_ text: String) -> String {
        let w = words(text)
        guard let w0 = w.first else { return "empty" }
        let greetings: Set<String> = ["hey", "hi", "hay", "hello", "okay", "ok", "a"]
        let greeted = greetings.contains(w0)
        let head = greeted ? Array(w.dropFirst()) : w
        let first = head.first ?? ""
        if first == "ty" { return greeted ? "greeting-then-ty" : "ty-first" }
        if AmbientEngine.taiSpellings.contains(first) { return greeted ? "greeting-then-tai-unmatched" : "tai-not-standalone" }
        if head.count >= 3 && head[0] == "t" && head[1] == "a" && head[2] == "i" { return "spelled-letters" }
        if ["haiti", "heytai", "heytie"].contains(w0) { return "fused-greeting" }
        if w.dropFirst().contains(where: { AmbientEngine.taiSpellings.contains($0) || $0 == "ty" }) { return "tai-or-ty-later" }
        return greeted ? "greeting-then-other" : "no-wake-word"
    }
    private func bucket(_ n: Int) -> String { n <= 3 ? "1-3" : n <= 10 ? "4-10" : n <= 30 ? "11-30" : "31+" }

    func reset() { turnTimer?.cancel(); turnTimer = nil; finalized = ""; volatile = ""; addressed = false; addressedUntil = nil; lastMusicAt = nil }
    func stats() -> [String: Any] { ["counters": counters, "sinceVoiceStarted": totals.counts, "armed": true, "basis": "scalar counts from LocAI Voice ambient listening; no words or audio"] }
}
