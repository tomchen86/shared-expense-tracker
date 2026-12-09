import { renderHook } from '@testing-library/react-native';
import { usePayerCursor } from './use-payer-cursor';

const fakeField = (focused: boolean) => {
  const field = { isFocused: () => focused, focus: jest.fn() };
  return field as typeof field & Parameters<ReturnType<Mount>>[0];
};
type Mount = ReturnType<typeof usePayerCursor>['field'];

const cursorWithTaylorFocused = async () => {
  const { result } = await renderHook(() => usePayerCursor());
  const cursor = result.current;
  cursor.field('taylor')(fakeField(true));
  cursor.field('casey')(fakeField(false));
  return cursor;
};
/** One payer is left, so both fields leave the form. */
const fieldsLeave = (cursor: ReturnType<typeof usePayerCursor>) => {
  cursor.field('taylor')(null);
  cursor.field('casey')(null);
};

test('gives the cursor back to the field that had it when it returns after a press', async () => {
  const cursor = await cursorWithTaylorFocused();
  cursor.pressing();
  fieldsLeave(cursor);
  const taylor = fakeField(false);
  const casey = fakeField(false);
  cursor.field('taylor')(taylor);
  cursor.field('casey')(casey);
  expect(taylor.focus).toHaveBeenCalledTimes(1);
  expect(casey.focus).not.toHaveBeenCalled();
});

test('gives it back once only', async () => {
  const cursor = await cursorWithTaylorFocused();
  cursor.pressing();
  fieldsLeave(cursor);
  cursor.field('taylor')(fakeField(false));
  fieldsLeave(cursor);
  const again = fakeField(false);
  cursor.field('taylor')(again);
  expect(again.focus).not.toHaveBeenCalled();
});

test('forgets the field when the list is opened again', async () => {
  const cursor = await cursorWithTaylorFocused();
  cursor.pressing();
  fieldsLeave(cursor);
  cursor.opening();
  const taylor = fakeField(false);
  cursor.field('taylor')(taylor);
  expect(taylor.focus).not.toHaveBeenCalled();
});

test('focuses nothing when a field is only drawn again', async () => {
  const cursor = await cursorWithTaylorFocused();
  cursor.pressing();
  const taylor = fakeField(true);
  cursor.field('taylor')(taylor);
  expect(taylor.focus).not.toHaveBeenCalled();
});
