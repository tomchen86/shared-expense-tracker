import { waitFor } from '@testing-library/react-native';
import { snapshotRecords } from '../../src/sync/records';
import {
  editCategory,
  expectFormClosed,
  fillForm,
  openNewExpense,
  press,
  restart,
} from './ledger-expense-app';
import { card, linesIn } from './ledger-expense-list-app';
import {
  addGroupExpense,
  chooseGroup,
  choosePayer,
  chooseSharers,
  openNewCategory as openNewCategoryFromExpense,
  pressInCategoryForm,
  startWithGroups,
} from './ledger-group-expense-app';
import { alertsShown } from './group-details-app';
import {
  allowWrites,
  failWrites,
  failWritesAfter,
} from './shell-appearance-app';
import {
  AUTOMATIC,
  BAGS,
  CART,
  GAME,
  GIFT,
  HOTEL,
  RUNNER,
  TAG,
  TREX,
  addCategoryWithIcon,
  changeCategory,
  chooseIcon,
  closeCategories,
  closeForm,
  emojiOn,
  formIsOpen,
  openCategories,
  openEditCategory,
  openNewCategory,
  pressIcon,
  pressInForm,
  select,
  selectedFor,
  selectedIcons,
  typeName,
} from './categories-icon-app';
import {
  BRISBANE,
  LATER,
  MINUTE,
  SHARED_STAMP,
  START,
  YOU,
  appDatabase,
  at,
  baseOf,
  categoriesShown,
  categoryNames,
  categoryOf,
  changed,
  closeGroupCategories,
  created,
  eachTestGetsAPhone,
  eventsOf,
  everything,
  expectUnsentAreValid,
  expenseTitled,
  groupId,
  openGroupCategories,
  receive,
  refused,
  removeGroupCategory,
  restoreGroupCategory,
  setClock,
  share,
  stamped,
  startShared,
  unsent,
} from './sync-app';
import { refuseOwn, unapplied } from './sync-unapplied-app';

// Runs on iOS. Each test starts the app as the group expense tests do, with Taylor saved
// as your name and Brisbane's members Taylor, Casey and Blake; unless it says otherwise,
// Brisbane is a shared ledger since 2026-10-30T04:00:00Z with phone-a as this phone's
// device ID, and the clock is a minute later (sync-app). It chooses icons as a person
// would, in the category form, reads the events the phone wrote for upload through the
// sync capability's listUnsentSyncEvents, and hands the app events that other phones
// wrote through applySyncEvents.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest.requireActual<typeof import('./sync-app')>('./sync-app').openPhone(),
}));

// Not virtual, as in ledger-expense-form.test.tsx.
jest.mock('expo-localization', () => {
  const phone = () =>
    jest.requireActual<typeof import('./ledger-expense-app')>(
      './ledger-expense-app',
    );
  return {
    ...jest.requireActual<object>('expo-localization'),
    getLocales: () => phone().phoneLocales(),
    getCalendars: () => phone().phoneCalendars(),
    useLocales: () => phone().phoneLocales(),
    useCalendars: () => phone().phoneCalendars(),
  };
});

eachTestGetsAPhone('sync-category-icon-');

const HOTELS = 'd0000000-0000-4000-8000-000000000001';
const HOTELS_UNITS = { name: 'Hotels', color: '#00ACC1', archived: false };
const TWO_GROUPS = { ...BRISBANE, Tokyo: ['Casey'] };
const SAVE_FAILED = [
  'Unable to Save Category',
  'Your category could not be saved. Please try again.',
];

/** An event that changes units of a category. */
const categoryChanged = (
  id: string,
  stamp: object,
  units: Record<string, { value: unknown; base?: object }>,
) => ({ version: 1, stamp, type: 'category', id, units });

/** Adds a Brisbane expense of yours alone under `category`. */
const spendInBrisbane = (category: string, title: string) =>
  addGroupExpense({
    group: 'Brisbane',
    title,
    payer: YOU,
    sharers: [YOU],
    category,
  });

/** The names of the units an event changes, in the order it holds them. */
const unitNames = (event: unknown) =>
  Object.keys((event as { units?: object }).units ?? {});

type Kept = { value: unknown; stamp: unknown } | undefined;

