import { useMessages } from './i18n/provider';
import type { ReactElement, ReactNode } from 'react';
import { View } from 'react-native';
import { PopoverBackdropProvider } from './popover-backdrop';
import { Sheet } from './sheet';

export interface ScreenWithSheetProps {
  children: ReactNode;
  title: string;
  sheet: ReactElement | null;
  onClose: () => void;
}

export function ScreenWithSheet({
  children,
  title,
  sheet,
  onClose,
}: ScreenWithSheetProps) {
  const t = useMessages();

  return (
    <PopoverBackdropProvider>
      <View style={{ flex: 1 }} aria-hidden={sheet !== null}>
        {children}
      </View>
      <Sheet
        measureDetent
        visible={sheet !== null}
        title={title}
        cancel={{ label: t('common.close'), onPress: onClose }}
        onClose={onClose}
      >
        {sheet}
      </Sheet>
    </PopoverBackdropProvider>
  );
}
