import {
  androidLocaleSettings,
  chooseAppLanguage,
  chosenAppLanguage,
} from '../../src/ui/i18n/system-locales';

// The acceptance tests replace this module, so what it makes of each kind of phone is checked here.

const mockNative: {
  read?: jest.Mock;
  chosen: jest.Mock;
  choose: jest.Mock;
} = { chosen: jest.fn(), choose: jest.fn() };

jest.mock('expo', () => ({
  ...jest.requireActual<object>('expo'),
  requireOptionalNativeModule: (name: string) =>
    name === 'SystemLocales' ? mockNative : null,
}));

const android13 = (appLanguage: string | null) => () => ({
  appLanguage,
  systemLanguages: ['en-US'],
  region: 'US',
  currency: 'USD',
});

beforeEach(() => {
  jest.resetAllMocks();
  delete mockNative.read;
});

test('from Android 13 on, reads only what the system has, also after an upgrade that left a kept copy', () => {
  mockNative.chosen.mockReturnValue('zh-Hant');

  mockNative.read = jest.fn(android13(null));
  expect(chosenAppLanguage()).toBeNull();

  mockNative.read = jest.fn(android13('en-AU'));
  expect(chosenAppLanguage()).toBe('en-AU');
});

test('before Android 13, reads the copy the app keeps', () => {
  mockNative.read = jest.fn(() => null);
  mockNative.chosen.mockReturnValue(null);
  expect(androidLocaleSettings()).toBeNull();
  expect(chosenAppLanguage()).toBeNull();

  mockNative.chosen.mockReturnValue('zh-Hant');
  expect(chosenAppLanguage()).toBe('zh-Hant');
});

test('on iOS, whose module has no Android settings, reads what is stored for the app', () => {
  mockNative.chosen.mockReturnValue('zh-Hant-TW');
  expect(androidLocaleSettings()).toBeNull();
  expect(chosenAppLanguage()).toBe('zh-Hant-TW');
});

test('hands a choice, and its removal, to the phone', () => {
  chooseAppLanguage('zh-Hant');
  chooseAppLanguage(null);
  expect(mockNative.choose.mock.calls).toEqual([['zh-Hant'], [null]]);
});