/** The units of the category with this ID in the snapshot the phone would make of Brisbane now. */
async function keptUnits(id: string) {
  const records = await snapshotRecords(
    appDatabase(),
    await groupId('Brisbane'),
  );
  const record = records.find(
    (each) => each.type === 'category' && each.id === id,
  );
  return (record?.units ?? {}) as Record<string, Kept>;
}

// SYNC-472.3: the events a choice writes

test('[SYNC-472.3] [SYNC-38.3] writes the icon of a new category in an event of its own, after a first event that holds no icon, with no base', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');

  const events = await eventsOf(() =>
    addCategoryWithIcon('Gym', select(GAME), brisbane),
  );

  const gym = await categoryOf('Brisbane', 'Gym');
  expect(events).toEqual([
    categoryChanged(gym.id, stamped(0), {
      name: { value: 'Gym' },
      color: { value: '#43A047' },
      archived: { value: false },
    }),
    categoryChanged(gym.id, stamped(1), { icon: { value: GAME } }),
  ]);
  await expectUnsentAreValid();
});

test('[SYNC-472.3] writes no icon for a category added with Automatic selected', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  // The form has the icons, and Automatic is the one selected.
  expect(await selectedFor('Health', brisbane)).toEqual([AUTOMATIC]);

  const events = await eventsOf(() =>
    addCategoryWithIcon('Gym', undefined, brisbane),
  );

  const gym = await categoryOf('Brisbane', 'Gym');
  expect(events).toEqual([
    categoryChanged(gym.id, stamped(0), {
      name: { value: 'Gym' },
      color: { value: '#43A047' },
      archived: { value: false },
    }),
  ]);
  expect(await keptUnits(gym.id)).not.toHaveProperty('icon');
});

test('[SYNC-472.3] [SYNC-38.3] writes each change of an icon alone, based on the stamp the icon had, and null for Automatic', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const shopping = await categoryOf('Brisbane', 'Shopping');

  const events = await eventsOf(async () => {
    await chooseIcon('Shopping', select(GIFT), brisbane);
    await chooseIcon('Shopping', select(CART), brisbane);
    await chooseIcon('Shopping', AUTOMATIC, brisbane);
  });

  expect(events).toEqual([
    categoryChanged(shopping.id, stamped(0), { icon: { value: GIFT } }),
    categoryChanged(shopping.id, stamped(1), {
      icon: { value: CART, base: stamped(0) },
    }),
    categoryChanged(shopping.id, stamped(2), {
      icon: { value: null, base: stamped(1) },
    }),
  ]);
  await expectUnsentAreValid();
});

test('[SYNC-472.3] writes a rename and a new icon saved together as two events, the name first', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const shopping = await categoryOf('Brisbane', 'Shopping');

  const events = await eventsOf(() =>
    changeCategory(
      'Shopping',
      { newName: 'Groceries', icon: select(GIFT) },
      brisbane,
    ),
  );

  expect(events).toEqual([
    categoryChanged(shopping.id, stamped(0), {
      name: { value: 'Groceries', base: SHARED_STAMP },
    }),
    categoryChanged(shopping.id, stamped(1), { icon: { value: GIFT } }),
  ]);
});

test('[SYNC-472.3] writes only the name when a category with a chosen icon is renamed', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const shopping = await categoryOf('Brisbane', 'Shopping');
  await chooseIcon('Shopping', select(GIFT), brisbane);

  const events = await eventsOf(() =>
    editCategory('Shopping', 'Groceries', undefined, brisbane),
  );

  expect(events).toEqual([
    categoryChanged(shopping.id, stamped(1), {
      name: { value: 'Groceries', base: SHARED_STAMP },
    }),
  ]);
  expect(await selectedFor('Groceries', brisbane)).toEqual([select(GIFT)]);
});

