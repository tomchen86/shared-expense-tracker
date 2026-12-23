import { TextDecoder } from 'node:util';
import { readInvoice } from '../../src';

// Reading a Taiwan e-invoice from its QR codes (LEDGER-595.1 to LEDGER-598.2). Every invoice here
// is made up, and the check digits of its tax numbers are wrong. A code that is not read stands
// beside one that is, in the same test: a reader that reads nothing passes neither.

const big5 = new TextDecoder('big5', { fatal: true });
/** What the phone's own system does for the package. */
function textOfBig5(bytes: Uint8Array) {
  try {
    return big5.decode(bytes);
  } catch {
    return null;
  }
}

const utf8Bytes = (text: string) => [...Buffer.from(text, 'utf8')];

/** Node writes no Big5: each character's two bytes, found by reading them all. */
const inBig5 = new Map<string, number[]>();
for (let first = 0xa4; first <= 0xf9; first += 1)
  for (let second = 0x40; second <= 0xfe; second += 1) {
    const character = textOfBig5(Uint8Array.of(first, second));
    if (character?.length === 1) inBig5.set(character, [first, second]);
  }
const big5Bytes = (text: string) =>
  [...text].flatMap((character) =>
    character < '\u0080' ? [character.charCodeAt(0)] : inBig5.get(character)!,
  );

/** The 77 characters that a left code begins with. */
const head = ({
  number = 'ZZ10203040',
  date = '1151014',
  random = '4321',
  sales = '00000140',
  total = '00000150',
  buyer = '00000000',
  seller = '50607080',
  check = 'MADE+UP/MADE+UP/MADEUA==',
} = {}) => number + date + random + sales + total + buyer + seller + check;
type Head = NonNullable<Parameters<typeof head>[0]>;

const THREE = ['豆漿:2:35', '蛋餅:3:52', '咖啡:1:110'];

interface Invoice extends Head {
  lines?: readonly string[];
  /** How many items the codes say they hold, and how many the invoice has: all of them. */
  counts?: readonly [number | string, number | string];
  encoding?: string;
  /** The items as bytes, instead of `lines` in UTF-8. */
  body?: readonly number[];
  /** How many bytes of the items the left code holds: 15, up to the middle of the second name. */
  cut?: number;
}

/** An invoice's left code and its right one. */
function invoice({
  lines = THREE,
  counts = [lines.length, lines.length],
  encoding = '1',
  body = utf8Bytes(lines.join(':')),
  cut = 15,
  ...fields
}: Invoice = {}): [Uint8Array, Uint8Array] {
  const left = `${head(fields)}:**********:${counts.join(':')}:${encoding}:`;
  return [
    Uint8Array.from([...utf8Bytes(left), ...body.slice(0, cut)]),
    Uint8Array.from([...utf8Bytes('**'), ...body.slice(cut)]),
  ];
}

const code = (text: string) => Uint8Array.from(utf8Bytes(text));
const read = (...codes: Uint8Array[]) => readInvoice(codes, textOfBig5);

const [LEFT, RIGHT] = invoice();
const soyMilk = { name: '豆漿', amountMinor: 7000 };
const pancake = { name: '蛋餅', amountMinor: 15600 };
const coffee = { name: '咖啡', amountMinor: 11000 };
const READ = {
  totalMinor: 33600,
  date: '2026-10-14',
  items: [soyMilk, pancake, coffee],
  adjustments: [],
  differenceMinor: 0,
};
const NOTHING = { items: [], adjustments: [] };
/** The invoice, but none of its items. */
const NO_ITEMS = { totalMinor: 33600, date: '2026-10-14', ...NOTHING };

