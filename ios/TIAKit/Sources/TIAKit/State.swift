import Foundation

// What this phone knows of her, made from TIA Link's events: one pure step per event, by the web app's rules (src/pocket/state.ts). StateTests runs both over the same events.
// Nothing of it is kept on the phone: it is gone when the app closes, and Home gives it again.

public struct Turn: Identifiable, Equatable, Sendable {
  public var id: String, mine: Bool, text: String, at: Double, home = false
  public var responseId: String?, from: String?, done = false, cancelled = false, label: String?, spentUsd: Double?, thought: String?
  /// this phone's message, by the name Home gave it
  public var asked: String?
}
public struct Sending: Identifiable, Equatable, Sendable { public enum State: String, Sendable { case sending, sent, failed }; public var id: String, text: String, at: Double, state: State, asked: String?, why: String? }
public struct Picture: Identifiable, Equatable, Sendable { public var id: String, thumb: String?, ratio: Double, seconds: Double? }
public struct SeatSay: Identifiable, Equatable, Sendable { public var id: Int { turnIndex }; public var turnIndex: Int, speaker: String, label: String?, model: String?, text: String, status: String?, line: String?, spentUsd: Double? }
/// Something made or asked here, by the id it was sent with. `lost`: Home started again meanwhile, so nobody will say how it ended.
public struct Work: Identifiable, Equatable, Sendable {
  public var id: String, text = "", done = false, ok = false, asking = false, unsure = false, stopped = false, lost = false
  public var line: String?, note: String?, label: String?, percent: Double?, spentUsd: Double?, priced = false, pictures: [Picture] = [], conversation: String?, turns: [SeatSay] = []
  public init(id: String) { self.id = id }
}
public struct Need: Identifiable, Equatable, Sendable { public var id: String, kind: String, now: Bool, line: String, at: Double, says: String?, target = "", about: String? }
/// One thing that waits for him, by the rule Today on the Mac counts with (src/utils/tai/standing/todayTruth.ts): a Hub job with three reasons is one thing.
public struct Decision: Identifiable, Equatable, Sendable { public var id: String, line: String, at: Double, now: Bool, target: String, needs: [Need], cardId: String? }
public struct ApprovalCard: Identifiable, Equatable, Sendable {
  public var id: String { requestId }
  public var requestId: String, shown: String, tier: String, macOnly: Bool, at: Double, expiresAt: Double, from: String?, needId: String?, raw: JSON
  /// As v6.9 says it: the first line of what she asks.
  public var title: String { shown.split(separator: "\n").first.map { $0.trimmingCharacters(in: .whitespaces) } ?? "Something of hers" }
  public var lines: [(String, String)] { shown.split(separator: "\n").dropFirst().map { l in let p = l.trimmingCharacters(in: .whitespaces); guard let c = p.range(of: ": ") else { return (p, "") }; return (String(p[..<c.lowerBound]), String(p[c.upperBound...])) } }
  init?(_ b: JSON) {
    guard let id = b["requestId"].string, let shown = b["shown"].string else { return nil }
    requestId = id; self.shown = shown; tier = b["tier"].string ?? "unknown"; macOnly = b["macOnly"].bool ?? true; at = b["at"].double ?? 0; expiresAt = b["expiresAt"].double ?? 0; from = b["from"].string; needId = b["needId"].string; raw = b
  }
}
public struct Notice: Identifiable, Equatable, Sendable { public var id: String, text: String, at: Double, kind: String?, needId: String? }
public struct Line: Identifiable, Equatable, Sendable { public var id: String, kind: String, line: String, at: Double? }
public struct Change: Identifiable, Equatable, Sendable { public var id: String, at: Double, text: String, reason: String, undone: Bool }
public struct Brain: Identifiable, Equatable, Sendable { public var id: String, name: String, kind: String?, paid: Bool, seesTo: String?, seesReady: Bool, seesWhy: String? }
public struct Brains: Equatable, Sendable { public var chosen: Brain, yours: Bool, fixed: Bool, macName: String?, macId: String?, list: [Brain], sees: String?, seesReady: Bool, seesWhy: String? }
public struct Switch: Identifiable, Equatable, Sendable { public var id: String, label: String, on: Bool, group: String? }
public struct Controls: Equatable, Sendable { public var zeroEgress: Bool, switches: [Switch] }
public struct Review: Identifiable, Equatable, Sendable {
  public var id: String { "\(jobId)|\(artifactId)|\(revision)|\(contentHash)" }
  public var jobId: String, artifactId: String, revision: Int, contentHash: String, kind: String, title: String, line: String, passed: Int, of: Int, notes: [String], workers: [String], spentUsd: Double, spendOpen: Bool, canAccept: Bool, settled: String?, files: [String], text: String?, cut: Bool
}
public struct Chrome: Equatable, Sendable { public var awake = false, can: Set<String> = [], why: String? }

