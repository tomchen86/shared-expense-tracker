import { categoryLabels, displayName } from './display';
import { message as currentMessage, useMessages } from '../ui/i18n/provider';
import { Fragment, useCallback, useRef, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { isReadOnlyGroup, listGroups } from '../groups';
import { alertReadOnlyCopy } from '../groups/read-only-copy-alert';
import { categoryExpenseCounts } from '../ledger/expenses';
import { useLocalDatabase, useLocalIdentity } from '../shell';
import { ReadOnlyCopyError } from '../sync/records';
import { useSyncedFocusEffect } from '../sync/use-synced-focus-effect';
import { HeaderActions } from '../ui/header-actions';
import { OpaqueSection } from '../ui/grouped-section';
import { SwipeScrollView } from '../ui/swipe-action';
import { useThemeColors } from '../ui/theme';
import { useSheetScroll } from '../ui/use-sheet-scroll';
import { CategoryForm, type CategoryFormProps } from './category-form';
import { CategoryRow } from './category-row';
import { MoveList } from './move-list';
import {
  createCategory,
  deleteCategory,
  isUncategorizedCategory,
  listCategories,
  moveAndArchiveCategory,
  readOpened,
  setCategoryArchived,
  updateCategory,
  type Category,
  type OpenedCategory,
} from './repository';
import { fontSizes } from '../ui/sizes';

/** The open category form. Edit Category keeps what it opened with. */
type FormState =
  | { kind: 'add' }
  | { kind: 'edit'; category: Category; opened: OpenedCategory };

/** What the category form saves. */
type SavedCategory = Parameters<CategoryFormProps['onSave']>[0];

export function ManageCategoriesSheet() {
  return <ManageCategoriesScreen asSheet />;
}

export function ManageCategoriesScreen({
  asSheet = false,
}: {
  asSheet?: boolean;
} = {}) {
  const t = useMessages();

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

  /** Reads the categories and their group, and draws them; returns what ends the read. */
  const load = useCallback(() => {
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
  }, [database, groupId, managedSpaceId]);
  useSyncedFocusEffect(database, managedSpaceId, load);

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

  /**
   * Opens Edit Category on `listed`, with the name, the color and the icon as they are
   * stored at that moment. What the list read can be older: an applied event that changes a
   * category's record and not its row, as one that gives the name or the icon it has a later
   * stamp does, tells no screen (SYNC-476.2, SYNC-472.3).
   */
  function openEdit(listed: Category) {
    void readOpened(database, listed).then(
      (opened) =>
        setFormState({
          kind: 'edit',
          category: {
            ...listed,
            name: opened.name,
            nameTemplate: opened.nameTemplate,
            color: opened.color,
            icon: opened.icon,
          },
          opened,
        }),
      setError,
    );
  }

  /**
   * Whether `error` says that a change stored nothing because the group is a read-only copy
   * by now, though the screen had not drawn it as one yet. The screen then reads the group
   * again and shows the copy's categories, which can only be looked at (SYNC-460.1,
   * CATEGORIES-60.1); an open form or Move list stays open over them.
   */
  function refusedForCopy(error: unknown) {
    if (!(error instanceof ReadOnlyCopyError)) return false;
    load();
    return true;
  }

  async function handleSave(input: SavedCategory) {
    try {
      await save(input);
    } catch (error) {
      // The form says why, as it does for any save that fails.
      refusedForCopy(error);
      throw error;
    }
  }

  async function save(input: SavedCategory) {
    if (formState?.kind === 'edit') {
      const editingId = formState.category.id;
      // The name, the color and the icon are each saved against what the form opened with
      // (SYNC-476.2, CATEGORIES-68.2).
      const saved = await updateCategory(database, {
        id: editingId,
        name: input.name,
        nameChanged: input.nameChanged,
        color: input.color,
        spaceId: formState.category.spaceId,
        opened: formState.opened,
        icon: { selected: input.icon, opened: formState.opened },
      });
      // As stored: with what another phone gave while the form was open.
      setCategories((current) =>
        current.map((category) =>
          category.id === editingId ? saved : category,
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
      currentMessage('categories.updateError'),
      currentMessage('common.saveFailed'),
      [{ text: currentMessage('common.ok') }],
    );
  }

  async function update(write: () => Promise<void>, saved: () => void) {
    if (updatingRef.current) return;
    updatingRef.current = true;
    setUpdating(true);
    try {
      await write();
      saved();
    } catch (error) {
      if (refusedForCopy(error)) alertReadOnlyCopy('categories');
      else updateFailed();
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
      () =>
        setCategoryArchived(database, category.id, archived, category.spaceId),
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
          currentMessage('categories.deleteTitle'),
          currentMessage('categories.deleteWarning'),
          [
            { text: currentMessage('common.cancel'), style: 'cancel' },
            {
              text: currentMessage('common.delete'),
              style: 'destructive',
              onPress: () =>
                void update(
                  () => deleteCategory(database, category.id, category.spaceId),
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
          currentMessage('categories.archive', {
            name: displayName(category, currentMessage),
          }),
          count === 1
            ? currentMessage('categories.archiveWarning.one')
            : currentMessage('categories.archiveWarning.other', { count }),
          [
            { text: currentMessage('common.cancel'), style: 'cancel' },
            {
              text: currentMessage('categories.move'),
              onPress: () => setMovingCategory(category),
            },
            {
              text: currentMessage('common.archive'),
              onPress: () => archive(category, true),
            },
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
    const { id: sourceId, spaceId: movedSpaceId } = movingCategory;
    void update(
      () => moveAndArchiveCategory(database, sourceId, target.id, movedSpaceId),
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

  const labels = categoryLabels(categories, t);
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
          label={labels.get(category.id)!}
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
                    else openEdit(current);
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
          title: groupId ? t('categories.group') : t('categories.manage'),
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
                label: t('common.close'),
                onPress: () =>
                  router.canGoBack() ? router.back() : router.replace('/'),
              }
            : undefined
        }
        add={
          groupExists && !groupArchived
            ? {
                label: t('categories.add'),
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
          <Text style={{ color: colors.text }}>{t('groups.missing')}</Text>
        </ScrollView>
      )}
      {groupExists && (
        <SwipeScrollView
          {...sheetScroll.scrollProps}
          // Never taller than the sheet, even where the sheet's native sizing misses it (#363).
          style={{ maxHeight: sheetScroll.maxScrollHeight }}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: 32 + sheetScroll.bottomPadding },
          ]}
        >
          {groupArchived && (
            <Text style={[styles.readOnlyNotice, { color: colors.text }]}>
              {groupIsCopy
                ? t('categories.copy')
                : t('categories.archivedGroup')}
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
              {t('categories.section')}
            </Text>
            {!groupArchived && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('categories.aboutAction')}
                hitSlop={8}
                style={styles.about}
                onPress={() =>
                  Alert.alert(
                    currentMessage('categories.about'),
                    currentMessage('categories.description'),
                    [{ text: currentMessage('common.ok') }],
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
                {t('categories.archived')}
              </Text>
              <OpaqueSection>{rows(archivedCategories)}</OpaqueSection>
              <Text style={[styles.footer, { color: colors.textMuted }]}>
                {t('categories.archiveHint')}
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
      <MoveList
        category={groupExists && movingCategory ? movingCategory : null}
        categories={activeCategories}
        updating={updating}
        onMove={move}
        onCancel={cancelMove}
      />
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
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 50,
  },
});
