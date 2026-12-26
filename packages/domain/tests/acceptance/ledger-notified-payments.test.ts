import {
  currencyDecimals,
  hasNotificationAmount,
  notificationAmounts,
  notifiedPayments,
  type NotificationAmount,
  type PaymentNotification,
} from '@shared-expense/domain';

// What the app reads out of the notifications that it kept: how much, in which currency, where,
// and which of them tell of one payment. Every notification, card and shop here is made up.

const NO_EXPENSE = 'no expense can hold it';

/** `amount` as `4.50 AUD`, with the decimals of its currency. */
const written = ({ amountMinor, currency }: NotificationAmount) => {
  const decimals = currencyDecimals(currency)!;
  return `${(amountMinor / 10 ** decimals).toFixed(decimals)} ${currency}`;
};

const amountsIn = (text: string, region: string | null = 'AUD') =>
  notificationAmounts(text, region).map((amount) =>
    amount === null ? NO_EXPENSE : written(amount),
  );

/** Each of `expected`'s texts with the amounts read from it, to be compared with `expected`. */
const read = (expected: Record<string, unknown>, region?: string | null) =>
  Object.fromEntries(
    Object.keys(expected).map((text) => [text, amountsIn(text, region)]),
  );

const expectAmounts = (
  expected: Record<string, string[]>,
  region?: string | null,
) => expect(read(expected, region)).toEqual(expected);

/** The one currency of each of `texts`. */
const currencies = (texts: readonly string[], region: string | null) =>
  texts.map((text) =>
    notificationAmounts(text, region)
      .map((amount) => amount?.currency ?? NO_EXPENSE)
      .join(' and '),
  );

const MINUTE = 60_000;

let notifications = 0;
beforeEach(() => {
  notifications = 0;
});

/** A notification that says `texts`, `minute` minutes after the first one here could have arrived. */
const notification = (
  texts: Partial<Omit<PaymentNotification, 'id' | 'arrivedAt'>>,
  minute = 0,
): PaymentNotification => ({
  // Later ones have smaller IDs, so that an order by ID is not the order of arrival.
  id: `00000000-0000-4000-8000-${String(999 - notifications++).padStart(12, '0')}`,
  arrivedAt: Date.UTC(2026, 10, 18, 1) + minute * MINUTE,
  utcOffsetMinutes: 660,
  regionCurrency: 'AUD',
  app: null,
  title: null,
  subtitle: null,
  body: null,
  longText: null,
  ...texts,
});

/** What Wallet says of a payment of `$4.50`. */
const wallet = (
  texts: Partial<Omit<PaymentNotification, 'id' | 'arrivedAt'>> = {},
  minute = 0,
) =>
  notification(
    {
      app: 'Wallet',
      title: 'Everyday Card',
      subtitle: 'Bean Bar, Newtown, NSW',
      body: '$4.50',
      ...texts,
    },
    minute,
  );

/** What Google Wallet says of a payment of `$4.50`, on Android. */
const googleWallet = (
  texts: Partial<Omit<PaymentNotification, 'id' | 'arrivedAt'>> = {},
  minute = 0,
) =>
  notification(
    {
      app: 'Google Wallet',
      title: 'Bean Bar',
      body: '$4.50 with Everyday Card',
      ...texts,
    },
    minute,
  );

const bank = (body: string, minute = 0, app = 'Example Bank') =>
  notification({ app, body }, minute);

const byArrival = (list: readonly PaymentNotification[], region = 'AUD') =>
  [...notifiedPayments(list, region)].sort((a, b) => a.arrivedAt - b.arrivedAt);

/** The only payment that `list` tells of. */
function payment(...list: PaymentNotification[]) {
  const payments = byArrival(list);
  expect(payments).toHaveLength(1);
  const [{ title, amounts }] = payments;
  return { title, amounts: amounts.map(written).sort() };
}

const titleOf = (one: PaymentNotification) => payment(one).title;

/** Which of `list` tell of which payment, by their places in `list`. */
const together = (...list: PaymentNotification[]) =>
  byArrival(list).map(({ notificationIds }) =>
    notificationIds
      .map((id) => list.findIndex((one) => one.id === id))
      .sort((a, b) => a - b),
  );

describe('the amounts in a text', () => {
  test('[LEDGER-705.1] reads the amounts from left to right', () => {
    expectAmounts({
      'Available balance $100.00. Paid $4.50 at Bean Bar': [
        '100.00 AUD',
        '4.50 AUD',
      ],
      '4,50 € / $12.00': ['4.50 EUR', '12.00 AUD'],
      'Thank you': [],
    });
  });

  test('[LEDGER-705.1] reads one amount from a number with a mark on both sides', () => {
    expectAmounts({
      '$4.50 AUD': ['4.50 AUD'],
      'NT$1,200元': ['1200.00 TWD'],
    });
  });

  test('[LEDGER-705.1] gives a mark between two numbers to the one that it touches', () => {
    expectAmounts({
      'Card 1234 $4.50': ['4.50 AUD'],
      '12/21 $4.50': ['4.50 AUD'],
      '4.50AUD 12': ['4.50 AUD'],
      '4.50 AUD 12 Dec': ['4.50 AUD', '12.00 AUD'],
      'Card 1234 $0.00': [NO_EXPENSE],
    });
  });

  test('[LEDGER-705.1] gives a sign with its code or its name to one of two numbers', () => {
    expectAmounts({
      '12/21 新臺幣$1,200': ['1200.00 TWD'],
      'Card 1234 美金$20.00': ['20.00 USD'],
      'Card 1234 NT $350': ['350.00 TWD'],
      '12/21 USD $12.00': ['12.00 USD'],
      'Card ending 1234 AUD $45.00 at Bean Bar': ['45.00 AUD'],
      'Card 1234 AUD $ 45.00': ['45.00 AUD'],
      '4.50$ USD 1234': ['4.50 USD'],
      '$45.00 AUD 1234': ['45.00 AUD'],
      '4,50 $ CAD 1234': ['4.50 CAD'],
      'Card 1234 AUD $0.00': [NO_EXPENSE],
    });
  });

  test('[LEDGER-705.1] keeps two amounts when a number has two decimals, or its code is not one of the sign beside it', () => {
    expect(
      [
        ...['12.00 USD $18.40', '$18.40 USD 12.00', '4,50 $ CAD 12.00'],
        ...['1,200 JPY $12.34', '5,000 日圓 $1,050'],
      ].map((text) => amountsIn(text).length),
    ).toEqual([2, 2, 2, 2, 2]);
    expectAmounts({
      'Card 1234 AUD 4.50': ['1234.00 AUD', '4.50 AUD'],
      '100.00 NT$4.50': ['4.50 TWD'],
      '€45.00 AUD 1234': ['45.00 EUR', '1234.00 AUD'],
    });
  });

  test('[LEDGER-705.1] keeps two amounts that each have their mark behind them', () => {
    expectAmounts({
      '18.40 AUD 12.00 USD': ['18.40 AUD', '12.00 USD'],
      '4,50 € 12,00 $': ['4.50 EUR', '12.00 AUD'],
      'AUD 18.40 USD 12.00': ['18.40 AUD', '12.00 USD'],
    });
  });

  test('[LEDGER-705.1] does not count a minus sign', () => {
    expectAmounts({
      '-€4.50': ['4.50 EUR'],
      '€-4.50': ['4.50 EUR'],
      '\u22124.50 €': ['4.50 EUR'],
    });
  });

  test('[LEDGER-705.1] finds an amount in the texts in which the rule for keeping a notification finds one, and in no other', () => {
    const parts = [
      ...['0', '1', '4', '12', '50', '000', '234', '1234', '\uFF15', '\u0665'],
      ...['.', ',', '\u2019', '/', ':', '-', '\u2212', ' ', ' ', ' ', '\u202F'],
      ...['\u3000', '\n', '\u200F', '$', 'NT$', 'US', '€', '\uFFE5', '¢', '₿'],
      ...['AUD', 'KM', 'R', 'Le', 'kr', 'Rs.', 'F CFA', 'B/', 'lei', 'Bs.D'],
      ...['\u062F.\u0625', '元', '新臺幣', '日', '大', '安', '円', '美金'],
      ...['at', 'x', 'é', '(', '万', 'MXN', 'NT', 'CA'],
    ];
    // A fixed sequence, so that every run reads the same texts.
    let seed = 7;
    const next = (below: number) => {
      seed = (seed * 48_271) % 2_147_483_647;
      return seed % below;
    };
    const texts = Array.from({ length: 30_000 }, (_, index) =>
      Array.from(
        { length: 2 + (index % 7) },
        () => parts[next(parts.length)],
      ).join(''),
    );
    const kept = texts.filter(hasNotificationAmount);

    expect(kept.length).toBeGreaterThan(3_000);
    expect(kept.length).toBeLessThan(27_000);
    expect(
      texts.filter((text) => notificationAmounts(text, 'AUD').length > 0),
    ).toEqual(kept);
  });
});

