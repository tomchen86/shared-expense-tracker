import { useEffect, useState } from 'react';
import { useMessages, LanguageProvider } from '../src/ui/i18n/provider';
import { useColorScheme } from 'react-native';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { InviteLinkSheet } from '../src/sharing/invite-link-sheet';
import { presentPushesAs } from '../src/sharing/push';
import { PushCategories } from '../src/sharing/push-categories';
import { MoveProvider } from '../src/sharing/move-provider';
import { formPresentation } from '../src/ui/form-presentation';
import { sheetScreenLayout } from '../src/ui/in-sheet';
import { nativeStatusBarStyle } from '../src/ui/appearance';
import { PhoneLocalData } from '../src/shell/phone-local-data';
import { TrashProvider } from '../src/ledger/trash-provider';
import { OpenedNewExpenses } from '../src/ledger/use-receipt-scan';
import { ReadError } from '../src/shell/read-error';

export const unstable_settings = { screenErrorBoundary: ReadError };

function ThemedStack() {
  const t = useMessages();

  const scheme = useColorScheme();
  const [openedNewExpenses, setOpened] = useState<readonly string[]>([]);
  return (
    <ThemeProvider value={scheme === 'dark' ? DarkTheme : DefaultTheme}>
      <InviteLinkSheet>
        <OpenedNewExpenses value={openedNewExpenses}>
          <Stack
            screenLayout={sheetScreenLayout}
            screenOptions={{
              headerShown: false,
              statusBarStyle: nativeStatusBarStyle(scheme),
            }}
          >
            <Stack.Screen name="(tabs)" />
            <Stack.Screen
              name="expenses/new"
              options={{ ...formPresentation, title: t('ledger.new') }}
              listeners={({ route }) => ({
                transitionEnd: () => setOpened((keys) => [...keys, route.key]),
              })}
            />
            <Stack.Screen
              name="repayments/new"
              options={{ ...formPresentation, title: t('repayments.new') }}
            />
            <Stack.Screen
              name="repayments/[id]/edit"
              options={{ ...formPresentation, title: t('repayments.edit') }}
            />
            <Stack.Screen
              name="expenses/[id]/edit"
              options={{ ...formPresentation, title: t('ledger.edit') }}
            />
            <Stack.Screen
              name="manage-categories"
              options={{ ...formPresentation, title: t('categories.manage') }}
            />
            <Stack.Screen
              name="move-scan"
              // Nothing scrolls behind the title: the camera stays under the title row.
              options={{
                ...formPresentation,
                headerTransparent: false,
                title: t('move.scan'),
              }}
            />
          </Stack>
        </OpenedNewExpenses>
      </InviteLinkSheet>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  useEffect(() => presentPushesAs(() => 'hidden'), []);
  return (
    <LanguageProvider>
      <PushCategories />
      <PhoneLocalData>
        <TrashProvider>
          <MoveProvider>
            <ThemedStack />
          </MoveProvider>
        </TrashProvider>
      </PhoneLocalData>
    </LanguageProvider>
  );
}
