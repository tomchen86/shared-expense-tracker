import { Alert } from 'react-native';
import { newPhone, removePhones, resetPhones, type Phone } from './backup-app';
import { rewriteStored, type Stored } from './backup-stored-json-app';
import {
  OTHERS_NOT_APPLIED,
  OWN_NOT_APPLIED,
  UNSENT_EVENT,
  asACopy,
  expectCannotUse,
  expectReplace,
  taylorsFile,
  textIn,
  withConfirmed,
} from './backup-stored-json-file-app';
import { resetPhone } from './ledger-expense-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
} from './shell-appearance-app';

// An event this phone uploads, waiting or confirmed and still kept, is no more than 65,495
// bytes as the phone sends it, counted with room for its stamps, or the file is not
// imported (BACKUP-62.2): its plaintext is what its content holds written as JSON
// (SYNC-67.1), which an altered file can store another way, and an event of more than
// 65,536 bytes encrypted, 41 bytes more than its plaintext, is one the API refuses with its
// whole upload. The room is SYNC-27.3's: the digits the milliseconds and the counter of the
// event's stamp and of each version a unit is based on lack to 16 each, so that a longer
// stamp put in later still fits. Each test edits the content of one event of the export
// file of backup-stored-json-file-app, reads the sizes back from the file, picks the file
// with Import Data, and reads the alert.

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

/** The most bytes the plaintext of an event may have: 65,536 less the 41 that encryption adds. */
const MOST = 65_495;

/**
 * The room of the event waiting to upload that changed Brunch's amount, as the app wrote
 * it: its stamp `T+60000/0/phone-a` lacks 3 and 15 digits, and the version its money is
 * based on, `T/14/phone-a`, 3 and 14.
 */
const ROOM = 35;
/** So the most bytes that content may have as the phone sends it. */
const FITS_AS_SENT = MOST - ROOM;

interface Stamp {
  ms: number;
  counter: number;
  device: string;
}

interface Event {
  stamp: Stamp;
  units: Record<string, { value: unknown; base?: unknown }>;
}

const isInteger = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) >= 0;

/** The digits a stamp's two numbers lack to 16 each; nothing for a value that is no stamp. */
function roomOf(stamp: unknown): number {
  if (typeof stamp !== 'object' || stamp === null) return 0;
  const { ms, counter } = stamp as Record<string, unknown>;
  if (!isInteger(ms) || !isInteger(counter)) return 0;
  return 16 - String(ms).length + (16 - String(counter).length);
}

/** The room of the event `text` holds: its stamp's, and each version's a unit is based on. */
function eventRoom(text: string): number {
  const event = JSON.parse(text) as Event;
  return Object.values(event.units).reduce(
    (room, unit) => room + roomOf(unit.base),
    roomOf(event.stamp),
  );
}

/** The bytes of `text` in UTF-8. */
const bytesOf = (text: string) => Buffer.byteLength(text, 'utf8');
/** What the phone sends of content stored as `text`: what it holds, written as JSON. */
const sentOf = (text: string) => JSON.stringify(JSON.parse(text));

/**
 * The event of `content` with its units also changing the note, to `letter` repeated, and
 * based on the version its note is based on in `content`, if any, and
 * one `a` after it where a whole `letter` would be too much, so that the event written as
 * JSON is `size` bytes.
 */
function withNote(content: string, size: number, letter = 'a'): string {
  const event = JSON.parse(content) as Event;
  const noted = (note: string) =>
    JSON.stringify({
      ...event,
      units: { ...event.units, note: { ...event.units.note, value: note } },
    });
  const left = size - bytesOf(noted(''));
  expect(left).toBeGreaterThan(0);
  const letters = Math.floor(left / bytesOf(letter));
  const written = noted(
    letter.repeat(letters) + 'a'.repeat(left - letters * bytesOf(letter)),
  );
  expect(bytesOf(written)).toBe(size);
  expect(sentOf(written)).toBe(written);
  return written;
}

/** The event of `content` with the milliseconds of its stamp 1,000,000,000,000. */
const in2001 = (content: string) => {
  const event = JSON.parse(content) as Event;
  return JSON.stringify({ ...event, stamp: { ...event.stamp, ms: 1e12 } });
};
/** That content with those milliseconds written 1e12, 9 bytes shorter. */
const withExponent = (content: string) => {
  expect(content).toContain('"stamp":{"ms":1000000000000,');
  return content.replace('"stamp":{"ms":1000000000000,', '"stamp":{"ms":1e12,');
};

/**
 * Writes the content as `write` makes it of what the app wrote, and expects the file to
 * hold `stored` bytes that the phone sends as `sent` bytes.
 */