describe('what a number comes to', () => {
  test('[LEDGER-706.1] does not take the dot of a mark for a decimal mark', () => {
    expectAmounts({
      'Rs.1,20,000.00': ['120000.00 INR'],
      'kr.500': ['500.00 SEK'],
      'Fr.12.50': ['12.50 CHF'],
      'Rp.50.000': ['50000.00 IDR'],
      '\u062F.\u0625.12.50': ['12.50 AED'],
      'Rs. .50': ['0.50 INR'],
      'AUD.50': ['0.50 AUD'],
    });
  });

  test('[LEDGER-706.1] tells the decimal mark from the marks that group the digits', () => {
    expectAmounts({
      '4,50 €': ['4.50 EUR'],
      '1.234.567,89 €': ['1234567.89 EUR'],
      'CHF 1\u2019200.00': ['1200.00 CHF'],
      'NT$1,200': ['1200.00 TWD'],
      '€1,234.567': ['1234.57 EUR'],
      '$1,234,567': ['1234567.00 AUD'],
      '$.500': ['0.50 AUD'],
      '$0.999': ['1.00 AUD'],
      'KWD 1,234.500': ['1234.500 KWD'],
      'BHD 1.234': ['1.234 BHD'],
    });
  });

  test('[LEDGER-706.1] takes spaces as part of a number only where they group its digits', () => {
    expectAmounts({
      '1 234,50 kr': ['1234.50 SEK'],
      '1\u202F234\u202F567,50 kr': ['1234567.50 SEK'],
      'R1 234,50': ['1234.50 ZAR'],
      'Card 1234 500 kr': ['500.00 SEK'],
      '2026-12-21 500 kr': ['500.00 SEK'],
      '14:30 500 kr': ['500.00 SEK'],
      'Card 1234 1 500 kr': ['1500.00 SEK'],
      'SEK 1234 500': ['1234.00 SEK'],
    });
  });

  test('[LEDGER-706.1] keeps the thousands of a number behind another number', () => {
    expectAmounts({
      'Kártya 1234 125 500 Ft': ['125500.00 HUF'],
      '2026.12.21 14:30 125 500 Ft': ['125500.00 HUF'],
      'Kort 1234 100 500,50 kr': ['100500.50 SEK'],
      'Card 1234\n1 500 kr': ['1500.00 SEK'],
      'Card 123\n500 kr': ['500.00 SEK'],
    });
  });

  test('[LEDGER-706.1] reads the digits of other scripts', () => {
    expectAmounts({
      '\u200F\u0661\u0662\u066B\u0665\u0660 \u062F.\u0625.\u200F': [
        '12.50 AED',
      ],
      '₹\u0967\u0968.\u096B\u0966': ['12.50 INR'],
      '৳\u09E7\u09E8.\u09EB\u09E6': ['12.50 BDT'],
      '\uFFE5\uFF11\uFF0C\uFF12\uFF10\uFF10': ['1200 JPY'],
    });
  });

  test('[LEDGER-706.1] rounds half up to the decimals of the currency', () => {
    expectAmounts({
      '¥1,200': ['1200 JPY'],
      'JPY 1200.50': ['1201 JPY'],
      'JPY 0.5': ['1 JPY'],
      '€4.504': ['4504.00 EUR'],
      '€4.5049': ['4.50 EUR'],
      '€4.5050': ['4.51 EUR'],
    });
  });
});

