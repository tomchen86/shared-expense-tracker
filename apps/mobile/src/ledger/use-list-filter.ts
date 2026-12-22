import type { Category } from '../categories';
import { choiceLabels, displayName } from '../categories/display';
import {
  startTransition,
  useEffect,
  useMemo,
  useOptimistic,
  useState,
} from 'react';
import { Alert } from 'react-native';
import { useIsFocused } from 'expo-router/react-navigation';
import { cleanSyncText } from '@shared-expense/domain';
import { useLocalDatabase, useLocalIdentity } from '../shell';
import type { Database, SqlExecutor } from '../storage';
import type { MenuFieldOption } from '../ui/menu-field';
import { compareLabels } from '../ui/i18n/formats';
import {
  useLocale,
  message as currentMessage,
  useMessages,
} from '../ui/i18n/provider';
import { subscribeToExpenses } from './expenses';
import type { ListOptions } from './expense-list';
import {
  NO_FILTER,
  hasFilter,
  sameFilter,
  type ListFilter,
  type SavedFilter,
} from './list-filter';
import {
  readListFilter,
  readSavedFilters,
  writeListFilter,
  writeSavedFilters,
} from './list-filter-storage';
import type { GroupWithFormerMembers } from './use-expenses';

type Update = (current: ListFilter) => ListFilter;
type FilterChange = Update | SavedFilter;
export type ChangeFilter = (change: FilterChange) => void;
interface FilterSettings {
  filter: ListFilter;
  savedFilters: SavedFilter[];
}
type FilterListener = (
  database: Database,
  spaceId: string,
  changes: Partial<FilterSettings>,
) => void;
const listeners = new Set<FilterListener>();

/** Each write reads the current choices inside the same transaction, including rapid edits from a native control. */
export function useRememberedFilter(spaceId: string) {
  const database = useLocalDatabase();
  const focused = useIsFocused();
  const [settings, setSettings] = useState<FilterSettings>({
    filter: NO_FILTER,
    savedFilters: [],
  });
  const [filter, showChange] = useOptimistic(
    settings.filter,
    (current: ListFilter, update: Update) => update(current),
  );
  const [error, setError] = useState<unknown>();
  useEffect(() => {
    let active = true;
    const read = (writeDrop: boolean) =>
      database.transaction(async (tx) => ({
        filter: await readListFilter(tx, spaceId, writeDrop),
        savedFilters: await readSavedFilters(tx, spaceId, writeDrop),
      }));
    function refresh() {
      // A drop that cannot be written shows all the same, and the next read writes it (LEDGER-141.2).
      void read(true)
        .catch(() => read(false))
        .then(
          (saved) => {
            if (active) setSettings(saved);
          },
          (failure: unknown) => {
            if (active) setError(failure);
          },
        );
    }
    const show: FilterListener = (db, list, changes) => {
      if (db === database && list === spaceId)
        setSettings((current) => ({ ...current, ...changes }));
    };
    listeners.add(show);
    const unsubscribe = subscribeToExpenses(database, refresh);
    refresh();
    return () => {
      active = false;
      listeners.delete(show);
      unsubscribe();
    };
  }, [database, spaceId, focused]);
  if (error) throw error;

  async function commit(
    write: (tx: SqlExecutor) => Promise<Partial<FilterSettings> | undefined>,
    onChanged?: () => void,
  ) {
    try {
      const changes = await database.transaction(write);
      if (!changes) return;
      startTransition(() => {
        for (const show of listeners) show(database, spaceId, changes);
        onChanged?.();
      });
    } catch {
      Alert.alert(
        currentMessage('common.settingsError'),
        currentMessage('common.saveSettingsError'),
        [{ text: currentMessage('common.ok') }],
      );
    }
  }

  function change(edit: FilterChange, onChanged?: () => void) {
    startTransition(async () => {
      showChange(typeof edit === 'function' ? edit : () => edit.filter);
      await commit(async (tx) => {
        const current = await readListFilter(tx, spaceId);
        const next =
          typeof edit === 'function'
            ? edit(current)
            : (await readSavedFilters(tx, spaceId)).find(
                ({ name }) => name === edit.name,
              )?.filter;
        if (!next || next === current) return;
        await writeListFilter(tx, spaceId, next);
        return { filter: next };
      }, onChanged);
    });
  }

  function editSaved(text: string, action: 'save' | 'delete') {
    // Only a submitted name is cleaned. Delete uses the full stored name (LEDGER-429.1).
    const name = action === 'save' ? cleanSyncText(text).trim() : text;
    if (!name) return;
    return commit(async (tx) => {
      const saved = await readSavedFilters(tx, spaceId);
      const savedFilters = saved.filter((item) => item.name !== name);
      if (action === 'save') {
        const current = await readListFilter(tx, spaceId);
        if (!hasFilter(current)) return;
        savedFilters.push({ name, filter: current });
      }
      await writeSavedFilters(tx, spaceId, savedFilters);
      return { savedFilters };
    });
  }

  return { filter, change, savedFilters: settings.savedFilters, editSaved };
}

