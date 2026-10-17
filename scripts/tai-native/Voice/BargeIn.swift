// LocAI v6.8.5 Gate B correction — LocAI Voice turn and barge-in engine. Foundation only; no AVFoundation, Speech or
// audio-device calls, so it also compiles and runs off the Mac (tests/support/voice-bargein/).
//
// Owner Mac loop B (October 17, 2026): talking over TAI did not reliably stop it, in every local mode. The v6.8.3
// Listener (still unchanged in scripts/tai-speech/TaiSpeechHelper.swift, the LOCAI_TAI_VOICE_PATH=legacy comparison
// path) has four source-level causes, reproduced with scripted inputs in tests/support/voice-bargein/:
//   1. Streaming replies are spoken one sentence at a time, each sentence its own utterance. The energy window, the
//      recognition join and the echo reference were keyed to ONE sentence and reset at every sentence boundary, and
//      between sentences nothing counted as playback at all.
//   2. The noise floor learned from every buffer outside playback, including the owner's own question, so by the time
//      TAI answered the threshold (3 × floor) could sit above the owner's normal speaking level.
//   3. Echo rejection compared what was heard with the current sentence only, so on speakers TAI's own voice from the
//      previous sentence of the same reply was taken for the owner's (self-interruption, phantom user turns).
//   4. A recognizer final arriving after the volatile-result timer had closed a turn started a second turn with the
//      same words: duplicate turns, and the second cancels the first reply before it plays.
// The R2 policy functions (isStopCommand, looksLikeEcho, interruptionDecision) are unchanged and still shared with the
// legacy helper. This engine changes what they are given: one reply (a "playback episode") instead of one sentence.

/// A pending timer the engine can cancel.
protocol VoiceTimer: AnyObject { func cancel() }

final class VoiceTurnEngine {
    struct Tuning {
        var energyHoldMs: Double = 200          // unchanged from v6.8.3: sustained energy before it counts
        var thresholdMinimum: Float = 0.02      // unchanged
        var thresholdMultiplier: Float = 3      // unchanged
        var floorRise: Float = 0.01             // new: sustained room or music noise raises the floor over seconds…
        var floorFall: Float = 0.2              // …quiet brings it back quickly
        var segmentGapGraceMs: Double = 600     // new: the pause between two sentences of one reply is still playback
        var lateFinalWindowMs: Double = 4000    // new: how long a turn closed on a provisional result can absorb its final
        var partialCloseMs = 1600               // unchanged
        var finalCloseMs = 900                  // unchanged
        var echoReferenceMaxChars = 8000        // the policy reads at most its last 1,024 words
    }

    let tuning: Tuning
    private let now: () -> Double
    private let schedule: (Int, @escaping () -> Void) -> VoiceTimer
    private let emit: (String, [String: Any]) -> Void
    /// Stops the audible sentence immediately; returns whether anything was audible.
    var stopSpeech: (String) -> Bool = { _ in false }
    /// Bounded scalar trace (no words), opt-in, same event as v6.8.3.
    var trace: (_ reason: String, _ playback: Bool, _ recognized: Bool, _ count: Int, _ echo: Bool, _ energyAge: Double?, _ emitted: Bool) -> Void = { _, _, _, _, _, _, _ in }
    var bargeEnabled = true

    init(tuning: Tuning = Tuning(), now: @escaping () -> Double, schedule: @escaping (Int, @escaping () -> Void) -> VoiceTimer, emit: @escaping (String, [String: Any]) -> Void) {
        self.tuning = tuning; self.now = now; self.schedule = schedule; self.emit = emit
    }

    // ── playback episode: one reply, possibly many sentences ────────────────────────────────────────
    private(set) var episodeId: String?
    private var episodeText = ""
    private(set) var segmentId: String?          // the sentence being spoken now
    private var lastSegmentId: String?
    private var segmentEndedAt: Double?           // last sentence finished; another may follow
    private var episodeComplete = false           // the browser said no more sentences follow
    private var bargedReplyId: String?            // later sentences of an interrupted reply are refused
    private var graceTimer: VoiceTimer?

    /// Whether the owner speaking now would be talking over TAI.
    func playbackActive(at t: Double) -> Bool {
        guard episodeId != nil else { return false }
        if segmentId != nil { return true }
        if let ended = segmentEndedAt { return t - ended <= tuning.segmentGapGraceMs }
        return false
    }

    /// A sentence is about to be spoken. Returns false when it belongs to a reply the owner already interrupted.
    func segmentStarted(utteranceId: String, replyId: String?, text: String, final: Bool) -> Bool {
        let reply = replyId ?? utteranceId
        if reply == bargedReplyId { bump("segmentsRefusedAfterBargeIn"); return false }
        if episodeId != reply {
            closeEpisode()
            episodeId = reply; episodeText = ""; episodeComplete = false; bargedReplyId = nil
            bump("episodes")
        }
        graceTimer?.cancel(); graceTimer = nil; segmentEndedAt = nil
        segmentId = utteranceId; lastSegmentId = utteranceId
        if final { episodeComplete = true }
        episodeText = String((episodeText.isEmpty ? text : episodeText + " " + text).suffix(tuning.echoReferenceMaxChars))
        bump("segments")
        return true
    }

