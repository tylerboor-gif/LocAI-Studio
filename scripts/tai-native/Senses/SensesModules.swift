// LocAI v6.8.5 — the module list for LocAI Senses.app. Each capability is one file and one entry here.
import Foundation

func sensesModules() -> [BrokerModule] {
    return [SystemModule(app: "senses"), AppleModelModule(), ImageSourceModule(), VisionModule(), LanguageModule(), CalendarModule(), SpotlightModule()]
}
