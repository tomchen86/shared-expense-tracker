import {
  displayLocale,
  interfaceLanguage,
  messages,
  parameters,
  renderMessage,
} from '../../src/ui/i18n';

const traditional = 'zh-Hant';
const tag = (languageTag: string) => ({ languageTag });

test.each<[string[], string | undefined, string]>([
  [['fr-FR', 'zh-Hant-TW', 'en'], undefined, traditional],
  [['zh-Hans', 'zh-HK'], undefined, traditional],
  [['en-GB', 'zh-Hant'], undefined, 'en'],
  [['ja-JP', 'fr-FR'], undefined, 'en'],
  [['zh-Hant'], 'en-AU', 'en'],
  [['en-US'], 'zh-Hant', traditional],
  [['zh-Hans-TW'], undefined, 'en'],
  [['zh-Hant-CN'], undefined, traditional],
  [['ZH-hAnT-au-u-ca-gregory'], undefined, traditional],
  ...['zh-TW', 'zh-HK', 'zh-MO'].map((t): [string[], undefined, string] => [
    [t],
    undefined,
    traditional,
  ]),
  ...[
    'zh',
    'zh-AU',
    'zh-CN',
    'zh-SG',
    'zh-Hans-HK',
    'ja-TW',
    'invalid_tag',
  ].map((t): [string[], undefined, string] => [[t], undefined, 'en']),
  [['bad_tag', 'zh-TW'], undefined, traditional],
  [[], undefined, 'en'],
])(
  '[SHELL-77.2] preferences %j with app choice %s use %s',
  (list, choice, expected) => {
    expect(
      interfaceLanguage(
        list.map(tag),
        choice === undefined ? undefined : tag(choice),
      ),
    ).toBe(expected);
  },
);

test.each([
  ['zh', 'Hant', 'CN', traditional],
  ['zh-HK', 'Hans', 'HK', 'en'],
  ['zh-CN', 'Hant', 'CN', traditional],
  ['zh', 'Hans', 'TW', 'en'],
  ['zh', null, 'MO', traditional],
  ['zh-Hant-CN', 'Hans', 'CN', traditional],
  ['zh-Hans-TW', 'Hant', 'TW', 'en'],
  ['fr', 'Hant', 'TW', 'en'],
])(
  '[SHELL-77.2] tag %s with reported script %s and language region %s',
  (languageTag, languageScriptCode, languageRegionCode, expected) => {
    expect(
      interfaceLanguage([
        { languageTag: languageTag!, languageScriptCode, languageRegionCode },
      ]),
    ).toBe(expected);
  },
);

test.each(['date', 'number', 'sort'] as const)(
  '[SHELL-84.1] resolves %s independently in the language and script of the interface',
  (use) => {
    const resolve = (language: 'en' | 'zh-Hant', region: string | null) =>
      displayLocale(language, region, use);
    expect([
      resolve('zh-Hant', null),
      resolve('en', null),
      resolve('zh-Hant', 'invalid!'),
      resolve('zh-Hant', 'AU'),
      resolve('en', 'VN'),
    ]).toEqual(['zh-Hant', 'en', 'zh-Hant', 'zh-Hant', 'en']);
  },
);
test.each(['date', 'number', 'sort'] as const)(
  '[SHELL-84.1] keeps the regional %s format only where that formatter provides it',
  (use) => {
    expect([
      displayLocale('zh-Hant', 'HK', use),
      displayLocale('en', 'AU', use),
    ]).toEqual(['zh-Hant-HK', use === 'sort' ? 'en' : 'en-AU']);
  },
);

