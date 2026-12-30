import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { GroupedSection } from '../ui/grouped-section';
import { useMessages } from '../ui/i18n/provider';
import { fontSizes } from '../ui/sizes';
import { useThemeColors } from '../ui/theme';
import { useAccount } from './account-provider';
import { AppleButton, hasAppleSignIn } from './apple';

/** Where the user signs in with Apple and signs out (ACCOUNTS-35.1). */
export function AccountScreen() {
  // Where there is no row in Settings, only a link to this path comes here.
  return hasAppleSignIn() ? <AccountPage /> : null;
}

function AccountPage() {
  const t = useMessages();
  const colors = useThemeColors();
  const scheme = useColorScheme();
  const { signedIn, busy, open, signIn, signOut } = useAccount();
  useFocusEffect(open);

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
    >
      {signedIn === false && (
        <AppleButton
          onPress={signIn}
          disabled={busy}
          appearance={scheme === 'dark' ? 'dark' : 'light'}
        />
      )}
      {signedIn && (
        <>
          <GroupedSection>
            <View style={styles.row}>
              <Text style={{ color: colors.text, fontSize: fontSizes.body }}>
                {t('accounts.signedInWithApple')}
              </Text>
            </View>
          </GroupedSection>
          <GroupedSection>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('accounts.signOut')}
              accessibilityState={{ disabled: busy }}
              disabled={busy}
              onPress={signOut}
              style={({ pressed }) => [
                styles.row,
                pressed && { backgroundColor: colors.pressedSurface },
              ]}
            >
              <Text
                style={{
                  color: busy ? colors.textMuted : colors.error,
                  fontSize: fontSizes.body,
                }}
              >
                {t('accounts.signOut')}
              </Text>
            </Pressable>
          </GroupedSection>
        </>
      )}
      {busy && <ActivityIndicator color={colors.textMuted} />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 32 },
  row: {
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 12,
    justifyContent: 'center',
  },
});
