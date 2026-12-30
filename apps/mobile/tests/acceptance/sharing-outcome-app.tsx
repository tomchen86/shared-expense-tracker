import { Buffer } from 'node:buffer';
import { randomBytes, randomUUID } from 'node:crypto';
import {
  boxPublicKey,
  deriveKey,
  encrypt,
  sealBox,
} from '@shared-expense/domain/crypto';
import { within } from '@testing-library/react-native';
import { expectClosed, pressOnBar } from './group-details-app';
import { isColor } from './ledger-list-filter-app';
import { leaveAndComeBack } from './ledger-list-period-app';
import { T, fromHex, requestsReceived, toHex, utf8 } from './sharing-app';
import {
  approvedOnApi,
  cardOnApi,
  laterSnapshotOnApi,
  rejectedOnApi,
  removedOnApi,
  type Handover,
  type StoredSnapshot,
} from './sharing-invite-app';
import {
  BLAKE_ID,
  BRISBANE_CARD,
  BRISBANE_ID,
  CASEY_ID,
  CODE_A,
  S,
  TAYLOR_ID,
  TAYLORS_PHONE,
  TITLE,
  expectState,
  joinButton,
  joinContent,
  joinLines,
  joinSettles,
  lastRequest,
  sealedCard,
  sendings,
} from './sharing-join-app';
import { iconsIn } from './shell-actions-app';
import { settle } from './shell-appearance-app';
import { nativeViews } from './shell-tabs-app';
import { modifiersOf, swiftLabel, swiftViews } from './swift-menu-app';

type HostView = ReturnType<typeof nativeViews>[number];

// The screen tests of learning the answer start the whole app on Dana's phone, as the
// join tests do (sharing-join-app), with a request it has sent. They stand in for the
// member's phone that answers it: the request is taken off the API, or the API is given
// the handover and the snapshot an approving phone uploads (SHARING-195.3 to 198.1), put
// together here as docs/specs/sharing/spec.md words them.

export const WAITING_CARD = 'Waiting for approval';
export const NOT_SENT_CARD = 'Not sent';
export const CHOOSE_CARD = 'Choose again';
export const APPROVED_CARD = 'Approved';
export const DECLINED_CARD = 'Request declined';
export const INVALID_CARD = 'Invite no longer valid';

export const CHOOSE_AGAIN =
  'Choose again. Your earlier choice is no longer available.';
// What Join Group shows for a request to join Brisbane whose answer has come, all its lines.
export const DECLINED = [
  'Request Declined',
  'A member of “Brisbane” declined your request.',
  'OK',
];
export const INVALID = [
  'Invite No Longer Valid',
  'The invite to “Brisbane” has expired or was turned off. Ask a member for a new link.',
  'OK',
];
export const APPROVED = 'Approved';
export const FINISHING = 'Joining “Brisbane”…';
export const FINISH_OFFLINE =
  'Connect to the internet to finish joining “Brisbane”.';
export const FINISH_UPDATE = 'Update the app to finish joining “Brisbane”.';
export const FINISH_FAILED =
  'Unable to finish joining “Brisbane”. Try again later.';
export const ALREADY_IN = 'This phone is already in this group.';

// The same states, for a test that only needs to know which of them shows (expectState).

export const expectDeclined = () => expectState(DECLINED[0], 'Brisbane', 'OK');
export const expectInvalid = () => expectState(INVALID[0], 'Brisbane', 'OK');

/** Approved, but something went wrong before the phone had joined. */
export function expectUnfinished() {
  expect(joinLines()).toEqual([APPROVED, FINISH_FAILED, 'Try Again']);
}

/** The colors a symbol is given: its own, and through SwiftUI's modifiers its own or those of a view around it. */
function colorsOf(symbol: HostView): unknown[] {
  const colors = [symbol.props.tintColor, symbol.props.tint];
  for (let view: HostView | null = symbol; view; view = view.parent)
    for (const { $type, style, color } of modifiersOf(view) as {
      $type: string;
      style?: { type?: string; style?: string; color?: unknown };
      color?: unknown;
    }[])
      if (/^(foregroundStyle|foregroundColor|tint)$/.test($type))
        colors.push(color, style, style?.color, style?.style);
  return colors;
}

/**
 * The symbols Join Group's content draws, top to bottom, whatever draws them: their names
 * on `platform`, and whether each has the color `secondary`, which SwiftUI also knows by
 * the name "secondary".
 */