test('[SYNC-472.3] writes no event, and takes no stamp, when the icon saved is the one the category has', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const other = await categoryOf('Brisbane', 'Other');
  const first = await eventsOf(() =>
    chooseIcon('Shopping', select(GIFT), brisbane),
  );
  expect(first.map((event) => event.stamp)).toEqual([stamped(0)]);

  const none = await eventsOf(async () => {
    // Nothing changed; the selected icon pressed again; Automatic for a category with none.
    await changeCategory('Shopping', {}, brisbane);
    await chooseIcon('Shopping', select(GIFT), brisbane);
    await chooseIcon('Health', AUTOMATIC, brisbane);
  });
  const next = await eventsOf(() =>
    editCategory('Other', 'Misc', undefined, brisbane),
  );

  expect(none).toEqual([]);
  expect(next).toEqual([
    categoryChanged(other.id, stamped(1), {
      name: { value: 'Misc', base: SHARED_STAMP },
    }),
  ]);
});

test('[SYNC-472.3] [CATEGORIES-68.2] leaves an icon the app does not offer when the form is saved without choosing, and writes null once Automatic is chosen', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const shopping = await categoryOf('Brisbane', 'Shopping');
  // The form marks Automatic for a category without an icon, so nothing marked means an icon.
  expect(await selectedFor('Health', brisbane)).toEqual([AUTOMATIC]);
  await receive(
    brisbane,
    changed('category', shopping.id, at(START + MINUTE / 2), { icon: TREX }),
  );

  const renamed = await eventsOf(() =>
    editCategory('Shopping', 'Groceries', undefined, brisbane),
  );
  const still = await selectedFor('Groceries', brisbane);
  const keptAfterRename = (await keptUnits(shopping.id)).icon;
  const undone = await eventsOf(() =>
    chooseIcon('Groceries', AUTOMATIC, brisbane),
  );

  expect(renamed).toEqual([
    categoryChanged(shopping.id, stamped(0), {
      name: { value: 'Groceries', base: SHARED_STAMP },
    }),
  ]);
  expect(still).toEqual([]);
  expect(keptAfterRename).toEqual({
    value: TREX,
    stamp: at(START + MINUTE / 2),
  });
  expect((await keptUnits(shopping.id)).icon?.value).toBeNull();
  expect(undone).toHaveLength(1);
  expect(undone[0]).toMatchObject({
    type: 'category',
    id: shopping.id,
    units: { icon: { value: null, base: at(START + MINUTE / 2) } },
  });
  expect(unitNames(undone[0])).toEqual(['icon']);
  expect(await selectedFor('Groceries', brisbane)).toEqual([AUTOMATIC]);
});

test('[SYNC-472.3] [CATEGORIES-68.2] writes only the name, and keeps the icon another phone chose while Edit Category was open, when the form is saved without choosing', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const shopping = await categoryOf('Brisbane', 'Shopping');
  await spendInBrisbane('Shopping', 'Lunch');
  await openCategories(brisbane);
  await openEditCategory('Shopping');
  expect(selectedIcons()).toEqual([AUTOMATIC]);

  await receive(
    brisbane,
    changed('category', shopping.id, at(START + MINUTE / 2), { icon: GIFT }),
  );
  const whileOpen = selectedIcons();
  const events = await eventsOf(async () => {
    await typeName('Groceries');
    await closeForm('Save');
    await closeCategories();
  });

  // The open form keeps the selection it opened with.
  expect(whileOpen).toEqual([AUTOMATIC]);
  // Lunch's event took the phone's first stamp.
  expect(events).toEqual([
    categoryChanged(shopping.id, stamped(1), {
      name: { value: 'Groceries', base: SHARED_STAMP },
    }),
  ]);
  expect((await keptUnits(shopping.id)).icon).toEqual({
    value: GIFT,
    stamp: at(START + MINUTE / 2),
  });
  await waitFor(() => expect(emojiOn('Lunch')).toEqual([GIFT]));
  expect(await selectedFor('Groceries', brisbane)).toEqual([select(GIFT)]);
});

