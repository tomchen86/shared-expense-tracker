import {
  message as currentMessage,
  useMessages,
  useSelectedLanguage,
} from '../ui/i18n/provider';
import { chooseLanguage } from '../ui/i18n/language-choice';
import {
  Fragment,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
} from 'react';
import {
  AccessibilityInfo,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { cleanSyncText } from '@shared-expense/domain';
import { useAccount } from '../accounts/account-provider';
import { hasAppleSignIn } from '../accounts/apple';
import type { AppearanceOption } from '../ui/appearance';
import { AppearancePicker } from '../ui/appearance-picker';
import { DateField } from '../ui/date-field';
import { GroupedSection } from '../ui/grouped-section';
import { SectionHeading } from '../ui/section-heading';
import { MenuField } from '../ui/menu-field';
import { useThemeColors } from '../ui/theme';
import { useKeyboardInset } from '../ui/use-keyboard-inset';
import { useTabRootBack } from '../ui/use-tab-root-back';
import { useBackup } from '../backup';
import { useMove } from '../sharing/move-provider';
import { useGroups } from '../groups/use-groups';
import { firstRange, today } from '../ledger/list-period';
import { usePersonalTrashCount } from '../ledger/use-deleted-expenses';
import { downloadScanner } from '../ledger/scan-receipt';
import { defaultCurrency } from '../ledger/use-expense-form';
import { useCanScan } from '../ledger/use-receipt-scan';
import { useToday } from '../ledger/use-today';
import {
  useAppearanceOption,
  useLocalIdentity,
  useSaveAppearanceOption,
  useSaveLocalName,
  useSaveScanSetting,
  useScanSetting,
} from './local-data-gate';
import { usePeriodPreferences } from './period-preferences';
import { useRecordingSetting } from './recording-setting';
import { fontSizes } from '../ui/sizes';
import { Switch } from '../ui/switch';

const ASK_FOR_NAME = 'shell.nameHint';
/** Each language under its own name, whichever the interface is in (SHELL-92.2). */
const LANGUAGES = [
  { id: 'en', name: 'English' },
  { id: 'zh-Hant', name: '繁體中文' },
] as const;
// ponytail: UIKit's large title row; measure the header instead if a screen's title ever differs.
const LARGE_TITLE_HEIGHT = 52;

export function alertSaveFailed() {
  Alert.alert(
    currentMessage('common.settingsError'),
    currentMessage('common.saveSettingsError'),
    [{ text: currentMessage('common.ok') }],
  );
}

export function SettingsScreen() {
  const t = useMessages();

  useTabRootBack('/');
  const colors = useThemeColors();
  const identity = useLocalIdentity();
  const [groups] = useGroups({ throwOnError: false });
  const archivedCount = groups?.filter((group) => group.archived).length;
  const trashCount = usePersonalTrashCount();
  const saveName = useSaveLocalName();
  const { preferences, change } = usePeriodPreferences();
  const day = useToday();
  const appearance = useAppearanceOption();
  const saveAppearance = useSaveAppearanceOption();
  const canScan = useCanScan(defaultCurrency());
  const scansReceipts = useScanSetting();
  const saveScanSetting = useSaveScanSetting();
  const { recording, access, progress } = useRecordingSetting();
  // An iPhone has no access to give, and only its row says that the setup is not finished (SHELL-152.1).
  const recordingValue = t(
    recording !== 'on'
      ? 'recording.off'
      : access === 'missing'
        ? 'recording.notAllowed'
        : access === 'notConnected'
          ? 'recording.notRecording'
          : access === null && !progress.paymentCameIn
            ? 'recording.notFinished'
            : 'recording.on',
  );
  const backup = useBackup();
  const move = useMove();
  const [name, setName] = useState(identity.name);
  // What the field holds now, which Return and losing focus save. `name` can be older:
  // when the phone is busy, the keys typed just before Return or a tap elsewhere reach
  // React in the same batch as it, and `name` is still from the render before them.
  // The blur event carries no text on Android.
  const typedName = useRef(identity.name);
  const [isSaving, setIsSaving] = useState(false);
  const [isSavingAppearance, setIsSavingAppearance] = useState(false);
  const [needsName, setNeedsName] = useState(false);
  const saving = useRef(false);
  const savingAppearance = useRef(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const keyboardInset = useKeyboardInset(scroll);
  const profileTop = useRef(0);
  const headerHeight = useHeaderHeight();
  // The header shrinks when the large title collapses, so keep its expanded height.
  const expandedHeaderHeight = useRef(headerHeight);
  expandedHeaderHeight.current = Math.max(
    expandedHeaderHeight.current,
    headerHeight,
  );
  const savedName = useRef(identity.name);

  useEffect(() => {
    if (needsName)
      AccessibilityInfo.announceForAccessibility(currentMessage(ASK_FOR_NAME));
  }, [needsName]);

  /** Without what no event's text may hold (SHELL-76.1): the name becomes a member's. */
  function changeName(typed: string) {
    const text = cleanSyncText(typed);
    typedName.current = text;
    setName(text);
  }

  async function finishEditing() {
    // Return and blur can arrive together, before React renders the locked field.
    if (saving.current) return;
    const trimmed = typedName.current.trim();
    if (trimmed) setNeedsName(false);
    if (trimmed === savedName.current) {
      changeName(trimmed);
      return;
    }
    if (!trimmed) {
      setNeedsName(true);
      return;
    }

    saving.current = true;
    setIsSaving(true);
    try {
      await saveName(trimmed);
      savedName.current = trimmed;
      changeName(trimmed);
    } catch {
      alertSaveFailed();
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  }

  async function selectAppearance(next: AppearanceOption) {
    if (savingAppearance.current || next === appearance) return;
    savingAppearance.current = true;
    setIsSavingAppearance(true);
    try {
      await saveAppearance(next);
    } catch {
      alertSaveFailed();
    } finally {
      savingAppearance.current = false;
      setIsSavingAppearance(false);
    }
  }

  async function changeScanSetting(on: boolean) {
    try {
      await saveScanSetting(on);
      // Ahead of the first scan, which nobody waits for (SHELL-113.1).
      if (on) void downloadScanner();
    } catch {
      alertSaveFailed();
    }
  }

  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={[styles.screen, { backgroundColor: colors.background }]}
    >
      <ScrollView
        ref={scroll}
        style={keyboardInset}
        automaticallyAdjustKeyboardInsets
        contentInsetAdjustmentBehavior="automatic"
        // The keyboard scroll clamps to contentInset, which leaves out the header's automatic inset.
        scrollToOverflowEnabled
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        <SectionHeading
          onLayout={(event) => {
            profileTop.current = event.nativeEvent.layout.y;
          }}
          style={styles.heading}
        >
          {t('shell.profile')}
        </SectionHeading>
        <GroupedSection>
          <View style={styles.profile}>
            <Text style={[styles.label, { color: colors.text }]}>
              {t('shell.yourName')}
            </Text>
            <TextInput
              accessibilityLabel={t('join.yourName')}
              autoCapitalize="words"
              editable={!isSaving}
              onBlur={() => void finishEditing()}
              onChangeText={changeName}
              // Brings the rows below into view above the keyboard: the large title collapses,
              // and the name sits just under the header it leaves.
              onFocus={() =>
                scroll.current?.scrollTo({
                  y:
                    profileTop.current -
                    expandedHeaderHeight.current +
                    LARGE_TITLE_HEIGHT,
                })
              }
              onSubmitEditing={() => void finishEditing()}
              placeholder={t('join.enterName')}
              placeholderTextColor={colors.placeholder}
              returnKeyType="done"
              style={[styles.input, { color: colors.text }]}
              value={name}
            />
            {needsName && (
              <Text style={[styles.error, { color: colors.error }]}>
                {t(ASK_FOR_NAME)}
              </Text>
            )}
          </View>
        </GroupedSection>
        <Text style={[styles.note, { color: colors.textMuted }]}>
          {t('shell.identify')}
        </Text>
        {hasAppleSignIn() && <AccountRow />}

        <SectionHeading style={[styles.heading, styles.nextSection]}>
          {t('shell.appearance')}
        </SectionHeading>
        <AppearancePicker
          disabled={isSavingAppearance}
          onChange={(next) => void selectAppearance(next)}
          value={appearance}
        />

        <SectionHeading style={[styles.heading, styles.nextSection]}>
          {t('shell.app')}
        </SectionHeading>
        <GroupedSection>
          <LanguageRow />
          <View
            style={[styles.separator, { backgroundColor: colors.separator }]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('categories.manage')}
            onPress={() => router.push('/settings/manage-categories')}
            style={({ pressed }) => [
              styles.row,
              pressed && { backgroundColor: colors.pressedSurface },
            ]}
          >
            <Text style={[styles.rowLabel, { color: colors.text }]}>
              {t('categories.manage')}
            </Text>
            <Text
              accessible={false}
              style={[styles.chevron, { color: colors.textMuted }]}
            >
              ›
            </Text>
          </Pressable>
          <View
            style={[styles.separator, { backgroundColor: colors.separator }]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              archivedCount === undefined
                ? t('groups.archivedAction')
                : t('groups.archivedCount', { count: archivedCount })
            }
            onPress={() => router.push('/settings/archived-groups')}
            style={({ pressed }) => [
              styles.row,
              pressed && { backgroundColor: colors.pressedSurface },
            ]}
          >
            <Text style={[styles.rowLabel, { color: colors.text }]}>
              {t('groups.archivedGroups')}
            </Text>
            {archivedCount !== undefined && (
              <Text
                style={{ color: colors.textMuted, fontSize: fontSizes.body }}
              >
                {archivedCount}
              </Text>
            )}
            <Text
              accessible={false}
              style={[styles.chevron, { color: colors.textMuted }]}
            >
              ›
            </Text>
          </Pressable>
          <View
            style={[styles.separator, { backgroundColor: colors.separator }]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              trashCount === undefined
                ? t('trash.title')
                : t('trash.count', { count: trashCount })
            }
            onPress={() => router.navigate('/settings/trash')}
            style={({ pressed }) => [
              styles.row,
              pressed && { backgroundColor: colors.pressedSurface },
            ]}
          >
            <Text style={[styles.rowLabel, { color: colors.text }]}>
              {t('trash.title')}
            </Text>
            {trashCount !== undefined && (
              <Text
                style={{ color: colors.textMuted, fontSize: fontSizes.body }}
              >
                {trashCount}
              </Text>
            )}
            <Text
              accessible={false}
              style={[styles.chevron, { color: colors.textMuted }]}
            >
              ›
            </Text>
          </Pressable>
        </GroupedSection>

        <SectionHeading style={[styles.heading, styles.nextSection]}>
          {t('period.menu')}
        </SectionHeading>
        <GroupedSection>
          <SwitchRow
            label={t('period.fortnight')}
            value={preferences.fortnight}
            onChange={(fortnight) =>
              change({
                fortnight,
                payday: preferences.payday ?? firstRange(today()).from,
              })
            }
          />
          {preferences.fortnight && preferences.payday && (
            <>
              <View
                style={[
                  styles.separator,
                  { backgroundColor: colors.separator },
                ]}
              />
              <DateField
                label={t('period.payday')}
                value={preferences.payday}
                maximumDate={day}
                onChange={(payday) => change({ payday })}
              />
            </>
          )}
          <View
            style={[styles.separator, { backgroundColor: colors.separator }]}
          />
          <SwitchRow
            label={t('period.quarter')}
            value={preferences.quarter}
            onChange={(quarter) => change({ quarter })}
          />
        </GroupedSection>

        {canScan && (
          <>
            <GroupedSection style={styles.nextSection}>
              <SwitchRow
                label={t('scan.setting')}
                value={scansReceipts}
                onChange={(on) => void changeScanSetting(on)}
              />
            </GroupedSection>
            <Text style={[styles.note, { color: colors.textMuted }]}>
              {t('scan.settingNote')}
            </Text>
          </>
        )}

        {recording && (
          <GroupedSection style={styles.nextSection}>
            <ValueRow
              label={t('recording.setting')}
              value={recordingValue}
              accessibilityLabel={t('recording.row', { value: recordingValue })}
              onPress={() => router.push('/settings/recording')}
            />
          </GroupedSection>
        )}

        <SectionHeading style={[styles.heading, styles.nextSection]}>
          {t('shell.data')}
        </SectionHeading>
        <GroupedSection>
          {(
            [
              // One of export, import and a move at a time (SHARING-358.2).
              [t('backup.export'), backup.exportData, backup.busy || move.busy],
              [t('backup.import'), backup.importData, backup.busy || move.busy],
              [
                t('move.title'),
                () => router.push('/settings/move'),
                backup.busy,
              ],
            ] as const
          ).map(([label, start, disabled], index) => (
            <Fragment key={label}>
              {index > 0 && (
                <View
                  style={[
                    styles.separator,
                    { backgroundColor: colors.separator },
                  ]}
                />
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={label}
                disabled={disabled}
                onPress={() => void start()}
                style={({ pressed }) => [
                  styles.row,
                  pressed && { backgroundColor: colors.pressedSurface },
                ]}
              >
                <Text
                  style={[
                    styles.rowLabel,
                    { color: disabled ? colors.textMuted : colors.accent },
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            </Fragment>
          ))}
        </GroupedSection>
        <Text style={[styles.note, { color: colors.textMuted }]}>
          {t('backup.explanation')}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

/** Whether the phone is signed in, read again each time Settings comes to the front (SHELL-169.1). */
function AccountRow() {
  const t = useMessages();
  const { signedIn, look } = useAccount();
  useFocusEffect(
    useCallback(() => {
      void look();
    }, [look]),
  );
  const value =
    signedIn === undefined ? '' : signedIn ? 'Apple' : t('accounts.signedOut');
  return (
    <GroupedSection style={styles.account}>
      <ValueRow
        label={t('accounts.title')}
        value={value}
        accessibilityLabel={
          value ? t('accounts.row', { value }) : t('accounts.title')
        }
        onPress={() => router.push('/settings/account')}
      />
    </GroupedSection>
  );
}

/** The language selected for the app, here or in the phone's settings, or System (SHELL-92.2). */
function LanguageRow() {
  const t = useMessages();
  const selected = useSelectedLanguage();
  const chosen = LANGUAGES.find(({ id }) => id === selected);
  const system = { id: 'system', name: t('shell.system') };
  return (
    <MenuField
      label={t('shell.language')}
      title={t('shell.language')}
      value={(chosen ?? system).name}
      options={[system, ...LANGUAGES]}
      selected={[(chosen ?? system).id]}
      fixedOrder
      onSelect={(option) =>
        chooseLanguage(LANGUAGES.find(({ id }) => id === option)?.id ?? null)
      }
    />
  );
}

/**
 * A row that opens something, with how that is now on its right, or below its name at a large text
 * size, as in the rows of a form (MenuField): there a long value would leave the name no room.
 */
export function ValueRow({
  label,
  value,
  accessibilityLabel,
  onPress,
}: {
  label: string;
  value: string;
  accessibilityLabel: string;
  onPress: () => void;
}) {
  const colors = useThemeColors();
  const stacked = useWindowDimensions().fontScale > 1.3;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        stacked && styles.stacked,
        pressed && { backgroundColor: colors.pressedSurface },
      ]}
    >
      <Text
        style={[
          stacked ? styles.label : styles.rowLabel,
          { color: colors.text },
        ]}
      >
        {label}
      </Text>
      <View style={styles.value}>
        <Text style={[styles.valueText, { color: colors.textMuted }]}>
          {value}
        </Text>
        <Text
          accessible={false}
          style={[styles.chevron, { color: colors.textMuted }]}
        >
          ›
        </Text>
      </View>
    </Pressable>
  );
}

/** A switch whose name is read with it, and also turns it when pressed. */
export function SwitchRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const colors = useThemeColors();
  return (
    <View style={styles.row}>
      <Text
        accessible={false}
        importantForAccessibility="no"
        onPress={() => onChange(!value)}
        style={[styles.rowLabel, { color: colors.text }]}
      >
        {label}
      </Text>
      <Switch
        accessible
        accessibilityRole="switch"
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        style={styles.switch}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 32 },
  heading: { marginLeft: 16, marginBottom: 8 },
  nextSection: { marginTop: 32 },
  account: { marginTop: 20 },
  profile: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  label: { fontSize: fontSizes.body },
  input: { fontSize: fontSizes.body, minHeight: 44, paddingVertical: 8 },
  error: { fontSize: fontSizes.subheadline, marginBottom: 8 },
  note: { fontSize: fontSizes.footnote, marginHorizontal: 16, marginTop: 8 },
  row: {
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  rowLabel: { fontSize: fontSizes.body, flex: 1 },
  value: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  valueText: { fontSize: fontSizes.body, flexShrink: 1 },
  // React Native's own style puts it at the top of the row.
  switch: { alignSelf: 'center' },
  chevron: { fontSize: fontSizes.title2, marginLeft: 12 },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 16,
  },
});
