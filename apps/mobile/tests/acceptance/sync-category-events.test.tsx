import { fireEvent, screen } from '@testing-library/react-native';
import { snapshotRecords } from '../../src/sync/records';
import {
  addCategory,
  editCategory,
  expectFormClosed,
  anyButton,
  fillForm,
  nameOf,
  openNewExpense,
  press,
} from './ledger-expense-app';
import {
  addGroupExpense,
  addNewCategoryFromForm,
  archiveGroupCategory,
  chooseGroup,
  choosePayer,
  chooseSharers,
  isDisabled,
  isSelected,
  openNewCategory as openNewCategoryFromExpenseForm,
  startWithGroups,
} from './ledger-group-expense-app';
import { PALETTE } from './ledger-expense-list-app';
import { deleteByAction } from './ledger-trash-app';
import { alertsShown } from './group-details-app';
import { allowWrites, failWritesAfter, settle } from './shell-appearance-app';
import {
  GAME,
  GIFT,
  closeForm,
  formIsOpen,
  openEditCategory,
  openNewCategory,
  pressIcon,
  pressInForm,
  select,
  typeName,
} from './categories-icon-app';
import {
  BRISBANE,
  CATEGORY_UPDATE_FAILED,
  LATER,
  MINUTE,
  SHARED_STAMP,
  START,
  YOU,
  allCategories,
  appDatabase,
  at,
  categoriesShown,
  categoryNames,
  categoryOf,
  changed,
  closeGroupCategories,
  created,
  deleted,
  eachTestGetsAPhone,
  eventsOf,
  everything,
  expenseTitled,
  groupId,
  members,
  moveGroupCategoryExpenses,
  moveListIsOpen,
  openGroupCategories,
  openMoveList,
  pressMoveTarget,
  receive,
  removeGroupCategory,
  restoreGroupCategory,
  setClock,
  share,
  stamped,
  startShared,
  unsent,
} from './sync-app';

// Runs on iOS. Each test starts the app as the group expense tests do, with Taylor
// saved as your name and Brisbane's members Taylor, Casey and Blake, makes Brisbane a
// shared ledger at 2026-10-30T04:00:00Z with phone-a as this phone's device ID, and
// leaves the clock a minute later (sync-app). It changes Brisbane's categories as a
// person would, in its Group Categories and from the expense form, reads the events
// the phone wrote for upload through the sync capability's listUnsentSyncEvents, and
// hands the app events that other phones wrote through applySyncEvents.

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

eachTestGetsAPhone('sync-categories-');

/** An event that changes units of a category. */
const categoryChanged = (
  id: string,
  stamp: object,
  units: Record<string, { value: unknown; base?: object }>,
) => ({ version: 1, stamp, type: 'category', id, units });

/** Adds a Brisbane expense of yours alone under `category`. */
const spendOn = (category: string, title: string) =>
  addGroupExpense({
    group: 'Brisbane',
    title,
    payer: YOU,
    sharers: [YOU],
    category,
  });

// Adding

test('[SYNC-38.4] writes a first event with the name, the color, not archived and no base, when a category is added to a shared ledger', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');

  const events = await eventsOf(() => addCategory(' Flights ', brisbane));

  const flights = await categoryOf('Brisbane', 'Flights');
  expect(flights.color).toBe('#43A047');
  expect(events).toEqual([
    categoryChanged(flights.id, stamped(0), {
      name: { value: 'Flights' },
      color: { value: '#43A047' },
      archived: { value: false },
    }),
  ]);
});

test('[SYNC-38.4] writes it before the expense when the category is added from the expense form', async () => {
  await startShared();
  const ids = await members('Brisbane');

  const events = await eventsOf(async () => {
    await openNewExpense();
    await fillForm({ amount: '100.01', title: 'Dinner' });
    await chooseGroup('Brisbane');
    await choosePayer('Casey');
    await chooseSharers(YOU);
    await addNewCategoryFromForm('Flights');
    await press('Add');
    await expectFormClosed();
  });

  const flights = await categoryOf('Brisbane', 'Flights');
  expect(events).toEqual([
    categoryChanged(flights.id, stamped(0), {
      name: { value: 'Flights' },
      color: { value: flights.color },
      archived: { value: false },
    }),
    {
      version: 1,
      stamp: stamped(1),
      type: 'expense',
      id: (await expenseTitled('Dinner')).id,
      units: {
        title: { value: 'Dinner' },
        date: { value: '2026-10-30' },
        note: { value: null },
        category: { value: flights },
        money: {
          value: {
            amountMinor: 10001,
            currency: 'USD',
            payments: [{ participant: ids.Casey, amountMinor: 10001 }],
            shares: [{ participant: ids.Taylor, amountMinor: 10001 }],
          },
        },
        trashed: { value: false },
      },
    },
  ]);
});

// Changing

test('[SYNC-38.4] writes only the name or the color that changed, each with the stamp it replaces as its base', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const shopping = await categoryOf('Brisbane', 'Shopping');

  const events = await eventsOf(async () => {
    await editCategory('Shopping', ' Groceries ', undefined, brisbane);
    await editCategory('Groceries', 'Groceries', '#00ACC1', brisbane);
    await editCategory('Groceries', 'Food shop', '#C62828', brisbane);
  });

  expect(events).toEqual([
    categoryChanged(shopping.id, stamped(0), {
      name: { value: 'Groceries', base: SHARED_STAMP },
    }),
    categoryChanged(shopping.id, stamped(1), {
      color: { value: '#00ACC1', base: SHARED_STAMP },
    }),
    categoryChanged(shopping.id, stamped(2), {
      name: { value: 'Food shop', base: stamped(0) },
      color: { value: '#C62828', base: stamped(1) },
    }),
  ]);
});

