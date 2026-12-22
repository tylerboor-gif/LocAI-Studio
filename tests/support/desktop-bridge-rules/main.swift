// LocAI v6.8.8.10 session 2 (Gate A) — runs DesktopBridgeRules.swift (with HandsRules.swift, whose handsTypingRefusal it uses) over
// the strings in the JSON array file named by argument 1 and prints {"clip": [...], "url": [...], "line": [...]} for the test to
// compare with scripts/tai-native/desktop-bridge.mjs. Foundation only.
import Foundation
let data = try! Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))
let inputs = try! JSONSerialization.jsonObject(with: data) as! [String]
let out: [String: Any] = [
    "clip": inputs.map { desktopClipboardRefusal($0) as Any? ?? NSNull() },
    "url": inputs.map { desktopWebUrl($0) as Any? ?? NSNull() },
    "line": inputs.map { desktopLine($0) },
]
let json = try! JSONSerialization.data(withJSONObject: out, options: [.sortedKeys])
print(String(data: json, encoding: .utf8)!)
