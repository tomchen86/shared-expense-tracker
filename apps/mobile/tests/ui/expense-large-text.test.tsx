import { render, screen, within } from '@testing-library/react-native';
import { ItemFields } from '../../src/ledger/item-fields';
import type { ExpenseFormEditor } from '../../src/ledger/use-expense-form';
import { phoneSystem } from '../../src/ui/phone-system';
import { addExpense, startExpenses } from '../acceptance/ledger-expense-app';
import { expensesRoot } from '../acceptance/ledger-expense-list-app';
import { filtersRoot, openFilters } from '../acceptance/ledger-list-period-app';
import { iconsIn } from '../acceptance/shell-actions-app';
import {
  IOS_TEXT_SIZE,
  resetTextSize,
  setTextSize,
} from '../acceptance/shell-appearance-app';

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest
      .requireActual<typeof import('../acceptance/shell-appearance-app')>(
        '../acceptance/shell-appearance-app',
      )
      .testDatabase(':memory:'),
}));

jest.mock('expo-symbols', () => ({
  ...jest.requireActual('expo-symbols'),
  unstable_getMaterialSymbolSourceAsync: async (symbol: string) => ({
    uri: `material-symbol:${symbol}`,
  }),
}));

afterEach(() => {
  resetTextSize();
  jest.restoreAllMocks();
});

const android = phoneSystem === 'android';
const largest = android ? 2 : IOS_TEXT_SIZE.largestAccessibility;

test('Filters keeps Min and Max together, below Amount only at large sizes', async () => {
  await setTextSize(1);
  await startExpenses();
  await openFilters('Expenses');
  const fields = within(filtersRoot());
  const row = () => fields.getByText('Amount').parent;
  const min = () => fields.getByLabelText('Lowest amount');
  const max = () => fields.getByLabelText('Highest amount');
  expect(row()).toHaveStyle({ flexDirection: 'row' });
  expect(min().parent).toBe(row());
  expect(max().parent).toBe(row());

  await setTextSize(largest);
  expect(row()).toHaveStyle({ flexDirection: 'column' });
  expect(min().parent?.parent).toBe(row());
  expect(min().parent).toHaveStyle({ flexDirection: 'row' });
  expect(max().parent).toBe(min().parent);
});

function expectSymbol(
  root: Parameters<typeof iconsIn>[0],
  name: string,
  size: number,
) {
  const icon = iconsIn(root, phoneSystem).find(
    (symbol) => symbol.name === name,
  );
  expect(icon?.size).toBe(size);
  if (android)
    expect(icon?.view).toHaveStyle({ width: 'auto', height: 'auto' });
  else expect(icon?.frame).toBeUndefined();
}

test('the sort arrows have room for the scaled Android glyph', async () => {
  await setTextSize(largest);
  await startExpenses();
  await addExpense({ title: 'Dinner' });
  expectSymbol(
    expensesRoot(),
    android ? 'swap_vert' : 'arrow.up.arrow.down',
    18,
  );
  if (android) {
    expectSymbol(expensesRoot(), 'chevron_left', 15);
    expectSymbol(expensesRoot(), 'chevron_right', 15);
    expectSymbol(expensesRoot(), 'arrow_drop_down', 18);
  }
});

test('Remove item has room for the scaled Android glyph', async () => {
  await setTextSize(largest);
  const editor = {
    currency: 'USD',
    form: { discount: '' },
    items: [{ key: 0, number: 1, name: 'Soup', amount: '5' }],
  } as ExpenseFormEditor;
  await render(<ItemFields editor={editor} disabled={false} />);
  expectSymbol(
    screen.getByRole('button', { name: 'Remove item 1' }),
    android ? 'remove_circle' : 'minus.circle.fill',
    22,
  );
});
