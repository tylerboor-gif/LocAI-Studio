// LocAI v6.8.5 Gate B — the scripted scenarios and their verdicts (appended after harness.swift by the driver).
// Output: one JSON object per scenario and listener on stdout.

let question = Burst(from: 0, to: 2500, rms: 0.06)
let questionHeard = [Heard(at: 800, text: "give", final: false), Heard(at: 1500, text: "give me ten", final: false),
                     Heard(at: 2300, text: "give me ten tips for recording vocals", final: false),
                     Heard(at: 2700, text: "give me ten tips for recording vocals", final: true)]
let questionClosed: Double = 2700 + 900
let tips: [(text: String, ms: Double)] = [("Here are ten tips for recording vocals at home.", 2800), ("First, pick a quiet room with soft furnishings.", 2800),
                                          ("Second, keep a hand's width from the microphone.", 2800), ("Third, use a pop filter.", 1800)]
func sentenceStart(_ s: Scenario, _ i: Int) -> Double { s.replyAt + s.sentences.prefix(i).reduce(0) { $0 + $1.ms + s.gapMs } }

var scenarios: [(Scenario, Bool)] = []   // (scenario, known limit: neither listener is expected to handle it)

// S1 — headphones, owner talks over the middle of a sentence. Sweep: brain time before TAI's first word × how loud the
// interruption is relative to the question (same person, same microphone).
for brain in [300.0, 800, 1500] {
    for ratio: Float in [0.8, 1.0, 1.25] {
        var s = Scenario(id: "S1-midsentence-brain\(Int(brain))-level\(Int(ratio * 100))",
                         summary: "Headphones. Owner interrupts mid-sentence; TAI's first word \(Int(brain)) ms after the turn closed; interruption at \(Int(ratio * 100))% of the question's level.",
                         expectBargeIn: true, expectFinals: 2)
        s.owner = [question]; s.heard = questionHeard; s.replyAt = questionClosed + brain; s.sentences = tips
        let at = s.replyAt + 1200
        s.owner.append(Burst(from: at, to: at + 1300, rms: 0.06 * ratio))
        s.heard += [Heard(at: at + 600, text: "wait", final: false), Heard(at: at + 900, text: "wait hold on", final: false),
                    Heard(at: at + 1400, text: "wait hold on a second", final: true)]
        s.endAt = at + 4000
        scenarios.append((s, false))
    }
}

// S2 — headphones, a short "hold on" spoken across the boundary between two sentences (slow brain, so the noise floor
// has recovered and only the sentence boundary differs).
do {
    var s = Scenario(id: "S2-across-sentence-boundary", summary: "Headphones. A 0.4 s \"hold on\" starts 250 ms before sentence 1 ends; its words are recognised during sentence 2.",
                     expectBargeIn: true, expectFinals: 2)
    s.owner = [question]; s.heard = questionHeard; s.replyAt = questionClosed + 1500; s.sentences = tips
    let boundary = sentenceStart(s, 1) - s.gapMs
    s.owner.append(Burst(from: boundary - 250, to: boundary + 150, rms: 0.08))
    s.heard += [Heard(at: boundary + 200, text: "hold", final: false), Heard(at: boundary + 500, text: "hold on", final: false),
                Heard(at: boundary + 1100, text: "hold on", final: true)]
    s.endAt = boundary + 4000
    scenarios.append((s, false))
}

// S3 — speakers, nobody talks; the recognizer transcribes TAI's own voice and the transcript runs on into sentence 2.
// Two speaker volumes: TAI's voice at the microphone below and above the owner's speaking level.
for echo: Float in [0.05, 0.09] {
    var s = Scenario(id: "S3-speakers-own-voice-across-sentences-echo\(Int(echo * 1000))", summary: "Speakers, owner silent. TAI's own voice (\(Int(echo * 1000))/1000 RMS at the microphone) is transcribed across a sentence boundary.",
                     expectBargeIn: false, expectFinals: 1)
    s.owner = [question]; s.heard = questionHeard; s.echoRms = echo; s.replyAt = questionClosed + 800; s.sentences = tips
    let s1 = s.replyAt, s2 = sentenceStart(s, 1)
    s.heard += [Heard(at: s1 + 900, text: "here are ten", final: false), Heard(at: s1 + 1900, text: "here are ten tips for recording", final: false),
                Heard(at: s1 + 2700, text: "here are ten tips for recording vocals at home", final: false),
                Heard(at: s2 + 700, text: "here are ten tips for recording vocals at home first pick a", final: false),
                Heard(at: s2 + 1500, text: "here are ten tips for recording vocals at home first pick a quiet room", final: true)]
    s.endAt = s2 + 5000
    scenarios.append((s, false))
}

