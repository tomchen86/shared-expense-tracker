import { movementOf } from '../../src/ui/fingers';

// From how far the fingers on a view that is swiped sideways count as moving, and as what.

/** Each finger by how far it has gone to the right and down; `lifted` are up again. */
const movement = (gone: [number, number][], lifted = 0) => {
  const at = (id: number, [x, y]: [number, number]) => ({
    id,
    absoluteX: 100 * id + x,
    absoluteY: 300 + y,
  });
  return movementOf(
    [...gone, ...Array<[number, number]>(lifted).fill([0, 0])].map((_, id) =>
      at(id, [0, 0]),
    ),
    gone.map((by, id) => at(id, by)),
  );
};

test.each<[[number, number], ReturnType<typeof movementOf>]>([
  [[5, 5], undefined],
  [[-6, 5], 'swipe'],
  [[6, 0], 'swipe'],
  [[-6, -6], 'scroll'],
  [[0, 6], 'scroll'],
])('one finger that has gone by %j: %s', (gone, expected) => {
  expect(movement([gone])).toBe(expected);
});

test.each<[string, [number, number][], ReturnType<typeof movementOf>]>([
  // The first of the two that a scroll moves, before anybody can say what it will be.
  [
    'one has gone up a little',
    [
      [0, -8],
      [0, 0],
    ],
    undefined,
  ],
  [
    'both go up',
    [
      [0, -8],
      [1, -8],
    ],
    'scroll',
  ],
  [
    'one goes up beside one that rests',
    [
      [0, -11],
      [0, 0],
    ],
    'scroll',
  ],
  [
    'they part sideways',
    [
      [-11, 2],
      [11, 2],
    ],
    'pinch',
  ],
  [
    'they part up and down',
    [
      [0, -11],
      [0, 11],
    ],
    'pinch',
  ],
  [
    'both go left',
    [
      [-11, 0],
      [-11, 0],
    ],
    'pinch',
  ],
])('two fingers, %s: %s', (_, gone, expected) => {
  expect(movement(gone)).toBe(expected);
});

test('the finger that is left of two scrolls, but swipes nothing', () => {
  expect(movement([[0, 6]], 1)).toBe('scroll');
  expect(movement([[-11, 0]], 1)).toBe('pinch');
});
