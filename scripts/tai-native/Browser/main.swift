// LocAI v6.8.7.1 D2 — LocAI Browser.app entry point (bundle id local.locai.browser).
// TAI's own WebKit browser: a normal windowed app (not a background agent) whose window opens without taking focus.
// It holds no macOS privacy permissions; web content never shares a process with Mail, Contacts or the camera.
// Launched by the LocAI launcher with --socket, --token-file and --app browser (and --allow-loopback 1 for the
// fixture pages only). Speaks the same broker protocol as LocAI Senses and LocAI Voice.
import AppKit

guard let browserArgs = BrokerArgs.parse(CommandLine.arguments) else {
    brokerLog("LocAI Browser is started by the LocAI launcher, not directly.")
    exit(64)
}
browserExchangeDir = (browserArgs.socket as NSString).deletingLastPathComponent + "/x"
browserAllowLoopback = CommandLine.arguments.contains("--allow-loopback")
// v6.8.8.6 session 6B (E5): started for the booking service only (supervisor.mjs browserCommit); see BrowserModule.act.
browserAcceptsCommit = CommandLine.arguments.contains("--commit-presses")
let browserApplication = NSApplication.shared
_ = browserApplication.setActivationPolicy(.regular)
let browserRuntime = BrokerRuntime(app: "browser", modules: [SystemModule(app: "browser"), BrowserModule()])
browserEventSink = { body in browserRuntime.event("browser", body) }
browserRuntime.start(browserArgs)
browserApplication.run()
