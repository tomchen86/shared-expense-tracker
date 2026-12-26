import { ANY_SPACE, DECIMAL_MARK, DIGIT } from './notification-amount';
import {
  readAmounts,
  type AmountInText,
  type NotificationAmount,
} from './notification-text';

export type { NotificationAmount } from './notification-text';

/** What was kept of one notification (LEDGER-694.3). */
export interface PaymentNotification {
  id: string;
  /** When it arrived, in milliseconds since 1970. */
  arrivedAt: number;
  /** The phone's offset from UTC then, in whole minutes east of it. */
  utcOffsetMinutes: number;
  /** The currency of the phone's region then, if it had one. */
  regionCurrency: string | null;
  app: string | null;
  title: string | null;
  subtitle: string | null;
  body: string | null;
  /** The longer text that Android shows once a notification is expanded. Null on iOS. */
  longText: string | null;
}

/** A payment that one notification tells of, or several of different apps (LEDGER-714.2). */
export interface NotifiedPayment {
  /** The IDs of its notifications, in the order in which they arrived. */
  notificationIds: string[];
  /** When the first of them arrived, in milliseconds since 1970. */
  arrivedAt: number;
  /** The offset from UTC that was kept with the first of them (LEDGER-716.2). */
  utcOffsetMinutes: number;
  /** The shop, or what the notification says; null when it says nothing but an amount. */
  title: string | null;
  /** The title when a notification says that it is a shop, or null (LEDGER-731.2). */
  shop: string | null;
  /** The payment's amount, when it is the only one here, or else those that it may be (LEDGER-711.1). */
  amounts: NotificationAmount[];
}

/**
 * The amounts in `text` from left to right, null for one that no expense can hold
 * (LEDGER-705.1, LEDGER-707.1). `regionCurrency` is the phone region's currency, if it has one.
 */
export const notificationAmounts = (
  text: string,
  regionCurrency: string | null,
): (NotificationAmount | null)[] =>
  readAmounts(text, regionCurrency).map(({ amount }) => amount);

/** How long after the first notification of a payment another one can still tell of it (LEDGER-714.2). */
const NEAR = 20 * 60_000;

/** The longest title, in Unicode code points (LEDGER-713.1). */
const LINE_LIMIT = 200;

/** `text` as one line, or null when there is nothing in it to see (LEDGER-713.1). */
function oneLine(text: string | null): string | null {
  // eslint-disable-next-line no-control-regex -- the control characters are what goes.
  const line = (text ?? '').replace(/[\s\u0000-\u001F\u007F-\u009F]+/g, ' ');
  return [...line.trim()].slice(0, LINE_LIMIT).join('').trimEnd() || null;
}

// The shop behind "at" (LEDGER-710.2). A digit is one of any amount (LEDGER-689.1).
/** Behind a whole word: "May" is none in "May's Diner". */
const WORD_ENDS = String.raw`(?![\p{L}\p{N}'’])`;
const DAY_NAME =
  '(?:mon|tues|wednes|thurs|fri|satur|sun)day|mon|tue|wed|thu|fri|sat|sun';
const MONTH =
  'january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec';
