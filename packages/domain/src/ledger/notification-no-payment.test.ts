import { tellsOfNoPayment } from './notification-no-payment';
import type { PaymentNotification } from './notified-payments';

// What the acceptance tests leave open. Every notification, card and shop here is made up.

const asked = (body: string, texts: Partial<PaymentNotification> = {}) =>
  tellsOfNoPayment({
    regionCurrency: null,
    app: 'Example Bank',
    title: null,
    subtitle: null,
    body,
    longText: null,
    ...texts,
  });

test('a word that is passed over leaves the word of a payment beside it', () => {
  expect(asked('Payment received by Bean Bar: $15.00')).toBe(false);
  // Without its "Payment", the shop's name would make it a transfer.
  expect(asked('Payment received by Transfer Cafe: $15.00')).toBe(false);
  expect(asked('商家已收到付款 NT$120，轉帳成功')).toBe(false);
  expect(asked('轉帳 NT$120，刷卡金額 NT$85')).toBe(false);
});

test('no word is made of the end of one text and the start of the next', () => {
  // "Payment" says that there is one, unless "received" stands behind it in the same text.
  const title = 'Payment';
  expect(asked('Received: $15.00', { title })).toBe(false);
  expect(asked('Payment\n received: $15.00')).toBe(true);
});

test('an app’s name takes no part of a word with it', () => {
  const app = 'Pay';
  expect(asked('Payment of $65.00 transferred to Example Gym', { app })).toBe(
    false,
  );
  expect(asked('Paid with Pay: $4.50 at Transfer Cafe', { app })).toBe(false);
});

test('an app’s name is found with its signs, in capitals or not and in simplified characters', () => {
  const said = (app: string, body: string) => asked(body, { app });
  expect(said('範例+支付 (Pay)', '範例+支付 (PAY)：已退款 NT$499')).toBe(true);
  expect(said('范例签账', '范例签账：已退款 499.00元')).toBe(true);
  // One that is not the name leaves the word of a payment in it.
  expect(said('範例.支付', '範例+支付：已退款 NT$499')).toBe(false);
});

test('a fee that is given back is no payment', () => {
  expect(asked('學費繳費已退還 NT$12,000')).toBe(true);
  expect(asked('代繳退款 NT$499')).toBe(true);
});

// Each word of the spec's lists by itself: the acceptance tests have sentences with some of them.

const REFUND = ['refund', 'refunds', 'refunded', 'reversal', 'reversed'];
const REFUND_IN_CHINESE =
  '退款 退費 退刷 刷退 退貨 退回 退還 退费 退货 退还'.split(' ');
const PAID = [
  ...['paid', 'spent', 'purchase', 'purchases', 'purchased', 'payment'],
  ...['payments', 'charged', 'bought', 'bpay', 'direct debit', 'direct debits'],
];
const PAID_IN_CHINESE = (
  '付款 消費 刷卡 扣款 支付 購買 簽帳 授權 信用卡交易 繳費 代繳 ' +
  '消费 购买 签账 授权 缴费 代缴'
).split(' ');

/** Those of `words` that `isWrong` holds for: none, when each is read as the list says. */
const wrong = (words: string[], isWrong: (word: string) => boolean) =>
  words.filter(isWrong);

test('each word that says that there is no payment does so by itself', () => {
  const words = [
    ...REFUND,
    ...['credited', 'direct credit', 'deposit', 'deposits', 'deposited'],
    ...['received', 'transfer', 'transfers', 'transferred', 'salary'],
    ...['paid you', 'paid into', 'paid to your account', 'you’ve been paid'],
    ...["you've been paid", 'you have been paid', 'you were paid', 'got paid'],
    ...['sent you', 'received payment', 'received a payment', 'refund payment'],
    ...REFUND_IN_CHINESE,
    ...'入帳 入账 入帐 入賬 收到 收款 收到付款 收到一筆付款 收到一笔付款'.split(
      ' ',
    ),
    ...'轉帳 转账 薪資 薪资 存入 轉入 轉出 匯入 匯出 匯款 转入 汇出'.split(' '),
    ...'付款給你 付款給您 付款给你 向你付款 向您付款'.split(' '),
    ...'消費回饋 消费回馈 刷卡回饋 刷卡回馈 刷卡金'.split(' '),
  ];
  expect(wrong(words, (word) => !asked(`$12.00 ${word}`))).toEqual([]);
});

test('each word of a payment says that there is one, but not right before a refund', () => {
  for (const [paid, refunds, between] of [
    [PAID, [...REFUND, 'received'], [' ']],
    [PAID_IN_CHINESE, REFUND_IN_CHINESE, ['', '已']],
  ]) {
    expect(
      wrong(paid, (word) => asked(`${word} $12.00 ${refunds[0]}`)),
    ).toEqual([]);
    const together = paid.flatMap((word) =>
      refunds.flatMap((refund) => between.map((each) => word + each + refund)),
    );
    expect(wrong(together, (words) => !asked(`${words} $12.00`))).toEqual([]);
  }
});

test('each word that is passed over is of neither list', () => {
  const words = [
    ...['received by', 'sent you a', 'sent you an', 'sent you your'],
    'salary account',
    ...REFUND_IN_CHINESE.flatMap((word) => [
      ...['如需', '如有', '如欲', '辦理', '办理'].map((each) => each + word),
      ...['請', '请'].map((each) => word + each),
    ]),
    ...'次月入帳 次日入帳 預計入帳 预计入账 入帳日 入账日'.split(' '),
    ...['店', '店家', '商家'].flatMap((shop) =>
      ['收到', '收款', '已收到', '已收款'].map((word) => shop + word),
    ),
    ...[...'人方店商特帳戶單機者账户单机'].map((each) => `收款${each}`),
    ...'轉帳戶 转账户 薪資帳戶 薪資轉帳戶 薪资账户 刷卡金額 刷卡金额'.split(
      ' ',
    ),
  ];
  expect(wrong(words, (word) => asked(`$12.00 ${word}`))).toEqual([]);
  // The last two have a word of a payment. The others leave a refund what it is.
  expect(
    wrong(words.slice(0, -2), (word) => !asked(`${word} $12.00 refund 退款`)),
  ).toEqual([]);
  expect(asked('付款方小美 $12.00 轉入')).toBe(true);
});

test('a word is a whole one, also where it stands beside another', () => {
  expect(asked('Prepaid card: refund of $12.00')).toBe(true);
  expect(asked('Received Byron Bay gift card of $12.00')).toBe(true);
  expect(asked('Sam sent you another $12.00')).toBe(true);
  expect(asked('Salary accounting: $12.00')).toBe(true);
});

test('an app’s name is trimmed, and one without a letter takes nothing apart', () => {
  expect(asked('支付：已退款 NT$499', { app: ' 支付 ' })).toBe(true);
  for (const app of [null, '', ' '])
    expect(asked('Direct credit of $12.00', { app })).toBe(true);
});
