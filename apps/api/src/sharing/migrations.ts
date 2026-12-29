import type { Migration } from '../database/migrate';

/**
 * What the API keeps about a phone. The first four are all that it keeps for registering
 * and the checks (SHARING-42.3). Not everything else is listed: its push token is not
 * (SHARING-400.3), nor the account it is linked to (ACCOUNTS-27.1).
 *
 * - `devices`: a registered device's ID and the Ed25519 public key that verifies its
 *   requests.
 * - `device_requests`: one row for each request that passed the checks. Its nonce tells a
 *   replay for as long as its request time could pass the clock check again, and the time
 *   the API accepted it counts towards the device's limit. A device accepts a nonce and a
 *   request time together only once, since a second one is a replay or off the clock.
 * - `device_registrations`: for each new device, when it registered and the keyed hash that
 *   stands for the IP it came from, never the IP itself, to count that IP's new devices.
 * - `group_creations`: one row each time a device created a group, with the API's time
 *   then and no group ID, to count towards the device's limit (SYNC-378.1). It outlives
 *   the group, and the cleanup deletes it once it is 24 hours old (SYNC-379.1).
 * - `invite_handovers`: what an approval left for the device it admitted (SHARING-186.2):
 *   the invite's code, the two devices, the sender's box public key, the key epoch and the
 *   box. It goes when that device first downloads a page of the group's events.
 * - `group_key_boxes`: a box that holds the key of one key epoch for one member device
 *   (SHARING-263.1), with the box public key of the phone that made it. It goes when its
 *   device has saved that key or is no member device any more (SHARING-260.2).
 * - `group_replaced_devices` and `group_transferred_devices`: the devices a takeover, and
 *   those a transfer, removed from each group, until they rejoin or the group is
 *   deleted (SHARING-305.1, SHARING-306.2, SHARING-317.1). A device is in one of the two
 *   for a group at most: the later replacement wins.
 *
 * `groups.rotation_needed` says that a device left and no phone has rotated the key since
 * (SHARING-254.1). The code of an invite whose group was deleted stays, with no group, so
 * that it is never used again (SHARING-255.1).
 */
