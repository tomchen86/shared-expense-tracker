import { runMigrations } from '../../src/database/migrate';
import { migrations } from '../../src/migrations';
import { CASEY, T, TAYLOR } from '../acceptance/sharing-api';
import { CASEY_TOKEN, TAYLOR_TOKEN } from '../acceptance/sharing-push-api';
import { useTestDatabase } from '../support/database';

const database = useTestDatabase();

test('the language migration keeps bindings and tickets and defaults old Worker inserts to English', async () => {
  const { sql } = database;
  const previous = migrations.findIndex(
    ({ name }) => name === 'sharing/0011-create-push-tokens-and-tickets',
  );
  await runMigrations(sql, migrations.slice(0, previous + 1));
  await sql`INSERT INTO devices (id, public_key) VALUES
    (${TAYLOR}, decode(repeat('ab', 32), 'hex')),
    (${CASEY}, decode(repeat('cd', 32), 'hex'))`;
  const insert = (device: string, token: string) =>
    sql`INSERT INTO push_tokens (device_id, token) VALUES (${device}, ${token})`;
  await insert(TAYLOR, TAYLOR_TOKEN);
  await sql`INSERT INTO push_tickets (id, device_id, accepted_at_ms)
    VALUES ('ticket-1', ${TAYLOR}, ${T})`;

  await runMigrations(sql, migrations);
  await insert(CASEY, CASEY_TOKEN);

  expect(
    await sql`SELECT device_id, token, language FROM push_tokens ORDER BY device_id`,
  ).toEqual([
    { device_id: TAYLOR, token: TAYLOR_TOKEN, language: 'en' },
    { device_id: CASEY, token: CASEY_TOKEN, language: 'en' },
  ]);
  expect(
    await sql`SELECT id, device_id, accepted_at_ms FROM push_tickets`,
  ).toEqual([{ id: 'ticket-1', device_id: TAYLOR, accepted_at_ms: String(T) }]);
});
