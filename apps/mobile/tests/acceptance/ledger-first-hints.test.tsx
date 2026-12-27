import { Alert } from 'react-native';
import { act } from '@testing-library/react-native';
import { listCategories } from '../../src/categories/repository';
import { listGroups, removeGroupMember } from '../../src/groups';
import type { Seed } from '../../src/shell/e2e-seed';
import type { Database } from '../../src/storage';
import { applySyncEvents, shareGroup } from '../../src/sync';
import {
  chooseOnAddButton,
  holdAddButton,
  liftFromAddButton,
  touchAddButton,
} from './add-button-app';
import {
  close,
  newPhone,
  removePhones,
  resetPhones,
  startOn,
  takePhone,
  writeData,
  type Phone,
} from './backup-app';
import { chooseGroupAction, expectOpen, openGroup } from './group-details-app';
import {
  addExpenseButton,
  expectForm,
  expectFormClosed,
  fillForm,
  formCount,
  openNewExpense,
  press,
  resetPhone,
  setAppLanguage,
} from './ledger-expense-app';
import { storedGroup } from './ledger-group-expense-app';
import { setShortcut } from './ledger-list-period-app';
import { record, rows, wallet } from './ledger-pending-payments-app';
import {
  FILE,
  PHOTO,
  SCAN,
  opened,
  scanButton,
  scanEnds,
} from './ledger-scan-app';
import { expectCards, wait } from './ledger-trash-app';
import {
  hold,
  letAllGo,
  resetScanner,
  userChooses,
} from './receipt-scanner-stand-in';
import {
  FIRST_EXPENSE_HINT,
  FIRST_SCAN_HINT,
  INVITE_HINT,
  PLUS_HINT,
  SCAN_HINT,
  closeHint,
  comesToRest,
  fingerDownOnGroupActions,
  fingerDownOnPlus,
  fingerDownOnScan,
  hints,
  timePasses,
} from './scan-hint-app';
import {
  becomesInactive,
  comesToForeground,
  goesToBackground,
} from './sharing-refresh-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';
import { at, created, relayed } from './sync-app';
import { hasIOS16, resetTips } from './tip-stand-in';

// The hints that say what can be done: to add the first expense, to invite somebody and to scan
// (LEDGER-770.1, GROUPS-225.1, LEDGER-772.1), and that one hint shows at a time (LEDGER-771.1). Those
// that a button can be held are in ledger-scan-hints.test.tsx, Android's own in
// ledger-first-hints-android.test.tsx, and the one after the welcome page in shell-welcome.test.tsx.
//
// Runs on iOS, on phones of backup-app on which no hint has shown, in Taipei on 2026-11-18, in a
// region whose currency is USD.

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('./receipt-scanner-stand-in'),
);

jest.mock('../../src/ui/system-tip', () =>
  jest.requireActual('./tip-stand-in'),
);

/** The database as the app has it: what arrives through it is what the app hears of. */
let mockAppDatabase: Database;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    (mockAppDatabase = await jest
      .requireActual<typeof import('./backup-app')>('./backup-app')
      .openPhoneDatabase()),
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
  resetScanner();
  resetTips();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
});

afterEach(async () => {
  letAllGo();
  await settle();
  jest.restoreAllMocks();
  await removePhones();
});

/** What the phone holds while the app is closed, written on its day; no hint has shown on it. */
async function holds(
  seed: Seed,
  { scans = false }: { scans?: boolean } = {},
  more?: (database: Database) => Promise<void>,
) {
  takePhone(phone);
  await writeData(phone, { ...seed, firstHints: true }, async (database) => {
    if (scans)
      await database.exec('UPDATE local_identity SET scansReceipts = 1');
    await more?.(database);
  });
}

const groupNamed = async (database: Database, name: string) =>
  (await listGroups(database)).find((group) => group.name === name)!;

/** The ID of the group named `name` on the phone, whose app is closed. */
const idOf = async (name: string) =>
  (await storedGroup(phone.database, name)).id;

/** Lunch in Brisbane, which Casey adds on another phone, pays and shares with you, arrives. */
async function addCaseysLunch(database: Database) {
  const { id, members } = await groupNamed(database, 'Brisbane');
  const [you, casey] = members;
  const [category] = await listCategories(database, id);
  const event = created(
    'expense',
    'b0000000-0000-4000-8000-000000000001',
    at(Date.parse('2026-11-18T06:33:00Z')),
    {
      title: 'Lunch',
      date: '2026-11-18',
      note: null,
      category: {
        id: category.id,
        name: category.name,
        color: category.color,
      },
      money: {
        amountMinor: 3000,
        currency: 'USD',
        payments: [{ participant: casey.id, amountMinor: 3000 }],
        shares: [
          { participant: you.id, amountMinor: 1500 },
          { participant: casey.id, amountMinor: 1500 },
        ],
      },
      trashed: false,
    },
  );
  await applySyncEvents(database, id, [relayed(event)]);
}

