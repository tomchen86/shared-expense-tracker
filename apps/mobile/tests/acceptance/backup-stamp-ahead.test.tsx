import { Alert } from 'react-native';
import {
  CANNOT_USE_FILE,
  REPLACE,
  alertsShown,
  chooseFile,
  dataIn,
  edited,
  newPhone,
  nextAlert,
  removePhones,
  resetPhones,
  startOn,
  writeData,
  type Phone,
} from './backup-app';
import { rewriteStored, rowsIn, type Stored } from './backup-stored-json-app';
import {
  DINNERS_CREATION,
  DINNERS_RECORD,
  OTHERS_NOT_APPLIED,
  OWN_NOT_APPLIED,
  OWN_REPAYMENT_STAMP,
  OWN_STAMP,
  T,
  UNSENT_EVENT,
  asACopy,
  taylorsFile,
  textIn,
  withConfirmed,
} from './backup-stored-json-file-app';
import { resetPhone } from './ledger-expense-app';
import { mistakes, removeWorld, resetWorld } from './sharing-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';

// A stamp in the export file more than 10 minutes ahead of this phone's corrected time
// keeps the file out (BACKUP-82.1): the latest stamp seen, what the records and received
// results store, the events this phone uploads with the versions they are based on and the
// stamps they must follow, the own money changes and the store stamps; not what the records
// of events not applied hold. So does a version such an event is based on that is not a
// stamp (BACKUP-85.2), and such an event the domain package cannot apply (BACKUP-87.1).
// Each test edits one stamp of the export file of backup-stored-json-file-app, whose
// stamps are no later than T+180000, picks it with Import Data on a phone whose clock is
// held at the given time, and reads the alert.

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

// The phone that picks the file may record a device identity; its secure store is empty.
jest.mock(
  'expo-secure-store',
  () =>
    jest.requireActual<typeof import('./sharing-app')>('./sharing-app')
      .secureStore,
  { virtual: true },
);

let phone: Phone;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  resetWorld();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
});

afterEach(async () => {
  const wrong = mistakes();
  jest.useRealTimers();
  jest.restoreAllMocks();
  await removePhones();
  await removeWorld();
  expect(wrong).toEqual([]);
});

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const YEAR = 365 * 24 * HOUR;
const LARGEST = Number.MAX_SAFE_INTEGER;
const iso = (ms: number) => new Date(ms).toISOString();

interface Stamp {
  ms: number;
  counter: number;
  device: string;
}

/** What a record, a received result and an event hold, as far as these tests reach in. */
interface StoredRecord {
  units: Record<string, { stamp: Stamp }>;
}
interface Received {
  record: StoredRecord;
  created: Stamp;
}
interface Event {
  stamp: Stamp;
  units: Record<string, { base?: Stamp }>;
}

const stamp = (ms: number, counter = 0): Stamp => ({
  ms,
  counter,
  device: 'phone-a',
});
/** One millisecond past 10 minutes ahead of T, and exactly 10 minutes. */
const PAST = stamp(T + 600_001);
const AT_LIMIT = stamp(T + 600_000);

// The stamps in the file

type Edit = (file: string, to: Stamp) => string;

/** `file` with the latest stamp the phone has seen `to`. */
const latestSeen: Edit = (file, to) => {
  const written = edited(
    file,
    `UPDATE sync_clock SET ms = ${to.ms}, counter = ${to.counter}, device = '${to.device}'`,
  );
  expect(rowsIn(written, 'SELECT ms, counter, device FROM sync_clock')).toEqual(
    [to],
  );
  return written;
};

/** `file` with the JSON text at `at` changed by `change`, which is handed what it holds. */
function inJson<T>(file: string, at: Stored, change: (json: T) => void) {
  rewriteStored(file, at, [], (text) => {
    const json = JSON.parse(text) as T;
    change(json);
    return JSON.stringify(json);
  });
  return file;
}

