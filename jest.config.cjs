// Every test runs in the same time zone wherever it runs: west of UTC, where a
// date read as UTC midnight falls on the day before.
process.env.TZ = 'America/Los_Angeles';

module.exports = {
  projects: [
    {
      displayName: 'tooling',
      testEnvironment: 'node',
      testMatch: ['<rootDir>/tests/tooling/**/*.test.cjs'],
    },
    '<rootDir>/apps/api/jest.config.cjs',
    ...require('./apps/mobile/jest.config.cjs').projects,
    '<rootDir>/packages/domain/jest.config.cjs',
  ],
  reporters: [
    'default',
    ['jest-junit', { outputDirectory: '<rootDir>/reports/junit' }],
  ],
  coverageDirectory: '<rootDir>/reports/coverage',
  coverageReporters: ['text', 'json-summary', 'lcov'],
  coverageThreshold: {
    './packages/domain/src/ledger/money.ts': { branches: 100 },
    './packages/domain/src/ledger/percentage.ts': { branches: 100 },
    './packages/domain/src/ledger/proportion.ts': { branches: 100 },
    './packages/domain/src/ledger/parts.ts': { branches: 100 },
    // Measured using acceptance tests alone, so test:traced enforces these too.
    './packages/domain/src/crypto/index.ts': { branches: 100 },
    './packages/domain/src/groups/amounts.ts': { branches: 100 },
    './packages/domain/src/insights/insights.ts': { branches: 99.1 },
    // What is read of a receipt's text (LEDGER-500.1 to LEDGER-519.1 and LEDGER-540.1). Left are
    // guards, and forms that no acceptance test has, such as `- 10.50 -` and `5.00 - 20% off`; the
    // reader's own tests have most of them.
    './packages/domain/src/ledger/receipt-address.ts': { branches: 100 },
    './packages/domain/src/ledger/receipt-dates.ts': { branches: 99.01 },
    './packages/domain/src/ledger/receipt-items.ts': { branches: 100 },
    './packages/domain/src/ledger/receipt-labels.ts': { branches: 100 },
    './packages/domain/src/ledger/receipt-layout.ts': { branches: 96.25 },
    './packages/domain/src/ledger/receipt-level.ts': { branches: 77.77 },
    './packages/domain/src/ledger/receipt-row.ts': { branches: 100 },
    './packages/domain/src/ledger/receipt-store.ts': { branches: 100 },
    './packages/domain/src/ledger/receipt-sum.ts': { branches: 100 },
    './packages/domain/src/ledger/receipt-text.ts': { branches: 97.7 },
    './packages/domain/src/ledger/receipt-total.ts': { branches: 99.17 },
    './packages/domain/src/ledger/receipt-ways.ts': { branches: 88.88 },
    './packages/domain/src/ledger/receipt.ts': { branches: 100 },
    // What is read of a Taiwan e-invoice's codes (LEDGER-595.1 to LEDGER-598.2).
    './packages/domain/src/ledger/invoice.ts': { branches: 100 },
    // What a payment's notifications say of it (LEDGER-705.1 to LEDGER-715.1, LEDGER-763.1), and
    // which ones tell of no payment (LEDGER-759.1).
    './packages/domain/src/ledger/notification-currency.ts': { branches: 100 },
    './packages/domain/src/ledger/notification-no-payment.ts': {
      branches: 100,
    },
    './packages/domain/src/ledger/notification-text.ts': { branches: 100 },
    './packages/domain/src/ledger/notified-payments.ts': { branches: 100 },
    './packages/domain/src/sync/sync.ts': { branches: 100 },
    // The characters no text of an event may hold, and what takes them out of a text field
    // as they are typed (SYNC-468.1, SHELL-76.1).
    './packages/domain/src/sync/text.ts': { branches: 100 },
    // The import decodes every text of an export file, one cut short among them (BACKUP-63.1).
    './packages/domain/src/sync/utf8.ts': { branches: 100 },
    // Checks imported amounts and keeps the latest sync stamp across an import.
    './apps/mobile/src/backup/import.ts': { branches: 100 },
    './apps/mobile/src/categories/display.ts': { branches: 91.66 },
    './packages/domain/src/categories/categories.ts': { branches: 100 },
    './apps/mobile/src/categories/migrations.ts': { branches: 100 },
    './apps/mobile/src/backup/category-names.ts': { branches: 100 },
    './apps/mobile/src/groups/group-card.tsx': { branches: 85.71 },
    './apps/mobile/src/groups/join-request-cards.tsx': { branches: 86.36 },
    './apps/mobile/src/groups/group-screen.tsx': { branches: 98.03 },
    // A group's Deleted Expenses and what this phone has seen of them (GROUPS-174.2 to
    // LEDGER-244.4).
    './apps/mobile/src/ledger/deleted.ts': { branches: 100 },
    './apps/mobile/src/ledger/deleted-expenses-screen.tsx': { branches: 100 },
    './apps/mobile/src/ledger/use-deleted-expenses.ts': { branches: 100 },
    // Android's list dialog of a more_vert menu (SHELL-48.3).
    './apps/mobile/src/ui/list-dialog.android.tsx': { branches: 100 },
    './apps/mobile/src/groups/group-summary.tsx': { branches: 90 },
    './apps/mobile/src/groups/groups-screen.tsx': { branches: 100 },
    './apps/mobile/src/groups/balances-screen.tsx': { branches: 100 },
    './apps/mobile/src/groups/format-balance.ts': { branches: 100 },
    './apps/mobile/src/ledger/expenses.ts': { branches: 98.06 },
    './apps/mobile/src/ledger/list-filter.ts': { branches: 100 },
    './apps/mobile/src/ledger/expense-form-screen.tsx': { branches: 99.16 },
    './apps/mobile/src/ledger/use-expense-form.ts': { branches: 96.81 },
    // An expense's store on the form and the details (LEDGER-252.3 to LEDGER-278.1), and its
    // short address in the Store menu (LEDGER-480.1 to LEDGER-486.1).
    './apps/mobile/src/ledger/store-field.tsx': { branches: 98.57 },
    // What each payer of a group's expense pays, and the fields that take it (LEDGER-249.1
    // to LEDGER-251.1).
    './apps/mobile/src/ledger/payer-amounts.ts': { branches: 100 },
    './apps/mobile/src/ledger/payer-fields.tsx': { branches: 100 },
    './apps/mobile/src/ledger/percentage-fields.tsx': { branches: 100 },
    './apps/mobile/src/ledger/split.ts': { branches: 99.47 },
    './apps/mobile/src/ledger/item-fields.tsx': { branches: 100 },
    './apps/mobile/src/ledger/personal-items.ts': { branches: 100 },
    // What a scan's items leave in doubt (LEDGER-617.1, LEDGER-618.1).
    './apps/mobile/src/ledger/scanned-items.ts': { branches: 100 },
    './apps/mobile/src/ledger/use-payer-cursor.ts': { branches: 75 },
    './apps/mobile/src/ledger/use-expenses.ts': { branches: 100 },
    './apps/mobile/src/ledger/expense-screen.tsx': { branches: 100 },
    './apps/mobile/src/ledger/expenses-screen.tsx': { branches: 100 },
    // What a list shows, counts and totals, and the sums of each group's amounts, which the
    // phone's database works out (ADR-0053).
    './apps/mobile/src/ledger/expense-list.ts': { branches: 100 },
    './apps/mobile/src/groups/group-amounts.ts': { branches: 100 },
    // Which pending payments the expenses take off (LEDGER-720.2, LEDGER-721.1).
    './apps/mobile/src/ledger/pending-payments.ts': { branches: 100 },
    // What New Expense holds as it opens from a payment (LEDGER-730.1 to LEDGER-737.1).
    './apps/mobile/src/ledger/payment-draft.ts': { branches: 100 },
    './apps/mobile/src/ledger/use-payment-to-enter.ts': { branches: 100 },
    // Repayments (ADR-0058): storing one, changing it, its trash and its place among a group's
    // cards; New Repayment and Edit Repayment; and a repayment's details. Left are guards no
    // acceptance test reaches: a group or a repayment gone under a save, a move to the trash or
    // back that changes nothing, and a press while a save runs.
    './apps/mobile/src/ledger/repayments.ts': { branches: 97.56 },
    './apps/mobile/src/ledger/repayment-form-screen.tsx': { branches: 96.2 },
    './apps/mobile/src/ledger/repayment-screen.tsx': { branches: 100 },
    // Repayments in a shared ledger (#319): the merged record stored as the group's repayment,
    // the phone's own money change and its mark, the records of repayments an older build kept,
    // the review block, and what the two-phone tests call. No acceptance test takes back an event
    // that completes a record.
    './apps/mobile/src/ledger/merged-repayment.ts': { branches: 98.27 },
    './apps/mobile/src/sync/own-repayment-money.ts': { branches: 100 },
    './apps/mobile/src/sync/repayment-records.ts': { branches: 100 },
    './apps/mobile/src/ledger/repayment-review-block.tsx': { branches: 100 },
    './apps/mobile/src/ledger/repayment-changes.ts': { branches: 100 },
    // Offline sync: what writes a shared ledger's changes as events and applies the
    // events received, in the sync capability and in the capabilities whose tables it changes.
    './apps/mobile/src/sync/apply.ts': { branches: 100 },
    './apps/mobile/src/sync/index.ts': { branches: 90 },
    './apps/mobile/src/sync/positions.ts': { branches: 75 },
    './apps/mobile/src/sync/records.ts': { branches: 98.79 },
    './apps/mobile/src/sync/use-synced-focus-effect.ts': { branches: 100 },
    // The mark of an expense whose money another phone replaced (ADR-0029): what keeps the
    // phone's own money change and raises the mark, what settles it, and what shows it.
    // No acceptance test presses Use Mine on an expense that is settled already, which
    // review.ts leaves alone, nor holds a button down, which draws it pressed.
    './apps/mobile/src/sync/own-money.ts': { branches: 100 },
    './apps/mobile/src/sync/pending-money.ts': { branches: 92.85 },
    './apps/mobile/src/ledger/review.ts': { branches: 75 },
    './apps/mobile/src/ledger/review-block.tsx': { branches: 95.83 },
    './apps/mobile/src/ledger/review-mark.tsx': { branches: 100 },
    './apps/mobile/src/groups/review-button.tsx': { branches: 90 },
    // Possible duplicates (ADR-0035): the pairing rule, the ledger read and save, and the card.
    './packages/domain/src/sync/duplicates.ts': { branches: 95 },
    './apps/mobile/src/sync/duplicates.ts': { branches: 100 },
    './apps/mobile/src/ledger/expense-card.tsx': { branches: 97.29 },
    // The phone's sync with the API (ADR-0027): the loop, what its requests share, its
    // tables, the check of unsent stamps, and what starts a sync and shows its notices.
    // Measured with the tests against the API (`*-api.test.*`), which need Docker.
    './apps/mobile/src/sync/loop.ts': { branches: 100 },
    './apps/mobile/src/sync/notices.ts': { branches: 100 },
    './apps/mobile/src/sync/transport.ts': { branches: 100 },
    './apps/mobile/src/shell/migrations.ts': { branches: 100 },
    './apps/mobile/src/sync/migrations.ts': { branches: 100 },
    './apps/mobile/src/sync/stamps.ts': { branches: 98.33 },
    './apps/mobile/src/sync/upload-state.ts': { branches: 100 },
    './apps/mobile/src/sync/write-order.ts': { branches: 94.04 },
    // What reads a stored record, a received result or an own money change, with JSON.parse
    // as the backup import judges it, for every read of one in sync and in the ledger (#402).
    './apps/mobile/src/sync/stored-json.ts': { branches: 100 },
    // Stores the app before #314 left unsent (SYNC-411.4). The ledger a test loses mid-sync is one
    // that becomes a read-only copy.
    './apps/mobile/src/sync/kept-stores.ts': { branches: 100 },
    // Ways the app before #326 left unsent (SYNC-437.2), written in the same transaction.
    './apps/mobile/src/sync/kept-splits.ts': { branches: 100 },
    './apps/mobile/src/sync/use-sync-notices.ts': { branches: 87.5 },
    './apps/mobile/src/sync/use-sync-triggers.ts': { branches: 100 },
    './apps/mobile/src/ledger/merged-expense.ts': { branches: 100 },
    './apps/mobile/src/ledger/trash.ts': { branches: 95 },
    // The trash's Undo notice, and Undo on a group that became a read-only copy (LEDGER-391.3,
    // LEDGER-392.3). Left are guards no acceptance test reaches: the provider missing, a screen
    // reader turned on with no notice or before the first read of it, and a failed write after
    // the app closed.
    './apps/mobile/src/ledger/trash-provider.tsx': { branches: 94.73 },
    './apps/mobile/src/categories/merged-category.ts': { branches: 100 },
    './apps/mobile/src/categories/repository.ts': { branches: 96.51 },
    './apps/mobile/src/groups/index.ts': { branches: 82.69 },
    // Device identity and signed requests: what lets a phone reach the API that a shared
    // ledger syncs through, and what the API checks before it takes anything (ADR-0015,
    // ADR-0022).
    './packages/domain/src/api/signed-request.ts': { branches: 100 },
    './packages/domain/src/api/join-requests.ts': { branches: 100 },
    './apps/api/src/node.ts': { branches: 69.44 },
    './apps/api/src/sharing/devices.ts': { branches: 100 },
    './apps/api/src/sharing/invite-routes.ts': { branches: 100 },
    './apps/api/src/sharing/ip.ts': { branches: 93.87 },
    './apps/api/src/sharing/join-requests.ts': { branches: 100 },
    './apps/api/src/sharing/request-body.ts': { branches: 100 },
    './apps/api/src/sharing/signed-requests.ts': { branches: 100 },
    './apps/mobile/src/sharing/api-request.ts': { branches: 100 },
    './apps/mobile/src/sharing/device-identity.ts': { branches: 100 },
    // Who is signed in on a member's phone, and what the other members' phones make of the
    // proof of a sign-in (ADR-0103): the account codes, RS256 with the provider's keys and
    // where the phone gets those, the check by the roster, and the event of a sync.
    './packages/domain/src/crypto/base64url.ts': { branches: 100 },
    './packages/domain/src/crypto/rs256.ts': { branches: 100 },
    './packages/domain/src/crypto/sign-in.ts': { branches: 100 },
    './packages/domain/src/crypto/sign-in-proof.ts': { branches: 100 },
    './apps/mobile/src/accounts/provider-keys.ts': { branches: 100 },
    './apps/mobile/src/accounts/sign-in-proof.ts': { branches: 100 },
    './apps/mobile/src/sync/own-account.ts': { branches: 100 },
    // Invite links, join requests and the sync records that carry links between phones.
    './apps/mobile/src/sharing/group-key.ts': { branches: 100 },
    './apps/mobile/src/sharing/invite-api.ts': { branches: 89.18 },
    './apps/mobile/src/sharing/invite-card.ts': { branches: 100 },
    './apps/mobile/src/sharing/invite-link-sheet.tsx': { branches: 100 },
    './apps/mobile/src/sharing/invite-sheet.tsx': { branches: 88.05 },
    './apps/mobile/src/sharing/invites.ts': { branches: 95.45 },
    './apps/mobile/src/sharing/join-form.tsx': { branches: 95.55 },
    './apps/mobile/src/sharing/join-invite.ts': { branches: 100 },
    './apps/mobile/src/sharing/join-requests.ts': { branches: 96.38 },
    './apps/mobile/src/sharing/join-state.tsx': { branches: 100 },
    './apps/mobile/src/sharing/own-requests.ts': { branches: 100 },
    './apps/mobile/src/sharing/refresh-invite-card.ts': { branches: 96.87 },
    './apps/mobile/src/sharing/use-join-group.ts': { branches: 92.3 },
    './apps/mobile/src/sync/invites.ts': { branches: 75 },
    // Admitting a phone (ADR-0039): the roster, the API's four requests about a join request,
    // and what the member's phone and the applicant's phone do with them, also when the
    // applicant's data is replaced meanwhile. No acceptance test takes the API's address or
    // the phone's identity away in the middle of an approval, makes an applicant's name too
    // long for an event, or holds a request's row down.
    './packages/domain/src/api/join-decisions.ts': { branches: 100 },
    './apps/api/src/sharing/decision-routes.ts': { branches: 100 },
    './apps/api/src/sharing/join-decisions.ts': { branches: 100 },
    './apps/mobile/src/sync/roster.ts': { branches: 100 },
    './apps/mobile/src/sharing/join-decisions.ts': { branches: 95.49 },
    './apps/mobile/src/sharing/replaced-while-joining.ts': { branches: 100 },
    './apps/mobile/src/sharing/received-requests.ts': { branches: 97.05 },
    './apps/mobile/src/groups/join-requests.tsx': { branches: 95 },
    // The event API: what stores a shared ledger's events, numbers them and hands them
    // out, and the checks of its bodies that the phone and the API share (ADR-0016,
    // ADR-0024).
    './packages/domain/src/api/group-events.ts': { branches: 100 },
    './apps/api/src/sync/groups.ts': { branches: 100 },
    './apps/api/src/sync/routes.ts': { branches: 100 },
    './apps/api/src/cleanup.ts': { branches: 100 },
    './apps/api/src/migrations.ts': { branches: 100 },
    './apps/api/src/sync/migrations.ts': { branches: 100 },
    // The database's usage (ADR-0065): what measures it, refuses a new group and tells
    // the owner, and how the Worker next to the database opens the issue and sends the
    // email. Left in workers-notices.ts is a Worker without its token, repository or
    // assignee, which no acceptance test deploys: tests/sync/database-usage.test.ts does.
    './apps/api/src/sync/database-usage.ts': { branches: 100 },
    './apps/api/src/workers-notices.ts': { branches: 92.85 },
    // The traced tests call scheduled and fetch. This entry file's one branch is whether
    // the Cron trigger ends with an error (SYNC-464.1): what its fetch decides is in
    // workers-between.ts.
    './apps/api/src/workers.ts': { branches: 100 },
    // What workers.ts and the Worker in front of it say to each other (ADR-0064), which
    // the traced run loads through workers.ts and no acceptance test runs: they reach the
    // app on Node. tests/workers-front.test.ts runs it, and tests/entries.test.ts and
    // tests/rooms-check.test.ts run it in workerd. workers-front.ts has no line here: no
    // acceptance test loads it, and a path the traced run has no data for fails it.
    './apps/api/src/workers-between.ts': { branches: 0 },
    // Encrypted ledger snapshots (ADR-0028). The non-acceptance tests also exercise
    // damaged local records and an uploader that has lost its signing identity.
    './packages/domain/src/api/wire.ts': { branches: 100 },
    './packages/domain/src/api/group-snapshots.ts': { branches: 100 },
    './packages/domain/src/sync/snapshot.ts': { branches: 100 },
    './apps/api/src/sync/snapshots.ts': { branches: 100 },
    './apps/mobile/src/sync/snapshot-ledger.ts': { branches: 98.3 },
    './apps/mobile/src/sync/snapshots.ts': { branches: 99.01 },
    // A phone's own event that no phone applies (ADR-0043): what keeps the result of what
    // it has received, takes the refused event back and keeps the notices, and the sheet
    // that lists them. No acceptance test dismisses a notice that is gone already.
    './apps/mobile/src/sync/undo-refused.ts': { branches: 94.36 },
    './apps/mobile/src/sync/unapplied.ts': { branches: 90 },
    './apps/mobile/src/groups/unapplied-screen.tsx': { branches: 96.33 },
    // Taking a device out of a group (ADR-0041, ADR-0042): the API's rotation, leave and
    // key boxes, the phone's rotation and the keys it fetches, removing and leaving, the
    // read-only copy with its deletion, the keys of a join that has not finished, and what
    // got its paths on the screens: Members, the group a screen reads, the import's check,
    // and the categories of a copy.
    // The branches left are guards: an identity, an address, a group or a record that is gone in
    // the middle, a malformed answer, an event that fails its own check, a group that is
    // no copy handed to the deletion, a press while another action runs, a screen closed
    // before its read ends, and a button or a row held down.
    './packages/domain/src/api/group-rotation.ts': { branches: 100 },
    './packages/domain/src/api/group-takeover.ts': { branches: 100 },
    './apps/api/src/sharing/removal.ts': { branches: 100 },
    './apps/api/src/sharing/removal-routes.ts': { branches: 100 },
    './apps/mobile/src/sync/key-rotation.ts': { branches: 92.9 },
    './apps/mobile/src/sync/read-only-copy.ts': { branches: 93.75 },
    './apps/mobile/src/sharing/removal.ts': { branches: 92.1 },
    './apps/mobile/src/sharing/join-keys.ts': { branches: 100 },
    './apps/mobile/src/groups/copy-banner.tsx': { branches: 90 },
    './apps/mobile/src/groups/members-screen.tsx': { branches: 90.56 },
    './apps/mobile/src/groups/use-group.ts': { branches: 91.3 },
    './apps/mobile/src/backup/use-backup.ts': { branches: 96.15 },
    './apps/mobile/src/categories/manage-categories-screen.tsx': {
      branches: 91.86,
    },
    // What a read-only copy refuses when saved, its name, members and categories, with the
    // alert and the forms that show it, and the repayments a group does not have whole,
    // which an import counts (#377). Left in unsent-repayments.ts is a unit an uploaded event
    // carries under an unsent event that is based on nothing: no acceptance test builds it,
    // and tests/sync/unsent-repayments.test.ts does. Left in the forms are guards from
    // before: a save that fails for another reason, a press or a key while a save runs, a
    // form closed before its save ends, and an edited category whose colour is not in the
    // palette.
    './apps/mobile/src/sync/unsent-repayments.ts': { branches: 95.83 },
    './apps/mobile/src/groups/read-only-copy-alert.ts': { branches: 100 },
    './apps/mobile/src/groups/group-name-screen.tsx': { branches: 91.66 },
    './apps/mobile/src/categories/category-form.tsx': { branches: 92.75 },
    // Moving a phone from a QR code the new phone shows (ADR-0050, ADR-0051): the pairing
    // code, the digits and the bundle, the API's transfers and the rules of their room,
    // the Node room, the two sides of the move on the phone, the request that finishes
    // it, and Move to a New Phone. Left are guards no acceptance test reaches: a byte past
    // ASCII in a bundle's keys, a failure inside the finish's transaction that is no
    // refusal, an upgrade whose socket or room is gone before it is done, an identity or
    // a key gone from under a move or a waiting ledger, a request that is not sent, a
    // Cancel between two steps, a press while a move runs, and a provider used outside
    // its tree. The Durable Object of workers-room.ts runs only in workerd, where
    // tests/rooms-check.test.ts sends it the room's scenarios; Jest measures none of it,
    // and since only workers-front.ts imports it (ADR-0064) no acceptance test loads it,
    // so it has no line here: its line was 0, and a path the traced run has no data for
    // fails it.
    './packages/domain/src/api/transfers.ts': { branches: 100 },
    './packages/domain/src/crypto/transfer.ts': { branches: 97.67 },
    './apps/api/src/sharing/transfers.ts': { branches: 98.64 },
    './apps/api/src/sharing/transfer-routes.ts': { branches: 100 },
    './apps/api/src/sharing/transfer-room.ts': { branches: 100 },
    './apps/api/src/node-room.ts': { branches: 81.25 },
    './apps/mobile/src/sharing/move.ts': { branches: 94.89 },
    './apps/mobile/src/sharing/signed-socket.ts': { branches: 83.33 },
    './apps/mobile/src/sharing/transfer-finish.ts': { branches: 92.1 },
    './apps/mobile/src/sharing/move-provider.tsx': { branches: 88.88 },
    './apps/mobile/src/sharing/move-screen.tsx': { branches: 97.91 },
    './apps/mobile/src/sharing/move-scanner.tsx': { branches: 100 },
    './apps/mobile/src/sync/replacements.ts': { branches: 100 },
    // Payments that a Shortcuts automation or Android's listener recorded, stored also around an
    // import or a move that replaces the data (ADR-0097, BACKUP-120.1 to BACKUP-122.2). No
    // acceptance test taps "Replace" once the payments are stored and their files still there:
    // tests/ledger/waiting-payments.test.ts does.
    './apps/mobile/src/ledger/waiting-payments.ts': { branches: 97.72 },
    // The doorbell (ADR-0052), part of offline sync: the paths and notices both sides
    // share, a group's room and the routes that connect to it, what a request tells the
    // room, and the phone's connections and what starts them. Left are guards no
    // acceptance test reaches: a HEAD of a socket's path, and a doorbell stopped or a
    // connection ended while it read the identity, signed or waited for a list.
    './packages/domain/src/api/group-rooms.ts': { branches: 100 },
    './apps/api/src/sync/group-room.ts': { branches: 100 },
    './apps/api/src/sync/room-news.ts': { branches: 100 },
    './apps/api/src/sync/room-routes.ts': { branches: 90.9 },
    './apps/mobile/src/sharing/doorbell.ts': { branches: 95.65 },
    './apps/mobile/src/sharing/doorbell-signal.ts': { branches: 100 },
    './apps/mobile/src/sharing/join-questions.ts': { branches: 100 },
    './apps/mobile/src/sharing/use-doorbell.ts': { branches: 100 },
    // Pushes of new expenses and repayments (ADR-0077): the kinds an upload says it brings,
    // which the phone works out in one place, whom the API pushes them to and how often, and
    // each member phone's settings, with the section of Members that shows them. Left are
    // guards no acceptance test reaches: an answer of Expo that is no object, settings
    // that come after Members asked again or closed, and a button held down.
    './packages/domain/src/api/notification-settings.ts': { branches: 100 },
    './apps/api/src/sharing/push.ts': { branches: 97.91 },
    './apps/api/src/sharing/notification-routes.ts': { branches: 100 },
    './apps/mobile/src/sync/added-kinds.ts': { branches: 100 },
    './apps/mobile/src/sharing/notification-settings.ts': { branches: 100 },
    './apps/mobile/src/groups/notification-section.tsx': { branches: 95.83 },
  },
  testTimeout: 15000,
};
