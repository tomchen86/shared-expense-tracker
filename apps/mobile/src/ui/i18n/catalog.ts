// The read-only catalog consumed by the screen lookup (ADR-0073).
type Entry = string | ((...args: never[]) => string);
export const messages: Record<
  'en' | 'zh-Hant',
  Readonly<Record<string, Entry>>
> = {
  en: {},
  'zh-Hant': {},
};
