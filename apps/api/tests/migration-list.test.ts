import { migrations } from '../src/migrations';

// A database has recorded each migration it ran by its place in the list, and refuses a
// list that has another one there. A new database runs the list in any order, so no
// other test tells when one that has merged moves: a new migration goes at the end, in
// the list and here.
test('the migrations that have merged keep their names and their order', () => {
  expect(migrations.map(({ name }) => name)).toEqual([
    'sharing/0001-create-devices',
    'sync/0001-create-groups',
    'sharing/0002-create-invites',
    'sync/0002-create-snapshots',
    'sync/0003-add-snapshot-start-time',
    'sharing/0003-create-join-requests',
    'sharing/0004-create-handovers',
    'sync/0004-add-snapshot-needed-time',
    'sharing/0005-create-key-boxes',
    'sharing/0006-create-replaced-devices',
    'sharing/0007-create-transfers',
    'sharing/0008-create-live-transfers',
    'sharing/0009-drop-transfer-code-tables',
    'sharing/0010-create-group-creations',
    'sync/0005-create-usage-crossings',
    'sharing/0012-add-transfer-digests-and-deleted-groups',
    'sharing/0011-create-push-tokens-and-tickets',
    'sharing/0013-add-push-language',
    'sharing/0014-add-notification-settings',
    'accounts/0001-create-accounts',
  ]);
});
