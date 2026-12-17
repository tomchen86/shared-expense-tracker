import { useMessages } from '../ui/i18n/provider';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CATEGORY_ICONS, nameEmoji } from '../ui/category-emoji';
import { GroupedSection } from '../ui/grouped-section';
import { circle, fontSizes } from '../ui/sizes';
import { useThemeColors } from '../ui/theme';

export interface IconSectionProps {
  /** The name now in the form's name field, which decides the emoji Automatic shows. */
  name: string;
  /**
   * The icon selected: null for Automatic, which stands for no chosen icon. An icon the app
   * does not offer marks none of the buttons (CATEGORIES-67.1).
   */
  selected: string | null;
  /** Called with the icon of the button pressed, or null for Automatic. */
  onSelect: (icon: string | null) => void;
}

/**
 * The buttons under ICON on the category form (CATEGORIES-66.2): Automatic, with the emoji
 * the name gives, then the icons the app offers, in their order. An emoji draws its own
 * colors, on no fill; the selected button has the ring a selected color has. None is ever
 * disabled: categories of one scope may have the same icon.
 */
export function IconSection({ name, selected, onSelect }: IconSectionProps) {
  const t = useMessages();

  const colors = useThemeColors();
  const ring = (isSelected: boolean) =>
    isSelected && [styles.selected, { borderColor: colors.accent }];
  return (
    <GroupedSection style={styles.section}>
      <View style={styles.grid}>
        <Pressable
          accessibilityLabel={t('categories.automaticIcon')}
          accessibilityRole="button"
          accessibilityState={{ selected: selected === null }}
          hitSlop={4}
          onPress={() => onSelect(null)}
          style={[styles.button, styles.automatic, ring(selected === null)]}
        >
          <Text style={[styles.automaticLabel, { color: colors.text }]}>
            {t('categories.automatic')}
          </Text>
          <Text style={[styles.emoji, { color: colors.text }]}>
            {nameEmoji(name)}
          </Text>
        </Pressable>
        {CATEGORY_ICONS.map((icon) => (
          <Pressable
            key={icon}
            accessibilityLabel={t('categories.selectIcon', { icon })}
            accessibilityRole="button"
            accessibilityState={{ selected: selected === icon }}
            hitSlop={4}
            onPress={() => onSelect(icon)}
            style={[styles.button, ring(selected === icon)]}
          >
            {/* An emoji draws its own colors; the text color is there for every text to have one. */}
            <Text style={[styles.emoji, { color: colors.text }]}>{icon}</Text>
          </Pressable>
        ))}
      </View>
    </GroupedSection>
  );
}

const { width: side, borderRadius } = circle(44);

const styles = StyleSheet.create({
  section: {
    padding: 16,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  // A circle at the default text size, as a color's button is; it grows with the emoji.
  button: {
    minWidth: side,
    minHeight: side,
    borderRadius,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  automatic: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 12,
  },
  selected: {
    borderWidth: 3,
  },
  automaticLabel: {
    fontSize: fontSizes.subheadline,
  },
  emoji: {
    fontSize: fontSizes.cardEmoji,
  },
});
