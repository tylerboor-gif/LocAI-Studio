import Foundation

/// A JSON value. TIA Link says more in each version than an older app knows, so messages are read by name and what is missing is simply `null`.
public enum JSON: Equatable, Sendable {
  case null, bool(Bool), number(Double), string(String), array([JSON]), object([String: JSON])

  public subscript(_ key: String) -> JSON { if case .object(let o) = self { return o[key] ?? .null }; return .null }
  public func has(_ key: String) -> Bool { if case .object(let o) = self { return o[key] != nil }; return false }
  public var string: String? { if case .string(let s) = self { return s }; return nil }
  public var double: Double? { if case .number(let n) = self { return n }; return nil }
  public var int: Int? { if case .number(let n) = self, n.rounded() == n, abs(n) < 9.1e15 { return Int(n) }; return nil }
  public var bool: Bool? { if case .bool(let b) = self { return b }; return nil }
  public var array: [JSON] { if case .array(let a) = self { return a }; return [] }
  public var object: [String: JSON] { if case .object(let o) = self { return o }; return [:] }
  public var strings: [String] { array.compactMap(\.string) }
  public var isNull: Bool { self == .null }
}
extension JSON: ExpressibleByStringLiteral, ExpressibleByBooleanLiteral, ExpressibleByIntegerLiteral, ExpressibleByFloatLiteral, ExpressibleByArrayLiteral, ExpressibleByDictionaryLiteral, ExpressibleByNilLiteral {
  public init(stringLiteral v: String) { self = .string(v) }
  public init(booleanLiteral v: Bool) { self = .bool(v) }
  public init(integerLiteral v: Int) { self = .number(Double(v)) }
  public init(floatLiteral v: Double) { self = .number(v) }
  public init(arrayLiteral v: JSON...) { self = .array(v) }
  public init(dictionaryLiteral v: (String, JSON)...) { self = .object(Dictionary(v, uniquingKeysWith: { $1 })) }
  public init(nilLiteral: ()) { self = .null }
  public static func text(_ s: String?) -> JSON { s.map(JSON.string) ?? .null }
  public static func int(_ n: Int?) -> JSON { n.map { .number(Double($0)) } ?? .null }
}

// MARK: - Reading

public struct JSONError: Error { public let at: Int }
extension JSON {
  public init(_ text: String) throws { try self.init(bytes: Array(text.utf8)) }
  public init(data: Data) throws { try self.init(bytes: [UInt8](data)) }
  public init(bytes: [UInt8]) throws {
    var r = Reader(b: bytes); r.space(); let v = try r.value(0); r.space()
    guard r.i == bytes.count else { throw JSONError(at: r.i) }
    self = v
  }
  /// One pass over the bytes. A composer contract is several hundred KB, and Foundation's own decoder takes many times as long to give a loose value.
  private struct Reader {
    let b: [UInt8]; var i = 0
    mutating func space() { while i < b.count, b[i] == 32 || b[i] == 10 || b[i] == 13 || b[i] == 9 { i += 1 } }
    func bad() -> JSONError { JSONError(at: i) }
    mutating func word(_ w: StaticString, _ v: JSON) throws -> JSON {
      let n = w.utf8CodeUnitCount; guard i + n <= b.count else { throw bad() }
      for k in 0..<n where b[i + k] != w.utf8Start[k] { throw bad() }
      i += n; return v
    }
    mutating func value(_ depth: Int) throws -> JSON {
      guard i < b.count, depth < 200 else { throw bad() }
      switch b[i] {
      case UInt8(ascii: "{"):
        i += 1; var o: [String: JSON] = [:]; space(); if i < b.count, b[i] == UInt8(ascii: "}") { i += 1; return .object(o) }
        while true {
          space(); let k = try text(); space(); guard i < b.count, b[i] == UInt8(ascii: ":") else { throw bad() }; i += 1; space()
          o[k] = try value(depth + 1); space(); guard i < b.count else { throw bad() }
          if b[i] == UInt8(ascii: ",") { i += 1; continue }; if b[i] == UInt8(ascii: "}") { i += 1; return .object(o) }; throw bad()
        }
      case UInt8(ascii: "["):
        i += 1; var a: [JSON] = []; space(); if i < b.count, b[i] == UInt8(ascii: "]") { i += 1; return .array(a) }
        while true {
          space(); a.append(try value(depth + 1)); space(); guard i < b.count else { throw bad() }
          if b[i] == UInt8(ascii: ",") { i += 1; continue }; if b[i] == UInt8(ascii: "]") { i += 1; return .array(a) }; throw bad()
        }
      case UInt8(ascii: "\""): return .string(try text())
      case UInt8(ascii: "t"): return try word("true", .bool(true))
      case UInt8(ascii: "f"): return try word("false", .bool(false))
      case UInt8(ascii: "n"): return try word("null", .null)
      default:
        let from = i; var plain = true, n = 0, minus = false
        if b[i] == UInt8(ascii: "-") { minus = true; i += 1 }
        while i < b.count {
          let c = b[i]
          if c >= 48, c <= 57 { if i - from < 16 { n = n * 10 + Int(c - 48) } else { plain = false }; i += 1 }
          else if c == UInt8(ascii: ".") || c == UInt8(ascii: "e") || c == UInt8(ascii: "E") || c == UInt8(ascii: "+") || c == UInt8(ascii: "-") { plain = false; i += 1 } else { break }
        }
        guard i > from + (minus ? 1 : 0) else { throw bad() }
        if plain { return .number(Double(minus ? -n : n)) }
        guard let d = Double(String(decoding: b[from..<i], as: UTF8.self)), d.isFinite else { throw bad() }
        return .number(d)
      }
    }
    mutating func hex() throws -> UInt32 {
      guard i + 4 <= b.count, let v = UInt32(String(decoding: b[i..<i + 4], as: UTF8.self), radix: 16) else { throw bad() }
      i += 4; return v
    }
    mutating func text() throws -> String {
      guard i < b.count, b[i] == UInt8(ascii: "\"") else { throw bad() }
      i += 1; var from = i, out = ""
      while i < b.count {
        let c = b[i]
        if c == UInt8(ascii: "\"") { out += String(decoding: b[from..<i], as: UTF8.self); i += 1; return out }
        if c < 0x20 { throw bad() }
        guard c == UInt8(ascii: "\\") else { i += 1; continue }
        out += String(decoding: b[from..<i], as: UTF8.self); i += 1; guard i < b.count else { throw bad() }
        let e = b[i]; i += 1
        switch e {
        case UInt8(ascii: "n"): out += "\n"
        case UInt8(ascii: "t"): out += "\t"
        case UInt8(ascii: "r"): out += "\r"
        case UInt8(ascii: "b"): out += "\u{8}"
        case UInt8(ascii: "f"): out += "\u{c}"
        case UInt8(ascii: "u"):
          var v = try hex()
          if v >= 0xD800, v < 0xDC00, i + 6 <= b.count, b[i] == UInt8(ascii: "\\"), b[i + 1] == UInt8(ascii: "u") {
            let back = i; i += 2; let low = try hex()
            if low >= 0xDC00, low < 0xE000 { v = 0x10000 + (v - 0xD800) << 10 + (low - 0xDC00) } else { i = back }
          }
          out.unicodeScalars.append(Unicode.Scalar(v) ?? "\u{FFFD}")   // half a pair is not text: a signature over it would not match, which is the safe way to be wrong
        case UInt8(ascii: "\""), UInt8(ascii: "\\"), UInt8(ascii: "/"): out.unicodeScalars.append(Unicode.Scalar(e))
        default: throw bad()
        }
        from = i
      }
      throw bad()
    }
  }
}

