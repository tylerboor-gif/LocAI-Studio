// LocAI v6.8.7.3 D1 — module "privateCloud" in LocAI Senses.app: how much of Apple's Private Cloud Compute quota is left.
// READ ONLY, and it never calls the model: it reads PrivateCloudComputeLanguageModel's availability and quotaUsage
// (status below limit / approaching limit / limit reached, and the reset date). Calling the model needs a managed
// entitlement LocAI does not have; TAI reaches Private Cloud Compute only through the owner's "TAI Cloud" shortcut.
// Apple reports no percentage: only those three states and the date the quota refreshes.
// VERIFY on the owner's Mac (macOS 27): probe pickup-pcc-quota reports whether the read works without the entitlement.
// Compiled only with the macOS 27 SDK; on an older SDK or OS the operation answers "unsupported-os".
import Foundation
#if LOCAI_SDK_27
import FoundationModels
#endif

final class PrivateCloudQuotaModule: BrokerModule {
    let id = "privateCloud"
    let version = "1"

    func manifest() -> [String: Any] {
        ["id": id, "version": version, "operations": ["quota"], "readiness": privateCloudQuotaSupported() ? "ready" : "unavailable",
         "readinessReason": privateCloudQuotaSupported() ? "" : "Needs macOS 27.",
         "permission": [:] as [String: Any], "osGating": ["minimum": "27.0"], "writes": "none"]
    }

    func shutdown() {}

    func invoke(_ call: BrokerCall) {
        guard call.op == "quota" else { call.fail("unsupported", "privateCloud has no operation \(call.op).", .invalid); return }
        guard let out = privateCloudQuota() else {
            call.fail("unsupported-os", "Apple's private cloud quota can be read on macOS 27 and later.", .unavailable); return
        }
        call.finish(out)
    }
}

#if LOCAI_SDK_27
func privateCloudQuotaSupported() -> Bool {
    if #available(macOS 27.0, *) { return true }
    return false
}
/// The quota state as plain values. `state`: below-limit · approaching-limit · limit-reached · unknown.
func privateCloudQuota() -> [String: Any]? {
    if #available(macOS 27.0, *) {
        let model = PrivateCloudComputeLanguageModel()
        var out: [String: Any] = ["basis": "apple-reported"]
        switch model.availability {
        case .available: out["availability"] = "available"
        case .unavailable(let reason): out["availability"] = "unavailable"; out["unavailableReason"] = String(String(describing: reason).prefix(60))
        }
        let usage = model.quotaUsage
        var state = "unknown"
        switch usage.status {
        case .belowLimit(let below): state = below.isApproachingLimit ? "approaching-limit" : "below-limit"
        case .limitReached: state = "limit-reached"
        @unknown default: state = "unknown"
        }
        out["state"] = state
        out["limitReached"] = usage.isLimitReached
        if let reset = usage.resetDate { out["resetAtMs"] = Int(reset.timeIntervalSince1970 * 1000) } else { out["resetAtMs"] = NSNull() }
        return out
    }
    return nil
}
#else
func privateCloudQuotaSupported() -> Bool { false }
func privateCloudQuota() -> [String: Any]? { nil }
#endif
