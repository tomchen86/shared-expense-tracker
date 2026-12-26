import { ABBREVIATIONS, SHORT, WORDS } from './notification-amount';
import {
  isGoogleWallets,
  notificationAmounts,
  notifiedPayments,
  type PaymentNotification,
} from './notified-payments';

// What the acceptance tests leave open. Every notification, card and shop here is made up.

let arrived = 0;
beforeEach(() => {
  arrived = 0;
});

/** A notification of `app`, a minute after the one before it. */
const said = (
  app: string,
  body: string,
  texts: Partial<PaymentNotification> = {},
): PaymentNotification => ({
  id: String(arrived),
  arrivedAt: arrived++ * 60_000,
  utcOffsetMinutes: 0,
  regionCurrency: null,
  app,
  title: null,
  subtitle: null,
  body,
  longText: null,
  ...texts,
});

const title = (body: string) =>
  notifiedPayments([said('Example Bank', body)], 'AUD')[0].title;

const numbers = (text: string) =>
  notificationAmounts(text, 'AUD').map((amount) => amount?.amountMinor ?? null);

test('the letters on both sides of a sign are its own in Wallet’s form', () => {
  for (const body of ['U$S 25', '25 U$S'])
    expect(
      notifiedPayments([said('Wallet', body, { subtitle: 'Bean Bar' })], 'AUD'),
    ).toMatchObject([
      { title: 'Bean Bar', amounts: [{ amountMinor: 2500, currency: 'USD' }] },
    ]);
});

test('Google Wallet’s form names a card behind the amount', () => {
  const isOne = (body: string, texts: Partial<PaymentNotification> = {}) =>
    isGoogleWallets(said('Example Pay', body, { title: 'Bean Bar', ...texts }));

  const inTheForm = [
    '$4.50 with Everyday Card',
    '$4.50 WITH Everyday Card',
    '$4.50\u00A0with\u202FEveryday Card',
    '$4.50 with \nEveryday Card',
    '$4.50 - Everyday Card ••12',
    '$4.50 – Everyday\nCard **123',
    '$4.50 — ••••1234',
  ];
  expect(inTheForm.filter((body) => !isOne(body))).toEqual([]);
  const others = [
    '$4.50with Everyday Card',
    '$4.50  with Everyday Card',
    '$4.50 withEveryday Card',
    '$4.50 with ',
    '$4.50 with  \n',
    '$4.50 with \u0007',
    '$4.50– Everyday Card ••1234',
    '$4.50 –Everyday Card ••1234',
    '$4.50 – Everyday Card •1234',
    '$4.50 – Everyday Card 1234',
    '$4.50 – Everyday Card ••1',
    '$4.50 – Everyday Card ••12345',
    '$4.50 – Everyday Card ••1234, Newtown',
  ];
  expect(others.filter((body) => isOne(body))).toEqual([]);

  const body = '$4.50 with Everyday Card';
  expect(isOne(body, { subtitle: ' \u0007' })).toBe(true);
  expect(isOne(body, { subtitle: 'Newtown' })).toBe(false);
  // The two amounts are the same one only by the currency of the phone's region then.
  const twice = { body: 'A$4.50', longText: body };
  expect(isOne('', { ...twice, regionCurrency: 'AUD' })).toBe(true);
  expect(isOne('', { ...twice, regionCurrency: 'USD' })).toBe(false);
});

test('the shop in Google Wallet’s form is one line', () => {
  const [payment] = notifiedPayments(
    [
      said('Google Wallet', '$4.50 with Everyday Card', {
        title: ' BEAN\n BAR ',
      }),
    ],
    'AUD',
  );

  expect(payment.title).toBe('BEAN BAR');
});

