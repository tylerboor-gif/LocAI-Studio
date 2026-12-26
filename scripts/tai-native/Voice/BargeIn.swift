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
//
// v6.8.5 voice closure (owner loop C round 3): the level it is given is now the recognizer's own input (SignalMeter.swift);
// a bounded allowlist of its timing and threshold values can be changed while LocAI Voice runs (TAI Tuning), and a
// change waits for a safe boundary so it never alters a decision halfway through the owner's utterance.

import Foundation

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
        /* v6.8.8.4 A2 (Ty's sessions tai-mx2bqb69 and tai-mx2bw3w7: both first sentences closed while he was still
           speaking; the recognizer gave no new words for about 3.7 s while the audio was voiced throughout). A turn closes
           on recognizer inactivity AND quiet input: while the input is still voiced the close waits, re-checking, at most
           this long; a quiet microphone (no buffer of the turn above the voiced level) keeps the timer alone. */
        var voicedCloseCeilingMs: Double = 6000
        /// v6.8.8.4 A2: a turn closed on provisional words is settled here after this much quiet input (it was the page's
        /// own 1,400 ms bound; LocAI Voice alone decides when a turn has closed). Re-checked while voiced, up to lateFinalWindowMs.
        var provisionalSettleMs: Double = 1400
        var echoReferenceMaxChars = 8000        // the policy reads at most its last 1,024 words
        // v6.8.5 Gate D (owner loop C re-check: 0 of 70 decisions energy-qualified, headphones). Speech is not a
        // continuous tone: a single quieter ~85 ms buffer between syllables reset the 200 ms hold, and the fixed 0.02
        // minimum can sit above a studio interface's normal speaking level. The hold, the 3 × floor rule and every
        // recognition check (two words, echo text) are unchanged.
        var dipToleranceMs: Double = 180        // up to two quieter buffers inside the hold do not restart it
        var ownerRelativeFraction: Float = 0.5  // the minimum may fall to half the owner's own measured speaking level…
        /* v6.8.8.2 Gate F (F2). Cause: Ty lowered his gain and moved the microphone; his voice now reads about 3.6
           thousandths RMS, so half of it (1.8) was clamped up to this fixed 6 and he could no longer interrupt her. Every
           reply now plays through the echo-cancelling engine, so what keeps her own voice from crossing the threshold is
           measured instead (`echoLevel`, below: what the microphone hears of her while she plays and he is silent, times
           `echoFloorMultiplier`). The fixed minimum is only a backstop now: 2 thousandths (about −54 dBFS). */
        var absoluteMinimum: Float = 0.002      // …never below this (about −54 dBFS; it was 0.006)…
        var echoFloorMultiplier: Float = 1.5    // …nor below her own measured echo times this (Gate F: the floor her echo cannot cross)
        var echoRiseRate: Float = 0.3           // the echo level follows a louder echo within a few buffers…
        var echoFallRate: Float = 0.02          // …and lets go of it over seconds
        var ownerSamplesNeeded = 6              // …and only after that level was measured from the owner's own speech
        var ownerLevelRate: Float = 0.05
        var diagnosticWindowMs: Double = 1500   // levels kept (scalars, during playback) to explain a refused decision
    }

    /// The values in use. Changed only by `proposeTuning` (validated, allowlisted), and only at a safe boundary.
    private(set) var tuning: Tuning
    private let now: () -> Double
    private let schedule: (Int, @escaping () -> Void) -> VoiceTimer
    private let emit: (String, [String: Any]) -> Void
    /// Stops the audible sentence immediately; returns whether anything was audible.
    var stopSpeech: (String) -> Bool = { _ in false }
    /// Bounded scalar trace (no words), opt-in, same event as v6.8.3.
    var trace: (_ reason: String, _ playback: Bool, _ recognized: Bool, _ count: Int, _ echo: Bool, _ energyAge: Double?, _ emitted: Bool) -> Void = { _, _, _, _, _, _, _ in }
    /// v6.8.8.4 A4: told of each turn LocAI Voice closes and sends (its id and the close time), for the Smart Turn trial.
    var onClose: ((String, Double) -> Void)?

    // ── v6.8.8.6 session 3 (Gate C1): Smart Turn in the close ────────────────────────────────────────────────────────────
    // Before a quiet close, LocAI Voice asks the launcher (scripts/smart-turn.mjs) whether Ty sounded finished: one
    // `turnScoreAsk` event with the last 8 s it heard, answered by the `turnScore` op. Finished (P ≥ 0.5): the turn closes.
    // Not finished: the close is held until new speech (a result re-arms the close timer, as always) or smartTurnHoldMs.
    // No answer within smartTurnWaitMs, or any failure: the turn closes as before. Off is the old path, untouched.
    enum SmartTurnMode: Equatable { case off, on, unavailable(String) }
    var smartTurn: SmartTurnMode = .off
    /// The last 8 s the recognizer heard (16 kHz mono), from LocAI Voice's in-memory ring; nil when there is none.
    var smartAudio: () -> [Int16]? = { nil }
    /// v6.8.8.6 session 4 (S1): 100 → 250. On Ty's Mac the scorer answered in 80 to 104 ms, so 5 of 9 asks at 100 ms
    /// timed out. 250 ms is about 2.4× the slowest answer seen; an answer that comes sooner closes the turn at once, so
    /// this raises only the worst case of a close it does not hold.
    static let smartTurnWaitMs = 250
    static let smartTurnHoldMs = 1500
    static let smartTurnComplete = 0.5
    private var scoreAsk: (id: String, at: Double, timer: VoiceTimer)?
    private var askSeq = 0
    private var holding = false
    /// This turn's Smart Turn facts (scored, score, scoreMs, held, holdEnded, unscored); reset with each new turn.
    private var turnSmart: [String: Any] = [:]
    var bargeEnabled = true

    // ── v6.8.5.2 Gate D: conversational interruption (local LocAI Voice only) ────────────────────────────
    /// immediate: v6.8.5 behaviour, any qualified speech over TAI stops the reply. conversational: speech that is clearly
    /// addressed to TAI (or a correction, or Stop) still stops it at once; other qualified speech over TAI (a bystander,
    /// an aside, attribution unknown) makes TAI finish its current sentence and HOLD the next one. When that speech ends
    /// without becoming addressed, TAI resumes at the held sentence; if it becomes addressed, it is a normal barge-in and
    /// the owner's turn is served; if it runs past `maxYieldMs`, the reply is stopped. Explicit Stop is never delayed.
    /// LocAI Voice starts in `immediate` (protocol compatibility); the browser sends the owner's choice each session.
    enum InterruptionPolicy: String { case immediate, conversational }
    var policy: InterruptionPolicy = .immediate
    static let maxYieldMs = 8000
    /// The speaker holds a sentence while yielding; these resume or drop it (main queue; set by the owner of the speaker).
    var resumeHeld: () -> Void = {}
    var dropHeld: (String) -> Void = { _ in }
    private(set) var yieldReplyId: String?
    private var yieldStartedAt: Double?
    private var yieldTimer: VoiceTimer?
    private var heldSegments = 0

    /// Clearly addressed to TAI, or a correction of what it is saying: words that interrupt at once under either policy.
    /// Recognizer spellings of "TAI" count in the first three words; correction words count as the first word or two.
    /// v6.8.8 Gate A2 (item 9, Ty 11-22): saying "TIA" interrupts her too. Her spellings are AmbientEngine.tiaSpellings
    /// (Ambient.swift, the persona record's `spellings`), not a list of their own here; bargein-sim.mjs compiles
    /// Ambient.swift with this file so the simulation reads the same set.
    static let addressNames: Set<String> = Set(["tai", "tie", "tye", "thai", "taiy"]).union(AmbientEngine.tiaSpellings)
    static let correctionFirst: Set<String> = ["wait", "stop", "no", "nope", "actually", "pause", "listen", "sorry", "cancel", "quiet", "enough", "nevermind", "hold", "hang"]
    static let correctionPairs: Set<String> = ["never mind", "one sec", "one second", "hold on", "hang on", "excuse me", "hey stop", "shut up", "be quiet"]
    static func addressed(_ text: String) -> Bool {
        let w = words(text)
        guard let first = w.first else { return false }
        if w.prefix(3).contains(where: { addressNames.contains($0) }) { return true }
        if correctionFirst.contains(first) { return true }
        return w.count >= 2 && correctionPairs.contains("\(w[0]) \(w[1])")
    }
    // ── v6.8.7.3 Checkpoint A: recognition-led interruption ──────────────────────────────────────────────
    // Owner Mac, sessions tai-mwfirntu and tai-mwfjdn51 (November 13, 2026): of 64 buffers heard while the owner spoke
    // to TAI, 57 were in the 0–5 thousandths RMS bucket and 62 were not above twice the room floor, while the recognizer
    // transcribed every word. The lowest threshold the energy gate may use is 6 thousandths and it also asks for three
    // times the floor, so on that microphone talking over TAI almost never qualified ("too low energy"), and one word
    // was refused whatever its level ("too few words"). The energy gate is unchanged. When it refuses, the recognizer's
    // own words may now carry the interruption, provided they are not TAI's:
    //   · a command: the words open with a correction ("wait", "no, …", "hold on") or name TAI. One word is enough for
    //     the plain commands below and for TAI's name; the other correction words still need a second word.
    //   · ordinary speech: four or more words, fewer than half of which TAI has just said.
    // Only for words first heard while TAI was speaking: a late or revised result for the request he is answering is not one.
    // Under `conversational`, ordinary speech still only makes TAI yield at the sentence boundary; a command stops him.
    static let commandSingle: Set<String> = ["stop", "wait", "pause", "quiet", "enough", "cancel"]
    static let recognitionLedWords = 4
    /// The share of the heard words that TAI has said in the last stretch of this reply (1 when nothing was heard).
    static func echoShare(_ heard: String, spoken: String) -> Double {
        let h = words(heard)
        guard !h.isEmpty else { return 1 }
        let recent = Set(words(spoken).suffix(160))
        return Double(h.filter { recent.contains($0) }.count) / Double(h.count)
    }
    /// What the recognizer's words alone establish while TAI speaks: "command", "speech", or nil (not enough).
    static func recognitionLed(_ text: String, spoken: String) -> String? {
        let w = words(text)
        guard let first = w.first else { return nil }
        if looksLikeEcho(text, spoken: spoken) { return nil }
        let share = echoShare(text, spoken: spoken)
        if addressed(text) {
            if w.count == 1 { return commandSingle.contains(first) || addressNames.contains(first) ? "command" : nil }
            return w.count >= 3 && share >= 0.6 ? nil : "command"
        }
        return w.count >= recognitionLedWords && share < 0.5 ? "speech" : nil
    }

    /* v6.8.8.13 session 1 (A4): what the recognizer's words may not carry. Cause (Ty's v6.8.8.11 smoke, Claude Opus 5.5,
       a USB microphone beside the Mac's own speaker): in long spoken replies her own voice reached the recognizer, broken
       up across her sentences. The energy gate refused it, and its words then carried the interruption alone, on turns
       whose every buffer measured 0 thousandths (`asrPeakMilli` 0): a fragment that opens with "no" or "actually" is a
       command, and `echoShare` asks for 60 percent of three or more exact words. So the words alone never interrupt when
         · the microphone measured nothing in the turn (`peakMilli` 0): words with no sound in them are not his; or
         · they are what she has just said (`recentlyHers`): most of them are in her last seconds of speech.
       His voice past the energy gate, and an explicit Stop with live sound, interrupt exactly as before. */
    /// The microphone's loudest buffer of a turn, in thousandths of RMS, as the turn's final reports it (`asrPeakMilli`).
    static func peakMilli(_ peak: Float) -> Int { peak.isFinite ? Int((peak * 1000).rounded()) : 0 }
    /// How far back her words are kept as "just said".
    static let recentSpeechMs: Double = 3000
    /// How fast she may be speaking, in characters a second (her usual 14, slowed or sped up by his setting): the sentence
    /// sounding now has no measured end yet, so its last seconds are taken between the two.
    static let slowestCharsPerSecond: Double = 9, fastestCharsPerSecond: Double = 22
    /// One heard word against one of hers: the same, the start of it (a word cut short), or one letter off (two in a long one).
    static func soundsLike(_ heard: String, _ hers: String) -> Bool {
        if heard == hers { return true }
        let a = Array(heard), b = Array(hers)
        if min(a.count, b.count) >= 3 && (hers.hasPrefix(heard) || heard.hasPrefix(hers)) { return true }
        guard min(a.count, b.count) >= 4 else { return false }
        let allowed = min(a.count, b.count) >= 7 ? 2 : 1
        guard abs(a.count - b.count) <= allowed else { return false }
        var row = Array(0...b.count)
        for i in 1...a.count {
            var diagonal = row[0]; row[0] = i
            for j in 1...b.count {
                let next = min(row[j] + 1, row[j - 1] + 1, diagonal + (a[i - 1] == b[j - 1] ? 0 : 1))
                diagonal = row[j]; row[j] = next
            }
        }
        return row[b.count] <= allowed
    }
    /// The heard words are what she has just said (`recent`: the words of her last seconds). An explicit Stop never is. Words
    /// that open as a command are hers when the opening is hers too and half of the rest is. An opening she did not say may
    /// still be one of her words misheard, when three quarters of what follows is hers: after a soft opening ("no", "actually",
    /// …) any words; after a strong one ("stop", "wait", her name, "hold on", …) three or more. His own "stop …" has interrupted
    /// by then: its first word does. Other words: half of them are hers.
    static func recentlyHers(_ text: String, recent: [String]) -> Bool {
        let h = words(text)
        guard !h.isEmpty, !recent.isEmpty, !isStopCommand(text) else { return false }
        let hers = h.map { w in recent.contains { soundsLike(w, $0) } }
        let share: (Range<Int>) -> Double = { r in r.isEmpty ? 0 : Double(r.filter { hers[$0] }.count) / Double(r.count) }
        guard addressed(text) else { return share(0..<h.count) >= 0.5 }
        let named = h.prefix(3).firstIndex { addressNames.contains($0) }
        let pair = h.count >= 2 && correctionPairs.contains("\(h[0]) \(h[1])")
        let opening = named.map { 0...$0 } ?? (pair ? 0...1 : 0...0)
        let rest = (opening.upperBound + 1)..<h.count
        let openingHers = pair && named == nil ? zip(recent, recent.dropFirst()).contains { $0 == h[0] && $1 == h[1] } : recent.contains(h[opening.upperBound])
        if openingHers { return rest.isEmpty || share(rest) >= 0.5 }
        let strong = named != nil || pair || commandSingle.contains(h[0])
        return rest.count >= (strong ? 3 : 1) && share(rest) >= 0.75
    }
    /// One sentence she has been speaking: when it began and ended on the engine's clock, and its text.
    struct Spoken: Equatable { let id: String; let text: String; let start: Double; var end: Double? }
    /// The words of `spoken` that may have sounded between `from` and `to`. An ended sentence is spread over the time it took;
    /// the one sounding now runs between the slowest and the fastest she may be speaking.
    static func wordsSpoken(_ spoken: [Spoken], from: Double, to: Double) -> [String] {
        var out: [String] = []
        for s in spoken where s.start <= to && (s.end ?? to) >= from {
            let chars = Double(s.text.count)
            let lower, upper: Double
            if let end = s.end {
                let took = max(1, end - s.start)
                lower = (from - s.start) / took * chars; upper = (to - s.start) / took * chars
            } else {
                lower = (from - s.start) / 1000 * slowestCharsPerSecond; upper = (to - s.start) / 1000 * fastestCharsPerSecond
            }
            var at = 0
            for token in s.text.split(whereSeparator: { $0.isWhitespace }) {
                let from = Double(at), to = Double(at + token.count); at += token.count + 1
                if to >= lower && from <= upper { out += words(String(token)) }
            }
        }
        return out
    }

    /// Whether a sentence of this reply must wait (TAI is yielding to speech it could not attribute).
    func shouldHold(replyId: String?) -> Bool { yieldReplyId != nil && (replyId ?? "") == yieldReplyId }
    /// The speaker is holding this sentence.
    func segmentHeld(utteranceId: String) {
        heldSegments += 1; bump("yield.heldSegments")
        emit("yieldHolding", ["utteranceId": utteranceId, "replyId": yieldReplyId ?? ""])
    }
    private func startYield(at t: Double) {
        guard let reply = episodeId else { return }
        yieldReplyId = reply; yieldStartedAt = t; heldSegments = 0
        turnYielded = true   // K3: speech she yielded to was judged not addressed to her; that judgment stands at the close
        bump("yield.started")
        note("yield", ["phase": "start", "replyId": reply])
        emit("interruptionCandidate", ["replyId": reply, "attribution": "unknown", "detectedAt": Int(t)])
        emit("yield", ["replyId": reply, "utteranceId": segmentId ?? lastSegmentId ?? "", "betweenSentences": segmentId == nil, "maxMs": VoiceTurnEngine.maxYieldMs])
        yieldTimer?.cancel()
        yieldTimer = schedule(VoiceTurnEngine.maxYieldMs) { [weak self] in self?.expireYield() }
    }
    /// End a yield. `resumed`: TAI continues at the held sentence. Anything else: the held sentence is dropped.
    private func endYield(_ outcome: String) {
        guard let reply = yieldReplyId else { return }
        let heldMs = yieldStartedAt.map { Int(max(0, now() - $0)) } ?? 0
        yieldReplyId = nil; yieldStartedAt = nil; yieldTimer?.cancel(); yieldTimer = nil
        bump("yield.\(outcome)")
        note("yield", ["phase": outcome, "replyId": reply, "heldMs": heldMs])
        emit("yieldEnded", ["replyId": reply, "outcome": outcome, "heldMs": heldMs, "heldSegments": heldSegments])
        if outcome == "resumed" { resumeHeld() } else { dropHeld(outcome) }
    }
    /// The competing speech ran past the bound: the reply is stopped (recorded as such, not as the owner's command).
    private func expireYield() {
        guard yieldReplyId != nil, let reply = episodeId, reply == yieldReplyId else { return }
        let t = now()
        bargedReplyId = reply
        // Why first, then the held sentence is reported unspoken (the browser must learn the cause before the end).
        emit("bargeIn", ["cause": "yield-expired", "detectedAt": Int(t), "utteranceId": segmentId ?? lastSegmentId ?? "", "replyId": reply, "betweenSentences": segmentId == nil, "afterYield": true])
        endYield("expired")
        stopAskedAt = t
        if stopSpeech("yield-expired") { bump("stop.requested") } else if stopAskedAt == t { stopAskedAt = nil }
        if segmentId == nil { closeEpisode() }
    }

    init(tuning: Tuning = Tuning(), now: @escaping () -> Double, schedule: @escaping (Int, @escaping () -> Void) -> VoiceTimer, emit: @escaping (String, [String: Any]) -> Void) {
        self.tuning = tuning; self.now = now; self.schedule = schedule; self.emit = emit
    }

    // ── runtime tuning (TAI Tuning) ──────────────────────────────────────────────────────────────────
    /// One owner-adjustable value: its broker key, safe range and default. Nothing else in Tuning can be changed at
    /// run time; the echo, two-word and stop-command rules, the 3.5 s recognition window and the room-floor minimum are
    /// not in this list. scripts/tai-native/voice-tuning.mjs and src/utils/tai/tuning/voiceTuning.ts mirror it (tested).
    struct Parameter {
        let key: String
        let min: Double, max: Double, defaultValue: Double
        let integer: Bool
        let read: (Tuning) -> Double
        let write: (inout Tuning, Double) -> Void
    }
    static let parameters: [Parameter] = [
        Parameter(key: "speechHoldMs", min: 80, max: 600, defaultValue: 200, integer: true, read: { $0.energyHoldMs }, write: { $0.energyHoldMs = $1 }),
        Parameter(key: "dipToleranceMs", min: 0, max: 400, defaultValue: 180, integer: true, read: { $0.dipToleranceMs }, write: { $0.dipToleranceMs = $1 }),
        Parameter(key: "relativeThreshold", min: 0.2, max: 0.9, defaultValue: 0.5, integer: false, read: { Double($0.ownerRelativeFraction) }, write: { $0.ownerRelativeFraction = Float($1) }),
        Parameter(key: "noiseFloorMultiplier", min: 1.5, max: 6, defaultValue: 3, integer: false, read: { Double($0.thresholdMultiplier) }, write: { $0.thresholdMultiplier = Float($1) }),
        // The threshold used until the owner's level has been measured (6 voiced buffers), in thousandths RMS.
        Parameter(key: "startThresholdMilli", min: 4, max: 40, defaultValue: 20, integer: false, read: { (Double($0.thresholdMinimum) * 10000).rounded() / 10 }, write: { $0.thresholdMinimum = Float($1 / 1000) }),
        // The lowest the owner-relative threshold may go, in thousandths RMS (0.006 = 6). A quiet microphone may need it
        // lower; the noise-floor multiplier, the two-word rule and echo rejection still apply whatever it is.
        Parameter(key: "minimumThresholdMilli", min: 1, max: 20, defaultValue: 2, integer: false, read: { (Double($0.absoluteMinimum) * 10000).rounded() / 10 }, write: { $0.absoluteMinimum = Float($1 / 1000) }),
        Parameter(key: "partialTurnDelayMs", min: 800, max: 4000, defaultValue: 1600, integer: true, read: { Double($0.partialCloseMs) }, write: { $0.partialCloseMs = Int($1) }),
        Parameter(key: "finalTurnDelayMs", min: 400, max: 3000, defaultValue: 900, integer: true, read: { Double($0.finalCloseMs) }, write: { $0.finalCloseMs = Int($1) }),
        Parameter(key: "sentenceGraceMs", min: 200, max: 1500, defaultValue: 600, integer: true, read: { $0.segmentGapGraceMs }, write: { $0.segmentGapGraceMs = $1 }),
    ]
    static func values(of t: Tuning) -> [String: Double] { Dictionary(uniqueKeysWithValues: parameters.map { ($0.key, $0.read(t)) }) }

    /// Checks proposed values against the allowlist. Unknown keys, non-numbers and out-of-range values are refused; the
    /// whole proposal is refused if any value is (nothing is half-applied). Returns the merged Tuning or the reasons.
    static func validate(_ proposed: [String: Any], onto base: Tuning) -> (tuning: Tuning?, errors: [String]) {
        var t = base, errors: [String] = []
        for key in proposed.keys.sorted() where !parameters.contains(where: { $0.key == key }) { errors.append("\(key): not an adjustable value") }
        for p in parameters {
            guard let raw = proposed[p.key] else { continue }
            guard let n = (raw as? Double) ?? (raw as? Int).map(Double.init) ?? (raw as? NSNumber)?.doubleValue, n.isFinite else { errors.append("\(p.key): must be a number"); continue }
            guard n >= p.min, n <= p.max else { errors.append("\(p.key): must be between \(p.min) and \(p.max)"); continue }
            p.write(&t, p.integer ? n.rounded() : (n * 100).rounded() / 100)
        }
        if errors.isEmpty, t.dipToleranceMs > t.energyHoldMs { errors.append("dipToleranceMs: must not exceed speechHoldMs") }
        if errors.isEmpty, t.absoluteMinimum > t.thresholdMinimum + 0.00001 { errors.append("minimumThresholdMilli: must not exceed startThresholdMilli") }
        return errors.isEmpty ? (t, []) : (nil, errors)
    }

    private(set) var pendingTuning: Tuning?
    private(set) var tuningRevision = 0          // last accepted proposal
    private(set) var appliedRevision = 0         // last proposal in use
    private var appliedAt: Double?

    /// Accepts validated values; they take effect at the next safe boundary (often at once). Never restarts capture.
    func proposeTuning(_ proposed: [String: Any]) -> [String] {
        let (t, errors) = VoiceTurnEngine.validate(proposed, onto: pendingTuning ?? tuning)
        guard let t else { bump("tuning.refused"); return errors }
        pendingTuning = t; tuningRevision += 1; bump("tuning.accepted")
        applyPendingTuningIfSafe(at: now())
        return []
    }

    /// Safe boundary: the owner is not mid-utterance, no interruption evidence is waiting for recognition, and no
    /// energy hold is running. A playback episode may be active (the owner can retune while TAI talks, then talk over it).
    /// v6.9 S1 (A1): both waits follow the recognition window, because until it has passed a sound that qualified under the
    /// old values may still be joined to its words.
    func safeToRetune(at t: Double) -> Bool {
        !turnHeard && finalized.isEmpty && volatile.isEmpty && loudSince == nil
            && t - lastResultAt > interruptionRecognitionWindowMs
            && (qualifiedEnergyAt.map { t - $0 > interruptionRecognitionWindowMs } ?? true)
    }
    private func applyPendingTuningIfSafe(at t: Double) {
        guard let next = pendingTuning, safeToRetune(at: t) else { return }
        tuning = next; pendingTuning = nil; appliedRevision = tuningRevision; appliedAt = t
        bump("tuning.applied")
        emit("tuningApplied", ["revision": appliedRevision, "values": VoiceTurnEngine.values(of: next)])
    }
    func tuningState() -> [String: Any] {
        var out: [String: Any] = ["effective": VoiceTurnEngine.values(of: tuning), "revision": tuningRevision, "appliedRevision": appliedRevision,
                                  "fixed": ["lateFinalWindowMs": Int(tuning.lateFinalWindowMs), "provisionalSettleMs": Int(tuning.provisionalSettleMs), "voicedCloseCeilingMs": Int(tuning.voicedCloseCeilingMs)],
                                  "defaults": VoiceTurnEngine.values(of: Tuning()),
                                  "spec": VoiceTurnEngine.parameters.map { ["key": $0.key, "min": $0.min, "max": $0.max, "default": $0.defaultValue, "integer": $0.integer] },
                                  "basis": "LocAI Voice turn engine values in use; scalars only"]
        if let p = pendingTuning { out["pending"] = VoiceTurnEngine.values(of: p); out["pendingReason"] = "waiting for a safe boundary (you are speaking or an interruption is being decided)" }
        if let a = appliedAt { out["appliedAgoMs"] = Int(max(0, now() - a)) }
        return out
    }

    // ── playback episode: one reply, possibly many sentences ────────────────────────────────────────
    private(set) var episodeId: String?
    private var episodeText = ""
    /// A4: the sentences she spoke lately (acknowledgment lines too), for `recentWords`. Bounded. Kept across a
    /// capture's start: she may be speaking then.
    private var spokenLately: [Spoken] = []
    private func spokenBegan(_ id: String, text: String) {
        let t = now()
        spokenLately.removeAll { s in s.end.map { t - $0 > 60_000 } ?? (s.id == id) }
        spokenLately.append(Spoken(id: id, text: text, start: t, end: nil))
        if spokenLately.count > 24 { spokenLately.removeFirst(spokenLately.count - 24) }
    }
    private func spokenStopped(_ id: String) {
        guard let i = spokenLately.lastIndex(where: { $0.id == id && $0.end == nil }) else { return }
        spokenLately[i].end = now()
    }
    /// What she said in the last three seconds; for a turn already open, from three seconds before its first words (its text
    /// is everything heard since then, not only the newest words).
    private func recentWords(at t: Double) -> [String] {
        VoiceTurnEngine.wordsSpoken(spokenLately, from: min(t, turnFirstResultAt ?? t) - VoiceTurnEngine.recentSpeechMs, to: t)
    }
    /// Why the words alone may not interrupt here, or nil.
    private func ledRefusal(_ text: String, at t: Double) -> String? {
        if VoiceTurnEngine.peakMilli(turnAsrPeak) == 0 { return "silent-microphone" }
        return VoiceTurnEngine.recentlyHers(text, recent: recentWords(at: t)) ? "her-recent-words" : nil
    }
    private(set) var segmentId: String?          // the sentence being spoken now
    private var lastSegmentId: String?
    private var segmentEndedAt: Double?           // last sentence finished; another may follow
    private var episodeComplete = false           // the browser said no more sentences follow
    private var bargedReplyId: String?            // later sentences of an interrupted reply are refused
    private var graceTimer: VoiceTimer?
    /// v6.8.8.4 A2: her acknowledgment line sounding now (its text, for her words heard back), or when it last ended.
    private var ackSegmentId: String?
    private var ackText = ""
    private var ackEndedAt: Double?
    /// Her acknowledgment line is sounding (or just ended): not playback that holds his speech, but its words are hers.
    func ackSounding(at t: Double) -> Bool {
        if ackSegmentId != nil { return true }
        if let ended = ackEndedAt { return t - ended <= tuning.segmentGapGraceMs }
        return false
    }

    // ── v6.8.8.4 A6: her sound on the analyzer's audio clock ────────────────────────────────────────
    /// The live capture's audio clock in seconds (VoiceModule's liveAudioSec through micAudioClockMs); nil when not capturing.
    /// The recognizer's audio ranges are on the same clock, so a result is placed against her sound by its audio, never by
    /// when its text arrived.
    var audioClock: () -> Double? = { nil }
    /// One sentence of hers as the microphone could hear it (acknowledgment lines included), or a turn already judged hers
    /// (`heard`: a later result that begins inside it re-reports that audio).
    struct HerSound { let id: String; let start: Double; var end: Double?; let text: String; let heard: Bool }
    private(set) var herSounds: [HerSound] = []
    static let herSoundsKept = 12
    /// Measured from Ty's two Checkpoint 2 voice logs (tai-mx3nawbc-9nm2ox at his own gain, tai-mx3mcjlr-trnvwa raised): on
    /// the audio clock every recognised word of hers ended 23 to 259 ms BEFORE the logged end of her sentence, never after
    /// it, and the two clocks agree within about ±35 ms. Her sound is taken to end this long after the logged end. What
    /// comes late is the text, not the sound: those results reached LocAI 0.8 to 2.7 s after she stopped.
    static let herSoundTailMs: Double = 100
    /// The clocks' disagreement allowed at her sound's start (same measurement).
    static let audioClockSlackMs: Double = 50
    private func herSoundStarted(_ id: String, text: String) {
        guard let a = audioClock() else { return }
        if let last = herSounds.last, a + 1 < last.start { herSounds = [] }   // a new capture restarted the clock
        herSounds.append(HerSound(id: id, start: a, end: nil, text: text, heard: false))
        if herSounds.count > VoiceTurnEngine.herSoundsKept { herSounds.removeFirst(herSounds.count - VoiceTurnEngine.herSoundsKept) }
    }
    private func herSoundEnded(_ id: String) {
        guard let i = herSounds.lastIndex(where: { $0.id == id && $0.end == nil }) else { return }
        herSounds[i].end = max(herSounds[i].start, audioClock() ?? herSounds[i].start)
    }
    /// Whole words: does `heard` say, in her order, the end of what she just said? Every heard word among her last words
    /// (twice as many, plus two), in order, and his last word one of her last two. No word lists: only her spoken text.
    static func endsHerSpeech(_ heard: String, spoken: String) -> Bool {
        let h = words(heard), s = words(spoken)
        guard !h.isEmpty, !s.isEmpty, let lastHeard = h.last, s.suffix(2).contains(lastHeard) else { return false }
        var i = h.startIndex
        for w in s.suffix(h.count * 2 + 2) where i < h.endIndex && w == h[i] { i += 1 }
        return i == h.endIndex
    }

    /// v6.8.8.4 A6, THE question (one place): did this turn's audio come from her? Its inputs: the turn's audio range (the
    /// recognizer's clock), her sound (the measured window and the words she spoke), the live voice measured while the turn
    /// was open, and a confirmed interruption. Hers when the audio overlaps her sound and either no live voice was measured
    /// in the turn (the only sound in that audio was hers), or it began inside her sound and its words are the end of what
    /// she said. A result that begins inside audio already judged hers is that audio re-reported. Never a turn he continued
    /// (reopened over his own audio) or one confirmed as talking over her. Returns the deciding rule, or nil (his).
    /// It replaces A5's page-side `playback-start` rule (appleSpeechAdapter judgeHerTurn) and the arrival-time window that
    /// let late results of hers through (Checkpoint 2: apple-u9 "favorite mind?", apple-u11, trnvwa's merged sentence).
    func fromHer(text: String) -> String? {
        guard !turnBargeConfirmed, !turnContinues, turnRevision == 0, let s = turnAudioStart, let e = turnAudioEnd else { return nil }
        if let a = audioClock(), let last = herSounds.last, a + 1 < last.start { herSounds = [] }
        let tail = VoiceTurnEngine.herSoundTailMs / 1000, slack = VoiceTurnEngine.audioClockSlackMs / 1000, now = audioClock()
        for h in herSounds.reversed() {
            let end = h.end ?? now ?? h.start
            if h.heard {
                // v6.8.8.8 s9A (B11): Apple's recognizer can carry a finished reply's stale audio start onto a turn he spoke
                // after her playback ended (Ty's 12-13 log: u4/u5 with 15 voiced buffers, u11 with 51). Once her playback
                // is over, a turn with sustained live voice outside it is his, not her audio re-reported.
                if s >= h.start - slack && s < end - slack && !liveSpeechAfterHer() { return "her-audio-again" }
                continue
            }
            guard s <= end + tail, e >= h.start - slack else { continue }
            if turnVoicedBuffers == 0 { return "her-sound" }
            if s >= h.start - slack && VoiceTurnEngine.endsHerSpeech(text, spoken: h.text) { return "her-words" }
        }
        return nil
    }
    /// v6.8.8.8 s9A (B11): voiced buffers counted while she was not playing, at which a turn holds sustained live speech
    /// of his. Not a tunable or a calibration value: the guard of one rule (`her-audio-again`), proven by the simulation's
    /// row B11 (live speech with a stale audio start survives; late echo with no live voice is still dropped).
    static let liveSpeechBuffers = 10
    /// B11: her playback is over and the turn has sustained live voice of its own, outside her playback.
    func liveSpeechAfterHer() -> Bool { !playbackActive(at: now()) && turnVoicedOutsideHer >= VoiceTurnEngine.liveSpeechBuffers }
    /// A turn judged hers (or dropped as speech over her): later results that begin inside its audio are hers too.
    private func rememberHerAudio(text: String) {
        // A final's range is the recognised speech; a partial's end is only where the recognizer's clock was. The window
        // ends with her recognised speech, so his next result (which starts where her final ended) is never taken for it.
        guard let s = turnAudioStart, let e = turnFinalAudioEnd ?? turnAudioEnd, e > s else { return }
        herSounds.append(HerSound(id: "heard-\(turnId)", start: s, end: e, text: text, heard: true))
        if herSounds.count > VoiceTurnEngine.herSoundsKept { herSounds.removeFirst(herSounds.count - VoiceTurnEngine.herSoundsKept) }
    }

    /// Whether the owner speaking now would be talking over TAI.
    func playbackActive(at t: Double) -> Bool {
        guard episodeId != nil else { return false }
        if yieldReplyId != nil && yieldReplyId == episodeId { return true }   // TAI is mid-reply, holding its next sentence
        if segmentId != nil { return true }
        if let ended = segmentEndedAt { return t - ended <= tuning.segmentGapGraceMs }
        return false
    }

    /// v6.8.8.4 A1: LocAI speaks her acknowledgment line ("one moment…") as a sentence of the reply whose id it names with
    /// "-ack" after the reply's own (appleSpeechAdapter playAck; the launcher's ackSpeak keeps the same id).
    static func isAck(_ utteranceId: String) -> Bool { utteranceId.hasSuffix("-ack") }

    /// A sentence is about to be spoken. Returns false when it belongs to a reply the owner already interrupted.
    func segmentStarted(utteranceId: String, replyId: String?, text: String, final: Bool) -> Bool {
        let reply = replyId ?? utteranceId
        if reply == bargedReplyId {
            bump("segmentsRefusedAfterBargeIn")
            note("segmentStart", ["replyId": reply, "refused": true])
            return false
        }
        note("segmentStart", ["replyId": reply, "ack": VoiceTurnEngine.isAck(utteranceId), "final": final])
        /* v6.8.8.4 A2 (Ty's 11-29 sessions: partialsHeldDuringPlayback 16 while her "one moment" line played). Her
           acknowledgment is not a reply: it does not mark the turn answered and it does not open the playback window
           that holds his speech, so his continuing sentence stays his turn. Its words heard back are still hers. */
        if VoiceTurnEngine.isAck(utteranceId) {
            ackSegmentId = utteranceId
            ackText = text
            ackEndedAt = nil
            herSoundStarted(utteranceId, text: text)
            spokenBegan(utteranceId, text: text)
            bump("ackSegments")
            return true
        }
        // Once a response starts, newly extending capture audio can belong to the next request.
        // Keep this boundary through a late same-audio revision of the answered turn.
        lastClosed?.responseStarted = true
        if turnRevision > 0 { turnResponseStarted = true }
        if episodeId != reply {
            closeEpisode()
            episodeId = reply; episodeText = ""; episodeComplete = false; bargedReplyId = nil
            bump("episodes")
        }
        graceTimer?.cancel(); graceTimer = nil; segmentEndedAt = nil
        segmentId = utteranceId; lastSegmentId = utteranceId
        herSoundStarted(utteranceId, text: text)
        spokenBegan(utteranceId, text: text)
        if final { episodeComplete = true }
        episodeText = String((episodeText.isEmpty ? text : episodeText + " " + text).suffix(tuning.echoReferenceMaxChars))
        bump("segments")
        return true
    }

    /// The sentence finished (completed) or was stopped.
    func segmentEnded(utteranceId: String, completed: Bool) {
        if ackSegmentId == utteranceId {
            ackSegmentId = nil
            ackEndedAt = now()
            herSoundEnded(utteranceId)
            spokenStopped(utteranceId)
            note("segmentEnd", ["completed": completed, "ack": true])
            return
        }
        guard segmentId == utteranceId else { return }
        herSoundEnded(utteranceId)
        spokenStopped(utteranceId)
        note("segmentEnd", ["completed": completed, "ack": VoiceTurnEngine.isAck(utteranceId)])
        segmentId = nil
        if !completed || episodeComplete { closeEpisode(); return }
        segmentEndedAt = now()
        graceTimer = schedule(Int(tuning.segmentGapGraceMs)) { [weak self] in
            guard let self, self.segmentId == nil, self.yieldReplyId == nil else { return }   // a held reply is not over
            self.closeEpisode()
        }
    }

    /// The browser has no more sentences for this reply.
    func replyEnded(replyId: String) {
        guard episodeId == replyId else { return }
        note("replyEnd", ["replyId": replyId])
        if segmentId == nil { closeEpisode() } else { episodeComplete = true }
    }

    private func closeEpisode() {
        if yieldReplyId != nil { endYield("reply-ended") }
        graceTimer?.cancel(); graceTimer = nil
        episodeId = nil; segmentId = nil; segmentEndedAt = nil; episodeComplete = false
        loudSince = nil; lastLoudAt = nil; qualifiedEnergyAt = nil; voiceOnsetAt = nil; recentPlayback = []
    }

    // ── energy gate ───────────────────────────────────────────────────────────────────────────────────
    private(set) var noiseFloor: Float = 0.005
    private(set) var lastThreshold: Float = 0
    private var loudSince: Double?
    private var qualifiedEnergyAt: Double?
    /// v6.8.7.3 D9: when the loud run that qualified this reply's interruption evidence began (the owner's voice onset as
    /// the energy gate saw it). Reported on bargeIn so the probe kit can time voice → silence; a scalar, no audio.
    private var voiceOnsetAt: Double?
    private var peakPlaybackRms: Float = 0
    private var lastLoudAt: Double?
    /// The owner's own speaking level, learned while recognition hears them outside playback (not TAI, not the room).
    private(set) var ownerLevel: Float = 0
    /// v6.8.8.2 Gate F (F2): her residual echo level during playback (see `echoFloor`).
    private(set) var echoLevel: Float = 0
    private var ownerSamples = 0
    private var turnLevelSum: Float = 0, turnLevelN = 0
    /// Recent playback buffers (time, RMS) for the scalar explanation of an "energy-not-qualified" decision.
    private var recentPlayback: [(t: Double, rms: Float, channels: [Float])] = []
    /// Live meter (TAI Tuning): the last buffers' levels, scalars only, about one second.
    private var recentLevels: [(t: Double, rms: Float, channels: [Float])] = []
    private(set) var lastLevel: Float = 0
    private(set) var lastChannels: [Float] = []
    private(set) var lastChannelDc: [Float] = []
    /// The rates in Tuning are per buffer of 4,096 frames at 48 kHz (≈ 85.3 ms). A device at another rate or buffer size
    /// delivers buffers of another duration; the rates are rescaled so the floor and the owner level move at the same
    /// speed in time whatever the hardware (a 192 kHz device gives ≈ 21 ms buffers).
    static let referenceBufferMs: Double = 4096.0 / 48.0
    private func perBuffer(_ rate: Float, _ durationMs: Double?) -> Float {
        guard let d = durationMs, d > 0, d.isFinite else { return rate }
        return 1 - Float(pow(Double(1 - rate), d / VoiceTurnEngine.referenceBufferMs))
    }

    /// The threshold in use: 3 × room floor, and a minimum that is 0.02 until the owner's level is known, then half the
    /// owner's level (bounded to 0.006…0.02).
    /// v6.8.8.2 Gate F (F2): the floor her own voice cannot cross: what the microphone heard of her while she played and he
    /// was not speaking (an upper envelope), times `echoFloorMultiplier`. Zero until she has played.
    func echoFloor() -> Float { echoLevel * tuning.echoFloorMultiplier }
    func currentThreshold() -> Float {
        var minimum = tuning.thresholdMinimum
        if ownerSamples >= tuning.ownerSamplesNeeded { minimum = max(tuning.absoluteMinimum, min(tuning.thresholdMinimum, ownerLevel * tuning.ownerRelativeFraction)) }
        return max(noiseFloor * tuning.thresholdMultiplier, echoFloor(), minimum)
    }

    /// v6.8.8.4 A1: when the input last sounded like a voice, by the gate's own measures: above twice the room floor outside
    /// her playback (the rule that teaches the owner's level), above the threshold in use during it. A scalar time only.
    private var lastVoicedAt: Double = -1_000_000_000
    /// How long after a voiced buffer the input still counts as voiced (the gaps between syllables and short words).
    static let voicedHoldMs: Double = 400
    func inputVoiced(at t: Double) -> Bool { t - lastVoicedAt <= VoiceTurnEngine.voicedHoldMs }
    /// K3: the level live voice must pass after her playback to count as his: above twice the room floor (the voiced rule
    /// outside playback), the absolute minimum, and half his own measured speaking level once that is known.
    func hisLevelAfterPlayback() -> Float {
        let own = ownerSamples >= tuning.ownerSamplesNeeded ? ownerLevel * tuning.ownerRelativeFraction : 0
        return max(noiseFloor * 2, tuning.absoluteMinimum, own)
    }

    /// The owner is mid-utterance: recognition is reporting words now or very recently. v6.9 S1 (A1): not the interruption
    /// window. While he counts as speaking, her echo is not learned (F2), the room floor does not rise and what is voiced sets
    /// his level; at 3.5 s a quick reply would play that long with no echo floor under it, and she could qualify as him.
    private func speechInProgress(_ t: Double) -> Bool { turnHeard || t - lastResultAt <= recentRecognitionMs }

    /// One buffer. `rms` is the level of the signal the recognizer hears (DC removed); `durationMs` the buffer's length;
    /// `channels`/`channelDc` the device channels' levels, kept as scalar diagnostics only (they never open the gate).
    func energy(_ rms: Float, durationMs: Double? = nil, channels: [Float] = [], channelDc: [Float] = []) {
        let t = now()
        applyPendingTuningIfSafe(at: t)
        lastLevel = rms; lastChannels = channels; lastChannelDc = channelDc
        turnAsrSum += rms; turnAsrN += 1; turnAsrPeak = max(turnAsrPeak, rms)   // v6.8.8.4 A6: the recognizer's input, per turn
        recentLevels.append((t, rms, channels)); recentLevels.removeAll { t - $0.t > 1000 }
        // Learn the room, not the owner. The floor may always FALL toward a quieter buffer: the room between the owner's
        // words, or while TAI talks into headphones. Voice closure RCA: it used to move only outside both playback and
        // the owner's speech, a moment a fast reply never leaves, so it stayed at its 0.005 start; a voice under 0.010
        // then never counted as the owner's level and the threshold stayed at 0.02 (round 3: no owner level, 87/87 well
        // under the threshold). It still RISES only in quiet outside speech and playback, slowly.
        if rms < noiseFloor { noiseFloor = max(0.0005, noiseFloor + (rms - noiseFloor) * perBuffer(tuning.floorFall, durationMs)) }
        // v6.8.8.4 A2: while her acknowledgment sounds, the microphone hears her: nothing of it is his voice or his level.
        if ackSounding(at: t) && !playbackActive(at: t) { noteLevel(rms, at: t, voiced: false); return }
        let voicedNow = playbackActive(at: t) ? rms > currentThreshold() : rms > noiseFloor * 2
        if voicedNow { lastVoicedAt = t; turnVoicedBuffers += 1; if !playbackActive(at: t) { turnVoicedOutsideHer += 1 } }
        // K3: live voice at his level after her playback ended, in a turn that began over her (see turnVoicedAfterPlaybackMs).
        if turnDuringPlayback && !turnBargeConfirmed && !playbackActive(at: t) && rms > hisLevelAfterPlayback() {
            turnVoicedAfterPlaybackMs += durationMs ?? VoiceTurnEngine.referenceBufferMs
        }
        noteLevel(rms, at: t, voiced: voicedNow)
        guard playbackActive(at: t), let episode = episodeId else {
            loudSince = nil
            if !speechInProgress(t) {
                if rms > noiseFloor { noiseFloor += (rms - noiseFloor) * perBuffer(tuning.floorRise, durationMs) }
            } else {
                // The owner talking to TAI. Diagnostics: each level the gate and each device channel saw while the owner
                // spoke, in 0.001 RMS buckets (no audio), so one Mac run shows which signal carries the owner's voice.
                bump("input.speechMilli.asr.\(levelBucket(rms))")
                for (i, c) in channels.enumerated() { bump("input.speechMilli.ch\(i).\(levelBucket(c))") }
                if rms > noiseFloor * 2 {
                    // Their voiced buffers set the owner level (an average; no audio is kept).
                    ownerLevel = ownerSamples == 0 ? rms : ownerLevel + (rms - ownerLevel) * perBuffer(tuning.ownerLevelRate, durationMs)
                    ownerSamples += 1; turnLevelSum += rms; turnLevelN += 1
                } else { bump("input.speechNotAboveFloor") }
            }
            return
        }
        peakPlaybackRms = max(peakPlaybackRms, rms)
        // v6.8.8.2 Gate F (F2): her echo as the microphone hears it, learned only while he is not speaking (no words recognised
        // now or just now) and the buffer has not qualified as his energy; it rises fast and falls slowly.
        if !speechInProgress(t) && loudSince == nil {
            echoLevel += (rms - echoLevel) * perBuffer(rms > echoLevel ? tuning.echoRiseRate : tuning.echoFallRate, durationMs)
        }
        recentPlayback.append((t, rms, channels)); recentPlayback.removeAll { t - $0.t > tuning.diagnosticWindowMs }
        let threshold = currentThreshold()
        lastThreshold = threshold
        guard rms > threshold else {   // qualified evidence is kept; ASR is asynchronous
            if let last = lastLoudAt, t - last <= tuning.dipToleranceMs { return }   // a dip between syllables
            loudSince = nil; return
        }
        lastLoudAt = t
        if loudSince == nil { loudSince = t }
        guard let since = loudSince, t - since >= tuning.energyHoldMs else { return }
        let first = (qualifiedEnergyAt ?? -1) < since
        qualifiedEnergyAt = t
        guard first else { return }
        voiceOnsetAt = since
        bump("energyQualified")
        trace("energy-qualified", true, false, 0, false, 0, false)
        // Recognition may have arrived before the energy window qualified: join both facts for this reply. The words are in
        // hand, so nothing late is waited for: a sound long after them is another sound (recentRecognitionMs).
        let candidate = cumulative()
        if turnEpisodeId == episode, !candidate.isEmpty, t - lastResultAt <= recentRecognitionMs {
            let decision = maybeBargeIn(text: candidate, echo: !isStopCommand(candidate) && looksLikeEcho(candidate, spoken: turnPlaybackText))
            if decision == "interrupt-speech" || decision == "interrupt-stop" {
                bump("align.recognitionFirst")
                emit("partial", ["turnId": turnId, "text": candidate, "cumulative": true])   // now a confirmed interruption: show it
            }
        }
    }

    @discardableResult
    func maybeBargeIn(text: String, echo: Bool) -> String {
        let t = now(), playback = playbackActive(at: t)
        let age = qualifiedEnergyAt.map { t - $0 }            // reset per reply, kept across its sentences
        let keyword = isStopCommand(text), count = words(text).count
        var decision = episodeId != nil && bargedReplyId == episodeId ? "stop-already-requested"
            : interruptionDecision(enabled: bargeEnabled, playback: playback, wordCount: count, stopCommand: keyword, echo: echo, energyAgeMs: age)
        // Checkpoint A: the energy gate or the two-word rule refused; the recognizer's own words may still carry it.
        let energyRefused = decision == "energy-not-qualified"
        var basis = "energy"
        if energyRefused || decision == "too-few-words" || decision == "energy-expired" {
            if energyRefused { explainNotQualified(at: t) }
            // A4: an explicit Stop is hers only if she has just said it, not if the word is anywhere in her reply.
            let stop = keyword && !recentWords(at: t).contains("stop") ? "command" : nil
            if !echo, turnBeganInPlayback, let led = VoiceTurnEngine.recognitionLed(text, spoken: turnPlaybackText.isEmpty ? episodeText : turnPlaybackText) ?? stop {
                if let why = ledRefusal(text, at: t) {   // A4: no sound in the turn, or her own words of a moment ago
                    basis = "refused-\(why)"
                    bump("recognitionLed.refused.\(why)")
                } else {
                    basis = "recognition-\(led)"
                    bump("recognitionLed.\(led)"); bump("recognitionLed.after.\(decision)")
                    decision = keyword ? "interrupt-stop" : "interrupt-speech"
                }
            }
        }
        var interrupt = decision == "interrupt-stop" || decision == "interrupt-speech"
        // Conversational: speech TAI cannot attribute yields at the sentence boundary instead of stopping the reply.
        if interrupt && policy == .conversational && decision == "interrupt-speech" && !VoiceTurnEngine.addressed(text) {
            if yieldReplyId == nil || yieldReplyId != episodeId { startYield(at: t) }
            emit("interruptionDecision", ["replyId": episodeId ?? "", "decision": "yield-unattributed", "accepted": false, "policy": policy.rawValue, "wordCount": count, "echo": echo, "energyAgeMs": age.map { Int($0) } ?? -1, "detectedAt": Int(t), "basis": basis])
            bump("decision.yield"); trace("yield", playback, true, count, echo, age, false)
            interrupt = false
            return "yield"
        }
        if playback || turnDuringPlayback { bump("decision.\(decision)") }
        if playback || turnDuringPlayback { emit("interruptionDecision", ["replyId": episodeId ?? "", "decision": decision, "accepted": interrupt, "policy": policy.rawValue, "wordCount": count, "echo": echo, "energyAgeMs": age.map { Int($0) } ?? -1, "detectedAt": Int(t), "basis": basis]) }
        trace(decision, playback, true, count, echo, age, interrupt)
        if interrupt {
            if let a = age { bump("align.energyAgeMs.\(msBucket(a))") }
            confirmBargeIn(cause: keyword ? "keyword" : "speech", at: t)
        }
        return decision
    }

    /// The owner's interruption is confirmed: their turn will reach the conversation, the rest of this reply is refused and
    /// the audible sentence (or a held one) stops.
    private func confirmBargeIn(cause: String, at t: Double) {
        turnBargeConfirmed = true
        bargedReplyId = episodeId
        let gap = segmentId == nil
        let afterYield = yieldReplyId != nil
        // bargeIn goes out before the stop, so the browser learns why the sentence ended before it learns that it
        // ended (AVSpeechSynthesizer may report the cancel synchronously; VERIFY on the Mac).
        var fields: [String: Any] = ["cause": cause, "detectedAt": Int(t), "utteranceId": segmentId ?? lastSegmentId ?? "",
                                     "replyId": episodeId ?? "", "betweenSentences": gap, "afterYield": afterYield]
        if let onset = voiceOnsetAt { fields["voiceOnsetAt"] = Int(onset) }   // v6.8.7.3 D9: voice → silence on the Mac
        emit("bargeIn", fields)
        note("bargeIn", ["cause": cause, "betweenSentences": gap, "afterYield": afterYield])
        if afterYield { endYield("barge-in") }   // then the held sentence is dropped: the owner is redirecting TAI
        stopAskedAt = t                                        // set first: the synthesizer may report the stop synchronously
        if stopSpeech(cause) { bump("stop.requested") } else if stopAskedAt == t { stopAskedAt = nil }
        bump(gap ? "bargeInBetweenSentences" : "bargeIn")
        qualifiedEnergyAt = nil; voiceOnsetAt = nil
        if gap { closeEpisode() }
    }

    /// Why the energy gate refused, as counts only: how loud the last 1.5 s of playback got compared with the threshold
    /// (below half, below, or loud but never held for the hold time), and that peak in 0.001 RMS buckets.
    private func explainNotQualified(at t: Double) {
        let window = recentPlayback.filter { t - $0.t <= tuning.diagnosticWindowMs }
        let peak = window.map { $0.rms }.max() ?? 0, threshold = lastThreshold > 0 ? lastThreshold : currentThreshold()
        bump("nq.\(peak <= threshold * 0.5 ? "below-half-threshold" : peak <= threshold ? "below-threshold" : "loud-not-sustained")")
        bump("nq.peakMilli.\(levelBucket(peak))")
        bump("nq.thresholdMilli.\(levelBucket(threshold))")
        // Each device channel's loudest buffer in the same window: if one channel is loud while the recognizer's signal is
        // not, the counts say so (scalars only).
        let width = window.map { $0.channels.count }.max() ?? 0
        for c in 0..<width { bump("nq.ch\(c).peakMilli.\(levelBucket(window.compactMap { c < $0.channels.count ? $0.channels[c] : nil }.max() ?? 0))") }
    }
    func msBucket(_ ms: Double) -> String { ms < 100 ? "0-100" : ms < 300 ? "100-300" : ms < 600 ? "300-600" : ms < 1000 ? "600-1000" : "1000+" }

    // ── stop acknowledgement (scalar receipt of the audible stop after a barge-in) ───────────────────────────
    private var stopAskedAt: Double?
    /// The synthesizer reported the stop of a sentence. Counted only for stops this engine asked for.
    func stopAcknowledged(cause: String?) {
        guard let asked = stopAskedAt else { return }
        stopAskedAt = nil
        let ms = now() - asked
        bump("stop.acknowledged"); bump("stop.latencyMs.\(msBucket(ms))")
        lastStopLatencyMs = Int(max(0, ms))
    }
    private(set) var lastStopLatencyMs: Int?
    func levelBucket(_ rms: Float) -> String {
        let m = rms * 1000
        return m < 5 ? "0-5" : m < 10 ? "5-10" : m < 15 ? "10-15" : m < 20 ? "15-20" : m < 30 ? "20-30" : m < 50 ? "30-50" : "50+"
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
    /* v6.8.8.6 session 5A (K3, Ty's tai-mxc402og-ylqwq6 apple-u8): a turn that began over her reply is held, and at its close
       it was dropped whole as "playback-turn" unless a barge-in was confirmed. u8 began with 8 characters while r7 played;
       r7 ended; then he spoke for about five seconds at his level (voiced 10 to 50 milli) and the turn grew to 79 characters,
       all dropped. By cause: only the part heard during her playback can be her echo. The words the turn had at its last
       result during playback, and the live voice measured after her playback ended at his level, are kept apart; at the
       close, the words after the playback part are his turn when that voice lasted the energy hold time and they are not her
       words again. Without that voice (her own audio after her end, the log's u12 to u15) nothing changes. */
    /// The turn's word count at its last result heard while she played (the part that may be her echo).
    private var turnPlaybackWordCount = 0
    /// Live voice measured in this playback turn after her playback ended, at his level (milliseconds of buffers).
    private var turnVoicedAfterPlaybackMs: Double = 0
    /// K3: she yielded to speech during this turn (a conversation nearby, not addressed to her): never kept as his turn here.
    private var turnYielded = false
    /// v6.8.5.3 Gate E reissue (owner-Mac session tai-tai-mvmf5gz7): the last turn closed, kept so that recognition which
    /// re-reports ITS audio revises that turn instead of opening a duplicate. Before, only a turn closed on provisional
    /// words was remembered, only for 4 s of wall clock, and only to absorb identical words: a request with a pause in the
    /// middle closed on "…and tell", its continuation was swallowed for 4 s, and then the recognizer's whole-sentence
    /// result opened a second turn — two finals, two looks, one cancelled and one refused Qwen request.
    /// Identity now comes from the recognizer's audio range when it reports one (a result that starts inside the closed
    /// turn's audio IS that turn), and otherwise from the words (the closed words followed by more, within the window).
    private struct ClosedTurn {
        var turnId: String; var text: String; var finalizedPart: String; var at: Double
        var audioStart: Double?; var audioEnd: Double?
        /// Closed on provisional words: the browser waits for it to be settled before replying.
        var provisional: Bool
        var revision: Int
        var responseStarted: Bool
        /// v6.8.8 U3: closed on provisional words and the recognizer's own final for it has not arrived yet. That final
        /// always ends later than the close (it carries the trailing silence), so its end says nothing about new speech.
        var awaitingFinal: Bool
    }
    private var lastClosed: ClosedTurn?
    private var settleTimer: VoiceTimer?
    /// A closed turn's audio stays attributable this long after its last result (bounds stale state; audio, not this clock,
    /// decides identity when ranges exist).
    let closedAudioMemoryMs: Double = 30_000
    private var turnAudioStart: Double?
    private var turnRevision = 0
    private var turnResponseStarted = false
    /// Checkpoint A: this turn's first words arrived while TAI was speaking (so they were spoken over him). A late or
    /// revised result for a request made before the reply began never carries a recognition-led interruption.
    private var turnBeganInPlayback = false
    /// v6.8.8.4 A2: this turn was reopened over its own audio (his sentence continuing): not speech over her to hold.
    private var turnContinues = false
    /// v6.8.8.4 A2: buffers of this turn at the voiced level (0 = a quiet microphone: the close keeps the timer alone).
    private var turnVoicedBuffers = 0
    /// B11: the turn's voiced buffers while she was not playing.
    private var turnVoicedOutsideHer = 0
    /// v6.8.8.4 A6 (item 6): the level of every buffer handed to the recognizer while this turn was open (mean and peak,
    /// per mille of RMS; numbers only, no audio): the baseline a trial of another recognizer is measured against.
    private var turnAsrSum: Float = 0, turnAsrN = 0, turnAsrPeak: Float = 0
    /// A4: when this turn's first words arrived (the engine's clock); nil until then.
    private var turnFirstResultAt: Double?
    /// v6.8.8.4 A6: the end of this turn's recognised speech (finals only).
    private var turnFinalAudioEnd: Double?
    private func asrLevelFields() -> [String: Any] {
        turnAsrN > 0 ? ["asrLevelMilli": Int((turnAsrSum / Float(turnAsrN) * 1000).rounded()), "asrPeakMilli": VoiceTurnEngine.peakMilli(turnAsrPeak)] : [:]
    }

    private func cumulative() -> String { [finalized, volatile].filter { !$0.isEmpty }.joined(separator: " ") }
    /// v6.8.8.4 A2: how many of `heard`'s first words repeat the last words of `before` (the recognizer re-reporting the
    /// tail of audio it already gave, in front of what is new). 0 when none do.
    static func leadingOverlap(_ heard: [String], _ before: [String]) -> Int {
        var k = min(heard.count, before.count)
        while k > 0 { if Array(heard.prefix(k)) == Array(before.suffix(k)) { return k }; k -= 1 }
        return 0
    }

    /// v6.8.7.4 round 3 (K1, Ty's session tai-mwjxxavm-p1504q): the words of a turn TAI already answered that the recognizer
    /// still repeats at the start of its results. They are not part of the new turn; only what follows them is.
    private var carriedPrefix: [String] = []
    /// `text` without its first `n` words (as `words` counts them; punctuation-only tokens are skipped).
    /// R3b: the first n words of a turn, as heard (the counterpart of withoutLeadingWords).
    private func leadingWords(_ text: String, _ n: Int) -> String {
        let tokens = text.split(whereSeparator: { $0.isWhitespace }).map(String.init)
        var left = n, i = 0
        while i < tokens.count, left > 0 { left -= words(tokens[i]).count; i += 1 }
        return tokens[..<i].joined(separator: " ")
    }
    private func withoutLeadingWords(_ text: String, _ n: Int) -> String {
        let tokens = text.split(whereSeparator: { $0.isWhitespace }).map(String.init)
        var left = n, i = 0
        while i < tokens.count, left > 0 { left -= words(tokens[i]).count; i += 1 }
        return i < tokens.count ? tokens[i...].joined(separator: " ") : ""
    }
    private func withoutCarried(_ text: String) -> String {
        guard !carriedPrefix.isEmpty else { return text }
        let tokens = text.split(whereSeparator: { $0.isWhitespace }).map(String.init)
        var need = carriedPrefix[...], i = 0
        while i < tokens.count, !need.isEmpty {
            let w = words(tokens[i])
            if w.isEmpty { i += 1; continue }
            guard need.starts(with: w) else { break }
            need = need.dropFirst(w.count); i += 1
        }
        if i == tokens.count && !need.isEmpty { return "" }   // only the answered words again, so far: nothing new yet
        guard need.isEmpty else { return text }                 // not the answered words after all: all of it is new
        return tokens[i...].joined(separator: " ")
    }

    /// v6.8.7.4 round 3 (K1): LocAI says where a turn ends, so both sides agree. The boundary is decided here, in
    /// `closeTurn` (Ty's tuned silence) and `absorbLateResult` (whether later words revise a closed turn). LocAI sends
    /// `answered` when TAI's reply to a turn first sounds and `closed` when it closed a turn itself. Either way, a turn
    /// still open under that id is closed now and LocAI Voice starts a new one, and the closed turn is marked answered:
    /// words that extend it from now on are a new turn, never a revision of the old one that the reply would swallow.
    func turnBoundary(turnId id: String, why: String) {
        guard !id.isEmpty else { return }
        bump("turnBoundary.\(why == "closed" ? "closed" : "answered")")
        note("boundary", ["turnId": id, "why": why == "closed" ? "closed" : "answered"])
        if id == turnId && !cumulative().trimmingCharacters(in: .whitespaces).isEmpty {
            turnTimer?.cancel(); turnTimer = nil
            bump("turnBoundary.closedOpenTurn")
            closeTurn()
        }
        if lastClosed?.turnId == id { lastClosed?.responseStarted = true }
    }

    /// v6.8.8.8 s8 (Gate V6, cause 1): a turn opened over her playback that has heard nothing of his (every result so far was
    /// her words heard back: the echo branch arms no close timer, so such a turn stays open) is stale once her playback is
    /// over and a result arrives whose audio starts after her last sentence's sound ended (its end plus herSoundTailMs): that
    /// result is new speech, not her words re-reported. With no audio range or no measured end of her sound: never (as before,
    /// so her late words re-reported inside her sound are still caught as echo by the open turn). Pure.
    static func echoTurnStale(duringPlayback: Bool, heardHis: Bool, playbackNow: Bool, resultStart: Double?, herEnd: Double?) -> Bool {
        guard duringPlayback, !heardHis, !playbackNow, let s = resultStart, let end = herEnd else { return false }
        return s > end + herSoundTailMs / 1000
    }

    /// v6.8.8.8 s8 (Gate V6, cause 3): whether this turn's first audio could be her sound: it began while she played, or its
    /// audio starts inside one of her sentences (the same windows `fromHer` uses: her sound's end plus herSoundTailMs, the
    /// clocks' slack at its start). False only when LocAI Voice knows the turn began after her sound: then words at its
    /// front that are also her words are his own (he repeated her, as "Add CTA luncheon to" after her "I couldn't add
    /// CTA luncheon to your calendar"), and the page must not cut them as her echo. Sent with the final as startInHerSound.
    func startInHerSound() -> Bool {
        if turnBeganInPlayback || turnDuringPlayback { return true }
        guard let s = turnAudioStart else { return true }   // no range: LocAI Voice cannot say, so the page judges as before
        let tail = VoiceTurnEngine.herSoundTailMs / 1000, slack = VoiceTurnEngine.audioClockSlackMs / 1000, now = audioClock()
        return herSounds.contains { h in s >= h.start - slack && s <= (h.end ?? now ?? h.start) + tail }
    }

    /// v6.8.8.8 s8 (Gate V6, cause 2; diagnostic only, no behaviour): why `fromHer` did not call a turn hers, as one code for
    /// the close note, so the next voice log names which of its conditions let her late words through (Ty's 12-12 apple-u18:
    /// her closing words flushed 2.5 s after r10 ended, closed as his with voiced false). Codes only.
    func herCheck() -> String {
        if turnDuringPlayback { return "heard-over-her" }
        if turnBargeConfirmed { return "barge-confirmed" }
        if turnContinues { return "continues" }
        if turnRevision != 0 { return "revision" }
        guard let s = turnAudioStart, let e = turnAudioEnd else { return "no-audio-range" }
        let mine = herSounds.filter { !$0.heard }
        if mine.isEmpty { return "no-her-sound" }
        let tail = VoiceTurnEngine.herSoundTailMs / 1000, slack = VoiceTurnEngine.audioClockSlackMs / 1000, now = audioClock()
        let over = mine.filter { h in s <= (h.end ?? now ?? h.start) + tail && e >= h.start - slack }
        if over.isEmpty { return s > (mine.last.map { $0.end ?? now ?? $0.start } ?? s) ? "after-her-sound" : "before-her-sound" }
        if turnVoicedBuffers == 0 { return "her-sound-unvoiced" }
        return over.contains { s >= $0.start - slack } ? "voiced-not-her-last-words" : "voiced-began-before-her"
    }

    /// v6.8.8.9 s7 (V3): the page hands the number his next turn takes in this conversation at each capture start, so a
    /// restarted helper numbers on and never reuses a turn id the page holds (tai-mxtevrk6-nh34xu: a restarted helper's
    /// `apple-u1` was absorbed as a late revision of the page's own u1). Never numbers back.
    func numberFrom(_ next: Int) {
        if next - 1 > turnSeq { turnSeq = next - 1 }
    }

    func newTurn() {
        turnLevelSum = 0; turnLevelN = 0
        turnSeq += 1; turnId = "apple-u\(turnSeq)"; finalized = ""; volatile = ""; turnHeard = false
        turnDuringPlayback = false; turnBargeConfirmed = false; turnPlaybackText = ""; turnEpisodeId = nil; turnAudioEnd = nil
        turnPlaybackWordCount = 0; turnVoicedAfterPlaybackMs = 0; turnYielded = false
        turnAudioStart = nil; turnRevision = 0; turnResponseStarted = false; turnBeganInPlayback = false
        carriedPrefix = []
        turnContinues = false; turnVoicedBuffers = 0; turnVoicedOutsideHer = 0; closeFallback = nil; closeWaitSince = nil
        turnAsrSum = 0; turnAsrN = 0; turnAsrPeak = 0; turnFinalAudioEnd = nil; turnFirstResultAt = nil
        if let a = scoreAsk { a.timer.cancel(); scoreAsk = nil }   // Gate C1: an ask or a hold never outlives its turn
        holding = false; turnSmart = [:]
    }

    /// One recognizer result. `audioStart`/`audioEnd` are the result's audio range in seconds when the recognizer reports it.
    func result(text: String, isFinal: Bool, audioStart: Double? = nil, audioEnd: Double? = nil) {
        let t = now()
        note("result", ["final": isFinal, "chars": text.count, "audioStartMs": msOf(audioStart), "audioEndMs": msOf(audioEnd), "voiced": inputVoiced(at: t)])
        if absorbLateResult(text: text, isFinal: isFinal, audioStart: audioStart, audioEnd: audioEnd, at: t) { return }
        /* v6.8.8.8 s8 (Gate V6, cause 1; Ty's 12-12 apple-u17, voice log seq 495 to 537). u17 opened on r9's playback heard back
           (seq 495, suppressed as echo) and stayed open after r9 ended, still marked as heard over her (turnDuringPlayback,
           turnPlaybackText, turnPlaybackWordCount from the echo). His clean words 6 s later joined it, and at its close the K3
           rule (hisPartAfterPlayback) took his first word for the part heard over her (seq 536, playback-part, "Remind",
           droppedWords 1). Such a turn ends when a result arrives whose audio begins after her sound ended: his words start a
           turn of their own. Nothing of the stale turn was ever shown (echo results send no partial). No timing changed. */
        if VoiceTurnEngine.echoTurnStale(duringPlayback: turnDuringPlayback, heardHis: turnHeard, playbackNow: playbackActive(at: t), resultStart: audioStart,
                                         herEnd: herSounds.last(where: { !$0.heard && $0.end != nil })?.end) {
            bump("staleEchoTurnsEnded")
            note("suppressed", ["turnId": turnId, "reason": "stale-echo-turn", "chars": cumulative().count])
            newTurn()
        }
        let text = withoutCarried(text)
        if finalized.isEmpty && volatile.isEmpty && !turnHeard && turnRevision == 0 { turnBeganInPlayback = playbackActive(at: t) }
        lastResultAt = t
        if turnFirstResultAt == nil { turnFirstResultAt = t }
        if isFinal {
            /* v6.8.8.4 A2: with the close waiting while he is still voiced, a final that re-reports this turn's own audio
               can arrive while the turn is open. One that covers it from its start replaces it; one that starts inside
               it loses the words it repeats. Before, it was appended ("…files show me the three biggest files…"). */
            var add = text
            if !finalized.isEmpty, let s = audioStart, let tEnd = turnAudioEnd, s < tEnd - 0.05 {
                if let tStart = turnAudioStart, s <= tStart + 0.05 { finalized = "" }
                else {
                    let w = words(text), k = VoiceTurnEngine.leadingOverlap(w, words(finalized))
                    if k > 0 { add = withoutLeadingWords(text, k) }
                }
            }
            finalized = [finalized, add].filter { !$0.isEmpty }.joined(separator: " "); volatile = ""
        } else { volatile = text }
        if let end = audioEnd { turnAudioEnd = max(turnAudioEnd ?? end, end); if isFinal { turnFinalAudioEnd = max(turnFinalAudioEnd ?? end, end) } }
        if let start = audioStart { turnAudioStart = min(turnAudioStart ?? start, start) }
        let heard = cumulative()
        guard !heard.isEmpty else { return }
        // v6.8.8.4 A2: a turn reopened over its own audio is his sentence continuing, never speech over her to hold back.
        if playbackActive(at: t) && !turnContinues { turnDuringPlayback = true; turnPlaybackText = episodeText; turnEpisodeId = episodeId }
        if turnDuringPlayback && playbackActive(at: t) { turnPlaybackWordCount = words(heard).count }   // K3: the part heard while she played
        if turnDuringPlayback && yieldReplyId != nil { turnYielded = true }   // K3: heard while she holds for unattributed speech
        let ackEcho = ackSounding(at: t) && !isStopCommand(heard) && looksLikeEcho(heard, spoken: ackText)
        let echo = ackEcho || (turnDuringPlayback && !isStopCommand(heard) && looksLikeEcho(heard, spoken: turnPlaybackText))
        maybeBargeIn(text: heard, echo: echo)
        if echo {
            bump("echoSuppressed")
            note("suppressed", ["turnId": turnId, "reason": "echo", "chars": heard.count])
            emit("echoSuppressed", ["turnId": turnId, "chars": heard.count])
            return
        }
        // v6.8.8.4 A6: audio of hers whose text arrived after she stopped is held like speech over her, and dropped at the
        // close unless the turn turns out to be his (live voice, or words that are not hers). Never shown as his words.
        if !turnDuringPlayback, let rule = fromHer(text: heard) {
            bump("partialsHeldAsHers")
            emit("partial", ["turnId": turnId, "text": heard, "cumulative": true, "held": true, "from": rule])
            armCloseTimer(isFinal ? tuning.finalCloseMs : tuning.partialCloseMs, on: isFinal ? "final" : "partial")
            return
        }
        if !turnHeard { turnHeard = true; emit("speechStarted", ["turnId": turnId]) }
        if turnDuringPlayback && !turnBargeConfirmed {
            // Heard while TAI talks, not (yet) an authorized interruption: provisional words are held back from the
            // conversation. They appear once the interruption is confirmed; if it never is, the turn is dropped below
            // (closeTurn) and nothing of it was ever shown as something the owner said.
            bump("partialsHeldDuringPlayback")
            emit("partial", ["turnId": turnId, "text": heard, "cumulative": true, "held": true])
        } else { emit("partial", ["turnId": turnId, "text": heard, "cumulative": true]) }
        armCloseTimer(isFinal ? tuning.finalCloseMs : tuning.partialCloseMs, on: isFinal ? "final" : "partial")
    }

    /// The close timer: recognizer inactivity. Each result re-arms it.
    private func armCloseTimer(_ delayMs: Int, on: String) {
        turnTimer?.cancel()
        // Gate C1: new speech ends a hold, and makes an ask in flight moot (he is still talking).
        if let a = scoreAsk { a.timer.cancel(); scoreAsk = nil; note("smartAskDropped", ["turnId": turnId, "why": "speech"]) }
        if holding { holding = false; turnSmart["holdEnded"] = "speech"; bump("smartTurn.holdEndedBySpeech"); note("smartHoldEnded", ["turnId": turnId, "by": "speech"]) }
        closeWaitSince = nil
        note("timerArmed", ["turnId": turnId, "ms": delayMs, "on": on])
        turnTimer = schedule(delayMs) { [weak self] in self?.closeWhenQuiet() }
    }
    /// How often a close (or a settle) waiting on voiced input looks again.
    static let voicedRecheckMs = 200
    private var closeWaitSince: Double?
    private var closeFallback: String?
    /// v6.8.8.4 A2: the recognizer has been quiet for Ty's delay. The turn closes now unless the input is still voiced, in
    /// which case it waits (re-checking) up to `voicedCloseCeilingMs`. A turn whose input never rose to the voiced level
    /// (a quiet microphone) closes on the timer alone, as before.
    private func closeWhenQuiet() {
        let t = now(), voiced = inputVoiced(at: t)
        if closeWaitSince == nil { note("timerFired", ["turnId": turnId, "voiced": voiced]) }
        if turnVoicedBuffers == 0 {
            closeFallback = "quiet-input"
            bump("close.quietInputFallback")
        } else if voiced {
            if closeWaitSince == nil { closeWaitSince = t; bump("close.deferredVoiced") }
            if let since = closeWaitSince, t - since < tuning.voicedCloseCeilingMs {
                turnTimer = schedule(VoiceTurnEngine.voicedRecheckMs) { [weak self] in self?.closeWhenQuiet() }
                return
            }
            closeFallback = "voiced-ceiling"
            bump("close.voicedCeiling")
        }
        if let since = closeWaitSince { note("closeWaited", ["turnId": turnId, "ms": Int(t - since)]) }
        closeWaitSince = nil
        if askSmartTurn() { return }
        closeTurn()
    }

    /// Gate C1: ask Smart Turn before this close. True when an ask was sent (the close now waits for its answer, at most
    /// smartTurnWaitMs); false when the turn should close now (off, unavailable, a turn heard over her reply, no audio).
    private func askSmartTurn() -> Bool {
        switch smartTurn {
        case .off: return false
        case .unavailable(let why): turnSmart["unscored"] = "unavailable:\(why)"; bump("smartTurn.unscored.unavailable"); return false
        case .on: break
        }
        if cumulative().trimmingCharacters(in: .whitespaces).isEmpty { return false }
        if turnDuringPlayback && !turnBargeConfirmed { turnSmart["unscored"] = "playback-turn"; return false }   // never held: closeTurn decides it
        guard let pcm = smartAudio(), !pcm.isEmpty else { turnSmart["unscored"] = "no-audio"; bump("smartTurn.unscored.noAudio"); return false }
        askSeq += 1
        let id = "\(turnId)-s\(askSeq)", t = now()
        var bytes = Data(capacity: pcm.count * 2)
        for v in pcm { var le = v.littleEndian; withUnsafeBytes(of: &le) { bytes.append(contentsOf: $0) } }
        let timer = schedule(VoiceTurnEngine.smartTurnWaitMs) { [weak self] in self?.smartTurnTimedOut(id) }
        scoreAsk = (id, t, timer)
        bump("smartTurn.asked")
        note("smartAsk", ["turnId": turnId, "askId": id, "samples": pcm.count])
        emit("turnScoreAsk", ["turnId": turnId, "askId": id, "rate": 16000, "pcm": bytes.base64EncodedString()])
        return true
    }
    private func smartTurnTimedOut(_ id: String) {
        guard let a = scoreAsk, a.id == id else { return }
        scoreAsk = nil
        turnSmart["unscored"] = "timeout"; bump("smartTurn.unscored.timeout")
        note("smartAnswer", ["turnId": turnId, "askId": id, "outcome": "timeout"])
        closeTurn()
    }
    /// The launcher's answer (`turnScore` op): P(complete), or why it could not score. An answer for an ask that is no
    /// longer waiting (it timed out, or he spoke again) changes nothing.
    func smartTurnAnswered(askId: String, complete: Double?, error: String?) {
        guard let a = scoreAsk, a.id == askId else { bump("smartTurn.lateAnswers"); return }
        a.timer.cancel(); scoreAsk = nil
        let ms = Int(now() - a.at)
        guard let p = complete, p.isFinite, error == nil else {
            let why = String((error ?? "no-score").prefix(40))
            turnSmart["unscored"] = "error:\(why)"; bump("smartTurn.unscored.error")
            note("smartAnswer", ["turnId": turnId, "askId": askId, "outcome": "error", "ms": ms])
            closeTurn(); return
        }
        turnSmart["scored"] = true; turnSmart["score"] = (p * 100).rounded() / 100; turnSmart["scoreMs"] = ms
        turnSmart.removeValue(forKey: "unscored")
        bump("smartTurn.scored")
        let finished = p >= VoiceTurnEngine.smartTurnComplete
        note("smartAnswer", ["turnId": turnId, "askId": askId, "outcome": finished ? "finished" : "not-finished", "ms": ms, "score": turnSmart["score"]!])
        if finished { closeTurn(); return }
        // Not finished: hold the close until new speech (armCloseTimer) or the bound.
        holding = true; turnSmart["held"] = true; bump("smartTurn.held")
        turnTimer?.cancel()
        turnTimer = schedule(VoiceTurnEngine.smartTurnHoldMs) { [weak self] in self?.smartHoldBound() }
    }
    private func smartHoldBound() {
        guard holding else { return }
        holding = false; turnSmart["holdEnded"] = "bound"; bump("smartTurn.holdEndedByBound")
        note("smartHoldEnded", ["turnId": turnId, "by": "bound"])
        closeTurn()
    }
    /// What this close records about Smart Turn (the close note and the final event). Pure over the turn's facts.
    private func smartFacts() -> [String: Any] {
        if smartTurn == .off && turnSmart.isEmpty { return ["smartTurn": "off"] }
        var r = turnSmart
        let scored = (turnSmart["scored"] as? Bool) == true
        r["smartTurn"] = scored ? "scored" : "unscored"
        if !scored && r["unscored"] == nil { r["unscored"] = "not-asked" }   // closed another way (stop, a flush) before any ask
        if r["held"] == nil { r["held"] = false }
        if (r["held"] as? Bool) == true && r["holdEnded"] == nil { r["holdEnded"] = "closed" }
        return r
    }

    /// A result that re-reports the audio of the last closed turn: identical words are absorbed (and settle a turn that
    /// closed on provisional words); more or different words REOPEN that turn under its own id, so it closes again as a
    /// revision of the same request. A result for new audio leaves it closed (a genuine repeat is never swallowed).
    private func absorbLateResult(text: String, isFinal: Bool, audioStart: Double?, audioEnd: Double?, at t: Double) -> Bool {
        guard let closed = lastClosed else { return false }
        guard finalized.isEmpty, volatile.isEmpty, !turnHeard else { return false }   // a new turn is already under way
        let heard = words(text), closedWords = words(closed.text)
        let sameWords = !heard.isEmpty && (heard == closedWords || (isFinal && looksLikeEcho(text, spoken: closed.text) && heard.count >= closedWords.count - 1))
        let extends = heard.count > closedWords.count && Array(heard.prefix(closedWords.count)) == closedWords
        let tail = VoiceTurnEngine.leadingOverlap(heard, closedWords)
        let carries = extends || (tail > 0 && heard.count > tail)
        let sameAudio: Bool
        if let start = audioStart, let end = closed.audioEnd {
            /* v6.8.8.4 A2 (Ty's tai-mx2bw3w7: "…Oh is Oh is thati…"). A result whose audio starts inside the closed turn's
               audio is that turn, whether or not her reply has begun: before, once she had started, more of it became a
               new turn carrying the old audio's tail. It reopens under its own id; whether her reply stops and the whole
               sentence is answered, or his words become a turn of their own, is the page's one rule (CONTINUATION_MS). */
            // Before her reply began, the start alone says so (an unanswered paused request may still grow). After it, a
            // range that runs on past the closed audio is that turn only while its words carry the turn's own: all of them
            // with more after (K1), or their tail with more after (the re-reported tail): continuous capture reports
            // cumulative ranges, so a distinct next question also "starts inside" the old audio (III), and a repeat of
            // the same words over new audio is a genuine repeat.
            let newAudioAfterResponse = closed.responseStarted && audioEnd.map { $0 > end + 0.05 } == true
            let reReported = closed.awaitingFinal && sameWords
            sameAudio = t - closed.at <= closedAudioMemoryMs && start < end - 0.05 && (!newAudioAfterResponse || reReported || carries)
        } else {
            // Without audio ranges: within the window, a final with the same words, or the same words followed by more.
            // Provisional words that only repeat the turn mean the owner is speaking again.
            // K1: once TAI's reply to the closed turn has begun, more words are the owner's next turn, not a revision.
            // v6.8.8.4 A2: once her reply has begun, the same: more words of the turn are that turn continued; the page's
            // one rule decides whether they join it or become a turn of their own (before, K1 made them a new turn here).
            sameAudio = t - closed.at <= tuning.lateFinalWindowMs && ((isFinal && sameWords) || extends)
        }
        guard sameAudio else {
            // K1: a new turn that the recognizer still reports with the answered words in front: those words are dropped.
            if closed.responseStarted && extends { carriedPrefix = closedWords; bump("answeredWordsDropped") }
            note("late", ["turnId": closed.turnId, "outcome": "newTurn", "chars": text.count, "afterResponse": closed.responseStarted, "carried": !carriedPrefix.isEmpty])
            settleClosed("next-turn"); lastClosed = nil; return false
        }
        lastClosed?.at = t
        if sameWords || (!extends && heard.count <= closedWords.count && looksLikeEcho(text, spoken: closed.text)) {
            bump("lateResultsAbsorbed")
            note("late", ["turnId": closed.turnId, "outcome": "absorbed", "chars": text.count, "final": isFinal])
            emit("lateResultAbsorbed", ["turnId": closed.turnId, "chars": text.count, "final": isFinal])
            if isFinal { settleClosed("final"); lastClosed?.awaitingFinal = false }
            return true
        }
        // The same request, still being spoken or re-recognized: continue it under its own id.
        settleTimer?.cancel(); settleTimer = nil
        bump("turnsReopened")
        note("late", ["turnId": closed.turnId, "outcome": "reopened", "chars": text.count, "final": isFinal, "afterResponse": closed.responseStarted])
        emit("turnReopened", ["turnId": closed.turnId, "chars": text.count, "final": isFinal, "audioRanges": audioStart != nil, "afterResponse": closed.responseStarted])
        turnId = closed.turnId; turnRevision = closed.revision + 1; turnHeard = true; turnContinues = true
        turnResponseStarted = closed.responseStarted
        // A result covering the turn from its start replaces all of it; otherwise it replaces the provisional tail only.
        let fromStart = audioStart.map { s in closed.audioStart.map { s <= $0 + 0.05 } ?? true } ?? true
        finalized = fromStart ? "" : closed.finalizedPart
        // v6.8.8.4 A2: a result that starts with the turn's last words re-reports them: they are not said twice.
        if !fromStart && !extends && tail > 0 { finalized = closed.text; carriedPrefix = Array(heard.prefix(tail)) }
        turnAudioStart = closed.audioStart; turnAudioEnd = closed.audioEnd
        lastClosed = nil
        return false   // the caller assembles it into the reopened turn
    }

    /// v6.8.8.4 A2: a turn closed on provisional words is settled after `provisionalSettleMs` of quiet input ("silence");
    /// while the input is voiced (he is still talking, the recognizer has not caught up) it waits, up to lateFinalWindowMs
    /// from the close ("window"). A quiet microphone is never voiced, so it settles after provisionalSettleMs.
    private func settleWhenQuiet(_ id: String, closedAt: Double) {
        guard lastClosed?.turnId == id, finalized.isEmpty, volatile.isEmpty, !turnHeard else { return }
        let t = now()
        if t - closedAt >= tuning.lateFinalWindowMs { settleClosed("window"); return }
        if inputVoiced(at: t) {
            settleTimer = schedule(VoiceTurnEngine.voicedRecheckMs) { [weak self] in self?.settleWhenQuiet(id, closedAt: closedAt) }
            return
        }
        settleClosed("silence")
    }

    /// The browser replies to a turn once it is settled. A turn closed on provisional words is settled by the
    /// recognizer's final for it, by the next turn, by the microphone stopping, or after `lateFinalWindowMs` of silence.
    private func settleClosed(_ reason: String) {
        settleTimer?.cancel(); settleTimer = nil
        guard let c = lastClosed, c.provisional else { return }
        lastClosed?.provisional = false
        bump("provisionalSettled.\(reason)")
        note("settle", ["turnId": c.turnId, "reason": reason])
        emit("final", ["turnId": c.turnId, "text": c.text, "provisional": false, "settledBy": reason, "revision": c.revision, "timing": timingFacts(closedOn: "settled")])
    }

    /// The calibration a decision actually used (effective values and whether a newer proposal is still pending).
    func timingFacts(closedOn: String) -> [String: Any] {
        ["closedOn": closedOn, "partialTurnDelayMs": tuning.partialCloseMs, "finalTurnDelayMs": tuning.finalCloseMs,
         "appliedRevision": appliedRevision, "pending": pendingTuning != nil,
         "lateFinalWindowMs": Int(tuning.lateFinalWindowMs), "provisionalSettleMs": Int(tuning.provisionalSettleMs)]
    }

    /// K3: the words of a playback turn heard after her playback ended, when live voice at his level lasted the energy hold
    /// time after it and those words are not hers again. Nil: the whole turn is treated as before (dropped).
    /// v6.8.8.6 session 5B R3b: the part heard while she played is dropped only when it is her words (`looksLikeEcho`
    /// against what she was saying); otherwise it is his and stays at the front of his turn (tai-mxc89mt4 apple-u2: his
    /// "How" over her last half second was dropped and "many legs does a spider have?" was all that was left).
    private func hisPartAfterPlayback(_ text: String) -> (text: String, droppedWords: Int)? {
        guard !turnYielded, turnVoicedAfterPlaybackMs >= tuning.energyHoldMs else { return nil }
        let rest = withoutLeadingWords(text, turnPlaybackWordCount).trimmingCharacters(in: .whitespaces)
        guard !words(rest).isEmpty else { return nil }
        if !isStopCommand(rest) && looksLikeEcho(rest, spoken: turnPlaybackText) { return nil }
        let lead = leadingWords(text, turnPlaybackWordCount)
        let leadIsHers = !words(lead).isEmpty && !isStopCommand(lead) && looksLikeEcho(lead, spoken: turnPlaybackText)
        return leadIsHers ? (rest, turnPlaybackWordCount) : (text, 0)
    }

    func closeTurn() {
        var text = cumulative().trimmingCharacters(in: .whitespaces)
        guard !text.isEmpty else { return }
        var afterPlayback: [String: Any]? = nil
        // A delayed recognition final must not bypass the confirmed barge-in boundary merely
        // because synthesis finished between the partial and this timer callback.
        if turnDuringPlayback && !turnBargeConfirmed {
            // v6.8.5.2: an aside TAI yielded to has ended. Addressed after all (the last words named TAI or corrected it)?
            // Then it is a barge-in and the owner's turn is served. Otherwise TAI resumes at its held sentence.
            if yieldReplyId != nil && turnEpisodeId == yieldReplyId && VoiceTurnEngine.addressed(text) {
                bump("yield.addressedAtEnd")
                confirmBargeIn(cause: "speech", at: now())   // energy already qualified when the yield began
            }
            if !turnBargeConfirmed, let his = hisPartAfterPlayback(text) {
                // K3: the part heard while she played is dropped when it is hers (never shown, never answered); his words are his turn.
                bump("playbackTurnsKeptAfterHerEnd")
                afterPlayback = ["droppedWords": his.droppedWords, "voicedAfterMs": Int(turnVoicedAfterPlaybackMs)]
                if his.droppedWords > 0 {
                    note("suppressed", ["turnId": turnId, "reason": "playback-part", "chars": text.count - his.text.count, "voicedAfterMs": Int(turnVoicedAfterPlaybackMs)])
                } else { bump("playbackPartKeptAsHis") }
                text = his.text
            } else if !turnBargeConfirmed {
                if yieldReplyId != nil && turnEpisodeId == yieldReplyId { endYield("resumed") }
                bump("playbackTurnsSuppressed")
                rememberHerAudio(text: turnPlaybackText)
                note("suppressed", ["turnId": turnId, "reason": "playback-turn", "chars": text.count, "voicedAfterMs": Int(turnVoicedAfterPlaybackMs)].merging(asrLevelFields()) { a, _ in a })
                emit("echoSuppressed", ["turnId": turnId, "chars": text.count, "reason": "playback-turn-without-confirmed-interruption"])
                newTurn(); return
            }
        }
        // v6.8.8.4 A6: the one question, asked last with everything the turn gathered. Her audio is dropped here: no final,
        // so nothing of it reaches the page, the router, a model or a host action.
        if !turnDuringPlayback, let rule = fromHer(text: text) {
            bump("herTurnsDropped.\(rule)")
            rememberHerAudio(text: text)
            note("suppressed", ["turnId": turnId, "reason": rule, "chars": text.count, "voicedBuffers": turnVoicedBuffers, "voicedOutsideHer": turnVoicedOutsideHer].merging(asrLevelFields()) { a, _ in a })
            emit("echoSuppressed", ["turnId": turnId, "chars": text.count, "reason": rule])
            newTurn(); return
        }
        let provisional = !volatile.isEmpty
        var fields: [String: Any] = ["turnId": turnId, "text": text, "provisional": provisional, "revision": turnRevision,
                                     "timing": timingFacts(closedOn: provisional ? "provisional" : "final")]
        if let s = turnAudioStart, let e = turnAudioEnd { fields["audioMs"] = [Int(s * 1000), Int(e * 1000)] }
        if let a = afterPlayback { fields["afterHerPlayback"] = a }   // K3: what was dropped as hers, and the voice after
        let herStart = startInHerSound(), checked = herCheck()   // v6.8.8.8 s8 (V6 causes 3 and 2)
        fields["startInHerSound"] = herStart
        let smart = smartFacts()
        fields["smartTurn"] = smart   // Gate C1: scored or not, the score, held or not, how the hold ended
        let voicedAtClose = inputVoiced(at: now())
        if voicedAtClose { fields["closedWhileVoiced"] = true }   // v6.8.8.4 B1: memory does not learn from such a turn
        emit("final", fields)
        var closeNote: [String: Any] = ["turnId": turnId, "provisional": provisional, "revision": turnRevision, "chars": text.count,
                                        "audioStartMs": msOf(turnAudioStart), "audioEndMs": msOf(turnAudioEnd), "voiced": voicedAtClose]
        if let f = closeFallback { closeNote["fallback"] = f }
        closeNote["herCheck"] = checked; closeNote["startInHerSound"] = herStart
        closeNote.merge(smart) { a, _ in a }
        closeNote.merge(asrLevelFields()) { a, _ in a }
        note("close", closeNote)
        onClose?(turnId, now())
        bump(turnRevision > 0 ? "revisedFinals" : "finals")
        if provisional { bump("provisionalCloses") }
        if turnLevelN > 0 && turnRevision == 0 { bump("owner.levelMilli.\(levelBucket(turnLevelSum / Float(turnLevelN)))") }   // the owner's speaking level, per turn
        settleTimer?.cancel(); settleTimer = nil
        if let previous = lastClosed, previous.turnId != turnId { lastClosed = previous; settleClosed("next-turn") }
        lastClosed = ClosedTurn(turnId: turnId, text: text, finalizedPart: ((afterPlayback?["droppedWords"] as? Int) ?? 0) > 0 ? withoutLeadingWords(finalized, turnPlaybackWordCount) : finalized,   /* R3b: only when they were dropped as hers */ at: now(), audioStart: turnAudioStart, audioEnd: turnAudioEnd, provisional: provisional, revision: turnRevision, responseStarted: turnResponseStarted, awaitingFinal: provisional)
        if provisional {
            let id = turnId, closedAt = now()
            settleTimer = schedule(Int(tuning.provisionalSettleMs)) { [weak self] in self?.settleWhenQuiet(id, closedAt: closedAt) }
        }
        newTurn()
    }

    /// A capture started: its device and recognizer layouts, as counts (kept by the launcher across captures).
    func noteCapture(device: InputLayout, analyzer: InputLayout) {
        bump("input.capture.channels.\(device.channels)")
        bump("input.capture.rateHz.\(Int(device.sampleRate))")
        bump("input.capture.\(device.interleaved ? "interleaved" : "deinterleaved").\(device.sampleFormat)")
        bump("input.analyzer.channels.\(analyzer.channels)")
        bump("input.analyzer.\(analyzer.sampleFormat).\(Int(analyzer.sampleRate))")
    }

    /// Live meter (TAI Tuning): what the gate sees now. Scalars only; no words, no audio.
    func levels() -> [String: Any] {
        let t = now()
        let peak = recentLevels.map { $0.rms }.max() ?? 0
        let width = recentLevels.map { $0.channels.count }.max() ?? 0
        let channelPeaks = (0..<width).map { c in recentLevels.compactMap { c < $0.channels.count ? $0.channels[c] : nil }.max() ?? 0 }
        let milli = { (x: Float) in (Double(x) * 10000).rounded() / 10 }   // thousandths, one decimal
        var out: [String: Any] = [
            "levelMilli": milli(lastLevel), "levelPeakMilli": milli(peak),
            "channelsMilli": lastChannels.map(milli), "channelPeaksMilli": channelPeaks.map(milli), "channelDcMilli": lastChannelDc.map(milli),
            "noiseFloorMilli": milli(noiseFloor), "thresholdMilli": milli(currentThreshold()), "ownerLevelMilli": milli(ownerLevel), "ownerSamples": ownerSamples,
            "echoLevelMilli": milli(echoLevel), "echoFloorMilli": milli(echoFloor()), "ownerRelativeMilli": milli(ownerLevel * tuning.ownerRelativeFraction), "minimumMilli": milli(tuning.absoluteMinimum),
            "ownerLevelKnown": ownerSamples >= tuning.ownerSamplesNeeded,
            "holdMs": loudSince.map { Int(max(0, t - $0)) } ?? 0, "holdNeededMs": Int(tuning.energyHoldMs),
            "playback": playbackActive(at: t), "ownerSpeaking": speechInProgress(t), "turnHeld": turnDuringPlayback && !turnBargeConfirmed && turnHeard,
            "energyQualifiedAgoMs": qualifiedEnergyAt.map { Int(max(0, t - $0)) } ?? -1,
            "basis": "levels LocAI Voice measured in the last second; scalars only, nothing recorded",
        ]
        if let ms = lastStopLatencyMs { out["lastStopLatencyMs"] = ms }
        return out
    }

    /// Microphone stopped: flush the turn, forget the energy evidence.
    func reset() {
        if yieldReplyId != nil { endYield("stopped") }   // capture stopped: never resume a held sentence afterwards
        turnTimer?.cancel(); turnTimer = nil
        settleClosed("stopped"); lastClosed = nil
        loudSince = nil; lastLoudAt = nil; qualifiedEnergyAt = nil; voiceOnsetAt = nil; recentPlayback = []; recentLevels = []
        lastLevel = 0; lastChannels = []; lastChannelDc = []
    }

    // ── v6.8.8.4 A1: the engine's own event log (scalars only: no words, no audio) ─────────────────────────
    /// A bounded ring of what the turn engine saw and did, with its own times: each recognizer result (volatile or final,
    /// character count, audio range), each close timer armed and fired, each close (provisional or not), settle, reopen,
    /// late result and what was done with it, playback sentences starting and ending, yields, barge-ins and the input
    /// level's bucket. Ty's sessions showed a sentence closed while he was still talking with no way to say whether the
    /// recognizer stalled or its events were late; this is the record that says which. It is read by the launcher, kept
    /// with the session export on the Mac and never posted. It survives captures (counters reset; this does not).
    static let eventLogCapacity = 4000
    private(set) var eventSeq = 0
    private var eventLog: [[String: Any]] = []
    private var eventsDropped = 0
    private var loggedLevelBucket = ""
    private var loggedLevelAt: Double = -1_000_000_000
    private func note(_ kind: String, _ fields: [String: Any] = [:]) {
        eventSeq += 1
        var e = fields
        e["seq"] = eventSeq
        e["at"] = Int(now())
        e["kind"] = kind
        if eventLog.count >= VoiceTurnEngine.eventLogCapacity {
            eventLog.removeFirst()
            eventsDropped += 1
        }
        eventLog.append(e)
    }
    /// v6.8.8.6 session 6B (C6): the capture's start timing (InputChoice.swift CaptureDiag.timing; numbers only).
    func noteCaptureTiming(_ timing: [String: Any]) { note("captureTiming", timing) }
    /// v6.8.8.8 s8 (Gate V5): how many expected words this capture's recognizer was given, per source (counts and codes only).
    func noteVocabulary(_ facts: [String: Any]) { note("vocabulary", facts) }
    private func msOf(_ seconds: Double?) -> Any { if let s = seconds { return Int((s * 1000).rounded()) } else { return NSNull() } }
    /// The input level's bucket, logged when it changes (at most every 400 ms) so a stall can be read against the
    /// sound that was there. `voiced` is the close rule's own reading (A2).
    private func noteLevel(_ rms: Float, at t: Double, voiced: Bool) {
        let bucket = levelBucket(rms) + (voiced ? "+" : "")
        guard bucket != loggedLevelBucket, t - loggedLevelAt >= 400 else { return }
        loggedLevelBucket = bucket
        loggedLevelAt = t
        note("level", ["milli": levelBucket(rms), "voiced": voiced])
    }
    /// Events after `afterSeq` (the reader keeps the last seq it saw). `seq` resets to 0 only when LocAI Voice restarts.
    func eventLogSnapshot(afterSeq: Int) -> [String: Any] {
        ["events": eventLog.filter { (($0["seq"] as? Int) ?? 0) > afterSeq }, "seq": eventSeq, "capacity": VoiceTurnEngine.eventLogCapacity,
         "dropped": eventsDropped, "basis": "LocAI Voice's turn events with times and counts; no words or audio"]
    }

    // ── counters (scalars only: no words, no audio) ─────────────────────────────────────────────────────
    private(set) var counters: [String: Int] = [:]
    private func bump(_ key: String) { counters[key, default: 0] += 1 }
    func resetCounters() { counters = [:]; peakPlaybackRms = 0 }
    func stats() -> [String: Any] {
        ["counters": counters, "noiseFloorMilli": Int((noiseFloor * 1000).rounded()), "lastThresholdMilli": Int((lastThreshold * 1000).rounded()),
         "peakPlaybackRmsMilli": Int((peakPlaybackRms * 1000).rounded()), "ownerLevelMilli": Int((ownerLevel * 1000).rounded()), "ownerSamples": ownerSamples,
         "thresholdInUseMilli": Int((currentThreshold() * 1000).rounded()), "tuningRevision": appliedRevision, "basis": "scalar counts from LocAI Voice; no words or audio"]
    }
}
