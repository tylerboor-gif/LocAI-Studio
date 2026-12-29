import Foundation
import Testing
@testable import TIAKit
#if canImport(CryptoKit)
import CryptoKit
#else
@preconcurrency import Crypto
#endif
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// The app's half of the link against LocAI's own: its real door, pairing, approvals, files and works, on the pretend Mac of ios/harness/home.mjs (TIA_HARNESS is its switchboard).
struct SoftKey: DeviceKey {
  let key = P256.Signing.PrivateKey()
  var publicRaw: [UInt8] { [UInt8](key.publicKey.x963Representation) }
  func sign(_ text: String) async -> [UInt8]? { (try? key.signature(for: Data(text.utf8))).map { [UInt8]($0.rawRepresentation) } }
}
private let harness = ProcessInfo.processInfo.environment["TIA_HARNESS"]
@discardableResult private func turn(_ what: String) async throws -> JSON { let (d, _) = try await URLSession.shared.data(from: URL(string: "\(try #require(harness))/\(what)")!); return try JSON(data: d) }
@MainActor private func until(_ what: String, _ seconds: Double = 12, _ f: () -> Bool) async throws { let end = Date().addingTimeInterval(seconds); while !f() { if Date() > end { Issue.record("never: \(what)"); throw CancellationError() }; try await Task.sleep(nanoseconds: 15_000_000) } }
@MainActor private final class Speaker: TalkSound {
  var give: ((Data, Double) -> Void)?, played = 0, heard: (() -> Void)?, open = false, task: Task<Void, Never>?
  func openMic(give g: @escaping @MainActor (Data, Double) -> Void, lost: @escaping @MainActor () -> Void) async throws { open = true; task = Task { @MainActor in while !Task.isCancelled, self.open { g(Data(repeating: 9, count: 3200), 0.2); try? await Task.sleep(nanoseconds: 50_000_000) } } }
  func closeMic() { open = false; task?.cancel() }
  func play(_ pcm: Data, rate: Double) -> Bool { played += pcm.count; return true }
  func whenHeard(_ f: @escaping @MainActor () -> Void) { Task { @MainActor in f() } }
  func quiet() {}
  var level: Double { 0.3 }
  func close() { closeMic() }
}

