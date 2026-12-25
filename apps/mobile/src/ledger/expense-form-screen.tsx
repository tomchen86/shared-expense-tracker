import { categoryLabels, displayName } from '../categories/display';
import type { Translate, LabelKey } from '../ui/i18n';
import { useMessages } from '../ui/i18n/provider';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useRoute } from 'expo-router/react-navigation';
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
import { claimScan } from './chosen-scan';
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
import { ReadingRow } from './reading-row';
import {
  LEFT_OVER_NAMES,
  WAY_NAMES,
  type LeftOverWay,
  type SplitWay,
} from './split';
import { usePayerCursor } from './use-payer-cursor';
import { usePaymentToEnter } from './use-payment-to-enter';
import { useReceiptScan } from './use-receipt-scan';
import { fontSizes } from '../ui/sizes';

export function NewExpenseScreen() {
  const { groupId, payment } = useLocalSearchParams<{
    groupId?: string;
    payment?: string;
  }>();
  const { key } = useRoute();
  // Now, not when the scan can start: this form may close before that.
  useEffect(() => claimScan(key), [key]);
  return <ExpenseFormScreen initialGroupId={groupId} paymentId={payment} />;
}

export function EditExpenseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ExpenseFormScreen expenseId={id} />;
}

function ExpenseFormScreen({
  expenseId,
  initialGroupId,
  paymentId,
}: {
  expenseId?: string;
  initialGroupId?: string;
  /** The ID of a recorded payment, or what a link has in its place (LEDGER-736.1). */
  paymentId?: string;
}) {
  const t = useMessages();

  const colors = useThemeColors();
  const { loaded, recentStores, lastRead, reread } = useExpenseFormData(
    expenseId,
    initialGroupId,
  );
  const payment = usePaymentToEnter(paymentId);
  if (!loaded || !recentStores || payment === undefined)
    return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  if (expenseId && !loaded.expense)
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
            {t('ledger.missing')}
          </Text>
        </ScrollView>
      </>
    );
  return (
    <ExpenseEditor
      {...loaded}
      payment={payment ?? undefined}
      recentStores={recentStores}
      lastRead={lastRead}
      reread={reread}
    />
  );
}

