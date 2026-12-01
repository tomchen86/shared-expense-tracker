import {
  TRANSFER_CHUNK_COUNT_LIMIT,
  TRANSFER_GROUP_LIMIT,
  TRANSFER_REFUSAL_STATUS,
  isFinishTransferRequest,
  isFinishTransferResponse,
  isTransferChunkResponse,
  isTransferChunkStoredResponse,
  isTransferId,
  isTransferRefusal,
  isTransferResponse,
  isUploadTransferChunkRequest,
} from '../../src/api';
import {
  decodeTransferBundle,
  encodeTransferBundle,
  formatTransferCode,
  makeTransferCode,
  readTransferCode,
  readTransferLink,
  transferChunkAssociatedData,
  transferLink,
  transferSecrets,
} from '../../src/crypto';

// The transfer code and what is made from it (ADR-0048): the code's 28 characters, the
// three values derived from it, the link a QR code holds, the bundle's bytes, and the
// bodies of the transfer API, which the phone and the API both judge with these functions.

const CODE = '0123456789ABCDEFGHJKMNPQRSTV';
const BRISBANE = '9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8';
const TOKYO = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
const EVENT = '4c1d2e3f-5a6b-4c7d-8e9f-0a1b2c3d4e5f';
const OTHER_EVENT = '5d2e3f4a-6b7c-4d8e-9f0a-1b2c3d4e5f6a';

const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');
const utf8 = (text: string) => new TextEncoder().encode(text);
const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
/** `bytes` bytes, in lowercase hexadecimal. */
const content = (bytes: number) => 'ab'.repeat(bytes);
const without = (value: object, key: string) =>
  Object.fromEntries(Object.entries(value).filter(([name]) => name !== key));

// SHARING-331.1

test('[SHARING-331.1] makes a code of 28 characters, each picked by the low 5 bits of its byte', () => {
  expect(makeTransferCode(Uint8Array.from({ length: 28 }, (_, at) => at))).toBe(
    CODE,
  );
  expect(makeTransferCode(new Uint8Array(28).fill(0xff))).toBe('Z'.repeat(28));
  expect(makeTransferCode(new Uint8Array(28).fill(0x20))).toBe('0'.repeat(28));
});

test('[SHARING-331.1] throws for 27 or 29 random bytes', () => {
  expect(() => makeTransferCode(new Uint8Array(27))).toThrow();
  expect(() => makeTransferCode(new Uint8Array(29))).toThrow();
  // The stub throws for any input: a code is made only from 28 bytes.
  expect(makeTransferCode(new Uint8Array(28))).toBe('0'.repeat(28));
});

test('[SHARING-331.1] shows a code as seven groups of four with a hyphen between them', () => {
  expect(formatTransferCode(CODE)).toBe('0123-4567-89AB-CDEF-GHJK-MNPQ-RSTV');
});

test.each([
  ['as it is shown', '0123-4567-89AB-CDEF-GHJK-MNPQ-RSTV'],
  ['in lowercase with spaces', ' 0123 4567 89ab cdef ghjk mnpq rstv '],
  ['with O for 0 and I for 1', 'OI23-4567-89AB-CDEF-GHJK-MNPQ-RSTV'],
  ['with a lowercase l for 1', '0l23456789abcdefghjkmnpqrstv'],
])('[SHARING-331.1] reads a code written %s', (_, written) => {
  expect(readTransferCode(written)).toBe(CODE);
});

test.each([
  ['an empty text', ''],
  ['27 characters', '0'.repeat(27)],
  ['29 characters', '0'.repeat(29)],
  ['a U', `U${CODE.slice(1)}`],
  ['a character outside the alphabet', `${CODE.slice(0, 27)}!`],
  ['full-width digits', `０１２３${CODE.slice(4)}`],
])('[SHARING-331.1] reads no code from %s', (_, written) => {
  expect(readTransferCode(written)).toBeUndefined();
});

// SHARING-332.1

test('[SHARING-332.1] derives the token, the bundle key and the transfer ID of a code', () => {
  const secrets = transferSecrets(CODE);

  expect(hex(secrets.token)).toBe(
    'ccb7c39efed6934c38681b9f7093622f39cf9814a3c2ce3d072ac99006792f83',
  );
  expect(hex(secrets.bundleKey)).toBe(
    'c1904e885ca31053d6f26700d5f1deae94dc3cc2e2f33112ae9039f10ec032ab',
  );
  expect(secrets.transferId).toBe(
    '789828385e23f6f5972eb03bf6ace05482bdd079dbadb7ff9d7461d878c440c4',
  );
});

