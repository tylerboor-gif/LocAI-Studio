import Foundation
import Testing
@testable import TIAKit

/// The Swift rules beside LocAI's own (ios/harness/golden.mjs writes what those answer). TIA_GOLDEN says where that is; a check that has no such file fails, it does not pass by.
let golden: JSON = {
  guard let p = ProcessInfo.processInfo.environment["TIA_GOLDEN"], let d = FileManager.default.contents(atPath: p), let j = try? JSON(data: d) else { return .null }; return j
}()

@Suite struct GoldenTests {
  @Test func isThere() { #expect(golden["version"].int == 1, "node ios/harness/golden.mjs <file>, then TIA_GOLDEN=<file>") }
  @Test func texts() { let l = golden["canonical"].array; #expect(l.count >= 4); for c in l { #expect(c["value"].canonical == c["text"].string) } }
  @Test func approvals() {
    let l = golden["approvals"].array; #expect(l.count >= 40)
    for c in l {
      let shown = Approval.shownText(c["approval"]); #expect(Approval.same(shown, c["shown"].string ?? "?"), "\(c["approval"]["requestId"])")
      #expect(Approval.digest(c["approval"], shown: shown, challenge: c["challenge"].string!) == c["digest"].string, "\(c["approval"]["requestId"])")
    }
  }
  @Test func contract() {
    let p = golden["pairing"], l = golden["link"]
    func s(_ k: String) -> String { p[k].string ?? "" }
    #expect(Link.words == golden["words"].strings); #expect(Link.words.count == 256)
    #expect(Link.pairingWords(code: s("code"), homeKey: s("homeKey"), deviceKey: s("deviceKey"), homeNonce: s("homeNonce"), deviceNonce: s("deviceNonce")) == p["words"].strings)
    #expect(base64url(sha256(Link.sealText(deviceKey: s("deviceKey"), nonce: s("deviceNonce")))) == s("seal"))
    #expect(l["version"].int == Link.version); #expect(l["path"]["remote"].string == Link.path); #expect(l["subprotocol"].string == Link.subprotocol); #expect(l["maxText"].int == Link.maxText); #expect(l["maxRemoteMessageBytes"].int == Link.maxMessageBytes)
    #expect(l["pingEveryMs"].double == Link.Times().pingEvery * 1000); #expect(l["pongWithinMs"].double == Link.Times().pongWithin * 1000); #expect(l["handshakeWithinMs"].double == Link.Times().handshake * 1000)
    #expect(l["closeReasons"].object.compactMapValues(\.string) == Dictionary(uniqueKeysWithValues: Link.closeReasons.map { (String($0.key), $0.value) }))
    for (k, v) in ["proof": Link.proofText(nonce: "", device: "", epoch: ""), "approve": Link.approveText(digest: "", device: ""), "seal": Link.sealText(deviceKey: "", nonce: ""), "pair": Link.pairText(code: "", homeKey: "", deviceKey: "", homeNonce: "", deviceNonce: "")] { #expect(v.split(separator: "\n").first.map(String.init) == l["signing"][k].string) }
  }
  @Test func costs() throws {
    let c = try #require(Composer(golden["composer"])), makes = golden["makes"].array, asks = golden["asks"].array; #expect(makes.count > 100); #expect(asks.count > 50); #expect(c.hash == golden["composer"]["contract"].string)
    for m in makes {
      let k = try #require(c.maker(m["provider"].string!, m["model"].string!)), n = m["sources"].int!, v = k.fit(m["values"].object, sources: n)
      #expect(JSON.object(v) == m["fit"], "\(k.id) \(m["values"].canonical)"); #expect(k.quote(v, sources: n) == m["usd"].double, "\(k.id) \(m["fit"].canonical)")
    }
    for a in asks { let m = try #require(c.chat(a["provider"].string!, a["model"].string!)), v = m.fit(a["values"].object); #expect(JSON.object(v) == a["fit"], "\(m.id)"); #expect(m.quote(v, chars: a["chars"].int!) == a["usd"].double, "\(m.id)") }
    for t in golden["tables"].array {
      let seats = t["seats"].array.map { s in let m = c.seats.first { $0.provider == s["provider"].string }!.models[0]; return Seated(provider: s["provider"].string!, model: m, values: m.fit([:])) }, q = quoteTable(seats, rounds: t["rounds"].int!, chars: t["chars"].int!)
      #expect(abs(q.usd - t["usd"].double!) < 1e-12); #expect(q.unpriced == t["unpriced"].strings)
    }
  }
  @Test func limits() {
    let l = golden["limits"].array; #expect(l.count > 100)
    for x in l {
      let d = x["day"], held = withinLimits(x["usd"].double, Limits(hardStop: x["hardStopUsd"].double, unknownOk: x["unknownOk"].bool!, day: d.isNull ? nil : Spend(capUsd: d["capUsd"].double!, spentUsd: d["spentUsd"].double!, heldUsd: d["heldUsd"].double!))), a = x["answer"]
      #expect(held == (a["ok"].bool! ? .ok : .no(by: a["by"].string!, reason: a["reason"].string!)), "\(x.canonical)")
    }
  }
  @Test func pictureOfHer() {
    let all = golden["reduced"].array; #expect(all.count >= 3)
    for script in all {
      var s = HerState()
      for (i, m) in script["events"].array.enumerated() { s.take(LinkEvent(m)!); let mine = tidy(s), theirs = script["after"].array[i]; for k in theirs.object.keys { #expect(mine[k] == theirs[k], "\(script["name"].string!) after \(i) \(m["type"].string!): \(k) is \(mine[k].canonical), LocAI has \(theirs[k].canonical)") } }
    }
  }
  private func tidy(_ s: HerState) -> JSON {
    func n(_ d: Double?) -> JSON { d.map(JSON.number) ?? .null }
    let works: [JSON] = s.works.values.sorted { $0.id < $1.id }.map { w in
      ["id": .string(w.id), "text": .string(w.text), "done": .bool(w.done), "ok": .bool(w.ok), "lost": .bool(w.lost), "stopped": .bool(w.stopped), "line": .text(w.line), "note": .text(w.note), "percent": n(w.percent), "spentUsd": n(w.spentUsd), "conversation": .text(w.conversation), "pictures": .array(w.pictures.map { .string($0.id) }), "turns": .array(w.turns.map { [.string($0.speaker), .string($0.text), .text($0.status)] })]
    }
    let turns: [JSON] = s.turns.map { t in ["id": .string(t.id), "mine": .bool(t.mine), "text": .string(t.text), "at": .number(t.at), "done": .bool(t.done), "cancelled": .bool(t.cancelled), "label": .text(t.label), "thought": .text(t.thought), "asked": .text(t.asked), "spentUsd": n(t.spentUsd), "home": .bool(t.home)] }
    return ["epoch": .text(s.epoch), "seq": .int(s.seq), "missed": .int(s.missed), "visual": .string(s.visual), "turns": .array(turns), "works": .array(works), "needs": .array(s.needs.map { .string($0.id) }), "approvals": .array(s.approvals.map { .string($0.id) }), "settled": .object(s.settled.mapValues(JSON.string)), "notices": .array(s.notices.map { .string($0.id) }), "awake": .bool(s.chrome.awake), "phone": .bool(s.floorPhone),
      "today": .array(s.today.map { .string($0.line) }), "errands": .array(s.errands.map { .string($0.line) }), "memories": .int(s.memories), "changes": .array(s.changes.map { [.string($0.id), .bool($0.undone)] }), "switches": .array((s.controls?.switches ?? []).map { [.string($0.id), .bool($0.on)] }),
      "look": .array([s.look(ready: true, waiting: false), s.look(ready: true, waiting: true), s.look(ready: false, waiting: false)].map { .string($0.rawValue) })]
  }
  /// The number on Today is the Mac's number.
  @Test func whatWaits() {
    for x in golden["waits"].array {
      var h = HerState(); h.take(LinkEvent(seq: 1, epoch: "e", type: "snapshot", at: 0, body: ["needs": x["needs"], "approvals": .array(x["cards"].array.map { ["requestId": $0["id"], "shown": "A card", "at": $0["at"]] }), "state": [:]]))
      func say(_ d: Decision) -> JSON { ["id": .string(d.id), "at": .number(d.at), "now": .bool(d.now), "n": .int(d.needs.count), "line": d.cardId == nil ? .string(d.line) : .null] }
      let w = h.waits; #expect(JSON.array(w.decisions.map(say)) == x["decisions"]); #expect(JSON.array(w.finished.map(say)) == x["finished"])
    }
  }
  @Test func herBody() {
    let g = TIAGraph(), b = golden["body"]
    #expect(g.edges.flatMap { [$0.0, $0.1] } == b["edges"].array.compactMap(\.int)); #expect(g.cluster == b["cluster"].array.compactMap(\.int))
    let p = b["pos"].array.compactMap(\.double); #expect(p.count == 720); for (i, v) in g.pos.enumerated() { for k in 0..<3 { #expect(abs(v[k] - p[i * 3 + k]) < 0.011) } }
  }
}
