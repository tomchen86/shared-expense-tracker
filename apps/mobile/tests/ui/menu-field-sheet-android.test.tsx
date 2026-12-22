import { fireEvent, render, screen } from '@testing-library/react-native';
import { MenuFace } from '../../src/ui/menu-face';
import { MenuField } from '../../src/ui/menu-field';

jest.mock('expo-router', () => ({ usePathname: () => '/' }));

const field = (sheet: boolean, onSelect: (id: string) => void) => (
  <MenuField
    sheet={sheet}
    label="Breakdown"
    title="Breakdown"
    value="Category"
    selected={['categories']}
    options={[
      { id: 'categories', name: 'Category' },
      { id: 'stores', name: 'Store' },
    ]}
    onSelect={onSelect}
    trigger={<MenuFace style={{ fontSize: 20 }}>Category</MenuFace>}
  />
);

test('a custom button opens the sheet of a form row, or else a menu', async () => {
  const onSelect = jest.fn();
  const { rerender } = await render(field(true, onSelect));
  const press = () =>
    fireEvent.press(
      screen.getByRole('button', { name: 'Breakdown, Category' }),
    );
  await press();
  await fireEvent.press(screen.getByRole('button', { name: 'Store' }));
  expect(onSelect.mock.calls).toEqual([['stores']]);
  expect(screen.queryByRole('button', { name: 'Store' })).toBeNull();

  await rerender(field(false, onSelect));
  await press();
  expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
  await fireEvent.press(screen.getByRole('radio', { name: 'Store' }));
  expect(onSelect.mock.calls).toEqual([['stores'], ['stores']]);
});
