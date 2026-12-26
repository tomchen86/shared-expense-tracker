import Foundation

/// The switch for recording payments (SHELL-121.2), in a file beside the records that wait
/// (ADR-0098). There is no file until it is first turned.
enum RecordingSwitch {
  /// Whether the action may keep a notification. What is not clearly on is off (LEDGER-700.1).
  static var isOn: Bool { state == "on" }

  /// `untouched`, `on` or `off`, as apps/mobile/src/ledger/recorded-notifications.ts has them.
  static var state: String {
    do {
      return try String(contentsOf: file(), encoding: .utf8) == "on" ? "on" : "off"
    } catch CocoaError.fileReadNoSuchFile {
      return "untouched"
    } catch {
      return "off"
    }
  }

  /// Throws when it cannot be saved, and is then as it was before. The file can be read whenever a
  /// record can be written: with a stricter protection a locked phone would lose each payment.
  static func turn(on: Bool) throws {
    try Data((on ? "on" : "off").utf8).write(
      to: file(), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
  }

  /// Not among the records, whose names end in `.json`.
  private static func file() throws -> URL {
    try WaitingRecords.folder().appending(path: "recording")
  }
}