test('[SYNC-38.4] writes no event, and takes no stamp, when Edit Category is saved with nothing changed', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const shopping = await categoryOf('Brisbane', 'Shopping');

  const none = await eventsOf(() =>
    editCategory('Shopping', 'Shopping', undefined, brisbane),
  );
  const next = await eventsOf(() =>
    editCategory('Shopping', 'Groceries', undefined, brisbane),
  );

  expect(none).toEqual([]);
  expect(next).toEqual([
    categoryChanged(shopping.id, stamped(0), {
      name: { value: 'Groceries', base: SHARED_STAMP },
    }),
  ]);
});

test('[SYNC-38.4] writes that a category is archived when it is archived, and that it is not when it is restored', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const health = await categoryOf('Brisbane', 'Health');
  await spendOn('Health', 'Pharmacy');

  const events = await eventsOf(async () => {
    await archiveGroupCategory(brisbane, 'Health');
    await openGroupCategories(brisbane);
    await restoreGroupCategory('Health');
    await closeGroupCategories();
  });

  expect(events).toEqual([
    categoryChanged(health.id, stamped(1), {
      archived: { value: true, base: SHARED_STAMP },
    }),
    categoryChanged(health.id, stamped(2), {
      archived: { value: false, base: stamped(1) },
    }),
  ]);
});

// Deleting

test('[SYNC-38.4] writes an event that permanently deletes a category no expense uses', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const other = await categoryOf('Brisbane', 'Other');

  const events = await eventsOf(async () => {
    await openGroupCategories(brisbane);
    await removeGroupCategory('Other', 'Delete');
  });

  expect(events).toEqual([
    {
      version: 1,
      stamp: stamped(0),
      type: 'category',
      id: other.id,
      deleted: true,
    },
  ]);
  expect(categoryNames()).not.toContain('Other');
});

// Moving its expenses

test("[SYNC-38.4] writes that the category is archived, beside its expenses' events, when its expenses are moved to another", async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  await addCategory('Gym', brisbane);
  await spendOn('Gym', 'Squat rack');
  const gym = await categoryOf('Brisbane', 'Gym');

  const events = await eventsOf(async () => {
    await openGroupCategories(brisbane);
    await moveGroupCategoryExpenses('Gym', 'Shopping');
    await closeGroupCategories();
  });

  expect(events.map((event) => event.stamp)).toEqual([stamped(2), stamped(3)]);
  expect(events.filter((event) => event.type === 'category')).toEqual([
    categoryChanged(gym.id, expect.anything(), {
      archived: { value: true, base: stamped(0) },
    }),
  ]);
});

test('[SYNC-21.1] moves no expense, archives nothing and writes no event when a write of the move fails, whichever it is', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  await addCategory('Gym', brisbane);
  await spendOn('Gym', 'Squat rack');
  await spendOn('Gym', 'Chalk');
  await deleteByAction('Chalk');
  await openGroupCategories(brisbane);
  await openMoveList('Gym');
  const before = everything();

  let writesThrough = 0;
  for (; writesThrough < 60; writesThrough += 1) {
    const shown = alertsShown().length;
    failWritesAfter(writesThrough);
    await pressMoveTarget('Gym', 'Shopping');
    if (alertsShown().length === shown) break;
    expect(alertsShown().at(-1)).toEqual(CATEGORY_UPDATE_FAILED);
    expect(everything()).toEqual(before);
    expect(moveListIsOpen('Gym')).toBe(true);
  }
  allowWrites();

  expect(writesThrough).toBeGreaterThan(1);
  expect(
    (await unsent()).slice(-3).map((event) => event.content.stamp),
  ).toEqual([stamped(4), stamped(5), stamped(6)]);
  expect((await expenseTitled('Chalk')).category).toEqual(
    await categoryOf('Brisbane', 'Shopping'),
  );
});

// Edit Category while another phone changes the category (SYNC-476.2)

/** The stamp of another phone's change that arrives while Edit Category is open. */
const OTHER_PHONE = at(START + MINUTE / 2);

const ALREADY_EXISTS = 'A category with this name already exists.';
const SAVE_FAILED = [
  'Unable to Save Category',
  'Your category could not be saved. Please try again.',
];

/** The name in the open category form's name field. */
const formName = (): unknown =>
  screen.getByLabelText('Category name').props.value;

/** The labels of the open category form's color buttons marked as selected. */
const selectedColors = () =>
  screen
    .queryAllByRole('button', { name: /^Select color / })
    .filter(isSelected)
    .map(nameOf);

/** Presses "Select color <color>" on the open category form. */
async function pickColor(color: string) {
  await fireEvent.press(
    screen.getByRole('button', { name: `Select color ${color}` }),
  );
  await settle();
}

/**
 * Opens Brisbane's Group Categories and the Edit Category of `name`, then hands the app
 * another phone's event that gives that category `values`, stamped at T+30000 with
 * `counter`. The form stays open.
 */
async function openWhileAnotherPhoneChanges(
  name: string,
  values: Record<string, unknown>,
  counter = 0,
) {
  const brisbane = await groupId('Brisbane');
  const { id } = await categoryOf('Brisbane', name);
  await openGroupCategories(brisbane);
  await openEditCategory(name);
  await receive(
    brisbane,
    changed('category', id, at(START + MINUTE / 2, counter), values),
  );
}

