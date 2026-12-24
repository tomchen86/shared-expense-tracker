// The address that a receipt prints, and whether a store's address is that one (LEDGER-662.1).
import type { ReceiptLine } from './receipt';
import { plain } from './receipt-labels';
import { layOut } from './receipt-layout';

/** The words that end a street's name, each in short and in full. */
const STREET_ENDS = [
  'st street',
  'rd road',
  'ave av avenue',
  'dr drive',
  'ln lane',
  'hwy highway',
  'blvd boulevard',
  'pde parade',
  'tce terrace',
  'pl place',
  'ct court',
  'cres crescent',
  'cct circuit',
  'sq square',
  'way',
].map((words) => words.split(' '));

/**
 * A house number, or a range of them, with its street: `12 Quay St`, `5/12-14 St Kilda Rd`,
 * `300 W 34th St`. The street goes to the first word that ends one, with a word before it.
 */
const STREET = new RegExp(
  '\\b(?:\\d+[a-z]?/)?(\\d+[a-z]?)(?:[-\\u2013](\\d+[a-z]?))?[\\s.,]+' +
    "((?:(?:\\p{L}[\\p{L}'\\u2019-]*|\\d+(?:st|nd|rd|th))[\\s.,]+){1,4}?)" +
    `(${STREET_ENDS.flat().join('|')})\\b`,
  'u',
);

/** The first house number with a street in `text`, whose letters are then all small. */
export const streetIn = (text: string) => STREET.exec(text.toLowerCase());

/** `Section 5` or `Lane 12`: the numbers beside it are no house's on a street. */
const SECTION = /\b(?:section|sec|lane|alley)[\s.,]+\d/i;

export const AUSTRALIAN_STATES = 'NSW|VIC|QLD|SA|WA|TAS|ACT|NT';
const AUSTRALIAN = new RegExp(
  `\\b(?:${AUSTRALIAN_STATES})[\\s.,]+(\\d{4})\\b`,
  'i',
);
/** Behind a state's letters in capitals: `in 46201` may be anything. */
const AMERICAN =
  /\b(?:A[KLRZ]|C[AOT]|D[CE]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY])[\s.,]+(\d{5})\b/;

const postcodeIn = (text: string) =>
  (AUSTRALIAN.exec(text) ?? AMERICAN.exec(text))?.[1];

/** The house that `text` names first: both ends of its numbers, and its street. */
function houseIn(text: string) {
  const found = SECTION.test(text) ? null : streetIn(text);
  if (!found) return undefined;
  const [, from, to = from, words, end] = found;
  const [short] = STREET_ENDS.find((ends) => ends.includes(end))!;
  return { numbers: [from, to], street: plain(words) + short };
}

/**
 * The first house in these rows, with the postcode on its row or on the next one; without a house,
 * the first postcode.
 */
function placeIn(rows: readonly string[]) {
  const houses = rows.map(houseIn);
  const at = houses.findIndex(Boolean);
  const near = at < 0 ? rows : rows.slice(at, at + 2);
  return { house: houses[at], postcode: near.map(postcodeIn).find(Boolean) };
}

type Pages = readonly (readonly ReceiptLine[])[];

/** What each receipt prints, as its pages are laid out only once for all the addresses. */
const read = new WeakMap<Pages, ReturnType<typeof placeIn>>();

function placeOn(pages: Pages) {
  let place = read.get(pages);
  if (!place) {
    // Where the rows are does not hang on the currency.
    const rows = pages.flatMap((lines) => layOut(lines, '').rows);
    place = placeIn(
      rows.map((row) => row.lines.map(({ text }) => text).join(' ')),
    );
    read.set(pages, place);
  }
  return place;
}

/**
 * Whether a store's address is the one that a receipt prints, or another, from the receipt's text
 * page by page; undefined when the two do not say (LEDGER-662.1).
 */
export function compareReceiptAddress(
  pages: Pages,
  address: string,
): 'same' | 'another' | undefined {
  const [printed, stored] = [placeOn(pages), placeIn([address])];
  const isSameHouse =
    printed.house && stored.house
      ? printed.house.street === stored.house.street &&
        printed.house.numbers.some((one) => stored.house!.numbers.includes(one))
      : undefined;
  if (
    isSameHouse === false ||
    (printed.postcode &&
      stored.postcode &&
      printed.postcode !== stored.postcode)
  )
    return 'another';
  return isSameHouse ? 'same' : undefined;
}
