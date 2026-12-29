import Foundation

// What can be made and asked now, read from the Mac's own record (src/utils/tai/link/composerContract.ts). The phone holds no list of models, controls or prices: a model added to
// LocAI is here the same minute. The arithmetic is LocAI's (composerMath.ts, offer.ts), and GoldenTests runs both over the same values.

public typealias Values = [String: JSON]

public struct Option: Equatable, Sendable, Identifiable { public var id: String { value.canonical }; public var value: JSON, label: String?, blurb: String? }
public struct Control: Equatable, Sendable, Identifiable {
  public enum Kind: String, Sendable { case shape, pick, range, `switch`, many, text }
  public var id: String, label: String, kind: Kind, options: [Option] = [], start: JSON, min = 0.0, max = 0.0, step = 1.0, unit: String? = nil, none: String? = nil, note: String? = nil, hold: String? = nil
  var only: String? = nil, holds: [JSON] = []
}
public struct Quote: Equatable, Sendable { var per: String, by: [String], rates: [String: Double], withSource: [String: Double]?, perSource: Double }
public struct Maker: Equatable, Sendable, Identifiable {
  public var id: String { "\(provider):\(model)" }
  public var provider: String, providerName: String, model: String, label: String, video: Bool, controls: [Control], sourcesMax: Int, needsSource: Bool, quote: Quote?, promptMax: Int?
}
public struct Price: Equatable, Sendable { public var input: Double, output: Double }
public struct ChatModel: Equatable, Sendable, Identifiable {
  public var id: String { "\(provider):\(model)" }
  public var provider: String, providerName: String, model: String, label: String, levels: [String], startLevel: String, canStopThinking: Bool, freeTemperature: Bool, price: Price?, fastName: String?, fastTimes: Double, fastPreview: Bool, tools: [Option]
}
public struct SeatOffer: Equatable, Sendable, Identifiable { public var id: String { provider }; public var provider: String, seat: String, label: String, models: [ChatModel] }
public struct Preset: Equatable, Sendable, Identifiable { public var id: String, name: String, blurb: String }

public struct Composer: Equatable, Sendable {
  public var hash: String, makers: [Maker], chats: [ChatModel], starts: [String: String], seats: [SeatOffer], presets: [Preset], startPreset: String, rounds: ClosedRange<Int>, tableTarget: Double, hardStop: Double, hardStopRange: ClosedRange<Double>