public struct HerState: Sendable {
  public var epoch: String?, seq = 0, missed = 0, device: String?, home: String?, features: Set<String> = [], upgrade: String?
  public var turns: [Turn] = [], sending: [Sending] = [], works: [String: Work] = [:], workOrder: [String] = []
  public var visual = "rest", needs: [Need] = [], approvals: [ApprovalCard] = [], settled: [String: String] = [:], notices: [Notice] = [], chrome = Chrome(), floorPhone = false
  public var today: [Line] = [], counts: [String: Int] = [:], errands: [Line] = [], sleptAt: Double?, changes: [Change] = [], memories: Int?, brains: Brains?, controls: Controls?, reviews: [Review] = [], reviewsTold = false, composer: Composer?
  public init() {}

  private static let most = 200
  private static func reply(_ b: JSON) -> String { "reply:\(b["responseId"].string ?? "")" }

  // MARK: one event
  public mutating func take(_ e: LinkEvent) {
    let had = epoch, was = seq
    step(e)
    if ["welcome", "snapshot", "upgrade"].contains(e.type) { return }
    if e.epoch == had, e.seq > was { missed += was > 0 ? e.seq - was - 1 : 0; seq = e.seq }   // a number passed over is something this phone was never told
  }
  private mutating func put(_ id: String, fresh: Turn? = nil, _ patch: (inout Turn) -> Void) {
    if let i = turns.firstIndex(where: { $0.id == id }) { patch(&turns[i]); return }
    guard var t = fresh else { return }; patch(&t); turns.append(t); if turns.count > Self.most { turns.removeFirst(turns.count - Self.most) }
  }
  /// The newest sixty are remembered; one that is not over is never forgotten.
  public mutating func work(_ id: String, _ patch: (inout Work) -> Void) {
    if works[id] == nil { works[id] = Work(id: id); workOrder.append(id) }
    patch(&works[id]!)
    if works.count > 60, let old = workOrder.first(where: { $0 != id && works[$0]?.done == true }) { forget(old) }
  }
  public mutating func forget(_ id: String) { works[id] = nil; workOrder.removeAll { $0 == id } }

