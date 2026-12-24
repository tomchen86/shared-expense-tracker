import type { StandInCode } from './receipt-scanner-stand-in';

// The two QR codes of Taiwan e-invoices for the tests of a scan (LEDGER-599.1 to LEDGER-602.1).
// Every invoice is made up, and the check digits of its tax numbers are wrong. What a code says is
// tested in packages/domain/tests/acceptance/ledger-invoice.test.ts.

/** What of an invoice no screen, log or error may hold: number, random code, tax numbers, check. */
export const PRIVATE = [
  'ZZ10203040',
  '4321',
  '20304050',
  '50607080',
  'MADE+UP/MADE+UP/MADEUA==',
];

export const bytesOf = (text: string) =>
  Uint8Array.from(Buffer.from(text, 'utf8'));

// Side by side in the middle of a page 1000 wide and 1250 high, each 200 wide and high.
const AT_THE_LEFT = { x: 0.2, y: 0.4, width: 0.2, height: 0.16 };
const AT_THE_RIGHT = { ...AT_THE_LEFT, x: 0.6 };

/**
 * The left code of an invoice and its right one, on a page: those of LEDGER-595.1's invoice unless
 * given, but with a buyer's number, so that a test can look for it (`PRIVATE`), and without a sales
 * amount, so that any total can be given. A scan gives neither.
 */
export function invoiceCodes({
  number = 'ZZ10203040',
  date = '1151014',
  total = '00000150',
  buyer = '20304050',
  right = '**餅:3:52:咖啡:1:110',
} = {}): [StandInCode, StandInCode] {
  return [
    {
      place: AT_THE_LEFT,
      bytes: bytesOf(
        `${number}${date}432100000000${total}${buyer}50607080MADE+UP/MADE+UP/MADEUA==:**********:3:3:1:豆漿:2:35:蛋`,
      ),
    },
    { place: AT_THE_RIGHT, bytes: bytesOf(right) },
  ];
}

/** The same invoice with its names in Big5. */
export function invoiceCodesInBig5(): [StandInCode, StandInCode] {
  const [left, right] = invoiceCodes();
  const inBig5 = {
    豆漿: [0xa8, 0xa7, 0xbc, 0xdf],
    蛋: [0xb3, 0x4a],
    餅: [0xbb, 0xe6],
    咖啡: [0xa9, 0x40, 0xb0, 0xd8],
  };
  const changed = ({ bytes, place }: StandInCode): StandInCode => ({
    place,
    bytes: Uint8Array.from(
      Buffer.from(bytes)
        .toString('utf8')
        .replace(':3:3:1:', ':3:3:0:')
        .split(/(豆漿|蛋|餅|咖啡)/)
        .flatMap((text) => [
          ...(inBig5[text as keyof typeof inBig5] ?? Buffer.from(text)),
        ]),
    ),
  });
  return [changed(left), changed(right)];
}

/** What the domain package reads of it. */
export const INVOICE_READ = {
  totalMinor: 33600,
  date: '2026-10-14',
  items: [
    { name: '豆漿', amountMinor: 7000 },
    { name: '蛋餅', amountMinor: 15600 },
    { name: '咖啡', amountMinor: 11000 },
  ],
  adjustments: [],
  differenceMinor: 0,
};
