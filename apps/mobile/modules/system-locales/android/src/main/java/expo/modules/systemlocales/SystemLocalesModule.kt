package expo.modules.systemlocales

import android.app.LocaleManager
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.Currency

class SystemLocalesModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SystemLocales")

    Function("read") {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return@Function null
      val manager = appContext.reactContext?.getSystemService(LocaleManager::class.java)
        ?: return@Function null
      val phone = manager.systemLocales
      val first = phone[0]
      val currency = try {
        first?.let { Currency.getInstance(it)?.currencyCode }
      } catch (_: IllegalArgumentException) {
        null // A language without a country has no regional currency.
      }
      mapOf(
        "appLanguage" to manager.applicationLocales[0]?.toLanguageTag(),
        "systemLanguages" to (0 until phone.size()).mapNotNull { phone[it]?.toLanguageTag() },
        "region" to first?.country?.ifEmpty { null },
        "currency" to currency
      )
    }
  }
}
