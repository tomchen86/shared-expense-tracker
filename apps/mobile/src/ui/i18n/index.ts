// Public message and locale boundaries (ADR-0073).
type Language = 'en' | 'zh-Hant';
type Preference = {
  languageTag: string;
  languageScriptCode?: string | null;
  languageRegionCode?: string | null;
};

export function interfaceLanguage(
  preferences: readonly Preference[],
  selection?: Preference,
): Language {
  void preferences;
  void selection;
  return 'en';
}

export function displayLocale(
  language: Language,
  region: string | null,
  use: 'date' | 'number' | 'sort',
): string {
  void language;
  void region;
  void use;
  return 'en';
}

// The argument contract belongs to the message, independently of either translation.
export const parameters: Readonly<
  Record<string, Readonly<Record<string, 'count' | 'text'>>>
> = {};
type Entry = string | ((...args: never[]) => string);
export const messages: Record<Language, Readonly<Record<string, Entry>>> = {
  en: {},
  'zh-Hant': {},
};

export function renderMessage(
  language: Language,
  forms: { en: () => string; 'zh-Hant'?: () => string },
): string {
  void language;
  void forms;
  return '';
}
