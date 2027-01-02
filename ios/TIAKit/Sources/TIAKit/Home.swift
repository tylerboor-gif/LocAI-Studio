import Foundation

/// Lengths are counted as the Mac counts them: in UTF-16, where an emoji is two or more. Nothing is cut through the middle of a character.
public func cut(_ s: String, _ most: Int) -> String { guard s.utf16.count > most else { return s }; var n = 0; return String(s.prefix { n += $0.utf16.count; return n <= most }) }

/// Plain HTTPS to the Mac's own door.
public protocol HomeHTTP: Sendable {
  /// Status and body. Nil: nobody answered.
  func request(_ method: String, _ path: String, type: String?, body: Data?) async -> (status: Int, data: Data)?
}
/// This phone's key: made on it, and never leaves it.
public protocol DeviceKey: Sendable {
  /// 65 raw bytes: 4, x, y.
  var publicRaw: [UInt8] { get }
  /// ECDSA P-256 with SHA-256, as the 64 raw bytes r and s.
  func sign(_ text: String) async -> [UInt8]?
}

/// Why Home's door is shut, asked over HTTPS: a refused WebSocket does not say.
public enum Door: String, Sendable { case open, zeroEgress = "zero-egress", off, identity, unreachable, other }
public struct Spend: Equatable, Sendable {
  public var capUsd: Double, spentUsd: Double, heldUsd: Double
  public init(capUsd: Double, spentUsd: Double, heldUsd: Double) { self.capUsd = capUsd; self.spentUsd = spentUsd; self.heldUsd = heldUsd }
}
/// A picture ready to go: smaller, and without a word in it of where or with what it was taken (JPEGNotes.swift).
public struct ReadyPicture: Sendable, Equatable {
  public var data: Data, width: Int, height: Int
  public init(data: Data, width: Int, height: Int) { self.data = data; self.width = width; self.height = height }
}
public enum Given: Sendable, Equatable { case ok(picture: String?, turn: String?), no(code: String?, reason: String) }

/// This phone's line to TIA, and what is asked over it (src/pocket/link.ts).
@MainActor public final class Home {
  public private(set) var state = HerState(), line = LinkStatus(), door = Door.open, spend: Spend?
  public var onChange: () -> Void = {}, onVoice: (LinkEvent) -> Void = { _ in }, onEvent: (LinkEvent) -> Void = { _ in }
  private let device: String, key: any DeviceKey, http: any HomeHTTP
  private var client: LinkClient!

  public init(device: String, version: String, key: any DeviceKey, http: any HomeHTTP, times: Link.Times = .init(), socket: @escaping @MainActor () -> any LinkSocket) {
    self.device = device; self.key = key; self.http = http
    var o = LinkClient.Options(device: device, version: version, socket: { [weak self] in
      guard let self else { return nil }
      let d = await Self.look(http); if d != self.door { self.door = d; self.onChange() }
      return d == .open ? socket() : nil
    }, sign: { t in await key.sign(t).map { base64url($0) } }, onEvent: { [weak self] in self?.take($0) })
    o.onStatus = { [weak self] s in self?.status(s) }
    o.composer = { [weak self] in self?.state.composer?.hash }
    o.works = { [weak self] in guard let s = self?.state else { return [] }; return s.workOrder.filter { s.works[$0]?.done == false && s.works[$0]?.asking == false } }
    o.times = times; client = LinkClient(o)
  }
  public static func look(_ http: any HomeHTTP) async -> Door {
    guard let r = await http.request("GET", Link.path, type: nil, body: nil) else { return .unreachable }
    if r.status == 426 { return .open }
    return (try? JSON(data: r.data)["reason"].string).flatMap { $0 }.flatMap(Door.init(rawValue:)) ?? .other
  }
  private func status(_ s: LinkStatus) {
    line = s
    if s.state == .ready { Task { await lookSpend() } }
    if s.why == "zero-egress" { door = .zeroEgress } else if s.why == "off" { door = .off }
    onChange()
  }
  private func take(_ e: LinkEvent) {
    if e.type.hasPrefix("voice.") { onVoice(e); return }
    state.take(e)
    if ["response.completed", "make.done", "ask.done"].contains(e.type), e.body.has("spentUsd") { Task { await lookSpend() } }
    onEvent(e); onChange()
  }
  public func change(_ f: (inout HerState) -> Void) { f(&state); onChange() }

