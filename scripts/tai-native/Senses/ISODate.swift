// LocAI v6.8.5 Gate D — ISO 8601 dates from the browser. Foundation only (compiled off the Mac by the calendar test).
//
// Owner loop C re-check: a confirmed "LocAI smoke test" event failed with "create needs a title and a start before its
// end (ISO 8601)". JavaScript's Date.toISOString() always writes milliseconds ("2026-10-18T11:00:00.000Z"), and a
// default ISO8601DateFormatter accepts only whole seconds, so every confirmed create was refused before EventKit.
import Foundation

/// Parses an ISO 8601 internet date-time with or without fractional seconds (and with a Z or numeric offset).
func parseISODate(_ s: String) -> Date? {
    guard s.count <= 40 else { return nil }
    let withFraction = ISO8601DateFormatter()
    withFraction.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    if let d = withFraction.date(from: s) { return d }
    return ISO8601DateFormatter().date(from: s)
}