describe('an amount that no expense can hold', () => {
  test('[LEDGER-707.1] is one that is too large or comes to nothing', () => {
    expectAmounts({
      $99999999999999: [NO_EXPENSE],
      '$9,999,999,999.99': ['9999999999.99 AUD'],
      'JPY 0.4': [NO_EXPENSE],
      '$0.004': [NO_EXPENSE],
    });
  });

  test('[LEDGER-707.1] is one whose number cannot be told', () => {
    expectAmounts({
      '€ 12.12.2026': [NO_EXPENSE],
      '$1,23,4': [NO_EXPENSE],
      "$1,234'567": [NO_EXPENSE],
      '12/21 000 kr': [NO_EXPENSE],
      '$12.12.2026, €4.50': [NO_EXPENSE, '4.50 EUR'],
    });
  });

  test('[LEDGER-707.1] is one that is counted in hundreds or more', () => {
    expectAmounts({
      '1万2,000円': [NO_EXPENSE],
      '1만 2,500원': [NO_EXPENSE],
      '¥3万': [NO_EXPENSE],
      '3萬元': [NO_EXPENSE],
      'NT$1.5億': [NO_EXPENSE],
      '3千元': [NO_EXPENSE],
      '3仟元': [NO_EXPENSE],
      '3千500元': [NO_EXPENSE],
      '5百元': [NO_EXPENSE],
      '5佰元': [NO_EXPENSE],
      '3亿元': [NO_EXPENSE],
      '1.5兆元': [NO_EXPENSE],
      '1.5 億元': [NO_EXPENSE],
      '1.5 億美元': [NO_EXPENSE],
      '3 千萬元': [NO_EXPENSE],
      '¥3 万円': [NO_EXPENSE],
      // a shop, and no number
      'NT$500 百貨公司': ['500.00 TWD'],
      'NT$500 千葉火鍋': ['500.00 TWD'],
      '遠百 500元': ['500.00 TWD'],
    });
  });

  test('[LEDGER-707.1] is one whose mark names no currency', () => {
    expectAmounts({
      '50¢': [NO_EXPENSE],
      '¤4.50': [NO_EXPENSE],
      '₿1.50': [NO_EXPENSE],
      '\u062F.\u062E 12': [NO_EXPENSE],
    });
  });

  test('[LEDGER-707.1] is one in cents, whatever the mark on its other side', () => {
    expectAmounts({
      '99¢ USD': [NO_EXPENSE],
      'USD 99¢': [NO_EXPENSE],
      'USD 99\uFFE0': [NO_EXPENSE],
      '¢99 USD': [NO_EXPENSE],
      'GH¢12.00': ['12.00 GHS'],
      'GH¢12.00 GHS': ['12.00 GHS'],
    });
  });
});

