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

/** NFKC, lower case, and the curly apostrophe as a straight one (CATEGORIES-62.1). */
const normalized = (text: string) =>
  text.normalize('NFKC').toLowerCase().replace(/’/g, "'");

const isAsciiAlphanumeric = (character: string | undefined) =>
  character !== undefined && /^[a-z0-9]$/i.test(character);

interface Alias {
  text: string;
  category: string;
}

const ALIASES: readonly Alias[] = MERCHANTS.flatMap(({ aliases, category }) =>
  aliases.map((alias) => ({ text: normalized(alias), category })),
);

/** Where `alias` first appears in `title` with no ASCII letter or digit joined to an ASCII end of it, or -1. */
function aliasPosition(title: string, alias: string): number {
  const guardsStart = isAsciiAlphanumeric(alias[0]);
  const guardsEnd = isAsciiAlphanumeric(alias[alias.length - 1]);
  for (
    let at = title.indexOf(alias);
    at !== -1;
    at = title.indexOf(alias, at + 1)
  ) {
    if (guardsStart && isAsciiAlphanumeric(title[at - 1])) continue;
    if (guardsEnd && isAsciiAlphanumeric(title[at + alias.length])) continue;
    return at;
  }
  return -1;
}

/** The name of the default category of the merchant that an expense's title names, if it names one (CATEGORIES-62.1). */
export function merchantCategory(title: string): string | undefined {
  const text = normalized(title);
  let best: { length: number; at: number; category: string } | undefined;
  for (const alias of ALIASES) {
    const at = aliasPosition(text, alias.text);
    if (at === -1) continue;
    const length = alias.text.length;
    if (
      best === undefined ||
      length > best.length ||
      (length === best.length && at < best.at)
    )
      best = { length, at, category: alias.category };
  }
  return best?.category;
}
