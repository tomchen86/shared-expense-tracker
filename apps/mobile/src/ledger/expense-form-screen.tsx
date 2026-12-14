import { useRef, useState, type ComponentRef } from 'react';
import {
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { cleanSyncText } from '@shared-expense/domain';
import { CategoryForm } from '../categories/category-form';
import { isReadOnlyGroup } from '../groups';
import { DateField } from '../ui/date-field';
import { formScrollInsetAdjustment } from '../ui/form-presentation';
import { GroupedSection } from '../ui/grouped-section';
import { HeaderActions } from '../ui/header-actions';
import { MenuField } from '../ui/menu-field';
import { useThemeColors } from '../ui/theme';
import { useKeyboardScroll } from '../ui/use-keyboard-scroll';
import { useRevealBelow } from '../ui/use-reveal-below';
import { useSheetScroll } from '../ui/use-sheet-scroll';
import { StoreField, StoreSheet } from './store-field';
import {
  useExpenseForm,
  useExpenseFormData,
  type ExpenseFormEditor,
  type ExpenseFormProps,
} from './use-expense-form';
import { ItemFields } from './item-fields';
import { PayerFields } from './payer-fields';
import { PercentageFields } from './percentage-fields';
import {
  LEFT_OVER_NAMES,
  WAY_NAMES,
  type LeftOverWay,
  type SplitWay,
} from './split';
import { usePayerCursor } from './use-payer-cursor';
import { fontSizes } from '../ui/sizes';

export function NewExpenseScreen() {
  const { groupId } = useLocalSearchParams<{ groupId?: string }>();
  return <ExpenseFormScreen initialGroupId={groupId} />;
}

export function EditExpenseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ExpenseFormScreen expenseId={id} />;
}

function ExpenseFormScreen({
  expenseId,
  initialGroupId,
}: {
  expenseId?: string;
  initialGroupId?: string;
}) {
  const colors = useThemeColors();
  const { loaded, latestRead, reread } = useExpenseFormData(
    expenseId,
    initialGroupId,
  );
  if (!loaded)
    return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  if (expenseId && !loaded.expense)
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
            Expense not found.
          </Text>
        </ScrollView>
      </>
    );
  return <ExpenseEditor {...loaded} latestRead={latestRead} reread={reread} />;
}

