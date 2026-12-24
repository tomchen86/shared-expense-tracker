import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { ensureDefaultCategories, listCategories } from '../../src/categories';
import {
  listRecentStores,
  savePersonalExpense,
  type Store,
} from '../../src/ledger/expenses';
import { StoreSheet } from '../../src/ledger/store-field';
import { ensureLocalIdentity } from '../../src/shell/identity';
import { appMigrations } from '../../src/shell/migrations';
import { initializeDatabase } from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';

// The Store sheet's search follows the field's text, spaces included, and Return takes the
// text it came with; the recent stores come out of the database each once, branches of one
// name apart.

const mockSearches: { text: string; answer: (places: Store[]) => void }[] = [];

jest.mock('../../src/ledger/map-search', () => ({
  searchMapPlaces: (text: string) =>
    new Promise<Store[]>((answer) => mockSearches.push({ text, answer })),
}));

jest.mock('../../src/ui/sheet', () => ({
  Sheet: ({ children }: { children: ReactNode }) => children,
}));

const STARBUCKS: Store = {
  name: 'Starbucks Taipei 101',
  address: 'No. 7, Section 5, Xinyi Road',
  latitude: 25.0336,
  longitude: 121.5648,
};

beforeEach(() => {
  mockSearches.length = 0;
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

async function openSheet() {
  const onPick = jest.fn();
  const onCancel = jest.fn();
  await render(
    <StoreSheet
      text=""
      recent={{ stores: [], center: undefined }}
      onPick={onPick}
      onCancel={onCancel}
    />,
  );
  return { onPick, onCancel, field: screen.getByLabelText('Search stores') };
}

async function type(
  field: Parameters<typeof fireEvent.changeText>[0],
  text: string,
) {
  await fireEvent.changeText(field, text);
  await act(async () => {
    jest.advanceTimersByTime(350);
  });
}

test('a space typed after a search was sent drops its answer and searches again', async () => {
  const { field } = await openSheet();
  await type(field, 'Star');
  await type(field, 'Star ');

  expect(mockSearches.map(({ text }) => text)).toEqual(['Star', 'Star']);
  await act(async () => mockSearches[0].answer([STARBUCKS]));
  expect(screen.queryByText(STARBUCKS.name)).toBeNull();

  await act(async () => mockSearches[1].answer([STARBUCKS]));
  expect(screen.getByText(STARBUCKS.name)).toBeTruthy();
});

test('Return takes the text it came with, not the text drawn last', async () => {
  const { field, onPick, onCancel } = await openSheet();
  await fireEvent.changeText(field, 'Starb');
  await fireEvent(field, 'submitEditing', {
    nativeEvent: { text: ' Starbucks ' },
  });
  expect(onPick).toHaveBeenCalledWith({
    name: 'Starbucks',
    address: null,
    latitude: null,
    longitude: null,
  });

  await fireEvent(field, 'submitEditing', { nativeEvent: { text: '  ' } });
  expect(onCancel).toHaveBeenCalledTimes(1);
  expect(onPick).toHaveBeenCalledTimes(1);
});

test('recent stores: each store once where it was last used, stores of one name apart, and the centre of the first located expense', async () => {
  jest.useRealTimers();
  const database = openNodeDatabase(':memory:');
  const identity = await initializeDatabase(
    database,
    appMigrations,
    false,
    async (tx) => {
      const made = await ensureLocalIdentity(tx);
      await ensureDefaultCategories(tx, made.personalSpaceId);
      return made;
    },
  );
  const [category] = await listCategories(database, identity.personalSpaceId);
  const at = (name: string, latitude: number | null): Store => ({
    name,
    address: latitude === null ? null : `${name} at ${latitude}`,
    latitude,
    longitude: latitude,
  });
  // Oldest first: the last one saved is the most recently edited.
  const saved = [
    at('Cafe', 2),
    at('Cafe', 1),
    at('Cafe', 2),
    at('Bakery', null),
    at('Market', 3),
    at('Cafe', null),
    at('Bakery', null),
  ];
  for (const [index, store] of saved.entries())
    await savePersonalExpense(database, identity, {
      title: `Expense ${index}`,
      amountMinor: 100,
      currency: 'USD',
      date: '2026-10-30',
      categoryId: category.id,
      store,
    });

  expect(await listRecentStores(database)).toEqual({
    stores: [
      at('Bakery', null),
      at('Cafe', null),
      at('Market', 3),
      at('Cafe', 2),
      at('Cafe', 1),
    ],
    center: { latitude: 3, longitude: 3 },
  });
  await database.close();
});
