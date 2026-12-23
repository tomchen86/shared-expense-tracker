// The store of a receipt: a name that it prints twice (LEDGER-511.1).
import { datesIn } from './receipt-dates';
import { isLabel, labelOf, phrases, plain, says } from './receipt-labels';
import type { Sum } from './receipt-sum';
import { isTime } from './receipt-text';

/** What a line about the receipt or the visit says. */
const VISIT = phrases(
  'invoice|receipt|duplicate|reprint|welcome|thank you|thanks|order|table|served by|dine in|eat in|take away|takeaway|take out|takeout|pick up|pickup|approved|declined|no signature required|prices include gst|abn',
);
const OPEN = / open (?:\d|daily|every|from|till|until|late)/;
/** Labels of an amount alone that no other requirement names. */
const LABELS = phrases(
  'sales|delivery|balance|you saved|debit|credit|phone|tel|gst summary',
);

/** `12 Quay St` and all behind it, from the number of the house on. */
const STREET =
  /\b\d+[a-z]?(?:[-/]\d+[a-z]?)?,? (?:[a-z][a-z'\u2019-]* ){1,4}(?:st|street|rd|road|ave?|avenue|dr|drive|ln|lane|hwy|highway|blvd|boulevard|pde|parade|tce|terrace|pl|place|ct|court|cres|crescent|cct|circuit|sq|square|way)\b.*/i;
/** A town with its state and its postcode, such as `Northcote VIC 3070`. */
const TOWN =
  /^(.*)\b(?:(?:NSW|VIC|QLD|SA|WA|TAS|ACT|NT) \d{4}|[A-Z]{2} \d{5})\b/i;
/** A web address, or the part of an email address behind its `@`. */
const HOST = /(?:^|[\s@/])((?:[a-z\d-]+\.)+[a-z]{2,})(?![a-z\d.])/gi;

/** The places that an address in `text` names. */
const placesIn = (text: string) =>
  [STREET.exec(text)?.[0], TOWN.exec(text)?.[1]].flatMap((place) =>
    place === undefined ? [] : [plain(place)],
  );

/** The names in the web and email addresses in `text`, without their dots and hyphens. */
const hostsIn = (text: string) =>
  text.includes('.')
    ? [...text.matchAll(HOST)].flatMap(([, host]) =>
        host.toLowerCase().replace(/-/g, '').split('.').slice(0, -1),
      )
    : [];

/** Whether a line could be the name of a store at all. */
function canName(text: string, words: string): boolean {
  // `Operator 5`, `Staff: Ana`, a price, or a phone number with words around it.
  if (/\d\W*$|:|\d[.,]\d\d(?!\d)|(?:\d\D*){8}/.test(text)) return false;
  if (
    says(words, VISIT) ||
    OPEN.test(words) ||
    words.endsWith(' copy ') ||
    LABELS.includes(words) ||
    isLabel(words)
  )
    return false;
  const label = labelOf(words);
  return !(
    label.heading ||
    label.total ||
    label.subtotal ||
    label.count ||
    label.payment ||
    isTime(text) ||
    datesIn(text).length ||
    placesIn(text).length ||
    hostsIn(text).length
  );
}

/**
 * The first line above the items, or above the total when there are none, that is printed again
 * outside them, or that the name in a web or an email address there spells.
 */
export function storeOf({
  rows,
  roles,
  first,
  end,
  items,
}: Sum): string | undefined {
  const top =
    first < 0
      ? roles.findIndex((role) => role === 'total' || role === 'payment')
      : Math.min(first, items[0]?.at ?? first);
  const names = rows
    .slice(0, Math.max(top, 0))
    .filter(
      ({ lines, hasCard }) =>
        !hasCard && !lines.some(({ amounts }) => amounts.length),
    )
    .flatMap(({ lines }) => lines)
    .map((line) => ({ line, words: plain(line.text) }))
    .filter(({ line, words }) => words && canName(line.text, words));
  if (!names.length) return undefined;

  const others = rows
    .filter((_, at) => at < top || at >= end)
    .flatMap(({ lines }) => lines)
    .map((line) => ({ line, words: plain(line.text) }));
  const places = others.flatMap(({ line }) => placesIn(line.text));
  const spelled = new Set(others.flatMap(({ line }) => hostsIn(line.text)));
  return names.find(
    ({ line, words }) =>
      !places.some((place) => place.includes(words)) &&
      (spelled.has(words.replace(/ /g, '')) ||
        others.some(
          (other) =>
            other.line !== line &&
            other.words.startsWith(words) &&
            !placesIn(other.line.text).length,
        )),
  )?.line.text;
}
