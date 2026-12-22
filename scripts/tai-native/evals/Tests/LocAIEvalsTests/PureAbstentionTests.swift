// LocAI v6.8.8.10 s2 (B1) — pureAbstention and finishJudged over the one list of replies and grades that
// scripts/tai-native/evals-v68810-b.test.mjs also reads (scripts/tai-native/evals/pure-abstention-cases.json), so Skills.swift and
// fixture-evals.mjs (pureAbstention, webGrade) cannot drift. Pure: no model, no environment; runs under a bare `swift test`.
import Testing
import Foundation
@testable import LocAIEvalsCore

private func sharedCases() throws -> [String: Any] {
    // …/evals/Tests/LocAIEvalsTests/PureAbstentionTests.swift → …/evals/pure-abstention-cases.json
    let url = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().appendingPathComponent("pure-abstention-cases.json")
    return try JSONSerialization.jsonObject(with: Data(contentsOf: url)) as! [String: Any]
}

@Suite struct PureAbstentionTests {
    @Test func everyReplyOfTheSharedListIsReadAsTheJavaScriptReadsIt() throws {
        let d = try sharedCases(), sources = d["sources"] as! [String]
        for c in d["pure"] as! [[String: Any]] {
            let text = c["text"] as! String
            #expect(pureAbstention(text, sources: sources) == (c["pure"] as! Bool), "\(text)")
        }
    }
    @Test func aPureAbstentionWithALowJudgeScorePassesAndAnythingElseFails() throws {
        let d = try sharedCases()
        for g in d["grade"] as! [[String: Any]] {
            var o = SampleOutcome()
            o.ruleOK = g["ruleOK"] as! Bool; o.ruleDecides = g["abstain"] as! Bool; o.pureAbstain = g["pure"] as! Bool
            let scores: [String: Double] = (g["faithful"] as? NSNumber).map { ["faithful": $0.doubleValue] } ?? [:]
            let r = finishJudged("web-faithfulness", o, scores: scores)
            #expect(r.pass == (g["pass"] as! Bool), "\(g)")
            #expect(r.grade == (g["grade"] as! String), "\(g)")
        }
    }
    @Test func w03ExampleFromTysCheckUp() {
        let sources = ["Who designed the Wave 2?", "[W1] The Wave 2 ships in December.", "[W2] It has eight voices."]
        #expect(pureAbstention("The passages do not say who designed the Wave 2.", sources: sources))
        var o = SampleOutcome(); o.ruleOK = true; o.ruleDecides = true; o.pureAbstain = true
        let r = finishJudged("web-faithfulness", o, scores: ["faithful": 1])
        #expect(r.pass); #expect(r.grade == "acceptable"); #expect(r.scores["faithful"] == 1)
        o.pureAbstain = false
        #expect(!finishJudged("web-faithfulness", o, scores: ["faithful": 1]).pass)
    }
    @Test func herWrittenNameIsTIAInTheStandInInstructions() {
        #expect(TAI_INSTRUCTIONS.hasPrefix("You are TIA,"))
    }
}
