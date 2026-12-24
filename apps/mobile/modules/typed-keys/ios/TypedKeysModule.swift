import ExpoModulesCore
import UIKit

/// Keeps the keys typed while React Native writes a text field's text back (ADR-0093). It has
/// nothing to call: it is in place from the app's start.
public class TypedKeysModule: Module {
  public func definition() -> ModuleDefinition {
    Name("TypedKeys")

    OnCreate { _ = Self.kept }

    Constant("kept") { Self.kept }
  }

  /// Whether the method was there to replace. Without it the app goes on as React Native has it.
  ///
  /// React Native writes the text back into a field when the method says that it differs, and it
  /// compares the looks too, which differ after the first key into an empty field. While it writes,
  /// UIKit delivers the keys that wait, and React Native ignores every change. So a field that is
  /// being edited and holds the same characters counts as the same. A field of several lines must
  /// have the same fonts too: once the user changes the phone's text size, the letters that are
  /// there get the new size only from that write.
  private static let kept: Bool = {
    let selector = NSSelectorFromString("_textOf:equals:")
    guard let view = NSClassFromString("RCTTextInputComponentView"),
      let method = class_getInstanceMethod(view, selector),
      // A Boolean, asked of a view with two objects: called any other way, the app would crash.
      method_getTypeEncoding(method).map({ String(cString: $0) }) == "B32@0:8@16@24",
      let input = class_getInstanceVariable(view, "_backedTextInputView")
    else { return false }

    typealias Same = @convention(c) (AnyObject, Selector, NSAttributedString?, NSAttributedString?) -> Bool
    let same = unsafeBitCast(method_getImplementation(method), to: Same.self)
    let fonts = { (text: NSAttributedString) in
      var fonts: [NSRange: UIFont?] = [:]
      text.enumerateAttribute(.font, in: NSRange(location: 0, length: text.length)) { font, range, _ in
        fonts[range] = font as? UIFont
      }
      return fonts
    }
    let replacement: @convention(block) (AnyObject, NSAttributedString?, NSAttributedString?) -> Bool = {
      view, next, shown in
      if let field = object_getIvar(view, input) as? UIView, field.isFirstResponder,
        let next, let shown, (next.string as NSString).isEqual(to: shown.string),
        !(field is UITextView) || fonts(next) == fonts(shown) {
        return true
      }
      return same(view, selector, next, shown)
    }
    method_setImplementation(method, imp_implementationWithBlock(replacement))
    return true
  }()
}
