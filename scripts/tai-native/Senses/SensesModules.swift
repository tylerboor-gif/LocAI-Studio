// LocAI v6.8.5 — the module list for LocAI Senses.app. Each capability is one file and one entry here.
// v6.8.6 Gate A: shortcuts (ShortcutsModule.swift over the Foundation-only ShortcutsRunner.swift).
// v6.8.6.4 Gate 7: the first readers, read only: reminders (EventKit) and mail (the Mail app, Apple automation).
// v6.8.7.3 D1: privateCloud (PrivateCloudQuotaModule.swift): reads Apple's Private Cloud Compute quota state; never calls the model.
// v6.8.7.3 D7: objectLift (ObjectLiftModule.swift over the Foundation-only ObjectCutout.swift): one still → the cut-out of the object in hand.
// v6.8.8 P0: afm2Probe (AppleProbeAFM2.swift), PROBE ONLY: one fixed prompt to Apple's private cloud through a profile.
// v6.8.8.6 Gate V (V3): notify (NotifyModule.swift), PROBE ONLY: ask for notification permission and post one local notification.
// v6.8.8.7 s4 (Gate H1, H2): apps (AppsModule.swift: open an app by its name) and media (MediaModule.swift: play, pause, next,
// previous in Music, TV and Spotify through the one script runner, Shared/AppleScriptRunner.swift).
// v6.8.8.10 s2 (Gate A): desktopBridge (DesktopBridgeModule.swift): the Finder selection, the front browser tab and the clipboard, read only.
import Foundation

func sensesModules() -> [BrokerModule] {
    let hands = HandsModule()
    return [SystemModule(app: "senses"), AppleModelModule(), ImageSourceModule(), VisionModule(), hands, HandsExecutorModule(observations: hands), LanguageModule(), CalendarModule(), SpotlightModule(), ShortcutsModule(), RemindersModule(), MailModule(), VolumeModule(), HandPoseModule(), ContactsModule(), PrivateCloudQuotaModule(), ObjectLiftModule(), NotifyModule(), AFM2ProbeModule(), AppsModule(), MediaModule(), DesktopBridgeModule()]
}
