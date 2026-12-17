import { useMessages, message as currentMessage } from '../ui/i18n/provider';
import { useRef, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { formatAmount, parseAmount } from '@shared-expense/domain';
import type { Group, GroupMember } from '../groups';
import { useGroupAmounts, type GroupAmounts } from '../groups/group-amounts';
import { useGroup } from '../groups/use-group';
import { useLocalDatabase, useLocalIdentity } from '../shell';
import { DateField } from '../ui/date-field';
import { formScrollInsetAdjustment } from '../ui/form-presentation';
import { GroupedSection } from '../ui/grouped-section';
import { HeaderActions } from '../ui/header-actions';
import { MenuField } from '../ui/menu-field';
import { fontSizes } from '../ui/sizes';
import { useThemeColors } from '../ui/theme';
import { useKeyboardScroll } from '../ui/use-keyboard-scroll';
import { useSheetScroll } from '../ui/use-sheet-scroll';
import { ArchivedExpenseError, ReadOnlyCopyError } from './expenses';
import { normalizeAmount } from './list-filter';
import { today } from './list-period';
import {
  saveRepayment,
  updateRepayment,
  type RepaymentDetails,
} from './repayments';
import { defaultCurrency } from './use-expense-form';
import { useRepayment } from './use-expenses';

/** New Repayment of the group in the URL (LEDGER-340.1). */
export function NewRepaymentScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  return <GroupRepaymentForm groupId={groupId} />;
}

/** Edit Repayment of the repayment in the URL, which is not in the trash (LEDGER-372.1). */
export function EditRepaymentScreen() {
  const t = useMessages();

  const { id } = useLocalSearchParams<{ id: string }>();
  const read = useRepayment(id);
  // The repayment as the first read found it: the form opens with it and stays as it is,
  // whatever is applied to the repayment meanwhile (LEDGER-390.1).
  const [opened, setOpened] = useState(read);
  if (opened === undefined && read !== undefined) setOpened(read);
  const repayment = opened ?? read;
  const colors = useThemeColors();
  if (repayment === undefined)
    return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  if (repayment === null || repayment.trashOrder !== null)
    return <Missing text={t('repayments.missing')} />;
  return (
    <GroupRepaymentForm groupId={repayment.spaceId} repayment={repayment} />
  );
}

