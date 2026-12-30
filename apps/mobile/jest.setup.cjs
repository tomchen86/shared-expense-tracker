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

// What is done of the setup for recording payments (SHELL-154.1) is kept by each phone of a test, and a
// new phone starts with nothing done. The app's own file would load `expo`, which puts its own `fetch`
// in place of the one of a test: sync and sharing load it too, through the payments that wait.
jest.mock(
  './src/ledger/recording-marks',
  () =>
    jest.requireActual('./tests/acceptance/recording-marks-stand-in')
      .recordingMarks,
);

// jest-expo has a stand-in for Apple's native module in every test, on Android too, where a phone has
// none. Without it a test sees no sign-in with Apple unless it brings its own (accounts-apple-app).
delete require('expo-modules-core').NativeModulesProxy.ExpoAppleAuthentication;
