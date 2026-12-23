import { requireOptionalNativeModule } from 'expo';
import {
  androidLocaleSettings,
  chooseAppLanguage,
  chosenAppLanguage,
} from '../../src/ui/i18n/system-locales';

// The acceptance tests replace this module, so what it makes of each kind of phone is checked here.

jest.mock('expo', () => {
  // Made here, since the module under test asks for it as it is imported.
  const phone = { chosen: jest.fn(), choose: jest.fn() };
  return {
    ...jest.requireActual<object>('expo'),
    requireOptionalNativeModule: (name: string) =>
      name === 'SystemLocales' ? phone : null,
  };
});

const phone = requireOptionalNativeModule<{
  read?: jest.Mock;
  chosen: jest.Mock;
  choose: jest.Mock;
}>('SystemLocales')!;

const android13 = (appLanguage: string | null) => () => ({
  appLanguage,
  systemLanguages: ['en-US'],
  region: 'US',
  currency: 'USD',
});

beforeEach(() => {
  jest.resetAllMocks();
  delete phone.read;
});

test('from Android 13 on, reads only what the system has, also after an upgrade that left a kept copy', () => {
  phone.chosen.mockReturnValue('zh-Hant');

  phone.read = jest.fn(android13(null));
  expect(chosenAppLanguage()).toBeNull();

  phone.read = jest.fn(android13('en-AU'));
  expect(chosenAppLanguage()).toBe('en-AU');
});

test('before Android 13, reads the copy the app keeps', () => {
  phone.read = jest.fn(() => null);
  phone.chosen.mockReturnValue(null);
  expect(androidLocaleSettings()).toBeNull();
  expect(chosenAppLanguage()).toBeNull();

  phone.chosen.mockReturnValue('zh-Hant');
  expect(chosenAppLanguage()).toBe('zh-Hant');
});

test('on iOS, whose module has no Android settings, reads what is stored for the app', () => {
  phone.chosen.mockReturnValue('zh-Hant-TW');
  expect(androidLocaleSettings()).toBeNull();
  expect(chosenAppLanguage()).toBe('zh-Hant-TW');
});

test('hands a choice, and its removal, to the phone', () => {
  chooseAppLanguage('zh-Hant');
  chooseAppLanguage(null);
  expect(phone.choose.mock.calls).toEqual([['zh-Hant'], [null]]);
});
