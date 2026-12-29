/// The second wall round a finished page (the first is its policy): nothing with a network address is ever loaded.
public enum Sealing {
  /// WebKit's rules know no "this or that", so each kind of address has a rule of its own. A list it does not take whole is no wall, and the page then stays shut.
  public static let rules = "[" + ["^https?:", "^wss?:", "^ftp:", "^file:"].map { #"{"trigger":{"url-filter":"\#($0)"},"action":{"type":"block"}}"# }.joined(separator: ",") + "]"
}
