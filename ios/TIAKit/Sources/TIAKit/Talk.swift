import Foundation

/// This phone's microphone and speaker, and nothing about her.
@MainActor public protocol TalkSound: AnyObject {
  /// Opens the microphone. `give` gets 16-bit sound, one channel, 16 kHz, and how loud it is; `lost` is called when iOS takes it away.
  func openMic(give: @escaping @MainActor (Data, Double) -> Void, lost: @escaping @MainActor () -> Void) async throws
  func closeMic()
  /// One piece of her voice, after the ones before it. False: it cannot be heard now, and is gone.
  func play(_ pcm: Data, rate: Double) -> Bool
  /// Called once everything given so far has been heard.
  func whenHeard(_ f: @escaping @MainActor () -> Void)
  func quiet()
  var level: Double { get }
  func close()
}
public struct MicError: Error, Equatable, Sendable { public var message: String, denied: Bool; public init(_ m: String, denied: Bool = false) { message = m; self.denied = denied } }

public struct TalkState: Equatable, Sendable {
  public enum Phase: String, Sendable { case off, asking, busy, listening, thinking, speaking, blocked, lost }
  public var phase = Phase.off, muted = false, open = false, hearing = "", asked: String?, replyId: String?, why: String?, silent: String?, level = 0.0, denied = false
  /// who has her ears, when it is not this phone; `phone`: another one
  public var busyPhone = false
  /// the Mac's microphone may rest while the talk is here; minutes and another phone's talk are not taken away
  public var mayTake = false
  public init() {}
}

/// Talking to her here, by the rule of one pair of ears (src/pocket/talk.ts):
///   1. Home is asked first. Until it answers, this phone's microphone is shut. When the Mac is already listening, nothing happens until "Talk here instead".
///   2. "Listening" is said only while it is true: every piece of sound is acknowledged, and when that stops, or the line breaks, or iOS takes the microphone, it is not said any more.
///   3. Mute closes the microphone. Her ears stay this phone's (`voice.keepalive`).
///   4. While she speaks, what the microphone hears is not sent: it would be her own voice. A tap cuts in.
///   5. Away from the app it is over, unless "Keep talking when locked" is on; then it ends by itself when nothing is said for a while (`away`).
@MainActor public final class Talk {
  public static let stall = 4.0, keep = 3.0, noVoice = 15.0, awayFor = 60.0
  static let taken = "iOS took the microphone away (a call, or another app). Tap to talk again."
  public private(set) var s = TalkState()
  public var onChange: () -> Void = {}
  /// tests
  public var now: () -> Double = { ProcessInfo.processInfo.systemUptime }
  private let home: Home, make: () -> any TalkSound
  private var sound: (any TalkSound)?, turn = 0, seq = 0, acked = 0, waitingSince = 0.0, refused = 0, keptAt = 0.0, saidAt = 0.0, heardAt = 0.0, held = false, micOpen = false, opening = 0, watch: Task<Void, Never>?, busy: (phone: Bool, why: String, take: Bool)?, awaySince: Double?

