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
