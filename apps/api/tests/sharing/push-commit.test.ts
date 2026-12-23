import type { UploadedEvent } from '@shared-expense/domain/api';
import { sql, useSharingApi } from '../acceptance/sharing-api';
import {
  ACCESS_TOKEN,
  CASEY_TOKEN,
  expoReceived,
  hasToken,
  pushed,
  quiet,
  repaymentMessage,
  useExpo,
} from '../acceptance/sharing-push-api';
import { threeInBrisbane } from '../acceptance/sharing-removal-api';
import { BRISBANE, event, uploadBody } from '../acceptance/sync-api';

// A push says that something is there to fetch, so it waits for the commit (ADR-0068).

useExpo();
useSharingApi({ expoAccessToken: ACCESS_TOKEN });

const body = (sent: UploadedEvent) =>
  JSON.stringify({ epoch: 1, events: [sent], added: ['repayment'] });

test('an upload whose transaction fails at its commit pushes nothing, and the same upload sent again pushes', async () => {
  const [taylor, casey] = await threeInBrisbane();
  await hasToken(casey, CASEY_TOKEN);
  const errors = jest.spyOn(console, 'error').mockImplementation(() => {});
  // Deferred: every statement of the upload passes, and COMMIT fails.
  await sql().unsafe(`
    CREATE FUNCTION fail_commit() RETURNS trigger LANGUAGE plpgsql
      AS $$ BEGIN RAISE EXCEPTION 'fails at its commit'; END $$;
    CREATE CONSTRAINT TRIGGER fail_commit AFTER INSERT ON group_events
      DEFERRABLE INITIALLY DEFERRED
      FOR EACH ROW EXECUTE FUNCTION fail_commit()`);
  const sent = event();

  expect(await uploadBody(taylor, BRISBANE, body(sent))).toMatchObject({
    status: 500,
  });

  await quiet();
  expect(pushed()).toEqual([]);
  expect(await sql()`SELECT id FROM group_events`).toHaveLength(0);

  await sql()`DROP TRIGGER fail_commit ON group_events`;
  errors.mockRestore();
  expect(await uploadBody(taylor, BRISBANE, body(sent))).toMatchObject({
    status: 200,
  });
  // The minute of the push that never left went with the transaction.
  await expoReceived(1);
  expect(pushed()).toEqual([repaymentMessage(CASEY_TOKEN, BRISBANE)]);
});
