import ExpoModulesCore

/// The language selected for the app (ADR-0076): the app's own `AppleLanguages`, where iOS Settings
/// keeps it too. `Locale.preferredLanguages` follows it at once, with no notification.
public class SystemLocalesModule: Module {
  public func definition() -> ModuleDefinition {
    Name("SystemLocales")

    // Read from the app's own domain: a plain read finds the phone's list when nothing is selected.
    Function("chosen") { () -> String? in
      guard let app = Bundle.main.bundleIdentifier else { return nil }
      let own = UserDefaults.standard.persistentDomain(forName: app)
      return (own?[Self.key] as? [String])?.first
    }

    Function("choose") { (language: String?) in
      if let language {
        UserDefaults.standard.set([language], forKey: Self.key)
      } else {
        UserDefaults.standard.removeObject(forKey: Self.key)
      }
    }
  }

  private static let key = "AppleLanguages"
}
