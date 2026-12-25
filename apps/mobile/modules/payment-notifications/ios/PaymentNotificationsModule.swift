import ExpoModulesCore

/// Gives the app the files that its action writes, and the switch that its action asks. What each of
/// these does for the app is in apps/mobile/src/ledger/recorded-notifications.ts.
public class PaymentNotificationsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("PaymentNotifications")

    Events("onRecorded")

    // Expo runs this and `list` one after the other, on one queue. So a file that is written before
    // this has run is in the list that the app asks for once it listens.
    OnStartObserving("onRecorded") {
      NotificationCenter.default.addObserver(
        self, selector: #selector(self.tell), name: WaitingRecords.added, object: nil)
    }

    OnStopObserving("onRecorded") {
      NotificationCenter.default.removeObserver(self)
    }

    AsyncFunction("list") { () throws -> [[String: Any?]] in
      try WaitingRecords.all().map { ["name": $0.name, "text": $0.text] }
    }

    AsyncFunction("remove") { (name: String) throws in
      try WaitingRecords.remove(name)
    }

    AsyncFunction("recording") { () -> String? in
      // Before iOS 27 there is no action, and so no switch (SHELL-120.1).
      guard #available(iOS 27.0, *) else { return nil }
      return RecordingSwitch.state
    }

    // Not `async`, nor on another queue: a quick "off" could then be saved before the "on".
    AsyncFunction("setRecording") { (on: Bool) throws in
      try RecordingSwitch.turn(on: on)
    }
  }

  @objc private func tell() {
    sendEvent("onRecorded")
  }
}
