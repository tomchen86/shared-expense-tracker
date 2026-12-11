// The characters that no text a person typed may hold in an event or a snapshot
// (SYNC-468.1, ADR-0066): the control characters U+0000 to U+001F and U+007F to U+009F, and
// a surrogate without its other half. iOS stores a text only up to its first NUL, and an
// unpaired surrogate has no UTF-8 form, so each phone would store its own text for one.
// Every phone refuses them where it judges an event, and the app's text fields take them out
// as they are typed (SHELL-76.1), by this one definition.

const isHighSurrogate = (unit: number) => unit >= 0xd800 && unit <= 0xdbff;
const isLowSurrogate = (unit: number) => unit >= 0xdc00 && unit <= 0xdfff;

/**
 * Whether the UTF-16 code unit at `index` of `text` is one of those characters. With
 * `lines`, a line feed and a tab are not, as in an expense's note.
 */
function isRefusedAt(text: string, index: number, lines: boolean): boolean {
  const unit = text.charCodeAt(index);
  if (unit === 0x0a || unit === 0x09) return !lines;
  if (unit <= 0x1f || (unit >= 0x7f && unit <= 0x9f)) return true;
  // Past either end of the text there is no code unit, and so no other half.
  if (isHighSurrogate(unit)) return !isLowSurrogate(text.charCodeAt(index + 1));
  return isLowSurrogate(unit) && !isHighSurrogate(text.charCodeAt(index - 1));
}

/**
 * Whether a value is a text that holds none of those characters (SYNC-468.1). Nothing else
 * is asked of it: it may be empty, and may start or end with spaces.
 */
export function isSyncText(value: unknown, lines = false): value is string {
  if (typeof value !== 'string') return false;
  for (let index = 0; index < value.length; index += 1)
    if (isRefusedAt(value, index, lines)) return false;
  return true;
}

/**
 * `text` without those characters, the others in their order (SHELL-76.1): the text itself
 * when it holds none.
 */
export function cleanSyncText(text: string, lines = false): string {
  let cleaned = '';
  let from = 0;
  for (let index = 0; index < text.length; index += 1) {
    if (!isRefusedAt(text, index, lines)) continue;
    cleaned += text.slice(from, index);
    from = index + 1;
  }
  return from === 0 ? text : cleaned + text.slice(from);
}
