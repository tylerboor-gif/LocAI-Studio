import Foundation

public struct Ack: Sendable, Equatable {
  public var id: String, ok: Bool, code: String?, reason: String?, result: JSON
  public init(id: String, ok: Bool, code: String? = nil, reason: String? = nil, result: JSON = .null) { self.id = id; self.ok = ok; self.code = code; self.reason = reason; self.result = result }
}
public struct LinkEvent: Sendable {
  public let seq: Int, epoch: String, type: String, at: Double, body: JSON
  public init(seq: Int, epoch: String, type: String, at: Double, body: JSON) { self.seq = seq; self.epoch = epoch; self.type = type; self.at = at; self.body = body }
  init?(_ m: JSON) {
    guard m["v"].int == 1, let seq = m["seq"].int, seq >= 0, let epoch = m["epoch"].string, let type = m["type"].string, let at = m["at"].double, case .object = m["body"] else { return nil }
    self.init(seq: seq, epoch: epoch, type: type, at: at, body: m["body"])
  }
}
public struct LinkStatus: Sendable, Equatable {
  public enum State: String, Sendable { case off, connecting, ready, waiting, refused }
  public var state: State = .off, why: String?, home: String?
}

/// One WebSocket. The app's is URLSession's; a test's is made by hand.
@MainActor public protocol LinkSocket: AnyObject {
  func open(onOpen: @escaping @MainActor () -> Void, onText: @escaping @MainActor (String) -> Void, onClose: @escaping @MainActor (Int, String) -> Void)
  func send(_ text: String)
  func close(_ code: Int)
}

public func newIntentId() -> String { UUID().uuidString.lowercased() }
public func nowMs() -> Double { (Date().timeIntervalSince1970 * 1000).rounded() }

/// The phone's half of TIA Link's line (the web app's is src/utils/tai/link/client.ts): it connects, proves this phone by its key, comes back by itself, and keeps what was asked
/// until Home answered it. Home does each id once, so what is sent again after a broken line is never done twice.
@MainActor public final class LinkClient {
  public struct Options {
    /// Where to connect, asked for each line. Nil: not now, ask again later.
    public var socket: () async -> (any LinkSocket)?
    public var device: String, version: String, sign: (String) async -> String?
    public var onEvent: (LinkEvent) -> Void
    public var onStatus: (LinkStatus) -> Void = { _ in }
    /// The composer contract already held, so it is not sent again.
    public var composer: () -> String? = { nil }
    /// Makes and asks whose end has not been heard: Home says what became of each.
    public var works: () -> [String] = { [] }
    public var times = Link.Times()
    public init(device: String, version: String, socket: @escaping () async -> (any LinkSocket)?, sign: @escaping (String) async -> String?, onEvent: @escaping (LinkEvent) -> Void) {
      self.device = device; self.version = version; self.socket = socket; self.sign = sign; self.onEvent = onEvent
    }
  }
  /// Closed for a reason that trying again at once cannot change: it is tried seldom.
  static let settled: Set<Int> = [Link.Close.auth, Link.Close.zeroEgress, Link.Close.revoked, Link.Close.off, Link.Close.protocolError]
  static let notQueued: Set<String> = ["hello", "proof", "ping", "pong", "voice.start", "voice.sound", "voice.keepalive", "voice.end", "heard", "here"]

  private struct Waiting { let text: String, type: String, done: (Ack) -> Void, timer: Task<Void, Never> }
  private let o: Options
  public private(set) var status = LinkStatus()
  private var ws: (any LinkSocket)?, line = 0, wanted = false, tries = 0, helloSent = false, connecting = false
  private var place: (epoch: String, lastSeq: Int)?
  private var waiting: [(id: String, w: Waiting)] = []
  private var pingT: Task<Void, Never>?, pongT: Task<Void, Never>?, backT: Task<Void, Never>?, openT: Task<Void, Never>?

  public init(_ o: Options) { self.o = o }

