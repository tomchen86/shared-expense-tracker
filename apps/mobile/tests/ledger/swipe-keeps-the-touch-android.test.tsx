import { endsThePress, renderSwipeRow } from './swipe-row-touch';

// On Android a row leaves a sideways drag to the swipe: taking the touch in JavaScript there can
// cancel the swipe that has just begun. On iOS it takes it (swipe-is-no-press-ios.test.tsx).
test('a sideways drag on a row is not taken from the swipe', async () => {
  await renderSwipeRow();

  expect(endsThePress(-23, 0)).toBe(false);
  expect(endsThePress(23, 0)).toBe(false);
});