const DAY = `${DIGIT}{1,2}(?:st|nd|rd|th)?`;
const at = /(?<=\s)at(?=\s)/giu;
const timeOrDate = new RegExp(
  [
    String.raw`^\s+(?:${DIGIT}{1,2}(?:[:.]${DIGIT}{2}(?!${DIGIT})|\s?[ap]\.?m${WORD_ENDS})`,
    String.raw`${DAY}\s(?:${MONTH})${WORD_ENDS}`,
    String.raw`(?:${MONTH})\s${DAY}${WORD_ENDS}`,
    `${DIGIT}+[/.-]${DIGIT}+[/.-]${DIGIT}+)`,
  ].join('|'),
  'iu',
);
const nameEnds = new RegExp(
  [
    String.raw`[,;\r\n\u2028\u2029]`,
    String.raw`(?<=\s)(?:on|with|using|from|via|ending)\s+(?:${DIGIT}|(?:your|my|the|card|visa|mastercard|amex|eftpos|debit|credit|account|${DAY_NAME}|${MONTH})${WORD_ENDS})`,
    String.raw`(?<=\s)ending\s+in\s+${DIGIT}`,
  ].join('|'),
  'iu',
);
// The signs of a card's number or a balance in a title (LEDGER-731.2).
const LETTER_OR_DIGIT = String.raw`[\p{L}\p{N}]`;
const signsOfNumber = new RegExp(
  [
    String.raw`(?<!${LETTER_OR_DIGIT})(?:cards?|visa|mastercard|amex|eftpos|debit|credit|accounts?|savings|acct|a/c|ending|avail(?:able)?|avl|bal)(?!${LETTER_OR_DIGIT}).*${DIGIT}`,
    // The last digits behind the mask of the others.
    String.raw`(?:[•*…]|\.{2}|(?<!${LETTER_OR_DIGIT})x{2,})\s?${DIGIT}{2,4}(?!${LETTER_OR_DIGIT})`,
    `${DIGIT}${DECIMAL_MARK}${DIGIT}{2}(?!${DIGIT}|${DECIMAL_MARK}${DIGIT})`,
  ].join('|'),
  'iu',
);
const endsWithDigit = new RegExp(`${DIGIT}$`);
const goesOnInNumber = new RegExp(`^,${DIGIT}`);
const sentenceEnds = /[.!?](?=\s|$)|。|\r\n|[\n\r\u2028\u2029]/gu;
/** Behind "at", a dot that belongs to a name. */
const shortWord = /\sat\s+(?:St|Dr|Mr|Mrs)$/iu;
/** A dot that ends a sentence unless an "at" follows. */
const halfOfDay = /(?<!\p{L})[ap]\.m$/iu;

/** Where the sentences of `text` end, from its start on. */
const endsOfSentences = (text: string, amounts: readonly AmountInText[]) =>
  [...text.matchAll(sentenceEnds)]
    .filter(({ 0: end, index }) => {
      const before = text.slice(Math.max(0, index - 24), index);
      const behind = text.slice(index + end.length);
      if (end === '.')
        return !(
          shortWord.test(before) ||
          (halfOfDay.test(before) && /^\s+at\s/i.test(behind)) ||
          amounts.some(({ parts }) =>
            parts.some((part) => part.start <= index && index < part.end),
          )
        );
      return !/^[\r\n\u2028\u2029]/.test(end) || !/^at\s/i.test(behind);
    })
    .map(({ index }) => index);

/** A shop's name, as a notification says that it is one. */
interface ShopName {
  name: string;
  /**
   * Whether it can hold the end of a card's number, a balance, or the card or the account whose
   * number is cut off. An expense shows its shop to the whole group, so such a name is only the
   * payment's title (LEDGER-731.2).
   */
  isPrivate: boolean;
}

/** A shop behind an amount, and whether nothing else in the sentence can be what was paid there. */
interface Shop extends ShopName {
  amount: NotificationAmount | null;
  alone: boolean;
}

/** The shop named at the start of `text`, up to `end`, if there is something to see there. */
function shopName(
  text: string,
  end: number,
  region: string | null,
): ShopName | undefined {
  const name = oneLine(text.slice(0, end));
  const behind = text.slice(end);
  return name === null
    ? undefined
    : {
        name,
        isPrivate:
          signsOfNumber.test(name) ||
          readAmounts(name, region).length > 0 ||
          // It ends inside a number, at a comma of its thousands.
          (endsWithDigit.test(name) && goesOnInNumber.test(behind)) ||
          // Its last word is of the card whose number stood behind "ending".
          /^ending/i.test(behind),
      };
}

const isSame = (
  one: NotificationAmount | null,
  other: NotificationAmount | null,
) =>
  one?.amountMinor === other?.amountMinor && one?.currency === other?.currency;

function shopsIn({ text, amounts }: ReadText, region: string | null): Shop[] {
  const ends = endsOfSentences(text, amounts);
  // Once for each amount: a text can hold hundreds of them.
  const sentences = amounts.map(
    ({ start }) => ends.filter((end) => end < start).length,
  );
  const places = [...text.matchAll(at)].map(({ index }) => index);
  return amounts.flatMap(({ end, amount }, place) => {
    const until = Math.min(
      ends.find((each) => each >= end) ?? text.length,
      amounts[place + 1]?.start ?? text.length,
    );
    for (const index of places) {
      if (index < end || index >= until) continue;
      const behind = text.slice(
        index + 2,
        ends.find((each) => each > index) ?? text.length,
      );
      const shop = shopName(
        behind,
        behind.split(nameEnds, 1)[0].length,
        region,
      );
      if (!shop || timeOrDate.test(behind)) continue;
      const alone = amounts.every(
        (other, which) =>
          isSame(other.amount, amount) || sentences[which] !== sentences[place],
      );
      return [{ ...shop, amount, alone }];
    }
    return [];
  });
}