export const sharingMigrations: readonly Migration[] = [
  {
    name: 'sharing/0001-create-devices',
    sql: `
      CREATE TABLE devices (
        id uuid PRIMARY KEY,
        public_key bytea NOT NULL CHECK (octet_length(public_key) = 32)
      );

      CREATE TABLE device_requests (
        device_id uuid NOT NULL REFERENCES devices (id),
        nonce bytea NOT NULL CHECK (octet_length(nonce) = 16),
        request_time_ms bigint NOT NULL,
        accepted_at_ms bigint NOT NULL,
        PRIMARY KEY (device_id, nonce, request_time_ms)
      );
      CREATE INDEX device_requests_accepted
        ON device_requests (device_id, accepted_at_ms);

      CREATE TABLE device_registrations (
        device_id uuid PRIMARY KEY REFERENCES devices (id),
        ip_hash bytea NOT NULL CHECK (octet_length(ip_hash) = 32),
        registered_at_ms bigint NOT NULL
      );
      CREATE INDEX device_registrations_ip
        ON device_registrations (ip_hash, registered_at_ms);
    `,
  },
  {
    name: 'sharing/0002-create-invites',
    sql: `
      CREATE TABLE group_invites (
        code text PRIMARY KEY,
        group_id uuid NOT NULL REFERENCES groups (id),
        created_at_ms bigint NOT NULL,
        expires_at_ms bigint NOT NULL,
        revoked boolean NOT NULL DEFAULT false,
        card bytea,
        cursor bigint,
        CHECK ((card IS NULL) = (cursor IS NULL)),
        CHECK (NOT revoked OR card IS NULL)
      );

      CREATE UNIQUE INDEX group_invites_one_card
        ON group_invites (group_id) WHERE card IS NOT NULL;
    `,
  },
  {
    name: 'sharing/0003-create-join-requests',
    sql: `
      CREATE TABLE invite_join_requests (
        code text NOT NULL REFERENCES group_invites (code) ON DELETE CASCADE,
        device_id uuid NOT NULL REFERENCES devices (id),
        received_at_ms bigint NOT NULL,
        content bytea NOT NULL,
        PRIMARY KEY (code, device_id)
      );

      -- Revocation keeps the invite row so its code cannot be reused. Remove its
      -- requests in the same transaction, including when the previous Worker revokes it.
      CREATE FUNCTION delete_revoked_invite_requests() RETURNS trigger
        LANGUAGE plpgsql AS $$
        BEGIN
          DELETE FROM invite_join_requests WHERE code = NEW.code;
          RETURN NULL;
        END;
        $$;
      CREATE TRIGGER delete_revoked_invite_requests
        AFTER UPDATE OF revoked ON group_invites
        FOR EACH ROW WHEN (NEW.revoked AND NOT OLD.revoked)
        EXECUTE FUNCTION delete_revoked_invite_requests();
    `,
  },
  {
    name: 'sharing/0004-create-handovers',
    sql: `
      CREATE TABLE invite_handovers (
        code text NOT NULL REFERENCES group_invites (code),
        device_id uuid NOT NULL REFERENCES devices (id),
        approver uuid NOT NULL REFERENCES devices (id),
        sender_key bytea NOT NULL CHECK (octet_length(sender_key) = 32),
        epoch bigint NOT NULL,
        box bytea NOT NULL,
        PRIMARY KEY (code, device_id)
      );
    `,
  },
  {
    name: 'sharing/0005-create-key-boxes',
    sql: `
      ALTER TABLE groups ADD COLUMN rotation_needed boolean NOT NULL DEFAULT false;

      CREATE TABLE group_key_boxes (
        group_id uuid NOT NULL REFERENCES groups (id),
        device_id uuid NOT NULL REFERENCES devices (id),
        epoch bigint NOT NULL,
        sender_key bytea NOT NULL CHECK (octet_length(sender_key) = 32),
        box bytea NOT NULL,
        PRIMARY KEY (group_id, device_id, epoch)
      );

      ALTER TABLE group_invites ALTER COLUMN group_id DROP NOT NULL;
    `,
  },
  {
    name: 'sharing/0006-create-replaced-devices',
    sql: `
      CREATE TABLE group_replaced_devices (
        group_id uuid NOT NULL REFERENCES groups (id) ON DELETE CASCADE,
        device_id uuid NOT NULL REFERENCES devices (id),
        PRIMARY KEY (group_id, device_id)
      );

      -- A plain approval by the previous Worker also readmits the device (ADR-0019).
      CREATE FUNCTION forget_replacement_on_admission() RETURNS trigger
        LANGUAGE plpgsql AS $$
        BEGIN
          DELETE FROM group_replaced_devices
          WHERE group_id = NEW.group_id AND device_id = NEW.device_id;
          RETURN NULL;
        END;
        $$;
      CREATE TRIGGER forget_replacement_on_admission
        AFTER INSERT ON group_members FOR EACH ROW
        EXECUTE FUNCTION forget_replacement_on_admission();
    `,
  },
  {
    name: 'sharing/0007-create-transfers',
    // `transfer_groups` names groups with no reference: a group that is deleted still
    // makes its transfer stale (SHARING-313.1).
    sql: `
      CREATE TABLE group_transferred_devices (
        group_id uuid NOT NULL REFERENCES groups (id) ON DELETE CASCADE,
        device_id uuid NOT NULL REFERENCES devices (id),
        PRIMARY KEY (group_id, device_id)
      );

      -- Admission forgets either replacement, also by the previous Worker (ADR-0019).
      CREATE OR REPLACE FUNCTION forget_replacement_on_admission() RETURNS trigger
        LANGUAGE plpgsql AS $$
        BEGIN
          DELETE FROM group_replaced_devices
          WHERE group_id = NEW.group_id AND device_id = NEW.device_id;
          DELETE FROM group_transferred_devices
          WHERE group_id = NEW.group_id AND device_id = NEW.device_id;
          RETURN NULL;
        END;
        $$;

      CREATE TABLE transfers (
        id text PRIMARY KEY CHECK (id ~ '^[0-9a-f]{64}$'),
        device_id uuid NOT NULL REFERENCES devices (id),
        chunk_count integer NOT NULL,
        started_at_ms bigint NOT NULL,
        finished_by uuid REFERENCES devices (id),
        finished_at_ms bigint,
        CHECK ((finished_by IS NULL) = (finished_at_ms IS NULL))
      );
      CREATE INDEX transfers_device ON transfers (device_id);
      CREATE INDEX transfers_finished_by ON transfers (finished_by);

      CREATE TABLE transfer_groups (
        transfer_id text NOT NULL REFERENCES transfers (id) ON DELETE CASCADE,
        position integer NOT NULL,
        group_id uuid NOT NULL,
        epoch bigint NOT NULL,
        cursor bigint NOT NULL,
        PRIMARY KEY (transfer_id, group_id),
        UNIQUE (transfer_id, position)
      );
      CREATE INDEX transfer_groups_group ON transfer_groups (group_id);

      CREATE TABLE transfer_chunks (
        transfer_id text NOT NULL REFERENCES transfers (id) ON DELETE CASCADE,
        chunk_index integer NOT NULL,
        content bytea NOT NULL,
        size integer GENERATED ALWAYS AS (octet_length(content)) STORED,
        PRIMARY KEY (transfer_id, chunk_index)
      );

      CREATE TABLE transfer_events (
        transfer_id text NOT NULL REFERENCES transfers (id) ON DELETE CASCADE,
        group_id uuid NOT NULL,
        event_id uuid NOT NULL,
        sequence bigint NOT NULL,
        PRIMARY KEY (transfer_id, group_id, event_id)
      );

      CREATE TABLE transfer_misses (
        device_id uuid NOT NULL REFERENCES devices (id),
        missed_at_ms bigint NOT NULL
      );
      CREATE INDEX transfer_misses_device ON transfer_misses (device_id, missed_at_ms);

      -- A transfer compares the groups its device is in now with those it named.
      CREATE INDEX group_members_device ON group_members (device_id);
    `,
  },
  {
    name: 'sharing/0008-create-live-transfers',
    // A transfer that a new phone opens and an old phone approves (ADR-0051). A group is
    // named with no reference: one that is deleted still makes its transfer stale
    // (SHARING-313.3).
    sql: `
      CREATE TABLE live_transfers (
        id text PRIMARY KEY CHECK (id ~ '^[0-9a-f]{64}$'),
        opened_by uuid NOT NULL REFERENCES devices (id),
        opened_at_ms bigint NOT NULL,
        approved_by uuid REFERENCES devices (id),
        approved_at_ms bigint,
        finished_at_ms bigint,
        CHECK ((approved_by IS NULL) = (approved_at_ms IS NULL)),
        CHECK (finished_at_ms IS NULL OR approved_by IS NOT NULL)
      );
      CREATE INDEX live_transfers_opened_by ON live_transfers (opened_by);
      CREATE INDEX live_transfers_approved_by ON live_transfers (approved_by);

      CREATE TABLE live_transfer_groups (
        transfer_id text NOT NULL REFERENCES live_transfers (id) ON DELETE CASCADE,
        position integer NOT NULL,
        group_id uuid NOT NULL,
        epoch bigint NOT NULL,
        cursor bigint NOT NULL,
        PRIMARY KEY (transfer_id, group_id),
        UNIQUE (transfer_id, position)
      );
      CREATE INDEX live_transfer_groups_group ON live_transfer_groups (group_id);

      CREATE TABLE live_transfer_events (
        transfer_id text NOT NULL REFERENCES live_transfers (id) ON DELETE CASCADE,
        group_id uuid NOT NULL,
        event_id uuid NOT NULL,
        sequence bigint NOT NULL,
        PRIMARY KEY (transfer_id, group_id, event_id)
      );
    `,
  },
  {
    name: 'sharing/0009-drop-transfer-code-tables',
    // The five tables of sharing/0007 that held a transfer code's bundle. No Worker has
    // read or written them since sharing/0008 (ADR-0019). `group_transferred_devices`,
    // its trigger function and `group_members_device` stay: live transfers use them.
    sql: `
      DROP TABLE transfer_chunks, transfer_events, transfer_groups, transfer_misses,
        transfers;
    `,
  },
  {
    name: 'sharing/0010-create-group-creations',
    // The Worker deployed before this one writes no row here, so the groups it creates
    // are not counted (ADR-0019). Several rows of a device can have one time, so the
    // table has no key.
    sql: `
      CREATE TABLE group_creations (
        device_id uuid NOT NULL REFERENCES devices (id) ON DELETE CASCADE,
        created_at_ms bigint NOT NULL
      );
      CREATE INDEX group_creations_device
        ON group_creations (device_id, created_at_ms);
    `,
  },
  {
    name: 'sharing/0012-add-transfer-digests-and-deleted-groups',
    // `live_transfer_digests`: the SHA-256 of the 32 bytes of every transfer ID that was
    // opened, in a row of its own and for good, so that no ID is opened twice
    // (SHARING-421.1, SHARING-329.3). A trigger stores it with the transfer, also for the
    // Worker deployed before (ADR-0019), which goes on opening an ID again until it is
    // replaced.
    // `live_transfer_groups.deleted_or_unknown`: whether the group was deleted since the
    // approval, which a trigger records whoever deletes the group, or nobody knows: it is
    // true for the approvals this migration finds and for those the Worker deployed
    // before records, which names no such column. A finish takes either as stale
    // (SHARING-313.3). It goes with its approval.
    sql: `
      CREATE TABLE live_transfer_digests (
        digest bytea PRIMARY KEY CHECK (octet_length(digest) = 32)
      );

      CREATE FUNCTION keep_live_transfer_digest() RETURNS trigger
        LANGUAGE plpgsql AS $$
        BEGIN
          INSERT INTO live_transfer_digests (digest)
          VALUES (sha256(decode(NEW.id, 'hex')))
          ON CONFLICT (digest) DO NOTHING;
          RETURN NULL;
        END;
        $$;
      -- Creating the trigger holds new transfers off until this migration commits, so
      -- the statement after it reads every transfer that has no digest yet.
      CREATE TRIGGER keep_live_transfer_digest
        AFTER INSERT ON live_transfers FOR EACH ROW
        EXECUTE FUNCTION keep_live_transfer_digest();
      INSERT INTO live_transfer_digests (digest)
      SELECT sha256(decode(id, 'hex')) FROM live_transfers;

      ALTER TABLE live_transfer_groups
        ADD COLUMN deleted_or_unknown boolean NOT NULL DEFAULT true;

      CREATE FUNCTION mark_deleted_transfer_groups() RETURNS trigger
        LANGUAGE plpgsql AS $$
        BEGIN
          UPDATE live_transfer_groups SET deleted_or_unknown = true
          WHERE group_id = OLD.id AND NOT deleted_or_unknown;
          RETURN NULL;
        END;
        $$;
      CREATE TRIGGER mark_deleted_transfer_groups
        AFTER DELETE ON groups FOR EACH ROW
        EXECUTE FUNCTION mark_deleted_transfer_groups();
    `,
  },
  {
    name: 'sharing/0011-create-push-tokens-and-tickets',
    // Replacing a token deletes its row, so the old tickets go with it.
    sql: `
      CREATE TABLE push_tokens (
        device_id uuid PRIMARY KEY REFERENCES devices (id) ON DELETE CASCADE,
        token text NOT NULL UNIQUE
      );
      CREATE TABLE push_tickets (
        id text PRIMARY KEY,
        device_id uuid NOT NULL REFERENCES push_tokens (device_id) ON DELETE CASCADE,
        accepted_at_ms bigint NOT NULL
      );
      CREATE INDEX push_tickets_device ON push_tickets (device_id);
    `,
  },
  {
    name: 'sharing/0013-add-push-language',
    // Existing bindings and inserts from the previous Worker use English.
    sql: `
      ALTER TABLE push_tokens ADD COLUMN language text NOT NULL DEFAULT 'en'
        CHECK (language IN ('en', 'zh-Hant'));
    `,
  },
  {
    name: 'sharing/0014-add-notification-settings',
    // The defaults are the settings of a member phone that has changed none
    // (SHARING-453.1): the phones that are member phones already take them, and so do
    // those the Worker deployed before this one admits (ADR-0019).
    sql: `
      ALTER TABLE group_members
        ADD COLUMN notify_join_requests boolean NOT NULL DEFAULT true,
        ADD COLUMN notify_expenses boolean NOT NULL DEFAULT false,
        ADD COLUMN notify_repayments boolean NOT NULL DEFAULT true,
        ADD COLUMN expense_pushed_at_ms bigint,
        ADD COLUMN repayment_pushed_at_ms bigint;
    `,
  },
];
