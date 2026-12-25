package expo.modules.paymentnotifications

import android.content.Context
import android.content.pm.PackageManager

/** The apps whose notifications are read, and no others (LEDGER-751.1). */
internal class ListedApps(context: Context) {
  private val packages: Set<String> =
    context.resources.openRawResource(R.raw.listed_apps).bufferedReader().useLines { lines ->
      lines.filterNot { it.isEmpty() || it.startsWith("#") }.toSet()
    }
  private val phone = context.packageManager

  operator fun contains(app: String) = app in packages

  /** The names of those that are on the phone. */
  fun names(): List<String> = packages.mapNotNull(::nameOf)

  /** The name that the phone shows for an app. Null when it is not there, or has none. */
  fun nameOf(app: String): String? =
    try {
      val info = phone.getApplicationInfo(app, 0)
      // For an app without a name Android gives that of its class or its package (LEDGER-754.1).
      phone.getApplicationLabel(info).toString().takeIf { it != info.name && it != app }
    } catch (_: PackageManager.NameNotFoundException) {
      null
    }
}