const BRISBANE = { name: 'Taylor', groups: [{ name: 'Brisbane' }] };
const COFFEE = { title: 'Coffee run', amount: '8.75' };

/** Starts the app on this tab, at rest there. */
async function start(url = '/') {
  const app = await startOn(phone, { url });
  await comesToRest();
  return app;
}

async function show(tab: string) {
  await tapTab(tab);
  await comesToRest();
}

async function openFormAtRest() {
  await openNewExpense();
  await comesToRest();
}

async function closeForm() {
  await press('Cancel');
  await expectFormClosed();
  await timePasses();
}

// To add the first expense

test.each([
  ['en', FIRST_EXPENSE_HINT],
  ['zh-Hant', '點一下 ＋，記第一筆支出。'],
] as const)(
  '[LEDGER-770.1] says how to add the first expense once the Expenses tab is at rest, in %s',
  async (language, hint) => {
    setAppLanguage(language);
    await holds({});
    await startOn(phone, { url: '/' });
    expect(hints()).toEqual([]);
    await comesToRest();
    expect(hints()).toEqual([hint]);
  },
);

test.each([
  ['a personal expense', { expenses: [COFFEE] }],
  ['one in the trash', { expenses: [{ ...COFFEE, trashed: true }] }],
  [
    'one of a group that does not involve you',
    {
      name: 'Taylor',
      groups: [{ name: 'Brisbane', members: ['Casey'] }],
      expenses: [
        {
          title: 'Dinner',
          amount: '30.00',
          group: 'Brisbane',
          paidBy: 'Casey',
          splitBetween: ['Casey'],
        },
      ],
    },
  ],
  ['one of last year', { expenses: [{ ...COFFEE, date: '2025-11-18' }] }],
])(
  '[LEDGER-770.1] shows nothing where the only expense is %s',
  async (_, seed) => {
    await holds(seed);
    await start();
    expect(hints()).toEqual([]);
  },
);

test('[LEDGER-770.1] shows the hint where only a payment is pending', async () => {
  await holds({});
  // An hour and a half before the app starts.
  const arrivedAt = Date.parse('2026-11-18T05:00:00Z');
  record(phone, wallet('Corner Deli', { arrivedAt }));
  await start();
  expect(rows()).toHaveLength(1);
  expect(hints()).toEqual([FIRST_EXPENSE_HINT]);
});

test('[LEDGER-770.1] shows the hint on the Expenses tab only, not on a group’s screen', async () => {
  await holds({
    name: 'Taylor',
    groups: [{ name: 'Brisbane', members: ['Casey'] }],
  });
  await start('/groups');
  await openGroup('Brisbane');
  await comesToRest();
  expect(hints()).toEqual([]);

  await show('Expenses');
  expect(hints()).toEqual([FIRST_EXPENSE_HINT]);
});

// To scan

test.each([
  ['en', FIRST_SCAN_HINT, 'Scan Receipt'],
  ['zh-Hant', '拍下收據，會自動帶入金額和店家。', '掃描收據'],
] as const)(
  '[LEDGER-772.1] says what scanning does on the first New Expense with the scan button, in %s',
  async (language, hint, button) => {
    await holds({ expenses: [COFFEE] });
    const app = await start();
    await openFormAtRest();
    expect(hints()).toEqual([]);
    await close(app);

    await holds({}, { scans: true });
    setAppLanguage(language);
    await startOn(phone, { url: '/expenses/new' });
    expect(hints()).toEqual([]);
    await comesToRest();
    expect(scanButton(button).disabled).toBe(false);
    expect(hints()).toEqual([hint]);
  },
);

test('[LEDGER-772.1] [LEDGER-642.1] leaves the hint to the next New Expense when a scan chosen on + starts on this one', async () => {
  await holds({ expenses: [COFFEE] }, { scans: true });
  await start();
  userChooses(null);
  // The picker stays open for a while.
  const picker = hold('choose');
  await chooseOnAddButton(addExpenseButton(), PHOTO);
  await expectForm('New Expense');
  await comesToRest();
  expect(opened()).toEqual(['photos']);
  expect(hints()).toEqual([]);

  picker();
  await scanEnds();
  await comesToRest();
  expect(hints()).toEqual([]);
  await closeForm();

  await openFormAtRest();
  expect(hints()).toEqual([FIRST_SCAN_HINT]);
});

