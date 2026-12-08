// LocAI v6.8.7.1 D2 — the `browser` broker module: one WKWebView in one window, Read tier.
//
// Operations: status, open {url, taskId}, navigate {url}, back, observe, extract, results {engine}, act {observationId, ref, kind, value?}, snapshot {purpose}, close,
// fetchPages {urls, taskId, maxChars, budgetMs} (v6.8.7.1.1: up to 3 pages read at once in hidden readers, BrowserReader.swift).
// (highlight arrives with Show me; act with the Interact tier: both refuse until then.)
//
// Rules held here, not by any model:
//   • one non-persistent data store per task: no cookies kept between tasks;
//   • HTTPS only (BrowserPolicy.swift); an http page is refused with that reason;
//   • every LocAI page script runs in the isolated "locai" content world, so page scripts cannot see or alter it;
//   • refused and recorded: downloads (cancelled), camera/microphone requests (denied), file uploads (none chosen),
//     new-window requests (loaded in the same view), JavaScript confirm/prompt (answered cancel), alert (dismissed);
//   • the window opens without taking focus (orderFront, never activate) and its title starts with "TIA · " (v6.8.8 Gate A2: her name, Ty 11-22);
//   • TAI never sends real mouse or key events to this window, so every real one is the owner: it is counted and makes
//     every earlier observation stale.
import Foundation
import AppKit
import WebKit
import Security

var browserExchangeDir = ""
var browserAllowLoopback = false
/// v6.8.8.6 session 6B (E5): true only when the launcher started this LocAI Browser for the booking service
/// (`--commit-presses 1`, main.swift). Otherwise a step called `commit` is checked as `interact`, so a press the page makes
/// commit is refused in the page whoever asked.
var browserAcceptsCommit = false
var browserEventSink: (([String: Any]) -> Void)?

let BROWSER_MAX_ELEMENTS = 150
let BROWSER_OBSERVATION_TTL_MS: Double = 10_000
let BROWSER_LOAD_DEADLINE_MS = 12_000
let BROWSER_EXTRACT_MAX_CHARS = 60_000
let BROWSER_LIVE_WIDTH: Double = 640

struct BrowserLoadOutcome: Sendable {
    let loaded: Bool
    let code: String
    let message: String
}

final class BrowserModule: BrokerModule {
    let id = "browser"
    let version = "1"
    private var controller: BrowserController?

    func manifest() -> [String: Any] {
        ["id": id, "version": version,
         "operations": ["status", "open", "navigate", "back", "observe", "stale", "highlight", "extract", "results", "act", "snapshot", "show", "close", "fetchPages"],
         "readiness": "ready", "permission": "not-required", "osGating": ["minimum": "26.0"], "app": "browser",
         "dataStore": "non-persistent", "httpsOnly": true, "loopbackFixtures": browserAllowLoopback, "tiers": browserAcceptsCommit ? ["read", "interact", "commit"] : ["read", "interact"],
         "webCryptoKey": BrowserCryptoKey.hookAvailable ? "in-memory" : "hook-missing",
         "maxElements": BROWSER_MAX_ELEMENTS, "observationTtlMs": Int(BROWSER_OBSERVATION_TTL_MS)]
    }

    func invoke(_ call: BrokerCall) {
        Task { @MainActor [weak self] in
            guard let self else { call.fail("unavailable", "LocAI Browser is shutting down.", .unavailable); return }
            if self.controller == nil { self.controller = BrowserController() }
            self.controller?.handle(call)
        }
    }

    func shutdown() {
        Task { @MainActor [weak self] in self?.controller?.closeWindow(reason: "shutdown") }
    }
}

@MainActor
final class BrowserController: NSObject, WKNavigationDelegate, WKUIDelegate, NSWindowDelegate {
    private var window: NSWindow?
    private var webView: WKWebView?
    private let world = WKContentWorld.world(name: "locai")
    private var taskId = ""
    /// v6.8.8.6 session 6 (H5): the site whose kept data store this window uses ("" for none: a fresh, empty store).
    private var keptSite = ""
    private var navigationRevision = 0
    private var ownerRevision = 0
    private var ownerInputs = 0
    // v6.8.7.1.1 takeover probe: every event the local monitor saw, those in another window or none, and owner-input
    // events handed to the launcher. With ownerInputs these name the layer where a click went missing.
    private var monitorEventsSeen = 0
    private var monitorEventsOtherWindow = 0
    private var ownerEventsSent = 0
    private var lastOwnerInputMs: Double = 0
    private var lastStatus = 0
    private var refusals: [[String: Any]] = []
    private var refusalCounts: [String: Int] = [:]
    private var observations: [String: (nav: Int, owner: Int, dom: Int, url: String, expires: Double)] = [:]
    // Each wait belongs to the navigation it started (load / goBack return it). Events for any other navigation, such as
    // a late failure from an earlier, refused page, never finish it (first macOS 26 run: they did).
    private var waiters: [(id: Int, nav: WKNavigation?, cont: CheckedContinuation<BrowserLoadOutcome, Never>)] = []
    private var waiterSeq = 0
    private var monitor: Any?
    private var scripts: [String: String] = [:]