export function symbolsShown(
  platform: 'ios' | 'android',
  secondary: unknown,
  title = TITLE,
) {
  return joinContent(title).flatMap((content) => [
    ...iconsIn(content, platform).map(({ name, color, view }) => ({
      name,
      isSecondary: isColor(color, secondary),
      view,
    })),
    ...swiftViews('systemName', content).map((view) => ({
      name: String(view.props.systemName),
      isSecondary: colorsOf(view).some(
        (color) => color === 'secondary' || isColor(color, secondary),
      ),
      view,
    })),
  ]);
}

/** Whether a view, or one around it, keeps what it draws from a screen reader. */
function isHiddenFromReaders(symbol: HostView) {
  for (let view: HostView | null = symbol; view; view = view.parent)
    if (
      view.props['aria-hidden'] === true ||
      view.props.accessibilityElementsHidden === true ||
      (modifiersOf(view) as { $type?: string; hidden?: boolean }[]).some(
        ({ $type, hidden }) =>
          $type === 'accessibilityHidden' && hidden !== false,
      )
    )
      return true;
  return false;
}

/**
 * What a screen reader finds in Join Group's content besides its lines and its buttons: an
 * image, a symbol of SwiftUI, which iOS names by itself, or a view with a name of its own.
 */
export const readBesidesTheLines = (title = TITLE) =>
  joinContent(title).flatMap((content) => [
    ...within(content)
      .queryAllByRole(/^ima?ge?$/)
      .map(() => 'an image'),
    ...swiftViews('systemName', content)
      .filter((view) => !isHiddenFromReaders(view))
      .map((view) => `the symbol ${String(view.props.systemName)}`),
    ...[
      ...within(content)
        .queryAllByLabelText(/./)
        .map((view) =>
          String(view.props.accessibilityLabel ?? view.props['aria-label']),
        ),
      ...nativeViews(/ExpoUI/, content).map((view) => swiftLabel(view)),
    ].filter(
      (name) =>
        name !== undefined &&
        !joinLines(title).includes(name) &&
        joinButton(name, title) === undefined,
    ),
  ]);

const HANDOVER = 'shared-expense/invite/handover/v1';
const SNAPSHOT = 'shared-expense/snapshot/v1';

/** The member's phone that approves: its X25519 secret key, and the user it belongs to. */
const TAYLOR_BOX = new Uint8Array(32).fill(7);
export const TAYLOR_USER = '8f14e45f-ceea-467f-a0e6-1f2b3c4d5e6f';
/** Brisbane's group key of key epoch 1. */
export const GROUP_KEY = new Uint8Array(32).fill(9);
/** The member that is added for a phone that asked to be a new member. */
export const NEW_MEMBER_ID = '2a7d5c1b-9e3f-4b6a-8c0d-1e2f3a4b5c6d';
export const UNCATEGORIZED = '0b1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e';

/** The requests that ask what became of a join request. */
export const asked = () =>
  requestsReceived().filter(
    ({ method, path }) =>
      method === 'GET' && /^\/invites\/[^/?]+\/request$/.test(path),
  );

/** The app is left and opened again, which asks about every request it holds (SHARING-210.2). */
export async function comesBack() {
  await leaveAndComeBack();
  await joinSettles();
  await settle();
}

/** Closes Join Group with Close. */
export async function closeJoin() {
  await pressOnBar(TITLE, 'Close');
  await expectClosed(TITLE);
}

/** The device ID of the phone, as its last join request carried it. */
export const phoneDevice = () => sendings().at(-1)!.deviceId!;

/** A member rejects the phone's request. */
export const memberRejects = (code = CODE_A) =>
  rejectedOnApi(code, phoneDevice());

/** A member removes the phone from Brisbane: the API counts it as a member device no more. */
export const memberRemovesThePhone = () =>
  removedOnApi(BRISBANE_ID, phoneDevice());

/** A member's phone uploads a new card for Brisbane's invite: the card of the scenarios with these changes, and fields of `more` besides. */
export function cardBecomes(
  members: typeof BRISBANE_CARD.members,
  name = BRISBANE_CARD.name,
  more: Record<string, unknown> = {},
) {
  cardOnApi(CODE_A, sealedCard(CODE_A, S, { name, members, ...more }));
}

const stamp = (counter: number) => ({ ms: T, counter, device: TAYLORS_PHONE });