  private mutating func step(_ e: LinkEvent) {
    let b = e.body
    switch e.type {
    case "make.progress": work(b["makeId"].string ?? "") { w in if let l = b["line"].string, !l.isEmpty { w.line = l }; if let p = b["percent"].double { w.percent = p } }
    case "make.done": work(b["makeId"].string ?? "") { w in w.done = true; w.ok = b["ok"].bool ?? false; w.line = b["line"].string; w.stopped = b["stopped"].bool ?? false; w.spentUsd = b["spentUsd"].double; w.priced = b.has("spentUsd"); w.pictures = b["pictures"].array.compactMap(Self.picture) }
    case "ask.delta": work(b["askId"].string ?? "") { w in
      let text = b["text"].string ?? "", replace = b["replace"].bool ?? false
      guard let at = b["turnIndex"].int, let speaker = b["speaker"].string, !speaker.isEmpty else { w.text = replace ? text : w.text + text; if let l = b["line"].string, !l.isEmpty { w.note = l }; return }
      let ended = b["ended"], i = w.turns.firstIndex { $0.turnIndex == at }
      var t = i.map { w.turns[$0] } ?? SeatSay(turnIndex: at, speaker: speaker, label: nil, model: nil, text: "", status: nil, line: nil, spentUsd: nil)
      t.label = b["label"].string; t.model = b["model"].string; t.text = replace ? text : t.text + text
      if !ended.isNull { t.status = ended["status"].string; t.line = ended["line"].string; t.spentUsd = ended["spentUsd"].double; if let l = ended["label"].string { t.label = l }; if let m = ended["model"].string { t.model = m } }
      if let i { w.turns[i] = t } else { w.turns.append(t) }
      w.line = ended.isNull ? "\(t.label ?? speaker) is answering" : nil
    }
    case "ask.done": work(b["askId"].string ?? "") { w in
      w.done = true; w.ok = b["ok"].bool ?? false; w.text = b["text"].string ?? ""; w.line = b["line"].string; w.label = b["label"].string; w.stopped = b["stopped"].bool ?? false; w.spentUsd = b["spentUsd"].double; w.priced = b.has("spentUsd"); w.conversation = b["conversation"].string
      if b.has("turns") { w.turns = b["turns"].array.enumerated().map { i, t in SeatSay(turnIndex: t["turnIndex"].int ?? i, speaker: t["speaker"].string ?? "", label: t["label"].string, model: t["model"].string, text: t["text"].string ?? "", status: t["status"].string, line: t["line"].string, spentUsd: t["spentUsd"].double) } }
    }
    case "upgrade": upgrade = b["who"].string
    case "welcome":
      let another = epoch != nil && epoch != e.epoch
      if b["resume"].string == "snapshot" || epoch != e.epoch { epoch = e.epoch; seq = e.seq }
      upgrade = nil; device = b["device"].string ?? device; home = b["home"]["version"].string; features = Set(b["features"].strings)
      if another { for id in workOrder where works[id]?.done == false && works[id]?.asking == false { works[id]!.done = true; works[id]!.ok = false; works[id]!.lost = true; works[id]!.line = "LocAI on your Mac started again before this was finished. Look there: it may be done, and it may be billed." } }
      for w in b["works"].array { reconcile(w) }
    case "snapshot":
      epoch = e.epoch; seq = e.seq
      let names = Dictionary(turns.compactMap { t in t.asked.map { (t.id, $0) } }, uniquingKeysWith: { $1 })
      turns = b["turns"].array.compactMap(Self.turn).map { var t = $0; t.asked = t.asked ?? names[t.id]; return t }
      let here = Set(turns.filter(\.mine).map { $0.text.trimmingCharacters(in: .whitespacesAndNewlines) })
      sending.removeAll { $0.state == .sent && here.contains($0.text.trimmingCharacters(in: .whitespacesAndNewlines)) }   // a message Home has in the picture has arrived
      needs = b["needs"].array.compactMap(Self.need); approvals = b["approvals"].array.compactMap(ApprovalCard.init); for a in approvals { settled[a.requestId] = nil }; notices = b["notices"].array.compactMap(Self.notice); chrome = Self.chrome(b["chrome"]); floorPhone = b["floor"]["holder"].string == "phone"
      brains = nil; controls = nil; today = []; counts = [:]; errands = []; sleptAt = nil; changes = []; memories = nil; reviews = []; reviewsTold = false
      for (k, v) in b["state"].object { part(k, v) }
    case "turn.user":
      let asked = b["asked"].string, text = b["text"].string ?? "", said = text.trimmingCharacters(in: .whitespacesAndNewlines)
      if let asked { sending.removeAll { $0.asked == asked || ($0.asked == nil && $0.state != .failed && $0.text.trimmingCharacters(in: .whitespacesAndNewlines) == said) } }
      let id = b["turnId"].string ?? ""
      put(id, fresh: Turn(id: id, mine: true, text: text, at: b["startedAt"].double ?? e.at, home: b["where"].string == "home", from: b["from"].string, done: true, asked: asked)) { $0.text = text }
    case "turn.failed": for i in sending.indices where sending[i].asked == b["asked"].string { sending[i].state = .failed; sending[i].why = b["reason"].string }
    case "response.started": let id = Self.reply(b); put(id, fresh: Turn(id: id, mine: false, text: "", at: b["startedAt"].double ?? e.at, home: b["where"].string == "home", responseId: b["responseId"].string)) { _ in }
    case "response.delta": put(Self.reply(b)) { $0.text = (b["replace"].bool == true ? "" : $0.text) + (b["text"].string ?? "") }
    case "response.thought": put(Self.reply(b)) { $0.thought = (b["replace"].bool == true ? "" : $0.thought ?? "") + (b["text"].string ?? "") }
    case "response.route": put(Self.reply(b)) { $0.label = b["label"].string }
    case "response.completed": let id = Self.reply(b); put(id, fresh: Turn(id: id, mine: false, text: "", at: e.at, responseId: b["responseId"].string)) { $0.text = b["text"].string ?? ""; $0.done = true; if b.has("spentUsd") { $0.spentUsd = b["spentUsd"].double } }
    case "response.cancelled": put(Self.reply(b)) { $0.done = true; $0.cancelled = true; if let t = b["text"].string { $0.text = t } }
    case "needs": needs = b["needs"].array.compactMap(Self.need)
    case "needs.cleared": let ids = Set(b["ids"].strings); needs.removeAll { ids.contains($0.id) }
    case "approval.asked": if let a = ApprovalCard(b) { approvals.removeAll { $0.requestId == a.requestId }; settled[a.requestId] = nil; approvals.append(a) }
    case "approval.settled": let id = b["requestId"].string ?? ""; approvals.removeAll { $0.requestId == id }; settled[id] = b["outcome"].string ?? "gone"
    case "notice": if let n = Self.notice(b), !notices.contains(where: { $0.id == n.id }) { notices = (notices + [n]).suffix(20) }
    case "chrome.status": chrome = Self.chrome(b)
    case "floor": floorPhone = b["holder"].string == "phone"
    default: part(e.type, b)
    }
  }
  /// What Home says became of the works this phone named. One it does not know never began, or is lost to it.
  private mutating func reconcile(_ w: JSON) {
    guard let id = w["id"].string, let had = works[id], !had.done else { return }
    if w["state"].string == "running" { if had.unsure { work(id) { $0.unsure = false; $0.line = nil } }; return }
    if w["state"].string == "ended", let type = w["type"].string, w.has("body") { step(LinkEvent(seq: 0, epoch: "", type: type, at: 0, body: w["body"])); return }
    work(id) { $0.done = true; $0.ok = false; $0.lost = true; $0.line = had.unsure ? "It did not reach your Mac. Nothing was sent." : "Your Mac lost sight of this one. Look there: it may be done, and it may be billed." }
  }
  /// The parts of the picture her mind says as states, from a snapshot or one at a time.
  private mutating func part(_ type: String, _ b: JSON) {
    switch type {
    case "visual": visual = b["state"].string ?? visual
    case "today": today = b["items"].array.compactMap(Self.line); counts = b["counts"].object.compactMapValues(\.int)
    case "errand": errands = b["errands"].array.compactMap { x in x["id"].string.map { Line(id: $0, kind: x["state"].string ?? "", line: x["line"].string ?? "", at: nil) } }
    case "sleep": sleptAt = b["at"].double; changes = b["changes"].array.compactMap { c in c["id"].string.map { Change(id: $0, at: c["at"].double ?? 0, text: c["text"].string ?? "", reason: c["reason"].string ?? "", undone: c["undoneAt"].double != nil) } }
    case "memory": memories = b["count"].int
    case "brains":
      func one(_ x: JSON) -> Brain { Brain(id: x["id"].string ?? "", name: x["name"].string ?? "", kind: x["kind"].string, paid: x["paid"].bool ?? false, seesTo: x["sees"]["to"].string, seesReady: x["sees"]["ready"].bool ?? false, seesWhy: x["sees"]["why"].string) }
      brains = Brains(chosen: one(b["chosen"]), yours: b["chosen"]["yours"].bool ?? false, fixed: b["fixed"].bool ?? false, macName: b["mac"]["name"].string, macId: b["mac"]["id"].string, list: b["list"].array.map(one), sees: b["sees"]["to"].string, seesReady: b["sees"]["ready"].bool ?? false, seesWhy: b["sees"]["why"].string)
    case "controls": controls = Controls(zeroEgress: b["zeroEgress"].bool ?? false, switches: b["switches"].array.compactMap { s in s["id"].string.map { Switch(id: $0, label: s["label"].string ?? $0, on: s["on"].bool ?? false, group: s["group"].string) } })
    case "composer": composer = Composer(b)
    case "review": reviewsTold = true; reviews = b["cards"].array.compactMap(Self.review)
    default: break
    }
  }

