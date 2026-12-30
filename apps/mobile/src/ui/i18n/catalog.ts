import { common } from './common';
import { accounts } from './accounts';
import { backup } from './backup';
import { categories } from './categories';
import { groups } from './groups';
import { hints } from './hints';
import { join } from './join';
import { notifications } from './notifications';
import { sync } from './sync';
import { insights } from './insights';
import { ledger } from './ledger';
import { repayments } from './repayments';
import { trash } from './trash';
import { filters } from './filters';
import { period } from './period';
import { recording } from './recording';
import { scan } from './scan';
import { move } from './move';
import { shell } from './shell';
import { welcome } from './welcome';

// Keep the two forms and their shared contract together in the feature modules.
const catalog = {
  ...common,
  ...accounts,
  ...backup,
  ...categories,
  ...groups,
  ...hints,
  ...join,
  ...notifications,
  ...sync,
  ...insights,
  ...ledger,
  ...repayments,
  ...trash,
  ...filters,
  ...period,
  ...recording,
  ...scan,
  ...move,
  ...shell,
  ...welcome,
};

export type MessageKey = keyof typeof catalog;
export type Arguments<K extends MessageKey> =
  (typeof catalog)[K]['en'] extends (input: infer A) => string
    ? [input: A]
    : [];
type Entry = string | ((data: never, locale?: string) => string);

const entries = Object.entries(catalog);
const forms = (language: 'en' | 'zh-Hant') =>
  Object.fromEntries(entries.map(([key, entry]) => [key, entry[language]]));
export const messages: Record<
  'en' | 'zh-Hant',
  Readonly<Record<string, Entry>>
> = {
  en: forms('en'),
  'zh-Hant': forms('zh-Hant'),
};
export const parameters: Readonly<
  Record<string, Readonly<Record<string, 'count' | 'text'>>>
> = Object.fromEntries(
  entries.flatMap(([key, entry]) =>
    'parameters' in entry ? [[key, entry.parameters]] : [],
  ),
);
