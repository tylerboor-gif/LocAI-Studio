// LocAI v6.8.5 M6 — module "language" in LocAI Senses.app: NaturalLanguage sentence embeddings, language
// identification and entity tagging, on this Mac. Feeds TAI's memory (M7, the "apple-nl" embedding backend) and router
// features. Text arrives in the call and is not kept. Models load lazily and are released after 5 minutes idle.

import Foundation
import NaturalLanguage

/// VERIFY (macOS 26): NLEmbedding.sentenceEmbedding(for:) availability per language, and its dimension.
func nlSentenceEmbedding(_ language: NLLanguage) -> NLEmbedding? { NLEmbedding.sentenceEmbedding(for: language) }

final class LanguageModule: BrokerModule {
    let id = "language"
    let version = "1"
    private var embeddings: [String: NLEmbedding] = [:]
    private var releaseTimer: DispatchWorkItem?

    func manifest() -> [String: Any] {
        ["id": id, "version": version, "operations": ["embed", "identify", "entities"], "readiness": "ready", "readinessReason": "",
         "permission": "not-required", "osGating": ["minimum": "26.0"]]
    }

    private func embedding(_ lang: NLLanguage) -> NLEmbedding? {
        if let e = embeddings[lang.rawValue] { return e }
        let e = nlSentenceEmbedding(lang)
        if let e { embeddings[lang.rawValue] = e }
        return e
    }
    private func touch() {
        releaseTimer?.cancel()
        let w = DispatchWorkItem { [weak self] in self?.embeddings.removeAll() }
        releaseTimer = w
        DispatchQueue.main.asyncAfter(deadline: .now() + 300, execute: w)
    }

    func invoke(_ call: BrokerCall) {
        touch()
        switch call.op {
        case "embed":
            guard let sentences = call.args["sentences"] as? [String], !sentences.isEmpty, sentences.count <= 64, sentences.allSatisfy({ $0.count <= 2000 }) else {
                call.fail("invalid", "embed needs 1–64 sentences of up to 2,000 characters.", .invalid); return
            }
            let lang = NLLanguage(rawValue: (call.args["language"] as? String) ?? "en")
            guard let e = embedding(lang) else { call.fail("unavailable", "No sentence embedding for \(lang.rawValue) on this Mac.", .unavailable); return }
            let vectors = sentences.map { e.vector(for: $0) ?? [] }
            guard vectors.allSatisfy({ !$0.isEmpty }) else { call.fail("embed-failed", "A sentence could not be embedded.", .error); return }
            call.finish(["vectors": vectors, "dimension": e.dimension, "model": "apple-nl/sentence/\(lang.rawValue)/r\(e.revision)"],
                        receiptExtra: ["count": sentences.count, "dimension": e.dimension])
        case "identify":
            guard let text = call.args["text"] as? String, !text.isEmpty, text.count <= 20000 else { call.fail("invalid", "identify needs 1–20,000 characters.", .invalid); return }
            let r = NLLanguageRecognizer(); r.processString(text)
            let hyp = r.languageHypotheses(withMaximum: 3).map { ["language": $0.key.rawValue, "probability": $0.value] }
            call.finish(["language": r.dominantLanguage?.rawValue ?? "und", "hypotheses": hyp])
        case "entities":
            guard let text = call.args["text"] as? String, !text.isEmpty, text.count <= 20000 else { call.fail("invalid", "entities needs 1–20,000 characters.", .invalid); return }
            let tagger = NLTagger(tagSchemes: [.nameType]); tagger.string = text
            var out: [[String: Any]] = []
            tagger.enumerateTags(in: text.startIndex..<text.endIndex, unit: .word, scheme: .nameType, options: [.omitPunctuation, .omitWhitespace, .joinNames]) { tag, range in
                if let tag, [NLTag.personalName, .placeName, .organizationName].contains(tag), out.count < 100 {
                    out.append(["text": String(text[range]), "kind": tag == .personalName ? "person" : tag == .placeName ? "place" : "organization"])
                }
                return true
            }
            call.finish(["entities": out], receiptExtra: ["count": out.count])
        default: call.fail("unknown-op", "language has no operation \(call.op).", .invalid)
        }
    }
    func shutdown() { embeddings.removeAll() }
}
