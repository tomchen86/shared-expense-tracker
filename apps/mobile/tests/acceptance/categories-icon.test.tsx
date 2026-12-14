import {
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import {
  addExpense,
  archiveCategory,
  categoryNamed,
  editCategory,
  expectFormClosed,
  fillForm,
  inTreeOrder,
  openNewExpense,
  press,
  restart,
} from './ledger-expense-app';
import { card, linesIn } from './ledger-expense-list-app';
import {
  addGroupExpense,
  archiveGroup,
  openNewCategory as openNewCategoryFromExpense,
  pressInCategoryForm,
  shownText,
  startWithGroups,
} from './ledger-group-expense-app';
import { alertsShown } from './group-details-app';
import { allowWrites, failWrites, holdWrites } from './shell-appearance-app';
import { tab } from './shell-tabs-app';
import {
  AUTOMATIC,
  BAGS,
  CART,
  COFFEE,
  GAME,
  GIFT,
  ICONS,
  ICON_LABELS,
  NOTE,
  RUNNER,
  TAG,
  TREX,
  addCategoryWithIcon,
  automaticShows,
  changeCategory,
  chooseIcon,
  closeCategories,
  closeForm,
  disabledIcons,
  emojiOn,
  formIsOpen,
  iconButtons,
  iconLabels,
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
  LATER,
  YOU,
  at,
  categoryOf,
  changed,
  eachTestGetsAPhone,
  groupId,
  receive,
  startShared,
} from './sync-app';

// Runs on iOS. Each test starts the app on a phone database of its own (sync-app), with
// Taylor saved as your name and the groups it names. It chooses icons as a person would, in
// the category form on Manage Categories, on a group's Group Categories and from the
// expense form, and reads a category's chosen icon back from what its Edit Category marks
// as selected and from the emoji on an expense's card.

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

eachTestGetsAPhone('categories-icon-');

const SAVE_FAILED = [
  'Unable to Save Category',
  'Your category could not be saved. Please try again.',
];
const TWO_GROUPS = { Brisbane: ['Casey', 'Blake'], Tokyo: ['Casey'] };

/** The emoji "Automatic icon" shows beside the word. */
const automaticEmoji = () => automaticShows().replace('Automatic', '').trim();

/** Adds a Brisbane expense of yours alone under `category`. */
const spendInBrisbane = (category: string, title: string) =>
  addGroupExpense({
    group: 'Brisbane',
    title,
    payer: YOU,
    sharers: [YOU],
    category,
  });

// CATEGORIES-66.1: the icons on the form

test('[CATEGORIES-66.1] puts Automatic and the 40 icons under ICON, below the colors, with only Automatic selected and none disabled', async () => {
  await startWithGroups();
  await openCategories();

  await openNewCategory();

  expect(iconLabels()).toEqual(ICON_LABELS);
  expect(iconButtons().slice(1).map(shownText)).toEqual(ICONS);
  expect(selectedIcons()).toEqual([AUTOMATIC]);
  expect(disabledIcons()).toEqual([]);
  expect(
    inTreeOrder(
      screen.getByText('COLOR'),
      screen.getByLabelText('Select color #F2858D'),
      screen.getByText('ICON'),
      screen.getByLabelText(AUTOMATIC),
      screen.getByLabelText(select(ICONS[0])),
    ),
  ).toBe(true);
});

test('[CATEGORIES-66.1] selects the button tapped instead of the one selected before', async () => {
  await startWithGroups();
  await openCategories();
  await openNewCategory();

  await pressIcon(select(GAME));
  expect(selectedIcons()).toEqual([select(GAME)]);

  await pressIcon(select(NOTE));
  expect(selectedIcons()).toEqual([select(NOTE)]);

  await pressIcon(AUTOMATIC);
  expect(selectedIcons()).toEqual([AUTOMATIC]);
});

test('[CATEGORIES-66.1] shows on Automatic the emoji the name in the field gives, as it is typed', async () => {
  await startWithGroups();
  await openCategories();
  await openNewCategory();

  expect(automaticShows()).toContain('Automatic');
  expect(automaticEmoji()).toBe(TAG);

  await typeName('Coffee');
  expect(automaticEmoji()).toBe(COFFEE);

  await typeName('Gym');
  expect(automaticEmoji()).toBe(RUNNER);

  await typeName('Misc');
  expect(automaticEmoji()).toBe(TAG);
});

test('[CATEGORIES-66.1] keeps showing the name’s emoji on Automatic while an icon is selected', async () => {
  await startWithGroups();
  await openCategories();
  await openNewCategory();

  await pressIcon(select(GAME));
  await typeName('Coffee');

  expect(automaticEmoji()).toBe(COFFEE);
  expect(selectedIcons()).toEqual([select(GAME)]);
});

test('[CATEGORIES-66.1] offers an icon that another category of the scope has', async () => {
  await startWithGroups();
  await addCategoryWithIcon('Gym', select(GAME));
  await openCategories();

  await openNewCategory();
  expect(disabledIcons()).toEqual([]);
  await pressIcon(select(GAME));

  expect(selectedIcons()).toEqual([select(GAME)]);
});

test('[CATEGORIES-66.1] has the same buttons on Edit Category, with the emoji of the category’s name on Automatic', async () => {
  await startWithGroups();
  await openCategories();

  await openEditCategory('Shopping');

  expect(iconLabels()).toEqual(ICON_LABELS);
  expect(automaticEmoji()).toBe(BAGS);
});

// CATEGORIES-67.1: what is selected when the form opens

test('[CATEGORIES-67.1] opens New Category with Automatic selected, also after a category was given an icon', async () => {
  await startWithGroups();
  await openCategories();
  await openNewCategory();
  expect(selectedIcons()).toEqual([AUTOMATIC]);
  await typeName('Gym');
  await pressIcon(select(GAME));
  await closeForm('Add');

  await openNewCategory();

  expect(selectedIcons()).toEqual([AUTOMATIC]);
});

test('[CATEGORIES-67.1] opens Edit Category with the category’s chosen icon selected', async () => {
  await startWithGroups();
  await addCategoryWithIcon('Gym', select(GAME));
  await openCategories();

  await openEditCategory('Gym');

  expect(selectedIcons()).toEqual([select(GAME)]);
});

test('[CATEGORIES-67.1] opens Edit Category with Automatic selected for a category never given an icon', async () => {
  await startWithGroups();
  await openCategories();

  await openEditCategory('Shopping');

  expect(selectedIcons()).toEqual([AUTOMATIC]);
});

test('[CATEGORIES-67.1] opens Edit Category with nothing selected when the chosen icon is one the app does not offer', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const shopping = await categoryOf('Brisbane', 'Shopping');
  await receive(
    brisbane,
    changed('category', shopping.id, at(LATER), { icon: TREX }),
  );

  // Health was never given an icon, so the form has something to select.
  expect(await selectedFor('Health', brisbane)).toEqual([AUTOMATIC]);
  expect(await selectedFor('Shopping', brisbane)).toEqual([]);
});

