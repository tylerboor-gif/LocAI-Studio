// LocAI v6.8.5 M1 — LocAI Voice.app entry point (bundle id local.locai.voice, LSUIElement background agent).
// Launched by the LocAI launcher through LaunchServices with --socket, --token-file and --app voice.
import Foundation

guard let args = BrokerArgs.parse(CommandLine.arguments) else {
    brokerLog("LocAI Voice is started by the LocAI launcher, not directly.")
    exit(64)
}
let voiceModule = VoiceModule()
let runtime = BrokerRuntime(app: "voice", modules: [voiceModule, SystemModule(app: "voice")])
voiceEventSink = { body in runtime.event("voice", body) }
runtime.run(args)
