// v6.8.6.2 Gate D — scripted scenarios for AppleToolCalls.swift (Foundation only), assembled by
// scripts/tai-native/apple-tools-sim.mjs. The "TypeScript side" is simulated by answering emitted chunks.
// Prints one JSON line per scenario: { scenario, correct, ... }. Linux simulation: not the Apple framework.

func row(_ scenario: String, _ correct: Bool, _ extra: [String: Any] = [:]) {
    var o: [String: Any] = ["scenario": scenario, "correct": correct]
    for (k, v) in extra { o[k] = v }
    let d = try! JSONSerialization.data(withJSONObject: o, options: [.sortedKeys])
    print(String(data: d, encoding: .utf8)!)
}
func decl(_ n: String, _ d: String = "Reads something.") -> [String: Any] { ["name": n, "description": d, "fields": [["name": "start", "kind": "string", "description": "YYYY-MM-DD"]]] }

// 1. declarations: valid list, cap 8, description bound, names, enums
do {
    let ok = appleToolDecls([decl("calendar_read"), decl("projects_files_list")])
    let nine = appleToolDecls((0..<9).map { decl("tool_\($0)") })
    let long = appleToolDecls([decl("calendar_read", String(repeating: "x", count: 201))])
    let badName = appleToolDecls([decl("Calendar Read")])
    let dup = appleToolDecls([decl("a_tool"), decl("a_tool")])
    let enumNoChoices = appleToolDecls([["name": "t", "description": "d", "fields": [["name": "x", "kind": "enum"]]]])
    let none = appleToolDecls(nil)
    row("declarations-bounded", ok.decls.count == 2 && ok.problem == nil && nine.problem != nil && long.problem != nil && badName.problem != nil && dup.problem != nil && enumNoChoices.problem != nil && none.decls.isEmpty && none.problem == nil,
        ["valid": ok.decls.count, "nineRefused": nine.problem != nil, "longRefused": long.problem != nil])
}

let broker = AppleToolBroker()

// 2. a call is emitted, answered, and its result reaches the model (bounded to 1,500 characters)
do {
    broker.setDeadline(session: "s1", ms: 2000); broker.beginTurn("s1")
    var emitted: [String: Any] = [:]
    let text = await broker.call(session: "s1", name: "calendar_read", arguments: ["start": "2026-11-14"]) { id, payload in
        emitted = payload
        DispatchQueue.global().asyncAfter(deadline: .now() + 0.05) { broker.resolve(session: "s1", callId: id, result: "Chicago trip 9:00–11:00", error: nil) }
    }
    row("call-answered", text == "Chicago trip 9:00–11:00" && (emitted["type"] as? String) == "toolCall" && (emitted["name"] as? String) == "calendar_read" && emitted["callId"] is String,
        ["result": text])
    let big = await broker.call(session: "s1", name: "calendar_read", arguments: [:]) { id, _ in broker.resolve(session: "s1", callId: id, result: String(repeating: "e", count: 4000), error: nil) }
    row("result-bounded-1500", big.count == AppleToolLimits.maxResultChars && big.hasSuffix("…"), ["chars": big.count])
}

// 3. deadline: no answer → a typed "unavailable" result after the per-call deadline
do {
    broker.setDeadline(session: "s2", ms: 600); broker.beginTurn("s2")
    let t0 = Date()
    var lateId = ""
    let text = await broker.call(session: "s2", name: "calendar_read", arguments: [:]) { id, _ in lateId = id }
    let ms = Int(Date().timeIntervalSince(t0) * 1000)
    row("deadline-typed-unavailable", text.contains("\"status\":\"unavailable\"") && ms >= 550 && ms < 3000 && broker.pendingCount == 0, ["ms": ms])
    let late = !lateId.isEmpty && broker.resolve(session: "s2", callId: lateId, result: "too late", error: nil)
    row("late-answer-ignored", late == false)
}

// 4. at most 4 calls per turn; the 5th never reaches TypeScript
do {
    broker.setDeadline(session: "s3", ms: 2000); broker.beginTurn("s3")
    var emits = 0
    var results: [String] = []
    for _ in 0..<5 { results.append(await broker.call(session: "s3", name: "projects_files_list", arguments: [:]) { id, _ in emits += 1; broker.resolve(session: "s3", callId: id, result: "ok", error: nil) }) }
    row("max-4-calls-per-turn", emits == 4 && results.prefix(4).allSatisfy { $0 == "ok" } && results[4] == AppleToolTyped.limit, ["emits": emits])
    broker.beginTurn("s3")
    let again = await broker.call(session: "s3", name: "projects_files_list", arguments: [:]) { id, _ in broker.resolve(session: "s3", callId: id, result: "ok", error: nil) }
    row("limit-resets-next-turn", again == "ok")
}

// 5. a refusal from the dispatcher reaches the model as a typed refusal; another session cannot answer
do {
    broker.setDeadline(session: "s4", ms: 2000); broker.beginTurn("s4")
    var foreign = true
    let text = await broker.call(session: "s4", name: "calendar_create", arguments: [:]) { id, _ in
        foreign = broker.resolve(session: "other", callId: id, result: "hijack", error: nil)
        broker.resolve(session: "s4", callId: id, result: nil, error: "Calendar create is not something TAI’s model may call.")
    }
    row("refusal-typed-and-session-bound", foreign == false && text.contains("\"status\":\"refused\"") && !text.contains("hijack"))
}

// 6. ending the turn (abort) resolves every pending call as cancelled
do {
    broker.setDeadline(session: "s5", ms: 30000); broker.beginTurn("s5")
    DispatchQueue.global().asyncAfter(deadline: .now() + 0.1) { broker.endTurn("s5") }
    let t0 = Date()
    let text = await broker.call(session: "s5", name: "calendar_read", arguments: [:]) { _, _ in }
    let ms = Int(Date().timeIntervalSince(t0) * 1000)
    row("abort-cancels-pending", text == AppleToolTyped.cancelled && ms < 5000 && broker.pendingCount == 0, ["ms": ms])
}

// 7. deadline bounds
do {
    broker.setDeadline(session: "s6", ms: 5); broker.beginTurn("s6")
    let t0 = Date()
    _ = await broker.call(session: "s6", name: "x", arguments: [:]) { _, _ in }
    let ms = Int(Date().timeIntervalSince(t0) * 1000)
    row("deadline-clamped-min-500ms", ms >= 450, ["ms": ms])
}
