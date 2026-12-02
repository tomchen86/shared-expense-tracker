import {
  TRANSFER_CHUNK_COUNT_LIMIT,
  TRANSFER_GROUP_LIMIT,
  TRANSFER_REFUSAL_STATUS,
  isApproveTransferRequest,
  isFinishTransferRequest,
  isFinishTransferResponse,
  isTransferExpiryResponse,
  isTransferId,
  isTransferRefusal,
  readTransferMessage,
} from '../../src/api';
import {
  decodeTransferBundle,
  encodeTransferBundle,
  isTransferVerificationCode,
  openTransferKey,
  readTransferPairingCode,
  sealBox,
  sealTransferKey,
  transferChunkAssociatedData,
  transferPairingCode,
  transferVerificationCode,
  transferVerificationSalt,
} from '../../src/crypto';

// What a move between two phones is made of (ADR-0051): the pairing code a QR code
// holds, the six digits that let the old phone's bundle key through, the bundle's bytes,
// the bodies of the transfer API and the messages the phones send through its room. The
// phones and the API judge them with these functions.

const BRISBANE = '9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8';
const TOKYO = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
const EVENT = '4c1d2e3f-5a6b-4c7d-8e9f-0a1b2c3d4e5f';
const OTHER_EVENT = '5d2e3f4a-6b7c-4d8e-9f0a-1b2c3d4e5f6a';

const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');
const bytesOf = (hexText: string) =>
  Uint8Array.from(Buffer.from(hexText, 'hex'));
const utf8 = (text: string) => new TextEncoder().encode(text);
const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
/** `bytes` bytes, in lowercase hexadecimal. */
const content = (bytes: number) => 'ab'.repeat(bytes);

// The two phones of the scenarios: box secret keys of 32 bytes 0x11 and 0x22.
const TRANSFER = 'ab'.repeat(32);
const OLD_SECRET = new Uint8Array(32).fill(0x11);
const OLD_PUBLIC =
  '7b4e909bbe7ffe44c465a220037d608ee35897d31ef972f07f74892cb0f73f13';
const NEW_SECRET = new Uint8Array(32).fill(0x22);
const NEW_PUBLIC =
  '0faa684ed28867b97f4a6a2dee5df8ce974e76b7018e3f22a1c4cf2678570f20';
const PAIRING = `semove1-${TRANSFER}-${NEW_PUBLIC}`;

// SHARING-363.1

test('[SHARING-363.1] writes a pairing code as semove1, the transfer ID and the box public key', () => {
  expect(
    transferPairingCode({
      transferId: TRANSFER,
      boxPublicKey: bytesOf(NEW_PUBLIC),
    }),
  ).toBe(PAIRING);
  expect(PAIRING).toHaveLength(137);
});

test.each<[string, string]>([
  ['as it is written', PAIRING],
  ['with a space and a line break on each side', ` \n${PAIRING} \n`],
  [
    'with a line break after its 40th character',
    `${PAIRING.slice(0, 40)}\n${PAIRING.slice(40)}`,
  ],
  ['with a tab in it', `${PAIRING.slice(0, 8)}\t${PAIRING.slice(8)}`],
])('[SHARING-363.1] reads a pairing code %s', (_, pasted) => {
  const read = readTransferPairingCode(pasted);

  expect(read?.transferId).toBe(TRANSFER);
  expect(read && hex(read.boxPublicKey)).toBe(NEW_PUBLIC);
});

test.each<[string, string]>([
  ['no text', ''],
  ['another version', `semove2-${TRANSFER}-${NEW_PUBLIC}`],
  [
    'a transfer ID one character short',
    `semove1-${TRANSFER.slice(1)}-${NEW_PUBLIC}`,
  ],
  ['a public key one character long', `semove1-${TRANSFER}-${NEW_PUBLIC}0`],
  [
    'a capital in the transfer ID',
    `semove1-A${TRANSFER.slice(1)}-${NEW_PUBLIC}`,
  ],
  ['an underscore between the two', `semove1-${TRANSFER}_${NEW_PUBLIC}`],
  ['a character after it', `${PAIRING}!`],
  [
    'a link with a transfer code',
    'https://api.example.com/t#0123456789ABCDEFGHJKMNPQRSTV',
  ],
  [
    'an invite link',
    'https://api.example.com/i/3q2-7wEjRWeJq83vEjRWeA#3q2-7wEjRWeJq83vEjRWeA',
  ],
])('[SHARING-363.1] reads no pairing code from %s', (_, pasted) => {
  // The text beside it, with nothing wrong, is one.
  expect(readTransferPairingCode(PAIRING)).toBeDefined();
  expect(readTransferPairingCode(pasted)).toBeUndefined();
});

