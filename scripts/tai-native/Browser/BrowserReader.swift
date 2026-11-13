// LocAI v6.8.7.1.1 — one hidden page reader inside LocAI Browser (fetchPages: the top 3 results read at once).
//
// A WKWebView that is never put in a window: no second window, nothing on screen, no focus. It shares the task's
// non-persistent data store and applies the same rules as the visible view: HTTPS only (BrowserPolicy.swift), an http
// redirect stopped at the redirect, downloads cancelled, new-window requests kept in this reader, JavaScript dialogs
// answered cancel, camera/microphone denied, uploads refused — each refusal recorded through the controller. When the
// page has loaded, the shared extract.js runs in the "locai" content world and the reader reports once, then is gone.
import Foundation
import AppKit
import WebKit

/// The state of one fetchPages call (main actor only).
@MainActor
final class BrowserFetchBatch {
    var pages: [Int: [String: Any]] = [:]
    var remaining: Int
    var finished = false
    var readers: [BrowserReader] = []
    let started: Double
    init(count: Int, started: Double) { remaining = count; self.started = started }
}

@MainActor
final class BrowserReader: NSObject, WKNavigationDelegate, WKUIDelegate {
    private var webView: WKWebView?
    private var navigation: WKNavigation?
    private var done: (@MainActor ([String: Any]) -> Void)?
    private var requested = ""
    private var started: Double = 0
    private let extract: String
    private let world: WKContentWorld
    private let maxChars: Int
    private let record: @MainActor (String, URL?) -> Void
    private let store: WKWebsiteDataStore
    private let setup: String?
    /// v6.8.7.1.2: how far this page got (requested → provisional → committed → finished → read), reported with a
    /// failure so a receipt can say "timed out before the site answered" from "stalled after the page arrived".
    private(set) var phase = "requested"

    init(store: WKWebsiteDataStore, setup: String?, extract: String, world: WKContentWorld, maxChars: Int, record: @escaping @MainActor (String, URL?) -> Void) {
        self.store = store
        self.setup = setup
        self.extract = extract
        self.world = world
        self.maxChars = maxChars
        self.record = record
    }

    func read(_ raw: String, done: @escaping @MainActor ([String: Any]) -> Void) {
        self.done = done
        requested = raw
        started = brokerNowMs()
        let check = browserCheckURL(raw, allowLoopback: browserAllowLoopback)
        guard check.ok, let url = check.url else {
            record(check.code, URL(string: raw))
            report(["url": raw, "code": check.code])
            return
        }
        let config = WKWebViewConfiguration()
        config.websiteDataStore = store
        if let setup {
            config.userContentController.addUserScript(WKUserScript(source: setup, injectionTime: .atDocumentStart, forMainFrameOnly: true, in: world))
        }
        let wv = WKWebView(frame: NSRect(x: 0, y: 0, width: 1180, height: 820), configuration: config)
        wv.navigationDelegate = self
        wv.uiDelegate = self
        webView = wv
        navigation = wv.load(URLRequest(url: url))
        Task { @MainActor [weak self] in
            try? await Task.sleep(nanoseconds: UInt64(BROWSER_LOAD_DEADLINE_MS) * 1_000_000)
            guard let self else { return }
            // lateMs: how long after its deadline this timer actually ran. More than a second means LocAI Browser's main
            // thread was blocked (for example by a system dialog), not that the site was slow.
            let late = Int(brokerNowMs() - self.started) - BROWSER_LOAD_DEADLINE_MS
            // v6.8.7.1.3 (browse-b b0ddf101: page 3 "stalled after page arrived", main thread not blocked): the page is
            // here but something on it never finished loading. Read what has arrived, marked partial, instead of nothing.
            if self.phase == "committed", let wv = self.webView { self.readPage(wv, partial: true, lateMs: max(0, late), readOn: "deadline"); return }
            self.report(["url": raw, "code": "load-timeout", "phase": self.phase, "lateMs": max(0, late)])
        }
    }

    /// The batch's budget ended or LocAI Browser closed: stop loading and report nothing more.
    func stop() {
        done = nil
        teardown()
    }

