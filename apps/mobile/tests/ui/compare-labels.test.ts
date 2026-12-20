import { compareLabels } from '../../src/ui/i18n/formats';

test('English label order ignores case and distinguishes accents', () => {
  const compare = compareLabels('en-EG');
  expect(compare('CAFE', 'cafe')).toBe(0);
  expect(compare('Cafe', 'Café')).toBeLessThan(0);
});

test('only English uses the default order when the platform rejects every explicit locale', () => {
  // Locale support is cached for the lifetime of the module.
  jest.isolateModules(() => {
    const formats = jest.requireActual<
      typeof import('../../src/ui/i18n/formats')
    >('../../src/ui/i18n/formats');
    const Collator = Intl.Collator;
    const requested: (string | undefined)[] = [];
    Intl.Collator = new Proxy(Collator, {
      construct(target, args) {
        const [locale] = args;
        requested.push(locale);
        if (locale !== undefined) throw new RangeError(locale);
        return Reflect.construct(target, args);
      },
    });
    try {
      const compare = formats.compareLabels('en-EG');
      expect(requested).toStrictEqual(['en-EG', 'en', 'en-US', undefined]);
      const names = ['Zulu', 'Åke', 'Café', 'CAFE', 'cafe'];
      const platform = new Collator(undefined, { sensitivity: 'accent' });
      expect([...names].sort(compare)).toEqual(names.sort(platform.compare));

      const taiwan = formats.compareLabels('zh-Hant-HK');
      expect(['Cafe', 'Café', 'Cafē'].sort(taiwan)).toEqual([
        'Cafē',
        'Café',
        'Cafe',
      ]);
    } finally {
      Intl.Collator = Collator;
    }
  });
});