// S4 — the recognizer's final for a question arrives 1.7 s after its last provisional result.
for withRanges in [false, true] {
    var s = Scenario(id: withRanges ? "S4-late-final-with-audio-ranges" : "S4-late-final", summary: "No playback. The final result for the owner's question arrives 1.7 s after the last provisional result\(withRanges ? " (results carry audio ranges)" : "").",
                     expectBargeIn: false, expectFinals: 1)
    s.owner = [Burst(from: 0, to: 2400, rms: 0.06)]
    s.heard = [Heard(at: 700, text: "what is", final: false, audioStart: withRanges ? 0.2 : nil, audioEnd: withRanges ? 0.6 : nil),
               Heard(at: 1400, text: "what is twelve", final: false, audioStart: withRanges ? 0.2 : nil, audioEnd: withRanges ? 1.2 : nil),
               Heard(at: 2300, text: "what is twelve times twelve", final: false, audioStart: withRanges ? 0.2 : nil, audioEnd: withRanges ? 2.2 : nil),
               Heard(at: 4000, text: "what is twelve times twelve", final: true, audioStart: withRanges ? 0.2 : nil, audioEnd: withRanges ? 2.3 : nil)]
    s.endAt = 7000
    scenarios.append((s, false))
}

// S5 — genuine repeats must never be swallowed.
do {
    var s = Scenario(id: "S5-genuine-repeat", summary: "No playback. The owner asks, then asks the same thing again 2 s later.", expectBargeIn: false, expectFinals: 2)
    s.owner = [Burst(from: 0, to: 2400, rms: 0.06), Burst(from: 4500, to: 6500, rms: 0.06)]
    s.heard = [Heard(at: 1400, text: "what is twelve", final: false), Heard(at: 2300, text: "what is twelve times twelve", final: false),
               Heard(at: 2600, text: "what is twelve times twelve", final: true),
               Heard(at: 5000, text: "what is", final: false), Heard(at: 5800, text: "what is twelve times twelve", final: false),
               Heard(at: 6800, text: "what is twelve times twelve", final: true)]
    s.endAt = 9000
    scenarios.append((s, false))
    var v = Scenario(id: "S5-genuine-repeat-after-provisional-close", summary: "No playback. The first question closes on a provisional result and never gets a final; the owner repeats it 1.5 s later.",
                     expectBargeIn: false, expectFinals: 2)
    v.owner = s.owner
    v.heard = [Heard(at: 1400, text: "what is twelve", final: false), Heard(at: 2300, text: "what is twelve times twelve", final: false),
               Heard(at: 5400, text: "what is", final: false), Heard(at: 5800, text: "what is twelve times twelve", final: false),
               Heard(at: 6800, text: "what is twelve times twelve", final: true)]
    v.endAt = 9000
    scenarios.append((v, false))
}

// S6 — ordinary turn-taking right after TAI finishes must not be treated as talking over it.
for marked in [true, false] {
    var s = Scenario(id: marked ? "S6-reply-after-tai-finishes" : "S6-reply-after-tai-finishes-unmarked", summary: "Headphones. TAI finishes; 300 ms later the owner says one word\(marked ? "" : " (last sentence not marked final; the browser sends replyEnd)").",
                     expectBargeIn: false, expectFinals: 2)
    s.owner = [question]; s.heard = questionHeard; s.replyAt = questionClosed + 800; s.sentences = Array(tips.prefix(2)); s.markFinalSentence = marked
    let done = sentenceStart(s, 2) - s.gapMs
    s.owner.append(Burst(from: done + 300, to: done + 700, rms: 0.06))
    s.heard += [Heard(at: done + 900, text: "thanks", final: false), Heard(at: done + 1300, text: "thanks", final: true)]
    s.endAt = done + 4000
    scenarios.append((s, false))
}

// S7 — speakers, owner talks over TAI; the transcript holds echoed words and then the owner's.
do {
    var s = Scenario(id: "S7-speakers-owner-interrupts", summary: "Speakers. The owner talks over TAI; the transcript starts with TAI's echoed words and continues with the owner's.",
                     expectBargeIn: true, expectFinals: 2)
    s.owner = [question]; s.heard = questionHeard; s.echoRms = 0.05; s.replyAt = questionClosed + 800; s.sentences = tips
    let s1 = s.replyAt
    s.owner.append(Burst(from: s1 + 1500, to: s1 + 2700, rms: 0.08))
    s.heard += [Heard(at: s1 + 900, text: "here are ten", final: false), Heard(at: s1 + 2100, text: "here are ten tips wait", final: false),
                Heard(at: s1 + 2400, text: "here are ten tips wait stop talking", final: false),
                Heard(at: s1 + 3200, text: "here are ten tips wait stop talking", final: true)]
    s.endAt = s1 + 6000
    scenarios.append((s, false))
}

