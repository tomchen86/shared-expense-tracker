import { RECORDING_SHORTCUTS } from '../../src/ledger/recording-shortcuts';

// What stands in the build's constant, whatever it is. That each link opens its shortcut, and that
// the shortcut has the name beside it, only a phone shows.

test('names no shortcut, or one for each language: an iCloud link and a name', () => {
  if (RECORDING_SHORTCUTS === null) return;
  const { en, 'zh-Hant': chinese } = RECORDING_SHORTCUTS;

  for (const { link, name } of [en, chinese]) {
    expect(link).toMatch(
      /^https:\/\/www\.icloud\.com\/shortcuts\/[0-9a-f]{32}$/,
    );
    expect(name).not.toBe('');
    expect(name).toBe(name.trim());
  }
  expect(chinese.link).not.toBe(en.link);
});