/** Hands the app another phone's event that gives the category with this ID `values`, stamped at T+15000, before Edit Category opens. */
async function changedBeforeOpening(
  id: string,
  values: Record<string, unknown>,
) {
  await receive(
    await groupId('Brisbane'),
    changed('category', id, at(START + MINUTE / 4), values),
  );
}

/** The name and the selected color the Edit Category of `name` opens with on Brisbane's Group Categories; closes it with Cancel. */
async function opensWith(name: string) {
  await openGroupCategories(await groupId('Brisbane'));
  await openEditCategory(name);
  const opened = [formName(), selectedColors()];
  await closeForm('Cancel');
  await closeGroupCategories();
  return opened;
}

/** The units of the category with this ID in the snapshot the phone would make of Brisbane now. */
async function keptUnits(id: string) {
  const records = await snapshotRecords(
    appDatabase(),
    await groupId('Brisbane'),
  );
  const record = records.find(
    (each) => each.type === 'category' && each.id === id,
  );
  return (record?.units ?? {}) as Record<
    string,
    { value: unknown; stamp: unknown } | undefined
  >;
}

/** The stored category with this ID: what the screens show, beside the record keptUnits reads. */
const stored = async (id: string) =>
  (await allCategories()).find((category) => category.id === id);

test('[SYNC-39.2] keeps the name and color an open Edit Category opened with when another phone renames and recolors the category, and opens with theirs next time', async () => {
  await startShared();
  await openWhileAnotherPhoneChanges('Shopping', {
    name: 'Groceries',
    color: '#00ACC1',
  });
  const whileOpen = [formName(), selectedColors()];
  await closeForm('Cancel');
  await closeGroupCategories();

  expect(whileOpen).toEqual(['Shopping', ['Select color #FBC02D']]);
  expect(await opensWith('Groceries')).toEqual([
    'Groceries',
    ['Select color #00ACC1'],
  ]);
});

test('[SYNC-476.2] [CATEGORIES-11.4] writes only the color, and keeps the name another phone gave while Edit Category was open', async () => {
  await startShared();
  const shopping = await categoryOf('Brisbane', 'Shopping');
  await openWhileAnotherPhoneChanges('Shopping', { name: 'Groceries' });

  const events = await eventsOf(async () => {
    await pickColor('#43A047');
    await closeForm('Save');
  });
  const listed = categoriesShown().active[2];
  await closeGroupCategories();

  expect(events).toEqual([
    categoryChanged(shopping.id, stamped(0), {
      color: { value: '#43A047', base: SHARED_STAMP },
    }),
  ]);
  expect((await keptUnits(shopping.id)).name).toEqual({
    value: 'Groceries',
    stamp: OTHER_PHONE,
  });
  expect(listed).toEqual(['Groceries', '#43A047']);
  expect(await opensWith('Groceries')).toEqual([
    'Groceries',
    ['Select color #43A047'],
  ]);
});

test('[SYNC-476.2] [CATEGORIES-11.4] writes only the name, and keeps the color another phone gave while Edit Category was open', async () => {
  await startShared();
  const health = await categoryOf('Brisbane', 'Health');
  await openWhileAnotherPhoneChanges('Health', { color: '#00ACC1' });

  const events = await eventsOf(async () => {
    await typeName('Medical');
    await closeForm('Save');
  });
  const listed = categoriesShown().active[5];
  await closeGroupCategories();

  expect(events).toEqual([
    categoryChanged(health.id, stamped(0), {
      name: { value: 'Medical', base: SHARED_STAMP },
    }),
  ]);
  expect((await keptUnits(health.id)).color).toEqual({
    value: '#00ACC1',
    stamp: OTHER_PHONE,
  });
  expect(listed).toEqual(['Medical', '#00ACC1']);
});

test('[SYNC-476.2] bases a changed name and color on their stamps when Edit Category opened, though another phone changed both meanwhile', async () => {
  await startShared();
  const shopping = await categoryOf('Brisbane', 'Shopping');
  await openWhileAnotherPhoneChanges('Shopping', {
    name: 'Groceries',
    color: '#00ACC1',
  });

  const events = await eventsOf(async () => {
    await typeName('Food shop');
    await pickColor('#C62828');
    await closeForm('Save');
  });
  await closeGroupCategories();

  expect(events).toEqual([
    categoryChanged(shopping.id, stamped(0), {
      name: { value: 'Food shop', base: SHARED_STAMP },
      color: { value: '#C62828', base: SHARED_STAMP },
    }),
  ]);
  const kept = await keptUnits(shopping.id);
  expect([kept.name, kept.color]).toEqual([
    { value: 'Food shop', stamp: stamped(0) },
    { value: '#C62828', stamp: stamped(0) },
  ]);
});

test('[SYNC-476.2] writes the name and color the user chose, though another phone gave the category the same name and color while Edit Category was open', async () => {
  await startShared();
  const shopping = await categoryOf('Brisbane', 'Shopping');
  await openWhileAnotherPhoneChanges('Shopping', {
    name: 'Groceries',
    color: '#00ACC1',
  });

  const events = await eventsOf(async () => {
    await typeName('Groceries');
    await pickColor('#00ACC1');
    await closeForm('Save');
  });
  await closeGroupCategories();

  expect(events).toEqual([
    categoryChanged(shopping.id, stamped(0), {
      name: { value: 'Groceries', base: SHARED_STAMP },
      color: { value: '#00ACC1', base: SHARED_STAMP },
    }),
  ]);
  const kept = await keptUnits(shopping.id);
  expect([kept.name, kept.color]).toEqual([
    { value: 'Groceries', stamp: stamped(0) },
    { value: '#00ACC1', stamp: stamped(0) },
  ]);
});