const whole = (
  type: string,
  id: string,
  values: Record<string, unknown>,
  counter: number,
  seeded = true,
) => ({
  type,
  id,
  units: Object.fromEntries(
    Object.entries(values).map(([unit, value]) => [
      unit,
      { value, stamp: stamp(counter) },
    ]),
  ),
  created: stamp(counter),
  seeded,
});

export interface ApprovalChanges {
  /** Include a Shopping record and have the sender identify it as a default or a manual name. */
  shopping?: 'Shopping' | { template: string };
  /** The key the snapshot is sealed with, when it is not the one in the box. */
  snapshotKey?: Uint8Array;
  /** The secret the box's salt is derived from, when it is not the invite's. */
  boxSecret?: string;
  /** What the box holds, when it is not the group key of key epoch 1. */
  boxContent?: unknown;
  /** Changes to the handover the API hands out. */
  handover?: Partial<Handover>;
  /** The first byte of the box, or of the snapshot's chunk, when it is not `01`. */
  boxVersion?: string;
  snapshotVersion?: string;
  /** Records to leave out of the snapshot, by their type and ID. */
  without?: string[];
  /** Changes to the roster entry of the phone itself. */
  ownEntry?: Record<string, unknown>;
  /** Changes to the roster entry of the phone that approves. */
  approverEntry?: Record<string, unknown>;
  /** Whether the member the phone is to be was removed from the group. */
  memberRemoved?: boolean;
  /** Whether one bit of the box is changed after it was sealed. */
  boxChanged?: boolean;
  /** Whether the API stores a snapshot at all. */
  snapshot?: boolean;
  /** The group the phone is approved for, when it is not Brisbane of the scenarios: one whose ID the phone already holds. */
  groupId?: string;
  /** Expenses the snapshot holds besides its other records, each written by the approving phone, by its ID and units. */
  expenses?: {
    id: string;
    units: Record<string, unknown>;
    seeded?: boolean;
    createdBy?: string;
    titleBy?: string;
  }[];
  /** Repayments the snapshot holds, each written by the approving phone, by its ID and units. */
  repayments?: { id: string; units: Record<string, unknown> }[];
  /** Records the snapshot holds as deleted for good (SYNC-13.1), by their type and ID. */
  tombstones?: string[];
  /** The milliseconds of the stamp of the group's name in the snapshot, when they are not T. */
  nameStampedAt?: number;
}

/**
 * A member's phone approves the phone's last request, as SHARING-195.3 to 198.1 have it:
 * the API holds a box for the phone and a snapshot of Brisbane whose roster names the
 * approving phone and this one. `changes` make it an approval a working app never sends.
 */
export function memberApproves(changes: ApprovalChanges = {}) {
  const device = phoneDevice();
  const request = lastRequest();
  const groupId = changes.groupId ?? BRISBANE_ID;
  const senderKey = toHex(boxPublicKey(TAYLOR_BOX));
  const sealedBox = toHex(
    sealBox({
      senderSecretKey: TAYLOR_BOX,
      recipientPublicKey: fromHex(request.boxKey),
      context: utf8([HANDOVER, CODE_A, groupId, '1'].join('\n')),
      salt: deriveKey({
        secret: new Uint8Array(
          Buffer.from(changes.boxSecret ?? S, 'base64url'),
        ),
        purpose: HANDOVER,
      }),
      nonce: new Uint8Array(randomBytes(24)),
      plaintext: utf8(
        JSON.stringify(
          changes.boxContent ?? {
            keys: [{ epoch: 1, key: toHex(GROUP_KEY) }],
          },
        ),
      ),
    }),
  );
  // The last byte with its lowest bit turned over, when the box is to be a changed one.
  const box = changes.boxChanged
    ? sealedBox.slice(0, -2) +
      (parseInt(sealedBox.slice(-2), 16) ^ 1).toString(16).padStart(2, '0')
    : sealedBox;
  approvedOnApi(
    CODE_A,
    device,
    {
      groupId,
      deviceId: TAYLORS_PHONE,
      senderKey,
      epoch: 1,
      box: (changes.boxVersion ?? box.slice(0, 2)) + box.slice(2),
      ...changes.handover,
    },
    changes.snapshot === false ? undefined : snapshotOf(changes, 0),
  );
}