test('[SYNC-472.3] bases a choice on the stamp the icon had when the form opened, and on none when it had no icon then, though another phone changed the icon meanwhile', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const shopping = await categoryOf('Brisbane', 'Shopping');
  const health = await categoryOf('Brisbane', 'Health');
  await chooseIcon('Shopping', select(GIFT), brisbane);
  const opensWith: string[][] = [];

  /** Opens the form of `name`, takes in another phone's later cart for it, then chooses the game and saves. */
  const chooseOver = (name: string, id: string, counter: number) =>
    eventsOf(async () => {
      await openCategories(brisbane);
      await openEditCategory(name);
      opensWith.push(selectedIcons());
      await receive(
        brisbane,
        changed('category', id, at(LATER + MINUTE, counter), { icon: CART }),
      );
      await pressIcon(select(GAME));
      await closeForm('Save');
      await closeCategories();
    });
  const overChosen = await chooseOver('Shopping', shopping.id, 0);
  const overNone = await chooseOver('Health', health.id, 1);

  expect(opensWith).toEqual([[select(GIFT)], [AUTOMATIC]]);
  expect(overChosen).toHaveLength(1);
  expect(overChosen[0]).toMatchObject({
    type: 'category',
    id: shopping.id,
    units: { icon: { value: GAME, base: stamped(0) } },
  });
  expect(unitNames(overChosen[0])).toEqual(['icon']);
  expect(overNone).toHaveLength(1);
  expect(overNone[0]).toMatchObject({
    type: 'category',
    id: health.id,
    units: { icon: { value: GAME } },
  });
  expect(unitNames(overNone[0])).toEqual(['icon']);
  expect(baseOf(overNone[0], 'icon')).toBeUndefined();
  expect(await selectedFor('Shopping', brisbane)).toEqual([select(GAME)]);
  expect(await selectedFor('Health', brisbane)).toEqual([select(GAME)]);
});

test('[SYNC-472.3] bases a choice on the stamp another phone gave the same icon while the list of categories was open, not on the one it gave it again while the form was open', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const shopping = await categoryOf('Brisbane', 'Shopping');
  await chooseIcon('Shopping', select(GIFT), brisbane);
  await openCategories(brisbane);

  // The same icon, later: only the stamp of the record's icon changes.
  await receive(
    brisbane,
    changed('category', shopping.id, at(LATER + MINUTE), { icon: GIFT }),
  );
  const kept = (await keptUnits(shopping.id)).icon;
  let opensWith: string[] = [];
  let keptWhileOpen: Kept;
  const events = await eventsOf(async () => {
    await openEditCategory('Shopping');
    opensWith = selectedIcons();
    // The same icon once more, with the form open: the base stays the stamp at opening.
    await receive(
      brisbane,
      changed('category', shopping.id, at(LATER + 2 * MINUTE), { icon: GIFT }),
    );
    keptWhileOpen = (await keptUnits(shopping.id)).icon;
    await pressIcon(select(GAME));
    await closeForm('Save');
    await closeCategories();
  });

  expect(kept).toEqual({ value: GIFT, stamp: at(LATER + MINUTE) });
  expect(opensWith).toEqual([select(GIFT)]);
  expect(keptWhileOpen).toEqual({
    value: GIFT,
    stamp: at(LATER + 2 * MINUTE),
  });
  expect(events).toHaveLength(1);
  expect(events[0]).toMatchObject({
    type: 'category',
    id: shopping.id,
    units: { icon: { value: GAME } },
  });
  expect(unitNames(events[0])).toEqual(['icon']);
  expect(baseOf(events[0], 'icon')).toEqual(at(LATER + MINUTE));
  expect(await selectedFor('Shopping', brisbane)).toEqual([select(GAME)]);
});

test('[SYNC-472.3] bases a choice on the stamp of a null icon that arrived for a category without one while the list of categories was open', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const health = await categoryOf('Brisbane', 'Health');
  await openCategories(brisbane);

  // The category goes on having no chosen icon; its record now holds a null one.
  await receive(
    brisbane,
    changed('category', health.id, at(START + MINUTE / 2), { icon: null }),
  );
  const kept = (await keptUnits(health.id)).icon;
  let opensWith: string[] = [];
  const events = await eventsOf(async () => {
    await openEditCategory('Health');
    opensWith = selectedIcons();
    await pressIcon(select(GAME));
    await closeForm('Save');
    await closeCategories();
  });

  expect(kept).toEqual({ value: null, stamp: at(START + MINUTE / 2) });
  expect(opensWith).toEqual([AUTOMATIC]);
  expect(events).toEqual([
    categoryChanged(health.id, stamped(0), {
      icon: { value: GAME, base: at(START + MINUTE / 2) },
    }),
  ]);
  expect(await selectedFor('Health', brisbane)).toEqual([select(GAME)]);
});