test('a longer text is read only with an amount, and with all that the other texts have', () => {
  const read = (body: string, title: string | null, longText: string | null) =>
    notifiedPayments(
      [said('Example Bank', body, { title, longText })],
      'AUD',
    ).map((payment) => [payment.title, payment.amounts]);

  const longer = 'You spent $4.50 at Bean Bar';
  expect(read('Card purchase, $4.50', null, longer)[0][0]).toBe('Bean Bar');
  for (const [body, title] of [
    ['Card purchase, $4.50', 'Balance: $100.00'],
    ['Balance: $100.00', 'You spent $4.50'],
  ])
    expect(read(body, title, longer)).toEqual(read(body, title, null));
  expect(read('Card purchase', null, 'Tap to see it at Bean Bar')).toEqual(
    read('Card purchase', null, null),
  );
});

test('a shop is the title of a payment whose amount is not told by the first', () => {
  const [payment] = notifiedPayments(
    [
      said('Example Bank', 'You spent $4.50. Available balance $1,204.33'),
      said('Example Pay', 'Paid $4.50, with $1,204.33 left, at Bean Bar'),
    ],
    'AUD',
  );

  expect(payment).toMatchObject({ title: 'Bean Bar' });
  expect(payment.amounts).toHaveLength(2);
});

test('a title that is cut does not end with a space', () => {
  const start = 'Paid $4.50 ';

  expect(title(`${start}${'x'.repeat(199 - start.length)} yz`)).toHaveLength(
    199,
  );
});

test('a payment keeps only what all its notifications have in common', () => {
  const payments = notifiedPayments(
    [
      said('Example Bank', 'You spent $4.50. Available balance $1,204.33'),
      said('Example Pay', 'You spent $4.50. You have $20.00 of rewards'),
      said('Example Card', '$20.00 of rewards'),
      said('Wallet', '$4.50', { subtitle: 'Bean Bar' }),
    ],
    'AUD',
  );

  expect(
    payments.map(({ notificationIds, amounts }) => [notificationIds, amounts]),
  ).toEqual([
    [['0', '1', '3'], [{ amountMinor: 450, currency: 'AUD' }]],
    [['2'], [{ amountMinor: 2000, currency: 'AUD' }]],
  ]);
});

test('notifications of the same moment are taken by their IDs', () => {
  const at = { arrivedAt: 0 };
  const payments = notifiedPayments(
    [
      said('Wallet', '$4.50', { ...at, id: 'c', subtitle: 'Green Grocer' }),
      said('Wallet', '$4.50', { ...at, id: 'b', subtitle: 'Bean Bar' }),
      said('Example Bank', 'You spent $4.50', { ...at, id: 'a' }),
    ],
    'AUD',
  );

  expect(payments.map(({ notificationIds }) => notificationIds)).toEqual([
    ['a', 'b'],
    ['c'],
  ]);
});

test('Wallet names the shop of an amount that no expense can hold', () => {
  const [payment] = notifiedPayments(
    [said('Wallet', '50¢', { subtitle: 'Bean Bar', title: 'Everyday Card' })],
    'AUD',
  );

  expect(payment).toMatchObject({
    title: 'Bean Bar',
    amounts: [],
  });
});

test('a shop may start like a time, and ends with its line', () => {
  expect(title('$4.50 at 7 Amber Lane')).toBe('7 Amber Lane');
  expect(title('$4.50 at 7 am')).toBe('$4.50 at 7 am');
  expect(title('$4.50 at Bean Bar\nat 10:30')).toBe('Bean Bar');
  expect(title('$4.50 at , thank you')).toBe('$4.50 at , thank you');
  expect(title('$4.50 at , at Bean Bar')).toBe('Bean Bar');
});

test('the words that end a shop’s name can have several spaces between', () => {
  expect(title('Paid $4.50 at Bean Bar using  Visa 1234')).toBe('Bean Bar');
  expect(title('Paid $4.50 at Bean Bar ENDING  IN  1234')).toBe('Bean Bar');
});

