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
    /// v6.8.8.8 s9 (H2.2): the lease's named scope: "practice" (LocAI's practice page in its own Chrome) or "app-window" (a
    /// real app's front window, not on the never-touch list, holding no sensitive field), with that app's pid and bundle.
    var scope = "practice", pid: pid_t = 0, bundleId = "", neverTouch: [String] = [], pausedSeeds: [String] = []
    /// v6.8.8.8 s10 (H2): what an app-window lease is for: "type" (its insert steps) or "press" (its press steps).
    var act = "type"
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
        ["id": id, "version": version, "operations": ["availability", "acquire", "release", "press", "type", "select", "scroll", "insert"],
         "transport": "macos-accessibility", "readiness": AXIsProcessTrusted() ? "ready" : "permission-required",
         "permission": AXIsProcessTrusted() ? "granted" : "not-granted", "readinessReason": "Supervised local Chrome rehearsal, typing at the insertion point of a real app's window he asks for (v6.8.8.8 s9), and pressing a button or menu item by name there (s10); no live sites.",
         "scope": "local-rehearsal-only", "scopes": ["practice", "app-window"], "appActs": ["type", "press"], "pressNamesMax": handsPressNamesMax, "typeStepMaxChars": handsTypeStepMaxChars, "maxSteps": 8, "leaseTTLms": 60000, "retries": 0,
         "leased": lease != nil && lease!.expiresAt > brokerNowMs() && lease!.observationRevision == observations.observationRevision,
         "osGating": ["minimum": "26.0"]]
    }
    private func stop() { lease = nil; observations.discardObservations() }
    func invoke(_ call: BrokerCall) {
        if call.op == "availability" { call.finish(manifest()); return }
        if call.op == "release" { for task in tasks.values { task.cancel() }; stop(); call.finish(["released": true]); return }
        // v6.8.8.8 s9 (H2.2): a second named scope, "app-typing" (typing in a real app's window), beside the practice page's;
        // s10 (H2): "app-press" (pressing a button or menu item by name in a real app's window), with its own lease.
        let purpose = call.args["purpose"] as? String
        guard purpose == "native-rehearsal" || purpose == "app-typing" || purpose == "app-press", !busy else { call.fail("refused", "Only one explicitly approved local rehearsal, typing or pressing step may run.", .refused); return }
        if purpose == "app-typing" ? !(call.op == "acquire" || call.op == "insert") : purpose == "app-press" ? !(call.op == "acquire" || call.op == "press") : call.op == "insert" { call.fail("refused", "Typing or pressing in an app takes its own lease and its own steps only.", .refused); return }
        guard let target = call.args["target"] as? String, let taskId = call.args["taskId"] as? String,
              !taskId.isEmpty, taskId.count <= 100, let revision = call.args["taskRevision"] as? Int, revision >= 0 else { call.fail("invalid", "A window and task revision are required.", .invalid); return }
        let capturedEpoch = observations.observationRevision
        let inputsAtCall = observations.ownerInputCount
        busy = true
        let task = Task { @MainActor [weak self] in
            guard let self else { return }
            defer { self.busy = false; self.tasks[call.id] = nil }
            do {
                if call.op == "acquire" && (purpose == "app-typing" || purpose == "app-press") {
                    let pressing = purpose == "app-press"
                    // H2.2: the app he means (the one in front, or one he named), never one on his never-touch list.
                    guard self.lease == nil else { throw HandsError.refused("Release the previous lease first.") }
                    guard AXIsProcessTrusted() else { throw HandsError.refused("macOS has not allowed LocAI Senses Accessibility: System Settings › Privacy & Security › Accessibility › LocAI Senses.") }
                    let added = handsStrings(call.args["neverTouch"]), paused = handsStrings(call.args["pausedSeeds"])
                    // s9A (B1, B6): the app is the one the page bound the typing to before he answered (its pid and bundle id,
                    // from hands.target), read live now; without one, the window she would read (LocAI's own passed over).
                    let app: HandsAppTarget
                    if let raw = call.args["pid"] as? Int, raw > 0 {
                        guard let pid = pid_t(exactly: raw), let live = handsLiveApp(pid) else { throw HandsError.refused("That app is not running any more, so she typed nothing.") }
                        app = live.target
                    } else {
                        let named = (call.args["app"] as? String).map { String($0.prefix(80)) }
                        let pick = await handsPickWindow(named: named, own: handsOwnPage(call.args))
                        switch pick {
                        case let .window(found, _, _, _): app = found.target
                        case let .none(code, line):
                            // s10Z (F1): a press is leased in the app he named with no window open: its menu bar is pressed.
                            guard pressing, code == "no-window", let bare = handsWindowlessApp(named: named) else { throw HandsError.refused(line) }
                            app = bare.target
                        }
                    }
                    if let want = call.args["bundleId"] as? String, !want.isEmpty, want != app.bundleId { throw HandsError.stale }
                    if handsNeverTouch(bundleId: app.bundleId, added: added, pausedSeeds: paused) { throw HandsError.refused("\(app.name) is on your never-touch list, so she does not \(pressing ? "press anything" : "type") in it.") }
                    // The same supervision and quiet wait as the practice page: she starts only once he has let go.
                    guard self.observations.beginSupervision() else { throw HandsError.diagnosed(.monitorSilent, "TIA watches your mouse and keyboard so you can take over, and has not seen them yet. Move the mouse, then ask again. Nothing was typed.", self.observations.supervisionCounts()) }
                    let waitStarted = brokerNowMs()
                    while !handsQuietEnough(secondsSinceInput: self.observations.secondsSinceOwnerInput()) {
                        if brokerNowMs() - waitStarted > 15_000 { throw HandsError.diagnosed(.ownerInputWaitTimeout, "Waiting for you to let go of the mouse and keyboard took more than 15 s, so she paused. Nothing was typed.", ["waitMs": Int(brokerNowMs() - waitStarted)]) }
                        try await Task.sleep(nanoseconds: 50_000_000)
                        try Task.checkCancellation()
                    }
                    let leaseEpoch = self.observations.observationRevision, leaseInputs = self.observations.ownerInputCount
                    // s9A (B6): his click on LocAI's card brought LocAI's window forward: bring the app back, and wait for its
                    // window and a focused text area or field (2.5 s; 3 s right after she opened it).
                    // s10 (H2): a press needs the app in front, not a text field ready.
                    let ready = await handsBringForward(app, waitMs: (call.args["afterOpen"] as? Bool) == true ? 3_000 : 2_500, needField: !pressing)
                    try Task.checkCancellation()
                    // s10Z (F1): a press needs no window (a menu-bar item is found without one); typing does. The window's safety
                    // check runs whenever there is a window.
                    let window = handsFrontWindow(app)
                    if window == nil && !pressing { throw HandsError.refused("\(app.name) has no window open.") }
                    // A window holding a sensitive field is not typed or pressed in, in this build (H4: its whole tree is walked; an
                    // incomplete walk is refused). s10 (H2): in a browser the page's own web area is walked, not its tab strip.
                    let verb = pressing ? "press anything" : "type"
                    if let window {
                        let seen = await handsWindowSafety(app, window)
                        if seen.sensitive { throw HandsError.diagnosed(.sensitiveField, "\(app.name)'s window holds a password, payment or other sensitive field, so she will not \(verb) there.", ["controls": 0]) }
                        if seen.truncated && seen.visited >= 1_500 { throw HandsError.diagnosed(.treeTruncated, "\(app.name)'s window is too large to check for a sensitive field, so she will not \(verb) there.", ["visited": seen.visited]) }
                    }
                    // s10Z (F2): nothing usable has the focus: the places she may type in the window are counted (after the safety
                    // check above, so never in a window holding a sensitive field).
                    let focusable: Set<String> = ["no-focused-field", "not-a-text-field", "no-insertion"]
                    var places: [AXUIElement] = []
                    // v6.8.8.9 s5 (H1): a typing refusal carries its reason code and numbers (codes and counts only): the
                    // readiness code, the focused element's role, the places found, the elements visited, the walk's ms and
                    // whether it was cut short. They reach the turn's record (route.macCommand) and the export.
                    // v6.8.8.9 s7 (H1): the readiness's own walk (its numbers: seen, cut short, ms) is used, not walked again.
                    var walked: HandsPlacesWalk? = ready.walk
                    let numbers = { (code: String) -> [String: Any] in ["ready": code, "role": String(ready.role.prefix(40)), "places": walked?.places.count ?? 0, "visited": walked?.visited ?? 0,
                        "walkMs": walked?.ms ?? 0, "cutShort": walked?.cutShort ?? false, "byTime": walked?.byTime ?? false, "textAreas": walked?.textAreas ?? 0, "waitedMs": ready.waitedMs] }
                    if !pressing, ready.field == nil, let why = ready.why, focusable.contains(why), let window {
                        let w = ready.walk ?? handsTypingPlaces(app, window); walked = w; places = w.places
                        if places.count > 1 { throw HandsError.diagnosed(.notReadyForText, handsPlacesLine(count: places.count, app: app.name), numbers("places-many")) }
                    }
                    if !pressing && places.isEmpty {
                        guard ready.field != nil, ready.why == nil else {
                            let code = ready.why == "no-document" || ready.why == "walk-out-of-time" ? ready.why! : walked.map { $0.cutShort ? "walk-out-of-time" : "no-place" } ?? (ready.why ?? "no-focused-field")
                            throw HandsError.diagnosed(.notReadyForText, handsNotReadyLine(code, app.name), numbers(code))
                        }
                    }
                    guard leaseEpoch == self.observations.observationRevision, !call.cancelled else { throw HandsError.diagnosed(.ownerInputPause, "You moved the mouse or typed while TIA was starting, so she paused. Nothing was typed.", self.observations.supervisionCounts()) }
                    // s10Z (F2): exactly one place: she focuses it by Accessibility and sets the insertion point at its end, only
                    // after his yes, the safety check and the owner-input check. Never a key or mouse event.
                    var role = ready.role, placed = false
                    if let place = places.first {
                        guard let put = await handsPlaceCursor(app, place) else { throw HandsError.diagnosed(.notReadyForText, handsNotReadyLine("cursor-not-placed", app.name), numbers("cursor-not-placed")) }
                        role = put.role; placed = true
                        guard leaseEpoch == self.observations.observationRevision, !call.cancelled else { throw HandsError.diagnosed(.ownerInputPause, "You moved the mouse or typed while TIA was starting, so she paused. Nothing was typed.", self.observations.supervisionCounts()) }
                    }
                    var lease = HandsLease(id: UUID().uuidString, target: "app-\(app.pid)", taskId: taskId, document: "", taskRevision: revision,
                        observationRevision: leaseEpoch, expiresAt: brokerNowMs() + 60000, ownerInputs: leaseInputs)
                    lease.scope = "app-window"; lease.pid = app.pid; lease.bundleId = app.bundleId; lease.neverTouch = added; lease.pausedSeeds = paused; lease.act = pressing ? "press" : "type"
                    self.lease = lease
                    call.finish(["leaseId": lease.id, "target": lease.target, "expiresAt": lease.expiresAt, "maxSteps": 8, "scope": "app-window", "app": app.name, "bundleId": app.bundleId, "role": role,
                                 "quietWaitMs": Int(brokerNowMs() - waitStarted), "typeStepMaxChars": handsTypeStepMaxChars,
                                 "front": ready.front, "frontBy": ready.frontBy, "readyWaitMs": ready.waitedMs,
                                 "window": window != nil, "placedCursor": placed]); return
                }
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
                if call.op == "insert" {
                    // H2.2: one step of typing in a real app's window, under the same lease rules: its id, target, task,
                    // expiry, the 8-step cap, a once-only action id, and (above) no input of his since the lease began.
                    guard var lease = self.lease, lease.scope == "app-window", lease.act == "type", lease.target == target, lease.taskId == taskId, lease.taskRevision == revision,
                          lease.id == call.args["leaseId"] as? String, lease.expiresAt > brokerNowMs(), lease.steps < 8,
                          let actionId = call.args["actionId"] as? String, !actionId.isEmpty, actionId.count <= 160,
                          call.args["intentRef"] as? String == actionId, !self.used.contains(actionId), self.used.count < 256,
                          let text = call.args["value"] as? String, text.count <= handsTypeStepMaxChars else {
                        throw HandsError.refused("The lease or the action identity is stale, exhausted or already attempted, or the text is over \(handsTypeStepMaxChars) characters. Nothing was typed.")
                    }
                    if let why = handsTypingRefusal(text) { throw HandsError.refused(why == "card-number" ? "She never types a card number." : why == "one-time-code" ? "She never types a one-time code." : "There was nothing to type.") }
                    let app = HandsAppTarget(pid: lease.pid, bundleId: lease.bundleId, name: NSRunningApplication(processIdentifier: lease.pid)?.localizedName ?? lease.bundleId)
                    guard NSRunningApplication(processIdentifier: lease.pid)?.bundleIdentifier == lease.bundleId, !handsNeverTouch(bundleId: lease.bundleId, added: lease.neverTouch, pausedSeeds: lease.pausedSeeds) else { throw HandsError.stale }
                    guard let window = handsFrontWindow(app) else { throw HandsError.diagnosed(.sensitiveField, "A sensitive field is in that window now, so she stopped. Nothing more was typed.", ["controls": 0]) }
                    let safety = await handsWindowSafety(app, window)
                    guard !safety.sensitive else { throw HandsError.diagnosed(.sensitiveField, "A sensitive field is in that window now, so she stopped. Nothing more was typed.", ["controls": 0]) }
                    let field = handsTypingField(app)
                    guard let element = field.field else { throw HandsError.refused(field.why == "sensitive-field" ? "That field is sensitive, so she stopped." : "\(app.name) no longer offers a text field she can type in, so she stopped.") }
                    // No await between the final owner/Stop check and the one Accessibility write. Never a key or mouse event.
                    try Task.checkCancellation()
                    guard !call.cancelled, self.lease?.id == lease.id, lease.ownerInputs == self.observations.ownerInputCount else { throw HandsError.diagnosed(.ownerInputPause, "You moved the mouse or typed, so TIA paused. Nothing more was typed.", self.observations.supervisionCounts()) }
                    self.used.insert(actionId); lease.steps += 1; self.lease = lease
                    let first = handsInsert(element, text)
                    if first.code != .success { self.stop() }
                    // H4: one write; a read-back that missed is read again (bounded), never written again.
                    let late = first.code == .success && !first.readBack ? await handsReadBackLate(element, before: first.before, text: text) : nil
                    var r = (code: first.code, readBack: first.readBack || late != nil)
                    /* v6.8.8.9 s6 (H4): a page that discarded the insertion gets one value write at the insertion point, after the same
                       owner, Stop and lease checks (nothing of his since, the field unchanged in kind), and the read-back decides. */
                    var valueWrite: [String: Any] = [:]
                    if first.code == .success && !r.readBack {
                        try Task.checkCancellation()
                        if !call.cancelled, self.lease?.id == lease.id, lease.ownerInputs == self.observations.ownerInputCount {
                            let v = handsValueSplice(element, before: first.before, text: text, at: first.at)
                            var held = v.readBack
                            if v.settable && v.code == .success && !held { held = await handsReadBackLate(element, before: first.before, text: text) != nil }
                            valueWrite = ["valueWrite": v.settable, "valueWriteAxCode": Int(v.code.rawValue), "valueWriteReadBack": held]
                            if held { r.readBack = true }
                        } else { valueWrite = ["valueWrite": false, "valueWriteSkipped": "owner-input-or-stop"] }
                    }
                    var finished: [String: Any] = ["attempted": true, "verified": r.readBack, "readBack": r.readBack, "readBackTries": first.readBack ? 1 : (late ?? 0), "outcome": r.readBack ? "done" : "uncertain", "axCode": Int(r.code.rawValue),
                                 "actionId": actionId, "taskId": taskId, "taskRevision": revision, "transport": "macos-accessibility", "attribute": "AXSelectedText", "role": field.role, "app": app.name,
                                 "leaseReleased": r.code != .success, "stepsLeft": 8 - lease.steps]
                    for (k, v) in valueWrite { finished[k] = v }
                    call.finish(finished,
                                receiptExtra: ["actor": "tai", "taskId": taskId, "capability": "hands.insert", "currentStep": "insert", "outcome": r.readBack ? "done" : "uncertain", "ownerControl": "stop", "chars": text.count]); return
                }
                if call.op == "press" && purpose == "app-press" {
                    // s10 (H2): one press of a button or menu item by name in a real app's window, under the same lease rules as
                    // typing: its id, target, task, expiry, the 8-step cap, a once-only action id, and no input of his since.
                    guard var lease = self.lease, lease.scope == "app-window", lease.act == "press", lease.target == target, lease.taskId == taskId, lease.taskRevision == revision,
                          lease.id == call.args["leaseId"] as? String, lease.expiresAt > brokerNowMs(), lease.steps < 8,
                          let actionId = call.args["actionId"] as? String, !actionId.isEmpty, actionId.count <= 160,
                          call.args["intentRef"] as? String == actionId, !self.used.contains(actionId), self.used.count < 256,
                          let control = call.args["control"] as? String, !control.trimmingCharacters(in: .whitespaces).isEmpty, control.count <= 200 else {
                        throw HandsError.refused("The lease or the action identity is stale, exhausted or already attempted, or no control was named. Nothing was pressed.")
                    }
                    // H4: a pay or buy control is not offered; a send or delete control only after its own card, unless his own
                    // pill for that kind is "On her own" (v6.8.8.10 s1 Gate B: `relaxed`, bound by the consent grant). The rule is
                    // handsPressConsent (HandsRules.swift), the one the page's hands-acts.mjs holds equal.
                    let carded = (call.args["card"] as? Bool) == true
                    let relaxed = ((call.args["relaxed"] as? [Any]) ?? []).compactMap { $0 as? String }.filter { handsRelaxable.contains($0) }
                    func allowed(_ name: String) throws {
                        let kind = handsControlCategory(name)
                        let need = handsPressConsent(category: kind, pressing: "ask", windowSensitive: false, relaxed: relaxed)
                        if need == "not-offered" { throw HandsError.refused("In this build she does not press \(name): paying and buying stay with you for now. Nothing was pressed.") }
                        if need == "card" && !carded { throw HandsError.refused("\(name) \(kind == "send" ? "sends" : "deletes"), so it needs its own card first. Nothing was pressed.") }
                    }
                    try allowed(control)
                    let app = HandsAppTarget(pid: lease.pid, bundleId: lease.bundleId, name: NSRunningApplication(processIdentifier: lease.pid)?.localizedName ?? lease.bundleId)
                    guard NSRunningApplication(processIdentifier: lease.pid)?.bundleIdentifier == lease.bundleId, !handsNeverTouch(bundleId: lease.bundleId, added: lease.neverTouch, pausedSeeds: lease.pausedSeeds) else { throw HandsError.stale }
                    // s10Z (F1): with no window open only the app's menu bar is looked in (handsFindControls with no window); the
                    // window's safety check runs whenever there is a window.
                    let window = handsFrontWindow(app)
                    if let window {
                        let seen = await handsWindowSafety(app, window)
                        if seen.sensitive { throw HandsError.diagnosed(.sensitiveField, "\(app.name)'s window holds a password, payment or other sensitive field, so she will not press anything there.", ["controls": 0]) }
                        if seen.truncated && seen.visited >= 1_500 { throw HandsError.diagnosed(.treeTruncated, "\(app.name)'s window is too large to check for a sensitive field, so she will not press anything there.", ["visited": seen.visited]) }
                    }
                    let find = handsFindControls(app, window: window, name: control)
                    guard find.matches.count == 1, let matched = find.matches.first else {
                        // The names found go in her line (the message), never in the receipt's diagnostics (codes and numbers only).
                        let many = find.matches.count > 1, names = find.seen.joined(separator: "; ")
                        throw HandsError.diagnosed(many ? .controlAmbiguous : .controlNotFound, many ? "More than one control in \(app.name) is named \(control), so she pressed none. Found: \(names)." : "Nothing in \(app.name) is named \(control), so she pressed nothing.\(names.isEmpty ? "" : " Found: \(names).")", ["matches": find.matches.count, "named": find.seen.count])
                    }
                    try allowed(matched.name)   // the control's own name is classed too
                    let before = handsWindowState(app)
                    // No await between the final owner/Stop check and the one Accessibility press. Never a key or mouse event.
                    try Task.checkCancellation()
                    guard !call.cancelled, self.lease?.id == lease.id, lease.ownerInputs == self.observations.ownerInputCount else { throw HandsError.diagnosed(.ownerInputPause, "You moved the mouse or typed, so TIA paused. Nothing was pressed.", self.observations.supervisionCounts()) }
                    self.used.insert(actionId); lease.steps += 1; self.lease = lease
                    let code = handsPressControl(matched)
                    if code != .success { self.stop() }
                    // H6: "pressed" only on Accessibility's .success; then what is in front (bounded wait when typing follows).
                    let forText = (call.args["then"] as? String) == "type"
                    var after = HandsAfterPress()
                    if code == .success { after = await handsAfterPress(app, before: before, waitMs: forText ? 2_500 : 600, forText: forText) }
                    let front: [String: Any] = ["title": after.title, "newWindow": after.newWindow, "sheet": after.sheet, "textReady": after.textReady]
                    call.finish(["attempted": true, "pressed": code == .success, "axCode": Int(code.rawValue), "control": matched.name, "path": matched.path, "role": matched.role,
                                 "category": handsControlCategory(matched.name) ?? "", "app": app.name, "front": front, "window": window != nil,
                                 "waitedMs": after.waitedMs, "actionId": actionId, "taskId": taskId, "taskRevision": revision, "transport": "macos-accessibility", "action": "AXPress",
                                 "leaseReleased": code != .success, "stepsLeft": 8 - lease.steps],
                                receiptExtra: ["actor": "tai", "taskId": taskId, "capability": "hands.press", "currentStep": "press", "outcome": code == .success ? "pressed" : "uncertain", "ownerControl": "stop"]); return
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
