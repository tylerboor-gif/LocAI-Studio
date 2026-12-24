// LocAI v6.8.8.13 session 1 (A1) — LocAI Vault's one way out: a provider call with the key set here, over URLSession. Foundation only, so
// scripts/tai-native/vault-sim.mjs runs it on Linux and on the CI Mac against a server on this machine: real redirects, real
// streams, an answer that repeats the key.
//
// Nothing is kept: no cookies, no cache, no saved credentials. A redirect is followed only to the same host by the same rules
// (VaultRules.swift vaultRedirectProblem), as a new request with the same headers; any other ends the call. Main queue only.
import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// One call's answer, told in order: `head` once, then `data` (streamed calls only), then `done` or `failed` once.
struct VaultSink {
    let head: (_ status: Int, _ headers: [String: String]) -> Void
    let data: (Data) -> Void
    /// `body`: the whole answer of a call that was not streamed; nil for a streamed one. `bytes`: how many came.
    let done: (_ status: Int, _ headers: [String: String], _ body: Data?, _ bytes: Int) -> Void
    let failed: (VaultProblem, _ detail: Int) -> Void
}

final class VaultNet: NSObject, URLSessionDataDelegate, @unchecked Sendable {
    private final class Transfer {
        let plan: VaultCallPlan, key: String, sink: VaultSink
        var redactor: VaultRedactor
        var at: String, method: String, sent: Data?, hops = 0
        var task: URLSessionTask?
        var status = 0, headers: [String: String] = [:], body = Data(), bytes = 0
        var problem: VaultProblem?
        init(plan: VaultCallPlan, key: String, sink: VaultSink) { self.plan = plan; self.key = key; self.sink = sink; redactor = VaultRedactor(key: key); at = plan.url; method = plan.method; sent = plan.body }
    }
    private var transfers: [Int: Transfer] = [:]
    private lazy var session: URLSession = {
        let c = URLSessionConfiguration.ephemeral
        c.httpCookieStorage = nil; c.httpShouldSetCookies = false; c.httpCookieAcceptPolicy = .never
        c.urlCache = nil; c.urlCredentialStorage = nil; c.requestCachePolicy = .reloadIgnoringLocalCacheData
        c.timeoutIntervalForRequest = 600   // a model may think for minutes before its first word
        c.timeoutIntervalForResource = 3600
        return URLSession(configuration: c, delegate: self, delegateQueue: .main)
    }()
    #if VAULT_SIM
    /// The simulation only (never compiled into LocAI Vault.app): the same request, sent to a server on this machine.
    var reroute: (URL) -> URL = { $0 }
    #endif

