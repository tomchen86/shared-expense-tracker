import { Alert } from 'react-native';
import {
  edited,
  newPhone,
  removePhones,
  resetPhones,
  type Phone,
} from './backup-app';
import {
  readings,
  rewriteStored,
  rowsIn,
  writtenTwice,
  type Stored,
} from './backup-stored-json-app';
import {
  DINNERS_CREATION,
  OWN_STAMPS,
  asACopy,
  expectCannotUse,
  expectReplace,
  taylorsFile,
  textIn,
} from './backup-stored-json-file-app';
import { resetPhone } from './ledger-expense-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
} from './shell-appearance-app';

// The stamp of an own money change is a text of its own, beside the money unit the change
// carries (SYNC-129.1, SYNC-424.1). The whole of that text is the JSON of a stamp inside the
// rules, or the file is not imported (BACKUP-61.1), as for the creation stamp recorded
// beside a record (BACKUP-48.5). Each test edits one stamp of the export file of
// backup-stored-json-file-app, reads the edit back from the file, picks the file with Import
// Data, and reads the alert. The phone reads the file as an iPhone does, each text up to its
// first NUL (backup-app); backup-own-money-stamp-android.test.tsx reads it as Android does.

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

interface Stamp {
  ms: number;
  counter: number;
  device: string;
}

/** What a stamp's text is written as, from the text the app wrote. */
type Writing = [name: string, write: (written: string) => string];

/** The stamp with what `change` makes of it, as JSON. */
const stampOf =
  (change: (stamp: Stamp) => unknown) =>
  (written: string): string =>
    JSON.stringify(change(JSON.parse(written) as Stamp));

const NOT_JSON: Writing[] = [
  ['the text not json', () => 'not json'],
  ['empty text', () => ''],
  [
    'written with no quotation marks around its key ms',
    (written) => written.replace('{"ms":', '{ms:'),
  ],
  [
    'written with a comma before its }',
    (written) => `${written.slice(0, -1)},}`,
  ],
];

const NOT_A_STAMP: Writing[] = [
  ['null', () => 'null'],
  ['the object {}', () => '{}'],
  ['the number 5', () => '5'],
  ["text that holds the stamp's JSON", (written) => JSON.stringify(written)],
  ['a list that holds the stamp', (written) => `[${written}]`],
  [
    'the stamp without its counter',
    stampOf(({ ms, device }) => ({ ms, device })),
  ],
  [
    'the stamp with a fourth key more',
    stampOf((stamp) => ({ ...stamp, more: 1 })),
  ],
];

const OUTSIDE_THE_RULES: Writing[] = [
  [
    'a stamp whose milliseconds are the text soon',
    stampOf((stamp) => ({ ...stamp, ms: 'soon' })),
  ],
  [
    'a stamp whose milliseconds are 9,007,199,254,740,992',
    (written) => written.replace(/"ms":\d+/, '"ms":9007199254740992'),
  ],
  [
    'a stamp whose milliseconds are -1',
    stampOf((stamp) => ({ ...stamp, ms: -1 })),
  ],
  [
    'a stamp whose counter is 1.5',
    stampOf((stamp) => ({ ...stamp, counter: 1.5 })),
  ],
  [
    'a stamp whose device ID is phone a',
    stampOf((stamp) => ({ ...stamp, device: 'phone a' })),
  ],
  [
    'a stamp whose device ID is empty text',
    stampOf((stamp) => ({ ...stamp, device: '' })),
  ],
  [
    'a stamp whose device ID is the number 5',
    stampOf((stamp) => ({ ...stamp, device: 5 })),
  ],
];

/** iOS reads the text up to the NUL, which is the stamp the app wrote. */
const BEFORE_NUL: Writing[] = [
  ['the stamp followed by NUL', (written) => `${written}\u0000`],
  ['the stamp followed by NUL and x', (written) => `${written}\u0000x`],
];

/** Writes the stamp as `write` makes it of the text the app wrote, and gives the text the file holds. */
function writeStamp(
  file: string,
  stored: Stored,
  written: string,
  write: (written: string) => string,
) {
  expect(textIn(file, stored)).toBe(written);
  const edit = rewriteStored(file, stored, [], write);
  expect(edit).toBe(write(written));
  expect(edit).not.toBe(written);
  return edit;
}

const each = (writings: Writing[]) =>
  OWN_STAMPS.flatMap(([name, stored, written]) =>
    writings.map(
      ([how, write]) => [name, how, stored, written, write] as const,
    ),
  );

test.each(each(NOT_JSON))(
  '[BACKUP-61.1] writes nothing and says the file cannot be used when %s is %s, which is not JSON',
  async (_name, _how, stored, written, write) => {
    const file = await taylorsFile();
    expect(readings(writeStamp(file, stored, written, write)).json).toBe(false);

    await expectCannotUse(phone, file);
  },
);

test.each(each(NOT_A_STAMP))(
  '[BACKUP-61.1] writes nothing and says the file cannot be used when %s is %s, which is JSON and no stamp',
  async (_name, _how, stored, written, write) => {
    const file = await taylorsFile();
    expect(readings(writeStamp(file, stored, written, write)).json).toBe(true);

    await expectCannotUse(phone, file);
  },
);

