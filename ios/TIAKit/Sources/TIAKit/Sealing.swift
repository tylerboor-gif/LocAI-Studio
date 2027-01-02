/// The second wall round a finished page (the first is its policy): nothing with a network address is ever loaded.
public enum Sealing {
  /// WebKit's rules know no "this or that", so each kind of address has a rule of its own. A list it does not take whole is no wall, and the page then stays shut.
  public static let rules = "[" + ["^https?:", "^wss?:", "^ftp:", "^file:"].map { #"{"trigger":{"url-filter":"\#($0)"},"action":{"type":"block"}}"# }.joined(separator: ",") + "]"
  /// The phone's own policy. The Mac sends one too, and a page must please both.
  public static let deny = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob: data:; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; form-action 'none'; frame-src 'none'; webrtc 'block'; sandbox allow-scripts allow-forms"
  public static func headers(_ policy: String?) -> [String: String] {
    ["Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": policy.map { "\($0), \(deny)" } ?? deny, "Referrer-Policy": "no-referrer", "X-DNS-Prefetch-Control": "off", "Permissions-Policy": "camera=(), microphone=(), geolocation=(), clipboard-read=(), clipboard-write=()"]
  }
}

#if canImport(WebKit)
import OSLog
@preconcurrency import WebKit

/// A finished page, where it reaches nothing: no network, no storage that lasts, nothing of this app. It is here, not among the screens, so that Apple's own engine is asked to show one in a test.
@MainActor public final class SealedWeb: NSObject, WKURLSchemeHandler, WKNavigationDelegate, WKUIDelegate {
  public private(set) var view: WKWebView!
  /// What has happened to it so far, for a test that asks why.
  public private(set) var steps: [String] = [] { didSet { Self.log.notice("sealed: \(self.steps.last ?? "", privacy: .public)") } }
  private static let log = Logger(subsystem: "tia.opened", category: "sealed")
  private let data: Data, headers: [String: String], shut: (String) -> Void; private var began = false

  /// `shut`: it could not be opened, and why, in words for him.
  public init(_ data: Data, headers: [String: String], rules: String? = Sealing.rules, shut: @escaping (String) -> Void) {
    self.data = data; self.headers = headers; self.shut = shut; super.init()
    let c = WKWebViewConfiguration(); c.websiteDataStore = .nonPersistent(); c.setURLSchemeHandler(self, forURLScheme: "sealed"); c.preferences.javaScriptCanOpenWindowsAutomatically = false
    #if os(iOS)
    c.allowsInlineMediaPlayback = true
    #endif
    let v = WKWebView(frame: CGRect(x: 0, y: 0, width: 390, height: 700), configuration: c); v.navigationDelegate = self; v.uiDelegate = self; view = v
    // Under the policy, a second wall. The page is opened only once this stands.
    Task { [weak self] in
      if let rules { guard let l = try? await WKContentRuleListStore.default().compileContentRuleList(forIdentifier: "sealed", encodedContentRuleList: rules) else { self?.end("rules refused"); return }; v.configuration.userContentController.add(l) }
      self?.steps.append("rules stand"); v.load(URLRequest(url: URL(string: "sealed://page/")!))
    }
  }
  private func end(_ why: String) { steps.append(why); shut("This page would not open here. It is still on your Mac.") }

  public func webView(_ v: WKWebView, start t: any WKURLSchemeTask) {
    steps.append("asked \(t.request.url?.absoluteString ?? "")")
    guard let u = t.request.url, u.path() == "/", let r = HTTPURLResponse(url: u, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: headers) else { t.didFailWithError(URLError(.cancelled)); return }
    t.didReceive(r); t.didReceive(data); t.didFinish()
  }
  public func webView(_ v: WKWebView, stop t: any WKURLSchemeTask) { steps.append("stopped") }
  /// It opens once and goes nowhere: not even to itself again.
  public func webView(_ v: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
    steps.append("may it go to \(a.request.url?.absoluteString ?? "")"); if !began, a.request.url?.scheme == "sealed" { began = true; decisionHandler(.allow) } else { decisionHandler(.cancel) }
  }
  public func webView(_ v: WKWebView, requestMediaCapturePermissionFor o: WKSecurityOrigin, initiatedByFrame f: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping @MainActor (WKPermissionDecision) -> Void) { decisionHandler(.deny) }
  public func webView(_ v: WKWebView, didFinish n: WKNavigation!) { steps.append("finished") }
  public func webView(_ v: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: any Error) { end("failed before it began: \(e)") }
  public func webView(_ v: WKWebView, didFail n: WKNavigation!, withError e: any Error) { end("failed: \(e)") }
  public func webViewWebContentProcessDidTerminate(_ v: WKWebView) { end("its process ended") }
}
#endif
