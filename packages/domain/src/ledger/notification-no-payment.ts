import { isGoogleWallets, type PaymentNotification } from './notified-payments';

// The words of LEDGER-759.1, in small letters and traditional characters, as `plain` makes the
// texts. A space stands for any spaces.

/** The payments' words. In front of a refund, that of 繳 can have another character, as 繳費. */
const PAID =
  'paid|spent|purchase[sd]?|payments?|charged|bought|bpay|direct debits?';
const PAID_IN_CHINESE =
  '付款(?![人方])|消費|刷卡|扣款|支付|購買|簽帳|授權|信用卡交易|繳[\u4E00-\u9FFF]?';

/** Not between two letters from A to Z: a word starts and ends there. */
const EDGE = '(?!(?<=[a-z])[a-z])';

const words = (...list: string[]) =>
  new RegExp(
    `${EDGE}(?:${list.join('|')})${EDGE}`
      .replace(/ +/g, String.raw`\s+`)
      .replace(/'/g, "['’]"),
  );

const payment = words(PAID, PAID_IN_CHINESE);

/**
 * What says that there is no payment, each with the word of a payment that is part of it or stands
 * right before it. A word that is passed over leaves that one where it is, so that it counts.
 */
const noPayment = words(
  `(?:(?:${PAID}) )?(?:refund(?:s|ed| payment)?|reversal|reversed|received(?! by${EDGE})(?: (?:a )?payment)?)`,
  'credited|direct credit|deposit(?:s|ed)?|transfer(?:s|red)?',
  "paid (?:you|into|to your account)|you(?:'ve| have) been paid|you were paid|got paid",
  `sent you(?! (?:an?|your)${EDGE})|salary(?! account${EDGE})`,
  `(?:(?:${PAID_IN_CHINESE})已?)?(?<!如[需有欲]|辦理)(?:退[款費刷貨回還]|刷退)(?!請)`,
  '(?<!次月|次日|預計)入帳(?!日)',
  '(?<!(?:店家?|商家)已?)(?:收到(?:(?:一筆)?付款)?|收款(?![人方店商特帳戶單機者]))',
  '轉帳(?!戶)|薪資(?!轉?帳戶)',
  '存入|轉入|轉出|匯入|匯出|匯款|付款給[你您]|向[你您]付款|消費回饋|刷卡回饋|刷卡金(?!額)',
);

// The simplified characters of these words, and 賬, each above the one that they are written with.
const OTHERS = '费货还办请账帐賬预计单机户转资汇给馈额购买签权缴笔';
const WRITTEN = '費貨還辦請帳帳帳預計單機戶轉資匯給饋額購買簽權繳筆';
const other = new RegExp(`[${OTHERS}]`, 'g');

const plain = (text: string | null) =>
  (text ?? '')
    .toLowerCase()
    .replace(other, (character) => WRITTEN[OTHERS.indexOf(character)]);

/**
 * Whether the words of a notification say that it tells of no payment, but of a refund, of money
 * that came in or of a transfer (LEDGER-759.1). One in Google Wallet's form is a payment, whatever
 * its shop is called. Only Android's are asked (LEDGER-760.1).
 */
export function tellsOfNoPayment(
  notification: Pick<
    PaymentNotification,
    'regionCurrency' | 'app' | 'title' | 'subtitle' | 'body' | 'longText'
  >,
): boolean {
  const { app, title, subtitle, body, longText } = notification;
  const texts = [title, subtitle, body, longText].map(plain);
  // The name of a payment app often has such a word in it.
  const name = plain(app).trim();
  const appsName = words(name.replace(/[\\^$.*+?()[\]{}|]/g, String.raw`\$&`));
  const said = name ? texts.flatMap((text) => text.split(appsName)) : texts;
  const rest = said.flatMap((text) => text.split(noPayment));
  return (
    rest.length > said.length &&
    !rest.some((text) => payment.test(text)) &&
    !isGoogleWallets(notification)
  );
}
