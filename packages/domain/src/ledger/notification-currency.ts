import { currencyDecimals } from './money';
import { ANY_SPACE, LETTER, SIGN } from './notification-amount';

// The currency that a mark of LEDGER-690.1 names (LEDGER-708.1). Each table has the marks of a
// currency, or of the currencies that share them: one of these is the phone region's when that is
// among them, and else the first. A mark that is in no table names none.

const MARKS = {
  EUR: '€ EURO EUROS Euro Euros euro euros',
  INR: '₹',
  THB: '฿ บาท',
  VND: '₫ VNĐ đ',
  PHP: '₱ Php',
  RUB: '₽',
  UAH: '₴ грн',
  TRY: '₺ TL',
  ILS: '₪ NIS',
  NGN: '₦',
  CRC: '₡',
  PYG: '₲ Gs',
  KZT: '₸',
  AZN: '₼',
  GEL: '₾',
  GHS: '₵',
  MNT: '₮',
  LAK: '₭',
  BDT: '৳ ৲ Tk',
  AMD: '֏',
  AFN: '\u060B',
  KHR: '៛',
  KGS: '\u20C0',
  JPY: '円',
  KRW: '원',
  USD: '美金 щ.д',
  CNY: '圆 币 RMB',
  AWG: 'Afl',
  MGA: 'Ar',
  PAB: 'B/',
  VES: 'Bs.D Bs.S',
  KMF: 'CF',
  XPF: 'CFP CFPF FCFP',
  XCG: 'Cf Cg',
  STN: 'Db',
  DKK: 'Dkr',
  BIF: 'FBu',
  GNF: 'FG',
  DJF: 'Fdj',
  CHF: 'Fr SFr',
  HUF: 'Ft',
  ISK: 'Ikr',
  CZK: 'Kc Kč',
  KES: 'KSh Ksh',
  AOA: 'Kz',
  MWK: 'MK',
  MZN: 'MTn',
  TWD: 'NT NTD',
  ERN: 'Nfk',
  NOK: 'Nkr',
  RWF: 'RF',
  MYR: 'RM',
  MVR: 'Rf',
  IDR: 'Rp',
  PEN: 'S/',
  TZS: 'TSh',
  UGX: 'USh',
  VUV: 'VT',
  ZWG: 'ZiG',
  PLN: 'zl zł',
  MKD: 'ден',
  LSL: 'ЛСЛ',
  TMT: 'ТМТ',
  GMD: 'D',
  SZL: 'E',
  HTG: 'G',
  BAM: 'KM',
  SLE: 'Le',
  GTQ: 'Q',
  ZAR: 'R',
  AED: '\u062F.\u0625',
  BHD: '\u062F.\u0628',
  DZD: 'DA \u062F.\u062C',
  EGP: '\u062C.\u0645',
  IQD: '\u062F.\u0639',
  IRR: '\u0631.\u0625',
  JOD: '\u062F.\u0623',
  KWD: '\u062F.\u0643',
  LBP: '\u0644.\u0644',
  LYD: '\u062F.\u0644',
  MAD: '\u062F.\u0645',
  MRU: 'UM \u0623.\u0645',
  OMR: '\u0631.\u0639',
  QAR: '\u0631.\u0642',
  SAR: '\u20C1 \u0631.\u0633',
  SDG: '\u062C.\u0633',
  SYP: '\u0644.\u0633',
  TND: 'DT \u062F.\u062A',
  YER: '\u0631.\u064A',

  'USD ARS AUD BBD BMD BND BSD BZD CAD CLP COP CUP DOP FJD GYD HKD JMD KYD LRD MOP MXN NAD NZD SBD SGD SRD TTD TWD UYU XCD':
    '$',
  'GBP EGP FKP GIP LBP SDG SHP SSP SYP': '£',
  'JPY CNY': '¥',
  'KRW KPW': '₩',
  'IRR OMR QAR SAR YER': '\uFDFC',
  'INR LKR MUR NPR PKR SCR': '₨ Rs',
  'SEK DKK ISK NOK': 'kr Kr',
  'BYN ETB': 'Br',
  'BOB VES': 'Bs',
  'AED MAD': 'Dhs',
  'CDF KMF': 'FC',
  'XAF XOF': 'FCFA',
  'XOF XAF': 'F\u00A0CFA',
  'SYP SDG': 'LS',
  'SAR SCR': 'SR',
  'RON MDL': 'lei',
  'RUB BYN': 'руб',
  'KGS TJS': 'сом',
  'ZMW LAK MMK PGK': 'K',
  'HNL ALL LSL MDL RON SZL': 'L',
  'PHP BWP': 'P',
  'TWD HKD MOP CNY': '元',
  'TWD HKD MOP': '圓 幣',
};

