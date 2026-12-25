// VaultRules.swift's answers to the cases scripts/tai-native/vault-sim.mjs writes (one JSON object on standard input), as one JSON object: the
// simulation compares each with vault-rules.mjs's own answer. Redirect targets are read by VaultNet.swift's vaultRedirectTarget.
import Foundation

func or(_ v: Any?) -> Any { v ?? NSNull() }
func said<T>(_ r: Result<T, VaultProblem>, _ ok: (T) -> Any) -> Any { switch r { case .success(let v): return ok(v); case .failure(let p): return ["code": p.code] } }
let cases = try! JSONSerialization.jsonObject(with: FileHandle.standardInput.readDataToEndOfFile()) as! [String: Any]
func list(_ name: String) -> [[Any]] { cases[name] as? [[Any]] ?? [] }
func text(_ v: Any) -> String { v as? String ?? "" }
let out: [String: Any] = [
    "facts": ["providers": VAULT_PROVIDERS.mapValues { ["hosts": $0.hosts, "header": $0.header, "scheme": $0.scheme] as [String: Any] }, "regions": VAULT_ALIBABA_REGIONS.sorted(), "workspace": VAULT_WORKSPACE_PATTERN,
              "service": vaultService("xai"), "account": VAULT_ACCOUNT, "methods": VAULT_METHODS.sorted(), "maxUrl": VAULT_MAX_URL_CHARS, "maxHeaders": VAULT_MAX_HEADERS, "maxHeader": VAULT_MAX_HEADER_CHARS,
              "maxBody": VAULT_MAX_BODY_BYTES, "maxFrame": VAULT_MAX_FRAME, "chunk": VAULT_CHUNK_BYTES, "redacted": VAULT_REDACTED, "redirects": VAULT_MAX_REDIRECTS, "problems": VAULT_PROBLEMS] as [String: Any],
    "address": list("address").map { said(vaultAddress(text($0[0]), text($0[1]))) { ["host": $0.host, "url": $0.url] } },
    "redirect": list("redirect").map { or(vaultRedirectProblem(text($0[0]), from: text($0[1]), to: text($0[2]))) },
    "get": ["GET", "HEAD", "POST", "PUT", "DELETE"].flatMap { m in [301, 302, 303, 307, 308].map { vaultRedirectIsGet($0, m) } },
    "target": list("target").map { vaultRedirectTarget(from: text($0[0]), location: text($0[1])) },
    "headers": list("headers").map { said(vaultRequestHeaders(text($0[0]), $0[1], key: text($0[2]))) { $0 } },
    "answer": list("answer").map { vaultResponseHeaders($0[0] as? [String: String] ?? [:], key: text($0[1])) },
    "key": list("key").map { [or(vaultKeyProblem($0[0])), or(vaultLast4(text($0[0])))] },
    "redact": list("redact").map { c -> String in
        var r = VaultRedactor(key: text(c[0])), whole = Data()
        for piece in c[1] as? [String] ?? [] { whole.append(r.feed(Data(piece.utf8))) }
        whole.append(r.end()); return String(decoding: whole, as: UTF8.self)
    },
    "proxy": list("proxy").map { said(vaultProxyRequest($0[0] as? [String: Any] ?? [:])) { ["url": $0.url, "host": $0.host, "method": $0.method, "body": $0.body?.count ?? -1, "stream": $0.stream] as [String: Any] } },
]
print(String(data: try! JSONSerialization.data(withJSONObject: out, options: [.sortedKeys]), encoding: .utf8)!)