/** `file` with the stamp of the title unit of Dinner's record `to`. */
const dinnersTitle: Edit = (file, to) =>
  inJson<StoredRecord>(file, DINNERS_RECORD, (record) => {
    expect(record.units.title.stamp).toEqual(stamp(T, 13));
    record.units.title.stamp = to;
  });

/** `file` with the creation stamp beside Dinner's record `to`. */
const dinnersCreation: Edit = (file, to) => {
  rewriteStored(file, DINNERS_CREATION, [], (text) => {
    expect(JSON.parse(text)).toEqual(stamp(T, 13));
    return JSON.stringify(to);
  });
  return file;
};

const BRUNCHS_RECEIVED: Stored = {
  table: 'sync_received',
  column: 'state',
  where:
    "type = 'expense' AND id = (SELECT id FROM expenses WHERE title = 'Brunch')",
};

/** The ID of the extra permanently deleted expense record. */
const DELETED = 'b0000000-0000-4000-8000-0000000000aa';

/** `file` with an extra permanently deleted record, otherwise as Dinner's, whose tombstone's stamp is `to`. */
const tombstone: Edit = (file, to) => {
  const record = JSON.parse(textIn(file, DINNERS_RECORD)) as Record<
    string,
    unknown
  >;
  const deleted = JSON.stringify({ ...record, id: DELETED, deleted: to });
  const written = edited(
    file,
    `INSERT INTO sync_records (groupId, type, id, created, record)
       SELECT groupId, type, '${DELETED}', created, '${deleted.replaceAll("'", "''")}'
         FROM sync_records WHERE ${DINNERS_RECORD.where}`,
  );
  expect(
    rowsIn<{ record: string }>(
      written,
      `SELECT record FROM sync_records WHERE id = '${DELETED}'`,
    ).map(({ record }) => (JSON.parse(record) as { deleted: Stamp }).deleted),
  ).toEqual([to]);
  return written;
};

/** `file` with the stamp of Taylor's event waiting to upload that changed Brunch's amount `to`. */
const unsentStamp: Edit = (file, to) =>
  inJson<Event>(file, UNSENT_EVENT, (event) => {
    expect(event.stamp).toEqual(stamp(T + MINUTE));
    event.stamp = to;
  });

/** Each stamp the scenario "each other stamp it looks at" changes, with where it is. */
const OTHER_STAMPS: [where: string, edit: Edit][] = [
  [
    'the date unit in the received result stored beside Brunch’s record',
    (file, to) =>
      inJson<Received>(file, BRUNCHS_RECEIVED, (state) => {
        expect(state.record.units.date.stamp).toEqual(stamp(T, 14));
        state.record.units.date.stamp = to;
      }),
  ],
  [
    'the creation stamp in that received result',
    (file, to) =>
      inJson<Received>(file, BRUNCHS_RECEIVED, (state) => {
        expect(state.created).toEqual(stamp(T, 14));
        state.created = to;
      }),
  ],
  ['the tombstone of an extra permanently deleted expense record', tombstone],
  ['the event waiting to upload that changed Brunch’s amount', unsentStamp],
  [
    'the version that event’s money unit is based on',
    (file, to) =>
      inJson<Event>(file, UNSENT_EVENT, (event) => {
        expect(event.units.money.base).toEqual(stamp(T, 14));
        event.units.money.base = to;
      }),
  ],
  [
    'the stamp recorded for that event as one of a later write it must follow',
    (file, to) => {
      const written = edited(
        file,
        `UPDATE sync_outbox SET earlierMs = ${to.ms}, earlierCounter = ${to.counter}
          WHERE ${UNSENT_EVENT.where}`,
      );
      expect(
        rowsIn(
          written,
          'SELECT earlierMs, earlierCounter FROM sync_outbox WHERE earlierMs IS NOT NULL',
        ),
      ).toEqual([{ earlierMs: to.ms, earlierCounter: to.counter }]);
      return written;
    },
  ],
  [
    'the own money change recorded for Brunch',
    (file, to) => {
      rewriteStored(file, OWN_STAMP, [], () => JSON.stringify(to));
      return file;
    },
  ],
  [
    'the own money change recorded for the repayment',
    (file, to) => {
      rewriteStored(file, OWN_REPAYMENT_STAMP, [], () => JSON.stringify(to));
      return file;
    },
  ],
  [
    'Dinner’s store stamp',
    (file, to) => {
      const written = edited(
        file,
        `UPDATE expenses SET storeStamp = '${JSON.stringify(to)}' WHERE title = 'Dinner'`,
      );
      expect(
        rowsIn(
          written,
          "SELECT storeStamp FROM expenses WHERE title = 'Dinner'",
        ),
      ).toEqual([{ storeStamp: JSON.stringify(to) }]);
      return written;
    },
  ],
];