    private func teardown() {
        webView?.stopLoading()
        webView?.navigationDelegate = nil
        webView?.uiDelegate = nil
        webView = nil
        navigation = nil
    }

    private func report(_ result: [String: Any]) {
        guard let d = done else { return }
        done = nil
        var r = result
        r["fetchMs"] = Int(brokerNowMs() - started)
        teardown()
        d(r)
    }

    /// v6.8.7.2 Gate 0 (Ty's browse-b on 5ccacf9a: all three parallel pages partial at ~12.7 s, while the same pages load
    /// in about a second in the visible view): a hidden reader is not in a window, and WebKit may never report "finished
    /// loading" for it (subresources and timers of an unseen page are throttled). The text is there once the document is
    /// parsed, so after commit the reader also watches `document.readyState`: "complete" reads at once; "interactive"
    /// held for 1.5 s reads too. `readOn` says which route ended each read (did-finish, ready-complete, dom-interactive,
    /// deadline) and `readyState` what the page said, so the receipt names the cause per page.
    private func watchReadiness(_ wv: WKWebView) {
        Task { @MainActor [weak self, weak wv] in
            var interactiveSince: Double? = nil
            while let self, let wv, self.done != nil, self.phase == "committed" {
                let state = (try? await wv.callAsyncJavaScript("return document.readyState", arguments: [:], in: nil, contentWorld: self.world)) as? String
                guard self.done != nil, self.phase == "committed" else { return }
                if state == "complete" { self.readPage(wv, readOn: "ready-complete", readyState: "complete"); return }
                if state == "interactive" {
                    let t = brokerNowMs(); interactiveSince = interactiveSince ?? t
                    if t - (interactiveSince ?? t) >= 1500 { self.readPage(wv, readOn: "dom-interactive", readyState: "interactive"); return }
                }
                try? await Task.sleep(nanoseconds: 250_000_000)
            }
        }
    }

    private func readPage(_ wv: WKWebView, partial: Bool = false, lateMs: Int = 0, readOn: String = "did-finish", readyState: String? = nil) {
        guard phase != "finished" else { return }   // one read per page, whichever route gets there first
        phase = "finished"
        let loadMs = Int(brokerNowMs() - started)
        // Reading never waits more than 4 s: a page whose script keeps the reader busy is reported, not waited on.
        Task { @MainActor [weak self] in
            try? await Task.sleep(nanoseconds: 4_000_000_000)
            self?.report(["url": self?.requested ?? "", "code": "load-timeout", "phase": "finished", "lateMs": lateMs])
        }
        Task { @MainActor [weak self] in
            guard let self, self.done != nil else { return }
            do {
                let value = try await wv.callAsyncJavaScript(self.extract, arguments: ["maxChars": self.maxChars], in: nil, contentWorld: self.world)
                guard var r = value as? [String: Any] else { self.report(["url": self.requested, "code": "script-result"]); return }
                r["loadMs"] = loadMs
                if partial { r["partial"] = true; r["lateMs"] = lateMs }
                r["readOn"] = readOn
                if let readyState { r["readyState"] = readyState }
                else if let rs = (try? await wv.callAsyncJavaScript("return document.readyState", arguments: [:], in: nil, contentWorld: self.world)) as? String { r["readyState"] = rs }
                r["origin"] = browserOrigin(wv.url)
                if r["url"] == nil { r["url"] = wv.url?.absoluteString ?? self.requested }
                if r["title"] == nil { r["title"] = wv.title ?? "" }
                r["requested"] = self.requested
                self.report(r)
            } catch {
                self.report(["url": self.requested, "code": "script-failed"])
            }
        }
    }