// CATEGORIES-68.2: saving the icon

test('[CATEGORIES-68.2] saves the icon selected when a category is added', async () => {
  await startWithGroups();

  await addCategoryWithIcon('Gym', select(GAME));

  expect(await selectedFor('Gym')).toEqual([select(GAME)]);
  await addExpense({ title: 'Squat rack', category: 'Gym' });
  expect(emojiOn('Squat rack')).toEqual([GAME]);
});

test('[CATEGORIES-68.2] saves no chosen icon when a category is added with Automatic selected', async () => {
  await startWithGroups();

  await addCategoryWithIcon('Gym');

  expect(await selectedFor('Gym')).toEqual([AUTOMATIC]);
  await addExpense({ title: 'Squat rack', category: 'Gym' });
  expect(emojiOn('Squat rack')).toEqual([RUNNER]);
});

test('[CATEGORIES-68.2] saves an icon chosen for a default category, and leaves its name and color', async () => {
  await startWithGroups();
  const before = await categoryNamed('Shopping');

  await chooseIcon('Shopping', select(GIFT));

  expect(await categoryNamed('Shopping')).toEqual(before);
  expect(before.color).toBe('#FBC02D');
  expect(await selectedFor('Shopping')).toEqual([select(GIFT)]);
});

test('[CATEGORIES-68.2] goes back to the emoji of the name when Automatic is saved', async () => {
  await startWithGroups();
  await chooseIcon('Shopping', select(GIFT));
  await addExpense({ category: 'Shopping' });
  expect(emojiOn('Coffee run')).toEqual([GIFT]);

  await chooseIcon('Shopping', AUTOMATIC);

  await waitFor(() => expect(emojiOn('Coffee run')).toEqual([BAGS]));
  expect(await selectedFor('Shopping')).toEqual([AUTOMATIC]);
  await editCategory('Shopping', 'Groceries');
  await waitFor(() => expect(emojiOn('Coffee run')).toEqual([CART]));
});

test('[CATEGORIES-68.2] keeps the chosen icon when only the name and the color are changed', async () => {
  await startWithGroups();
  await chooseIcon('Shopping', select(GIFT));

  await changeCategory('Shopping', {
    newName: 'Groceries',
    color: '#43A047',
  });

  expect(await categoryNamed('Groceries')).toMatchObject({ color: '#43A047' });
  expect(await selectedFor('Groceries')).toEqual([select(GIFT)]);
});

