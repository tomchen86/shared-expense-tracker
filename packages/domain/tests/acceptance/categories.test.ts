import {
  CATEGORY_COLORS,
  DEFAULT_CATEGORIES,
  MERCHANTS,
  availableCategoryColors,
  categoryNameProblem,
  merchantCategory,
  tidyStoreName,
} from '../../src';

const PALETTE = [
  '#D81B60',
  '#1E88E5',
  '#FBC02D',
  '#00897B',
  '#8E24AA',
  '#F4511E',
  '#3949AB',
  '#6D4C41',
  '#757575',
  '#43A047',
  '#00ACC1',
  '#C62828',
  '#9E9D24',
  '#A66F5B',
  '#D99E77',
  '#A66A11',
  '#6C733F',
  '#8BD916',
  '#0B733C',
  '#36D9B8',
  '#1D6273',
  '#85BFF2',
  '#8861F2',
  '#DC85F2',
  '#F218B8',
  '#8C4D6F',
  '#F2858D',
];

const DEFAULTS = [
  { name: 'Food & Dining', color: '#D81B60' },
  { name: 'Transportation', color: '#1E88E5' },
  { name: 'Shopping', color: '#FBC02D' },
  { name: 'Entertainment', color: '#00897B' },
  { name: 'Bills & Utilities', color: '#8E24AA' },
  { name: 'Health', color: '#F4511E' },
  { name: 'Travel', color: '#3949AB' },
  { name: 'Other', color: '#6D4C41' },
  { name: 'Uncategorized', color: '#757575' },
];

const usingColors = (colors: string[]) => colors.map((color) => ({ color }));

// The palette's colors are told apart by CIEDE2000 (Sharma, Wu and Dalal 2005) on
// sRGB codes under D65, and seen against a background by WCAG 2's contrast ratio.