  public init(home: Home, sound: @escaping () -> any TalkSound) { self.home = home; make = sound }
  private func set(_ f: (inout TalkState) -> Void) { f(&s); onChange() }
  private func shutMic() { opening += 1; micOpen = false; sound?.closeMic() }
  private func over(told: Bool = true, _ f: (inout TalkState) -> Void = { _ in }) {
    turn += 1; watch?.cancel(); watch = nil; shutMic(); sound?.close(); sound = nil; awaySince = nil
    if held, told { let h = home; Task { _ = await h.send("voice.end") } }
    held = false; var n = TalkState(); f(&n); s = n; onChange()
  }
  private func lost(_ why: String, told: Bool = true) { over(told: told) { $0.phase = .lost; $0.why = why } }
  private func listenAgain() { waitingSince = 0; set { $0.phase = .listening; $0.asked = nil; $0.replyId = nil; $0.level = 0 } }
  private func openMic(_ mine: Int) async {
    shutMic(); let n = opening
    func current() -> Bool { mine == turn && n == opening }
    do {
      try await sound!.openMic(give: { [weak self] pcm, level in if let self, mine == self.turn, n == self.opening { self.piece(pcm, level) } }, lost: { [weak self] in if let self, mine == self.turn, n == self.opening { self.lost(Self.taken) } })
      guard current() else { return }
      micOpen = true; waitingSince = 0; heardAt = now(); set { $0.open = true; $0.muted = false }
    } catch {
      guard current() else { return }
      let e = error as? MicError ?? MicError("The microphone did not open.")
      over { $0.phase = .blocked; $0.why = e.message; $0.denied = e.denied }
    }
  }
  private func piece(_ pcm: Data, _ level: Double) {
    guard micOpen else { return }
    heardAt = now()
    if s.phase == .speaking { return }   // rule 4
    seq += 1
    guard home.tell("voice.sound", ["seq": .int(seq), "pcm": .string(pcm.base64EncodedString())]) else { return lost("The line to your Mac broke, so nobody was listening. Tap to talk again.", told: false) }
    if waitingSince == 0 { waitingSince = now() }; keptAt = now()
    if abs(level - s.level) > 0.004 { set { $0.level = level } }
  }
  /// Four times a second.
  public func look() {
    guard s.phase != .off else { return }
    if s.open, now() - heardAt > Self.stall { return lost(Self.taken) }
    if waitingSince > 0, now() - waitingSince > Self.stall { return lost("Your Mac stopped answering, so it was not hearing you. Tap to try again.") }
    if now() - keptAt >= Self.keep, s.muted || s.phase == .speaking { keptAt = now(); if !home.tell("voice.keepalive") { return lost("The line to your Mac broke. Tap to talk again.", told: false) } }
    if s.phase == .speaking { let l = sound?.level ?? 0; set { $0.level = l } }
    if s.phase == .thinking, saidAt > 0, now() - saidAt > Self.noVoice { saidAt = 0; listenAgain() }   // her words came, and no sound of them
    if s.phase == .listening || s.phase == .thinking, let a = awaySince, now() - a > Self.awayFor { lost("Nothing was said for a minute with the phone away, so TIA stopped listening.") }
  }

