/** A common merchant: the names an expense title may call it by, and the default category it belongs to (CATEGORIES-61.1). */
export interface Merchant {
  name: string;
  aliases: readonly string[];
  category: string;
}

/** The common merchants (CATEGORIES-61.1). */
export const MERCHANTS: readonly Merchant[] = Object.freeze([]);

/** The name of the default category of the merchant that an expense's title names, if it names one (CATEGORIES-62.1). */
export function merchantCategory(title: string): string | undefined {
  void title;
  return undefined;
}
