import { restoreGlobals } from './sharing-crypto-like-hermes';
import type * as NodeBuffer from 'node:buffer';
import type * as NodeCrypto from 'node:crypto';
import { verifiesRs256, type RsaPublicKey } from '../../src/crypto';
import {
  LEADING_ZERO,
  LONG_MESSAGE,
  MESSAGE,
  OTHER_KEYS,
  SIZES,
} from './accounts-rs256-vectors';
import wycheproof from './wycheproof/rsa-signature-sha256.json';

// The check of an RS256 signature (ADR-0103), against Project Wycheproof's published vectors,
// against signatures made here with Node, and against Node's own check. The code under test
// loads and runs without Web Crypto, Buffer and Node's crypto, as on Hermes. This file has
// Node's crypto and Buffer for itself: it makes keys, raises padded messages of its own
// making to a private exponent, and works out what a signature gives.

jest.mock('crypto', () => {
  throw new Error('The phone has no Node crypto');
});

const { Buffer } = jest.requireActual<typeof NodeBuffer>('node:buffer');
const {
  constants,
  createHash,
  generateKeyPairSync,
  privateEncrypt,
  randomBytes,
  sign,
  verify,
} = jest.requireActual<typeof NodeCrypto>('node:crypto');

afterAll(restoreGlobals);

const E = 'AQAB';

const bytes = (value: Uint8Array | string, encoding?: 'hex' | 'base64url') =>
  Uint8Array.from(
    typeof value === 'string' ? Buffer.from(value, encoding) : value,
  );
const base64url = (value: Uint8Array) =>
  Buffer.from(value).toString('base64url');
const hex = (value: Uint8Array) => Buffer.from(value).toString('hex');

const numberOf = (value: Uint8Array) => BigInt(`0x0${hex(value)}`);
const bytesOf = (value: bigint, length: number) =>
  bytes(value.toString(16).padStart(length * 2, '0'), 'hex');

/** `value` raised to the key's exponent modulo its modulus, in as many bytes as the modulus. */
function raised(value: Uint8Array, key: RsaPublicKey): Uint8Array {
  const modulus = numberOf(bytes(key.n, 'base64url'));
  let exponent = numberOf(bytes(key.e, 'base64url'));
  let power = numberOf(value) % modulus;
  let result = 1n;
  for (; exponent > 0n; exponent >>= 1n) {
    if (exponent & 1n) result = (result * power) % modulus;
    power = (power * power) % modulus;
  }
  return bytesOf(result, bytes(key.n, 'base64url').length);
}

const hashOf = (algorithm: string, message: Uint8Array) =>
  hex(createHash(algorithm).update(message).digest());

/** What comes before the hash: the name of SHA-256 with its NULL, in DER. */
const NAME = '3031300d060960864801650304020105000420';

/** A block of `length` bytes from its hexadecimal parts; `fill` makes up what is missing. */
function block(length: number, ...parts: (string | { fill: string })[]) {
  const given = parts.reduce(
    (sum, part) => sum + (typeof part === 'string' ? part.length / 2 : 0),
    0,
  );
  return bytes(
    parts
      .map((part) =>
        typeof part === 'string' ? part : part.fill.repeat(length - given),
      )
      .join(''),
    'hex',
  );
}

/** The padded message, as ACCOUNTS-52.1 words it. */
const padded = (message: Uint8Array, length: number) =>
  block(
    length,
    '0001',
    { fill: 'ff' },
    `00${NAME}${hashOf('sha256', message)}`,
  );

const takes = (key: unknown, message: Uint8Array, signature: Uint8Array) =>
  verifiesRs256({ key: key as RsaPublicKey, message, signature });

/** The same bytes with one bit of them turned round. */
const flipped = (value: Uint8Array, bit: number) =>
  value.map((byte, index) =>
    index === bit >> 3 ? byte ^ (1 << (bit & 7)) : byte,
  );

/** A key pair that Node makes, and what it signs. */
function newPair(bits: number) {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', {
    modulusLength: bits,
  });
  const { n, e } = publicKey.export({ format: 'jwk' }) as RsaPublicKey;
  return {
    key: { n, e },
    signs: (message: Uint8Array) => bytes(sign('sha256', message, privateKey)),
    /** The block raised to the private exponent, whatever it holds. */
    raises: (value: Uint8Array) =>
      bytes(
        privateEncrypt(
          { key: privateKey, padding: constants.RSA_NO_PADDING },
          value,
        ),
      ),
    nodeTakes: (message: Uint8Array, signature: Uint8Array) =>
      verify('sha256', message, publicKey, signature),
  };
}