describe('the total and the date', () => {
  test('[LEDGER-595.1] reads them from the two codes of an invoice in either order, and nothing else', () => {
    expect(read(LEFT, RIGHT)).toEqual(READ);
    expect(read(RIGHT, LEFT)).toEqual(READ);
  });

  test.each([
    ['its left code alone', LEFT],
    ['its first 77 characters and a colon', code(`${head()}:`)],
    ['a left code with another text behind its colon', code(`${head()}:x:y`)],
  ])('[LEDGER-595.1] reads them from %s', (_, left) => {
    expect(read(left)).toEqual(NO_ITEMS);
  });

  test.each<[string, Head, object]>([
    ['no sales amount', { sales: '00000000' }, {}],
    [
      'a buyer’s number and no digits',
      { random: '    ', buyer: '20304050' },
      {},
    ],
    ['a total in small letters', { total: '0000015e' }, { totalMinor: 35000 }],
    ['a total in capitals', { total: '0000015E' }, { totalMinor: 35000 }],
    [
      'the sales amount as its total',
      { total: '00000140' },
      { totalMinor: 32000 },
    ],
    ['29 February 2024', { date: '1130229' }, { date: '2024-02-29' }],
    ['31 December 2026', { date: '1151231' }, { date: '2026-12-31' }],
    ['a date after today', { date: '1880101' }, { date: '2099-01-01' }],
  ])('[LEDGER-595.1] reads an invoice with %s', (_, fields, changed) => {
    expect(read(code(`${head(fields)}:`))).toEqual({ ...NO_ITEMS, ...changed });
  });

  test.each<[string, Uint8Array]>([
    ['its right code alone', RIGHT],
    ['a link', code('https://www.harbourdeli.example/ZZ10203040')],
    ['a payment’s code', code('TWQRP://158/01/V1?D1=33600')],
    ['nothing', code('')],
    ['a left code cut behind its total', code(head().slice(0, 41))],
    ['a left code cut before its colon', code(head())],
    ['a left code without its first letter', LEFT.slice(1)],
    ['another text before a left code', code(`1${head()}:`)],
    ['30 February', code(`${head({ date: '1150230' })}:`)],
    ['29 February 2025', code(`${head({ date: '1140229' })}:`)],
    ['a 13th month', code(`${head({ date: '1151301' })}:`)],
    ['a month 0', code(`${head({ date: '1150010' })}:`)],
    [
      'a total of 0',
      code(`${head({ sales: '00000000', total: '00000000' })}:`),
    ],
    ['a total below the sales amount', code(`${head({ total: '0000013F' })}:`)],
    ...(
      [
        ['small letters in its number', { number: 'zz10203040' }],
        ['a letter in its date', { date: '115101X' }],
        ['a letter in its random code', { random: '43X1' }],
        ['a sales amount that is no number', { sales: '0000014G' }],
        ['a total that is no number', { total: '0000150G' }],
        ['a letter in the buyer’s number', { buyer: '2030405X' }],
        ['a letter in the seller’s number', { seller: '5060708X' }],
        ['a check that is no Base64', { check: 'MADE-UP/MADE+UP/MADEUA==' }],
      ] as const
    ).map(
      ([what, field]) =>
        [what, code(`${head(field)}:`)] as [string, Uint8Array],
    ),
    [
      'a foreign seller',
      code(
        `${head({ sales: '00000000', total: '00000000' })}:**********:1:1:3:0000000000:000000A863:Plan:1:168.99`,
      ),
    ],
    [
      'a foreign seller with a total in the other place too',
      invoice({ encoding: '3' })[0],
    ],
  ])('[LEDGER-595.1] says that there is no invoice in %s', (_, other) => {
    expect(read(other)).toBeUndefined();
    // Nor does it stand in the way of one.
    if (other !== RIGHT) expect(read(other, LEFT, RIGHT)).toEqual(READ);
    else expect(read(LEFT, other)).toEqual(READ);
  });

  test('[LEDGER-595.1] says that there is no invoice without a code', () => {
    expect(read()).toBeUndefined();
    expect(read(LEFT, RIGHT)).toEqual(READ);
  });
});

describe('more than one invoice', () => {
  const [OTHER] = invoice({
    number: 'ZZ10203041',
    date: '1151020',
    sales: '00000000',
    total: '0000010E',
  });
  const OTHER_RIGHT = code('**紅茶:1:270');

  test.each<[string, Uint8Array[]]>([
    ['two left codes', [LEFT, OTHER]],
    ['two left codes in the other order', [OTHER, LEFT]],
    ['two left codes and a right one', [LEFT, RIGHT, OTHER]],
    [
      'two left codes with one total and one date',
      [LEFT, invoice({ number: 'ZZ10203041' })[0]],
    ],
    [
      'two left codes with one number',
      [LEFT, invoice({ total: '0000015E' })[0]],
    ],
    ['a left code and two right ones', [LEFT, RIGHT, OTHER_RIGHT]],
    ['two right codes and a left one', [OTHER_RIGHT, RIGHT, LEFT]],
  ])(
    '[LEDGER-596.1] reads nothing of %s, and does not take them for none',
    (_, codes) => {
      expect(read(...codes)).toEqual(NOTHING);
    },
  );

  test.each<[string, Uint8Array[]]>([
    ['both twice', [LEFT, RIGHT, LEFT, RIGHT]],
    ['one of them twice', [LEFT, LEFT, RIGHT]],
    ['the other twice', [RIGHT, LEFT, RIGHT]],
  ])('[LEDGER-596.1] counts the codes of one invoice once: %s', (_, codes) => {
    // Two photos give two copies of the same bytes.
    expect(read(...codes.map((each) => Uint8Array.from(each)))).toEqual(READ);
  });

  test('[LEDGER-596.1] says that there is no invoice in two right codes alone', () => {
    expect(read(RIGHT, OTHER_RIGHT)).toBeUndefined();
    expect(read(RIGHT, OTHER_RIGHT, LEFT)).toEqual(NOTHING);
  });
});

