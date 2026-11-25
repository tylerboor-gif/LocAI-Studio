// LocAI v6.8.6.1 Gate F — generated speech (Qwen3-TTS audio) played by LocAI Voice: the bookkeeping, Foundation only.
// Compiled and run on Linux by scripts/tai-native/playback-sim.mjs; the AVAudioPlayerNode glue is in VoiceModule.swift
// (Speaker), which uses these rules so generated sentences report the same playback facts as Apple speech.
//
// Apple speech reports word ranges; generated audio does not. Heard text is ESTIMATED at sentence granularity: a finished
// sentence counts as fully heard; the sentence playing now is estimated in proportion to the audio played versus the
// audio received, rounded DOWN to a whole word, and the result is reported with basis "proportional-estimate".

/// One generated sentence while LocAI Voice plays it. Sample counts are at the sentence's own sample rate.
struct GeneratedSentence {
    let id: String
    let text: String
    let replyId: String?
    let final: Bool
    let sampleRate: Double
    var receivedSamples = 0
    var playedSamples = 0
    /// v6.8.8.1 B10: where the player is, from its own clock (a progress estimate only). Cause of the clipped last word: the
    /// 200 ms progress timer raised `playedSamples` to the player's position, and each buffer's completion then added its
    /// frames on top of a count that already held them, so `complete` could turn true while the last buffer was still
    /// playing and `finish` stopped the node. Now only completed buffers count toward `complete`; the position feeds
    /// progress (playedSec) alone.
    var positionSamples = 0
    /// v6.8.8.1 B11: an Apple voice rendered to buffers and played here (echo cancellation on): its own id and name, so
    /// ttsStarted names the voice that really spoke. Nil for Pocket (the engine's own id and label).
    var voiceId: String? = nil
    var voiceLabel: String? = nil
    var lastReceived = false
    var nextSeq = 1

    init(id: String, text: String, replyId: String?, final: Bool, sampleRate: Double) {
        self.id = id; self.text = text; self.replyId = replyId; self.final = final; self.sampleRate = sampleRate > 0 ? sampleRate : 24000
    }
    var receivedSec: Double { Double(receivedSamples) / sampleRate }
    var playedSec: Double { Double(min(max(playedSamples, positionSamples), receivedSamples)) / sampleRate }
    /// Complete when the launcher said "last" and every received sample has played.
    var complete: Bool { lastReceived && playedSamples >= receivedSamples }

    /// Chunks must arrive in order; a duplicate or a gap is refused (the caller drops it and says so).
    mutating func accept(seq: Int, samples: Int, last: Bool) -> Bool {
        guard seq == nextSeq else { return false }
        nextSeq += 1
        receivedSamples += max(0, samples)
        if last { lastReceived = true }
        return true
    }
    /// Characters of `text` heard so far (whole words only). While more audio may still arrive, the estimate is capped
    /// below the whole sentence: only a complete sentence counts as fully heard.
    func heardChars() -> Int {
        if complete { return text.count }
        guard receivedSamples > 0 else { return 0 }
        let fraction = min(1, playedSec / receivedSec) * (lastReceived ? 1 : 0.9)
        return proportionalHeardChars(text, fraction: fraction)
    }
}

/// The prefix of `text` covering `fraction` of its characters, cut back to the last whole word (0 when none).
func proportionalHeardChars(_ text: String, fraction: Double) -> Int {
    let chars = Array(text), want = Int((Double(chars.count) * max(0, min(1, fraction))).rounded(.down))
    if want >= chars.count { return chars.count }
    var i = want
    while i > 0 && !chars[i].isWhitespace { i -= 1 }
    return i
}

/// Ids of generated sentences that already ended (stopped, refused or finished): late chunks for them are dropped.
struct EndedSentences {
    private var ids: [String] = []
    mutating func add(_ id: String) { ids.append(id); if ids.count > 64 { ids.removeFirst(ids.count - 64) } }
    func contains(_ id: String) -> Bool { ids.contains(id) }
}
