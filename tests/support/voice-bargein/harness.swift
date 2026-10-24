// LocAI v6.8.5 Gate B — scripted barge-in reproduction for the speech Listener (Foundation only).
//
// Assembled by scripts/tai-native/bargein-sim.mjs with: the shared R2-POLICY block, the v6.8.3 Listener's turn and
// barge-in methods extracted from scripts/tai-speech/TaiSpeechHelper.swift (only the clock, the main-queue timer and
// the AV fields substituted; the driver lists each substitution), and LocAI Voice's VoiceTurnEngine (BargeIn.swift).
// Both are driven by the same scripted microphone energy, recognizer results and sentence playback.
//
// v6.8.5 voice closure: each buffer is modelled along the real capture path. The device delivers 1…n channels (each with
// its own voice gain, noise and DC offset); AVAudioConverter makes the one-channel buffer SpeechAnalyzer hears (either
// keeping channel 0 or mixing the channels). The v6.8.3 Listener and the f9167c6 engine measured channel 0 of the device
// buffer, DC included; the corrected engine measures the recognizer's buffer, DC removed (SignalMeter.swift).
//
// What this is: a source-level reproduction with scripted inputs. What it is not: acoustic evidence, a measurement of
// SpeechTranscriber latency, or the owner's legacy-versus-Voice comparison on the Mac (not performed).

// ── virtual clock, scheduler and event capture ──────────────────────────────────────────────────────
var simClock: Double = 0
func nowMs() -> Double { simClock }
var simEvents: [(at: Double, type: String, fields: [String: Any])] = []
var simOnEmit: ((String, [String: Any]) -> Void)?
func emit(_ type: String, _ fields: [String: Any] = [:]) { simEvents.append((simClock, type, fields)); simOnEmit?(type, fields) }

final class SimWork: VoiceTimer {
    let body: () -> Void
    var cancelled = false
    init(_ body: @escaping () -> Void) { self.body = body }
    func cancel() { cancelled = true }
}
var simQueue: [(at: Double, seq: Int, work: SimWork)] = []
var simSeq = 0
func simAfter(_ ms: Int, _ work: SimWork) { simAt(simClock + Double(ms), work) }
func simAt(_ at: Double, _ work: SimWork) { simSeq += 1; simQueue.append((at, simSeq, work)) }
func simRun(until end: Double) {
    while true {
        guard let next = simQueue.enumerated().filter({ $0.element.at <= end }).min(by: { ($0.element.at, $0.element.seq) < ($1.element.at, $1.element.seq) }) else { break }
        simQueue.remove(at: next.offset)
        simClock = max(simClock, next.element.at)
        if !next.element.work.cancelled { next.element.work.body() }
    }
    simClock = end
}

// ── the speaker both listeners see ──────────────────────────────────────────────────────────────────
final class SimSpeaker {
    var utteranceId: String?
    var text = ""
    var stopRequestedAt: Double?
    var speaking: Bool { utteranceId != nil }
    var onEnded: ((String, Bool) -> Void)?
    var naturalEnd: SimWork?
    var stops: [(at: Double, cause: String)] = []
    func begin(_ id: String, _ text: String, durationMs: Double) {
        utteranceId = id; self.text = text; stopRequestedAt = nil
        let w = SimWork { [weak self] in self?.end(completed: true) }
        naturalEnd = w; simAt(simClock + durationMs, w)
    }
    @discardableResult func stop(cause: String) -> Bool {
        guard speaking else { return false }
        stopRequestedAt = simClock; stops.append((simClock, cause)); naturalEnd?.cancel()
        simAfter(5, SimWork { [weak self] in self?.end(completed: false) })   // AVSpeechSynthesizer didCancel
        return true
    }
    func end(completed: Bool) {
        guard let id = utteranceId else { return }
        utteranceId = nil
        onEnded?(id, completed)
    }
}

// LEGACY-LISTENER (inserted by the driver)

