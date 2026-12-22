/** A common merchant: the names an expense title may call it by, and the default category it belongs to (CATEGORIES-61.1). */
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

/** The common merchants (CATEGORIES-61.1). */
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
  merchant('Amazon', 'Shopping', ['Amazon', '亞馬遜']),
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
 * NFKC, lower case, and the curly apostrophe as a straight one (CATEGORIES-62.3). NFC runs after
 * NFKC because on iPhones Hermes's NFKC leaves half-width kana with a voicing mark in two pieces:
 * "ｶﾞ" becomes "カ" and a combining mark, not "ガ". Node's NFKC is complete, so NFC changes
 * nothing there and no test can show it.
 */
const normalized = (text: string) =>
  text.normalize('NFKC').normalize('NFC').toLowerCase().replace(/’/g, "'");

const isAsciiAlphanumeric = (character: string | undefined) =>
  character !== undefined && /^[a-z0-9]$/i.test(character);

const isAsciiDigit = (character: string | undefined) =>
  character !== undefined && /^[0-9]$/.test(character);

const isHan = (character: string) => /^\p{Script=Han}$/u.test(character);

/**
 * Words an alias is part of that do not name its merchant: an occurrence of the alias inside one
 * does not count, and each other occurrence is judged on its own (CATEGORIES-62.3).
 */
const NOT_THE_MERCHANT: Readonly<Record<string, readonly string[]>> = {
  滴滴: ['點點滴滴', '点点滴滴', '滴滴答答'],
  亞馬遜: ['亞馬遜雨林', '亞馬遜河'],
};

interface Alias {
  text: string;
  merchant: Merchant;
  /** The alias's length, a Han character counted as two (CATEGORIES-62.3). */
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

/** Whether `title` has a hyphen at `hyphen` with an ASCII digit at `digit`, as a number or a date joins one. */
const joinsNumber = (title: string, hyphen: number, digit: number) =>
  title[hyphen] === '-' && isAsciiDigit(title[digit]);

/** Where the first occurrence of `alias` in `title` that names its merchant starts, or -1. */
function aliasPosition(title: string, alias: Alias): number {
  const { text } = alias;
  const first = text[0];
  const last = text[text.length - 1];
  for (
    let at = title.indexOf(text);
    at !== -1;
    at = title.indexOf(text, at + 1)
  ) {
    const end = at + text.length;
    if (isAsciiAlphanumeric(first) && isAsciiAlphanumeric(title[at - 1]))
      continue;
    if (isAsciiAlphanumeric(last) && isAsciiAlphanumeric(title[end])) continue;
    if (isAsciiDigit(first) && joinsNumber(title, at - 1, at - 2)) continue;
    if (isAsciiDigit(last) && joinsNumber(title, end, end + 1)) continue;
    if (
      alias.notInside.some(
        ({ word, offset }) =>
          at >= offset && title.startsWith(word, at - offset),
      )
    )
      continue;
    return at;
  }
  return -1;
}

/** The merchant that `text`, a normalized title or store's name, names, if it names one (CATEGORIES-62.3). */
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

/** The name of the default category of the merchant that an expense's title names, if it names one (CATEGORIES-62.3). */
export const merchantCategory = (title: string): string | undefined =>
  merchantIn(normalized(title))?.category;

/** A store's name with a space for each tab and each line break in it, "\r\n" being one (CATEGORIES-86.1). */
const withSpaces = (storeName: string) =>
  storeName.replace(/\r\n|[\t\n\r\u2028\u2029]/g, ' ');

/** The merchant that a store's name names, if it names one, as a title does (CATEGORIES-62.3, CATEGORIES-86.1). */
export const storeMerchant = (storeName: string): Merchant | undefined =>
  merchantIn(normalized(withSpaces(storeName)));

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
      aliasPosition(normalized(name), alias) !== -1,
  );
  return inHan?.text ?? merchant.name;
}
