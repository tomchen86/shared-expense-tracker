import {
  notifiedPayments,
  type PaymentNotification,
} from '@shared-expense/domain';

// Which shop a payment was at, as far as its notifications say that a text is one. Every
// notification, card and shop here is made up.

type Texts = Partial<Omit<PaymentNotification, 'id' | 'arrivedAt'>>;

/** The payments that notifications with these texts tell of, each a minute after the one before. */
const paymentsOf = (...notifications: Texts[]) =>
  notifiedPayments(
    notifications.map((texts, index) => ({
      id: `00000000-0000-4000-8000-00000000000${index + 1}`,
      arrivedAt: Date.UTC(2026, 10, 18, 1, index),
      utcOffsetMinutes: 660,
      regionCurrency: 'AUD',
      app: null,
      title: null,
      subtitle: null,
      body: null,
      longText: null,
      ...texts,
    })),
    'AUD',
  );

/** The shop of each of them. */
const shopsOf = (...notifications: Texts[]) =>
  paymentsOf(...notifications).map(({ shop }) => shop);

const bank = (body: string, title: string | null = null): Texts => ({
  app: 'Example Bank',
  title,
  body,
});
const pay = (body: string): Texts => ({ app: 'Example Pay', body });

test('[LEDGER-731.2] is the shop that the notification says is one', () => {
  expect(
    shopsOf({
      app: 'Wallet',
      title: 'Everyday Card',
      subtitle: 'Bean Bar, Newtown',
      body: '$4.50',
    }),
  ).toEqual(['Bean Bar']);
  expect(
    shopsOf(bank('You spent $18.40 at Green Grocer using your Everyday Card.')),
  ).toEqual(['Green Grocer']);
});

test('[LEDGER-731.2] is none for a title that only happens to be there', () => {
  const read = [
    bank('You spent $4.50 today'),
    bank('您的卡片於 12/21 在阿明麵店消費新臺幣1,200元'),
    // The name of a shop, but nothing says so.
    bank('$4.50', 'Green Grocer'),
    bank('$4.50'),
  ].flatMap((notification) => paymentsOf(notification));

  expect(read.map(({ title, shop }) => ({ title, shop }))).toEqual([
    { title: 'You spent $4.50 today', shop: null },
    { title: '您的卡片於 12/21 在阿明麵店消費新臺幣1,200元', shop: null },
    { title: 'Green Grocer', shop: null },
    { title: 'Example Bank', shop: null },
  ]);
});

test('[LEDGER-731.2] is what any of a payment’s notifications says', () => {
  expect(
    shopsOf(pay('You spent $4.50 today'), bank('You spent $4.50 at Bean Bar')),
  ).toEqual(['Bean Bar']);
  expect(
    shopsOf(pay('You spent $4.50 today'), bank('Purchase of $4.50')),
  ).toEqual([null]);
});

test('[LEDGER-731.2] is told without the amount, but not when two shops are named', () => {
  expect(shopsOf(bank('You spent $4.50 and earned $0.45 at Bean Bar'))).toEqual(
    ['Bean Bar'],
  );
  expect(
    shopsOf(bank('Paid $4.50 at Bean Bar. Refund of $2.00 at Green Grocer')),
  ).toEqual([null]);
});

