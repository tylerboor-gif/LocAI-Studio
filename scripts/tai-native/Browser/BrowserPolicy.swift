// LocAI v6.8.7.1 D2 — which addresses LocAI Browser opens. The same rules as scripts/tai-native/browser-policy.mjs,
// which the launcher checks first. HTTPS only (App Transport Security's default); http is refused with that reason;
// loopback http only when started for the fixture pages; no credentials in the address; no other schemes.
import Foundation

struct BrowserURLCheck {
    let ok: Bool
    let code: String
    let reason: String
    let url: URL?
}

let BROWSER_HTTP_REFUSAL = "LocAI Browser opens only secure (https) pages. This address is http, so it was not opened."

func browserCheckURL(_ raw: String, allowLoopback: Bool) -> BrowserURLCheck {
    if raw == "about:blank" { return BrowserURLCheck(ok: true, code: "ok", reason: "", url: URL(string: raw)) }
    guard let u = URL(string: raw), let scheme = u.scheme?.lowercased() else {
        return BrowserURLCheck(ok: false, code: "invalid-url", reason: "That is not a web address.", url: nil)
    }
    if u.user != nil || u.password != nil {
        return BrowserURLCheck(ok: false, code: "credentials-in-url", reason: "Addresses with a name or password in them are not opened.", url: nil)
    }
    let host = (u.host ?? "").lowercased()
    if scheme == "https" {
        return host.isEmpty ? BrowserURLCheck(ok: false, code: "invalid-url", reason: "That is not a web address.", url: nil)
            : BrowserURLCheck(ok: true, code: "ok", reason: "", url: u)
    }
    if scheme == "http" {
        if allowLoopback && (host == "127.0.0.1" || host == "localhost" || host == "::1" || host == "[::1]") {
            return BrowserURLCheck(ok: true, code: "ok", reason: "", url: u)
        }
        return BrowserURLCheck(ok: false, code: "http-refused", reason: BROWSER_HTTP_REFUSAL, url: nil)
    }
    return BrowserURLCheck(ok: false, code: "scheme-refused", reason: "LocAI Browser opens web pages only, not \(scheme) addresses.", url: nil)
}

func browserOrigin(_ url: URL?) -> String {
    guard let u = url, let scheme = u.scheme, let host = u.host else { return "" }
    if let port = u.port { return "\(scheme)://\(host):\(port)" }
    return "\(scheme)://\(host)"
}