test.each<[string, string, Uint8Array]>([
  ['a transfer ID of 63 characters', 'a'.repeat(63), bytesOf(NEW_PUBLIC)],
  ['a transfer ID in capitals', 'AB'.repeat(32), bytesOf(NEW_PUBLIC)],
  ['a public key of 31 bytes', TRANSFER, new Uint8Array(31)],
  ['a public key of 33 bytes', TRANSFER, new Uint8Array(33)],
])(
  '[SHARING-363.1] writes no pairing code with %s',
  (_, transferId, boxPublicKey) => {
    expect(
      transferPairingCode({
        transferId: TRANSFER,
        boxPublicKey: bytesOf(NEW_PUBLIC),
      }),
    ).toBe(PAIRING);
    expect(() => transferPairingCode({ transferId, boxPublicKey })).toThrow();
  },
);

// SHARING-364.1

test.each<[string, string]>([
  ['00000000', '000000'],
  ['0001e240', '123456'],
  ['000f4240', '000000'],
  ['075bcd15', '456789'],
  ['fff13d7f', '999999'],
])(
  '[SHARING-364.1] the verification code of the random bytes %s is %s',
  (random, code) => {
    expect(transferVerificationCode(bytesOf(random))).toBe(code);
  },
);

test.each(['fff13d80', 'ffffffff'])(
  '[SHARING-364.1] the random bytes %s give no verification code, so every code is as likely',
  (random) => {
    expect(transferVerificationCode(bytesOf('fff13d7f'))).toBe('999999');
    expect(transferVerificationCode(bytesOf(random))).toBeUndefined();
  },
);

test('[SHARING-364.1] takes exactly 4 random bytes', () => {
  expect(transferVerificationCode(bytesOf('0001e240'))).toBe('123456');
  expect(() => transferVerificationCode(new Uint8Array(3))).toThrow();
  expect(() => transferVerificationCode(new Uint8Array(5))).toThrow();
});

test('[SHARING-364.1] a verification code is six digits and nothing else', () => {
  expect(isTransferVerificationCode('482915')).toBe(true);
  expect(isTransferVerificationCode('000000')).toBe(true);

  for (const other of [
    '48291',
    '4829150',
    '48291a',
    '482 915',
    '４８２９１５',
    '',
  ]) {
    expect(isTransferVerificationCode(other)).toBe(false);
  }
});

test("[SHARING-364.1] derives a box's salt from the verification code", () => {
  expect(hex(transferVerificationSalt('482915'))).toBe(
    '064d81aca8809e59e46933b576c4b241c2b6350bac82892504e73fc82c21a5dc',
  );
  expect(hex(transferVerificationSalt('482916'))).toBe(
    'c7b904921cdea336271bea031b2cd23ef9319be2e6ce8f58db1091203c79269f',
  );
});

// SHARING-365.1

const NONCE = new Uint8Array(24).fill(0x33);
const BUNDLE_KEY = new Uint8Array(32).fill(0x44);
const BOX =
  '0133333333333333333333333333333333333333333333333319579c675ded5f2050f6543e9f1bd55d63df934733acef1bd01cad5b8b3bdf30b1723fc4351f5273487b060a32c76b12';

const sealed = (changes: Partial<Parameters<typeof sealTransferKey>[0]> = {}) =>
  sealTransferKey({
    senderSecretKey: OLD_SECRET,
    recipientPublicKey: bytesOf(NEW_PUBLIC),
    transferId: TRANSFER,
    code: '482915',
    nonce: NONCE,
    bundleKey: BUNDLE_KEY,
    ...changes,
  });
const opened = (changes: Partial<Parameters<typeof openTransferKey>[0]> = {}) =>
  openTransferKey({
    recipientSecretKey: NEW_SECRET,
    senderPublicKey: bytesOf(OLD_PUBLIC),
    transferId: TRANSFER,
    code: '482915',
    box: bytesOf(BOX),
    ...changes,
  });