    // ── WKNavigationDelegate: the same rules as the visible view ───────────────────────────────
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction) async -> WKNavigationActionPolicy {
        let url = navigationAction.request.url
        if navigationAction.shouldPerformDownload { record("download-refused", url); return .cancel }
        let isMain = navigationAction.targetFrame?.isMainFrame ?? true
        if navigationAction.targetFrame == nil { record("new-window-same-view", url); return .cancel }
        let raw = url?.absoluteString ?? ""
        if raw == "about:blank" || raw.hasPrefix("about:srcdoc") || url?.scheme == "data" && !isMain || url?.scheme == "blob" && !isMain { return .allow }
        let check = browserCheckURL(raw, allowLoopback: browserAllowLoopback)
        if !check.ok {
            record(check.code, url)
            if isMain { report(["url": requested, "code": check.code]) }
            return .cancel
        }
        return .allow
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse) async -> WKNavigationResponsePolicy {
        let http = navigationResponse.response as? HTTPURLResponse
        let disposition = (http?.value(forHTTPHeaderField: "Content-Disposition") ?? "").lowercased()
        if !navigationResponse.canShowMIMEType || disposition.hasPrefix("attachment") {
            record("download-refused", navigationResponse.response.url)
            if navigationResponse.isForMainFrame { report(["url": requested, "code": "download-refused"]) }
            return .cancel
        }
        return .allow
    }

    func webView(_ webView: WKWebView, didReceiveServerRedirectForProvisionalNavigation navigation: WKNavigation!) {
        let url = webView.url
        let check = browserCheckURL(url?.absoluteString ?? "", allowLoopback: browserAllowLoopback)
        if !check.ok {
            record(check.code, url)
            webView.stopLoading()
            report(["url": requested, "code": check.code])
        }
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        guard navigation === self.navigation, phase == "requested" else { return }
        phase = "provisional"
    }

    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        guard navigation === self.navigation else { return }
        phase = "committed"
        watchReadiness(webView)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard navigation === self.navigation else { return }
        readPage(webView)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        guard navigation === self.navigation else { return }
        report(["url": requested, "code": "load-failed", "phase": phase])
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        guard navigation === self.navigation else { return }
        let ns = error as NSError
        let code = ns.domain == NSURLErrorDomain && ns.code == NSURLErrorAppTransportSecurityRequiresSecureConnection ? "http-refused" : "load-failed"
        if code == "http-refused" { record(code, webView.url) }
        report(["url": requested, "code": code, "phase": phase])
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        report(["url": requested, "code": "content-ended", "phase": phase])
    }

    // v6.8.7.1.3 (Ty, Q1 option A): WebKit's older private route for the WebCrypto master key. The data-store delegate
    // (BrowserCryptoKey.swift) is the main one; both answer with this launch's in-memory key, never the keychain.
    @objc(_webCryptoMasterKeyForWebView:completionHandler:)
    func locaiWebCryptoMasterKey(_ webView: WKWebView, completionHandler: @escaping (NSData?) -> Void) {
        BrowserCryptoKey.shared.answer(completionHandler)
    }
    @objc(_webCryptoMasterKeyForWebView:)
    func locaiWebCryptoMasterKeyNow(_ webView: WKWebView) -> NSData? {
        var key: NSData?
        BrowserCryptoKey.shared.answer { key = $0 }
        return key
    }

    // ── WKUIDelegate: every request a page makes is refused and recorded ───────────────────────
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        record("new-window-same-view", navigationAction.request.url)
        return nil
    }

    // v6.8.7.1.2: the completion-handler forms, not the async ones. With `async -> String?` the Mac's page received the
    // string "null" from prompt (browser-sim, ci receipt 1da9d7eb: `answered:"null":string`), which is an answer. Each
    // carries its Objective-C selector so WebKit always finds it. completionHandler(nil) is JavaScript's null.
    @objc(webView:runJavaScriptAlertPanelWithMessage:initiatedByFrame:completionHandler:)
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor @Sendable () -> Void) {
        record("alert-dismissed", webView.url)
        completionHandler()
    }

    @objc(webView:runJavaScriptConfirmPanelWithMessage:initiatedByFrame:completionHandler:)
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor @Sendable (Bool) -> Void) {
        record("confirm-cancelled", webView.url)
        completionHandler(false)
    }

    @objc(webView:runJavaScriptTextInputPanelWithPrompt:defaultText:initiatedByFrame:completionHandler:)
    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor @Sendable (String?) -> Void) {
        record("prompt-cancelled", webView.url)
        completionHandler(nil)
    }

    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType) async -> WKPermissionDecision {
        record("media-denied", webView.url)
        return .deny
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo) async -> [URL]? {
        record("upload-refused", webView.url)
        return nil
    }
}
