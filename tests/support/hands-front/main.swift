// v6.8.8.8 session 9 (H2.2, H2.6, H2.7) — the harness main for the `hands-front` probe stage (scripts/probe/probes/hands-front.mjs), no longer a CI test.
// Compiled with the whole of LocAI Senses except its own main.swift (the file list of scripts/tai-native/build.mjs), so
// handsTypingField, handsInsert and handsWindowText here are the ones LocAI Senses runs. Nothing of them is copied.
// One process, run on the CI Mac, prints one line per check: `PASS name`, `FAIL name — why`, `NOT_RUN reason` (exit 2),
// `NOTES_SKIPPED reason`, and last `OK` (exit 0) or `FAILED n` (exit 1).
//   1. Accessibility is needed. Without it: `NOT_RUN accessibility-not-granted`, exit 2, nothing else touched.
//   2. A window of this process holds a secure field with focus: handsTypingField refuses it (sensitive-field) and
//      handsWindowText marks the window sensitive and never lists the secret.
//   3. TextEdit opens a made-up .txt file in a temp folder; she types into it with handsInsert and the document is read back.
//   TextEdit is quit without saving and the temp folder removed. If TextEdit was already running (his own documents may be
//   open) nothing is touched: `NOT_RUN textedit-already-running`.
import AppKit
import ApplicationServices
import Foundation

func say(_ s: String) { print(s); fflush(stdout) }
var failed = 0
var tempFolder: URL?
func check(_ name: String, _ ok: Bool, _ detail: String = "") {
    say("\(ok ? "PASS" : "FAIL") \(name)\(ok || detail.isEmpty ? "" : " — \(detail)")")
    if !ok { failed += 1 }
}
func finish() -> Never {
    if let f = tempFolder { try? FileManager.default.removeItem(at: f) }
    if failed == 0 { say("OK"); exit(0) }
    say("FAILED \(failed)"); exit(1)
}

guard AXIsProcessTrusted() else { say("NOT_RUN accessibility-not-granted"); exit(2) }
let textEditId = "com.apple.TextEdit"
guard NSRunningApplication.runningApplications(withBundleIdentifier: textEditId).isEmpty else { say("NOT_RUN textedit-already-running"); exit(2) }

/// Accessibility calls into this same process cannot be answered while the main thread waits, so they run on another
/// thread while the main run loop keeps turning.
func offMain<T>(_ work: @escaping () -> T) -> T {
    let lock = NSLock(); var result: T?
    DispatchQueue.global().async { let r = work(); lock.lock(); result = r; lock.unlock() }
    while true {
        lock.lock(); let r = result; lock.unlock()
        if let r { return r }
        RunLoop.current.run(until: Date(timeIntervalSinceNow: 0.02))
    }
}
func pause(_ seconds: Double) { RunLoop.current.run(until: Date(timeIntervalSinceNow: seconds)) }

// ── 2. the secure field of a made-up window of this process ─────────────────────────────────────────────────────────
let secret = "hunter2-made-up-secret-9"
let nsApp = NSApplication.shared
nsApp.setActivationPolicy(.regular)
let win = NSWindow(contentRect: NSRect(x: 240, y: 240, width: 420, height: 140), styleMask: [.titled], backing: .buffered, defer: false)
win.title = "Session nine secure window"
let label = NSTextField(labelWithString: "made-up visible label")
label.frame = NSRect(x: 20, y: 90, width: 380, height: 22)
let secure = NSSecureTextField(frame: NSRect(x: 20, y: 40, width: 380, height: 24))
secure.stringValue = secret
win.contentView?.addSubview(label); win.contentView?.addSubview(secure)
nsApp.finishLaunching()
nsApp.activate(ignoringOtherApps: true)
win.makeKeyAndOrderFront(nil)
win.makeFirstResponder(secure)
let me = HandsAppTarget(pid: getpid(), bundleId: Bundle.main.bundleIdentifier ?? "local.locai.hands-front-sim", name: "hands-front-sim")

