import { useMessages } from '../../../src/ui/i18n/provider';
import { Stack } from 'expo-router';
import { formPresentation } from '../../../src/ui/form-presentation';
import { sheetScreenLayout } from '../../../src/ui/in-sheet';
import { phoneSystem } from '../../../src/ui/phone-system';
import { fontSizes } from '../../../src/ui/sizes';

export const unstable_settings = { anchor: 'index' };

export default function SettingsLayout() {
  const t = useMessages();

  return (
    <Stack
      screenLayout={sheetScreenLayout}
      screenOptions={{
        headerBackButtonDisplayMode: 'minimal',
        headerBackTitle: t('common.back'),
        scrollEdgeEffects: { top: 'soft' },
      }}
    >
      <Stack.Screen
        name="index"
        options={{ title: t('shell.settings'), headerLargeTitleEnabled: true }}
      />
      <Stack.Screen name="account" options={{ title: t('accounts.title') }} />
      <Stack.Screen
        name="archived-groups"
        options={{ title: t('groups.archivedGroups') }}
      />
      <Stack.Screen name="trash" options={{ title: t('trash.title') }} />
      <Stack.Screen name="move" options={{ title: t('move.title') }} />
      <Stack.Screen
        name="recording"
        options={{
          title: t('recording.setting'),
          ...(phoneSystem === 'android' && {
            headerTitleStyle: { fontSize: fontSizes.longTitle },
          }),
        }}
      />
      <Stack.Screen
        name="trash/[id]"
        options={{ title: t('ledger.expense') }}
      />
      <Stack.Screen
        name="manage-categories"
        options={{ title: t('categories.manage') }}
      />
      <Stack.Screen
        name="archived-groups/[id]"
        options={{ title: t('groups.details') }}
      />
      <Stack.Screen
        name="archived-groups/expenses/[id]"
        options={{ title: t('ledger.expense') }}
      />
      <Stack.Screen
        name="archived-groups/deleted"
        options={{ title: t('trash.deleted') }}
      />
      <Stack.Screen
        name="archived-groups/deleted/[id]"
        options={{ title: t('ledger.expense') }}
      />
      <Stack.Screen
        name="archived-groups/repayments/[id]"
        options={{ title: t('repayments.title') }}
      />
      <Stack.Screen
        name="archived-groups/deleted/repayments/[id]"
        options={{ title: t('repayments.title') }}
      />
      <Stack.Screen
        name="archived-groups/insights"
        options={{
          title: t('insights.title'),
          fullScreenGestureEnabled: false,
        }}
      />
      <Stack.Screen
        name="archived-groups/members"
        options={{ ...formPresentation, title: t('groups.members') }}
      />
      <Stack.Screen
        name="archived-groups/balances"
        options={{ ...formPresentation, title: t('groups.balances') }}
      />
      <Stack.Screen
        name="archived-groups/unapplied"
        options={{ ...formPresentation, title: t('sync.unapplied') }}
      />
      <Stack.Screen
        name="archived-groups/rename-member"
        options={{ ...formPresentation, title: t('groups.renameMember') }}
      />
      <Stack.Screen
        name="archived-groups/rename"
        options={{ ...formPresentation, title: t('groups.rename') }}
      />
    </Stack>
  );
}
