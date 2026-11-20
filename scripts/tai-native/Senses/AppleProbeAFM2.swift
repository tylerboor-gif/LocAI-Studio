// LocAI v6.8.8 Block P, P0 — module "afm2Probe" in LocAI Senses.app. PROBE ONLY: called by one probe step,
// afm2-pcc-as-model (stage afm-2), and by nothing in src/. It asks whether LocAI Senses itself may use Apple's Private
// Cloud Compute model through a session profile: `LanguageModelSession.Profile { Instructions(...) }
// .model(PrivateCloudComputeLanguageModel())`, ONE fixed synthetic prompt. The caller's arguments are ignored: nothing
// but AFM2_PCC_PROMPT can be sent, and at most two calls per run of LocAI Senses (each spends one call of the owner's
// free daily Private Cloud Compute allowance). Answers numbers and codes only, never the answer text.
//
// The `.model(_:)` spelling is not yet proven on the owner's SDK, so this code is compiled only when the build's
// spelling check typechecks it first (scripts/tai-native/build.mjs pccProfileFlags → -D LOCAI_PCC_PROFILE). A wrong
// spelling therefore leaves this operation answering "not-compiled" and never stops LocAI Senses from building.
import Foundation
#if LOCAI_PCC_PROFILE
import FoundationModels
#endif

let AFM2_PCC_PROMPT = "Reply with the single word ready."
let AFM2_PCC_INSTRUCTION = "Reply with one word."

final class AFM2ProbeModule: BrokerModule, @unchecked Sendable {
    let id = "afm2Probe"
    let version = "1"
    static let maxCallsPerRun = 2
    private var calls = 0
    private var running = false

    func manifest() -> [String: Any] {
        ["id": id, "version": version, "operations": ["pccProfile"], "readiness": afm2PccCompiledIn() ? "ready" : "unavailable",
         "readinessReason": afm2PccCompiledIn() ? "" : "The profile spelling did not compile on this SDK, so it is not built in.",
         "permission": "not-required", "osGating": ["minimum": "27.0"], "writes": "none", "probeOnly": true]
    }

    func shutdown() {}

    func invoke(_ call: BrokerCall) {
        guard call.op == "pccProfile" else { call.fail("unknown-op", "afm2Probe has no operation \(call.op).", .invalid); return }
        guard afm2PccCompiledIn() else { call.fail("not-compiled", "The Private Cloud Compute profile is not compiled into this LocAI Senses.", .unavailable); return }
        guard !running else { call.fail("busy", "One probe call at a time.", .refused); return }
        guard calls < AFM2ProbeModule.maxCallsPerRun else { call.fail("limit", "At most two probe calls per run of LocAI Senses.", .refused); return }
        calls += 1; running = true
        let started = brokerNowMs()
        let task = Task { @MainActor [weak self] in
            defer { self?.running = false }
            do {
                let text = try await afm2PccRespond()
                if call.finished { return }
                let word = text.trimmingCharacters(in: .whitespacesAndNewlines).lowercased().trimmingCharacters(in: .punctuationCharacters)
                call.finish(["answered": !word.isEmpty, "saidReady": word == "ready", "chars": text.count, "ms": Int(brokerNowMs() - started)])
            } catch {
                if call.finished { return }
                let e = afm2ErrorParts(error)
                call.fail("pcc-error", "type=\(e.type) case=\(e.kase) domain=\(e.domain) code=\(e.code) ms=\(Int(brokerNowMs() - started))", .error,
                          details: ["errorType": e.type, "errorCase": e.kase, "nsDomain": e.domain, "nsCode": e.code])
            }
        }
        call.onCancel = { task.cancel() }
    }
}

/// The parts of an error that name it, never its text: the Swift type, the enum case (the description up to "("),
/// and the NSError domain and code.
func afm2ErrorParts(_ error: Error) -> (type: String, kase: String, domain: String, code: Int) {
    let keep = { (s: String) in String(s.filter { $0.isLetter || $0.isNumber || $0 == "." || $0 == "_" }.prefix(80)) }
    let described = String(describing: error)
    let kase = described.split(separator: "(", maxSplits: 1).first.map { String($0) } ?? described
    let ns = error as NSError
    return (keep(String(reflecting: type(of: error))), keep(kase), keep(ns.domain), ns.code)
}

func afm2PccCompiledIn() -> Bool {
#if LOCAI_PCC_PROFILE
    if #available(macOS 27.0, *) { return true }
#endif
    return false
}

@MainActor func afm2PccRespond() async throws -> String {
#if LOCAI_PCC_PROFILE
    if #available(macOS 27.0, *) {
        let profile = LanguageModelSession.Profile { Instructions(AFM2_PCC_INSTRUCTION) }.model(PrivateCloudComputeLanguageModel())
        let session = LanguageModelSession(profile: profile)   // fresh and thrown away: no tools, no history
        return try await session.respond(to: AFM2_PCC_PROMPT, options: GenerationOptions(temperature: 0, maximumResponseTokens: 16)).content
    }
#endif
    throw CancellationError()
}
