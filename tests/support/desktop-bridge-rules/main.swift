// LocAI v6.8.8.10 session 2 (Gate A) — runs DesktopBridgeRules.swift (with HandsRules.swift, whose handsTypingRefusal it uses) over
// the strings in the JSON array file named by argument 1 and prints {"clip": [...], "url": [...], "line": [...]} for the test to
// compare with scripts/tai-native/desktop-bridge.mjs. Foundation only. v6.8.8.11 s2 (Gate C): the file may instead hold
// {"budget": [{app, confirmed, firstGrant}], "after": [{app, confirmed, answered, errorNumber}]}: prints the same two lists answered.
// v6.8.8.13 s1 (A2): or {"own": [address], "pages": [lines], "ports": [port]}: for each port, desktopIsOwnTab of each and desktopFindPage of each ({url, title, reason, others} or null).
import Foundation
let data = try! Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))
let read = try! JSONSerialization.jsonObject(with: data)
if let cases = read as? [String: [String]], let own = cases["own"] {
    let byPort = (cases["ports"] ?? [""]).map { port -> [String: Any] in
        let pages = (cases["pages"] ?? []).map { l -> Any in desktopFindPage(l, port: port).map { ["url": $0.url, "title": $0.title, "reason": $0.reason, "others": $0.others] as [String: Any] } ?? NSNull() }
        return ["own": own.map { desktopIsOwnTab($0, port: port) }, "pages": pages]
    }
    print(String(data: try! JSONSerialization.data(withJSONObject: byPort, options: [.sortedKeys]), encoding: .utf8)!)
    exit(0)
}
if let cases = read as? [String: [[String: Any]]] {
    let budget = (cases["budget"] ?? []).map { c -> [String: Any] in
        let b = desktopReadBudget(c["app"] as! String, confirmed: c["confirmed"] as! [String], firstGrant: c["firstGrant"] as! Bool)
        return ["first": b.first, "eventSeconds": b.eventSeconds, "deadlineMs": b.deadlineMs]
    }
    let after = (cases["after"] ?? []).map { c in desktopConfirmedAfter(c["confirmed"] as! [String], app: c["app"] as! String, answered: c["answered"] as! Bool, errorNumber: (c["errorNumber"] as? NSNumber)?.intValue) }
    print(String(data: try! JSONSerialization.data(withJSONObject: ["budget": budget, "after": after] as [String: Any], options: [.sortedKeys]), encoding: .utf8)!)
    exit(0)
}
let inputs = read as! [String]
let out: [String: Any] = [
    "clip": inputs.map { desktopClipboardRefusal($0) as Any? ?? NSNull() },
    "url": inputs.map { desktopWebUrl($0) as Any? ?? NSNull() },
    "line": inputs.map { desktopLine($0) },
]
let json = try! JSONSerialization.data(withJSONObject: out, options: [.sortedKeys])
print(String(data: json, encoding: .utf8)!)
