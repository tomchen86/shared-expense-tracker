import type { ExpenseTexts } from './expense-list';
import { matchesByGroup, noteExcerpt } from './list-search';

const excerpt = (note: string, query: string, ...shown: string[]) =>
  noteExcerpt(note, query, shown);

test('an excerpt starts with the note while up to 16 characters come before the match', () => {
  expect(excerpt('Dental X-Ray required', 'x-ray')).toEqual({
    before: 'Dental ',
    match: 'X-Ray',
    after: ' required',
  });
  expect(excerpt('Referral letter X-Ray', 'x-ray')).toEqual({
    before: 'Referral letter ',
    match: 'X-Ray',
    after: '',
  });
  expect(excerpt('Referral letters X-Ray', 'x-ray')).toEqual({
    before: '…',
    match: 'X-Ray',
    after: '',
  });
});

test('counts characters and not code units, and keeps those a lowercase letter is longer than', () => {
  expect(excerpt(`${'🦷'.repeat(16)}x-ray`, 'X-RAY')?.before).toBe(
    '🦷'.repeat(16),
  );
  expect(excerpt(`${'🦷'.repeat(17)}x-ray`, 'X-RAY')?.before).toBe('…');
  // İ is two characters long in lowercase.
  expect(excerpt('İİİ Taxi home', 'taxi')).toEqual({
    before: 'İİİ ',
    match: 'Taxi',
    after: ' home',
  });
});

test('shows a note of several lines on one', () => {
  expect(excerpt('Bill\nDental\r\nX-Ray\u2028today', 'dental\r\nx')).toEqual({
    before: 'Bill ',
    match: 'Dental  X',
    after: '-Ray today',
  });
});

test('has no excerpt without a search, without a match in the note, or with one the card shows', () => {
  expect(excerpt('Dental X-Ray', '')).toBeUndefined();
  expect(excerpt('Dental X-Ray', 'taxi')).toBeUndefined();
  expect(noteExcerpt(null, 'taxi', [])).toBeUndefined();
  expect(excerpt('Dental X-Ray', 'x-ray', 'Scan', 'X-RAY')).toBeUndefined();
  expect(noteExcerpt('Dental X-Ray', 'x-ray', [undefined])).toBeDefined();
});

test("counts the matches of each group, in the order of the groups' names", () => {
  const texts = (
    spaceId: string,
    groupName: string | null,
    title: string,
  ): ExpenseTexts => ({
    id: title,
    title,
    note: null,
    categoryName: 'Other',
    spaceId,
    groupName,
  });
  expect(
    matchesByGroup(
      [
        texts('b', 'osaka', 'Taxi'),
        texts('a', 'Brisbane', 'Taxi home'),
        texts('b', 'osaka', 'Taxi out'),
        texts('a', 'Brisbane', 'Dinner'),
        // Another group of the same name is a row of its own.
        texts('c', 'Osaka', 'taxi'),
        // A group that is gone has no screen to open.
        texts('d', null, 'Taxi'),
      ],
      'taxi',
      'en-US',
    ),
  ).toEqual([
    { id: 'a', name: 'Brisbane', count: 1 },
    { id: 'b', name: 'osaka', count: 2 },
    { id: 'c', name: 'Osaka', count: 1 },
  ]);
});