test('[SHARING-332.1] derives three other values from another code', () => {
  const one = transferSecrets(CODE);
  const other = transferSecrets(`1${CODE.slice(1)}`);

  expect(hex(other.token)).not.toBe(hex(one.token));
  expect(hex(other.bundleKey)).not.toBe(hex(one.bundleKey));
  expect(other.transferId).not.toBe(one.transferId);
  expect(hex(other.token)).not.toBe(hex(other.bundleKey));
});

// SHARING-333.1

test("[SHARING-333.1] makes the link from the API's host and the code", () => {
  expect(transferLink('https://api.example.com', CODE)).toBe(
    `https://api.example.com/t#${CODE}`,
  );
  expect(transferLink('https://api.example.com:8443/', CODE)).toBe(
    `https://api.example.com:8443/t#${CODE}`,
  );
});

test.each([
  ['an https link', `https://api.example.com/t#${CODE}`],
  ["the app's own scheme", `shared-expense-tracker://t#${CODE}`],
  [
    'a code as it is shown, in lowercase',
    'https://api.example.com/t#0123-4567-89ab-cdef-ghjk-mnpq-rstv',
  ],
  ['any host', `https://other.example.org/t#${CODE}`],
])('[SHARING-333.1] reads the code of %s', (_, link) => {
  expect(readTransferLink(link)).toBe(CODE);
});

