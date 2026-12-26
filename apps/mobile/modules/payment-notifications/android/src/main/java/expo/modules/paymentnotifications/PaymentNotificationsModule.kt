package expo.modules.paymentnotifications

import android.app.ActivityManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Gives the app the files that the listener writes, the recording switch, and what Android says of
 * the access to notifications. What each of these does for the app is in
 * apps/mobile/src/ledger/recorded-notifications.ts.
 */
class PaymentNotificationsModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val records
    get() = Recording.recorder(context).records

  private val tell = { sendEvent("onRecorded") }

  override fun definition() = ModuleDefinition {
    Name("PaymentNotifications")

    Events("onRecorded")

    // Expo runs this before the app goes on to ask for the list. So a file that was written before
    // is in it.
    OnStartObserving("onRecorded") { Recording.listeners += tell }

    OnStopObserving("onRecorded") { Recording.listeners -= tell }

    OnDestroy { Recording.listeners -= tell }

    AsyncFunction("list") {
      records.all().map { (name, text) -> mapOf("name" to name, "text" to text) }
    }

    AsyncFunction("remove") { name: String -> records.remove(name) }

    AsyncFunction("recording") {
      // Up to Android 10 a phone with little memory gives no app the access (SHELL-120.2).
      val canRecord =
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.R ||
          !context.getSystemService(ActivityManager::class.java).isLowRamDevice
      if (canRecord) Recording.recorder(context).recording else null
    }

    // Not a coroutine, nor on another queue: a quick "off" could then be saved before the "on".
    AsyncFunction("setRecording") { on: Boolean -> Recording.turn(context, on) }

    // A coroutine: the files that wait are on the same queue, and it can take 5 seconds.
    AsyncFunction("access") Coroutine { -> Recording.access(context) }

    AsyncFunction("openAccess") {
      // From the app's own screen, so that the back button leads there again.
      val app = appContext.throwingActivity
      try {
        app.startActivity(
          Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
            .putExtra(
              Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME,
              Recording.nameOfListener(app).flattenToString(),
            )
        )
      } catch (_: ActivityNotFoundException) {
        // Before Android 11 there is only the page of all such apps (SHELL-134.1).
        app.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
      }
    }

    AsyncFunction("listedApps") { ListedApps(context).names() }
  }
}
