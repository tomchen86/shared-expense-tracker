import { useMessages } from '../ui/i18n/provider';
import {
  useContext,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
} from 'react';
import {
  AccessibilityInfo,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SymbolView } from 'expo-symbols';
import {
  MAX_SHARED_GROUP_MEMBERS,
  cleanSyncText,
} from '@shared-expense/domain';
import { memberNameKey } from '../groups';
import { GroupedSection } from '../ui/grouped-section';
import { InviteAction } from '../ui/invite-action';
import { materialSymbolFrame, symbolScale } from '../ui/material-symbol-frame';
import { SectionHeading } from '../ui/section-heading';
import { useThemeColors } from '../ui/theme';
import type { JoinCard } from './join-invite';
import type { FormPage } from './use-join-group';
import { fontSizes } from '../ui/sizes';
import { RevealContext } from '../ui/use-reveal';

const duplicateName = 'groups.duplicateMember';

/** The ID of the member somebody asks to be, null for a new member, undefined for nobody yet. */
type Choice = string | null | undefined;

/** Whom the form has picked when it opens (SHARING-126.1, SHARING-129.3). */
function firstChoice(card: JoinCard, name: string): Choice {
  const match = card.members.find(
    (member) =>
      !member.hasDevice && memberNameKey(member.name) === memberNameKey(name),
  );
  return match ? match.id : hasRoom(card) ? null : undefined;
}

const hasRoom = (card: JoinCard) =>
  card.members.length < MAX_SHARED_GROUP_MEMBERS;

const formOf = ({ link, again }: FormPage) =>
  `${link.code}#${link.secret}#${again ? 'again' : ''}`;

/**
 * What the form on `page` holds, and its send button. The sheet's header draws the button, so
 * this is above both of them. It starts anew whenever the sheet shows another form, or none.
 * Nothing while there is no form to fill in.
 */
export function useJoinForm(
  page: FormPage | undefined,
  yourName: string,
  onSend: (
    page: FormPage,
    name: string,
    memberId: string | null,
    takeover: boolean,
  ) => void,
) {
  const t = useMessages();
  const initialName = page?.again?.name ?? yourName;
  const start = () => ({
    of: page && formOf(page),
    name: initialName,
    picked: page && firstChoice(page.card, initialName),
    pickedWithPhone: false,
    duplicate: false,
    /** How often Send was tapped with a taken name. */
    refused: 0,
  });
  const [held, setForm] = useState(start);
  let form = held;
  if (form.of !== (page && formOf(page))) setForm((form = start()));
  // Kept, but not shown, while the request is being stored.
  if (!page || page.preparing) return;

  const { card } = page;
  const canBeNew = hasRoom(card);
  const withId = (id: Choice) => card.members.find((each) => each.id === id);
  const chosen = withId(form.picked);
  // The card is read again while the form is open. Whoever was picked and has no row on it
  // any more is picked no longer. Nor is a member who has got a phone since: nobody chose to
  // take that phone's place (SHARING-320.2).
  if (
    form.picked === null
      ? !canBeNew
      : form.picked && (!chosen || (chosen.hasDevice && !form.pickedWithPhone))
  )
    setForm(
      (form = {
        ...form,
        picked: firstChoice(card, initialName),
        pickedWithPhone: false,
        duplicate: false,
      }),
    );

  const { name, picked } = form;
  const taken = card.members.some(
    (each) => memberNameKey(each.name) === memberNameKey(name),
  );
  const member = withId(picked);
  const takeover = member?.hasDevice === true;
  const noApprover =
    takeover &&
    !card.members.some((other) => other.hasDevice && other.id !== member.id);
  const disabled =
    picked === undefined || (picked === null && !name.trim()) || noApprover;
  return {
    ...form,
    // The member with that name can leave the card while the sentence shows.
    duplicate: form.duplicate && taken,
    card,
    canBeNew,
    /** The member to take over, and whether nobody else could approve that. */
    takeover: takeover ? member : undefined,
    noApprover,
    changeName: (typed: string) =>
      // Without what no event's text may hold (SHELL-76.1): a request whose name holds one is
      // one no phone can read (SHARING-191.3).
      setForm((now) => ({
        ...now,
        name: cleanSyncText(typed),
        duplicate: false,
      })),
    pick: (id: string | null) =>
      setForm((now) => ({
        ...now,
        picked: id,
        pickedWithPhone: withId(id)?.hasDevice === true,
        duplicate: now.duplicate && id === now.picked,
      })),
    disabled,
    send: () => {
      if (disabled) return;
      if (picked === null && taken) {
        setForm((now) => ({
          ...now,
          duplicate: true,
          refused: now.refused + 1,
        }));
        AccessibilityInfo.announceForAccessibility(t(duplicateName));
        return;
      }
      // Who has typed no name asks under the member's (SHARING-134.3).
      const sent = name.trim() || cleanSyncText(member?.name ?? '').trim();
      onSend(page, sent, picked, takeover);
    },
  };
}