// ── scenario description ────────────────────────────────────────────────────────────────────────────
struct Burst { let from: Double; let to: Double; let rms: Float; var syllabic = false }   // syllabic: level varies buffer to buffer like speech
/// How AVAudioConverter turns the device channels into the recognizer's one channel (not known for the owner's Mac:
/// both are modelled; the recognizer transcribing the owner means the voice is in whichever it is).
enum AnalyzerMix { case keepsChannel0, mixesChannels }
struct DeviceModel {
    var channels = 1
    var voiceGain: [Float] = [1]          // the owner's (and TAI's echoed) voice reaching each channel
    var noise: [Float]? = nil             // per-channel independent noise; nil = the scenario's ambient on every channel
    var dc: [Float] = [0]                 // per-channel DC offset
    var mix: AnalyzerMix = .keepsChannel0
    var bufferMs: Double = 85.33          // 4,096 frames at 48 kHz; 21.33 at 192 kHz
}
/// One microphone buffer as each measurement sees it.
struct SimBuffer { let ch0Raw: Float; let analyzer: Float; let channels: [Float]; let dc: [Float]; let durationMs: Double }
struct Heard { let at: Double; let text: String; let final: Bool; var audioStart: Double? = nil; var audioEnd: Double? = nil }
struct Scenario {
    let id: String
    let summary: String
    var ambient: Float = 0.003
    var echoRms: Float = 0                 // 0 = headphones; >0 = TAI's voice reaching the microphone (speakers)
    var owner: [Burst] = []                // the owner's own voice
    var heard: [Heard] = []                // recognizer results (owner's words or echoed TAI words)
    var replyAt: Double = 0
    var sentences: [(text: String, ms: Double)] = []
    var gapMs: Double = 60                 // ttsEnded → launcher → browser → next speak
    var markFinalSentence = true
    var endAt: Double = 0
    var expectBargeIn: Bool                // what correct behaviour is
    var expectFinals: Int                  // owner turns that should reach the brain
    var expectTexts: [String]? = nil       // v6.8.5.3 E reissue: the words each logical turn ends with (in order)
    var device = DeviceModel()
    var tuning: [String: Double] = [:]     // TAI Tuning values proposed before the scenario starts (engine only)
    var retuneAt: Double? = nil            // propose `retune` at this time (engine only)
    var retune: [String: Double] = [:]
    var policy = "immediate"                // v6.8.5.2: VoiceTurnEngine.InterruptionPolicy (engine only)
}

struct Outcome { var yields = 0; var yieldOutcomes: [String] = []; var heldSentences = 0; var heldPartials = 0; var unconfirmedShown = 0; var tuningAppliedAt: Double? = nil; var bargeIns = 0; var firstBargeInAt: Double?; var stoppedAt: Double?; var finals: [String] = []; var finalEvents = 0; var provisionalFinals = 0; var responses: [String] = []; var echoSuppressed = 0; var lateAbsorbed = 0; var sentencesSpoken = 0 }

protocol Target {
    var speaker: SimSpeaker { get }
    func buffer(_ b: SimBuffer)
    func propose(_ values: [String: Double])
    func result(_ h: Heard)
    func speak(id: String, reply: String, text: String, final: Bool) -> Bool
    func replyEnd(_ reply: String)
}

final class LegacyTarget: Target {
    let speaker = SimSpeaker()
    let l = LegacyListener()
    init() { l.speaker = speaker; l.newTurn() }
    func buffer(_ b: SimBuffer) { l.onEnergy(b.ch0Raw) }                                // the helper reads floatChannelData[0]
    func propose(_ values: [String: Double]) {}
    func result(_ h: Heard) { l.onResult(text: h.text, isFinal: h.final) }
    func speak(id: String, reply: String, text: String, final: Bool) -> Bool { true }   // the helper ignores replyId/final
    func replyEnd(_ reply: String) {}                                                   // the launcher does not forward it
}

