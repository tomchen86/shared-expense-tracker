/** A common merchant: the names an expense title may call it by, and the default category it belongs to (CATEGORIES-61.2). */
export interface Merchant {
  name: string;
  aliases: readonly string[];
  category: string;
}

const merchant = (
  name: string,
  category: string,
  aliases: string[],
): Merchant =>
  Object.freeze({ name, category, aliases: Object.freeze(aliases) });

/** The common merchants (CATEGORIES-61.2). */
export const MERCHANTS: readonly Merchant[] = Object.freeze([
  merchant("McDonald's", 'Food & Dining', [
    "McDonald's",
    'McDonalds',
    '麥當勞',
  ]),
  merchant('Starbucks', 'Food & Dining', ['Starbucks', '星巴克']),
  merchant('KFC', 'Food & Dining', ['KFC', '肯德基']),
  merchant('Burger King', 'Food & Dining', ['Burger King', '漢堡王']),
  merchant("Domino's", 'Food & Dining', ["Domino's", 'Dominos', '達美樂']),
  merchant('Pizza Hut', 'Food & Dining', ['Pizza Hut', '必勝客']),
  merchant("Dunkin'", 'Food & Dining', ['Dunkin']),
  merchant('Uber Eats', 'Food & Dining', ['Uber Eats', 'UberEats']),
  merchant('7-Eleven', 'Food & Dining', ['7-Eleven', '7 Eleven', '7-11']),
  merchant('Uber', 'Transportation', ['Uber']),
  merchant('Lyft', 'Transportation', ['Lyft']),
  merchant('DiDi', 'Transportation', ['DiDi', '滴滴']),
  merchant('Amazon', 'Shopping', [
    'Amazon',
    '亞馬遜',
    'AMZN Mktp',
    'AMZN.COM/BILL',
  ]),
  merchant('IKEA', 'Shopping', ['IKEA', '宜家']),
  merchant('Uniqlo', 'Shopping', ['Uniqlo', '優衣庫']),
  merchant('Zara', 'Shopping', ['Zara']),
  merchant('H&M', 'Shopping', ['H&M']),
  merchant('Nike', 'Shopping', ['Nike']),
  merchant('Costco', 'Shopping', ['Costco', '好市多']),
  merchant('Walmart', 'Shopping', ['Walmart', '沃爾瑪']),
  merchant('Netflix', 'Entertainment', ['Netflix']),
  merchant('Spotify', 'Entertainment', ['Spotify']),
  merchant('YouTube', 'Entertainment', ['YouTube']),
  merchant('Disney+', 'Entertainment', ['Disney+', 'Disney Plus']),
  merchant('Steam', 'Entertainment', ['Steam']),
  merchant('PlayStation', 'Entertainment', ['PlayStation']),
  merchant('Nintendo', 'Entertainment', ['Nintendo', '任天堂']),
  merchant('Airbnb', 'Travel', ['Airbnb']),
  merchant('Booking.com', 'Travel', ['Booking.com']),
  merchant('Expedia', 'Travel', ['Expedia']),
]);

/**
 * Words and names an alias is part of that do not name its merchant: an occurrence of the alias
 * inside one does not count, and each other occurrence is judged on its own (CATEGORIES-62.4,
 * CATEGORIES-92.1). Aliases and words are written as `normalized` gives them.
 */
const NOT_THE_MERCHANT: Readonly<Record<string, readonly string[]>> = {
  amazon: ['cafe amazon', 'café amazon', 'amazon river', 'amazon rainforest'],
  亞馬遜: ['亞馬遜雨林', '亞馬遜河'],
  didi: ["didi's"],
  滴滴: ['點點滴滴', '点点滴滴', '滴滴答答', '嬌滴滴', '滴滴香濃'],
  宜家: ['便宜家', '適宜家', '宜室宜家'],
  麥當勞: ['麥當勞道'],
  zara: ["zara's"],
};

/** The aliases that do not count in a title with a word of another store's name (CATEGORIES-91.1). */
const ALSO_IN_OTHER_STORES: readonly string[] = ['steam', 'zara'];

/** The words of other stores' names, the English ones also with an "s" at the end (CATEGORIES-91.1). */
const WORDS_OF_OTHER_STORES = {
  english: [
    'academy',
    'bao',
    'bar',
    'bun',
    'cafe',
    'café',
    'camp',
    'class',
    'classes',
    'cleaning',
    'coffee',
    'dumpling',
    'education',
    'grill',
    'hotel',
    'house',
    'inn',
    'kitchen',
    'laundry',
    'museum',
    'noodle',
    'restaurant',
    'rice',
    'room',
    'salon',
    'spa',
    'train',
  ],
  chinese: ['教育', '課程'],
};

/**
 * NFKC, lower case, and the curly apostrophe as a straight one (CATEGORIES-62.4). NFC runs after
 * NFKC because on iPhones Hermes's NFKC leaves half-width kana with a voicing mark in two pieces:
 * "ｶﾞ" becomes "カ" and a combining mark, not "ガ". Node's NFKC is complete, so NFC changes
 * nothing there and no test can show it.
 */
const normalized = (text: string) =>
  text.normalize('NFKC').normalize('NFC').toLowerCase().replace(/’/g, "'");

/**
 * A title or a store's name as merchants are looked for in it: normalized, each asterisk with the
 * spaces around it as one space (CATEGORIES-90.1). The pattern takes each whole run and then looks
 * for an asterisk in it: a pattern with the asterisk in it starts again at every space
 * of a run that has none, which takes seconds on a long name from sync.
 */
