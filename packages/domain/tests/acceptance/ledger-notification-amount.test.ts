import {
  NOTIFICATION_AMOUNT_PATTERN,
  NOTIFICATION_TEXT_LIMIT,
  currencyCodes,
  hasNotificationAmount,
} from '@shared-expense/domain';

// What the app keeps of the notifications that a phone's automation hands it: those with an
// amount in one of their texts. Every notification, card and shop here is made up.

/** The texts of `texts` that hold an amount. */
const withAmount = (texts: readonly string[]) =>
  texts.filter(hasNotificationAmount);

/** `text` between the marks that a phone in a language written from the right puts around it. */
const RIGHT_TO_LEFT = '\u200F';

const expectAll = (texts: readonly string[]) =>
  expect(withAmount(texts)).toEqual(texts);

const expectNone = (texts: readonly string[]) =>
  expect(withAmount(texts)).toEqual([]);

describe('LEDGER-689.1', () => {
  test('[LEDGER-689.1] finds an amount in front of a currency’s mark and behind it', () => {
    expectAll([
      '$4.50',
      '$ 4.50',
      '-$4.50',
      '$-4.50',
      '4,50 €',
      '4,50€',
      'AUD 4.50',
      'AUD4.50',
      '4.50 AUD',
      '4.50AUD',
      '1 000,00 kr',
      '₹1,20,000.00',
      'CHF 1’200.00',
      '刷卡120元',
      'You paid $4.50 at Bean Bar.',
      'Bean Bar\n$4.50\nThank you',
    ]);
  });

  test('[LEDGER-689.1] finds none in a number without a mark, whatever stands around it', () => {
    expectNone([
      'Your code is 482915',
      'Your code is 482915.',
      '482915 is your code',
      '482 915 is your code',
      'Use 482915 to sign in to Example Bank',
      'G-482915 is your code',
      'OTP: 482915',
      'PIN 4829',
      '驗證碼 482915，10 分鐘內有效',
      '您的驗證碼為482915',
      '認証コードは 482915 です',
      '인증번호 482915 입니다',
      'Card ending 1234',
      'Paid 4.50 at Bean Bar',
      '4.50',
      '1,200.00',
      '10:30',
      '50% off',
      '會員卡已使用',
      'Card used',
      '$',
      'AUD',
      '',
    ]);
    expectAll(['482915 AUD', 'Card ending 1234: $4.50']);
  });

  test('[LEDGER-689.1] finds none in a number whose digits are all zero', () => {
    expectNone(['$0', '$0.00', '$ 0.00', '0,00 €', 'AUD 0.00', '000 kr']);
    expectNone(['0 000 kr', 'R0.00', '0.00 R', '0元']);
    expectAll(['$0.05', '0,05 €', '0.50 AUD', 'R0.05', '0.05 R']);
    // Round thousands: what stands beside the mark is the zeros of a number above zero.
    expectAll([
      ...['1,000 AUD', '1.000 kr', '1’000 CHF', "1'000 CHF", '1 000 kr'],
      ...['3\u00A0000,00 €', '1\u202F000 kr', '１，０００円', '５．００円'],
      ...['١٬٠٠٠ د.إ', '١٢٫٠٠ د.إ', '20 000 000 Rp', '5.00 AUD'],
    ]);
  });

  test('[LEDGER-689.1] finds none where anything but one space and a minus sign stands between', () => {
    expectAll(['$\u00A04.50', '4,50\u202F€', '$ -4.50', '$\u22124.50']);
    expectNone([
      '$  4.50',
      '4.50  €',
      '$\n4.50',
      '4.50\n€',
      '$\t4.50',
      'AUD: 4.50',
      'AUD:4.50',
      '4.50 (AUD)',
      'AUD (4.50)',
      'AUD, 4.50',
      'AUD =4.50',
    ]);
  });

  test('[LEDGER-689.1] finds none when the number ends in a sentence before the mark', () => {
    expectNone([
      'Your code is 482915. ALL codes expire.',
      'Your code is 482915. TRY it now',
      'Your code is 482915, TRY it now',
      'Your code is 482915.\nAUD',
    ]);
    expectAll(['Your bill is 4829 AUD.', 'You paid 4,829.15 AUD, thank you']);
  });

  test('[LEDGER-689.1] finds the amount beside a sign-in code', () => {
    expectAll([
      'Use code 482915 to approve $50.00',
      '驗證碼 482915，消費金額 NT$1,200',
    ]);
  });

  test('[LEDGER-689.1] reads the digits and the separators of other scripts', () => {
    expectAll([
      'ＮＴ＄５００',
      '￥１，２００',
      `${RIGHT_TO_LEFT}١٢٫٥٠ د.إ.${RIGHT_TO_LEFT}`,
      `${RIGHT_TO_LEFT}١٬٢٠٠٫٥٠ د.إ.${RIGHT_TO_LEFT}`,
      '۱۲٬۰۰۰ ﷼',
      '₹१२.५०',
      '৳১২.৫০',
    ]);
    expectNone([
      '٤٨٢٩١٥',
      `${RIGHT_TO_LEFT}٠٫٠٠ د.إ.${RIGHT_TO_LEFT}`,
      'ＮＴ＄０',
      '₹०.००',
      '৳০.০০',
      '۰ ﷼',
    ]);
  });

  test('[LEDGER-689.1] passes over the characters that set the direction of the writing', () => {
    expectAll([
      '\u200E₪12.50',
      '₪\u200E12.50',
      '₪\u200E-12.50',
      '₪-\u200E12.50',
      '12.50\u200F ₪',
      '12.50 \u200F₪',
      '\u061C-12 \u061C₪',
    ]);
  });

  // The longest text there is, of what makes a pattern look again and again.
  test('[LEDGER-689.1] answers at once for a text as long as may be kept', () => {
    const long = (part: string) =>
      [...part.repeat(NOTIFICATION_TEXT_LIMIT)]
        .slice(0, NOTIFICATION_TEXT_LIMIT)
        .join('');
    const without = [
      ...['1', '1 ', '1.', '0.', '.', '0', '$.', '$ ', '$-', 'R', 'R 1', 'R '],
      ...['1 234 ', '1 234 567,', '000 ', 'R 000 ', '元', '日元', 'AUD', 'kr.'],
      ...['د.', RIGHT_TO_LEFT, `$${RIGHT_TO_LEFT}`, `1${RIGHT_TO_LEFT} `, '🍜'],
    ].map(long);
    // The same, with an amount at the very end.
    const withOne = without.map((text) => `${text}\n$4.50`);

    const started = performance.now();
    expectNone(without);
    expectAll(withOne);

    // Each takes under a millisecond on a computer.
    expect(performance.now() - started).toBeLessThan(1000);
  });
});