test('[SYNC-472.3] writes the category, then its icon, then the expense, when the category is added from the expense form', async () => {
  await startShared();

  const events = await eventsOf(async () => {
    await openNewExpense();
    await fillForm({ amount: '100.01', title: 'Dinner' });
    await chooseGroup('Brisbane');
    await choosePayer('Casey');
    await chooseSharers(YOU);
    await openNewCategoryFromExpense();
    await typeName('Gym');
    await pressIcon(select(GAME));
    await pressInCategoryForm('Add');
    await press('Add');
    await expectFormClosed();
  });

  const gym = await categoryOf('Brisbane', 'Gym');
  expect(events.map((event) => [event.type, event.id, event.stamp])).toEqual([
    ['category', gym.id, stamped(0)],
    ['category', gym.id, stamped(1)],
    ['expense', (await expenseTitled('Dinner')).id, stamped(2)],
  ]);
  expect(events[1]).toEqual(
    categoryChanged(gym.id, stamped(1), { icon: { value: GAME } }),
  );
});

test('[SYNC-472.3] writes no event for an icon chosen in the personal space or in a group that is not a shared ledger', async () => {
  await startShared(TWO_GROUPS);
  const tokyo = await groupId('Tokyo');

  const events = await eventsOf(async () => {
    await chooseIcon('Shopping', select(GIFT));
    await chooseIcon('Shopping', select(GIFT), tokyo);
  });

  expect(events).toEqual([]);
  expect(await selectedFor('Shopping')).toEqual([select(GIFT)]);
  expect(await selectedFor('Shopping', tokyo)).toEqual([select(GIFT)]);
});

test('[SYNC-472.3] keeps neither the icon nor an event when the category cannot be saved', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  await openCategories(brisbane);
  await openEditCategory('Shopping');
  await pressIcon(select(GIFT));

  failWrites();
  await pressInForm('Save');

  expect(alertsShown().at(-1)).toEqual(SAVE_FAILED);
  allowWrites();
  expect(await unsent()).toEqual([]);
  await closeForm('Cancel');
  await closeCategories();
  expect(await selectedFor('Shopping', brisbane)).toEqual([AUTOMATIC]);
});

test('[SYNC-472.3] keeps neither the rename, the icon nor an event when a write of the save fails, whichever it is', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const shopping = await categoryOf('Brisbane', 'Shopping');
  await openCategories(brisbane);
  await openEditCategory('Shopping');
  await typeName('Groceries');
  await pressIcon(select(GIFT));
  const before = everything();

  let writesThrough = 0;
  for (; ; writesThrough += 1) {
    if (writesThrough > 60) throw new Error('The save never went through');
    const shown = alertsShown().length;
    failWritesAfter(writesThrough);
    await pressInForm('Save');
    await waitFor(() =>
      expect(!formIsOpen() || alertsShown().length > shown).toBe(true),
    );
    if (!formIsOpen()) break;
    expect(alertsShown().at(-1)).toEqual(SAVE_FAILED);
    expect(everything()).toEqual(before);
  }
  allowWrites();
  await closeCategories();

  expect(writesThrough).toBeGreaterThan(1);
  expect((await unsent()).map((event) => event.content)).toEqual([
    categoryChanged(shopping.id, stamped(0), {
      name: { value: 'Groceries', base: SHARED_STAMP },
    }),
    categoryChanged(shopping.id, stamped(1), { icon: { value: GIFT } }),
  ]);
  expect(await selectedFor('Groceries', brisbane)).toEqual([select(GIFT)]);
});

