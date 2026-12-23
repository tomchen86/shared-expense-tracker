import { useEffect, useReducer } from 'react';
import { AppState } from 'react-native';
import { getLocales, useLocales, type Locale } from 'expo-localization';
import { onLanguageChosen } from './i18n/language-choice';
import {
  androidLocaleSettings,
  chosenAppLanguage,
} from './i18n/system-locales';
import { displayLocale, interfaceLanguage, localeTag } from './i18n/locale';

export function phoneSettings(locales: readonly Locale[] = getLocales()) {
  const android = androidLocaleSettings();
  const preferences = android
    ? android.systemLanguages.map((languageTag) => ({ languageTag }))
    : locales;
  const chosen = chosenAppLanguage();
  const selected = chosen
    ? interfaceLanguage([], { languageTag: chosen })
    : null;
  const language = selected ?? interfaceLanguage(preferences);
  const region = android ? android.region : (locales[0]?.regionCode ?? null);
  const currency = android ? android.currency : locales[0]?.currencyCode;
  return {
    language,
    region,
    currency,
    tag: localeTag(language, region),
    /** The language selected for the app; null while the phone's languages apply (SHELL-92.1). */
    selected,
  };
}

export type PhoneSettings = ReturnType<typeof phoneSettings>;

/** Expo invalidates its hook on active changes. Always reread on resume too,
 * even when the platform sent no notification while the app was suspended, and
 * after a choice in the app, which the platform need not report (ADR-0076). */
export function useDisplayLocale(): string;
export function useDisplayLocale<T>(select: (settings: PhoneSettings) => T): T;
export function useDisplayLocale<T>(select?: (settings: PhoneSettings) => T) {
  const observed = useLocales();
  const [resumes, refresh] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    const stopListening = onLanguageChosen(refresh);
    return () => {
      listener.remove();
      stopListening();
    };
  }, []);
  const settings = phoneSettings(resumes ? getLocales() : observed);
  return select
    ? select(settings)
    : displayLocale(settings.language, settings.region, 'date');
}