/** What one notification says of a payment. */
interface Said {
  id: string;
  arrivedAt: number;
  utcOffsetMinutes: number;
  app: string | null;
  /** The amounts that the payment may be (LEDGER-711.1). */
  amounts: NotificationAmount[];
  /** The shop, when it is in Wallet's form or in Google Wallet's (LEDGER-709.2). */
  wallet?: ShopName;
  /** The shops behind "at", in the order in which they count. */
  shops: Shop[];
  /** The first text that says more than an amount. */
  text: string | null;
}

const letterOrDigit = /[\p{L}\p{N}]/u;

interface ReadText {
  text: string;
  amounts: AmountInText[];
}

/** Whether a text says something besides its amounts and their marks. */
function saysMore({ text, amounts }: ReadText) {
  let from = 0;
  const besides = amounts
    .flatMap(({ parts }) => parts)
    .map(({ start, end }) => {
      const before = text.slice(from, start);
      from = Math.max(from, end);
      return before;
    });
  return letterOrDigit.test(besides.join('') + text.slice(from));
}

/** The amounts of `list` that an expense can hold, each once. */
const different = (list: readonly { amount: NotificationAmount | null }[]) =>
  list
    .flatMap(({ amount }) => amount ?? [])
    .filter(
      (amount, index, all) =>
        all.findIndex((other) => isSame(other, amount)) === index,
    );

/** The texts of a notification, and the currency of the phone's region then. */
type NotificationTexts = Pick<
  PaymentNotification,
  'regionCurrency' | 'title' | 'subtitle' | 'body' | 'longText'
>;

/** Whether each amount of `some` is among `all`. */
const areAmong = (
  some: readonly AmountInText[],
  all: readonly AmountInText[],
) =>
  some.every(({ amount }) => all.some((other) => isSame(other.amount, amount)));

/** The body, the subtitle and the title, in the order in which they count (LEDGER-712.1). */
function readTexts(
  { title, subtitle, body, longText }: NotificationTexts,
  regionCurrency: string | null,
): ReadText[] {
  const [longer, ...texts] = [longText, body, subtitle, title].map(
    (each): ReadText => {
      const text = each ?? '';
      return { text, amounts: readAmounts(text, regionCurrency) };
    },
  );
  // On Android the body can leave out what shows once the notification is expanded, and the
  // longer text can say more than the payment, such as a balance (LEDGER-763.1).
  const amounts = texts.flatMap((each) => each.amounts);
  if (
    longer.amounts.length > 0 &&
    areAmong(amounts, longer.amounts) &&
    (amounts.length === 0 || areAmong(longer.amounts, amounts))
  )
    texts[0] = longer;
  return texts;
}

/** The card behind the amount in Google Wallet's form: with "with", or with its last digits. */
const card = new RegExp(
  String.raw`^${ANY_SPACE}(?:with${ANY_SPACE}[^]*[^\s\p{Cc}]|[-–—]${ANY_SPACE}[^]*[•*]{2}${DIGIT}{2,4}$)`,
  'iu',
);
const letter = /\p{L}/u;

/** Whether `texts` are in Google Wallet's form, with the shop in the title (LEDGER-709.2). */
function areGoogleWallets(
  [body, subtitle, title]: readonly ReadText[],
  region: string | null,
) {
  const [first, ...others] = body.amounts;
  return (
    first?.start === 0 &&
    others.length === 0 &&
    card.test(body.text.slice(first.end)) &&
    shopsIn(body, region).length === 0 &&
    !oneLine(subtitle.text) &&
    title.amounts.length === 0 &&
    letter.test(title.text)
  );
}

/** Whether a notification is in Google Wallet's form, whatever app it names (LEDGER-709.2). */
export const isGoogleWallets = (notification: NotificationTexts) => {
  const { regionCurrency } = notification;
  return areGoogleWallets(
    readTexts(notification, regionCurrency),
    regionCurrency,
  );
};