  init?(_ c: JSON) {
    guard let h = c["contract"].string else { return nil }
    hash = h
    makers = c["generate"]["models"].array.compactMap(Self.maker)   // without controls it is made on its own page at the Mac
    chats = c["interact"]["models"].array.compactMap(Self.chat); starts = c["interact"]["starts"].object.compactMapValues(\.string)
    let r = c["roundtable"]
    seats = r["seats"].array.compactMap { s in s["provider"].string.map { SeatOffer(provider: $0, seat: s["seat"].string ?? $0, label: s["label"].string ?? $0, models: s["models"].array.compactMap(Self.chat)) } }.filter { !$0.models.isEmpty }
    // A way to behave that needs a Producer or files is run at the Mac.
    presets = r["presets"].array.filter { $0["needs"]["producer"].bool != true && $0["needs"]["files"].bool != true }.compactMap { p in p["id"].string.map { Preset(id: $0, name: p["name"].string ?? $0, blurb: p["blurb"].string ?? "") } }
    startPreset = r["startPreset"].string ?? ""; let lo = r["room"]["rounds"]["min"].int ?? 1; rounds = lo...max(lo, r["room"]["rounds"]["max"].int ?? 1); tableTarget = r["room"]["spendCeilingUsd"].double ?? 1
    let l = c["limits"]["hardStopUsd"], a = l["min"].double ?? 0.05; hardStop = l["start"].double ?? 1; hardStopRange = a...max(a, l["max"].double ?? 5)
  }
  static func control(_ c: JSON) -> Control? {
    guard let id = c["id"].string, let kind = c["kind"].string.flatMap(Control.Kind.init(rawValue:)) else { return nil }
    return Control(id: id, label: c["label"].string ?? id, kind: kind, options: c["options"].array.map { Option(value: $0["value"], label: $0["label"].string, blurb: nil) }, start: c["start"], min: c["min"].double ?? 0, max: c["max"].double ?? 0, step: c["step"].double ?? 1, unit: c["unit"].string, none: nil, note: c["note"].string, hold: c["hold"].string, only: c["only"].string, holds: c["holds"].array)
  }
  static func maker(_ m: JSON) -> Maker? {
    guard m.has("controls"), let p = m["provider"].string, let id = m["model"].string else { return nil }
    let q = m["quote"], quote = q.isNull ? nil : Quote(per: q["per"].string ?? "", by: q["by"].strings, rates: q["rates"].object.compactMapValues(\.double), withSource: q.has("withSource") ? q["withSource"].object.compactMapValues(\.double) : nil, perSource: q["perSource"].double ?? 0)
    return Maker(provider: p, providerName: m["providerName"].string ?? p, model: id, label: m["label"].string ?? id, video: m["kinds"].strings.contains("video"), controls: m["controls"].array.compactMap(control), sourcesMax: m["sources"]["max"].int ?? 0, needsSource: m["sources"]["needs"].bool ?? false, quote: quote, promptMax: m["promptMax"].int)
  }
  static func chat(_ m: JSON) -> ChatModel? {
    guard let p = m["provider"].string, let id = m["model"].string else { return nil }
    let f = m["fast"], price = m["price"]
    return ChatModel(provider: p, providerName: m["providerName"].string ?? p, model: id, label: m["label"].string ?? id, levels: m["effort"]["levels"].strings, startLevel: m["effort"]["start"].string ?? "", canStopThinking: m["thinking"]["canDisable"].bool ?? false, freeTemperature: m["temperature"]["free"].bool ?? false,
      price: price.isNull ? nil : Price(input: price["input"].double ?? 0, output: price["output"].double ?? 0), fastName: f["name"].string, fastTimes: f["multiplier"].double ?? 1, fastPreview: f["preview"].bool ?? false, tools: m["tools"].array.map { Option(value: $0["id"], label: $0["label"].string, blurb: $0["blurb"].string) })
  }
  public func maker(_ provider: String, _ model: String) -> Maker? { makers.first { $0.provider == provider && $0.model == model } }
  public func chat(_ provider: String, _ model: String) -> ChatModel? { chats.first { $0.provider == provider && $0.model == model } ?? seats.lazy.flatMap(\.models).first { $0.provider == provider && $0.model == model } }
  /// The one LocAI itself begins with at a provider's.
  public func start(_ provider: String) -> ChatModel? { chats.first { $0.provider == provider && $0.model == starts[provider] } ?? chats.first { $0.provider == provider } }
  public func seatStart(_ s: SeatOffer) -> ChatModel { s.models.first { $0.model == starts[s.provider] } ?? s.models[0] }
}

// MARK: - making

/// A value as a rate's key has it: JavaScript's String().
private func word(_ v: JSON?) -> String { switch v { case .string(let s): s; case .number(let n): jsNumber(n); case .bool(let b): b ? "true" : "false"; default: "" } }
private func stepped(_ n: Double, _ c: Control) -> Double { let k = jsRound((min(c.max, max(c.min, n)) - c.min) / c.step) * c.step + c.min; return jsRound(min(c.max, k) * 1000) / 1000 }
func jsRound(_ n: Double) -> Double { (n + 0.5).rounded(.down) }

