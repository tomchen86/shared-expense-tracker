import { useMessages } from '../../src/ui/i18n/provider';
import { NativeTabs } from 'expo-router/native-tabs';

export default function TabLayout() {
  const t = useMessages();

  // Each tab's name is given twice: iOS keeps the first label it drew as what VoiceOver reads, so
  // after another language is chosen only accessibilityLabel changes that.
  return (
    <NativeTabs
      backBehavior="none"
      labelVisibilityMode="labeled"
      sidebarAdaptable={false}
    >
      <NativeTabs.Trigger name="groups" accessibilityLabel={t('groups.title')}>
        <NativeTabs.Trigger.Label>{t('groups.title')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'person.3', selected: 'person.3.fill' }}
          md="groups"
        />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger
        name="(expenses)"
        accessibilityLabel={t('ledger.expenses')}
      >
        <NativeTabs.Trigger.Label>
          {t('ledger.expenses')}
        </NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'creditcard', selected: 'creditcard.fill' }}
          md="payments"
        />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger
        name="settings"
        accessibilityLabel={t('shell.settings')}
      >
        <NativeTabs.Trigger.Label>
          {t('shell.settings')}
        </NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'gearshape', selected: 'gearshape.fill' }}
          md="settings"
        />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
