import { displayName } from './display';
import { message as currentMessage, useMessages } from '../ui/i18n/provider';
import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  CATEGORY_COLORS,
  MAX_CATEGORY_NAME_LENGTH,
  availableCategoryColors,
  categoryNameProblem,
  cleanSyncText,
} from '@shared-expense/domain';
import { alertReadOnlyCopy } from '../groups/read-only-copy-alert';
import { ReadOnlyCopyError } from '../sync/records';
import { useThemeColors } from '../ui/theme';
import { GroupedSection } from '../ui/grouped-section';
import { Sheet } from '../ui/sheet';
import { IconSection } from './icon-section';
import type { Category } from './repository';
import { fontSizes, circle } from '../ui/sizes';

const ALREADY_EXISTS = 'categories.duplicate';
const ALL_COLORS_USED = 'categories.colorsFull';

export interface CategoryFormProps {
  /** The category Edit Category opened with, which stays the same while the form is open. */
  editingCategory: Category | null;
  otherCategories: readonly Category[];
  onCancel: () => void;
  /**
   * `icon` is the icon selected under ICON, or null for Automatic. A form left on what it
   * opened with gives the chosen icon `editingCategory` had then, which decides whether the
   * save writes the icon (CATEGORIES-68.2).
   */
  onSave: (input: {
    name: string;
    nameChanged?: boolean;
    color: string;
    icon: string | null;
  }) => Promise<void>;
}