// An RSA key pair takes long to make, so the file makes each of them once.
let ours: ReturnType<typeof newPair>;
let theirs: ReturnType<typeof newPair>;

beforeAll(() => {
  ours = newPair(2048);
  theirs = newPair(2048);
});

// Published vectors

/** The vectors of one size, each with its key. */
const published = (bits: number) =>
  wycheproof.files
    .flatMap(({ testGroups }) => testGroups)
    .filter(({ keySize }) => keySize === bits)
    .flatMap(({ keyJwk, tests }) => tests.map((test) => ({ keyJwk, ...test })));

const isTaken = (vector: ReturnType<typeof published>[number]) =>
  takes(vector.keyJwk, bytes(vector.msg, 'hex'), bytes(vector.sig, 'hex'));

test('[ACCOUNTS-52.1] takes 7 of the 259 published vectors for keys of 2048 bits, and none of the others', () => {
  const vectors = published(2048);
  const { file, numberOfTests } = wycheproof.files[0];
  expect([file, numberOfTests, vectors.length]).toEqual([
    'rsa_signature_2048_sha256_test.json',
    259,
    259,
  ]);

  const taken = vectors.filter(isTaken);

  expect(taken.map(({ tcId }) => tcId)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  const rest = vectors.filter((vector) => !taken.includes(vector));
  // The 249 that the vectors call invalid; the one that lacks the NULL, which they call
  // acceptable; and the two valid ones whose key has the exponent 3 (ACCOUNTS-53.1).
  expect(rest.filter(({ result }) => result === 'invalid')).toHaveLength(249);
  expect(
    rest.filter(({ result }) => result === 'acceptable').map((v) => v.flags),
  ).toEqual([['MissingNull']]);
  expect(
    rest.filter(({ result }) => result === 'valid').map((v) => v.keyJwk.e),
  ).toEqual(['Aw', 'Aw']);
});

test.each([3072, 4096])(
  '[ACCOUNTS-52.1] takes the 7 valid ones of the published vectors for keys of %i bits, and none of the others',
  (bits) => {
    const vectors = published(bits);
    expect(vectors).toHaveLength(18);

    expect(vectors.filter(isTaken).map(({ tcId }) => tcId)).toEqual([
      1, 2, 3, 4, 5, 6, 7,
    ]);
  },
);

// Keys of several sizes

test.each(SIZES)(
  '[ACCOUNTS-52.1] takes what a key of $bits bits signed, and nothing that differs from it in one bit or was signed with another key',
  ({ bits, n, signatures }) => {
    const key = { n, e: E };
    // Another key of the same size, or its length alone would give it away.
    const another = published(bits).at(0)?.keyJwk ?? newPair(bits).key;
    expect([another.n.length, another.e]).toEqual([n.length, E]);
    expect(another.n).not.toBe(n);
    const messages = [Uint8Array.of(), Uint8Array.of(0), LONG_MESSAGE];

    messages.forEach((message, index) => {
      const signature = bytes(signatures[index], 'base64url');
      const last = signature.length * 8 - 1;

      expect({
        right: takes(key, message, signature),
        damaged: [0, 7, 8, last - 7, last].map((bit) =>
          takes(key, message, flipped(signature, bit)),
        ),
        otherMessage: takes(
          key,
          message.length ? flipped(message, 0) : Uint8Array.of(0),
          signature,
        ),
        otherKey: takes(another, message, signature),
      }).toEqual({
        right: true,
        damaged: [false, false, false, false, false],
        otherMessage: false,
        otherKey: false,
      });
    });
  },
);

test('[ACCOUNTS-52.1] agrees with Node about 1000 signatures, right, damaged, of another message, of another key and made up', () => {
  const disagreements: unknown[] = [];
  let taken = 0;
  for (let round = 0; round < 200; round += 1) {
    const [signer, other] = round % 2 ? [ours, theirs] : [theirs, ours];
    const message = bytes(randomBytes(round));
    const right = signer.signs(message);
    const candidates = {
      right,
      damaged: flipped(right, randomBytes(2).readUInt16BE() % 2048),
      ofAnotherMessage: signer.signs(bytes(randomBytes(round + 1))),
      ofAnotherKey: other.signs(message),
      madeUp: bytes(randomBytes(256)),
    };
    for (const [name, signature] of Object.entries(candidates)) {
      const here = takes(signer.key, message, signature);
      const there = signer.nodeTakes(message, signature);
      if (here) taken += 1;
      if (here !== there)
        disagreements.push({
          name,
          key: signer.key.n,
          message: hex(message),
          signature: hex(signature),
          here,
          there,
        });
    }
  }
  expect(disagreements).toEqual([]);
  expect(taken).toBe(200);
});

// A padded message that is not quite right

const SIGNED = bytes(MESSAGE);
const K = 256;
const HASH = hashOf('sha256', SIGNED);
const SHA1_NAME = '3021300906052b0e03021a05000414';
const SHA384_NAME = '3041300d060960864801650304020205000430';
const SHA512_NAME = '3051300d060960864801650304020305000440';

test.each<[string, () => Uint8Array]>([
  [
    'begins with 00 02',
    () => block(K, '0002', { fill: 'ff' }, `00${NAME}${HASH}`),
  ],
  [
    'begins with 00 00',
    () => block(K, '0000', { fill: 'ff' }, `00${NAME}${HASH}`),
  ],
  [
    'begins with 01 01',
    () => block(K, '0101', { fill: 'ff' }, `00${NAME}${HASH}`),
  ],
  [
    'has 8 bytes FF, and other bytes behind the hash',
    () => block(K, '0001', 'ff'.repeat(8), `00${NAME}${HASH}`, { fill: '5a' }),
  ],
  [
    'has 201 bytes FF, and one other byte behind the hash',
    () =>
      block(K, '0001', 'ff'.repeat(201), `00${NAME}${HASH}`, { fill: '00' }),
  ],
  [
    'has FE for its first FF',
    () => block(K, '0001fe', { fill: 'ff' }, `00${NAME}${HASH}`),
  ],
  [
    'has FE among its FF',
    () =>
      block(K, `0001${'ff'.repeat(100)}fe`, { fill: 'ff' }, `00${NAME}${HASH}`),
  ],
  [
    'has FE for its last FF',
    () => block(K, '0001', { fill: 'ff' }, `fe00${NAME}${HASH}`),
  ],
  [
    'has no 00 behind its FF',
    () => block(K, '0001', { fill: 'ff' }, `${NAME}${HASH}`),
  ],
  [
    'writes the length of its NULL in two bytes',
    () =>
      block(
        K,
        '0001',
        { fill: 'ff' },
        `003032300e06096086480165030402010581000420${HASH}`,
      ),
  ],
  [
    'lacks its NULL',
    () =>
      block(
        K,
        '0001',
        { fill: 'ff' },
        `00302f300b0609608648016503040201${'0420'}${HASH}`,
      ),
  ],
  [
    'names another hash of 20 bytes',
    () =>
      block(
        K,
        '0001',
        { fill: 'ff' },
        `00${SHA1_NAME}${hashOf('sha1', SIGNED)}`,
      ),
  ],
  [
    'names another hash of 48 bytes',
    () =>
      block(
        K,
        '0001',
        { fill: 'ff' },
        `00${SHA384_NAME}${hashOf('sha384', SIGNED)}`,
      ),
  ],
  [
    'names another hash of 64 bytes',
    () =>
      block(
        K,
        '0001',
        { fill: 'ff' },
        `00${SHA512_NAME}${hashOf('sha512', SIGNED)}`,
      ),
  ],
  ['has the hash of another message', () => padded(bytes('Another one'), K)],
])('[ACCOUNTS-52.1] takes no signature whose padded message %s', (_, makes) => {
  // The right padded message, raised the same way, is taken.
  const right = ours.raises(padded(SIGNED, K));
  expect(takes(ours.key, SIGNED, right)).toBe(true);

  const wrong = makes();
  const signature = ours.raises(wrong);
  expect(hex(raised(signature, ours.key))).toBe(hex(wrong));
  expect(takes(ours.key, SIGNED, signature)).toBe(false);
});

// A signature that is too long, too short or too large

test.each<[string, (right: Uint8Array) => Uint8Array]>([
  ['has a zero byte in front', (right) => Uint8Array.of(0, ...right)],
  ['has a zero byte behind', (right) => Uint8Array.of(...right, 0)],
  ['lacks its last byte', (right) => right.slice(0, -1)],
  ['is empty', () => Uint8Array.of()],
  ['is the modulus', () => bytes(ours.key.n, 'base64url')],
  ['is only zero bytes', (right) => new Uint8Array(right.length)],
])('[ACCOUNTS-52.1] takes no signature that %s', (_, changed) => {
  const right = ours.signs(SIGNED);
  expect(takes(ours.key, SIGNED, right)).toBe(true);

  expect(takes(ours.key, SIGNED, changed(right))).toBe(false);
});

test('[ACCOUNTS-52.1] takes a signature that begins with a zero byte, and not without this byte', () => {
  const key = { n: SIZES.find(({ bits }) => bits === 2050)!.n, e: E };
  const message = bytes(LEADING_ZERO.message);
  const signature = bytes(LEADING_ZERO.signature, 'base64url');
  expect(signature[0]).toBe(0);

  expect(takes(key, message, signature)).toBe(true);
  expect(takes(key, message, signature.slice(1))).toBe(false);
});

test('[ACCOUNTS-52.1] takes no signature with the modulus added to it, though it gives the padded message too', () => {
  const { n, signatures } = SIZES.find(({ bits }) => bits === 2050)!;
  const key = { n, e: E };
  const message = Uint8Array.of(0);
  const right = bytes(signatures[1], 'base64url');
  // A modulus of 2050 bits leaves room for the sum in its 257 bytes.
  const sum = bytesOf(
    numberOf(right) + numberOf(bytes(n, 'base64url')),
    right.length,
  );
  expect(sum).toHaveLength(right.length);
  expect(hex(raised(sum, key))).toBe(hex(padded(message, right.length)));

  expect(takes(key, message, right)).toBe(true);
  expect(takes(key, message, sum)).toBe(false);
});

// Keys

test.each(OTHER_KEYS)(
  '[ACCOUNTS-53.1] takes no signature for one of a key with $name, though it gives the padded message',
  ({ n, e, signature: written }) => {
    const key = { n, e };
    const signature = bytes(written, 'base64url');
    const length = bytes(n, 'base64url').length;
    expect(signature).toHaveLength(length);
    expect(hex(raised(signature, key))).toBe(hex(padded(SIGNED, length)));
    // Another key's right signature is taken, so a check that refuses everything does not pass.
    expect(takes(ours.key, SIGNED, ours.signs(SIGNED))).toBe(true);

    expect(takes(key, SIGNED, signature)).toBe(false);
  },
);

/** A key of ours whose modulus has a `-` and a `_` in it, and its signature. */
const RIGHT = {
  key: { n: SIZES[0].n, e: E },
  message: Uint8Array.of(0),
  signature: bytes(SIZES[0].signatures[1], 'base64url'),
};
const LETTERS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

test.each<[string, unknown]>([
  ['has `=` behind its modulus', { ...RIGHT.key, n: `${RIGHT.key.n}=` }],
  [
    'has a zero byte in front of its modulus',
    {
      ...RIGHT.key,
      n: base64url(Uint8Array.of(0, ...bytes(RIGHT.key.n, 'base64url'))),
    },
  ],
  [
    'has `+` and `/` in its modulus',
    {
      ...RIGHT.key,
      n: RIGHT.key.n.replaceAll('-', '+').replaceAll('_', '/'),
    },
  ],
  [
    'has spare bits in the last character of its modulus',
    {
      ...RIGHT.key,
      n: `${RIGHT.key.n.slice(0, -1)}${LETTERS[LETTERS.indexOf(RIGHT.key.n.at(-1)!) + 1]}`,
    },
  ],
  ['has `=` behind its exponent', { ...RIGHT.key, e: 'AQAB=' }],
  ['has a zero byte in front of its exponent', { ...RIGHT.key, e: 'AAEAAQ' }],
  ['has an empty modulus', { ...RIGHT.key, n: '' }],
  ['has an empty exponent', { ...RIGHT.key, e: '' }],
  ['has a number for its modulus', { ...RIGHT.key, n: 65537 }],
  ['has a number for its exponent', { ...RIGHT.key, e: 65537 }],
  ['lacks its modulus', { e: E }],
  ['lacks its exponent', { n: RIGHT.key.n }],
  ['is null', null],
])(
  '[ACCOUNTS-53.1] takes no signature for one of a key that %s',
  (_, written) => {
    expect(written).not.toEqual(RIGHT.key);
    expect(takes(RIGHT.key, RIGHT.message, RIGHT.signature)).toBe(true);

    expect(takes(written, RIGHT.message, RIGHT.signature)).toBe(false);
  },
);
