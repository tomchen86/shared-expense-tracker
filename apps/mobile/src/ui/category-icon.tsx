import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';

type CategorySymbol = Exclude<SymbolViewProps['name'], string>;

/** An English keyword that must also end its word: the letter after it is no English letter. */
const whole = (word: string) => ({ word, whole: true as const });

type Keyword = string | { word: string; whole: true };

// CATEGORIES-63.1, top to bottom: the first row with a keyword in the name gives its symbol.
const ROWS: [Keyword[], CategorySymbol][] = [
  [
    ['coffee', 'cafe', 'café', '咖啡'],
    { ios: 'cup.and.saucer.fill', android: 'local_cafe' },
  ],
  [
    ['grocer', 'supermarket', '買菜', '超市', '菜市'],
    { ios: 'cart.fill', android: 'shopping_cart' },
  ],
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
    { ios: 'fork.knife', android: 'restaurant' },
  ],
  [
    ['fuel', 'petrol', 'parking', '加油', '停車'],
    { ios: 'fuelpump.fill', android: 'local_gas_station' },
  ],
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
    { ios: 'car.fill', android: 'directions_car' },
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
    ],
    { ios: 'airplane', android: 'flight' },
  ],
  [
    ['rent', 'home', 'house', '房', '家'],
    { ios: 'house.fill', android: 'home' },
  ],
  [
    ['bill', 'utilit', 'electric', 'internet', '帳單', '水電', '電費', '網路'],
    { ios: 'bolt.fill', android: 'bolt' },
  ],
  [
    ['shop', 'cloth', '購物', '衣'],
    { ios: 'bag.fill', android: 'shopping_bag' },
  ],
  [
    ['entertain', 'movie', 'cinema', 'game', 'music', '娛樂', '電影', '遊戲'],
    { ios: 'ticket.fill', android: 'local_activity' },
  ],
  [
    ['health', 'medic', 'doctor', 'pharmac', '醫', '藥', '健康'],
    { ios: 'heart.fill', android: 'favorite' },
  ],
  [
    ['sport', 'gym', 'fitness', '運動', '健身'],
    { ios: 'figure.run', android: 'directions_run' },
  ],
  [['gift', 'present', '禮'], { ios: 'gift.fill', android: 'redeem' }],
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
    { ios: 'pawprint.fill', android: 'pets' },
  ],
  [
    ['educat', 'school', 'book', 'course', 'tuition', '學', '書'],
    { ios: 'book.fill', android: 'menu_book' },
  ],
];

const TAG: CategorySymbol = { ios: 'tag.fill', android: 'sell' };

const isEnglishLetter = (character: string | undefined) =>
  character !== undefined && /^[a-z]$/i.test(character);

/** Whether `keyword` is in `name`: an English one at a word's start (and end, if whole), a Chinese one anywhere. */
function hasKeyword(name: string, keyword: Keyword) {
  const { word, whole: ends } =
    typeof keyword === 'string' ? { word: keyword, whole: false } : keyword;
  const english = isEnglishLetter(word[0]);
  for (let at = name.indexOf(word); at !== -1; at = name.indexOf(word, at + 1))
    if (
      !english ||
      (!isEnglishLetter(name[at - 1]) &&
        !(ends && isEnglishLetter(name[at + word.length])))
    )
      return true;
  return false;
}

/** The symbol of a category, worked out from its name as it is now (CATEGORIES-63.1). */
export function categorySymbol(name: string): CategorySymbol {
  const lower = name.toLowerCase();
  return (
    ROWS.find(([keywords]) =>
      keywords.some((keyword) => hasKeyword(lower, keyword)),
    )?.[1] ?? TAG
  );
}

const TILE = 32;
const LARGEST_TILE = 64;

/**
 * A category's tile: a rounded square in its color with its white symbol, as iOS Settings
 * draws a row's icon. It grows with the text, up to twice its size (LEDGER-33.4). A screen
 * reader skips it: the category's name is read beside it.
 */
export function CategoryTile({ name, color }: { name: string; color: string }) {
  const { fontScale } = useWindowDimensions();
  const side = Math.min(TILE * fontScale, LARGEST_TILE);
  const icon = (side * 9) / 16;
  return (
    <View
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.tile,
        { width: side, height: side, borderRadius: side / 4 },
        { backgroundColor: color },
      ]}
    >
      <SymbolView
        name={categorySymbol(name)}
        // On Android the symbol is a glyph that grows with the text by itself, so its size
        // is the drawn size at the standard text size, and its frame fits the glyph.
        size={Platform.OS === 'android' ? icon / fontScale : icon}
        // eslint-disable-next-line no-restricted-syntax -- white on the category's color in both appearances, as iOS Settings draws an icon (ADR-0054).
        tintColor="#FFFFFF"
        style={
          Platform.OS === 'android'
            ? styles.glyph
            : { width: icon, height: icon }
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  glyph: { width: 'auto', height: 'auto' },
});