test('whether a title is a shop goes by the title as it is shown', () => {
  const payment = (body: string, subtitle: string | null = null) =>
    notifiedPayments([said('Wallet', body, { subtitle })], 'AUD')[0];

  expect(payment('Paid $4.50 at BEAN BAR ****  1234')).toMatchObject({
    title: 'BEAN BAR **** 1234',
    shop: null,
  });
  expect(payment('$4.50', 'Visa\n1234')).toMatchObject({
    title: 'Visa 1234',
    shop: null,
  });
});

test('a subtitle that is cut inside a number is no shop', () => {
  const shop = (subtitle: string) =>
    notifiedPayments([said('Wallet', '$4.50', { subtitle })], 'AUD')[0].shop;

  expect(shop('Bean Bar 1,204 left')).toBeNull();
  expect(shop('Bean Bar 1, 204 Mill Rd')).toBe('Bean Bar 1');
});

test.each([
  // The end of a card's number, or a balance: the payment's title, and no shop.
  ['Bean Bar Card １２３４', null],
  ['BEAN BAR Card ١٢٣٤', null],
  ['BEAN BAR ••１２３４', null],
  ['BEAN BAR xx１２３４', null],
  ['BEAN BAR …۱۲۳۴', null],
  ['BEAN BAR ２０４.３３', null],
  ['BEAN BAR 204．33', null],
  ['BEAN BAR 204٫33', null],
  ['BEAN BAR ٢٠٤٫٣٣', null],
  ['Bean Bar leaving １,２０４ in it', null, 'Bean Bar leaving １'],
  ['Bean Bar ending in １２３４', null, 'Bean Bar'],
  // A card or a date behind the shop's name.
  ['Bean Bar using １２３４', 'Bean Bar'],
  ['Bean Bar on ١٢ Dec', 'Bean Bar'],
  // A number that is neither.
  ['BEAN BAR １２３４５', 'BEAN BAR １２３４５'],
  ['BEAN BAR ••１２３４５', 'BEAN BAR ••１２３４５'],
  ['BEAN BAR 4.50７', 'BEAN BAR 4.50７'],
  ['BEAN BAR 12.04.2026', 'BEAN BAR 12.04.2026'],
  ['BEAN BAR 12.04．２０２６', 'BEAN BAR 12.04．２０２６'],
  // A sign inside a word, and a name that ends before a comma with no number around it.
  ['Postcards 24', 'Postcards 24'],
  ['Bean Bar,2 coffees', 'Bean Bar'],
])(
  'in "%s" every digit counts as one, and the shop is %s',
  (behind, shop, name = shop ?? behind) => {
    expect(
      notifiedPayments(
        [said('Example Bank', `You spent $4.50 at ${behind}`)],
        'AUD',
      ),
    ).toMatchObject([{ title: name, shop }]);
  },
);

test.each([
  '１０:３０',
  '10:３０',
  '٦ pm',
  '２１ Dec',
  'Dec ２１st',
  '２１/１２/２０２６',
  '21/１２/2026',
])('"%s" is a time or a date in any digits', (when) => {
  expect(title(`$4.50 at ${when} at Bean Bar`)).toBe('Bean Bar');
});

test('a time has no third digit behind its dot, in any digits', () => {
  expect(title('$4.50 at 7.30５ Amber Lane')).toBe('7.30５ Amber Lane');
});

test('a subtitle with nothing before its comma is a shop as a whole', () => {
  const [payment] = notifiedPayments(
    [said('Wallet', '$4.50', { subtitle: ', Newtown' })],
    'AUD',
  );

  expect(payment.shop).toBe(', Newtown');
});

test('a sentence goes on behind the dot of a mark, and ends at a 。', () => {
  expect(title('You paid 500 kr. at Bean Bar')).toBe('Bean Bar');
  const other = 'Paid $4.50。at noon we meet at Bean Bar';
  expect(title(other)).toBe(other);
});

test('an "at" before the amount, or behind the next one, names no shop of it', () => {
  expect(title('Declined at Bean Bar. $4.50 is left')).toBe(
    'Declined at Bean Bar. $4.50 is left',
  );
  expect(
    notifiedPayments(
      [said('Example Bank', '$4.50 and then $2.00 at Bean Bar')],
      'AUD',
    )[0].amounts,
  ).toHaveLength(2);
});

