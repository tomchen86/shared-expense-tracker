import { listExpenses } from '../../src/ledger';
import { readLocalHintsShown } from '../../src/shell/identity';
import { openNodeDatabase } from '../../src/storage/node';
import {
  fromBeforeScanHints,
  newPhone,
  removePhones,
  resetPhones,
  upgraded,
  writeData,
} from '../acceptance/backup-app';

// What the acceptance tests leave open of the marks that say which hints have shown: the older file that
// they import has no five expenses, which the hint of the total asks for.

beforeEach(resetPhones);
afterEach(removePhones);

/** What `file` says of its expenses and its hints. */
async function read(file: string) {
  const database = openNodeDatabase(file);
  try {
    return {
      expenses: (await listExpenses(database)).length,
      shown: await readLocalHintsShown(database),
    };
  } finally {
    await database.close();
  }
}

test('data from before the hints has shown none of them, whatever expenses it holds', async () => {
  const phone = newPhone();
  await writeData(phone, {
    expenses: Array.from({ length: 5 }, () => ({
      title: 'Coffee run',
      amount: '8.75',
    })),
  });
  const shown = {
    firstExpense: true,
    firstScan: true,
    invite: true,
    insights: true,
    add: false,
    scan: false,
  };
  expect(await read(phone.database)).toEqual({ expenses: 5, shown });

  const older = await upgraded(await fromBeforeScanHints(phone.database));
  expect(await read(older)).toEqual({
    expenses: 5,
    shown: {
      firstExpense: false,
      firstScan: false,
      invite: false,
      insights: false,
      add: false,
      scan: false,
    },
  });
});