  private func after(_ seconds: Double, _ f: @escaping @MainActor () -> Void) -> Task<Void, Never> {
    Task { @MainActor in do { try await Task.sleep(nanoseconds: UInt64(max(0, seconds) * 1e9)) } catch { return }; if !Task.isCancelled { f() } }
  }
  private func set(_ s: LinkStatus.State, why: String? = nil, home: String? = nil) { status = LinkStatus(state: s, why: why, home: home ?? status.home); o.onStatus(status) }
  static func envelope(_ id: String, _ type: String, _ body: JSON) -> String {
    (["v": 1, "id": .string(id), "type": .string(type), "at": .number(nowMs()), "tz": .string(TimeZone.current.identifier.isEmpty ? "UTC" : TimeZone.current.identifier), "body": body] as JSON).canonical
  }
  private func write(_ type: String, _ body: JSON, id: String = newIntentId()) { ws?.send(Self.envelope(id, type, body)) }
  private func quiet() { pingT?.cancel(); pongT?.cancel(); openT?.cancel(); pingT = nil; pongT = nil; openT = nil }

  private func ping() {
    pingT?.cancel()
    pingT = after(o.times.pingEvery) { [weak self] in
      guard let self, self.ws != nil else { return }
      self.write("ping", [:]); self.expectPong(); self.ping()
    }
  }
  private func expectPong() { if pongT == nil { pongT = after(o.times.pongWithin) { [weak self] in self?.drop("silent") } } }
  /// This line is over, whatever the socket still thinks.
  private func drop(_ why: String) { guard let old = ws else { return }; ws = nil; line += 1; quiet(); old.close(1000); again(why) }
  private func again(_ why: String?, code: Int = 0) {
    quiet()
    let gone = waiting.filter { Self.notQueued.contains($0.w.type) }; waiting.removeAll { Self.notQueued.contains($0.w.type) }   // it held for that line only
    for g in gone { g.w.timer.cancel(); g.w.done(Ack(id: g.id, ok: false, code: "gone", reason: "The line broke before your Mac answered.")) }
    guard wanted else { set(.off); return }
    if code == Link.Close.replaced { set(.refused, why: why); return }   // another page of this phone took the line; it waits until someone comes back to this one
    let settled = Self.settled.contains(code)
    set(settled ? .refused : .waiting, why: why)
    let wait = settled ? o.times.backMost : min(o.times.backMost, o.times.backFirst * pow(2, Double(min(tries, 8)))); tries += 1
    backT?.cancel(); backT = after(wait * Double.random(in: 0.75...1.25)) { [weak self] in self?.connect() }
  }
  private func connect() {
    guard wanted, ws == nil, !connecting else { return }
    backT?.cancel(); line += 1; let mine = line; helloSent = false; connecting = true
    if status.state != .refused { set(.connecting, why: status.why) }
    Task { @MainActor in
      let s = await o.socket(); connecting = false
      guard mine == line, wanted else { return }
      guard let s else { again(status.why ?? "no-launcher"); return }
      ws = s
      openT = after(o.times.handshake) { [weak self] in if self?.line == mine { self?.drop("slow") } }
      s.open(onOpen: { [weak self] in
        guard let self, mine == self.line else { return }
        let works = self.o.works().suffix(20)
        var hello: [String: JSON] = ["protocol": ["min": 1, "max": 1], "app": ["name": "TIA for iPhone (native)", "version": .string(self.o.version)], "device": .string(self.o.device), "tz": .string(TimeZone.current.identifier),
          "lastSeq": .int(self.place?.lastSeq), "epoch": .text(self.place?.epoch), "composer": .text(self.o.composer())]
        if !works.isEmpty { hello["works"] = .array(works.map(JSON.string)) }
        self.write("hello", .object(hello)); self.helloSent = true
      }, onText: { [weak self] t in if mine == self?.line { self?.take(t, mine) } }, onClose: { [weak self] code, reason in
        guard let self, mine == self.line else { return }
        self.ws = nil; self.line += 1; self.again(Link.closeReasons[code] ?? (reason.isEmpty ? nil : reason), code: code)
      })
    }
  }
  private func take(_ text: String, _ mine: Int) {
    pongT?.cancel(); pongT = nil   // anything at all is a sign of life
    guard let m = try? JSON(text), let e = LinkEvent(m) else { return }   // a newer Home may say more than this app knows
    switch e.type {
    case "challenge":
      guard helloSent, let nonce = e.body["nonce"].string else { return drop("auth") }
      Task { @MainActor in
        let signature = await o.sign(Link.proofText(nonce: nonce, device: o.device, epoch: e.epoch))
        guard mine == line else { return }
        if let signature { write("proof", ["signature": .string(signature)]) } else { drop("auth") }
      }
    case "upgrade": o.onEvent(e)
    case "welcome":
      openT?.cancel(); openT = nil; tries = 0
      if place?.epoch != e.epoch || e.body["resume"].string == "snapshot" { place = (e.epoch, e.seq) }
      o.onEvent(e); set(.ready, home: e.body["home"]["version"].string); ping()
      for w in waiting { ws?.send(w.w.text) }   // asked before, not known to have arrived: Home does each id once
    case "ping": write("pong", [:])
    case "pong": break
    case "ack":
      guard let id = e.body["id"].string, let i = waiting.firstIndex(where: { $0.id == id }) else { return }
      let w = waiting.remove(at: i).w; w.timer.cancel()
      w.done(Ack(id: id, ok: e.body["ok"].bool ?? false, code: e.body["code"].string, reason: e.body["reason"].string, result: e.body["result"]))
    default:
      o.onEvent(e)
      if let p = place, p.epoch == e.epoch, e.seq > p.lastSeq { place = (p.epoch, e.seq) }
    }
  }

