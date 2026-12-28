import { StyleSheet } from 'react-native';
import { act, screen, within } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { HeaderActions } from '../../src/ui/header-actions.android';
import { applySeed, type Seed } from '../../src/shell/e2e-seed';
import { ensureLocalIdentity } from '../../src/shell/identity';
import type { Database } from '../../src/storage';
import {
  dismissListDialog,
  listDialog,
} from '../acceptance/android-dialog-app';
import {
  newPhone,
  removePhones,
  resetPhones,
  startOn,
  takePhone,
  writeData,
  type Phone,
} from '../acceptance/backup-app';
import {
  GROUP_ACTIONS,
  barTitled,
  openGroup,
} from '../acceptance/group-details-app';
import { resetPhone } from '../acceptance/ledger-expense-app';
import {
  allowReads,
  cards,
  expensesRoot,
  phoneDatabaseWithReads,
} from '../acceptance/ledger-expense-list-app';
import { pickPeriod } from '../acceptance/ledger-list-period-app';
import { letAllGo, resetScanner } from '../acceptance/receipt-scanner-stand-in';
import {
  INSIGHTS_HINT,
  INVITE_HINT,
  comesToRest,
  hints,
  timePasses,
} from '../acceptance/scan-hint-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from '../acceptance/shell-appearance-app';
import { nativeViews } from '../acceptance/shell-tabs-app';

// What the acceptance tests of the hints that say what can be done leave open on Android: where the
// tooltip at "Group actions" stands, which decides whether a narrow screen has room for it, and that no
// hint is used up under a dialog, which is no route. On phones on which no hint has shown, on 2026-11-18.

/** The database as the app has it: the app hears of what is written through it. */
let mockAppDatabase: Database;
let mockOpen: () => Database;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () => (mockAppDatabase = mockOpen()),
}));

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('../acceptance/receipt-scanner-stand-in'),
);

// Not virtual, as in the expense form's acceptance tests.
jest.mock('expo-localization', () => {
  const phone = () =>
    jest.requireActual<typeof import('../acceptance/ledger-expense-app')>(
      '../acceptance/ledger-expense-app',
    );
  return {
    ...jest.requireActual<object>('expo-localization'),
    getLocales: () => phone().phoneLocales(),
    getCalendars: () => phone().phoneCalendars(),
    useLocales: () => phone().phoneLocales(),
    useCalendars: () => phone().phoneCalendars(),
  };
});

// The symbol font is not there to draw the icons with.
jest.mock('expo-symbols', () => ({
  ...jest.requireActual('expo-symbols'),
  unstable_getMaterialSymbolSourceAsync: async (symbol: string) => ({
    uri: `material-symbol:${symbol}`,
  }),
}));

let phone: Phone;

beforeEach(() => {
  jest.clearAllMocks();
  resetPhones();
  resetPhone();
  resetScanner();
  allowReads();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
  mockOpen = () => phoneDatabaseWithReads(phone.database);
});

afterEach(async () => {
  letAllGo();
  await settle();
  jest.restoreAllMocks();
  await removePhones();
});

const spent = (count: number): NonNullable<Seed['expenses']> =>
  Array.from({ length: count }, () => ({
    title: 'Groceries',
    amount: '10.00',
  }));
const BRISBANE: Seed = { name: 'Taylor', groups: [{ name: 'Brisbane' }] };

async function start(seed: Seed, url = '/') {
  takePhone(phone);
  await writeData(phone, { ...seed, firstHints: true });
  await startOn(phone, { url });
}

/** The right edge of the place of the one tooltip in the bar, against that of the row it lies in. */
function rightOfThePlace(bar: string) {
  const tooltips = nativeViews(/ExpoUI/, barTitled(bar)).filter(
    ({ props }) => 'tooltipShown' in props,
  );
  expect(tooltips).toHaveLength(1);
  let cover = tooltips[0];
  while (cover.props.pointerEvents !== 'none') cover = cover.parent!;
  const buttons = within(cover.parent!).getAllByRole('button');
  expect(buttons.at(-1)!.props.accessibilityLabel).toMatch(GROUP_ACTIONS);
  return StyleSheet.flatten(cover.props.style).right;
}

// The button of the search is 48 dp wide. Without it in the tooltip's place, 320 dp would run off a screen
// of 360 dp; and where a bar has none, the place would itself run off the screen.
test('the place of the hint at Group actions reaches over the button of the search', async () => {
  await start(BRISBANE, '/groups');
  await openGroup('Brisbane');
  await comesToRest();
  expect(hints()).toEqual([INVITE_HINT]);
  expect(rightOfThePlace('Brisbane')).toBe(-48);
});

test('the place of a hint at a menu ends with the row where the bar has no search', async () => {
  const hint = { text: 'Open me.', shows: true, onShow() {}, onEnd() {} };
  const menu = { label: 'Group actions', actions: [], hint };
  await renderRouter({
    _layout: () => <Stack screenOptions={{ title: 'Trip' }} />,
    index: () => <HeaderActions menu={menu} />,
  });
  await settle();
  expect(hints()).toEqual(['Open me.']);
  expect(rightOfThePlace('Trip')).toBe(0);
});

test('the hint at Group actions waits while the menu of that button is open', async () => {
  await start(BRISBANE, '/groups');
  await openGroup('Brisbane');
  const button = within(barTitled('Brisbane')!).getByRole('button', {
    name: GROUP_ACTIONS,
  });
  await act(async () => button.props.onClick?.());
  expect(listDialog()).toBeDefined();
  await comesToRest();
  expect(hints()).toEqual([]);

  await dismissListDialog();
  await timePasses();
  expect(hints()).toEqual([INVITE_HINT]);
});

test('the hint of the total waits while Select Month is open', async () => {
  await start({ expenses: spent(4) });
  await comesToRest();
  await pickPeriod(expensesRoot(), 'Select Month…');
  // The fifth comes from another phone.
  await act(async () => {
    const identity = await mockAppDatabase.transaction(ensureLocalIdentity);
    await applySeed(mockAppDatabase, identity, {
      expenses: spent(1),
      firstHints: true,
    });
  });
  await timePasses();
  expect(cards()).toHaveLength(5);
  expect(hints()).toEqual([]);

  await act(async () =>
    screen.getByRole('button', { name: 'Close Select Month' }).props.onClick(),
  );
  await timePasses();
  expect(hints()).toEqual([INSIGHTS_HINT]);
});
