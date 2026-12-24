import { within } from '@testing-library/react-native';
import {
  createCategory,
  listCategories,
} from '../../src/categories/repository';
import { listGroups } from '../../src/groups';
import { saveExpense, type Store } from '../../src/ledger/expenses';
import { ensureLocalIdentity } from '../../src/shell/identity';
import { openNodeDatabase } from '../../src/storage/node';
import { formScreen, nameOf } from './ledger-expense-app';
import { page, receipt } from './ledger-scan-app';
import { storeRowValue } from './ledger-store-app';
import type { StandInPage } from './receipt-scanner-stand-in';
import { settle } from './shell-appearance-app';

// The store and the category that a scan brings (LEDGER-660.1 to LEDGER-666.1). The expenses that
// the phone already has are written to its database while the app stands on a tab: New Expense
// reads them as it opens. A store with an address can't be chosen on Android (LEDGER-275.1), and
// so comes to an Android phone from another one.

// Stores, all of them made up

/** A store with only a store name. */
export const named = (name: string): Store => ({
  name,
  address: null,
  latitude: null,
  longitude: null,
});

/** The deli on Quay St, whose address the deli's receipt prints. */
export const QUAY_ST: Store = {
  name: 'Harbour Deli',
  address: '12 Quay St, Northcote VIC 3070, Australia',
  latitude: -37.770112,
  longitude: 144.998271,
  shortAddress: '12 Quay St, Northcote',
};
/** The deli on Mill Rd. */
export const MILL_RD: Store = {
  name: 'Harbour Deli',
  address: '8 Mill Rd, Northcote VIC 3070, Australia',
  latitude: -37.765431,
  longitude: 145.001234,
};

// Receipts, all of them made up

/** The deli's receipt with another store's name on it. */
export const receiptOf = (store: string, address?: string | null) =>
  receipt({ store, address, date: '14/10/2026', total: '10.50' });

/** The deli's receipt, but it prints no address. */
export const NO_ADDRESS = receiptOf('Harbour Deli', null);
/** A receipt with a date and a total, but no store. */
export const NO_STORE_READ: StandInPage = page(
  ['20/10/2026 12:31'],
  ['Pears', '6.00'],
  ['Total', '6.00'],
);

// The expenses on the phone

export interface Seeded {
  store?: Store;
  /** Lunch unless given. */
  title?: string;
  /** The category's name in the expense's space: Food & Dining unless given. */
  category?: string;
  /** The name of the expense's group: a personal expense unless given. */
  group?: string;
}

/** Puts these expenses in the phone's database, one after the other: the last is the latest. */
export async function phoneHas(file: string, ...expenses: Seeded[]) {
  const database = openNodeDatabase(file);
  try {
    const identity = await database.transaction(ensureLocalIdentity);
    const groups = await listGroups(database);
    for (const expense of expenses) {
      const { store, title = 'Lunch', category = 'Food & Dining' } = expense;
      const group = groups.find(({ name }) => name === expense.group);
      if (expense.group !== undefined && group === undefined)
        throw new Error(`No group ${expense.group}`);
      const inSpace = await listCategories(
        database,
        group?.id ?? identity.personalSpaceId,
      );
      const payer = group?.members[0];
      await saveExpense(
        database,
        identity,
        {
          title,
          amountMinor: 1000,
          currency: 'USD',
          date: '2026-10-28',
          categoryId: inSpace.find(({ name }) => name === category)!.id,
          ...(store && { store }),
        },
        undefined,
        group &&
          payer && {
            groupId: group.id,
            payerId: payer.id,
            participants: [payer.id],
          },
      );
    }
  } finally {
    await database.close();
  }
  await settle();
}

/** Gives the group a category that no other space has. */
export async function groupHasCategory(
  file: string,
  group: string,
  name: string,
) {
  const database = openNodeDatabase(file);
  try {
    const { userId } = await database.transaction(ensureLocalIdentity);
    const found = (await listGroups(database)).find(
      (candidate) => candidate.name === group,
    )!;
    await createCategory(database, {
      name,
      color: '#43A047',
      createdByUserId: userId,
      spaceId: found.id,
    });
  } finally {
    await database.close();
  }
  await settle();
}

// The form

/** The addresses shown in the form, all of them in the deli's town: the one below the Store row. */
export const addressesShown = () =>
  within(formScreen())
    .queryAllByText(/VIC 3070/)
    .map(nameOf);

/** What the Store row shows on iOS, and the address below it. */
export const storeShown = () => [storeRowValue(), ...addressesShown()];