    // ── dispatch ───────────────────────────────────────────────────────────────────────────────
    func handle(_ call: BrokerCall) {
        switch call.op {
        case "status": call.finish(statusFacts())
        case "open": open(call)
        case "navigate": navigate(call)
        case "back": back(call)
        case "observe": observe(call)
        case "stale": stale(call)
        case "extract": extract(call)
        case "results": results(call)
        case "snapshot": snapshot(call)
        case "close": closeWindow(reason: "close"); call.finish(["closed": true])
        case "highlight": highlight(call)
        case "show": let shown = showWindow(); call.finish(["shown": shown, "reason": window == nil ? "no-window" : shown ? "shown" : "not-visible"])
        case "act": act(call)
        case "fetchPages": fetchPages(call)
        default: call.fail("unknown-op", "LocAI Browser has no operation \(call.op).", .invalid)
        }
    }

    private func script(_ name: String) -> String? {
        if let s = scripts[name] { return s }
        guard let url = Bundle.main.url(forResource: name, withExtension: "js"), let s = try? String(contentsOf: url, encoding: .utf8) else { return nil }
        // v6.8.8.6 session 6 (H2): act.js runs after the one commit rule set (scripts/tai-native/commit-rules.mjs, a bundle
        // resource), so the press is checked here with the same rules the host used. Without the rules, act.js refuses.
        if name == "act" {
            guard let r = Bundle.main.url(forResource: "commit-rules", withExtension: "mjs"), let rules = try? String(contentsOf: r, encoding: .utf8) else { return nil }
            let body = ("\n" + rules).replacingOccurrences(of: "\nexport ", with: "\n") + "\n" + s
            scripts[name] = body
            return body
        }
        scripts[name] = s
        return s
    }