export type RememberedFilter = ReturnType<typeof useRememberedFilter>;

export interface FilterMenu {
  label: string;
  field: 'stores' | 'categories' | 'ledgers' | 'payers' | 'currency';
  /** The row value when off, and the value shared by the row and capsule when on. */
  placeholder: string;
  value: string;
  multiple: boolean;
  selected: string[];
  options: MenuFieldOption[];
  select: (id: string) => Update;
}

function choices(
  label: FilterMenu['label'],
  placeholder: string,
  plural: string,
  key: 'categories' | 'ledgers' | 'payers' | 'stores',
  selected: string[],
  options: MenuFieldOption[],
): FilterMenu {
  const value =
    selected.length > 1
      ? plural
      : (options.find(({ id }) => id === selected[0])?.name ?? '');
  return {
    label,
    field: key,
    placeholder,
    value,
    selected,
    options,
    multiple: true,
    select: (id) => (current) => {
      const value = key === 'stores' && id === NO_STORE ? null : id;
      const chosen: (string | null)[] = current[key] ?? [];
      return {
        ...current,
        [key]: chosen.includes(value)
          ? chosen.filter((item) => item !== value)
          : [...chosen, value],
      };
    },
  };
}

const named = (id: string) => ({ id, name: id });

/** The ID of No Store among the options: no store has an empty name (LEDGER-443.1). */
const NO_STORE = '';

/**
 * Options use every eligible expense on every date, plus choices still selected (LEDGER-130.2):
 * `options`, which are undefined until they are read. `remembered` is the list's
 * useRememberedFilter.
 */
export function useListFilter(
  groupId: string | undefined,
  remembered: RememberedFilter,
  options: ListOptions | undefined,
  groups: GroupWithFormerMembers[],
  allCategories: readonly Category[],
) {
  const { filter, savedFilters, editSaved } = remembered;
  const capsules = useCapsuleFilter(
    groupId,
    remembered,
    options,
    groups,
    allCategories,
  );
  const { active } = capsules;
  const selectedNames = useMemo(
    () =>
      new Set(
        savedFilters
          .filter((item) => active && sameFilter(item.filter, filter))
          .map((item) => item.name),
      ),
    [active, filter, savedFilters],
  );
  return { ...capsules, selectedNames, savedFilters, editSaved };
}

/**
 * The conditions of a filter that is not a list's remembered one, such as the filter of a visit to
 * Insights (INSIGHTS-61.1), as its capsules show them.
 */
