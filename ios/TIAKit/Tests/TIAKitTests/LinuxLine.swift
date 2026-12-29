#if os(Linux)
import Foundation
import Glibc
@testable import TIAKit

/// A WebSocket by hand: URLSession has none on Linux. Only these tests use it; the app's own (Net.swift) is tried on a Mac.
@MainActor final class LinuxLine: LinkSocket {
  private let host: String, port: Int; private var fd: Int32 = -1, over = false
  private let out = DispatchQueue(label: "line")
  init(_ a: HomeAddress) { host = a.base.host!; port = a.base.port! }
  nonisolated private static func put(_ fd: Int32, _ b: [UInt8]) { var i = 0; while i < b.count { let n = b[i...].withUnsafeBytes { Glibc.send(fd, $0.baseAddress, $0.count, Int32(MSG_NOSIGNAL)) }; if n <= 0 { return }; i += n } }
  nonisolated private static func frame(_ op: UInt8, _ d: [UInt8]) -> [UInt8] {
    var f: [UInt8] = [0x80 | op]; if d.count < 126 { f.append(0x80 | UInt8(d.count)) } else if d.count < 65536 { f += [0x80 | 126, UInt8(d.count >> 8), UInt8(d.count & 255)] } else { f.append(0x80 | 127); for s in stride(from: 56, through: 0, by: -8) { f.append(UInt8(d.count >> s & 255)) } }
    let m: [UInt8] = [1, 2, 3, 4]; f += m; for (i, b) in d.enumerated() { f.append(b ^ m[i & 3]) }; return f
  }
  func open(onOpen: @escaping @MainActor () -> Void, onText: @escaping @MainActor (String) -> Void, onClose: @escaping @MainActor (Int, String) -> Void) {
    fd = socket(AF_INET, Int32(SOCK_STREAM.rawValue), 0); var at = sockaddr_in(); at.sin_family = sa_family_t(AF_INET); at.sin_port = in_port_t(port).bigEndian; at.sin_addr.s_addr = inet_addr(host)
    let fd = fd, origin = "http://\(host):\(port)", name = "\(host):\(port)"
    guard withUnsafePointer(to: &at, { $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { connect(fd, $0, socklen_t(MemoryLayout<sockaddr_in>.size)) } }) == 0 else { onClose(1006, ""); return }
    Self.put(fd, Array("GET \(Link.path) HTTP/1.1\r\nHost: \(name)\r\nOrigin: \(origin)\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: AAAAAAAAAAAAAAAAAAAAAA==\r\nSec-WebSocket-Protocol: \(Link.subprotocol)\r\n\r\n".utf8))
    Thread {
      var b: [UInt8] = [], chunk = [UInt8](repeating: 0, count: 65536), begun = false
      @Sendable func main(_ f: @escaping @MainActor () -> Void) { DispatchQueue.main.async { MainActor.assumeIsolated { f() } } }
      while true {
        let n = recv(fd, &chunk, chunk.count, 0); if n <= 0 { main { onClose(1006, "") }; return }
        b += chunk[0..<n]
        if !begun { guard let e = String(decoding: b, as: UTF8.self).range(of: "\r\n\r\n") else { continue }; let head = String(decoding: b, as: UTF8.self)[..<e.upperBound]; guard head.hasPrefix("HTTP/1.1 101") else { main { onClose(1006, "refused") }; return }; b.removeFirst(head.utf8.count); begun = true; main { onOpen() } }
        while b.count >= 2 {
          var len = Int(b[1] & 127), at = 2; if len == 126 { guard b.count >= 4 else { break }; len = Int(b[2]) << 8 | Int(b[3]); at = 4 } else if len == 127 { guard b.count >= 10 else { break }; len = b[2..<10].reduce(0) { $0 << 8 | Int($1) }; at = 10 }
          guard b.count >= at + len else { break }; let op = b[0] & 15, d = Array(b[at..<at + len]); b.removeFirst(at + len)
          if op == 1 { let t = String(decoding: d, as: UTF8.self); main { onText(t) } } else if op == 9 { Self.put(fd, Self.frame(10, d)) } else if op == 8 { let c = d.count >= 2 ? Int(d[0]) << 8 | Int(d[1]) : 1005; main { onClose(c, String(decoding: d.dropFirst(2), as: UTF8.self)) }; Glibc.shutdown(fd, Int32(SHUT_RDWR)); return }
        }
      }
    }.start()
  }
  func send(_ text: String) { let fd = fd, f = Self.frame(1, Array(text.utf8)); out.async { Self.put(fd, f) } }
  func close(_ code: Int) { let fd = fd; out.async { Self.put(fd, Self.frame(8, [3, 232])); Glibc.shutdown(fd, Int32(SHUT_RDWR)) } }
}
@MainActor func aLine(_ w: HomeWire) -> any LinkSocket { LinuxLine(w.address) }
#else
@testable import TIAKit
@MainActor func aLine(_ w: HomeWire) -> any LinkSocket { w.line() }
#endif