/** The signs with the letters beside them that make them another currency's. */
const SIGNS_WITH_LETTERS = {
  ARS: 'AR$ $AR',
  AUD: 'A$ AU$ $A $AU',
  BBD: 'BB$ BDS$',
  BMD: 'BD$ BM$ $BM',
  BND: 'BN$ $BN',
  BRL: 'BR$ R$',
  BSD: 'BS$',
  BZD: 'BZ$ $BZ',
  CAD: 'CA$ $CA',
  CLP: 'CL$ $CL',
  COP: 'CO$ COL$ $CO',
  CUP: 'CU$',
  DOP: 'DO$ RD$',
  FJD: 'FJ$ $FJ',
  GYD: 'G$ GY$',
  HKD: 'HK$ $HK',
  JMD: 'J$ JM$',
  KYD: 'CI$ KY$',
  LRD: 'L$ $LR',
  MXN: 'MEX$ MX$ $MX',
  NAD: 'N$ $NA',
  NZD: 'NZ$ $NZ',
  SBD: 'SB$ SI$ $SB',
  SGD: 'S$ SG$ $SG',
  SRD: 'SR$ $SR',
  TOP: 'T$ $T',
  TTD: 'TT$ $TT',
  TWD: 'NT$',
  USD: 'U$ US$ $US U$S',
  UYU: 'UY$ $U $UY',
  WST: 'WS$ $WS',
  XCD: 'EC$ $EC',
  CNY: 'CN¥ RMB¥',
  JPY: 'JP¥',
  EGP: 'E£ EG£ £E',
  FKP: 'FK£ £FK',
  GBP: 'UK£ £GB',
  GIP: '£GI',
  LBP: 'L£ £L £LB',
  SYP: 'S£',
  GHS: 'GH₵ GH¢',
  'BSD BND': 'B$',
  'CAD NIO': 'C$ $C',
};

/** What stands before 元, 圓, 圆, 幣 or 币 in a currency's Chinese name. */
const CHINESE_NAMES = {
  TWD: '新臺 新台 臺 台',
  CNY: '人民',
  USD: '美',
  JPY: '日',
  EUR: '歐 欧',
  HKD: '港',
  MOP: '澳門 澳门',
  AUD: '澳',
  NZD: '紐 纽',
  CAD: '加',
  SGD: '新',
  KRW: '韓 韩',
  THB: '泰',
};

const byMark = (table: Record<string, string>) =>
  new Map(
    Object.entries(table).flatMap(([currencies, marks]) =>
      marks.split(' ').map((mark) => [mark, currencies.split(' ')] as const),
    ),
  );
const marks = byMark(MARKS);
const signsWithLetters = byMark(SIGNS_WITH_LETTERS);
const chineseNames = byMark(CHINESE_NAMES);

/** Codes that also end an address in the United States: `LOS ANGELES CA $4.50`. */
const STATES = ['AR', 'CA', 'CO', 'KY'];

/** A mark in a text: where it starts and ends, and the currencies that share it, if any. */
export interface Mark {
  start: number;
  end: number;
  currencies: readonly string[];
}

const NONE: readonly string[] = [];
const LATIN = 'A-Za-z\uFF21-\uFF3A\uFF41-\uFF5A';
const CAPITALS = '[A-Z\uFF21-\uFF3A]{2,}';
const sign = new RegExp(SIGN);
// The letters on either side of a sign: all that touch it, or capitals with a space between.
const lettersBefore = new RegExp(
  `(?:([${LATIN}]+)|(?<![${LATIN}])(${CAPITALS})${ANY_SPACE})$`,
);
const lettersBehind = new RegExp(
  `^(?:([${LATIN}]+)|${ANY_SPACE}(${CAPITALS})(?![${LATIN}]))`,
);
const chinese = /[元圓圆幣币]$/;
const chineseBefore = new RegExp(`(?:[元圓圆幣币]|美金)(?=${ANY_SPACE}?$)`);
const canHaveDot = new RegExp(`(?:${LETTER}|/)$`);

