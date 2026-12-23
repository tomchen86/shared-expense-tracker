package expo.modules.systemlocales

import android.app.LocaleManager
import android.content.Context
import android.content.SharedPreferences
import android.os.Build
import android.os.LocaleList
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

    // The choice the app keeps itself before Android 13, which has no app languages (ADR-0076). A
    // phone upgraded from there starts with nothing selected, so later versions never read it.
    Function("chosen") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) return@Function null
      return@Function kept()?.getString(KEY, null)
    }

    Function("choose") { language: String? ->
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        appContext.reactContext?.getSystemService(LocaleManager::class.java)
          ?.applicationLocales = LocaleList.forLanguageTags(language ?: "")
      } else {
        // Written before this returns: the app can be closed right after a choice.
        kept()?.edit()?.putString(KEY, language)?.commit()
      }
      return@Function Unit
    }
  }

  private fun kept(): SharedPreferences? =
    appContext.reactContext?.getSharedPreferences("SystemLocales", Context.MODE_PRIVATE)

  private companion object {
    const val KEY = "appLanguage"
  }
}
