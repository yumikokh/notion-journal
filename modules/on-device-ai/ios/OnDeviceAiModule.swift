import ExpoModulesCore
import FoundationModels

/// Apple's on-device language model. Nothing passed in here leaves the phone.
public final class OnDeviceAiModule: Module {
  public func definition() -> ModuleDefinition {
    Name("OnDeviceAi")

    Function("getAvailability") { () -> String in
      guard #available(iOS 26.0, *) else { return "unsupported" }
      return Generator.availability()
    }

    AsyncFunction("generate") { (instructions: String, prompt: String) async throws -> String in
      guard #available(iOS 26.0, *) else { throw GenerationException(("unavailable", "Needs iOS 26")) }
      return try await Generator.generate(instructions: instructions, prompt: prompt)
    }
  }
}

/// `code` is what JavaScript tells errors apart by (see `src/lib/on-device-ai.ts`).
private final class GenerationException: GenericException<(code: String, detail: String)>, @unchecked Sendable {
  override var code: String { param.code }
  override var reason: String { param.detail }
}

@available(iOS 26.0, *)
private enum Generator {
  /// Journals are personal: a bad day has to be summarized too, not refused.
  /// These guardrails are the ones meant for rewording the user's own text.
  /// They only apply to plain text, so nothing here uses guided generation.
  static let model = SystemLanguageModel(guardrails: .permissiveContentTransformations)

  static func availability() -> String {
    switch model.availability {
    case .available:
      return "available"
    case .unavailable(.appleIntelligenceNotEnabled):
      return "notEnabled"
    case .unavailable(.modelNotReady):
      return "notReady"
    case .unavailable:
      return "unsupported"
    }
  }

  static func generate(instructions: String, prompt: String) async throws -> String {
    // A session remembers what was said, so every request gets its own.
    let session = LanguageModelSession(model: model, instructions: instructions)
    do {
      return try await session.respond(to: prompt).content
    } catch {
      throw GenerationException((code(for: error), String(describing: error)))
    }
  }

  private static func code(for error: Error) -> String {
    // iOS 27 renamed the errors; the names only exist from Xcode 27 on.
    #if compiler(>=6.4)
    if #available(iOS 27.0, *) {
      if let error = error as? LanguageModelError {
        switch error {
        case .contextSizeExceeded: return "tooLong"
        case .guardrailViolation, .refusal: return "refused"
        case .rateLimited, .timeout: return "busy"
        default: return "failed"
        }
      }
      if error is SystemLanguageModel.Error { return "unavailable" }
      if error is LanguageModelSession.Error { return "busy" }
    }
    #endif
    switch error as? LanguageModelSession.GenerationError {
    case .exceededContextWindowSize: return "tooLong"
    case .guardrailViolation, .refusal: return "refused"
    case .rateLimited, .concurrentRequests: return "busy"
    case .assetsUnavailable: return "unavailable"
    default: return "failed"
    }
  }
}