// Picking the file

/**
 * Picks `file` on the phone, which has Sam's data and, when `offset` is given, a device
 * identity that records that clock offset; its clock is `clock` and is held there while the
 * file is checked. Resolves with what the phone's database held before.
 */
async function pick(
  file: string,
  { clock = T, offset }: { clock?: number; offset?: number } = {},
) {
  await writeData(phone, { name: 'Sam' }, async (database) => {
    if (offset !== undefined)
      await database.run(
        `INSERT INTO device_identity (singleton, deviceId, registered, clockOffsetMs)
         VALUES (1, 'd4a1b2c3-0e5f-4a6b-9c7d-8e9f0a1b2c3d', 1, ?)`,
        [offset],
      );
  });
  await startOn(phone, { now: iso(clock) });
  // RNTL's waitFor moves the faked clock on; the corrected time stays where the test put it.
  jest.spyOn(Date, 'now').mockReturnValue(clock);
  const before = dataIn(phone.database);
  await chooseFile(file);
  return before;
}

async function expectCannotUse(
  file: string,
  options?: { clock?: number; offset?: number },
) {
  const before = await pick(file, options);
  expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
  await settle();
  expect(alertsShown()).toEqual([CANNOT_USE_FILE]);
  expect(dataIn(phone.database)).toEqual(before);
}

async function expectReplace(
  file: string,
  options?: { clock?: number; offset?: number },
) {
  await pick(file, options);
  expect((await nextAlert(1))[0]).toBe(REPLACE);
}

// The tests

const FIRST_THREE: [where: string, edit: Edit][] = [
  ['the latest stamp the phone has seen', latestSeen],
  ['the stamp of the title unit of Dinner’s record', dinnersTitle],
  ['the creation stamp beside Dinner’s record', dinnersCreation],
];

test('[BACKUP-82.1] the file as Taylor’s phone exported it holds no stamp later than T+180000', async () => {
  const file = await taylorsFile();
  expect(rowsIn(file, 'SELECT ms, counter, device FROM sync_clock')).toEqual([
    stamp(T + 3 * MINUTE),
  ]);

  await expectReplace(file);
});

test.each([...FIRST_THREE, ...OTHER_STAMPS])(
  '[BACKUP-82.1] writes nothing and says the file cannot be used when %s is 600,001 ms ahead of the corrected time',
  async (_where, edit) => {
    await expectCannotUse(edit(await taylorsFile(), PAST));
  },
);

test.each([...FIRST_THREE, ...OTHER_STAMPS])(
  '[BACKUP-82.1] asks to replace when %s is exactly 600,000 ms ahead of the corrected time',
  async (_where, edit) => {
    await expectReplace(edit(await taylorsFile(), AT_LIMIT));
  },
);

test('[BACKUP-82.1] writes nothing and says the file cannot be used when the stamp of an event the API has confirmed and the phone still keeps is 600,001 ms ahead', async () => {
  await expectCannotUse(unsentStamp(withConfirmed(await taylorsFile()), PAST));
});