// MARK: - Writing

/// A number as JavaScript writes it: a signature covers this text, so it has to be the same on both sides.
func jsNumber(_ n: Double) -> String {
  guard n.isFinite else { return "null" }
  if n == 0 { return "0" }
  if n.rounded() == n, abs(n) < 9.1e15 { return String(Int(n)) }
  // Swift gives the same shortest digits, laid out by other rules: take the digits and the exponent apart and lay them out by JavaScript's.
  var s = abs(n).description.lowercased(), e = 0
  if let k = s.firstIndex(of: "e") { e = Int(s[s.index(after: k)...]) ?? 0; s = String(s[..<k]) }
  let parts = s.split(separator: ".", omittingEmptySubsequences: false); let whole = String(parts[0]); var frac = parts.count > 1 ? String(parts[1]) : ""
  if frac == "0" { frac = "" }
  var digits = whole + frac, point = whole.count + e
  while digits.count > 1, digits.first == "0" { digits.removeFirst(); point -= 1 }
  while digits.count > 1, digits.last == "0" { digits.removeLast() }
  let k = digits.count, sign = n < 0 ? "-" : ""
  if k <= point, point <= 21 { return sign + digits + String(repeating: "0", count: point - k) }
  if point > 0, point <= 21 { return sign + digits.prefix(point) + "." + digits.dropFirst(point) }
  if point > -6, point <= 0 { return sign + "0." + String(repeating: "0", count: -point) + digits }
  let x = point - 1, tail = k > 1 ? "." + digits.dropFirst() : ""
  return "\(sign)\(digits.prefix(1))\(tail)e\(x < 0 ? "-" : "+")\(abs(x))"
}
private func quoted(_ s: String, into out: inout String) {
  out += "\""
  for u in s.unicodeScalars {
    switch u {
    case "\"": out += "\\\""
    case "\\": out += "\\\\"
    case "\n": out += "\\n"
    case "\r": out += "\\r"
    case "\t": out += "\\t"
    case "\u{8}": out += "\\b"
    case "\u{c}": out += "\\f"
    default: if u.value < 0x20 { let h = String(u.value, radix: 16); out += "\\u" + String(repeating: "0", count: 4 - h.count) + h } else { out.unicodeScalars.append(u) }
    }
  }
  out += "\""
}
/// JavaScript's order of texts: by their UTF-16 units.
func jsOrder(_ a: String, _ b: String) -> Bool { a.utf16.lexicographicallyPrecedes(b.utf16) }
extension JSON {
  /// Keys in order at every depth: the same value is the same text on every machine (scripts/remote/tia-link-protocol.mjs `canonicalJson`).
  public var canonical: String { var s = ""; write(&s); return s }
  private func write(_ out: inout String) {
    switch self {
    case .null: out += "null"
    case .bool(let b): out += b ? "true" : "false"
    case .number(let n): out += jsNumber(n)
    case .string(let s): quoted(s, into: &out)
    case .array(let a): out += "["; for (i, v) in a.enumerated() { if i > 0 { out += "," }; v.write(&out) }; out += "]"
    case .object(let o):
      out += "{"; for (i, k) in o.keys.sorted(by: jsOrder).enumerated() { if i > 0 { out += "," }; quoted(k, into: &out); out += ":"; o[k]!.write(&out) }; out += "}"
    }
  }
}
