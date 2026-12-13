import { randomUUID } from 'node:crypto';
import type { SyncStamp } from '@shared-expense/domain';
import { ensureDefaultCategories } from '../../src/categories/repository';
import { addGroupMember, createGroup, listGroups } from '../../src/groups';
import {
  readRepayment,
  readStoredRepayments,
  saveRepayment,
  updateRepayment,
} from '../../src/ledger/repayments';
import {
  ensureLocalIdentity,
  type LocalIdentity,
} from '../../src/shell/identity';
import { appMigrations } from '../../src/shell/migrations';
import { initializeDatabase, type Database } from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';
import {
  applySyncEvents,
  listUnsentSyncEvents,
  shareGroup,
} from '../../src/sync';
import { readUnsentRecords } from '../../src/sync/records';
import { countUnsentLost } from '../../src/sync/repayment-records';
import { applyRoster, otherMemberPhones } from '../../src/sync/roster';
import { recheckStamps } from '../../src/sync/stamps';
import { storedJson } from '../../src/sync/stored-json';
import { listGroupUnapplied } from '../../src/sync/unapplied';
import { listUnsentRepayments } from '../../src/sync/unsent-repayments';

// How the phone reads a stored JSON text: with JSON.parse, as the backup import judges it,
// never with SQLite's JSON functions, which read the first of a key written twice. The
// reader itself; three reads of a record no acceptance test reaches with such a key; a
// record that only SQLite takes for JSON; a member's removal whose value is no boolean; the
// place a received result names; and the unsent and refused events, read as the phone sends
// them: the name of a refused event's record, and an event that is no JSON to JSON.parse.
// Trip is a shared ledger of Taylor and Casey on the phone `phone`.

describe('storedJson', () => {
  test('reads the last of a key written twice, at any depth', () => {
    const text =
      '{"units":{"a":{"value":1}},"units":{"a":{"value":2,"value":3}}}';

    expect(storedJson(text, 'units', 'a', 'value')).toBe(3);
    expect(storedJson(text, 'units')).toEqual({ a: { value: 3 } });
    expect(storedJson(text)).toEqual({ units: { a: { value: 3 } } });
  });

  test('gives a JSON null as null, and undefined where the text holds nothing', () => {
    const text = '{"deleted":null,"units":{"list":[{"a":1}],"text":"abc"}}';

    expect(storedJson(text, 'deleted')).toBeNull();
    expect(storedJson(text, 'deleted', 'ms')).toBeUndefined();
    expect(storedJson(text, 'missing')).toBeUndefined();
    expect(storedJson(text, 'units', 'missing', 'value')).toBeUndefined();
    // A key names nothing in a list or in a text, though each has a length.
    expect(storedJson(text, 'units', 'list', 'length')).toBeUndefined();
    expect(storedJson(text, 'units', 'list', '0')).toBeUndefined();
    expect(storedJson(text, 'units', 'text', 'length')).toBeUndefined();
  });

  test('reads only the keys the text writes, whatever every object has', () => {
    expect(storedJson('{}', 'constructor')).toBeUndefined();
    expect(storedJson('{}', 'toString')).toBeUndefined();
    expect(storedJson('{"__proto__":{"a":1}}', '__proto__', 'a')).toBe(1);
    expect(storedJson('{"a":1}', undefined)).toBeUndefined();
    expect(storedJson('{"1":"one"}', 1)).toBeUndefined();
  });

  test.each([
    ['no text', null],
    ['no text', undefined],
    ['a number', 5],
    ['an empty text', ''],
    ['text that is no JSON', 'not json'],
    ['a key with no quotes', '{units:{"a":1}}'],
    ['single quotes', "{'units':{'a':1}}"],
    ['a trailing comma', '{"units":{"a":1},}'],
    ['a comment', '{"units":{"a":1}/*x*/}'],
    ['a hexadecimal number', '{"units":{"a":0x10}}'],
    ['a leading no-break space', ' {"units":{"a":1}}'],
  ])('reads nothing from %s, which SQLite may read', (_, text) => {
    expect(storedJson(text)).toBeUndefined();
    expect(storedJson(text, 'units', 'a')).toBeUndefined();
  });
});

