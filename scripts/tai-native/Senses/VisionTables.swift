// LocAI v6.8.8.6 session 5A (Gate F3) — Apple Vision's table reading, beside the text reading (VisionModule recognizeTable).
//
// RecognizeDocumentsRequest (Vision, macOS 26) reads a page's structure; each table comes back as rows of cells. Its
// spellings (RecognizeDocumentsRequest, perform(on:), document.tables, table.rows, cell.content.text.transcript) are not yet
// proven on Ty's SDK. So this file depends on nothing else in LocAI Senses, is typechecked by itself before LocAI Senses is
// compiled (scripts/tai-native/build.mjs visionTablesFlags), and only then is -D LOCAI_VISION_TABLES passed. A wrong
// spelling can never stop LocAI Senses building: recognizeTable then answers "tables-not-compiled" and nothing else changes.
// Bounded: at most 20 tables, 200 rows a table, 30 cells a row, 500 characters a cell. Text only; nothing is kept.

import Foundation
import CoreGraphics
#if LOCAI_VISION_TABLES
import Vision
#endif

/// Whether this build carries the table reader (the file typechecked on this Mac's SDK) and the OS runs it.
func visionTablesCompiled() -> Bool {
#if LOCAI_VISION_TABLES
    if #available(macOS 26.0, *) { return true }
#endif
    return false
}

/// Every table in the image, as rows of cell texts. Empty when the build has no table reader.
func visionReadTables(_ image: CGImage) async throws -> [[[String]]] {
#if LOCAI_VISION_TABLES
    if #available(macOS 26.0, *) {
        let request = RecognizeDocumentsRequest()
        let observations = try await request.perform(on: image)
        var out: [[[String]]] = []
        for observation in observations {
            for table in observation.document.tables {
                if out.count >= 20 { return out }
                var rows: [[String]] = []
                for row in table.rows.prefix(200) { rows.append(row.prefix(30).map { String($0.content.text.transcript.prefix(500)) }) }
                out.append(rows)
            }
        }
        return out
    }
#endif
    return []
}