test('[SYNC-476.2] writes no event, takes no stamp and keeps the name another phone gave, when the name and color are changed back before Save', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const other = await categoryOf('Brisbane', 'Other');
  await openWhileAnotherPhoneChanges('Shopping', { name: 'Groceries' });

  const none = await eventsOf(async () => {
    await typeName('Food');
    await typeName('Shopping ');
    await pickColor('#43A047');
    await pickColor('#FBC02D');
    await closeForm('Save');
  });
  const listed = categoriesShown().active[2];
  await closeGroupCategories();
  const next = await eventsOf(() =>
    editCategory('Other', 'Misc', undefined, brisbane),
  );

  expect(none).toEqual([]);
  expect(listed).toEqual(['Groceries', '#FBC02D']);
  expect(next).toEqual([
    categoryChanged(other.id, stamped(0), {
      name: { value: 'Misc', base: SHARED_STAMP },
    }),
  ]);
});

test('[SYNC-476.2] writes a rename that changes only the case of the name', async () => {
  await startShared();
  const shopping = await categoryOf('Brisbane', 'Shopping');
  await openGroupCategories(await groupId('Brisbane'));
  await openEditCategory('Shopping');

  const events = await eventsOf(async () => {
    await typeName('SHOPPING');
    await closeForm('Save');
  });
  const listed = categoriesShown().active[2];
  await closeGroupCategories();

  expect(events).toEqual([
    categoryChanged(shopping.id, stamped(0), {
      name: { value: 'SHOPPING', base: SHARED_STAMP },
    }),
  ]);
  expect(listed).toEqual(['SHOPPING', '#FBC02D']);
});

test('[SYNC-476.2] counts a color stored in lowercase as the one Edit Category opened with, and keeps the color another phone gave while it was open', async () => {
  await startShared();
  const shopping = await categoryOf('Brisbane', 'Shopping');
  await changedBeforeOpening(shopping.id, { color: '#fbc02d' });
  await openWhileAnotherPhoneChanges('Shopping', { color: '#00ACC1' });

  const events = await eventsOf(async () => {
    await typeName('Groceries');
    await closeForm('Save');
  });
  await closeGroupCategories();

  expect(events).toEqual([
    categoryChanged(shopping.id, stamped(0), {
      name: { value: 'Groceries', base: SHARED_STAMP },
    }),
  ]);
  expect((await keptUnits(shopping.id)).color).toEqual({
    value: '#00ACC1',
    stamp: OTHER_PHONE,
  });
  expect((await stored(shopping.id))?.color).toBe('#00ACC1');
});

test('[SYNC-476.2] compares the name with the one Edit Category opened with after trimming both, and keeps the name another phone gave while it was open', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const shopping = await categoryOf('Brisbane', 'Shopping');
  await changedBeforeOpening(shopping.id, { name: ' Shopping ' });
  await openGroupCategories(brisbane);
  await openEditCategory('Shopping');
  await receive(
    brisbane,
    changed('category', shopping.id, OTHER_PHONE, { name: 'Groceries' }),
  );

  const events = await eventsOf(async () => {
    await pickColor('#43A047');
    await closeForm('Save');
  });
  await closeGroupCategories();

  expect(events).toEqual([
    categoryChanged(shopping.id, stamped(0), {
      color: { value: '#43A047', base: SHARED_STAMP },
    }),
  ]);
  expect((await keptUnits(shopping.id)).name).toEqual({
    value: 'Groceries',
    stamp: OTHER_PHONE,
  });
  expect((await stored(shopping.id))?.name).toBe('Groceries');
});

test('[SYNC-476.2] writes the changed color with no base, on an Edit Category that opened before the group became a shared ledger, and keeps the name another phone gave since', async () => {
  await startWithGroups(BRISBANE);
  const shopping = await categoryOf('Brisbane', 'Shopping');
  await openGroupCategories(await groupId('Brisbane'));
  await openEditCategory('Shopping');
  const brisbane = await share('Brisbane');
  setClock(LATER);
  await receive(
    brisbane,
    changed('category', shopping.id, OTHER_PHONE, { name: 'Groceries' }),
  );

  const events = await eventsOf(async () => {
    await pickColor('#43A047');
    await closeForm('Save');
  });
  await closeGroupCategories();

  expect(events).toEqual([
    categoryChanged(shopping.id, stamped(0), {
      color: { value: '#43A047' },
    }),
  ]);
  expect((await keptUnits(shopping.id)).name).toEqual({
    value: 'Groceries',
    stamp: OTHER_PHONE,
  });
});

test('[SYNC-476.2] writes the changed name with no base, on an Edit Category that opened before the group became a shared ledger, and keeps the color another phone gave since', async () => {
  await startWithGroups(BRISBANE);
  const shopping = await categoryOf('Brisbane', 'Shopping');
  await openGroupCategories(await groupId('Brisbane'));
  await openEditCategory('Shopping');
  const brisbane = await share('Brisbane');
  setClock(LATER);
  await receive(
    brisbane,
    changed('category', shopping.id, OTHER_PHONE, { color: '#00ACC1' }),
  );

  const events = await eventsOf(async () => {
    await typeName('Groceries');
    await closeForm('Save');
  });
  await closeGroupCategories();

  expect(events).toEqual([
    categoryChanged(shopping.id, stamped(0), {
      name: { value: 'Groceries' },
    }),
  ]);
  expect((await keptUnits(shopping.id)).color).toEqual({
    value: '#00ACC1',
    stamp: OTHER_PHONE,
  });
  expect((await stored(shopping.id))?.color).toBe('#00ACC1');
});