  /// `take`: the Mac is listening, and the talk is to be here instead.
  public func start(take: Bool = false) async {
    guard [.off, .busy, .blocked, .lost].contains(s.phase) else { return }
    turn += 1; let mine = turn; busy = nil; seq = 0; acked = 0; refused = 0; waitingSince = 0; saidAt = 0; held = false; awaySince = nil
    sound?.close(); sound = make(); s = TalkState(); set { $0.phase = .asking }
    var b: [String: JSON] = ["sampleRate": 16000, "channels": 1, "aloud": true]; if take { b["take"] = true }
    let a = await home.send("voice.start", .object(b))
    guard mine == turn else { if a.ok, !held, s.phase != .asking { _ = await home.send("voice.end") }; return }   // it was ended meanwhile
    guard a.ok else { let was = busy; return over(told: false) { if let was { $0.phase = .busy; $0.busyPhone = was.phone; $0.mayTake = was.take; $0.why = was.why } else { $0.phase = .blocked; $0.why = a.reason ?? "Your Mac did not answer." } } }
    held = true; keptAt = now()
    watch = Task { @MainActor [weak self] in while !Task.isCancelled { try? await Task.sleep(nanoseconds: 250_000_000); if Task.isCancelled { return }; self?.look() } }
    if !s.muted { await openMic(mine) }
    if mine == turn { set { $0.phase = .listening } }
  }
  public func mute(_ on: Bool) async {
    guard held else { if s.phase == .asking { set { $0.muted = on } }; return }
    if on { shutMic(); waitingSince = 0; keptAt = 0; set { $0.muted = true; $0.open = false; $0.level = 0 }; look(); return }
    if s.muted, !micOpen { await openMic(turn) }
  }
  /// She stops, and it is his turn.
  public func cut() {
    let id = s.replyId, asked = s.asked, h = home; sound?.quiet()
    if let id { Task { _ = await h.send("stop", ["responseId": .string(id)]) } } else if let asked { Task { _ = await h.send("stop", ["asked": .string(asked)]) } }
    if s.phase == .speaking || s.phase == .thinking { listenAgain() }
  }
  /// The last sentence is still taken; her answer is then in the conversation, not spoken.
  public func end() { guard s.phase != .off else { return }; let was = held; held = false; if was { let h = home; Task { _ = await h.send("voice.end") } }; over(told: false) }
  public func away(keepGoing: Bool) {
    guard held || s.phase == .asking else { return }
    if keepGoing, held { awaySince = now() } else { lost("TIA stopped listening when the phone was locked or another app opened. Tap to talk again.") }
  }
  public func back() { awaySince = nil }
  public func broke() { if held || s.phase == .asking { lost("The line to your Mac broke. Tap to talk again.", told: false) } }
  /// What else Home says about the message she is answering.
  public func event(_ e: LinkEvent) {
    if e.type == "turn.failed", let asked = e.body["asked"].string, s.asked == asked { listenAgain(); set { $0.silent = e.body["reason"].string } }
    if e.type == "response.completed", let asked = s.asked, s.phase == .thinking, saidAt == 0, home.replyOf(asked) == e.body["responseId"].string { saidAt = now() }
  }
  public func voice(_ e: LinkEvent) {
    let b = e.body
    switch e.type {
    case "voice.busy":
      if s.phase == .asking { busy = (b["owner"].string != "mac", b["why"].string ?? "Your Mac is listening.", ["mac-listening", "mac-ambient"].contains(b["code"].string ?? "")); return }
      guard held else { return }
      if ["timeout", "taken", "not-held"].contains(b["code"].string ?? "") { held = false; return lost(b["why"].string ?? "Your Mac has her ears again.", told: false) }
      refused += 1; if refused >= 3 { lost(b["why"].string ?? "Your Mac did not take the sound from this phone.") }
    case "voice.ack": acked = max(acked, b["seq"].int ?? 0); refused = 0; waitingSince = acked >= seq ? 0 : now()
    case "voice.heard":
      let text = b["text"].string ?? "", final = b["final"].bool ?? false, turn = b["turn"].string
      if awaySince != nil, !text.isEmpty { awaySince = now() }
      guard held else { if final, let turn { home.spoken(text, turn) }; return }   // the last sentence, after End
      if !final { return set { $0.hearing = text } }
      if let turn { home.spoken(text, turn); sound?.quiet(); saidAt = 0; set { $0.hearing = ""; $0.asked = turn; $0.replyId = nil; $0.silent = nil; $0.phase = .thinking } }
      else { set { $0.hearing = ""; $0.silent = b["why"].string } }
    case "voice.said":
      guard held, let sound, let asked = s.asked, s.phase == .thinking || s.phase == .speaking, let id = b["responseId"].string, home.replyOf(asked) == id else { return }   // the answer before this one
      if let p = b["pcm"].string, let rate = b["sampleRate"].double {
        guard let d = Data(base64Encoded: p), sound.play(d, rate: rate) else { return }
        saidAt = 0; if s.phase != .speaking { set { $0.phase = .speaking; $0.replyId = id; $0.silent = nil } }
        return
      }
      if b["over"].bool == true {
        if let why = b["why"].string { set { $0.silent = why } }
        sound.whenHeard { [weak self] in guard let self, self.held, self.s.replyId == id || self.s.replyId == nil, self.s.asked == asked else { return }; if self.awaySince != nil { self.awaySince = self.now() }; self.listenAgain() }
      }
    default: break
    }
  }
}