// Gate D — owner loop C re-check: with headphones, 0 of 70 decisions energy-qualified. A studio interface at
// conservative gain: the owner's voice averages ~0.016 RMS (below the 0.02 minimum) and dips between syllables.
for (id, level, syllabic) in [("Q1-quiet-interface-syllabic", Float(0.016), true), ("Q1-quiet-interface-steady", Float(0.016), false), ("Q2-normal-level-syllabic", Float(0.03), true)] {
    var s = Scenario(id: id, summary: "Headphones. Owner speaks at \(Int(level * 1000))/1000 RMS\(syllabic ? " with dips between syllables" : ""), both the question and the interruption.",
                     expectBargeIn: true, expectFinals: 2)
    s.ambient = 0.002
    s.owner = [Burst(from: 0, to: 2500, rms: level, syllabic: syllabic)]; s.heard = questionHeard; s.replyAt = questionClosed + 800; s.sentences = tips
    let at = s.replyAt + 1200
    s.owner.append(Burst(from: at, to: at + 1300, rms: level, syllabic: syllabic))
    s.heard += [Heard(at: at + 600, text: "wait", final: false), Heard(at: at + 900, text: "wait hold on", final: false),
                Heard(at: at + 1400, text: "wait hold on a second", final: true)]
    s.endAt = at + 4000
    scenarios.append((s, false))
}
// Q3 — the lower threshold must not let TAI's own voice through: speakers, quiet owner, owner silent during the reply.
do {
    var s = Scenario(id: "Q3-quiet-owner-speakers-own-voice", summary: "Speakers, owner silent. Quiet owner (0.016 RMS question); TAI's voice reaches the microphone at 0.03 and is transcribed.",
                     expectBargeIn: false, expectFinals: 1)
    s.ambient = 0.002; s.echoRms = 0.03
    s.owner = [Burst(from: 0, to: 2500, rms: 0.016, syllabic: true)]; s.heard = questionHeard; s.replyAt = questionClosed + 800; s.sentences = tips
    let s1 = s.replyAt
    s.heard += [Heard(at: s1 + 900, text: "here are ten", final: false), Heard(at: s1 + 1900, text: "here are ten tips for recording", final: false),
                Heard(at: s1 + 2700, text: "here are ten tips for recording vocals at home", final: true)]
    s.endAt = s1 + 6000
    scenarios.append((s, false))
}
// Q4 — energy with no words (a cough, a chair) never interrupts, however low the threshold.
do {
    var s = Scenario(id: "Q4-quiet-owner-cough-no-words", summary: "Headphones. Quiet owner; a 0.4 s noise at 0.05 RMS during the reply, nothing recognised.",
                     expectBargeIn: false, expectFinals: 1)
    s.ambient = 0.002
    s.owner = [Burst(from: 0, to: 2500, rms: 0.016, syllabic: true)]; s.heard = questionHeard; s.replyAt = questionClosed + 800; s.sentences = tips
    s.owner.append(Burst(from: s.replyAt + 1500, to: s.replyAt + 1900, rms: 0.05))
    s.endAt = s.replyAt + 5000
    scenarios.append((s, false))
}

// S8 — known limit: steady music in the room at half the owner's speaking level, playing for 5 s and for 60 s before
// the question. Neither listener separates speech from music in this gate (M9's sound classifier serves ambient
// listening); with long-running music both thresholds converge on the music level.
for preRoll in [5000.0, 60000] {
    var s = Scenario(id: "S8-music-in-room-\(Int(preRoll / 1000))s", summary: "Music in the room for \(Int(preRoll / 1000)) s before the question; the owner interrupts at normal level.", expectBargeIn: true, expectFinals: 2)
    s.ambient = 0.03
    s.owner = [Burst(from: preRoll, to: preRoll + 2500, rms: 0.06)]
    s.heard = questionHeard.map { Heard(at: $0.at + preRoll, text: $0.text, final: $0.final) }
    s.replyAt = preRoll + questionClosed + 800; s.sentences = tips
    let at = s.replyAt + 1200
    s.owner.append(Burst(from: at, to: at + 1300, rms: 0.06))
    s.heard += [Heard(at: at + 600, text: "wait", final: false), Heard(at: at + 900, text: "wait hold on", final: false), Heard(at: at + 1400, text: "wait hold on a second", final: true)]
    s.endAt = at + 4000
    scenarios.append((s, true))
}

func json(_ v: Any) -> String { String(data: try! JSONSerialization.data(withJSONObject: v, options: [.sortedKeys]), encoding: .utf8)! }
for (s, knownLimit) in scenarios {
    for (name, make) in [("legacy-v6.8.3-listener", { LegacyTarget() as Target }), ("voice-turn-engine", { EngineTarget() as Target })] {
        let o = run(s, make())
        let bargeOk = (o.bargeIns > 0) == s.expectBargeIn
        let finalsOk = o.finals.count == s.expectFinals
        print(json(["scenario": s.id, "summary": s.summary, "listener": name, "knownLimit": knownLimit, "expectBargeIn": s.expectBargeIn, "expectFinals": s.expectFinals,
                    "bargeIns": o.bargeIns, "stoppedAtMs": o.stoppedAt.map { Int($0) } ?? -1, "finals": o.finals.count, "echoSuppressed": o.echoSuppressed,
                    "lateResultsAbsorbed": o.lateAbsorbed, "sentencesSpoken": o.sentencesSpoken, "correct": bargeOk && finalsOk]))
    }
}