test('[SHARING-365.1] puts the bundle key in a box under the transfer ID and the verification code', () => {
  expect(hex(sealed())).toBe(BOX);
  expect(sealed()).toHaveLength(73);
});

test('[SHARING-365.1] the new phone opens the box with the same transfer ID and verification code', () => {
  const key = opened();

  expect(key && hex(key)).toBe('44'.repeat(32));
});

test.each<[string, Partial<Parameters<typeof openTransferKey>[0]>]>([
  ['another verification code', { code: '482916' }],
  ['another transfer ID', { transferId: 'ac'.repeat(32) }],
  [
    "the new phone's own public key as the sender's",
    { senderPublicKey: bytesOf(NEW_PUBLIC) },
  ],
  ["the old phone's secret key", { recipientSecretKey: OLD_SECRET }],
  ['a changed last byte', { box: bytesOf(`${BOX.slice(0, -2)}13`) }],
  ['no bytes', { box: new Uint8Array(0) }],
  ['a sender key of 32 zero bytes', { senderPublicKey: new Uint8Array(32) }],
])('[SHARING-365.1] does not open the box with %s', (_, changes) => {
  // The box opens as it was made.
  expect(opened()).toBeDefined();
  expect(opened(changes)).toBeUndefined();
});

test('[SHARING-365.1] does not open a box that holds 31 bytes', () => {
  const box = sealBox({
    senderSecretKey: OLD_SECRET,
    recipientPublicKey: bytesOf(NEW_PUBLIC),
    context: utf8(`shared-expense/transfer/key/v1\n${TRANSFER}`),
    salt: bytesOf(
      '064d81aca8809e59e46933b576c4b241c2b6350bac82892504e73fc82c21a5dc',
    ),
    nonce: NONCE,
    plaintext: new Uint8Array(31),
  });

  expect(opened()).toBeDefined();
  expect(opened({ box })).toBeUndefined();
});

test.each<[string, Partial<Parameters<typeof sealTransferKey>[0]>]>([
  ['a bundle key of 31 bytes', { bundleKey: new Uint8Array(31) }],
  ['a verification code of five digits', { code: '48291' }],
  ['a transfer ID of 63 characters', { transferId: 'a'.repeat(63) }],
])('[SHARING-365.1] makes no box with %s', (_, changes) => {
  expect(hex(sealed())).toBe(BOX);
  expect(() => sealed(changes)).toThrow();
});

// SHARING-334.1

const FILE = Uint8Array.from([0x53, 0x51, 0x4c, 0x69, 0x74, 0x65]);
const KEYS = [
  { groupId: BRISBANE, epoch: 2, key: new Uint8Array(32).fill(0x22) },
  { groupId: BRISBANE, epoch: 1, key: new Uint8Array(32).fill(0x11) },
  { groupId: TOKYO, epoch: 1, key: new Uint8Array(32).fill(0x33) },
];
const KEYS_JSON = `{"keys":[{"groupId":"${TOKYO}","epoch":1,"key":"${'33'.repeat(32)}"},{"groupId":"${BRISBANE}","epoch":1,"key":"${'11'.repeat(32)}"},{"groupId":"${BRISBANE}","epoch":2,"key":"${'22'.repeat(32)}"}]}`;

/** A bundle's bytes with this keys part, whatever it says. */
function bundleOf(keysPart: string | Uint8Array, file = FILE): Uint8Array {
  const keys = typeof keysPart === 'string' ? utf8(keysPart) : keysPart;
  const length = new Uint8Array(4);
  new DataView(length.buffer).setUint32(0, keys.length);
  return Uint8Array.from([1, ...length, ...keys, ...file]);
}

test('[SHARING-334.1] writes a bundle as the version, the length and JSON of the sorted keys, and the file', () => {
  const bundle = encodeTransferBundle({ file: FILE, keys: KEYS });

  expect(bundle[0]).toBe(1);
  const length = new DataView(bundle.buffer, bundle.byteOffset).getUint32(1);
  expect(length).toBe(utf8(KEYS_JSON).length);
  expect(text(bundle.slice(5, 5 + length))).toBe(KEYS_JSON);
  expect(hex(bundle.slice(5 + length))).toBe('53514c697465');
  expect(hex(bundle)).toBe(hex(bundleOf(KEYS_JSON)));
});