test.each(each(OUTSIDE_THE_RULES))(
  '[BACKUP-61.1] writes nothing and says the file cannot be used when %s is %s',
  async (_name, _how, stored, written, write) => {
    const file = await taylorsFile();
    expect(readings(writeStamp(file, stored, written, write)).json).toBe(true);

    await expectCannotUse(phone, file);
  },
);

test.each(each(BEFORE_NUL))(
  '[BACKUP-61.1] writes nothing and says the file cannot be used when %s is %s, on a phone that reads a text up to its first NUL',
  async (_name, _how, stored, written, write) => {
    const file = await taylorsFile();
    const edit = writeStamp(file, stored, written, write);
    // What an iPhone reads of it is the stamp the app wrote.
    expect(edit.slice(0, edit.indexOf('\u0000'))).toBe(written);

    await expectCannotUse(phone, file);
  },
);

test.each(BEFORE_NUL)(
  "[BACKUP-48.5] writes nothing and says the file cannot be used when the creation stamp recorded beside Dinner's record is %s, on a phone that reads a text up to its first NUL",
  async (_how, write) => {
    const file = await taylorsFile();
    const written = textIn(file, DINNERS_CREATION);
    expect(JSON.parse(written)).toEqual({
      ms: expect.any(Number),
      counter: expect.any(Number),
      device: 'phone-a',
    });
    const edit = writeStamp(file, DINNERS_CREATION, written, write);
    expect(edit.slice(0, edit.indexOf('\u0000'))).toBe(written);

    await expectCannotUse(phone, file);
  },
);

test('[BACKUP-61.1] writes nothing and says the file cannot be used when, in a read-only copy, the stamp of the own money change recorded for Brunch is the text not json', async () => {
  const file = asACopy(await taylorsFile());
  const [, stored, written] = OWN_STAMPS[0];
  writeStamp(file, stored, written, NOT_JSON[0][1]);

  await expectCannotUse(phone, file);
});

test.each(OWN_STAMPS)(
  '[BACKUP-61.1] asks to replace when %s writes its device ID twice, first phone a and then phone-a',
  async (_name, stored, written) => {
    const file = await taylorsFile();
    const edit = writeStamp(file, stored, written, (text) =>
      writtenTwice(JSON.parse(text), [[['device'], 'phone a']]),
    );
    // JSON.parse reads the last device ID, which is the one the app wrote.
    expect(JSON.parse(edit)).toEqual(JSON.parse(written));
    expect(edit).toContain('"device":"phone a","device":"phone-a"');

    await expectReplace(phone, file);
  },
);

test.each(OWN_STAMPS)(
  '[BACKUP-61.1] writes nothing and says the file cannot be used when %s writes its device ID twice, first phone-a and then phone a',
  async (_name, stored, written) => {
    const file = await taylorsFile();
    const edit = writeStamp(file, stored, written, (text) =>
      writtenTwice({ ...(JSON.parse(text) as Stamp), device: 'phone a' }, [
        [['device'], 'phone-a'],
      ]),
    );
    expect((JSON.parse(edit) as Stamp).device).toBe('phone a');
    expect(edit).toContain('"device":"phone-a","device":"phone a"');

    await expectCannotUse(phone, file);
  },
);

test('[BACKUP-61.1] asks to replace for the file as the app exported it, in which the two own money changes have the stamps the app wrote', async () => {
  const file = await taylorsFile();
  for (const [, stored, written] of OWN_STAMPS)
    expect(textIn(file, stored)).toBe(written);
  expect(
    OWN_STAMPS.map(([, , written]) => JSON.parse(written) as Stamp),
  ).toEqual([
    { ms: 1794983580000, counter: 0, device: 'phone-a' },
    { ms: 1794983580000, counter: 1, device: 'phone-a' },
  ]);

  await expectReplace(phone, file);
});

const WITHIN_THE_RULES: Writing[] = [
  [
    'another stamp inside the rules, which is the stamp of no event or record of the file',
    () => '{"ms":0,"counter":9007199254740991,"device":"!~"}',
  ],
  [
    'the stamp with its milliseconds written 1e12',
    (written) => written.replace(/"ms":\d+/, '"ms":1e12'),
  ],
  [
    'the stamp written over several lines, after a space, a tab and a carriage return',
    (written) => ` \t\r\n${JSON.stringify(JSON.parse(written), null, 2)}\n`,
  ],
];

test.each(each(WITHIN_THE_RULES))(
  '[BACKUP-61.1] asks to replace when %s is %s',
  async (_name, _how, stored, written, write) => {
    const file = await taylorsFile();
    const edit = writeStamp(file, stored, written, write);
    expect(JSON.parse(edit)).toEqual({
      ms: expect.any(Number),
      counter: expect.any(Number),
      device: expect.stringMatching(/^[!-~]+$/),
    });

    await expectReplace(phone, file);
  },
);

test('[BACKUP-61.1] asks to replace when the repayment has no own money change, neither the money unit nor the stamp', async () => {
  const file = edited(
    await taylorsFile(),
    'UPDATE repayments SET ownMoney = NULL, ownMoneyStamp = NULL, overridden = 0',
  );
  expect(
    rowsIn(file, 'SELECT ownMoney, ownMoneyStamp FROM repayments'),
  ).toEqual([{ ownMoney: null, ownMoneyStamp: null }]);

  await expectReplace(phone, file);
});