const searchable = (text: string) =>
  normalized(text).replace(/[ *]+/g, (run) => (run.includes('*') ? ' ' : run));

const isAsciiAlphanumeric = (character: string | undefined) =>
  character !== undefined && /^[a-z0-9]$/i.test(character);

const isAsciiDigit = (character: string | undefined) =>
  character !== undefined && /^[0-9]$/.test(character);

const isHan = (character: string) => /^\p{Script=Han}$/u.test(character);

interface Alias {
  text: string;
  merchant: Merchant;
  /** The alias's length, a Han character counted as two (CATEGORIES-62.4). */
  length: number;
  /** Each word the alias does not count inside, with where in it the alias starts. */
  notInside: readonly { word: string; offset: number }[];
}

function wordsNotInside(alias: string) {
  return (NOT_THE_MERCHANT[alias] ?? []).flatMap((word) => {
    const offsets = [];
    for (
      let at = word.indexOf(alias);
      at !== -1;
      at = word.indexOf(alias, at + 1)
    )
      offsets.push({ word, offset: at });
    return offsets;
  });
}

const ALIASES: readonly Alias[] = MERCHANTS.flatMap((merchant) =>
  merchant.aliases.map((alias) => {
    const text = normalized(alias);
    return {
      text,
      merchant,
      length: Array.from(text).reduce(
        (sum, character) => sum + (isHan(character) ? 2 : 1),
        0,
      ),
      notInside: wordsNotInside(text),
    };
  }),
);

/** Finds a word of another store's name anywhere in a title, but not as a part of a longer English word (CATEGORIES-91.1). */
const WORD_OF_ANOTHER_STORE = new RegExp(
  `(?:^|[^a-z0-9])(?:${WORDS_OF_OTHER_STORES.english.join('|')})s?(?:[^a-z0-9]|$)|${WORDS_OF_OTHER_STORES.chinese.join('|')}`,
);

/** Whether `text`, found in `title` at `at`, is not cut out of a longer run of ASCII letters and digits. */
const standsAlone = (title: string, text: string, at: number) =>
  !(isAsciiAlphanumeric(text[0]) && isAsciiAlphanumeric(title[at - 1])) &&
  !(
    isAsciiAlphanumeric(text[text.length - 1]) &&
    isAsciiAlphanumeric(title[at + text.length])
  );

/** Whether `title` has a hyphen at `hyphen` with an ASCII digit at `digit`, as a number or a date joins one. */
const joinsNumber = (title: string, hyphen: number, digit: number) =>
  title[hyphen] === '-' && isAsciiDigit(title[digit]);

/** Where the first occurrence of `alias` in `title` that names its merchant starts, or -1. */
function aliasPosition(title: string, alias: Alias): number {
  const { text } = alias;
  const first = text[0];
  const last = text[text.length - 1];
  if (ALSO_IN_OTHER_STORES.includes(text) && WORD_OF_ANOTHER_STORE.test(title))
    return -1;
  for (
    let at = title.indexOf(text);
    at !== -1;
    at = title.indexOf(text, at + 1)
  ) {
    const end = at + text.length;
    if (!standsAlone(title, text, at)) continue;
    if (isAsciiDigit(first) && joinsNumber(title, at - 1, at - 2)) continue;
    if (isAsciiDigit(last) && joinsNumber(title, end, end + 1)) continue;
    if (
      alias.notInside.some(
        ({ word, offset }) =>
          at >= offset &&
          title.startsWith(word, at - offset) &&
          standsAlone(title, word, at - offset),
      )
    )
      continue;
    return at;
  }
  return -1;
}

/** The merchant that `text`, a title or a store's name made `searchable`, names, if it names one (CATEGORIES-62.4). */
function merchantIn(text: string): Merchant | undefined {
  let best: { length: number; at: number; merchant: Merchant } | undefined;
  for (const alias of ALIASES) {
    const at = aliasPosition(text, alias);
    if (at === -1) continue;
    const { length } = alias;
    if (
      best === undefined ||
      length > best.length ||
      (length === best.length && at < best.at)
    )
      best = { length, at, merchant: alias.merchant };
  }
  return best?.merchant;
}

/** The name of the default category of the merchant that an expense's title names, if it names one (CATEGORIES-62.4). */
export const merchantCategory = (title: string): string | undefined =>
  merchantIn(searchable(title))?.category;

/** A store's name with a space for each tab and each line break in it, "\r\n" being one (CATEGORIES-86.1). */
const withSpaces = (storeName: string) =>
  storeName.replace(/\r\n|[\t\n\r\u2028\u2029]/g, ' ');

/** The merchant that a store's name names, if it names one, as a title does (CATEGORIES-62.4, CATEGORIES-86.1). */
export const storeMerchant = (storeName: string): Merchant | undefined =>
  merchantIn(searchable(withSpaces(storeName)));

/** The same text for two names that are the same: normalized, without spaces, tabs and line breaks (LEDGER-521.1). */
export const storeNameKey = (name: string): string =>
  normalized(name).replace(/\s/g, '');

/** The name to show for a store's name as a receipt or a bank prints it (CATEGORIES-85.1, CATEGORIES-86.1). */
export function tidyStoreName(storeName: string): string {
  const name = withSpaces(storeName);
  const merchant = storeMerchant(name);
  if (!merchant) return name.trim();
  const inHan = ALIASES.find(
    (alias) =>
      alias.merchant === merchant &&
      Array.from(alias.text).every(isHan) &&
      aliasPosition(searchable(name), alias) !== -1,
  );
  return inHan?.text ?? merchant.name;
}