test('[CATEGORIES-68.2] changes only the category of the scope it is saved in', async () => {
  await startWithGroups(TWO_GROUPS);
  const brisbane = await groupId('Brisbane');
  const tokyo = await groupId('Tokyo');

  await chooseIcon('Shopping', select(GIFT), brisbane);

  expect(await selectedFor('Shopping', brisbane)).toEqual([select(GIFT)]);
  expect(await selectedFor('Shopping')).toEqual([AUTOMATIC]);
  expect(await selectedFor('Shopping', tokyo)).toEqual([AUTOMATIC]);
});

test('[CATEGORIES-68.2] saves the same icon for two categories of one scope', async () => {
  await startWithGroups();

  await addCategoryWithIcon('Gym', select(GAME));
  await addCategoryWithIcon('Games', select(GAME));

  expect(await selectedFor('Gym')).toEqual([select(GAME)]);
  expect(await selectedFor('Games')).toEqual([select(GAME)]);
});

test('[CATEGORIES-68.2] saves the icon chosen in New Category opened from the expense form', async () => {
  await startWithGroups();
  await openNewExpense();
  await fillForm({ amount: '42.00', title: 'Squat rack' });

  await openNewCategoryFromExpense();
  await typeName('Gym');
  await pressIcon(select(GAME));
  await pressInCategoryForm('Add');
  await press('Add');
  await expectFormClosed();

  expect(emojiOn('Squat rack')).toEqual([GAME]);
  expect(await selectedFor('Gym')).toEqual([select(GAME)]);
});

test('[CATEGORIES-68.2] keeps chosen icons after a relaunch', async () => {
  const app = await startWithGroups();
  await addCategoryWithIcon('Gym', select(GAME));
  await chooseIcon('Shopping', select(GIFT));

  await restart(app);

  expect(await selectedFor('Gym')).toEqual([select(GAME)]);
  expect(await selectedFor('Shopping')).toEqual([select(GIFT)]);
});

test('[CATEGORIES-68.2] saves no icon when the form is cancelled', async () => {
  await startWithGroups();
  await openCategories();
  await openEditCategory('Shopping');
  await pressIcon(select(GIFT));
  expect(selectedIcons()).toEqual([select(GIFT)]);

  await closeForm('Cancel');

  await openEditCategory('Shopping');
  expect(selectedIcons()).toEqual([AUTOMATIC]);
});

test('[CATEGORIES-68.2] saves no icon when the category cannot be saved, and keeps the form as it was', async () => {
  await startWithGroups();
  await openCategories();
  await openEditCategory('Shopping');
  await pressIcon(select(GIFT));

  failWrites();
  await pressInForm('Save');

  expect(alertsShown().at(-1)).toEqual(SAVE_FAILED);
  expect(formIsOpen()).toBe(true);
  expect(selectedIcons()).toEqual([select(GIFT)]);
  allowWrites();
  await closeForm('Cancel');
  await openEditCategory('Shopping');
  expect(selectedIcons()).toEqual([AUTOMATIC]);
});

// CATEGORIES-69.1: the icon while saving

test('[CATEGORIES-69.1] selects no icon tapped while a new category is being saved', async () => {
  await startWithGroups();
  await openCategories();
  await openNewCategory();
  await typeName('Gym');
  // The buttons are there to be tapped.
  expect(iconLabels()).toEqual(ICON_LABELS);

  const writes = holdWrites();
  await pressInForm('Add');
  await pressIcon(select(GAME));

  expect(selectedIcons()).toEqual([AUTOMATIC]);
  await writes.release();
  await waitFor(() => expect(formIsOpen()).toBe(false));
  await closeCategories();
  expect(await selectedFor('Gym')).toEqual([AUTOMATIC]);
});

test('[CATEGORIES-69.1] does not go back to Automatic when it is tapped while a category is being saved', async () => {
  await startWithGroups();
  await addCategoryWithIcon('Gym', select(GAME));
  await openCategories();
  await openEditCategory('Gym');
  await typeName('Fitness');

  const writes = holdWrites();
  await pressInForm('Save');
  await pressIcon(AUTOMATIC);

  expect(selectedIcons()).toEqual([select(GAME)]);
  await writes.release();
  await waitFor(() => expect(formIsOpen()).toBe(false));
  await closeCategories();
  expect(await selectedFor('Fitness')).toEqual([select(GAME)]);
});

test('[CATEGORIES-69.1] selects an icon again once the category could not be saved', async () => {
  await startWithGroups();
  await openCategories();
  await openNewCategory();
  await typeName('Gym');

  failWrites();
  await pressInForm('Add');
  expect(alertsShown().at(-1)).toEqual(SAVE_FAILED);
  await pressIcon(select(GAME));

  expect(selectedIcons()).toEqual([select(GAME)]);
  allowWrites();
});