describe('the currency that a mark names', () => {
  // The lists of the requirement, `<currency> <mark> <mark> …`, on the side where a mark needs a side.
  const ONE = `
    EUR € EURO EUROS Euro Euros euro euros|INR ₹|THB ฿ บาท|VND ₫ VNĐ đ|PHP ₱ Php|RUB ₽|UAH ₴ грн
    TRY ₺ TL|ILS ₪ NIS|NGN ₦|CRC ₡|PYG ₲ Gs|KZT ₸|AZN ₼|GEL ₾|GHS ₵|MNT ₮|LAK ₭|BDT ৳ ৲ Tk
    AMD ֏|AFN \u060B|KHR ៛|KGS \u20C0|SAR \u20C1|JPY 円|KRW 원|USD 美金 щ.д|CNY 圆 币 RMB|AWG Afl
    MGA Ar|PAB B/|VES Bs.D Bs.S|KMF CF|XPF CFP CFPF FCFP|XCG Cf Cg|DZD DA|TND DT|STN Db|DKK Dkr
    BIF FBu|GNF FG|DJF Fdj|CHF Fr SFr|HUF Ft|ISK Ikr|CZK Kc Kč|KES KSh Ksh|AOA Kz|MWK MK|MZN MTn
    TWD NT NTD|ERN Nfk|NOK Nkr|RWF RF|MYR RM|MVR Rf|IDR Rp|PEN S/|TZS TSh|MRU UM|UGX USh|VUV VT
    ZWG ZiG|PLN zl zł|MKD ден|LSL ЛСЛ|TMT ТМТ|GMD D|SZL E|HTG G|BAM KM|SLE Le|GTQ Q|ZAR R
    AED \u062F.\u0625|BHD \u062F.\u0628|DZD \u062F.\u062C|EGP \u062C.\u0645|IQD \u062F.\u0639
    IRR \u0631.\u0625|JOD \u062F.\u0623|KWD \u062F.\u0643|LBP \u0644.\u0644|LYD \u062F.\u0644
    MAD \u062F.\u0645|MRU \u0623.\u0645|OMR \u0631.\u0639|QAR \u0631.\u0642|SAR \u0631.\u0633
    SDG \u062C.\u0633|SYP \u0644.\u0633|TND \u062F.\u062A|YER \u0631.\u064A`;
  const SHARED = `
    $ USD ARS AUD BBD BMD BND BSD BZD CAD CLP COP CUP DOP FJD GYD HKD JMD KYD LRD MOP MXN NAD NZD SBD SGD SRD TTD TWD UYU XCD
    £ GBP EGP FKP GIP LBP SDG SHP SSP SYP|¥ JPY CNY|₩ KRW KPW|\uFDFC IRR OMR QAR SAR YER
    ₨ INR LKR MUR NPR PKR SCR|Rs INR LKR MUR NPR PKR SCR|kr SEK DKK ISK NOK|Kr SEK DKK ISK NOK
    Br BYN ETB|Bs BOB VES|Dhs AED MAD|FC CDF KMF|FCFA XAF XOF|LS SYP SDG|SR SAR SCR|lei RON MDL
    руб RUB BYN|сом KGS TJS|K ZMW LAK MMK PGK|L HNL ALL LSL MDL RON SZL|P PHP BWP
    元 TWD HKD MOP CNY|圓 TWD HKD MOP|幣 TWD HKD MOP|C$ CAD NIO|B$ BSD BND`;
  const FORMS = `
    ARS AR$ $AR|AUD A$ AU$ $A $AU|BBD BB$ BDS$ Bds$|BMD BD$ BM$ $BM|BND BN$ $BN|BRL BR$ R$|BSD BS$
    BZD BZ$ $BZ|CAD CA$ $CA|CLP CL$ $CL|COP CO$ COL$ $CO|CUP CU$|DOP DO$ RD$|FJD FJ$ $FJ|GYD G$ GY$
    HKD HK$ $HK HKD$|JMD J$ JM$|KYD CI$ KY$|LRD L$ $LR|MXN MEX$ MX$ $MX|NAD N$ $NA|NZD NZ$ $NZ nz$
    SBD SB$ SI$ $SB|SGD S$ SG$ $SG|SRD SR$ $SR|TOP T$ $T|TTD TT$ $TT|TWD NT$ \uFF2E\uFF34\uFF04 TWD$
    USD U$ US$ $US U$S USD$|UYU UY$ $U $UY|WST WS$ $WS|XCD EC$ $EC|CNY CN¥ RMB¥|JPY JP¥ JP\uFFE5
    EGP E£ EG£ £E|FKP FK£ £FK|GBP UK£ £GB|GIP £GI|LBP L£ £L £LB|SYP S£|GHS GH₵ GH¢`;
  const NAMES = `
    TWD 新臺幣 新台幣 臺幣 台幣 台币|CNY 人民幣 人民币|USD 美元 美圓|JPY 日圓 日元 日幣|EUR 歐元 欧元
    HKD 港元 港幣 港圓|MOP 澳門元 澳門幣 澳门元|AUD 澳元 澳幣|NZD 紐幣 纽元|CAD 加元 加幣|SGD 新元 新幣
    KRW 韓元 韩元 韓幣|THB 泰幣`;
  const lines = (list: string) =>
    list
      .trim()
      .split(/\||\n/)
      .map((line) => line.trim().split(' '));

  /** `list`'s lines, with the currency that each mark names for a phone of `region`. */
  const named = (list: string, region: string) =>
    lines(list).map(([currency, ...marks]) => [
      currency,
      // With two decimals, which a single letter needs; and in front of a number, where all may stand.
      ...marks.map(
        (mark) => `${mark} ${currencies([`${mark} 88.50`], region)[0]}`,
      ),
    ]);
  const expected = (list: string) =>
    lines(list).map(([currency, ...marks]) => [
      currency,
      ...marks.map((mark) => `${mark} ${currency}`),
    ]);

  test('[LEDGER-708.1] is the one of the list, wherever the phone is', () => {
    expect(named(ONE, 'AUD')).toEqual(expected(ONE));
    expect(named(ONE, 'CAD')).toEqual(expected(ONE));
    expect(
      currencies(
        ['4,50 €', 'RM12.00', 'S/ 12.50', 'Rs.12', '500 บาท', '1,200円'],
        'AUD',
      ),
    ).toEqual(['EUR', 'MYR', 'PEN', 'INR', 'THB', 'JPY']);
  });

  test('[LEDGER-708.1] is that of the phone’s region when a mark is shared, else the first of the list', () => {
    for (const [mark, ...shared] of lines(SHARED)) {
      const regions = [...shared, 'EUR'];
      expect([
        mark,
        ...regions.map((region) => currencies([`${mark} 88.50`], region)[0]),
      ]).toEqual([mark, ...shared, shared[0]]);
    }
    expect(currencies(['$4.50', '500 F CFA'], null)).toEqual(['USD', 'XOF']);
    expect(currencies(['500 F\u202FCFA'], 'XAF')).toEqual(['XAF']);
  });

  test('[LEDGER-708.1] is told by the letters beside a sign, in front of the number', () => {
    expect(named(FORMS, 'AUD')).toEqual(expected(FORMS));
    expect(named(FORMS, 'CAD')).toEqual(expected(FORMS));
  });

  test('[LEDGER-708.1] is told by the letters beside a sign, behind the number and right at it', () => {
    expect(
      currencies(
        ['NT$350', 'R$12,50', '4.50 NZ$', '4,50 $CA', 'HKD$500', 'U$S25'],
        'AUD',
      ),
    ).toEqual(['TWD', 'BRL', 'NZD', 'CAD', 'HKD', 'USD']);
  });

  test('[LEDGER-708.1] is told by a code on either side of a sign, and by capitals with a space between', () => {
    expect(
      currencies(
        [
          ...[
            'USD $12.00',
            'US $12.00',
            'NT $350',
            'NT\u00A0$350',
            'RMB ¥88.00',
          ],
          ...['$MXN 350.00', '20.00 $CAD', '$USD 20.00', '20.00 $ CAD'],
        ],
        'AUD',
      ),
    ).toEqual([
      ...['USD', 'USD', 'TWD', 'TWD', 'CNY'],
      ...['MXN', 'CAD', 'USD', 'CAD'],
    ]);
    expect(currencies(['12,00 $ US', 'Achat de 12,00 $ AU'], 'CAD')).toEqual([
      'USD',
      'AUD',
    ]);
  });

  test('[LEDGER-708.1] is not told by other letters beside a sign', () => {
    expect(currencies(['PaidNT$350', 'Total$4.50'], 'AUD')).toEqual([
      'AUD',
      'AUD',
    ]);
  });

  test('[LEDGER-708.1] is not told by a word, or by a state of an address, beside a sign', () => {
    expect(
      currencies(
        [
          ...['A $4.50 charge', 'You paid us $4.50', 'LOS ANGELES CA $4.50'],
          ...['DENVER CO $4.50', 'LITTLE ROCK AR $4.50', 'LEXINGTON KY $4.50'],
        ],
        'USD',
      ),
    ).toEqual(['USD', 'USD', 'USD', 'USD', 'USD', 'USD']);
    expect(currencies(['12,00 $ au Café', '12,00 $ a Café'], 'CAD')).toEqual([
      'CAD',
      'CAD',
    ]);
  });

  test('[LEDGER-708.1] is told by the Chinese name before the number, behind it and before a sign', () => {
    expect(named(NAMES, 'USD')).toEqual(expected(NAMES));
    expect(
      currencies(
        ['1,200日圓', '20 歐元', '50新幣', '50澳幣', '50澳門幣', '500 新臺幣'],
        'USD',
      ),
    ).toEqual(['JPY', 'EUR', 'SGD', 'AUD', 'MOP', 'TWD']);
    expect(
      currencies(
        ['消費新臺幣1,200', '新臺幣$1,200', '新臺幣 $1,200', '美金$20.00'],
        'AUD',
      ),
    ).toEqual(['TWD', 'TWD', 'TWD', 'USD']);
    expect(currencies(['美金 $20.00', '美金$20.00'], 'TWD')).toEqual([
      'USD',
      'USD',
    ]);
  });

  test('[LEDGER-708.1] is that of the mark in front, unless only the one behind names a single currency', () => {
    expect(
      currencies(
        ['$4.50 AUD', 'US$4.50 元', '$500元', '¤4.50 AUD', '消費新臺幣1,200元'],
        'TWD',
      ),
    ).toEqual(['AUD', 'USD', 'TWD', 'AUD', 'TWD']);
  });
});

