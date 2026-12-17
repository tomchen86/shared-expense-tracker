import type { CategoryTemplate, SyncUnits } from '@shared-expense/domain';
import type { Translate, MessageKey } from '../ui/i18n';

const templates = {
  'Food & Dining': 'categories.food',
  Transportation: 'categories.transport',
  Shopping: 'categories.shopping',
  Entertainment: 'categories.entertainment',
  'Bills & Utilities': 'categories.bills',
  Health: 'categories.health',
  Travel: 'categories.travel',
  Other: 'categories.other',
} as const satisfies Record<CategoryTemplate, MessageKey>;

export type DisplayCategory = {
  name: string;
  nameTemplate?: CategoryTemplate | null;
  isUncategorized?: boolean;
};

/** An event names the whole unit directly. A saved category also has
 * a reserved identity and keeps its comparison spelling alongside the unit. */
export function displayName(
  category: DisplayCategory | SyncUnits['category']['name'],
  t: Translate,
) {
  if (typeof category === 'string') return category;
  if ('template' in category) return t(templates[category.template]);
  if (category.isUncategorized) return t('categories.uncategorized');
  return category.nameTemplate
    ? t(templates[category.nameTemplate])
    : category.name;
}

type Choice = {
  id: string;
  value: string;
  name: string;
  kind: 'default' | 'combined' | 'literal';
};

/** Reserve even user names that look like generated qualifiers before allocating
 * any suffixes. A repeated comparison value gets the same label each time. */
export function choiceLabels(choices: readonly Choice[], t: Translate) {
  const reserved = new Set(choices.map((choice) => choice.name));
  const byText = new Map<string, Set<string>>();
  for (const { name, value } of choices) {
    const values = byText.get(name) ?? new Set<string>();
    values.add(value);
    byText.set(name, values);
  }
  const labels = new Map<string, string>();
  const assigned = new Map<string, string>();
  for (const { id, value, name, kind } of choices) {
    if (kind === 'literal' || byText.get(name)!.size === 1) {
      labels.set(id, name);
      continue;
    }
    let label = assigned.get(value);
    if (label === undefined) {
      label = t(
        kind === 'combined' ? 'categories.combined' : 'categories.default',
        { name },
      );
      let number = 2;
      while (reserved.has(label)) {
        label = t(
          kind === 'combined'
            ? 'categories.combinedNumber'
            : 'categories.defaultNumber',
          { name, number },
        );
        number++;
      }
      assigned.set(value, label);
      reserved.add(label);
    }
    labels.set(id, label);
  }
  return labels;
}

export function categoryLabels(
  categories: readonly (DisplayCategory & { id: string })[],
  t: Translate,
) {
  return choiceLabels(
    categories.map((category) => ({
      id: category.id,
      value: category.name,
      name: displayName(category, t),
      kind:
        category.nameTemplate || category.isUncategorized
          ? 'default'
          : 'literal',
    })),
    t,
  );
}
