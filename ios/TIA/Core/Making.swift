import SwiftUI
import TIAKit

struct Source: Identifiable, Equatable { enum Kind: Equatable { case phone(ReadyPicture), gallery(String), made(JSON) }; var id = UUID().uuidString; var kind: Kind; var small: UIImage?; var thumb: String? }
/// One composer for everything LocAI makes or asks: who, which model, how, and what it may cost. The list, the prices and the rules are the Mac's.
@MainActor @Observable final class Making {
  enum Pick: Equatable { case maker(Maker), chat(ChatModel) }
  @ObservationIgnored weak var app: App!
  var text = ""; var sources: [Source] = []; var values: [String: Values] = [:]
  private(set) var provider: String?; private(set) var picked: [String: String] = [:]   // provider → "make:model" or "chat:model"
  /// The others at the table, by provider. Empty: he asks one.
  var seats: [String] = []; var preset: String?; var rounds = 1
  private(set) var order: [String] = []; private(set) var asked: [String: (text: String, who: String, made: Bool)] = [:]; private(set) var keys: [String: String] = [:]; private(set) var sending = false; var why: String?
  private var c: Composer? { app.her.composer }

  struct Who: Identifiable, Equatable { var id: String, name: String }
  var providers: [Who] { guard let c else { return [] }; var seen = Set<String>(), out: [Who] = []; for (p, n) in c.chats.map({ ($0.provider, $0.providerName) }) + c.makers.map({ ($0.provider, $0.providerName) }) where seen.insert(p).inserted { out.append(Who(id: p, name: shortName(p, n))) }; return out }
  var at: String? { provider.flatMap { p in providers.contains { $0.id == p } ? p : nil } ?? providers.first?.id }
  func chats(_ p: String) -> [ChatModel] { c?.chats.filter { $0.provider == p } ?? [] }
  func makers(_ p: String, video: Bool) -> [Maker] { c?.makers.filter { $0.provider == p && $0.video == video } ?? [] }
  var pick: Pick? {
    get {
      guard let c, let p = at else { return nil }
      if let s = picked[p] { let m = String(s.dropFirst(5)); if s.hasPrefix("make:"), let x = c.maker(p, m) { return .maker(x) }; if s.hasPrefix("chat:"), let x = c.chat(p, m) { return .chat(x) } }
      return c.start(p).map(Pick.chat) ?? c.makers.first { $0.provider == p }.map(Pick.maker)
    }
    set { switch newValue { case .maker(let m): picked[m.provider] = "make:\(m.model)"; seats = []; case .chat(let m): picked[m.provider] = "chat:\(m.model)"; case nil: break }; trim(); remember() }
  }
  /// Another one in front. At a table nobody leaves it by that.
  func turn(to p: String) { if !seats.isEmpty, let was = at, was != p { seats.removeAll { $0 == p }; if !seats.contains(was) { seats.append(was) } }; provider = p; trim(); remember() }
  /// A picture that this one cannot start from does not go along unseen.
  private func trim() { guard sources.count > sourcesMax else { return }; let n = sources.count - sourcesMax; sources.removeLast(n); why = "\(n == 1 ? "A picture was" : "\(n) pictures were") left out: this one takes \(sourcesMax == 0 ? "none" : "at most \(sourcesMax)")." }
  /// Who he picked last, for the next time. Only names, never words.
  private func remember() { UserDefaults.standard.set(picked.merging(["": provider ?? ""]) { $1 }, forKey: "make") }
  init() { if var d = UserDefaults.standard.dictionary(forKey: "make") as? [String: String] { let p = d.removeValue(forKey: ""); provider = p?.isEmpty == false ? p : nil; picked = d } }
  /// One conversation for each he asks, and one for each table: an answer never lands under another's.
  private var key: String { table ? "table:" + seated.map(\.provider).joined(separator: ",") : at ?? "" }
  private var line: [String] { order.filter { keys[$0] == key } }
  private var conversation: String? { line.last { app.her.works[$0]?.conversation != nil }.flatMap { app.her.works[$0]?.conversation } }
  private var running: Bool { line.contains { app.her.works[$0]?.done == false && asked[$0]?.made == false } }
  var table: Bool { !seats.isEmpty && { if case .chat = pick { return true }; return false }() }
  var canTable: Bool { app.her.features.contains("table") && (c?.seats.count ?? 0) > 1 }
  /// The table in the order LocAI sits it.
  var seated: [Seated] {
    guard let c, let p = at else { return [] }; let all = Set(seats + [p])
    return c.seats.filter { all.contains($0.provider) }.map { s in
      let m: ChatModel = { if let k = picked[s.provider], k.hasPrefix("chat:"), let x = s.models.first(where: { $0.model == String(k.dropFirst(5)) }) { return x }; return c.seatStart(s) }()
      return Seated(provider: s.provider, model: m, values: m.fit(values[m.id] ?? [:]))
    }
  }
  var fitted: Values { switch pick { case .maker(let m): m.fit(values["make:\(m.id)"] ?? [:], sources: sources.count); case .chat(let m): m.fit(values[m.id] ?? [:]); case nil: [:] } }
  func set(_ k: String, _ v: JSON) { let f = fitted; switch pick { case .maker(let m): values["make:\(m.id)"] = f.merging([k: v]) { $1 }; case .chat(let m): values[m.id] = f.merging([k: v]) { $1 }; case nil: break } }
  var controls: [Control] { switch pick { case .maker(let m): m.shown(fitted, sources: sources.count); case .chat(let m): m.controls; case nil: [] } }
  var sourcesMax: Int { if case .maker(let m) = pick { return m.sourcesMax }; return 0 }
  /// What this send would cost, by the Mac's own prices. Nil: LocAI has none for it.
  var estimate: Double? {
    if table { let q = quoteTable(seated, rounds: rounds, chars: text.count + before); return q.unpriced.isEmpty ? q.usd : nil }
    switch pick { case .maker(let m): return m.quote(fitted, sources: sources.count); case .chat(let m): return m.quote(fitted, chars: text.count + before); case nil: return nil }
  }
  private var before: Int { conversation == nil ? 0 : line.reduce(0) { n, i in n + (asked[i]?.text.count ?? 0) + (app.her.works[i].map { w in max(w.text.count, w.turns.reduce(0) { $0 + $1.text.count }) } ?? 0) } }
  /// Beside its name in the list: what one plain send of it is about.
  func price(_ p: Pick) -> String { let n: Double? = switch p { case .maker(let m): m.quote(m.fit([:], sources: 0), sources: 0); case .chat(let m): m.quote(m.fit([:]), chars: 200) }; return n.map { "about \(usd($0))" } ?? "no price beforehand" }
  var held: Held { withinLimits(estimate, Limits(hardStop: app.hardStop, unknownOk: false, day: app.spend)) }
  func anew() { order = []; keys = [:]; why = nil }
  func clear() { anew(); asked = [:]; text = ""; sources = []; provider = nil; picked = [:]; remember(); values = [:]; seats = [] }

