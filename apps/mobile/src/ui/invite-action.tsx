import { Button } from 'react-native';
import { Button as SwiftButton, Host } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonStyle,
  controlSize,
  labelStyle,
} from '@expo/ui/swift-ui/modifiers';
import { useThemeColors } from './theme';

export interface InviteActionProps {
  label: string;
  destructive?: boolean;
  inline?: boolean;
  /** Wrap within the width left for the button by a neighbouring label. */
  inRow?: boolean;
  disabled?: boolean;
  onPress: () => void;
}

export function ShareInvite({
  label,
  onPress,
}: Pick<InviteActionProps, 'label' | 'onPress'>) {
  return (
    <Host
      ignoreSafeArea="all"
      matchContents={{ vertical: true }}
      alignment="center"
    >
      <SwiftButton
        label={label}
        systemImage="square.and.arrow.up"
        onPress={onPress}
        modifiers={[
          buttonStyle('borderedProminent'),
          controlSize('large'),
          labelStyle('titleAndIcon'),
          accessibilityLabel(label),
        ]}
      />
    </Host>
  );
}

export function InviteAction({
  label,
  destructive,
  disabled,
  onPress,
}: InviteActionProps) {
  const colors = useThemeColors();
  return (
    <Button
      title={label}
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      color={destructive ? colors.error : colors.accent}
    />
  );
}
