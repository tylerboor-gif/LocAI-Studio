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

// S9 — v6.8.5.3 E reissue, owner-Mac session tai-tai-mvmf5gz7 (qwen-apple): one continuous spoken request with a
// mid-sentence pause. The turn closed on provisional words ("…and tell"); the recognizer kept re-reporting the same,
// still unfinalized audio with more words; its final for the whole sentence came 5.4 s after the close. The engine
// absorbed the continuation for 4 s, then opened a second turn with the full sentence: two finals, two looks.
let s9Words = [("can you look", 0.9), ("can you look at my screen", 1.6), ("can you look at my screen and tell", 2.1)]
let s9Full = "can you look at my screen and tell me three navigational buttons"
for withRanges in [true, false] {
    var s = Scenario(id: withRanges ? "S9-owner-pause-mid-request-with-audio-ranges" : "S9-owner-pause-mid-request",
                     summary: "No playback. One request with a 1.8 s pause mid-sentence; the recognizer revises the same audio and finalizes the whole sentence 5.4 s after the turn closed on provisional words\(withRanges ? " (results carry audio ranges)" : "").",
                     expectBargeIn: false, expectFinals: 1)
    s.expectTexts = [s9Full]
    s.owner = [Burst(from: 0, to: 2200, rms: 0.06), Burst(from: 4000, to: 6200, rms: 0.06)]
    s.heard = s9Words.enumerated().map { i, w in Heard(at: [700, 1400, 2100][i], text: w.0, final: false, audioStart: withRanges ? 0.1 : nil, audioEnd: withRanges ? w.1 : nil) }
    // closes at 2100 + 1600 = 3700 on provisional words; the owner resumes at 4.0 s
    s.heard += [Heard(at: 4700, text: "can you look at my screen and tell me", final: false, audioStart: withRanges ? 0.1 : nil, audioEnd: withRanges ? 4.6 : nil),
                Heard(at: 5600, text: "can you look at my screen and tell me three navigational", final: false, audioStart: withRanges ? 0.1 : nil, audioEnd: withRanges ? 5.5 : nil),
                Heard(at: 6300, text: s9Full, final: false, audioStart: withRanges ? 0.1 : nil, audioEnd: withRanges ? 6.2 : nil),
                Heard(at: 9100, text: s9Full, final: true, audioStart: withRanges ? 0.1 : nil, audioEnd: withRanges ? 6.2 : nil)]
    s.endAt = 13000
    scenarios.append((s, false))
}
// K1 — v6.8.7.4 corrective round 3, Ty's session tai-mwjxxavm-p1504q: "What is that?" was answered (TAI asked what he
// meant); the recognizer kept the same recognition going and reported his answer as more words of the answered turn
// ("what is that the thing on my screen"). v6.8.8.4 Gate A (N4): a result whose audio starts inside the closed turn's audio is
// that turn continued, whatever TAI has begun to say: the engine reopens the SAME turn (turnReopened, afterResponse true) and
// reports one final with the whole sentence (revision >= 1). Never a new turn carrying the old words; the page decides
// (appleSpeechAdapter.ts, the one rule, CONTINUATION_MS). tests/live-session/v6884-turn-native.ts TT4 asserts the events.
for withRanges in [true, false] {
    var k = Scenario(id: withRanges ? "K1-words-after-answered-turn-with-audio-ranges" : "K1-words-after-answered-turn",
                     summary: "Headphones. The owner's question closes and TAI answers; after the answer he says more, and the recognizer reports it with the answered words in front\(withRanges ? " (results carry audio ranges)" : ""): one turn, reopened, with the whole sentence.",
                     expectBargeIn: false, expectFinals: 1)
    k.expectTexts = ["what is that the thing on my screen"]
    k.owner = [Burst(from: 0, to: 1200, rms: 0.06), Burst(from: 4600, to: 6500, rms: 0.06)]
    k.heard = [Heard(at: 900, text: "what is that", final: false, audioStart: withRanges ? 0.1 : nil, audioEnd: withRanges ? 1.1 : nil),
               Heard(at: 1300, text: "what is that", final: true, audioStart: withRanges ? 0.1 : nil, audioEnd: withRanges ? 1.2 : nil),
               Heard(at: 5200, text: "what is that the thing", final: false, audioStart: withRanges ? 0.1 : nil, audioEnd: withRanges ? 5.1 : nil),
               Heard(at: 6100, text: "what is that the thing on my screen", final: false, audioStart: withRanges ? 0.1 : nil, audioEnd: withRanges ? 6.0 : nil),
               Heard(at: 6700, text: "what is that the thing on my screen", final: true, audioStart: withRanges ? 0.1 : nil, audioEnd: withRanges ? 6.4 : nil)]
    k.replyAt = 2400; k.sentences = [("What are you asking about?", 1500)]
    k.endAt = 11000
    scenarios.append((k, false))
}
// S9 guards — the closed-on-provisional turn whose final simply arrives (one turn, one reply); a genuinely new request
// after it (new audio) is still its own turn; a turn closed on a final whose audio the recognizer re-reports with more
// words (the BargeIn.swift hypothesis: no late-result association when nothing was volatile) stays one turn.
do {
    var s = Scenario(id: "S9-provisional-close-final-confirms", summary: "No playback. Closes on provisional words; the final with the same words arrives 0.4 s later.", expectBargeIn: false, expectFinals: 1)
    s.expectTexts = ["what is twelve times twelve"]
    s.owner = [Burst(from: 0, to: 2400, rms: 0.06)]
    s.heard = [Heard(at: 1400, text: "what is twelve", final: false, audioStart: 0.2, audioEnd: 1.2), Heard(at: 2300, text: "what is twelve times twelve", final: false, audioStart: 0.2, audioEnd: 2.2),
               Heard(at: 4300, text: "what is twelve times twelve", final: true, audioStart: 0.2, audioEnd: 2.3)]
    s.endAt = 9000
    scenarios.append((s, false))
    var n = Scenario(id: "S9-new-request-after-provisional-close", summary: "No playback. Closes on provisional words, never finalized; 2.5 s later the owner asks something new (new audio).", expectBargeIn: false, expectFinals: 2)
    n.expectTexts = ["what is twelve times twelve", "and what about thirteen"]
    n.owner = [Burst(from: 0, to: 2400, rms: 0.06), Burst(from: 6400, to: 8000, rms: 0.06)]
    n.heard = [Heard(at: 2300, text: "what is twelve times twelve", final: false, audioStart: 0.2, audioEnd: 2.2),
               Heard(at: 7000, text: "and what", final: false, audioStart: 6.4, audioEnd: 6.9), Heard(at: 8100, text: "and what about thirteen", final: true, audioStart: 6.4, audioEnd: 8.0)]
    n.endAt = 12000
    scenarios.append((n, false))
    var r = Scenario(id: "S9-final-closed-then-same-audio-revised", summary: "No playback. A final closes the turn; the recognizer then re-reports that audio with more words.", expectBargeIn: false, expectFinals: 1)
    r.expectTexts = ["show me the three biggest files in downloads"]
    r.owner = [Burst(from: 0, to: 3000, rms: 0.06)]
    r.heard = [Heard(at: 1600, text: "show me the three biggest files", final: true, audioStart: 0.1, audioEnd: 1.5),
               Heard(at: 3000, text: "show me the three biggest files in downloads", final: true, audioStart: 0.1, audioEnd: 2.9)]
    r.endAt = 8000
    scenarios.append((r, false))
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

// ── v6.8.5 voice closure (owner loop C round 3: Blue Yeti Pro over USB, headphones; 87/87 refusals "well under the
// threshold", no owner level ever learned) — the capture path modelled: device channels → converter → recognizer.
// Which of these is the owner's Mac is NOT known off the Mac; each is a case the gate must handle.
// v6.8.7.4 (grid question 5): `ordinary` makes the interruption ordinary words ("how about reverb": three words, no
// command, nothing TAI said), which only the energy gate can carry. Since v6.8.7.3 a recognised command ("wait …") stops
// TAI even when the energy gate refuses, so a scenario that measures the energy gate's limits says ordinary words.
let commandInterruption = ["wait", "wait hold on", "wait hold on a second"], ordinaryInterruption = ["how", "how about", "how about reverb"]
func interruptionHeard(at: Double, _ said: [String]) -> [Heard] { [Heard(at: at + 600, text: said[0], final: false), Heard(at: at + 900, text: said[1], final: false), Heard(at: at + 1400, text: said[2], final: true)] }
func yeti(_ id: String, _ summary: String, level: Float, device: DeviceModel, ambient: Float = 0.001, echo: Float = 0, interrupt: Bool = true,
          tuning: [String: Double] = [:], words: Bool = true, ordinary: Bool = false) -> Scenario {
    var s = Scenario(id: id, summary: summary, expectBargeIn: interrupt && words, expectFinals: interrupt && words ? 2 : 1)
    s.ambient = ambient; s.echoRms = echo; s.device = device; s.tuning = tuning
    s.owner = [Burst(from: 0, to: 2500, rms: level, syllabic: true)]; s.heard = questionHeard; s.replyAt = questionClosed + 800; s.sentences = tips
    let at = s.replyAt + 1200
    if interrupt {
        s.owner.append(Burst(from: at, to: at + 1300, rms: level, syllabic: true))
        if words { s.heard += interruptionHeard(at: at, ordinary ? ordinaryInterruption : commandInterruption) }
    }
    s.endAt = at + 4000
    return s
}
let stereo = DeviceModel(channels: 2, voiceGain: [1, 1], dc: [0, 0])
scenarios.append((yeti("Y1-mono-normal", "Mono device, normal speech (0.03 RMS, syllabic).", level: 0.03, device: DeviceModel()), false))
scenarios.append((yeti("Y2-stereo-equal-channels", "Stereo device, the voice equal on both channels; the converter keeps channel 0.", level: 0.03, device: stereo), false))
scenarios.append((yeti("Y3-stereo-voice-on-channel-1", "Stereo device, the voice on channel 1 only (channel 0 carries room noise); the converter mixes, so the recognizer hears the voice. Ordinary words: only the energy gate can carry them.", level: 0.03,
                       device: DeviceModel(channels: 2, voiceGain: [0, 1], noise: [0.002, 0.001], dc: [0, 0], mix: .mixesChannels), ordinary: true), false))
scenarios.append((yeti("Y3-stereo-voice-on-channel-1-says-wait", "As Y3-stereo-voice-on-channel-1, but the owner says wait, hold on: the command words carry it whatever the energy gate says.", level: 0.03,
                       device: DeviceModel(channels: 2, voiceGain: [0, 1], noise: [0.002, 0.001], dc: [0, 0], mix: .mixesChannels)), false))
scenarios.append((yeti("Y3-stereo-voice-on-channel-0", "Stereo device, the voice on channel 0 only; the converter keeps channel 0.", level: 0.03,
                       device: DeviceModel(channels: 2, voiceGain: [1, 0], noise: [0.001, 0.002], dc: [0, 0])), false))
// Grid modernization (2026-11-17): Y4 measures the gate with ordinary words too (v6.8.7.4 G5 did this for Y3 only), so
// the channel-0 measurement's DC-offset limit is visible again instead of carried by "wait".
scenarios.append((yeti("Y4-dc-offset-quiet-speech", "Stereo device with a 0.004 DC offset on both channels and quiet speech (0.008 RMS): the offset dominates a raw RMS. Ordinary words: only the energy gate can carry them.", level: 0.008,
                       device: DeviceModel(channels: 2, voiceGain: [1, 1], noise: [0.0008, 0.0008], dc: [0.004, 0.004]), ambient: 0.0008, ordinary: true), false))
// v6.8.7.3 Checkpoint A: on the very quiet microphone the energy gate still refuses at recommended values, and the
// recognizer's own words now carry the interruption ("wait…" is a command). No longer a known limit.
scenarios.append((yeti("Y5-very-quiet-mic-defaults", "Mono, very quiet microphone (0.005 RMS at the recognizer), recommended values: under the 0.006 lowest threshold, so the energy gate refuses; the recognised command (\"wait hold on\") stops TAI.", level: 0.005,
                       device: DeviceModel(), ambient: 0.0006), false))
do {   // one word is enough for a plain command, whatever the level
    var s = yeti("Y12-very-quiet-mic-one-word-wait", "Very quiet microphone, recommended values. The owner says one word over TAI: \"wait\".", level: 0.005, device: DeviceModel(), ambient: 0.0006, words: false)
    let at = s.replyAt + 1200
    s.heard += [Heard(at: at + 600, text: "wait", final: false), Heard(at: at + 1400, text: "wait", final: true)]
    s.expectBargeIn = true; s.expectFinals = 2
    scenarios.append((s, false))
}
do {   // a short aside that is neither a command nor four words is still refused, and its words are held
    var s = yeti("Y13-very-quiet-mic-short-aside-held", "Very quiet microphone, recommended values. Two words over TAI that are not a command (\"uh huh\"): refused and held.", level: 0.005, device: DeviceModel(), ambient: 0.0006, words: false)
    let at = s.replyAt + 1200
    s.heard += [Heard(at: at + 600, text: "uh", final: false), Heard(at: at + 1400, text: "uh huh", final: true)]
    scenarios.append((s, false))
}
do {   // ordinary speech over TAI on the very quiet microphone: four words that are not his carry it (immediate policy)
    var s = yeti("Y14-very-quiet-mic-ordinary-speech", "Very quiet microphone, recommended values. The owner talks over TAI without a command word: \"tell me about the weather instead\".", level: 0.005, device: DeviceModel(), ambient: 0.0006, words: false)
    let at = s.replyAt + 1200
    s.heard += [Heard(at: at + 600, text: "tell me", final: false), Heard(at: at + 900, text: "tell me about the weather", final: false), Heard(at: at + 1400, text: "tell me about the weather instead", final: true)]
    s.expectBargeIn = true; s.expectFinals = 2
    scenarios.append((s, false))
}
scenarios.append((yeti("Y5-very-quiet-mic-calibrated", "Same very quiet microphone, calibrated in TAI Tuning: starting threshold 5, lowest threshold 3 thousandths.", level: 0.005,
                       device: DeviceModel(), ambient: 0.0006, tuning: ["startThresholdMilli": 5, "minimumThresholdMilli": 3]), false))
scenarios.append((yeti("Y6-loud-room-noise-no-words", "Stereo, loud steady room noise (0.03), owner silent during the reply, nothing recognised.", level: 0.03,
                       device: stereo, ambient: 0.03, interrupt: false), false))
do {   // TAI's own voice on speakers, transcribed, owner silent: rejected as echo even with a calibrated low threshold
    var s = yeti("Y7-stereo-speakers-echo-calibrated", "Stereo, speakers: TAI's voice reaches both channels at 0.03 and is transcribed; owner silent; calibrated low thresholds (start 5, lowest 3).", level: 0.016,
                 device: stereo, ambient: 0.001, echo: 0.03, interrupt: false, tuning: ["startThresholdMilli": 5, "minimumThresholdMilli": 3])
    s.heard += [Heard(at: s.replyAt + 900, text: "here are ten", final: false), Heard(at: s.replyAt + 1900, text: "here are ten tips for recording", final: false),
                Heard(at: s.replyAt + 2700, text: "here are ten tips for recording vocals at home", final: true)]
    scenarios.append((s, false))
}
scenarios.append((yeti("Y8-calibrated-cough-no-words", "Very quiet microphone calibrated low (start 5, lowest 3); a noise with no words during the reply.", level: 0.005,
                       device: DeviceModel(), ambient: 0.0006, tuning: ["startThresholdMilli": 5, "minimumThresholdMilli": 3], words: false), false))
do {   // the floor alone: mono, voice on channel 0, no DC, a quiet voice and a fast (Apple fast-lane) reply
    var s = yeti("Y11-quiet-voice-fast-reply", "Mono, no DC offset, quiet voice (0.008 RMS); TAI answers 300 ms after the turn closes, so there is no quiet moment outside speech and playback.", level: 0.008,
                 device: DeviceModel(), ambient: 0.0008)
    let shift = 500.0   // replyAt questionClosed + 300 instead of + 800
    s.replyAt -= shift; s.owner[1] = Burst(from: s.owner[1].from - shift, to: s.owner[1].to - shift, rms: 0.008, syllabic: true)
    s.heard = s.heard.map { $0.at > questionClosed ? Heard(at: $0.at - shift, text: $0.text, final: $0.final) : $0 }
    scenarios.append((s, false))
}
scenarios.append((yeti("Y9-192kHz-device", "Stereo device at 192 kHz: 4,096-frame buffers last 21 ms instead of 85 ms.", level: 0.03,
                       device: DeviceModel(channels: 2, voiceGain: [1, 1], dc: [0, 0], bufferMs: 21.33)), false))
do {   // a retune while the owner is mid-interruption waits; the decision in progress uses the values it started with
    var s = yeti("Y10-retune-mid-utterance-waits", "Owner interrupts; 150 ms into it the speech hold is retuned to 600 ms (it would refuse this interruption). The change waits for the boundary.", level: 0.03, device: DeviceModel())
    s.owner[1] = Burst(from: s.owner[1].from, to: s.owner[1].from + 500, rms: 0.03)   // a 0.5 s interruption
    s.retuneAt = s.owner[1].from + 150; s.retune = ["speechHoldMs": 600]
    s.endAt += 2000   // v6.9 S1: the boundary comes when his sound can no longer be joined to late words (3.5 s)
    scenarios.append((s, false))
}

// S8 — known limit: steady music in the room at half the owner's speaking level, playing for 5 s and for 60 s before
// the question. Neither listener separates speech from music in this gate (M9's sound classifier serves ambient
// listening); with long-running music both thresholds converge on the music level. The owner says ordinary words, so
// only the energy gate can carry them (v6.8.7.4, grid question 5). The `-says-wait` scenario is the command-word path,
// which since v6.8.7.3 stops TAI whatever the energy gate says: handled, not a limit.
let musicCases: [(preRoll: Double, said: [String], limit: Bool)] = [(preRoll: 5000, said: ordinaryInterruption, limit: true), (preRoll: 60000, said: ordinaryInterruption, limit: true),
                                                                    (preRoll: 60000, said: commandInterruption, limit: false)]
for (preRoll, said, limit) in musicCases {
    let suffix = limit ? "" : "-says-wait"
    let how = limit ? "with ordinary words" : "saying wait, hold on"
    var s = Scenario(id: "S8-music-in-room-\(Int(preRoll / 1000))s\(suffix)", summary: "Music in the room for \(Int(preRoll / 1000)) s before the question; the owner interrupts at normal level \(how).", expectBargeIn: true, expectFinals: 2)
    s.ambient = 0.03
    s.owner = [Burst(from: preRoll, to: preRoll + 2500, rms: 0.06)]
    s.heard = questionHeard.map { Heard(at: $0.at + preRoll, text: $0.text, final: $0.final) }
    s.replyAt = preRoll + questionClosed + 800; s.sentences = tips
    let at = s.replyAt + 1200
    s.owner.append(Burst(from: at, to: at + 1300, rms: 0.06))
    s.heard += interruptionHeard(at: at, said)
    s.endAt = at + 4000
    scenarios.append((s, limit))
}

// v6.9 S1 (A1) — Ty's Mac, 12-24: SpeechAnalyzer gave his words 2,731 ms after the sound that qualified, and the engine had already
// thrown that sound away. He says two ordinary words over her (too few for the words alone to carry it, so only the energy gate can);
// the words come `lateMs` after his sound ends. Late words within the window interrupt; past it they still expire. L2 and L3 are what
// the wider window must not reach (recentRecognitionMs, still 1.5 s): words with no sound under them and a cough 2 s later; and her
// echo, which is learned from her first sounds only once he is no longer counted as speaking.
let lateReplyAt = questionClosed + 800
func lateWords(_ id: String, _ summary: String, lateMs: Double, interrupt: Bool) -> Scenario {
    var s = Scenario(id: id, summary: summary, expectBargeIn: interrupt, expectFinals: interrupt ? 2 : 1)
    s.owner = [question, Burst(from: lateReplyAt + 600, to: lateReplyAt + 1100, rms: 0.06)]
    s.replyAt = lateReplyAt; s.sentences = tips
    s.heard = questionHeard + [Heard(at: lateReplyAt + 1100 + lateMs, text: "the garage", final: true)]
    s.endAt = lateReplyAt + 1100 + lateMs + 4000
    return s
}
scenarios.append((lateWords("L1-words-2731-ms-after-his-sound", "Headphones. He talks over her for half a second; the recognizer's words come 2,731 ms later.", lateMs: 2731, interrupt: true), false))
scenarios.append((lateWords("L1-words-3700-ms-after-his-sound", "The same, with the words 3,700 ms later: the sound has expired.", lateMs: 3700, interrupt: false), false))
do {
    var s = Scenario(id: "L2-cough-two-seconds-after-quiet-words", summary: "Headphones. Two words with no sound of his under them, and a cough 2 s later: the cough does not carry the words.", expectBargeIn: false, expectFinals: 1)
    s.owner = [question, Burst(from: lateReplyAt + 2800, to: lateReplyAt + 3200, rms: 0.06)]
    s.replyAt = lateReplyAt; s.sentences = tips
    s.tuning = ["partialTurnDelayMs": 4000]   // the longest he may choose: the words stay open past the cough
    s.heard = questionHeard + [Heard(at: lateReplyAt + 800, text: "the garage", final: false)]
    s.endAt = lateReplyAt + 9000
    scenarios.append((s, false))
}
do {
    var s = Scenario(id: "L3-her-echo-two-seconds-after-his-last-words", summary: "Speakers. A quiet voice; she answers 2 s after his last words, softly and then louder, and her own sound comes back as two wrong words.", expectBargeIn: false, expectFinals: 1)
    s.replyAt = 2700 + 2000; s.sentences = tips; s.heard = questionHeard; s.echoRms = 0.0065
    s.owner = [Burst(from: 0, to: 2500, rms: 0.016), Burst(from: s.replyAt + 700, to: s.replyAt + 1100, rms: 0.0065)]   // the second is her, louder
    s.heard += [Heard(at: s.replyAt + 1200, text: "the garage", final: false)]
    s.endAt = s.replyAt + 9000
    scenarios.append((s, false))
}

func json(_ v: Any) -> String { String(data: try! JSONSerialization.data(withJSONObject: v, options: [.sortedKeys]), encoding: .utf8)! }
for (s, knownLimit) in scenarios {
    for (name, make) in [("legacy-v6.8.3-listener", { LegacyTarget() as Target }), ("engine-channel0-measurement", { EngineTarget(aligned: false) as Target }), ("voice-turn-engine", { EngineTarget() as Target })] {
        if name == "legacy-v6.8.3-listener" && (!s.tuning.isEmpty || s.retuneAt != nil) { continue }   // the legacy helper has no tuning
        let o = run(s, make())
        let bargeOk = (o.bargeIns > 0) == s.expectBargeIn
        // v6.8.5.3 E reissue: where a scenario names the words, each logical turn must end with them and be replied to once.
        let finalsOk = o.finals.count == s.expectFinals && (s.expectTexts == nil || (o.finals == s.expectTexts! && o.responses.count == s.expectFinals))
        print(json(["scenario": s.id, "summary": s.summary, "listener": name, "knownLimit": knownLimit, "expectBargeIn": s.expectBargeIn, "expectFinals": s.expectFinals,
                    "bargeIns": o.bargeIns, "stoppedAtMs": o.stoppedAt.map { Int($0) } ?? -1, "finals": o.finals.count, "echoSuppressed": o.echoSuppressed,
                    "lateResultsAbsorbed": o.lateAbsorbed, "finalEvents": o.finalEvents, "provisionalFinals": o.provisionalFinals, "responses": o.responses.count, "responseTexts": o.responses, "turnTexts": o.finals, "sentencesSpoken": o.sentencesSpoken, "heldPartials": o.heldPartials, "unconfirmedShown": o.unconfirmedShown,
                    "tuningAppliedAtMs": o.tuningAppliedAt.map { Int($0) } ?? -1, "interruptionEndMs": s.retuneAt != nil ? Int(s.owner.last!.to) : -1, "correct": bargeOk && finalsOk]))
    }
}
// The TAI Tuning allowlist as LocAI Voice defines it (compared with voice-tuning.mjs and voiceTuning.ts by the tests).
print(json(["spec": VoiceTurnEngine.parameters.map { ["key": $0.key, "min": $0.min, "max": $0.max, "default": $0.defaultValue, "integer": $0.integer] },
            "defaults": VoiceTurnEngine.values(of: VoiceTurnEngine.Tuning())]))
// The level meter itself (SignalMeter.swift): layouts and sample formats LocAI Voice may be handed, with known answers.
do {
    let frames = 4800, amp: Float = 0.1
    let sine = (0..<frames).map { amp * Float(sin(2 * Double.pi * 440 * Double($0) / 48000)) }
    let expected = amp / Float(2).squareRoot()                                   // RMS of a sine
    let close = { (a: Float, b: Float) in abs(a - b) <= max(0.0005, b * 0.02) }
    var checks: [String: Bool] = [:]
    // Stereo, interleaved: voice on the left only, then on the right only.
    for (name, voiceOn) in [("interleaved-left", 0), ("interleaved-right", 1)] {
        var inter = [Float](repeating: 0, count: frames * 2)
        for i in 0..<frames { inter[i * 2 + voiceOn] = sine[i] }
        let lv = inter.withUnsafeBufferPointer { p in allChannelLevels(channels: 2, interleaved: true, frames: frames, channel: { _ in p.baseAddress }, toFloat: { $0 }) }
        checks[name] = lv.count == 2 && close(lv[voiceOn].rms, expected) && lv[1 - voiceOn].rms < 0.0001
    }
    // Stereo, non-interleaved (AVAudioEngine's usual Float32 layout).
    do {
        let left = sine, right = [Float](repeating: 0, count: frames)
        let lv = left.withUnsafeBufferPointer { l in right.withUnsafeBufferPointer { r in allChannelLevels(channels: 2, interleaved: false, frames: frames, channel: { $0 == 0 ? l.baseAddress : r.baseAddress }, toFloat: { $0 }) } }
        checks["deinterleaved-left"] = close(lv[0].rms, expected) && lv[1].rms < 0.0001
    }
    // Int16 mono (a typical recognizer format), scaled to full scale.
    do {
        let ints = sine.map { Int16(($0 * 32767).rounded()) }
        let lv = ints.withUnsafeBufferPointer { int16Level($0.baseAddress!, frames: frames) }
        checks["int16-scaled"] = close(lv.rms, expected)
    }
    // A DC offset is reported, and does not count as loudness.
    do {
        let offset = sine.map { $0 * 0.1 + 0.3 }
        let lv = offset.withUnsafeBufferPointer { floatLevel($0.baseAddress!, frames: frames) }
        checks["dc-removed"] = close(lv.rms, expected * 0.1) && abs(lv.dc - 0.3) < 0.001
    }
    // Two channels into one level by power, never the loudest channel alone.
    checks["combined-by-power"] = close(combinedLevel([ChannelLevel(rms: 0.02, dc: 0, peak: 0), ChannelLevel(rms: 0, dc: 0, peak: 0)]), 0.02 / Float(2).squareRoot())
    do {   // a 12-channel interface: at most 8 channels are measured (bounded diagnostics)
        let many = [Float](repeating: 0.01, count: 12 * 10)
        checks["bounded-channels"] = many.withUnsafeBufferPointer { p in allChannelLevels(channels: 12, interleaved: true, frames: 10, channel: { _ in p.baseAddress }, toFloat: { $0 }) }.count == meterMaxChannels
    }
    checks["non-finite-ignored"] = [Float.nan, 0.1, -0.1, Float.infinity].withUnsafeBufferPointer { floatLevel($0.baseAddress!, frames: 4) }.rms.isFinite
    print(json(["meter": checks]))
}

// ── v6.8.5.2 Gate D — conversational interruption (LocAI Voice turn engine only; scripted, not acoustic evidence) ──
// Headphones unless stated. A "bystander" speaks at the owner's level: the engine cannot tell who is speaking, so
// attribution stays unknown; only the words decide whether TAI is being addressed.
struct YieldCase { var s: Scenario; var expectYields: Int; var expectOutcomes: [String]; var expectSentences: Int; var expectHeld: Int? = nil }
func yieldBase(_ id: String, _ summary: String, policy: String = "conversational", bargeIn: Bool, finals: Int) -> Scenario {
    var s = Scenario(id: id, summary: summary, expectBargeIn: bargeIn, expectFinals: finals)
    s.owner = [question]; s.heard = questionHeard; s.replyAt = questionClosed + 800; s.sentences = tips; s.policy = policy
    return s
}
var yieldCases: [YieldCase] = []
do {   // an aside near the end of sentence 2: sentence 3 is held while it lasts, then TAI resumes exactly there
    var s = yieldBase("D1-bystander-aside-resumes", "Someone nearby asks a question near the end of a sentence; TAI finishes it, holds the next, resumes.", bargeIn: false, finals: 1)
    let at = sentenceStart(s, 1) + 2200
    s.owner.append(Burst(from: at, to: at + 1300, rms: 0.06, syllabic: true))
    s.heard += [Heard(at: at + 500, text: "can I", final: false), Heard(at: at + 900, text: "can I have a snack", final: false), Heard(at: at + 1300, text: "can I have a snack please", final: true)]
    s.endAt = sentenceStart(s, 3) + 6000
    yieldCases.append(YieldCase(s: s, expectYields: 1, expectOutcomes: ["resumed"], expectSentences: 4, expectHeld: 1))
}
do {   // the same aside under Immediate cutoff: the v6.8.5 behaviour (the reply is lost and the aside becomes a turn)
    var s = yieldBase("D2-same-aside-immediate-policy", "The same aside with Immediate cutoff selected.", policy: "immediate", bargeIn: true, finals: 2)
    let at = sentenceStart(s, 1) + 2200
    s.owner.append(Burst(from: at, to: at + 1300, rms: 0.06, syllabic: true))
    s.heard += [Heard(at: at + 500, text: "can I", final: false), Heard(at: at + 900, text: "can I have a snack", final: false), Heard(at: at + 1300, text: "can I have a snack please", final: true)]
    s.endAt = sentenceStart(s, 3) + 6000
    yieldCases.append(YieldCase(s: s, expectYields: 0, expectOutcomes: [], expectSentences: 2))
}
do {   // addressed from its first words: an immediate barge-in, no yield
    var s = yieldBase("D3-addressed-tai-wait", "The owner says \"TAI, wait, skip that\" over a sentence.", bargeIn: true, finals: 2)
    let at = sentenceStart(s, 1) + 900
    s.owner.append(Burst(from: at, to: at + 1300, rms: 0.06, syllabic: true))
    s.heard += [Heard(at: at + 500, text: "TAI wait", final: false), Heard(at: at + 1300, text: "TAI wait skip that", final: true)]
    s.endAt = at + 5000
    yieldCases.append(YieldCase(s: s, expectYields: 0, expectOutcomes: [], expectSentences: 2))
}
do {   // starts ambiguous, becomes addressed: the yield turns into a barge-in and the owner's turn is served
    var s = yieldBase("D4-ambiguous-then-addressed", "\"Um so… TAI, stop that\": TAI yields first, then the owner names it.", bargeIn: true, finals: 2)
    let at = sentenceStart(s, 1) + 900
    s.owner.append(Burst(from: at, to: at + 1800, rms: 0.06, syllabic: true))
    s.heard += [Heard(at: at + 500, text: "um so", final: false), Heard(at: at + 1200, text: "um so TAI", final: false), Heard(at: at + 1800, text: "um so TAI stop that", final: true)]
    s.endAt = at + 5000
    yieldCases.append(YieldCase(s: s, expectYields: 1, expectOutcomes: ["barge-in"], expectSentences: 2))
}
do {   // explicit Stop is never delayed
    var s = yieldBase("D5-explicit-stop", "The owner says \"stop\" over a sentence.", bargeIn: true, finals: 2)
    let at = sentenceStart(s, 1) + 900
    s.owner.append(Burst(from: at, to: at + 500, rms: 0.08))
    s.heard += [Heard(at: at + 450, text: "stop", final: false), Heard(at: at + 700, text: "stop", final: true)]
    s.endAt = at + 5000
    yieldCases.append(YieldCase(s: s, expectYields: 0, expectOutcomes: [], expectSentences: 2))
}
do {   // a long conversation nearby: the yield is bounded; the reply is stopped and the aside never becomes a turn
    var s = yieldBase("D6-long-nearby-conversation-expires", "People talk nearby for 11 s starting mid-sentence; the yield ends at its bound.", bargeIn: true, finals: 1)
    let at = sentenceStart(s, 1) + 500
    s.owner.append(Burst(from: at, to: at + 11000, rms: 0.06, syllabic: true))
    var chat: [String] = []
    for (i, w) in "and then we went to the store and she said that the bus was late again so we walked home through the park".split(separator: " ").enumerated() where i < 24 {
        chat.append(String(w)); s.heard.append(Heard(at: at + 400 + Double(i) * 450, text: chat.joined(separator: " "), final: false))
    }
    s.endAt = at + 14000
    yieldCases.append(YieldCase(s: s, expectYields: 1, expectOutcomes: ["expired"], expectSentences: 2))
}
do {   // TAI's own voice from speakers is echo: no yield, no barge-in
    var s = yieldBase("D7-speaker-echo-no-yield", "Speakers: the recognizer hears TAI's own sentence.", bargeIn: false, finals: 1)
    s.echoRms = 0.05
    let at = sentenceStart(s, 1) + 600
    s.heard += [Heard(at: at + 400, text: "first pick a", final: false), Heard(at: at + 1200, text: "first pick a quiet room", final: false)]
    s.endAt = sentenceStart(s, 3) + 3000
    yieldCases.append(YieldCase(s: s, expectYields: 0, expectOutcomes: [], expectSentences: 4))
}
for c in yieldCases {
    let o = run(c.s, EngineTarget())
    let ok = (o.bargeIns > 0) == c.s.expectBargeIn && o.finals.count == c.s.expectFinals && o.yields == c.expectYields && o.yieldOutcomes == c.expectOutcomes
        && o.sentencesSpoken == c.expectSentences && (c.expectHeld.map { o.heldSentences == $0 } ?? true)
    print(json(["yieldScenario": c.s.id, "summary": c.s.summary, "policy": c.s.policy, "bargeIns": o.bargeIns, "finals": o.finals.count, "yields": o.yields, "yieldOutcomes": o.yieldOutcomes,
                "heldSentences": o.heldSentences, "sentencesSpoken": o.sentencesSpoken, "sentences": c.s.sentences.count, "expectBargeIn": c.s.expectBargeIn, "expectFinals": c.s.expectFinals,
                "expectYields": c.expectYields, "expectOutcomes": c.expectOutcomes, "expectSentences": c.expectSentences, "correct": ok]))
}
// The address words as LocAI Voice defines them (compared with scripts/tai-native/interruption-words.mjs by the tests).
let ledSpoken = "Here are ten tips for recording vocals at home. First, pick a quiet room with soft furnishings."
print(json(["interruptionWords": ["names": VoiceTurnEngine.addressNames.sorted(), "first": VoiceTurnEngine.correctionFirst.sorted(), "pairs": VoiceTurnEngine.correctionPairs.sorted(), "maxYieldMs": VoiceTurnEngine.maxYieldMs,
            "probes": ["TAI wait", "um so TAI stop", "can I have a snack", "hold on a second", "no that is wrong", "the stop sign", "excuse me sir", "tell me more", "Thai food tonight", "TIA wait", "um so Tia stop"].map { ["text": $0, "addressed": VoiceTurnEngine.addressed($0)] },
            // v6.8.7.3 Checkpoint A: the recognition-led rule, on the same reply text the twin's test uses.
            "single": VoiceTurnEngine.commandSingle.sorted(), "ledWords": VoiceTurnEngine.recognitionLedWords, "ledSpoken": ledSpoken,
            "led": ["wait", "stop", "no", "mhm", "uh huh", "no stop", "TAI", "TIA", "wait what about drums", "tell me about the weather instead", "pick a quiet room", "first pick a quiet room with hard furnishings", "actually pick a quiet", "what is the room with soft"].map { ["text": $0, "led": VoiceTurnEngine.recognitionLed($0, spoken: ledSpoken) ?? ""] }]]))

// Reissue III: continuous capture, cumulative recognizer ranges, completed replies between new questions.
// Drives the real VoiceTurnEngine; no microphone, speech framework or paid responder.
func consecutiveQuestions(_ id: String, questions: [String], repeatSameAudio: Bool = false, audioEnds: [Double]? = nil, expectedResponses: Int? = nil) -> [String: Any] {
    simClock = 0; simQueue = []; simSeq = 0; simEvents = []
    let engine = EngineTarget()
    var dispatched = Set<String>()
    var responseCount = 0
    simOnEmit = { type, fields in
        guard type == "final", fields["provisional"] as? Bool != true,
              let turn = fields["turnId"] as? String, !dispatched.contains(turn) else { return }
        dispatched.insert(turn); responseCount += 1
        let reply = "boundary-answer-\(responseCount)"
        simAfter(100, SimWork {
            _ = engine.e.segmentStarted(utteranceId: reply, replyId: reply, text: "Deterministic answer.", final: true)
            emit("boundaryPlaybackStarted", ["turnId": turn, "replyId": reply])
        })
        simAfter(400, SimWork {
            engine.e.segmentEnded(utteranceId: reply, completed: true); engine.e.replyEnded(replyId: reply)
            emit("boundaryPlaybackCompleted", ["turnId": turn, "replyId": reply])
        })
    }
    for (i, question) in questions.enumerated() {
        simClock = Double(i * 4000)
        let end = audioEnds?[i] ?? (repeatSameAudio ? 1.0 : Double(i * 4 + 1))
        emit("boundaryRecognition", ["audioMs": [0, Int(end * 1000)], "inputIndex": i, "final": true])
        engine.e.result(text: question, isFinal: true, audioStart: 0, audioEnd: end)
        simRun(until: simClock + 3000)
    }
    simOnEmit = nil
    let relevant = Set(["boundaryRecognition", "final", "turnReopened", "lateResultAbsorbed", "boundaryPlaybackStarted", "boundaryPlaybackCompleted"])
    let events = simEvents.filter { relevant.contains($0.type) }.map { e -> [String: Any] in
        var f = e.fields; f.removeValue(forKey: "text"); f["atMs"] = Int(e.at); f["type"] = e.type; return f
    }
    let expected = expectedResponses ?? (repeatSameAudio ? 1 : questions.count)
    return ["turnBoundaryScenario": id, "responseDispatches": responseCount, "turnIds": dispatched.sorted(), "expected": expected,
            "correct": responseCount == expected, "events": events]
}
for result in [
    consecutiveQuestions("III-distinct-questions-cumulative-ranges", questions: ["what is twelve times twelve", "which day comes after Monday", "how many sides does a triangle have"]),
    consecutiveQuestions("III-genuine-repeated-question-cumulative-ranges", questions: ["what is twelve times twelve", "what is twelve times twelve", "what is twelve times twelve"]),
    consecutiveQuestions("III-delayed-correction-same-audio-after-answer", questions: ["which day comes after Monday", "which day follows Monday"], repeatSameAudio: true),
    consecutiveQuestions("III-same-audio-revision-then-new-question", questions: ["which day comes after Monday", "which day follows Monday", "how many sides does a triangle have"], audioEnds: [1, 1, 9], expectedResponses: 2)
] {
    if let data = try? JSONSerialization.data(withJSONObject: result, options: [.sortedKeys]), let text = String(data: data, encoding: .utf8) { print(text) }
}

// v6.8.8 U3 (Ty's Mac, session tai-mwpki6df): the recognizer's final for a turn that closed on provisional words, arriving
// after TAI's reply began. It starts inside the closed turn's audio, says the same words (plus "?") and ends later.
// It is that turn re-reported: absorbed, never a second turn. v6.8.8.4 Gate A: words beyond the turn's whose audio starts
// inside it reopen that same turn (one turn, the whole sentence; the page decides); only a repeat that starts after its audio
// is a new turn. The turn is settled by LocAI Voice itself ("silence" or "window"). Drives the real VoiceTurnEngine; scripted,
// not acoustic evidence.
struct LateReport { var afterReplyMs: Double; var text: String; var isFinal: Bool; var start: Double; var end: Double }
func reReportedTurn(_ id: String, said: String, audio: (Double, Double), replyMs: Int, late: [LateReport], expectedResponses: Int, expectAbsorbed: Bool, expectReopened: Bool = false) -> [String: Any] {
    simClock = 0; simQueue = []; simSeq = 0; simEvents = []
    let engine = EngineTarget()
    var dispatched: [String] = []
    simOnEmit = { type, fields in
        guard type == "final", fields["provisional"] as? Bool != true,
              let turn = fields["turnId"] as? String, !dispatched.contains(turn) else { return }
        dispatched.append(turn)
        let reply = "u3-answer-\(dispatched.count)", first = dispatched.count == 1
        simAfter(100, SimWork {
            _ = engine.e.segmentStarted(utteranceId: reply, replyId: reply, text: "Deterministic answer.", final: true)
            engine.e.turnBoundary(turnId: turn, why: "answered")   // LocAI sends this when the reply first sounds
            emit("boundaryPlaybackStarted", ["turnId": turn, "replyId": reply])
            guard first else { return }
            for l in late { simAfter(Int(l.afterReplyMs), SimWork { engine.e.result(text: l.text, isFinal: l.isFinal, audioStart: l.start, audioEnd: l.end) }) }
        })
        simAfter(100 + replyMs, SimWork { engine.e.segmentEnded(utteranceId: reply, completed: true); engine.e.replyEnded(replyId: reply) })
    }
    // The owner's sentence as provisional words only: the turn closes on them and is settled by the window.
    simClock = audio.1 * 1000
    engine.e.result(text: said, isFinal: false, audioStart: audio.0, audioEnd: audio.1)
    simRun(until: simClock + 40_000)
    simOnEmit = nil
    let first = dispatched.first ?? ""
    let ownerEvents = Set(["partial", "speechStarted", "final", "bargeIn", "echoSuppressed", "turnReopened"])
    var otherTurnEvents = 0, absorbed = 0, bargeIns = 0, settledByVoice = false, reopened = 0, lastFinalText = ""
    for e in simEvents {
        let turn = e.fields["turnId"] as? String ?? ""
        if ownerEvents.contains(e.type) && !turn.isEmpty && turn != first { otherTurnEvents += 1 }
        if e.type == "lateResultAbsorbed" && turn == first { absorbed += 1 }
        if e.type == "bargeIn" { bargeIns += 1 }
        if e.type == "final", let by = e.fields["settledBy"] as? String, by == "silence" || by == "window" { settledByVoice = true }
        if e.type == "turnReopened" && turn == first { reopened += 1 }
        if e.type == "final" && turn == first { lastFinalText = e.fields["text"] as? String ?? lastFinalText }
    }
    let ok = settledByVoice && dispatched.count == expectedResponses
        && (expectAbsorbed ? (absorbed == late.count && otherTurnEvents == 0 && bargeIns == 0)
            : expectReopened ? (absorbed == 0 && otherTurnEvents == 0 && bargeIns == 0 && reopened >= 1 && lastFinalText == late.last!.text)
            : (absorbed == 0 && otherTurnEvents > 0))
    return ["reReportedScenario": id, "responseDispatches": dispatched.count, "expected": expectedResponses, "turnIds": dispatched, "absorbed": absorbed,
            "otherTurnEvents": otherTurnEvents, "bargeIns": bargeIns, "settledByVoice": settledByVoice, "expectAbsorbed": expectAbsorbed, "expectReopened": expectReopened, "reopened": reopened, "lastFinalText": lastFinalText, "correct": ok]
}
let u3Said = "Has Apple released a new MacBook this month"
for result in [
    // apple-u1 audio 0 to 7,791 ms, settled by the window; apple-u3 was the same sentence plus "?", audio 2,220 to 12,900 ms,
    // one partial then the final, 4.9 s into the reply.
    reReportedTurn("U3-final-for-provisional-close-after-reply-began", said: u3Said, audio: (0, 7.791), replyMs: 9000,
                   late: [LateReport(afterReplyMs: 4700, text: u3Said + "?", isFinal: false, start: 2.22, end: 12.9), LateReport(afterReplyMs: 4900, text: u3Said + "?", isFinal: true, start: 2.22, end: 12.9)],
                   expectedResponses: 1, expectAbsorbed: true),
    // apple-u4 audio 21,900 to 73,092 ms; apple-u5 the same words plus "?", audio 70,320 to 77,820 ms, 0.1 s after first sound.
    reReportedTurn("U3-final-near-the-end-of-a-long-turn-at-first-sound", said: u3Said, audio: (21.9, 73.092), replyMs: 9000,
                   late: [LateReport(afterReplyMs: 100, text: u3Said + "?", isFinal: true, start: 70.32, end: 77.82)],
                   expectedResponses: 1, expectAbsorbed: true),
    // Controls. The same words said again after the reply ended, starting after the closed turn's audio: a real repeat.
    reReportedTurn("U3-real-repeat-starts-after-the-closed-audio", said: u3Said, audio: (0, 7.791), replyMs: 400,
                   late: [LateReport(afterReplyMs: 3000, text: u3Said + "?", isFinal: true, start: 16.2, end: 19.4)],
                   expectedResponses: 2, expectAbsorbed: false),
    // More words than the closed turn's, whose audio starts inside it: the same turn reopened with the whole sentence (v6.8.8.4 N4).
    reReportedTurn("U3-words-beyond-the-closed-turn-reopen-the-same-turn", said: u3Said, audio: (0, 7.791), replyMs: 400,
                   late: [LateReport(afterReplyMs: 3000, text: u3Said + " and what does it cost", isFinal: true, start: 2.22, end: 19.4)],
                   expectedResponses: 1, expectAbsorbed: false, expectReopened: true)
] {
    if let data = try? JSONSerialization.data(withJSONObject: result, options: [.sortedKeys]), let text = String(data: data, encoding: .utf8) { print(text) }
}

// v6.8.8.4 Gate A (turn-taking, TT1-TT5). Ty's two sessions as shapes, with neutral sentences of similar length (house rule 1:
// none of his words). Each scenario drives the real VoiceTurnEngine (tuned as on Ty's Mac: partialTurnDelayMs 2200,
// finalTurnDelayMs 1400) with scripted microphone levels and recognizer results, and prints one row: the emitted events
// (with times), the counters and the engine's own event log. tests/live-session/v6884-turn-native.ts asserts them.
// Scripted, not acoustic evidence.
struct TTVoice { let from: Double; let to: Double; let rms: Float }
struct TTResult { let at: Double; let text: String; let final: Bool; let start: Double; let end: Double }
func turnTaking(_ id: String, summary: String, endAt: Double, ambient: Float = 0.003, voice: [TTVoice], results: [TTResult] = [], script: (EngineTarget) -> Void = { _ in }) -> [String: Any] {
    simClock = 0; simQueue = []; simSeq = 0; simEvents = []
    let engine = EngineTarget()
    precondition(engine.e.proposeTuning(["partialTurnDelayMs": 2200, "finalTurnDelayMs": 1400]).isEmpty)
    var t = 0.0
    while t <= endAt {
        let at = t
        simAt(at, SimWork {
            var level = ambient
            for v in voice where at >= v.from && at < v.to { level = max(level, v.rms) }
            engine.e.energy(level, durationMs: 85.33)
        })
        t += 85.33
    }
    for r in results { simAt(r.at, SimWork { engine.e.result(text: r.text, isFinal: r.final, audioStart: r.start, audioEnd: r.end) }) }
    script(engine)
    simRun(until: endAt)
    let keep = Set(["partial", "final", "turnReopened", "echoSuppressed", "bargeIn", "speechStarted", "lateResultAbsorbed"])
    let events = simEvents.filter { keep.contains($0.type) }.map { e -> [String: Any] in
        var f: [String: Any] = ["type": e.type, "atMs": Int(e.at)]
        for k in ["turnId", "provisional", "settledBy", "revision", "held", "reason", "afterResponse", "final", "chars", "text"] { if let v = e.fields[k] { f[k] = v } }
        return f
    }
    let logKinds = Set(["close", "settle", "late", "suppressed", "timerFired", "boundary", "closeWaited"])
    let log = ((engine.e.eventLogSnapshot(afterSeq: 0)["events"] as? [[String: Any]]) ?? []).filter { logKinds.contains(($0["kind"] as? String) ?? "") }
    return ["turnTakingScenario": id, "summary": summary, "lastResultAtMs": Int(results.map { $0.at }.max() ?? 0), "events": events, "log": log, "counters": engine.e.counters]
}
func ttBurst(_ from: Double, _ to: Double, _ rms: Float = 0.03) -> TTVoice { TTVoice(from: from, to: to, rms: rms) }
let ttWhole1 = "so I was wondering if we could move the weekly planning meeting to thursday so everyone can go."   // 95 characters
let ttFirst1 = "so I was wondering if"                                                                          // 21 characters
let ttSentence1: [TTResult] = [
    // Ty's first sentence: 21 characters of partials, then 3.7 s with no result while he kept talking, then the rest.
    TTResult(at: 2000, text: "so I", final: false, start: 1.5, end: 2.0),
    TTResult(at: 2600, text: "so I was wondering", final: false, start: 1.5, end: 2.6),
    TTResult(at: 3000, text: ttFirst1, final: false, start: 1.5, end: 3.0),
    TTResult(at: 6700, text: "so I was wondering if we could move the weekly planning", final: false, start: 1.5, end: 6.7),
    TTResult(at: 7300, text: "so I was wondering if we could move the weekly planning meeting to thursday so everyone", final: false, start: 1.5, end: 7.3),
    TTResult(at: 7800, text: ttWhole1, final: true, start: 1.5, end: 7.8),
]
// TT1 (N1): voiced all the time (a quiet lead-in teaches the floor), no result for 3,700 ms, audio stays voiced; stops at 8.0 s.
// TT2 (N2): the same results, input never above twice the floor: the close stays on the timer.
let ttRows: [[String: Any]] = [
    turnTaking("TT1-voiced-input-while-results-stall", summary: "Voiced input, 3.7 s without a result, then the rest of the sentence as a final.", endAt: 14_000,
               voice: [ttBurst(1500, 8000)], results: ttSentence1),
    // TT6 (N1 ceiling): voiced all the way to 13 s with the results stalled after 3.0 s: the close waits, then closes at the 6,000 ms ceiling.
    turnTaking("TT6-voiced-input-reaches-the-ceiling", summary: "Voiced input that never pauses and a recognizer that stalls: the close waits up to the 6 s ceiling, then closes.", endAt: 16_000,
               voice: [ttBurst(1500, 13_000)], results: Array(ttSentence1.prefix(3))),
    turnTaking("TT2-quiet-input-keeps-the-timer", summary: "Same results, input never above twice the floor: closes on the timer, says it was the quiet-input fallback.", endAt: 14_000,
               voice: [], results: ttSentence1),
    // TT3 (N3): a turn closes (final at 1.9 s, close 1.4 s later); the page plays her acknowledgment line r1-ack; he says more
    // while it sounds (a quiet continuation: below the barge-in threshold, three words, so no recognition-led interruption).
    turnTaking("TT3-his-continuation-over-her-acknowledgment", summary: "Continuation spoken over the ack line r1-ack is his turn: not held, not suppressed.", endAt: 9000,
               voice: [ttBurst(500, 1800), ttBurst(3700, 4500, 0.012)],
               results: [TTResult(at: 900, text: "could you add", final: false, start: 0.5, end: 0.9),
                         TTResult(at: 1900, text: "could you add milk to the list", final: true, start: 0.5, end: 1.8),
                         TTResult(at: 4000, text: "and also tomorrow", final: false, start: 3.7, end: 4.0),
                         TTResult(at: 4600, text: "and also tomorrow", final: true, start: 3.7, end: 4.5)],
               script: { e in
                   simAt(3400, SimWork { _ = e.e.segmentStarted(utteranceId: "r1-ack", replyId: "r1", text: "One moment, let me think about that.", final: false) })
                   simAt(4900, SimWork { e.e.segmentEnded(utteranceId: "r1-ack", completed: true) })
               }),
    // TT3b: the words heard during the ack ARE the ack line (echo of her own line): dropped, never a turn.
    turnTaking("TT3b-her-acknowledgment-heard-back-is-echo", summary: "The recognizer hears the ack line itself: dropped as echo.", endAt: 9000,
               voice: [ttBurst(500, 1800)],
               results: [TTResult(at: 900, text: "could you add", final: false, start: 0.5, end: 0.9),
                         TTResult(at: 1900, text: "could you add milk to the list", final: true, start: 0.5, end: 1.8),
                         TTResult(at: 4000, text: "one moment let me think", final: false, start: 3.7, end: 4.0),
                         TTResult(at: 4600, text: "one moment let me think about that", final: true, start: 3.7, end: 4.6)],
               script: { e in
                   simAt(3400, SimWork { _ = e.e.segmentStarted(utteranceId: "r1-ack", replyId: "r1", text: "One moment, let me think about that.", final: false) })
                   simAt(4900, SimWork { e.e.segmentEnded(utteranceId: "r1-ack", completed: true) })
               }),
    // TT4 (N4, Ty's second session shape: 66 of 137 characters): a turn closed on provisional words, her real reply starts and
    // LocAI sends `answered`; then results whose audio starts at the closed turn's start and extends further, with more words.
    turnTaking("TT4-reopen-after-her-reply-started", summary: "Closed turn answered; a later result from the same audio start carries the whole sentence: same turn id, revised.", endAt: 16_000,
               voice: [ttBurst(500, 2000), ttBurst(4500, 6500, 0.012)],
               results: [TTResult(at: 2000, text: "when you get a moment could you look over the draft for the garden", final: false, start: 0.5, end: 2.0),
                         TTResult(at: 5000, text: "when you get a moment could you look over the draft for the garden plan and tell me if the budget part", final: false, start: 0.5, end: 4.8),
                         TTResult(at: 6600, text: "when you get a moment could you look over the draft for the garden plan and tell me if the budget part still makes sense for next spring.", final: true, start: 0.5, end: 6.4)],
               script: { e in
                   simAt(4300, SimWork {
                       _ = e.e.segmentStarted(utteranceId: "r1-s1", replyId: "r1", text: "Sure, I can take a look at the garden plan for you.", final: false)
                       e.e.turnBoundary(turnId: "apple-u1", why: "answered")
                   })
                   simAt(12_000, SimWork { e.e.segmentEnded(utteranceId: "r1-s1", completed: true); e.e.replyEnded(replyId: "r1") })
               }),
    // TT5 (N5): a provisional close, then quiet input and no final: LocAI Voice settles it after 1,400 ms (settledBy silence).
    turnTaking("TT5-provisional-close-settles-on-silence", summary: "Provisional close at 3.2 s, quiet input, no final: settled by silence about 1,400 ms later.", endAt: 12_000,
               voice: [ttBurst(500, 1000)],
               results: [TTResult(at: 1000, text: "could you add milk to the list", final: false, start: 0.5, end: 1.0)]),
]
for row in ttRows {
    if let data = try? JSONSerialization.data(withJSONObject: row, options: [.sortedKeys]), let text = String(data: data, encoding: .utf8) { print(text) }
}

// v6.8.8.4 Gate A6 (her own voice still becomes his turn): the one native rule (VoiceTurnEngine.fromHer) driven on the analyzer's
// audio clock. Shapes from Ty's two Checkpoint 2 voice logs (tai-mx3nawbc-9nm2ox at his own gain, tai-mx3mcjlr-trnvwa raised): the
// numbers (wall times, audio ranges, voiced-buffer times, her segments) are the logs'; the words are neutral stand-ins of the same
// shape (house rule 1: none of his words, none of her recorded words). The audio clock is the wall clock + 60 ms (the measured
// offset). tests/live-session/v6884-a6-voice.ts asserts the rows (group A6). Scripted, not acoustic evidence.
struct HerSeg { let id: String; let reply: String; let text: String; let start: Double; let end: Double; let final: Bool }
func herAudio(_ id: String, summary: String, endAt: Double, ambient: Float = 0.001, voice: [TTVoice], results: [TTResult] = [], segs: [HerSeg] = [], script: (EngineTarget) -> Void = { _ in }) -> [String: Any] {
    simClock = 0; simQueue = []; simSeq = 0; simEvents = []
    let engine = EngineTarget()
    precondition(engine.e.proposeTuning(["partialTurnDelayMs": 2200, "finalTurnDelayMs": 1400]).isEmpty)
    engine.e.audioClock = { (simClock + 60) / 1000 }
    var t = 0.0
    while t <= endAt {
        let at = t
        simAt(at, SimWork {
            var level = ambient
            for v in voice where at >= v.from && at < v.to { level = max(level, v.rms) }
            engine.e.energy(level, durationMs: 85.33)
        })
        t += 85.33
    }
    for s in segs {
        simAt(s.start, SimWork { _ = engine.e.segmentStarted(utteranceId: s.id, replyId: s.reply, text: s.text, final: s.final) })
        simAt(s.end, SimWork { engine.e.segmentEnded(utteranceId: s.id, completed: true) })
    }
    for r in results { simAt(r.at, SimWork { engine.e.result(text: r.text, isFinal: r.final, audioStart: r.start, audioEnd: r.end) }) }
    script(engine)
    simRun(until: endAt)
    simOnEmit = nil
    let keep = Set(["partial", "final", "turnReopened", "echoSuppressed", "bargeIn", "speechStarted", "lateResultAbsorbed"])
    let events = simEvents.filter { keep.contains($0.type) }.map { e -> [String: Any] in
        var f: [String: Any] = ["type": e.type, "atMs": Int(e.at)]
        for k in ["turnId", "provisional", "settledBy", "revision", "held", "from", "reason", "afterResponse", "final", "chars", "text", "afterHerPlayback"] { if let v = e.fields[k] { f[k] = v } }
        return f
    }
    let logKinds = Set(["close", "settle", "late", "suppressed", "timerFired", "boundary", "closeWaited"])
    let log = ((engine.e.eventLogSnapshot(afterSeq: 0)["events"] as? [[String: Any]]) ?? []).filter { logKinds.contains(($0["kind"] as? String) ?? "") }
    return ["turnTakingScenario": id, "summary": summary, "lastResultAtMs": Int(results.map { $0.at }.max() ?? 0), "events": events, "log": log, "counters": engine.e.counters]
}
func lastFinalTurn() -> String { (simEvents.last(where: { $0.type == "final" })?.fields["turnId"] as? String) ?? "" }
func a6Results(_ at: Double, _ texts: [String], start: Double, end: Double, final: (text: String, start: Double, end: Double)? = nil, finalAt: Double? = nil) -> [TTResult] {
    var out = texts.enumerated().map { TTResult(at: at + Double($0.offset), text: $0.element, final: false, start: start, end: end) }
    if let f = final { out.append(TTResult(at: finalAt ?? at + 30, text: f.text, final: true, start: f.start, end: f.end)) }
    return out
}
// Her sentences as they were spoken (neutral words; the shapes of 9nm2ox r6/r7/r8 and trnvwa r5/r8/r9).
let a6HerFavorite = "Do you have a favorite brand in mind"
let a6HerAckText = "One moment, let me check that for you."
let a6HerBody = "I can look at a few notebook options and compare what they cost for you."
let a6Gains: [(name: String, rms: Float)] = [("his-gain", 0.006), ("raised-gain", 0.017)]
var a6Rows: [[String: Any]] = []

// A6a (9nm2ox apple-u9): her final sentence wall 104831..109519; no voiced buffers; partials at 111424 audio [91680,111494] and a final at
// 111457 audio [108120,109320]; the close timer at 112926. Before: a `final` (his turn). Now: dropped, her-sound.
a6Rows.append(herAudio("A6a-her-last-words-after-her-end-no-voice", summary: "Her last words recognised 1.9 s after her sentence ended, no live voice in the turn: dropped her-sound.", endAt: 118_000,
    voice: [],
    results: [TTResult(at: 92_320, text: "tell me about the garden gloves", final: true, start: 75.36, end: 92.293)]
        + a6Results(111_424, ["favorite", "favorite mind"], start: 91.68, end: 111.494, final: (text: "favorite mind", start: 108.12, end: 109.32), finalAt: 111_457),
    segs: [HerSeg(id: "apple-r6-ack", reply: "apple-r6", text: a6HerAckText, start: 93_991, end: 95_729, final: false),
           HerSeg(id: "apple-r6-s1", reply: "apple-r6", text: a6HerBody, start: 99_925, end: 104_807, final: false),
           HerSeg(id: "apple-r6-s2", reply: "apple-r6", text: a6HerFavorite, start: 104_831, end: 109_519, final: true)],
    script: { e in simAt(99_948, SimWork { e.e.turnBoundary(turnId: "apple-u1", why: "answered") }) }))

// A6b (9nm2ox apple-u11): her r7 sentences (ack 113107..114469, body 117097..121677, 121698..125425). u10 (results during playback at
// 122928, audio [109320,122996]) is suppressed as today. After her end results at 126733 audio [109320,126799], no voiced input: before, a
// final at the quiet-input close; now dropped her-audio-again. A late final at 130682 audio [120540,130080] after one voiced buffer at
// 130100: dropped her-audio-again, never a turn.
a6Rows.append(herAudio("A6b-held-playback-words-and-the-late-final-are-hers", summary: "u10 suppressed in playback, u11 after her end with no voice: dropped her-audio-again; the late final after one voiced buffer too.", endAt: 136_000,
    voice: [ttBurst(130_100, 130_190, 0.006)],
    results: [TTResult(at: 122_928, text: "kind", final: false, start: 109.32, end: 122.996), TTResult(at: 122_929, text: "kine of use", final: false, start: 109.32, end: 122.996)]
        + [TTResult(at: 126_733, text: "kine kine of use", final: false, start: 109.32, end: 126.799), TTResult(at: 126_734, text: "kine kine of use it now", final: false, start: 109.32, end: 126.799),
           TTResult(at: 130_682, text: "use it now", final: true, start: 120.54, end: 130.08)],
    segs: [HerSeg(id: "apple-r7-ack", reply: "apple-r7", text: a6HerAckText, start: 113_107, end: 114_469, final: false),
           HerSeg(id: "apple-r7-s1", reply: "apple-r7", text: "There are a few kinds of notebook and a thin kind of cover is the easiest one to use.", start: 117_097, end: 121_677, final: false),
           HerSeg(id: "apple-r7-s2", reply: "apple-r7", text: "Tell me which kind of use you have in mind for it.", start: 121_698, end: 125_425, final: true)]))

// A6c (trnvwa apple-u9): her sentence ends wall 99023; partials at 99932 audio [77100,99992] and final 99983 audio [95100,99060], no voiced
// input: dropped at the close (101452). Then his speech: voiced buffers from 108503, results audio [99060..109920] with words that are not
// hers: a clean turn of his. Before: one turn with her words in front of his. Two gains.
for g in a6Gains {
    a6Rows.append(herAudio("A6c-her-sentence-then-his-own-speech-\(g.name)", summary: "Her sentence recognised late and dropped; his speech after it is its own turn without her words (\(g.name)).", endAt: 124_000,
        voice: [ttBurst(108_503, 110_501, g.rms), ttBurst(111_895, 113_903, g.rms)],
        results: [TTResult(at: 96_059, text: "uh", final: false, start: 77.1, end: 96.096)]
            + a6Results(99_932, ["pick", "pick the greenhouse", "pick the greenhouse tomatoes first"], start: 77.1, end: 99.992, final: (text: "pick the greenhouse tomatoes first", start: 95.1, end: 99.06), finalAt: 99_983)
            + [TTResult(at: 111_440, text: "I want", final: false, start: 99.06, end: 111.494), TTResult(at: 111_441, text: "I want to bake bread", final: false, start: 99.06, end: 111.494),
               TTResult(at: 111_443, text: "I want to bake bread this weekend", final: false, start: 99.06, end: 111.494),
               TTResult(at: 111_480, text: "I want to bake bread this weekend", final: true, start: 108.3, end: 109.92)],
        segs: [HerSeg(id: "apple-r5-s1", reply: "apple-r5", text: "Which of those would you like me to start with, and should I pick the greenhouse tomatoes first", start: 90_000, end: 99_023, final: true)]))
}

// A6d (trnvwa u18 / u19): short echo after her end, no voice: dropped.
a6Rows.append(herAudio("A6d1-trnvwa-u18-short-echo-after-her-end", summary: "u17 suppressed in playback, then u18 (15-16 characters, audio [150360,172899]) after her end, no voice: dropped.", endAt: 180_000,
    voice: [],
    results: [TTResult(at: 165_155, text: "which brand", final: false, start: 150.36, end: 165.191), TTResult(at: 169_041, text: "which brand you have", final: false, start: 150.36, end: 169.096),
              TTResult(at: 172_833, text: "brand you have in", final: false, start: 150.36, end: 172.899), TTResult(at: 172_833, text: "brand you have in mind", final: false, start: 150.36, end: 172.899),
              TTResult(at: 172_871, text: "in mind", final: true, start: 162.42, end: 170.04)],
    segs: [HerSeg(id: "apple-r8-s2", reply: "apple-r8", text: "I can compare a few brands of notebook for you today.", start: 160_846, end: 165_999, final: false),
           HerSeg(id: "apple-r8-s3", reply: "apple-r8", text: "Which brand do you have in mind", start: 166_024, end: 170_155, final: true)]))
a6Rows.append(herAudio("A6d2-trnvwa-u19-three-characters-after-her-end", summary: "u19 (3-9 characters, audio [170040,184392]) after her end, no voice: dropped.", endAt: 192_000,
    voice: [],
    results: [TTResult(at: 184_320, text: "now", final: false, start: 170.04, end: 184.392), TTResult(at: 184_321, text: "for now", final: false, start: 170.04, end: 184.392),
              TTResult(at: 184_349, text: "now", final: true, start: 181.08, end: 182.4)],
    segs: [HerSeg(id: "apple-r9-s1", reply: "apple-r9", text: "That is the short list of options for now", start: 179_668, end: 182_471, final: true)]))

// A6e (genuine keeps; must pass before and after). e1: 9nm2ox u12: her r8 sound 130755..146475; his voiced buffers 162097..170305; results
// audio [132000,169096], words not hers, final at 169097 audio [165000,166680]: his final. Two gains.
for g in a6Gains {
    a6Rows.append(herAudio("A6e1-u12-shape-his-voiced-turn-over-her-old-audio-\(g.name)", summary: "A long result range reaching back into her r8 sound, with his voiced buffers and words that are not hers: his final (\(g.name)).", endAt: 176_000,
        voice: [ttBurst(162_097, 162_503, g.rms), ttBurst(165_104, 166_196, g.rms), ttBurst(166_602, 167_101, g.rms), ttBurst(168_204, 168_703, g.rms), ttBurst(169_201, 170_804, g.rms)],
        results: a6Results(169_037, ["can", "can you", "can you show", "can you show me the cheaper", "can you show me the cheaper ones first"], start: 132.0, end: 169.096, final: (text: "can you show me the cheaper ones first", start: 165.0, end: 166.68), finalAt: 169_097),
        segs: [HerSeg(id: "apple-r8-ack", reply: "apple-r8", text: a6HerAckText, start: 130_755, end: 132_057, final: false),
               HerSeg(id: "apple-r8-s1", reply: "apple-r8", text: a6HerBody, start: 135_665, end: 137_777, final: false),
               HerSeg(id: "apple-r8-s2", reply: "apple-r8", text: "Two of them are under twenty dollars.", start: 137_795, end: 140_555, final: false),
               HerSeg(id: "apple-r8-s3", reply: "apple-r8", text: "Which of the two would you like to see first", start: 141_467, end: 146_475, final: true)]))
}
// e2: a short genuine answer right after she stops, voiced buffers, words that are not the end of hers: his.
for g in a6Gains {
    a6Rows.append(herAudio("A6e2-short-answer-just-after-she-stops-\(g.name)", summary: "His short answer begins inside her tail with voiced buffers; his words are not the end of hers: his final (\(g.name)).", endAt: 26_000,
        voice: [ttBurst(19_950, 20_700, g.rms)],
        results: [TTResult(at: 21_000, text: "the list", final: false, start: 19.98, end: 20.8), TTResult(at: 21_100, text: "the list please", final: true, start: 19.98, end: 20.9)],
        segs: [HerSeg(id: "apple-r2-s1", reply: "apple-r2", text: "Shall I put it in the list or send it to you now", start: 15_000, end: 20_000, final: true)]))
}
// e3: a confirmed barge-in (voiced above the gate, words said over her): his final, never judged hers.
a6Rows.append(herAudio("A6e3-a-confirmed-barge-in-is-his", summary: "He talks over her sentence with a level above the gate and recognised words: bargeIn, then his final.", endAt: 14_000, ambient: 0.003,
    voice: [ttBurst(3_000, 5_000, 0.08)],
    results: [TTResult(at: 3_600, text: "how", final: false, start: 3.0, end: 3.6), TTResult(at: 3_900, text: "how about", final: false, start: 3.0, end: 3.9), TTResult(at: 4_400, text: "how about reverb", final: true, start: 3.0, end: 4.4)],
    segs: [HerSeg(id: "apple-r3-s1", reply: "apple-r3", text: "Here are ten tips for recording vocals at home. First, pick a quiet room with soft furnishings.", start: 1_000, end: 9_000, final: true)],
    script: { e in
        simOnEmit = { type, _ in
            guard type == "bargeIn" else { return }
            simAfter(30, SimWork { e.e.stopAcknowledged(cause: nil); e.e.segmentEnded(utteranceId: "apple-r3-s1", completed: false) })
        }
    }))
// e4: a reopened turn of his (his own audio re-reported with more words, her reply already sounding, no live voice in it): his, revision 1.
a6Rows.append(herAudio("A6e4-a-reopened-turn-of-his-stays-his", summary: "A closed turn answered, her reply sounding; a later result from the same audio start carries the whole sentence: same turn, revised, never hers.", endAt: 16_000,
    voice: [ttBurst(500, 2000, 0.03)],
    results: [TTResult(at: 2000, text: "when you get a moment could you look over the draft for the garden", final: false, start: 0.5, end: 2.0),
              TTResult(at: 5000, text: "when you get a moment could you look over the draft for the garden plan and tell me if the budget part", final: false, start: 0.5, end: 4.8),
              TTResult(at: 6600, text: "when you get a moment could you look over the draft for the garden plan and tell me if the budget part still makes sense for next spring.", final: true, start: 0.5, end: 6.4)],
    segs: [HerSeg(id: "apple-r1-s1", reply: "apple-r1", text: "Sure, I can take a look at the garden plan for you.", start: 4_300, end: 12_000, final: true)],
    script: { e in simAt(4_300, SimWork { e.e.turnBoundary(turnId: "apple-u1", why: "answered") }) }))

// A6f: endsHerSpeech, pure.
let a6Ends: [(heard: String, spoken: String)] = [
    ("favorite mind", "Do you have a favorite brand in mind"),
    ("favorite brand in mind", "Do you have a favorite brand in mind"),
    ("the on-device model", "Which would you like, the first one or something else"),
    ("the on-device model", "Do you want the cloud one or something else"),
    ("something else", "Do you want the cloud one or something else"),
    ("banana", "Do you have a favorite brand in mind"),
    ("mind favorite", "Do you have a favorite brand in mind"),
    ("", "Do you have a favorite brand in mind"),
    ("brand in mind", "")
]
a6Rows.append(["turnTakingScenario": "A6f-ends-her-speech", "summary": "VoiceTurnEngine.endsHerSpeech, pure.", "lastResultAtMs": 0, "events": [], "log": [], "counters": [:],
               "ends": a6Ends.map { ["heard": $0.heard, "spoken": $0.spoken, "result": VoiceTurnEngine.endsHerSpeech($0.heard, spoken: $0.spoken)] as [String: Any] }])
for row in a6Rows {
    if let data = try? JSONSerialization.data(withJSONObject: row, options: [.sortedKeys]), let text = String(data: data, encoding: .utf8) { print(text) }
}

// v6.8.8.6 session 5A Gate K3 (his words after her reply ended): a turn that began while her reply played used to be dropped whole at its
// close ("playback-turn") unless a barge-in was confirmed. Ty's tai-mxc402og-ylqwq6 apple-u8: an 8-character result while r7 played, r7's
// last segment ended, about 2.2 s later he spoke about 5.2 s at 10 to 50 milli, the results grew to 79 characters, and all of it was
// dropped. Now the words after the playback part are his turn when live voice at his level lasted the energy hold time after her
// playback ended (and the turn was not yielded to, and those words are not hers again). The timings are the log's shape; the words are
// neutral stand-ins (house rule 1). The audio clock is the wall clock + 60 ms. tests/live-session/v6886-s5a-gate-k-voice.ts asserts the rows.
let k3HerS1 = "Those are three kinds of lamp and each one has its own base and shade."
let k3HerS2 = "The tall one suits a desk and the round one suits a table by the bed."
let k3Her: [HerSeg] = [HerSeg(id: "apple-r7-s1", reply: "apple-r7", text: k3HerS1, start: 2_000, end: 8_000, final: false),
                       HerSeg(id: "apple-r7-s2", reply: "apple-r7", text: k3HerS2, start: 8_020, end: 14_238, final: true)]
/// The turn's first part, over her reply: "so which" (8 characters) at 8_000 and again at ~9_800, ~11_600, ~13_400 and, after her end + the 600 ms grace, at 15_000.
let k3Start: [TTResult] = [8_000, 9_800, 11_600, 13_400, 15_000].map { TTResult(at: $0, text: "so which", final: false, start: 6.1, end: ($0 + 60) / 1000) }
/// His words after it, growing from ~17_000 to a final at 21_800: cumulative text starting with the same two playback words.
func k3Growth(_ his: [String]) -> [TTResult] {
    let steps = 7, first = 17_000.0, last = 21_100.0
    var out: [TTResult] = []
    for i in 1...steps {
        let n = max(1, Int((Double(his.count) * Double(i) / Double(steps)).rounded()))
        let at = first + (last - first) * Double(i - 1) / Double(steps - 1)
        out.append(TTResult(at: at, text: "so which " + his.prefix(n).joined(separator: " "), final: false, start: 6.1, end: (at + 60) / 1000))
    }
    out.append(TTResult(at: 21_800, text: "so which " + his.joined(separator: " "), final: true, start: 16.5, end: 21.86))
    return out
}
let k3His = "I plan to repaint the garden shed before the autumn rain comes back in".split(separator: " ").map(String.init)   // 70 characters; with "so which " 79
let k3HerAgain = "a table by the bed".split(separator: " ").map(String.init)   // her own last words again
var k3Rows: [[String: Any]] = []
// K3a: his voice after her end (16_451 to 21_652 at 0.03): his words only, one final.
k3Rows.append(herAudio("K3a-his-words-after-her-end", summary: "A turn begins with 8 characters while her reply plays (\"so which\": not her words); her reply ends; he speaks about 5.2 s at his level; the turn grows to 79 characters: one final of the whole turn, the part heard over her playback kept at its front as his (session 5B R3b: afterHerPlayback droppedWords 0, no playback-part note).", endAt: 26_000,
    voice: [ttBurst(16_451, 21_652, 0.03)], results: k3Start + k3Growth(k3His), segs: k3Her))
// K3b: the same results with no voiced buffers at all (ambient only): dropped whole as before (the log's u12 to u15 shape).
k3Rows.append(herAudio("K3b-no-voice-after-her-end-dropped-as-before", summary: "The same turn with no live voice after her reply ended (ambient only): dropped as a playback turn, no final.", endAt: 26_000,
    voice: [], results: k3Start + k3Growth(k3His), segs: k3Her))
// K3b2: only her words re-reported after her end, no voice: dropped as before, nothing new.
k3Rows.append(herAudio("K3b2-only-the-playback-words-again-no-voice", summary: "The playback words re-reported after her end and nothing more, no voice: dropped as a playback turn.", endAt: 22_000,
    voice: [], results: k3Start, segs: k3Her))
// K3c: voice after her end, but the words after the playback part are her own last words again: dropped as before.
k3Rows.append(herAudio("K3c-her-last-words-again-with-voice-dropped-as-before", summary: "Live voice after her end, but the words after the two playback words are the end of her own sentence again: dropped as a playback turn.", endAt: 26_000,
    voice: [ttBurst(16_451, 21_652, 0.03)], results: k3Start + [
        TTResult(at: 17_000, text: "so which a table", final: false, start: 6.1, end: 17.06), TTResult(at: 18_500, text: "so which a table by", final: false, start: 6.1, end: 18.56),
        TTResult(at: 20_000, text: "so which a table by the bed", final: false, start: 6.1, end: 20.06), TTResult(at: 21_800, text: "so which a table by the bed", final: true, start: 16.5, end: 21.86)], segs: k3Her))
// K3d: a short voiced blip after her end, under the 200 ms hold (two buffers, 171 ms): dropped as before.
k3Rows.append(herAudio("K3d-short-voiced-blip-after-her-end-dropped-as-before", summary: "One short voiced blip (under 200 ms) after her end; the turn grows with his words: dropped as a playback turn.", endAt: 26_000,
    voice: [ttBurst(16_451, 16_600, 0.03)], results: k3Start + k3Growth(k3His), segs: k3Her))
// K3e: input at the room's own level after her end (0.0015, under the 0.002 absolute minimum his level can fall to): no voice counted, dropped.
k3Rows.append(herAudio("K3e-voice-at-the-room-floor-after-her-end-dropped-as-before", summary: "Input at the room's own level after her end (0.0015, under the 0.002 minimum): not his voice, dropped as a playback turn.", endAt: 26_000,
    voice: [ttBurst(16_451, 21_652, 0.0015)], results: k3Start + k3Growth(k3His), segs: k3Her))
// K3f: his voice during her playback past the gate (a confirmed barge-in): unchanged, his turn as before (A6e3 is its shape); kept here beside the new cases.
k3Rows.append(herAudio("K3f-a-confirmed-barge-in-is-still-his", summary: "He talks over her sentence at a level above the gate, with recognised words: bargeIn, then his final (no afterHerPlayback: the whole turn is his).", endAt: 14_000, ambient: 0.003,
    voice: [ttBurst(3_000, 5_000, 0.08)],
    results: [TTResult(at: 3_600, text: "how", final: false, start: 3.0, end: 3.6), TTResult(at: 3_900, text: "how about", final: false, start: 3.0, end: 3.9), TTResult(at: 4_400, text: "how about reverb", final: true, start: 3.0, end: 4.4)],
    segs: [HerSeg(id: "apple-r3-s1", reply: "apple-r3", text: "Here are ten tips for recording vocals at home. First, pick a quiet room with soft furnishings.", start: 1_000, end: 9_000, final: true)],
    script: { e in
        simOnEmit = { type, _ in
            guard type == "bargeIn" else { return }
            simAfter(30, SimWork { e.e.stopAcknowledged(cause: nil); e.e.segmentEnded(utteranceId: "apple-r3-s1", completed: false) })
        }
    }))
// v6.8.8.6 session 5B R3b, from Ty's tai-mxc89mt4 apple-u2: her reply ended at 14_238; his "how" (not a word of her reply) was recognized over her
// last half second, his voice ran 14_900 to 17_500 at 0.03 and the results grew to the whole question. Before: "how" was dropped as the playback part
// and "many legs does a spider have" was all that was left. Now the part heard over her playback is dropped only when it is her words.
func k3Grow(_ lead: String, _ his: [String], at times: [Double], finalAt: Double) -> [TTResult] {
    var out: [TTResult] = []
    for (i, at) in times.enumerated() { out.append(TTResult(at: at, text: lead + " " + his.prefix(i + 1).joined(separator: " "), final: false, start: 13.5, end: (at + 60) / 1000)) }
    out.append(TTResult(at: finalAt, text: lead + " " + his.joined(separator: " "), final: true, start: 13.5, end: (finalAt + 60) / 1000))
    return out
}
k3Rows.append(herAudio("K3g-his-how-over-her-last-half-second-stays-his", summary: "His \"how\" (not her words) is recognized over her last half second; her reply ends at 14_238; his voice runs 14_900 to 17_500; the results grow to \"how many legs does a spider have\": one final with the whole question, afterHerPlayback droppedWords 0.", endAt: 22_000,
    voice: [ttBurst(14_900, 17_500, 0.03)],
    results: [TTResult(at: 13_800, text: "how", final: false, start: 13.5, end: 13.86)] + [
        TTResult(at: 14_900, text: "how many", final: false, start: 13.5, end: 14.96), TTResult(at: 15_700, text: "how many legs", final: false, start: 13.5, end: 15.76),
        TTResult(at: 16_500, text: "how many legs does a", final: false, start: 13.5, end: 16.56), TTResult(at: 17_100, text: "how many legs does a spider", final: false, start: 13.5, end: 17.16),
        TTResult(at: 17_800, text: "how many legs does a spider have", final: true, start: 13.5, end: 17.86)], segs: k3Her))
// K3h: the part heard over her playback IS her own last words (recognized over her last half second): it is dropped, his words after are his turn.
k3Rows.append(herAudio("K3h-her-own-last-words-over-her-playback-are-dropped", summary: "Her own last words (\"the bed\") are recognized over her last half second; her reply ends; his voice and words follow: the final is only his words, afterHerPlayback droppedWords 2, a playback-part note.", endAt: 22_000,
    voice: [ttBurst(14_900, 17_500, 0.03)],
    results: [TTResult(at: 13_800, text: "the bed", final: false, start: 13.5, end: 13.86)]
        + k3Grow("the bed", "which one costs less".split(separator: " ").map(String.init), at: [14_900, 15_900, 16_700, 17_200], finalAt: 17_800), segs: k3Her))
for row in k3Rows {
    if let data = try? JSONSerialization.data(withJSONObject: row, options: [.sortedKeys]), let text = String(data: data, encoding: .utf8) { print(text) }
}


// v6.8.8.8 s8 (Gate V6, cause 1), from Ty's 12-12 apple-u17 (voice log seq 495 to 537; the words here are neutral stand-ins, house
// rule 1): a turn opened on her reply heard back ("remind", one word of hers, suppressed as echo while r9 played), r9 ended, and
// about 6 s later he spoke cleanly. Before: the echo turn stayed open, still marked as heard over her, his words joined it, and at
// its close the K3 rule dropped his first word as the part heard over her ("remind", droppedWords 1, a playback-part note). Now the
// echo-only turn ends when a result's audio begins after her sound ended, and his words are a turn of their own, whole.
// tests/live-session/v6888-s8-gate-v-voice.ts asserts the row.
let v6Her = "Okay. I can remind you about that later today."
func v6Grow(_ his: [String], from: Double, step: Double, finalAt: Double, start: Double) -> [TTResult] {
    var out: [TTResult] = []
    for i in 0..<his.count { let at = from + step * Double(i); out.append(TTResult(at: at, text: his.prefix(i + 1).joined(separator: " "), final: false, start: start, end: (at + 60) / 1000)) }
    out.append(TTResult(at: finalAt, text: his.joined(separator: " "), final: true, start: start, end: (finalAt - 200) / 1000))
    return out
}
var v6Rows: [[String: Any]] = []
v6Rows.append(herAudio("V6a-an-echo-only-turn-ends-and-his-words-later-are-whole", summary: "Her word \"remind\" is heard back while r9 plays (suppressed as echo); r9 ends at 8_000; at 14_000 he says \"remind me to water the plants\" at his level: one final with all six words in a turn of its own; the echo-only turn ends as stale (a suppressed note, stale-echo-turn); no playback-part note; the close note says the turn began after her sound (herCheck after-her-sound, startInHerSound false).", endAt: 22_000,
    voice: [ttBurst(14_000, 16_600, 0.03)],
    results: [TTResult(at: 5_000, text: "remind", final: false, start: 4.6, end: 5.06)]
        + v6Grow("remind me to water the plants".split(separator: " ").map(String.init), from: 14_400, step: 400, finalAt: 16_900, start: 14.0),
    segs: [HerSeg(id: "apple-r9-s1", reply: "apple-r9", text: v6Her, start: 2_000, end: 8_000, final: true)]))
for row in v6Rows {
    if let data = try? JSONSerialization.data(withJSONObject: row, options: [.sortedKeys]), let text = String(data: data, encoding: .utf8) { print(text) }
}

// v6.8.8.8 s9A (B11), from Ty's 12-13 log (u4/u5 with 15 voiced buffers, u11 with 51): a turn of hers heard over her playback is judged hers
// and remembered (an h.heard window); after her playback ended he spoke cleanly, but the recognizer carried a STALE audio start from her
// finished reply onto his turn, inside that window. Before: dropped her-audio-again whatever the voice. Now: sustained live voice outside her
// playback (10 or more voiced buffers) keeps it his; with no live voice (late echo of hers) it is still dropped her-audio-again.
// tests/live-session/v6888-s9a-b11-voice.ts asserts both rows (the words are neutral stand-ins, house rule 1).
let b11Her = "Okay. I can remind you about that later today."
let b11His = "remind me to water the plants".split(separator: " ").map(String.init)
func b11Results() -> [TTResult] {
    [TTResult(at: 5_000, text: "kind", final: false, start: 1.5, end: 5.06), TTResult(at: 5_400, text: "kine of use", final: false, start: 1.5, end: 5.46)]
        + v6Grow(b11His, from: 30_400, step: 400, finalAt: 32_900, start: 3.0)   // stale start 3.0: inside the remembered window [1.5, 5.46]
}
let b11Segs = [HerSeg(id: "apple-r9-s1", reply: "apple-r9", text: b11Her, start: 2_000, end: 8_000, final: true)]
var b11Rows: [[String: Any]] = []
b11Rows.append(herAudio("B11a-live-speech-with-a-stale-audio-start-after-her-end-stays-his", summary: "Her reply plays 2_000 to 8_000 and a turn heard over it is judged hers and remembered; after her end (well past the grace) he says \"remind me to water the plants\" at his level for 2.6 s (about 30 voiced buffers) and the recognizer reports the turn's audio start 3.0, inside the remembered window: one final with all six words, no her-audio-again drop.", endAt: 40_000,
    voice: [ttBurst(30_000, 32_600, 0.03)], results: b11Results(), segs: b11Segs))
b11Rows.append(herAudio("B11b-the-same-stale-audio-start-with-no-live-voice-is-still-hers", summary: "The same results with no voiced buffer after her end (a late echo of hers): still dropped her-audio-again, no final.", endAt: 40_000,
    voice: [], results: b11Results(), segs: b11Segs))
for row in b11Rows {
    if let data = try? JSONSerialization.data(withJSONObject: row, options: [.sortedKeys]), let text = String(data: data, encoding: .utf8) { print(text) }
}

// v6.8.8.13 session 1 (A4), her own voice in a long reply: the words alone never interrupt when the microphone measured nothing in
// the turn (`peakMilli` 0) or when they are what she has just said (`recentlyHers`). His words, and any voice past the energy
// gate, interrupt as before. Neutral words; scripted, not acoustic evidence. tests/live-session/v68813-s1-self-echo.ts asserts
// the rows and holds the printed parity values equal to scripts/tai-native/interruption-words.mjs.
let seAt: Double = 1000 + 2860 + 900   // during her second sentence, when the reply starts at 1000 ms
/// The sentences of `s` as the engine would keep them, up to `t` (nothing is stopped in between).
func seSpoken(_ s: Scenario, at t: Double) -> [VoiceTurnEngine.Spoken] {
    s.sentences.indices.filter { sentenceStart(s, $0) <= t }.map { i in
        let start = sentenceStart(s, i), end = start + s.sentences[i].ms
        return VoiceTurnEngine.Spoken(id: "s\(i)", text: s.sentences[i].text, start: start, end: end <= t ? end : nil)
    }
}
func seBase(_ id: String, _ summary: String, policy: String = "immediate", reply: [(text: String, ms: Double)] = tips, bargeIn: Bool, finals: Int) -> Scenario {
    var s = Scenario(id: id, summary: summary, expectBargeIn: bargeIn, expectFinals: finals)
    s.replyAt = 1000; s.sentences = reply; s.policy = policy; s.ambient = 0.001
    s.endAt = sentenceStart(s, reply.count) + 4000
    return s
}
/// A recognizer result and, 400 ms later, its final.
func seSaid(_ at: Double, _ text: String) -> [Heard] { [Heard(at: at, text: text, final: false), Heard(at: at + 400, text: text, final: true)] }
func seRow(_ s: Scenario) {
    let target = EngineTarget()
    let o = run(s, target)
    let checks: [[String: Any]] = s.heard.filter { !$0.final }.map { h in
        let spoken = seSpoken(s, at: h.at)
        let episode = spoken.map { $0.text }.joined(separator: " ")
        let lastOnly = VoiceTurnEngine.wordsSpoken(spoken, from: h.at - VoiceTurnEngine.recentSpeechMs, to: h.at)
        return ["atMs": Int(h.at), "text": h.text, "led": VoiceTurnEngine.recognitionLed(h.text, spoken: episode) ?? "",
                "hersInLastThreeSeconds": VoiceTurnEngine.recentlyHers(h.text, recent: lastOnly)]
    }
    let correct = (o.bargeIns > 0) == s.expectBargeIn && o.finals.count == s.expectFinals && !target.speaker.stops.isEmpty == s.expectBargeIn
        && (s.expectBargeIn || (o.sentencesSpoken == s.sentences.count && o.yields == 0))
    print(json(["selfEchoScenario": s.id, "summary": s.summary, "policy": s.policy, "bargeIns": o.bargeIns, "yields": o.yields, "finals": o.finals,
                "cutOff": !target.speaker.stops.isEmpty, "firstBargeInAtMs": o.firstBargeInAt.map { Int($0) } ?? -1, "sentencesSpoken": o.sentencesSpoken,
                "sentences": s.sentences.count, "counters": target.e.counters, "heard": checks, "correct": correct]))
}

// a. the microphone measured nothing: every buffer 0 RMS, and 0.0004 (which rounds to 0 thousandths).
for (name, level): (String, Float) in [("zero", 0), ("rounds-to-zero", 0.0004)] {
    var s = seBase("SE-a-silent-microphone-\(name)", "A long reply; every buffer is \(level) RMS; garbled fragments that open as commands and one of five ordinary words.", bargeIn: false, finals: 0)
    s.ambient = level
    s.heard = seSaid(2000, "no pick a quite") + seSaid(4600, "actually soft furniture") + seSaid(7400, "wait") + seSaid(9900, "banana window seven orange table")
    seRow(s)
}
// b. live but low sound, under the gate: her own words, cut and misheard, across the end of one sentence and the start of the next.
for policy in ["immediate", "conversational"] {
    var s = seBase("SE-b-her-fragments-quiet-\(policy)", "Her own words, cut and misheard, across sentence boundaries, at 6 thousandths.", policy: policy, bargeIn: false, finals: 0)
    s.echoRms = 0.006
    s.heard = seSaid(4360, "no recordin vocals at hom firs pik") + seSaid(7220, "actually soft furnishing secon keap")
        + seSaid(8700, "wait widt from the microphon") + seSaid(10_600, "micro phone thir use pop filtr")
    seRow(s)
}
// c. the same quiet level, his words: each interrupts at the first result.
for (id, text) in [("wait", "wait"), ("stop", "stop"), ("stop-please", "stop please"), ("wait-drums", "wait what about drums"), ("other-one", "no I meant the other one"),
                   ("hold-on", "hold on"), ("name", "TIA"), ("four-words", "what time is lunch"), ("wait-shared-small-words", "wait is there a way to do it with no room")] {
    var s = seBase("SE-c-his-quiet-\(id)", "He says \"\(text)\" quietly (6 thousandths) over her second sentence.", bargeIn: true, finals: 1)
    s.echoRms = 0.004
    s.owner = [Burst(from: seAt - 300, to: seAt + 700, rms: 0.005)]
    s.heard = seSaid(seAt, text)
    seRow(s)
}
// d. past the energy gate, words that are partly hers interrupt at once; an explicit "stop" stops her even while she says "stop".
do {
    var s = seBase("SE-d-loud-words-partly-hers", "A voice above the gate says words that are mostly hers: the energy path, at once.", bargeIn: true, finals: 1)
    s.owner = [Burst(from: seAt - 500, to: seAt + 900, rms: 0.06)]
    s.heard = seSaid(seAt, "pik a quiet room")
    seRow(s)
    // Quiet (recognition-led): her words only contain "stop" inside other words. Loud (the energy path): she says "stop" itself.
    for (name, level, first): (String, Float, String) in [("quiet", 0.006, "The stopwatch sits beside the kettle."), ("loud", 0.06, "Stop the kettle when it clicks.")] {
        var t = seBase("SE-d-explicit-stop-\(name)", "\"stop\" at \(level) RMS; her first sentence is \"\(first)\"", reply: [(first, 2800), ("Then the nonstop part begins and it stopped once.", 4000), ("After that let it rest.", 1800)], bargeIn: true, finals: 1)
        t.owner = [Burst(from: seAt - 500, to: seAt + 900, rms: level)]
        t.heard = seSaid(seAt, "stop")
        seRow(t)
    }
}
// e. the three second window: words she said about ten seconds ago do not make his sentence hers; the same words just said do.
let seTrip: [(text: String, ms: Double)] = [("We packed the kettles and the lemons for the trip.", 3000), ("Then the drive north took most of the afternoon, with long quiet stretches.", 5000),
                                            ("By evening everyone was tired and ready for a warm meal somewhere.", 5000), ("That is where the story gets interesting.", 3000)]
for (id, at, his, hisTurn): (String, Double, String, Bool) in [("said-ten-seconds-ago", 14_300, "any kettle or lemon", true), ("just-said", 2800, "any kettle or lemon", false),
                                                             ("two-words-ten-seconds-ago", 14_300, "no kettle", true), ("two-words-just-said", 2800, "no kettle", false)] {
    var s = seBase("SE-e-window-\(id)", "\"\(his)\" quietly at \(Int(at)) ms; she said the kettles and lemons in her first sentence.", reply: seTrip, bargeIn: hisTurn, finals: hisTurn ? 1 : 0)
    s.owner = [Burst(from: at - 300, to: at + 700, rms: 0.006)]
    s.heard = seSaid(at, his)
    seRow(s)
}
// g. commands about her own words, said quietly while she says those words: a strong opening she did not just say keeps them his; a
// soft one with her words after it is her misheard fragment. A bare "stop" is hers only when she said it in the last 3 seconds.
for (id, first, texts, his): (String, String, [String], Bool) in [
    ("stop-the-kettle", "Then the kettle clicks and you fill the pot.", ["stop", "stop the kettle"], true),
    ("wait-a-quiet-room", "Pick a quiet room with soft furnishings.", ["wait", "wait a quiet room"], true),
    ("no-the-kettle", "We filled the kettles before lunch.", ["no the kettle"], false)] {
    let whole = his ? " The recognizer gives \"\(texts[0])\" first and she stops there; the whole phrase arriving at once is refused by recognitionLed (since v6.8.7.3)." : ""
    var s = seBase("SE-g-\(id)", "\"\(texts.last!)\" quietly while she says \"\(first)\"" + whole, reply: [(first, 3000), ("After that let it rest.", 1800)], bargeIn: his, finals: his ? 1 : 0)
    s.owner = [Burst(from: 2000, to: 3000, rms: 0.006)]
    s.heard = his ? [Heard(at: 2300, text: texts[0], final: false), Heard(at: 2600, text: texts[1], final: false), Heard(at: 3000, text: texts[1], final: true)] : seSaid(2300, texts[0])
    seRow(s)
}
for (id, at, his): (String, Double, Bool) in [("said-ten-seconds-ago", 14_300, true), ("just-said", 2800, false)] {
    var reply = seTrip
    reply[0] = ("Stop at the shop before the trip.", 3000)
    var s = seBase("SE-g-quiet-stop-\(id)", "\"stop\" quietly at \(Int(at)) ms; her first sentence says stop.", reply: reply, bargeIn: his, finals: his ? 1 : 0)
    s.owner = [Burst(from: at - 300, to: at + 700, rms: 0.006)]
    s.heard = seSaid(at, "stop")
    seRow(s)
}
// f. one turn whose text keeps growing for more than six seconds from her echo stays refused.
do {
    var s = seBase("SE-f-growing-echo-turn", "One turn grows for 9 s from her own voice, cut words, at 6 thousandths.", bargeIn: false, finals: 0)
    s.echoRms = 0.006
    let said = ["tip recor", "vocal hom", "", "firs pic", "quie roo", "wit sof", "furnishin", "secon kee", "han", "widt fro", "microphon", "thir", "pop filt"]
    var sofar: [String] = []
    for (i, chunk) in said.enumerated() {
        if !chunk.isEmpty { sofar.append(chunk) }
        s.heard.append(Heard(at: 1900 + Double(i) * 750, text: sofar.joined(separator: " "), final: false))
    }
    s.heard.append(Heard(at: 1900 + Double(said.count) * 750, text: sofar.joined(separator: " "), final: true))
    seRow(s)
}
// The rule's pure parts, for the JavaScript twin.
do {
    let her = "here are ten tips for recording vocals at home first pick a quiet room with soft furnishings stop the kettle"
    let pairs: [(String, String)] = [
        ("pick a quiet room", her), ("pik a quite room", her), ("recordin vocals at hom", her), ("banana window seven", her), ("stop", her), ("stop please", her),
        ("please stop", her), ("stop the kettle", her), ("wait", her), ("wait a quiet room", her), ("wait what about drums", her), ("no quiet", her), ("no quiet room", her),
        ("actually furnishing", her), ("no I meant the other one", her), ("hold on", her), ("hold on a quiet room", "hold on a quiet room"), ("hold on tight", "hold on tight"),
        ("TIA", her), ("TIA pick a quiet room", her), ("um TIA stop", her), ("no pick a different chair", her), ("first pick a kettle", her), ("", her), ("quiet room", ""),
        ("wait the kettle", "wait the kettle boils"), ("cancel room", her), ("sorry room", her),
        ("stop the kettle", "then the kettle clicks"), ("wait a quiet room", her), ("no the kettle", "we filled the kettles"), ("TIA quiet room", her), ("hold on a quiet room", her),
        ("wait widt from the microphon", "keep a hand width from the microphone"), ("wait the microphone", "from the microphone")]
    let sounds: [(String, String)] = [("room", "room"), ("roo", "room"), ("ro", "room"), ("rooms", "room"), ("quite", "quiet"), ("quit", "quiet"), ("pik", "pick"), ("pic", "pick"),
        ("keap", "keep"), ("answr", "answer"), ("furnace", "furnishings"), ("furnishngs", "furnishings"), ("microfone", "microphone"), ("vocals", "locals"), ("cat", "cot"), ("seven", "eleven")]
    let peaks: [Double] = [0, 0.0001, 0.0004, 0.0006, 0.004, 0.0123, 0.06, 1]
    print(json(["selfEchoParity": [
        "recentSpeechMs": VoiceTurnEngine.recentSpeechMs,
        "recentlyHers": pairs.map { ["text": $0.0, "recent": words($0.1), "hers": VoiceTurnEngine.recentlyHers($0.0, recent: words($0.1))] },
        "soundsLike": sounds.map { ["heard": $0.0, "hers": $0.1, "alike": VoiceTurnEngine.soundsLike($0.0, $0.1)] },
        "peakMilli": peaks.map { ["peak": $0, "milli": VoiceTurnEngine.peakMilli(Float($0))] }]]))
}