    /// The sentence finished (completed) or was stopped.
    func segmentEnded(utteranceId: String, completed: Bool) {
        guard segmentId == utteranceId else { return }
        segmentId = nil
        if !completed || episodeComplete { closeEpisode(); return }
        segmentEndedAt = now()
        graceTimer = schedule(Int(tuning.segmentGapGraceMs)) { [weak self] in
            guard let self, self.segmentId == nil else { return }
            self.closeEpisode()
        }
    }

    /// The browser has no more sentences for this reply.
    func replyEnded(replyId: String) {
        guard episodeId == replyId else { return }
        if segmentId == nil { closeEpisode() } else { episodeComplete = true }
    }

    private func closeEpisode() {
        graceTimer?.cancel(); graceTimer = nil
        episodeId = nil; segmentId = nil; segmentEndedAt = nil; episodeComplete = false
        loudSince = nil; qualifiedEnergyAt = nil
    }

    // ── energy gate ───────────────────────────────────────────────────────────────────────────────────
    private(set) var noiseFloor: Float = 0.005
    private(set) var lastThreshold: Float = 0
    private var loudSince: Double?
    private var qualifiedEnergyAt: Double?
    private var peakPlaybackRms: Float = 0

    /// The owner is mid-utterance: recognition is reporting words now or very recently.
    private func speechInProgress(_ t: Double) -> Bool { turnHeard || t - lastResultAt <= interruptionRecognitionWindowMs }

    func energy(_ rms: Float) {
        let t = now()
        guard playbackActive(at: t), let episode = episodeId else {
            loudSince = nil
            // Learn the room, not the owner: frozen while recognition hears speech, slow to rise, quick to fall.
            if !speechInProgress(t) {
                let rate = rms > noiseFloor ? tuning.floorRise : tuning.floorFall
                noiseFloor = max(0.0005, noiseFloor + (rms - noiseFloor) * rate)
            }
            return
        }
        peakPlaybackRms = max(peakPlaybackRms, rms)
        let threshold = max(noiseFloor * tuning.thresholdMultiplier, tuning.thresholdMinimum)
        lastThreshold = threshold
        guard rms > threshold else { loudSince = nil; return } // qualified evidence is kept; ASR is asynchronous
        if loudSince == nil { loudSince = t }
        guard let since = loudSince, t - since >= tuning.energyHoldMs else { return }
        let first = (qualifiedEnergyAt ?? -1) < since
        qualifiedEnergyAt = t
        guard first else { return }
        bump("energyQualified")
        trace("energy-qualified", true, false, 0, false, 0, false)
        // Recognition may have arrived before the energy window qualified: join both facts for this reply.
        let candidate = cumulative()
        if turnEpisodeId == episode, !candidate.isEmpty, t - lastResultAt <= interruptionRecognitionWindowMs {
            maybeBargeIn(text: candidate, echo: !isStopCommand(candidate) && looksLikeEcho(candidate, spoken: turnPlaybackText))
        }
    }

    @discardableResult
    func maybeBargeIn(text: String, echo: Bool) -> String {
        let t = now(), playback = playbackActive(at: t)
        let age = qualifiedEnergyAt.map { t - $0 }            // reset per reply, kept across its sentences
        let keyword = isStopCommand(text), count = words(text).count
        let decision = episodeId != nil && bargedReplyId == episodeId ? "stop-already-requested"
            : interruptionDecision(enabled: bargeEnabled, playback: playback, wordCount: count, stopCommand: keyword, echo: echo, energyAgeMs: age)
        let interrupt = decision == "interrupt-stop" || decision == "interrupt-speech"
        if playback || turnDuringPlayback { bump("decision.\(decision)") }
        trace(decision, playback, true, count, echo, age, interrupt)
        if interrupt {
            turnBargeConfirmed = true
            bargedReplyId = episodeId
            let cause = keyword ? "keyword" : "speech", gap = segmentId == nil
            // bargeIn goes out before the stop, so the browser learns why the sentence ended before it learns that it
            // ended (AVSpeechSynthesizer may report the cancel synchronously; VERIFY on the Mac).
            emit("bargeIn", ["cause": cause, "detectedAt": Int(t), "utteranceId": segmentId ?? lastSegmentId ?? "",
                             "replyId": episodeId ?? "", "betweenSentences": gap])
            _ = stopSpeech(cause)
            bump(gap ? "bargeInBetweenSentences" : "bargeIn")
            qualifiedEnergyAt = nil
            if gap { closeEpisode() }
        }
        return decision
    }

    // ── turn assembly ────────────────────────────────────────────────────────────────────────────────
    private(set) var turnId = ""
    private var turnSeq = 0
    private var finalized = ""
    private var volatile = ""
    private var lastResultAt: Double = -1_000_000_000
    private var turnTimer: VoiceTimer?
    private var turnHeard = false
    private var turnDuringPlayback = false
    private var turnBargeConfirmed = false
    private var turnPlaybackText = ""
    private var turnEpisodeId: String?
    private var turnAudioEnd: Double?
    /// The last turn closed while its words were still provisional, so its final result may still arrive.
    private var closedOnVolatile: (text: String, turnId: String, at: Double, audioEnd: Double?)?