  func add(_ d: Data) async { guard sources.count < sourcesMax else { return }; guard let p = await Pictures.ready(d) else { why = "That is not a picture this phone can read."; return }; sources.append(Source(kind: .phone(p), small: await Pictures.shown(p.data, longest: 300))) }

  func take(_ p: ReadyPicture, small: UIImage?) { guard sources.count < sourcesMax else { return }; sources.append(Source(kind: .phone(p), small: small)) }

  func send(unknownOk: Bool = false) {
    let t = text.trimmingCharacters(in: .whitespacesAndNewlines); guard !sending, let c, let h = app.home, let pick, !t.isEmpty else { return }; why = nil
    if case .no(let by, let r) = withinLimits(estimate, Limits(hardStop: app.hardStop, unknownOk: unknownOk, day: app.spend)) { why = by == "no-price" ? "LocAI has no price for this before it is made." : r; return }
    if case .maker(let m) = pick, m.needsSource, sources.isEmpty { why = "\(m.label) starts from a picture. Add one first."; return }
    if case .maker(let m) = pick, let most = m.promptMax, t.utf16.count > most { why = "\(m.label) takes at most \(most) letters."; return }
    if case .chat = pick, running { why = "The last answer is still coming. Wait for it, or stop it."; return }
    sending = true; let mine = key, talk = conversation, given = sources, vals = fitted, id = newIntentId(), seats = seated, isTable = table
    Task {
      defer { sending = false }
      var base: [String: JSON] = [:]; if let s = app.hardStop { base["hardStopUsd"] = .number(s) }; if unknownOk { base["unknownOk"] = true }
      var type = "ask", body: JSON, who: String
      switch pick {
      case .maker(let m):
        var list: [JSON] = []
        for s in given { switch s.kind { case .gallery(let g): list.append(["gallery": .string(g)]); case .made(let j): list.append(["gallerySource": j]); case .phone(let p): switch await h.give(p, for: "composer") { case .ok(let pic, _): if let pic { list.append(["picture": .string(pic)]) }; case .no(_, let r): why = r; return } } }
        type = "make"; who = m.label; body = ["contract": .string(c.hash), "request": .object(base.merging(["provider": .string(m.provider), "model": .string(m.model), "prompt": .string(t), "values": .object(vals), "sources": .array(list)]) { $1 })]
      case .chat(let m):
        if let k = talk { base["conversation"] = .string(k) }
        if isTable {
          who = seats.map { shortName($0.provider, $0.model.providerName) }.joined(separator: ", ")
          let r: [String: JSON] = ["text": .string(t), "preset": .string(preset ?? c.startPreset), "rounds": .int(rounds), "hard": .bool(app.hardStop != nil), "target": .number(app.hardStop ?? c.tableTarget), "seats": .array(seats.map { ["provider": .string($0.provider), "model": .string($0.model.model), "values": .object($0.values)] })]
          body = ["surface": "roundtable", "contract": .string(c.hash), "request": .object(base.merging(r) { $1 })]
        } else { who = m.label; body = ["surface": "interact", "contract": .string(c.hash), "request": .object(base.merging(["provider": .string(m.provider), "model": .string(m.model), "text": .string(t), "values": .object(vals)]) { $1 })] }
      }
      asked[id] = (t, who, type == "make"); keys[id] = mine; order.append(id); text = ""; app.body.ripple()
      let a = await h.begin(type, body, id: id)
      if !a.ok, app.her.works[id] == nil { order.removeAll { $0 == id }; asked[id] = nil; if text.isEmpty { text = t }; why = a.code == "stale" ? "LocAI’s list of models has changed. Look once more, then send." : a.reason ?? "Your Mac did not take it." }
    }
  }
  /// One of the Gallery's, back in the composer as it was made.
  func redo(_ r: JSON, why said: String? = nil) {
    guard let c else { return }; let given = r["sources"].array.map { Source(kind: $0.has("gallerySource") ? .made($0["gallerySource"]) : .gallery($0["gallery"].string ?? ""), thumb: $0["thumb"].string) }; seats = []
    if let p = r["provider"].string, let model = r["model"].string, let m = c.maker(p, model) { provider = p; picked[p] = "make:\(model)"; values["make:\(m.id)"] = m.fit(r["values"].object, sources: given.count) }
    else { choose(video: r["video"].bool ?? false, sources: given.count) }   // what made it is gone: his words and pictures are kept, and he picks who
    sources = given; text = r["prompt"].string ?? ""; trim(); why = said ?? r["note"].string ?? why; app.sheet = nil; app.place = .make
  }
  /// One that can do it: whoever is in front, if they can, else the first that LocAI lists.
  private func choose(video: Bool, sources n: Int) {
    guard let c else { return }; if case .maker(let m) = pick, m.video == video, m.sourcesMax >= n { return }
    let can = c.makers.filter { $0.video == video && $0.sourcesMax >= n && (n > 0 || !$0.needsSource) }; if let m = can.first(where: { $0.provider == at }) ?? can.first { provider = m.provider; picked[m.provider] = "make:\(m.model)" }
  }
  /// "Make it move" and "Change it": the picture he looks at is where the next one starts.
  func from(_ s: Shot, moving: Bool) { choose(video: moving, sources: 1); seats = []; sources = [Source(kind: .gallery(s.id), thumb: s.thumb)]; text = ""; why = sourcesMax == 0 ? "None of the models here starts from a picture." : nil; trim(); app.sheet = nil; app.place = .make }
}