function ExpenseEditor(props: ExpenseFormProps) {
  const t = useMessages();

  const colors = useThemeColors();
  const sheetScroll = useSheetScroll();
  const keyboardScroll = useKeyboardScroll(
    sheetScroll.scrollProps.contentInsetAdjustmentBehavior,
  );
  const reveal = useRevealBelow(keyboardScroll.ref);
  const editor = useExpenseForm(props);
  const { form, saving, currency, financialLocked, notificationTexts, change } =
    editor;
  const scan = useReceiptScan(editor);
  const [addingCategory, setAddingCategory] = useState(false);
  // The text that the open Store sheet began with: that of the form as Search Stores… was chosen,
  // whatever a scan that ends since then brings (LEDGER-552.3, LEDGER-663.1).
  const [storeSearch, setStoreSearch] = useState<string>();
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
        cancel={{
          label: t(
            notificationTexts ? 'ledger.dismissPayment' : 'common.cancel',
          ),
          disabled: saving,
          onPress: notificationTexts ? editor.askToDismiss : editor.close,
        }}
        scan={scan.button}
        confirm={{
          label: editor.isEdit ? t('common.save') : t('common.add'),
          disabled: saving || !editor.canSave,
          onPress: editor.save,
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
        {scan.reading && <ReadingRow onStop={scan.stop} />}
        <GroupedSection>
          <TextInput
            // As new with each scan's title, as the amount and the items with theirs: no key that
            // was pressed before goes over to it.
            key={form.scans.title}
            accessibilityLabel={t('ledger.title')}
            editable={!saving}
            placeholder={t('ledger.titleField')}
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
              key={form.scans.amount}
              accessibilityLabel={t('ledger.amountIn', { currency })}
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
              {t('ledger.removed')}
            </Text>
          )}
          <StoreField
            editor={editor}
            onSearch={() => setStoreSearch(form.storeSearch)}
          />
        </GroupedSection>
        {notificationTexts && (
          <>
            <Text style={[styles.heading, { color: colors.textMuted }]}>
              {t('ledger.notificationHeading')}
            </Text>
            <GroupedSection>
              <View style={styles.notification}>
                {notificationTexts.map((text, index) => (
                  <Text
                    key={index}
                    style={[styles.notificationText, { color: colors.text }]}
                  >
                    {text}
                  </Text>
                ))}
              </View>
            </GroupedSection>
          </>
        )}
        <GroupedSection style={styles.section}>
          <CategoryField
            editor={editor}
            onAdd={() => setAddingCategory(true)}
          />
          <DateField
            label={t('common.date')}
            value={form.date}
            maximumDate={editor.today}
            disabled={saving}
            onChange={editor.changeDate}
            onOpen={() => setDateOpen(true)}
          />
        </GroupedSection>
        <GroupedSection style={styles.section}>
          <TextInput
            accessibilityLabel={t('ledger.note')}
            editable={!saving}
            multiline
            placeholder={t('ledger.noteField')}
            placeholderTextColor={colors.placeholder}
            style={[...inputStyle, styles.note]}
            value={form.note}
            // A note keeps its line feeds and tabs (SHELL-76.1).
            onChangeText={(value) => change('note', cleanSyncText(value, true))}
          />
        </GroupedSection>
        <SplitSection editor={editor} reveal={reveal} />
        {!form.split && form.items.length > 0 && (
          <>
            <Text style={[styles.heading, { color: colors.textMuted }]}>
              {t('ledger.itemsHeading')}
            </Text>
            <GroupedSection>
              <ItemFields
                // As new with each scan's items, as under By item.
                key={form.scans.items}
                editor={editor}
                disabled={saving}
              />
            </GroupedSection>
          </>
        )}
        {editor.result && (
          <>
            <Text style={[styles.heading, { color: colors.textMuted }]}>
              {t('ledger.result')}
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
      {storeSearch !== undefined && (
        <StoreSheet
          text={storeSearch}
          recent={editor.recentStores}
          onPick={(store) => {
            editor.chooseStore(store);
            setStoreSearch(undefined);
          }}
          onCancel={() => setStoreSearch(undefined)}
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
  const t = useMessages();

  const choices = spaceCategories.filter((item) => !item.isArchived);
  const labels = categoryLabels(choices, t);
  return (
    <MenuField
      title={t('categories.singular')}
      label={t('categories.singular')}
      value={labels.get(category.id) ?? displayName(category, t)}
      dot={category.color}
      disabled={saving}
      options={choices.map(({ id, color }) => ({
        id,
        name: labels.get(id)!,
        color,
      }))}
      selected={[category.id]}
      onSelect={chooseCategory}
      action={
        group && isReadOnlyGroup(group)
          ? undefined
          : { label: t('categories.addNew'), onPress: onAdd }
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
  const t = useMessages();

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
  // open, so the count before its first press is the count it opened with. A press counts at
  // once: on a busy phone the closing can come before the render that shows its field.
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
          {t('ledger.withOthers')}
        </Text>
        <Switch
          accessibilityRole="switch"
          accessibilityLabel={t('ledger.withOthers')}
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
              title={t('ledger.selectGroup')}
              label={t('groups.singular')}
              value={group?.name ?? t('ledger.notSelected')}
              disabled={saving || groupLocked}
              options={groups
                .filter((item) => !isReadOnlyGroup(item))
                .map(({ id, name }) => ({ id, name }))}
              selected={form.groupId ? [form.groupId] : []}
              empty={t('ledger.noGroups')}
              openOnMount={!form.groupId}
              onSelect={(id) => {
                // A first group adds Paid by, Split between and Split below it.
                const adds = !form.groupId;
                chooseGroup(id);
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
                  // A closing that nothing told of, as a screen reader's may be, leaves its count
                  // behind. A touch that opens nothing may end like a closing and must not use it.
                  payerFieldsAtOpen.current = undefined;
                }}
              >
                <MenuField
                  multiple
                  title={t('ledger.whoPaid')}
                  label={t('ledger.paidBy')}
                  value={
                    payers.length === 0
                      ? t('ledger.notSelected')
                      : payers.length > 2
                        ? t('groups.people', { count: payers.length })
                        : payers.length === 1
                          ? payers[0].name
                          : t('groups.both', {
                              first: payers[0].name,
                              second: payers[1].name,
                            })
                  }
                  disabled={saving || financialLocked}
                  options={memberOptions}
                  selected={payers.map((payer) => payer.id)}
                  onSelect={(id) => {
                    cursor.pressing();
                    payerFieldsAtOpen.current ??= payerFields.current;
                    payerFields.current = payerFieldCount(togglePayer(id));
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
                  title={t('ledger.splitBetween')}
                  label={t('ledger.between')}
                  value={
                    splitsEveryone
                      ? t('ledger.everyone')
                      : splitCount === 0
                        ? t('ledger.choose')
                        : t('groups.people', { count: splitCount })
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
                  title={t('ledger.split')}
                  label={t('ledger.split')}
                  value={wayName}
                  disabled={saving || financialLocked}
                  options={rowsOf(WAY_NAMES, t)}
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
                  // As new with each scan's items: what was pressed in the ones before is gone.
                  key={form.scans.items}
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
                      title={t('ledger.left')}
                      label={leftOver.label}
                      value={leftOver.value}
                      disabled={saving || financialLocked}
                      options={rowsOf(LEFT_OVER_NAMES, t)}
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
                      title={t('ledger.shareLeft')}
                      label={t('ledger.shareBetween')}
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
const rowsOf = (names: Record<string, LabelKey>, t: Translate) =>
  Object.entries(names).map(([id, key]) => ({ id, name: t(key) }));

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
  notification: { paddingHorizontal: 16, paddingVertical: 14, gap: 6 },
  notificationText: { fontSize: fontSizes.callout },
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