test('a mark is that of the number it touches, though the other one is zero', () => {
  expect(numbers('0 $4.50')).toEqual([450]);
  expect(numbers('4.50$ 0')).toEqual([450]);
  expect(numbers('0$ 4.50')).toEqual([null]);
  expect(numbers('1 AUD0 AUD 5')).toEqual([null, 500]);
});

test('spaces group digits only when they group all of them', () => {
  expect(numbers('SEK 1 234 567')).toEqual([123456700]);
  expect(numbers('SEK 1 234.567 890')).toEqual([100]);
  expect(numbers('12.1 234 kr')).toEqual([23400]);
});

test('a mark that groups the decimals cannot be told', () => {
  expect(numbers("$1,234'567")).toEqual([null]);
});

test('a Chinese mark is that of a sign behind it only with a name', () => {
  expect(notificationAmounts('1,200元 $4.50', 'AUD')).toEqual([
    { amountMinor: 120000, currency: 'TWD' },
    { amountMinor: 450, currency: 'AUD' },
  ]);
});

test('a number of cents is no amount, whatever names a currency beside it', () => {
  for (const text of [
    '99¢ USD',
    'USD 99¢',
    '99￠ USD',
    '€ 99 ¢',
    'US 99¢',
    '¢99',
  ])
    expect([text, numbers(text)]).toEqual([text, [null]]);
  expect(numbers('99¢, $4.50')).toEqual([null, 450]);
  expect(numbers('GH¢12.00')).toEqual([1200]);
  expect(numbers('ＧＨ ￠12.00')).toEqual([1200]);
});

test('a character that makes a number larger counts at the number, or before a mark', () => {
  for (const text of [
    ...['3千元', '3仟元', '5百元', '5佰元', '3亿元', '2兆元', '1.5 億元'],
    ...['NT$500百貨公司', '1萬 500元'],
  ])
    expect([text, numbers(text)]).toEqual([text, [null]]);
  expect(numbers('NT$500 千葉火鍋')).toEqual([50000]);
  expect(numbers('NT$500 萬家福')).toEqual([50000]);
  expect(numbers('遠百 500元')).toEqual([50000]);
});

test('a time with dots is no shop, and its dots end no sentence before another at', () => {
  expect(title('$4.50 at 6 a.m. at Bean Bar')).toBe('Bean Bar');
  expect(title('$4.50 at 6:30 p.m. at Bean Bar')).toBe('Bean Bar');
  expect(title('$4.50 today, 6 p.m. at Bean Bar')).toBe('Bean Bar');
  for (const text of [
    '$4.50 at 11 A.M.',
    '$4.50 at 6 p.m. Find us at Bean Bar',
  ])
    expect(title(text)).toBe(text);
  expect(
    notifiedPayments(
      [said('Example Bank', '$4.50 at Bean Bar at 6 p.m. You have $20.00.')],
      'AUD',
    )[0].amounts,
  ).toEqual([{ amountMinor: 450, currency: 'AUD' }]);
});

test('a line break does not join two pieces of a number', () => {
  expect(numbers('Card 123\n500 kr')).toEqual([50000]);
  expect(numbers('Card 1234\n1 500 kr')).toEqual([150000]);
});

test('behind a digit a tab is no space: what follows can be the rest of a date', () => {
  expect(numbers('11\t1 500 kr')).toEqual([50000]);
  expect(numbers('11 1 500 kr')).toEqual([150000]);
});

test('a state is one only before a sign', () => {
  const currency = (text: string) =>
    notificationAmounts(text, 'USD')[0]?.currency;

  expect(currency('SPRINGDALE AR $4.50')).toBe('USD');
  expect(currency('4,50 $ CA')).toBe('CAD');
  expect(currency('CA$4.50')).toBe('CAD');
});