function ExpenseEditor(props: ExpenseFormProps) {
  const colors = useThemeColors();
  const sheetScroll = useSheetScroll();
  const keyboardScroll = useKeyboardScroll(
    sheetScroll.scrollProps.contentInsetAdjustmentBehavior,
  );
  const reveal = useRevealBelow(keyboardScroll.ref);
  const editor = useExpenseForm(props);
  const { form, saving, currency, financialLocked, change } = editor;
  const [addingCategory, setAddingCategory] = useState(false);
  const [searchingStore, setSearchingStore] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const inputStyle = [styles.input, { color: colors.text }];
  return (
    <>
      <Stack.Screen
        options={{
          ...sheetScroll.screenOptions,
          contentStyle: { backgroundColor: colors.background },
        }}
      />
      <HeaderActions
        cancel={{ label: 'Cancel', disabled: saving, onPress: editor.close }}
        confirm={{
          label: editor.isEdit ? 'Save' : 'Add',
          disabled: saving || !editor.canSave,
          onPress: () => void editor.save(),
        }}
      />
      <ScrollView
        {...keyboardScroll}
        {...sheetScroll.scrollProps}
        onScroll={(event) => {
          keyboardScroll.onScroll(event);
          reveal.onScroll(event);
        }}
        onLayout={reveal.onLayout}
        onScrollBeginDrag={reveal.onScrollBeginDrag}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingBottom: 40 + sheetScroll.bottomPadding },
        ]}
      >
        <GroupedSection>
          <TextInput
            accessibilityLabel="Expense title"
            editable={!saving}
            placeholder="Title"
            placeholderTextColor={colors.placeholder}
            style={[...inputStyle, form.title ? styles.typedTitle : undefined]}
            value={form.title}
            // Without what no event's text may hold (SHELL-76.1).
            onChangeText={(value) => change('title', cleanSyncText(value))}
          />
          <View style={styles.amountRow}>
            <Text style={[styles.currency, { color: colors.textMuted }]}>
              {currency}
            </Text>
            <TextInput
              accessibilityLabel={`Amount in ${currency}`}
              keyboardType="decimal-pad"
              editable={!saving && !financialLocked}
              placeholder="0"
              placeholderTextColor={colors.placeholder}
              style={[...inputStyle, styles.amount]}
              value={form.amount}
              onChangeText={(value) => change('amount', value)}
            />
          </View>
          {financialLocked && (
            <Text style={[styles.lock, { color: colors.textMuted }]}>
              Someone in this expense was removed from this group, so its amount
              and split can't be changed here. Other details can still be saved.
            </Text>
          )}
          <StoreField
            editor={editor}
            onSearch={() => setSearchingStore(true)}
          />
        </GroupedSection>
        <GroupedSection style={styles.section}>
          <CategoryField
            editor={editor}
            onAdd={() => setAddingCategory(true)}
          />
          <DateField
            label="Date"
            value={form.date}
            maximumDate={editor.today}
            disabled={saving}
            onChange={editor.changeDate}
            onOpen={() => setDateOpen(true)}
          />
        </GroupedSection>
        <GroupedSection style={styles.section}>
          <TextInput
            accessibilityLabel="Expense note"
            editable={!saving}
            multiline
            placeholder="Note"
            placeholderTextColor={colors.placeholder}
            style={[...inputStyle, styles.note]}
            value={form.note}
            // A note keeps its line feeds and tabs (SHELL-76.1).
            onChangeText={(value) => change('note', cleanSyncText(value, true))}
          />
        </GroupedSection>
        <SplitSection editor={editor} reveal={reveal} />
        {editor.result && (
          <>
            <Text style={[styles.heading, { color: colors.textMuted }]}>
              RESULT
            </Text>
            <GroupedSection>
              {editor.result.map((row) => (
                <View key={row.id} style={styles.resultRow}>
                  <Text style={[styles.resultName, { color: colors.text }]}>
                    {row.name}
                  </Text>
                  <View style={styles.resultAmounts}>
                    <Text style={[styles.resultShare, { color: colors.text }]}>
                      {row.share}
                    </Text>
                    <Text
                      style={[
                        styles.resultBalance,
                        { color: colors.textMuted },
                      ]}
                    >
                      {row.balance}
                    </Text>
                  </View>
                </View>
              ))}
            </GroupedSection>
          </>
        )}
        {/* iOS hands the press that closes the calendar to the form as well. */}
        {dateOpen && (
          <View
            collapsable={false}
            onTouchStart={() => setDateOpen(false)}
            style={StyleSheet.absoluteFill}
          />
        )}
      </ScrollView>
      {addingCategory && (
        <CategoryForm
          editingCategory={null}
          otherCategories={editor.spaceCategories}
          onCancel={() => setAddingCategory(false)}
          onSave={async (input) => {
            await editor.addCategory(input);
            setAddingCategory(false);
          }}
        />
      )}
      {searchingStore && (
        <StoreSheet
          recent={editor.recentStores}
          onPick={(store) => {
            editor.chooseStore(store);
            setSearchingStore(false);
          }}
          onCancel={() => setSearchingStore(false)}
        />
      )}
    </>
  );
}

function CategoryField({
  editor: { saving, category, spaceCategories, group, chooseCategory },
  onAdd,
}: {
  editor: ExpenseFormEditor;
  onAdd: () => void;
}) {
  return (
    <MenuField
      title="Category"
      label="Category"
      value={category.name}
      dot={category.color}
      disabled={saving}
      options={spaceCategories
        .filter((item) => !item.isArchived)
        .map(({ id, name, color }) => ({ id, name, color }))}
      selected={[category.id]}
      onSelect={chooseCategory}
      action={
        group && isReadOnlyGroup(group)
          ? undefined
          : { label: '+ Add New Category', onPress: onAdd }
      }
    />
  );
}

/** How many payer amount fields `payers` payers have on the form (LEDGER-249.1). */
const payerFieldCount = (payers: number) => (payers > 1 ? payers : 0);

