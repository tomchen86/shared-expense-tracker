import type { Migration } from '../database/migrate';

/**
 * What the API keeps about an account (ACCOUNTS-27.1), and nothing else: the provider, its
 * ID for the person (the `sub` of its tokens), the linked phone, and when the provider
 * issued the token of the last sign-in.
 *
 * The two unique rules hold an account to one phone and a phone to one account, whatever
 * the code does (ACCOUNTS-9.1).
 */
export const accountsMigrations: readonly Migration[] = [
  {
    name: 'accounts/0001-create-accounts',
    sql: `
      CREATE TABLE accounts (
        provider text NOT NULL,
        subject text NOT NULL,
        device_id uuid NOT NULL UNIQUE REFERENCES devices (id) ON DELETE CASCADE,
        signed_in_at_ms bigint NOT NULL,
        PRIMARY KEY (provider, subject)
      );
    `,
  },
];
