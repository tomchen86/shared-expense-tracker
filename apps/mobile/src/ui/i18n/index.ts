import { messages, type Arguments, type MessageKey } from './catalog';
import { languageOf, type Language } from './locale';

export { displayLocale, interfaceLanguage } from './locale';
export { messages, parameters } from './catalog';
export type { MessageKey, Language };

export function renderMessage(
  language: Language,
  forms: { en: () => string; 'zh-Hant'?: () => string },
): string {
  if (language !== 'en') {
    const translated = forms[language]?.();
    if (translated?.trim()) return translated;
  }
  return forms.en();
}

export type LabelKey = {
  [K in MessageKey]: Arguments<K> extends [] ? K : never;
}[MessageKey];
export type Translate = <K extends MessageKey>(
  key: K,
  ...args: Arguments<K>
) => string;

export function translate(tag: string): Translate {
  const language = languageOf(tag);
  return (key, ...args) => {
    const form = (of: Language) => {
      const entry = messages[of][key];
      return typeof entry === 'function' ? entry(args[0] as never, tag) : entry;
    };
    return renderMessage(language, {
      en: () => form('en'),
      'zh-Hant': () => form('zh-Hant'),
    });
  };
}