test('[SYNC-472.3] keeps neither the new category, its icon nor an event when a write of adding it fails, whichever it is', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  await openCategories(brisbane);
  await openNewCategory();
  await typeName('Gym');
  await pressIcon(select(GAME));
  const before = everything();

  let writesThrough = 0;
  for (; ; writesThrough += 1) {
    if (writesThrough > 60) throw new Error('The save never went through');
    const shown = alertsShown().length;
    failWritesAfter(writesThrough);
    await pressInForm('Add');
    await waitFor(() =>
      expect(!formIsOpen() || alertsShown().length > shown).toBe(true),
    );
    if (!formIsOpen()) break;
    expect(alertsShown().at(-1)).toEqual(SAVE_FAILED);
    // Neither the category nor its first event stays when the icon's write fails.
    expect(everything()).toEqual(before);
  }
  allowWrites();
  await closeCategories();

  expect(writesThrough).toBeGreaterThan(1);
  const gym = await categoryOf('Brisbane', 'Gym');
  expect((await unsent()).map((event) => event.content)).toEqual([
    categoryChanged(gym.id, stamped(0), {
      name: { value: 'Gym' },
      color: { value: '#43A047' },
      archived: { value: false },
    }),
    categoryChanged(gym.id, stamped(1), { icon: { value: GAME } }),
  ]);
  expect(await selectedFor('Gym', brisbane)).toEqual([select(GAME)]);
  expect((await keptUnits(gym.id)).icon).toEqual({
    value: GAME,
    stamp: stamped(1),
  });
});

// SYNC-473.1: a group that becomes a shared ledger

test('[SYNC-473.1] gives the icon unit the category’s stamp when the group becomes a shared ledger, and none to a category without a chosen icon', async () => {
  await startWithGroups(BRISBANE);
  const brisbane = await groupId('Brisbane');
  await chooseIcon('Shopping', select(GIFT), brisbane);

  const shared = await eventsOf(() => share('Brisbane'));
  setClock(LATER);
  const events = await eventsOf(async () => {
    await chooseIcon('Shopping', select(CART), brisbane);
    await editCategory('Shopping', 'Groceries', undefined, brisbane);
    await chooseIcon('Health', select(GAME), brisbane);
  });

  expect(shared).toEqual([]);
  expect(events.map(unitNames)).toEqual([['icon'], ['name'], ['icon']]);
  expect(baseOf(events[0], 'icon')).toEqual(SHARED_STAMP);
  expect(baseOf(events[0], 'icon')).toEqual(baseOf(events[1], 'name'));
  expect(baseOf(events[2], 'icon')).toBeUndefined();
});

test('[SYNC-473.1] gives the icon unit to an archived category too', async () => {
  await startWithGroups(BRISBANE);
  const brisbane = await groupId('Brisbane');
  await addCategoryWithIcon('Gym', select(GAME), brisbane);
  await spendInBrisbane('Gym', 'Squat rack');
  await openGroupCategories(brisbane);
  await removeGroupCategory('Gym', 'Archive');
  await closeGroupCategories();

  await share('Brisbane');
  setClock(LATER);
  const events = await eventsOf(async () => {
    await openGroupCategories(brisbane);
    await restoreGroupCategory('Gym');
    await closeGroupCategories();
    await chooseIcon('Gym', select(RUNNER), brisbane);
  });

  expect(events.map(unitNames)).toEqual([['archived'], ['icon']]);
  expect(baseOf(events[0], 'archived')).toEqual(SHARED_STAMP);
  expect(baseOf(events[1], 'icon')).toEqual(SHARED_STAMP);
  expect(baseOf(events[1], 'icon')).toEqual(baseOf(events[0], 'archived'));
});

test('[SYNC-473.1] puts the chosen icons in the snapshot the phone makes, and no icon unit for a category without one', async () => {
  await startWithGroups(BRISBANE);
  const brisbane = await groupId('Brisbane');
  await chooseIcon('Shopping', select(GIFT), brisbane);

  await share('Brisbane');
  setClock(LATER);

  const shopping = await categoryOf('Brisbane', 'Shopping');
  const health = await categoryOf('Brisbane', 'Health');
  const kept = await keptUnits(shopping.id);
  expect(Object.keys(kept).sort()).toEqual([
    'archived',
    'color',
    'icon',
    'name',
  ]);
  expect(kept.icon).toEqual({ value: GIFT, stamp: SHARED_STAMP });
  expect(kept.icon?.stamp).toEqual(kept.name?.stamp);
  expect(Object.keys(await keptUnits(health.id)).sort()).toEqual([
    'archived',
    'color',
    'name',
  ]);
});

// SYNC-474.2: applying a received icon

