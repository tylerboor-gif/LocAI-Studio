// LocAI v6.8.5 M6 — module "language" in LocAI Senses.app: NaturalLanguage sentence embeddings, language
// identification, entity tagging and content words (v6.8.8 M2b), on this Mac. Feeds TAI's memory (M7, the "apple-nl" embedding backend) and router
// features. Text arrives in the call and is not kept. Models load lazily and are released after 5 minutes idle.

import Foundation
import NaturalLanguage

/// VERIFY (macOS 26): NLEmbedding.sentenceEmbedding(for:) availability per language, and its dimension.
func nlSentenceEmbedding(_ language: NLLanguage) -> NLEmbedding? { NLEmbedding.sentenceEmbedding(for: language) }

// BEGIN nlContentWords (v6.8.8 M2b; compiled on its own by tests/live-session/tai-senses.ts)
/// The content words of a text: nouns, names (personal, place, organization; joined) and adjectives, as lowercased
/// lemmas, in order, without repeats (at most 64). What counts is the tagger's call; LocAI keeps no word list.
func nlContentWords(_ text: String, _ lang: NLLanguage) -> [String] {
    guard !text.isEmpty else { return [] }
    let all = text.startIndex..<text.endIndex
    let tagger = NLTagger(tagSchemes: [.lexicalClass, .nameType, .lemma])
    tagger.string = text
    tagger.setLanguage(lang, range: all)
    var out: [String] = []
    var seen = Set<String>()
    func add(_ w: String) {
        let t = w.lowercased().trimmingCharacters(in: .whitespacesAndNewlines)
        if !t.isEmpty, t.count <= 60, out.count < 64, !seen.contains(t) { seen.insert(t); out.append(t) }
    }
    let names: [NLTag] = [.personalName, .placeName, .organizationName]
    tagger.enumerateTags(in: all, unit: .word, scheme: .nameType, options: [.omitPunctuation, .omitWhitespace, .omitOther, .joinNames]) { tag, range in
        if let tag, names.contains(tag) { add(String(text[range])) }
        return true
    }
    tagger.enumerateTags(in: all, unit: .word, scheme: .lexicalClass, options: [.omitPunctuation, .omitWhitespace, .omitOther]) { tag, range in
        guard let tag, tag == .noun || tag == .adjective else { return true }
        let (lemma, _) = tagger.tag(at: range.lowerBound, unit: .word, scheme: .lemma)
        add(lemma?.rawValue ?? String(text[range]))
        return true
    }
    return out
}
// END nlContentWords

final class LanguageModule: BrokerModule {
    let id = "language"
    let version = "1"
    private var embeddings: [String: NLEmbedding] = [:]
    private var releaseTimer: DispatchWorkItem?

    func manifest() -> [String: Any] {
        ["id": id, "version": version, "operations": ["embed", "identify", "entities", "contentWords"], "readiness": "ready", "readinessReason": "",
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
        case "contentWords":
            // v6.8.8 M2b: the words a memory and a turn must share to count as related. Nouns, names (personal, place,
            // organization; joined) and adjectives, as lowercased lemmas. Verbs, pronouns, determiners, prepositions,
            // adverbs and particles never count: that is the tagger's call, not a word list in LocAI.
            guard let texts = call.args["texts"] as? [String], !texts.isEmpty, texts.count <= 64, texts.allSatisfy({ $0.count <= 2000 }) else {
                call.fail("invalid", "contentWords needs 1–64 texts of up to 2,000 characters.", .invalid); return
            }
            let lang = NLLanguage(rawValue: (call.args["language"] as? String) ?? "en")
            let words = texts.map { nlContentWords($0, lang) }
            call.finish(["words": words, "tagger": "apple-nl/lexical/\(lang.rawValue)"], receiptExtra: ["count": texts.count])
        default: call.fail("unknown-op", "language has no operation \(call.op).", .invalid)
        }
    }
    func shutdown() { embeddings.removeAll() }
}