describe('a notification in Wallet’s form', () => {
  test('[LEDGER-709.2] has the shop in its subtitle and the card in its title', () => {
    expect(payment(wallet())).toEqual({
      title: 'Bean Bar',
      amounts: ['4.50 AUD'],
    });
  });

  test('[LEDGER-709.2] is known by its form, not by the app’s name', () => {
    expect(
      payment(
        notification({
          app: '錢包',
          title: '日常卡',
          subtitle: '阿明麵店',
          body: 'NT$1,200',
        }),
      ),
    ).toEqual({
      title: '阿明麵店',
      amounts: ['1200.00 TWD'],
    });
    expect(titleOf(wallet({ app: null, title: null }))).toBe('Bean Bar');
    expect(titleOf(wallet({ body: '-US$4.50 USD\u200F ' }))).toBe('Bean Bar');
  });

  test('[LEDGER-709.2] may have the letters of its currency on either side of the sign', () => {
    const read = (body: string) => payment(wallet({ body }));
    const shown = { title: 'Bean Bar' };
    expect([
      read('4,50 $US'),
      read('12,00 $ US'),
      read('USD $12.00'),
      read('$MXN 350.00'),
      read('新臺幣 $1,200'),
    ]).toEqual([
      { ...shown, amounts: ['4.50 USD'] },
      { ...shown, amounts: ['12.00 USD'] },
      { ...shown, amounts: ['12.00 USD'] },
      { ...shown, amounts: ['350.00 MXN'] },
      { ...shown, amounts: ['1200.00 TWD'] },
    ]);
  });

  test('[LEDGER-709.2] has the shop in its title and the card behind the amount when it is Google Wallet’s', () => {
    const shown = { title: 'BEAN BAR 1234', amounts: ['4.50 AUD'] };
    const bodies = [
      '$4.50 with Everyday Card',
      '$4.50 with Example Bank Mastercard \u2022\u20221234',
      '$4.50 \u2013 Everyday Card \u2022\u20221234',
      '$4.50 - Everyday Card **1234',
    ];
    expect(
      bodies.map((body) =>
        payment(googleWallet({ title: 'BEAN BAR 1234', body })),
      ),
    ).toEqual(bodies.map(() => shown));
    // A shop's name need not have a letter from A to Z.
    expect(titleOf(googleWallet({ title: '阿明麵店' }))).toBe('阿明麵店');
  });

  test('[LEDGER-709.2] is Google Wallet’s in another language too, and without the app’s name', () => {
    const body =
      '1\u00A0023,37\u00A0\u0433\u0440\u043D \u2013 Everyday Card \u2022\u20221234';
    expect(
      payment(googleWallet({ app: null, title: 'KIOSK 257', body })),
    ).toEqual({ title: 'KIOSK 257', amounts: ['1023.37 UAH'] });
  });

  test('[LEDGER-709.2] is not Google Wallet’s where a bank names the shop or says a sentence', () => {
    const title = 'Card purchase';
    const expected = {
      '$4.50 \u2013 Bean Bar': '$4.50 \u2013 Bean Bar',
      '$4.50 with Everyday Card at Bean Bar': 'Bean Bar',
      'Paid $4.50 with Everyday Card': 'Paid $4.50 with Everyday Card',
      '$4.50 with Everyday Card. Balance $100.00':
        '$4.50 with Everyday Card. Balance $100.00',
    };
    expect(
      Object.fromEntries(
        Object.keys(expected).map((body) => [
          body,
          titleOf(googleWallet({ app: 'Example Bank', title, body })),
        ]),
      ),
    ).toEqual(expected);
    expect(titleOf(googleWallet({ title: '$4.50 at Bean Bar' }))).toBe(
      'Bean Bar',
    );
    // Without a name in the title, the sentence says more.
    expect(titleOf(googleWallet({ title: '1234' }))).toBe(
      '$4.50 with Everyday Card',
    );
  });

  test('[LEDGER-709.2] keeps a subtitle whole that starts with a comma', () => {
    expect(titleOf(wallet({ subtitle: ', Newtown' }))).toBe(', Newtown');
  });

  test('[LEDGER-709.2] has nothing but an amount in its body, and has a subtitle', () => {
    const texts = { app: 'Example Bank', title: 'Card purchase' };
    expect(titleOf(wallet({ ...texts, body: '$4.50 paid' }))).toBe(
      '$4.50 paid',
    );
    expect(titleOf(wallet({ ...texts, subtitle: '' }))).toBe('Card purchase');
    expect(titleOf(wallet({ ...texts, body: '$4.50 $5.00' }))).toBe(
      'Bean Bar, Newtown, NSW',
    );
  });
});

describe('the shop behind “at”', () => {
  const expectTitles = (expected: Record<string, string>) =>
    expect(
      Object.fromEntries(
        Object.keys(expected).map((body) => [body, titleOf(bank(body))]),
      ),
    ).toEqual(expected);

  test('[LEDGER-710.2] ends where the sentence goes on about something else', () => {
    expectTitles({
      'You spent $18.40 at Bean Bar using your Everyday Card.': 'Bean Bar',
      '$64.35 was spent at GREEN GROCER 1234 SYDNEY on card ending 1234.':
        'GREEN GROCER 1234 SYDNEY',
      'Purchase of USD 12.00 at Toys on Wheels on 12 Dec': 'Toys on Wheels',
      '$4.50 at Bean Bar on Friday': 'Bean Bar',
      'PAID $4.50 AT BEAN BAR': 'BEAN BAR',
      '$4.50 at shop.example, thank you': 'shop.example',
      '$4.50 at Bean Bar! Enjoy': 'Bean Bar',
      'PURCHASE OF $24.00 AT MAPLE BAKERY ON CARD ENDING 4321': 'MAPLE BAKERY',
      '$4.50 at Cafe on Sunset': 'Cafe on Sunset',
      '$4.50 at Cafe on Sun': 'Cafe',
    });
  });

  test.each(['on', 'with', 'using', 'from', 'via', 'ending'])(
    '[LEDGER-710.2] ends before “%s” with a card or an account behind it',
    (word) => {
      const kinds = 'Visa Mastercard Amex EFTPOS debit credit account'.split(
        ' ',
      );
      expectTitles(
        Object.fromEntries(
          kinds.flatMap((kind) => [
            [`You spent $4.50 at Bean Bar ${word} ${kind} 1234`, 'Bean Bar'],
            [`You spent $4.50 at Bean Bar ${word} ${kind}.`, 'Bean Bar'],
            [
              `SPENT $4.50 AT BEAN BAR ${word} ${kind} 1234`.toUpperCase(),
              'BEAN BAR',
            ],
          ]),
        ),
      );
    },
  );

  test('[LEDGER-710.2] ends before “ending in” with a digit behind it', () => {
    expectTitles({
      'You spent $4.50 at Bean Bar using Visa ending in 1234': 'Bean Bar',
      'You spent $4.50 at Bean Bar with Visa ending in 1234.': 'Bean Bar',
      'You spent $4.50 at Bean Bar ending in 1234': 'Bean Bar',
      'SPENT $4.50 AT BEAN BAR ENDING IN 1234': 'BEAN BAR',
      'You spent $4.50 at Bean Bar from Everyday Account ending in 1234':
        'Bean Bar from Everyday Account',
      'You spent $4.50 at Happy Ending in Newtown': 'Happy Ending in Newtown',
    });
  });

  test.each([
    'Visa Cafe',
    'The Visa Cafe',
    'The Credit Union Bar',
    'THE CREDIT UNION BAR',
    'Debit & Credit',
    'Bean Bar on Visalia St',
    'Bean Bar from Everyday Account 1234',
  ])('[LEDGER-710.2] is whole: %s', (name) => {
    expect(titleOf(bank(`You spent $4.50 at ${name}`))).toBe(name);
  });

  test('[LEDGER-710.2] may start with a short word that has a dot', () => {
    expectTitles({
      "$4.50 at St. Mary's Cafe. Thank you": "St. Mary's Cafe",
      '$4.50 at Dr. Patel Pharmacy on 12 Dec': 'Dr. Patel Pharmacy',
      '$4.50 at Bean Bar, Main St. Thank you': 'Bean Bar',
      '$4.50 at 12 Main St. Thank you': '12 Main St',
    });
  });

  test('[LEDGER-710.2] is not a time', () => {
    expectTitles({
      '$4.50 at 10:30 at Bean Bar': 'Bean Bar',
      '$4.50 at 6:32pm': '$4.50 at 6:32pm',
      '$4.50 at 6pm': '$4.50 at 6pm',
      '$4.50 at 6 pm': '$4.50 at 6 pm',
      '$4.50 AT 6 PM': '$4.50 AT 6 PM',
      '$4.50 at 6 a.m.': '$4.50 at 6 a.m.',
      '$4.50 at 6:30 p.m. at Bean Bar': 'Bean Bar',
      '$4.50 AT 6 P.M. AT BEAN BAR': 'BEAN BAR',
      '$4.50 at 6 p.m. Find us at Bean Bar':
        '$4.50 at 6 p.m. Find us at Bean Bar',
    });
  });

  test('[LEDGER-710.2] is not a date, but may start like one', () => {
    expectTitles({
      '$4.50 at 21 Dec at Bean Bar': 'Bean Bar',
      '$4.50 at 21 Dec': '$4.50 at 21 Dec',
      '$4.50 at December 21st': '$4.50 at December 21st',
      '$4.50 at 21/12/2026': '$4.50 at 21/12/2026',
      '$4.50 at 2026-12-21': '$4.50 at 2026-12-21',
      '$4.50 at 7-Eleven Newtown': '7-Eleven Newtown',
      '$4.50 at 4 Pines': '4 Pines',
      '$4.50 at 4 Mayfair Lane': '4 Mayfair Lane',
      "$4.50 at May's Diner": "May's Diner",
    });
  });

  test('[LEDGER-710.2] is in the sentence of the amount', () => {
    const body = 'Your $4.50 payment is on its way. Find us at Bean Bar';
    expect(titleOf(bank(body))).toBe(body);
  });

  test('[LEDGER-710.2] may start a line of its own', () => {
    expect(titleOf(bank('You paid\n$4.50\nat Bean Bar'))).toBe('Bean Bar');
  });
});