test('[BACKUP-82.1] writes nothing and says the file cannot be used when, in a read-only copy, the stamp of the title unit of Dinner’s record is 600,001 ms ahead', async () => {
  await expectCannotUse(dinnersTitle(asACopy(await taylorsFile()), PAST));
});

test.each<[string, Edit, Stamp]>([
  [
    'the latest stamp the phone has seen is the largest',
    latestSeen,
    stamp(LARGEST),
  ],
  [
    'the stamp of the title unit of Dinner’s record is a year ahead',
    dinnersTitle,
    stamp(T + YEAR),
  ],
])(
  '[BACKUP-82.1] writes nothing and says the file cannot be used when %s',
  async (_what, edit, to) => {
    await expectCannotUse(edit(await taylorsFile(), to));
  },
);

test.each<[string, Edit, Stamp]>([
  [
    'the latest stamp the phone has seen has the largest counter',
    latestSeen,
    stamp(T, LARGEST),
  ],
  [
    'the stamp of the title unit of Dinner’s record is at 0',
    dinnersTitle,
    stamp(0),
  ],
])('[BACKUP-82.1] asks to replace when %s', async (_what, edit, to) => {
  await expectReplace(edit(await taylorsFile(), to));
});

test.each<[string, Stored]>([
  ['Taylor’s event not applied because of the clock', OWN_NOT_APPLIED],
  ['the event not applied that Casey’s phone uploaded', OTHERS_NOT_APPLIED],
])(
  '[BACKUP-82.1] asks to replace when the stamp in the content in the record of %s is a year ahead',
  async (_what, at) => {
    const file = inJson<Event>(await taylorsFile(), at, (event) => {
      event.stamp = { ...event.stamp, ms: T + YEAR };
    });

    await expectReplace(file);
  },
);

test('[BACKUP-82.1] writes nothing and says the file cannot be used when the latest stamp is 600,001 ms ahead of the corrected time and behind the phone’s clock', async () => {
  await expectCannotUse(latestSeen(await taylorsFile(), PAST), {
    clock: T + HOUR,
    offset: -HOUR,
  });
});

test('[BACKUP-82.1] asks to replace when the latest stamp is exactly 600,000 ms ahead of the corrected time and 70 minutes ahead of the phone’s clock', async () => {
  await expectReplace(latestSeen(await taylorsFile(), AT_LIMIT), {
    clock: T - HOUR,
    offset: HOUR,
  });
});

test('[BACKUP-82.1] writes nothing and says the file cannot be used when the latest stamp is 600,001 ms ahead of the corrected time and the file records a clock offset of an hour', async () => {
  const file = edited(
    latestSeen(await taylorsFile(), PAST),
    `INSERT INTO device_identity (singleton, deviceId, clockOffsetMs)
       VALUES (1, 'd4a1b2c3-0e5f-4a6b-9c7d-8e9f0a1b2c3d', ${HOUR})`,
  );

  await expectCannotUse(file);
});

/** `file` with the creation stamp beside Dinner's record writing its milliseconds twice. */
function creationMsTwice(file: string, first: number, last: number) {
  rewriteStored(file, DINNERS_CREATION, [], (text) => {
    expect(JSON.parse(text)).toEqual(stamp(T, 13));
    return `{"ms":${first},"counter":13,"device":"phone-a","ms":${last}}`;
  });
  return file;
}

test('[BACKUP-82.1] asks to replace when the creation stamp beside Dinner’s record writes its milliseconds first 600,001 ms ahead, then at T', async () => {
  await expectReplace(creationMsTwice(await taylorsFile(), PAST.ms, T));
});

test('[BACKUP-82.1] writes nothing and says the file cannot be used when the creation stamp beside Dinner’s record writes its milliseconds first at T, then 600,001 ms ahead', async () => {
  await expectCannotUse(creationMsTwice(await taylorsFile(), T, PAST.ms));
});

// BACKUP-85.2