test('[SHELL-84.1] Traditional Chinese falls back to Taiwan when the base date formatter switches to Simplified Chinese', () => {
  const original = Intl.DateTimeFormat.prototype.resolvedOptions;
  const spy = jest
    .spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions')
    .mockImplementation(function (this: Intl.DateTimeFormat) {
      const options = original.call(this);
      return options.locale === 'zh-Hant'
        ? { ...options, locale: 'zh-Hans-CN' }
        : options;
    });
  try {
    jest.isolateModules(() => {
      const fresh =
        jest.requireActual<typeof import('../../src/ui/i18n')>(
          '../../src/ui/i18n',
        );
      expect(fresh.displayLocale('zh-Hant', null, 'date')).toBe('zh-Hant-TW');
    });
  } finally {
    spy.mockRestore();
  }
});

// Only the injected arguments and these names are allowed Latin text here. A
// different English sentence is still a leak, and so is a part of a name.
const LATIN_NAMES = [
  // An abbreviation that Chinese has no other word for.
  'QR',
  // The phones and their systems.
  'iPhone',
  'iOS',
  'Android',
  // Chinese calls a phone's program an App, as Apple does.
  'App',
  // Apple's own names, which it does not translate.
  'App Store',
  'Apple Pay',
  // The account somebody signs in with is one at Apple.
  'Apple',
];
// These names belong only in the message that explains them: one country's card network, and the
// maker's name in Google Wallet, whose "Wallet" Chinese translates.
const LATIN_NAMES_IN: Readonly<Record<string, readonly string[]>> = {
  'recording.addBankNote': ['eftpos'],
  'recording.noteOnAndroid': ['Google'],
};

function expectTraditional(key: string, text: string) {
  // The longest first: "App" would leave the "Store" of "App Store" behind.
  const names = [...LATIN_NAMES, ...(LATIN_NAMES_IN[key] ?? [])].sort(
    (a, b) => b.length - a.length,
  );
  const allowed = new RegExp(`«[^»]+»|\\b(?:${names.join('|')})\\b`, 'gu');
  const prose = text.replace(allowed, '');
  expect({ key, residue: prose.match(/[A-Za-z]+/gu) ?? [] }).toEqual({
    key,
    residue: [],
  });
}

// How each interface language is written in both of them (SHELL-92.2): the only two messages that
// read the same in both.
const LANGUAGE_NAMES = ['English', '繁體中文'];

// Enumerate the shipping pair on every run, even for features added after these tests.
test('[SHELL-79.2] every shipped message has both forms', () => {
  const en = messages.en;
  const zh = messages[traditional];
  const keys = [...new Set([...Object.keys(en), ...Object.keys(zh)])];
  expect(keys.length).toBeGreaterThan(0);
  for (const key of keys) {
    expect(Object.hasOwn(en, key)).toBe(true);
    expect(Object.hasOwn(zh, key)).toBe(true);
    const source = en[key];
    const translated = zh[key];
    expect(typeof translated).toBe(typeof source);
    if (typeof source === 'string' && LANGUAGE_NAMES.includes(source)) {
      expect({ key, translated }).toEqual({ key, translated: source });
    } else if (typeof source === 'string') {
      expect(source.trim()).not.toBe('');
      expect(translated).toEqual(expect.stringMatching(/\S/u));
      expect(translated).not.toBe(source);
      expect(translated).not.toBe(key);
      if (typeof translated === 'string') expectTraditional(key, translated);
    } else {
      expect(typeof source).toBe('function');
      expect(translated).not.toBe(source);
      if (typeof translated === 'function') {
        const contract = parameters[key];
        expect(contract).toBeDefined();
        expect(Object.keys(contract ?? {}).length).toBeGreaterThan(0);
        // Independent probes for every numeric parameter. Only one changes at
        // a time, so two forms dropping the same argument cannot agree by omission.
        const numbers = Object.keys(contract).filter(
          (name) => contract[name] === 'count',
        );
        const base = Object.fromEntries(
          Object.entries(contract).map(([name, kind], i) => [
            name,
            kind === 'count' ? 17 + i : '«' + name + '»',
          ]),
        );
        const samples = [
          base,
          ...numbers.flatMap((name) =>
            [0, 1, 2].map((n) => ({ ...base, [name]: n })),
          ),
        ];
        for (const data of samples) {
          const english = source(data as never);
          const chinese = translated(data as never);
          expect(english).toEqual(expect.stringMatching(/\S/u));
          expect(chinese).toEqual(expect.stringMatching(/\S/u));
          expect(chinese).not.toBe(english);
          expect(chinese).not.toBe(key);
          expectTraditional(key, chinese);
          const embedded = (value: string) =>
            (value.match(/«[^»]+»|[0-9]+/gu) ?? []).sort();
          for (const value of [english, chinese]) {
            expect(value).not.toMatch(/NaN|undefined|\[object Object\]/);
            expect(embedded(value)).toEqual(
              expect.arrayContaining(Object.values(data).map(String)),
            );
          }
          expect(embedded(chinese)).toEqual(embedded(english));
        }
      }
    }
  }
});

