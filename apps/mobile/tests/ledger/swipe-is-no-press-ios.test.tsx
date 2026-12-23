import { endsThePress, renderSwipeRow } from './swipe-row-touch';

// A swipe on a row is not also a press on it.
// Only on iOS: swipe-keeps-the-touch-android.test.tsx holds the other half.
test('a sideways drag on a row ends the press, a drag along the list does not', async () => {
  await renderSwipeRow();

  expect(endsThePress(-23, 0)).toBe(true);
  expect(endsThePress(0, -23)).toBe(false);
  expect(endsThePress(-4, 0)).toBe(false);
});