/** The version the money unit of the event waiting to upload is based on, as the app wrote it. */
const BRUNCHS_BASE = stamp(T, 14);

/** `file` with the version that money unit is based on `to`. */
function moneyBase(file: string, to: unknown) {
  return inJson<Event>(file, UNSENT_EVENT, (event) => {
    expect(event.units.money.base).toEqual(BRUNCHS_BASE);
    (event.units.money as { base?: unknown }).base = to;
  });
}

test.each<[string, unknown]>([
  ['the text soon', 'soon'],
  ['null', null],
  ['text that holds the JSON of the same stamp', JSON.stringify(BRUNCHS_BASE)],
  [
    'the same stamp with the device ID phone a',
    { ...BRUNCHS_BASE, device: 'phone a' },
  ],
  [
    'the same stamp a year ahead with the device ID phone a',
    { ...BRUNCHS_BASE, ms: T + YEAR, device: 'phone a' },
  ],
  [
    'the same stamp with the milliseconds 9,007,199,254,740,992',
    { ...BRUNCHS_BASE, ms: LARGEST + 1 },
  ],
  ['the same stamp with the counter -1', { ...BRUNCHS_BASE, counter: -1 }],
])(
  '[BACKUP-85.2] writes nothing and says the file cannot be used when the money unit of the event waiting to upload is based on %s',
  async (_what, to) => {
    await expectCannotUse(moneyBase(await taylorsFile(), to));
  },
);

test('[BACKUP-85.2] writes nothing and says the file cannot be used when the money unit of an event the API has confirmed and the phone still keeps is based on the text soon', async () => {
  await expectCannotUse(moneyBase(withConfirmed(await taylorsFile()), 'soon'));
});

test('[BACKUP-85.2] writes nothing and says the file cannot be used when, in a read-only copy, the money unit of the event waiting to upload is based on the text soon', async () => {
  await expectCannotUse(moneyBase(asACopy(await taylorsFile()), 'soon'));
});

/** `file` with that money unit writing the version it is based on twice: `first`, then `last`. */
function baseTwice(file: string, first: unknown, last: unknown) {
  rewriteStored(file, UNSENT_EVENT, [], (text) => {
    const event = JSON.parse(text) as Event;
    expect(event.units.money.base).toEqual(BRUNCHS_BASE);
    (event.units.money as { base?: unknown }).base = 'BASE';
    const written = JSON.stringify(event).replace(
      '"base":"BASE"',
      `"base":${JSON.stringify(first)},"base":${JSON.stringify(last)}`,
    );
    expect(
      (JSON.parse(written) as Event).units.money as { base?: unknown },
    ).toMatchObject({ base: last });
    return written;
  });
  return file;
}

test('[BACKUP-85.2] asks to replace when the money unit of the event waiting to upload writes the version it is based on first as the text soon, then as the version the app wrote', async () => {
  await expectReplace(baseTwice(await taylorsFile(), 'soon', BRUNCHS_BASE));
});

test('[BACKUP-85.2] writes nothing and says the file cannot be used when the money unit of the event waiting to upload writes the version it is based on first as the version the app wrote, then as the text soon', async () => {
  await expectCannotUse(baseTwice(await taylorsFile(), BRUNCHS_BASE, 'soon'));
});

test('[BACKUP-85.2] asks to replace when the money unit of the event waiting to upload is based on no version', async () => {
  const file = inJson<Event>(await taylorsFile(), UNSENT_EVENT, (event) => {
    expect(event.units.money.base).toEqual(BRUNCHS_BASE);
    delete event.units.money.base;
  });

  await expectReplace(file);
});

test('[BACKUP-85.2] asks to replace when, in the content in the record of Taylor’s event not applied, the title unit is based on the text soon', async () => {
  const file = inJson<Event>(await taylorsFile(), OWN_NOT_APPLIED, (event) => {
    expect(event.units.title).toBeDefined();
    (event.units.title as { base?: unknown }).base = 'soon';
  });

  await expectReplace(file);
});

