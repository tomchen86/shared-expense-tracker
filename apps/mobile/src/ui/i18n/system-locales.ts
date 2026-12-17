// Android's separate platform inputs when the Expo locale list combines them.
export function androidLocaleSettings(): {
  appLanguage: string | null;
  systemLanguages: string[];
  region: string | null;
  currency: string | null;
} | null {
  return null;
}