  public func start() { client.start() }
  public func stop() { client.stop() }
  public func wake() { client.wake() }
  public var ready: Bool { line.state == .ready }
  public func send(_ type: String, _ body: JSON = [:], id: String = newIntentId()) async -> Ack { await client.send(type, body, id: id) }
  @discardableResult public func tell(_ type: String, _ body: JSON = [:]) -> Bool { client.tell(type, body) }
  /// What this phone's paid messages cost today. An older Home does not know the question.
  public func lookSpend() async {
    guard state.features.contains("spend") else { return }
    let a = await send("spend"); if a.ok, !a.result.isNull { spend = Spend(capUsd: a.result["capUsd"].double ?? 0, spentUsd: a.result["spentUsd"].double ?? 0, heldUsd: a.result["heldUsd"].double ?? 0); onChange() }
  }

  /// A typed message. It stands in the conversation at once, and says what became of it.
  @discardableResult public func say(_ text: String) async -> Ack {
    let said = cut(text.trimmingCharacters(in: .whitespacesAndNewlines), Link.maxText), id = newIntentId()
    change { $0.sending.append(Sending(id: id, text: said, at: nowMs(), state: .sending, asked: nil, why: nil)) }
    let a = await send("say", ["text": .string(said)], id: id), asked = a.result["turn"].string
    change { s in
      if a.ok, let asked, s.turns.contains(where: { $0.asked == asked }) { s.sending.removeAll { $0.id == id }; return }   // she had it before the answer came
      guard let i = s.sending.firstIndex(where: { $0.id == id }) else { return }
      if a.ok { s.sending[i].state = .sent; s.sending[i].asked = asked } else { s.sending[i].state = .failed; s.sending[i].why = a.reason ?? "Your Mac did not take it." }
    }
    return a
  }
  /// A spoken one, already hers: it stands there until her mind has it as a turn.
  public func spoken(_ text: String, _ asked: String) { guard !state.turns.contains(where: { $0.asked == asked }) else { return }; change { $0.sending.append(Sending(id: asked, text: text, at: nowMs(), state: .sent, asked: asked, why: nil)) } }
  public func drop(_ id: String) { change { $0.sending.removeAll { $0.id == id } } }
  public func replyOf(_ asked: String) -> String? { guard let i = state.turns.firstIndex(where: { $0.asked == asked }) else { return nil }; return state.turns[(i + 1)...].first { !$0.mine }?.responseId }

  /// A make or an ask. It stands among the works from the moment it is asked, and is over only when Home says so: an answer that never came is not a no, or it would be paid for twice.
  @discardableResult public func begin(_ type: String, _ body: JSON, id: String) async -> Ack {
    change { $0.work(id) { $0.asking = true } }
    let a = await send(type, body, id: id), over = state.works[id]?.done ?? false
    change { s in
      if a.ok { s.work(id) { $0.asking = false } }
      else if a.code == "failed" { s.work(id) { $0.asking = false; if !over { $0.unsure = true; $0.line = "Your Mac has not said whether it began" } } }
      else if a.code == "interrupted" { s.work(id) { $0.asking = false; $0.done = true; $0.ok = false; $0.lost = true; $0.line = a.reason ?? "LocAI on your Mac started again meanwhile. Look there: it may be done, and it may be billed." } }
      else if !over { s.forget(id) }
    }
    return a
  }
  /// Stops one of them. Home may never have begun it: then it is over here and now.
  @discardableResult public func halt(_ id: String) async -> Ack {
    let a = await send("stop", ["make": .string(id)])
    if a.ok, a.result["stopped"].string == "before it began", let w = state.works[id], !w.done, !w.asking { change { $0.work(id) { $0.done = true; $0.ok = false; $0.stopped = true; $0.line = "Stopped. Nothing was sent." } } }
    return a
  }

