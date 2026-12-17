import { message as currentMessage, useMessages } from '../ui/i18n/provider';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack, useNavigation } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { cleanSyncText } from '@shared-expense/domain';
import { useLocalDatabase, useLocalIdentity } from '../shell';
import { GroupedSection } from '../ui/grouped-section';
import { HeaderActions } from '../ui/header-actions';
import { useThemeColors } from '../ui/theme';
import { useKeyboardScroll } from '../ui/use-keyboard-scroll';
import { useSheetScroll } from '../ui/use-sheet-scroll';
import { createGroup } from './index';
import { useRequireName } from './use-require-name';
import { fontSizes } from '../ui/sizes';

export function NewGroupScreen() {
  const t = useMessages();

  const database = useLocalDatabase();
  const navigation = useNavigation();
  const identity = useLocalIdentity();
  const requireName = useRequireName();
  const colors = useThemeColors();
  const sheetScroll = useSheetScroll();
  const keyboardScroll = useKeyboardScroll(
    sheetScroll.scrollProps.contentInsetAdjustmentBehavior,
  );
  const [name, setName] = useState('');
  // What the field holds now, which Return and Create save. `name` can be older: when the
  // phone is busy, the keys typed just before Return or Create reach React in the same
  // batch as it, and `name` is still from the render before them.
  const typedName = useRef('');
  const [status, setStatus] = useState<'editing' | 'saving' | 'saved'>(
    'editing',
  );
  const submitting = useRef(false);
  const saving = status === 'saving';
  usePreventRemove(saving, () => {});
  // Release the navigation guard before dismissing the successfully saved form.
  useEffect(() => {
    if (status === 'saved') navigation.goBack();
  }, [navigation, status]);

  async function submit() {
    const text = typedName.current;
    if (submitting.current || !text.trim() || requireName()) return;
    submitting.current = true;
    setStatus('saving');
    try {
      await createGroup(database, text.trim(), identity);
      setStatus('saved');
    } catch {
      submitting.current = false;
      setStatus('editing');
      Alert.alert(
        currentMessage('groups.createError'),
        currentMessage('groups.saveFailed'),
        [{ text: currentMessage('common.ok') }],
      );
    }
  }

  return (
    <>
      <Stack.Screen
        options={{
          ...sheetScroll.screenOptions,
          gestureEnabled: !saving,
          contentStyle: { backgroundColor: colors.background },
        }}
      />
      <HeaderActions
        cancel={{
          label: t('common.cancel'),
          disabled: saving,
          onPress: () => navigation.goBack(),
        }}
        confirm={{
          label: t('groups.create'),
          disabled: saving || !name.trim(),
          onPress: () => void submit(),
        }}
      />
      <ScrollView
        {...keyboardScroll}
        {...sheetScroll.scrollProps}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingBottom: 32 + sheetScroll.bottomPadding },
        ]}
      >
        <Text
          accessibilityRole="header"
          style={[styles.sectionLabel, { color: colors.textMuted }]}
        >
          {t('groups.detailsHeading')}
        </Text>
        <GroupedSection>
          <View style={styles.row}>
            <Text style={[styles.label, { color: colors.text }]}>
              {t('common.name')}
            </Text>
            <TextInput
              accessibilityLabel={t('groups.name')}
              autoCapitalize="words"
              autoCorrect={false}
              autoFocus
              editable={!saving}
              onChangeText={(typed) => {
                // Without what no event's text may hold (SHELL-76.1).
                const text = cleanSyncText(typed);
                typedName.current = text;
                setName(text);
              }}
              onSubmitEditing={() => void submit()}
              placeholder={t('groups.name')}
              placeholderTextColor={colors.placeholder}
              returnKeyType="done"
              style={[styles.input, { color: colors.text }]}
              value={name}
            />
          </View>
        </GroupedSection>
        <Text style={[styles.note, { color: colors.textMuted }]}>
          {t('groups.createHint')}
        </Text>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 32 },
  sectionLabel: {
    fontSize: fontSizes.footnote,
    marginHorizontal: 16,
    marginBottom: 8,
  },
  row: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  label: { fontSize: fontSizes.body },
  input: {
    minHeight: 44,
    flex: 1,
    marginLeft: 16,
    fontSize: fontSizes.body,
    textAlign: 'right',
  },
  note: {
    fontSize: fontSizes.footnote,
    marginHorizontal: 16,
    marginTop: 8,
    lineHeight: 18,
  },
});