/**
 * Later, a member's phone uploads a snapshot of Brisbane that covers the events up to
 * `sequence`, and the API has cleared those events: the phone's next download is told it
 * needs a snapshot (SYNC-136.2), and takes this one in (SYNC-164.2). `changes` say what
 * it holds besides the approval's records, as for memberApproves.
 */
export function memberUploadsSnapshot(
  sequence: number,
  changes: ApprovalChanges = {},
) {
  laterSnapshotOnApi(
    changes.groupId ?? BRISBANE_ID,
    snapshotOf(changes, sequence),
  );
}

/** The snapshot of Brisbane an approving phone uploads, as memberApproves describes it, covering the events up to `sequence`. */
function snapshotOf(changes: ApprovalChanges, sequence: number) {
  const device = phoneDevice();
  const request = lastRequest();
  const mine = request.memberId ?? NEW_MEMBER_ID;
  const senderKey = toHex(boxPublicKey(TAYLOR_BOX));
  const groupId = changes.groupId ?? BRISBANE_ID;
  const named = whole('group', groupId, { name: 'Brisbane' }, 0);
  named.units.name.stamp.ms = changes.nameStampedAt ?? T;
  const records = [
    named,
    ...(changes.shopping
      ? [
          whole(
            'category',
            'cat-shop',
            {
              name: changes.shopping,
              color: '#00ACC1',
              archived: false,
            },
            500,
          ),
        ]
      : []),
    whole(
      'category',
      UNCATEGORIZED,
      { name: 'Uncategorized', color: '#757575', archived: false },
      1,
    ),
    whole('member', TAYLOR_ID, { name: 'Taylor', removed: false }, 2),
    whole('member', CASEY_ID, { name: 'Casey', removed: false }, 3),
    whole('member', BLAKE_ID, { name: 'Blake', removed: false }, 4),
    ...(request.memberId === null
      ? [
          whole(
            'member',
            NEW_MEMBER_ID,
            { name: request.name, removed: false },
            6,
            false,
          ),
        ]
      : []),
    whole(
      'device',
      TAYLORS_PHONE,
      {
        member: {
          memberId: TAYLOR_ID,
          userId: TAYLOR_USER,
          boxKey: senderKey,
          ...changes.approverEntry,
        },
      },
      5,
      false,
    ),
    whole(
      'device',
      device,
      {
        member: {
          memberId: mine,
          userId: request.userId,
          boxKey: request.boxKey,
          ...changes.ownEntry,
        },
      },
      7,
      false,
    ),
    ...(changes.expenses ?? []).map(
      ({ id, units, seeded, createdBy, titleBy }, index) => {
        const record = whole('expense', id, units, 8 + index, seeded ?? false);
        if (createdBy) record.created.device = createdBy;
        if (titleBy) record.units.title.stamp.device = titleBy;
        return record;
      },
    ),
    ...(changes.repayments ?? []).map(({ id, units }, index) =>
      whole('repayment', id, units, 100 + index, false),
    ),
    ...(changes.tombstones ?? []).map((each, index) => {
      const [type, id] = each.split(' ');
      return {
        type,
        id,
        units: {} as ReturnType<typeof whole>['units'],
        created: stamp(100 + index),
        seeded: false,
        deleted: stamp(200 + index),
      };
    }),
  ]
    .filter(({ type, id }) => !changes.without?.includes(`${type} ${id}`))
    .map((record) =>
      changes.memberRemoved && record.type === 'member' && record.id === mine
        ? {
            ...record,
            units: {
              ...record.units,
              removed: { ...record.units.removed, value: true },
            },
          }
        : record,
    );
  const snapshotId = randomUUID();
  const chunk = toHex(
    encrypt({
      key: changes.snapshotKey ?? GROUP_KEY,
      nonce: new Uint8Array(randomBytes(24)),
      plaintext: utf8(
        JSON.stringify({
          version: 1,
          eventVersion: 1,
          groupId,
          sequence,
          uncategorized: UNCATEGORIZED,
          records,
        }),
      ),
      associatedData: utf8(
        [SNAPSHOT, groupId, snapshotId, TAYLORS_PHONE, '1', '0', '1'].join(
          '\n',
        ),
      ),
    }),
  );
  const snapshot: StoredSnapshot = {
    snapshotId,
    deviceId: TAYLORS_PHONE,
    epoch: 1,
    sequence,
    chunks: [(changes.snapshotVersion ?? chunk.slice(0, 2)) + chunk.slice(2)],
  };
  return snapshot;
}
