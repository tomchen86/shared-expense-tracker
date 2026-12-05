import { SNAPSHOT_CHUNK_LIMIT } from './group-snapshots';
import { isHexContent } from './wire';

// isHexContent reads the text with Uint8Array.fromHex where the runtime has it, as the
// API's do, and with a regular expression where it does not, as on Hermes (issue #278).
// Either way it gives the same answers.

const DIGITS = '0123456789abcdef';
/** `bytes` bytes, as text that has every lowercase hexadecimal digit in turn. */
const hexOf = (bytes: number) =>
  DIGITS.repeat(Math.ceil(bytes / 8)).slice(0, bytes * 2);

const Bytes = Uint8Array as unknown as { fromHex?: unknown };
const fromHex = Object.getOwnPropertyDescriptor(Uint8Array, 'fromHex')!;

afterEach(() => {
  Object.defineProperty(Uint8Array, 'fromHex', fromHex);
  jest.restoreAllMocks();
});

test('the runtime the tests run on has Uint8Array.fromHex', () => {
  expect(typeof Bytes.fromHex).toBe('function');
});

test('reads the text with Uint8Array.fromHex where the runtime has it', () => {
  const read = jest.spyOn(
    Bytes as { fromHex(hex: string): unknown },
    'fromHex',
  );

  expect(isHexContent(hexOf(41), 41, 41)).toBe(true);
  expect(read).toHaveBeenCalledTimes(1);
});

describe.each([
  ['with Uint8Array.fromHex', () => {}],
  [
    'with no Uint8Array.fromHex, as on Hermes',
    () => {
      delete Bytes.fromHex;
    },
  ],
])('%s', (_, setUp) => {
  beforeEach(setUp);

  test('takes lowercase hexadecimal within the limits', () => {
    expect(isHexContent(hexOf(41), 41, 42)).toBe(true);
    expect(isHexContent(hexOf(42), 41, 42)).toBe(true);
    expect(
      isHexContent(
        hexOf(SNAPSHOT_CHUNK_LIMIT),
        SNAPSHOT_CHUNK_LIMIT,
        SNAPSHOT_CHUNK_LIMIT,
      ),
    ).toBe(true);
  });

  test('refuses a capital, which Uint8Array.fromHex would read', () => {
    for (const capital of 'ABCDEF') {
      expect(isHexContent(`${hexOf(20)}0${capital}`, 21, 21)).toBe(false);
      expect(isHexContent(`${capital}0${hexOf(20)}`, 21, 21)).toBe(false);
    }
  });

  test('refuses every character that is no lowercase hexadecimal digit', () => {
    const refused: string[] = [];
    const takenWrongly: string[] = [];
    for (let code = 0; code <= 0xffff; code += 1) {
      const character = String.fromCharCode(code);
      const taken = isHexContent(`ab${character}0`, 2, 2);
      if (DIGITS.includes(character)) {
        if (!taken) refused.push(character);
      } else if (taken) {
        takenWrongly.push(code.toString(16));
      }
    }

    expect(refused).toEqual([]);
    expect(takenWrongly).toEqual([]);
  });

  test('refuses the largest chunk when only its last character is wrong', () => {
    const chunk = hexOf(SNAPSHOT_CHUNK_LIMIT);
    for (const last of ['A', 'g', ' ', 'à']) {
      expect(
        isHexContent(
          chunk.slice(0, -1) + last,
          SNAPSHOT_CHUNK_LIMIT,
          SNAPSHOT_CHUNK_LIMIT,
        ),
      ).toBe(false);
    }
  });

  test('refuses an odd number of characters, a length outside the limits, and what is no text', () => {
    expect(isHexContent(`${hexOf(41)}0`, 41, 42)).toBe(false);
    expect(isHexContent(hexOf(40), 41, 42)).toBe(false);
    expect(isHexContent(hexOf(43), 41, 42)).toBe(false);
    expect(isHexContent(42, 0, 42)).toBe(false);
    expect(isHexContent(null, 0, 42)).toBe(false);
  });
});
