import { useMessages } from './i18n/provider';
import type { ReactElement, ReactNode } from 'react';
import { View } from 'react-native';
import type { HeaderAction } from './header-actions';
import { PopoverBackdropProvider } from './popover-backdrop';
import { Sheet } from './sheet';

export interface ScreenWithSheetProps {
  children: ReactNode;
  title: string;
  sheet: ReactElement | null;
  /** At the right of the sheet's header. Android draws `word`, not a check mark (SHARING-536.1). */
  confirm?: HeaderAction & { word: string };
  onClose: () => void;
}

export function ScreenWithSheet({
  children,
  title,
  sheet,
  confirm,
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
        confirm={confirm}
        onClose={onClose}
      >
        {sheet}
      </Sheet>
    </PopoverBackdropProvider>
  );
}
