import { useMessages, message as currentMessage } from '../ui/i18n/provider';
import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack, useLocalSearchParams, useNavigation } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { cleanSyncText } from '@shared-expense/domain';
import { useLocalDatabase } from '../shell';
import { GroupedSection } from '../ui/grouped-section';
import { SectionHeading } from '../ui/section-heading';
import { HeaderActions } from '../ui/header-actions';
import { useThemeColors } from '../ui/theme';
import { useKeyboardScroll } from '../ui/use-keyboard-scroll';
import { useSheetScroll } from '../ui/use-sheet-scroll';
import {
  memberNameKey,
  MemberNameExistsError,
  renameGroup,
  renameGroupMember,
  type Group,
  type GroupMember,
} from './index';
import { nameSaveErrorMessage } from './name-save-error';
import { alertReadOnlyCopy } from './read-only-copy-alert';
import { useGroup } from './use-group';
import { ReadOnlyCopyError } from '../sync/records';
import { fontSizes } from '../ui/sizes';

type Form = 'groups.renameMember' | 'groups.rename';
const ALREADY_EXISTS = 'groups.duplicateMember';

export function RenameMemberScreen() {
  return <GroupNameScreen form="groups.renameMember" />;
}

export function RenameGroupScreen() {
  return <GroupNameScreen form="groups.rename" />;
}

function GroupNameScreen({ form }: { form: Form }) {
  const { id, memberId } = useLocalSearchParams<{
    id: string;
    memberId?: string;
  }>();
  const [group] = useGroup(id, { watchSync: false });
  const colors = useThemeColors();
  const sheetScroll = useSheetScroll();
  const keyboardScroll = useKeyboardScroll(
    sheetScroll.scrollProps.contentInsetAdjustmentBehavior,
  );
  // Keep the empty view's height until the field and its padding can appear together.
  return (
    <ScrollView
      {...keyboardScroll}
      {...sheetScroll.scrollProps}
      style={
        group
          ? keyboardScroll.style
          : { flex: 1, backgroundColor: colors.background }
      }
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={
        group && [
          styles.content,
          { paddingBottom: 32 + sheetScroll.bottomPadding },
        ]
      }
    >
      {group && (
        <NameEditor
          form={form}
          group={group}
          member={group.members.find((member) => member.id === memberId)}
          screenOptions={sheetScroll.screenOptions}
        />
      )}
    </ScrollView>
  );
}

function NameEditor({
  form,
  group,
  member,
  screenOptions,
}: {
  form: Form;
  group: Group & { formerMembers: GroupMember[] };
  member?: GroupMember;
  screenOptions: ReturnType<typeof useSheetScroll>['screenOptions'];
}) {
  const t = useMessages();

  const database = useLocalDatabase();
  const navigation = useNavigation();
  const colors = useThemeColors();
  const isGroup = form === 'groups.rename';
  const initialName = isGroup ? group.name : member!.name;
  const [name, setName] = useState(initialName);
  // What the field holds now, which Return and Save save. `name` can be older: when the
  // phone is busy, the keys typed just before Return or Save reach React in the same
  // batch as it, and `name` is still from the render before them.
  const typedName = useRef(initialName);
  const [duplicate, setDuplicate] = useState(false);
  const [status, setStatus] = useState<'editing' | 'saving' | 'saved'>(
    'editing',
  );
  const submitting = useRef(false);
  const saving = status === 'saving';
  const canSave = (text: string) =>
    !!text.trim() && text.trim() !== initialName;
  usePreventRemove(saving, () => {});
  useEffect(() => {
    if (status === 'saved') navigation.goBack();
  }, [navigation, status]);

  function showDuplicate() {
    setDuplicate(true);
    AccessibilityInfo.announceForAccessibility(currentMessage(ALREADY_EXISTS));
  }

  async function save(text: string) {
    if (submitting.current) return;
    submitting.current = true;
    setStatus('saving');
    try {
      if (isGroup) await renameGroup(database, group.id, text);
      else await renameGroupMember(database, group.id, member!.id, text);
      setStatus('saved');
    } catch (error) {
      submitting.current = false;
      setStatus('editing');
      if (error instanceof MemberNameExistsError) showDuplicate();
      // The group became a read-only copy while the form was open: the form stays, with
      // the name typed (SYNC-460.1).
      else if (error instanceof ReadOnlyCopyError)
        alertReadOnlyCopy(isGroup ? 'name' : 'members');
      else
        Alert.alert(
          currentMessage('groups.saveNameError', {
            action: currentMessage(form),
          }),
          nameSaveErrorMessage(error, isGroup ? 'group' : 'member'),
          [{ text: currentMessage('common.ok') }],
        );
    }
  }

  function submit() {
    const text = typedName.current;
    if (submitting.current || !canSave(text)) return;
    if (
      !isGroup &&
      group.members.some(
        (candidate) =>
          candidate.id !== member?.id &&
          memberNameKey(candidate.name) === memberNameKey(text),
      )
    ) {
      showDuplicate();
      return;
    }
    void save(text);
  }

  return (
    <>
      <Stack.Screen
        options={{
          ...screenOptions,
          gestureEnabled: !saving,
          contentStyle: { backgroundColor: colors.background },
        }}
      />
      <HeaderActions
        cancel={{
          label: t('common.cancel'),
          disabled: saving,
          onPress: () => {
            if (!submitting.current) navigation.goBack();
          },
        }}
        confirm={{
          label: t('common.save'),
          disabled: saving || !canSave(name),
          onPress: submit,
        }}
      />
      {isGroup && (
        <SectionHeading style={styles.heading}>
          {t('groups.details')}
        </SectionHeading>
      )}
      <GroupedSection>
        <View style={styles.row}>
          {isGroup && (
            <Text style={[styles.label, { color: colors.text }]}>
              {t('common.name')}
            </Text>
          )}
          <TextInput
            accessibilityLabel={
              isGroup ? t('groups.name') : t('groups.memberName')
            }
            autoCapitalize="words"
            autoCorrect={false}
            autoFocus
            editable={!saving}
            onChangeText={(typed) => {
              if (!submitting.current) {
                // Without what no event's text may hold (SHELL-76.1).
                const value = cleanSyncText(typed);
                typedName.current = value;
                setName(value);
                setDuplicate(false);
              }
            }}
            onSubmitEditing={submit}
            placeholder={isGroup ? t('groups.name') : t('groups.enterMember')}
            placeholderTextColor={colors.placeholder}
            returnKeyType="done"
            style={[
              styles.input,
              isGroup && styles.groupInput,
              { color: colors.text },
            ]}
            value={name}
          />
        </View>
      </GroupedSection>
      {duplicate && (
        <Text style={[styles.error, { color: colors.error }]}>
          {t(ALREADY_EXISTS)}
        </Text>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 32 },
  heading: { marginHorizontal: 16, marginBottom: 8 },
  row: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  label: { fontSize: fontSizes.body },
  input: { minHeight: 44, flex: 1, fontSize: fontSizes.body },
  groupInput: { marginLeft: 16, textAlign: 'right' },
  error: {
    fontSize: fontSizes.subheadline,
    marginHorizontal: 16,
    marginTop: 8,
  },
});