  // MARK: reading one thing
  static func turn(_ t: JSON) -> Turn? { t["id"].string.map { Turn(id: $0, mine: t["role"].string == "user", text: t["text"].string ?? "", at: t["at"].double ?? 0, home: t["where"].string == "home", responseId: t["responseId"].string, from: t["from"].string, done: t["done"].bool ?? false, cancelled: t["cancelled"].bool ?? false, label: t["label"].string, spentUsd: t["spentUsd"].double) } }
  static func need(_ n: JSON) -> Need? { n["id"].string.map { Need(id: $0, kind: n["kind"].string ?? "", now: n["urgency"].string == "now", line: n["line"].string ?? "", at: n["at"].double ?? 0, says: n["says"].string, target: n["target"]["id"].string ?? "", about: n["about"].string) } }
  static func notice(_ n: JSON) -> Notice? { n["id"].string.map { Notice(id: $0, text: n["text"].string ?? "", at: n["at"].double ?? 0, kind: n["kind"].string, needId: n["needId"].string) } }
  static func line(_ x: JSON) -> Line? { x["id"].string.map { Line(id: $0, kind: x["kind"].string ?? "", line: x["line"].string ?? "", at: x["at"].double) } }
  static func chrome(_ c: JSON) -> Chrome { Chrome(awake: c["awake"].bool ?? false, can: Set(c["capabilities"].strings), why: c["why"].string) }
  public static func picture(_ p: JSON) -> Picture? { p["id"].string.map { Picture(id: $0, thumb: p["thumb"].string, ratio: p["ratio"].double ?? 1, seconds: p["seconds"].double) } }
  static func review(_ c: JSON) -> Review? {
    guard let job = c["jobId"].string, let art = c["artifactId"].string, let hash = c["contentHash"].string else { return nil }
    let body = c["body"], files = body["files"].array.compactMap { $0.string ?? $0["name"].string }
    return Review(jobId: job, artifactId: art, revision: c["revision"].int ?? 0, contentHash: hash, kind: c["kind"].string ?? "", title: c["title"].string ?? "Result", line: c["line"].string ?? "", passed: c["checks"]["passed"].int ?? 0, of: c["checks"]["of"].int ?? 0, notes: c["checks"]["notes"].strings,
      workers: c["workers"].array.map { [$0["role"].string, $0["model"].string].compactMap { $0 }.joined(separator: " · ") }, spentUsd: c["spentUsd"].double ?? 0, spendOpen: c["spendOpen"].bool ?? false, canAccept: c["actions"].strings.contains("accept"), settled: c["settled"].string, files: files, text: body["text"].string, cut: body["cut"].bool ?? false)
  }

