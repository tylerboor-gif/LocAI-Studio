import Foundation

/// A JPEG without the notes a camera leaves in it (where it was taken, with what, when). The Mac refuses a picture that still has them (scripts/remote/link-look.mjs). Only the
/// colour profile stays (APP2), so the colours are the same. Nil: these are not the bytes of a whole JPEG.
public func withoutNotes(jpeg d: Data) -> Data? {
  let b = [UInt8](d); guard b.count > 4, b[0] == 0xff, b[1] == 0xd8 else { return nil }
  var out: [UInt8] = [0xff, 0xd8], i = 2
  while i + 4 <= b.count {
    guard b[i] == 0xff else { return nil }
    let m = b[i + 1]
    if m == 0xff { i += 1; continue }   // padding
    if m == 0xda { out += b[i...]; return Data(out) }
    let n = Int(b[i + 2]) << 8 | Int(b[i + 3]); guard n >= 2, i + 2 + n <= b.count else { return nil }
    let notes = (m == 0xe1) || (m >= 0xe3 && m <= 0xef && m != 0xee) || m == 0xfe
    if !notes { out += b[i..<(i + 2 + n)] }
    i += 2 + n
  }
  return nil
}
