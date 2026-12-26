import {
  tellsOfNoPayment,
  type PaymentNotification,
} from '@shared-expense/domain';

// Which of a bank's or a payment app's notifications with an amount tell of no payment, by their
// words: a refund, money that came in, a transfer. Every sentence, bank, card and shop here is made
// up, in the manner of those in Australia and in Taiwan.

type Texts = Partial<
  Pick<PaymentNotification, 'app' | 'title' | 'subtitle' | 'body' | 'longText'>
>;

const asked = (texts: Texts) =>
  tellsOfNoPayment({
    regionCurrency: 'AUD',
    app: 'Example Bank',
    title: null,
    subtitle: null,
    body: null,
    longText: null,
    ...texts,
  });

/** Those of `bodies` that tell of no payment. */
const noPayments = (bodies: readonly string[]) =>
  bodies.filter((body) => asked({ body }));

const expectAll = (bodies: readonly string[]) =>
  expect(noPayments(bodies)).toEqual(bodies);

/**
 * That none of `bodies` counts, and that this is not because nothing ever does: each stands beside
 * a refund.
 */
const expectNone = (bodies: readonly string[]) =>
  expect(noPayments(['Refund of $12.00', ...bodies])).toEqual([
    'Refund of $12.00',
  ]);

test('[LEDGER-759.1] knows a refund, money that came in and a transfer in English', () => {
  expectAll([
    'Refund of $12.00 from Bean Bar',
    'A REFUND of $12.00 is on its way',
    '$500.00 deposited to Everyday Account',
    'Transaction: $500.00 deposit',
    '$2,400.00 was credited to your account',
    'Direct credit of $2,400.00 from Example Pty Ltd',
    'You received $20.00 from Sam',
    'Transfer of $50.00 to Savings complete',
    'You transferred $50.00 to Sam',
    'Sam sent you $20.00',
    'You got paid $2,400.00 by Example Pty Ltd',
    'Salary $2,400.00 from Example Pty Ltd',
  ]);
});

test('[LEDGER-759.1] knows them in Chinese, in both scripts', () => {
  expectAll([
    '已退款新臺幣499元',
    '刷退成功 NT$499',
    '薪資入帳 新臺幣50,000元',
    '您的帳戶存入新臺幣1,000元',
    '您收到 NT$200，來自小美',
    '收款成功 NT$200',
    '轉帳成功 NT$500',
    '匯款成功 NT$3,000',
    '交易通知：退款 NT$499',
    '跨行转账 1,000.00元',
    '已入账 88.00元',
    '範例公司 薪資 NT$50,000',
    '薪資轉帳 NT$50,000',
    '小美向你付款 NT$200',
    '小美向您付款 NT$200',
  ]);
});

test('[LEDGER-759.1] takes a word of a payment that belongs to one of these for no payment', () => {
  expectAll([
    'Sam paid you $20.00',
    "You've been paid $2,400.00",
    'You’ve been paid $2,400.00',
    'Interest of $1.20 paid into your account',
    'Payment received: $20.00 from Sam',
    'You received a payment of $20.00 from Sam',
    'Purchase reversed: $4.50 at Bean Bar',
    '信用卡刷卡退款通知：新臺幣499元',
    '您的消費已退款，新臺幣499元',
    '收到付款 NT$200',
    '收到一筆付款 NT$200',
    '小美付款給您 NT$200',
    '付款人小美 轉入 NT$200',
    '消費回饋 NT$30 已入帳',
    '刷卡金 NT$100 已入帳',
  ]);
});

test('[LEDGER-759.1] knows a payment beside them, in English and in Chinese', () => {
  expectNone([
    'Your purchase of $4.50 at Bean Bar was refunded',
    'Paid $4.50 at Transfer Cafe',
    'You spent $4.50 at Bean Bar. $2.00 deposited to Savings',
    'You were charged $50.00: deposit for Example Hotel',
    '您的信用卡消費新臺幣500元，將於次月入帳',
    '店家已收到您的付款 NT$200',
    '以轉帳方式繳費 NT$650',
    '刷卡金額 NT$500，次日入帳',
    '消费 88.00元，积分已入账',
  ]);
});