test.each([
  ['no fragment', 'https://api.example.com/t'],
  ['an empty fragment', 'https://api.example.com/t#'],
  ['a fragment that is no code', 'https://api.example.com/t#0123'],
  ['a slash after the path', `https://api.example.com/t/#${CODE}`],
  ['a longer path', `https://api.example.com/t/x#${CODE}`],
  ['a query', `https://api.example.com/t?a=1#${CODE}`],
  ['http', `http://api.example.com/t#${CODE}`],
  [
    "an invite's path",
    `https://api.example.com/i/3q2-7wEjRWeJq83vEjRWeA#${CODE}`,
  ],
  [
    "another path of the app's scheme",
    `shared-expense-tracker://transfer#${CODE}`,
  ],
  ['only a code', CODE],
])('[SHARING-333.1] reads no code from a link with %s', (_, link) => {
  expect(readTransferLink(link)).toBeUndefined();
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

// SHARING-335.1

const UPLOAD = {
  count: 2,
  groups: [{ groupId: BRISBANE, epoch: 1, cursor: 0 }],
  content: content(41),
};
const GROUP = UPLOAD.groups[0];
const FINISH = {
  token: 'cd'.repeat(32),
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

test('[SHARING-335.1] the limits are 256 chunks and 100 groups a transfer', () => {
  expect(TRANSFER_CHUNK_COUNT_LIMIT).toBe(256);
  expect(TRANSFER_GROUP_LIMIT).toBe(100);
});

test('[SHARING-335.1] takes the body of a chunk upload, up to its limits', () => {
  expect(isUploadTransferChunkRequest(UPLOAD)).toBe(true);
  expect(
    isUploadTransferChunkRequest({
      count: 256,
      groups: manyGroups(100),
      content: content(262_144),
    }),
  ).toBe(true);
  expect(isUploadTransferChunkRequest({ ...UPLOAD, count: 1 })).toBe(true);
});

test.each<[string, unknown]>([
  ['a count of 0', { ...UPLOAD, count: 0 }],
  ['a count of 257', { ...UPLOAD, count: 257 }],
  ['a count of 2.5', { ...UPLOAD, count: 2.5 }],
  ['a count that is text', { ...UPLOAD, count: '2' }],
  ['no groups', { ...UPLOAD, groups: [] }],
  ['101 groups', { ...UPLOAD, groups: manyGroups(101) }],
  ['the same group twice', { ...UPLOAD, groups: [GROUP, GROUP] }],
  [
    'a group with another field',
    { ...UPLOAD, groups: [{ ...GROUP, name: 'Brisbane' }] },
  ],
  ['a key epoch of 0', { ...UPLOAD, groups: [{ ...GROUP, epoch: 0 }] }],
  ['a cursor of -1', { ...UPLOAD, groups: [{ ...GROUP, cursor: -1 }] }],
  ['a chunk of 40 bytes', { ...UPLOAD, content: content(40) }],
  ['a chunk of 262,145 bytes', { ...UPLOAD, content: content(262_145) }],
  ['a chunk in capitals', { ...UPLOAD, content: 'AB'.repeat(41) }],
  ['a chunk of an odd length', { ...UPLOAD, content: `${content(41)}a` }],
  ['another field', { ...UPLOAD, token: 'cd'.repeat(32) }],
  ['no groups field', without(UPLOAD, 'groups')],
])('[SHARING-335.1] takes no chunk upload with %s', (_, body) => {
  // The body beside it, with nothing wrong, is one.
  expect(isUploadTransferChunkRequest(UPLOAD)).toBe(true);
  expect(isUploadTransferChunkRequest(body)).toBe(false);
});

test('[SHARING-335.1] takes the body of a finish request, up to its limits', () => {
  expect(isFinishTransferRequest(FINISH)).toBe(true);
  expect(
    isFinishTransferRequest({
      ...FINISH,
      groups: [{ groupId: BRISBANE, events: manyEvents(100) }],
    }),
  ).toBe(true);
});

test.each<[string, unknown]>([
  ['a token of 63 characters', { ...FINISH, token: 'c'.repeat(63) }],
  ['a token in capitals', { ...FINISH, token: 'CD'.repeat(32) }],
  ['no groups', { ...FINISH, groups: [] }],
  [
    'the same group twice',
    {
      ...FINISH,
      groups: [
        FINISH_GROUP,
        {
          groupId: BRISBANE,
          events: [{ id: OTHER_EVENT, content: content(41) }],
        },
      ],
    },
  ],
  [
    'a group with no events',
    { ...FINISH, groups: [{ ...FINISH_GROUP, events: [] }] },
  ],
  [
    'a group with 101 events',
    { ...FINISH, groups: [{ ...FINISH_GROUP, events: manyEvents(101) }] },
  ],
  [
    'a group with a key epoch',
    { ...FINISH, groups: [{ ...FINISH_GROUP, epoch: 1 }] },
  ],
  [
    'one event ID in two groups',
    {
      ...FINISH,
      groups: [FINISH_GROUP, { groupId: TOKYO, events: FINISH_GROUP.events }],
    },
  ],
  ['another field', { ...FINISH, count: 2 }],
])('[SHARING-335.1] takes no finish request with %s', (_, body) => {
  expect(isFinishTransferRequest(FINISH)).toBe(true);
  expect(isFinishTransferRequest(body)).toBe(false);
});

test('[SHARING-335.1] tells the four answers apart', () => {
  const finished = {
    groups: [{ groupId: BRISBANE, events: [{ id: EVENT, sequence: 1 }] }],
  };

  expect(
    isTransferChunkStoredResponse({ index: 0, expiresAtMs: 1_795_069_920_000 }),
  ).toBe(true);
  expect(isTransferResponse({ count: 2 })).toBe(true);
  expect(isTransferChunkResponse({ content: content(41) })).toBe(true);
  expect(isFinishTransferResponse(finished)).toBe(true);

  expect(isTransferChunkStoredResponse({ index: 256, expiresAtMs: 1 })).toBe(
    false,
  );
  expect(isTransferResponse({ count: 0 })).toBe(false);
  expect(isTransferResponse({ count: 2, expiresAtMs: 1 })).toBe(false);
  expect(
    isFinishTransferResponse({
      groups: [{ groupId: BRISBANE, events: [{ id: EVENT }] }],
    }),
  ).toBe(false);
});

test('[SHARING-335.1] takes the five refusals and gives their statuses', () => {
  expect(isTransferRefusal({ error: 'no-transfer' })).toBe(true);
  expect(isTransferRefusal({ error: 'transfer-expired' })).toBe(true);
  expect(isTransferRefusal({ error: 'transfer-used' })).toBe(true);
  expect(isTransferRefusal({ error: 'transfer-stale' })).toBe(true);
  expect(
    isTransferRefusal({ error: 'too-many-guesses', retryAfterMs: 1000 }),
  ).toBe(true);
  expect(TRANSFER_REFUSAL_STATUS).toEqual({
    'no-transfer': 404,
    'transfer-expired': 410,
    'transfer-used': 409,
    'transfer-stale': 409,
    'too-many-guesses': 429,
  });

  expect(isTransferRefusal({ error: 'no-transfer', retryAfterMs: 1 })).toBe(
    false,
  );
  expect(isTransferRefusal({ error: 'too-many-guesses' })).toBe(false);
  expect(
    isTransferRefusal({ error: 'too-many-guesses', retryAfterMs: 0 }),
  ).toBe(false);
  expect(
    isTransferRefusal({ error: 'too-many-guesses', retryAfterMs: 3_600_001 }),
  ).toBe(false);
  expect(isTransferRefusal({ error: 'transfer' })).toBe(false);
});

test('[SHARING-335.1] a transfer ID is 64 lowercase hexadecimal characters', () => {
  expect(isTransferId('ab'.repeat(32))).toBe(true);
  expect(isTransferId('a'.repeat(63))).toBe(false);
  expect(isTransferId('a'.repeat(65))).toBe(false);
  expect(isTransferId('AB'.repeat(32))).toBe(false);
});