test('[SHARING-334.1] reads back the keys and the file it wrote', () => {
  const read = decodeTransferBundle(
    encodeTransferBundle({ file: FILE, keys: KEYS }),
  );

  expect(read && hex(read.file)).toBe('53514c697465');
  expect(
    read?.keys.map((key) => [key.groupId, key.epoch, hex(key.key)]),
  ).toEqual([
    [TOKYO, 1, '33'.repeat(32)],
    [BRISBANE, 1, '11'.repeat(32)],
    [BRISBANE, 2, '22'.repeat(32)],
  ]);
});

test('[SHARING-334.1] writes a bundle with no key and an empty file as 16 bytes', () => {
  const bundle = encodeTransferBundle({ file: new Uint8Array(0), keys: [] });

  expect(hex(bundle)).toBe(`010000000b${hex(utf8('{"keys":[]}'))}`);
  expect(bundle).toHaveLength(16);
  const read = decodeTransferBundle(bundle);
  expect(read?.keys).toEqual([]);
  expect(read?.file).toHaveLength(0);
});

const KEY_ENTRY = `{"groupId":"${BRISBANE}","epoch":1,"key":"${'11'.repeat(32)}"}`;

test.each<[string, Uint8Array]>([
  ['no bytes', new Uint8Array(0)],
  ['only the version', Uint8Array.from([1])],
  ['version 2', Uint8Array.from([2, ...bundleOf('{"keys":[]}').slice(1)])],
  [
    'a length longer than what follows',
    Uint8Array.from([1, 0, 0, 0, 12, ...utf8('{"keys":[]}')]),
  ],
  ['a keys part that is no JSON', bundleOf('{"keys":[')],
  ['another field beside the keys', bundleOf('{"keys":[],"seed":"00"}')],
  [
    'a key of 63 hexadecimal characters',
    bundleOf(
      `{"keys":[{"groupId":"${BRISBANE}","epoch":1,"key":"${'1'.repeat(63)}"}]}`,
    ),
  ],
  [
    'a group ID in capitals',
    bundleOf(
      `{"keys":[{"groupId":"${BRISBANE.toUpperCase()}","epoch":1,"key":"${'11'.repeat(32)}"}]}`,
    ),
  ],
  [
    'key epoch 0',
    bundleOf(
      `{"keys":[{"groupId":"${BRISBANE}","epoch":0,"key":"${'11'.repeat(32)}"}]}`,
    ),
  ],
  [
    'the same group and epoch twice',
    bundleOf(`{"keys":[${KEY_ENTRY},${KEY_ENTRY}]}`),
  ],
])('[SHARING-334.1] reads no bundle from %s', (_, bytes) => {
  expect(decodeTransferBundle(bytes)).toBeUndefined();
});

test('[SHARING-334.1] reads the bundle next to each of those that are none', () => {
  // The same shape as the refused ones, with nothing wrong: the refusals above are
  // about what they change.
  const read = decodeTransferBundle(bundleOf(`{"keys":[${KEY_ENTRY}]}`));

  expect(read?.keys).toHaveLength(1);
  expect(read && hex(read.file)).toBe('53514c697465');
});

test("[SHARING-334.1] binds a chunk to its transfer, its index and the transfer's chunk count", () => {
  const transferId =
    '789828385e23f6f5972eb03bf6ace05482bdd079dbadb7ff9d7461d878c440c4';

  expect(
    text(transferChunkAssociatedData({ transferId, index: 0, count: 2 })),
  ).toBe(`shared-expense/transfer/v1\n${transferId}\n0\n2`);
  expect(
    text(transferChunkAssociatedData({ transferId, index: 255, count: 256 })),
  ).toBe(`shared-expense/transfer/v1\n${transferId}\n255\n256`);
});

// SHARING-335.2

const APPROVAL = { groups: [{ groupId: BRISBANE, epoch: 1, cursor: 0 }] };
const GROUP = APPROVAL.groups[0];
const FINISH = {
  groups: [
    { groupId: BRISBANE, events: [{ id: EVENT, content: content(200) }] },
  ],
};
const FINISH_GROUP = FINISH.groups[0];
/** `count` groups, each with an ID of its own. */
const manyGroups = (count: number) =>
  Array.from({ length: count }, (_, at) => ({
    ...GROUP,
    groupId: `${String(at).padStart(8, '0')}-8d47-4f3a-b1c5-2e7d90a4f6b8`,
  }));
