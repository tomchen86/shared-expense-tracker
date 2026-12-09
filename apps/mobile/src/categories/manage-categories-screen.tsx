import { Fragment, useCallback, useRef, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { isReadOnlyGroup, listGroups } from '../groups';
import { categoryExpenseCounts } from '../ledger/expenses';
import { useLocalDatabase, useLocalIdentity } from '../shell';
import { useSyncedFocusEffect } from '../sync/use-synced-focus-effect';
import { HeaderActions } from '../ui/header-actions';
import { OpaqueSection } from '../ui/grouped-section';
import { SwipeScrollView } from '../ui/swipe-action';
import { useThemeColors } from '../ui/theme';
import { useSheetScroll } from '../ui/use-sheet-scroll';
import { CategoryForm } from './category-form';
import { CategoryRow } from './category-row';
import {
  createCategory,
  deleteCategory,
  isUncategorizedCategory,
  listCategories,
  moveAndArchiveCategory,
  setCategoryArchived,
  updateCategory,
  type Category,
} from './repository';
import { fontSizes, radii, circle } from '../ui/sizes';

type FormState = { kind: 'add' } | { kind: 'edit'; category: Category };

export function ManageCategoriesSheet() {
  return <ManageCategoriesScreen asSheet />;
}

export function ManageCategoriesScreen({
  asSheet = false,
}: {
  asSheet?: boolean;
} = {}) {
  const database = useLocalDatabase();
  const identity = useLocalIdentity();
  const colors = useThemeColors();
  const sheetScroll = useSheetScroll(asSheet);
  const { scopeKind, spaceId } = useLocalSearchParams();
  const groupId =
    scopeKind === 'group' && typeof spaceId === 'string' && spaceId
      ? spaceId
      : undefined;
  const managedSpaceId = groupId ?? identity.personalSpaceId;
  const [checkedGroup, setCheckedGroup] = useState<{
    id: string | undefined;
    exists: boolean;
    /** The group can only be looked at: it is archived, or a read-only copy (CATEGORIES-60.1). */
    archived: boolean;
    copy: boolean;
  }>();
  const groupExists = groupId
    ? checkedGroup?.id === groupId
      ? checkedGroup.exists
      : undefined
    : true;
  const groupArchived =
    !!groupId && checkedGroup?.id === groupId && checkedGroup.archived;
  const groupIsCopy =
    !!groupId && checkedGroup?.id === groupId && checkedGroup.copy;
  const [categories, setCategories] = useState<Category[]>([]);
  const [expenseCounts, setExpenseCounts] = useState(new Map<string, number>());
  const [error, setError] = useState<unknown>();
  const pending = useRef<
    | Promise<{
        rows: Category[];
        exists: boolean;
        archived: boolean;
        copy: boolean;
      }>
    | undefined
  >(undefined);
  const [formState, setFormState] = useState<FormState | null>(null);
  const [movingCategory, setMovingCategory] = useState<Category | null>(null);
  const updatingRef = useRef(false);
  const [updating, setUpdating] = useState(false);

  useSyncedFocusEffect(
    database,
    managedSpaceId,
    useCallback(() => {
      let active = true;
      const read = Promise.all([
        listCategories(database, managedSpaceId),
        categoryExpenseCounts(database),
        groupId ? listGroups(database) : Promise.resolve([]),
      ]).then(([rows, counts, groups]) => {
        const group = groups.find((group) => group.id === groupId);
        const fresh = {
          rows,
          exists: group !== undefined,
          archived: group ? isReadOnlyGroup(group) : false,
          copy: group?.readOnlyCopy !== undefined,
        };
        if (active) {
          setCategories(rows);
          setExpenseCounts(counts);
          setCheckedGroup({ id: groupId, ...fresh });
        }
        return fresh;
      });
      pending.current = read;
      read.then(
        () => {
          if (pending.current === read) pending.current = undefined;
        },
        (failure: unknown) => {
          if (pending.current === read) pending.current = undefined;
          if (active) setError(failure);
        },
      );
      return () => {
        active = false;
      };
    }, [database, groupId, managedSpaceId]),
  );

  /** Runs `go` on the categories as read again, once a read in progress has finished, if they can be edited then. */
  function afterRead(go: (rows: Category[]) => void) {
    const read = pending.current;
    if (read === undefined) {
      if (groupExists && !groupArchived) go(categories);
      return;
    }
    void read.then(
      (fresh) => {
        if (!groupId || (fresh.exists && !fresh.archived)) go(fresh.rows);
      },
      () => undefined,
    );
  }

  async function handleSave(input: { name: string; color: string }) {
    if (formState?.kind === 'edit') {
      const editingId = formState.category.id;
      await updateCategory(database, {
        id: editingId,
        name: input.name,
        color: input.color,
      });
      setCategories((current) =>
        current.map((category) =>
          category.id === editingId
            ? { ...category, name: input.name, color: input.color }
            : category,
        ),
      );
    } else {
      const created = await createCategory(database, {
        ...input,
        createdByUserId: identity.userId,
        spaceId: managedSpaceId,
      });
      setCategories((current) => [...current, created]);
    }
    setFormState(null);
  }

  function updateFailed() {
    Alert.alert(
      'Unable to Update Category',
      'Your change could not be saved. Please try again.',
    );
  }

  async function update(write: () => Promise<void>, saved: () => void) {
    if (updatingRef.current) return;
    updatingRef.current = true;
    setUpdating(true);
    try {
      await write();
      saved();
    } catch {
      updateFailed();
    } finally {
      updatingRef.current = false;
      setUpdating(false);
    }
  }

  function showArchived(id: string, isArchived: boolean) {
    setCategories((current) =>
      current.map((category) =>
        category.id === id ? { ...category, isArchived } : category,
      ),
    );
  }

  function archive(category: Category, archived: boolean) {
    void update(
      () => setCategoryArchived(database, category.id, archived),
      () => showArchived(category.id, archived),
    );
  }

  async function remove(category: Category) {
    if (updatingRef.current) return;
    updatingRef.current = true;
    try {
      const counts = await categoryExpenseCounts(database);
      setExpenseCounts(counts);
      const count = counts.get(category.id) ?? 0;
      if (count === 0) {
        Alert.alert(
          'Delete Category?',
          'This permanently removes the category.',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Delete',
              style: 'destructive',
              onPress: () =>
                void update(
                  () => deleteCategory(database, category.id),
                  () =>
                    setCategories((current) =>
                      current.filter((item) => item.id !== category.id),
                    ),
                ),
            },
          ],
        );
      } else if (!category.isArchived) {
        Alert.alert(
          `Archive “${category.name}”?`,
          `This category is used by ${count} ${count === 1 ? 'expense' : 'expenses'}. Existing expenses will keep their category, but it will no longer appear for new expenses.`,
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Move Expenses…',
              onPress: () => setMovingCategory(category),
            },
            { text: 'Archive', onPress: () => archive(category, true) },
          ],
        );
      }
    } catch (failure) {
      setError(failure);
    } finally {
      updatingRef.current = false;
    }
  }

  function move(target: Category) {
    if (!movingCategory) return;
    const sourceId = movingCategory.id;
    void update(
      () => moveAndArchiveCategory(database, sourceId, target.id),
      () => {
        showArchived(sourceId, true);
        setExpenseCounts((current) => {
          const next = new Map(current);
          next.set(
            target.id,
            (next.get(target.id) ?? 0) + (next.get(sourceId) ?? 0),
          );
          next.delete(sourceId);
          return next;
        });
        setMovingCategory(null);
      },
    );
  }

  function cancelMove() {
    if (!updatingRef.current) setMovingCategory(null);
  }

  const editingCategory =
    formState?.kind === 'edit' ? formState.category : null;
  const otherCategories = editingCategory
    ? categories.filter((category) => category.id !== editingCategory.id)
    : categories;
  const activeCategories = categories.filter(
    (category) => !category.isArchived,
  );
  const archivedCategories = categories.filter(
    (category) => category.isArchived,
  );

  function rows(items: Category[]) {
    return items.map((category, index) => (
      <Fragment key={`${category.id}-${groupArchived}`}>
        {index > 0 && (
          <View
            style={[styles.separator, { backgroundColor: colors.separator }]}
          />
        )}
        <CategoryRow
          category={category}
          used={(expenseCounts.get(category.id) ?? 0) > 0}
          readOnly={groupArchived}
          onPress={
            isUncategorizedCategory(category) || groupArchived
              ? undefined
              : () =>
                  afterRead((rows) => {
                    const current = rows.find(
                      (item) => item.id === category.id,
                    );
                    if (current?.isArchived !== category.isArchived) return;
                    if (current.isArchived) archive(current, false);
                    else setFormState({ kind: 'edit', category: current });
                  })
          }
          onRemove={() =>
            afterRead((rows) => {
              const current = rows.find((item) => item.id === category.id);
              if (current?.isArchived === category.isArchived)
                void remove(current);
            })
          }
        />
      </Fragment>
    ));
  }

  if (error) throw error;
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={[styles.screen, { backgroundColor: colors.background }]}
    >
      <Stack.Screen
        options={{
          title: groupId ? 'Group Categories' : 'Manage Categories',
          fullScreenGestureEnabled: false,
          // As a sheet, the sheet's own background, not the navigation theme's (SHELL-67.5).
          ...(asSheet && {
            contentStyle: { backgroundColor: colors.background },
          }),
          ...sheetScroll.screenOptions,
        }}
      />
      <HeaderActions
        cancel={
          asSheet
            ? {
                label: 'Close',
                onPress: () =>
                  router.canGoBack() ? router.back() : router.replace('/'),
              }
            : undefined
        }
        add={
          groupExists && !groupArchived
            ? {
                label: 'Add category',
                onPress: () => afterRead(() => setFormState({ kind: 'add' })),
              }
            : undefined
        }
      />

      {groupExists === false && (
        <ScrollView
          {...sheetScroll.scrollProps}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: 32 + sheetScroll.bottomPadding },
          ]}
        >
          <Text style={{ color: colors.text }}>Group not found.</Text>
        </ScrollView>
      )}
      {groupExists && (
        <SwipeScrollView
          {...sheetScroll.scrollProps}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: 32 + sheetScroll.bottomPadding },
          ]}
        >
          {groupArchived && (
            <Text style={[styles.readOnlyNotice, { color: colors.text }]}>
              {groupIsCopy
                ? 'Read-only copy. Categories are read-only.'
                : 'Archived group. Categories are read-only.'}
            </Text>
          )}
          <View style={styles.sectionHeader}>
            <Text
              accessibilityRole="header"
              style={[
                styles.sectionLabel,
                { marginBottom: 0, color: colors.textMuted },
              ]}
            >
              CATEGORIES
            </Text>
            {!groupArchived && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="About categories"
                hitSlop={8}
                style={styles.about}
                onPress={() =>
                  Alert.alert(
                    'About Categories',
                    'Tap a category to edit it. Swipe left to remove a category. Categories used by expenses can be archived or moved, so historical classifications stay intact. Uncategorized is reserved and cannot be renamed or removed.',
                  )
                }
              >
                <Text style={{ color: colors.accent }}>ⓘ</Text>
              </Pressable>
            )}
          </View>
          <OpaqueSection>{rows(activeCategories)}</OpaqueSection>
          {archivedCategories.length > 0 && (
            <View
              style={[styles.archived, { backgroundColor: colors.background }]}
            >
              <Text
                accessibilityRole="header"
                style={[styles.sectionLabel, { color: colors.textMuted }]}
              >
                ARCHIVED
              </Text>
              <OpaqueSection>{rows(archivedCategories)}</OpaqueSection>
              <Text style={[styles.footer, { color: colors.textMuted }]}>
                Archived categories remain on historical expenses and in
                Insights.
              </Text>
            </View>
          )}
        </SwipeScrollView>
      )}

      {groupExists && formState !== null && (
        <CategoryForm
          editingCategory={editingCategory}
          onCancel={() => setFormState(null)}
          onSave={handleSave}
          otherCategories={otherCategories}
        />
      )}
      {groupExists && movingCategory && (
        <Modal
          allowSwipeDismissal={!updating}
          animationType="slide"
          onRequestClose={cancelMove}
          presentationStyle="pageSheet"
          visible
        >
          <SafeAreaProvider>
            <SafeAreaView
              style={{ flex: 1, backgroundColor: colors.background }}
            >
              <View
                style={[
                  styles.moveHeader,
                  { borderBottomColor: colors.separator },
                ]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Cancel"
                  disabled={updating}
                  accessibilityState={{ disabled: updating }}
                  onPress={cancelMove}
                  style={styles.cancel}
                >
                  <Text style={{ color: colors.accent }}>Cancel</Text>
                </Pressable>
                <Text
                  accessibilityRole="header"
                  style={[styles.moveTitle, { color: colors.text }]}
                >
                  Move {movingCategory.name} Expenses
                </Text>
              </View>
              <ScrollView contentContainerStyle={styles.content}>
                <View
                  style={[styles.section, { backgroundColor: colors.surface }]}
                >
                  {activeCategories
                    .filter((category) => category.id !== movingCategory.id)
                    .map((category) => (
                      <Pressable
                        key={category.id}
                        accessibilityRole="button"
                        accessibilityLabel={category.name}
                        accessibilityState={{ disabled: updating }}
                        disabled={updating}
                        onPress={() => move(category)}
                        style={({ pressed }) => [
                          styles.row,
                          pressed && {
                            backgroundColor: colors.pressedSurface,
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.colorDot,
                            { backgroundColor: category.color },
                          ]}
                        />
                        <Text style={[styles.rowLabel, { color: colors.text }]}>
                          {category.name}
                        </Text>
                      </Pressable>
                    ))}
                </View>
              </ScrollView>
            </SafeAreaView>
          </SafeAreaProvider>
        </Modal>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 32 },
  readOnlyNotice: { fontSize: fontSizes.callout, marginBottom: 20 },
  sectionLabel: {
    fontSize: fontSizes.footnote,
    marginLeft: 16,
    marginBottom: 8,
  },
  section: { borderRadius: radii.card, overflow: 'hidden' },
  row: {
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  colorDot: {
    ...circle(20),
    marginRight: 14,
  },
  rowLabel: { fontSize: fontSizes.body, flex: 1 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  about: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  archived: { marginTop: 28 },
  footer: { fontSize: fontSizes.footnote, marginHorizontal: 16, marginTop: 8 },
  moveHeader: {
    minHeight: 56,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  moveTitle: { fontSize: fontSizes.body, fontWeight: '600', flex: 1 },
  cancel: { minHeight: 48, minWidth: 64, justifyContent: 'center' },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 50,
  },
});
