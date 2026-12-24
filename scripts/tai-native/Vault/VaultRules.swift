// LocAI v6.8.8.13 session 1 (A1) — LocAI Vault's rules. FOUNDATION ONLY: the twin of scripts/tai-native/vault-rules.mjs, which has
// the reasons; scripts/tai-native/vault-sim.mjs compiles this file on Linux and on the CI Mac and holds the two equal.
//
// A key goes only to its own provider's hosts, over https on port 443, and never on to another host by a redirect. Whatever
// credential a caller sends is dropped and the provider's own header is set from the Keychain. What comes back is searched for
// the key, and every trace is cut out before it leaves LocAI Vault.
import Foundation

struct VaultProvider { let hosts: [String]; let header: String; let scheme: String }
/// Each provider's hosts, and the header its key goes in. Alibaba's host is made of his workspace and a region.
let VAULT_PROVIDERS: [String: VaultProvider] = [
    "xai": VaultProvider(hosts: ["api.x.ai"], header: "Authorization", scheme: "Bearer "),
    // v6.8.8.13 session 3 (Ty, 24 December): the key of xAI's account page is a slot of its own, so neither key can reach the other's host.
    "xai-mgmt": VaultProvider(hosts: ["management-api.x.ai"], header: "Authorization", scheme: "Bearer "),
    "openai": VaultProvider(hosts: ["api.openai.com"], header: "Authorization", scheme: "Bearer "),
    "gemini": VaultProvider(hosts: ["generativelanguage.googleapis.com"], header: "x-goog-api-key", scheme: ""),
    "anthropic": VaultProvider(hosts: ["api.anthropic.com"], header: "x-api-key", scheme: ""),
    "kimi": VaultProvider(hosts: ["api.moonshot.ai", "api.moonshot.cn"], header: "Authorization", scheme: "Bearer "),
    "deepseek": VaultProvider(hosts: ["api.deepseek.com"], header: "Authorization", scheme: "Bearer "),
    "zai": VaultProvider(hosts: ["api.z.ai", "open.bigmodel.cn"], header: "Authorization", scheme: "Bearer "),
    "alibaba": VaultProvider(hosts: [], header: "Authorization", scheme: "Bearer "),
]
let VAULT_PROVIDER_IDS = VAULT_PROVIDERS.keys.sorted()
let VAULT_ALIBABA_SUFFIX = ".maas.aliyuncs.com"
let VAULT_ALIBABA_REGIONS: Set<String> = ["ap-southeast-1", "ap-northeast-1", "eu-central-1", "cn-hongkong", "us-east-1", "cn-beijing"]
let VAULT_WORKSPACE_PATTERN = "^[a-zA-Z0-9][a-zA-Z0-9_-]{1,62}$"

let VAULT_SERVICE_PREFIX = "LocAI.ProviderVault."
let VAULT_ACCOUNT = "api-key"
func vaultService(_ provider: String) -> String { VAULT_SERVICE_PREFIX + provider }

let VAULT_METHODS: Set<String> = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"]
let VAULT_MAX_URL_CHARS = 8192
let VAULT_MAX_HEADERS = 64
let VAULT_MAX_HEADER_CHARS = 8192
let VAULT_MAX_BODY_BYTES = 32 * 1024 * 1024
let VAULT_MAX_FRAME = 48 * 1024 * 1024
let VAULT_CHUNK_BYTES = 256 * 1024
let VAULT_REDACTED = "[key removed by LocAI Vault]"

private let droppedRequestHeaders: Set<String> = ["authorization", "proxy-authorization", "x-api-key", "x-goog-api-key", "api-key", "cookie", "host", "content-length", "connection", "proxy-connection", "transfer-encoding", "te", "upgrade", "expect", "origin", "referer", "accept-encoding"]
private let droppedResponseHeaders: Set<String> = ["set-cookie", "content-encoding", "content-length", "transfer-encoding", "connection", "keep-alive", "authorization", "x-api-key", "x-goog-api-key"]
private let keyInQuery: Set<String> = ["key", "api_key", "apikey", "access_token"]

/// Every character between two ASCII codes (both included). Read byte by byte: no locale, no Unicode folding.
private func vaultAscii(_ s: String, _ from: UInt8, _ to: UInt8, tab: Bool = false) -> Bool { s.utf8.allSatisfy { ($0 >= from && $0 <= to) || (tab && $0 == 9) } }
private func vaultMatches(_ pattern: String, _ s: String) -> Bool {
    guard let re = try? NSRegularExpression(pattern: pattern) else { return false }
    let whole = NSRange(s.startIndex..., in: s)
    return re.firstMatch(in: s, range: whole).map { NSEqualRanges($0.range, whole) } ?? false
}

