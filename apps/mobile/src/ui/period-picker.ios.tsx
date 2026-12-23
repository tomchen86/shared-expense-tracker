import { useMessages } from './i18n/provider';
import type { PeriodPickerProps } from './period-picker';
import { Sheet } from './sheet';

export function PeriodPicker({
  title,
  visible,
  onClose,
  children,
}: PeriodPickerProps) {
  const t = useMessages();
  return (
    <Sheet
      visible={visible}
      title={title}
      onClose={onClose}
      cancel={{ label: t('common.cancel'), icon: 'close', onPress: onClose }}
    >
      {children}
    </Sheet>
  );
}