const manyEvents = (count: number) =>
  Array.from({ length: count }, (_, at) => ({
    id: `${String(at).padStart(8, '0')}-5a6b-4c7d-8e9f-0a1b2c3d4e5f`,
    content: content(41),
  }));

test('[SHARING-366.1] a transfer has at most 256 chunks', () => {
  expect(TRANSFER_CHUNK_COUNT_LIMIT).toBe(256);
});

test('[SHARING-335.2] a transfer has at most 100 groups', () => {
  expect(TRANSFER_GROUP_LIMIT).toBe(100);
});

test('[SHARING-335.2] takes the body of an approval, up to its limits', () => {
  expect(isApproveTransferRequest(APPROVAL)).toBe(true);
  expect(isApproveTransferRequest({ groups: manyGroups(100) })).toBe(true);
});

test.each<[string, unknown]>([
  ['no groups', { groups: [] }],
  ['101 groups', { groups: manyGroups(101) }],
  ['the same group twice', { groups: [GROUP, GROUP] }],
  ['a group with another field', { groups: [{ ...GROUP, name: 'Brisbane' }] }],
  ['a group with no cursor', { groups: [{ groupId: BRISBANE, epoch: 1 }] }],
  ['a key epoch of 0', { groups: [{ ...GROUP, epoch: 0 }] }],
  ['a key epoch that is text', { groups: [{ ...GROUP, epoch: '1' }] }],
  ['a cursor of -1', { groups: [{ ...GROUP, cursor: -1 }] }],
  ['a cursor of 0.5', { groups: [{ ...GROUP, cursor: 0.5 }] }],
  [
    'a group ID in capitals',
    { groups: [{ ...GROUP, groupId: BRISBANE.toUpperCase() }] },
  ],
  ['another field', { ...APPROVAL, count: 2 }],
  ['no field', {}],
])('[SHARING-335.2] takes no approval with %s', (_, body) => {
  // The body beside it, with nothing wrong, is one.
  expect(isApproveTransferRequest(APPROVAL)).toBe(true);
  expect(isApproveTransferRequest(body)).toBe(false);
});

test('[SHARING-335.2] takes the body of a finish request, up to its limits', () => {
  expect(isFinishTransferRequest(FINISH)).toBe(true);
  expect(
    isFinishTransferRequest({
      groups: [{ groupId: BRISBANE, events: manyEvents(100) }],
    }),
  ).toBe(true);
});

test.each<[string, unknown]>([
  ['no groups', { groups: [] }],
  [
    'the same group twice',
    {
      groups: [
        FINISH_GROUP,
        {
          groupId: BRISBANE,
          events: [{ id: OTHER_EVENT, content: content(41) }],
        },
      ],
    },
  ],
  ['a group with no events', { groups: [{ ...FINISH_GROUP, events: [] }] }],
  [
    'a group with 101 events',
    { groups: [{ ...FINISH_GROUP, events: manyEvents(101) }] },
  ],
  ['a group with a key epoch', { groups: [{ ...FINISH_GROUP, epoch: 1 }] }],
  [
    'one event ID in two groups',
    {
      groups: [FINISH_GROUP, { groupId: TOKYO, events: FINISH_GROUP.events }],
    },
  ],
  ['a token', { ...FINISH, token: 'cd'.repeat(32) }],
  ['another field', { ...FINISH, count: 2 }],
])('[SHARING-335.2] takes no finish request with %s', (_, body) => {
  expect(isFinishTransferRequest(FINISH)).toBe(true);
  expect(isFinishTransferRequest(body)).toBe(false);
});

test('[SHARING-335.2] tells the two answers apart', () => {
  const finished = {
    groups: [{ groupId: BRISBANE, events: [{ id: EVENT, sequence: 1 }] }],
  };

  expect(isTransferExpiryResponse({ expiresAtMs: 1_794_984_120_000 })).toBe(
    true,
  );
  expect(isFinishTransferResponse(finished)).toBe(true);

  expect(isTransferExpiryResponse({ expiresAtMs: -1 })).toBe(false);
  expect(isTransferExpiryResponse({ expiresAtMs: '1' })).toBe(false);
  expect(isTransferExpiryResponse({ expiresAtMs: 1, index: 0 })).toBe(false);
  expect(isTransferExpiryResponse({})).toBe(false);
  expect(
    isFinishTransferResponse({
      groups: [{ groupId: BRISBANE, events: [{ id: EVENT }] }],
    }),
  ).toBe(false);
});