function writeContent(
  file: string,
  at: Stored,
  write: (content: string) => string,
  { stored, sent }: { stored: number; sent: number },
) {
  const before = textIn(file, at);
  // Far from the limit as the app wrote it.
  expect(bytesOf(before)).toBeLessThan(1000);
  expect(sentOf(before)).toBe(before);
  if (at === UNSENT_EVENT) expect(eventRoom(before)).toBe(ROOM);
  const written = rewriteStored(file, at, [], write);
  expect({
    stored: bytesOf(written),
    sent: bytesOf(sentOf(written)),
  }).toEqual({ stored, sent });
  return written;
}

type Case = [
  what: string,
  write: (content: string) => string,
  sizes: { stored: number; sent: number },
];

const TOO_LARGE: Case[] = [
  [
    'is 65,461 bytes as the file stores it and as the phone sends it, 65,496 with its 35 bytes of room',
    (content) => withNote(content, FITS_AS_SENT + 1),
    { stored: FITS_AS_SENT + 1, sent: FITS_AS_SENT + 1 },
  ],
  [
    'is 65,460 bytes as the file stores it, with the milliseconds of its stamp written 1e12, and 65,469 bytes as the phone sends it',
    (content) => withExponent(withNote(in2001(content), FITS_AS_SENT + 9)),
    { stored: FITS_AS_SENT, sent: FITS_AS_SENT + 9 },
  ],
];

const FITS: Case[] = [
  [
    'is 65,460 bytes as the file stores it and as the phone sends it, 65,495 with its 35 bytes of room',
    (content) => withNote(content, FITS_AS_SENT),
    { stored: FITS_AS_SENT, sent: FITS_AS_SENT },
  ],
  [
    'is 65,451 bytes as the file stores it, with the milliseconds of its stamp written 1e12, and 65,460 bytes as the phone sends it',
    (content) => withExponent(withNote(in2001(content), FITS_AS_SENT)),
    { stored: FITS_AS_SENT - 9, sent: FITS_AS_SENT },
  ],
];

test.each(TOO_LARGE)(
  '[BACKUP-62.2] writes nothing and says the file cannot be used when the content of an event waiting to upload %s',
  async (_what, write, sizes) => {
    const file = await taylorsFile();
    writeContent(file, UNSENT_EVENT, write, sizes);

    await expectCannotUse(phone, file);
  },
);

test.each(FITS)(
  '[BACKUP-62.2] asks to replace when the content of an event waiting to upload %s',
  async (_what, write, sizes) => {
    const file = await taylorsFile();
    writeContent(file, UNSENT_EVENT, write, sizes);

    await expectReplace(phone, file);
  },
);

test('[BACKUP-62.2] asks to replace when the content of an event waiting to upload is 65,460 bytes as the phone sends it and is stored over several lines, as more than 65,495 bytes', async () => {
  const file = await taylorsFile();
  let stored = 0;
  const written = rewriteStored(file, UNSENT_EVENT, [], (content) => {
    const indented = JSON.stringify(
      JSON.parse(withNote(content, FITS_AS_SENT)),
      null,
      2,
    );
    stored = bytesOf(indented);
    return indented;
  });
  expect(bytesOf(written)).toBe(stored);
  expect(stored).toBeGreaterThan(MOST);
  expect(bytesOf(sentOf(written))).toBe(FITS_AS_SENT);

  await expectReplace(phone, file);
});

test('[BACKUP-62.2] asks to replace when the content of an event waiting to upload writes its units twice, first with a note of 70,000 letters and then as the app wrote them', async () => {
  const file = await taylorsFile();
  const before = textIn(file, UNSENT_EVENT);
  const written = rewriteStored(file, UNSENT_EVENT, [], (content) => {
    const { units } = JSON.parse(content) as Event;
    const first = { ...units, note: { value: 'a'.repeat(70_000) } };
    return content.replace('{', `{"units":${JSON.stringify(first)},`);
  });
  expect(bytesOf(written)).toBeGreaterThan(70_000);
  // JSON.parse reads the last units, and those are what the phone sends: what the app
  // wrote, in as many bytes, with the units where the content first writes them.
  expect(JSON.parse(written)).toEqual(JSON.parse(before));
  expect(bytesOf(sentOf(written))).toBe(bytesOf(before));
  expect(bytesOf(before)).toBeLessThan(1000);

  await expectReplace(phone, file);
});

test('[BACKUP-62.2] writes nothing and says the file cannot be used when the content of an event waiting to upload is 65,461 bytes as the phone sends it and fewer than 34,000 characters', async () => {
  const file = await taylorsFile();
  const written = writeContent(
    file,
    UNSENT_EVENT,
    (content) => withNote(content, FITS_AS_SENT + 1, 'é'),
    { stored: FITS_AS_SENT + 1, sent: FITS_AS_SENT + 1 },
  );
  expect(sentOf(written).length).toBeLessThan(34_000);
  expect(written).toContain('ééé');

  await expectCannotUse(phone, file);
});

