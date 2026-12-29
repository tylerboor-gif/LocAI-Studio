import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// Where Home is: `https://<mac>.<tailnet>.ts.net`, over Tailscale. Everything goes to that one address and nowhere else.
public struct HomeAddress: Codable, Equatable, Sendable {
  public let base: URL
  /// What was typed or scanned: a bare name, or an address with a page of LocAI's behind it. Plain http only ever for this machine itself (the simulator's pretend Mac).
  public init?(_ typed: String) {
    var t = typed.trimmingCharacters(in: .whitespacesAndNewlines); if t.isEmpty || t.contains(where: \.isWhitespace) { return nil }
    if !t.contains("://") { t = "https://" + t }
    guard let c = URLComponents(string: t), let host = c.host?.lowercased(), !host.isEmpty, c.user == nil, c.password == nil else { return nil }
    let here = host == "127.0.0.1" || host == "localhost"
    guard c.scheme?.lowercased() == "https" && host.hasSuffix(".ts.net") || here && c.scheme?.lowercased() == "http" else { return nil }
    var o = URLComponents(); o.scheme = here ? "http" : "https"; o.host = host; o.port = c.port; guard let u = o.url else { return nil }; base = u
  }
  public var origin: String { base.absoluteString }
  var socket: URL { var c = URLComponents(url: base, resolvingAgainstBaseURL: false)!; c.scheme = base.scheme == "https" ? "wss" : "ws"; c.path = Link.path; return c.url! }
}

/// Follows nothing: an answer that sends the phone to another address is not Home's.
private final class NoRedirects: NSObject, URLSessionTaskDelegate, Sendable {
  func urlSession(_ s: URLSession, task: URLSessionTask, willPerformHTTPRedirection r: HTTPURLResponse, newRequest q: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) { completionHandler(nil) }
}
public final class HomeWire: HomeHTTP, Sendable {
  public let address: HomeAddress
  private let session: URLSession
  public init(_ a: HomeAddress) {
    address = a; let c = URLSessionConfiguration.ephemeral; c.timeoutIntervalForRequest = 15; c.timeoutIntervalForResource = 120; c.requestCachePolicy = .reloadIgnoringLocalCacheData; c.httpShouldSetCookies = false; c.urlCache = nil
    session = URLSession(configuration: c, delegate: NoRedirects(), delegateQueue: nil)
  }
  public func request(_ method: String, _ path: String, type: String?, body: Data?) async -> (status: Int, data: Data)? {
    guard path.hasPrefix("/"), !path.hasPrefix("//"), let u = URL(string: address.base.absoluteString + path) else { return nil }
    var q = URLRequest(url: u); q.httpMethod = method; q.httpBody = body; q.setValue(address.origin, forHTTPHeaderField: "Origin"); if let type { q.setValue(type, forHTTPHeaderField: "Content-Type") }
    guard let (d, r) = try? await session.data(for: q), let h = r as? HTTPURLResponse else { return nil }
    return (h.statusCode, d)
  }
  /// The bytes of a page that LocAI sealed, with the rules it was sent under.
  public func page(_ path: String) async -> (data: Data, policy: String?)? {
    guard path.hasPrefix("/link/v1/"), let u = URL(string: address.base.absoluteString + path), let (d, r) = try? await session.data(for: URLRequest(url: u)), let h = r as? HTTPURLResponse, h.statusCode == 200 else { return nil }
    return (d, h.value(forHTTPHeaderField: "Content-Security-Policy"))
  }
  @MainActor public func line() -> any LinkSocket { WireSocket(address) }
}

@MainActor final class WireSocket: LinkSocket {
  private final class Ears: NSObject, URLSessionWebSocketDelegate, @unchecked Sendable {
    var opened: (@Sendable () -> Void)?, ended: (@Sendable (Int, String) -> Void)?
    func urlSession(_ s: URLSession, webSocketTask t: URLSessionWebSocketTask, didOpenWithProtocol p: String?) { opened?() }
    func urlSession(_ s: URLSession, webSocketTask t: URLSessionWebSocketTask, didCloseWith c: URLSessionWebSocketTask.CloseCode, reason: Data?) { ended?(c.rawValue, reason.map { String(decoding: $0, as: UTF8.self) } ?? "") }
    func urlSession(_ s: URLSession, task: URLSessionTask, didCompleteWithError e: (any Error)?) { ended?((task as? URLSessionWebSocketTask)?.closeCode.rawValue ?? 0, "") }
    func urlSession(_ s: URLSession, task: URLSessionTask, willPerformHTTPRedirection r: HTTPURLResponse, newRequest q: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) { completionHandler(nil) }
  }
  private let ears = Ears(), session: URLSession, task: URLSessionWebSocketTask
  private var onClose: (@MainActor (Int, String) -> Void)?
  init(_ a: HomeAddress) {
    let c = URLSessionConfiguration.ephemeral; c.timeoutIntervalForRequest = 3600; c.httpShouldSetCookies = false
    session = URLSession(configuration: c, delegate: ears, delegateQueue: nil)
    var q = URLRequest(url: a.socket); q.setValue(a.origin, forHTTPHeaderField: "Origin"); q.setValue(Link.subprotocol, forHTTPHeaderField: "Sec-WebSocket-Protocol"); q.timeoutInterval = 12
    task = session.webSocketTask(with: q); task.maximumMessageSize = 32 * 1024 * 1024
  }
  func open(onOpen: @escaping @MainActor () -> Void, onText: @escaping @MainActor (String) -> Void, onClose: @escaping @MainActor (Int, String) -> Void) {
    self.onClose = onClose
    ears.opened = { Task { @MainActor in onOpen() } }
    ears.ended = { [weak self] code, why in Task { @MainActor in self?.over(code, why) } }
    task.resume(); listen(onText)
  }
  private func over(_ code: Int, _ why: String) { let f = onClose; onClose = nil; f?(code, why); session.finishTasksAndInvalidate() }
  /// One loop for the life of the line, so messages keep their order.
  private func listen(_ onText: @escaping @MainActor (String) -> Void) {
    Task { @MainActor [weak self, task] in
      while let m = try? await task.receive() {
        guard self != nil else { return }
        switch m { case .string(let t): onText(t); case .data(let d): onText(String(decoding: d, as: UTF8.self)); @unknown default: break }
      }
      try? await Task.sleep(nanoseconds: 300_000_000)   // the delegate says why, if anyone does
      self?.over(task.closeCode.rawValue, task.closeReason.map { String(decoding: $0, as: UTF8.self) } ?? "")
    }
  }
  // Handed over in the order it is asked: URLSession keeps the order of its own queue.
  func send(_ text: String) { task.send(.string(text)) { _ in } }
  func close(_ code: Int) { onClose = nil; task.cancel(with: .normalClosure, reason: nil); session.finishTasksAndInvalidate() }
}