test('[SYNC-474.2] draws an icon another phone chose on the open list, and selects it in Edit Category', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const shopping = await categoryOf('Brisbane', 'Shopping');
  await spendInBrisbane('Shopping', 'Lunch');
  expect(emojiOn('Lunch')).toEqual([BAGS]);

  await receive(
    brisbane,
    changed('category', shopping.id, at(LATER), { icon: GIFT }),
  );

  await waitFor(() => expect(emojiOn('Lunch')).toEqual([GIFT]));
  expect(await selectedFor('Shopping', brisbane)).toEqual([select(GIFT)]);
  expect(await refused()).toEqual([]);
});

test('[SYNC-474.2] leaves the selection of an open Edit Category as it is when an icon arrives, and selects that icon the next time it opens', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const shopping = await categoryOf('Brisbane', 'Shopping');
  await openCategories(brisbane);
  await openEditCategory('Shopping');
  expect(selectedIcons()).toEqual([AUTOMATIC]);

  await receive(
    brisbane,
    changed('category', shopping.id, at(LATER), { icon: GIFT }),
  );

  expect(selectedIcons()).toEqual([AUTOMATIC]);
  await closeForm('Cancel');
  await closeCategories();
  expect(await selectedFor('Shopping', brisbane)).toEqual([select(GIFT)]);
  expect(await unsent()).toEqual([]);
});

test.each([
  [
    'in an event of its own after the first event',
    [
      created('category', HOTELS, at(LATER), HOTELS_UNITS),
      changed('category', HOTELS, at(LATER, 1), { icon: HOTEL }),
    ],
  ],
  [
    'in the first event',
    [created('category', HOTELS, at(LATER), { ...HOTELS_UNITS, icon: HOTEL })],
  ],
  [
    'in an event that arrives before the first event',
    [
      changed('category', HOTELS, at(LATER, 1), { icon: HOTEL }),
      created('category', HOTELS, at(LATER), HOTELS_UNITS),
    ],
  ],
])(
  '[SYNC-474.2] stores the icon of a category another phone added, sent %s',
  async (_how, events) => {
    await startShared();
    const brisbane = await groupId('Brisbane');

    for (const event of events) await receive(brisbane, event);

    await openGroupCategories(brisbane);
    expect(categoriesShown().active.at(-1)).toEqual(['Hotels', '#00ACC1']);
    await closeGroupCategories();
    expect(await selectedFor('Hotels', brisbane)).toEqual([select(HOTEL)]);
    expect(await refused()).toEqual([]);
  },
);

test('[SYNC-474.2] lists no category that has only its icon', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const before = await namesOfBrisbane(brisbane);

  await receive(
    brisbane,
    changed('category', HOTELS, at(LATER), { icon: HOTEL }),
  );

  // The event applied: it is not among the refused ones.
  expect(await refused()).toEqual([]);
  expect(await namesOfBrisbane(brisbane)).toEqual(before);
});

/** The names Brisbane's Group Categories lists under CATEGORIES. */
async function namesOfBrisbane(brisbane: string) {
  await openGroupCategories(brisbane);
  const names = categoryNames();
  await closeGroupCategories();
  return names;
}

test('[SYNC-474.2] goes back to the emoji of the name when another phone sets the icon to none', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const shopping = await categoryOf('Brisbane', 'Shopping');
  await spendInBrisbane('Shopping', 'Lunch');
  await chooseIcon('Shopping', select(GIFT), brisbane);
  await waitFor(() => expect(emojiOn('Lunch')).toEqual([GIFT]));

  await receive(
    brisbane,
    changed('category', shopping.id, at(LATER + MINUTE), { icon: null }),
  );

  await waitFor(() => expect(emojiOn('Lunch')).toEqual([BAGS]));
  expect(await selectedFor('Shopping', brisbane)).toEqual([AUTOMATIC]);
});