/// Whether `host` (lower case) is one of the provider's own. Pure.
func vaultHostAllowed(_ provider: String, _ host: String) -> Bool {
    guard let p = VAULT_PROVIDERS[provider] else { return false }
    if provider != "alibaba" { return p.hosts.contains(host) }
    guard host.hasSuffix(VAULT_ALIBABA_SUFFIX) else { return false }
    let labels = host.dropLast(VAULT_ALIBABA_SUFFIX.count).split(separator: ".", omittingEmptySubsequences: false).map(String.init)
    return labels.count == 2 && vaultMatches(VAULT_WORKSPACE_PATTERN, labels[0]) && VAULT_ALIBABA_REGIONS.contains(labels[1])
}

/// A refusal by its code (the words are VAULT_PROBLEMS').
struct VaultProblem: Error, Equatable { let code: String; init(_ code: String) { self.code = code } }
struct VaultAddress: Equatable { let host: String; let url: String }

/// An address read strictly, without any forgiving URL parser. The address handed on is rebuilt from the parts checked. Pure.
func vaultAddress(_ provider: String, _ address: String) -> Result<VaultAddress, VaultProblem> {
    func no(_ code: String) -> Result<VaultAddress, VaultProblem> { .failure(VaultProblem(code)) }
    guard VAULT_PROVIDERS[provider] != nil else { return no("unknown-provider") }
    guard !address.isEmpty, address.utf8.count <= VAULT_MAX_URL_CHARS, vaultAscii(address, 0x21, 0x7e), !address.contains("\\"), !address.contains("#"),
          let mark = address.range(of: "://"), vaultMatches("^[A-Za-z][A-Za-z0-9+.-]*$", String(address[..<mark.lowerBound])) else { return no("invalid-url") }
    let after = address[mark.upperBound...]
    let end = after.firstIndex { $0 == "/" || $0 == "?" } ?? after.endIndex
    let authority = String(after[..<end]), rest = String(after[end...])
    guard address[..<mark.lowerBound].lowercased() == "https" else { return no("https-only") }
    if authority.contains("@") { return no("credentials-in-url") }
    var name = authority, port: String?
    if authority.hasPrefix("[") {
        guard let close = authority.firstIndex(of: "]") else { return no("invalid-url") }
        name = String(authority[...close])
        let tail = authority[authority.index(after: close)...]
        guard tail.isEmpty || tail.hasPrefix(":") else { return no("invalid-url") }
        port = tail.isEmpty ? nil : String(tail.dropFirst())
    } else if let colon = authority.firstIndex(of: ":") {
        name = String(authority[..<colon]); port = String(authority[authority.index(after: colon)...])
    }
    guard !name.isEmpty else { return no("invalid-url") }
    if let port, port != "443" { return no("port-not-allowed") }
    let host = name.lowercased()
    if host.hasPrefix("[") || vaultMatches("^(0x[0-9a-f]*|[0-9]+)(\\.(0x[0-9a-f]*|[0-9]+))*\\.?$", host) { return no("ip-literal") }
    guard vaultHostAllowed(provider, host) else { return no("host-not-allowed") }
    if let q = rest.firstIndex(of: "?") {
        let names = rest[rest.index(after: q)...].split(separator: "&").map { String($0.split(separator: "=", omittingEmptySubsequences: false).first ?? "").lowercased() }
        if names.contains(where: { keyInQuery.contains($0) }) { return no("credentials-in-url") }
    }
    return .success(VaultAddress(host: host, url: "https://\(host)\(rest.hasPrefix("/") ? rest : "/" + rest)"))
}
/// Where a redirect may go: the same host, by the same rules; never another one, not even another of the provider's. Pure.
func vaultRedirectProblem(_ provider: String, from: String, to: String) -> String? {
    switch (vaultAddress(provider, from), vaultAddress(provider, to)) {
    case (.success(let a), .success(let b)): return a.host == b.host ? nil : "redirect-to-another-host"
    case (_, .failure(let p)): return p.code
    case (.failure(let p), _): return p.code
    }
}

/// At most this many redirects are followed.
let VAULT_MAX_REDIRECTS = 5
/// Whether a redirect is asked for with GET and no body (303, and 301 or 302 to a POST); else as the first request was. Pure.
func vaultRedirectIsGet(_ status: Int, _ method: String) -> Bool { method != "HEAD" && (status == 303 || ((status == 301 || status == 302) && method == "POST")) }