    private func cumulative() -> String { [finalized, volatile].filter { !$0.isEmpty }.joined(separator: " ") }

    func newTurn() {
        turnSeq += 1; turnId = "apple-u\(turnSeq)"; finalized = ""; volatile = ""; turnHeard = false
        turnDuringPlayback = false; turnBargeConfirmed = false; turnPlaybackText = ""; turnEpisodeId = nil; turnAudioEnd = nil
    }

    /// One recognizer result. `audioStart`/`audioEnd` are the result's audio range in seconds when the recognizer reports it.
    func result(text: String, isFinal: Bool, audioStart: Double? = nil, audioEnd: Double? = nil) {
        let t = now()
        if absorbLateResult(text: text, isFinal: isFinal, audioStart: audioStart, at: t) { return }
        lastResultAt = t
        if isFinal { finalized = [finalized, text].filter { !$0.isEmpty }.joined(separator: " "); volatile = "" } else { volatile = text }
        if let end = audioEnd { turnAudioEnd = max(turnAudioEnd ?? end, end) }
        let heard = cumulative()
        guard !heard.isEmpty else { return }
        if playbackActive(at: t) { turnDuringPlayback = true; turnPlaybackText = episodeText; turnEpisodeId = episodeId }
        let echo = turnDuringPlayback && !isStopCommand(heard) && looksLikeEcho(heard, spoken: turnPlaybackText)
        maybeBargeIn(text: heard, echo: echo)
        if echo { bump("echoSuppressed"); emit("echoSuppressed", ["turnId": turnId, "chars": heard.count]); return }
        if !turnHeard { turnHeard = true; emit("speechStarted", ["turnId": turnId]) }
        emit("partial", ["turnId": turnId, "text": heard, "cumulative": true])
        turnTimer?.cancel()
        turnTimer = schedule(isFinal ? tuning.finalCloseMs : tuning.partialCloseMs) { [weak self] in self?.closeTurn() }
    }

    /// A result that only re-reports the audio of a turn already closed is absorbed instead of opening a duplicate turn.
    private func absorbLateResult(text: String, isFinal: Bool, audioStart: Double?, at t: Double) -> Bool {
        guard let closed = closedOnVolatile else { return false }
        guard t - closed.at <= tuning.lateFinalWindowMs, finalized.isEmpty, volatile.isEmpty else { closedOnVolatile = nil; return false }
        let sameAudio: Bool
        if let start = audioStart, let end = closed.audioEnd { sameAudio = start < end - 0.05 }   // overlaps the closed turn
        // Without audio ranges only a final with the same words in the same order counts; any new provisional words
        // mean the owner is speaking again (a genuine repeat is never swallowed).
        else { sameAudio = isFinal && looksLikeEcho(text, spoken: closed.text) }
        guard sameAudio else { closedOnVolatile = nil; return false }
        if isFinal { closedOnVolatile = nil }
        bump("lateResultsAbsorbed")
        emit("lateResultAbsorbed", ["turnId": closed.turnId, "chars": text.count, "final": isFinal])
        return true
    }

    func closeTurn() {
        let text = cumulative().trimmingCharacters(in: .whitespaces)
        guard !text.isEmpty else { return }
        // A delayed recognition final must not bypass the confirmed barge-in boundary merely
        // because synthesis finished between the partial and this timer callback.
        if turnDuringPlayback && !turnBargeConfirmed {
            bump("playbackTurnsSuppressed")
            emit("echoSuppressed", ["turnId": turnId, "chars": text.count, "reason": "playback-turn-without-confirmed-interruption"])
            newTurn(); return
        }
        emit("final", ["turnId": turnId, "text": text])
        bump("finals")
        closedOnVolatile = volatile.isEmpty ? nil : (text, turnId, now(), turnAudioEnd)
        newTurn()
    }

    /// Microphone stopped: flush the turn, forget the energy evidence.
    func reset() {
        turnTimer?.cancel(); turnTimer = nil
        loudSince = nil; qualifiedEnergyAt = nil; closedOnVolatile = nil
    }

    // ── counters (scalars only: no words, no audio) ─────────────────────────────────────────────────────
    private(set) var counters: [String: Int] = [:]
    private func bump(_ key: String) { counters[key, default: 0] += 1 }
    func resetCounters() { counters = [:]; peakPlaybackRms = 0 }
    func stats() -> [String: Any] {
        ["counters": counters, "noiseFloorMilli": Int((noiseFloor * 1000).rounded()), "lastThresholdMilli": Int((lastThreshold * 1000).rounded()),
         "peakPlaybackRmsMilli": Int((peakPlaybackRms * 1000).rounded()), "basis": "scalar counts from LocAI Voice; no words or audio"]
    }
}