const DEVICE = 'phone';

let database: Database;
let identity: LocalIdentity;
let trip: string;
let ids: { Taylor: string; Casey: string };

async function startApp() {
  database = openNodeDatabase(':memory:');
  identity = await initializeDatabase(
    database,
    appMigrations,
    false,
    async (tx) => {
      const local = await ensureLocalIdentity(tx);
      await ensureDefaultCategories(tx, local.personalSpaceId);
      return { ...local, name: 'Taylor' };
    },
  );
  await createGroup(database, 'Trip', identity);
  const [group] = await listGroups(database);
  await addGroupMember(database, group.id, 'Casey');
  const [{ members }] = await listGroups(database);
  trip = group.id;
  ids = { Taylor: members[0].id, Casey: members[1].id };
  await shareGroup(database, { groupId: trip, device: DEVICE });
}

describe('in a shared ledger', () => {
  beforeEach(startApp);
  afterEach(async () => database.close());

  const money = () => ({
    amountMinor: 5000,
    currency: 'USD',
    payer: ids.Taylor,
    receiver: ids.Casey,
  });

  /** What SQLite's JSON functions read of the stored text `column` of the one row of `from`. */
  async function firstWritten(column: string, from: string, path: string) {
    const [row] = await database.all<{ value: unknown }>(
      `SELECT json_extract(${column}, ?) AS value FROM ${from}`,
      [path],
    );
    return row.value;
  }

  test("names another phone's user by the last user ID its roster entry writes", async () => {
    const stamp: SyncStamp = { ms: 1, counter: 0, device: 'phone-b' };
    const entry = (userId: string) =>
      `"value":${JSON.stringify({ memberId: ids.Casey, userId })}`;
    await database.run(
      `INSERT INTO sync_records (groupId, type, id, created, record) VALUES (?, 'device', 'phone-b', ?, ?)`,
      [
        trip,
        JSON.stringify(stamp),
        `{"type":"device","id":"phone-b","units":{"member":{${entry('first')},${entry('last')},"stamp":${JSON.stringify(stamp)}}}}`,
      ],
    );
    expect(
      await firstWritten(
        'record',
        "sync_records WHERE id = 'phone-b'",
        '$.units.member.value.userId',
      ),
    ).toBe('first');

    expect(await otherMemberPhones(database, trip)).toEqual([
      { deviceId: 'phone-b', memberId: ids.Casey, userId: 'last' },
    ]);
  });

  test('names who paid in the money the user entered by the last ID it writes, as the ID when the group has no such member', async () => {
    await saveRepayment(database, {
      spaceId: trip,
      date: '2026-10-30',
      ...money(),
    });
    const stamp: SyncStamp = { ms: 1, counter: 0, device: DEVICE };
    // Marked for review: the money the user entered names Taylor, then nobody of the group.
    await database.run(
      'UPDATE repayments SET overridden = 1, ownMoneyStamp = ?, ownMoney = ?',
      [
        JSON.stringify(stamp),
        `{"amountMinor":7000,"currency":"USD","payer":${JSON.stringify(ids.Taylor)},"payer":"nobody","receiver":${JSON.stringify(ids.Casey)}}`,
      ],
    );
    expect(await firstWritten('ownMoney', 'repayments', '$.payer')).toBe(
      ids.Taylor,
    );

    const [repayment] = await readStoredRepayments(database, trip);

    expect(repayment.yours).toEqual({
      amountMinor: 7000,
      currency: 'USD',
      payer: 'nobody',
      receiver: ids.Casey,
      payerName: 'nobody',
      payerUserId: null,
      receiverName: 'Casey',
      receiverUserId: null,
    });
  });

  test("counts a unit as the group's when the result of what the phone received writes its units twice and the last holds it", async () => {
    const id = randomUUID();
    const stamp: SyncStamp = { ms: Date.now() + 1000, counter: 0, device: 'b' };
    await applySyncEvents(database, trip, [
      {
        id: randomUUID(),
        device: 'b',
        receivedAtMs: stamp.ms,
        content: {
          version: 1,
          stamp,
          type: 'repayment',
          id,
          units: {
            date: { value: '2026-10-30' },
            money: { value: money() },
            trashed: { value: false },
          },
        },
      },
    ]);
    // From a form that opened before the phone had its record: based on nothing, so only
    // the result of what was received says that the group has the money.
    const opened = (await readRepayment(database, id))!;
    await updateRepayment(
      database,
      id,
      { ...opened, amountMinor: opened.amountMinor + 100 },
      { values: opened },
    );
    const received = 'sync_received WHERE state IS NOT NULL';
    await database.run(
      `UPDATE sync_received SET state = replace(state, '"units":{', '"units":{},"units":{')
       WHERE state IS NOT NULL`,
    );
    expect(await firstWritten('state', received, '$.record.units')).toBe('{}');
    const [{ state }] = await database.all<{ state: string }>(
      `SELECT state FROM ${received}`,
    );
    expect(storedJson(state, 'record', 'units')).toHaveProperty('money');

    expect(await listUnsentRepayments(database)).toEqual([]);
  });
  test('reads no unit from a repayment record that only SQLite takes for JSON, and fails no read', async () => {
    const id = randomUUID();
    const stamp: SyncStamp = { ms: Date.now() + 1000, counter: 0, device: 'b' };
    await applySyncEvents(database, trip, [
      {
        id: randomUUID(),
        device: 'b',
        receivedAtMs: stamp.ms,
        content: {
          version: 1,
          stamp,
          type: 'repayment',
          id,
          units: {
            date: { value: '2026-10-30' },
            money: { value: money() },
            trashed: { value: false },
          },
        },
      },
    ]);
    expect(await listUnsentRepayments(database)).toEqual([]);
    // A key with no quotes: JSON5, which an edited export file can bring.
    await database.run(
      `UPDATE sync_records SET record = replace(record, '"units":', 'units:')
       WHERE type = 'repayment'`,
    );
    expect(
      await firstWritten(
        'record',
        "sync_records WHERE type = 'repayment'",
        '$.units.money.value.amountMinor',
      ),
    ).toBe(5000);

    expect(await listUnsentRepayments(database)).toMatchObject([
      { id, inCopy: false, waiting: false },
    ]);
  });

  test.each([
    ['no removal at all', "json_remove(record, '$.units.removed')"],
    [
      'a removal whose value is null',
      "json_set(record, '$.units.removed.value', json('null'))",
    ],
  ])(
    'gives a member whose record holds %s no number for the column, so the write fails',
    async (_, record) => {
      await database.run(
        `UPDATE sync_records SET record = ${record} WHERE type = 'member' AND id = ?`,
        [ids.Casey],
      );

      await expect(
        database.transaction((tx) => applyRoster(tx, trip)),
      ).rejects.toThrow('NOT NULL');
    },
  );

  test('holds the stamps of a received result under the place of its row, whatever place the result names', async () => {
    const id = randomUUID();
    const stamp: SyncStamp = { ms: Date.now() + 1000, counter: 0, device: 'b' };
    await applySyncEvents(database, trip, [
      {
        id: randomUUID(),
        device: 'b',
        receivedAtMs: stamp.ms,
        content: {
          version: 1,
          stamp,
          type: 'repayment',
          id,
          units: {
            date: { value: '2026-10-30' },
            money: { value: money() },
            trashed: { value: false },
          },
        },
      },
    ]);
    const opened = (await readRepayment(database, id))!;
    await updateRepayment(
      database,
      id,
      { ...opened, amountMinor: opened.amountMinor + 100 },
      { values: opened },
    );
    // The change's stamp, an hour ahead wherever the phone holds it: in the unsent event,
    // in the record, and in a received result that also names a place of its own.
    const [unsent] = await listUnsentSyncEvents(database);
    const ahead: SyncStamp = {
      ms: Date.now() + 3_600_000,
      counter: 0,
      device: DEVICE,
    };
    const old = JSON.stringify(unsent.content.stamp);
    await database.run(
      'UPDATE sync_outbox SET content = replace(content, ?, ?)',
      [old, JSON.stringify(ahead)],
    );
    await database.run(
      "UPDATE sync_records SET record = replace(record, ?, ?) WHERE type = 'repayment'",
      [old, JSON.stringify(ahead)],
    );
    await database.run(
      'UPDATE sync_received SET state = ? WHERE state IS NOT NULL',
      [
        JSON.stringify({
          place: 'elsewhere',
          created: stamp,
          record: { units: { money: { stamp: ahead } } },
        }),
      ],
    );

    await database.transaction((tx) => recheckStamps(tx, [unsent.id]));

    // The result's stamp is the one being replaced, so it is not one of the stamps left.
    const [{ content }] = await listUnsentSyncEvents(database);
    expect(content.stamp.ms).toBeLessThan(ahead.ms);
  });

  test('names the record of a change that was not applied by the last ID its event writes, and none for an ID that is no text or a type that has no name', async () => {
    const contents = [
      `{"type":"member","id":"${ids.Taylor}","id":"${ids.Casey}"}`,
      '{"type":"member","id":5}',
      `{"type":"group","id":"${ids.Casey}"}`,
    ];
    for (const content of contents) {
      await database.run(
        `INSERT INTO sync_refusals (groupId, id, device, receivedAtMs, content, reason)
         VALUES (?, ?, ?, 0, ?, 'clock')`,
        [trip, randomUUID(), DEVICE, content],
      );
    }
    await database.run(
      'INSERT INTO sync_unapplied (refusal) SELECT position FROM sync_refusals',
    );
    expect(
      await firstWritten('content', 'sync_refusals WHERE position = 1', '$.id'),
    ).toBe(ids.Taylor);

    expect(
      (await listGroupUnapplied(database, trip)).map(
        ({ currentName }) => currentName,
      ),
    ).toEqual(['Casey', null, null]);
  });

  // What the phone does with such an event where it reads it with JSON.parse itself (the
  // stamp check, the upload, Changes Not Applied) is #413's question, and not tested here.
  test.each([
    ['is no JSON', "'not json'", 'malformed JSON'],
    ['only SQLite takes for JSON', `replace(content, '"type":', 'type:')`, ''],
  ])(
    'takes an unsent event that %s for an event of no record, and fails no read',
    async (_, edited, sqliteFails) => {
      const recorded = { spaceId: trip, date: '2026-10-30', ...money() };
      await saveRepayment(database, recorded);
      await saveRepayment(database, recorded);
      const [first, second] = await readStoredRepayments(database, trip);
      const named = async () => {
        const unsent = await readUnsentRecords(database, 'repayment');
        return [first, second].map(({ id }) => unsent(trip, id));
      };
      expect(await named()).toEqual([true, true]);
      expect(await listUnsentRepayments(database)).toHaveLength(2);

      // The event that recorded the first repayment.
      await database.run(
        `UPDATE sync_outbox SET content = ${edited} WHERE position =
           (SELECT MIN(position) FROM sync_outbox WHERE content LIKE '%' || ? || '%')`,
        [first.id],
      );
      const sqlite = database.all(
        "SELECT json_extract(content, '$.type') AS type FROM sync_outbox ORDER BY position",
      );
      await (sqliteFails
        ? expect(sqlite).rejects.toThrow(sqliteFails)
        : expect(sqlite).resolves.toEqual([
            { type: 'repayment' },
            { type: 'repayment' },
          ]));

      expect(await named()).toEqual([false, true]);
      expect(await listUnsentRepayments(database)).toMatchObject([
        { id: second.id, waiting: true },
      ]);
      // The API has it and its page is still to come: the join's count reads it too.
      await database.run(
        `INSERT INTO sync_uploaded_events (eventId)
         SELECT id FROM sync_outbox ORDER BY position LIMIT 1`,
      );
      expect(await countUnsentLost(database, trip)).toBe(0);
    },
  );
});