function SplitSection({
  editor,
  reveal,
  editor: {
    form,
    saving,
    groups,
    group,
    members,
    payers,
    paidNotice,
    splitsEveryone,
    way,
    wayName,
    sharers,
    percentageNotice,
    amountSharers,
    amountNotice,
    leftOver,
    groupLocked,
    financialLocked,
    memberName,
    changeSplit,
    chooseGroup,
    togglePayer,
    changePaid,
    toggleParticipant,
    chooseWay,
    changePercentage,
    changeAmount,
    chooseLeftOver,
    toggleLeftOverSharer,
    changeLeftOverPercentage,
  },
}: {
  editor: ExpenseFormEditor;
  reveal: ReturnType<typeof useRevealBelow>;
}) {
  const colors = useThemeColors();
  const cursor = usePayerCursor();
  // The rows a choice adds rows or fields below, and where those end, which the form moves down
  // to bring into view (LEDGER-400.2).
  const groupRow = useRef<ComponentRef<typeof View>>(null);
  const paidByRow = useRef<ComponentRef<typeof View>>(null);
  const splitBetweenRow = useRef<ComponentRef<typeof View>>(null);
  const splitRow = useRef<ComponentRef<typeof View>>(null);
  const leftOverRow = useRef<ComponentRef<typeof View>>(null);
  const sectionEnd = useRef<ComponentRef<typeof View>>(null);
  // How many payer amount fields the form had when Who Paid? opened, and has now: the form moves
  // when the list closes with more (LEDGER-400.2). Only the list changes the payers while it is
  // open, so the count before its first press is the count it opened with.
  const payerFieldsAtOpen = useRef<number>(undefined);
  const payerFields = useRef(0);
  payerFields.current = payerFieldCount(payers.length);
  // The same across Split Between for a percentage field (LEDGER-100.3), a sharer's amount
  // field and a field for a percentage of what is left over (LEDGER-297.1).
  const sharerCursors = [usePayerCursor(), usePayerCursor(), usePayerCursor()];
  const [percentageCursor, amountCursor, leftOverCursor] = sharerCursors;
  const splitCount = form.participants.length;
  const memberOptions = members.map((member) => ({
    id: member.id,
    name: memberName(member),
  }));
  return (
    <GroupedSection style={styles.section}>
      <View style={styles.row}>
        <Text style={[styles.rowLabel, { color: colors.text }]}>
          Split with others
        </Text>
        <Switch
          accessibilityRole="switch"
          accessibilityLabel="Split with others"
          value={form.split}
          disabled={saving || groupLocked}
          accessibilityState={{ disabled: saving || groupLocked }}
          onValueChange={changeSplit}
        />
      </View>
      {form.split && (
        <>
          <View ref={groupRow} collapsable={false} onLayout={reveal.onLayout}>
            <MenuField
              title="Select Group"
              label="Group"
              value={group?.name ?? 'not selected'}
              disabled={saving || groupLocked}
              options={groups
                .filter((item) => !isReadOnlyGroup(item))
                .map(({ id, name }) => ({ id, name }))}
              selected={form.groupId ? [form.groupId] : []}
              empty="No Groups"
              openOnMount={!form.groupId}
              onSelect={(id) => {
                // A first group adds Paid by, Split between and Split below it.
                const adds = !form.groupId;
                void chooseGroup(id);
                if (adds)
                  reveal.reveal({
                    row: groupRow,
                    end: splitRow,
                    edge: 'bottom',
                  });
              }}
            />
          </View>
          {group && (
            <>
              {/* A touch on the row opens the list; presses in an open menu reach no view. */}
              <View
                ref={paidByRow}
                collapsable={false}
                onLayout={reveal.onLayout}
                onTouchStart={() => {
                  cursor.opening();
                  // A close iOS did not report leaves no count for this opening.
                  payerFieldsAtOpen.current = undefined;
                }}
              >
                <MenuField
                  multiple
                  title="Who Paid?"
                  label="Paid by"
                  value={
                    payers.length === 0
                      ? 'not selected'
                      : payers.length > 2
                        ? `${payers.length} people`
                        : payers.map((payer) => payer.name).join(' and ')
                  }
                  disabled={saving || financialLocked}
                  options={memberOptions}
                  selected={payers.map((payer) => payer.id)}
                  onSelect={(id) => {
                    cursor.pressing();
                    payerFieldsAtOpen.current ??= payerFields.current;
                    togglePayer(id);
                  }}
                  onClose={() => {
                    const opened = payerFieldsAtOpen.current;
                    payerFieldsAtOpen.current = undefined;
                    if (opened !== undefined && payerFields.current > opened)
                      reveal.reveal({
                        row: paidByRow,
                        end: splitBetweenRow,
                        edge: 'top',
                      });
                  }}
                />
              </View>
              {payers.length > 1 && (
                <PayerFields
                  payers={payers}
                  suffix="paid"
                  notice={paidNotice}
                  disabled={saving || financialLocked}
                  cursor={cursor}
                  onChange={changePaid}
                />
              )}
              <View
                ref={splitBetweenRow}
                collapsable={false}
                onLayout={reveal.onLayout}
                onTouchStart={() =>
                  sharerCursors.forEach((fields) => fields.opening())
                }
              >
                <MenuField
                  multiple
                  title="Split Between"
                  label="Split between"
                  value={
                    splitsEveryone
                      ? 'Everyone'
                      : splitCount === 0
                        ? 'Choose people'
                        : splitCount === 1
                          ? '1 person'
                          : `${splitCount} people`
                  }
                  disabled={saving || financialLocked}
                  options={memberOptions}
                  selected={form.participants}
                  onSelect={(id) => {
                    sharerCursors.forEach((fields) => fields.pressing());
                    toggleParticipant(id);
                  }}
                />
              </View>
              <View
                ref={splitRow}
                collapsable={false}
                onLayout={reveal.onLayout}
              >
                <MenuField
                  title="Split"
                  label="Split"
                  value={wayName}
                  disabled={saving || financialLocked}
                  options={WAYS}
                  selected={way ? [way] : []}
                  onSelect={(id) => {
                    // Every way but Equally adds fields below Split.
                    const adds = id !== way && id !== 'equally';
                    chooseWay(id as SplitWay);
                    if (adds)
                      reveal.reveal({
                        row: splitRow,
                        end: sectionEnd,
                        edge: 'bottom',
                      });
                  }}
                />
              </View>
              {way === 'percentage' && (
                <PercentageFields
                  sharers={sharers}
                  suffix="percentage"
                  notice={percentageNotice}
                  disabled={saving || financialLocked}
                  cursor={percentageCursor}
                  onChange={changePercentage}
                />
              )}
              {way === 'amount' && (
                <PayerFields
                  payers={amountSharers}
                  suffix="amount"
                  notice={amountNotice}
                  disabled={saving || financialLocked}
                  cursor={amountCursor}
                  onChange={changeAmount}
                />
              )}
              {way === 'item' && (
                <ItemFields
                  editor={editor}
                  sharers={sharers.map(({ id, name }) => ({ id, name }))}
                  disabled={saving || financialLocked}
                />
              )}
              {(way === 'amount' || way === 'item') && leftOver && (
                <>
                  <View
                    ref={leftOverRow}
                    collapsable={false}
                    onLayout={reveal.onLayout}
                  >
                    <MenuField
                      title="Left Over"
                      label={leftOver.label}
                      value={leftOver.value}
                      disabled={saving || financialLocked}
                      options={LEFT_OVERS}
                      selected={[leftOver.way]}
                      onSelect={(id) => {
                        // Between or the percentage fields appear below it; In proportion has none.
                        const adds = id !== leftOver.way && id !== 'proportion';
                        chooseLeftOver(id as LeftOverWay);
                        if (adds)
                          reveal.reveal({
                            row: leftOverRow,
                            end: sectionEnd,
                            edge: 'bottom',
                          });
                      }}
                    />
                  </View>
                  {leftOver.way === 'equally' && (
                    <MenuField
                      multiple
                      title="Shared Between"
                      label="Between"
                      value={leftOver.betweenValue}
                      disabled={saving || financialLocked}
                      options={leftOver.sharers}
                      selected={leftOver.between}
                      onSelect={toggleLeftOverSharer}
                    />
                  )}
                  {leftOver.way === 'percentage' && (
                    <PercentageFields
                      sharers={leftOver.sharers}
                      suffix="percentage of left over"
                      notice={leftOver.notice}
                      disabled={saving || financialLocked}
                      cursor={leftOverCursor}
                      onChange={changeLeftOverPercentage}
                    />
                  )}
                </>
              )}
              <View
                ref={sectionEnd}
                collapsable={false}
                onLayout={reveal.onLayout}
              />
            </>
          )}
        </>
      )}
    </GroupedSection>
  );
}

