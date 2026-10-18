// LocAI v6.8.5 Gate B — scripted barge-in reproduction for the speech Listener (Foundation only).
//
// Assembled by scripts/tai-native/bargein-sim.mjs with: the shared R2-POLICY block, the v6.8.3 Listener's turn and
// barge-in methods extracted from scripts/tai-speech/TaiSpeechHelper.swift (only the clock, the main-queue timer and
// the AV fields substituted; the driver lists each substitution), and LocAI Voice's VoiceTurnEngine (BargeIn.swift).
// Both are driven by the same scripted microphone energy, recognizer results and sentence playback.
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
}

struct Outcome { var bargeIns = 0; var firstBargeInAt: Double?; var stoppedAt: Double?; var finals: [String] = []; var echoSuppressed = 0; var lateAbsorbed = 0; var sentencesSpoken = 0 }

protocol Target {
    var speaker: SimSpeaker { get }
    func energy(_ rms: Float)
    func result(_ h: Heard)
    func speak(id: String, reply: String, text: String, final: Bool) -> Bool
    func replyEnd(_ reply: String)
}

final class LegacyTarget: Target {
    let speaker = SimSpeaker()
    let l = LegacyListener()
    init() { l.speaker = speaker; l.newTurn() }
    func energy(_ rms: Float) { l.onEnergy(rms) }
    func result(_ h: Heard) { l.onResult(text: h.text, isFinal: h.final) }
    func speak(id: String, reply: String, text: String, final: Bool) -> Bool { true }   // the helper ignores replyId/final
    func replyEnd(_ reply: String) {}                                                   // the launcher does not forward it
}

final class EngineTarget: Target {
    let speaker = SimSpeaker()
    let e: VoiceTurnEngine
    init() {
        e = VoiceTurnEngine(now: { simClock }, schedule: { ms, body in let w = SimWork(body); simAfter(ms, w); return w }, emit: { emit($0, $1) })
        let sp = speaker
        e.stopSpeech = { cause in sp.stop(cause: cause) }
        speaker.onEnded = { [weak self] id, completed in self?.e.segmentEnded(utteranceId: id, completed: completed) }
        e.newTurn()
    }
    func energy(_ rms: Float) { e.energy(rms) }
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
    func speakSentence(_ i: Int) {
        guard !aborted, i < s.sentences.count else { if !aborted { target.replyEnd(reply) }; return }
        let id = "\(reply)-s\(i + 1)", last = i == s.sentences.count - 1
        guard target.speak(id: id, reply: reply, text: s.sentences[i].text, final: last && s.markFinalSentence) else { aborted = true; return }
        out.sentencesSpoken += 1
        target.speaker.begin(id, s.sentences[i].text, durationMs: s.sentences[i].ms)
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
    if !s.sentences.isEmpty { simAt(s.replyAt, SimWork { speakSentence(0) }) }
    for h in s.heard { simAt(h.at, SimWork { target.result(h) }) }
    // microphone buffers: 4,096 frames at 48 kHz ≈ 85 ms
    var t = 0.0
    while t <= s.endAt {
        let at = t
        simAt(at, SimWork {
            var power = s.ambient * s.ambient
            for b in s.owner where at >= b.from && at < b.to {
                var level = b.rms
                if b.syllabic { let k = Int(at / 85.33) % 3; level *= k == 2 ? 0.45 : k == 1 ? 0.85 : 1.15 }   // a quieter buffer between syllables
                power += level * level
            }
            if target.speaker.speaking { power += s.echoRms * s.echoRms }
            target.energy(power.squareRoot())
        })
        t += 85.33
    }
    simRun(until: s.endAt)
    simOnEmit = nil
    for e in simEvents {
        switch e.type {
        case "bargeIn": out.bargeIns += 1; if out.firstBargeInAt == nil { out.firstBargeInAt = e.at }
        case "final": out.finals.append(e.fields["text"] as? String ?? "")
        case "echoSuppressed": out.echoSuppressed += 1
        case "lateResultAbsorbed": out.lateAbsorbed += 1
        default: break
        }
    }
    out.stoppedAt = target.speaker.stops.first?.at
    return out
}
