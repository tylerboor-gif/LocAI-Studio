// LocAI v6.8.5 M1 — LocAI Senses.app entry point (bundle id local.locai.senses, LSUIElement background agent).
// Launched by the LocAI launcher through LaunchServices with --socket, --token-file and --app senses.
// M1 ships the spine only (module "system"). Later milestones add one module file per capability:
// Apple model (M3), Vision, screen, camera source, NaturalLanguage, Calendar, Spotlight (M6).
import Foundation

guard let args = BrokerArgs.parse(CommandLine.arguments) else {
    brokerLog("LocAI Senses is started by the LocAI launcher, not directly.")
    exit(64)
}
let runtime = BrokerRuntime(app: "senses", modules: sensesModules())
runtime.run(args)