/// The Gallery's days, and as many small pictures as he has looked at.
@MainActor @Observable final class Wall {
  @ObservationIgnored weak var app: App!
  struct Day: Identifiable, Equatable { var id: String, shots: [Shot] }
  enum At: Equatable { case none, looking, here, locked(String, pin: Bool), failed(String) }
  private(set) var days: [Day] = []; private(set) var at = At.none; private(set) var total = 0; private(set) var found: [Shot]?; private(set) var shuffled: [Shot]?; private(set) var thumbs: [String: Shot] = [:]; var why: String?
  @ObservationIgnored private var want: [String] = []; @ObservationIgnored private var asking = false; @ObservationIgnored private var tried = Set<String>()
  func clear() { days = []; at = .none; thumbs = [:]; found = nil; shuffled = nil; tried = []; want = [] }
  private func fail(_ a: Ack) { let y = a.reason ?? "Your Mac did not answer."; if a.code == "locked" { clear(); at = .locked(y, pin: a.result["pin"].bool != false) } else if days.isEmpty { at = .failed(y) } else { app.say(toast: y) } }
  func load() async {
    guard let h = app.home, app.ready else { return }; if days.isEmpty, at != .here { at = .looking }
    let a = await h.send("gallery.days"); guard a.ok else { return fail(a) }
    days = a.result["days"].array.map { d in Day(id: d["day"].string ?? "", shots: d["items"].array.compactMap { x in x.array.first?.string.map { Shot(id: $0, ratio: x.array.count > 1 ? x.array[1].double ?? 1 : 1, seconds: x.array.count > 2 ? x.array[2].double : nil) } }) }; total = a.result["total"].int ?? 0; at = .here
  }
  /// Asked for in handfuls, as they come into sight.
  func see(_ id: String) { guard thumbs[id] == nil, tried.insert(id).inserted else { return }; want.append(id); guard !asking else { return }; asking = true; Task { try? await Task.sleep(for: .milliseconds(40)); while !want.isEmpty { await some() }; asking = false } }
  private func some() async {
    let ids = Array(want.suffix(24)); want.removeLast(ids.count); guard let h = app.home else { want = []; return }
    let a = await h.send("gallery.thumbs", ["ids": .array(ids.map(JSON.string))]); guard a.ok else { tried.subtract(ids); want = []; return fail(a) }
    for x in a.result["items"].array { if let id = x["id"].string { thumbs[id] = Shot(id: id, ratio: x["ratio"].double ?? 1, seconds: x["seconds"].double, at: x["at"].double ?? 0, prompt: x["prompt"].string, label: x["label"].string, thumb: x["thumb"].string) } }
  }
  func randomize() { found = nil; shuffled = days.flatMap(\.shots).shuffled() }
  func plain() { found = nil; shuffled = nil }
  func find(_ q: String) async { guard let h = app.home else { return }; let a = await h.send("gallery.find", ["query": .string(cut(q, 400))]); guard a.ok else { return fail(a) }; let all = Dictionary(days.flatMap(\.shots).map { ($0.id, $0) }, uniquingKeysWith: { $1 }); shuffled = nil; found = a.result["ids"].strings.map { all[$0] ?? Shot(id: $0, ratio: 1) } }
  func unlock(_ pin: String) async { guard let h = app.home else { return }; let a = await h.send("gallery.unlock", ["pin": .string(pin)]); if a.ok { why = nil; await load() } else if a.result["pin"].bool == false { fail(a) } else { why = a.reason ?? "That did not open it." } }
}
