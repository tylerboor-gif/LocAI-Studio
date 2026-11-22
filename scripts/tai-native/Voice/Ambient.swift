// LocAI v6.8.5 M9 — LocAI Voice ambient listening: wake phrase, addressed turns, speech-versus-music gating.
// Foundation only (plus VoiceTimer from BargeIn.swift and words() from VoiceModule.swift). Not compiled in the Linux build
// session (no Swift toolchain there); swiftc on the Mac builds it with the rest of LocAI Voice.
//
// Ambient listening transcribes continuously on this Mac, but only words ADDRESSED to TAI leave LocAI Voice: an
// utterance that starts with a wake phrase ("Hey TAI…", "TAI, …"), or the next utterance within a few seconds of a
// bare wake phrase, or a bounded engaged follow-up after actual native playback. Everything else is discarded the moment its utterance ends: no event, no partial, no text, only a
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
        var followUpMs: Double = 20000
        var maxEngagementMs: Double = 300000
        var partialCloseMs = 1600
        var finalCloseMs = 900
        var musicThreshold = 0.6                // music confidence that marks a window as music…
        var speechFloor = 0.4                   // …unless speech is at least this confident
        var musicMemoryMs: Double = 2000        // a music window covers this long
        /// v6.8.8 Gate T (item 3): the owner's wake test. Every utterance is only counted as woke or did not wake; nothing
        /// becomes a turn, nothing engages, and no window opens after a bare wake phrase.
        var wakeTest = false
    }
    /// How the recognizer often writes "TAI". "Ty" is deliberately absent: it is the owner's name.
    static let taiSpellings: Set<String> = ["tai", "tie", "thai", "tye", "tay"]
    /// v6.8.8 Gate T (item 8): how the recognizer writes "TIA". The same lists as the persona record
    /// (src/utils/tai/personaRecord.ts `spellings` and `systemSpellings`); a test keeps the two files the same. Ty's
    /// wake test adds to this one in item 10.
    static let tiaSpellings: Set<String> = ["tia"]
    /// Every spelling that means her, by either name.
    static let nameSpellings: Set<String> = taiSpellings.union(tiaSpellings)
    /// A heard or configured word in its compared form: any TAI spelling is "tai", any TIA spelling is "tia".
    static func canonical(_ w: String) -> String { taiSpellings.contains(w) ? "tai" : tiaSpellings.contains(w) ? "tia" : w }

    let tuning: Tuning
    private let totals: AmbientTotals
    private let now: () -> Double
    private let schedule: (Int, @escaping () -> Void) -> VoiceTimer
    private let emit: (String, [String: Any]) -> Void
    /// True while TAI is speaking: ambient recognition is ignored then.
    var speaking: () -> Bool = { false }
    var echo: (String) -> Bool = { _ in false }

    init(tuning: Tuning = Tuning(), totals: AmbientTotals = AmbientTotals(), now: @escaping () -> Double, schedule: @escaping (Int, @escaping () -> Void) -> VoiceTimer, emit: @escaping (String, [String: Any]) -> Void) {
        var t = tuning
        // Configured phrases are compared in the same normalized form as what is heard ("Hey Thai" means "hey tai").
        t.wakePhrases = tuning.wakePhrases.map { $0.map { AmbientEngine.canonical($0) } }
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
    private var enabled = true
    private var engagementStarted: Double?
    private var engagementTimer: VoiceTimer?, followUpTimer: VoiceTimer?
    private var epoch = 0
    private var pendingTurn: String?
    private var playbackCompleted = false
    private var responseCompleted = false
    private var followUp = false
    private var lastAudioEnd: Double?
    private var audioEnd: Double?
    private(set) var engaged = false

    private func state(_ reason: String) {
        emit("ambientEngagement", ["engaged": engaged, "epoch": epoch, "reason": reason,
             "followUpMs": Int(tuning.followUpMs), "maxEngagementMs": Int(tuning.maxEngagementMs)])
    }
    private func engage() {
        guard !engaged else { return }
        engaged = true; epoch += 1; engagementStarted = now()
        let e = epoch
        engagementTimer = schedule(Int(tuning.maxEngagementMs)) { [weak self] in
            guard let self, self.epoch == e, self.enabled else { return }
            self.endEngagement("maximum")
        }
        state("wake")
    }
    private func endEngagement(_ reason: String) {
        let was = engaged
        engaged = false; if followUp { addressed = false }; epoch += 1; engagementStarted = nil; pendingTurn = nil
        addressedUntil = nil; playbackCompleted = false; responseCompleted = false
        engagementTimer?.cancel(); followUpTimer?.cancel()
        if was { state(reason) }
    }
    /// Native playback facts AND reply closure are required. Text generation alone never opens listening.
    func playbackStarted(turnId: String) {
        guard enabled, engaged, pendingTurn == turnId else { return }
        playbackCompleted = false; addressedUntil = nil; followUpTimer?.cancel()
    }
    func playbackFinished(turnId: String, completed: Bool) {
        guard enabled, engaged, pendingTurn == turnId else { return }
        playbackCompleted = completed
        if !completed { endEngagement("playback-cancelled") } else { openFollowUp() }
    }
    func replyEnded(turnId: String) {
        guard enabled, engaged, pendingTurn == turnId else { return }
        responseCompleted = true; openFollowUp()
    }
    private func openFollowUp() {
        guard enabled, engaged, responseCompleted, playbackCompleted, !speaking(),
              let start = engagementStarted, now() < start + tuning.maxEngagementMs else { return }
        pendingTurn = nil
        addressedUntil = min(now() + tuning.followUpMs, start + tuning.maxEngagementMs)
        let e = epoch
        followUpTimer?.cancel()
        followUpTimer = schedule(Int(addressedUntil! - now())) { [weak self] in
            guard let self, self.enabled, self.epoch == e else { return }
            self.endEngagement("inactivity")
        }
        state("playback-completed")
    }
    private var duringSpeech = false
    private(set) var counters: [String: Int] = [:]
    private func bump(_ k: String) { counters[k, default: 0] += 1; totals.counts[k, default: 0] += 1 }

    private func normalized(_ s: String) -> [String] { words(s).map { AmbientEngine.canonical($0) } }
    /// Which configured phrase matched, as a label (known phrases only; anything else is "custom").
    private func phraseLabel(_ n: Int, _ text: String) -> String {
        let w = normalized(text).prefix(n).joined(separator: "-")
        return ["hey-tai", "tai", "hey-ty", "hey-tia", "tia"].contains(w) ? w : "custom"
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

    func result(text: String, isFinal: Bool, audioStart: Double? = nil, audioEnd: Double? = nil) {
        guard enabled else { return }
        // ASR revisions of already closed audio cannot become another conversation turn.
        if let start = audioStart, let end = lastAudioEnd, start < end { bump("closedAudioRevisions"); return }
        self.audioEnd = audioEnd
        let t = now()
        if finalized.isEmpty && volatile.isEmpty { totals.turnSeq += 1; turnId = "ambient-u\(totals.turnSeq)"; turnStartedAt = t; addressed = false; wakeWords = 0; duringSpeech = false; followUp = false }
        if speaking() { duringSpeech = true }
        if isFinal { finalized = [finalized, text].filter { !$0.isEmpty }.joined(separator: " "); volatile = "" } else { volatile = text }
        let heard = [finalized, volatile].filter { !$0.isEmpty }.joined(separator: " ")
        if !addressed && !duringSpeech {
            let n = wakeLength(heard)
            if n > 0 { addressed = true; wakeWords = n; bump("wakes"); bump("wake.\(phraseLabel(n, heard))"); emit("ambientWake", ["turnId": turnId]) }
            else if let until = addressedUntil, t <= until {
                addressed = true; wakeWords = 0; followUp = engaged
                // Speech arrived within the inactivity window. Let that utterance finish under the hard cap.
                addressedUntil = nil; followUpTimer?.cancel()
            }
        }
        // Ambient hypotheses stay native until closure: a revised wake must not leak unrelated provisional words.
        turnTimer?.cancel()
        turnTimer = schedule(isFinal ? tuning.finalCloseMs : tuning.partialCloseMs) { [weak self] in self?.closeTurn() }
    }

    /// The utterance ended. Addressed words become a turn; everything else is dropped here and now.
    func closeTurn() {
        // Only settled recognition can authorize an ambient model turn. A provisional pause may still grow.
        guard !finalized.isEmpty, volatile.isEmpty else {
            // A stalled provisional recognizer must not hold engagement open until the five-minute cap.
            let e = epoch, id = turnId
            turnTimer = schedule(6000) { [weak self] in
                guard let self, self.enabled, self.epoch == e, self.turnId == id else { return }
                self.finalized = ""; self.volatile = ""; self.addressed = false
                if let end = self.audioEnd { self.lastAudioEnd = end }
                self.endEngagement("recognition-timeout")
            }
            return
        }
        let heard = [finalized, volatile].filter { !$0.isEmpty }.joined(separator: " ")
        finalized = ""; volatile = ""
        guard enabled, !heard.isEmpty else { return }
        if let end = audioEnd { lastAudioEnd = end }
        let rest = Array(heard.split(separator: " ").dropFirst(wakeWords)).joined(separator: " ").trimmingCharacters(in: .whitespaces)
        defer { addressed = false; wakeWords = 0 }
        if duringSpeech { bump("ignoredWhileSpeaking"); return }
        if echo(heard) { bump("echoGated"); return }
        if musicDuringTurn() { bump("musicGated"); if addressed { emit("ambientDiscarded", ["reason": "music"]) }; return }
        if tuning.wakeTest {
            // v6.8.8 Gate T (item 3). Cause: a ten-try wake test gave a hit rate but could not say how the recognizer wrote the
            // misses, because only counts leave LocAI Voice. For a miss, the first letters of the word where her name was
            // expected leave, for the screen only (never the word, never the rest); the app shows them and keeps nothing.
            let woke = wakeLength(heard) > 0
            bump(woke ? "wakeTest.wakes" : "wakeTest.misses")
            var fields: [String: Any] = ["woke": woke]
            if !woke { let s = AmbientEngine.wakeTestStub(heard); fields["stub"] = s.stub; fields["greeted"] = s.greeted }
            emit("ambientWakeTest", fields)
            return
        }
        if wakeWords > 0 && wakeLength(heard) == 0 { addressed = false }
        guard addressed else {   // never emitted, never stored: only a count and why it did not wake
            bump("unaddressedDiscarded"); bump("reject.\(rejectionReason(heard))")
            bump("utteranceWords.\(bucket(words(heard).count))")
            return
        }
        if followUp, let until = addressedUntil, now() > until { bump("unaddressedDiscarded"); return }
        engage()
        addressedUntil = nil; followUpTimer?.cancel()
        if rest.isEmpty {
            addressedUntil = now() + tuning.addressedWindowMs; bump("bareWakes")
            let e = epoch
            followUpTimer = schedule(Int(tuning.addressedWindowMs)) { [weak self] in
                guard let self, self.enabled, self.epoch == e else { return }; self.endEngagement("bare-wake-timeout")
            }
            return
        }
        let command = words(rest).joined(separator: " ").replacingOccurrences(of: "’", with: "'")
        if ["that s all", "thats all", "that's all", "stop listening"].contains(command) {
            endEngagement("owner")
            emit("ambientEndRequested", ["stopCapture": command == "stop listening"])
            return
        }
        pendingTurn = turnId; playbackCompleted = false; responseCompleted = false
        bump(followUp ? "engagedFollowUpTurns" : "wakeQualifiedTurns")
        bump("addressedTurns")
        emit("final", ["turnId": turnId, "text": rest, "ambient": true, "engagedFollowUp": followUp])
    }

    static let greetings: Set<String> = ["hey", "hi", "hay", "hello", "okay", "ok", "a"]
    /// v6.8.8 Gate T (item 3): what the wake test shows for a miss. The first two letters of the first heard word, or of the
    /// word after a leading greeting ("hey tea" gives "te"), and whether a greeting led. Never a whole word: a word of one
    /// or two letters gives one letter fewer than it has.
    static func wakeTestStub(_ text: String) -> (stub: String, greeted: Bool) {
        let w = words(text)
        guard let w0 = w.first else { return ("", false) }
        let greeted = greetings.contains(w0) && w.count > 1
        let word = greeted ? w[1] : w0
        return (String(word.prefix(min(2, max(0, word.count - 1)))), greeted)
    }

    /// Why an utterance did not wake TAI, as one category of the wake vocabulary only (never its words). Says, for
    /// example, whether the recognizer wrote the owner's name "Ty" where a wake phrase was expected.
    func rejectionReason(_ text: String) -> String {
        let w = words(text)
        guard let w0 = w.first else { return "empty" }
        let greeted = AmbientEngine.greetings.contains(w0)
        let head = greeted ? Array(w.dropFirst()) : w
        let first = head.first ?? ""
        if first == "ty" { return greeted ? "greeting-then-ty" : "ty-first" }
        if AmbientEngine.nameSpellings.contains(first) { return greeted ? "greeting-then-tai-unmatched" : "tai-not-standalone" }
        if head.count >= 3 && head[0] == "t" && head[1] == "a" && head[2] == "i" { return "spelled-letters" }
        if ["haiti", "heytai", "heytie"].contains(w0) { return "fused-greeting" }
        if w.dropFirst().contains(where: { AmbientEngine.nameSpellings.contains($0) || $0 == "ty" }) { return "tai-or-ty-later" }
        return greeted ? "greeting-then-other" : "no-wake-word"
    }
    private func bucket(_ n: Int) -> String { n <= 3 ? "1-3" : n <= 10 ? "4-10" : n <= 30 ? "11-30" : "31+" }

    func reset() { enabled = false; endEngagement("stopped"); turnTimer?.cancel(); turnTimer = nil; finalized = ""; volatile = ""; addressed = false; addressedUntil = nil; lastMusicAt = nil }
    func stats() -> [String: Any] { ["engaged": engaged, "epoch": epoch, "followUpMs": Int(tuning.followUpMs), "maxEngagementMs": Int(tuning.maxEngagementMs), "counters": counters, "sinceVoiceStarted": totals.counts, "armed": true, "basis": "scalar counts from LocAI Voice ambient listening; no words or audio"] }
}
