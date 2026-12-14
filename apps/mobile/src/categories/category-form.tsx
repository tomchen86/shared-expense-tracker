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

const ALREADY_EXISTS = 'A category with this name already exists.';
const ALL_COLORS_USED = 'All category colors are already in use.';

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
  const colors = useThemeColors();
  const freeColors = availableCategoryColors(otherCategories);
  const freeColorSet = new Set(freeColors);

  const [name, setName] = useState(editingCategory ? editingCategory.name : '');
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
    // not save the name then (CATEGORIES-12.3).
    const unchanged = editingCategory?.name.trim() === trimmed;
    const problem = categoryNameProblem(
      trimmed,
      unchanged ? [] : otherCategories,
    );
    if (problem === 'duplicate') {
      setDuplicateError(true);
      AccessibilityInfo.announceForAccessibility(ALREADY_EXISTS);
      return;
    }
    if (problem !== undefined) return;

    savingRef.current = true;
    setIsSaving(true);
    try {
      await onSave({ name: trimmed, color, icon: chosenIcon.current });
    } catch (error) {
      // The form stays open with what it holds, in Group Categories and in an expense's
      // form alike (SYNC-460.1).
      if (error instanceof ReadOnlyCopyError) alertReadOnlyCopy('categories');
      else
        Alert.alert(
          'Unable to Save Category',
          'Your category could not be saved. Please try again.',
        );
    } finally {
      savingRef.current = false;
      if (mountedRef.current) {
        setIsSaving(false);
      }
    }
  }

  const title = editingCategory ? 'Edit Category' : 'New Category';
  const submitLabel = editingCategory ? 'Save' : 'Add';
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
      cancel={{ label: 'Cancel', disabled: isSaving, onPress: handleCancel }}
      confirm={{
        label: submitLabel,
        disabled: submitDisabled,
        onPress: () => void handleSubmit(),
      }}
    >
      <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
        NAME
      </Text>
      <GroupedSection>
        <TextInput
          accessibilityLabel="Category name"
          editable={!isSaving}
          maxLength={MAX_CATEGORY_NAME_LENGTH}
          onChangeText={(typed) => {
            // Without what no event's text may hold (SHELL-76.1).
            const next = cleanSyncText(typed);
            typedName.current = next;
            setName(next);
            if (duplicateError) setDuplicateError(false);
          }}
          placeholder="Category name"
          placeholderTextColor={colors.placeholder}
          style={[styles.input, { color: colors.text }]}
          value={name}
        />
      </GroupedSection>
      {duplicateError && (
        <Text style={[styles.error, { color: colors.error }]}>
          {ALREADY_EXISTS}
        </Text>
      )}

      <Text
        style={[
          styles.sectionLabel,
          styles.nextSection,
          { color: colors.textMuted },
        ]}
      >
        COLOR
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
                    ? `Color ${color} already in use`
                    : `Select color ${color}`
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
          {ALL_COLORS_USED}
        </Text>
      )}

      <Text
        style={[
          styles.sectionLabel,
          styles.nextSection,
          { color: colors.textMuted },
        ]}
      >
        ICON
      </Text>
      <IconSection
        name={name}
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
