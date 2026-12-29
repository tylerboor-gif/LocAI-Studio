import Foundation

/// SHA-256 in plain Swift, so the rules that sign and compare have no part that only an Apple machine can test. Small texts only.
public func sha256(_ bytes: [UInt8]) -> [UInt8] {
  var h: [UInt32] = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]
  var m = bytes; m.append(0x80); while m.count % 64 != 56 { m.append(0) }
  let bits = UInt64(bytes.count) * 8; for s in stride(from: 56, through: 0, by: -8) { m.append(UInt8(truncatingIfNeeded: bits >> UInt64(s))) }
  func r(_ x: UInt32, _ n: UInt32) -> UInt32 { (x >> n) | (x << (32 - n)) }
  var w = [UInt32](repeating: 0, count: 64)
  for at in stride(from: 0, to: m.count, by: 64) {
    for i in 0..<16 { let p = at + i * 4; w[i] = UInt32(m[p]) << 24 | UInt32(m[p + 1]) << 16 | UInt32(m[p + 2]) << 8 | UInt32(m[p + 3]) }
    for i in 16..<64 { let a = w[i - 15], b = w[i - 2]; w[i] = w[i - 16] &+ (r(a, 7) ^ r(a, 18) ^ (a >> 3)) &+ w[i - 7] &+ (r(b, 17) ^ r(b, 19) ^ (b >> 10)) }
    var v = h
    for i in 0..<64 {
      let s1 = r(v[4], 6) ^ r(v[4], 11) ^ r(v[4], 25), ch = (v[4] & v[5]) ^ (~v[4] & v[6]), t1 = v[7] &+ s1 &+ ch &+ K[i] &+ w[i]
      let s0 = r(v[0], 2) ^ r(v[0], 13) ^ r(v[0], 22), maj = (v[0] & v[1]) ^ (v[0] & v[2]) ^ (v[1] & v[2])
      v = [t1 &+ s0 &+ maj, v[0], v[1], v[2], v[3] &+ t1, v[4], v[5], v[6]]
    }
    for i in 0..<8 { h[i] = h[i] &+ v[i] }
  }
  return h.flatMap { [UInt8($0 >> 24), UInt8($0 >> 16 & 255), UInt8($0 >> 8 & 255), UInt8($0 & 255)] }
}
public func sha256(_ text: String) -> [UInt8] { sha256(Array(text.utf8)) }
public func hex(_ b: some Sequence<UInt8>) -> String { b.map { ($0 < 16 ? "0" : "") + String($0, radix: 16) }.joined() }
public func base64url(_ b: some Sequence<UInt8>) -> String { Data(b).base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "") }
public func bytes(base64url s: String) -> [UInt8]? {
  var t = s.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/"); while t.count % 4 != 0 { t += "=" }
  return Data(base64Encoded: t).map { [UInt8]($0) }
}
private let K: [UInt32] = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]
