import { searchMapPlaces } from '../../src/ledger/map-search';

// What the app's own module, modules/map-search, hands over for a place reaches the Store
// sheet. The acceptance tests put a stand-in in the place of the whole of map-search.ts, so
// none of them would see a part of a place get lost between the two.

const mockSearch = jest.fn();

jest.mock('expo', () => ({
  requireOptionalNativeModule: () => ({
    search: (...asked: unknown[]) => mockSearch(...asked),
  }),
}));

const ZARA = {
  name: 'Zara',
  address: '220 新北市板橋區新站路28號',
  latitude: 25.0143,
  longitude: 121.4672,
};

test('a place keeps the short address the module gives from iOS 26 on', async () => {
  const found = { ...ZARA, shortAddress: '板橋區 新站路28號' };
  mockSearch.mockResolvedValue([found]);

  await expect(searchMapPlaces('Zara')).resolves.toEqual([found]);
});

test('a place keeps the parts the module gives before iOS 26, the empty ones too', async () => {
  const found = {
    ...ZARA,
    placemark: { number: '28號', road: '新站路', locality: '' },
  };
  mockSearch.mockResolvedValue([found]);

  await expect(searchMapPlaces('Zara')).resolves.toEqual([found]);
});

test('a place the module gives an empty address has none', async () => {
  mockSearch.mockResolvedValue([{ ...ZARA, address: '', shortAddress: '' }]);

  await expect(searchMapPlaces('Zara')).resolves.toEqual([
    { ...ZARA, address: null, shortAddress: '' },
  ]);
});