// These concrete cases also pin the inputs independently of the catalog's
// declarations, and exercise the very functions the UI uses.
const shipped = (
  lang: 'en' | 'zh-Hant',
  key: string,
  data: Record<string, string | number>,
) => {
  const entry = messages[lang][key];
  return typeof entry === 'function' ? entry(data as never) : entry;
};

test.each([
  [0, '0 items'],
  [1, '1 item'],
  [2, '2 items'],
  [1234, '1,234 items'],
] as const)(
  '[SHELL-79.2] [LEDGER-126.2] the shipped count sentence for %i search results',
  (count, english) => {
    expect([
      shipped('en', 'ledger.items', { count }),
      shipped(traditional, 'ledger.items', { count }),
    ]).toEqual([
      english,
      expect.stringMatching(
        new RegExp(
          '^(?=[^0-9]*' +
            english.split(' ')[0] +
            '[^0-9]*$)(?=.*[\\u3400-\\u9fff])[^a-zA-Z]+$',
        ),
      ),
    ]);
  },
);

test.each([
  [0, 1, '0 groups and 1 expense'],
  [1, 0, '1 group and 0 expenses'],
  [1, 2, '1 group and 2 expenses'],
  [2, 1, '2 groups and 1 expense'],
  [1234, 2, '1234 groups and 2 expenses'],
] as const)(
  '[SHELL-79.2] [BACKUP-11.5] the shipped import summary for %i groups and %i expenses',
  (groups, expenses, english) => {
    const data = { groups, expenses, when: '«time»' };
    const chinese = shipped(traditional, 'backup.summary', data);
    expect({ en: shipped('en', 'backup.summary', data), zh: chinese }).toEqual({
      en:
        'This file was exported on «time» and has ' +
        english +
        '. Importing it replaces all the data on this phone. This cannot be undone.',
      zh: expect.stringContaining('«time»'),
    });
    expect(chinese).toMatch(
      new RegExp('(?:^|[^0-9])' + groups + '\\s*(?:個)?群組'),
    );
    expect(chinese).toMatch(
      new RegExp('(?:^|[^0-9])' + expenses + '\\s*筆支出'),
    );
  },
);

test.each([undefined, '', '   ', '\n\t'])(
  '[SHELL-80.1] a missing or blank form (%j) falls back for this message only',
  (missing) => {
    const forms = {
      en: () => 'Paid by 3 people',
      ...(missing === undefined ? {} : { 'zh-Hant': () => missing }),
    };
    expect([
      renderMessage(traditional, forms),
      renderMessage(traditional, {
        en: () => 'Add expense',
        'zh-Hant': () => '新增支出',
      }),
    ]).toEqual(['Paid by 3 people', '新增支出']);
  },
);

test('[SHELL-80.1] a fallback keeps the values and format for this invocation', () => {
  const amount = 'US$8.75';
  const name = 'Shopping';
  expect(
    renderMessage(traditional, { en: () => `${name} paid ${amount}` }),
  ).toBe('Shopping paid US$8.75');
});
