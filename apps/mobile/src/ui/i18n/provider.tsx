import { usePathname } from 'expo-router';
import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  type ReactNode,
} from 'react';
import { useDisplayLocale, type PhoneSettings } from '../use-display-locale';
import { translate } from './index';
import { setMessageLocale } from './current';
export { message } from './current';

const Settings = createContext<PhoneSettings | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  // Navigation can be the first render after a settings change. Read once
  // here for the new screen and every other mounted screen, including pickers.
  usePathname();
  const { language, region, currency, tag, selected } = useDisplayLocale(
    (settings) => settings,
  );
  const value = useMemo(
    () => ({ language, region, currency, tag, selected }),
    [language, region, currency, tag, selected],
  );
  useLayoutEffect(() => setMessageLocale(tag), [tag]);
  return <Settings.Provider value={value}>{children}</Settings.Provider>;
}

export function useLocale() {
  return useContext(Settings)?.tag ?? 'en';
}

/** The language selected for the app; null while the phone's languages apply (SHELL-92.1). */
export function useSelectedLanguage() {
  return useContext(Settings)?.selected ?? null;
}

export function useMessages() {
  const tag = useLocale();
  return useMemo(() => translate(tag), [tag]);
}
