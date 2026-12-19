import { useEffect, useReducer } from 'react';
import { AppState } from 'react-native';
import { getLocales, useLocales, type Locale } from 'expo-localization';
import { androidLocaleSettings } from './i18n/system-locales';
import { displayLocale, interfaceLanguage, localeTag } from './i18n/locale';

export function phoneSettings(locales: readonly Locale[] = getLocales()) {
  const android = androidLocaleSettings();
  const preferences = android
    ? android.systemLanguages.map((languageTag) => ({ languageTag }))
    : locales;
  const language = interfaceLanguage(
    preferences,
    android?.appLanguage ? { languageTag: android.appLanguage } : undefined,
  );
  const region = android ? android.region : (locales[0]?.regionCode ?? null);
  const currency = android ? android.currency : locales[0]?.currencyCode;
  return { language, region, currency, tag: localeTag(language, region) };
}

export type PhoneSettings = ReturnType<typeof phoneSettings>;

/** Expo invalidates its hook on active changes. Always reread on resume too,
 * even when the platform sent no notification while the app was suspended. */
export function useDisplayLocale(): string;
export function useDisplayLocale<T>(select: (settings: PhoneSettings) => T): T;
export function useDisplayLocale<T>(select?: (settings: PhoneSettings) => T) {
  const observed = useLocales();
  const [resumes, refresh] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => listener.remove();
  }, []);
  const settings = phoneSettings(resumes ? getLocales() : observed);
  return select
    ? select(settings)
    : displayLocale(settings.language, settings.region, 'date');
}
