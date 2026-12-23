import type { Language } from './locale';
import { chooseAppLanguage } from './system-locales';

const listeners = new Set<() => void>();

/**
 * Selects the interface language, or with null leaves it to the phone's languages (SHELL-93.1).
 * The system does not tell the app of a selection the app makes, so this does (ADR-0076).
 */
export function chooseLanguage(language: Language | null) {
  chooseAppLanguage(language);
  for (const listener of [...listeners]) listener();
}

/** Calls `listener` after each choice in the app, until the function it returns is called. */
export function onLanguageChosen(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
