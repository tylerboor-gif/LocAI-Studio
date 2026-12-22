// LocAI v6.8.8.10 session 2 (Gate A) — whether macOS lets LocAI Senses read the clipboard at all.
// macOS 27.2 gives each app a pasteboard access setting (`NSPasteboard.accessBehavior`); "always deny" means he said no.
// The spelling is not yet proven on the owner's SDK, so build.mjs typechecks this file by itself first and passes
// `-D LOCAI_PASTEBOARD_ACCESS` only if it compiles (pasteboardAccessFlags); a wrong spelling can never stop LocAI Senses
// building: the read then cannot tell, and macOS's own prompt still decides.
import AppKit
import Foundation

#if LOCAI_PASTEBOARD_ACCESS
/// True when macOS says LocAI Senses may never read the clipboard; false when it may (or asks); nil before macOS 27.2.
func desktopPasteboardDenied() -> Bool? {
    if #available(macOS 27.2, *) { return NSPasteboard.general.accessBehavior == .alwaysDeny }
    return nil
}
#else
/// Not compiled with the access check: it cannot tell.
func desktopPasteboardDenied() -> Bool? { nil }
#endif
