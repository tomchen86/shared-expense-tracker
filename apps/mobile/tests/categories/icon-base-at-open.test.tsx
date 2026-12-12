import { snapshotRecords } from '../../src/sync/records';
import {
  GAME,
  GIFT,
  chooseIcon,
  closeCategories,
  closeForm,
  openCategories,
  openEditCategory,
  pressIcon,
  select,
  selectedIcons,
} from '../acceptance/categories-icon-app';
import {
  LATER,
  MINUTE,
  appDatabase,
  at,
  baseOf,
  categoryOf,
  changed,
  eachTestGetsAPhone,
  eventsOf,
  groupId,
  receive,
  stamped,
  startShared,
} from '../acceptance/sync-app';

// An applied event can change a category's record and leave its row as it is: it gives the
// icon the category has a later stamp, or a null where the record had no icon unit. No
// screen is told then, so an open Group Categories still holds what it read before. Edit
// Category must open on the category as it is stored at that moment, so that the event of a
// choice names the stamp the record's icon unit has then. Each test starts as the sync
// tests do (sync-app): Brisbane is a shared ledger, and this phone's changes are stamped
// LATER, from counter 0.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest
      .requireActual<typeof import('../acceptance/sync-app')>(
        '../acceptance/sync-app',
      )
      .openPhone(),
}));

// Not virtual, as in the expense form's acceptance tests.
jest.mock('expo-localization', () => {
  const phone = () =>
    jest.requireActual<typeof import('../acceptance/ledger-expense-app')>(
      '../acceptance/ledger-expense-app',
    );
  return {
    ...jest.requireActual<object>('expo-localization'),
    getLocales: () => phone().phoneLocales(),
    getCalendars: () => phone().phoneCalendars(),
    useLocales: () => phone().phoneLocales(),
    useCalendars: () => phone().phoneCalendars(),
  };
});

eachTestGetsAPhone('icon-base-at-open-');

/** When the other phone's event is stamped: after everything this phone wrote. */
const MEANWHILE = at(LATER + 2 * MINUTE);

/** The icon unit of the category's record in Brisbane, as the phone stores it now. */
async function iconUnit(id: string) {
  const records = await snapshotRecords(
    appDatabase(),
    await groupId('Brisbane'),
  );
  const record = records.find(
    (each) => each.type === 'category' && each.id === id,
  );
  return (record?.units as Record<string, unknown> | undefined)?.icon;
}

/** Opens Edit Category of `name` on the open list, chooses the game and saves. */
const chooseGame = (name: string) =>
  eventsOf(async () => {
    await openEditCategory(name);
    await pressIcon(select(GAME));
    await closeForm('Save');
    await closeCategories();
  });

test('a choice is based on the later stamp another phone gave the same icon while the list was open', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const shopping = await categoryOf('Brisbane', 'Shopping');
  await chooseIcon('Shopping', select(GIFT), brisbane);
  expect(await iconUnit(shopping.id)).toEqual({
    value: GIFT,
    stamp: stamped(0),
  });
  await openCategories(brisbane);

  // The row holds the gift already: only the record changes.
  await receive(
    brisbane,
    changed('category', shopping.id, MEANWHILE, { icon: GIFT }),
  );
  expect(await iconUnit(shopping.id)).toEqual({
    value: GIFT,
    stamp: MEANWHILE,
  });
  const events = await chooseGame('Shopping');

  expect(events).toHaveLength(1);
  expect(events[0]).toMatchObject({
    type: 'category',
    id: shopping.id,
    units: { icon: { value: GAME } },
  });
  expect(baseOf(events[0], 'icon')).toEqual(MEANWHILE);
});

test('a choice is based on the stamp of the null another phone gave a category without an icon unit while the list was open', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const health = await categoryOf('Brisbane', 'Health');
  expect(await iconUnit(health.id)).toBeUndefined();
  await openCategories(brisbane);

  // The row has no icon already: only the record changes.
  await receive(
    brisbane,
    changed('category', health.id, MEANWHILE, { icon: null }),
  );
  expect(await iconUnit(health.id)).toEqual({ value: null, stamp: MEANWHILE });
  const events = await chooseGame('Health');

  expect(events).toHaveLength(1);
  expect(events[0]).toMatchObject({
    type: 'category',
    id: health.id,
    units: { icon: { value: GAME } },
  });
  expect(baseOf(events[0], 'icon')).toEqual(MEANWHILE);
});

test('the form opens with the icon stored when its row is pressed, and keeps the stamp it opened with while it is open', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const shopping = await categoryOf('Brisbane', 'Shopping');
  await chooseIcon('Shopping', select(GIFT), brisbane);
  await openCategories(brisbane);
  await receive(
    brisbane,
    changed('category', shopping.id, MEANWHILE, { icon: GIFT }),
  );

  const events = await eventsOf(async () => {
    await openEditCategory('Shopping');
    expect(selectedIcons()).toEqual([select(GIFT)]);
    // A still later stamp for the same icon arrives while the form is open.
    await receive(
      brisbane,
      changed('category', shopping.id, at(LATER + 3 * MINUTE), { icon: GIFT }),
    );
    await pressIcon(select(GAME));
    await closeForm('Save');
    await closeCategories();
  });

  expect(events).toHaveLength(1);
  expect(baseOf(events[0], 'icon')).toEqual(MEANWHILE);
});
