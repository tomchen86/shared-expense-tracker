import { cleanSyncText, isSyncText } from './text';

const HIGH = '\ud83d';
const LOW = '\ude00';

test('a text keeps a pair of surrogates whatever stands around it', () => {
  const pair = HIGH + LOW;
  for (const text of [pair, `a${pair}b`, pair + pair, `\u0000${pair}\u0000`]) {
    expect(cleanSyncText(text).split(pair).length).toBe(
      text.split(pair).length,
    );
  }
  expect(isSyncText(pair + pair)).toBe(true);
});

test('removing a character between two halves does not join them into a pair', () => {
  expect(cleanSyncText(`${HIGH}\u0000${LOW}`)).toBe('');
  expect(cleanSyncText(`a${HIGH}\n${LOW}b`, true)).toBe('a\nb');
});

test('each surrogate without its other half goes, however many stand together', () => {
  expect(cleanSyncText(LOW + LOW + HIGH + HIGH)).toBe('');
  expect(cleanSyncText(HIGH + HIGH + LOW + LOW)).toBe(HIGH + LOW);
  expect(cleanSyncText(`\u0000${LOW}`)).toBe('');
});

test('a cleaned text is one the rule allows, and cleaning it again changes nothing', () => {
  const texts = [
    '',
    'Dinner',
    `D\u0000in\tn\ner\r\u007f\u0085\u009f`,
    `${LOW}晚餐 ${HIGH}${LOW}${HIGH}\u2028x`,
  ];
  for (const text of texts)
    for (const lines of [false, true]) {
      const cleaned = cleanSyncText(text, lines);
      expect(isSyncText(cleaned, lines)).toBe(true);
      expect(cleanSyncText(cleaned, lines)).toBe(cleaned);
    }
});

test('what is no text is not a text the rule allows', () => {
  for (const value of [undefined, null, 7, ['Dinner'], { text: 'Dinner' }])
    expect(isSyncText(value)).toBe(false);
});