test('[SYNC-476.2] bases a changed name on its stamp when Edit Category opened, which an event that arrived while the list was open gave without changing the name', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const shopping = await categoryOf('Brisbane', 'Shopping');
  await openGroupCategories(brisbane);
  await receive(
    brisbane,
    changed('category', shopping.id, OTHER_PHONE, { name: 'Shopping' }),
  );
  await openEditCategory('Shopping');
  await receive(
    brisbane,
    changed('category', shopping.id, at(START + MINUTE / 2, 1), {
      name: 'Shopping',
    }),
  );

  const events = await eventsOf(async () => {
    await typeName('Groceries');
    await closeForm('Save');
  });
  await closeGroupCategories();

  expect(events).toEqual([
    categoryChanged(shopping.id, stamped(0), {
      name: { value: 'Groceries', base: OTHER_PHONE },
    }),
  ]);
});

test('[SYNC-476.2] bases a changed color on its stamp when Edit Category opened, which an event that arrived while the list was open gave without changing the color', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const shopping = await categoryOf('Brisbane', 'Shopping');
  await openGroupCategories(brisbane);
  await receive(
    brisbane,
    changed('category', shopping.id, OTHER_PHONE, { color: '#FBC02D' }),
  );
  await openEditCategory('Shopping');
  await receive(
    brisbane,
    changed('category', shopping.id, at(START + MINUTE / 2, 1), {
      color: '#FBC02D',
    }),
  );

  const events = await eventsOf(async () => {
    await pickColor('#43A047');
    await closeForm('Save');
  });
  await closeGroupCategories();

  expect(events).toEqual([
    categoryChanged(shopping.id, stamped(0), {
      color: { value: '#43A047', base: OTHER_PHONE },
    }),
  ]);
});

test('[SYNC-476.2] writes only the color, and leaves archived a category another phone renamed and archived while Edit Category was open', async () => {
  await startShared();
  const shopping = await categoryOf('Brisbane', 'Shopping');
  await openWhileAnotherPhoneChanges('Shopping', {
    name: 'Groceries',
    archived: true,
  });

  const events = await eventsOf(async () => {
    await pickColor('#43A047');
    await closeForm('Save');
  });
  const shown = categoriesShown();
  await closeGroupCategories();

  expect(events).toEqual([
    categoryChanged(shopping.id, stamped(0), {
      color: { value: '#43A047', base: SHARED_STAMP },
    }),
  ]);
  const active = shown.active.map(([name]) => name);
  expect(active).not.toContain('Groceries');
  expect(active).not.toContain('Shopping');
  expect(shown.archived).toEqual([['Groceries', '#43A047']]);
});

test('[SYNC-476.2] [SYNC-472.3] writes the changed name before the icon, and the icon alone when only it changed, keeping what another phone changed while Edit Category was open', async () => {
  await startShared();
  const shopping = await categoryOf('Brisbane', 'Shopping');
  const health = await categoryOf('Brisbane', 'Health');

  const renamed = await eventsOf(async () => {
    await openWhileAnotherPhoneChanges('Shopping', { color: '#00ACC1' });
    await typeName('Groceries');
    await pressIcon(select(GIFT));
    await closeForm('Save');
    await closeGroupCategories();
  });
  const iconOnly = await eventsOf(async () => {
    await openWhileAnotherPhoneChanges('Health', { name: 'Medical' }, 1);
    await pressIcon(select(GAME));
    await closeForm('Save');
    await closeGroupCategories();
  });

  expect(renamed).toEqual([
    categoryChanged(shopping.id, stamped(0), {
      name: { value: 'Groceries', base: SHARED_STAMP },
    }),
    categoryChanged(shopping.id, stamped(1), { icon: { value: GIFT } }),
  ]);
  expect(iconOnly).toEqual([
    categoryChanged(health.id, stamped(2), { icon: { value: GAME } }),
  ]);
  expect((await categoryOf('Brisbane', 'Groceries')).color).toBe('#00ACC1');
  expect((await categoryOf('Brisbane', 'Medical')).id).toBe(health.id);
});

test("[CATEGORIES-12.4] refuses at Save a typed name that another phone's rename made a duplicate while Edit Category was open, but saves when the name is left as it opened", async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const health = await categoryOf('Brisbane', 'Health');
  const travel = await categoryOf('Brisbane', 'Travel');
  const pointedOut = () => [
    formIsOpen(),
    screen.queryByText(ALREADY_EXISTS) !== null,
  ];
  await openGroupCategories(brisbane);
  await openEditCategory('Shopping');

  let typed: boolean[] = [];
  let cleared: boolean[] = [];
  const refused = await eventsOf(async () => {
    await receive(
      brisbane,
      changed('category', health.id, OTHER_PHONE, { name: 'Groceries' }),
    );
    await typeName('groceries');
    await pressInForm('Save');
    typed = pointedOut();
    // Back to the name the form opened with; then another category takes it.
    await typeName('Shopping');
    cleared = pointedOut();
  });
  await receive(
    brisbane,
    changed('category', travel.id, at(START + MINUTE / 2, 1), {
      name: 'SHOPPING',
    }),
  );
  await pickColor('#43A047');
  await pressInForm('Save');
  const untouched = pointedOut();

  expect(typed).toEqual([true, true]);
  expect(refused).toEqual([]);
  expect(cleared).toEqual([true, false]);
  expect(untouched).toEqual([false, false]);
  const listed = categoriesShown().active;
  await closeGroupCategories();
  expect(listed[2]).toEqual(['Shopping', '#43A047']);
  expect(listed).toContainEqual(['SHOPPING', travel.color]);
});