const channels = (code: string) =>
  [1, 3, 5].map((start) => {
    const value = parseInt(code.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });

function cieLab(code: string) {
  const [r, g, b] = channels(code);
  const xyz = [
    (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047,
    0.2126729 * r + 0.7151522 * g + 0.072175 * b,
    (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883,
  ].map((t) =>
    t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116,
  );
  return [116 * xyz[1] - 16, 500 * (xyz[0] - xyz[1]), 200 * (xyz[1] - xyz[2])];
}

const radians = (degrees: number) => (degrees * Math.PI) / 180;
const degrees = (angle: number) => {
  const value = (angle * 180) / Math.PI;
  return value < 0 ? value + 360 : value;
};

function ciede2000(one: string, other: string) {
  const [l1, a1, b1] = cieLab(one);
  const [l2, a2, b2] = cieLab(other);
  const chroma = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2;
  const g = 0.5 * (1 - Math.sqrt(chroma ** 7 / (chroma ** 7 + 25 ** 7)));
  const [ap1, ap2] = [(1 + g) * a1, (1 + g) * a2];
  const [cp1, cp2] = [Math.hypot(ap1, b1), Math.hypot(ap2, b2)];
  const hp1 = cp1 === 0 ? 0 : degrees(Math.atan2(b1, ap1));
  const hp2 = cp2 === 0 ? 0 : degrees(Math.atan2(b2, ap2));
  let dhp = hp2 - hp1;
  if (cp1 * cp2 === 0) dhp = 0;
  else if (dhp > 180) dhp -= 360;
  else if (dhp < -180) dhp += 360;
  const dLp = l2 - l1;
  const dCp = cp2 - cp1;
  const dHp = 2 * Math.sqrt(cp1 * cp2) * Math.sin(radians(dhp / 2));
  const lp = (l1 + l2) / 2;
  const cp = (cp1 + cp2) / 2;
  let hp = hp1 + hp2;
  if (cp1 * cp2 !== 0)
    hp =
      Math.abs(hp1 - hp2) <= 180
        ? hp / 2
        : hp < 360
          ? (hp + 360) / 2
          : (hp - 360) / 2;
  const t =
    1 -
    0.17 * Math.cos(radians(hp - 30)) +
    0.24 * Math.cos(radians(2 * hp)) +
    0.32 * Math.cos(radians(3 * hp + 6)) -
    0.2 * Math.cos(radians(4 * hp - 63));
  const sl = 1 + (0.015 * (lp - 50) ** 2) / Math.sqrt(20 + (lp - 50) ** 2);
  const sc = 1 + 0.045 * cp;
  const sh = 1 + 0.015 * cp * t;
  const rt =
    -2 *
    Math.sqrt(cp ** 7 / (cp ** 7 + 25 ** 7)) *
    Math.sin(radians(60 * Math.exp(-(((hp - 275) / 25) ** 2))));
  return Math.sqrt(
    (dLp / sl) ** 2 +
      (dCp / sc) ** 2 +
      (dHp / sh) ** 2 +
      rt * (dCp / sc) * (dHp / sh),
  );
}

const luminance = (code: string) => {
  const [r, g, b] = channels(code);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrast = (one: string, other: string) => {
  const [light, dark] = [luminance(one), luminance(other)].sort(
    (x, y) => y - x,
  );
  return (light + 0.05) / (dark + 0.05);
};

test('[CATEGORIES-1.2] has the 27 palette colors in order', () => {
  expect(CATEGORY_COLORS).toEqual(PALETTE);
});

test('[CATEGORIES-1.2] keeps every two palette colors at least 15.5 apart by CIEDE2000', () => {
  const pairs = CATEGORY_COLORS.flatMap((one, index) =>
    CATEGORY_COLORS.slice(index + 1).map((other) => ({
      pair: `${one} ${other}`,
      difference: ciede2000(one, other),
    })),
  );
  expect(pairs.filter(({ difference }) => difference < 15.5)).toEqual([]);
  // The closest pair, worked out by hand, keeps the formula honest.
  expect(ciede2000('#D81B60', '#C62828')).toBeCloseTo(15.56, 2);
});

test('[CATEGORIES-1.2] keeps every palette color in contrast with light and dark backgrounds', () => {
  expect(
    CATEGORY_COLORS.filter((color) => contrast(color, '#FFFFFF') < 1.65),
  ).toEqual([]);
  expect(
    CATEGORY_COLORS.filter((color) => contrast(color, '#1C1C1E') < 2.19),
  ).toEqual([]);
});

test('[CATEGORIES-2.1] has the nine default categories in order, in the first nine colors', () => {
  expect(
    DEFAULT_CATEGORIES.map(({ name, color }) => ({ name, color })),
  ).toEqual(DEFAULTS);
});

test.each<[string, string, string]>([
  ['an empty name', '', 'empty'],
  ['a name of only spaces', '   ', 'empty'],
  ['51 characters', 'a'.repeat(51), 'tooLong'],
  ['26 emoji, which are 52 characters', '😀'.repeat(26), 'tooLong'],
])('[CATEGORIES-3.1] rejects %s', (_case, name, problem) => {
  expect(categoryNameProblem(name, [])).toBe(problem);
});

test.each<[string, string]>([
  ['50 characters', 'a'.repeat(50)],
  ['50 characters with a space on each side', ` ${'a'.repeat(50)} `],
  ['25 emoji, which are 50 characters', '😀'.repeat(25)],
])('[CATEGORIES-3.1] accepts %s', (_case, name) => {
  expect(categoryNameProblem(name, [])).toBeUndefined();
});

test.each<[string, string, { name: string }[]]>([
  ['a default name in lowercase', 'food & dining', DEFAULTS],
  ['a default name in capitals with spaces', ' FOOD & DINING ', DEFAULTS],
  ['a name that differs only in the case of É', 'CAFÉ', [{ name: 'Café' }]],
  ['the trimmed name of another category', 'gym', [{ name: ' Gym ' }]],
])('[CATEGORIES-4.1] rejects %s as a duplicate', (_case, name, others) => {
  expect(categoryNameProblem(name, others)).toBe('duplicate');
});

test('[CATEGORIES-4.1] accepts a name no other category has', () => {
  expect(categoryNameProblem('Food', DEFAULTS)).toBeUndefined();
  expect(categoryNameProblem('Food & Dining', [])).toBeUndefined();
});

test('[CATEGORIES-5.2] offers all 27 colors when there are no other categories', () => {
  expect(availableCategoryColors([])).toEqual(PALETTE);
});

test('[CATEGORIES-5.2] offers the last 18 colors next to the default categories', () => {
  expect(availableCategoryColors(DEFAULTS)).toEqual(PALETTE.slice(9));
});

test('[CATEGORIES-5.2] keeps palette order when a color in the middle is taken', () => {
  expect(
    availableCategoryColors([...DEFAULTS, ...usingColors(['#00ACC1'])]),
  ).toEqual(PALETTE.slice(9).filter((color) => color !== '#00ACC1'));
});

test('[CATEGORIES-5.2] compares color codes regardless of case', () => {
  expect(availableCategoryColors(usingColors(['#43a047']))).toEqual(
    PALETTE.filter((color) => color !== '#43A047'),
  );
});

test('[CATEGORIES-5.2] offers no color once all 27 are taken', () => {
  expect(availableCategoryColors(usingColors(PALETTE))).toEqual([]);
});

// Common merchants and the category of each

const MERCHANT_LIST: [name: string, category: string, aliases: string[]][] = [
  ["McDonald's", 'Food & Dining', ["McDonald's", 'McDonalds', '麥當勞']],
  ['Starbucks', 'Food & Dining', ['Starbucks', '星巴克']],
  ['KFC', 'Food & Dining', ['KFC', '肯德基']],
  ['Burger King', 'Food & Dining', ['Burger King', '漢堡王']],
  ["Domino's", 'Food & Dining', ["Domino's", 'Dominos', '達美樂']],
  ['Pizza Hut', 'Food & Dining', ['Pizza Hut', '必勝客']],
  ["Dunkin'", 'Food & Dining', ['Dunkin']],
  ['Uber Eats', 'Food & Dining', ['Uber Eats', 'UberEats']],
  ['7-Eleven', 'Food & Dining', ['7-Eleven', '7 Eleven', '7-11']],
  ['Uber', 'Transportation', ['Uber']],
  ['Lyft', 'Transportation', ['Lyft']],
  ['DiDi', 'Transportation', ['DiDi', '滴滴']],
  ['Amazon', 'Shopping', ['Amazon', '亞馬遜']],
  ['IKEA', 'Shopping', ['IKEA', '宜家']],
  ['Uniqlo', 'Shopping', ['Uniqlo', '優衣庫']],
  ['Zara', 'Shopping', ['Zara']],
  ['H&M', 'Shopping', ['H&M']],
  ['Nike', 'Shopping', ['Nike']],
  ['Costco', 'Shopping', ['Costco', '好市多']],
  ['Walmart', 'Shopping', ['Walmart', '沃爾瑪']],
  ['Netflix', 'Entertainment', ['Netflix']],
  ['Spotify', 'Entertainment', ['Spotify']],
  ['YouTube', 'Entertainment', ['YouTube']],
  ['Disney+', 'Entertainment', ['Disney+', 'Disney Plus']],
  ['Steam', 'Entertainment', ['Steam']],
  ['PlayStation', 'Entertainment', ['PlayStation']],
  ['Nintendo', 'Entertainment', ['Nintendo', '任天堂']],
  ['Airbnb', 'Travel', ['Airbnb']],
  ['Booking.com', 'Travel', ['Booking.com']],
  ['Expedia', 'Travel', ['Expedia']],
];

const byName = (one: [string, ...unknown[]], other: [string, ...unknown[]]) =>
  one[0] < other[0] ? -1 : 1;

/** What each title is answered with, as [title, category]. */
const answers = (titles: string[]) =>
  titles.map((title) => [title, merchantCategory(title)]);

test('[CATEGORIES-61.1] lists the 30 merchants, each with its aliases and its default category', () => {
  expect(MERCHANT_LIST).toHaveLength(30);
  expect(
    MERCHANTS.map(
      ({ name, category, aliases }) =>
        [name, category, [...aliases].sort()] as [string, string, string[]],
    ).sort(byName),
  ).toEqual(
    MERCHANT_LIST.map(
      ([name, category, aliases]) =>
        [name, category, [...aliases].sort()] as [string, string, string[]],
    ).sort(byName),
  );
});

test('[CATEGORIES-61.1] counts 9 merchants of Food & Dining, 3 of Transportation, 8 of Shopping, 7 of Entertainment and 3 of Travel', () => {
  const counts: Record<string, number> = {};
  for (const { category } of MERCHANTS)
    counts[category] = (counts[category] ?? 0) + 1;

  expect(counts).toEqual({
    'Food & Dining': 9,
    Transportation: 3,
    Shopping: 8,
    Entertainment: 7,
    Travel: 3,
  });
});

test('[CATEGORIES-61.1] gives every merchant a default category by its name', () => {
  const defaults = DEFAULT_CATEGORIES.map(({ name }) => name);

  expect(MERCHANTS).toHaveLength(30);
  expect(
    MERCHANTS.filter(({ category }) => !defaults.includes(category)),
  ).toEqual([]);
});

test('[CATEGORIES-61.1] answers every alias, as a title, with the default category of its merchant', () => {
  const expected = MERCHANT_LIST.flatMap(([, category, aliases]) =>
    aliases.map((alias) => [alias, category]),
  );

  expect(answers(expected.map(([alias]) => alias))).toEqual(expected);
});

test.each([
  [
    'whatever the case, and with other words around the alias',
    [
      ['netflix', 'Entertainment'],
      ['NETFLIX', 'Entertainment'],
      ['Netflix subscription', 'Entertainment'],
      ['Monthly Netflix', 'Entertainment'],
      ['Netflix, Oct', 'Entertainment'],
    ],
  ],
  [
    'a full-width title',
    [
      ['ＩＫＥＡ', 'Shopping'],
      ['Ｈ＆Ｍ', 'Shopping'],
      ['７－１１', 'Food & Dining'],
    ],
  ],
  [
    'with or without the apostrophe, straight or curly',
    [
      ["McDonald's", 'Food & Dining'],
      ['McDonald’s', 'Food & Dining'],
      ['mcdonalds', 'Food & Dining'],
      ['Dominos pizza', 'Food & Dining'],
      ['Dunkin', 'Food & Dining'],
      ["Dunkin' Donuts", 'Food & Dining'],
    ],
  ],
  [
    'a possessive, whose apostrophe ends the alias',
    [
      ["Uber's ride", 'Transportation'],
      ['Amazon’s order', 'Shopping'],
      ["Nike's", 'Shopping'],
    ],
  ],
  [
    'an English alias right next to Chinese',
    [
      ['Uber叫車', 'Transportation'],
      ['去IKEA買櫃子', 'Shopping'],
    ],
  ],
  [
    'a Chinese alias anywhere in the title',
    [
      ['星巴克', 'Food & Dining'],
      ['早上的星巴克咖啡', 'Food & Dining'],
      ['在好市多買牛奶', 'Shopping'],
    ],
  ],
  [
    'an alias that ends in a sign, whatever follows it',
    [
      ['Disney+', 'Entertainment'],
      ['Disney+annual', 'Entertainment'],
    ],
  ],
  [
    'the longest alias when several match',
    [
      ['Uber Eats', 'Food & Dining'],
      ['UberEats order', 'Food & Dining'],
      ['Uber to Starbucks', 'Food & Dining'],
    ],
  ],
  [
    'the longest alias, a Han character counted as two characters',
    [
      ['麥當勞 Uber', 'Food & Dining'],
      ['Uber 麥當勞', 'Food & Dining'],
      ['宜家 Uber', 'Shopping'],
      ['Uber 宜家', 'Transportation'],
      ['麥當勞 Spotify', 'Entertainment'],
    ],
  ],
  [
    'the alias that comes first in the title when the longest are of one length',
    [
      ['Uber Zara', 'Transportation'],
      ['Zara Uber', 'Shopping'],
      ['IKEA 7-11', 'Shopping'],
    ],
  ],
  [
    // A check that took each alias's first occurrence, which does not count in the first
    // two, would answer Food & Dining and Transportation; one that took the last occurrence
    // that counts would answer Shopping for the third.
    'the alias whose first occurrence that counts comes first when the longest are of one length',
    [
      ['2026-7-11 Uber 7-11', 'Transportation'],
      ['點點滴滴 Zara 滴滴', 'Shopping'],
      ['Uber Zara Uber', 'Transportation'],
    ],
  ],
] as [string, [string, string][]][])(
  '[CATEGORIES-62.3] matches %s',
  (_rule, expected) => {
    expect(answers(expected.map(([title]) => title))).toEqual(expected);
  },
);

test('[CATEGORIES-62.3] matches no alias that is only part of a word or a number', () => {
  // Uber and Netflix match, so a list that matched nothing would fail here.
  expect(
    answers([
      'Uber',
      'Parents',
      'Uberx',
      'Superuber',
      'Steamed buns',
      'Unikea',
      '17-11',
      '7-110',
      'Lyft2',
      'Disney',
      'Netflix',
    ]),
  ).toEqual([
    ['Uber', 'Transportation'],
    ['Parents', undefined],
    ['Uberx', undefined],
    ['Superuber', undefined],
    ['Steamed buns', undefined],
    ['Unikea', undefined],
    ['17-11', undefined],
    ['7-110', undefined],
    ['Lyft2', undefined],
    ['Disney', undefined],
    ['Netflix', 'Entertainment'],
  ]);
});

test('[CATEGORIES-62.3] matches 滴滴 and 亞馬遜 anywhere in a title, but not inside 點點滴滴, 滴滴答答, 亞馬遜雨林 or 亞馬遜河', () => {
  expect(
    answers([
      '滴滴',
      '滴滴 去機場',
      '滴滴打車',
      '叫滴滴',
      '搭滴滴',
      '滴滴回家',
      '亞馬遜',
      '亞馬遜Prime',
      '亞馬遜訂單',
      '日本亞馬遜',
      '在亞馬遜買書',
      '點點滴滴',
      '滴滴答答',
      '亞馬遜雨林',
      '亞馬遜河',
      '點點滴滴紀念冊',
      '亞馬遜河遊船',
    ]),
  ).toEqual([
    ['滴滴', 'Transportation'],
    ['滴滴 去機場', 'Transportation'],
    ['滴滴打車', 'Transportation'],
    ['叫滴滴', 'Transportation'],
    ['搭滴滴', 'Transportation'],
    ['滴滴回家', 'Transportation'],
    ['亞馬遜', 'Shopping'],
    ['亞馬遜Prime', 'Shopping'],
    ['亞馬遜訂單', 'Shopping'],
    ['日本亞馬遜', 'Shopping'],
    ['在亞馬遜買書', 'Shopping'],
    ['點點滴滴', undefined],
    ['滴滴答答', undefined],
    ['亞馬遜雨林', undefined],
    ['亞馬遜河', undefined],
    ['點點滴滴紀念冊', undefined],
    ['亞馬遜河遊船', undefined],
  ]);
});

test('[CATEGORIES-62.3] matches a 滴滴 or 亞馬遜 of its own in a title that has an excluded word elsewhere', () => {
  expect(
    answers([
      '點點滴滴 滴滴',
      '滴滴答答 叫滴滴',
      '滴滴 點點滴滴',
      '亞馬遜雨林 亞馬遜',
      '亞馬遜河 亞馬遜',
      '亞馬遜 亞馬遜河',
    ]),
  ).toEqual([
    ['點點滴滴 滴滴', 'Transportation'],
    ['滴滴答答 叫滴滴', 'Transportation'],
    ['滴滴 點點滴滴', 'Transportation'],
    ['亞馬遜雨林 亞馬遜', 'Shopping'],
    ['亞馬遜河 亞馬遜', 'Shopping'],
    ['亞馬遜 亞馬遜河', 'Shopping'],
  ]);
});

test('[CATEGORIES-62.3] matches no 滴滴 inside the Simplified 点点滴滴, and nothing in the Simplified 亚马逊, 亚马逊雨林 or 亚马逊河', () => {
  // 滴滴 matches, so a list that matched nothing would fail here. 点点滴滴纪念册 fails a
  // check that skips 点点滴滴 only when it is the whole title.
  expect(
    answers([
      '滴滴',
      '点点滴滴',
      '亚马逊',
      '亚马逊雨林',
      '亚马逊河',
      '点点滴滴纪念册',
      '点点滴滴 滴滴',
    ]),
  ).toEqual([
    ['滴滴', 'Transportation'],
    ['点点滴滴', undefined],
    ['亚马逊', undefined],
    ['亚马逊雨林', undefined],
    ['亚马逊河', undefined],
    ['点点滴滴纪念册', undefined],
    ['点点滴滴 滴滴', 'Transportation'],
  ]);
});

test('[CATEGORIES-62.3] matches no 7-11 joined to a number by a hyphen, as in a date', () => {
  expect(
    answers([
      '7-11-2026',
      '2026-7-11',
      '2026-07-11',
      '７－１１－２０２６',
      '7-11 2026',
      '7-11-ATM',
      'ATM-7-11',
      '2026-7-11 7-11',
      '7-11 2026-7-11',
    ]),
  ).toEqual([
    ['7-11-2026', undefined],
    ['2026-7-11', undefined],
    ['2026-07-11', undefined],
    ['７－１１－２０２６', undefined],
    ['7-11 2026', 'Food & Dining'],
    ['7-11-ATM', 'Food & Dining'],
    ['ATM-7-11', 'Food & Dining'],
    ['2026-7-11 7-11', 'Food & Dining'],
    ['7-11 2026-7-11', 'Food & Dining'],
  ]);
});

test('[CATEGORIES-62.3] matches no 7-Eleven or 7 Eleven whose 7 is joined to a number before it by a hyphen', () => {
  expect(
    answers([
      '2026-7-Eleven',
      '2026-7 Eleven',
      '7-Eleven-2026',
      'ATM-7-Eleven',
    ]),
  ).toEqual([
    ['2026-7-Eleven', undefined],
    ['2026-7 Eleven', undefined],
    ['7-Eleven-2026', 'Food & Dining'],
    ['ATM-7-Eleven', 'Food & Dining'],
  ]);
});

test('[CATEGORIES-62.3] matches an alias that starts with a letter right after a number and a hyphen', () => {
  expect(answers(['2026-12-Uber'])).toEqual([
    ['2026-12-Uber', 'Transportation'],
  ]);
});

test('[CATEGORIES-62.3] answers nothing for an empty title, spaces, or a title that names no merchant', () => {
  expect(merchantCategory('Burger King')).toBe('Food & Dining');
  expect(answers(['', '   ', 'Coffee run', 'Booking', 'Burger'])).toEqual([
    ['', undefined],
    ['   ', undefined],
    ['Coffee run', undefined],
    ['Booking', undefined],
    ['Burger', undefined],
  ]);
});

test.each([
  [
    'the name the list has for the merchant it names',
    [
      ['MCDONALDS 0123', "McDonald's"],
      ['DUNKIN DONUTS', "Dunkin'"],
      ['DOMINO’S PIZZA', "Domino's"],
      ['NETFLIX.COM', 'Netflix'],
      ['DISNEY PLUS', 'Disney+'],
      ['UberEats', 'Uber Eats'],
      ['7-11 2241', '7-Eleven'],
      // Han characters, but not 宜家.
      ['ＩＫＥＡ 新莊店', 'IKEA'],
      // The longest alias, not the earliest, and the earliest of two equally long ones.
      ['KFC STARBUCKS', 'Starbucks'],
      ['NIKE ZARA', 'Nike'],
    ],
  ],
  [
    "the merchant's alias in Han characters when the name has it, next to a longer alias too",
    [
      ['麥當勞 忠孝店', '麥當勞'],
      ['星巴克咖啡 信義門市', '星巴克'],
      ['STARBUCKS 星巴克 信義門市', '星巴克'],
      ['好市多 COSTCO 中和店', '好市多'],
    ],
  ],
  [
    'no alias in Han characters that is another merchant or does not count',
    [
      ['NETFLIX 宜家', 'Netflix'],
      ['DiDi 點點滴滴', 'DiDi'],
    ],
  ],
  [
    'the name as it came, without the spaces around it, when it names no merchant',
    [
      [' Acme Cafe ', 'Acme Cafe'],
      ['ＡＣＭＥ  CAFE', 'ＡＣＭＥ  CAFE'],
      ['阿明麵店', '阿明麵店'],
      ['Uberx', 'Uberx'],
      ['7-11-2026', '7-11-2026'],
      ['a'.repeat(300), 'a'.repeat(300)],
    ],
  ],
  [
    'an empty name for an empty one and for one of only spaces',
    [
      ['', ''],
      ['   ', ''],
    ],
  ],
] as [string, [string, string][]][])(
  '[CATEGORIES-85.1] shows %s',
  (_rule, expected) => {
    expect(
      expected.map(([storeName]) => [storeName, tidyStoreName(storeName)]),
    ).toEqual(expected);
  },
);

test("[CATEGORIES-86.1] takes a tab or a line break in a store's name as a space", () => {
  const expected = [
    ['BURGER\nKING', 'Burger King'],
    ['PIZZA\tHUT', 'Pizza Hut'],
    ['ACME\nCAFE', 'ACME CAFE'],
    ['ACME\tCAFE', 'ACME CAFE'],
    ['ACME\t\nCAFE', 'ACME  CAFE'],
    ['\tAcme Cafe\n', 'Acme Cafe'],
  ];
  expect(
    expected.map(([storeName]) => [storeName, tidyStoreName(storeName)]),
  ).toEqual(expected);
});
