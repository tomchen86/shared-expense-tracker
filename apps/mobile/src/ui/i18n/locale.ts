export type Language = 'en' | 'zh-Hant';
type Preference = {
  languageTag: string;
  languageScriptCode?: string | null;
  languageRegionCode?: string | null;
};
type Use = 'date' | 'number' | 'sort';

// Parse only the language, script and language region. In particular a region
// override in a Unicode extension is not the language's own region.
function supported({
  languageTag,
  languageScriptCode,
  languageRegionCode,
}: Preference): Language | undefined {
  const tag =
    /^(en|zh)(?:-([a-z]{4}))?(?:-([a-z]{2}|\d{3}))?(?:-[a-z\d]{4,8})*(?:-[a-z\d](?:-[a-z\d]{2,8})+)*$/i.exec(
      languageTag,
    );
  if (!tag) return;
  if (tag[1].toLowerCase() === 'en') return 'en';
  const script = tag[2] ?? languageScriptCode;
  if (script) return script.toLowerCase() === 'hant' ? 'zh-Hant' : undefined;
  if (/^(TW|HK|MO)$/i.test(tag[3] ?? languageRegionCode ?? ''))
    return 'zh-Hant';
}

export function interfaceLanguage(
  preferences: readonly Preference[],
  selection?: Preference,
): Language {
  if (selection) return supported(selection) ?? 'en';
  for (const preference of preferences) {
    const language = supported(preference);
    if (language) return language;
  }
  return 'en';
}

export function localeTag(language: Language, region: string | null) {
  return region && /^([a-z]{2}|[0-9]{3})$/i.test(region)
    ? `${language}-${region.toUpperCase()}`
    : language;
}

type Resolution = { locale: string; offline: boolean };
const cache = new Map<string, Resolution>();

/** Lookup can silently resolve to a parent or to an unrelated default. Each
 * service has its own supported set, even on the same phone. */
function resolve(
  language: Language,
  region: string | null,
  use: Use,
): Resolution {
  const requested = localeTag(language, region);
  const key = use + ':' + requested;
  const known = cache.get(key);
  if (known) return known;
  const fallback = language === 'en' ? 'en-US' : 'zh-Hant-TW';
  const options = { localeMatcher: 'lookup' } as const;
  for (const locale of new Set([requested, language, fallback])) {
    try {
      const formatter =
        use === 'date'
          ? new Intl.DateTimeFormat(locale, options)
          : use === 'number'
            ? new Intl.NumberFormat(locale, options)
            : new Intl.Collator(locale, options);
      const actual = formatter.resolvedOptions().locale.replaceAll('_', '-');
      if (actual.toLowerCase() !== locale.toLowerCase()) continue;
      const match = { locale, offline: false };
      cache.set(key, match);
      return match;
    } catch {
      // A platform need not accept a locale it lacks.
    }
  }
  const result = { locale: fallback, offline: true };
  cache.set(key, result);
  return result;
}

export function displayLocale(
  language: Language,
  region: string | null,
  use: Use,
) {
  return resolve(language, region, use).locale;
}

export function languageOf(tag: string): Language {
  return tag.startsWith('zh') ? 'zh-Hant' : 'en';
}

export function formatFor(tag: string, use: Use) {
  const language = languageOf(tag);
  return resolve(language, tag.slice(language.length + 1), use);
}