/** The rows of a list of ways, in the order of their names. */
const rowsOf = (names: Record<string, string>) =>
  Object.entries(names).map(([id, name]) => ({ id, name }));
/** The Split list (LEDGER-282.3) and the Left Over list (LEDGER-293.2). */
const WAYS = rowsOf(WAY_NAMES);
const LEFT_OVERS = rowsOf(LEFT_OVER_NAMES);

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 40 },
  missing: { textAlign: 'center', marginTop: 48, fontSize: fontSizes.callout },
  section: { marginTop: 24 },
  input: {
    fontSize: fontSizes.body,
    minHeight: 54,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  typedTitle: { fontWeight: '600' },
  amountRow: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16 },
  currency: { fontSize: fontSizes.body },
  amount: { flex: 1, fontSize: fontSizes.largeAmount, minHeight: 72 },
  note: { minHeight: 100, textAlignVertical: 'top' },
  lock: {
    paddingHorizontal: 16,
    paddingBottom: 14,
    fontSize: fontSizes.formNote,
  },
  row: {
    minHeight: 54,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowLabel: { flex: 1, fontSize: fontSizes.body },
  heading: {
    marginTop: 28,
    marginBottom: 8,
    marginLeft: 16,
    fontSize: fontSizes.footnote,
  },
  resultRow: {
    minHeight: 54,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  resultName: { flex: 1, fontSize: fontSizes.body },
  resultAmounts: { alignItems: 'flex-end' },
  resultShare: { fontSize: fontSizes.body },
  resultBalance: { fontSize: fontSizes.footnote },
});