  /// The address Home gave, only while it is Home's own.
  static func local(_ url: String?) -> String? { guard let u = url, u.hasPrefix("/link/v1/"), !u.contains("..") else { return nil }; return u }
  public func fetch(_ url: String?) async -> Data? { guard let u = Self.local(url), let r = await http.request("GET", u, type: nil, body: nil), r.status == 200 else { return nil }; return r.data }
  /// One picture to the address Home gives for exactly these bytes. For her: her answer comes as this phone's message `turn`.
  public func give(_ p: ReadyPicture, for whom: String, text: String = "") async -> Given {
    var body: [String: JSON] = ["source": "phone", "for": .string(whom), "sha256": .string(hex(sha256([UInt8](p.data)))), "bytes": .int(p.data.count), "type": "image/jpeg", "width": .int(p.width), "height": .int(p.height)]
    if !text.isEmpty { body["text"] = .string(cut(text, Link.maxText)) }
    let a = await send("look", .object(body))
    guard a.ok, let url = Self.local(a.result["url"].string) else { return .no(code: a.code, reason: a.reason ?? "Your Mac did not take the picture.") }
    guard let r = await http.request("POST", url, type: "image/jpeg", body: p.data) else { return .no(code: "gone", reason: "The picture did not reach your Mac.\(whom == "her" ? " Nothing was shown to her." : "")") }
    let b = (try? JSON(data: r.data)) ?? .null
    guard (200..<300).contains(r.status) else { return .no(code: b["reason"].string, reason: b["error"].string ?? "Your Mac did not take the picture.") }
    if let turn = b["turn"].string { spoken(text.isEmpty ? "What is this?" : text, turn) }
    return .ok(picture: b["picture"].string, turn: b["turn"].string)
  }

  /// A yes to exactly what is on the sheet. Home is asked for the action as it stands now; this phone writes the words for its fields by itself, and signs them only if they are
  /// the ones Home shows and the ones that were being read.
  public func approve(_ card: ApprovalCard) async -> Ack {
    let c = await send("approval.challenge", ["requestId": .string(card.requestId)]); guard c.ok else { return c }
    let a = c.result; func no(_ why: String) -> Ack { Ack(id: c.id, ok: false, code: "stale", reason: why) }
    guard a["requestId"].string == card.requestId, a["capabilityId"] == card.raw["capabilityId"], let shown = a["shown"].string, Approval.same(shown, card.shown), let challenge = a["challenge"].string else { return no("It changed while you were looking at it. Read it again.") }
    guard Approval.same(Approval.shownText(a), shown) else { return no("The words your Mac sent do not say what it would do, so this phone did not sign. Look at it on your Mac.") }
    let digest = Approval.digest(a, shown: shown, challenge: challenge)
    guard let s = await key.sign(Link.approveText(digest: digest, device: device)) else { return Ack(id: c.id, ok: false, code: "bad-signature", reason: "This iPhone did not sign, so nothing was approved.") }
    return await send("approve", ["requestId": .string(card.requestId), "digest": .string(digest), "challenge": .string(challenge), "signature": .string(base64url(s))])
  }
  public func decline(_ id: String) async -> Ack { await send("decline", ["requestId": .string(id)]) }
}

/// The connection in words: what the pill says, and why when it is not there.
public struct LineWords: Equatable, Sendable { public enum Tone: Sendable { case ok, wait, shut }; public var pill: String, tone: Tone, why: String?, removed = false
  public init(pill: String, tone: Tone, why: String?, removed: Bool = false) { self.pill = pill; self.tone = tone; self.why = why; self.removed = removed } }
extension Home {
  public var words: LineWords {
    let why = line.why
    if line.state == .ready { return LineWords(pill: "Home", tone: .ok, why: nil) }
    if why == "revoked" || why == "auth" { return LineWords(pill: "Not paired", tone: .shut, why: "Your Mac does not know this phone any more: it was removed there. Unpair here, then pair again.", removed: true) }
    if why == "key" { return LineWords(pill: "Locked", tone: .wait, why: "This iPhone could not use its key. Unlock it, and open TIA again.") }
    if door == .zeroEgress || why == "zero-egress" { return LineWords(pill: "Zero-egress", tone: .shut, why: "Zero-egress is on at your Mac, so nothing leaves it, this phone included. It can only be turned off at your Mac.") }
    if door == .off || why == "off" { return LineWords(pill: "Remote access is off", tone: .shut, why: "Remote access is turned off at your Mac. Turn it on there, in TIA › Settings › System & Remote.") }
    if door == .identity { return LineWords(pill: "Not your tailnet", tone: .shut, why: "Your Mac did not see your Tailscale login. Open Tailscale on this phone and check who is signed in.") }
    if why == "replaced" { return LineWords(pill: "Open elsewhere", tone: .wait, why: "TIA is open somewhere else as this phone, and that one has the line.") }
    if door == .unreachable { return LineWords(pill: "On her own", tone: .wait, why: "Your Mac does not answer. Is it awake, with LocAI running? Is Tailscale on, on this phone?") }
    return LineWords(pill: line.state == .connecting || line.state == .off ? "Connecting…" : "Reconnecting…", tone: .wait, why: nil)
  }
}
