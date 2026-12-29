import Foundation
import FoundationModels

/// Away from the Mac: Apple's model on this iPhone. It is not her mind: it has none of her memory, abilities or voice, and the screen says so each time.
@MainActor final class OnHerOwn {
  enum Ready: Equatable { case yes, no(String) }
  static var ready: Ready {
    switch SystemLanguageModel.default.availability {
    case .available: .yes
    case .unavailable(.appleIntelligenceNotEnabled): .no("Turn on Apple Intelligence in Settings, and TIA can answer simple things here without your Mac.")
    case .unavailable(.modelNotReady): .no("This iPhone is still getting its own model ready.")
    case .unavailable(.deviceNotEligible): .no("This iPhone cannot run a model of its own.")
    case .unavailable: .no("This iPhone’s own model is not there now.")
    }
  }
  private var talk: LanguageModelSession?
  private static let who = """
    You are TIA, a calm, warm and quick assistant with dry wit, speaking to the owner of this iPhone, whom you may call boss. Right now you are cut off from your home, the owner's Mac. You run on this iPhone alone.
    You have no memory of earlier days, no files, no internet, no calendar, no mail and no way to do anything in the world. If you are asked for any of these, say plainly that it has to wait until you are home, and never pretend it was done.
    You may be out of date; say so when it matters. Answer in a few short sentences of plain text.
    """
  func answer(_ text: String, _ said: @escaping (String) -> Void) async throws {
    let s = talk ?? LanguageModelSession(instructions: Self.who); talk = s
    do { for try await part in s.streamResponse(to: text) { said(part.content) } }
    catch LanguageModelSession.GenerationError.exceededContextWindowSize { talk = nil; throw Trouble("That was more than this iPhone can hold at once. Ask again, shorter.") }
    catch LanguageModelSession.GenerationError.guardrailViolation { throw Trouble("This iPhone’s own model will not answer that. Ask her when she is home.") }
    catch is CancellationError { throw CancellationError() }
    catch { talk = nil; throw Trouble("This iPhone’s own model did not answer.") }
  }
  func warm() { guard Self.ready == .yes else { return }; if talk == nil { talk = LanguageModelSession(instructions: Self.who) }; talk?.prewarm() }
  struct Trouble: LocalizedError { let errorDescription: String?; init(_ s: String) { errorDescription = s } }
}
