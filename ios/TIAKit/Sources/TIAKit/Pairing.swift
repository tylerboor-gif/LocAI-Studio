import Foundation

/// Three words, the same on both screens (scripts/remote/link-identity.mjs says why it goes in this order): the phone seals its key, Home shows its own, the phone opens the seal, and
/// each side makes the words by itself. "They match" is said at the Mac. Nothing counts as paired until Home says so.
public struct PendingPair: Codable, Equatable, Sendable { public var id: String, words: [String], until: Double }
public struct PairError: Error, Equatable, Sendable { public enum Kind: Sendable { case code, refused, blocked, offline }; public var message: String, kind: Kind; public init(message: String, kind: Kind) { self.message = message; self.kind = kind } }
public enum PairAnswer: Sendable { case waiting, paired, refused, offline }

public struct Pairing: Sendable {
  let http: any HomeHTTP
  public init(http: any HomeHTTP) { self.http = http }
  public static func clean(_ s: String) -> String { String(s.uppercased().unicodeScalars.filter { ("A"..."Z").contains($0) || ("0"..."9").contains($0) }.map(Character.init).prefix(8)) }

  private func call(_ method: String, _ path: String, _ body: JSON? = nil) async throws -> JSON {
    guard let r = await http.request(method, path, type: body == nil ? nil : "application/json", body: body.map { Data($0.canonical.utf8) }) else { throw PairError(message: "Your Mac did not answer. Check that LocAI is running there and that Tailscale is on here.", kind: .offline) }
    let b = (try? JSON(data: r.data)) ?? .null
    guard (200..<300).contains(r.status) else { throw PairError(message: b["error"].string ?? "Your Mac answered \(r.status).", kind: b["reason"].string == "zero-egress" ? .blocked : r.status == 403 ? .code : .refused) }
    return b
  }
  public func begin(code: String, name: String, key: any DeviceKey, nonce: [UInt8] = (0..<32).map { _ in UInt8.random(in: 0...255) }) async throws -> PendingPair {
    let typed = Self.clean(code); guard typed.count == 8 else { throw PairError(message: "The code on your Mac has 8 letters and digits.", kind: .code) }
    let raw = base64url(key.publicRaw), n = base64url(nonce)
    let first = try await call("POST", Link.pairPath, ["code": .string(typed), "name": .string(name), "commit": .string(base64url(sha256(Link.sealText(deviceKey: raw, nonce: n))))])
    guard let id = first["id"].string, let homeKey = first["homePublicKey"].string, let homeNonce = first["homeNonce"].string else { throw PairError(message: "Your Mac’s answer was not one this app knows. Is LocAI up to date there?", kind: .refused) }
    let x = base64url(key.publicRaw[1..<33]), y = base64url(key.publicRaw[33..<65])
    _ = try await call("POST", Link.pairPath, ["id": .string(id), "publicKey": ["kty": "EC", "crv": "P-256", "x": .string(x), "y": .string(y)], "nonce": .string(n)])
    return PendingPair(id: id, words: Link.pairingWords(code: typed, homeKey: homeKey, deviceKey: raw, homeNonce: homeNonce, deviceNonce: n), until: first["expiresAt"].double ?? nowMs() + 300_000)
  }
  public func answer(_ p: PendingPair) async -> PairAnswer {
    guard let b = try? await call("GET", "\(Link.pairPath)?id=\(p.id.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? "")") else { return .offline }
    return b["status"].string == "paired" ? .paired : b["status"].string == "refused" ? .refused : .waiting
  }
  /// "They're different": Home is told, which also undoes a yes already given there.
  public func cancel(_ p: PendingPair) async { _ = try? await call("POST", Link.pairPath, ["id": .string(p.id), "cancel": true]) }
}