describe('the amount of a notification’s payment', () => {
  const amountsOf = (one: PaymentNotification) => payment(one).amounts;

  test('[LEDGER-711.1] is the one that was spent at the shop, not the balance before it', () => {
    expect(
      amountsOf(bank('Available balance $100.00. Paid $4.50 at Bean Bar')),
    ).toEqual(['4.50 AUD']);
  });

  test('[LEDGER-711.1] is none of several when nothing says which', () => {
    expect(
      amountsOf(bank('You spent $4.50. Available balance $1,204.33')),
    ).toEqual(['1204.33 AUD', '4.50 AUD']);
  });

  test('[LEDGER-711.1] is none of two in the sentence of the shop', () => {
    expect([
      amountsOf(bank('You spent $4.50 and earned $0.45 at Bean Bar')),
      amountsOf(bank('You spent AUD 18.40 (USD 12.00) at Bean Bar')),
      amountsOf(bank('You spent Rs. 500 and earned Rs. 5 at Bean Bar')),
      amountsOf(bank('You spent $4.50 at Bean Bar and have $100.00 left')),
    ]).toEqual([
      ['0.45 AUD', '4.50 AUD'],
      ['12.00 USD', '18.40 AUD'],
      ['5.00 INR', '500.00 INR'],
      ['100.00 AUD', '4.50 AUD'],
    ]);
  });

  test('[LEDGER-711.1] is the one of the shop’s sentence, also when it is there twice', () => {
    expect(
      amountsOf(
        bank('Balance $100.00. You spent $4.50, that is AUD 4.50, at Bean Bar'),
      ),
    ).toEqual(['4.50 AUD']);
  });

  test('[LEDGER-711.1] is not the balance of a date', () => {
    expect([
      amountsOf(bank('You spent $4.50. Balance $1,204.33 at 21 Dec')),
      amountsOf(
        bank('Your balance was £120.33 at 21/12/2026 after spending £4.50'),
      ),
    ]).toEqual([
      ['1204.33 AUD', '4.50 AUD'],
      ['120.33 GBP', '4.50 GBP'],
    ]);
  });

  test('[LEDGER-711.1] is the only one in the three texts, however often it is there', () => {
    expect([
      amountsOf(
        notification({
          title: '$4.50 at Bean Bar',
          body: 'You paid $4.50 today.',
        }),
      ),
      amountsOf(
        notification({
          title: 'Payment of $4.50',
          subtitle: 'AUD 4.50',
          body: '$4.50, Everyday Card',
        }),
      ),
      amountsOf(notification({ title: 'Bean Bar', subtitle: '$4.50' })),
    ]).toEqual([['4.50 AUD'], ['4.50 AUD'], ['4.50 AUD']]);
  });

  test('[LEDGER-711.1] is the body’s in Wallet’s form, whatever the card and the shop are called', () => {
    expect(
      amountsOf(wallet({ title: '$500 Gift Card', subtitle: 'The $2 Shop' })),
    ).toEqual(['4.50 AUD']);
  });

  test('[LEDGER-711.1] is none of two that were spent at a shop', () => {
    expect(
      amountsOf(
        bank(
          'Paid $4.50 at Bean Bar. Refund of $2.00 at Green Grocer. Available balance $100.00',
        ),
      ),
    ).toEqual(['2.00 AUD', '4.50 AUD']);
  });

  test('[LEDGER-711.1] is none of two that share a mark', () => {
    expect(amountsOf(bank('4.50 AUD 12 Dec at Bean Bar'))).toEqual([
      '12.00 AUD',
      '4.50 AUD',
    ]);
  });

  test('[LEDGER-711.1] is not one that no expense can hold', () => {
    expect(
      amountsOf(bank('50¢ at Bean Bar. Available balance $100.00')),
    ).toEqual([]);
    expect(
      amountsOf(bank('You spent $4.50. Reference €99999999999999')),
    ).toEqual(['4.50 AUD']);
  });
});

