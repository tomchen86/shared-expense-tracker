// What the words of a receipt's row say it is: a total, a payment, a charge and so on
// (LEDGER-501.1, 504.1, 505.1, 507.1, 512.1, 514.1, 515.1 and 540.1). What the amount beside the
// words and the place of the row change is judged where the rows are put together.
import { currencyCodes } from './money';

const CODES: ReadonlySet<string> = new Set(currencyCodes());

/** Whether a word is a currency's code. */
export const isCurrencyCode = (word: string) => CODES.has(word);

/**
 * A text's words in small letters with a space before and after each one, so that a phrase in it
 * is found whole. Of the marks only `%` is kept.
 */
export function plain(text: string): string {
  const words = text
    .toLowerCase()
    .replace(/['\u2019]/g, '')
    .replace(
      /[\s!-$&-/:-@[-`{-~\u00a1-\u00bf\u0e3f\u2010-\u203e\u20a0-\u20cf]+/g,
      ' ',
    )
    .trim();
  return words && ` ${words} `;
}

/** Phrases, to find them in what `plain` gives. */
export const phrases = (list: string) =>
  list.split('|').map((phrase) => ` ${phrase} `);
export const says = (words: string, list: readonly string[]) =>
  list.some((phrase) => words.includes(phrase));
const saysOnly = (words: string, list: readonly string[]) =>
  list.includes(words);

const TOTAL = phrases(
  'total|grand total|order total|total due|total amount|total to pay|total payable|amount due|amount payable|balance due|to pay',
);
/** Those that say what is to be paid, which an old balance is a part of. */
const DUE = / (?:due|pay|payable) $/;
const SUBTOTAL = phrases('subtotal|sub total');
const CARDS = phrases('visa|mastercard|amex');
const PAYMENT = [...CARDS, ...phrases('eftpos|eft')];
const PURCHASE = phrases('purchase');
const ONLY_PAYMENT = phrases(
  'card|credit card|debit card|card payment|total paid|amount paid',
);
const CASH = phrases('cash|cash tendered|cash given|cash received');
const CHANGE = phrases(
  'change|change due|change given|cash change|your change',
);

const GIFT = phrases(
  'gift card|gift cards|giftcard|giftcards|egift|gift certificate|gift certificates|gift voucher|gift vouchers|store credit|account credit|credit note',
);
const PAID = phrases('redeemed|prepayment|prepayments|payment|payments|paid');
const PAID_ALONE = phrases('paid|payment|payments');
const CASH_OUT = phrases(
  'cash out|cashout|cash back|cashback|cash advance|withdrawal|withdrawals',
);
const OLD_BALANCE = phrases(
  'previous balance|prior balance|opening balance|last balance|outstanding balance|balance forward|brought forward|b f|arrears|overdue|past due',
);
const DEPOSIT = phrases('deposit|deposits|prepaid');
const COUPON = phrases('voucher|vouchers|coupon|coupons');
/** Every phrase of LEDGER-540.1, the longest first, so that no other takes one apart. */
const PARTS = [
  ...GIFT,
  ...PAID,
  ...CASH_OUT,
  ...OLD_BALANCE,
  ...DEPOSIT,
  ...COUPON,
].sort((a, b) => b.length - a.length);
/** Alone and without an amount these say nothing. */
const NO_PART_ALONE = [...PAID_ALONE, ...COUPON, ' prepaid '];

const CHARGE = phrases(
  'gratuity|surcharge|surcharges|service charge|service charges|rounding',
);
const CHARGE_BELOW = phrases(
  'fee|fees|tip|tips|loading|loadings|donation|donations',
);
const ONLY_TIP = /^ (?:[\d ]+% )?tips?(?: [\d ]+%)? $/;
const TIP = phrases('tip|tips');
/** A row about one of these is no payment, whatever card it names. */
const NO_PAYMENT = [
  ...CHARGE,
  ...CHARGE_BELOW,
  ...GIFT,
  ...CASH_OUT,
  ...OLD_BALANCE,
  ...phrases('balance|points|refund|refunds'),
];

const TAX = phrases('tax|taxes|gst|vat|hst|pst|qst');
/** The title of a receipt, which is none for its tax. */
const TITLE = / tax (?:invoice|receipt)(?= )/g;
const INCLUDED = phrases(
  'included|includes|include|including|inclusive|incl|inc',
);
/** That an amount includes its tax, as the label of a total or of a charge may say. */
const WITH_TAX = / [i1l]nc(?:[l1]|[l1]ud[i1l]ng)? (?:gst|vat|tax)(?= )/;
const PERCENTAGE = /(?: \d+)+ ?%(?= )/;

const OFF_LAST_ITEM = phrases('discount|deal|special|promo|promotion|void');
const OFF_NO_ITEM = phrases('staff|member|members');
const INFORMATION = phrases(
  'saved|savings|you save|total saving|reduced by|points',
);
const FIGURE = phrases('amount|sale');
const NO_ITEM = [
  ...FIGURE,
  ...phrases('void|declined|time|tax invoice|tax receipt'),
];
const DECLINED = phrases(
  'declined|cancelled|canceled|void|voided|reversal|reversed',
);
const REFUND = phrases('refund|refund total|total refund');
/** What stands beside `Refund` in the heading of a receipt for one, besides a kind of payment. */
const REFUND_PAPER = phrases(
  'refund|receipt|docket|slip|invoice|order|transaction|type|status|approved|issued|processed|completed|successful|customer|merchant|store|copy|sale|sales|amount|cash|return|payment|card|credit|debit',
);

const HEADINGS = phrases(
  'item|items|description|product|qty|quantity|price|unit|each|amount|total|gst|tax',
);
/** Those of them that head a column alone too. */
const HEADING_ALONE = HEADINGS.slice(0, 7);

const COUNTS = [
  /^ \d+ [i1l]tems?(?: (?:sold|purchased|in total))? $/,
  /^ (?:total )?(?:number|no|qty|quantity|count) of [i1l]tems?(?: (?:sold|purchased))?(?: \d+)? $/,
  /^ total [i1l]tems(?: (?:sold|purchased))?(?: \d+)? $/,
  /^ [i1l]tems(?: (?:sold|purchased))? \d+ $/,
  /^ [i1l]tem count(?: \d+)? $/,
];

const LABELS: ReadonlySet<string> = new Set([
  ...PAYMENT,
  ...PURCHASE,
  ...ONLY_PAYMENT,
  ...NO_PAYMENT,
  ...CASH,
  ...CHANGE,
  ...PARTS,
  ...TAX,
  ...INCLUDED,
  ...OFF_LAST_ITEM,
  ...OFF_NO_ITEM,
  ...INFORMATION,
  ...NO_ITEM,
  ...DECLINED,
  ...REFUND,
  ...phrases('refunded|suggested|pre'),
]);
/** The first word of each of them: a row with none of these, as most items, says nothing. */
const FIRST_WORDS: ReadonlySet<string> = new Set(
  [...LABELS].map((phrase) => phrase.trim().split(' ')[0]),
);

/** Whether a text's words are one of these phrases alone: the label of an amount, but no total. */
export const isLabel = (words: string) => LABELS.has(words);

/** What a row's words say. */
export interface Label {
  /** A total or a subtotal, whatever its currency. */
  total?: boolean;
  /** A total of what is to be paid, such as `Amount Due`. */
  due?: boolean;
  subtotal?: boolean;
  /** The code of a currency behind the label of a total, a payment or cash. */
  code?: string;
  /** How many items there are. */
  count?: boolean;
  /** The headings of the columns. */
  heading?: boolean;
  payment?: boolean;
  /** Something about a payment that is none, such as a fee or a balance. */
  noPayment?: boolean;
  /** The kind of card, when it is one of three. */
  card?: string;
  cash?: boolean;
  change?: boolean;
  /** A gift card, a store credit, or that something was paid. */
  part?: boolean;
  /** The balance of a gift card or a store credit. */
  partBalance?: boolean;
  cashOut?: boolean;
  oldBalance?: boolean;
  deposit?: boolean;
  /** Only that, or `Less` before it. */
  onlyDeposit?: boolean;
  coupon?: boolean;
  /** Only such words, as in `Less Paid`, so that it is a part without an amount too. */
  onlyPart?: boolean;
  /** Only `Paid` or `Payment`, which may be a payment printed again. */
  paidAlone?: boolean;
  /** A charge wherever it stands. */
  charge?: boolean;
  /** A charge only where the items have ended. */
  chargeBelow?: boolean;
  /**
   * Only one or two words, as the label of a charge has and a sentence about it has not
   * (LEDGER-505.1).
   */
  short?: boolean;
  rounding?: boolean;
  /** Something that need not lead to a later amount (LEDGER-505.1). */
  loose?: boolean;
  /** That it says one, such as `Surcharge 1.5%`. */
  percentage?: boolean;
  tax?: boolean;
  /** That the prices include it. */
  included?: boolean;
  discount?: boolean;
  /** Money off the item above. */
  offLastItem?: boolean;
  /** Money off for a person or by a percentage, so for no item. */
  offNoItem?: boolean;
  /** What was saved, what a price was reduced by, or points. */
  information?: boolean;
  /** Only a word that no item has for a name, such as `Void`. */
  noItem?: boolean;
  /** Only `Amount` or `Sale`, which may be any amount's label. */
  figure?: boolean;
  declined?: boolean;
  /** `Refund` or `Refunded`, among other words or alone. */
  refund?: boolean;
  /** Only `Refund`, or that and `Total`. */
  onlyRefund?: boolean;
  startsWithRefund?: boolean;
  /** The heading of a refund, when the row has no amount: `Refund Receipt No. 1042`. */
  refundHeading?: boolean;
}

/** `0` read for `O`, and `1`, `I` and `l` for each other (LEDGER-519.1). */
const alike = (words: string) => words.replace(/0/g, 'o').replace(/[1i]/g, 'l');

/** The code of a currency that ends the words, behind another word. */
function lastCode(words: string): string | undefined {
  const [, code] = /\S ([a-z]{3}) $/.exec(words) ?? [];
  return code && isCurrencyCode(code.toUpperCase())
    ? code.toUpperCase()
    : undefined;
}

const withoutLast = (words: string, code: string | undefined) =>
  code ? words.slice(0, -code.length - 1) : words;

/** A weight or a measure. */
export const UNIT =
  'kgs?|gms?|g|grams?|mg|l|lt|ltrs?|litres?|liters?|ml|cl|oz|lbs?|m|mm|cm|km';
const NUMBERS_BEHIND = new RegExp(
  `(?: (?=\\S*\\d)(?!\\S*[a-z]{3})(?!\\d+(?:${UNIT}|[a-z]{2}\\d+) )[^\\s%]+)+ $`,
);
/**
 * The words without the numbers behind them, such as an amount that was not read whole. `Total 400g`
 * and `Total 2in1` are products.
 */
const withoutNumbers = (words: string) => words.replace(NUMBERS_BEHIND, ' ');

/** The label of a total or a subtotal, with what it may say besides (LEDGER-504.1). */
function totalOf(words: string): Label | undefined {
  const short = words
    .replace(/ (?:f[o0]r )?\d+ [i1l]tems?(?= )/, '')
    .replace(WITH_TAX, '');
  const code = lastCode(short);
  const label = alike(withoutLast(short, code))
    // The count of items may stand before a subtotal, without a word for it.
    .replace(/^ [\dol]+(?= sub ?total $)/, '');
  if (saysOnly(label, TOTAL))
    return { total: true, due: DUE.test(label), code };
  if (saysOnly(label, SUBTOTAL)) return { subtotal: true, code };
  return undefined;
}

/** Whether the words are the heading of a refund (LEDGER-501.1). */
const isRefundHeading = (words: string) =>
  words.includes(' refund ') &&
  words
    .replace(' tax invoice ', ' invoice ')
    .replace(/ (?:no|id) $/, ' ')
    .trim()
    .split(' ')
    .every((word) => {
      const phrase = ` ${word} `;
      return [REFUND_PAPER, PAYMENT, PURCHASE].some((list) =>
        list.includes(phrase),
      );
    });

/** What `words`, as `plain` gives them, say. */
export function labelOf(words: string): Label {
  if (!words) return {};
  const said = withoutNumbers(words);
  const total = totalOf(words) ?? totalOf(said);
  if (total) return total;
  if (COUNTS.some((form) => form.test(words))) return { count: true };
  const each = words.trim().split(' ');
  const heading =
    saysOnly(words, HEADING_ALONE) ||
    (each.length > 1 && each.every((word) => HEADINGS.includes(` ${word} `)));
  if (!each.some((word) => FIRST_WORDS.has(word) || word.startsWith('preauth')))
    return { heading };

  const code = lastCode(said);
  const alone = withoutLast(said, code);
  // `Purchase Savings` is an account and `Saved Card` a card, but both say that this is a payment.
  const isSaved = says(
    said.replace(/ (?:purchase savings|saved card)(?= )/g, ''),
    INFORMATION,
  );
  const noPayment = says(said, NO_PAYMENT);
  const payment =
    !noPayment &&
    (says(said, PAYMENT) ||
      (says(said, PURCHASE) && !isSaved) ||
      saysOnly(alone, ONLY_PAYMENT));
  const cash = saysOnly(alone, CASH);
  const gift = says(said, GIFT);
  const less = said.replace(/^ less(?= )/, '');
  const parts = PARTS.filter((phrase) => said.includes(phrase));
  const others = parts
    .reduce((rest, phrase) => rest.split(phrase).join('  '), said)
    .replace(/ (?:less|already|balance|cards?)(?= )/g, '');
  const charge = says(said, CHARGE) || ONLY_TIP.test(said);
  const chargeBelow = says(said, CHARGE_BELOW);
  // A charge that includes its tax is charged all the same.
  const included = says(
    charge || chargeBelow ? said.replace(WITH_TAX, '') : said,
    INCLUDED,
  );
  const rounding = says(said, [' rounding ']);
  const percentage = PERCENTAGE.test(words);
  return {
    code: payment || cash ? code : undefined,
    heading,
    payment,
    noPayment,
    card: CARDS.find((card) => said.includes(card)),
    cash,
    change: saysOnly(alone, CHANGE),
    part: gift || says(said, PAID),
    partBalance: gift && said.includes(' balance '),
    cashOut: says(said, CASH_OUT),
    oldBalance: says(said, OLD_BALANCE),
    deposit: says(said, DEPOSIT),
    onlyDeposit: saysOnly(less, DEPOSIT),
    coupon: says(said, COUPON),
    onlyPart:
      !payment &&
      !others.trim() &&
      parts.length > 0 &&
      !saysOnly(said, NO_PART_ALONE),
    paidAlone:
      parts.length > 0 && parts.every((one) => PAID_ALONE.includes(one)),
    charge,
    chargeBelow,
    short:
      said
        .replace(WITH_TAX, '')
        .replace(PERCENTAGE, '')
        .replace(/ (?:credit|debit)(?= card )/, '')
        .trim()
        .split(' ').length < 3,
    rounding,
    loose:
      rounding ||
      included ||
      said.startsWith(' total ') ||
      said.includes(' suggested ') ||
      (percentage && says(words, TIP)),
    percentage,
    tax: says(said.replace(TITLE, ''), TAX),
    included,
    discount: said.includes(' discount '),
    offLastItem: says(said, OFF_LAST_ITEM),
    offNoItem: percentage || says(said, OFF_NO_ITEM),
    information: says(said, INFORMATION),
    noItem: saysOnly(said, NO_ITEM),
    figure: saysOnly(said, FIGURE),
    declined: says(said, DECLINED) || / pre ?auth/.test(said),
    refund: says(said, [' refund ', ' refunded ']),
    onlyRefund: saysOnly(said, REFUND),
    startsWithRefund: said.startsWith(' refund '),
    refundHeading: isRefundHeading(said),
  };
}