export function CategoryForm({
  editingCategory,
  otherCategories,
  onCancel,
  onSave,
}: CategoryFormProps) {
  const t = useMessages();

  const colors = useThemeColors();
  const freeColors = availableCategoryColors(otherCategories);
  const freeColorSet = new Set(freeColors);

  const opening = editingCategory ? displayName(editingCategory, t) : '';
  const [comparison, setComparison] = useState(opening);
  const [name, setName] = useState(opening);
  const [lastOpening, setLastOpening] = useState(opening);
  const [selectedColor, setSelectedColor] = useState<string | undefined>(() => {
    if (editingCategory) {
      return (
        CATEGORY_COLORS.find(
          (paletteColor) =>
            paletteColor.toUpperCase() === editingCategory.color.toUpperCase(),
        ) ?? editingCategory.color
      );
    }
    return freeColors[0];
  });
  // What the form holds now, which Add and Save save. `name` and `selectedColor` can be
  // older: when the phone is busy, the keys typed or the color pressed just before Add
  // or Save reach React in the same batch as it, and they are still from the render
  // before them.
  const typedName = useRef(name);
  const chosenColor = useRef(selectedColor);
  // On a language change keep a draft and the text it is being compared to
  // together. A changed draft can equal the translation in the new language.
  if (lastOpening !== opening) {
    setLastOpening(opening);
    if (name.trim() === comparison.trim()) {
      setComparison(opening);
      setName(opening);
      typedName.current = opening;
    }
  }
  // The icon selected under ICON: the category's chosen icon as the form opened, null for
  // none, until a button is pressed. Events applied while the form is open do not change
  // it (SYNC-474.2).
  const [selectedIcon, setSelectedIcon] = useState(
    editingCategory?.icon ?? null,
  );
  const chosenIcon = useRef(selectedIcon);
  const [duplicateError, setDuplicateError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  function handleCancel() {
    if (savingRef.current) return;
    onCancel();
  }

  async function handleSubmit() {
    if (savingRef.current) return;
    const trimmed = typedName.current.trim();
    const color = chosenColor.current;
    if (!trimmed || !color) return;

    // A name left as Edit Category opened with is not checked against the other categories:
    // another phone can give one of them that name while the form is open, and Save does
    // not save the name then (CATEGORIES-12.4).
    const unchanged = editingCategory !== null && comparison.trim() === trimmed;
    const problem = categoryNameProblem(
      trimmed,
      unchanged ? [] : otherCategories,
    );
    if (problem === 'duplicate') {
      setDuplicateError(true);
      AccessibilityInfo.announceForAccessibility(
        currentMessage(ALREADY_EXISTS),
      );
      return;
    }
    if (problem !== undefined) return;

    savingRef.current = true;
    setIsSaving(true);
    try {
      await onSave({
        name: unchanged ? editingCategory.name : trimmed,
        color,
        icon: chosenIcon.current,
        ...(editingCategory && { nameChanged: !unchanged }),
      });
    } catch (error) {
      // The form stays open with what it holds, in Group Categories and in an expense's
      // form alike (SYNC-460.1).
      if (error instanceof ReadOnlyCopyError) alertReadOnlyCopy('categories');
      else
        Alert.alert(
          currentMessage('categories.saveError'),
          currentMessage('categories.saveFailed'),
          [{ text: currentMessage('common.ok') }],
        );
    } finally {
      savingRef.current = false;
      if (mountedRef.current) {
        setIsSaving(false);
      }
    }
  }

  const title = editingCategory ? t('categories.edit') : t('categories.new');
  const submitLabel = editingCategory ? t('common.save') : t('common.add');
  const submitDisabled = isSaving || name.trim().length === 0 || !selectedColor;
  // Read from the colors that are free now, so it goes when one becomes free, and never
  // shown beside a selected color, which another category can have too (CATEGORIES-13.4).
  const allColorsUsed = !selectedColor && freeColors.length === 0;

  return (
    <Sheet
      visible
      title={title}
      onClose={handleCancel}
      dismissible={!isSaving}
      cancel={{
        label: t('common.cancel'),
        disabled: isSaving,
        onPress: handleCancel,
      }}
      confirm={{
        label: submitLabel,
        disabled: submitDisabled,
        onPress: () => void handleSubmit(),
      }}
    >
      <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
        {t('categories.nameHeader')}
      </Text>
      <GroupedSection>
        <TextInput
          accessibilityLabel={t('categories.name')}
          editable={!isSaving}
          maxLength={MAX_CATEGORY_NAME_LENGTH}
          onChangeText={(typed) => {
            // Without what no event's text may hold (SHELL-76.1).
            const next = cleanSyncText(typed);
            typedName.current = next;
            setName(next);
            if (duplicateError) setDuplicateError(false);
          }}
          placeholder={t('categories.name')}
          placeholderTextColor={colors.placeholder}
          style={[styles.input, { color: colors.text }]}
          value={name}
        />
      </GroupedSection>
      {duplicateError && (
        <Text style={[styles.error, { color: colors.error }]}>
          {t(ALREADY_EXISTS)}
        </Text>
      )}

      <Text
        style={[
          styles.sectionLabel,
          styles.nextSection,
          { color: colors.textMuted },
        ]}
      >
        {t('categories.color')}
      </Text>
      <GroupedSection style={styles.colorSection}>
        <View style={styles.colorGrid}>
          {CATEGORY_COLORS.map((color) => {
            const unavailable = !freeColorSet.has(color);
            // Also a color another category uses: the form keeps the color it opened with
            // or the user tapped when another category gets it (CATEGORIES-71.1).
            const selected =
              selectedColor?.toUpperCase() === color.toUpperCase();
            return (
              <Pressable
                key={color}
                accessibilityLabel={
                  unavailable
                    ? t('categories.colorInUse', { color })
                    : t('categories.selectColor', { color })
                }
                accessibilityRole="button"
                accessibilityState={{ disabled: unavailable, selected }}
                disabled={unavailable}
                hitSlop={4}
                onPress={() => {
                  if (!unavailable && !savingRef.current) {
                    chosenColor.current = color;
                    setSelectedColor(color);
                  }
                }}
                style={styles.colorButton}
              >
                {/* The color and the selection's border are two views, so that a color
                    another category uses is dimmed alone: the border around it is as
                    strong as around any other selected color (CATEGORIES-72.1). */}
                <View
                  style={[
                    styles.colorFill,
                    { backgroundColor: color },
                    unavailable && styles.unavailableColorFill,
                  ]}
                />
                <View
                  style={[
                    styles.colorBorder,
                    selected && styles.selectedColorBorder,
                    selected && { borderColor: colors.accent },
                  ]}
                />
              </Pressable>
            );
          })}
        </View>
      </GroupedSection>
      {allColorsUsed && (
        <Text style={[styles.note, { color: colors.textMuted }]}>
          {t(ALL_COLORS_USED)}
        </Text>
      )}

      <Text
        style={[
          styles.sectionLabel,
          styles.nextSection,
          { color: colors.textMuted },
        ]}
      >
        {t('categories.icon')}
      </Text>
      <IconSection
        name={
          editingCategory && name.trim() === comparison.trim()
            ? editingCategory.name
            : name
        }
        selected={selectedIcon}
        onSelect={(icon) => {
          // Locked while the category is being saved (CATEGORIES-69.1).
          if (!savingRef.current) {
            chosenIcon.current = icon;
            setSelectedIcon(icon);
          }
        }}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sectionLabel: {
    fontSize: fontSizes.footnote,
    marginLeft: 16,
    marginBottom: 8,
  },
  nextSection: {
    marginTop: 28,
  },
  input: {
    fontSize: fontSizes.body,
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  error: {
    fontSize: fontSizes.subheadline,
    marginHorizontal: 16,
    marginTop: 8,
  },
  colorSection: {
    padding: 16,
  },
  colorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  colorButton: circle(44),
  colorFill: {
    ...StyleSheet.absoluteFill,
    borderRadius: circle(44).borderRadius,
  },
  unavailableColorFill: {
    opacity: 0.22,
  },
  // Over the color, as a view's own border is drawn over its background.
  colorBorder: {
    ...StyleSheet.absoluteFill,
    borderRadius: circle(44).borderRadius,
  },
  selectedColorBorder: {
    borderWidth: 3,
  },
  note: {
    fontSize: fontSizes.footnote,
    marginHorizontal: 16,
    marginTop: 8,
  },
});
