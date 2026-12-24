import ExpoModulesCore
import SwiftUI
import TipKit
import UIKit.UIGestureRecognizerSubclass

/// iOS's own tip at one of the app's buttons (ADR-0059). What it says, when it shows and what takes
/// it away are the app's to decide: apps/mobile/src/ui/system-tip.ts.
public class SystemTipModule: Module {
  /// The tips that show, by the number the app gave each. Read and written on the main thread.
  private var tips: [Int: TipWindow] = [:]

  public func definition() -> ModuleDefinition {
    Name("SystemTip")
    Events("touched", "closed")

    OnCreate {
      if #available(iOS 17.0, *) { try? Tips.configure() }
    }

    Function("hasTips") { () -> Bool in
      if #available(iOS 17.0, *) { return true }
      return false
    }

    AsyncFunction("show") { [weak self] (tip: Int, tag: Int, text: String) in
      guard #available(iOS 17.0, *), let self,
        let button = self.appContext?.findView(withTag: tag, ofType: UIView.self),
        let window = TipWindow(over: button, tell: { [weak self] in self?.sendEvent($0, ["tip": tip]) })
      else { throw CannotShow() }
      self.tips[tip] = window
      window.show(text)
    }.runOnQueue(.main)

    AsyncFunction("hide") { [weak self] (tip: Int) in
      self?.tips.removeValue(forKey: tip)?.takeAway()
    }.runOnQueue(.main)
  }
}

private final class CannotShow: Exception, @unchecked Sendable {
  override var reason: String { "The button is on no screen, or the system has no tips" }
}

/// A new one each time: TipKit remembers by its `id` that a tip was closed, but whether a hint shows
/// again is the app's to decide (LEDGER-672.1).
@available(iOS 17.0, *)
private struct Hint: Tip {
  let id = UUID().uuidString
  let text: String
  var title: Text { Text(text) }
}

/// A window over the app's that holds the tip, as React Native's alerts have one. The tip is a
/// presented view controller. Presented in the app's own window, it would be in the way of whatever
/// opens next: UIKit presents no form, sheet or camera from a controller whose tip has not gone yet,
/// and closes what was presented from the tip together with it.
private final class TipWindow: UIWindow, UIPopoverPresentationControllerDelegate {
  private let button: UIView
  private let tell: (String) -> Void
  /// Where the button is, in this window: a popover stands at a view of its own window.
  private let place = UIView()
  /// The frame it was given last, which a view can give back rounded.
  private var spot = CGRect.null
  private let finger = FingerDown()
  private var closing: Task<Void, Never>?
  private var frames: CADisplayLink?

  /// Nil when the button is on no screen.
  init?(over button: UIView, tell: @escaping (String) -> Void) {
    guard let app = button.window, let scene = app.windowScene else { return nil }
    self.button = button
    self.tell = tell
    super.init(windowScene: scene)
    windowLevel = .normal + 1
    // The appearance that the user chose in the app.
    overrideUserInterfaceStyle = app.overrideUserInterfaceStyle
    let root = UIViewController()
    root.view.addSubview(place)
    rootViewController = root
    finger.down = { tell("touched") }
    button.addGestureRecognizer(finger)
  }

  required init?(coder: NSCoder) { nil }

  @available(iOS 17.0, *)
  func show(_ text: String) {
    let hint = Hint(text: text)
    let popover = TipUIPopoverViewController(hint, sourceItem: place)
    popover.presentationDelegate = self
    // The close button only marks the tip as closed.
    closing = Task { [tell] in
      for await case .invalidated in hint.statusUpdates { tell("closed") }
    }
    isHidden = false
    layoutIfNeeded()
    follow()
    rootViewController?.present(popover, animated: true)
    frames = CADisplayLink(target: self, selector: #selector(follow))
    frames?.add(to: .main, forMode: .common)
  }

  /// Puts the tip at the button again when that has moved. Nothing tells of a move, and after the
  /// phone was turned React Native lays the button out later than UIKit this window: so each frame
  /// looks, for as long as the tip shows.
  @objc private func follow() {
    guard button.window != nil else {
      takeAway()
      return tell("closed")
    }
    let now = button.convert(button.bounds, to: nil)
    guard now != spot else { return }
    spot = now
    place.frame = now
    rootViewController?.presentedViewController?.presentationController?.containerView?
      .setNeedsLayout()
  }

  /// Needs nothing of the popover, which may still be opening.
  func takeAway() {
    closing?.cancel()
    frames?.invalidate()
    button.removeGestureRecognizer(finger)
    isUserInteractionEnabled = false
    UIView.animate(withDuration: 0.2) {
      self.alpha = 0
    } completion: { _ in
      self.rootViewController?.dismiss(animated: false)
      self.isHidden = true
    }
  }

  /// The app's window stays the one that its alerts, pickers and keyboard ask for.
  override var canBecomeKey: Bool { false }

  /// A touch on the button is the app's (LEDGER-676.1), and so is every touch while no tip shows.
  override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
    guard rootViewController?.presentedViewController != nil,
      !button.bounds.contains(button.convert(point, from: nil))
    else { return nil }
    return super.hitTest(point, with: event)
  }

  /// Not a sheet, as a popover becomes on an iPhone.
  func adaptivePresentationStyle(
    for controller: UIPresentationController, traitCollection: UITraitCollection
  ) -> UIModalPresentationStyle { .none }

  /// A press beside the tip has closed it.
  func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
    tell("closed")
  }
}

/// Tells that a finger came down on its view. It recognizes nothing, so the view and what lies in it
/// hear of the finger as they always do.
private final class FingerDown: UIGestureRecognizer {
  var down: () -> Void = {}

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
    down()
    state = .failed
  }
}