// BACKUP-87.1

/** The event waiting to upload as these tests change it: any key, any value. */
type Loose = Record<string, unknown> & { units: Record<string, unknown> };

/** `file` with the event waiting to upload changed by `change`, which is handed it as the app wrote it. */
function unsent(file: string, change: (event: Loose) => void) {
  return inJson<Event>(file, UNSENT_EVENT, (event) => {
    expect(event.units.money.base).toEqual(BRUNCHS_BASE);
    change(event as unknown as Loose);
  });
}

/** `file` with the units of the event waiting to upload changed to `to`. */
const unitsOf = (file: string, to: unknown) =>
  unsent(file, (event) => {
    event.units = to as Loose['units'];
  });

/** `file` with the money unit of the event waiting to upload changed to `to`. */
const moneyUnit = (file: string, to: unknown) =>
  unsent(file, (event) => {
    event.units.money = to;
  });

/** `file` with `change` handed the value of that money unit, as the app wrote it. */
const moneyValue = (
  file: string,
  change: (money: Record<string, unknown>) => void,
) =>
  unsent(file, (event) => {
    const { value } = event.units.money as {
      value: Record<string, unknown>;
    };
    expect(value).toMatchObject({ amountMinor: 8000, currency: 'USD' });
    change(value);
  });

test.each<[string, (file: string) => string]>([
  ['null', (file) => unitsOf(file, null)],
  ['the number 5', (file) => unitsOf(file, 5)],
  ['the text units', (file) => unitsOf(file, 'units')],
  ['true', (file) => unitsOf(file, true)],
  ['false', (file) => unitsOf(file, false)],
  [
    'a list of the same units, in the same order, the money unit still based on the version the app wrote',
    (file) =>
      unsent(file, (event) => {
        event.units = Object.values(event.units) as unknown as Loose['units'];
      }),
  ],
  ['an empty list', (file) => unitsOf(file, [])],
  ['an empty object', (file) => unitsOf(file, {})],
  [
    'removed, with their key',
    (file) =>
      unsent(file, (event) => {
        delete (event as Partial<Loose>).units;
      }),
  ],
])(
  '[BACKUP-87.1] writes nothing and says the file cannot be used when the units of the event waiting to upload are %s',
  async (_what, change) => {
    await expectCannotUse(change(await taylorsFile()));
  },
);

test.each<[string, (file: string) => string]>([
  ['the money unit is null', (file) => moneyUnit(file, null)],
  ['the money unit is the number 5', (file) => moneyUnit(file, 5)],
  ['the money unit is the text money', (file) => moneyUnit(file, 'money')],
  ['the money unit is an empty list', (file) => moneyUnit(file, [])],
  ['the money unit is {}', (file) => moneyUnit(file, {})],
  [
    'the value of the money unit is the number 5',
    (file) =>
      unsent(file, (event) => {
        (event.units.money as { value: unknown }).value = 5;
      }),
  ],
  [
    'the amount of the money unit is 8,001, its payments and shares still adding up to 8,000',
    (file) =>
      moneyValue(file, (money) => {
        money.amountMinor = 8001;
      }),
  ],
  [
    'the currency of the money unit is XXX',
    (file) =>
      moneyValue(file, (money) => {
        money.currency = 'XXX';
      }),
  ],
  [
    'its units also hold “whether it is archived”, false',
    (file) =>
      unsent(file, (event) => {
        event.units.archived = { value: false };
      }),
  ],
])(
  '[BACKUP-87.1] writes nothing and says the file cannot be used when, in the event waiting to upload, %s',
  async (_what, change) => {
    await expectCannotUse(change(await taylorsFile()));
  },
);