test('[CATEGORIES-12.4] refuses a change of case alone to a name another phone gave another category while Edit Category was open', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const travel = await categoryOf('Brisbane', 'Travel');
  await openGroupCategories(brisbane);
  await openEditCategory('Shopping');
  await receive(
    brisbane,
    changed('category', travel.id, OTHER_PHONE, { name: 'shopping' }),
  );

  const events = await eventsOf(async () => {
    await typeName('SHOPPING');
    await pressInForm('Save');
  });
  const shown = [formIsOpen(), screen.queryByText(ALREADY_EXISTS) !== null];

  // Asserted before Cancel: on a wrong implementation the form has closed, and
  // Cancel would throw before the assertion.
  expect(shown).toEqual([true, true]);
  expect(events).toEqual([]);
  await closeForm('Cancel');
  await closeGroupCategories();
});

test('[CATEGORIES-12.4] saves when the name is left as Edit Category opened with, spaces around it, though another phone gave another category that name while it was open', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const shopping = await categoryOf('Brisbane', 'Shopping');
  const travel = await categoryOf('Brisbane', 'Travel');
  await changedBeforeOpening(shopping.id, { name: ' Shopping ' });
  await openGroupCategories(brisbane);
  await openEditCategory('Shopping');
  await receive(
    brisbane,
    changed('category', travel.id, OTHER_PHONE, { name: 'SHOPPING' }),
  );

  await pickColor('#43A047');
  await pressInForm('Save');
  const shown = [formIsOpen(), screen.queryByText(ALREADY_EXISTS) !== null];

  // Asserted before the list is read: on a wrong implementation the form is still open
  // over it.
  expect(shown).toEqual([false, false]);
  const listed = categoriesShown().active;
  await closeGroupCategories();
  expect(listed[2]).toEqual([' Shopping ', '#43A047']);
  expect(listed).toContainEqual(['SHOPPING', travel.color]);
});

test('[SYNC-39.2] [CATEGORIES-16.1] keeps Edit Category open when another phone deletes its category, then shows at every Save that it cannot be saved, writes no event and keeps it deleted', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const shopping = await categoryOf('Brisbane', 'Shopping');
  await openGroupCategories(brisbane);
  await openEditCategory('Shopping');
  await receive(brisbane, deleted('category', shopping.id, OTHER_PHONE));
  const afterDelete = [formIsOpen(), formName()];
  const shown = alertsShown().length;

  // Asserted after each Save: on a wrong implementation the form has closed, and
  // the next press would throw before the assertions below.
  const events = await eventsOf(async () => {
    await pressInForm('Save');
    expect(formIsOpen()).toBe(true);
    await pressIcon(select(GIFT));
    await pressInForm('Save');
    expect(formIsOpen()).toBe(true);
    await typeName('Groceries');
    await pressInForm('Save');
  });
  const keptOpen = [formIsOpen(), formName()];
  await closeForm('Cancel');
  const names = categoryNames();
  await closeGroupCategories();

  expect(afterDelete).toEqual([true, 'Shopping']);
  expect(alertsShown().slice(shown)).toEqual([
    SAVE_FAILED,
    SAVE_FAILED,
    SAVE_FAILED,
  ]);
  expect(keptOpen).toEqual([true, 'Groceries']);
  expect(events).toEqual([]);
  expect(names).not.toContain('Shopping');
  expect(names).not.toContain('Groceries');
  expect(
    (await allCategories()).some((category) => category.id === shopping.id),
  ).toBe(false);
});

// A selected color that another category also uses

/** The ID of a category that another phone adds. */
const HOTELS = 'd0000000-0000-4000-8000-000000000001';

/** The ID of Extra 1, the first category that anotherPhoneAddsCategoriesWith adds. */
const EXTRA_1 = 'd0000000-0000-4000-8000-000000000100';

