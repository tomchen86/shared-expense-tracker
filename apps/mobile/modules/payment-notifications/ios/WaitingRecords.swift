import Foundation

/// The notifications of payments that wait for the app, each in a file of its own (ADR-0097). What
/// a file holds is in apps/mobile/src/ledger/recorded-notifications.ts.
enum WaitingRecords {
  /// Posted once a file was written.
  static let added = Notification.Name("WaitingRecords.added")

  /// Writes a notification that holds an amount into a file, whole or not at all, and nothing of any
  /// other: the texts are those of a sign-in code just as well (LEDGER-691.1). Throws when it cannot
  /// write.
  static func add(app: String?, title: String?, subtitle: String?, body: String?) throws {
    let now = Date()
    let (app, title, subtitle, body) = (kept(app), kept(title), kept(subtitle), kept(body))
    let amount = try NSRegularExpression(pattern: amountPattern)
    guard
      [title, subtitle, body].compactMap({ $0 }).contains(where: { text in
        amount.firstMatch(in: text, range: NSRange(text.startIndex..., in: text)) != nil
      })
    else { return }

    let id = UUID().uuidString.lowercased()
    let record: [String: Any] = [
      "version": 1, "id": id, "arrivedAt": Int64(now.timeIntervalSince1970 * 1000),
      "utcOffsetMinutes": utcOffsetMinutes(at: now), "regionCurrency": regionCurrency() ?? NSNull(),
      "app": app ?? NSNull(), "title": title ?? NSNull(),
      "subtitle": subtitle ?? NSNull(), "body": body ?? NSNull(),
    ]
    try JSONSerialization.data(withJSONObject: record).write(
      to: folder().appending(path: "\(id).json"),
      options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    NotificationCenter.default.post(name: added, object: nil)
  }

  /// Every file with what it holds: nil when it cannot be read, or is gone since the folder was read.
  static func all() throws -> [(name: String, text: String?)] {
    let folder = try folder()
    return try FileManager.default.contentsOfDirectory(atPath: folder.path)
      // Not what iOS writes a file into before it has its name.
      .filter { $0.hasSuffix(".json") }
      .map { ($0, try? String(contentsOf: folder.appending(path: $0), encoding: .utf8)) }
  }

  static func remove(_ name: String) throws {
    do {
      try FileManager.default.removeItem(at: folder().appending(path: name))
    } catch CocoaError.fileNoSuchFile {
      // It was removed before.
    }
  }

  /// Made when it is not there yet. The app reads it and its files whenever the phone was unlocked
  /// once since it was switched on, and an automation runs while it is locked.
  private static func folder() throws -> URL {
    let folder = URL.applicationSupportDirectory.appending(path: "payment-notifications")
    try FileManager.default.createDirectory(
      at: folder, withIntermediateDirectories: true,
      attributes: [.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication])
    return folder
  }

  /// How far the phone's time zone is from UTC, more than zero east of it (LEDGER-694.1). A process
  /// keeps the zone that it read first, and this one can live in the background through a flight.
  private static func utcOffsetMinutes(at moment: Date) -> Int {
    NSTimeZone.resetSystemTimeZone()
    return NSTimeZone.system.secondsFromGMT(for: moment) / 60
  }

  /// The ISO 4217 code of the currency of the phone's region, or nil when it has none: for some of
  /// these iOS says XXX. The app never takes a record with anything but three capitals
  /// (LEDGER-698.1), so whatever else iOS might say is nil too.
  private static func regionCurrency() -> String? {
    guard let code = Locale.autoupdatingCurrent.currency?.identifier, code != "XXX",
      code.unicodeScalars.count == 3, code.unicodeScalars.allSatisfy({ ("A"..."Z").contains($0) })
    else { return nil }
    return code
  }

  /// What is kept of a text (LEDGER-695.1). The limit is packages/domain's NOTIFICATION_TEXT_LIMIT.
  private static func kept(_ text: String?) -> String? {
    text.map { text in
      String(String.UnicodeScalarView(text.unicodeScalars.lazy.filter { $0 != "\0" }.prefix(5120)))
    }
  }
}