var secureResult: (field: AXUIElement?, role: String, why: String?) = (nil, "", "no-focused-field")
let secureDeadline = Date(timeIntervalSinceNow: 8)
repeat {
    win.makeFirstResponder(secure)
    secureResult = offMain { handsTypingField(me) }
    if secureResult.why == "sensitive-field" { break }
    pause(0.25)
} while Date() < secureDeadline
check("secure_field_is_refused_as_sensitive", secureResult.field == nil && secureResult.why == "sensitive-field", "field \(secureResult.field == nil ? "nil" : "returned"), role \(secureResult.role), why \(secureResult.why ?? "nil")")

let secureText: HandsWindowText? = offMain { handsFrontWindow(me).map { handsWindowText($0) } }
check("window_with_a_secure_field_is_marked_sensitive", secureText?.sensitive == true, secureText == nil ? "no window found for this process" : "sensitive was false")
check("secure_value_never_appears_in_the_window_text", secureText != nil && !(secureText!.lines.joined(separator: "\n").contains(secret)) && !(secureText!.lines.joined(separator: "\n").contains("hunter2")), secureText == nil ? "no window found for this process" : "the secret was in the lines")
win.orderOut(nil)
nsApp.setActivationPolicy(.accessory)

// ── 3. TextEdit, a document this harness opened itself ──────────────────────────────────────────────────────────────
let folder = FileManager.default.temporaryDirectory.appendingPathComponent("locai-s9-hands-\(UUID().uuidString)")
try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
tempFolder = folder
let file = folder.appendingPathComponent("made-up-note.txt")
let original = "original text from the test"
let typed = "session nine works"
try? (original + "\n").write(to: file, atomically: true, encoding: .utf8)
var editor: NSRunningApplication?

func quitEditor() {
    if let e = editor ?? NSRunningApplication.runningApplications(withBundleIdentifier: textEditId).first {
        e.forceTerminate()   // never a Save sheet: the document was only ever the test's own
        let end = Date(timeIntervalSinceNow: 5)
        while !e.isTerminated && Date() < end { pause(0.1) }
    }
}

let opener = Process()
opener.executableURL = URL(fileURLWithPath: "/usr/bin/open")
opener.arguments = ["-a", "TextEdit", file.path]
do { try opener.run() } catch { check("textedit_opened_the_made_up_file", false, "open failed: \(error)"); finish() }

var found: (field: AXUIElement?, role: String, why: String?) = (nil, "", "no-focused-field")
let editDeadline = Date(timeIntervalSinceNow: 10)
var target: HandsAppTarget?
repeat {
    pause(0.3)
    if editor == nil { editor = NSRunningApplication.runningApplications(withBundleIdentifier: textEditId).first }
    if let e = editor, target == nil { target = HandsAppTarget(pid: e.processIdentifier, bundleId: textEditId, name: e.localizedName ?? "TextEdit") }
    if let t = target {
        found = offMain { handsTypingField(t) }
        if found.field != nil { break }
    }
} while Date() < editDeadline
check("textedit_opened_the_made_up_file", target != nil, "TextEdit did not appear within 10 s")
check("textedit_text_area_is_offered_for_typing", found.field != nil && found.role == "AXTextArea" && found.why == nil, "role \(found.role), why \(found.why ?? "nil") within 10 s")

if let field = found.field {
    let before = offMain { (handsAX(field, kAXValueAttribute) as? String) ?? "" }
    check("textedit_document_held_the_original_text", before.contains(original), "value was \(before.count) characters and lacked the original")
    let r = offMain { handsInsert(field, typed) }
    check("insert_succeeded_and_read_back", r.code == .success && r.readBack, "AX code \(r.code.rawValue), readBack \(r.readBack)")
    let after = offMain { (handsAX(field, kAXValueAttribute) as? String) ?? "" }
    check("document_holds_both_the_original_and_the_inserted_text", after.contains(original) && after.contains(typed), "value is \(after.count) characters; original \(after.contains(original)), inserted \(after.contains(typed))")
}
quitEditor()
check("textedit_quit_without_saving", NSRunningApplication.runningApplications(withBundleIdentifier: textEditId).isEmpty, "TextEdit was still running after forceTerminate and 5 s")

// ── 4. Notes ────────────────────────────────────────────────────────────────────────────────────────────────────────
say("NOTES_SKIPPED a CI Mac has no notes of ours to type into safely, so Notes is neither opened nor touched; the attribute is proven on TextEdit's text area only")
finish()