    // ── window and view ────────────────────────────────────────────────────────────────────────
    private func ensureWebView() -> WKWebView? {
        if let wv = webView { return wv }
        let config = WKWebViewConfiguration()
        config.websiteDataStore = keptSite.isEmpty ? browserNewDataStore() : browserSiteDataStore(keptSite)   // v6.8.7.1.3: in-memory WebCrypto master key attached; H5: a site's kept store only when Ty turned it on
        if let setup = script("setup") {
            config.userContentController.addUserScript(WKUserScript(source: setup, injectionTime: .atDocumentStart, forMainFrameOnly: true, in: world))
        }
        let frame = NSRect(x: 0, y: 0, width: 1180, height: 820)
        let wv = WKWebView(frame: frame, configuration: config)
        wv.navigationDelegate = self
        wv.uiDelegate = self
        let win = NSWindow(contentRect: NSRect(x: 140, y: 140, width: 1180, height: 820), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        win.isReleasedWhenClosed = false
        win.contentView = wv
        win.title = "TIA · LocAI Browser"
        win.delegate = self
        win.orderFront(nil)   // never activate and never make key: the window opens without taking focus
        window = win
        webView = wv
        installOwnerMonitor()
        return wv
    }

    func closeWindow(reason: String) {
        resolveAll(BrowserLoadOutcome(loaded: false, code: "closed", message: "LocAI Browser's window was closed."))
        for r in readers { r.stop() }
        readers.removeAll()
        let w = window
        webView?.stopLoading()
        webView?.navigationDelegate = nil
        webView?.uiDelegate = nil
        webView = nil
        window = nil
        observations.removeAll()
        w?.delegate = nil
        w?.close()
    }

    func windowWillClose(_ notification: Notification) {
        guard (notification.object as? NSWindow) === window else { return }
        browserEventSink?(["type": "window-closed", "by": "owner", "at": Int(brokerNowMs())])
        resolveAll(BrowserLoadOutcome(loaded: false, code: "closed-by-owner", message: "You closed LocAI Browser's window."))
        webView = nil
        window = nil
        observations.removeAll()
    }

    /// Every real mouse or key event in this window is the owner's (TAI never sends one). It is counted, reported, and
    /// makes every earlier observation stale.
    private func installOwnerMonitor() {
        if monitor != nil { return }
        monitor = NSEvent.addLocalMonitorForEvents(matching: [.leftMouseDown, .rightMouseDown, .otherMouseDown, .keyDown, .scrollWheel]) { [weak self] event in
            MainActor.assumeIsolated {
                guard let self else { return }
                self.monitorEventsSeen += 1
                guard let w = self.window, event.window === w else { self.monitorEventsOtherWindow += 1; return }
                self.ownerInputs += 1
                self.ownerRevision += 1
                self.lastOwnerInputMs = brokerNowMs()
                if let sink = browserEventSink {
                    sink(["type": "owner-input", "kind": event.type == .keyDown ? "key" : event.type == .scrollWheel ? "scroll" : "pointer", "at": Int(self.lastOwnerInputMs), "count": self.ownerInputs])
                    self.ownerEventsSent += 1
                }
            }
            return event
        }
    }

    // ── facts ──────────────────────────────────────────────────────────────────────────────────
    private func pageFacts() -> [String: Any] {
        let url = webView?.url
        return ["url": url?.absoluteString ?? "", "origin": browserOrigin(url), "title": webView?.title ?? "",
                "canGoBack": webView?.canGoBack ?? false, "statusCode": lastStatus, "taskId": taskId,
                "navigationRevision": navigationRevision, "ownerInputs": ownerInputs]
    }

    private func statusFacts() -> [String: Any] {
        var f = pageFacts()
        f["open"] = webView != nil
        f["loading"] = webView?.isLoading ?? false
        f["refusals"] = refusalCounts
        f["recentRefusals"] = Array(refusals.suffix(10))
        f["windowFocused"] = window?.isKeyWindow ?? false
        f["windowTitle"] = window?.title ?? ""
        f["dataStore"] = keptSite.isEmpty ? "non-persistent" : "kept-for-site"
        f["lastOwnerInputAt"] = lastOwnerInputMs > 0 ? (Int(lastOwnerInputMs) as Any) : (NSNull() as Any)
        f["monitorInstalled"] = monitor != nil
        f["monitorEventsSeen"] = monitorEventsSeen
        f["monitorEventsOtherWindow"] = monitorEventsOtherWindow
        f["ownerEventsSent"] = ownerEventsSent
        f["appActive"] = NSApplication.shared.isActive
        f["windowVisible"] = window?.isVisible ?? false
        f["readers"] = readers.count
        for (k, v) in BrowserCryptoKey.shared.facts { f[k] = v }
        return f
    }

    private func record(_ kind: String, _ url: URL?) {
        refusalCounts[kind, default: 0] += 1
        let entry: [String: Any] = ["kind": kind, "origin": browserOrigin(url), "at": Int(brokerNowMs())]
        refusals.append(entry)
        if refusals.count > 50 { refusals.removeFirst(refusals.count - 50) }
        browserEventSink?(["type": "refusal", "kind": kind, "origin": browserOrigin(url), "at": entry["at"] ?? 0])
    }

    // ── loading ────────────────────────────────────────────────────────────────────────────────
    private func waitForLoad(_ nav: WKNavigation?) async -> BrowserLoadOutcome {
        waiterSeq += 1
        let id = waiterSeq
        return await withCheckedContinuation { (cont: CheckedContinuation<BrowserLoadOutcome, Never>) in
            waiters.append((id: id, nav: nav, cont: cont))
            DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(BROWSER_LOAD_DEADLINE_MS)) { [weak self] in
                MainActor.assumeIsolated { self?.resolve(id, BrowserLoadOutcome(loaded: false, code: "load-timeout", message: "The page did not finish loading within 12 seconds.")) }
            }
        }
    }
    private func resolve(_ id: Int, _ outcome: BrowserLoadOutcome) {
        guard let i = waiters.firstIndex(where: { $0.id == id }) else { return }
        let w = waiters.remove(at: i)
        w.cont.resume(returning: outcome)
    }
    /// Finish only the waits that belong to this navigation.
    private func resolve(for navigation: WKNavigation?, _ outcome: BrowserLoadOutcome) {
        guard let navigation else { return }
        let mine = waiters.filter { $0.nav === navigation }
        waiters.removeAll { $0.nav === navigation }
        for w in mine { w.cont.resume(returning: outcome) }
    }
    /// A policy refusal arrives without its navigation; it belongs to the newest load (an older one was interrupted).
    private func resolveLatest(_ outcome: BrowserLoadOutcome) {
        guard let w = waiters.popLast() else { return }
        w.cont.resume(returning: outcome)
    }
    private func resolveAll(_ outcome: BrowserLoadOutcome) {
        let all = waiters
        waiters = []
        for w in all { w.cont.resume(returning: outcome) }
    }

