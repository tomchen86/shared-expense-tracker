import ExpoModulesCore
import ExpoUI
import SwiftUI

/// Adds a modifier to Expo UI's that tells when a `Menu` starts to close, which Expo UI has no word
/// for. It has nothing to call: the modifier is there from the app's start.
public class MenuClosingModule: Module {
  public func definition() -> ModuleDefinition {
    Name("MenuClosing")

    OnCreate { Self.registered }
  }

  /// Once for as long as the app runs. A module that took the modifier back as it goes would take
  /// it from the one that a reload of the JavaScript has already made in its place.
  private static let registered: Void = ViewModifierRegistry.register("onMenuClose") { _, _, send in
    OnMenuClose { send(["onMenuClose": [:]]) }
  }
}

/// Calls `closed` as the menu starts to close, whatever closes it: a choice or a press outside it.
///
/// The menu's button counts as pressed from the touch that opens the menu until the menu starts to
/// close, also while options are pressed in a menu that stays open. SwiftUI has no other sign of
/// it: `onDisappear` never comes, neither from the options nor from the menu. Measured on iOS 26.5
/// and 27.2. A touch that ends without opening the menu should end the press too: not measured.
private struct OnMenuClose: ViewModifier {
  let closed: () -> Void

  func body(content: Content) -> some View {
    // Only a menu that is drawn as a button is sure to ask a button's style.
    content.menuStyle(.button).buttonStyle(Label(closed: closed))
  }

  /// Draws the label and nothing else, as the plain style does.
  private struct Label: ButtonStyle {
    let closed: () -> Void

    func makeBody(configuration: Configuration) -> some View {
      // The form of `onChange` that iOS 16 has.
      configuration.label.onChange(of: configuration.isPressed) { pressed in
        if !pressed { closed() }
      }
    }
  }
}