test('[SHARING-335.2] takes the five refusals and gives their statuses', () => {
  expect(isTransferRefusal({ error: 'no-transfer' })).toBe(true);
  expect(isTransferRefusal({ error: 'transfer-expired' })).toBe(true);
  expect(isTransferRefusal({ error: 'transfer-used' })).toBe(true);
  expect(isTransferRefusal({ error: 'transfer-stale' })).toBe(true);
  expect(isTransferRefusal({ error: 'transfer-taken' })).toBe(true);
  expect(TRANSFER_REFUSAL_STATUS).toEqual({
    'no-transfer': 404,
    'transfer-expired': 410,
    'transfer-used': 409,
    'transfer-stale': 409,
    'transfer-taken': 409,
  });

  expect(isTransferRefusal({ error: 'no-transfer', retryAfterMs: 1 })).toBe(
    false,
  );
  expect(
    isTransferRefusal({ error: 'too-many-guesses', retryAfterMs: 1000 }),
  ).toBe(false);
  expect(isTransferRefusal({ error: 'transfer' })).toBe(false);
});

test('[SHARING-335.2] a transfer ID is 64 lowercase hexadecimal characters', () => {
  expect(isTransferId('ab'.repeat(32))).toBe(true);
  expect(isTransferId('a'.repeat(63))).toBe(false);
  expect(isTransferId('a'.repeat(65))).toBe(false);
  expect(isTransferId('AB'.repeat(32))).toBe(false);
});

// SHARING-366.1

const HELLO = `{"type":"hello","boxKey":"${NEW_PUBLIC}"}`;

test.each<[string, string]>([
  ['hello', HELLO],
  ['key', `{"type":"key","box":"${'ab'.repeat(73)}"}`],
  ['wrong-code', '{"type":"wrong-code"}'],
  ['ready', '{"type":"ready"}'],
  ['start', '{"type":"start","count":1}'],
  ['start', '{"type":"start","count":256}'],
  ['ack', '{"type":"ack","index":0}'],
  ['ack', '{"type":"ack","index":255}'],
  ['done', '{"type":"done"}'],
  ['stop', '{"type":"stop"}'],
])('[SHARING-366.1] reads a %s message from %s', (type, message) => {
  expect(readTransferMessage(message)).toEqual(JSON.parse(message));
  expect(readTransferMessage(message)?.type).toBe(type);
});

test.each<[string, string]>([
  ['text that is no JSON', 'not json'],
  ['an array', '[]'],
  ['a string', '"hello"'],
  ['an object with no type', '{}'],
  ['a type that is none of them', '{"type":"hi"}'],
  ['a hello with no key', '{"type":"hello"}'],
  [
    'a hello with a key of 63 characters',
    `{"type":"hello","boxKey":"${NEW_PUBLIC.slice(1)}"}`,
  ],
  [
    'a hello with a key in capitals',
    `{"type":"hello","boxKey":"${NEW_PUBLIC.toUpperCase()}"}`,
  ],
  [
    'a key with a box of 144 characters',
    `{"type":"key","box":"${'ab'.repeat(72)}"}`,
  ],
  [
    'a key with a box of 148 characters',
    `{"type":"key","box":"${'ab'.repeat(74)}"}`,
  ],
  ['a start with a count of 0', '{"type":"start","count":0}'],
  ['a start with a count of 257', '{"type":"start","count":257}'],
  ['a start with a count that is text', '{"type":"start","count":"2"}'],
  ['an ack with an index of -1', '{"type":"ack","index":-1}'],
  ['an ack with an index of 256', '{"type":"ack","index":256}'],
  ['an ack with an index of 1.5', '{"type":"ack","index":1.5}'],
  ['a ready with another field', '{"type":"ready","count":1}'],
  ['a stop with another field', '{"type":"stop","reason":"x"}'],
])('[SHARING-366.1] reads no message from %s', (_, message) => {
  // The text beside it, with nothing wrong, is one.
  expect(readTransferMessage(HELLO)).toBeDefined();
  expect(readTransferMessage(message)).toBeUndefined();
});
