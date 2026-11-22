// Native execution transport. The policy in this build permits only the local rehearsal document.
// Common AX operations do not know about parking. A read observation alone grants no action right.
import AppKit
import ApplicationServices
import Foundation

struct HandsLease {
    let id: String, target: String, taskId: String, document: String
    let taskRevision: Int, observationRevision: Int
    let expiresAt: Double
    /// v6.8.7 R3: owner input count when the lease began; any later input pauses the lease (OWNER_INPUT_PAUSE).
    var ownerInputs = 0
    var steps = 0
}
func handsFixtureURL(_ raw: String) -> Bool {
    guard let url = URLComponents(string: raw), url.scheme == "http", ["localhost", "127.0.0.1"].contains(url.host ?? ""),
          let port = url.port, port >= 1024, port <= 65535, url.user == nil, url.password == nil, url.query == nil,
          url.fragment == nil, url.path == "/hands-native-simulation.html" else { return false }
    return true
}
func handsFixtureWindow(_ window: HandsWindow, tree: HandsTree, document: String) -> Bool {
    // A bounded acceptance adapter, not an independent unrestricted browser workspace.
    let areas = tree.controls.filter { $0["role"] as? String == "AXWebArea" }
    return window.application["bundleId"] as? String == "com.google.Chrome" && tree.practiceProfile && handsFixtureURL(document) &&
      (window.window.title ?? "").hasPrefix("LocAI native rehearsal — SIMULATION") && !tree.truncated && !tree.sensitive &&
      areas.count == 1 && areas[0]["document"] as? String == document
}
final class HandsExecutorModule: BrokerModule, @unchecked Sendable {
    let id = "handsExecutor", version = "1"
    let observations: HandsModule
    private var lease: HandsLease?
    private var busy = false
    private var used = Set<String>()
    private var tasks: [String: Task<Void, Never>] = [:]
    init(observations: HandsModule) { self.observations = observations }
    func manifest() -> [String: Any] {
        ["id": id, "version": version, "operations": ["availability", "acquire", "release", "press", "type", "select", "scroll"],
         "transport": "macos-accessibility", "readiness": AXIsProcessTrusted() ? "ready" : "permission-required",
         "permission": AXIsProcessTrusted() ? "granted" : "not-granted", "readinessReason": "Supervised local Chrome rehearsal only; no live sites.",
         "scope": "local-rehearsal-only", "maxSteps": 8, "leaseTTLms": 60000, "retries": 0,
         "leased": lease != nil && lease!.expiresAt > brokerNowMs() && lease!.observationRevision == observations.observationRevision,
         "osGating": ["minimum": "26.0"]]
    }
    private func stop() { lease = nil; observations.discardObservations() }
    func invoke(_ call: BrokerCall) {
        if call.op == "availability" { call.finish(manifest()); return }
        if call.op == "release" { for task in tasks.values { task.cancel() }; stop(); call.finish(["released": true]); return }
        guard call.args["purpose"] as? String == "native-rehearsal", !busy else { call.fail("refused", "Only one explicitly approved local rehearsal may run.", .refused); return }
        guard let target = call.args["target"] as? String, let taskId = call.args["taskId"] as? String,
              !taskId.isEmpty, taskId.count <= 100, let revision = call.args["taskRevision"] as? Int, revision >= 0 else { call.fail("invalid", "A window and task revision are required.", .invalid); return }
        let capturedEpoch = observations.observationRevision
        let inputsAtCall = observations.ownerInputCount
        busy = true
        let task = Task { @MainActor [weak self] in
            guard let self else { return }
            defer { self.busy = false; self.tasks[call.id] = nil }
            do {
                if call.op == "acquire" {
                    guard self.lease == nil, let document = call.args["document"] as? String, handsFixtureURL(document) else { throw HandsError.refused("Release the previous lease and choose the local rehearsal document.") }
                    guard self.observations.beginSupervision() else { throw HandsError.diagnosed(.monitorSilent, "TIA watches your mouse and keyboard so you can take over, and has not seen them yet. Move the mouse, then approve again. No action was sent.", self.observations.supervisionCounts()) }
                    // v6.8.7 R3: the owner's approval click is input. Wait until they let go (750 ms quiet, 15 s limit), then lease.
                    let waitStarted = brokerNowMs()
                    while !handsQuietEnough(secondsSinceInput: self.observations.secondsSinceOwnerInput()) {
                        if brokerNowMs() - waitStarted > 15_000 { throw HandsError.diagnosed(.ownerInputWaitTimeout, "Waiting for you to let go of the mouse and keyboard took more than 15 s, so the rehearsal paused. Nothing was sent.", ["waitMs": Int(brokerNowMs() - waitStarted)]) }
                        try await Task.sleep(nanoseconds: 50_000_000)
                        try Task.checkCancellation()
                    }
                    let quietWaitMs = Int(brokerNowMs() - waitStarted), leaseEpoch = self.observations.observationRevision, leaseInputs = self.observations.ownerInputCount
                    let window = try await self.observations.selected(target)
                    let tree = try await self.observations.readTree(window)
                    try Task.checkCancellation()
                    guard leaseEpoch == self.observations.observationRevision, !call.cancelled,
                          handsFixtureWindow(window, tree: tree, document: document) else {
                        if window.application["bundleId"] as? String == "com.google.Chrome" && !tree.practiceProfile { throw HandsError.diagnosed(.practiceChromeRequired, "This dummy page is in your own Chrome. Use Open dummy page, which opens LocAI's separate practice Chrome.", ["practiceProfile": false, "launchedWithFlag": tree.launchedWithFlag]) }
                        if leaseEpoch != self.observations.observationRevision, self.observations.ownerInputCount != leaseInputs { throw HandsError.diagnosed(.ownerInputPause, "You moved the mouse or typed while TIA was starting, so she paused. Nothing was sent.", self.observations.supervisionCounts()) }
                        // Name the failing check with numbers only; the refusal itself is unchanged.
                        if tree.webAreaFound == false { throw HandsError.diagnosed(.chromeWebAreaMissing, "The dummy page content is not exposed to Accessibility yet. Reload it and approve again.", ["webAreaFound": false, "webAreaWaitMs": tree.webAreaWaitMs, "launchedWithFlag": tree.launchedWithFlag, "practiceProfile": tree.practiceProfile]) }
                        if tree.sensitive { throw HandsError.diagnosed(.sensitiveField, "A sensitive field is present, so the rehearsal will not run.", ["controls": tree.controls.count]) }
                        if tree.truncated { throw HandsError.diagnosed(.treeTruncated, "The Accessibility tree was incomplete, so the rehearsal will not run.", ["controls": tree.controls.count, "visited": tree.visited]) }
                        throw HandsError.refused("The chosen window is not the supported local Chrome rehearsal.")
                    }
                    let lease = HandsLease(id: UUID().uuidString, target: target, taskId: taskId, document: document, taskRevision: revision,
                        observationRevision: leaseEpoch, expiresAt: brokerNowMs() + 60000, ownerInputs: leaseInputs)
                    self.lease = lease
                    call.finish(["leaseId": lease.id, "target": target, "expiresAt": lease.expiresAt, "maxSteps": 8, "scope": "local-rehearsal-only", "quietWaitMs": quietWaitMs]); return
                }
                // v6.8.7 R3: input after the lease began pauses it, exactly as before; now the refusal says so with a code.
                if let held = self.lease, held.ownerInputs != self.observations.ownerInputCount {
                    throw HandsError.diagnosed(.ownerInputPause, "You moved the mouse or typed, so TIA paused. Inspect & resume when you are ready.", self.observations.supervisionCounts())
                }
                guard ["press", "type", "select", "scroll"].contains(call.op), var lease = self.lease,
                      lease.target == target, lease.taskId == taskId, lease.taskRevision == revision,
                      lease.id == call.args["leaseId"] as? String, lease.expiresAt > brokerNowMs(), lease.steps < 8,
                      lease.observationRevision == capturedEpoch,
                      let observationId = call.args["observationId"] as? String, let controlId = call.args["controlId"] as? String,
                      let actionId = call.args["actionId"] as? String, !actionId.isEmpty, actionId.count <= 160,
                      call.args["intentRef"] as? String == actionId, !self.used.contains(actionId), self.used.count < 256 else {
                    throw HandsError.refused("The lease, observation or durable action identity is stale, exhausted or already attempted. Inspect before any new attempt.")
                }
                let resolved = try await self.observations.resolveControl(target: target, taskId: taskId, taskRevision: revision, observationId: observationId, controlId: controlId)
                let tree = resolved.tree
                let area = tree.controls.first { $0["role"] as? String == "AXWebArea" }
                let areaId = area?["id"] as? String ?? "invalid"
                try Task.checkCancellation()
                guard !call.cancelled, self.lease?.id == lease.id, capturedEpoch == self.observations.observationRevision,
                      lease.expiresAt > brokerNowMs(), handsFixtureWindow(resolved.window, tree: tree, document: lease.document),
                      controlId.hasPrefix(areaId + "."), resolved.control["enabled"] as? Bool == true, let rect = handsRect(resolved.element),
                      rect.width > 0, rect.height > 0 else { throw HandsError.stale }
                let role = resolved.control["role"] as? String ?? ""
                if call.op != "scroll" {
                    let windowRect = resolved.window.window.frame
                    guard windowRect.contains(CGPoint(x: rect.midX, y: rect.midY)) else { throw HandsError.refused("The target is outside the visible leased window. Scroll and inspect again.") }
                }
                var action: String? = nil
                var value: String? = nil
                switch call.op {
                case "press": guard role == "AXButton" else { throw HandsError.refused("Press requires an enabled button.") }; action = kAXPressAction
                case "type":
                    guard role == "AXTextField", let text = call.args["value"] as? String, text.count <= 64 else { throw HandsError.refused("Type requires an eligible bounded text field.") }
                    var settable = DarwinBoolean(false)
                    guard AXUIElementIsAttributeSettable(resolved.element, kAXValueAttribute as CFString, &settable) == .success, settable.boolValue else { throw HandsError.refused("The chosen text field cannot be set through Accessibility.") }
                    value = text
                case "select": guard role == "AXRadioButton" else { throw HandsError.refused("Select supports an eligible radio option in this adapter.") }; action = kAXPressAction
                case "scroll": action = "AXScrollToVisible"
                default: throw HandsError.refused("Unsupported native operation.")
                }
                if let action {
                    var names: CFArray?
                    guard AXUIElementCopyActionNames(resolved.element, &names) == .success,
                          (names as? [String] ?? []).contains(action) else { throw HandsError.refused("This control does not expose the requested AX action. No coordinate fallback is permitted.") }
                }
                // No await between the final owner/Stop check and one AX call. Never inject keyboard/mouse events.
                try Task.checkCancellation()
                guard !call.cancelled, self.lease?.id == lease.id, capturedEpoch == self.observations.observationRevision else { throw HandsError.stale }
                self.used.insert(actionId); lease.steps += 1; self.lease = lease
                let result: AXError
                if let value { result = AXUIElementSetAttributeValue(resolved.element, kAXValueAttribute as CFString, value as CFString) }
                else { result = AXUIElementPerformAction(resolved.element, action! as CFString) }
                // Every effect invalidates its source reference. A successful AX call is an attempt, not proof of outcome.
                self.observations.consumeActionObservation()
                if result != .success { self.stop() }
                call.finish(["attempted": true, "verified": false, "outcome": result == .success ? "attempted" : "uncertain", "axCode": Int(result.rawValue),
                    "actionId": actionId, "observationId": observationId, "taskId": taskId, "taskRevision": revision,
                    "transport": "macos-accessibility", "leaseReleased": result != .success], receiptExtra: ["actor": "tai", "taskId": taskId, "capability": "hands.\(call.op)", "currentStep": call.op, "outcome": result == .success ? "attempted" : "uncertain", "ownerControl": "stop"])
            } catch is CancellationError { self.stop(); call.fail("cancelled", "Native action cancelled. An already attempted effect must be inspected.", .cancelled)
            } catch HandsError.stale {
                let byInput = inputsAtCall != self.observations.ownerInputCount
                self.stop(); call.fail("stale-observation", "Owner input, target mutation or expiry invalidated this action. Inspect again.", .refused, details: (byInput ? self.observations.supervisionCounts() : [:]).merging(["failure": (byInput ? HandsFailure.ownerInputPause : .staleObservation).rawValue]) { _, new in new })
            } catch HandsError.diagnosed(let failure, let reason, let numbers) { self.stop(); call.fail("refused", reason, .refused, details: numbers.merging(["failure": failure.rawValue]) { _, new in new })
            } catch HandsError.refused(let reason) {
                // A refusal on a step (role, exposed action, visibility) is an AX refusal; acquire refusals stay uncoded.
                self.stop(); call.fail("refused", reason, .refused, details: call.op == "acquire" ? [:] : ["failure": HandsFailure.axActionRefused.rawValue])
            } catch { self.stop(); call.fail("native-action-error", "The native action outcome is unknown. Inspect before trying anything again.", .error) }
        }
        tasks[call.id] = task
        call.onCancel = { [weak self] in task.cancel(); self?.stop() }
    }
    func shutdown() { for task in tasks.values { task.cancel() }; tasks.removeAll(); stop() }
}
