import { act, render, screen } from '@testing-library/react-native';
import {
  menuField,
  openNewExpense,
  watchAlerts,
} from '../acceptance/ledger-expense-app';
import {
  chooseGroup,
  paidFields,
  startWithGroups,
  togglePayers,
} from '../acceptance/ledger-group-expense-app';
import { swiftMenus, swiftViews } from '../acceptance/swift-menu-app';
import { touch } from '../acceptance/sync-store-form-app';
import { MenuField, type MenuFieldProps } from '../../src/ui/menu-field';
import { menuCloses, modifierNames } from './menu-closes';

// A system menu's closing on iOS, and the form that moves down to the new payers' fields then.
// No test here opens a menu: that iOS gives the sign, and where the form ends up, only a
// simulator shows.

const mockReveal = jest.fn();
jest.mock('../../src/ui/use-reveal-below', () => ({
  useRevealBelow: () => ({
    reveal: mockReveal,
    onLayout: () => {},
    onScroll: () => {},
    onScrollBeginDrag: () => {},
  }),
}));

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest
      .requireActual<typeof import('../acceptance/shell-appearance-app')>(
        '../acceptance/shell-appearance-app',
      )
      .testDatabase(':memory:'),
}));

afterEach(() => jest.restoreAllMocks());

const OPTIONS = [
  { id: 'a', name: 'Casey' },
  { id: 'b', name: 'Blake' },
];
const menu = (props: Partial<MenuFieldProps>) => (
  <MenuField
    title="Who Paid?"
    label="Paid by"
    value="None"
    options={OPTIONS}
    selected={[]}
    onSelect={() => {}}
    {...props}
  />
);

test.each<[string, Partial<MenuFieldProps>]>([
  ['several choices', { multiple: true }],
  ['one choice', {}],
  [
    'choices with a second line',
    { options: OPTIONS.map((option) => ({ ...option, detail: 'Joined' })) },
  ],
  ['choices and an action', { action: { label: 'New', onPress: () => {} } }],
])(
  'a menu of %s says once each time iOS does that it closes',
  async (_, props) => {
    const onClose = jest.fn();
    await render(menu({ ...props, onClose }));
    expect(onClose).not.toHaveBeenCalled();

    await menuCloses(screen.container);
    expect(onClose).toHaveBeenCalledTimes(1);
    await menuCloses(screen.container);
    expect(onClose).toHaveBeenCalledTimes(2);
  },
);

test('the style that tells of the closing is nearer to the menu than the plain one, which an app without the module draws', async () => {
  await render(menu({ onClose: () => {} }));

  const names = modifierNames(swiftMenus(screen.container)[0]);
  expect(
    names.filter((name) => ['onMenuClose', 'buttonStyle'].includes(name)),
  ).toEqual(['onMenuClose', 'buttonStyle']);
});

test('a menu that nobody listens to keeps the plain style alone', async () => {
  await render(menu({}));

  const names = modifierNames(swiftMenus(screen.container)[0]);
  expect(names).toContain('buttonStyle');
  expect(names).not.toContain('onMenuClose');
});

test('no option tells that it goes, as one does that is taken out of the open menu', async () => {
  await render(menu({ multiple: true, onClose: () => {} }));

  const [, blake] = swiftViews('isOn', screen.container);
  expect(modifierNames(blake)).not.toContain('onDisappear');
});

/** New Expense in Brisbane, paid by the user alone, with no move asked for yet. */
async function openForm() {
  watchAlerts();
  await startWithGroups({ Brisbane: ['Casey', 'Blake'] });
  await openNewExpense();
  await chooseGroup('Brisbane');
  mockReveal.mockClear();
}

/** A finger opens Who Paid? and presses `names` in it; the form stays where it is meanwhile. */
async function openWhoPaid(...names: string[]) {
  await touch(menuField('Paid by').view);
  await togglePayers(...names);
  expect(mockReveal).not.toHaveBeenCalled();
}
const whoPaidCloses = () => menuCloses(menuField('Paid by').view);

test('the form moves down as Who Paid? closes with more payers’ fields than it opened with, once', async () => {
  await openForm();

  await openWhoPaid('Casey');
  expect(paidFields()).toHaveLength(2);
  await whoPaidCloses();
  expect(mockReveal).toHaveBeenCalledTimes(1);
  expect(mockReveal).toHaveBeenCalledWith(
    expect.objectContaining({ edge: 'top' }),
  );

  mockReveal.mockClear();
  await openWhoPaid('Blake');
  expect(paidFields()).toHaveLength(3);
  await whoPaidCloses();
  expect(mockReveal).toHaveBeenCalledTimes(1);
});

test('the form moves down too when a busy phone hears of the choice and the closing at once', async () => {
  await openForm();
  await touch(menuField('Paid by').view);

  const { options, onSelect, onClose } = menuField('Paid by').props;
  const casey = options.find(({ name }) => name === 'Casey')!;
  await act(async () => {
    onSelect(casey.id);
    onClose?.();
  });

  expect(paidFields()).toHaveLength(2);
  expect(mockReveal).toHaveBeenCalledTimes(1);
});

test('the form stays where it is as Who Paid? closes with no more fields, and as a touch on Paid by ends without opening it', async () => {
  await openForm();
  // One who is chosen and taken out again.
  await openWhoPaid('Casey', 'Casey');
  await whoPaidCloses();
  expect(mockReveal).not.toHaveBeenCalled();

  await openWhoPaid('Casey');
  await whoPaidCloses();
  mockReveal.mockClear();
  // Nothing pressed.
  await openWhoPaid();
  await whoPaidCloses();
  expect(mockReveal).not.toHaveBeenCalled();
  // One taken out.
  await openWhoPaid('Casey');
  expect(paidFields()).toHaveLength(0);
  await whoPaidCloses();
  expect(mockReveal).not.toHaveBeenCalled();
});

test('a touch on Paid by that opens nothing does not move the form for a payer chosen before, when nothing told of that closing', async () => {
  await openForm();
  await openWhoPaid('Casey');

  await openWhoPaid();
  await whoPaidCloses();

  expect(mockReveal).not.toHaveBeenCalled();
});