/** More characters than anything has that says more of a mark beside it. */
const NEARBY = 8;

/** `text` with letters and signs of full width as the ordinary ones, in capitals. */
const plain = (text = '') =>
  text
    .replace(/[\uFF21-\uFF3A\uFF41-\uFF5A＄￠￡￥￦]/g, (character) =>
      character.normalize('NFKC'),
    )
    .toUpperCase();

const codeOf = (text: string) =>
  currencyDecimals(text) === undefined ? undefined : [text];

/** The mark that is, or ends with, the 元, 圓, 圆, 幣 or 币 at `at`, with the name before it. */
function chineseMark(text: string, at: number): Mark {
  for (const length of [2, 1]) {
    const start = Math.max(0, at - length);
    const currencies = chineseNames.get(text.slice(start, at));
    if (currencies) return { start, end: at + 1, currencies };
  }
  return { start: at, end: at + 1, currencies: marks.get(text[at])! };
}

/** The mark whose sign is at `at`, with what beside it names the currency. */
function signMark(text: string, at: number): Mark {
  const own = plain(text[at]);
  const before = text.slice(Math.max(0, at - NEARBY), at);
  const [letters, touching, apart] = lettersBefore.exec(before) ?? [''];
  const front = STATES.includes(plain(apart)) ? '' : plain(touching ?? apart);
  const more = lettersBehind.exec(text.slice(at + 1, at + 1 + NEARBY)) ?? [''];
  const back = plain(more[1] ?? more[2]);
  const start = at - letters.length;
  const end = at + 1 + more[0].length;

  const both = signsWithLetters.get(front + own + back);
  if (both) return { start, end, currencies: both };
  const inFront = signsWithLetters.get(front + own) ?? codeOf(front);
  if (inFront) return { start, end: at + 1, currencies: inFront };
  const behind = signsWithLetters.get(own + back) ?? codeOf(back);
  if (behind) return { start: at, end, currencies: behind };
  const name = chineseBefore.exec(before);
  if (name) {
    const from = at - before.length + name.index;
    const named =
      name[0] === '美金'
        ? { start: from, currencies: marks.get(name[0])! }
        : chineseMark(text, from);
    // One without a name before it is a mark of its own, and says nothing of the sign.
    if (named.start < from || name[0] === '美金')
      return { ...named, end: at + 1 };
  }
  return { start: at, end: at + 1, currencies: marks.get(own) ?? NONE };
}

/** `GH¢` is the cedi's own sign, and no `¢`. */
const cedi = /^GH\s?¢$/;

/** Whether the mark that is found in `text`, with all that belongs to it, says cents, not units. */
export const isCents = (text: string) => {
  const mark = plain(text);
  return mark.includes('¢') && !cedi.test(mark);
};

/** The currencies that the sign in `mark` names when nothing stands beside it; none without a sign. */
export function currenciesOfSign(mark: string): readonly string[] | undefined {
  const found = sign.exec(mark);
  return found ? (marks.get(plain(found[0])) ?? NONE) : undefined;
}

/** The mark that LEDGER-690.1 finds from `start` to `end` in `text`, with all that belongs to it. */
export function readMark(text: string, start: number, end: number): Mark {
  const found = text.slice(start, end);
  const at = found.search(sign);
  if (at !== -1 || chinese.test(found)) {
    const mark =
      at === -1 ? chineseMark(text, end - 1) : signMark(text, start + at);
    return {
      start: Math.min(start, mark.start),
      end: Math.max(end, mark.end),
      currencies: mark.currencies,
    };
  }
  const code = codeOf(found);
  if (code) return { start, end, currencies: code };
  const name = found.replace(/\.$/, '').replace(/[ \u202F]/, '\u00A0');
  return {
    start,
    // Behind a number, the pattern leaves the dot of an abbreviation out.
    end: canHaveDot.test(found) && text[end] === '.' ? end + 1 : end,
    currencies: marks.get(name) ?? NONE,
  };
}