export function JoinForm({
  form,
  onCancel,
}: {
  form: NonNullable<ReturnType<typeof useJoinForm>>;
  /** Given when the form chooses again for a request that was sent (SHARING-212.3). */
  onCancel?: () => void;
}) {
  const t = useMessages();

  const colors = useThemeColors();
  const { fontScale } = useWindowDimensions();
  const { card, picked, takeover } = form;
  const nameRow = useRef<ComponentRef<typeof View>>(null);
  const reveal = useContext(RevealContext);
  // At each tap that sent nothing: the sentence that says why can be scrolled away.
  useEffect(() => {
    if (form.duplicate) reveal(nameRow);
  }, [form.duplicate, form.refused, reveal]);
  const text = [styles.text, { color: colors.text }];
  const secondary = [styles.text, { color: colors.textMuted }];
  const note = [styles.note, { color: colors.textMuted }];
  const separator = (
    <View style={[styles.separator, { backgroundColor: colors.separator }]} />
  );
  function row(label: string, id: string | null, hasDevice = false) {
    const checked = picked === id;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          hasDevice ? t('join.alreadyJoined', { name: label }) : label
        }
        accessibilityState={{ selected: checked }}
        style={({ pressed }) => [
          styles.row,
          pressed && { backgroundColor: colors.pressedSurface },
        ]}
        onPress={() => form.pick(id)}
      >
        <View style={styles.name}>
          <Text style={text}>{label}</Text>
          {hasDevice && <Text style={secondary}>{t('join.joined')}</Text>}
        </View>
        {checked && (
          <SymbolView
            name={{ ios: 'checkmark', android: 'check' }}
            size={20 * symbolScale(fontScale)}
            style={materialSymbolFrame}
            tintColor={colors.accent}
          />
        )}
      </Pressable>
    );
  }
  return (
    <View>
      {onCancel && (
        <Text style={[text, styles.above]}>{t('join.unavailableChoice')}</Text>
      )}
      <Text
        accessibilityRole="header"
        dynamicTypeRamp="title2"
        style={[styles.title, { color: colors.text }]}
      >
        {card.name}
      </Text>
      {!onCancel && (
        <Text style={[secondary, styles.welcome]}>{t('join.welcome')}</Text>
      )}
      <SectionHeading style={styles.heading}>{t('join.joinAs')}</SectionHeading>
      <GroupedSection>
        {form.canBeNew && row(t('join.newMember'), null)}
        {picked === null && (
          <View ref={nameRow}>
            <View style={styles.under}>{separator}</View>
            <View
              style={[
                styles.row,
                styles.under,
                styles.nameRow,
                fontScale > 1.3 && styles.stacked,
              ]}
            >
              <Text style={secondary}>{t('common.name')}</Text>
              <TextInput
                accessibilityLabel={t('join.yourName')}
                autoCapitalize="words"
                autoCorrect={false}
                returnKeyType="done"
                placeholder={t('join.enterName')}
                placeholderTextColor={colors.placeholder}
                value={form.name}
                onChangeText={form.changeName}
                style={[styles.input, text]}
              />
            </View>
            {form.duplicate && (
              <Text
                style={[styles.under, styles.error, { color: colors.error }]}
              >
                {t(duplicateName)}
              </Text>
            )}
          </View>
        )}
        {card.members.map((member, index) => (
          <View key={member.id}>
            {(form.canBeNew || index > 0) && separator}
            {row(member.name, member.id, member.hasDevice)}
          </View>
        ))}
      </GroupedSection>
      {!form.canBeNew && (
        <Text style={note}>
          {card.members.every((each) => each.hasDevice)
            ? t('join.full')
            : t('join.joinExisting')}
        </Text>
      )}
      <Text style={note}>
        {form.noApprover
          ? t('join.nobody')
          : takeover
            ? t('join.takeoverWarning', { name: takeover.name })
            : t('join.approvalNeeded')}
      </Text>
      {onCancel && (
        <View style={styles.cancel}>
          <InviteAction
            label={t('join.cancel')}
            destructive
            onPress={onCancel}
          />
        </View>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  text: { fontSize: fontSizes.body },
  above: { marginBottom: 16 },
  title: { fontSize: fontSizes.title2, fontWeight: '600' },
  welcome: { marginTop: 8 },
  heading: { marginHorizontal: 16, marginTop: 28, marginBottom: 8 },
  row: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  // As high as the other rows, around a field of 44.
  nameRow: { paddingVertical: 2, gap: 24 },
  // At a large text size the field goes under its label.
  stacked: {
    flexDirection: 'column',
    alignItems: 'stretch',
    paddingTop: 10,
    gap: 0,
  },
  name: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: 12,
  },
  // What belongs to New Member stands in from its row.
  under: { marginLeft: 16 },
  input: { flexGrow: 1, flexShrink: 1, minHeight: 44 },
  error: {
    fontSize: fontSizes.subheadline,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  separator: { height: StyleSheet.hairlineWidth, marginHorizontal: 16 },
  note: { fontSize: fontSizes.footnote, marginHorizontal: 16, marginTop: 8 },
  cancel: { marginTop: 24 },
});