describe('LEDGER-690.1', () => {
  const SIGNS = [
    ...'$¢£¤¥֏؋৲৳฿៛﷼＄￠￡￥￦',
    // The whole block of currency symbols, the ones that have no use yet among them.
    ...Array.from({ length: 0x30 }, (_, index) =>
      String.fromCodePoint(0x20a0 + index),
    ),
  ];
  const ABBREVIATIONS = [
    ...['Afl', 'Ar', 'B/', 'Br', 'Bs', 'Bs.D', 'Bs.S', 'CF', 'CFP', 'CFPF'],
    ...['Cf', 'Cg', 'DA', 'DT', 'Db', 'Dhs', 'Dkr', 'EURO', 'EUROS', 'Euro'],
    ...['Euros', 'F CFA', 'FBu', 'FC', 'FCFA', 'FCFP', 'FG', 'Fdj', 'Fr'],
    ...['Ft', 'Gs', 'Ikr', 'Kc', 'Kr', 'Ksh', 'Kz', 'Kč', 'LS', 'MK', 'MTn'],
    ...['NIS', 'NTD', 'Nfk', 'Nkr', 'Php', 'RF', 'RM', 'RMB', 'Rf', 'Rp'],
    ...['Rs', 'S/', 'SFr', 'SR', 'TL', 'TSh', 'Tk', 'UM', 'USh', 'VNĐ', 'VT'],
    ...['ZiG', 'euro', 'euros', 'kr', 'lei', 'zl', 'zł', 'đ', 'грн', 'ден'],
    ...['руб', 'сом', 'ЛСЛ', 'ТМТ', 'щ.д'],
  ];
  const BOTH_WAYS = (mark: string) => [
    `${mark}250`,
    `${mark} 250`,
    `250${mark}`,
    `250 ${mark}`,
  ];

  test('[LEDGER-690.1] takes every currency sign, before the number and behind it', () => {
    expectAll(SIGNS.flatMap(BOTH_WAYS));
  });

  test('[LEDGER-690.1] takes up to three letters between a sign and the number', () => {
    expectAll(['NT$500', 'US$5.00', '$U 250', '$AR 250', '4.50 NZ$', '4 US$']);
    expectNone(['$ABCD 250', '250 ABCD$', '$é 250']);
  });

  test('[LEDGER-690.1] takes the code of every currency that the app knows, in capitals only', () => {
    expectAll(currencyCodes().flatMap(BOTH_WAYS));
    expectNone(
      currencyCodes().flatMap((code) => [
        ...BOTH_WAYS(code.toLowerCase()),
        ...BOTH_WAYS(code[0] + code.slice(1).toLowerCase()).filter(
          // `Php` is an abbreviation.
          () => code !== 'PHP',
        ),
      ]),
    );
    expectNone(['XYZ 250', '250 XYZ', 'XAU 250', 'OTP 482915', 'TAN 482915']);
  });

  test('[LEDGER-690.1] takes the abbreviations, also with a dot behind them', () => {
    expectAll(ABBREVIATIONS.flatMap(BOTH_WAYS));
    expectAll(ABBREVIATIONS.flatMap((mark) => BOTH_WAYS(`${mark}.`)));
    expectNone(['KR 250', '250 KR', 'rs 250', 'rm 250', 'tl 250', 'NT 250']);
  });

  test('[LEDGER-690.1] takes two Arabic letters with a dot behind the first', () => {
    expectAll(['د.إ', 'د.إ.', 'ج.م.', 'ر.س'].flatMap(BOTH_WAYS));
    expectNone(['د 250', '250 دإ', '250 د..إ']);
  });

  test('[LEDGER-690.1] takes no letters that go on on the side away from the number', () => {
    expectNone([
      'THEUSD 5',
      'XAUD 5',
      'éAUD 5',
      'ЖAUD 5',
      '12 AUDIO',
      '12 AUDé',
      '12 USDT',
      'USDT 12',
      '12 krona',
      '12 kroner',
      'okr 12',
      '12 leid',
      '482915 được',
      '482915 đổi',
      '482915 сомневаться',
      '482915 د.إم',
    ]);
    // A letter of another script does not go on with them.
    expectAll(['消費TWD500元', '共TWD500', '500TWD元', '12 AUD，']);
  });

  test('[LEDGER-690.1] takes the words of Chinese, Japanese, Korean and Thai', () => {
    expectAll([
      '消費新臺幣1,200元',
      '新台幣 1200',
      '500元',
      '500 元整',
      '500圓',
      '日圓500',
      '500日圆',
      '1,200日圓',
      '500 新臺幣',
      '500.00人民币',
      '港幣 88',
      '美元20',
      '美金 20',
      '20美金',
      '1,200円',
      '12,500원',
      '500.00 บาท',
    ]);
    expectNone(['500 份', '第 3 期', '10 分鐘', '500 一二三元']);
  });

  test('[LEDGER-690.1] takes no bank’s and no exchange’s name for a currency', () => {
    expectNone([
      '您的驗證碼為 482915 元大銀行',
      '驗證碼482915元大銀行關心您',
      '驗證碼 482915 來自元大銀行',
      '驗證碼 482915 幣安',
      '验证码 482915 币安',
    ]);
    expectAll(['500元，大餐一份', '500 元', '500新臺幣']);
  });

  test('[LEDGER-690.1] takes one letter, KM and Le only beside a number with two decimals', () => {
    const SHORT = ['D', 'E', 'G', 'K', 'KM', 'L', 'Le', 'P', 'Q', 'R'];
    expectAll(
      SHORT.flatMap((mark) => [
        `${mark}120.00`,
        `${mark} 120,00`,
        `${mark}. 1 000.00`,
        `120.00${mark}`,
        `1 000,00 ${mark}.`,
        `${mark}-0.05`,
      ]),
    );
    expectNone(
      SHORT.flatMap((mark) => [
        `${mark}482915`,
        `${mark}-482915`,
        `${mark} 482915`,
        `482915${mark}`,
        `482915 ${mark}`,
        `${mark} 12.5`,
        `${mark} 12.505`,
        `12.505 ${mark}`,
        `${mark} 0.00`,
        `X${mark} 12.50`,
        `12.50 ${mark}x`,
      ]),
    );
    expectNone(['R2-D2', 'Room R 12', 'Gate D 4', 'S 12.50', 'A 12.50']);
  });

  test('[LEDGER-690.1] is one text that Swift reads as JavaScript does', () => {
    // What the two read differently, or only one of them: flags, classes and boundaries that
    // follow each engine's own idea of a letter, a digit or a space, and characters outside
    // ASCII, which a text editor can change.
    expect(NOTIFICATION_AMOUNT_PATTERN).not.toMatch(
      /\\[dDsSwWbBpPkQER]|\(\?[a-z]/,
    );
    expect(NOTIFICATION_AMOUNT_PATTERN).toMatch(/^[ -~]+$/);
    expect(hasNotificationAmount('$4.50')).toBe(true);
    expect(new RegExp(NOTIFICATION_AMOUNT_PATTERN).test('$4.50')).toBe(true);
  });
});
