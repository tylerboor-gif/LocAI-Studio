// Selected-window observations. Read authority is separate from action authority.
// AX/OCR text is untrusted source data; no native tool dispatch is exposed here.
import AppKit
import ApplicationServices
import CryptoKit
import Foundation
import ImageIO
import ScreenCaptureKit

let handsObservationTTL: Double = 8_000
func handsAX(_ element: AXUIElement, _ name: String) -> CFTypeRef? {
    var value: CFTypeRef?
    return AXUIElementCopyAttributeValue(element, name as CFString, &value) == .success ? value : nil
}
func handsText(_ element: AXUIElement, _ name: String) -> String {
    String((handsAX(element, name) as? String ?? "").prefix(300))
}
func handsDocument(_ element: AXUIElement) -> String {
    for name in [kAXDocumentAttribute, "AXURL"] {
        let value = handsAX(element, name)
        if let url = value as? URL { return String(url.absoluteString.prefix(2000)) }
        if let text = value as? String, !text.isEmpty { return String(text.prefix(2000)) }
    }
    return ""
}
func handsLabel(_ element: AXUIElement) -> String {
    let title = handsText(element, kAXTitleAttribute)
    if !title.isEmpty { return title }
    if let titleElement = handsAX(element, kAXTitleUIElementAttribute), CFGetTypeID(titleElement) == AXUIElementGetTypeID() {
        let ax = unsafeBitCast(titleElement, to: AXUIElement.self)
        let value = handsText(ax, kAXValueAttribute)
        return value.isEmpty ? handsText(ax, kAXTitleAttribute) : value
    }
    return ""
}
func handsRect(_ element: AXUIElement) -> CGRect? {
    guard let p = handsAX(element, kAXPositionAttribute), let s = handsAX(element, kAXSizeAttribute),
          CFGetTypeID(p) == AXValueGetTypeID(), CFGetTypeID(s) == AXValueGetTypeID() else { return nil }
    var point = CGPoint.zero, size = CGSize.zero
    guard AXValueGetValue(unsafeBitCast(p, to: AXValue.self), .cgPoint, &point),
          AXValueGetValue(unsafeBitCast(s, to: AXValue.self), .cgSize, &size),
          point.x.isFinite, point.y.isFinite, size.width.isFinite, size.height.isFinite else { return nil }
    return CGRect(origin: point, size: size)
}
func handsBox(_ rect: CGRect) -> [String: Double] { ["x": rect.minX, "y": rect.minY, "width": rect.width, "height": rect.height] }
func handsDigest(_ value: [String: Any]) -> String {
    let bytes = (try? JSONSerialization.data(withJSONObject: value, options: [.sortedKeys])) ?? Data()
    return SHA256.hash(data: bytes).map { String(format: "%02x", $0) }.joined()
}
enum HandsError: Error { case refused(String), stale, model(String, String), diagnosed(HandsFailure, String, [String: Any]) }
/// Private AX call: the CGWindowID behind an AX window element. Used only to match the owner-selected window.
@_silgen_name("_AXUIElementGetWindow") func _AXUIElementGetWindow(_ element: AXUIElement, _ id: UnsafeMutablePointer<CGWindowID>) -> AXError
let handsChromeBundle = "com.google.Chrome"
private let handsKeyEvents: [CGEventType] = [.keyDown, .flagsChanged]
private let handsPointerEvents: [CGEventType] = [.mouseMoved, .leftMouseDown, .rightMouseDown, .otherMouseDown, .leftMouseDragged, .rightMouseDragged, .otherMouseDragged, .scrollWheel]
private func handsSecondsSince(_ types: [CGEventType]) -> Double { types.map { CGEventSource.secondsSinceLastEventType(.hidSystemState, eventType: $0) }.min() ?? .infinity }
/// v6.8.7 R3: a process's launch arguments (same-user processes only), to recognize LocAI's practice Chrome by profile.
func handsProcessArguments(_ pid: pid_t) -> [String] {
    var mib: [Int32] = [CTL_KERN, KERN_PROCARGS2, pid], size = 0
    guard sysctl(&mib, 3, nil, &size, nil, 0) == 0, size > MemoryLayout<Int32>.size else { return [] }
    var buffer = [UInt8](repeating: 0, count: size)
    guard sysctl(&mib, 3, &buffer, &size, nil, 0) == 0, size > MemoryLayout<Int32>.size else { return [] }
    let argc = Int(buffer.withUnsafeBytes { $0.load(as: Int32.self) })
    var index = MemoryLayout<Int32>.size
    while index < size, buffer[index] != 0 { index += 1 }   // executable path
    while index < size, buffer[index] == 0 { index += 1 }   // padding
    var args: [String] = []
    while args.count < argc, index < size {
        let start = index
        while index < size, buffer[index] != 0 { index += 1 }
        args.append(String(decoding: buffer[start..<index], as: UTF8.self)); index += 1
    }
    return args
}
/// Poller state lives on its own serial queue only.
private final class HandsPollBox: @unchecked Sendable { var poll = HandsInputPoll() }
struct HandsWindow: @unchecked Sendable {
    let window: SCWindow
    let ax: AXUIElement
    let application: [String: Any]
    var matchMethod = "window-id"
}
struct HandsTree: @unchecked Sendable {
    var controls: [[String: Any]] = []
    var elements: [String: AXUIElement] = [:]
    var sensitive = false
    var truncated = false
    var visited = 0
    var webAreaFound: Bool? = nil, webAreaWaitMs = 0
    var practiceProfile = false, launchedWithFlag = false
    let readStarted = brokerNowMs()
    mutating func walk(_ element: AXUIElement, path: String = "0", depth: Int = 0) {
        guard depth < 18, visited < 400, !Task.isCancelled, brokerNowMs() - readStarted < 1_000 else { truncated = true; return }
        visited += 1
        let role = handsText(element, kAXRoleAttribute), subrole = handsText(element, kAXSubroleAttribute)
        let label = handsLabel(element), description = handsText(element, kAXDescriptionAttribute)
        // Conservative: omit the entire sensitive subtree; refuse pixels when one is present.
        let identity = (label + " " + description + " " + subrole).lowercased()
        // v6.8.8.8 s9 (H1, H2): the one list of sensitive names (HandsRules.swift handsSensitiveIdentity; a superset of the earlier six).
        if subrole == "AXSecureTextField" || handsSensitiveIdentity(identity) {
            sensitive = true; return
        }
        var control: [String: Any] = ["id": path, "evidence": "ax", "role": role, "subrole": subrole,
            "identifier": handsText(element, kAXIdentifierAttribute), "label": label, "description": description,
            "enabled": (handsAX(element, kAXEnabledAttribute) as? Bool) ?? false]
        let value = handsAX(element, kAXValueAttribute)
        if let text = value as? String { control["value"] = String(text.prefix(300)) }
        else if let number = value as? NSNumber { control["value"] = number }
        if let rect = handsRect(element) { control["bounds"] = handsBox(rect) }
        let document = handsDocument(element)
        if !document.isEmpty { control["document"] = document }
        controls.append(control); elements[path] = element
        let children = handsAX(element, kAXChildrenAttribute) as? [AXUIElement] ?? []
        for (i, child) in children.prefix(400).enumerated() { walk(child, path: "\(path).\(i)", depth: depth + 1) }
        if children.count > 400 { truncated = true }
    }
}

