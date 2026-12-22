import { requireOptionalNativeModule } from 'expo';

interface AndroidSettings {
  appLanguage: string | null;
  systemLanguages: string[];
  region: string | null;
  currency: string | null;
}

const native = requireOptionalNativeModule<{
  /** Only on Android; null before Android 13, which has no app languages. */
  read?(): AndroidSettings | null;
  /** On iOS the app's own `AppleLanguages`; before Android 13 the copy the app keeps itself. */
  chosen(): string | null;
  choose(language: string | null): void;
}>('SystemLocales');

// Before Android 13, Expo's ordered phone preferences have no app override.
export function androidLocaleSettings(): AndroidSettings | null {
  return native?.read?.() ?? null;
}

/**
 * The language selected for the app, in its Settings or in the phone's: a BCP 47 tag, or null
 * while none is selected and the phone's languages apply (SHELL-92.1).
 */
export function chosenAppLanguage(): string | null {
  const android = androidLocaleSettings();
  // From Android 13 on only the system's setting counts, with no fallback: a phone upgraded from
  // an earlier version still has the copy kept there (SHELL-78.2).
  if (android) return android.appLanguage;
  return native?.chosen() ?? null;
}

/** Selects the language for the app; null removes the selection (SHELL-93.1). */
export function chooseAppLanguage(language: 'en' | 'zh-Hant' | null): void {
  native?.choose(language);
}