    private func load(_ url: URL, into wv: WKWebView, call: BrokerCall) {
        let started = brokerNowMs()
        observations.removeAll()
        resolveAll(BrowserLoadOutcome(loaded: false, code: "interrupted", message: "A newer page load replaced this one."))
        let nav = wv.load(URLRequest(url: url))
        Task { @MainActor [weak self] in
            guard let self else { return }
            let outcome = await self.waitForLoad(nav)
            if call.finished { return }
            if outcome.loaded {
                var f = self.pageFacts()
                f["loadMs"] = Int(brokerNowMs() - started)
                call.finish(f)
            } else {
                let cls: BrokerResultClass = outcome.code == "load-timeout" ? .deadline : outcome.code.hasSuffix("-refused") ? .refused : .error
                call.fail(outcome.code, outcome.message, cls, details: self.pageFacts())
            }
        }
    }

    private func checked(_ call: BrokerCall) -> URL? {
        let raw = (call.args["url"] as? String) ?? ""
        let check = browserCheckURL(raw, allowLoopback: browserAllowLoopback)
        guard check.ok, let url = check.url else {
            record(check.code, URL(string: raw))
            call.fail(check.code, check.reason, .refused)
            return nil
        }
        return url
    }

    private func open(_ call: BrokerCall) {
        guard let url = checked(call) else { return }
        let task = String(((call.args["taskId"] as? String) ?? "").prefix(100))
        // H5: a kept store only for the very site being opened, over https, when the host passes it (Ty turned it on).
        let keep = (call.args["keepSignedIn"] as? String) ?? ""
        let kept = !keep.isEmpty && url.scheme?.lowercased() == "https" && browserOrigin(url) == keep ? keep : ""
        // A new task starts with a fresh, empty data store: nothing from the previous task's pages is kept.
        if webView != nil && (task != taskId || kept != keptSite) { closeWindow(reason: "new-task") }
        taskId = task
        keptSite = kept
        guard let wv = ensureWebView() else { call.fail("unavailable", "LocAI Browser could not open its window.", .unavailable); return }
        load(url, into: wv, call: call)
    }

    private func navigate(_ call: BrokerCall) {
        guard let wv = webView else { call.fail("not-open", "LocAI Browser has no page open.", .refused); return }
        guard let url = checked(call) else { return }
        load(url, into: wv, call: call)
    }

    private func back(_ call: BrokerCall) {
        guard let wv = webView else { call.fail("not-open", "LocAI Browser has no page open.", .refused); return }
        guard wv.canGoBack else { call.fail("no-history", "There is no earlier page to go back to.", .refused); return }
        let started = brokerNowMs()
        observations.removeAll()
        resolveAll(BrowserLoadOutcome(loaded: false, code: "interrupted", message: "A newer page load replaced this one."))
        let nav = wv.goBack()
        Task { @MainActor [weak self] in
            guard let self else { return }
            let outcome = await self.waitForLoad(nav)
            if call.finished { return }
            var f = self.pageFacts()
            f["loadMs"] = Int(brokerNowMs() - started)
            outcome.loaded ? call.finish(f) : call.fail(outcome.code, outcome.message, .error, details: f)
        }
    }

    // ── reading ────────────────────────────────────────────────────────────────────────────────
    private func runScript(_ name: String, _ args: [String: Any]) async throws -> [String: Any] {
        guard let wv = webView else { throw BrowserFailure(code: "not-open", message: "LocAI Browser has no page open.") }
        guard let body = script(name) else { throw BrowserFailure(code: "script-missing", message: "LocAI Browser's \(name) script is missing from the app bundle.") }
        let value = try await wv.callAsyncJavaScript(body, arguments: args, in: nil, contentWorld: world)
        guard let dict = value as? [String: Any] else { throw BrowserFailure(code: "script-result", message: "The \(name) script returned no result.") }
        return dict
    }

    private func observe(_ call: BrokerCall) {
        let oid = "obs-" + UUID().uuidString.replacingOccurrences(of: "-", with: "").prefix(16).lowercased()
        let nav = navigationRevision, owner = ownerRevision, started = brokerNowMs()
        Task { @MainActor [weak self] in
            guard let self else { return }
            do {
                var r = try await self.runScript("observe", ["observationId": oid, "maxElements": BROWSER_MAX_ELEMENTS])
                if call.finished { return }
                let captured = brokerNowMs()
                let dom = (r["domRevision"] as? Int) ?? 0
                self.observations[oid] = (nav: nav, owner: owner, dom: dom, url: (r["url"] as? String) ?? "", expires: captured + BROWSER_OBSERVATION_TTL_MS)
                if self.observations.count > 3, let oldest = self.observations.min(by: { $0.value.expires < $1.value.expires })?.key { self.observations[oldest] = nil }
                r["observationId"] = oid
                r["capturedAt"] = Int(captured)
                r["expiresAt"] = Int(captured + BROWSER_OBSERVATION_TTL_MS)
                r["navigationRevision"] = nav
                r["ownerRevision"] = owner
                r["source"] = "locai-browser-dom"
                r["observeMs"] = Int(captured - started)
                r["origin"] = browserOrigin(self.webView?.url)
                call.finish(r)
            } catch let e as BrowserFailure { call.fail(e.code, e.message, .error) }
            catch { call.fail("script-failed", "The page could not be observed: \(error.localizedDescription)", .error) }
        }
    }

