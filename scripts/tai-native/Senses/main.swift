// LocAI v6.8.5 M1 — LocAI Senses.app entry point (bundle id local.locai.senses, LSUIElement background agent).
// Launched by the LocAI launcher through LaunchServices with --socket, --token-file and --app senses.
// One module file per capability: system (M1), Apple model (M3), image sources, Vision, NaturalLanguage, Calendar and
// Spotlight (M6).
import Foundation

guard let args = BrokerArgs.parse(CommandLine.arguments) else {
    brokerLog("LocAI Senses is started by the LocAI launcher, not directly.")
    exit(64)
}
sensesExchangeDir = (args.socket as NSString).deletingLastPathComponent + "/x"   // created 0700 by the launcher (M6)
let runtime = BrokerRuntime(app: "senses", modules: sensesModules())
sensesEventSink = { module, body in runtime.event(module, body) }   // v6.8.8.6 session 3 (Gate N): a notification click
runtime.run(args)
