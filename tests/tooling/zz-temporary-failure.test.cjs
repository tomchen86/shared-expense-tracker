// Temporary, to see `check` fail after a failed test (#292). Removed in the next commit.
test('a test that fails on purpose', () => {
  expect(1).toBe(2);
});