    /// Is an observation still current? Navigation, a URL change, a DOM change (the locai-world revision counter), owner
    /// input or expiry make it stale. Used by highlight and act (later gates) and reported by `stale` for the probe.
    func staleReason(_ oid: String) async -> String? {
        guard let o = observations[oid] else { return "unknown-observation" }
        if brokerNowMs() > o.expires { return "expired" }
        if o.nav != navigationRevision { return "navigated" }
        if o.owner != ownerRevision { return "owner-input" }
        if (webView?.url?.absoluteString ?? "") != o.url { return "url-changed" }
        guard let wv = webView else { return "not-open" }
        let dom = (try? await wv.callAsyncJavaScript("return (window.__locai && window.__locai.domRevision) || 0", arguments: [:], in: nil, contentWorld: world)) as? Int
        if dom == nil { return "unknown-dom" }
        if dom != o.dom { return "dom-changed" }
        if o.nav != navigationRevision || o.owner != ownerRevision { return o.nav != navigationRevision ? "navigated" : "owner-input" }
        return nil
    }

    private func stale(_ call: BrokerCall) {
        let oid = (call.args["observationId"] as? String) ?? ""
        Task { @MainActor [weak self] in
            guard let self else { return }
            let reason = await self.staleReason(oid)
            if call.finished { return }
            call.finish(["observationId": oid, "stale": reason.map { $0 as Any } ?? (NSNull() as Any)])
        }
    }

    /// D4: draw the ring on one element of a current observation (after scrolling it into view). A stale observation is
    /// refused and nothing is drawn. `clear` removes the ring.
    private func highlight(_ call: BrokerCall) {
        let oid = (call.args["observationId"] as? String) ?? "", ref = (call.args["ref"] as? String) ?? "", clear = (call.args["clear"] as? Bool) ?? false
        Task { @MainActor [weak self] in
            guard let self else { return }
            if !clear, let why = await self.staleReason(oid) { call.fail("stale-observation", "The page changed since TIA looked (\(why)). Nothing was highlighted.", .refused, details: ["stale": why]); return }
            do {
                let r = try await self.runScript("highlight", ["observationId": oid, "ref": ref, "clear": clear])
                if call.finished { return }
                if let e = r["error"] as? String { call.fail(e, "That element is not on the page any more.", .refused); return }
                call.finish(r)
            } catch let e as BrowserFailure { call.fail(e.code, e.message, .error) }
            catch { call.fail("script-failed", "The highlight could not be drawn: \(error.localizedDescription)", .error) }
        }
    }