test('[BACKUP-62.2] asks to replace when the content of an event waiting to upload is 65,460 bytes as the phone sends it and fewer than 34,000 characters', async () => {
  const file = await taylorsFile();
  const written = writeContent(
    file,
    UNSENT_EVENT,
    (content) => withNote(content, FITS_AS_SENT, 'é'),
    { stored: FITS_AS_SENT, sent: FITS_AS_SENT },
  );
  expect(sentOf(written).length).toBeLessThan(34_000);

  await expectReplace(phone, file);
});

test('[BACKUP-62.2] writes nothing and says the file cannot be used when the content of an event the API has confirmed and the phone still keeps is 65,461 bytes as the phone sends it', async () => {
  const file = withConfirmed(await taylorsFile());
  writeContent(
    file,
    UNSENT_EVENT,
    (content) => withNote(content, FITS_AS_SENT + 1),
    { stored: FITS_AS_SENT + 1, sent: FITS_AS_SENT + 1 },
  );

  await expectCannotUse(phone, file);
});

test('[BACKUP-62.2] asks to replace when the content of an event the API has confirmed and the phone still keeps is 65,460 bytes as the phone sends it', async () => {
  const file = withConfirmed(await taylorsFile());
  writeContent(
    file,
    UNSENT_EVENT,
    (content) => withNote(content, FITS_AS_SENT),
    {
      stored: FITS_AS_SENT,
      sent: FITS_AS_SENT,
    },
  );

  await expectReplace(phone, file);
});

test('[BACKUP-62.2] writes nothing and says the file cannot be used when, in a read-only copy, the content of an event waiting to upload is 65,461 bytes as the phone sends it', async () => {
  const file = asACopy(await taylorsFile());
  writeContent(
    file,
    UNSENT_EVENT,
    (content) => withNote(content, FITS_AS_SENT + 1),
    { stored: FITS_AS_SENT + 1, sent: FITS_AS_SENT + 1 },
  );

  await expectCannotUse(phone, file);
});

test.each<[string, Stored]>([
  ["this phone's event not applied", OWN_NOT_APPLIED],
  ["another phone's event not applied", OTHERS_NOT_APPLIED],
])(
  '[BACKUP-62.2] asks to replace when the content in the record of %s is 65,496 bytes written as JSON',
  async (_what, at) => {
    const file = await taylorsFile();
    writeContent(file, at, (content) => withNote(content, MOST + 1), {
      stored: MOST + 1,
      sent: MOST + 1,
    });

    await expectReplace(phone, file);
  },
);

/** The event of `content` with `change` made to it, before its note is written. */
const changedEvent = (content: string, change: (event: Event) => void) => {
  const event = JSON.parse(content) as Event;
  change(event);
  return JSON.stringify(event);
};

/** The counter of its stamp 9,007,199,254,740,991, which has 16 digits and no room. */
const longestCounter = (content: string) =>
  changedEvent(content, (event) => {
    event.stamp.counter = Number.MAX_SAFE_INTEGER;
  });
/** Its note based on the version its money is based on: room for that version twice. */
const sameVersionTwice = (content: string) =>
  changedEvent(content, (event) => {
    event.units.note = { value: '', base: event.units.money.base };
  });

test.each<[string, (content: string) => string, number]>([
  [
    'with the counter of its stamp 9,007,199,254,740,991, 3 and 17 bytes of room, is 65,475 bytes',
    longestCounter,
    65_475,
  ],
  [
    'with its note based on the version its money is based on, 18, 17 and 17 bytes of room, is 65,443 bytes',
    sameVersionTwice,
    65_443,
  ],
])(
  '[BACKUP-62.2] asks to replace when the content of an event waiting to upload, %s as the phone sends it',
  async (_what, change, size) => {
    const file = await taylorsFile();
    const written = writeContent(
      file,
      UNSENT_EVENT,
      (content) => withNote(change(content), size),
      { stored: size, sent: size },
    );
    expect(bytesOf(written) + eventRoom(written)).toBe(MOST);

    await expectReplace(phone, file);
  },
);

test.each<[string, (content: string) => string, number]>([
  [
    'with the counter of its stamp 9,007,199,254,740,991, 3 and 17 bytes of room, is 65,476 bytes',
    longestCounter,
    65_476,
  ],
  [
    'with its note based on the version its money is based on, 18, 17 and 17 bytes of room, is 65,444 bytes',
    sameVersionTwice,
    65_444,
  ],
])(
  '[BACKUP-62.2] writes nothing and says the file cannot be used when the content of an event waiting to upload, %s as the phone sends it',
  async (_what, change, size) => {
    const file = await taylorsFile();
    const written = writeContent(
      file,
      UNSENT_EVENT,
      (content) => withNote(change(content), size),
      { stored: size, sent: size },
    );
    expect(bytesOf(written) + eventRoom(written)).toBe(MOST + 1);

    await expectCannotUse(phone, file);
  },
);