test.each<[string, (event: Loose) => void]>([
  [
    'writes deleted: true and units that are null',
    (event) => {
      event.deleted = true;
      (event as { units: unknown }).units = null;
    },
  ],
  [
    'writes deleted: false and no units',
    (event) => {
      event.deleted = false;
      delete (event as Partial<Loose>).units;
    },
  ],
])(
  '[BACKUP-87.1] writes nothing and says the file cannot be used when the event waiting to upload %s',
  async (_what, change) => {
    await expectCannotUse(unsent(await taylorsFile(), change));
  },
);

test('[BACKUP-87.1] asks to replace when the event waiting to upload writes deleted: true and no units, permanently deleting Brunch', async () => {
  const file = unsent(await taylorsFile(), (event) => {
    event.deleted = true;
    delete (event as Partial<Loose>).units;
  });

  await expectReplace(file);
});

test('[BACKUP-87.1] writes nothing and says the file cannot be used when the event waiting to upload is of format version 2', async () => {
  const file = unsent(await taylorsFile(), (event) => {
    expect(event.version).toBe(1);
    event.version = 2;
  });

  await expectCannotUse(file);
});

test('[BACKUP-87.1] writes nothing and says the file cannot be used when the units of an event the API has confirmed and the phone still keeps are null', async () => {
  await expectCannotUse(unitsOf(withConfirmed(await taylorsFile()), null));
});

test('[BACKUP-87.1] writes nothing and says the file cannot be used when, in a read-only copy, the units of the event waiting to upload are null', async () => {
  await expectCannotUse(unitsOf(asACopy(await taylorsFile()), null));
});

/**
 * `file` with the event waiting to upload writing `key` twice inside `at` of its JSON
 * (`units`, or `money` within them): first `first`, then `last`, each undefined for what the
 * app wrote.
 */
function writtenTwice(
  file: string,
  key: 'units' | 'money',
  first?: unknown,
  last?: unknown,
) {
  rewriteStored(file, UNSENT_EVENT, [], (text) => {
    const event = JSON.parse(text) as Loose;
    expect((event.units.money as { base?: unknown }).base).toEqual(
      BRUNCHS_BASE,
    );
    const holder: Record<string, unknown> =
      key === 'units' ? event : event.units;
    const wrote = JSON.stringify(holder[key]);
    holder[key] = 'TWICE';
    const twice = (value: unknown) =>
      value === undefined ? wrote : JSON.stringify(value);
    const written = JSON.stringify(event).replace(
      `"${key}":"TWICE"`,
      `"${key}":${twice(first)},"${key}":${twice(last)}`,
    );
    const read = JSON.parse(written) as Loose;
    expect(
      JSON.stringify(key === 'units' ? read.units : read.units.money),
    ).toBe(twice(last));
    return written;
  });
  return file;
}

test('[BACKUP-87.1] asks to replace when the event waiting to upload writes its units first as null, then as the units the app wrote', async () => {
  await expectReplace(writtenTwice(await taylorsFile(), 'units', null));
});

test('[BACKUP-87.1] writes nothing and says the file cannot be used when the event waiting to upload writes its units first as the units the app wrote, then as null', async () => {
  await expectCannotUse(
    writtenTwice(await taylorsFile(), 'units', undefined, null),
  );
});

test('[BACKUP-87.1] asks to replace when the event waiting to upload writes its money unit first as null, then as the money unit the app wrote', async () => {
  await expectReplace(writtenTwice(await taylorsFile(), 'money', null));
});

test('[BACKUP-87.1] writes nothing and says the file cannot be used when the event waiting to upload writes its money unit first as the money unit the app wrote, then as null', async () => {
  await expectCannotUse(
    writtenTwice(await taylorsFile(), 'money', undefined, null),
  );
});

test('[BACKUP-87.1] asks to replace when, in the content in the record of Taylor’s event not applied, the units are null', async () => {
  const file = inJson<Event>(await taylorsFile(), OWN_NOT_APPLIED, (event) => {
    expect(event.units.title).toBeDefined();
    (event as { units: unknown }).units = null;
  });

  await expectReplace(file);
});