test('a sign with what is beside it is one mark only when it can name that currency', () => {
  const amounts = (text: string) =>
    notificationAmounts(text, 'AUD').map(
      (amount) => amount && `${amount.amountMinor} ${amount.currency}`,
    );

  expect(amounts('1234 USD $45')).toEqual(['4500 USD']);
  // Behind the sign, and with the number that it touches on either side.
  expect(amounts('1234 $ USD45')).toEqual(['4500 USD']);
  expect(amounts('45 $ USD 1234')).toEqual(['4500 USD']);
  // It touches both numbers, or neither and has no space in it.
  expect(amounts('1234新臺幣$1,200')).toEqual(['123400 TWD', '120000 TWD']);
  expect(amounts('1234 新臺幣$ 1,200')).toEqual(['123400 TWD', '120000 TWD']);
  expect(amounts('1234USD $45')).toEqual(['123400 USD', '4500 USD']);
  expect(amounts('20.00 新臺幣$640')).toEqual(['2000 TWD', '64000 TWD']);
  // The one that has the mark can be zero, and one that shares it can have another.
  expect(amounts('$0.00 AUD 12 Dec')).toEqual([null]);
  expect(amounts('Card 1234 AUD $ 0.00')).toEqual([null]);
  expect(amounts('12.00 USD $18.40 AUD')).toEqual(['1200 USD', '1840 AUD']);
  // A code goes with the sign in front of the first number: an abbreviation does not.
  expect(amounts('$45 NTD 1234')).toHaveLength(2);
  expect(amounts('美金45 USD 1234')).toHaveLength(2);
});

test('every space counts between a mark and a number, and beside a sign', () => {
  for (const space of [' ', '\u00A0', '\u202F', '\u3000'])
    expect([
      numbers(`1234${space}$4.50`),
      numbers(`4.50$${space}1234`),
      notificationAmounts(`US${space}$4.50`, 'AUD')[0]?.currency,
    ]).toEqual([[450], [450], 'USD']);
});

test('capitals beside a sign with a space between are a whole word', () => {
  const currency = (text: string) =>
    notificationAmounts(text, 'AUD')[0]?.currency;

  expect(currency('12,00 $ US')).toBe('USD');
  expect(currency('12,00 $ USed')).toBe('AUD');
  expect(currency('paidUS $12.00')).toBe('AUD');
});

test('a long text of nothing but amounts and shops is read at once', () => {
  const text = '$1 at a. $2 at a. '.repeat(284);
  const start = performance.now();
  expect(title(text)).toBe('a');
  expect(performance.now() - start).toBeLessThan(200);
});

/** What `pattern`, one alternative of the pattern of an amount, stands for. */
function* written(pattern: string): Generator<string> {
  const part = /^(?:\(\?:([^()]*)\)|\[([^\]]*)\]|\\?(.))(\??)/u.exec(pattern);
  if (!part) return yield '';
  const [whole, group, characters, one, optional] = part;
  for (const rest of written(pattern.slice(whole.length))) {
    if (optional) yield rest;
    for (const choice of group?.split('|') ?? characters ?? one)
      for (const start of group ? written(choice) : [choice])
        yield start + rest;
  }
}

test('every mark that makes a notification a payment names a currency', () => {
  const found = `${ABBREVIATIONS}|${WORDS}|${SHORT}|[元圓圆幣币]`
    .replaceAll(/\\u(....)/g, (_, code: string) =>
      String.fromCharCode(parseInt(code, 16)),
    )
    .split(/\|(?![^()]*\))/)
    // Any two letters of Arabic: LEDGER-690.1 has more pairs than there are currencies.
    .filter((pattern) => !pattern.includes('\u0621'))
    .flatMap((pattern) => [...written(pattern)]);

  expect(found).toEqual(
    expect.arrayContaining(['Bs.D', 'CFPF', 'F CFA', 'NTD', 'euro', 'щ.д']),
  );
  expect(
    found.filter((mark) => !notificationAmounts(`12.00 ${mark}`, null)[0]),
  ).toEqual([]);
});