test('[LEDGER-759.1] knows a payment that is taken from an account', () => {
  expectNone([
    'BPAY transfer of $210.00 to Example Energy is complete',
    'Direct debit transfer of $65.00 to Example Gym',
    'Direct debits of $65.00 were transferred to Example Gym',
    '範例電力 電費 NT$1,350 已轉帳扣繳成功',
    '您的電話費新臺幣499元已由帳戶轉帳代繳',
    '學費 NT$12,000 已轉帳繳納',
    '停車費 60.00元 已转账缴清',
    '簽帳 NT$1,200，將於 3 日內入帳',
    'NT$1,200 已授權，將於 3 日內入帳',
    '信用卡交易 NT$1,200，將於 3 日內入帳',
  ]);
});

test('[LEDGER-759.1] passes over a word that says something else where it stands', () => {
  expectNone([
    // When it is charged, or its points come.
    '阿明麵店 NT$1,200，入帳日 12/28',
    '阿明麵店 NT$1,200，點數將於次月入帳',
    '阿明麵店 NT$1,200，點數將於次日入帳',
    '阿明麵店 NT$1,200，點數預計入帳',
    '阿明面馆 88.00元，积分预计入账',
    // Who gets the money.
    '收款單位：範例電力 NT$1,350',
    '收款機構：範例電力 NT$1,350',
    '收款者：阿明麵店 NT$120',
    '阿明麵店已收款 NT$120',
    '店家已收到款項 NT$120',
    '商家收到款項 NT$120',
    '商家已收到付款 NT$120',
    '$15.00 received by Bean Bar',
    // How to give it back.
    '阿明麵店 NT$85。如有退款需求請洽店家',
    '阿明麵店 NT$85。如需退貨，憑發票',
    '阿明麵店 NT$85。如欲退費，憑發票',
    '阿明麵店 NT$85。可於 7 日內辦理退貨',
    '阿明麵店 NT$85。退貨請洽店家',
    // Which account it was, and what a shop sent.
    '薪資帳戶 於阿明麵店 NT$85',
    '薪資轉帳戶 於阿明麵店 NT$85',
    'Salary account: $4.50 at Bean Bar',
    'Bean Bar sent you a receipt for $4.50',
    'Bean Bar sent you an e-receipt for $4.50',
    'Bean Bar sent you your receipt for $4.50',
  ]);
});

test('[LEDGER-759.1] does not pass over one that says so, beside such a word', () => {
  expectAll([
    '已退款 NT$499，將於次月入帳',
    '您已收到款項 NT$200',
    '退款 NT$499 已存入薪資帳戶',
    'Refund of $12.00 received by Example Bank',
  ]);
});

test('[LEDGER-759.1] takes what says neither for a payment', () => {
  expectNone([
    '$4.50 at Bean Bar',
    'Direct debit of $65.00 to Example Gym',
    'You sent $20.00 to Sam',
    'Your balance is $100.00',
    'Refundable bond of $50.00 held',
    '交易成功 收款方：範例咖啡 NT$95',
    '交易金額 NT$95',
  ]);
});

test('[LEDGER-759.1] looks at all four texts together, and at none that is missing', () => {
  const refunds: Texts[] = [
    { title: 'Refund', body: '$12.00' },
    { subtitle: 'Refund', body: '$12.00' },
    { body: '$12.00', longText: '$12.00 refunded to your card' },
  ];
  expect(refunds.map(asked)).toEqual([true, true, true]);

  const payments: Texts[] = [
    { title: 'Deposit', body: '$50.00', longText: 'You paid $50.00' },
    { title: 'Purchase', subtitle: 'Transfer Cafe', body: '$4.50' },
  ];
  expect(payments.map(asked)).toEqual([false, false]);
});

test('[LEDGER-759.1] does not look at the app’s name, also where a text has it', () => {
  // The names of payment apps have such words in them.
  expect(
    asked({
      app: '範例支付',
      title: '範例支付',
      body: '範例支付：已退款新臺幣499元',
    }),
  ).toBe(true);
  expect(
    asked({
      app: 'Example Transfer',
      title: 'Example Transfer',
      body: '$4.50 at Bean Bar',
    }),
  ).toBe(false);
  expect(asked({ app: 'Example Transfer', body: '$4.50 at Bean Bar' })).toBe(
    false,
  );
  for (const app of [null, ''])
    expect(asked({ app, body: 'Refund of $12.00' })).toBe(true);
});

test('[LEDGER-759.1] takes what is in Google Wallet’s form for a payment, whatever its shop is called', () => {
  const app = 'Google Wallet';
  const title = 'TRANSFER STATION CAFE';
  expect(asked({ app, title, body: '$4.50 with Everyday Card' })).toBe(false);
  // The same shop in a bank's sentence that has no word of a payment.
  expect(asked({ title, body: '$4.50, Everyday Card' })).toBe(true);
});