  // MARK: what the screens ask of it
  /// Everything that waits for him, each thing once, and the Hub's jobs that ended with nothing to judge: news, in no number.
  public var waits: (decisions: [Decision], finished: [Decision]) {
    let here = Set(approvals.map { "approval:\($0.requestId)" }); var order: [String] = [], groups: [String: [Need]] = [:], finished: [Decision] = []
    var out = approvals.map { Decision(id: "card:\($0.requestId)", line: $0.shown.split(separator: "\n").first.map(String.init) ?? "TIA waits for your yes.", at: $0.at, now: true, target: $0.requestId, needs: [], cardId: $0.requestId) }
    func key(_ n: Need) -> String { n.kind.hasPrefix("hub-") ? "hub:\(n.target)" : n.about ?? n.id }
    func one(_ l: [Need]) -> Decision {
      let f = l[0], more = l.dropFirst().compactMap(\.says).filter { !$0.isEmpty && $0 != f.says }
      let line = more.isEmpty ? f.line : "\(([f.line.hasSuffix(".") ? String(f.line.dropLast()) : f.line] + more.dropLast()).joined(separator: ", ")) and \(more.last!)."
      return Decision(id: key(f), line: line, at: l.map(\.at).min()!, now: l.contains(where: \.now), target: f.target, needs: l, cardId: nil)
    }
    for n in needs {
      if n.kind == "approval" { if !here.contains(n.id) { out.append(one([n])) }; continue }
      if n.kind == "hub-finished", n.id.hasSuffix(":finished") { finished.append(one([n])); continue }
      let k = key(n); if groups[k] == nil { order.append(k) }; groups[k, default: []].append(n)
    }
    out += order.map { one(groups[$0]!) }; return (out, finished.filter { groups[$0.id] == nil })
  }
  /// The reply she is writing now, if any.
  public var liveReply: Turn? { guard let t = turns.last(where: { !$0.mine }), !t.done else { return nil }; return t }
  /// Whether this phone is to be told a result is acceptable here: never code, and never an answer that is not all there (Ty, 26 December).
  public static func mayAccept(_ r: Review) -> Bool { r.canAccept && r.settled == nil && r.kind != "code" && !r.cut }
  public func look(ready: Bool, waiting: Bool) -> Look {
    guard ready else { return .alone }
    if visual == "listening" || visual == "transcribing" { return floorPhone ? .listening : .rest }   // the Mac's own microphone is not this phone's news
    if ["deciding", "connecting", "recovering", "responding", "processing"].contains(visual) || liveReply != nil { return liveReply?.text.isEmpty == false ? .speaking : .processing }
    if visual == "interrupted" { return .interrupted }
    return waiting ? .needs : .rest
  }
}
