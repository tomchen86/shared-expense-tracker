/* global jest */
// These native modules can be imported by a screen before a test imports Expo
// Router's testing helpers. Install their supported mocks before either path.
jest.mock('react-native-worklets', () =>
  require('react-native-worklets/src/mock'),
);
require('react-native-reanimated').setUpTests();
// Jest turns an image into an object Expo's asset registry does not know, so a menu's dots
// (ui/menu-field) never load here.
jest.mock('expo-asset', () => ({ useAssets: () => [undefined, undefined] }));

// Load these two missing native APIs with Compose. Loading Expo in setup also loads
// expo-asset before individual tests can provide their own images.
jest.mock('@expo/ui/jetpack-compose', () => {
  const expoUI = require('expo').requireNativeModule('ExpoUI');
  globalThis.expo.modules.ExpoUI = {
    getMaterialColors: () => ({}),
    ObservableState: class extends globalThis.expo.SharedObject {
      constructor({ value }) {
        super();
        this.current = value;
      }
      getValue() {
        return this.current;
      }
      setValue({ value }) {
        this.current = value;
      }
    },
    ...expoUI,
  };
  const compose = jest.requireActual('@expo/ui/jetpack-compose');
  // Only a phone can show a tooltip, so a screen that does would fail here.
  const { standInFor } = jest.requireActual(
    './tests/acceptance/tooltip-stand-in',
  );
  return Object.defineProperties(
    {},
    {
      ...Object.getOwnPropertyDescriptors(compose),
      TooltipBox: { enumerable: true, value: standInFor(compose) },
    },
  );
});

// The one place where the tests pass the welcome page (SHELL-140.1): on every phone "Continue" was
// tapped before. A test file of the page itself has the phone keep it instead, with
// `jest.mock('../../src/shell/welcome-mark', …)`, which comes after this and so holds.
jest.mock('./src/shell/welcome-mark', () => ({
  isWelcomePassed: async () => true,
  passWelcome: async () => undefined,
}));