  public func start() { guard !wanted else { return }; wanted = true; tries = 0; connect() }
  public func stop() {
    wanted = false; backT?.cancel(); quiet(); line += 1; let old = ws; ws = nil; old?.close(1000)
    let all = waiting; waiting = []; for w in all { w.w.timer.cancel(); w.w.done(Ack(id: w.id, ok: false, code: "gone", reason: "The line was closed.")) }
    set(.off)
  }
  /// The app is in front again: a pause meant for an app nobody sees is not waited out.
  public func wake() {
    guard wanted else { return }
    if ws == nil { tries = 0; connect() } else if status.state == .ready, pongT == nil { write("ping", [:]); expectPong() }
  }
  /// Something for this line only. False when there is none.
  @discardableResult public func tell(_ type: String, _ body: JSON) -> Bool { guard status.state == .ready, ws != nil else { return false }; write(type, body); return true }
  /// Something asked of Home. It survives a lost line, and an answer that never comes is said as one.
  public func send(_ type: String, _ body: JSON = [:], id: String = newIntentId()) async -> Ack {
    await withCheckedContinuation { c in
      let ready = status.state == .ready, text = Self.envelope(id, type, body)
      if Self.notQueued.contains(type), !ready { c.resume(returning: Ack(id: id, ok: false, code: "gone", reason: "The line to your Mac is not open.")); return }
      if text.utf8.count > Link.maxMessageBytes { c.resume(returning: Ack(id: id, ok: false, code: "invalid", reason: "That is too long to send at once.")); return }
      let timer = after(o.times.answer) { [weak self] in
        guard let self, let i = self.waiting.firstIndex(where: { $0.id == id }) else { return }
        self.waiting.remove(at: i).w.done(Ack(id: id, ok: false, code: "failed", reason: "Your Mac did not answer."))
      }
      waiting.append((id, Waiting(text: text, type: type, done: { c.resume(returning: $0) }, timer: timer)))
      if ready { ws?.send(text) }
    }
  }
}