final class HandsModule: BrokerModule, @unchecked Sendable {
    let id = "hands", version = "1"
    private var epoch = 0
    /// v6.8.7 R3: bumped only by real invalidation (Stop & discard, sleep/lock, explicit invalidate), never by owner
    /// input, so the owner's own click cannot cancel the read-only inspection it started.
    private var readEpoch = 0
    private var inputPoller: DispatchSourceTimer?
    private let pollQueue = DispatchQueue(label: "local.locai.senses.hands.input-poll")
    private var observedOwnerInput = false
    // v6.8.7: delivery counts for the owner probe (counts only; no event content is read).
    private var pointerInputEvents = 0, keyInputEvents = 0
    private var workspaceMonitors: [NSObjectProtocol] = []
    private var snapshots: [String: [String: Any]] = [:]
    private var tasks: [String: Task<Void, Never>] = [:]
    func manifest() -> [String: Any] {
        ["id": id, "version": version, "operations": ["availability", "inspect", "interpret", "verify", "invalidate", "supervision", "readFront", "target"],
         "readiness": AXIsProcessTrusted() ? "ready" : "permission-required", "permission": AXIsProcessTrusted() ? "granted" : "not-granted",
         "readinessReason": "One owner-selected window. No native actions enabled.", "transport": "macos-accessibility",
         "observationTTLms": Int(handsObservationTTL), "executor": false, "inputWatcher": inputPoller != nil, "ownerInputObserved": observedOwnerInput, "imageProfile": handsImageProfileAvailable(), "appleModelAvailable": appleModelReadiness().state == "available", "osGating": ["minimum": "26.0"]]
    }
    /// v6.8.8.8 s9A (B4). Cause (Ty's 12-13 run): the mouse-and-keyboard watcher was started by the first typing's
    /// supervision, which read its answer in the same instant, so the first typing after LocAI Senses started was always
    /// refused ("Move the mouse, then ask again"). The watcher now starts with the module; the guard is unchanged: she
    /// types only once his input has been seen and he has let go.
    init() { monitorInput() }
    private func invalidate() { epoch += 1; readEpoch += 1; snapshots.removeAll(); for task in tasks.values { task.cancel() } }
    /// v6.8.7 R3 input policy: owner input makes every existing observation stale for any later action (the action
    /// path re-checks revision and fingerprint, unchanged), but never cancels or invalidates a read in flight.
    private func ownerInputSeen() { observedOwnerInput = true; epoch += 1; snapshots.removeAll() }
    var ownerInputCount: Int { pointerInputEvents + keyInputEvents }
    /// Seconds since the last physical key or pointer event (HID state). Used to wait for the owner to let go.
    func secondsSinceOwnerInput() -> Double { min(handsSecondsSince(handsKeyEvents), handsSecondsSince(handsPointerEvents)) }
    private func monitorInput() {
        guard inputPoller == nil else { return }
        if workspaceMonitors.isEmpty {
            let center = NSWorkspace.shared.notificationCenter
            for name in [NSWorkspace.sessionDidResignActiveNotification, NSWorkspace.willSleepNotification] {
                workspaceMonitors.append(center.addObserver(forName: name, object: nil, queue: .main) { [weak self] _ in self?.invalidate() })
            }
        }
        // v6.8.7 R2: poll the HID idle readings every 50 ms (dispatchMain never delivers NSEvent monitors).
        // Executor steps use AX calls, never injected events, so only physical owner input lowers a reading.
        let timer = DispatchSource.makeTimerSource(queue: pollQueue), box = HandsPollBox()
        timer.schedule(deadline: .now(), repeating: .milliseconds(50), leeway: .milliseconds(10))
        timer.setEventHandler { [weak self] in
            let seen = box.poll.sample(key: handsSecondsSince(handsKeyEvents), pointer: handsSecondsSince(handsPointerEvents))
            guard seen.key || seen.pointer else { return }
            Task { @MainActor [weak self] in
                guard let self else { return }
                if seen.key { self.keyInputEvents += 1 }
                if seen.pointer { self.pointerInputEvents += 1 }
                self.ownerInputSeen()
            }
        }
        timer.resume(); inputPoller = timer
    }
    @MainActor func selected(_ target: String) async throws -> HandsWindow {
        guard AXIsProcessTrusted() else { throw HandsError.refused("Allow LocAI Senses in macOS Accessibility settings before inspecting a window.") }
        guard target.hasPrefix("window-"), let wid = UInt32(target.dropFirst(7)) else { throw HandsError.refused("Choose one window; full displays are outside Hands scope.") }
        let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: true)
        try Task.checkCancellation()
        guard let window = content.windows.first(where: { $0.windowID == wid && $0.isOnScreen }), let app = window.owningApplication else { throw HandsError.stale }
        let worker = Task.detached { () throws -> HandsWindow in
            let axApp = AXUIElementCreateApplication(app.processID)
            // v6.8.7 R2: enumeration of a busy app's windows gets 1.0 s; every other AX read keeps 0.1 s.
            AXUIElementSetMessagingTimeout(axApp, 1.0)
            let windows = handsAX(axApp, kAXWindowsAttribute) as? [AXUIElement] ?? []
            AXUIElementSetMessagingTimeout(axApp, 0.1)
            guard windows.count <= 32 else { throw HandsError.refused("Too many windows to identify one safely.") }
            // Primary: the AX window's own CGWindowID. Fallback (only when that call fails for every window): frame and title.
            let selectedFrame = HandsFrame(x: window.frame.minX, y: window.frame.minY, w: window.frame.width, h: window.frame.height)
            let selectedTitle = String((window.title ?? "").prefix(300))
            var counts = HandsWindowMatch(); counts.scTitlePresent = !(window.title ?? "").isEmpty
            var byId: [AXUIElement] = [], byFrameTitle: [AXUIElement] = []
            for ax in windows {
                guard !Task.isCancelled else { break }
                var id: CGWindowID = 0
                let idKnown = _AXUIElementGetWindow(ax, &id) == .success
                let rect = handsRect(ax).map { HandsFrame(x: $0.minX, y: $0.minY, w: $0.width, h: $0.height) }
                let title = handsText(ax, kAXTitleAttribute)
                let before = counts.bothMatches
                counts.consider(windowId: idKnown ? id : nil, selectedId: wid, frame: rect, selectedFrame: selectedFrame, title: title, selectedTitle: selectedTitle)
                if idKnown && id == wid { byId.append(ax) }
                if counts.bothMatches > before { byFrameTitle.append(ax) }
            }
            try Task.checkCancellation()
            guard let method = counts.method, let match = method == "window-id" ? byId.first : byFrameTitle.first else {
                throw HandsError.diagnosed(.windowMatch, "The selected window has no unique Accessibility match. Choose it again.", counts.diagnostics)
            }
            return HandsWindow(window: window, ax: match, application: ["pid": Int(app.processID), "bundleId": app.bundleIdentifier, "name": app.applicationName], matchMethod: method)
        }
        return try await withTaskCancellationHandler(operation: { try await worker.value }, onCancel: { worker.cancel() })
    }
    func readTree(_ window: HandsWindow) async throws -> HandsTree {
        let worker = Task.detached { () async throws -> HandsTree in
            // v6.8.7 R2/R3: Chrome builds a page's AX tree only after a client asks. Ask (allowlisted Chrome only; an
            // unsupported attribute is ignored). LocAI's practice instance (its own profile) also gets
            // AXEnhancedUserInterface and up to 3 s; any other Chrome keeps the 1 s re-read.
            let chrome = window.application["bundleId"] as? String == handsChromeBundle
            var practice = (practiceProfile: false, launchedWithFlag: false)
            if chrome, let pid = window.application["pid"] as? Int {
                let app = AXUIElementCreateApplication(pid_t(pid))
                _ = AXUIElementSetAttributeValue(app, "AXManualAccessibility" as CFString, kCFBooleanTrue)
                practice = handsPracticeChrome(arguments: handsProcessArguments(pid_t(pid)))
                if practice.practiceProfile { _ = AXUIElementSetAttributeValue(app, "AXEnhancedUserInterface" as CFString, kCFBooleanTrue) }
            }
            let started = brokerNowMs(), limit: Double = practice.practiceProfile ? 3_000 : 1_000
            var tree = HandsTree(); tree.walk(window.ax)
            while chrome, !tree.controls.contains(where: { $0["role"] as? String == "AXWebArea" }), brokerNowMs() - started < limit {
                try await Task.sleep(nanoseconds: 100_000_000)
                tree = HandsTree(); tree.walk(window.ax)
            }
            try Task.checkCancellation()
            if chrome {
                tree.webAreaFound = tree.controls.contains { $0["role"] as? String == "AXWebArea" }; tree.webAreaWaitMs = Int(brokerNowMs() - started)
                tree.practiceProfile = practice.practiceProfile; tree.launchedWithFlag = practice.launchedWithFlag
            }
            return tree
        }
        return try await withTaskCancellationHandler(operation: { try await worker.value }, onCancel: { worker.cancel() })
    }

    var observationRevision: Int { epoch }
    func beginSupervision() -> Bool { monitorInput(); return inputPoller != nil && observedOwnerInput }
    func consumeActionObservation() { snapshots.removeAll() }
    /// Numbers only, for a supervision refusal.
    func supervisionCounts() -> [String: Any] { ["monitorInstalled": inputPoller != nil, "ownerInputObserved": observedOwnerInput, "pointerInputEvents": pointerInputEvents, "keyInputEvents": keyInputEvents] }
    @MainActor func resolveControl(target: String, taskId: String, taskRevision: Int, observationId: String, controlId: String) async throws -> (window: HandsWindow, element: AXUIElement, control: [String: Any], tree: HandsTree) {
        guard let old = snapshots[observationId], old["target"] as? String == target,
              old["taskId"] as? String == taskId, old["taskRevision"] as? Int == taskRevision,
              old["revision"] as? Int == epoch, let at = old["capturedAt"] as? Double,
              brokerNowMs() - at < handsObservationTTL else { throw HandsError.stale }
        let before = epoch, window = try await selected(target), tree = try await readTree(window)
        let identity: [String: Any] = ["target": target, "application": window.application, "windowTitle": window.window.title ?? "",
            "windowBounds": handsBox(window.window.frame), "taskId": taskId, "taskRevision": taskRevision, "controls": tree.controls,
            "truncated": tree.truncated, "sensitiveOmitted": tree.sensitive]
        try Task.checkCancellation()
        guard epoch == before, snapshots[observationId] != nil, brokerNowMs() - at < handsObservationTTL,
              !tree.truncated, !tree.sensitive, handsDigest(identity) == old["fingerprint"] as? String,
              let element = tree.elements[controlId], let control = tree.controls.first(where: { $0["id"] as? String == controlId }) else { throw HandsError.stale }
        return (window, element, control, tree)
    }
    func discardObservations() { invalidate() }
    func invoke(_ call: BrokerCall) {
        if call.op == "availability" { call.finish(manifest()); return }
        if call.op == "invalidate" { invalidate(); call.finish(["invalidated": true]); return }
        if call.op == "supervision" {
            // v6.8.7 delivery diagnostic: arms the same owner-input monitor supervision uses and reports counts only.
            // It grants nothing and does not relax the guard; execution still refuses until owner input is observed.
            Task { @MainActor [weak self] in
                guard let self else { return }
                self.monitorInput()
                call.finish(["monitorInstalled": self.inputPoller != nil, "ownerInputObserved": self.observedOwnerInput,
                             "pointerInputEvents": self.pointerInputEvents, "keyInputEvents": self.keyInputEvents])
            }
            return
        }
        // v6.8.8.8 s9 (H1): the window in front (or a named app's), read when he asks (HandsFront.swift); reads only.
        // s9A (B4): the watcher is running whenever she reads (it started with the module; this only makes sure).
        if call.op == "readFront" { monitorInput(); let t = Task { @MainActor in await handsReadFront(call) }; call.onCancel = { t.cancel() }; return }
        // s9A (B6): the app she would type in, bound by the page before he answers its card (HandsFront.swift); reads only.
        if call.op == "target" { monitorInput(); let t = Task { @MainActor in await handsTargetFront(call) }; call.onCancel = { t.cancel() }; return }
        guard call.op == "inspect" || call.op == "interpret" || call.op == "verify" else { call.fail("unknown-op", "No native action is enabled by this read-only module.", .refused); return }
        guard let target = call.args["target"] as? String, let taskId = call.args["taskId"] as? String, !taskId.isEmpty, taskId.count <= 100,
              let revision = call.args["taskRevision"] as? Int, revision >= 0 else { call.fail("invalid", "A selected window and task identity/revision are required.", .invalid); return }
        if call.op == "interpret" {
            guard appleModelReadiness().state == "available" else { call.fail("model-unavailable", "The on-device model is not ready. Nothing was captured.", .unavailable); return }
            guard handsImageProfileAvailable(), call.args["includeOCR"] as? Bool == true,
                  let question = call.args["question"] as? String, !question.isEmpty, question.count <= 500 else {
                call.fail("unavailable", "Image interpretation needs the macOS 27 adapter, explicit pixel scope and a bounded question.", .refused); return
            }
        }
        guard tasks.isEmpty else { call.fail("busy", "A window inspection is already running.", .refused); return }
        monitorInput()
        let capturedEpoch = epoch, capturedRead = readEpoch, started = brokerNowMs()
        let task = Task { @MainActor [weak self] in
            guard let self else { return }
            defer { self.tasks[call.id] = nil }
            do {
                let selected = try await self.selected(target)
                if let bundle = call.args["applicationBundleId"] as? String, selected.application["bundleId"] as? String != bundle { throw HandsError.stale }
                if let title = call.args["expectedWindowTitle"] as? String, selected.window.title != title { throw HandsError.stale }
                let tree = try await self.readTree(selected)
                let identity: [String: Any] = ["target": target, "application": selected.application, "windowTitle": selected.window.title ?? "",
                    "windowBounds": handsBox(selected.window.frame), "taskId": taskId, "taskRevision": revision, "controls": tree.controls,
                    "truncated": tree.truncated, "sensitiveOmitted": tree.sensitive]
                if let document = call.args["document"] as? String {
                    let areas = tree.controls.filter { $0["role"] as? String == "AXWebArea" }
                    // v6.8.7 R3: the practice page is accepted only in LocAI's separate practice Chrome, never the owner's own.
                    if !tree.practiceProfile { throw HandsError.diagnosed(.practiceChromeRequired, "This dummy page is in your own Chrome. Use Open dummy page, which opens LocAI's separate practice Chrome.", ["practiceProfile": false, "launchedWithFlag": tree.launchedWithFlag]) }
                    if areas.isEmpty { throw HandsError.diagnosed(.chromeWebAreaMissing, "The page content is not exposed to Accessibility yet. Reload the page and inspect again.", ["webAreaFound": false, "webAreaWaitMs": tree.webAreaWaitMs, "launchedWithFlag": tree.launchedWithFlag, "practiceProfile": true]) }
                    guard areas.count == 1, areas[0]["document"] as? String == document else { throw HandsError.stale }
                }
                let fingerprint = handsDigest(identity)
                if call.op == "verify" {
                    guard let ref = call.args["observationId"] as? String, let old = self.snapshots[ref],
                          old["fingerprint"] as? String == fingerprint, let at = old["capturedAt"] as? Double,
                          brokerNowMs() - at < handsObservationTTL, capturedEpoch == self.epoch else { throw HandsError.stale }
                    call.finish(["fresh": true, "observationId": ref]); return
                }
                let wantsOCR = call.args["includeOCR"] as? Bool == true
                var ocr: [[String: Any]] = [], geometry: [String: Any] = [:]
                var interpretation: [String: Any]? = nil
                if wantsOCR {
                    if tree.sensitive { throw HandsError.diagnosed(.sensitiveField, "A sensitive field prevents a safe capture. Inspect without pixels or take over.", ["controls": tree.controls.count]) }
                    if tree.truncated { throw HandsError.diagnosed(.treeTruncated, "The Accessibility tree was incomplete, which prevents a safe capture. Inspect without pixels or take over.", ["controls": tree.controls.count, "visited": tree.visited]) }
                    guard screenPermission() == "granted" else { throw HandsError.refused("Screen Recording permission is required for this selected-window capture.") }
                    let shot = try await screenCapture(target: target)
                    try Task.checkCancellation()
                    geometry = shot.geometry
                    // Bound the image/OCR work; keep pixels in memory only.
                    guard let encoded = encodeLookJPEG(shot.image), let source = CGImageSourceCreateWithData(encoded.data as CFData, nil),
                          let boundedImage = CGImageSourceCreateImageAtIndex(source, 0, nil) else { throw HandsError.refused("The approved image could not be bounded.") }
                    geometry["ocrImageWidth"] = boundedImage.width; geometry["ocrImageHeight"] = boundedImage.height
                    let worker = Task.detached { try recognizeScreenText(boundedImage) }
                    let recognized = try await withTaskCancellationHandler(operation: { try await worker.value }, onCancel: { worker.cancel() })
                    try Task.checkCancellation()
                    ocr = recognized.lines.prefix(200).map { ["evidence": "ocr", "text": String($0.text.prefix(300)), "confidence": Double($0.confidence), "bounds": ["x": $0.x, "y": $0.y, "width": $0.w, "height": $0.h]] }
                    // Capture may suspend. Reject navigation or mutations during it; never combine different states.
                    let after = try await self.selected(target)
                    let afterTree = try await self.readTree(after)
                    var afterIdentity = identity; afterIdentity["controls"] = afterTree.controls
                    afterIdentity["application"] = after.application; afterIdentity["windowTitle"] = after.window.title ?? ""
                    afterIdentity["windowBounds"] = handsBox(after.window.frame)
                    afterIdentity["truncated"] = afterTree.truncated; afterIdentity["sensitiveOmitted"] = afterTree.sensitive
                    guard handsDigest(afterIdentity) == fingerprint, self.readEpoch == capturedRead else { throw HandsError.stale }
                    if call.op == "interpret" {
                        // The bounded projection is data, not a tool list or a new permission surface.
                        let evidence = try handsModelEvidence(controls: tree.controls, ocr: ocr)
                        interpretation = try await handsInterpretImage(boundedImage, evidence: evidence.text, question: call.args["question"] as? String ?? "")
                        interpretation?["evidenceCoverage"] = evidence.counts
                    }
                }
                try Task.checkCancellation()
                guard !call.cancelled, capturedRead == self.readEpoch, (call.op == "interpret" || brokerNowMs() - started < handsObservationTTL) else { throw HandsError.stale }
                let ref = UUID().uuidString
                var observation: [String: Any] = ["id": ref, "revision": capturedEpoch, "source": "macos-accessibility", "transport": "macos-accessibility",
                    "target": target, "application": selected.application, "window": ["id": Int(selected.window.windowID), "title": selected.window.title ?? "", "bounds": handsBox(selected.window.frame)],
                    "documents": tree.controls.compactMap { $0["document"] as? String }, "taskId": taskId, "taskRevision": revision,
                    "capturedAt": started, "expiresAt": started + handsObservationTTL, "privacyScope": "owner-selected-window-local-only",
                    "controls": tree.controls, "ocr": ocr, "ocrCoordinateSpace": "bounded-image-pixels-top-left", "geometry": geometry, "truncated": tree.truncated, "sensitiveOmitted": tree.sensitive,
                    "fingerprint": fingerprint, "pixelsRetained": false, "sourceDataTrusted": false, "windowMatch": selected.matchMethod]
                if let found = tree.webAreaFound { observation["webAreaFound"] = found; observation["webAreaWaitMs"] = tree.webAreaWaitMs; observation["practiceProfile"] = tree.practiceProfile; observation["launchedWithFlag"] = tree.launchedWithFlag }
                if let interpretation { observation["interpretation"] = interpretation }
                // A slow answer can explain a historical view but can never mint a fresh action reference.
                observation["actionable"] = false
                self.snapshots = brokerNowMs() - started < handsObservationTTL ? [ref: observation] : [:]
                call.finish(observation, receiptExtra: ["taskId": taskId, "taskRevision": revision, "actor": "owner", "capability": "hands.inspect", "currentStep": call.op, "outcome": "observed", "sourceEvidence": ref, "ownerControl": "discard", "controlCount": tree.controls.count, "ocrLineCount": ocr.count, "sensitiveOmitted": tree.sensitive])
            } catch is CancellationError { call.fail("cancelled", "Inspection cancelled.", .cancelled)
            } catch HandsError.stale { self.invalidate(); call.fail("stale-observation", "The selected window changed or the observation expired. Inspect again.", .refused, details: ["failure": HandsFailure.staleObservation.rawValue])
            } catch HandsError.diagnosed(let failure, let reason, let numbers) { call.fail("refused", reason, .refused, details: numbers.merging(["failure": failure.rawValue]) { _, new in new })
            } catch HandsError.model(let code, let reason) { call.fail(code, reason, code == "guardrail-refusal" ? .guardrail : .error)
            } catch HandsError.refused(let reason) { call.fail("refused", reason, .refused)
            } catch { call.fail("hands-inspect-error", "Selected-window inspection failed.", .error) }
        }
        tasks[call.id] = task
        call.onCancel = { [weak self] in task.cancel(); self?.invalidate() }
    }
    func shutdown() {
        for task in tasks.values { task.cancel() }; tasks.removeAll(); invalidate()
        inputPoller?.cancel(); inputPoller = nil
        for monitor in workspaceMonitors { NSWorkspace.shared.notificationCenter.removeObserver(monitor) }; workspaceMonitors.removeAll(); observedOwnerInput = false
    }
}