extension Maker {
  /// The controls that hold with this many pictures in the composer.
  public func controls(sources: Int) -> [Control] { controls.filter { $0.only == nil || ($0.only == "with-source") == (sources > 0) } }
  /// The options of one control as the others stand.
  public static func options(_ c: Control, _ v: Values) -> [Option] {
    guard c.kind == .shape || c.kind == .pick else { return [] }
    guard let h = c.holds.first(where: { $0["when"].object.allSatisfy { k, list in list.array.contains(v[k] ?? .null) } }) else { return c.options }
    return c.options.filter { h["options"].array.contains($0.value) }
  }
  /// The values this model takes, made whole: one it does not know goes, one it cannot take falls back to its start.
  public func fit(_ given: Values, sources: Int) -> Values {
    var out: Values = [:]; let list = controls(sources: sources)
    for c in list {
      let v = given[c.id] ?? .null
      switch c.kind {
      case .switch: out[c.id] = v.bool == nil ? c.start : v
      case .text: out[c.id] = v.string.map { .string(String(decoding: Array($0.utf16.prefix(Int(c.max))), as: UTF16.self)) } ?? c.start
      case .range: out[c.id] = v.double.map { .number(stepped($0, c)) } ?? c.start
      default: out[c.id] = c.options.contains { $0.value == v } ? v : c.start
      }
    }
    for c in list where !c.holds.isEmpty { let o = Self.options(c, out); if !o.isEmpty, !o.contains(where: { $0.value == out[c.id] }) { out[c.id] = o.contains { $0.value == c.start } ? c.start : o[0].value } }
    return out
  }
  /// Dollars for this make, or nil: LocAI has no price for it, and says so.
  public func quote(_ v: Values, sources: Int) -> Double? {
    guard let q = quote, let rate = (sources > 0 && q.withSource != nil ? q.withSource! : q.rates)[q.by.map { word(v[$0]) }.joined(separator: "|")] else { return nil }
    let n = q.per == "image" ? max(1, v["count"]?.double ?? 1) : q.per == "second" ? v["duration"]?.double ?? .nan : 1; guard n > 0 else { return nil }
    return jsRound((rate * n + q.perSource * Double(sources)) * 1e6) / 1e6
  }
  public func shown(_ v: Values, sources: Int) -> [Control] { controls(sources: sources).map { var c = $0; c.options = Self.options($0, v); return c } }
}
/// Width over height of a shape as any of the makers writes it (`16:9`, `1024x1536`, `1664*928`); nil: it decides.
public func ratio(of v: JSON?) -> Double? {
  guard let s = v?.string else { return nil }
  let p = s.split(whereSeparator: { ":xX*".contains($0) }).map { Double($0) }; guard p.count == 2, let a = p[0], let b = p[1], b > 0 else { return nil }; return a / b
}

// MARK: - asking

extension ChatModel {
  static let guessContext = 900.0, guessAnswer = 500.0
  /// A guess for the pill, never a bill. `chars`: the words asked, and those before them that go along.
  public func quote(_ v: Values, chars: Int) -> Double? {
    guard let p = price else { return nil }
    let times = v["fast"]?.bool == true && fastName != nil ? fastTimes : 1
    return ((Double(chars) / 4 + Self.guessContext) * p.input + Self.guessAnswer * p.output) * times / 1e6
  }
  public func fit(_ g: Values) -> Values {
    var out: Values = [:]
    if !levels.isEmpty { let e = g["effort"]?.string ?? ""; out["effort"] = .string(levels.contains(e) ? e : startLevel) }
    if canStopThinking { out["thinking"] = .bool(g["thinking"]?.bool != false) }
    if freeTemperature { out["temperature"] = g["temperature"]?.double.map { .number(min(2, max(0, jsRound($0 * 20) / 20))) } ?? .null }
    if fastName != nil { out["fast"] = .bool(g["fast"]?.bool == true) }
    let mine = g["tools"]?.strings ?? []; out["tools"] = .array(tools.map(\.value).filter { mine.contains($0.string ?? "") })
    return out
  }
  public var controls: [Control] {
    var out: [Control] = []
    if !levels.isEmpty { out.append(Control(id: "effort", label: provider == "anthropic" ? "Thinking effort" : provider == "gemini" ? "Thinking" : "Reasoning effort", kind: .pick, options: levels.map { Option(value: .string($0), label: $0.prefix(1).uppercased() + $0.dropFirst(), blurb: nil) }, start: .string(startLevel), note: "Thinking is billed as output.")) }
    if canStopThinking { out.append(Control(id: "thinking", label: "Extended thinking", kind: .switch, start: true)) }
    if freeTemperature { out.append(Control(id: "temperature", label: "Temperature", kind: .range, start: .null, min: 0, max: 2, step: 0.05, none: "Its own")) }
    if let n = fastName { out.append(Control(id: "fast", label: n, kind: .switch, start: false, note: "Answers sooner at \(jsNumber(fastTimes)) times the price\(fastPreview ? ". A preview" : "").")) }
    if !tools.isEmpty { out.append(Control(id: "tools", label: "Tools", kind: .many, options: tools, start: [], note: "Run by the provider. Each use is billed.")) }
    return out
  }
}
public struct Seated: Equatable, Sendable { public var provider: String, model: ChatModel, values: Values; public init(provider: String, model: ChatModel, values: Values) { self.provider = provider; self.model = model; self.values = values } }
/// What a whole table would cost: each in turn, each having read those before it. `unpriced`: whom LocAI has no price for; they are not in `usd`.
public func quoteTable(_ seats: [Seated], rounds: Int, chars: Int) -> (usd: Double, unpriced: [String]) {
  var per: [String: Double] = [:], unpriced: [String] = [], heard = 0
  for _ in 0..<rounds { for s in seats { if let n = s.model.quote(s.values, chars: chars + heard) { per[s.provider, default: 0] += n } else if !unpriced.contains(s.provider) { unpriced.append(s.provider) }; heard += 2000 } }
  return (seats.reduce(0) { $0 + (per[$1.provider] ?? 0) }, unpriced)
}