test('[LEDGER-772.1] says nothing of scanning to somebody who has seen that the button can be held', async () => {
  // As after an update from a version with that hint only.
  await holds({ expenses: [COFFEE] }, { scans: true }, (database) =>
    database.exec('UPDATE local_identity SET scanHintShown = 1'),
  );
  await start();
  await openFormAtRest();
  expect(scanButton().disabled).toBe(false);
  expect(hints()).toEqual([]);
});

// To invite somebody

test.each([
  ['en', INVITE_HINT],
  ['zh-Hant', '想邀請別人一起記，點這裡，再點「成員」。'],
] as const)(
  '[GROUPS-225.1] [LEDGER-672.2] says once where to invite somebody, on the first group with only you, in %s',
  async (language, hint) => {
    await holds({
      name: 'Taylor',
      groups: [{ name: 'Brisbane' }, { name: 'Tokyo' }],
      expenses: [COFFEE],
    });
    let app = await startOn(phone, { url: '/groups' });
    await openGroup('Brisbane');
    expect(hints()).toEqual([]);
    await close(app);

    setAppLanguage(language);
    const id = await idOf('Brisbane');
    app = await start(`/groups/${id}`);
    expect(hints()).toEqual([hint]);
    await close(app);

    await start(`/groups/${await idOf('Tokyo')}`);
    expect(hints()).toEqual([]);
  },
);

test('[GROUPS-225.1] says so in no group with somebody else, no archived one and no shared ledger, and in one that everybody else has left', async () => {
  await holds(
    {
      name: 'Taylor',
      groups: [
        { name: 'Brisbane', members: ['Casey'] },
        { name: 'Tokyo', archived: true },
        { name: 'Osaka' },
      ],
      expenses: [COFFEE],
    },
    {},
    async (database) => {
      const { id } = await groupNamed(database, 'Osaka');
      await shareGroup(database, { groupId: id, device: 'phone-a' });
    },
  );
  for (const name of ['Brisbane', 'Tokyo', 'Osaka']) {
    const app = await start(`/groups/${await idOf(name)}`);
    await expectOpen(name);
    expect({ name, hints: hints() }).toEqual({ name, hints: [] });
    await close(app);
  }

  await holds({}, {}, async (database) => {
    const { id, members } = await groupNamed(database, 'Brisbane');
    const casey = members.find(({ name }) => name === 'Casey')!;
    await removeGroupMember(database, id, casey.id);
  });
  await start(`/groups/${await idOf('Brisbane')}`);
  expect(hints()).toEqual([INVITE_HINT]);
});

// One at a time

test('[LEDGER-771.1] shows the hint to add an expense first, and that + can be held only when the Expenses tab is opened again', async () => {
  await holds({}, { scans: true });
  await start();
  expect(hints()).toEqual([FIRST_EXPENSE_HINT]);
  await closeHint();
  await wait(60_000);
  await settle();
  expect(hints()).toEqual([]);

  await goesToBackground();
  await comesToForeground();
  await timePasses();
  await becomesInactive();
  await comesToForeground();
  await timePasses();
  expect(hints()).toEqual([]);

  await show('Settings');
  await show('Expenses');
  expect(hints()).toEqual([PLUS_HINT]);
});

test('[LEDGER-771.1] [LEDGER-676.2] [LEDGER-673.2] [LEDGER-11.1] shows that + can be held once the first expense was added with the first tap on it', async () => {
  await holds({}, { scans: true });
  await start();
  expect(hints()).toEqual([FIRST_EXPENSE_HINT]);
  const button = addExpenseButton();
  await fingerDownOnPlus(button);
  expect(hints()).toEqual([]);
  await touchAddButton(button);
  await liftFromAddButton(button);
  await expectForm('New Expense');
  expect(formCount()).toBe(1);
  await comesToRest();
  expect(hints()).toEqual([FIRST_SCAN_HINT]);

  await fillForm({ amount: '8.75', title: 'Coffee run' });
  await press('Add');
  await expectFormClosed();
  await timePasses();
  await expectCards(['Coffee run']);
  expect(hints()).toEqual([PLUS_HINT]);
});

