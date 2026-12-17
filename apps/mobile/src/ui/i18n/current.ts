import { translate, type Translate } from './index';

// Native callbacks and sync completions can outlive the screen that started
// them. Use the most recent root settings without loading the native UI from
// the sync layer or capturing the message at the start of an operation.
let tag = 'en';
let current = translate(tag);
export const currentLocale = () => tag;

export function setMessageLocale(locale: string) {
  tag = locale;
  current = translate(tag);
}

export const message: Translate = (key, ...args) => current(key, ...args);
