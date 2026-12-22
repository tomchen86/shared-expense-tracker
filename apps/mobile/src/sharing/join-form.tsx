import { useMessages } from '../ui/i18n/provider';
import { useState } from 'react';
import {
  AccessibilityInfo,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SymbolView } from 'expo-symbols';
import {
  MAX_SHARED_GROUP_MEMBERS,
  cleanSyncText,
} from '@shared-expense/domain';
import { memberNameKey } from '../groups';
import { GroupedSection } from '../ui/grouped-section';
import { InviteAction } from '../ui/invite-action';
import { materialSymbolFrame } from '../ui/material-symbol-frame';
import { useThemeColors } from '../ui/theme';
import type { JoinCard } from './join-invite';
import { fontSizes } from '../ui/sizes';

const duplicateName = 'groups.duplicateMember';
const newMember = -1;

export function JoinForm({
  card,
  initialName,
  preparing,
  onSend,
  onCancel,
}: {
  card: JoinCard;
  initialName: string;
  preparing?: boolean;
  onSend: (name: string, memberId: string | null, takeover: boolean) => void;
  /** Given when the form chooses again for a request that was sent (SHARING-212.2). */
  onCancel?: () => void;
}) {
  const t = useMessages();

  const colors = useThemeColors();
  const [name, setName] = useState(initialName);
  const [duplicate, setDuplicate] = useState(false);
  const atLimit = card.members.length >= MAX_SHARED_GROUP_MEMBERS;
  const [selected, select] = useState<number | undefined>(() => {
    const match = card.members.findIndex(
      (member) =>
        !member.hasDevice &&
        memberNameKey(member.name) === memberNameKey(initialName),
    );
    return match !== -1 ? match : atLimit ? undefined : newMember;
  });
  const text = [styles.text, { color: colors.text }];
  const secondary = [styles.text, { color: colors.textMuted }];
  // Keep the entered name and selection mounted until the draft can be stored.
  if (preparing)
    return (
      <Text style={[text, { textAlign: 'center' }]}>{t('join.sending')}</Text>
    );

  const member = selected === undefined ? undefined : card.members[selected];
  const takeover = member?.hasDevice === true;
  const noApprover =
    takeover &&
    !card.members.some((other) => other.hasDevice && other.id !== member.id);
  const disabled = !name.trim() || selected === undefined || noApprover;
  function row(label: string, index: number, hasDevice = false) {
    const checked = selected === index;
    return (
      <Pressable
        key={index}
        accessibilityRole="button"
        accessibilityLabel={
          hasDevice ? t('join.alreadyJoined', { name: label }) : label
        }
        accessibilityState={{ selected: checked }}
        style={({ pressed }) => [
          styles.row,
          pressed && { backgroundColor: colors.pressedSurface },
        ]}
        onPress={() => {
          if (!checked) setDuplicate(false);
          select(index);
        }}
      >
        <Text style={[text, styles.label]}>{label}</Text>
        {hasDevice && <Text style={secondary}>{t('join.joined')}</Text>}
        {checked && (
          <SymbolView
            name={{ ios: 'checkmark', android: 'check' }}
            size={20}
            style={materialSymbolFrame}
            tintColor={colors.accent}
          />
        )}
      </Pressable>
    );
  }
  function submit() {
    if (disabled) return;
    if (
      selected === newMember &&
      card.members.some(
        (member) => memberNameKey(member.name) === memberNameKey(name),
      )
    ) {
      setDuplicate(true);
      AccessibilityInfo.announceForAccessibility(t(duplicateName));
      return;
    }
    onSend(name.trim(), member?.id ?? null, takeover);
  }
  return (
    <View style={styles.content}>
      {onCancel && <Text style={text}>{t('join.unavailableChoice')}</Text>}
      <Text
        accessibilityRole="header"
        style={[styles.title, { color: colors.text }]}
      >
        {card.name}
      </Text>
      {!onCancel && <Text style={secondary}>{t('join.welcome')}</Text>}
      <GroupedSection>
        <TextInput
          accessibilityLabel={t('join.yourName')}
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="done"
          placeholder={t('join.enterName')}
          placeholderTextColor={colors.placeholder}
          value={name}
          onChangeText={(value) => {
            setDuplicate(false);
            // Without what no event's text may hold (SHELL-76.1): a request whose name
            // holds one is one no phone can read (SHARING-191.3).
            setName(cleanSyncText(value));
          }}
          style={[styles.input, text]}
        />
      </GroupedSection>
      {duplicate && (
        <Text style={[styles.text, { color: colors.error }]}>
          {t(duplicateName)}
        </Text>
      )}
      <Text accessibilityRole="header" style={text}>
        {t('join.joinAs')}
      </Text>
      <GroupedSection>
        {!atLimit && row(t('join.newMember'), newMember)}
        {card.members.map((member, index) =>
          row(member.name, index, member.hasDevice),
        )}
      </GroupedSection>
      {atLimit && (
        <Text style={secondary}>
          {card.members.every((each) => each.hasDevice)
            ? t('join.full')
            : t('join.joinExisting')}
        </Text>
      )}
      <Text style={secondary}>
        {noApprover
          ? t('join.nobody')
          : takeover
            ? t('join.takeoverWarning', { name: member.name })
            : t('join.approvalNeeded')}
      </Text>
      <InviteAction
        label={t('join.send')}
        disabled={disabled}
        onPress={submit}
      />
      {onCancel && (
        <InviteAction label={t('join.cancel')} destructive onPress={onCancel} />
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  content: { gap: 12 },
  text: { fontSize: fontSizes.body },
  title: { fontSize: fontSizes.title2, fontWeight: '600' },
  input: { minHeight: 48, paddingHorizontal: 16 },
  row: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  label: { flex: 1 },
});