export function useCapsuleFilter(
  groupId: string | undefined,
  { filter, change }: Pick<RememberedFilter, 'filter' | 'change'>,
  options: ListOptions | undefined,
  groups: GroupWithFormerMembers[],
  allCategories: readonly Category[],
) {
  const t = useMessages();

  const { personalSpaceId, userId } = useLocalIdentity();
  const locale = useLocale();
  const active = hasFilter(filter);
  const menus = useMemo(() => {
    const categories = new Set([
      ...filter.categories,
      ...(options?.categories ?? []),
    ]);
    const ledgers = new Set([...filter.ledgers, ...(options?.ledgers ?? [])]);
    const payers = new Set([...filter.payers, ...(options?.payers ?? [])]);
    const currencies = new Set(options?.currencies);
    const compare = compareLabels(locale);
    function byName(options: MenuFieldOption[], first?: string) {
      return options.sort(
        (a, b) =>
          Number(b.id === first) - Number(a.id === first) ||
          compare(a.name, b.name),
      );
    }
    const byId = new Map(allCategories.map((item) => [item.id, item]));
    const labels = choiceLabels(
      Array.from(categories, (value) => {
        const ids = options?.categoryIds(value);
        // Only categories represented on eligible expenses contribute. A selected
        // value with none left is described by the categories still in scope.
        const sources = ids
          ? Array.from(ids, (id) => byId.get(id) ?? { name: value })
          : allCategories.filter(
              (c) => c.name === value && (!groupId || c.spaceId === groupId),
            );
        const names = sources.map((c) => displayName(c, t));
        const translated = names.find((name) => name !== value);
        if (!translated)
          return { id: value, value, name: value, kind: 'literal' };
        if (names.includes(value))
          return {
            id: value,
            value,
            name: t('categories.mixed', { translated, literal: value }),
            kind: 'combined',
          };
        return { id: value, value, name: translated, kind: 'default' };
      }),
      t,
    );
    const category = choices(
      t('categories.singular'),
      t('filters.any'),
      t('filters.categoriesCount', { count: filter.categories.length }),
      'categories',
      filter.categories,
      byName(Array.from(labels, ([id, name]) => ({ id, name }))),
    );
    let scope: FilterMenu;
    if (groupId === undefined) {
      const names = new Map(groups.map(({ id, name }) => [id, name]));
      names.set(personalSpaceId, t('filters.personal'));
      scope = choices(
        t('filters.ledger'),
        t('filters.all'),
        t('filters.ledgersCount', { count: filter.ledgers.length }),
        'ledgers',
        filter.ledgers,
        byName(
          Array.from(ledgers, (id) => ({ id, name: names.get(id) ?? id })),
          personalSpaceId,
        ),
      );
    } else {
      const group = groups.find(({ id }) => id === groupId);
      const members = group ? [...group.members, ...group.formerMembers] : [];
      const own = members.find((member) => member.userId === userId)?.id;
      const names = new Map(
        members.map(({ id, name }) => [
          id,
          id === own ? t('groups.you') : name,
        ]),
      );
      scope = choices(
        t('ledger.paidBy'),
        t('filters.anyone'),
        t('filters.payersCount', { count: filter.payers.length }),
        'payers',
        filter.payers,
        byName(
          Array.from(payers, (id) => ({ id, name: names.get(id) ?? id })),
          own,
        ),
      );
    }
    let currency: FilterMenu | undefined;
    if (currencies.size >= 2 || filter.currency) {
      if (filter.currency) currencies.add(filter.currency);
      currency = {
        field: 'currency',
        label: t('common.currency'),
        placeholder: t('filters.all'),
        value: filter.currency,
        multiple: false,
        options: [
          { id: '', name: t('filters.all') },
          ...[...currencies].sort().map(named),
        ],
        selected: [filter.currency],
        select: (id) => (current) =>
          current.currency === id ? current : { ...current, currency: id },
      };
    }
    const stores = new Set([
      ...(options?.stores ?? []),
      ...(filter.stores ?? []),
    ]);
    const store = choices(
      t('ledger.store'),
      t('filters.all'),
      t('filters.storesCount', { count: filter.stores?.length ?? 0 }),
      'stores',
      (filter.stores ?? []).map((name) => name ?? NO_STORE),
      Array.from(stores, (name) => ({
        id: name ?? NO_STORE,
        name: name ?? t('filters.noStore'),
      })).sort(
        (a, b) =>
          compare(a.name, b.name) ||
          Number(b.id === NO_STORE) - Number(a.id === NO_STORE),
      ),
    );
    return { category, scope, currency, store };
  }, [
    options,
    groups,
    groupId,
    allCategories,
    t,
    filter,
    personalSpaceId,
    userId,
    locale,
  ]);
  return {
    filter,
    active,
    change,
    ...menus,
  };
}

export type CapsuleFilterState = ReturnType<typeof useCapsuleFilter>;
export type ListFilterState = ReturnType<typeof useListFilter>;