    /// v6.8.7.1 D2 (Gate 5, Interact tier): one script-driven step on an element of a CURRENT observation. The host has
    /// already decided the tier (commit-rules.mjs); v6.8.8.6 session 6 (H2) checks it again inside the page with the same
    /// rules (act.js after commit-rules.mjs) and refuses a commit step the host called interact, and every payment step.
    /// The launcher checked the task's `browser-interact` approval, bound to
    /// this task and origin. Here: the page must still be that task and origin; the ring is drawn; the telegraph delay
    /// passes (LocAI's Stop cancels this call during it); staleness is checked again; then act.js runs. No coordinate
    /// clicks, no synthesized mouse or key events.
    private func act(_ call: BrokerCall) {
        let oid = (call.args["observationId"] as? String) ?? "", ref = (call.args["ref"] as? String) ?? ""
        let kind = (call.args["kind"] as? String) ?? "", value = (call.args["value"] as? String) ?? ""
        let telegraph = min(2000, max(0, (call.args["telegraphMs"] as? Int) ?? 700))
        let expectedOrigin = (call.args["expectedOrigin"] as? String) ?? "", expectedTask = (call.args["taskId"] as? String) ?? ""
        // H2: what the host called the step. E5: `commit` counts only in the booking service's own browser.
        let hostTier = (call.args["tier"] as? String) == "commit" && browserAcceptsCommit ? "commit" : "interact"
        guard ["press", "type", "select", "scroll"].contains(kind) else { call.fail("invalid", "Unknown step kind.", .invalid); return }
        Task { @MainActor [weak self] in
            guard let self else { return }
            if browserOrigin(self.webView?.url) != expectedOrigin || expectedTask != self.taskId { call.fail("origin-changed", "The page is no longer the site and task you approved. Nothing was done.", .refused); return }
            if kind != "scroll" {
                if let why = await self.staleReason(oid) { call.fail("stale-observation", "The page changed since TIA looked (\(why)). Nothing was done.", .refused, details: ["stale": why]); return }
                _ = try? await self.runScript("highlight", ["observationId": oid, "ref": ref, "clear": false])
            }
            // v6.8.7.2 Gate 0: owner input during the pause wins over every other staleness reason. On Ty's browse-b
            // (5ccacf9a) his clicks landed, but the look had meanwhile left the observation cache, so the step ended as
            // "unknown-observation" instead of a takeover. The owner's revision is compared directly, not through the look.
            let ownerAtStart = self.ownerRevision
            try? await Task.sleep(nanoseconds: UInt64(telegraph) * 1_000_000)
            if call.finished { _ = try? await self.runScript("highlight", ["observationId": oid, "ref": ref, "clear": true]); return }   // Stop during the delay: nothing happens
            if kind != "scroll", let why = self.ownerRevision != ownerAtStart ? "owner-input" : await self.staleReason(oid) {
                _ = try? await self.runScript("highlight", ["observationId": oid, "ref": ref, "clear": true])
                call.fail("stale-observation", "The page changed during the pause (\(why)). Nothing was done.", .refused, details: ["stale": why]); return
            }
            do {
                var r = try await self.runScript("act", ["observationId": oid, "ref": ref, "kind": kind, "value": value, "tier": hostTier])
                if call.finished { return }
                if let e = r["error"] as? String {
                    let why = e == "site-ignored-input" ? "The site ignored the input." : e == "commit-tier" ? "That step needs you. The page makes it a commit step, so LocAI Browser did not do it." : e == "payment-is-his" ? "That step takes payment. It is yours, so LocAI Browser did not do it." : "That step could not be done (\(e))."
                    call.fail(e, why, .refused, details: ["rules": (r["rules"] as? [String]) ?? []]); return
                }
                for (k, v) in self.pageFacts() { r[k] = v }
                r["telegraphMs"] = telegraph
                call.finish(r)
            } catch let e as BrowserFailure { call.fail(e.code, e.message, .error) }
            catch { call.fail("script-failed", "The step could not be done: \(error.localizedDescription)", .error) }
        }
    }