test('[LEDGER-771.1] shows where to invite somebody first, and that + can be held when the group comes in front again', async () => {
  await holds({ ...BRISBANE, expenses: [COFFEE] });
  await start('/groups');
  await openGroup('Brisbane');
  await comesToRest();
  expect(hints()).toEqual([INVITE_HINT]);
  await closeHint();

  await tapTab('Settings');
  await setShortcut('Scan Receipts', true);
  await show('Groups');
  expect(hints()).toEqual([PLUS_HINT]);
  await show('Expenses');
  expect(hints()).toEqual([]);
});

test('[LEDGER-771.1] shows what scanning does first, and that the button can be held on the next New Expense', async () => {
  await holds({ expenses: [COFFEE] }, { scans: true });
  await start();
  await openFormAtRest();
  expect(hints()).toEqual([FIRST_SCAN_HINT]);
  await closeHint();
  await wait(60_000);
  await settle();
  expect(hints()).toEqual([]);
  await closeForm();

  await openFormAtRest();
  expect(hints()).toEqual([SCAN_HINT]);
});

// Once, and what ends it

test('[LEDGER-672.2] shows none of the three again after the app was closed while it showed', async () => {
  await holds(BRISBANE, { scans: true });
  let app = await start();
  expect(hints()).toEqual([FIRST_EXPENSE_HINT]);
  await close(app);

  app = await start('/groups');
  await openGroup('Brisbane');
  await comesToRest();
  expect(hints()).toEqual([INVITE_HINT]);
  await close(app);

  app = await start('/expenses/new');
  expect(hints()).toEqual([FIRST_SCAN_HINT]);
  await close(app);

  await start();
  expect(hints()).toEqual([PLUS_HINT]);
  await openFormAtRest();
  expect(hints()).toEqual([SCAN_HINT]);
  await closeForm();
  await show('Groups');
  await openGroup('Brisbane');
  await comesToRest();
  expect(hints()).toEqual([]);
});

test('[LEDGER-673.2] ends the hint to add the first expense when one arrives from another phone', async () => {
  await holds(
    { name: 'Taylor', groups: [{ name: 'Brisbane', members: ['Casey'] }] },
    {},
    async (database) => {
      const { id } = await groupNamed(database, 'Brisbane');
      await shareGroup(database, { groupId: id, device: 'phone-a' });
    },
  );
  await start();
  expect(hints()).toEqual([FIRST_EXPENSE_HINT]);

  await act(() => addCaseysLunch(mockAppDatabase));
  await settle();
  await expectCards(['Lunch']);
  expect(hints()).toEqual([]);

  await show('Settings');
  await show('Expenses');
  expect(hints()).toEqual([]);
});

test('[LEDGER-676.2] [LEDGER-673.2] [GROUPS-22.4] opens the menu of Group actions with the first tap on it beside its hint', async () => {
  await holds({ ...BRISBANE, expenses: [COFFEE] });
  await start('/groups');
  await openGroup('Brisbane');
  await comesToRest();
  expect(hints()).toEqual([INVITE_HINT]);

  await fingerDownOnGroupActions('Brisbane');
  expect(hints()).toEqual([]);
  await chooseGroupAction('Brisbane', 'Members');
  await expectOpen('Members');
  expect(hints()).toEqual([]);
});

test('[LEDGER-676.2] [LEDGER-673.2] [LEDGER-641.1] [LEDGER-576.1] holds + and taps the scan button beside the new hints as without one', async () => {
  await holds({}, { scans: true });
  await start();
  expect(hints()).toEqual([FIRST_EXPENSE_HINT]);
  const button = addExpenseButton();
  await fingerDownOnPlus(button);
  expect(await holdAddButton(button)).toEqual([SCAN, PHOTO, FILE]);
  expect(hints()).toEqual([]);

  await openFormAtRest();
  expect(hints()).toEqual([FIRST_SCAN_HINT]);
  userChooses(null);
  await fingerDownOnScan();
  await scanButton().tap();
  expect(hints()).toEqual([]);
  expect(opened()).toEqual(['camera']);
  await scanEnds();
});

test('[LEDGER-677.2] shows none of the three on iOS 16, and each once the iPhone has iOS 17', async () => {
  await holds(BRISBANE, { scans: true });
  const seen: string[][] = [];
  for (const is16 of [true, false]) {
    hasIOS16(is16);
    const app = await start();
    seen.push(hints());
    await show('Groups');
    await openGroup('Brisbane');
    await comesToRest();
    seen.push(hints());
    await close(app);
    const form = await start('/expenses/new');
    seen.push(hints());
    await close(form);
  }
  expect(seen).toEqual([
    [],
    [],
    [],
    [FIRST_EXPENSE_HINT],
    [INVITE_HINT],
    [FIRST_SCAN_HINT],
  ]);
});