test('[SYNC-474.2] keeps the stored icon when another phone only renames, recolors or archives the category', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const shopping = await categoryOf('Brisbane', 'Shopping');
  await spendInBrisbane('Shopping', 'Lunch');
  await chooseIcon('Shopping', select(GIFT), brisbane);

  await receive(
    brisbane,
    changed('category', shopping.id, at(LATER + MINUTE), {
      name: 'Groceries',
    }),
    changed('category', shopping.id, at(LATER + MINUTE, 1), {
      color: '#00ACC1',
    }),
    changed('category', shopping.id, at(LATER + MINUTE, 2), {
      archived: true,
    }),
  );

  await waitFor(() =>
    expect(linesIn(card('Lunch'))).toContain('Groceries (Archived)'),
  );
  expect(emojiOn('Lunch')).toEqual([GIFT]);
  // Lunch's event took the phone's first stamp, and the icon's the second.
  expect((await keptUnits(shopping.id)).icon).toEqual({
    value: GIFT,
    stamp: stamped(1),
  });
});

test('[SYNC-474.2] keeps its own later icon when an earlier one arrives, and takes a later one', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const shopping = await categoryOf('Brisbane', 'Shopping');
  await chooseIcon('Shopping', select(GIFT), brisbane);

  await receive(
    brisbane,
    changed('category', shopping.id, at(START + MINUTE / 2), { icon: CART }),
  );
  const afterEarlier = await selectedFor('Shopping', brisbane);
  await receive(
    brisbane,
    changed('category', shopping.id, at(LATER + MINUTE), { icon: CART }),
  );

  expect(afterEarlier).toEqual([select(GIFT)]);
  expect(await selectedFor('Shopping', brisbane)).toEqual([select(CART)]);
});

test('[SYNC-474.2] gives the group’s Uncategorized no icon, whatever an event says', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const uncategorized = await categoryOf('Brisbane', 'Uncategorized');
  const shopping = await categoryOf('Brisbane', 'Shopping');
  await spendInBrisbane('Uncategorized', 'Snack');
  await spendInBrisbane('Shopping', 'Lunch');

  await receive(
    brisbane,
    changed('category', uncategorized.id, at(LATER), { icon: GIFT }),
    changed('category', shopping.id, at(LATER, 1), { icon: GIFT }),
  );

  // The same event gives Shopping its icon.
  await waitFor(() => expect(emojiOn('Lunch')).toEqual([GIFT]));
  expect(emojiOn('Snack')).toEqual([TAG]);
  expect((await keptUnits(uncategorized.id)).icon).toBeUndefined();
});

test('[SYNC-474.2] draws a received icon after a relaunch', async () => {
  const app = await startShared();
  const brisbane = await groupId('Brisbane');
  const shopping = await categoryOf('Brisbane', 'Shopping');
  await spendInBrisbane('Shopping', 'Lunch');
  await receive(
    brisbane,
    changed('category', shopping.id, at(LATER), { icon: GIFT }),
  );

  await restart(app);

  await waitFor(() => expect(emojiOn('Lunch')).toEqual([GIFT]));
});

test('[SYNC-474.2] takes back its own icon when every phone refuses the event, and lists the change', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const shopping = await categoryOf('Brisbane', 'Shopping');
  await spendInBrisbane('Shopping', 'Lunch');
  await chooseIcon('Shopping', select(GIFT), brisbane);
  await waitFor(() => expect(emojiOn('Lunch')).toEqual([GIFT]));
  const [, chosen] = await unsent();

  await refuseOwn(brisbane, chosen);

  await waitFor(() => expect(emojiOn('Lunch')).toEqual([BAGS]));
  expect(await selectedFor('Shopping', brisbane)).toEqual([AUTOMATIC]);
  expect(await keptUnits(shopping.id)).not.toHaveProperty('icon');
  expect(await unapplied()).toEqual([
    {
      groupId: brisbane,
      id: chosen.id,
      reason: 'clock',
      content: categoryChanged(shopping.id, stamped(1), {
        icon: { value: GIFT },
      }),
    },
  ]);
});

test('[SYNC-474.2] goes back to the icon it had received when its own change of it is refused', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const shopping = await categoryOf('Brisbane', 'Shopping');
  await receive(
    brisbane,
    changed('category', shopping.id, at(START + MINUTE / 2), { icon: CART }),
  );
  await chooseIcon('Shopping', select(RUNNER), brisbane);
  expect(await selectedFor('Shopping', brisbane)).toEqual([select(RUNNER)]);

  await refuseOwn(brisbane);

  expect(await selectedFor('Shopping', brisbane)).toEqual([select(CART)]);
});