/// The headers sent: the caller's own, without any credential or connection header, and the provider's from `key`. Pure.
func vaultRequestHeaders(_ provider: String, _ given: Any?, key: String) -> Result<[String: String], VaultProblem> {
    guard let p = VAULT_PROVIDERS[provider] else { return .failure(VaultProblem("unknown-provider")) }
    var all: [String: Any] = [:]
    if let given, !(given is NSNull) {
        guard let d = given as? [String: Any], d.count <= VAULT_MAX_HEADERS else { return .failure(VaultProblem("invalid-headers")) }
        all = d
    }
    var headers: [String: String] = [:], seen = Set<String>()
    for name in all.keys.sorted(by: { Array($0.utf8).lexicographicallyPrecedes(Array($1.utf8)) }) {
        guard let value = all[name] as? String, vaultMatches("^[A-Za-z0-9!#$%&'*+.^_`|~-]{1,128}$", name), value.utf8.count <= VAULT_MAX_HEADER_CHARS, vaultAscii(value, 0x20, 0x7e, tab: true) else { return .failure(VaultProblem("invalid-headers")) }
        let low = name.lowercased()
        if droppedRequestHeaders.contains(low) || seen.contains(low) { continue }
        seen.insert(low); headers[name] = value
    }
    headers[p.header] = p.scheme + key
    return .success(headers)
}
/// The answer's headers as a caller may see them (lower-case names): no cookie, no credential, nothing about a body LocAI
/// Vault has already unpacked. Pure.
func vaultResponseHeaders(_ given: [String: String], key: String) -> [String: String] {
    var out: [String: String] = [:]
    for (name, value) in given {
        let low = name.lowercased()
        if !droppedResponseHeaders.contains(low) { out[low] = key.isEmpty ? value : value.replacingOccurrences(of: key, with: VAULT_REDACTED) }
    }
    return out
}

/// Why a key cannot be kept, or nil: one line of plain characters, 8 to 512 of them. Pure.
func vaultKeyProblem(_ key: Any?) -> String? {
    guard let k = key as? String, (8...512).contains(k.utf8.count), vaultAscii(k, 0x21, 0x7e) else { return "invalid-key" }
    return nil
}
/// All that is ever told of a key: its last four characters, and only of one long enough that four say nothing. Pure.
func vaultLast4(_ key: String) -> String? { key.count >= 16 ? String(key.suffix(4)) : nil }

/// Cuts a key out of bytes that arrive in pieces: `feed` gives back what is safe to hand on (the end that might be the start of
/// the key waits for the next piece), `end` the rest.
struct VaultRedactor {
    private let secret: Data
    private let mark = Data(VAULT_REDACTED.utf8)
    private var held = Data()
    init(key: String) { secret = Data(key.utf8) }
    mutating func feed(_ piece: Data) -> Data {
        guard !secret.isEmpty else { return piece }
        var buf = held; buf.append(piece)
        var out = Data(), at = buf.startIndex
        while let hit = buf.range(of: secret, in: at..<buf.endIndex) {
            out.append(buf[at..<hit.lowerBound]); out.append(mark); at = hit.upperBound
        }
        var keep = min(secret.count - 1, buf.distance(from: at, to: buf.endIndex))
        while keep > 0 && buf.suffix(keep) != secret.prefix(keep) { keep -= 1 }
        held = Data(buf.suffix(keep))
        out.append(buf[at..<buf.index(buf.endIndex, offsetBy: -keep)])
        return out
    }
    mutating func end() -> Data { let rest = held; held = Data(); return rest }
}

