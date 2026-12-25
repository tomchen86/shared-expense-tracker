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

test('goes by the app’s name and the phone’s region when it asks what the words say', async () => {
  // Without its app's name, the title of the first would make it a payment.
  const title = '範例支付';
  writeRecord({ app: title, title, body: '已退款 NT$499' });
  // The amounts are the same one only in Australia, and only then the title is a shop's name.
  writeRecord(
    {
      title: 'Transfer Cafe',
      body: 'A$4.50',
      longText: '$4.50 with Everyday Card',
    },
    { regionCurrency: 'AUD' },
  );

  await storeWaitingPayments(database);

  expect(await bodies()).toEqual(['A$4.50']);
  expect(stillWaiting()).toEqual({});
});

test('cuts a text once half a character is out of it', async () => {
  const longest = 'a'.repeat(5120);
  writeRecord({ title: '$4.50', body: `\uD83C${longest}b` });

  await storeWaitingPayments(database);

  // Compared by itself: a failure would print both.
  expect((await bodies())[0] === longest).toBe(true);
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