describe('a title that can hold the end of a card’s number, a balance or a card', () => {
  test.each([
    'Bean Bar using Everyday Visa 1234',
    'Bean Bar (ending in 1234)',
    'Bean Bar from Everyday Account 1234',
    'Bean Bar from Savings 1234',
    'Bean Bar (Visa 1234)',
    'Bean Bar with Everyday Card ••1234',
    'BEAN BAR Card xx1234',
    'BEAN BAR ••1234',
    'BEAN BAR * 1234',
    'BEAN BAR …1234',
    'BEAN BAR … 1234',
    'BEAN BAR ..1234',
    'BEAN BAR (...1234)',
    'BEAN BAR XX 1234',
    'BEAN BAR *12',
    'BEAN BAR Avl Bal $204.33',
    'BEAN BAR Balance JPY 900',
    'Bean Bar leaving 204.33 in Everyday Account',
    'Card House 12',
  ])('[LEDGER-731.2] is no shop behind "at": %s', (title) => {
    expect(paymentsOf(bank(`You spent $4.50 at ${title}`))).toMatchObject([
      { title, shop: null },
    ]);
  });

  test.each([
    ['BEAN BAR Avl Bal $1,204.33', 'BEAN BAR Avl Bal $1'],
    ['Bean Bar leaving $1,204.33', 'Bean Bar leaving $1'],
    ['Bean Bar leaving 1,204.33 in Everyday Account', 'Bean Bar leaving 1'],
  ])(
    '[LEDGER-731.2] is no shop when it ends inside a number: %s',
    (text, title) => {
      expect(paymentsOf(bank(`You spent $4.50 at ${text}`))).toMatchObject([
        { title, shop: null },
      ]);
    },
  );

  test.each([
    [
      'Bean Bar from Everyday Account ending in 1234',
      'Bean Bar from Everyday Account',
    ],
    ['Bean Bar with Maestro ending in 1234', 'Bean Bar with Maestro'],
    ['BEAN BAR Everyday Card ending 1234', 'BEAN BAR Everyday Card'],
    ['BEAN BAR EVERYDAY CARD ENDING IN 1234', 'BEAN BAR EVERYDAY CARD'],
  ])(
    '[LEDGER-731.2] is no shop when it ends before the end of a number: %s',
    (text, title) => {
      expect(paymentsOf(bank(`You spent $4.50 at ${text}`))).toMatchObject([
        { title, shop: null },
      ]);
    },
  );

  test.each([
    'Bean Bar using Visa ending in 1234',
    'Bean Bar with Visa ending in 1234',
    'Bean Bar on Visa 1234',
    'Bean Bar on card ending 1234',
    'Bean Bar from Account 1234',
  ])('[LEDGER-731.2] is the shop once the card is cut off: %s', (text) => {
    expect(shopsOf(bank(`You spent $4.50 at ${text}`))).toEqual(['Bean Bar']);
  });

  test.each([
    'card',
    'cards',
    'Visa',
    'MASTERCARD',
    'Amex',
    'EFTPOS',
    'debit',
    'credit',
    'account',
    'accounts',
    'Savings',
    'Acct',
    'A/C',
    'ending',
    'available',
    'avail',
    'Avl',
    'bal',
  ])('[LEDGER-731.2] is no shop with a digit behind the word %s', (word) => {
    const title = `BEAN BAR ${word} no 1234`;

    expect(shopsOf(bank(`You spent $4.50 at ${title}`))).toEqual([null]);
    expect(shopsOf(bank(`You spent $4.50 at BEAN BAR ${word}`))).toEqual([
      `BEAN BAR ${word}`,
    ]);
  });

  test.each([
    'Card ending 1234',
    'Everyday Card ••1234',
    'Everyday Card *1234',
    'Everyday …1234',
    'Everyday ... 1234',
  ])('[LEDGER-731.2] is no shop as the subtitle %s', (subtitle) => {
    expect(paymentsOf({ subtitle, body: '$4.50' })).toMatchObject([
      { title: subtitle, shop: null },
    ]);
  });

  test.each([
    '7-Eleven',
    'STARBUCKS 45678',
    'GREEN GROCER 1234 SYDNEY',
    'BALANCE YOGA 1234 SYDNEY',
    'MAXX CAFE 1234',
    'ELM MAXX 1234',
    'ELM MAXX1234',
    'ELM ORDERS US*2K4AB1',
    'ELM ORDERS *12345',
    'ELM NO.1234',
    'ELM …12345',
    'PAY *BEAN BAR',
    'PAY *7 STARS',
    '1234 Card House',
    'Card House',
    'Visa Cafe',
    'The Credit Union Bar',
    'Pier 9',
  ])('[LEDGER-731.2] is not what a shop’s own name is: %s', (name) => {
    expect(shopsOf(bank(`You spent $4.50 at ${name}`))).toEqual([name]);
    expect(shopsOf({ subtitle: `${name}, Newtown`, body: '$4.50' })).toEqual([
      name,
    ]);
  });
});

describe('the title of a notification in Google Wallet’s form', () => {
  const bodies = ['$4.50 with Everyday Card', '$4.50 – Everyday Card ••1234'];

  test.each(['BEAN BAR', 'BEAN BAR 1234'])(
    '[LEDGER-731.2] is the shop: %s',
    (title) => {
      for (const body of bodies)
        expect(paymentsOf(bank(body, title))).toMatchObject([
          { title, shop: title },
        ]);
    },
  );

  test.each([
    'BEAN BAR Card 1234',
    'BEAN BAR ••1234',
    'BEAN BAR Avl Bal 204.33',
  ])(
    '[LEDGER-731.2] is no shop with a card’s digits or a balance: %s',
    (title) => {
      for (const body of bodies)
        expect(paymentsOf(bank(body, title))).toMatchObject([
          { title, shop: null },
        ]);
    },
  );
});

describe('the longer text in the body’s place', () => {
  test('[LEDGER-731.2] names the shop behind "at"', () => {
    expect(
      paymentsOf({
        ...bank('You spent $4.50'),
        longText: 'You spent $4.50 at Bean Bar using your Everyday Card.',
      }),
    ).toMatchObject([{ title: 'Bean Bar', shop: 'Bean Bar' }]);
  });

  test.each([
    ['You spent $4.50', 'BEAN BAR Card xx1234', 'BEAN BAR Card xx1234'],
    // The title ends inside the number, which goes on in the longer text alone.
    [
      'You spent $4.50',
      'Bean Bar leaving 1,204.33 in Everyday Account',
      'Bean Bar leaving 1',
    ],
    [
      'You spent $4.50',
      'Bean Bar from Everyday Account ending in 1234',
      'Bean Bar from Everyday Account',
    ],
    ['Card purchase', 'BEAN BAR Avl Bal $204.33', 'BEAN BAR Avl Bal $204.33'],
  ])(
    '[LEDGER-731.2] names no shop with a card or a balance behind it: %s, %s',
    (body, behindAt, title) => {
      expect(
        paymentsOf({
          ...bank(body),
          longText: `You spent $4.50 at ${behindAt}`,
        }),
      ).toMatchObject([{ title, shop: null }]);
    },
  );
});
