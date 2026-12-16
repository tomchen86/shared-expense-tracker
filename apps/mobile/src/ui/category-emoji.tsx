import { StyleSheet, Text } from 'react-native';
import { fontSizes } from './sizes';
import { useThemeColors } from './theme';

/** An English keyword that must also end its word: the letter after it is no English letter. */
const whole = (word: string) => ({ word, whole: true as const });

type Keyword = string | { word: string; whole: true };

// CATEGORIES-63.4, top to bottom: the first row with a keyword in the name gives its emoji,
// written with the U+FE0F the requirement writes. A Chinese keyword of one Han character counts
// only when no English keyword and no Chinese keyword of two or more Han characters matches.
const ROWS: [Keyword[], string][] = [
  [['coffee', 'cafe', 'café', '咖啡'], '\u2615\uFE0F'],
  [['grocer', 'supermarket', '買菜', '超市', '菜市'], '\u{1F6D2}'],
  [
    [
      'food',
      'dining',
      'restaurant',
      'meal',
      'lunch',
      'dinner',
      'breakfast',
      '餐',
      '食',
      '飯',
    ],
    '\u{1F37D}\uFE0F',
  ],
  [['fuel', 'petrol', 'parking', '加油', '停車'], '\u26FD\uFE0F'],
  [
    [
      'transport',
      'taxi',
      'uber',
      'commute',
      whole('car'),
      whole('cars'),
      '交通',
      '捷運',
      '計程車',
      '公車',
      '高鐵',
    ],
    '\u{1F697}',
  ],
  [
    [
      'travel',
      'trip',
      'flight',
      'hotel',
      'vacation',
      'holiday',
      '旅',
      '機票',
      '住宿',
      '飯店',
    ],
    '\u2708\uFE0F',
  ],
  [['rent', whole('home'), whole('homes'), 'house', '房', '家'], '\u{1F3E0}'],
  [
    [
      whole('bill'),
      whole('bills'),
      'utilit',
      'electric',
      'internet',
      '帳單',
      '水電',
      '電費',
      '網路',
    ],
    '\u26A1\uFE0F',
  ],
  [['shop', 'cloth', '購物', '衣'], '\u{1F6CD}\uFE0F'],
  [
    ['entertain', 'movie', 'cinema', 'game', 'music', '娛樂', '電影', '遊戲'],
    '\u{1F39F}\uFE0F',
  ],
  [['health', 'medic', 'doctor', 'pharmac', '醫', '藥', '健康'], '\u{1F48A}'],
  [['sport', 'gym', 'fitness', '運動', '健身'], '\u{1F3C3}'],
  [['gift', 'present', '禮'], '\u{1F381}'],
  [
    [
      whole('pet'),
      whole('pets'),
      whole('dog'),
      whole('dogs'),
      whole('cat'),
      whole('cats'),
      '寵物',
    ],
    '\u{1F43E}',
  ],
  [['educat', 'school', 'book', 'course', 'tuition', '學', '書'], '\u{1F4DA}'],
];

const TAG = '\u{1F3F7}\uFE0F';

const isEnglishLetter = (character: string | undefined) =>
  character !== undefined && /^[a-z]$/i.test(character);

const isHan = (character: string | undefined) =>
  character !== undefined && /^\p{Script=Han}$/u.test(character);

/**
 * Whether the character just before `at` in `text` is a Han character, read by code point, not
 * UTF-16 unit. The two code units before `at` always hold that whole code point, so only they are
 * read, and a name of many 家 costs linear time.
 */
const hanBefore = (text: string, at: number) =>
  /\p{Script=Han}$/u.test(text.slice(Math.max(0, at - 2), at));

const wordOf = (keyword: Keyword) =>
  typeof keyword === 'string' ? keyword : keyword.word;

/**
 * A Chinese keyword of one Han character, which counts only when no English keyword and no Chinese
 * keyword of two or more Han characters matches.
 */
const isOneHanCharacter = (keyword: Keyword) =>
  typeof keyword === 'string' && keyword.length === 1 && isHan(keyword);

/** The one Chinese keyword that does not count right after a Han character. */
const NOT_AFTER_HAN = '家';

