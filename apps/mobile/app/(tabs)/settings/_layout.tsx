import { Stack } from 'expo-router';
import { formPresentation } from '../../../src/ui/form-presentation';
import { sheetScreenLayout } from '../../../src/ui/in-sheet';

export const unstable_settings = { anchor: 'index' };

export default function SettingsLayout() {
  return (
    <Stack
      screenLayout={sheetScreenLayout}
      screenOptions={{
        headerBackButtonDisplayMode: 'minimal',
        headerBackTitle: 'Back',
      }}
    >
      <Stack.Screen
        name="index"
        options={{ title: 'Settings', headerLargeTitleEnabled: true }}
      />
      <Stack.Screen
        name="archived-groups"
        options={{ title: 'Archived Groups' }}
      />
      <Stack.Screen name="trash" options={{ title: 'Trash' }} />
      <Stack.Screen name="move" options={{ title: 'Move to a New Phone' }} />
      <Stack.Screen name="trash/[id]" options={{ title: 'Expense' }} />
      <Stack.Screen
        name="manage-categories"
        options={{ title: 'Manage Categories' }}
      />
      <Stack.Screen
        name="archived-groups/[id]"
        options={{ title: 'Group Details' }}
      />
      <Stack.Screen
        name="archived-groups/expenses/[id]"
        options={{ title: 'Expense' }}
      />
      <Stack.Screen
        name="archived-groups/deleted"
        options={{ title: 'Deleted Expenses' }}
      />
      <Stack.Screen
        name="archived-groups/deleted/[id]"
        options={{ title: 'Expense' }}
      />
      <Stack.Screen
        name="archived-groups/repayments/[id]"
        options={{ title: 'Repayment' }}
      />
      <Stack.Screen
        name="archived-groups/deleted/repayments/[id]"
        options={{ title: 'Repayment' }}
      />
      <Stack.Screen
        name="archived-groups/insights"
        options={{ title: 'Insights', fullScreenGestureEnabled: false }}
      />
      <Stack.Screen
        name="archived-groups/members"
        options={{ ...formPresentation, title: 'Members' }}
      />
      <Stack.Screen
        name="archived-groups/balances"
        options={{ ...formPresentation, title: 'Balances' }}
      />
      <Stack.Screen
        name="archived-groups/unapplied"
        options={{ ...formPresentation, title: 'Changes Not Applied' }}
      />
      <Stack.Screen
        name="archived-groups/rename-member"
        options={{ ...formPresentation, title: 'Rename Member' }}
      />
      <Stack.Screen
        name="archived-groups/rename"
        options={{ ...formPresentation, title: 'Rename Group' }}
      />
    </Stack>
  );
}
