import { listRecordedPayments } from '../../src/ledger';
import { recordedPaymentMigration } from '../../src/ledger/migrations';
import { storeWaitingPayments } from '../../src/ledger/waiting-payments';
import { runMigrations, type Database } from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';
import { holdUntilLoaded } from '../../src/sync/replacements';
import {
  leaveFile,
  recordingSwitchIs,
  resetNotifications,
  stillWaiting,
  writeRecord,
} from '../acceptance/payment-notifications-app';

// Runs on Android only: what the acceptance tests leave open of the records that the listener
// leaves.

jest.mock(
  '../../src/ledger/recorded-notifications',
  () =>
    jest.requireActual<
      typeof import('../acceptance/payment-notifications-app')
    >('../acceptance/payment-notifications-app').notificationFiles,
);

let database: Database;

beforeEach(async () => {
  resetNotifications('android');
  recordingSwitchIs('on');
  database = openNodeDatabase(':memory:');
  await runMigrations(database, [recordedPaymentMigration]);
});

afterEach(() => database.close());

const bodies = async () =>
  (await listRecordedPayments(database)).map(({ body }) => body);

test('stores nothing of a refund that came while the data was replaced', async () => {
  const letGo = holdUntilLoaded(database);
  writeRecord({ body: 'Refund of $12.00 from Bean Bar' });
  writeRecord({ body: '$4.50' });
  await expect(storeWaitingPayments(database)).rejects.toThrow('replaced');
  letGo();

  await storeWaitingPayments(database);

  expect(await bodies()).toEqual(['$4.50']);
  expect(stillWaiting()).toEqual({});
});

test('leaves a file whose longer text is none, and stores the others', async () => {
  const damaged = { ...writeRecord({ body: '$12.00' }), longText: 12 };
  const file = `${damaged.id}.json`;
  leaveFile(file, JSON.stringify(damaged));
  writeRecord({ body: '$4.50' });

  await storeWaitingPayments(database);

  expect(await bodies()).toEqual(['$4.50']);
  expect(Object.keys(stillWaiting())).toEqual([file]);
});