describe('the items', () => {
  const text = THREE.join(':');
  const base64 = [...Buffer.from(Buffer.from(text, 'utf8').toString('base64'))];

  test.each<[string, string, readonly number[], number]>([
    // In UTF-8 a character of a name is 3 bytes, in Big5 it is 2.
    ['UTF-8, cut between two items', '1', utf8Bytes(text), 11],
    ['UTF-8, cut in a name', '1', utf8Bytes(text), 15],
    ['UTF-8, cut in a character', '1', utf8Bytes(text), 14],
    ['UTF-8, cut in a price', '1', utf8Bytes(text), 22],
    ['UTF-8, all in the left code', '1', utf8Bytes(text), 99],
    ['UTF-8, all in the right code', '1', utf8Bytes(text), 0],
    ['Big5, cut between two items', '0', big5Bytes(text), 9],
    ['Big5, cut in a name', '0', big5Bytes(text), 12],
    ['Big5, cut in a character', '0', big5Bytes(text), 13],
    ['Big5, all in the left code', '0', big5Bytes(text), 99],
    ['Base64, cut between four characters', '2', base64, 16],
    ['Base64, cut anywhere', '2', base64, 17],
    ['Base64, all in the left code', '2', base64, 99],
  ])('[LEDGER-597.2] reads them in %s', (_, encoding, body, cut) => {
    expect(read(...invoice({ encoding, body, cut }))).toEqual(READ);
  });

  test.each<[string, Uint8Array[]]>([
    ['the right code was not read', [LEFT]],
    [
      'it was not read, and the left one ends inside the last price',
      [invoice({ cut: utf8Bytes(text).length - 1 })[0]],
    ],
    [
      'it was not read, and the left one ends behind the last price',
      [invoice({ cut: utf8Bytes(text).length })[0]],
    ],
    ['the codes hold fewer than the invoice', invoice({ counts: [3, 4] })],
    [
      'they hold fewer, and a note that looks like one stands behind the last',
      invoice({ counts: [3, 4], body: utf8Bytes(`${text}:歡迎再來:1:5`) }),
    ],
    ['fewer stand in the codes than they say', invoice({ counts: [4, 4] })],
    ['their number is no number', invoice({ counts: ['x', 'x'] })],
    [
      'a quantity has a unit',
      invoice({ lines: ['豆漿:2個:35', '蛋餅:3:52', '咖啡:1:110'] }),
    ],
    [
      'a unit price is missing',
      invoice({ lines: ['豆漿:2:35', '蛋餅:3:52', '咖啡:1:'] }),
    ],
    [
      'a unit price has a comma',
      invoice({ lines: ['豆漿:2:35', '蛋餅:3:52', '咖啡:1:1,052'] }),
    ],
    [
      'an amount is over the limit',
      invoice({ lines: ['豆漿:2:35', '蛋餅:3:52', '咖啡:1:99999999999'] }),
    ],
    [
      'an amount is over the limit only once it is rounded',
      invoice({ lines: ['豆漿:2:35', '蛋餅:3:52', '咖啡:1:9999999999.5'] }),
    ],
    [
      'an amount below 0 is over the limit',
      invoice({ lines: [...THREE, '折扣:-1:9999999999.5'] }),
    ],
    [
      'a name has a colon in it',
      invoice({ lines: ['豆漿:2:35', '蛋餅:起司:3:52', '咖啡:1:110'] }),
    ],
    ['the encoding is not known', invoice({ encoding: '7' })],
    ['it is no Base64', invoice({ encoding: '2' })],
  ])(
    '[LEDGER-597.2] gives none of them, and the total and the date all the same, when %s',
    (_, codes) => {
      expect(read(...codes)).toEqual(NO_ITEMS);
      expect(read(LEFT, RIGHT)).toEqual(READ);
    },
  );

  test.each<[string, Invoice]>([
    ['one of their numbers has a zero before it', { counts: ['3', '03'] }],
    ['their numbers have spaces', { counts: [' 3', '3 '] }],
    [
      'a quantity and a unit price have spaces, and spaces fill the right code up',
      { lines: ['豆漿: 2 : 35', '蛋餅:3:52', '咖啡:1:110      '] },
    ],
    [
      'spaces fill up a right code that holds none of them',
      { body: utf8Bytes(`${text}      `), cut: utf8Bytes(text).length },
    ],
    [
      'spaces fill the right code up behind the Base64 text',
      { encoding: '2', body: [...base64, ...utf8Bytes('      ')] },
    ],
  ])('[LEDGER-597.2] reads them when %s', (_, changed) => {
    expect(read(...invoice(changed))).toEqual(READ);
  });

  test.each<[string, string[], object[]]>([
    ['there is none', [], []],
    ['the only one is a gift', ['紙袋:1:0'], []],
    ['the only one comes to less than half a dollar', ['糖:0.1:4'], []],
    ['so does the only money off', ['折扣:0.1:-4'], []],
    [
      'the only one was taken back',
      ['豆漿:1:35', '豆漿退貨:-1:35', '折扣:1:-10'],
      [{ name: '折扣', amountMinor: -1000 }],
    ],
  ])(
    '[LEDGER-597.2] gives no difference without an item: %s',
    (_, lines, adjustments) => {
      expect(read(...invoice({ lines }))).toEqual({ ...NO_ITEMS, adjustments });
      expect(read(...invoice({ lines: ['咖啡:1:110', ...lines] }))).toEqual({
        ...NO_ITEMS,
        items: [coffee],
        adjustments,
        differenceMinor: 11000 - 33600 - (adjustments.length && 1000),
      });
    },
  );

  test('[LEDGER-597.2] gives a weight’s amount in whole dollars, and leaves out a gift and the note behind the last item', () => {
    const lines = [' 香蕉 :0.15:14.5', '紙袋:1:0', '咖啡:1:110'];
    const note = ':歡迎再來:1:5';
    expect(
      read(
        ...invoice({
          total: '00000070',
          sales: '00000000',
          counts: [3, 3],
          body: utf8Bytes(lines.join(':') + note),
        }),
      ),
    ).toEqual({
      totalMinor: 11200,
      date: '2026-10-14',
      // 0.15 of 14.50 is 2.175.
      items: [{ name: '香蕉', amountMinor: 200 }, coffee],
      adjustments: [],
      differenceMinor: 0,
    });
  });

  test.each<[string, string, string, number]>([
    // 898.495: by way of 898.50 it would come to 899.
    ['from the exact product, and once', '汽油', '30.05:29.9', 898],
    ['up from half a dollar', '香蕉', '0.5:25', 13],
    // In floating point 14.499999999999998.
    ['up from half a dollar, in whole numbers', '香蕉', '0.145:100', 15],
    ['also when only the unit price has a part', '咖啡', '3:12.5', 38],
  ])(
    '[LEDGER-597.2] rounds an amount to whole dollars %s',
    (_, name, numbers, dollars) => {
      const total = dollars.toString(16).padStart(8, '0');
      expect(
        read(
          ...invoice({
            sales: '00000000',
            total,
            lines: [name + ':' + numbers],
          }),
        ),
      ).toEqual({
        totalMinor: dollars * 100,
        date: '2026-10-14',
        items: [{ name, amountMinor: dollars * 100 }],
        adjustments: [],
        differenceMinor: 0,
      });
    },
  );

  test('[LEDGER-597.2] rounds each item by itself, and shows as the difference what that is off the total', () => {
    // 23.4 and 24.4 are 47.8, of which a shop may charge 48.
    const lines = ['香蕉:0.3:78', '芭樂:0.4:61'];
    expect(
      read(...invoice({ sales: '00000000', total: '00000030', lines })),
    ).toEqual({
      totalMinor: 4800,
      date: '2026-10-14',
      items: [
        { name: '香蕉', amountMinor: 2300 },
        { name: '芭樂', amountMinor: 2400 },
      ],
      adjustments: [],
      differenceMinor: -100,
    });
  });

  test.each<[string, string, (text: string) => number[], number[]]>([
    ['is no text in UTF-8', '1', utf8Bytes, [0xff]],
    ['is no text in Big5', '0', big5Bytes, [0xa4]],
    ['is empty', '1', utf8Bytes, []],
  ])(
    '[LEDGER-597.2] gives an item without its name when that %s',
    (_, encoding, bytesOf, name) => {
      const body = [
        ...bytesOf('豆漿:2:35:'),
        ...name,
        ...bytesOf(':3:52:咖啡:1:110'),
      ];
      expect(read(...invoice({ encoding, body }))).toEqual({
        ...READ,
        items: [soyMilk, { amountMinor: 15600 }, coffee],
      });
    },
  );

  test('[LEDGER-597.2] gives a name without the characters that cannot be stored', () => {
    expect(
      read(...invoice({ lines: ['\u0000豆漿\r:2:35', ...THREE.slice(1)] })),
    ).toEqual(READ);
  });
});

