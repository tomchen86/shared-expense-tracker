import AppIntents

/// The action that the app offers Shortcuts, for an automation that runs when another app shows a
/// notification. It keeps the notification of a payment for the app (ADR-0097).
///
/// This type's name and its parameters' names and types never change: they are how the shortcuts
/// that users have made know the action (LEDGER-685.1). A renamed parameter would hand over nothing,
/// without an error.
@available(iOS 27.0, *)
struct RecordPaymentNotificationIntent: AppIntent {
  // The words are keys of the texts in apps/mobile/locales. "App" has none there, because it is the
  // same in both languages.
  static let title: LocalizedStringResource = "Record Payment Notification"
  static let supportedModes: IntentModes = .background

  @Parameter(title: LocalizedStringResource("App")) var app: String?
  @Parameter(title: LocalizedStringResource("Title")) var title: String?
  @Parameter(title: LocalizedStringResource("Subtitle")) var subtitle: String?
  @Parameter(title: LocalizedStringResource("Body")) var body: String?

  func perform() async throws -> some IntentResult {
    // Before it looks at a text: the app cannot stop a shortcut (LEDGER-700.1).
    guard RecordingSwitch.isOn else { return .result() }
    try WaitingRecords.add(app: app, title: title, subtitle: subtitle, body: body)
    return .result()
  }
}