// MARK: - the limits, before anything is sent

/// JavaScript's toFixed: a tie goes up, where C's printf goes to the even digit.
func fixed(_ n: Double, _ d: Int) -> String {
  let p = pow(10.0, Double(d)), x = n * p, down = x.rounded(.down)
  if x - down == 0.5, (-x).addingProduct(n, p) == 0 { return String(format: "%.\(d)f", (down + 1) / p) }
  return String(format: "%.\(d)f", n)
}
public func usd(_ n: Double) -> String {
  if n >= 0.995 || n == 0 { return "$" + fixed(n, 2) }
  var s = fixed(n, n >= 0.1 ? 2 : 3); if s.split(separator: ".").last?.count == 3, s.hasSuffix("0") { s.removeLast() }
  return "$" + s
}
public struct Limits: Sendable { public var hardStop: Double?, unknownOk: Bool, day: Spend?; public init(hardStop: Double?, unknownOk: Bool = false, day: Spend? = nil) { self.hardStop = hardStop; self.unknownOk = unknownOk; self.day = day } }
public enum Held: Equatable, Sendable { case ok, no(by: String, reason: String) }
/// May this be sent? Asked on the phone before it leaves, and again by the Mac before it is paid for.
public func withinLimits(_ estimate: Double?, _ l: Limits) -> Held {
  if let h = l.hardStop {
    guard let e = estimate else { if l.unknownOk { return day(0, l) }; return .no(by: "no-price", reason: "LocAI has no price for this before it is made, so your Hard Stop of \(usd(h)) could not hold it. Allow it without a price, or pick another.") }
    if e > h { return .no(by: "hard-stop", reason: "This is about \(usd(e)), over your Hard Stop of \(usd(h)). Nothing was sent.") }
  }
  return day(estimate ?? 0, l)
}
private func day(_ e: Double, _ l: Limits) -> Held {
  guard let d = l.day, d.capUsd > 0, d.spentUsd + d.heldUsd + e > d.capUsd else { return .ok }
  return .no(by: "day", reason: "This iPhone has \(usd(max(0, d.capUsd - d.spentUsd - d.heldUsd))) left of its \(usd(d.capUsd)) for today. Raise the limit on your Mac, in TIA › Settings › System & Remote.")
}

// MARK: - words

extension Control {
  /// A value in few words, for its pill.
  public func words(_ v: Values) -> String {
    let x = v[id] ?? start
    switch kind {
    case .switch: return x.bool == true ? "On" : "Off"
    case .text: return x.string?.isEmpty == false ? "Set" : ""
    case .many: return x.array.isEmpty ? "None" : String(x.array.count)
    case .range: guard let n = x.double else { return none ?? "" }; var s = step < 1 ? fixed(n, 2) : jsNumber(n); if step < 1, s.hasSuffix("0") { s.removeLast() }; return s + (unit.map { " \($0)" } ?? "")
    case .shape: return x == "auto" || x == "adaptive" ? "Auto" : word(x)
    case .pick: if x.isNull { return none ?? "" }; return options.first { $0.value == x }?.label ?? word(x) + (unit == "s" ? " s" : unit ?? "")
    }
  }
}
/// A provider's name in a small place.
public func shortName(_ provider: String, _ name: String) -> String { ["alibaba": "Qwen", "zai": "GLM", "openai": "GPT", "anthropic": "Claude", "xai": "Grok"][provider] ?? name }