final class EngineTarget: Target {
    let speaker = SimSpeaker()
    let e: VoiceTurnEngine
    /// false: the f9167c6 measurement (device channel 0, DC included); true: the recognizer's buffer, DC removed.
    let aligned: Bool
    init(aligned: Bool = true) {
        self.aligned = aligned
        e = VoiceTurnEngine(now: { simClock }, schedule: { ms, body in let w = SimWork(body); simAfter(ms, w); return w }, emit: { emit($0, $1) })
        let sp = speaker
        e.stopSpeech = { cause in sp.stop(cause: cause) }
        speaker.onEnded = { [weak self] id, completed in if !completed { self?.e.stopAcknowledged(cause: nil) }; self?.e.segmentEnded(utteranceId: id, completed: completed) }
        e.newTurn()
    }
    func buffer(_ b: SimBuffer) {
        if aligned { e.energy(b.analyzer, durationMs: b.durationMs, channels: b.channels, channelDc: b.dc) } else { e.energy(b.ch0Raw) }
    }
    func propose(_ values: [String: Double]) { let errors = e.proposeTuning(values); precondition(errors.isEmpty, "\(errors)") }
    func result(_ h: Heard) { e.result(text: h.text, isFinal: h.final, audioStart: h.audioStart, audioEnd: h.audioEnd) }
    func speak(id: String, reply: String, text: String, final: Bool) -> Bool { e.segmentStarted(utteranceId: id, replyId: reply, text: text, final: final) }
    func replyEnd(_ reply: String) { e.replyEnded(replyId: reply) }
}