/** The shop, when `texts` are in Wallet's form or in Google Wallet's (LEDGER-709.2). */
function walletShop(
  texts: readonly ReadText[],
  region: string | null,
): ShopName | undefined {
  const [body, { text: subtitle }, { text: title }] = texts;
  if (areGoogleWallets(texts, region))
    return shopName(title, title.length, region);
  return body.amounts.length === 1 && !saysMore(body)
    ? (shopName(subtitle, subtitle.split(',', 1)[0].length, region) ??
        shopName(subtitle, subtitle.length, region))
    : undefined;
}

function readNotification(
  notification: PaymentNotification,
  regionNow: string | null,
): Said {
  const { id, arrivedAt, utcOffsetMinutes } = notification;
  const app = oneLine(notification.app);
  const region = notification.regionCurrency ?? regionNow;
  const said = { id, arrivedAt, utcOffsetMinutes, app };
  const texts = readTexts(notification, region);

  const wallet = walletShop(texts, region);
  if (wallet)
    return {
      ...said,
      amounts: different(texts[0].amounts),
      wallet,
      shops: [],
      text: null,
    };

  const shops = texts.flatMap((text) => shopsIn(text, region));
  const paidThere = shops.filter(({ alone }) => alone);
  return {
    ...said,
    amounts: different(
      paidThere.length > 0
        ? paidThere
        : texts.flatMap(({ amounts }) => amounts),
    ),
    shops,
    text: oneLine(texts.find(saysMore)?.text ?? null),
  };
}

/**
 * The payments that `notifications`, in any order, tell of, in the order in which they arrived
 * (LEDGER-714.2). `regionCurrency` is the currency of the phone's region now, for a notification
 * that was kept without one (LEDGER-708.1).
 */
export function notifiedPayments(
  notifications: readonly PaymentNotification[],
  regionCurrency: string | null,
): NotifiedPayment[] {
  const payments: { said: Said[]; amounts: NotificationAmount[] }[] = [];
  // The payments before this one are too old for the rest of the notifications.
  let near = 0;
  for (const said of notifications
    .map((notification) => readNotification(notification, regionCurrency))
    .sort((a, b) => a.arrivedAt - b.arrivedAt || (a.id < b.id ? -1 : 1))) {
    while (
      near < payments.length &&
      said.arrivedAt - payments[near].said[0].arrivedAt > NEAR
    )
      near += 1;
    const inCommon = (amounts: readonly NotificationAmount[]) =>
      amounts.filter((amount) =>
        said.amounts.some((other) => isSame(amount, other)),
      );
    const joined = payments
      .slice(near)
      .find(
        (payment) =>
          inCommon(payment.amounts).length > 0 &&
          payment.said.every(({ app }) => app !== said.app),
      );
    if (joined) {
      joined.said.push(said);
      joined.amounts = inCommon(joined.amounts);
    } else payments.push({ said: [said], amounts: said.amounts });
  }
  return payments.map(({ said, amounts }) => {
    const [first] = said;
    return {
      notificationIds: said.map(({ id }) => id),
      arrivedAt: first.arrivedAt,
      utcOffsetMinutes: first.utcOffsetMinutes,
      ...titleOf(said, amounts),
      amounts,
    };
  });
}

/** The title of a payment, that of one of its notifications (LEDGER-715.1), and its shop. */
function titleOf(
  said: readonly Said[],
  amounts: readonly NotificationAmount[],
): Pick<NotifiedPayment, 'title' | 'shop'> {
  const shopOfAmount = ({ shops }: Said) =>
    amounts.length === 1
      ? shops.find(({ amount }) => isSame(amount, amounts[0]))
      : undefined;
  const onlyShop = ({ shops }: Said) =>
    shops.every(({ name }) => name === shops[0].name) ? shops[0] : undefined;
  const from = said.find(shopOfAmount) ?? said.find(onlyShop) ?? said[0];
  const shop: ShopName | undefined =
    said.find(({ wallet }) => wallet)?.wallet ??
    shopOfAmount(from) ??
    onlyShop(from);
  return shop
    ? { title: shop.name, shop: shop.isPrivate ? null : shop.name }
    : { title: from.text ?? from.app, shop: null };
}
