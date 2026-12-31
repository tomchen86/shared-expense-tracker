const LETTERS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/**
 * The bytes that `text` writes in base64url with no padding; undefined for what is no text,
 * and for a text that is not the one way to write them (RFC 7515, 2). Read here, so that
 * every phone takes the same texts, whatever its JavaScript engine lets pass.
 */
export function base64urlBytes(text: unknown): Uint8Array | undefined {
  // A last character by itself has too few bits for a byte.
  if (typeof text !== 'string' || text.length % 4 === 1) return undefined;
  const bytes = new Uint8Array(Math.floor((text.length * 3) / 4));
  let held = 0;
  let bits = 0;
  let count = 0;
  for (let index = 0; index < text.length; index += 1) {
    const value = LETTERS.indexOf(text[index]);
    if (value < 0) return undefined;
    // What is shifted out was written already, and a byte keeps the lowest 8 bits.
    held = (held << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes[count] = held >> bits;
      count += 1;
    }
  }
  // The bits left belong to no byte, and are zeros.
  return (held & ((1 << bits) - 1)) === 0 ? bytes : undefined;
}
