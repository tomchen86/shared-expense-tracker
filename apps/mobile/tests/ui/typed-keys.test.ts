import reactNative from 'react-native/package.json';

test('the way typed keys are kept was checked by hand with this React Native', () => {
  // The flow for SHELL-115.1 fails when the method that ADR-0093 replaces is gone, but not when it
  // stays and no longer decides. So check SHELL-116.1 by hand (tests/tools/slow-keyboard) on the
  // new version, or take the module out if it is no longer needed, and then change this number.
  expect(reactNative.version).toBe('0.88.1');
});
