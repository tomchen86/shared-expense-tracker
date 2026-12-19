import { ActionSheetIOS, Alert } from 'react-native';
import { waitFor } from '@testing-library/react-native';
import {
  importFile,
  newPhone,
  removePhones,
  resetPhones,
  startOn,
  type Phone,
} from './backup-app';
import { rewriteStored } from './backup-stored-json-app';
import {
  OWN_NOT_APPLIED,
  T,
  taylorsFile,
  textIn,
} from './backup-stored-json-file-app';
import { expectClosed, openGroup } from './group-details-app';
import { resetPhone } from './ledger-expense-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
} from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';
import { MINUTE } from './sync-app';
import {
  CLOCK_TEXT,
  DISMISS,
  UNREADABLE_CHANGE,
  blocks,
  expectNotApplied,
  openSheet,
  pressDismiss,
} from './sync-unapplied-app';

// A change not applied whose reason is not the structure, and whose content the domain
// package does not accept as an event, shows on Changes Not Applied as one whose reason is the structure
// (GROUPS-205.1). Only an import of an altered export file brings one, which BACKUP-59.1
// and BACKUP-76.1 let in. Each test imports the export file of backup-stored-json-file-app,
// whose one change not applied is Taylor's event that titled Dinner "Supper", not applied
// because of the clock, with that event's content changed, and opens the sheet.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<typeof import('./backup-app')>('./backup-app')
      .openPhoneDatabase(),
}));

jest.mock(
  '../../src/storage/expo-files',
  () =>
    jest.requireActual<typeof import('./backup-app')>('./backup-app')
      .phoneFiles,
);

// Not virtual, as in the expense form tests.
jest.mock('expo-localization', () => {
  const phone = () =>
    jest.requireActual<typeof import('./ledger-expense-app')>(
      './ledger-expense-app',
    );
  return {
    ...jest.requireActual<object>('expo-localization'),
    getLocales: () => phone().phoneLocales(),
    getCalendars: () => phone().phoneCalendars(),
    useLocales: () => phone().phoneLocales(),
    useCalendars: () => phone().phoneCalendars(),
  };
});

let phone: Phone;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  jest
    .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    .mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
});

afterEach(async () => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  await removePhones();
});

const iso = (ms: number) => new Date(ms).toISOString();

const CONTENTS: [what: string, write: (content: string) => string][] = [
  ['null', () => 'null'],
  ['{}', () => '{}'],
  [
    'the event without its stamp',
    (content) => {
      const event = JSON.parse(content) as Record<string, unknown>;
      delete event.stamp;
      return JSON.stringify(event);
    },
  ],
  [
    'an event with a date unit whose value is not-a-date',
    (content) => {
      const event = JSON.parse(content) as { units: Record<string, unknown> };
      event.units.date = { value: 'not-a-date' };
      return JSON.stringify(event);
    },
  ],
  [
    'the event in format version 2',
    (content) => {
      const event = JSON.parse(content) as { version: unknown };
      expect(event.version).toBe(1);
      event.version = 2;
      return JSON.stringify(event);
    },
  ],
];

test.each(CONTENTS)(
  '[GROUPS-205.1] shows a change not applied because of the clock whose content is %s, after an import, as one whose content cannot be read, and dismisses it',
  async (_what, write) => {
    const file = await taylorsFile();
    expect(JSON.parse(textIn(file, OWN_NOT_APPLIED))).toMatchObject({
      type: 'expense',
      units: { title: { value: 'Supper' } },
    });
    rewriteStored(file, OWN_NOT_APPLIED, [], write);

    await startOn(phone, { now: iso(T + 9 * MINUTE) });
    await importFile(file);
    await tapTab('Groups');
    await openGroup('Brisbane');
    await openSheet('Brisbane');

    await waitFor(() =>
      expect(blocks()).toEqual([[UNREADABLE_CHANGE, CLOCK_TEXT, DISMISS]]),
    );
    await pressDismiss();
    await expectClosed('Changes Not Applied');
    await expectNotApplied('Brisbane', 0);
  },
);
