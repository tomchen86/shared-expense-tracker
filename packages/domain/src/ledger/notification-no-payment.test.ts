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
