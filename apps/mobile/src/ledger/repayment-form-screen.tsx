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
import { parseAmount } from '@shared-expense/domain';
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
import { saveRepayment } from './repayments';
import { defaultCurrency } from './use-expense-form';

/** New Repayment of the group in the URL (LEDGER-340.1). */
export function NewRepaymentScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const colors = useThemeColors();
  const [group] = useGroup(groupId);
  const amounts = useGroupAmounts(group ? [group] : undefined)?.get(groupId);
  if (group === null)
    return (
      <>
        <Stack.Screen
          options={{ contentStyle: { backgroundColor: colors.background } }}
        />
        <HeaderActions
          cancel={{ label: 'Cancel', onPress: () => router.back() }}
        />
        <ScrollView
          contentInsetAdjustmentBehavior={formScrollInsetAdjustment}
          contentContainerStyle={styles.content}
        >
          <Text style={[styles.missing, { color: colors.textMuted }]}>
            Group not found.
          </Text>
        </ScrollView>
      </>
    );
  // The form starts from the group's members and currencies, so it waits for both.
  if (!group || !amounts)
    return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  return <RepaymentEditor group={group} amounts={amounts} />;
}

function RepaymentEditor({
  group,
  amounts,
}: {
  group: Group & { formerMembers: GroupMember[] };
  amounts: GroupAmounts;
}) {
  const colors = useThemeColors();
  const database = useLocalDatabase();
  const { userId } = useLocalIdentity();
  const sheetScroll = useSheetScroll();
  const keyboardScroll = useKeyboardScroll(
    sheetScroll.scrollProps.contentInsetAdjustmentBehavior,
  );
  const day = today();
  // As a block of Balances lists them: the members, then the former members any block has, in
  // the order they were removed (LEDGER-341.1).
  const people = [
    ...group.members,
    ...group.formerMembers
      .slice()
      .reverse()
      .filter((member) =>
        amounts.some(({ members }) => members.has(member.id)),
      ),
  ].map((member) => ({
    id: member.id,
    name: member.name + (member.userId === userId ? ' (You)' : ''),
  }));
  const nameOf = (id: string | undefined) =>
    people.find((person) => person.id === id)?.name ?? 'not selected';
  // The currencies the group's expenses and repayments use, by code (LEDGER-342.1).
  const currencies = amounts.map(({ currency }) => currency);
  const [initial] = useState(() => {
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
  /** The repayment the form would save; none while Add is disabled (LEDGER-343.1). */
  function repaymentOf({ payer, receiver, currency, amount, date }: Draft) {
    const amountMinor = parseAmount(normalizeAmount(amount), currency);
    return payer !== undefined &&
      receiver !== undefined &&
      payer !== receiver &&
      amountMinor !== undefined
      ? { spaceId: group.id, date, amountMinor, currency, payer, receiver }
      : undefined;
  }
  const dirty =
    form.payer !== initial.payer ||
    form.receiver !== undefined ||
    form.currency !== initial.currency ||
    form.amount.trim() !== '' ||
    form.date !== initial.date;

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
    Alert.alert('Discard Changes?', 'Your changes will not be saved.', [
      { text: 'Keep Editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: leave },
    ]);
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
      await saveRepayment(database, repayment);
      savingRef.current = false;
      closingRef.current = true;
      close();
    } catch (error) {
      // A copy that is archived too is a copy first (LEDGER-349.1).
      if (error instanceof ReadOnlyCopyError)
        Alert.alert(
          'Read-only Copy',
          "This group is a read-only copy. Repayments can't be recorded.",
        );
      else if (error instanceof ArchivedExpenseError)
        Alert.alert(
          'Archived Group',
          'Restore this group before recording a repayment.',
        );
      else
        Alert.alert(
          'Unable to Save Repayment',
          'Your repayment could not be saved. Please try again.',
        );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const [dateOpen, setDateOpen] = useState(false);
  const person = (label: 'From' | 'To', field: 'payer' | 'receiver') => (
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
        cancel={{ label: 'Cancel', disabled: saving, onPress: close }}
        confirm={{
          label: 'Add',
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
          {person('From', 'payer')}
          {person('To', 'receiver')}
          {currencies.length > 1 && (
            <MenuField
              title="Currency"
              label="Currency"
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
              accessibilityLabel={`Amount in ${form.currency}`}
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
            label="Date"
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