// CATEGORIES-64.1: a chosen icon on a card

test('[CATEGORIES-64.1] [CATEGORIES-63.4] draws a category’s chosen icon on its card instead of the emoji of its name', async () => {
  await startWithGroups();
  await addCategoryWithIcon('Gym', select(GAME));

  await addExpense({ title: 'Squat rack', category: 'Gym' });

  expect(emojiOn('Squat rack')).toEqual([GAME]);
});

test.each([
  ['the first ten', ICONS.slice(0, 10)],
  ['the second ten', ICONS.slice(10, 20)],
  ['the third ten', ICONS.slice(20, 30)],
  ['the last ten', ICONS.slice(30, 40)],
])(
  '[CATEGORIES-64.1] draws each of the 40 icons as it is written: %s',
  async (_which, icons) => {
    await startWithGroups();
    await addCategoryWithIcon('Gym');
    await addExpense({ title: 'Squat rack', category: 'Gym' });

    const drawn: string[][] = [];
    for (const icon of icons) {
      await chooseIcon('Gym', select(icon));
      drawn.push(emojiOn('Squat rack'));
    }

    expect(drawn).toEqual(icons.map((icon) => [icon]));
  },
  60_000,
);

test('[CATEGORIES-64.1] keeps the chosen icon on the card when the category is renamed', async () => {
  await startWithGroups();
  await chooseIcon('Shopping', select(GIFT));
  await addExpense({ category: 'Shopping' });

  await editCategory('Shopping', 'Groceries');

  await waitFor(() =>
    expect(linesIn(card('Coffee run'))).toContain('Groceries'),
  );
  expect(emojiOn('Coffee run')).toEqual([GIFT]);
});

test('[CATEGORIES-64.1] draws the chosen icon of an archived category', async () => {
  await startWithGroups();
  await addCategoryWithIcon('Gym', select(GAME));
  await addExpense({ title: 'Squat rack', category: 'Gym' });

  await archiveCategory('Gym');

  await waitFor(() =>
    expect(linesIn(card('Squat rack'))).toContain('Gym (Archived)'),
  );
  expect(emojiOn('Squat rack')).toEqual([GAME]);
});

test('[CATEGORIES-64.1] draws the chosen icon of a group’s category on that group’s expenses only', async () => {
  await startWithGroups(TWO_GROUPS);
  await chooseIcon('Shopping', select(GIFT), await groupId('Brisbane'));

  await spendInBrisbane('Shopping', 'Sunscreen');
  await addExpense({ title: 'Socks', category: 'Shopping' });

  expect(emojiOn('Sunscreen')).toEqual([GIFT]);
  expect(emojiOn('Socks')).toEqual([BAGS]);
});

test('[CATEGORIES-64.1] draws the chosen icon on the expenses of an archived group, whose categories open no form', async () => {
  await startWithGroups(TWO_GROUPS);
  const brisbane = await groupId('Brisbane');
  await chooseIcon('Shopping', select(GIFT), brisbane);
  await spendInBrisbane('Shopping', 'Sunscreen');

  await archiveGroup('Brisbane');

  await openCategories(brisbane);
  await fireEvent.press(within(tab('Settings')).getByText('Shopping'));
  expect(formIsOpen()).toBe(false);
  await closeCategories();
  expect(emojiOn('Sunscreen')).toEqual([GIFT]);
});

// CATEGORIES-65.1: an icon the app does not offer

test.each([
  ['an emoji the app does not offer', TREX],
  ['a text that is no emoji', 'abc'],
  ['an offered emoji written without its U+FE0F', '☕'],
])(
  '[CATEGORIES-65.1] draws the emoji of the name for a chosen icon that is %s',
  async (_what, icon) => {
    await startShared();
    const brisbane = await groupId('Brisbane');
    const shopping = await categoryOf('Brisbane', 'Shopping');
    await spendInBrisbane('Shopping', 'Sunscreen');
    // An icon the app offers, from the same phone, is drawn.
    await receive(
      brisbane,
      changed('category', shopping.id, at(LATER), { icon: GIFT }),
    );
    await waitFor(() => expect(emojiOn('Sunscreen')).toEqual([GIFT]));

    await receive(
      brisbane,
      changed('category', shopping.id, at(LATER + 1000), { icon }),
    );

    await waitFor(() => expect(emojiOn('Sunscreen')).toEqual([BAGS]));
    await editCategory('Shopping', 'Groceries', undefined, brisbane);
    await waitFor(() => expect(emojiOn('Sunscreen')).toEqual([CART]));
  },
);