func run(_ s: Scenario, _ target: Target) -> Outcome {
    simClock = 0; simQueue = []; simSeq = 0; simEvents = []
    var out = Outcome()
    var aborted = false
    let reply = "apple-r1"
    // the browser: speak sentences one after another; stop when a sentence ends uncompleted or a barge-in arrives
    var heldIndex: Int? = nil
    func speakSentence(_ i: Int) {
        guard !aborted, i < s.sentences.count else { if !aborted { target.replyEnd(reply) }; return }
        let id = "\(reply)-s\(i + 1)", last = i == s.sentences.count - 1
        // v6.8.5.2: the speaker holds the next sentence while the engine yields (VoiceModule Speaker.speak).
        if let e = target as? EngineTarget, e.e.shouldHold(replyId: reply) { heldIndex = i; e.e.segmentHeld(utteranceId: id); return }
        guard target.speak(id: id, reply: reply, text: s.sentences[i].text, final: last && s.markFinalSentence) else { aborted = true; return }
        out.sentencesSpoken += 1
        target.speaker.begin(id, s.sentences[i].text, durationMs: s.sentences[i].ms)
    }
    if let e = target as? EngineTarget {
        e.e.policy = VoiceTurnEngine.InterruptionPolicy(rawValue: s.policy) ?? .immediate
        e.e.resumeHeld = { if let i = heldIndex { heldIndex = nil; speakSentence(i) } }
        e.e.dropHeld = { _ in if heldIndex != nil { heldIndex = nil; aborted = true } }
    }
    let previous = target.speaker.onEnded
    var index = 0
    target.speaker.onEnded = { id, completed in
        previous?(id, completed)
        if !completed { aborted = true; return }
        index += 1; let next = index
        simAfter(Int(s.gapMs), SimWork { speakSentence(next) })
    }
    // the browser's reaction to a barge-in event: its controller sends interrupt ~30 ms later
    simOnEmit = { type, _ in
        guard type == "bargeIn" else { return }
        aborted = true
        simAfter(30, SimWork { _ = target.speaker.stop(cause: "interrupt") })
    }
    if !s.tuning.isEmpty { target.propose(s.tuning) }
    if let at = s.retuneAt { let values = s.retune; simAt(at, SimWork { target.propose(values) }) }
    if !s.sentences.isEmpty { simAt(s.replyAt, SimWork { speakSentence(0) }) }
    for h in s.heard { simAt(h.at, SimWork { target.result(h) }) }
    // microphone buffers along the capture path (see DeviceModel)
    let d = s.device, n = max(1, d.channels)
    var t = 0.0
    while t <= s.endAt {
        let at = t
        simAt(at, SimWork {
            var voicePower: Float = 0
            for b in s.owner where at >= b.from && at < b.to {
                var level = b.rms
                if b.syllabic { let k = Int(at / 85.33) % 3; level *= k == 2 ? 0.45 : k == 1 ? 0.85 : 1.15 }   // a quieter buffer between syllables
                voicePower += level * level
            }
            if target.speaker.speaking { voicePower += s.echoRms * s.echoRms }
            let voice = voicePower.squareRoot()
            let gain = (0..<n).map { $0 < d.voiceGain.count ? d.voiceGain[$0] : d.voiceGain.last ?? 1 }
            let noise = (0..<n).map { c in d.noise.map { c < $0.count ? $0[c] : $0.last ?? 0 } ?? s.ambient }
            let dc = (0..<n).map { $0 < d.dc.count ? d.dc[$0] : d.dc.last ?? 0 }
            let channels = (0..<n).map { c in (voice * gain[c] * voice * gain[c] + noise[c] * noise[c]).squareRoot() }   // AC level per channel
            let analyzer: Float
            switch d.mix {
            case .keepsChannel0: analyzer = channels[0]
            case .mixesChannels:   // the voice is the same source on every channel (adds in amplitude); noise is independent
                let v = voice * gain.reduce(0, +) / Float(n), nz = noise.reduce(Float(0)) { $0 + $1 * $1 }.squareRoot() / Float(n)
                analyzer = (v * v + nz * nz).squareRoot()
            }
            let raw0 = (channels[0] * channels[0] + dc[0] * dc[0]).squareRoot()                                    // RMS of channel 0 with its DC
            target.buffer(SimBuffer(ch0Raw: raw0, analyzer: analyzer, channels: channels, dc: dc, durationMs: d.bufferMs))
        })
        t += d.bufferMs
    }
    simRun(until: s.endAt)
    simOnEmit = nil
    var finalOrder: [String] = [], responded = Set<String>()
    let finalTurnIds = Set(simEvents.filter { $0.type == "final" }.compactMap { $0.fields["turnId"] as? String })
    for e in simEvents {
        switch e.type {
        case "partial":
            if e.fields["held"] as? Bool == true { out.heldPartials += 1 }
            else if let id = e.fields["turnId"] as? String, !finalTurnIds.contains(id) { out.unconfirmedShown += 1 }   // shown, never became a turn
        case "tuningApplied": if out.tuningAppliedAt == nil, s.retuneAt != nil, e.at >= (s.retuneAt ?? 0) { out.tuningAppliedAt = e.at }
        case "bargeIn": out.bargeIns += 1; if out.firstBargeInAt == nil { out.firstBargeInAt = e.at }
        // v6.8.5.3 E reissue: a turn is identified by its turnId; a later `final` for the same id revises it (the same
        // audio, more words). `responses` is what the browser starts a reply for: the first non-provisional final per id.
        case "final":
            out.finalEvents += 1
            let id = e.fields["turnId"] as? String ?? "", text = e.fields["text"] as? String ?? ""
            if e.fields["provisional"] as? Bool == true { out.provisionalFinals += 1 }
            if let i = finalOrder.firstIndex(of: id) { out.finals[i] = text } else { finalOrder.append(id); out.finals.append(text) }
            if e.fields["provisional"] as? Bool != true && !responded.contains(id) { responded.insert(id); out.responses.append(text) }
        case "echoSuppressed": out.echoSuppressed += 1
        case "lateResultAbsorbed": out.lateAbsorbed += 1
        case "yield": out.yields += 1
        case "yieldEnded": out.yieldOutcomes.append(e.fields["outcome"] as? String ?? "")
        case "yieldHolding": out.heldSentences += 1
        default: break
        }
    }
    out.stoppedAt = target.speaker.stops.first?.at
    return out
}