describe('what any other notification says', () => {
  test('[LEDGER-712.1] is its sentence in another language, not a guessed shop', () => {
    const body = '您的卡片於 12/21 在阿明麵店消費新臺幣1,200元';
    expect(
      payment(notification({ app: '範例銀行', title: '消費通知', body })),
    ).toEqual({ title: body, amounts: ['1200.00 TWD'] });
  });

  test('[LEDGER-712.1] is the first of the body, the subtitle and the title that says more than an amount', () => {
    const app = 'Example Bank';
    expect(
      [
        { app, title: 'Card purchase $4.50', subtitle: 'Bean Bar' },
        { app, title: 'Green Grocer', subtitle: '$4.50' },
        { app, title: 'Green Grocer', body: '($4.50)' },
        { app, title: '$4.50' },
      ].map((texts) => titleOf(notification(texts))),
    ).toEqual(['Bean Bar', 'Green Grocer', 'Green Grocer', app]);
  });

  test('[LEDGER-712.1] is the whole text when it names two shops', () => {
    const body = 'Paid $4.50 at Bean Bar. Refund of $2.00 at Green Grocer';
    expect(titleOf(bank(body))).toBe(body);
  });

  test('[LEDGER-712.1] is the shop of the body when two texts name one for the same amount', () => {
    const title = '$4.50 at BEAN BAR 1234';
    const app = 'Example Bank';
    expect([
      titleOf(notification({ app, title, body: 'You paid $4.50 at Bean Bar' })),
      titleOf(notification({ app, title, subtitle: '$4.50 at Bean Bar' })),
    ]).toEqual(['Bean Bar', 'Bean Bar']);
  });

  test('[LEDGER-712.1] is the shop, also when its amount is not told', () => {
    expect(titleOf(bank('You spent $4.50 and earned $0.45 at Bean Bar'))).toBe(
      'Bean Bar',
    );
  });

  test('[LEDGER-712.1] is nothing when there is only an amount', () => {
    expect(payment(notification({ title: '$4.50' }))).toEqual({
      title: null,
      amounts: ['4.50 AUD'],
    });
  });
});

describe('one line', () => {
  test('[LEDGER-713.1] is what a title is, without control characters', () => {
    expect(titleOf(wallet({ subtitle: '\u0007Bean\n  Bar\u0085' }))).toBe(
      'Bean Bar',
    );
    expect(titleOf(bank('Paid\r\n$4.50'))).toBe('Paid $4.50');
    expect(titleOf(bank('$4.50', 0, 'Example\u2028\tBank'))).toBe(
      'Example Bank',
    );
    expect(titleOf(wallet({ subtitle: '阿明\u3000麵店\u3000' }))).toBe(
      '阿明 麵店',
    );
  });

  test('[LEDGER-713.1] has at most 200 characters, none of them cut in two', () => {
    const bowl = '\u{1F35C}';
    expect(titleOf(bank(`Paid $4.50 ${bowl.repeat(5_000)}`))).toBe(
      `Paid $4.50 ${bowl.repeat(189)}`,
    );
  });

  test('[LEDGER-713.1] is none when there is nothing to see', () => {
    const nothing = '\u0007 ';
    const texts = { title: null, subtitle: nothing };
    expect(titleOf(wallet(texts))).toBe('Wallet');
    expect(titleOf(wallet({ ...texts, app: nothing }))).toBeNull();
  });
});

describe('the longer text', () => {
  const SPENT = 'You spent $4.50';
  const told = (body: string | null, longText: string) =>
    payment(
      notification({ app: 'Example Bank', title: 'Card', body, longText }),
    );

  test('[LEDGER-763.1] is read where the body has no amount', () => {
    const shown = { title: 'Bean Bar', amounts: ['4.50 AUD'] };
    const longText = 'You spent $4.50 at Bean Bar';
    expect(told('Card purchase', longText)).toEqual(shown);
    expect(told(null, longText)).toEqual(shown);
  });

  test('[LEDGER-763.1] is read where it says more of the same amount', () => {
    expect(
      told(SPENT, `${SPENT} at Bean Bar using your Everyday Card`),
    ).toEqual({ title: 'Bean Bar', amounts: ['4.50 AUD'] });
  });

  test('[LEDGER-763.1] is not read where it has another amount, or none', () => {
    const shown = { title: SPENT, amounts: ['4.50 AUD'] };
    expect(told(SPENT, `${SPENT}. Available balance $1,204.33`)).toEqual(shown);
    expect(told(SPENT, 'Tap to see your card')).toEqual(shown);
  });

  test('[LEDGER-763.1] is not read for a balance where the title or the subtitle has the amount', () => {
    const texts = {
      app: 'Example Bank',
      body: 'Bean Bar',
      longText: 'Bean Bar\nAvailable balance: $1,204.33',
    };
    const shown = { title: 'Bean Bar', amounts: ['4.50 AUD'] };
    expect(payment(notification({ ...texts, title: SPENT }))).toEqual(shown);
    expect(
      payment(notification({ ...texts, title: 'Card', subtitle: SPENT })),
    ).toEqual(shown);
  });

  test('[LEDGER-763.1] [LEDGER-714.2] [LEDGER-715.1] has the amount by which a bank’s notification joins Google Wallet’s', () => {
    expect(
      payment(
        notification({
          app: 'Example Bank',
          body: 'Card purchase',
          longText: `${SPENT} today`,
        }),
        googleWallet({}, 3),
      ),
    ).toEqual({ title: 'Bean Bar', amounts: ['4.50 AUD'] });
  });
});