    // v6.8.7.1.1: read up to 3 pages at once, each in its own hidden reader (a WKWebView in no window), all sharing this
    // task's non-persistent data store and the same address rules and refusals. One budget for the whole batch; a page
    // still loading when it ends is reported as `budget`. Pages come back in the order asked.
    private var readers: [BrowserReader] = []
    private func fetchPages(_ call: BrokerCall) {
        let urls = Array(((call.args["urls"] as? [String]) ?? []).prefix(3))
        let maxChars = min(BROWSER_EXTRACT_MAX_CHARS, max(1000, (call.args["maxChars"] as? Int) ?? BROWSER_EXTRACT_MAX_CHARS))
        let budgetMs = min(20_000, max(1_000, (call.args["budgetMs"] as? Int) ?? 20_000))
        let task = String(((call.args["taskId"] as? String) ?? "").prefix(100))
        guard !urls.isEmpty else { call.finish(["pages": [Any](), "fetchMs": 0, "parallel": 0]); return }
        guard let extractJs = script("extract") else { call.fail("script-missing", "LocAI Browser's extract script is missing from the app bundle.", .error); return }
        // This task's store when its page is open; otherwise a fresh, empty one shared by this batch only.
        let store = (task == taskId ? webView?.configuration.websiteDataStore : nil) ?? browserNewDataStore()
        let batch = BrowserFetchBatch(count: urls.count, started: brokerNowMs())
        let finish: @MainActor () -> Void = { [weak self] in
            guard !batch.finished else { return }
            batch.finished = true
            for r in batch.readers { r.stop() }
            self?.readers.removeAll { r in batch.readers.contains { $0 === r } }
            if call.finished { return }
            // v6.8.7.1.2: a page still loading at the budget says how far it got, and how late the budget timer ran.
            let late = max(0, Int(brokerNowMs() - batch.started) - budgetMs)
            let ordered: [[String: Any]] = (0..<urls.count).map { i in
                var p = batch.pages[i] ?? ["url": urls[i], "code": "budget"]
                if (p["code"] as? String) == "budget" { p["phase"] = batch.readers[i].phase; p["lateMs"] = late }
                return p
            }
            call.finish(["pages": ordered, "fetchMs": Int(brokerNowMs() - batch.started), "parallel": urls.count])
        }
        for (i, raw) in urls.enumerated() {
            batch.pages[i] = ["url": raw, "code": "budget"]
            let reader = BrowserReader(store: store, setup: script("setup"), extract: extractJs, world: world, maxChars: maxChars,
                                       record: { [weak self] kind, url in self?.record(kind, url) })
            batch.readers.append(reader)
            readers.append(reader)
            reader.read(raw) { result in
                batch.pages[i] = result
                batch.remaining -= 1
                if batch.remaining == 0 { finish() }
            }
        }
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: UInt64(budgetMs) * 1_000_000)
            finish()
        }
    }

    /// The owner clicked TAI's live thumbnail: bring the real window forward. The only place LocAI Browser activates.
    /// v6.8.7.1.3 (Ty: clicking the thumbnail did not show the window): since macOS 14 an app that is not frontmost may be
    /// refused activation, and ordering the window front as key then leaves it behind LocAI's. orderFrontRegardless puts it in
    /// front whether or not activation is granted; a minimized window is restored. False when there is no window (LocAI
    /// Browser quit after a minute unused, or the window was closed): the caller says so instead of doing nothing.
    @discardableResult
    func showWindow() -> Bool {
        guard let w = window else { return false }
        if w.isMiniaturized { w.deminiaturize(nil) }
        w.orderFrontRegardless()
        w.makeKey()
        NSApplication.shared.activate()
        return w.isVisible
    }

    private func extract(_ call: BrokerCall) {
        let started = brokerNowMs()
        let maxChars = min(BROWSER_EXTRACT_MAX_CHARS, max(1000, (call.args["maxChars"] as? Int) ?? BROWSER_EXTRACT_MAX_CHARS))
        Task { @MainActor [weak self] in
            guard let self else { return }
            do {
                var r = try await self.runScript("extract", ["maxChars": maxChars])
                if call.finished { return }
                r["extractMs"] = Int(brokerNowMs() - started)
                r["origin"] = browserOrigin(self.webView?.url)
                call.finish(r)
            } catch let e as BrowserFailure { call.fail(e.code, e.message, .error) }
            catch { call.fail("script-failed", "The page text could not be read: \(error.localizedDescription)", .error) }
        }
    }

    // v6.8.7.1 D3: a search engine's results page, read by the shared results.js (engine selectors, generic fallback,
    // bot walls reported as blocked and never attempted).
    private func results(_ call: BrokerCall) {
        let started = brokerNowMs()
        let engine = String(((call.args["engine"] as? String) ?? "").prefix(20))
        let maxResults = min(8, max(1, (call.args["maxResults"] as? Int) ?? 8))
        Task { @MainActor [weak self] in
            guard let self else { return }
            do {
                var r = try await self.runScript("results", ["engine": engine, "maxResults": maxResults])
                if call.finished { return }
                r["resultsMs"] = Int(brokerNowMs() - started)
                r["origin"] = browserOrigin(self.webView?.url)
                call.finish(r)
            } catch let e as BrowserFailure { call.fail(e.code, e.message, .error) }
            catch { call.fail("script-failed", "The results could not be read: \(error.localizedDescription)", .error) }
        }
    }

    // ── snapshot: a live frame (JPEG, 640 wide, in the result) or an evidence frame (full-size PNG, exchange file) ──
    private func snapshot(_ call: BrokerCall) {
        guard let wv = webView else { call.fail("not-open", "LocAI Browser has no page open.", .refused); return }
        let purpose = (call.args["purpose"] as? String) == "evidence" ? "evidence" : "live"
        let cfg = WKSnapshotConfiguration()
        if purpose == "live" { cfg.snapshotWidth = NSNumber(value: BROWSER_LIVE_WIDTH) }
        let started = brokerNowMs()
        wv.takeSnapshot(with: cfg) { [weak self] image, error in
            MainActor.assumeIsolated {
                guard let self else { return }
                if call.finished { return }
                guard let image, let cg = image.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
                    call.fail("snapshot-failed", "LocAI Browser could not capture the page: \(error?.localizedDescription ?? "no image")", .error); return
                }
                let rep = NSBitmapImageRep(cgImage: cg)
                var f = self.pageFacts()
                f["purpose"] = purpose
                f["width"] = cg.width
                f["height"] = cg.height
                f["capturedAt"] = Int(brokerNowMs())
                f["snapshotMs"] = Int(brokerNowMs() - started)
                if purpose == "live" {
                    guard let data = rep.representation(using: .jpeg, properties: [.compressionFactor: 0.7]) else { call.fail("encode-failed", "The frame could not be encoded.", .error); return }
                    f["format"] = "jpeg"; f["bytes"] = data.count; f["data"] = data.base64EncodedString()
                    call.finish(f)
                } else {
                    guard let data = rep.representation(using: .png, properties: [:]) else { call.fail("encode-failed", "The frame could not be encoded.", .error); return }
                    var raw = [UInt8](repeating: 0, count: 9)
                    _ = SecRandomCopyBytes(kSecRandomDefault, raw.count, &raw)
                    let handle = "browser-" + raw.map { String(format: "%02x", $0) }.joined() + ".png"
                    let path = (browserExchangeDir as NSString).appendingPathComponent(handle)
                    guard FileManager.default.createFile(atPath: path, contents: data, attributes: [.posixPermissions: 0o600]) else {
                        call.fail("exchange-failed", "The evidence frame could not be handed to LocAI.", .error); return
                    }
                    f["format"] = "png"; f["bytes"] = data.count; f["handle"] = handle
                    call.finish(f)
                }
            }
        }
    }

    // ── WKNavigationDelegate ───────────────────────────────────────────────────────────────────
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction) async -> WKNavigationActionPolicy {
        let url = navigationAction.request.url
        if navigationAction.shouldPerformDownload { record("download-refused", url); return .cancel }
        let isMain = navigationAction.targetFrame?.isMainFrame ?? true
        if navigationAction.targetFrame == nil {
            // A new-window request (target=_blank, window.open): loaded in this same view, never a second window.
            record("new-window-same-view", url)
            if let u = url, browserCheckURL(u.absoluteString, allowLoopback: browserAllowLoopback).ok { webView.load(URLRequest(url: u)) }
            return .cancel
        }
        let raw = url?.absoluteString ?? ""
        if raw == "about:blank" || raw.hasPrefix("about:srcdoc") || url?.scheme == "data" && !isMain || url?.scheme == "blob" && !isMain { return .allow }
        let check = browserCheckURL(raw, allowLoopback: browserAllowLoopback)
        if !check.ok {
            record(check.code, url)
            if isMain { resolveLatest(BrowserLoadOutcome(loaded: false, code: check.code, message: check.reason)) }
            return .cancel
        }
        return .allow
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse) async -> WKNavigationResponsePolicy {
        let http = navigationResponse.response as? HTTPURLResponse
        if navigationResponse.isForMainFrame, let http { lastStatus = http.statusCode }
        let disposition = (http?.value(forHTTPHeaderField: "Content-Disposition") ?? "").lowercased()
        if !navigationResponse.canShowMIMEType || disposition.hasPrefix("attachment") {
            record("download-refused", navigationResponse.response.url)
            if navigationResponse.isForMainFrame { resolveLatest(BrowserLoadOutcome(loaded: false, code: "download-refused", message: "That address is a download. LocAI Browser does not download files.")) }
            return .cancel
        }
        return .allow
    }

    /// A server redirect does not ask the navigation-action policy for the main frame, so the address rules are applied
    /// here too: an https page that redirects to http is stopped and refused, never loaded.
    func webView(_ webView: WKWebView, didReceiveServerRedirectForProvisionalNavigation navigation: WKNavigation!) {
        let url = webView.url
        let check = browserCheckURL(url?.absoluteString ?? "", allowLoopback: browserAllowLoopback)
        if !check.ok {
            record(check.code, url)
            webView.stopLoading()
            resolve(for: navigation, BrowserLoadOutcome(loaded: false, code: check.code, message: check.reason))
        }
    }

    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        navigationRevision += 1
        observations.removeAll()
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        let title = (webView.title ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        window?.title = "TIA · " + (title.isEmpty ? (webView.url?.host ?? "LocAI Browser") : String(title.prefix(120)))
        resolve(for: navigation, BrowserLoadOutcome(loaded: true, code: "ok", message: ""))
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        resolve(for: navigation, BrowserLoadOutcome(loaded: false, code: "load-failed", message: "The page did not load: \(error.localizedDescription)"))
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        let ns = error as NSError
        let code = ns.domain == NSURLErrorDomain && ns.code == NSURLErrorAppTransportSecurityRequiresSecureConnection ? "http-refused" : "load-failed"
        resolve(for: navigation, BrowserLoadOutcome(loaded: false, code: code, message: code == "http-refused" ? BROWSER_HTTP_REFUSAL : "The page did not load: \(error.localizedDescription)"))
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        browserEventSink?(["type": "content-process-ended", "at": Int(brokerNowMs())])
        resolveAll(BrowserLoadOutcome(loaded: false, code: "content-ended", message: "The page's process ended."))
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

    // ── WKUIDelegate: every request a page makes of the app is refused and recorded ─────────────
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        record("new-window-same-view", navigationAction.request.url)
        if let u = navigationAction.request.url, browserCheckURL(u.absoluteString, allowLoopback: browserAllowLoopback).ok { webView.load(URLRequest(url: u)) }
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

struct BrowserFailure: Error {
    let code: String
    let message: String
}
