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
      guard let button = self?.appContext?.findView(withTag: tag, ofType: UIView.self)
      else { throw CannotShow() }
      try self?.show(tip, over: .view(button), text)
    }.runOnQueue(.main)

    AsyncFunction("showInBar") { [weak self] (tip: Int, label: String, text: String) in
      try self?.show(tip, over: .inBar(label), text)
    }.runOnQueue(.main)

    AsyncFunction("hide") { [weak self] (tip: Int) in
      self?.tips.removeValue(forKey: tip)?.takeAway()
    }.runOnQueue(.main)
  }

  private func show(_ tip: Int, over button: TipPlace, _ text: String) throws {
    guard #available(iOS 17.0, *),
      let window = TipWindow(over: button, tell: { [weak self] in self?.sendEvent($0, ["tip": tip]) })
    else { throw CannotShow() }
    tips[tip] = window
    window.show(text)
  }
}

private final class CannotShow: Exception, @unchecked Sendable {
  override var reason: String { "The button is on no screen, or the system has no tips" }
}

/// A new one each time: TipKit remembers by its `id` that a tip was closed, but whether a hint shows
/// again is the app's to decide (LEDGER-672.3).
@available(iOS 17.0, *)
private struct Hint: Tip {
  let id = UUID().uuidString
  let text: String
  var title: Text { Text(text) }
}

/// What a tip stands at.
private enum TipPlace {
  /// All that a finger on the button can touch.
  case view(UIView)
  /// A button of iOS's own bar, which is no view of the app's, by its accessibility label.
  case inBar(String)

  /// Where the button is now in `app`, or nil when that window does not show it.
  func place(in app: UIWindow) -> CGRect? {
    switch self {
    case .view(let view):
      return view.window == app ? view.convert(view.bounds, to: nil) : nil
    case .inBar(let label):
      guard #available(iOS 17.0, *), let root = app.rootViewController else { return nil }
      // Looked for each time: React Native Screens makes the bar's buttons anew when one changes. The
      // glass around the button reaches 4 points further than the place that iOS gives (26.5).
      return Self.find(label, in: root)?.frame(in: app)?.insetBy(dx: -4, dy: -4)
    }
  }

  /// The button named `label` in the bar of the screen that `controller` shows.
  private static func find(_ label: String, in controller: UIViewController) -> UIBarButtonItem? {
    let shown: [UIViewController]
    switch controller {
    case let tabs as UITabBarController: shown = tabs.selectedViewController.map { [$0] } ?? []
    case let stack as UINavigationController: shown = stack.topViewController.map { [$0] } ?? []
    default: shown = controller.children
    }
    for each in shown {
      if let found = find(label, in: each) { return found }
    }
    return controller.navigationItem.rightBarButtonItems?.first { $0.accessibilityLabel == label }
  }
}

/// A window over the app's that holds the tip, as React Native's alerts have one. The tip is a
/// presented view controller. Presented in the app's own window, it would be in the way of whatever
/// opens next: UIKit presents no form, sheet or camera from a controller whose tip has not gone yet,
/// and closes what was presented from the tip together with it.
private final class TipWindow: UIWindow, UIPopoverPresentationControllerDelegate {
  private let button: TipPlace
  private let app: UIWindow
  private let tell: (String) -> Void
  /// Where the button is, in this window: a popover stands at a view of its own window.
  private let place = UIView()
  /// The frame it was given last, which a view can give back rounded.
  private var spot: CGRect
  /// On the app's window until this one is hidden, since a button in iOS's bar has no view.
  private let finger = FingerDown()
  private var closing: Task<Void, Never>?
  private var frames: CADisplayLink?

  /// Nil when the button is on no screen.
  init?(over button: TipPlace, tell: @escaping (String) -> Void) {
    let windows = UIApplication.shared.connectedScenes.flatMap { ($0 as? UIWindowScene)?.windows ?? [] }
    guard let app = windows.first(where: { button.place(in: $0) != nil }),
      let scene = app.windowScene, let spot = button.place(in: app)
    else { return nil }
    self.button = button
    self.app = app
    self.tell = tell
    self.spot = spot
    super.init(windowScene: scene)
    windowLevel = .normal + 1
    // The appearance that the user chose in the app.
    overrideUserInterfaceStyle = app.overrideUserInterfaceStyle
    let root = UIViewController()
    root.view.addSubview(place)
    rootViewController = root
    finger.down = { [weak self] touch in
      guard let self else { return }
      // The tip has gone, and this window waits until it can be hidden.
      if !self.isUserInteractionEnabled { return self.hideLater() }
      if self.spot.contains(touch.location(in: self.app)) { tell("touched") }
    }
    app.addGestureRecognizer(finger)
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
    place.frame = spot
    rootViewController?.present(popover, animated: true)
    frames = CADisplayLink(target: self, selector: #selector(follow))
    frames?.add(to: .main, forMode: .common)
  }

  /// Puts the tip at the button again when that has moved. Nothing tells of a move, and after the
  /// phone was turned React Native lays the button out later than UIKit this window: so each frame
  /// looks, for as long as the tip shows.
  @objc private func follow() {
    guard let now = button.place(in: app) else {
      // iOS may not have placed a bar's new button yet. The app ends the hint when its screen goes.
      if case .inBar = button { return }
      takeAway()
      return tell("closed")
    }
    guard now != spot else { return }
    spot = now
    place.frame = now
    rootViewController?.presentedViewController?.presentationController?.containerView?
      .setNeedsLayout()
  }

  /// Needs nothing of the popover, which may still be opening. The window goes later than the tip: a
  /// window that is hidden while a menu opens closes that menu (seen on iOS 26.5), and the finger
  /// that ends a hint may be opening one. So it waits, empty, until no finger has come down in the
  /// app for a while: a menu can be at any button by then, such as the one with the next hint.
  func takeAway() {
    // Asked again by the app, which hears of a button that left its screen.
    guard isUserInteractionEnabled else { return }
    isUserInteractionEnabled = false
    closing?.cancel()
    frames?.invalidate()
    hideLater()
    UIView.animate(withDuration: 0.2) {
      self.alpha = 0
    } completion: { _ in
      self.rootViewController?.dismiss(animated: false)
    }
  }

  /// Starts the wait, again if it has begun. Until its end the run loop keeps this window, and
  /// nothing does after it.
  private func hideLater() {
    let hide = #selector(hideEmptyWindow)
    NSObject.cancelPreviousPerformRequests(withTarget: self, selector: hide, object: nil)
    perform(hide, with: nil, afterDelay: 2)
  }

  @objc private func hideEmptyWindow() {
    app.removeGestureRecognizer(finger)
    // For a tip that was still opening when it was dismissed, which UIKit can refuse.
    rootViewController?.dismiss(animated: false)
    isHidden = true
  }

  /// The app's window stays the one that its alerts, pickers and keyboard ask for.
  override var canBecomeKey: Bool { false }

  /// A touch on the button is the app's (LEDGER-676.3), and so is every touch while no tip shows.
  override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
    guard rootViewController?.presentedViewController != nil, !spot.contains(point)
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
  var down: (UITouch) -> Void = { _ in }

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
    touches.forEach(down)
    state = .failed
  }
}