@Suite(.serialized, .enabled(if: harness != nil)) @MainActor struct LiveTests {
  func paired() async throws -> (Home, HomeWire) {
    let state = try await turn("fresh"), wire = HomeWire(try #require(HomeAddress(state["home"].string!))), key = SoftKey(), pairing = Pairing(http: wire)
    let code = try await turn("code")["code"].string!, p = try await pairing.begin(code: code.lowercased(), name: "iPhone", key: key)
    #expect(p.words.count == 3); if case .waiting = await pairing.answer(p) {} else { Issue.record("not waiting") }
    let yes = try await turn("confirm"); #expect(yes["words"].strings == p.words, "the Mac shows \(yes.canonical)")
    if case .paired = await pairing.answer(p) {} else { Issue.record("not paired") }
    let home = Home(device: p.id, version: "1.0", key: key, http: wire, socket: { aLine(wire) }); home.start()
    try await until("the line", 4) { home.ready && home.state.composer != nil && home.state.brains != nil }
    return (home, wire)
  }
  @Test func wrongCode() async throws {
    let wire = HomeWire(try #require(HomeAddress(try await turn("")["home"].string!))); _ = try await turn("code")
    await #expect(throws: PairError.self) { try await Pairing(http: wire).begin(code: "AAAAAAAA", name: "x", key: SoftKey()) }
  }
  @Test func dayWithHer() async throws {
    let (home, wire) = try await paired(); defer { home.stop() }
    #expect(home.words.pill == "Home"); #expect(home.state.missed == 0); #expect(home.state.memories == 212); #expect(home.state.reviews.count == 2)
    // a typed message, and her answer to it
    let a = await home.say("What does my afternoon look like?"); #expect(a.ok)
    try await until("her answer") { home.state.turns.last.map { !$0.mine && $0.done && $0.text.contains("design review") } ?? false }
    #expect(home.state.sending.isEmpty); #expect(home.state.turns.contains { $0.asked == a.result["turn"].string })
    // a yes, signed for exactly what it says; and one the phone may not give
    _ = try await turn("card?id=card-ok"); try await until("the card") { home.state.approvals.contains { $0.id == "card-ok" } }
    let card = home.state.approvals.first { $0.id == "card-ok" }!; #expect(!card.macOnly); #expect(card.shown == Approval.shownText(card.raw)); #expect(card.lines.contains { $0.0 == "title" })
    var forged = card; forged.shown = card.shown.replacingOccurrences(of: "parking", with: "p4rking"); #expect(await home.approve(forged).code == "stale")
    let yes = await home.approve(card); #expect(yes.ok, "\(yes)"); try await until("settled") { home.state.settled["card-ok"] == "approved" }
    _ = try await turn("card?id=card-send&kind=send"); try await until("the other card") { home.state.approvals.contains { $0.id == "card-send" } }
    let send = home.state.approvals.first { $0.id == "card-send" }!; #expect(send.macOnly); #expect(await home.approve(send).ok == false); #expect(await home.decline("card-send").ok)
    // switches go off from here and never on
    #expect(await home.send("control.set", ["control": "cap:mail", "value": false]).ok); #expect(await home.send("control.set", ["control": "cap:locai_code", "value": true]).code == "mac-only-loosen")
    // a file of the Shelf
    let found = await home.send("file.find", ["query": "parking"]), f = found.result["files"].array.first; #expect(f?["name"].string == "Parking options.md", "\(found)")
    let opened = await home.send("file.open", ["fileId": f?["fileId"] ?? .null]), text = await home.fetch(opened.result["url"].string); #expect(text.map { String(decoding: $0, as: UTF8.self) }?.contains("Central lot") == true, "\(opened)")
    // the Hub's result, sealed, and accepting it
    let r = home.state.reviews[0], run: JSON = ["jobId": .string(r.jobId), "artifactId": .string(r.artifactId), "revision": .int(r.revision), "contentHash": .string(r.contentHash)]
    let page = await home.send("file.open", ["run": run]), sealed = await wire.page(page.result["url"].string ?? ""); #expect(sealed.map { String(decoding: $0.data, as: UTF8.self) }?.contains("Tip calculator") == true, "\(page)"); #expect(sealed?.policy?.contains("sandbox") == true)
    #if canImport(WebKit)
    if let sealed { try await SealingTests.works(sealed.data, Sealing.headers(sealed.policy), "20% is $9.60") }   // and it runs, as LocAI sends it, in Apple's own engine
    #endif
    #expect(await home.send("verdict", .object(run.object.merging(["action": "accept"]) { $1 })).ok)
  }
  @Test func makingAndAsking() async throws {
    let (home, _) = try await paired(); defer { home.stop() }; let c = home.state.composer!
    let m = c.maker("xai", "grok-imagine-image-2.0")!, v = m.fit(["count": 2], sources: 0), id = newIntentId()
    let a = await home.begin("make", ["contract": .string(c.hash), "request": ["provider": .string(m.provider), "model": .string(m.model), "prompt": "a red boat", "values": .object(v), "sources": [], "hardStopUsd": 1]], id: id); #expect(a.ok, "\(a)")
    try await until("the pictures") { home.state.works[id]?.done == true }; #expect(home.state.works[id]?.pictures.count == 2); #expect(home.state.works[id]?.pictures.first?.thumb?.hasPrefix("data:image/") == true)
    let stale = await home.begin("make", ["contract": .string(String(repeating: "0", count: 64)), "request": ["provider": .string(m.provider), "model": .string(m.model), "prompt": "x", "values": .object(v), "sources": []]], id: newIntentId()); #expect(stale.code == "stale")
    let chat = c.start("anthropic")!, q = newIntentId()
    #expect(await home.begin("ask", ["surface": "interact", "contract": .string(c.hash), "request": ["provider": "anthropic", "model": .string(chat.model), "text": "hello", "values": .object(chat.fit([:])), "hardStopUsd": 1]], id: q).ok)
    try await until("the answer") { home.state.works[q]?.done == true }; #expect(home.state.works[q]?.text.contains("You asked: hello") == true); #expect(home.state.works[q]?.conversation == "conv-1")
    // stopped before it is done
    let s = newIntentId(); async let b = home.begin("make", ["contract": .string(c.hash), "request": ["provider": .string(m.provider), "model": .string(m.model), "prompt": "y", "values": .object(v), "sources": []]], id: s); _ = await b; _ = await home.halt(s); try await until("stopped") { home.state.works[s]?.done == true }; #expect(home.state.works[s]?.stopped == true)
    // the Gallery, and its lock
    let days = await home.send("gallery.days"); #expect(days.result["days"].array.count >= 5); _ = try await turn("lock?on=1"); #expect(await home.send("gallery.days").code == "locked"); #expect(await home.send("gallery.unlock", ["pin": "2468"]).ok); #expect(await home.send("gallery.days").ok)
    let first = days.result["days"].array[0]["items"].array[0].array[0], pic = await home.send("gallery.open", ["id": first]); #expect(await home.fetch(pic.result["url"].string)?.isEmpty == false, "\(pic)")
  }
  @Test func pictureForHer() async throws {
    let (home, _) = try await paired(); defer { home.stop() }
    // the smallest JPEG there is, with a camera's note in it: the Mac refuses it, and takes it once the note is out
    let jpeg = Data(base64Encoded: "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==")!
    var noted = jpeg.prefix(2); noted.append(contentsOf: [0xff, 0xe1, 0, 8, 69, 120, 105, 102, 0, 0]); noted.append(jpeg.dropFirst(2))
    if case .ok = await home.give(ReadyPicture(data: Data(noted), width: 1, height: 1), for: "her", text: "What is this?") { Issue.record("it took a picture with notes in it") }
    let clean = try #require(withoutNotes(jpeg: Data(noted))); #expect(clean == jpeg)
    let g = await home.give(ReadyPicture(data: clean, width: 1, height: 1), for: "her", text: "What is this?"); guard case .ok(_, let t) = g, t != nil else { Issue.record("\(g)"); return }
  }
  @Test func talking() async throws {
    let (home, _) = try await paired(); defer { home.stop() }
    let speaker = Speaker(), talk = Talk(home: home, sound: { speaker }); home.onVoice = { talk.voice($0) }; home.onEvent = { talk.event($0) }
    _ = try await turn("listening?on=1"); await talk.start(); #expect(talk.s.phase == .busy, "\(talk.s)"); #expect(!speaker.open)
    await talk.start(take: true); #expect(talk.s.phase == .listening); #expect(speaker.open); _ = try await turn("listening?on=0")
    try await until("his words") { talk.s.phase == .thinking || talk.s.phase == .speaking }
    try await until("her voice") { talk.s.phase == .speaking }; try await until("listening again") { talk.s.phase == .listening }; #expect(speaker.played > 10_000)
    #expect(home.state.turns.last?.text.contains("design review") == true)
    talk.end(); #expect(!speaker.open); #expect(talk.s.phase == .off)
  }
  @Test func shutDoors() async throws {
    let (home, _) = try await paired(); defer { home.stop() }
    _ = try await turn("zero?on=1"); try await until("zero-egress") { home.words.pill == "Zero-egress" }; #expect(home.words.tone == .shut)
    _ = try await turn("zero?on=0"); home.wake(); try await until("back") { home.ready }
    _ = try await turn("revoke"); try await until("removed") { home.words.removed }
  }
}
