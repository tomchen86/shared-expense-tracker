import {
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import { listGroups } from '../../src/groups';
import { contentButtons } from './group-archive-app';
import {
  addBackAlert,
  addMember,
  alertsShown,
  barTitled,
  groupNameField,
  isOpen,
  memberField,
  memberNameField,
  openGroup,
  openMembers,
  openRenameGroup,
  openRenameMember,
  pressAlertButton,
  pressOnBar,
  pressReturn,
  removeMember,
  startAddingMember,
  textsOn,
} from './group-details-app';
import {
  addCategory,
  openEditExpense,
  openNewExpense,
} from './ledger-expense-app';
import {
  chooseGroup,
  isNewCategoryOpen,
  openNewCategory,
} from './ledger-group-expense-app';
import { mistakes, removeWorld, resetWorld } from './sharing-app';
import { startDecisionApi, syncs } from './sharing-decision-app';
import { startRemovalApi, thisPhoneIsRemoved } from './sharing-removal-app';
import { settle } from './shell-appearance-app';
import { tab, tapTab } from './shell-tabs-app';
import {
  YOU,
  allCategories,
  appDatabase,
  askToRemoveGroupCategory,
  categoriesLines,
  eachTestGetsAPhone,
  expenseTitled,
  groupId,
  groupNamed,
  leaveMembers,
  members,
  moveListIsOpen,
  openGroupCategories,
  openMoveList,
  pressMoveTarget,
  removeGroupCategory,
  renameGroupTo,
  restoreGroupCategory,
  showMembers,
  unsent,
} from './sync-app';
import {
  lunchCreated,
  otherPhoneUploads,
  startEventApi,
  startSynced,
} from './sync-screens-app';

// Runs on iOS. Each test starts the whole app with Taylor saved as your name and Brisbane's
// members Taylor, Casey and Blake, a shared ledger that syncs, as sync-read-only-copy.test.tsx
// does. Then Brisbane becomes a read-only copy while a form or a screen that changes its
// name, its members or its categories is open, and the test saves from it: the copy stays as
// it was the moment it became one (SYNC-302.1), and the app says why (SYNC-460.1).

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

jest.mock(
  'expo-secure-store',
  () =>
    jest.requireActual<typeof import('./sharing-app')>('./sharing-app')
      .secureStore,
  { virtual: true },
);

jest.mock(
  'expo-crypto',
  () =>
    jest.requireActual<typeof import('./sharing-app')>('./sharing-app')
      .randomSource,
  { virtual: true },
);

jest.mock('../../src/sharing/api-address', () => ({
  apiUrl: () =>
    jest
      .requireActual<typeof import('./sync-screens-app')>('./sync-screens-app')
      .builtApiUrl(),
}));

eachTestGetsAPhone('sync-read-only-copy-writes-');

beforeEach(() => {
  resetWorld();
  startEventApi();
  startDecisionApi();
  startRemovalApi();
});

afterEach(async () => {
  const wrong = mistakes();
  await removeWorld();
  expect(wrong).toEqual([]);
});

const GROUPS = { Brisbane: ['Casey', 'Blake'], Tokyo: [] };
const READ_ONLY_COPY = 'Read-only Copy';
const NO_NEW_NAME = [
  READ_ONLY_COPY,
  "This group is a read-only copy. Its name can't be changed.",
];
const NO_MEMBER_CHANGE = [
  READ_ONLY_COPY,
  "This group is a read-only copy. Its members can't be changed.",
];
const NO_CATEGORY_CHANGE = [
  READ_ONLY_COPY,
  "This group is a read-only copy. Its categories can't be changed.",
];
const CATEGORIES_OF_A_COPY = 'Read-only copy. Categories are read-only.';

/** Why a group is a read-only copy: the phone was removed, it left, or its authorization lapsed. */
type Reason = 'not-a-member' | 'left' | 'lapsed';

/**
 * Brisbane becomes a read-only copy in the phone's data, for `reason`, under the open
 * screens, which nothing tells to read again: they still show what they last read, as in
 * the moment before the change reaches them (as the tests of SYNC-441.1 do).
 */
async function becomesACopyUnderTheScreens(reason: Reason) {
  await appDatabase().run(
    'UPDATE sync_groups SET readOnly = ? WHERE groupId = ?',
    [reason, await groupId('Brisbane')],
  );
}

/** The names of the phone's groups, in order. */
const allGroupNames = async () =>
  (await listGroups(appDatabase())).map(({ name }) => name);

/** Brisbane's members, in order, and the IDs of its members and former members by name. */
const membersOfBrisbane = async () => ({
  now: (await groupNamed('Brisbane')).members,
  ever: await members('Brisbane'),
});

/** The phone has Lunch, which another phone added to Brisbane under Food & Dining. */
async function withLunch() {
  otherPhoneUploads(await groupId('Brisbane'), await lunchCreated());
  await syncs();
}

/** Every category the phone stores, and Lunch as it is stored. */
const categoriesAndLunch = async () => ({
  categories: await allCategories(),
  lunch: await expenseTitled('Lunch'),
});

const categoryNameField = () => screen.getByLabelText('Category name');

/** Presses Add category on the open Group Categories, which opens New Category. */
async function pressAddCategory() {
  if (barTitled('Group Categories') !== undefined) {
    try {
      await pressOnBar('Group Categories', 'Add category');
    } catch {
      await fireEvent.press(
        screen.getByRole('button', { name: 'Add category' }),
      );
    }
  } else
    await fireEvent.press(screen.getByRole('button', { name: 'Add category' }));
  await settle();
  await waitFor(() =>
    expect(screen.queryByLabelText('Category name')).not.toBeNull(),
  );
}

/**
 * Presses `name` in the open category form, without waiting for it to close: on its
 * navigation bar when it is a screen of its own, else the nearest button so named around
 * its name field.
 */
async function pressInCategoryForm(name: 'Add' | 'Save') {
  const title = name === 'Add' ? 'New Category' : 'Edit Category';
  if (barTitled(title) !== undefined) {
    await pressOnBar(title, name);
    return;
  }
  for (let outer = categoryNameField().parent; outer; outer = outer.parent) {
    const [button] = within(outer).queryAllByRole('button', { name });
    if (button !== undefined) {
      await fireEvent.press(button);
      await settle();
      return;
    }
  }
  throw new Error(`The category form has no ${name}`);
}

describe('a form that was open when the group became a read-only copy', () => {
  test('[SYNC-302.1] [SYNC-460.1] does not rename a group that became a read-only copy while Rename Group was open: it says so, and keeps the form and the name typed', async () => {
    await startSynced(GROUPS);
    const names = await allGroupNames();
    await tapTab('Groups');
    await openGroup('Brisbane');
    await openRenameGroup('Brisbane');
    await thisPhoneIsRemoved();
    const before = alertsShown().length;
    await fireEvent.changeText(groupNameField(), 'Brissie');

    await pressOnBar('Rename Group', 'Save');
    await settle();

    expect(await allGroupNames()).toEqual(names);
    expect(await unsent()).toEqual([]);
    expect(alertsShown().slice(before)).toEqual([NO_NEW_NAME]);
    expect(isOpen('Rename Group')).toBe(true);
    expect(groupNameField().props.value).toBe('Brissie');
  });

  test('[SYNC-302.1] [SYNC-460.1] does not rename a member of a group that became a read-only copy while Rename Member was open: it says so, and keeps the form and the name typed', async () => {
    await startSynced(GROUPS);
    await tapTab('Groups');
    await openGroup('Brisbane');
    await openMembers('Brisbane');
    await openRenameMember('Casey');
    const stored = await membersOfBrisbane();
    await thisPhoneIsRemoved();
    const before = alertsShown().length;
    await fireEvent.changeText(memberNameField(), 'Kasey');

    await pressOnBar('Rename Member', 'Save');
    await settle();

    expect(await membersOfBrisbane()).toEqual(stored);
    expect(await unsent()).toEqual([]);
    expect(alertsShown().slice(before)).toEqual([NO_MEMBER_CHANGE]);
    expect(isOpen('Rename Member')).toBe(true);
    expect(memberNameField().props.value).toBe('Kasey');
  });

  test('[SYNC-302.1] [SYNC-460.1] adds no category to a read-only copy from + Add New Category in the Edit Expense of one of its expenses: it says so, and keeps New Category and the name typed', async () => {
    await startSynced(GROUPS);
    await withLunch();
    const lunch = await expenseTitled('Lunch');
    await openEditExpense(lunch.id);
    await thisPhoneIsRemoved();
    const stored = await categoriesAndLunch();
    const before = alertsShown().length;
    await openNewCategory();
    await fireEvent.changeText(categoryNameField(), 'Flights');

    await pressInCategoryForm('Add');

    expect(await categoriesAndLunch()).toEqual(stored);
    expect(await unsent()).toEqual([]);
    expect(alertsShown().slice(before)).toEqual([NO_CATEGORY_CHANGE]);
    expect(isNewCategoryOpen()).toBe(true);
    expect(categoryNameField().props.value).toBe('Flights');
  });

  test('[SYNC-302.1] [SYNC-460.1] adds no category to a read-only copy from + Add New Category in a New Expense that had the group chosen before it became one: it says so, and keeps New Category and the name typed', async () => {
    await startSynced(GROUPS);
    await withLunch();
    await openNewExpense();
    await chooseGroup('Brisbane');
    await thisPhoneIsRemoved();
    const stored = await categoriesAndLunch();
    const before = alertsShown().length;
    await openNewCategory();
    await fireEvent.changeText(categoryNameField(), 'Flights');

    await pressInCategoryForm('Add');

    expect(await categoriesAndLunch()).toEqual(stored);
    expect(await unsent()).toEqual([]);
    expect(alertsShown().slice(before)).toEqual([NO_CATEGORY_CHANGE]);
    expect(isNewCategoryOpen()).toBe(true);
    expect(categoryNameField().props.value).toBe('Flights');
  });
});

describe('Members that was not drawn again yet', () => {
  /** Members then only lists the members, as a read-only copy's does (GROUPS-156.2). */
  async function expectMembersOnlyListed(names: string[]) {
    await waitFor(() => expect(contentButtons('Members')).toEqual([]));
    expect(textsOn('Members')).toEqual(names);
    expect(memberField()).toBeUndefined();
  }

  test('[SYNC-302.1] [SYNC-460.1] adds no member to a group that just became a read-only copy: it says so, and Members then only lists the members', async () => {
    await startSynced(GROUPS);
    await showMembers('Brisbane');
    await startAddingMember();
    const stored = await membersOfBrisbane();
    const before = alertsShown().length;
    await becomesACopyUnderTheScreens('left');
    await fireEvent.changeText(memberField()!, 'Dana');

    await pressReturn(memberField()!);
    await settle();

    expect(await membersOfBrisbane()).toEqual(stored);
    expect(await unsent()).toEqual([]);
    expect(alertsShown().slice(before)).toEqual([NO_MEMBER_CHANGE]);
    await expectMembersOnlyListed([YOU, 'Casey', 'Blake']);
  });

  test('[SYNC-302.1] [SYNC-460.1] adds no former member back to a group that just became a read-only copy, once Add Back is pressed: it says so, and Members then only lists the members', async () => {
    await startSynced(GROUPS);
    await showMembers('Brisbane');
    await removeMember('Blake');
    await waitFor(() => expect(textsOn('Members')).not.toContain('Blake'));
    await syncs();
    await startAddingMember();
    const stored = await membersOfBrisbane();
    const waiting = await unsent();
    const before = alertsShown().length;
    await becomesACopyUnderTheScreens('lapsed');
    await fireEvent.changeText(memberField()!, 'Blake');
    await pressReturn(memberField()!);
    expect(alertsShown().slice(before)).toEqual([addBackAlert('Blake')]);

    await pressAlertButton('Add Back');
    await settle();

    expect(await membersOfBrisbane()).toEqual(stored);
    expect(await unsent()).toEqual(waiting);
    expect(alertsShown().slice(before + 1)).toEqual([NO_MEMBER_CHANGE]);
    await expectMembersOnlyListed([YOU, 'Casey']);
  });

  test('[SYNC-302.1] [SYNC-460.1] removes no member from a group that just became a read-only copy: it says so, and Members then only lists the members', async () => {
    await startSynced(GROUPS);
    await showMembers('Brisbane');
    const stored = await membersOfBrisbane();
    const before = alertsShown().length;
    await becomesACopyUnderTheScreens('not-a-member');

    await removeMember('Blake');
    await settle();

    expect(await membersOfBrisbane()).toEqual(stored);
    expect(await unsent()).toEqual([]);
    expect(alertsShown().slice(before)).toEqual([NO_MEMBER_CHANGE]);
    await expectMembersOnlyListed([YOU, 'Casey', 'Blake']);
  });
});

describe('Group Categories that was not drawn again yet', () => {
  /** Group Categories then shows the categories of a read-only copy (CATEGORIES-60.1). */
  const expectCategoriesOnlyListed = () =>
    waitFor(() => expect(categoriesLines()[0]).toBe(CATEGORIES_OF_A_COPY));

  test.each<[string, Reason, () => Promise<unknown>]>([
    [
      'New Category adds none',
      'left',
      async () => {
        await pressAddCategory();
        await fireEvent.changeText(categoryNameField(), 'Flights');
        await pressInCategoryForm('Add');
      },
    ],
    [
      'Edit Category renames none',
      'lapsed',
      async () => {
        await fireEvent.press(within(tab('Settings')).getByText('Other'));
        await fireEvent.changeText(
          await screen.findByLabelText('Category name'),
          'Misc',
        );
        await pressInCategoryForm('Save');
      },
    ],
  ])(
    '[SYNC-302.1] [SYNC-460.1] changes no category of a group that just became a read-only copy, says so, and keeps the form and the name typed: %s',
    async (_what, reason, save) => {
      await startSynced(GROUPS);
      await withLunch();
      await openGroupCategories(await groupId('Brisbane'));
      const stored = await categoriesAndLunch();
      const before = alertsShown().length;
      await becomesACopyUnderTheScreens(reason);

      await save();

      expect(await categoriesAndLunch()).toEqual(stored);
      expect(await unsent()).toEqual([]);
      expect(alertsShown().slice(before)).toEqual([NO_CATEGORY_CHANGE]);
      expect(categoryNameField().props.value).toBe(
        _what.startsWith('New') ? 'Flights' : 'Misc',
      );
    },
  );

  test.each<[string, Reason, () => Promise<unknown>]>([
    [
      'archives none',
      'not-a-member',
      () => removeGroupCategory('Food & Dining', 'Archive'),
    ],
    ['deletes none', 'left', () => removeGroupCategory('Other', 'Delete')],
  ])(
    '[SYNC-302.1] [SYNC-460.1] changes no category of a group that just became a read-only copy, says so, and then only lists them: %s',
    async (_what, reason, change) => {
      await startSynced(GROUPS);
      await withLunch();
      await openGroupCategories(await groupId('Brisbane'));
      const stored = await categoriesAndLunch();
      await becomesACopyUnderTheScreens(reason);
      const before = alertsShown().length;

      await change();

      // The alert that asks, then the one that says why nothing changed.
      expect(await categoriesAndLunch()).toEqual(stored);
      expect(await unsent()).toEqual([]);
      expect(alertsShown().slice(before + 1)).toEqual([NO_CATEGORY_CHANGE]);
      await expectCategoriesOnlyListed();
    },
  );

  test('[SYNC-302.1] [SYNC-460.1] moves no expense to another category, and archives none, in a group that just became a read-only copy: it says so, and keeps the Move list open', async () => {
    await startSynced(GROUPS);
    await withLunch();
    await openGroupCategories(await groupId('Brisbane'));
    const stored = await categoriesAndLunch();
    await becomesACopyUnderTheScreens('lapsed');
    const before = alertsShown().length;
    await openMoveList('Food & Dining');

    await pressMoveTarget('Food & Dining', 'Shopping');

    expect(await categoriesAndLunch()).toEqual(stored);
    expect(await unsent()).toEqual([]);
    expect(alertsShown().slice(before + 1)).toEqual([NO_CATEGORY_CHANGE]);
    expect(moveListIsOpen('Food & Dining')).toBe(true);
    // The list still offers what it offered: pressing a target again is refused again.
    await pressMoveTarget('Food & Dining', 'Shopping');
    expect(await categoriesAndLunch()).toEqual(stored);
    expect(alertsShown().slice(before + 2)).toEqual([NO_CATEGORY_CHANGE]);
    expect(moveListIsOpen('Food & Dining')).toBe(true);
  });

  test('[SYNC-302.1] [SYNC-460.1] restores no archived category of a group that just became a read-only copy, says so, and then only lists them', async () => {
    await startSynced(GROUPS);
    await withLunch();
    const brisbane = await groupId('Brisbane');
    await openGroupCategories(brisbane);
    await removeGroupCategory('Food & Dining', 'Archive');
    await syncs();
    const stored = await categoriesAndLunch();
    expect(
      stored.categories.find(
        ({ name, spaceId }) => name === 'Food & Dining' && spaceId === brisbane,
      ),
    ).toMatchObject({ isArchived: true });
    const waiting = await unsent();
    await becomesACopyUnderTheScreens('left');
    const before = alertsShown().length;

    await restoreGroupCategory('Food & Dining');

    expect(await categoriesAndLunch()).toEqual(stored);
    expect(await unsent()).toEqual(waiting);
    expect(alertsShown().slice(before)).toEqual([NO_CATEGORY_CHANGE]);
    await expectCategoriesOnlyListed();
  });
});

describe('the sync that made the group a read-only copy also archived or deleted the category', () => {
  /** Brisbane's category named `name`, as the phone stores it. */
  async function brisbaneCategory(name: string) {
    const brisbane = await groupId('Brisbane');
    const category = (await allCategories()).find(
      (each) => each.spaceId === brisbane && each.name === name,
    );
    if (category === undefined) throw new Error(`Brisbane has no ${name}`);
    return category;
  }

  /**
   * Under the open screens, as one sync leaves it: Brisbane is a read-only copy for
   * `reason`, and its category `name` is archived, or deleted with its expenses moved to
   * Brisbane's Uncategorized, as an applied deletion moves them.
   */
  async function sameSyncAlso(
    reason: Reason,
    change: 'archived' | 'deleted',
    name: string,
  ) {
    await becomesACopyUnderTheScreens(reason);
    const { id } = await brisbaneCategory(name);
    if (change === 'archived') {
      await appDatabase().run(
        'UPDATE categories SET isArchived = 1 WHERE id = ?',
        [id],
      );
      return;
    }
    const uncategorized = await brisbaneCategory('Uncategorized');
    await appDatabase().run(
      'UPDATE expenses SET categoryId = ?, categoryName = ?, categoryColor = ? WHERE categoryId = ?',
      [uncategorized.id, uncategorized.name, uncategorized.color, id],
    );
    await appDatabase().run('DELETE FROM categories WHERE id = ?', [id]);
  }

  /** The ID of Lunch's category. */
  const lunchCategory = async () => (await expenseTitled('Lunch')).category.id;

  test.each<['archived' | 'deleted', string, Reason]>([
    ['archived', 'Shopping', 'left'],
    ['deleted', 'Shopping', 'lapsed'],
    ['archived', 'Food & Dining', 'not-a-member'],
    ['deleted', 'Food & Dining', 'left'],
  ])(
    '[SYNC-302.1] [SYNC-460.1] moves no expense when that sync %s %s: it says Read-only Copy, not that the move failed, and keeps the Move list open',
    async (change, name, reason) => {
      await startSynced(GROUPS);
      await withLunch();
      await openGroupCategories(await groupId('Brisbane'));
      await openMoveList('Food & Dining');
      const before = alertsShown().length;
      await sameSyncAlso(reason, change, name);
      const moved = await lunchCategory();

      await pressMoveTarget('Food & Dining', 'Shopping');

      expect(alertsShown().slice(before)).toEqual([NO_CATEGORY_CHANGE]);
      expect(await unsent()).toEqual([]);
      expect(await lunchCategory()).toBe(moved);
      expect(moveListIsOpen('Food & Dining')).toBe(true);
      // Where the sync left it: only a deleted Food & Dining took Lunch to Uncategorized.
      expect((await expenseTitled('Lunch')).category.name).toBe(
        change === 'deleted' && name === 'Food & Dining'
          ? 'Uncategorized'
          : 'Food & Dining',
      );
    },
  );

  test('[SYNC-302.1] [SYNC-460.1] renames no category that sync deleted: it says Read-only Copy, not that the category could not be saved, and keeps Edit Category and the name typed', async () => {
    await startSynced(GROUPS);
    await withLunch();
    await openGroupCategories(await groupId('Brisbane'));
    await fireEvent.press(within(tab('Settings')).getByText('Other'));
    await fireEvent.changeText(
      await screen.findByLabelText('Category name'),
      'Misc',
    );
    const category = await lunchCategory();
    const before = alertsShown().length;
    await sameSyncAlso('lapsed', 'deleted', 'Other');

    await pressInCategoryForm('Save');

    expect(alertsShown().slice(before)).toEqual([NO_CATEGORY_CHANGE]);
    expect(await unsent()).toEqual([]);
    expect(await lunchCategory()).toBe(category);
    expect(categoryNameField().props.value).toBe('Misc');
  });

  test.each<['Archive' | 'Delete', string, Reason]>([
    ['Archive', 'Food & Dining', 'not-a-member'],
    ['Delete', 'Other', 'left'],
  ])(
    '[SYNC-302.1] [SYNC-460.1] does not %s a category that sync deleted while its alert was up: it says Read-only Copy, not that the change could not be saved',
    async (choice, name, reason) => {
      await startSynced(GROUPS);
      await withLunch();
      await openGroupCategories(await groupId('Brisbane'));
      await askToRemoveGroupCategory(name);
      const before = alertsShown().length;
      await sameSyncAlso(reason, 'deleted', name);

      await pressAlertButton(choice);
      await settle();

      expect(alertsShown().slice(before)).toEqual([NO_CATEGORY_CHANGE]);
      expect(await unsent()).toEqual([]);
    },
  );

  test('[SYNC-302.1] [SYNC-460.1] restores no archived category that sync deleted: it says Read-only Copy, not that the change could not be saved', async () => {
    await startSynced(GROUPS);
    await withLunch();
    await openGroupCategories(await groupId('Brisbane'));
    await removeGroupCategory('Food & Dining', 'Archive');
    await syncs();
    const waiting = await unsent();
    const before = alertsShown().length;
    await sameSyncAlso('left', 'deleted', 'Food & Dining');

    await restoreGroupCategory('Food & Dining');

    expect(alertsShown().slice(before)).toEqual([NO_CATEGORY_CHANGE]);
    expect(await unsent()).toEqual(waiting);
  });
});

test('[SYNC-460.1] still saves the name and the members of another group, and a category of the personal space, while a group is a read-only copy', async () => {
  await startSynced(GROUPS);
  await thisPhoneIsRemoved();
  const before = alertsShown().length;

  await renameGroupTo('Tokyo', 'Kyoto');
  await showMembers('Kyoto');
  await addMember('Dana');
  await leaveMembers('Kyoto');
  await addCategory('Gym');

  expect(alertsShown()).toHaveLength(before);
  expect((await groupNamed('Kyoto')).members.map(({ name }) => name)).toEqual([
    'Taylor',
    'Dana',
  ]);
  expect((await allCategories()).map(({ name }) => name)).toContain('Gym');
});

test('[SYNC-460.1] still saves the name, the members and the categories of another shared ledger the phone is in while a group is a read-only copy', async () => {
  await startSynced(GROUPS, ['Brisbane', 'Tokyo']);
  await thisPhoneIsRemoved();
  const before = alertsShown().length;

  await renameGroupTo('Tokyo', 'Kyoto');
  await showMembers('Kyoto');
  await addMember('Dana');
  await leaveMembers('Kyoto');
  const kyoto = await groupId('Kyoto');
  await openGroupCategories(kyoto);
  await pressAddCategory();
  await fireEvent.changeText(categoryNameField(), 'Flights');
  await pressInCategoryForm('Add');
  await waitFor(() =>
    expect(screen.queryByLabelText('Category name')).toBeNull(),
  );

  expect(alertsShown()).toHaveLength(before);
  expect((await groupNamed('Kyoto')).members.map(({ name }) => name)).toEqual([
    'Taylor',
    'Dana',
  ]);
  expect(
    (await allCategories())
      .filter(({ spaceId }) => spaceId === kyoto)
      .map(({ name }) => name),
  ).toContain('Flights');
  // Still a shared ledger the phone is in, not a read-only copy.
  expect(
    await appDatabase().all(
      'SELECT readOnly FROM sync_groups WHERE groupId = ?',
      [kyoto],
    ),
  ).toEqual([{ readOnly: null }]);
});