    /// Ask for `t.at`, whose address has been checked: the first request, and each one a redirect leads to (made again from the
    /// start with the same headers and body, not left to the system, which may drop either). False when it cannot be made.
    private func send(_ t: Transfer) -> Bool {
        guard case .success(let headers) = vaultRequestHeaders(t.plan.provider, t.plan.headers, key: t.key), var target = URL(string: t.at),
              target.scheme == "https", target.host?.lowercased() == t.plan.host, target.user == nil, target.port == nil else { return false }
        #if VAULT_SIM
        target = reroute(target)
        #endif
        var r = URLRequest(url: target)
        r.httpMethod = t.method; r.httpBody = t.sent; r.httpShouldHandleCookies = false
        for (name, value) in headers { r.setValue(value, forHTTPHeaderField: name) }
        let task = session.dataTask(with: r)
        t.task = task; transfers[task.taskIdentifier] = t
        task.resume()
        return true
    }
    /// Start one call. The returned closure ends it early.
    func start(_ plan: VaultCallPlan, key: String, sink: VaultSink) -> () -> Void {
        let t = Transfer(plan: plan, key: key, sink: sink)
        guard send(t) else { sink.failed(VaultProblem("invalid-url"), 0); return {} }
        return { [weak self] in
            guard let task = t.task else { return }
            self?.transfers[task.taskIdentifier] = nil; task.cancel()
        }
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)   // the system never follows one by itself
        guard let t = transfers.removeValue(forKey: task.taskIdentifier) else { return }
        task.cancel()
        // Read from the answer's own Location, against the address asked, before any URL type has tidied it.
        let next = vaultRedirectTarget(from: t.at, location: vaultHeader(response, "Location") ?? "")
        if let code = vaultRedirectProblem(t.plan.provider, from: t.at, to: next) {
            t.sink.failed(VaultProblem(["host-not-allowed", "ip-literal"].contains(code) ? "redirect-to-another-host" : code), 0); return
        }
        t.hops += 1
        guard t.hops <= VAULT_MAX_REDIRECTS, case .success(let address) = vaultAddress(t.plan.provider, next) else { t.sink.failed(VaultProblem("network"), 0); return }
        t.at = address.url
        if vaultRedirectIsGet(response.statusCode, t.method) { t.method = "GET"; t.sent = nil }
        if !send(t) { t.sink.failed(VaultProblem("invalid-url"), 0) }
    }
    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive response: URLResponse, completionHandler: @escaping (URLSession.ResponseDisposition) -> Void) {
        guard let t = transfers[dataTask.taskIdentifier], t.problem == nil, let http = response as? HTTPURLResponse else { completionHandler(.cancel); return }
        var given: [String: String] = [:]
        for (name, value) in http.allHeaderFields { if let n = name as? String, let v = value as? String { given[n] = v } }
        t.status = http.statusCode; t.headers = vaultResponseHeaders(given, key: t.key)
        t.sink.head(t.status, t.headers)
        completionHandler(.allow)
    }
    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
        guard let t = transfers[dataTask.taskIdentifier], t.problem == nil else { return }
        t.bytes += data.count
        hand(t, t.redactor.feed(data))
        if !t.plan.stream && t.body.count > VAULT_MAX_BODY_BYTES { t.problem = VaultProblem("response-too-large"); dataTask.cancel() }
    }
    private func hand(_ t: Transfer, _ safe: Data) {
        guard !safe.isEmpty else { return }
        if !t.plan.stream { t.body.append(safe); return }
        var at = safe.startIndex
        while at < safe.endIndex {
            let end = safe.index(at, offsetBy: VAULT_CHUNK_BYTES, limitedBy: safe.endIndex) ?? safe.endIndex
            t.sink.data(Data(safe[at..<end])); at = end
        }
    }
    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        guard let t = transfers.removeValue(forKey: task.taskIdentifier) else { return }
        if let p = t.problem { t.sink.failed(p, 0); return }
        if let error { t.sink.failed(VaultProblem("network"), (error as NSError).code); return }   // the code only: an error's words may hold the address
        hand(t, t.redactor.end())
        t.sink.done(t.status, t.headers, t.plan.stream ? nil : t.body, t.bytes)
    }
    func shutdown() { transfers = [:]; session.invalidateAndCancel() }
}

func vaultHeader(_ response: HTTPURLResponse, _ name: String) -> String? {
    for (n, v) in response.allHeaderFields where (n as? String)?.lowercased() == name.lowercased() { return v as? String }
    return nil
}
/// Where a Location points, from the address asked: a whole address as it is, `//host/…` on https, a path on the same host, else
/// beside the last path. Checked by vaultRedirectProblem after. Pure.
func vaultRedirectTarget(from: String, location: String) -> String {
    let l = location.trimmingCharacters(in: .whitespaces)
    if l.isEmpty { return "" }
    if l.range(of: "^[A-Za-z][A-Za-z0-9+.-]*:", options: .regularExpression) != nil { return l }
    if l.hasPrefix("//") { return "https:" + l }
    guard let mark = from.range(of: "://") else { return "" }
    let after = from[mark.upperBound...], end = after.firstIndex { $0 == "/" || $0 == "?" } ?? after.endIndex
    let origin = String(from[..<end])
    if l.hasPrefix("/") { return origin + l }
    let path = String(after[end...].prefix { $0 != "?" })
    if l.hasPrefix("?") { return origin + (path.isEmpty ? "/" : path) + l }
    return origin + (path.lastIndex(of: "/").map { String(path[...$0]) } ?? "/") + l
}