describe('money off', () => {
  const [soy, egg] = [
    (amountMinor: number) => ({ name: '豆漿', amountMinor }),
    (amountMinor: number) => ({ name: '蛋餅', amountMinor }),
  ];
  /** An invoice of these lines, with `total` dollars charged in the end. */
  const readOnly = (total: number, ...lines: string[]) =>
    read(
      ...invoice({
        lines,
        sales: '00000000',
        total: total.toString(16).padStart(8, '0'),
      }),
    );
  /** The same with these two items before the lines. */
  const readWith = (total: number, ...lines: string[]) =>
    readOnly(total, '豆漿:2:35', '蛋餅:1:55', ...lines);
  const charged = (
    total: number,
    items: object[],
    adjustments: object[] = [],
    differenceMinor = 0,
  ) => ({
    totalMinor: total * 100,
    date: '2026-10-14',
    items,
    adjustments,
    differenceMinor,
  });

  test.each<[string, number, string, object[]]>([
    ['off the item it names', 115, '豆漿折扣:1:-10', [soy(6000), egg(5500)]],
    [
      'with the minus sign at the quantity',
      90,
      '豆漿退貨:-1:35',
      [soy(3500), egg(5500)],
    ],
    [
      'on a line with only the item’s name',
      90,
      '豆漿:-1:35',
      [soy(3500), egg(5500)],
    ],
    ['for all of an item', 70, '蛋餅退貨:-1:55', [soy(7000)]],
  ])('[LEDGER-598.2] takes money off an item: %s', (_, total, line, items) => {
    expect(readWith(total, line)).toEqual(charged(total, items));
  });

  test.each([
    ['折扣:1:-10', { name: '折扣' }],
    ['會員優惠:-1:10', { name: '會員優惠' }],
    [':1:-10', {}],
  ])(
    '[LEDGER-598.2] gives %s, which names no item, as an adjustment and not as the last item’s',
    (line, name) => {
      expect(readWith(115, line)).toEqual(
        charged(115, [soy(7000), egg(5500)], [{ ...name, amountMinor: -1000 }]),
      );
    },
  );

  test.each<[string, number, string, object[], object[]]>([
    [
      'before it is taken off an item',
      122,
      '豆漿折扣:0.5:-5',
      [soy(6700), egg(5500)],
      [],
    ],
    [
      'as an adjustment',
      124,
      '折扣:0.5:-1',
      [soy(7000), egg(5500)],
      [{ name: '折扣', amountMinor: -100 }],
    ],
    ['to nothing at all', 125, '折扣:0.1:-4', [soy(7000), egg(5500)], []],
  ])(
    '[LEDGER-598.2] [LEDGER-597.2] rounds money off to whole dollars by its size, %s',
    (_, total, line, items, adjustments) => {
      expect(readWith(total, line)).toEqual(charged(total, items, adjustments));
    },
  );

  test('[LEDGER-598.2] takes several one after another, each by itself, in their order', () => {
    expect(
      readWith(
        97,
        '折扣:1:-10',
        '豆漿折扣:1:-10',
        '豆漿會員價:1:-5',
        '點數折抵:1:-3',
      ),
    ).toEqual(
      charged(
        97,
        [soy(5500), egg(5500)],
        [
          { name: '折扣', amountMinor: -1000 },
          { name: '點數折抵', amountMinor: -300 },
        ],
      ),
    );
  });

  test.each<[string, number, string[], object[], object]>([
    [
      'than it cost',
      65,
      ['蛋餅折扣:1:-60'],
      [soy(7000), egg(5500)],
      { name: '蛋餅折扣', amountMinor: -6000 },
    ],
    [
      'than is left of it',
      65,
      ['蛋餅折扣:1:-30', '蛋餅會員價:1:-30'],
      [soy(7000), egg(2500)],
      { name: '蛋餅會員價', amountMinor: -3000 },
    ],
    [
      'than the later of two with the name cost, though the earlier cost more',
      95,
      ['豆漿:1:30', '豆漿折扣:1:-60'],
      [soy(7000), egg(5500), soy(3000)],
      { name: '豆漿折扣', amountMinor: -6000 },
    ],
  ])(
    '[LEDGER-598.2] gives money off as an adjustment when it is more %s',
    (_, total, lines, items, adjustment) => {
      expect(readWith(total, ...lines)).toEqual(
        charged(total, items, [adjustment]),
      );
    },
  );

  test('[LEDGER-598.2] takes it off the later of two items with the name', () => {
    expect(readWith(145, '豆漿:1:30', '豆漿折扣:1:-10')).toEqual(
      charged(145, [soy(7000), egg(5500), soy(2000)]),
    );
  });

  test('[LEDGER-598.2] takes it off an item whose name has spaces around it in the code', () => {
    expect(readWith(140, ' 紅茶 :1:25', '紅茶折扣:1:-10')).toEqual(
      charged(140, [soy(7000), egg(5500), { name: '紅茶', amountMinor: 1500 }]),
    );
  });

  test.each<[string, number, string[], object[], string]>([
    ['names two items', 115, ['豆漿蛋餅折扣:1:-10'], [], '豆漿蛋餅折扣'],
    [
      'names one whose name holds another’s',
      140,
      ['冰豆漿:1:25', '冰豆漿折扣:1:-10'],
      [{ name: '冰豆漿', amountMinor: 2500 }],
      '冰豆漿折扣',
    ],
    [
      'names one that stands behind it',
      140,
      ['紅茶折扣:1:-10', '紅茶:1:25'],
      [{ name: '紅茶', amountMinor: 2500 }],
      '紅茶折扣',
    ],
    [
      'stands behind an item without a name',
      140,
      [':1:25', '折扣:1:-10'],
      [{ amountMinor: 2500 }],
      '折扣',
    ],
  ])(
    '[LEDGER-598.2] gives money off as an adjustment when its line %s',
    (_, total, lines, more, name) => {
      expect(readWith(total, ...lines)).toEqual(
        charged(
          total,
          [soy(7000), egg(5500), ...more],
          [{ name, amountMinor: -1000 }],
        ),
      );
    },
  );

  const milkTea = [{ name: '奶茶', amountMinor: 4000 }];
  test.each<[string, number, string[], object[]]>([
    [
      'that was free, and whose name the line holds too',
      40,
      ['茶:1:0', '奶茶:1:50', '奶茶折扣:1:-10'],
      milkTea,
    ],
    [
      'that came to less than half a dollar',
      40,
      ['茶:0.1:4', '奶茶:1:50', '奶茶折扣:1:-10'],
      milkTea,
    ],
    [
      'that was taken back, and whose name the line holds too',
      40,
      ['茶:1:20', '奶茶:1:50', '茶退貨:-1:20', '奶茶折扣:1:-10'],
      milkTea,
    ],
    [
      'that was free, and is the later one of the name',
      25,
      ['豆漿:1:35', '豆漿:1:0', '豆漿折扣:1:-10'],
      [soy(2500)],
    ],
  ])(
    '[LEDGER-598.2] takes money off an item as if there were no other %s',
    (_, total, lines, items) => {
      expect(readOnly(total, ...lines)).toEqual(charged(total, items));
    },
  );

  test('[LEDGER-598.2] gives neither an item nor an adjustment when both of two with one name were taken back', () => {
    const bought = ['豆漿:1:35', '豆漿:1:35'];
    const back = ['豆漿退貨:-1:35', '豆漿退貨:-1:35'];
    expect(readOnly(10, ...bought, ...back)).toEqual({
      totalMinor: 1000,
      date: '2026-10-14',
      ...NOTHING,
    });
    expect(readOnly(35, ...bought, back[0])).toEqual(charged(35, [soy(3500)]));
  });

  test('[LEDGER-598.2] shows money off that the codes leave out only as the difference', () => {
    expect(readWith(115)).toEqual(
      charged(115, [soy(7000), egg(5500)], [], 1000),
    );
  });
});