/// One `proxy` call checked whole, before a key is read. `headers` is the caller's, checked; the key's own is set later.
struct VaultCallPlan { let provider: String; let url: String; let host: String; let method: String; let headers: Any?; let body: Data?; let stream: Bool }
func vaultProxyRequest(_ args: [String: Any]) -> Result<VaultCallPlan, VaultProblem> {
    let provider = args["provider"] as? String ?? ""
    let address: VaultAddress
    switch vaultAddress(provider, args["url"] as? String ?? "") { case .failure(let p): return .failure(p); case .success(let a): address = a }
    let asked = args["method"]
    let method = asked == nil ? "GET" : asked as? String ?? ""
    guard VAULT_METHODS.contains(method) else { return .failure(VaultProblem("method-not-allowed")) }
    if case .failure(let p) = vaultRequestHeaders(provider, args["headers"], key: "checked") { return .failure(p) }
    var body: Data?
    if let given = args["bodyBase64"], !(given is NSNull) {
        guard let text = given as? String, text.utf8.count % 4 == 0 else { return .failure(VaultProblem("invalid-body")) }
        if text.utf8.count > (VAULT_MAX_BODY_BYTES + 2) / 3 * 4 { return .failure(VaultProblem("body-too-large")) }
        guard let data = Data(base64Encoded: text) else { return .failure(VaultProblem("invalid-body")) }
        if data.count > VAULT_MAX_BODY_BYTES { return .failure(VaultProblem("body-too-large")) }
        if !data.isEmpty && (method == "GET" || method == "HEAD") { return .failure(VaultProblem("invalid-body")) }
        body = data
    }
    return .success(VaultCallPlan(provider: provider, url: address.url, host: address.host, method: method, headers: args["headers"], body: body, stream: (args["stream"] as? Bool) == true))
}

/// What each refusal means, in plain words (never the address or a header's value: they are the caller's own).
let VAULT_PROBLEMS: [String: String] = [
    "unknown-provider": "LocAI Vault has no provider by that name.",
    "invalid-url": "That is not a web address LocAI Vault can use.",
    "https-only": "LocAI Vault sends a key over https only.",
    "credentials-in-url": "An address with a name, a password or a key in it is refused.",
    "port-not-allowed": "LocAI Vault uses the ordinary https port only.",
    "ip-literal": "An address in numbers is refused: a key goes to its provider by name.",
    "host-not-allowed": "That is not one of this provider's own addresses, so the key was not sent.",
    "redirect-to-another-host": "The provider sent the request on to another address, so LocAI Vault stopped it.",
    "method-not-allowed": "LocAI Vault does not make that kind of request.",
    "invalid-headers": "The request headers are not valid.",
    "invalid-body": "The request body is not valid.",
    "body-too-large": "The request is larger than 32 MB.",
    "response-too-large": "The answer is larger than 32 MB. Ask for it as a stream.",
    "invalid-key": "That does not look like a key: one line of plain characters, 8 to 512 of them.",
    "no-key": "No key is saved for this provider.",
    "keychain": "The Mac's Keychain did not allow that.",
    "network": "The provider could not be reached.",
]

// ── the keys, wherever they are kept ──
/// What LocAI Vault needs of a place to keep keys: the Mac's Keychain (VaultKeychain.swift), or memory in the simulation.
protocol VaultStore: AnyObject {
    /// The last four characters kept beside the key, "" when it is too short to say; nil when no key is saved. Never reads the key.
    func hint(_ provider: String) -> String?
    func key(_ provider: String) -> Result<String, VaultProblem>
    func save(_ provider: String, key: String, hint: String) -> VaultProblem?
    func remove(_ provider: String) -> VaultProblem?
}
/// status, set and delete, on any store. None of them ever answers with a key.
struct VaultDesk {
    let store: VaultStore
    let signingMode: String
    func status() -> [String: Any] {
        var providers: [String: Any] = [:]
        for id in VAULT_PROVIDER_IDS {
            let hint = store.hint(id)
            providers[id] = ["configured": hint != nil, "last4": hint.flatMap { $0.isEmpty ? nil : $0 as Any } ?? NSNull()] as [String: Any]
        }
        return ["signingMode": signingMode, "providers": providers]
    }
    func set(_ args: [String: Any]) -> Result<[String: Any], VaultProblem> {
        guard let provider = args["provider"] as? String, VAULT_PROVIDERS[provider] != nil else { return .failure(VaultProblem("unknown-provider")) }
        guard vaultKeyProblem(args["key"]) == nil, let key = args["key"] as? String else { return .failure(VaultProblem("invalid-key")) }
        let last4 = vaultLast4(key)
        if let p = store.save(provider, key: key, hint: last4 ?? "") { return .failure(p) }
        return .success(["provider": provider, "configured": true, "last4": last4.map { $0 as Any } ?? NSNull()])
    }
    func delete(_ args: [String: Any]) -> Result<[String: Any], VaultProblem> {
        guard let provider = args["provider"] as? String, VAULT_PROVIDERS[provider] != nil else { return .failure(VaultProblem("unknown-provider")) }
        if let p = store.remove(provider) { return .failure(p) }
        return .success(["provider": provider, "configured": false])
    }
}
