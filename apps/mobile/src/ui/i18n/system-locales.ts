import { requireOptionalNativeModule } from 'expo';

interface AndroidSettings {
  appLanguage: string | null;
  systemLanguages: string[];
  region: string | null;
  currency: string | null;
}

const native = requireOptionalNativeModule<{ read(): AndroidSettings | null }>(
  'SystemLocales',
);

// Before Android 13, Expo's ordered phone preferences have no app override.
export function androidLocaleSettings(): AndroidSettings | null {
  return native?.read() ?? null;
}

// Stubs: no language can be selected in the app yet (SHELL-93.1, ADR-0076).

/**
 * The language selected for the app, in its Settings or in the phone's: a BCP 47 tag, or null
 * while none is selected and the phone's languages apply (SHELL-92.1).
 */
export function chosenAppLanguage(): string | null {
  return null;
}

/** Selects the language for the app; null removes the selection (SHELL-93.1). */
export function chooseAppLanguage(language: 'en' | 'zh-Hant' | null): void {
  void language;
}
