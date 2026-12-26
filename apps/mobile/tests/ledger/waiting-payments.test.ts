import {
  listRecordedPayments,
  subscribeToRecordedPayments,
} from '../../src/ledger';
import { recordedPaymentMigration } from '../../src/ledger/migrations';
import {
  storeWaitingPayments,
  watchWaitingPayments,
} from '../../src/ledger/waiting-payments';
import { runMigrations, type Database } from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';
import { holdUntilLoaded } from '../../src/sync/replacements';
import {
  actionRecords,
  hold,
  leaveFile,
  resetNotifications,
  stillWaiting,
  writeRecord,
} from '../acceptance/payment-notifications-app';
import { comesToForeground } from '../acceptance/sharing-refresh-app';

// How waiting payments are stored, beyond the acceptance tests: "Replace" is tapped just as a
// round deletes its files, where no screen can stop the app; a stored payment has changed, or
// the watch ends while the app runs, which nothing does yet; and what a round leaves alone or
// takes for no value.

jest.mock(
  '../../src/ledger/recorded-notifications',
  () =>
    jest.requireActual<
      typeof import('../acceptance/payment-notifications-app')
    >('../acceptance/payment-notifications-app').notificationFiles,
);

let database: Database;

beforeEach(async () => {
  resetNotifications();
  database = openNodeDatabase(':memory:');
  await runMigrations(database, [recordedPaymentMigration]);
});

afterEach(() => database.close());

const bodies = async () =>
  (await listRecordedPayments(database)).map(({ body }) => body);

/** The data is replaced by one without a payment, and what waits is stored after that. */
async function theDataIsReplaced(letGo: () => void) {
  await database.run('DELETE FROM recorded_payments');
  letGo();
  await storeWaitingPayments(database);
}

test('keeps the files of payments that it had just stored when Replace is tapped', async () => {
  writeRecord({ body: '$4.50' });
  let letGo = () => undefined as void;
  // Told once the payment is stored, and before its file is deleted.
  const stopListening = subscribeToRecordedPayments(database, () => {
    letGo = holdUntilLoaded(database);
  });

  await storeWaitingPayments(database);
  stopListening();

  expect(await bodies()).toEqual(['$4.50']);
  expect(Object.keys(stillWaiting())).toHaveLength(1);
  await theDataIsReplaced(letGo);
  expect(await bodies()).toEqual(['$4.50']);
  expect(stillWaiting()).toEqual({});
});

test('deletes no more files once Replace is tapped', async () => {
  writeRecord({ body: '$4.50' });
  writeRecord({ body: '$12.00' });
  const goOn = hold('deleting');
  const told = new Promise<void>((resolve) =>
    subscribeToRecordedPayments(database, resolve),
  );

  const round = storeWaitingPayments(database);
  await told;
  // The first deletion is under way.
  const letGo = holdUntilLoaded(database);
  await goOn();
  await round;

  expect(Object.keys(stillWaiting())).toHaveLength(1);
  await theDataIsReplaced(letGo);
  expect(await bodies()).toHaveLength(1);
  expect(stillWaiting()).toEqual({});
});

test('leaves a payment that is there as it is when it finds its file again', async () => {
  const { id } = writeRecord({ title: 'Bean Bar', body: '$4.50' });
  await storeWaitingPayments(database);
  writeRecord({ title: 'Another text', body: '$4.50' }, { id });

  await storeWaitingPayments(database);

  expect(
    (await listRecordedPayments(database)).map(({ title }) => title),
  ).toEqual(['Bean Bar']);
  expect(stillWaiting()).toEqual({});
});

test('tells nobody of a round that finds no payment', async () => {
  const told = jest.fn();
  subscribeToRecordedPayments(database, told);

  await storeWaitingPayments(database);
  writeRecord({ title: 'Example Bank', body: 'Your code is 482915' });
  await storeWaitingPayments(database);

  expect(told).not.toHaveBeenCalled();
  expect(stillWaiting()).toEqual({});
});

test('leaves a file that lacks one of the texts, and stores the others', async () => {
  const { subtitle, ...lacking } = writeRecord({ body: '$12.00' });
  expect(subtitle).toBeNull();
  const file = `${lacking.id}.json`;
  leaveFile(file, JSON.stringify(lacking));
  writeRecord({ body: '$4.50' });

  await storeWaitingPayments(database);

  expect(await bodies()).toEqual(['$4.50']);
  expect(Object.keys(stillWaiting())).toEqual([file]);
});

test.each([
  ['three characters that are no letters alone', { regionCurrency: 'AU$' }],
  ['a list with a code', { regionCurrency: ['AUD'] }],
  ['a moment just after the last date', { arrivedAt: 8640000000000001 }],
  ['a moment just before the first date', { arrivedAt: -8640000000000001 }],
  // The table takes none of a payment that came in on iOS.
  ['a longer text', { longText: 'You spent $12.00' }],
])('leaves a damaged record with %s, and stores the others', async (_, not) => {
  const damaged = { ...writeRecord({ body: '$12.00' }), ...not };
  const file = `${damaged.id}.json`;
  leaveFile(file, JSON.stringify(damaged));
  writeRecord({ body: '$4.50' });

  await storeWaitingPayments(database);

  expect(await bodies()).toEqual(['$4.50']);
  expect(Object.keys(stillWaiting())).toEqual([file]);
});

test('stores a payment at the first and at the last moment that a date can have', async () => {
  writeRecord({ body: '$4.50' }, { at: -8640000000000000 });
  writeRecord({ body: '$12.00' }, { at: 8640000000000000 });

  await storeWaitingPayments(database);

  expect(
    (await listRecordedPayments(database)).map(({ arrivedAt }) => arrivedAt),
  ).toEqual([8640000000000000, -8640000000000000]);
  expect(stillWaiting()).toEqual({});
});

test('takes the code for no currency as none', async () => {
  writeRecord({ body: '$4.50' }, { regionCurrency: 'XXX' });

  await storeWaitingPayments(database);

  expect(await listRecordedPayments(database)).toMatchObject([
    { body: '$4.50', regionCurrency: null },
  ]);
  expect(stillWaiting()).toEqual({});
});

test('stores nothing once the watch has ended', async () => {
  const end = watchWaitingPayments(database);
  await actionRecords({ body: '$4.50' });
  expect(await bodies()).toEqual(['$4.50']);

  end();
  await actionRecords({ body: '$12.00' });
  await comesToForeground();

  expect(await bodies()).toEqual(['$4.50']);
  expect(Object.keys(stillWaiting())).toHaveLength(1);
});