describe('several notifications of one payment', () => {
  const SPENT = 'You spent $4.50 today';

  test('[LEDGER-714.2] are the bank’s and Wallet’s, whichever comes first', () => {
    expect(together(bank(SPENT), wallet({}, 14.5))).toEqual([[0, 1]]);
    expect(together(wallet(), bank(SPENT, 14.5))).toEqual([[0, 1]]);
    // Their order in the list says nothing.
    expect(together(wallet({}, 14.5), bank(SPENT))).toEqual([[0, 1]]);
  });

  test('[LEDGER-714.2] are the bank’s and Google Wallet’s on Android, by the moment at which they were posted', () => {
    const list = [googleWallet({}, 8), bank(SPENT)];
    expect(together(...list)).toEqual([[0, 1]]);
    const [{ arrivedAt }] = byArrival(list);
    expect(arrivedAt).toBe(list[1].arrivedAt);
  });

  test('[LEDGER-714.2] are never two of one app', () => {
    expect(together(wallet(), wallet({}, 5))).toEqual([[0], [1]]);
  });

  test('[LEDGER-714.2] go to the payment told of first when two are each told of twice', () => {
    expect(
      together(
        bank(SPENT),
        bank(SPENT, 5),
        wallet({}, 10),
        wallet({ subtitle: 'Green Grocer' }, 12),
      ),
    ).toEqual([
      [0, 2],
      [1, 3],
    ]);
  });

  test('[LEDGER-714.2] go to the payment with the smaller ID when two arrived at the same moment', () => {
    const one = { ...bank(SPENT), id: '00000000-0000-4000-8000-00000000000a' };
    const other = { ...one, id: '00000000-0000-4000-8000-00000000000b' };
    const withWallet = (...banks: PaymentNotification[]) => {
      const told = wallet({}, 1);
      return notifiedPayments([...banks, told], 'AUD')
        .map(({ notificationIds }) => notificationIds)
        .find((ids) => ids.includes(told.id));
    };
    // Whichever stands first in the list.
    expect(withWallet(one, other)).toContain(one.id);
    expect(withWallet(other, one)).toContain(one.id);
  });

  test('[LEDGER-714.2] leave a second payment that Wallet did not tell of', () => {
    expect(together(bank(SPENT), bank(SPENT, 5), wallet({}, 6))).toHaveLength(
      2,
    );
  });

  test('[LEDGER-714.2] arrive at most 20 minutes apart', () => {
    expect(together(bank(SPENT), wallet({}, 20))).toEqual([[0, 1]]);
    expect(together(bank(SPENT), wallet({}, 20 + 1 / MINUTE))).toEqual([
      [0],
      [1],
    ]);
  });

  test('[LEDGER-714.2] arrive at most 20 minutes after the first of them', () => {
    expect(
      together(bank(SPENT), wallet({}, 15), bank(SPENT, 25, 'Example Pay')),
    ).toEqual([[0, 1], [2]]);
    expect(
      together(bank(SPENT), wallet({}, 15), bank(SPENT, 19, 'Example Pay')),
    ).toEqual([[0, 1, 2]]);
  });

  test('[LEDGER-714.2] have the same amount in the same currency', () => {
    expect(together(wallet(), bank('You spent $4.55 today', 1))).toEqual([
      [0],
      [1],
    ]);
    expect(together(wallet(), bank('You spent €4.50 today', 1))).toEqual([
      [0],
      [1],
    ]);
  });

  test('[LEDGER-708.1] are each read with the region kept with it, and with that of now when none was', () => {
    const kept = (regionCurrency: string | null, minute: number) =>
      notification(
        { app: `Example Bank ${minute}`, body: SPENT, regionCurrency },
        minute,
      );
    expect(
      byArrival([kept('AUD', 0), kept('EUR', 1), kept(null, 2)], 'NZD').map(
        ({ amounts }) => amounts.map(written),
      ),
    ).toEqual([['4.50 AUD'], ['4.50 USD'], ['4.50 NZD']]);
  });

  test('[LEDGER-714.2] count as of one app when they do not name it', () => {
    expect(
      together(wallet({ app: null }), wallet({ app: '' }, 1)),
    ).toHaveLength(2);
    expect(together(wallet({ app: null }), wallet({}, 1))).toEqual([[0, 1]]);
  });

  test('[LEDGER-714.2] tell the amount that one of them leaves open', () => {
    const open = bank('You spent $4.50. Available balance $1,204.33');
    expect(payment(open, wallet({}, 3)).amounts).toEqual(['4.50 AUD']);
    expect(
      payment(wallet(), { ...open, arrivedAt: open.arrivedAt }).title,
    ).toBe('Bean Bar');
  });

  test('[LEDGER-714.2] do not include one with an amount that another has ruled out', () => {
    expect(
      together(
        bank('You spent $4.50. Available balance $1,204.33'),
        wallet({}, 3),
        bank('Available balance $1,204.33', 5, 'Example Pay'),
      ),
    ).toEqual([[0, 1], [2]]);
  });

  test('[LEDGER-714.2] are not told by an amount that no expense can hold', () => {
    expect(
      together(
        bank('50¢ at Bean Bar'),
        bank('50¢ at Bean Bar', 1, 'Example Pay'),
      ),
    ).toEqual([[0], [1]]);
  });
});

describe('what a payment of several notifications shows', () => {
  test('[LEDGER-715.1] is Wallet’s shop, at the time of the first', () => {
    const first = bank('You spent $4.50 at BEAN BAR 1234 SYDNEY');
    const list = [first, wallet({}, 14)];
    expect(payment(...list)).toEqual({
      title: 'Bean Bar',
      amounts: ['4.50 AUD'],
    });
    expect(byArrival(list)[0].arrivedAt).toBe(first.arrivedAt);
  });

  test('[LEDGER-716.2] has the offset from UTC of the first', () => {
    const list = [
      notification({ app: 'Example Bank', body: '$4.50', utcOffsetMinutes: 0 }),
      wallet({ utcOffsetMinutes: -480 }, 14),
    ];
    for (const given of [list, [...list].reverse()])
      expect(
        byArrival(given).map(({ utcOffsetMinutes }) => utcOffsetMinutes),
      ).toEqual([0]);
  });

  test('[LEDGER-715.1] is the shop that a later one names when none is Wallet’s', () => {
    expect(
      payment(
        bank('You spent $4.50 today', 0, 'Example Pay'),
        bank('You spent $4.50 at Bean Bar', 1),
      ),
    ).toMatchObject({ title: 'Bean Bar' });
  });

  test('[LEDGER-715.1] is the shop behind the amount that they have in common', () => {
    expect([
      payment(
        bank('Paid $4.50 at Bean Bar. Refund of $2.00 at Green Grocer'),
        bank('You spent $4.50 today', 1, 'Example Pay'),
      ),
      payment(
        bank('You spent $4.50 and earned $0.45 at Rewards Club'),
        bank('You spent $4.50 at Bean Bar', 1, 'Example Pay'),
      ),
    ]).toEqual([
      { title: 'Bean Bar', amounts: ['4.50 AUD'] },
      { title: 'Bean Bar', amounts: ['4.50 AUD'] },
    ]);
  });

  test('[LEDGER-715.1] is what the first says when none names a shop', () => {
    expect(
      payment(
        bank('You spent $4.50 today', 0, 'Example Pay'),
        bank('Purchase of $4.50', 1),
      ),
    ).toMatchObject({ title: 'You spent $4.50 today' });
  });

  test('[LEDGER-715.1] has no amount when they have two in common', () => {
    expect(
      payment(
        bank('You spent $4.50. Available balance $1,204.33'),
        bank('$4.50 paid, $1,204.33 left', 1, 'Example Pay'),
      ).amounts,
    ).toEqual(['1204.33 AUD', '4.50 AUD']);
  });
});