/** What a form shows in place of its fields, with only Cancel in its bar. */
function Missing({ text }: { text: string }) {
  const t = useMessages();

  const colors = useThemeColors();
  return (
    <>
      <Stack.Screen
        options={{ contentStyle: { backgroundColor: colors.background } }}
      />
      <HeaderActions
        cancel={{ label: t('common.cancel'), onPress: () => router.back() }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior={formScrollInsetAdjustment}
        contentContainerStyle={styles.content}
      >
        <Text style={[styles.missing, { color: colors.textMuted }]}>
          {text}
        </Text>
      </ScrollView>
    </>
  );
}

function GroupRepaymentForm({
  groupId,
  repayment,
}: {
  groupId: string;
  repayment?: RepaymentDetails;
}) {
  const t = useMessages();

  const colors = useThemeColors();
  const [group] = useGroup(groupId);
  const amounts = useGroupAmounts(group ? [group] : undefined)?.get(groupId);
  if (group === null) return <Missing text={t('groups.missing')} />;
  // The form starts from the group's members and currencies, so it waits for both.
  if (!group || !amounts)
    return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  return (
    <RepaymentEditor group={group} amounts={amounts} repayment={repayment} />
  );
}

/** What the two forms say differently: New Repayment's words, and Edit Repayment's (LEDGER-376.1). */
const WORDS = {
  new: {
    confirm: 'common.add',
    copy: 'repayments.cannotRecord',
    archived: 'repayments.restoreToRecord',
  },
  edit: {
    confirm: 'common.save',
    copy: 'repayments.cannotChange',
    archived: 'repayments.restoreToEdit',
  },
} as const;

function RepaymentEditor({
  group,
  amounts,
  repayment: editing,
}: {
  group: Group & { formerMembers: GroupMember[] };
  amounts: GroupAmounts;
  /** The repayment Edit Repayment changes; New Repayment has none. */
  repayment?: RepaymentDetails;
}) {
  const t = useMessages();

  const words = WORDS[editing ? 'edit' : 'new'];
  const colors = useThemeColors();
  const database = useLocalDatabase();
  const { userId } = useLocalIdentity();
  const sheetScroll = useSheetScroll();
  const keyboardScroll = useKeyboardScroll(
    sheetScroll.scrollProps.contentInsetAdjustmentBehavior,
  );
  const day = today();
  // What the lists offer is what they offered when the form opened: events applied while it
  // is open change neither them nor who is chosen (LEDGER-390.1).
  const [{ people: openedPeople, currencies }] = useState(() => {
    // As a block of Balances lists them: the members, then the former members any block has,
    // in the order they were removed (LEDGER-341.2).
    const listed = [
      ...group.members,
      ...group.formerMembers
        .slice()
        .reverse()
        .filter((member) =>
          amounts.some(({ members }) => members.has(member.id)),
        ),
    ].map((member) => ({
      id: member.id,
      name: member.name,
      yours: member.userId === userId,
    }));
    // Edit Repayment also lists, last, who paid or received its repayment and is not among
    // them, by the name the row shows: the ID that is no member's (LEDGER-389.1).
    const others = (
      editing
        ? [
            { id: editing.payer, name: editing.payerName },
            { id: editing.receiver, name: editing.receiverName },
          ]
        : []
    ).filter(({ id }) => !listed.some((person) => person.id === id));
    return {
      people: [...listed, ...others],
      // The currencies the group's expenses and repayments use, by code (LEDGER-342.2).
      currencies: amounts.map(({ currency }) => currency),
    };
  });
  const people = openedPeople.map((person) =>
    'yours' in person && person.yours
      ? { id: person.id, name: t('groups.youSuffix', { name: person.name }) }
      : person,
  );
  const nameOf = (id: string | undefined) =>
    people.find((person) => person.id === id)?.name ?? t('ledger.notSelected');
  const [initial] = useState(() => {
    // Edit Repayment opens with the repayment as it is stored (LEDGER-372.1).
    if (editing)
      return {
        payer: editing.payer as string | undefined,
        receiver: editing.receiver as string | undefined,
        currency: editing.currency,
        amount: formatAmount(editing.amountMinor, editing.currency)!,
        date: editing.date,
      };
    const region = defaultCurrency();
    return {
      payer: group.members.find((member) => member.userId === userId)?.id,
      receiver: undefined as string | undefined,
      currency: currencies.includes(region)
        ? region
        : (currencies[0] ?? region),
      amount: '',
      date: day,
    };
  });
  type Draft = typeof initial;
  const [form, setForm] = useState(initial);
  // What the form holds now, which Add saves; `form` can be a render behind it (as in
  // use-expense-form).
  const latestForm = useRef(initial);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const savingRef = useRef(false);
  const closingRef = useRef(false);
  function change(values: Partial<Draft>) {
    if (savingRef.current) return;
    latestForm.current = { ...latestForm.current, ...values };
    setForm(latestForm.current);
  }
  const isDirty = (draft: Draft) =>
    draft.payer !== initial.payer ||
    draft.receiver !== initial.receiver ||
    draft.currency !== initial.currency ||
    draft.amount.trim() !== initial.amount ||
    draft.date !== initial.date;
  /**
   * The repayment the form would save; none while Add or Save is disabled (LEDGER-343.1), which
   * Edit Repayment's Save also is while nothing has changed (LEDGER-373.1).
   */
  function repaymentOf(draft: Draft) {
    const { payer, receiver, currency, amount, date } = draft;
    const amountMinor = parseAmount(normalizeAmount(amount), currency);
    return payer !== undefined &&
      receiver !== undefined &&
      payer !== receiver &&
      amountMinor !== undefined &&
      (!editing || isDirty(draft))
      ? { spaceId: group.id, date, amountMinor, currency, payer, receiver }
      : undefined;
  }
  const dirty = isDirty(form);

  usePreventRemove((dirty || saving) && !leaving, ({ repeat }) => {
    if (savingRef.current) return;
    // Expo Router blocks the action again unless the prevention is off when it repeats.
    const leave = () => {
      setLeaving(true);
      repeat();
    };
    if (closingRef.current) {
      leave();
      return;
    }
    Alert.alert(
      currentMessage('common.discardTitle'),
      currentMessage('common.discardWarning'),
      [
        { text: currentMessage('common.keepEditing'), style: 'cancel' },
        {
          text: currentMessage('common.discard'),
          style: 'destructive',
          onPress: leave,
        },
      ],
    );
  });

  function close() {
    if (!savingRef.current) router.back();
  }

  async function save() {
    const repayment = repaymentOf(latestForm.current);
    if (closingRef.current || savingRef.current || !repayment) return;
    savingRef.current = true;
    setSaving(true);
    try {
      // An edit saves what differs from the repayment the form opened with, on top of the
      // stamps its units had then (SYNC-422.1).
      if (editing)
        await updateRepayment(database, editing.id, repayment, {
          values: editing,
          units: editing.units,
        });
      else await saveRepayment(database, repayment);
      savingRef.current = false;
      closingRef.current = true;
      close();
    } catch (error) {
      // A copy that is archived too is a copy first (LEDGER-349.1, LEDGER-376.1).
      if (error instanceof ReadOnlyCopyError)
        Alert.alert(
          currentMessage('groups.copyTitle'),
          currentMessage(words.copy),
          [{ text: currentMessage('common.ok') }],
        );
      else if (error instanceof ArchivedExpenseError)
        Alert.alert(
          currentMessage('groups.archivedTitle'),
          currentMessage(words.archived),
          [{ text: currentMessage('common.ok') }],
        );
      else
        Alert.alert(
          currentMessage('repayments.saveError'),
          currentMessage('repayments.saveFailed'),
          [{ text: currentMessage('common.ok') }],
        );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const [dateOpen, setDateOpen] = useState(false);
  const person = (label: string, field: 'payer' | 'receiver') => (
    <MenuField
      title={label}
      label={label}
      value={nameOf(form[field])}
      disabled={saving}
      options={people}
      selected={form[field] === undefined ? [] : [form[field]]}
      onSelect={(id) => change({ [field]: id })}
    />
  );
  return (
    <>
      <Stack.Screen
        options={{
          ...sheetScroll.screenOptions,
          contentStyle: { backgroundColor: colors.background },
        }}
      />
      <HeaderActions
        cancel={{ label: t('common.cancel'), disabled: saving, onPress: close }}
        confirm={{
          label: t(words.confirm),
          disabled: saving || !repaymentOf(form),
          onPress: () => void save(),
        }}
      />
      <ScrollView
        {...keyboardScroll}
        {...sheetScroll.scrollProps}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingBottom: 40 + sheetScroll.bottomPadding },
        ]}
      >
        <GroupedSection>
          {person(t('repayments.from'), 'payer')}
          {person(t('repayments.to'), 'receiver')}
          {currencies.length > 1 && (
            <MenuField
              title={t('common.currency')}
              label={t('common.currency')}
              value={form.currency}
              disabled={saving}
              options={currencies.map((code) => ({ id: code, name: code }))}
              selected={[form.currency]}
              onSelect={(currency) => change({ currency })}
            />
          )}
        </GroupedSection>
        <GroupedSection style={styles.section}>
          <View style={styles.amountRow}>
            <Text style={[styles.currency, { color: colors.textMuted }]}>
              {form.currency}
            </Text>
            <TextInput
              accessibilityLabel={t('ledger.amountIn', {
                currency: form.currency,
              })}
              keyboardType="decimal-pad"
              editable={!saving}
              placeholder="0"
              placeholderTextColor={colors.placeholder}
              style={[styles.amount, { color: colors.text }]}
              value={form.amount}
              onChangeText={(amount) => change({ amount })}
            />
          </View>
          <DateField
            label={t('common.date')}
            value={form.date}
            maximumDate={day}
            disabled={saving}
            onChange={(date) => change({ date })}
            onOpen={() => setDateOpen(true)}
          />
        </GroupedSection>
        {/* iOS hands the press that closes the calendar to the form as well. */}
        {dateOpen && (
          <View
            collapsable={false}
            onTouchStart={() => setDateOpen(false)}
            style={StyleSheet.absoluteFill}
          />
        )}
      </ScrollView>
    </>
  );
}

// The expense form's sizes (expense-form-screen).
const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 40 },
  missing: { textAlign: 'center', marginTop: 48, fontSize: fontSizes.callout },
  section: { marginTop: 24 },
  amountRow: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16 },
  currency: { fontSize: fontSizes.body },
  amount: {
    flex: 1,
    fontSize: fontSizes.largeAmount,
    minHeight: 72,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
});
