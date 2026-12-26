package expo.modules.paymentnotifications

import android.app.LocaleManager
import android.app.Notification
import android.os.Build
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import java.util.Currency
import java.util.TimeZone

/**
 * What Android hands the notifications of every app once the user has given this app the access to
 * them. Android keeps the access by the name of this class, which never changes (LEDGER-750.1).
 *
 * Only the package's name of an app that is not listed is looked at (LEDGER-753.1). Of a listed one,
 * the switch comes first, then what kind of notification it is, and then its texts. Nothing of any
 * goes into a log. Android calls this on the app's main thread, which waits for none of it.
 */
class PaymentNotificationListener : NotificationListenerService() {
  private val listed by lazy { ListedApps(this) }

  override fun onListenerConnected() {
    Recording.connected(this)
    Recording.whileOn(this) { recorder ->
      val standing = activeNotifications
      // When Android cannot say what stands, it gives an empty list, or null before Android 9. The
      // recorder would take that for none, forget them, and record an update that stands once more.
      !standing.isNullOrEmpty() &&
        recorder.connected(standing.filter { it.packageName in listed }.map(::posted))
    }
  }

  override fun onListenerDisconnected() = Recording.disconnected(this)

  override fun onNotificationPosted(notification: StatusBarNotification) =
    Recording.whileOn(this, { notification.packageName in listed }) { recorder ->
      recorder.posted(posted(notification))
    }

  private fun posted(notification: StatusBarNotification) =
    Posted(notification.key, notification.postTime) {
      try {
        read(notification)
      } catch (_: Throwable) {
        // Another app made it, and its texts can be more than the pattern has stack for. The ones
        // behind it are recorded all the same.
        null
      }
    }

  /** Null for one that is never a payment (LEDGER-756.1), whatever the manifest has declined. */
  private fun read(notification: StatusBarNotification): Notice? {
    val flags = notification.notification.flags
    val extras = notification.notification.extras
    if (
      notification.isOngoing ||
      flags and Notification.FLAG_GROUP_SUMMARY != 0 ||
      // What a conversation has, and nothing else.
      extras.containsKey(Notification.EXTRA_MESSAGES)
    ) return null

    fun text(name: String) = extras.getCharSequence(name)?.toString()
    // Which text is which: LEDGER-754.1.
    return Notice(
      app = listed.nameOf(notification.packageName),
      title = text(Notification.EXTRA_TITLE),
      subtitle = text(Notification.EXTRA_SUB_TEXT),
      body = text(Notification.EXTRA_TEXT),
      longText = text(Notification.EXTRA_BIG_TEXT)
        // An app can add a line that is none, or none at all.
        ?: extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)?.filterNotNull()
          ?.ifEmpty { null }?.joinToString("\n"),
      utcOffsetMinutes = TimeZone.getDefault().getOffset(notification.postTime) / 60_000,
      regionCurrency = regionCurrency(),
    )
  }

  /** By the phone's own settings: the language that was chosen for the app has no region. */
  private fun regionCurrency(): String? {
    val phone =
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU)
        getSystemService(LocaleManager::class.java).systemLocales
      else resources.configuration.locales
    return try {
      Currency.getInstance(phone[0])?.currencyCode
    } catch (_: IllegalArgumentException) {
      null // A language without a country has no regional currency.
    }
  }
}