/** The open category form's color buttons marked as selected, in use or not, as [accessible name, whether it is disabled]. */
const markedColors = () =>
  screen
    .queryAllByRole('button', { name: /^(Select color|Color) #[0-9A-F]{6}/ })
    .filter(isSelected)
    .map((button) => [nameOf(button), isDisabled(button)]);

/** What markedColors is while another category uses the selected `color` (CATEGORIES-9.3). */
const inUseAndSelected = (color: string) => [
  [`Color ${color} already in use`, true],
];

/** Whether the open category form shows `color` as one another category uses. */
const inUse = (color: string) =>
  screen
    .queryAllByRole('button', { name: `Color ${color} already in use` })
    .some(isDisabled);

/** Whether the open category form says that every color is used. */
const saysAllColorsUsed = () =>
  screen.queryByText('All category colors are already in use.') !== null;

/** How many colors of the open category form no other category uses. */
const freeColors = () =>
  screen.queryAllByRole('button', { name: /^Select color / }).length;

/** Hands the app another phone's events, stamped at T+15000, that add to Brisbane one category with each of `colors`. */
async function anotherPhoneAddsCategoriesWith(colors: readonly string[]) {
  await receive(
    await groupId('Brisbane'),
    ...colors.map((color, index) =>
      created(
        'category',
        `d0000000-0000-4000-8000-0000000001${String(index).padStart(2, '0')}`,
        at(START + MINUTE / 4, index + 1),
        { name: `Extra ${index + 1}`, color, archived: false },
      ),
    ),
  );
}

/** Hands the app another phone's event, stamped at T+30000, that gives Brisbane's category with this ID `color`. */
async function anotherPhoneRecolors(id: string, color: string) {
  await receive(
    await groupId('Brisbane'),
    changed('category', id, OTHER_PHONE, { color }),
  );
}

/** Hands the app another phone's event, stamped at T+30000, that adds Hotels to Brisbane with `color`. */
async function anotherPhoneAddsHotels(color: string) {
  await receive(
    await groupId('Brisbane'),
    created('category', HOTELS, OTHER_PHONE, {
      name: 'Hotels',
      color,
      archived: false,
    }),
  );
}

test('[CATEGORIES-9.3] marks as selected the color Edit Category opens with, though another category already has it, and Save keeps it', async () => {
  await startShared();
  const travel = await categoryOf('Brisbane', 'Travel');
  await changedBeforeOpening(travel.id, { color: '#FBC02D' });
  await openGroupCategories(await groupId('Brisbane'));
  await openEditCategory('Shopping');

  const opened = [inUse('#FBC02D'), markedColors()];
  await closeForm('Save');
  const listed = categoriesShown().active;
  await closeGroupCategories();

  expect(listed[2]).toEqual(['Shopping', '#FBC02D']);
  expect(listed[6]).toEqual(['Travel', '#FBC02D']);
  expect(opened).toEqual([true, inUseAndSelected('#FBC02D')]);
});

test('[CATEGORIES-9.3] [CATEGORIES-71.1] keeps the color Edit Category opened with marked as selected when another category gets it while the form is open, and Save keeps it', async () => {
  await startShared();
  const travel = await categoryOf('Brisbane', 'Travel');
  await openGroupCategories(await groupId('Brisbane'));
  await openEditCategory('Shopping');

  await anotherPhoneRecolors(travel.id, '#FBC02D');
  const afterEvent = [inUse('#FBC02D'), markedColors()];
  await typeName('Groceries');
  const beforeSave = markedColors();
  await closeForm('Save');
  const listed = categoriesShown().active;
  await closeGroupCategories();

  expect(listed[2]).toEqual(['Groceries', '#FBC02D']);
  expect(listed[6]).toEqual(['Travel', '#FBC02D']);
  expect(afterEvent).toEqual([true, inUseAndSelected('#FBC02D')]);
  expect(beforeSave).toEqual(inUseAndSelected('#FBC02D'));
});

test('[CATEGORIES-9.3] [CATEGORIES-71.1] keeps a color tapped on Edit Category marked as selected when another category gets it while the form is open, and Save saves it', async () => {
  await startShared();
  const travel = await categoryOf('Brisbane', 'Travel');
  await openGroupCategories(await groupId('Brisbane'));
  await openEditCategory('Shopping');
  await pickColor('#43A047');

  await anotherPhoneRecolors(travel.id, '#43A047');
  const afterEvent = [inUse('#43A047'), markedColors()];
  await closeForm('Save');
  const listed = categoriesShown().active;
  await closeGroupCategories();

  expect(listed[2]).toEqual(['Shopping', '#43A047']);
  expect(listed[6]).toEqual(['Travel', '#43A047']);
  expect(afterEvent).toEqual([true, inUseAndSelected('#43A047')]);
});

test('[CATEGORIES-9.3] selects another color when it is tapped, and not again the one left, which another category has', async () => {
  await startShared();
  const travel = await categoryOf('Brisbane', 'Travel');
  await changedBeforeOpening(travel.id, { color: '#FBC02D' });
  await openGroupCategories(await groupId('Brisbane'));
  await openEditCategory('Shopping');
  const opened = markedColors();

  await pickColor('#43A047');
  const afterFirst = [inUse('#FBC02D'), markedColors()];
  await fireEvent.press(
    screen.getByRole('button', { name: 'Color #FBC02D already in use' }),
  );
  await settle();
  const afterSecond = [inUse('#FBC02D'), markedColors()];
  await closeForm('Save');
  const listed = categoriesShown().active;
  await closeGroupCategories();

  expect(afterFirst).toEqual([true, [['Select color #43A047', false]]]);
  expect(afterSecond).toEqual([true, [['Select color #43A047', false]]]);
  expect(listed[2]).toEqual(['Shopping', '#43A047']);
  expect(listed[6]).toEqual(['Travel', '#FBC02D']);
  expect(opened).toEqual(inUseAndSelected('#FBC02D'));
});

test('[CATEGORIES-9.3] [CATEGORIES-71.1] keeps the color New Category opened with marked as selected when another phone adds a category with it while the form is open, and Add saves it', async () => {
  await startShared();
  await openGroupCategories(await groupId('Brisbane'));
  await openNewCategory();
  const opened = markedColors();

  await anotherPhoneAddsHotels('#43A047');
  const afterEvent = [inUse('#43A047'), markedColors()];
  await typeName('Gym');
  const beforeAdd = markedColors();
  await closeForm('Add');
  const listed = categoriesShown().active;
  await closeGroupCategories();

  expect(opened).toEqual([['Select color #43A047', false]]);
  expect(listed).toContainEqual(['Hotels', '#43A047']);
  expect(listed).toContainEqual(['Gym', '#43A047']);
  expect(afterEvent).toEqual([true, inUseAndSelected('#43A047')]);
  expect(beforeAdd).toEqual(inUseAndSelected('#43A047'));
});

test('[CATEGORIES-9.3] [CATEGORIES-71.1] keeps a color tapped on New Category marked as selected when another phone adds a category with it while the form is open, and Add saves it', async () => {
  await startShared();
  await openGroupCategories(await groupId('Brisbane'));
  await openNewCategory();
  await pickColor('#C62828');

  await anotherPhoneAddsHotels('#C62828');
  const afterEvent = [inUse('#C62828'), markedColors()];
  await typeName('Gym');
  const beforeAdd = markedColors();
  await closeForm('Add');
  const listed = categoriesShown().active;
  await closeGroupCategories();

  expect(listed).toContainEqual(['Hotels', '#C62828']);
  expect(listed).toContainEqual(['Gym', '#C62828']);
  expect(afterEvent).toEqual([true, inUseAndSelected('#C62828')]);
  expect(beforeAdd).toEqual(inUseAndSelected('#C62828'));
});

test('[CATEGORIES-9.3] [CATEGORIES-13.4] [CATEGORIES-71.1] keeps the last free color New Category opened with when another phone adds a category with it while the form is open, does not say that all colors are used, and Add saves it', async () => {
  await startShared();
  await anotherPhoneAddsCategoriesWith(PALETTE.slice(9, 26));
  await openGroupCategories(await groupId('Brisbane'));
  await openNewCategory();
  const opened = [markedColors(), saysAllColorsUsed()];

  await anotherPhoneAddsHotels('#F2858D');
  const afterEvent = [
    inUse('#F2858D'),
    freeColors(),
    markedColors(),
    saysAllColorsUsed(),
  ];
  await typeName('Gym');
  const beforeAdd = [markedColors(), saysAllColorsUsed()];
  await closeForm('Add');
  const listed = categoriesShown().active;
  await closeGroupCategories();

  expect(opened).toEqual([[['Select color #F2858D', false]], false]);
  expect(listed).toContainEqual(['Hotels', '#F2858D']);
  expect(listed).toContainEqual(['Gym', '#F2858D']);
  expect(afterEvent).toEqual([true, 0, inUseAndSelected('#F2858D'), false]);
  expect(beforeAdd).toEqual([inUseAndSelected('#F2858D'), false]);
});

test('[CATEGORIES-9.3] [CATEGORIES-13.4] does not say that all colors are used on an Edit Category whose color another category has too, when the other categories use all 27', async () => {
  await startShared();
  const travel = await categoryOf('Brisbane', 'Travel');
  await changedBeforeOpening(travel.id, { color: '#FBC02D' });
  await anotherPhoneAddsCategoriesWith(['#3949AB', ...PALETTE.slice(9)]);
  await openGroupCategories(await groupId('Brisbane'));
  await openEditCategory('Shopping');

  const opened = [freeColors(), markedColors(), saysAllColorsUsed()];
  await closeForm('Save');
  const listed = categoriesShown().active;
  await closeGroupCategories();

  expect(listed[2]).toEqual(['Shopping', '#FBC02D']);
  expect(listed[6]).toEqual(['Travel', '#FBC02D']);
  expect(opened).toEqual([0, inUseAndSelected('#FBC02D'), false]);
});

test('[CATEGORIES-13.4] stops saying that all colors are used, and keeps Add disabled until a color is selected, when a color becomes free while New Category is open', async () => {
  await startShared();
  await anotherPhoneAddsCategoriesWith(PALETTE.slice(9));
  await openGroupCategories(await groupId('Brisbane'));
  await openNewCategory();
  const opened = [freeColors(), markedColors(), saysAllColorsUsed()];

  await anotherPhoneRecolors(EXTRA_1, '#FBC02D');
  await typeName('Gym');
  const afterEvent = [
    saysAllColorsUsed(),
    inUse('#43A047'),
    markedColors(),
    anyButton('Add').disabled,
  ];
  await pickColor('#43A047');
  const afterTap = [markedColors(), anyButton('Add').disabled];

  expect(opened).toEqual([0, [], true]);
  expect(afterEvent).toEqual([false, false, [], true]);
  expect(afterTap).toEqual([[['Select color #43A047', false]], false]);
});

test('[CATEGORIES-71.1] leaves the color of a New Category opened from the expense form free and marked as selected when another phone adds a category with it', async () => {
  await startShared();
  await openNewExpense();
  await fillForm({ amount: '100.01', title: 'Dinner' });
  await chooseGroup('Brisbane');
  await openNewCategoryFromExpenseForm();
  const opened = markedColors();

  await anotherPhoneAddsHotels('#43A047');
  const afterEvent = [inUse('#43A047'), markedColors()];

  expect(opened).toEqual([['Select color #43A047', false]]);
  expect(afterEvent).toEqual([false, [['Select color #43A047', false]]]);
});

// What writes no event

test('[SYNC-26.1] writes no event for personal categories, or for those of a group that is not a shared ledger', async () => {
  await startShared({ Brisbane: ['Casey', 'Blake'], Tokyo: [] });
  const tokyo = await groupId('Tokyo');

  await addCategory('Gym');
  await editCategory('Gym', 'Fitness', '#00ACC1');
  await addCategory('Flights', tokyo);
  await editCategory('Flights', 'Trains', undefined, tokyo);
  await openGroupCategories(tokyo);
  await removeGroupCategory('Trains', 'Delete');
  await removeGroupCategory('Other', 'Delete');
  await closeGroupCategories();

  const names = (await allCategories())
    .filter((category) => category.spaceId === tokyo)
    .map((category) => category.name);
  expect(names).not.toContain('Trains');
  expect(names).not.toContain('Other');
  expect(await unsent()).toEqual([]);
});