/**
 * Whether `keyword` is in `name`: an English one at a word's start (and end, if whole), a Chinese
 * one anywhere but 家 after a Han character.
 */
function hasKeyword(name: string, keyword: Keyword) {
  const word = wordOf(keyword);
  const ends = typeof keyword !== 'string';
  const english = isEnglishLetter(word[0]);
  for (let at = name.indexOf(word); at !== -1; at = name.indexOf(word, at + 1))
    if (
      english
        ? !isEnglishLetter(name[at - 1]) &&
          !(ends && isEnglishLetter(name[at + word.length]))
        : !(word === NOT_AFTER_HAN && hanBefore(name, at))
    )
      return true;
  return false;
}

const firstRow = (name: string, counts: (keyword: Keyword) => boolean) =>
  ROWS.find(([keywords]) =>
    keywords.some((keyword) => counts(keyword) && hasKeyword(name, keyword)),
  )?.[1];

/** The emoji a category's name gives, worked out from the name as it is now (CATEGORIES-63.4). */
export function nameEmoji(name: string): string {
  const lower = name.toLowerCase();
  return (
    firstRow(lower, (keyword) => !isOneHanCharacter(keyword)) ??
    firstRow(lower, isOneHanCharacter) ??
    TAG
  );
}

/**
 * The icons the app offers for a category, in the order of the category form, each written
 * with the U+FE0F the requirement writes (CATEGORIES-64.1). A chosen icon is saved, synced
 * and compared as these characters.
 */
export const CATEGORY_ICONS: readonly string[] = [
  '\u{1F37D}\uFE0F',
  '\u2615\uFE0F',
  '\u{1F37A}',
  '\u{1F6D2}',
  '\u{1F6CD}\uFE0F',
  '\u{1F455}',
  '\u{1F484}',
  '\u2702\uFE0F',
  '\u{1F697}',
  '\u26FD\uFE0F',
  '\u{1F68C}',
  '\u{1F686}',
  '\u{1F6B2}',
  '\u2708\uFE0F',
  '\u{1F3E8}',
  '\u{1F3E0}',
  '\u{1F6CB}\uFE0F',
  '\u{1F527}',
  '\u26A1\uFE0F',
  '\u{1F4A7}',
  '\u{1F4F1}',
  '\u{1F4BB}',
  '\u{1F39F}\uFE0F',
  '\u{1F3AE}',
  '\u{1F3B5}',
  '\u26BD\uFE0F',
  '\u{1F3C3}',
  '\u{1F4DA}',
  '\u{1F393}',
  '\u{1F48A}',
  '\u{1F3E5}',
  '\u{1F476}',
  '\u{1F43E}',
  '\u{1F381}',
  '\u2764\uFE0F',
  '\u{1F4BC}',
  '\u{1F4B0}',
  '\u{1F4B3}',
  '\u{1F6E1}\uFE0F',
  TAG,
];

/**
 * A category's emoji (CATEGORIES-64.1, CATEGORIES-65.1): its chosen icon when that is one
 * the app offers, compared character for character, and the emoji its name gives when it
 * has none or one the app does not offer. Uncategorized always shows the emoji of its name.
 */
export function categoryEmoji(category: {
  name: string;
  icon?: string;
  isUncategorized?: boolean;
}): string {
  const { name, icon, isUncategorized } = category;
  return icon !== undefined && !isUncategorized && CATEGORY_ICONS.includes(icon)
    ? icon
    : nameEmoji(name);
}

// The system grows the emoji with the text, up to twice its size: on iOS by the text size, on
// Android as it grows the card's other text, large text less than small (LEDGER-33.5).
const LARGEST_SCALE = 2;

/**
 * A category's emoji, on no fill of its own. A screen reader skips it: the category's name is
 * read beside it.
 */
export function CategoryEmoji({ emoji }: { emoji: string }) {
  const colors = useThemeColors();
  return (
    <Text
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      maxFontSizeMultiplier={LARGEST_SCALE}
      // An emoji draws its own colors; the text color is there for every text to have one.
      style={[styles.emoji, { color: colors.text }]}
    >
      {emoji}
    </Text>
  );
}

const styles = StyleSheet.create({
  emoji: { fontSize: fontSizes.cardEmoji },
});
