// Append to the exact R2-POLICY-BEGIN/END block from TaiSpeechHelper.swift and import Foundation (tests/live-session/v69-s1-late-words.ts does, and runs it).
// Luna/native-only focused check: exercises production Swift functions, no synthetic claim of AEC.
func expect(_ reason: String, age: Double?, text: String, spoken: String, active: Bool = true) {
    let actual = interruptionDecision(enabled: true, playback: active, wordCount: words(text).count,
        stopCommand: isStopCommand(text), echo: looksLikeEcho(text, spoken: spoken), energyAgeMs: age)
    precondition(actual == reason, "expected \(reason), received \(actual)")
}
expect("interrupt-speech", age: 650, text: "I disagree with that conclusion", spoken: "That is the conclusion I reached")
expect("echo", age: 0, text: "the conclusion I reached", spoken: "That is the conclusion I reached")
expect("echo", age: 650, text: "the conclusion I reached", spoken: "That is the conclusion I reached")
expect("interrupt-stop", age: 600, text: "Stop", spoken: "I can stop after this explanation")
expect("energy-not-qualified", age: nil, text: "please wait", spoken: "A different phrase")
// v6.9 S1 (A1): the recognizer's words came 2,731 ms after his sound on Ty's Mac; the window's edge, both sides.
expect("interrupt-speech", age: 1501, text: "please wait", spoken: "A different phrase")
expect("interrupt-speech", age: 2731, text: "please wait", spoken: "A different phrase")
expect("interrupt-stop", age: 2731, text: "stop", spoken: "A different phrase")
expect("interrupt-speech", age: 3500, text: "please wait", spoken: "A different phrase")
expect("energy-expired", age: 3501, text: "please wait", spoken: "A different phrase")
expect("echo", age: 2731, text: "a different phrase", spoken: "That was a different phrase of hers")
expect("too-few-words", age: 2731, text: "wait", spoken: "A different phrase")
expect("too-few-words", age: 0, text: "wait", spoken: "A different phrase")
expect("playback-inactive", age: 0, text: "please wait", spoken: "A different phrase", active: false)
precondition(interruptionDecision(enabled: false, playback: true, wordCount: 2, stopCommand: false, echo: false, energyAgeMs: 0) == "disabled")
print("Production Swift interruption policy assertions passed; acoustic/owner acceptance NOT established")
